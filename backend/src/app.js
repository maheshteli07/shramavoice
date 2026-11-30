import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import voiceRoutes from "./modules/voice/voice.routes.js";

import authRoutes from "./modules/auth/auth.routes.js";
import employerRoutes from "./modules/employers/employer.routes.js";
import recordRoutes from "./modules/records/record.routes.js";
import paymentRoutes from "./modules/payments/payment.routes.js";
import dashboardRoutes from "./modules/dashboard/dashboard.routes.js";

const app = express();

app.use(cors());
app.use(express.json());

app.get("/", (req, res) => {
    res.json({
        success: true,
        project: "ShramaVoice",
        message: "Backend is running"
    });
});

app.get("/api/health", (req, res) => {
    const connected = mongoose.connection.readyState === 1;

    res.status(connected ? 200 : 503).json({
        success: connected,
        server: "Running",
        project: "ShramaVoice",
        database: connected ? "Connected" : "Disconnected"
    });
});

app.use("/api/auth", authRoutes);
app.use("/api/employers", employerRoutes);
app.use("/api/records", recordRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/voice", voiceRoutes);

app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: "API endpoint not found"
    });
});

app.use((err, req, res, next) => {
    console.error(err.message);

    if (err.name === "ValidationError" || err.name === "CastError") {
        return res.status(400).json({
            success: false,
            message: "Invalid request data"
        });
    }

    res.status(500).json({
        success: false,
        message: "Internal server error"
    });
});

export default app;