import { z } from "zod";

import {
    speechToText,
    textToSpeech
} from "../../services/ai/sarvam.service.js";

import {
    understandText
} from "../../services/ai/gemini.service.js";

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