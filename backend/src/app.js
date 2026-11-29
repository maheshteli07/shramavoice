import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import authRoutes from "./modules/auth/auth.routes.js";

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
export default app;