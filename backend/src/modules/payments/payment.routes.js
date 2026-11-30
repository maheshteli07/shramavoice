import express from "express";
import protect from "../../middleware/auth.middleware.js";

import {
    createPayment,
    getPayments
} from "./payment.controller.js";

const router = express.Router();

router.use(protect);

router.post("/", createPayment);
router.get("/", getPayments);

export default router;