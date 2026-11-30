import express from "express";

import {
    register,
    login,
    getProfile,
    updateLanguage
} from "./auth.controller.js";

import protect from "../../middleware/auth.middleware.js";

const router = express.Router();

router.post("/register", register);

router.post("/login", login);

router.get("/me", protect, getProfile);

router.patch("/language", protect, updateLanguage);

export default router;