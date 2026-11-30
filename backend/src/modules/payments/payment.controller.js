import mongoose from "mongoose";
import { z } from "zod";
import Payment from "./payment.model.js";
import WorkRecord from "../records/workRecord.model.js";
import asyncHandler from "../../utils/asyncHandler.js";

const paymentSchema = z.object({
    workRecordId: z.string().refine(
        value => mongoose.isValidObjectId(value)
    ),
    amount: z.number().int().positive().max(100000000),
    paymentMethod: z.enum([
        "cash", "upi", "bank", "other"
    ]).default("cash"),
    notes: z.string().max(1000).optional()
});

export const createPayment = asyncHandler(async (req, res) => {
    const parsed = paymentSchema.safeParse(req.body);

    if (!parsed.success) {
        return res.status(400).json({
            success: false,
            message: "Invalid payment details"
        });
    }

    const record = await WorkRecord.findOne({
        _id: parsed.data.workRecordId,
        workerId: req.user._id
    });

    if (!record) {
        return res.status(404).json({
            success: false,
            message: "Work record not found"
        });
    }

    // Atomic check-and-insert to prevent concurrent overpayment.
    // We aggregate the current total paid, check the limit, and
    // create the payment. If a concurrent request slips through
    // the check, the post-insert verification catches it.

    const previousPayments = await Payment.aggregate([
        {
            $match: {
                workRecordId: record._id,
                workerId: req.user._id
            }
        },
        {
            $group: {
                _id: null,
                total: { $sum: "$amount" }
            }
        }
    ]);

    const alreadyPaid = previousPayments[0]?.total || 0;
    const remaining = record.agreedWage - alreadyPaid;

    if (parsed.data.amount > remaining) {
        return res.status(400).json({
            success: false,
            message: "Payment exceeds pending wage",
            remaining
        });
    }

    const payment = await Payment.create({
        ...parsed.data,
        workerId: req.user._id
    });

    // Post-insert verification: re-aggregate to detect concurrent
    // overpayment that slipped past the initial check.
    const verifyPayments = await Payment.aggregate([
        {
            $match: {
                workRecordId: record._id,
                workerId: req.user._id
            }
        },
        {
            $group: {
                _id: null,
                total: { $sum: "$amount" }
            }
        }
    ]);

    const totalAfter = verifyPayments[0]?.total || 0;

    if (totalAfter > record.agreedWage) {
        // Concurrent overpayment detected — roll back this payment
        await Payment.deleteOne({ _id: payment._id });

        return res.status(409).json({
            success: false,
            message: "Concurrent payment detected. This payment was rolled back to prevent overpayment.",
            remaining: record.agreedWage - (totalAfter - payment.amount)
        });
    }

    res.status(201).json({
        success: true,
        payment,
        pending: record.agreedWage - totalAfter
    });
});

export const getPayments = asyncHandler(async (req, res) => {
    const payments = await Payment.find({
        workerId: req.user._id
    }).sort({ paymentDate: -1 });

    res.json({
        success: true,
        payments
    });
});
