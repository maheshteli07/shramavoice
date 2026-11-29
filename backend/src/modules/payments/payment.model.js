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

        notes: {
            type: String,
            default: ""
        }
    },
    {
        timestamps: true
    }
);

export default mongoose.model("Payment", paymentSchema);