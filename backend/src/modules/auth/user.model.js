import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true
        },

        phone: {
            type: String,
            required: true,
            unique: true,
            trim: true,
            match: /^[6-9]\d{9}$/
        },

        password: {
            type: String,
            required: true,
            select: false
        },

        language: {
            type: String,
            enum: ["en", "hi", "kn"],
            default: "kn"
        },

        role: {
            type: String,
            enum: ["worker"],
            default: "worker"
        }
    },
    {
        timestamps: true
    }
);

export default mongoose.model("User", userSchema);