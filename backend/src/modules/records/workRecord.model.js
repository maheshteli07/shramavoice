import mongoose from "mongoose";

const workRecordSchema = new mongoose.Schema(
    {
        workerId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true
        },

        employerId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Employer",
            required: true
        },

        workDate: {
            type: Date,
            required: true
        },

        workType: {
            type: String,
            default: ""
        },

        hoursWorked: {
            type: Number,
            required: true,
            min: 0,
            max: 24
        },

        agreedWage: {
            type: Number,
            required: true,
            min: 0,
            validate: Number.isSafeInteger
        },

        source: {
            type: String,
            enum: ["voice", "manual"],
            default: "manual"
        },

        transcript: {
            type: String,
            default: ""
        },

        notes: {
            type: String,
            default: ""
        },

        idempotencyKey: {
            type: String,
            default: null,
            sparse: true
        }
    },
    {
        timestamps: true
    }
);

workRecordSchema.index({
    workerId: 1,
    workDate: -1
});

// Unique compound index for idempotency protection.
// Only applies when idempotencyKey is not null (sparse).
workRecordSchema.index(
    { workerId: 1, idempotencyKey: 1 },
    { unique: true, sparse: true }
);

export default mongoose.model(
    "WorkRecord",
    workRecordSchema
);
