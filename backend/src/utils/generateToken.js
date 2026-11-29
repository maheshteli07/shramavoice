import jwt from "jsonwebtoken";
import crypto from "node:crypto";

const JWT_SECRET =
    process.env.JWT_SECRET ||
    crypto.randomBytes(64).toString("hex");

export const generateToken = (userId) => {
    return jwt.sign(
        { userId: userId.toString() },
        JWT_SECRET,
        {
            algorithm: "HS256",
            expiresIn: "7d"
        }
    );
};

export const verifyToken = (token) => {
    return jwt.verify(token, JWT_SECRET, {
        algorithms: ["HS256"]
    });
};