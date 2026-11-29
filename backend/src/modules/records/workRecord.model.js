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

export default mongoose.model(
    "WorkRecord",
    workRecordSchema
);