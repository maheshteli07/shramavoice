import express from "express";
import multer from "multer";

import protect from "../../middleware/auth.middleware.js";

import {
    getVoiceStatus,
    transcribeAudio,
    interpretMessage,
    generateSpeech,
    confirmVoiceRecord
} from "./voice.controller.js";

const router = express.Router();

const upload = multer({
    storage: multer.memoryStorage(),

    limits: {
        fileSize: 10 * 1024 * 1024,
        files: 1
    },

    fileFilter(req, file, callback) {
        if (file.mimetype.startsWith("audio/")) {
            return callback(null, true);
        }

        callback(new Error("Only audio files are allowed"));
    }
});

router.get("/status", getVoiceStatus);

router.use(protect);

router.post(
    "/transcribe",
    upload.single("audio"),
    transcribeAudio
);

router.post(
    "/interpret",
    interpretMessage
);

router.post(
    "/speak",
    generateSpeech
);

router.post(
    "/confirm",
    confirmVoiceRecord
);

export default router;
