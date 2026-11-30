import mongoose from "mongoose";
import { z } from "zod";

import {
    speechToText,
    textToSpeech
} from "../../services/ai/sarvam.service.js";

import {
    understandText
} from "../../services/ai/gemini.service.js";

import Employer from "../employers/employer.model.js";
import WorkRecord from "../records/workRecord.model.js";
import Payment from "../payments/payment.model.js";
import asyncHandler from "../../utils/asyncHandler.js";

const languageSchema = z.enum(["en", "hi", "kn"]);

export const getVoiceStatus = (req, res) => {
    res.json({
        success: true,
        services: {
            speechToText: process.env.SARVAM_API_KEY
                ? "Configured"
                : "Key not set",

            textToSpeech: process.env.SARVAM_API_KEY
                ? "Configured"
                : "Key not set",

            languageModel: process.env.GEMINI_API_KEY
                ? "Configured"
                : "Key not set"
        }
    });
};

export const transcribeAudio = asyncHandler(
    async (req, res) => {

        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: "Audio file is required"
            });
        }

        const language = languageSchema.safeParse(
            req.body.language || req.user.language
        );

        if (!language.success) {
            return res.status(400).json({
                success: false,
                message: "Unsupported language"
            });
        }

        try {
            const result = await speechToText(
                req.file,
                language.data
            );

            res.json({
                success: true,
                ...result
            });

        } catch (error) {
            res.status(503).json({
                success: false,
                message: error.message
            });
        }
    }
);

export const interpretMessage = asyncHandler(
    async (req, res) => {

        const schema = z.object({
            text: z.string().trim().min(1).max(5000),
            language: languageSchema
        });

        const parsed = schema.safeParse(req.body);

        if (!parsed.success) {
            return res.status(400).json({
                success: false,
                message: "Invalid input"
            });
        }

        try {
            const result = await understandText(
                parsed.data.text,
                parsed.data.language
            );

            res.json({
                success: true,
                result,
                saved: false
            });

        } catch (error) {
            res.status(503).json({
                success: false,
                message: error.message
            });
        }
    }
);

export const generateSpeech = asyncHandler(
    async (req, res) => {

        const schema = z.object({
            text: z.string().trim().min(1).max(1000),
            language: languageSchema
        });

        const parsed = schema.safeParse(req.body);

        if (!parsed.success) {
            return res.status(400).json({
                success: false,
                message: "Invalid speech input"
            });
        }

        try {
            const audio = await textToSpeech(
                parsed.data.text,
                parsed.data.language
            );

            res.json({
                success: true,
                audio,
                mimeType: "audio/wav"
            });

        } catch (error) {
            res.status(503).json({
                success: false,
                message: error.message
            });
        }
    }
);

// --- Dedicated voice-confirm endpoint ---
// Atomically creates work record + optional initial payment.
// Supports employer selection, creation, or matching.
// Uses idempotency key to prevent duplicate records on retries.

const confirmSchema = z.object({
    idempotencyKey: z.string().min(16).max(128),

    // Employer: provide exactly one of employerId or newEmployer
    employerId: z.string().refine(
        value => mongoose.isValidObjectId(value)
    ).optional(),

    newEmployer: z.object({
        name: z.string().trim().min(1).max(100),
        phone: z.string().trim().max(20).optional(),
        location: z.string().trim().max(200).optional(),
        occupation: z.string().trim().max(100).optional()
    }).optional(),

    // Work record details
    workDate: z.string().refine(
        value => !Number.isNaN(Date.parse(value))
    ),
    workType: z.string().max(100).optional(),
    hoursWorked: z.number().min(0).max(24),
    agreedWage: z.number().int().min(0).max(100000000),

    // Optional initial payment (received wage)
    receivedWage: z.number().int().min(0).max(100000000).optional(),
    paymentMethod: z.enum([
        "cash", "upi", "bank", "other"
    ]).default("cash"),

    transcript: z.string().max(5000).optional(),
    notes: z.string().max(1000).optional(),
    source: z.enum(["voice", "manual"]).default("voice")
});

