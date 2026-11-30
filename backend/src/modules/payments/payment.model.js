import mongoose from "mongoose";

const paymentSchema = new mongoose.Schema(
    {
        workerId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true
        },

        workRecordId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "WorkRecord",
            required: true,
            index: true
        },

        amount: {
            type: Number,
            required: true,
            min: 1,
            validate: Number.isSafeInteger
        },

        paymentDate: {
            type: Date,
            default: Date.now
        },

        paymentMethod: {
            type: String,
            enum: ["cash", "upi", "bank", "other"],
            default: "cash"
        },

        idempotencyKey: {
            type: String,
            trim: true
        },

        notes: {
            type: String,
            default: ""
        }
    },
    {
        timestamps: true
    }
);

paymentSchema.index(
    { workerId: 1, idempotencyKey: 1 },
    {
        unique: true,
        partialFilterExpression: { idempotencyKey: { $type: "string" } }
    }
);

export default mongoose.model("Payment", paymentSchema);