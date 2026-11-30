import bcrypt from "bcryptjs";
import { z } from "zod";
import User from "./user.model.js";
import { generateToken } from "../../utils/generateToken.js";

const registerSchema = z.object({
    name: z.string().trim().min(2).max(100),
    phone: z.string().regex(/^[6-9]\d{9}$/),
    password: z.string().min(8).max(64),
    language: z.enum(["en", "hi", "kn"]).default("kn")
});

const loginSchema = z.object({
    phone: z.string().regex(/^[6-9]\d{9}$/),
    password: z.string().min(1).max(64)
});

export const register = async (req, res) => {
    try {
        const parsed = registerSchema.safeParse(req.body);

        if (!parsed.success) {
            return res.status(400).json({
                success: false,
                message: "Invalid registration details",
                errors: parsed.error.issues
            });
        }

        const { name, phone, password, language } = parsed.data;

        if (Buffer.byteLength(password, "utf8") > 72) {
            return res.status(400).json({
                success: false,
                message: "Password is too long"
            });
        }

        const existingUser = await User.findOne({ phone });

        if (existingUser) {
            return res.status(409).json({
                success: false,
                message: "Phone number already registered"
            });
        }

        const hashedPassword = await bcrypt.hash(password, 12);

        const user = await User.create({
            name,
            phone,
            password: hashedPassword,
            language
        });

        return res.status(201).json({
            success: true,
            message: "Registration successful",
            token: generateToken(user._id),
            user: {
                id: user._id,
                name: user.name,
                phone: user.phone,
                language: user.language,
                role: user.role
            }
        });

    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "Phone number already registered"
            });
        }

        console.error(error.message);

        return res.status(500).json({
            success: false,
            message: "Registration failed"
        });
    }
};

export const login = async (req, res) => {
    try {
        const parsed = loginSchema.safeParse(req.body);

        if (!parsed.success) {
            return res.status(400).json({
                success: false,
                message: "Invalid login details"
            });
        }

        const { phone, password } = parsed.data;

        if (Buffer.byteLength(password, "utf8") > 72) {
            return res.status(400).json({
                success: false,
                message: "Invalid login details"
            });
        }

        const user = await User.findOne({ phone })
            .select("+password");

        if (!user || !(await bcrypt.compare(password, user.password))) {
            return res.status(401).json({
                success: false,
                message: "Invalid phone number or password"
            });
        }

        return res.status(200).json({
            success: true,
            message: "Login successful",
            token: generateToken(user._id),
            user: {
                id: user._id,
                name: user.name,
                phone: user.phone,
                language: user.language,
                role: user.role
            }
        });

    } catch (error) {
        console.error(error.message);

        return res.status(500).json({
            success: false,
            message: "Login failed"
        });
    }
};

export const getProfile = async (req, res) => {
    return res.json({
        success: true,
        user: req.user
    });
};

const languageUpdateSchema = z.object({
    language: z.enum(["en", "hi", "kn"])
});

export const updateLanguage = async (req, res) => {
    try {
        const parsed = languageUpdateSchema.safeParse(req.body);

        if (!parsed.success) {
            return res.status(400).json({
                success: false,
                message: "Unsupported language"
            });
        }

        const user = await User.findByIdAndUpdate(
            req.user._id,
            { language: parsed.data.language },
            { returnDocument: "after" }
        );

        return res.json({
            success: true,
            user: {
                id: user._id,
                name: user.name,
                phone: user.phone,
                language: user.language,
                role: user.role
            }
        });
    } catch (error) {
        console.error(error.message);
        return res.status(500).json({
            success: false,
            message: "Failed to update language"
        });
    }
};