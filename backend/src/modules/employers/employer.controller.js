import mongoose from "mongoose";
import { z } from "zod";
import Employer from "./employer.model.js";
import asyncHandler from "../../utils/asyncHandler.js";

const employerSchema = z.object({
    name: z.string().trim().min(1).max(100),
    phone: z.string().trim().max(20).optional(),
    location: z.string().trim().max(200).optional(),
    occupation: z.string().trim().max(100).optional()
});

export const createEmployer = asyncHandler(async (req, res) => {
    const parsed = employerSchema.safeParse(req.body);

    if (!parsed.success) {
        return res.status(400).json({
            success: false,
            message: "Invalid employer details"
        });
    }

    const employer = await Employer.create({
        ...parsed.data,
        workerId: req.user._id
    });

    res.status(201).json({
        success: true,
        employer
    });
});

export const getEmployers = asyncHandler(async (req, res) => {
    const employers = await Employer.find({
        workerId: req.user._id
    }).sort({ createdAt: -1 });

    res.json({
        success: true,
        employers
    });
});

export const updateEmployer = asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({
            success: false,
            message: "Invalid employer ID"
        });
    }

    const parsed = employerSchema.partial().safeParse(req.body);

    if (!parsed.success) {
        return res.status(400).json({
            success: false,
            message: "Invalid employer details"
        });
    }

    const employer = await Employer.findOneAndUpdate(
        {
            _id: req.params.id,
            workerId: req.user._id
        },
        parsed.data,
        { new: true, runValidators: true }
    );

    if (!employer) {
        return res.status(404).json({
            success: false,
            message: "Employer not found"
        });
    }

    res.json({
        success: true,
        employer
    });
});