import mongoose from "mongoose";
import { z } from "zod";
import WorkRecord from "./workRecord.model.js";
import Employer from "../employers/employer.model.js";
import Payment from "../payments/payment.model.js";
import asyncHandler from "../../utils/asyncHandler.js";

const recordSchema = z.object({
    employerId: z.string().refine(
        value => mongoose.isValidObjectId(value)
    ),
    workDate: z.string().refine(
        value => !Number.isNaN(Date.parse(value))
    ),
    workType: z.string().max(100).optional(),
    hoursWorked: z.number().min(0).max(24),
    agreedWage: z.number().int().min(0).max(100000000),
    source: z.enum(["voice", "manual"]).default("manual"),
    transcript: z.string().max(5000).optional(),
    notes: z.string().max(1000).optional()
});

export const createRecord = asyncHandler(async (req, res) => {
    const parsed = recordSchema.safeParse(req.body);

    if (!parsed.success) {
        return res.status(400).json({
            success: false,
            message: "Invalid work record",
            errors: parsed.error.issues
        });
    }

    const employer = await Employer.findOne({
        _id: parsed.data.employerId,
        workerId: req.user._id
    });

    if (!employer) {
        return res.status(404).json({
            success: false,
            message: "Employer not found"
        });
    }

    const record = await WorkRecord.create({
        ...parsed.data,
        workerId: req.user._id
    });

    res.status(201).json({
        success: true,
        record
    });
});

export const getRecords = asyncHandler(async (req, res) => {
    const records = await WorkRecord.find({
        workerId: req.user._id
    })
        .populate("employerId", "name location")
        .sort({ workDate: -1 })
        .lean();

    const payments = await Payment.aggregate([
        {
            $match: {
                workerId: req.user._id
            }
        },
        {
            $group: {
                _id: "$workRecordId",
                totalPaid: { $sum: "$amount" }
            }
        }
    ]);

    const paymentMap = new Map(
        payments.map(p => [String(p._id), p.totalPaid])
    );

    const result = records.map(record => {
        const received = paymentMap.get(String(record._id)) || 0;
        const pending = Math.max(0, record.agreedWage - received);

        return {
            ...record,
            received,
            pending,
            status: pending === 0
                ? "paid"
                : received === 0
                    ? "unpaid"
                    : "partial"
        };
    });

    res.json({
        success: true,
        records: result
    });
});