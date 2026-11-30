import { randomBytes, randomInt } from "node:crypto";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(scriptDirectory, "../..");
const apiBase = (process.env.API_BASE_URL || "http://localhost:5000/api").replace(/\/$/, "");
const runId = `${Date.now()}-${randomBytes(4).toString("hex")}`;

function ensure(condition, message) {
    if (!condition) {
        throw new Error(message);
    }
}

async function request(endpoint, { token, method = "GET", body } = {}) {
    const headers = {};

    if (token) {
        headers.Authorization = `Bearer ${token}`;
    }

    if (body !== undefined) {
        headers["Content-Type"] = "application/json";
    }

    const response = await fetch(`${apiBase}${endpoint}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body)
    });

    let payload;

    try {
        payload = await response.json();
    } catch {
        payload = null;
    }

    return { status: response.status, payload };
}

function expectStatus(result, expected, label) {
    ensure(result.status === expected, `${label}: expected HTTP ${expected}, received ${result.status}`);
    return result.payload;
}

function createPhone() {
    return `${randomInt(6, 10)}${String(randomInt(0, 1_000_000_000)).padStart(9, "0")}`;
}

function userId(user) {
    return String(user?._id || user?.id || "");
}

async function createAccount(name) {
    const credentials = {
        name,
        phone: createPhone(),
        password: randomBytes(18).toString("base64url"),
        language: "en"
    };

    const registration = expectStatus(
        await request("/auth/register", { method: "POST", body: credentials }),
        201,
        "Worker registration"
    );
    ensure(registration?.token && registration?.user?.id, "Registration response is missing its token or user.");

    const login = expectStatus(
        await request("/auth/login", {
            method: "POST",
            body: { phone: credentials.phone, password: credentials.password }
        }),
        200,
        "Worker login"
    );
    ensure(login?.token && userId(login.user) === userId(registration.user), "Login returned an unexpected user.");

    return { ...credentials, token: login.token, user: login.user };
}

async function prepareBackend() {
    const result = spawnSync("docker", ["compose", "up", "-d", "--force-recreate", "backend"], {
        cwd: projectRoot,
        stdio: "inherit",
        windowsHide: true
    });

    ensure(!result.error && result.status === 0, "Docker Compose could not recreate the backend with the current environment.");
    await verifyBackendHealth();
}

async function verifyBackendHealth() {
    for (let attempt = 0; attempt < 40; attempt += 1) {
        try {
            const response = await fetch(`${apiBase}/health`);
            if (response.ok) {
                const payload = await response.json();
                if (payload.success && payload.database === "Connected") {
                    return;
                }
            }
        } catch {
            // The backend may not be listening yet after a restart.
        }

        await new Promise(resolve => setTimeout(resolve, 1500));
    }

    throw new Error("Backend did not become healthy after restart.");
}

async function restartBackend() {
    const result = spawnSync("docker", ["compose", "restart", "backend"], {
        cwd: projectRoot,
        stdio: "inherit",
        windowsHide: true
    });

    ensure(!result.error && result.status === 0, "Docker Compose could not restart the backend.");
    await verifyBackendHealth();
}

async function run() {
    await prepareBackend();
    const first = await createAccount(`ShramaVoice Integration Test ${runId}`);

    const invalidLogin = await request("/auth/login", {
        method: "POST",
        body: { phone: first.phone, password: "incorrect-test-password" }
    });
    expectStatus(invalidLogin, 401, "Invalid credentials");

    const profile = expectStatus(await request("/auth/me", { token: first.token }), 200, "Authenticated profile");
    ensure(userId(profile?.user) === userId(first.user), "Profile does not match the authenticated worker.");

    const employerResponse = expectStatus(
        await request("/employers", {
            token: first.token,
            method: "POST",
            body: { name: "Test Employer", phone: "", location: "Test Location", occupation: "Test Work" }
        }),
        201,
        "Employer creation"
    );
    const employerId = employerResponse?.employer?._id;
    ensure(employerId, "Employer creation did not return an ID.");

    const editedEmployer = expectStatus(
        await request(`/employers/${employerId}`, {
            token: first.token,
            method: "PATCH",
            body: { name: "Test Employer Updated", phone: "9876543210", location: "Updated Location", occupation: "Updated Work" }
        }),
        200,
        "Employer update"
    );
    ensure(
        editedEmployer?.employer?.name === "Test Employer Updated" &&
        editedEmployer.employer.phone === "9876543210" &&
        editedEmployer.employer.location === "Updated Location" &&
        editedEmployer.employer.occupation === "Updated Work",
        "Employer update did not persist every edited field."
    );
    const firstEmployers = expectStatus(await request("/employers", { token: first.token }), 200, "First worker employers");
    ensure(firstEmployers.employers.some(item => item._id === employerId), "First worker cannot see their employer.");

    const workDate = new Date().toISOString().slice(0, 10);
    const recordResponse = expectStatus(
        await request("/records", {
            token: first.token,
            method: "POST",
            body: {
                employerId,
                workDate,
                hoursWorked: 8,
                workType: "Integration test",
                notes: "Isolated integration-test record",
                agreedWage: 80_000,
                source: "manual"
            }
        }),
        201,
        "Work record creation"
    );
    const recordId = recordResponse?.record?._id;
    ensure(recordId && recordResponse.record.agreedWage === 80_000, "Work record amount was not stored in paise.");

    expectStatus(
        await request("/payments", {
            token: first.token,
            method: "POST",
            body: { workRecordId: recordId, amount: 50_000, paymentMethod: "cash" }
        }),
        201,
        "Initial payment"
    );

    let recordsResponse = expectStatus(await request("/records", { token: first.token }), 200, "Work record list");
    let record = recordsResponse.records.find(item => item._id === recordId);
    ensure(record?.received === 50_000 && record.pending === 30_000 && record.status === "partial", "Partial payment totals are incorrect.");

    let dashboardResponse = expectStatus(
        await request("/dashboard/summary", { token: first.token }),
        200,
        "Initial dashboard summary"
    );
    ensure(
        dashboardResponse.summary.totalAgreedWages === 80_000 &&
        dashboardResponse.summary.totalReceived === 50_000 &&
        dashboardResponse.summary.totalPending === 30_000 &&
        dashboardResponse.summary.totalHours === 8 &&
        dashboardResponse.summary.workingDays === 1,
        "Dashboard totals do not match the test worker's record and payment."
    );

    const excessivePayment = await request("/payments", {
        token: first.token,
        method: "POST",
        body: { workRecordId: recordId, amount: 40_000, paymentMethod: "upi" }
    });
    expectStatus(excessivePayment, 400, "Excessive payment");

    expectStatus(
        await request("/payments", {
            token: first.token,
            method: "POST",
            body: { workRecordId: recordId, amount: 30_000, paymentMethod: "upi" }
        }),
        201,
        "Remaining payment"
    );

    recordsResponse = expectStatus(await request("/records", { token: first.token }), 200, "Paid work record list");
    record = recordsResponse.records.find(item => item._id === recordId);
    ensure(record?.received === 80_000 && record.pending === 0 && record.status === "paid", "Fully paid record status is incorrect.");

    dashboardResponse = expectStatus(
        await request("/dashboard/summary", { token: first.token }),
        200,
        "Final dashboard summary"
    );
    ensure(
        dashboardResponse.summary.totalAgreedWages === 80_000 &&
        dashboardResponse.summary.totalReceived === 80_000 &&
        dashboardResponse.summary.totalPending === 0 &&
        dashboardResponse.summary.totalHours === 8 &&
        dashboardResponse.summary.workingDays === 1,
        "Final dashboard totals are incorrect."
    );

    for (const endpoint of ["/auth/me", "/employers", "/records", "/payments", "/dashboard/summary"]) {
        expectStatus(await request(endpoint), 401, `Unauthenticated request to ${endpoint}`);
    }
    expectStatus(
        await request("/auth/me", { token: "invalid.integration.token" }),
        401,
        "Invalid JWT"
    );

    const second = await createAccount(`ShramaVoice Isolation Test ${runId}`);
    expectStatus(await request("/auth/me", { token: second.token }), 200, "Second worker profile");

    const secondEmployers = expectStatus(await request("/employers", { token: second.token }), 200, "Second worker employers");
    const secondRecords = expectStatus(await request("/records", { token: second.token }), 200, "Second worker records");
    const secondPayments = expectStatus(await request("/payments", { token: second.token }), 200, "Second worker payments");
    ensure(secondEmployers.employers.length === 0, "Second worker can see another worker's employers.");
    ensure(secondRecords.records.length === 0, "Second worker can see another worker's work records.");
    ensure(secondPayments.payments.length === 0, "Second worker can see another worker's payments.");

    const hiddenEmployerUpdate = await request(`/employers/${employerId}`, {
        token: second.token,
        method: "PATCH",
        body: { name: "Unauthorized Update" }
    });
    expectStatus(hiddenEmployerUpdate, 404, "Cross-worker employer update");

    const hiddenPayment = await request("/payments", {
        token: second.token,
        method: "POST",
        body: { workRecordId: recordId, amount: 1, paymentMethod: "cash" }
    });
    expectStatus(hiddenPayment, 404, "Cross-worker payment creation");

    // =====================================================
    // Voice confirm endpoint tests
    // =====================================================
    console.log("Testing voice confirm endpoint...");

    const voiceWorker = await createAccount(`ShramaVoice Voice Test ${runId}`);

    // Test 1: Voice confirm with new employer, agreed ₹800 (80000 paise), received ₹500 (50000 paise)
    const idempotencyKey1 = `test-${runId}-voice-1`;
    const confirmResponse = expectStatus(
        await request("/voice/confirm", {
            token: voiceWorker.token,
            method: "POST",
            body: {
                idempotencyKey: idempotencyKey1,
                newEmployer: { name: `Voice Test Employer ${runId}` },
                workDate,
                hoursWorked: 8,
                workType: "Construction",
                agreedWage: 80_000,
                receivedWage: 50_000,
                paymentMethod: "cash",
                transcript: "Test voice transcript",
                source: "voice"
            }
        }),
        201,
        "Voice confirm with new employer"
    );
    ensure(confirmResponse.success, "Voice confirm did not succeed.");
    ensure(!confirmResponse.duplicate, "Voice confirm was incorrectly flagged as duplicate.");
    ensure(confirmResponse.record.agreedWage === 80_000, "Agreed wage was not stored correctly.");
    ensure(confirmResponse.record.received === 50_000, "Received wage was not stored correctly.");
    ensure(confirmResponse.record.pending === 30_000, `Pending wage expected 30000, got ${confirmResponse.record.pending}.`);
    ensure(confirmResponse.record.status === "partial", "Status should be partial.");
    ensure(confirmResponse.employer?.name?.includes("Voice Test Employer"), "Employer was not created correctly.");
    ensure(confirmResponse.payment?.amount === 50_000, "Payment was not created correctly.");

    // Test 2: Idempotency — repeat exact same request
    const duplicateResponse = expectStatus(
        await request("/voice/confirm", {
            token: voiceWorker.token,
            method: "POST",
            body: {
                idempotencyKey: idempotencyKey1,
                newEmployer: { name: `Voice Test Employer Duplicate ${runId}` },
                workDate,
                hoursWorked: 8,
                workType: "Construction",
                agreedWage: 80_000,
                receivedWage: 50_000,
                paymentMethod: "cash",
                transcript: "Test voice transcript",
                source: "voice"
            }
        }),
        200,
        "Voice confirm idempotency check"
    );
    ensure(duplicateResponse.duplicate === true, "Duplicate request was not detected.");

    // Verify only one record was created
    const voiceRecords = expectStatus(await request("/records", { token: voiceWorker.token }), 200, "Voice worker records after duplicate");
    ensure(voiceRecords.records.length === 1, `Expected 1 record after duplicate attempt, got ${voiceRecords.records.length}.`);

    // Test 3: Voice confirm with existing employer
    const voiceEmployers = expectStatus(await request("/employers", { token: voiceWorker.token }), 200, "Voice worker employers");
    const voiceEmployerId = voiceEmployers.employers[0]?._id;
    ensure(voiceEmployerId, "Voice test employer not found.");

    const idempotencyKey2 = `test-${runId}-voice-2`;
    const confirmResponse2 = expectStatus(
        await request("/voice/confirm", {
            token: voiceWorker.token,
            method: "POST",
            body: {
                idempotencyKey: idempotencyKey2,
                employerId: voiceEmployerId,
                workDate,
                hoursWorked: 4,
                workType: "Painting",
                agreedWage: 40_000,
                source: "voice"
            }
        }),
        201,
        "Voice confirm with existing employer, no payment"
    );
    ensure(confirmResponse2.record.agreedWage === 40_000, "Second record agreed wage incorrect.");
    ensure(confirmResponse2.record.received === 0, "Second record should have no received wage.");
    ensure(confirmResponse2.record.pending === 40_000, "Second record pending wage incorrect.");
    ensure(confirmResponse2.record.status === "unpaid", "Second record status should be unpaid.");
    ensure(confirmResponse2.payment === null, "No payment should be created when receivedWage is not provided.");

    // Test 4: Reject received > agreed
    const rejectResponse = await request("/voice/confirm", {
        token: voiceWorker.token,
        method: "POST",
        body: {
            idempotencyKey: `test-${runId}-voice-3`,
            employerId: voiceEmployerId,
            workDate,
            hoursWorked: 6,
            agreedWage: 50_000,
            receivedWage: 60_000,
            source: "voice"
        }
    });
    expectStatus(rejectResponse, 400, "Received exceeds agreed wage");

    // Test 5: Dashboard after voice confirm
    const voiceDashboard = expectStatus(
        await request("/dashboard/summary", { token: voiceWorker.token }),
        200,
        "Voice worker dashboard"
    );
    ensure(
        voiceDashboard.summary.totalAgreedWages === 120_000 &&
        voiceDashboard.summary.totalReceived === 50_000 &&
        voiceDashboard.summary.totalPending === 70_000,
        "Voice worker dashboard totals are incorrect after voice confirm."
    );

    console.log("Voice confirm endpoint tests passed.");

    if (process.env.SKIP_BACKEND_RESTART !== "1") {
        await restartBackend();
        const restoredProfile = expectStatus(
            await request("/auth/me", { token: first.token }),
            200,
            "JWT validity after backend restart"
        );
        ensure(userId(restoredProfile?.user) === userId(first.user), "JWT restored a different user after backend restart.");
    } else {
        console.log("Backend restart check skipped by SKIP_BACKEND_RESTART=1.");
    }

    console.log("Integration checks passed.");
    console.log("Isolated test users, employer, work record, and payments remain in MongoDB; no existing data was modified.");
}

run().catch(error => {
    console.error(`Integration checks failed: ${error.message}`);
    process.exitCode = 1;
});
