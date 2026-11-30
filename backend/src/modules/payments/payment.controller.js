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
    idempotencyKey: z.string().min(16).max(128).optional(),
    paymentMethod: z.enum([
        "cash", "upi", "bank", "other"
    ]).default("cash"),
    notes: z.string().max(1000).optional()
});

const getTotalPaid = async (workRecordId, workerId) => {
    const [result] = await Payment.aggregate([
        {
            $match: { workRecordId, workerId }
        },
        {
            $group: {
                _id: null,
                total: { $sum: "$amount" }
            }
        }
    ]);

    return result?.total || 0;
};

const returnExistingPayment = async (res, existing, data, workerId) => {
    const matchesRequest =
        String(existing.workRecordId) === data.workRecordId &&
        existing.amount === data.amount &&
        existing.paymentMethod === data.paymentMethod &&
        (existing.notes || "") === (data.notes || "");

    if (!matchesRequest) {
        return res.status(409).json({
            success: false,
            message: "This idempotency key was already used for a different payment"
        });
    }

    const record = await WorkRecord.findOne({
        _id: existing.workRecordId,
        workerId
    });

    if (!record) {
        return res.status(404).json({
            success: false,
            message: "Work record not found"
        });
    }

    const totalPaid = await getTotalPaid(record._id, workerId);

    return res.status(200).json({
        success: true,
        duplicate: true,
        payment: existing,
        pending: Math.max(0, record.agreedWage - totalPaid)
    });
};

export const createPayment = asyncHandler(async (req, res) => {
    const parsed = paymentSchema.safeParse(req.body);

    if (!parsed.success) {
        return res.status(400).json({
            success: false,
            message: "Invalid payment details"
        });
    }

    if (parsed.data.idempotencyKey) {
        const existing = await Payment.findOne({
            workerId: req.user._id,
            idempotencyKey: parsed.data.idempotencyKey
        });

        if (existing) {
            return returnExistingPayment(res, existing, parsed.data, req.user._id);
        }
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

    const alreadyPaid = await getTotalPaid(record._id, req.user._id);
    const remaining = record.agreedWage - alreadyPaid;

    if (parsed.data.amount > remaining) {
        if (parsed.data.idempotencyKey) {
            const existing = await Payment.findOne({
                workerId: req.user._id,
                idempotencyKey: parsed.data.idempotencyKey
            });

            if (existing) {
                return returnExistingPayment(res, existing, parsed.data, req.user._id);
            }
        }

        return res.status(400).json({
            success: false,
            message: "Payment exceeds pending wage",
            remaining
        });
    }

    let payment;
    try {
        payment = await Payment.create({
            ...parsed.data,
            workerId: req.user._id
        });
    } catch (error) {
        if (error.code === 11000 && parsed.data.idempotencyKey) {
            const existing = await Payment.findOne({
                workerId: req.user._id,
                idempotencyKey: parsed.data.idempotencyKey
            });

            if (existing) {
                return returnExistingPayment(res, existing, parsed.data, req.user._id);
            }
        }

        throw error;
    }

    // Post-insert verification: re-aggregate to detect concurrent
    // overpayment that slipped past the initial check.
    const totalAfter = await getTotalPaid(record._id, req.user._id);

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
        duplicate: false,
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
