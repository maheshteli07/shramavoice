import WorkRecord from "../records/workRecord.model.js";
import Payment from "../payments/payment.model.js";
import Employer from "../employers/employer.model.js";
import asyncHandler from "../../utils/asyncHandler.js";

export const getSummary = asyncHandler(async (req, res) => {
    const workerId = req.user._id;

    const records = await WorkRecord.find({ workerId }).lean();

    const payments = await Payment.find({ workerId }).lean();

    const totalAgreedWages = records.reduce(
        (sum, record) => sum + record.agreedWage,
        0
    );

    const totalReceived = payments.reduce(
        (sum, payment) => sum + payment.amount,
        0
    );

    const totalHours = records.reduce(
        (sum, record) => sum + record.hoursWorked,
        0
    );

    const workingDays = new Set(
        records.map(record =>
            new Intl.DateTimeFormat("en-CA", {
                timeZone: "Asia/Kolkata",
                year: "numeric",
                month: "2-digit",
                day: "2-digit"
            }).format(new Date(record.workDate))
        )
    ).size;

    const totalEmployers = await Employer.countDocuments({
        workerId
    });

    res.json({
        success: true,
        summary: {
            totalAgreedWages,
            totalReceived,
            totalPending: Math.max(
                0,
                totalAgreedWages - totalReceived
            ),
            totalHours,
            workingDays,
            totalEmployers,
            totalRecords: records.length
        }
    });
});