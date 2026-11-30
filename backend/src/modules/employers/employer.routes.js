import express from "express";
import protect from "../../middleware/auth.middleware.js";

import {
    createEmployer,
    getEmployers,
    updateEmployer
} from "./employer.controller.js";

const router = express.Router();

router.use(protect);

router.post("/", createEmployer);
router.get("/", getEmployers);
router.patch("/:id", updateEmployer);

export default router;