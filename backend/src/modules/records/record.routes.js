import express from "express";
import protect from "../../middleware/auth.middleware.js";

import {
    createRecord,
    getRecords
} from "./record.controller.js";

const router = express.Router();

router.use(protect);

router.post("/", createRecord);
router.get("/", getRecords);

export default router;