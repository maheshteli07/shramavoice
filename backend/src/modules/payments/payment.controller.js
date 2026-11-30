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

    res.status(201).json({
        success: true,
        payment,
        pending: remaining - parsed.data.amount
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