export const confirmVoiceRecord = asyncHandler(
    async (req, res) => {
        const parsed = confirmSchema.safeParse(req.body);

        if (!parsed.success) {
            return res.status(400).json({
                success: false,
                message: "Invalid confirmation data",
                errors: parsed.error.issues
            });
        }

        const data = parsed.data;
        const workerId = req.user._id;

        // Must provide exactly one of employerId or newEmployer
        if (!data.employerId && !data.newEmployer) {
            return res.status(400).json({
                success: false,
                message: "Provide either an existing employer or new employer details"
            });
        }

        if (data.employerId && data.newEmployer) {
            return res.status(400).json({
                success: false,
                message: "Provide either an existing employer or new employer details, not both"
            });
        }

        // Validate received wage does not exceed agreed wage
        if (data.receivedWage !== undefined && data.receivedWage > data.agreedWage) {
            return res.status(400).json({
                success: false,
                message: "Received wage cannot exceed agreed wage"
            });
        }

        // Check idempotency: look for an existing work record with this key
        const existingRecord = await WorkRecord.findOne({
            workerId,
            idempotencyKey: data.idempotencyKey
        }).lean();

        if (existingRecord) {
            // Already processed — return the existing data
            const payments = await Payment.find({
                workRecordId: existingRecord._id,
                workerId
            }).lean();

            const totalReceived = payments.reduce(
                (sum, p) => sum + p.amount, 0
            );

            const employer = await Employer.findById(
                existingRecord.employerId
            ).lean();

            return res.status(200).json({
                success: true,
                duplicate: true,
                record: {
                    ...existingRecord,
                    received: totalReceived,
                    pending: Math.max(0, existingRecord.agreedWage - totalReceived),
                    status: totalReceived >= existingRecord.agreedWage
                        ? "paid"
                        : totalReceived > 0 ? "partial" : "unpaid"
                },
                employer,
                payment: payments[0] || null,
                message: "This record was already saved"
            });
        }

        // Validate employer exists (if employerId provided)
        let employer;
        if (data.employerId) {
            employer = await Employer.findOne({
                _id: data.employerId,
                workerId
            });

            if (!employer) {
                return res.status(404).json({
                    success: false,
                    message: "Employer not found"
                });
            }
        }

        // Helper to execute the writes either inside a MongoDB transaction
        // (when running on a replica set / mongos) or sequentially with
        // compensating cleanup (when running on standalone MongoDB).
        const executeWrites = async (session) => {
            const sessionOptions = session ? { session } : {};
            let createdEmployer = null;
            let createdRecord = null;
            let createdPayment = null;

            try {
                if (data.newEmployer) {
                    const created = await Employer.create(
                        [{ ...data.newEmployer, workerId }],
                        sessionOptions
                    );
                    createdEmployer = created[0];
                    employer = createdEmployer;
                }

                const recordData = {
                    workerId,
                    employerId: employer._id,
                    workDate: data.workDate,
                    workType: data.workType || "",
                    hoursWorked: data.hoursWorked,
                    agreedWage: data.agreedWage,
                    source: data.source,
                    transcript: data.transcript || "",
                    notes: data.notes || "",
                    idempotencyKey: data.idempotencyKey
                };

                const records = await WorkRecord.create(
                    [recordData],
                    sessionOptions
                );
                createdRecord = records[0];

                if (data.receivedWage && data.receivedWage > 0) {
                    const payments = await Payment.create(
                        [{
                            workerId,
                            workRecordId: createdRecord._id,
                            amount: data.receivedWage,
                            paymentMethod: data.paymentMethod,
                            notes: "Initial payment from voice entry"
                        }],
                        sessionOptions
                    );
                    createdPayment = payments[0];
                }

                return { employer, record: createdRecord, payment: createdPayment };
            } catch (err) {
                // Compensating cleanup if running without a transaction
                if (!session) {
                    if (createdPayment) {
                        await Payment.deleteOne({ _id: createdPayment._id }).catch(() => {});
                    }
                    if (createdRecord) {
                        await WorkRecord.deleteOne({ _id: createdRecord._id }).catch(() => {});
                    }
                    if (createdEmployer) {
                        await Employer.deleteOne({ _id: createdEmployer._id }).catch(() => {});
                    }
                }
                throw err;
            }
        };

        let resultData;
        const session = await mongoose.startSession();
        try {
            session.startTransaction();
            try {
                resultData = await executeWrites(session);
                await session.commitTransaction();
            } catch (txError) {
                try {
                    await session.abortTransaction();
                } catch {
                    // Ignore abort errors
                }

                // Standalone MongoDB throws IllegalOperation (code 20) when transactions are used
                const isNoTxSupport =
                    txError.code === 20 ||
                    txError.codeName === "IllegalOperation" ||
                    /Transaction numbers are only allowed|does not support retryable writes/i.test(txError.message || "");

                if (isNoTxSupport) {
                    resultData = await executeWrites(null);
                } else {
                    throw txError;
                }
            }
        } catch (error) {
            // Handle duplicate key from idempotency key race
            if (error.code === 11000 &&
                error.message?.includes("idempotencyKey")) {
                const existing = await WorkRecord.findOne({
                    workerId,
                    idempotencyKey: data.idempotencyKey
                }).lean();

                if (existing) {
                    const payments = await Payment.find({
                        workRecordId: existing._id,
                        workerId
                    }).lean();
                    const totalReceived = payments.reduce((sum, p) => sum + p.amount, 0);
                    const existingEmployer = await Employer.findById(existing.employerId).lean();

                    return res.status(200).json({
                        success: true,
                        duplicate: true,
                        record: {
                            ...existing,
                            received: totalReceived,
                            pending: Math.max(0, existing.agreedWage - totalReceived),
                            status: totalReceived >= existing.agreedWage
                                ? "paid"
                                : totalReceived > 0 ? "partial" : "unpaid"
                        },
                        employer: existingEmployer,
                        payment: payments[0] || null,
                        message: "This record was already saved"
                    });
                }
            }

            throw error;
        } finally {
            await session.endSession();
        }

        const { employer: savedEmployer, record, payment } = resultData;
        const received = payment ? payment.amount : 0;
        const pending = Math.max(0, record.agreedWage - received);

        res.status(201).json({
            success: true,
            duplicate: false,
            record: {
                ...record.toObject(),
                received,
                pending,
                status: pending === 0
                    ? "paid"
                    : received === 0 ? "unpaid" : "partial"
            },
            employer: savedEmployer.toObject(),
            payment: payment ? payment.toObject() : null
        });
    }
);
