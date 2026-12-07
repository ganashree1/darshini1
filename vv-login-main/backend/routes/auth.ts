// ------------------------------------------------------------
// routes/auth.ts
// Contains signup, login, logout, and account deletion API routes.
// ------------------------------------------------------------

import { createHash, randomBytes } from "node:crypto";
import { Router, type Request, type RequestHandler, type Response } from "express";
import { SignJWT, jwtVerify } from "jose";
import nodemailer from "nodemailer";
import AcademicRecord from "../models/AcademicRecord";
import Announcement from "../models/Announcement";
import PasswordReset from "../models/PasswordReset";
import Session from "../models/Session";
import User from "../models/User";
import type {
  ApiResponse,
  LoginBody,
  ProfileUpdateBody,
  SignupBody,
} from "../../shared/types";

const router = Router();
const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_PROFILE_IMAGE_BYTES = 2 * 1024 * 1024;
const JWT_SECRET = new TextEncoder().encode(process.env.JWT_SECRET ?? "");
const JWT_ISSUER = "vv-login-api";
const JWT_AUDIENCE = "vv-login-client";
export type AuthLocals = { userId: string };

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export const requireAuth: RequestHandler<{}, ApiResponse, unknown, {}, AuthLocals> = async (
  req,
  res,
  next
) => {
  const [scheme, token] = req.get("authorization")?.split(" ") ?? [];
  if (scheme !== "Bearer" || !token) {
    res.status(401).json({ message: "Please login to continue." });
    return;
  }

  let userId: string;
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET, {
      algorithms: ["HS256"],
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });
    if (typeof payload.sub !== "string") {
      res.status(401).json({ message: "Your session is invalid. Please login again." });
      return;
    }
    userId = payload.sub;
  } catch {
    res.status(401).json({ message: "Your session is invalid or has expired. Please login again." });
    return;
  }

  try {
    const session = await Session.findOne({
      tokenHash: hashToken(token),
      expiresAt: { $gt: new Date() },
    }).select("userId");

    if (!session || session.userId.toString() !== userId) {
      res.status(401).json({ message: "Your session has expired. Please login again." });
      return;
    }
    const user = await User.findById(userId).select("active");
    if (!user || user.active === false) {
      res.status(401).json({ message: "This account is unavailable. Please login again." });
      return;
    }

    res.locals.userId = userId;
    next();
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("Authentication database error:", message);
    res.status(503).json({
      message: "Authentication is temporarily unavailable because the database cannot be reached. Please try again shortly.",
    });
  }
};

// Request<{}, ApiResponse, SignupBody> means:
//   {}          -> no URL params
//   ApiResponse -> the type of data we send back
//   SignupBody  -> the type of data in req.body
// Now TypeScript knows req.body.name exists, and checks what we send in res.json()

// ===================== SIGNUP =====================
router.post(
  "/signup",
  async (req: Request<{}, ApiResponse, Partial<SignupBody>>, res: Response<ApiResponse>) => {
    try {
      // Partial<> = fields might be missing, because the browser could send anything
      const { name, email, dept, usn, semester, password } = req.body;

      // 1. Check that all fields are filled
      if (!name || !email || !dept || !usn || !password || semester === undefined) {
        res.status(400).json({ message: "Please fill in all fields." });
        return;
      }
      if (
        typeof name !== "string" ||
        typeof email !== "string" ||
        typeof dept !== "string" ||
        typeof usn !== "string" ||
        typeof password !== "string" ||
        typeof semester !== "number" ||
        !Number.isInteger(semester) ||
        semester < 1 ||
        semester > 12
      ) {
        res.status(400).json({ message: "Please enter valid student details." });
        return;
      }
      const normalizedEmail = email.trim().toLowerCase();
      if (
        !name.trim() ||
        !dept.trim() ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
      ) {
        res.status(400).json({ message: "Enter a valid name, branch, and email address." });
        return;
      }
      if (!/^[A-Za-z0-9-]{4,20}$/.test(usn.trim())) {
        res.status(400).json({ message: "USN must be 4 to 20 letters, numbers, or hyphens." });
        return;
      }
      if (password.length < 8) {
        res.status(400).json({ message: "Password must be at least 8 characters." });
        return;
      }

      // 2. Check if the email is already registered
      const existingUser = await User.findOne({ email: normalizedEmail });
      if (existingUser) {
        res.status(400).json({ message: "This email is already registered. Please login." });
        return;
      }
      if (await User.exists({ usn: usn.trim().toUpperCase() })) {
        res.status(409).json({ message: "This USN is already registered." });
        return;
      }

      // 3. Hash (scramble) the password before saving it
      //    Bun.password is built into Bun - it uses the strong "argon2" algorithm
      const hashedPassword = await Bun.password.hash(password);

      // 4. Save the new user in MongoDB
      const user = await User.create({
        name: name.trim(),
        email: normalizedEmail,
        dept: dept.trim(),
        usn: usn.trim().toUpperCase(),
        semester,
        password: hashedPassword,
      });
      // 5. Send a success reply (never send the password back!)
      res.status(201).json({
        message: "Signup successful! You can now login.",
        user: {
          id: user._id.toString(),
          name: user.name,
          email: user.email,
          dept: user.dept,
          usn: user.usn,
          semester: user.semester,
          role: user.role ?? "student",
        },
      });
    } catch (err) {
      if (typeof err === "object" && err !== null && "code" in err && err.code === 11000) {
        res.status(409).json({ message: "This email or USN is already registered." });
        return;
      }
      console.error("Signup error:", err);
      res.status(500).json({ message: "Something went wrong. Please try again." });
    }
  }
);

// ===================== LOGIN =====================
router.post(
  "/login",
  async (req: Request<{}, ApiResponse, Partial<LoginBody>>, res: Response<ApiResponse>) => {
    try {
      const { email, password } = req.body;

      // 1. Check that both fields are filled
      if (!email || !password) {
        res.status(400).json({ message: "Please enter email and password." });
        return;
      }

      // 2. Find the user by email
      const user = await User.findOne({ email: email.toLowerCase() });
      if (!user) {
        res.status(401).json({ message: "Invalid email or password." });
        return;
      }
      if (user.active === false) {
        res.status(403).json({ message: "This account is disabled. Please contact your administrator." });
        return;
      }

      // 3. Compare the typed password with the saved hash
      const isMatch = await Bun.password.verify(password, user.password);
      if (!isMatch) {
        res.status(401).json({ message: "Invalid email or password." });
        return;
      }

      // 4. Success!
      const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);
      const token = await new SignJWT({})
        .setProtectedHeader({ alg: "HS256" })
        .setSubject(user._id.toString())
        .setIssuer(JWT_ISSUER)
        .setAudience(JWT_AUDIENCE)
        .setIssuedAt()
        .setExpirationTime(Math.floor(expiresAt.getTime() / 1000))
        .sign(JWT_SECRET);
      await Session.create({
        userId: user._id,
        tokenHash: hashToken(token),
        expiresAt,
      });

      res.json({
        message: `Welcome back, ${user.name}!`,
        user: {
          id: user._id.toString(),
          name: user.name,
          email: user.email,
          dept: user.dept,
          usn: user.usn,
          semester: user.semester,
          role: user.role ?? "student",
        },
        token,
      });

    } catch (err) {
      console.error("Login error:", err);
      res.status(500).json({ message: "Something went wrong. Please try again." });
    }
  }
);

// ===================== PROFILE =====================
router.get(
  "/profile",
  requireAuth,
  async (_req: Request, res: Response<ApiResponse, AuthLocals>) => {
    try {
      const user = await User.findById(res.locals.userId).select("-password");
      if (!user) {
        res.status(404).json({ message: "This account no longer exists." });
        return;
      }

      res.json({
        message: "Profile loaded.",
        user: {
          id: user._id.toString(),
          name: user.name,
          email: user.email,
          dept: user.dept,
          usn: user.usn,
          semester: user.semester,
          role: user.role ?? "student",
          phone: user.phone,
          profileImage: user.profileImage,
        },
      });
    } catch (err) {
      console.error("Profile load error:", err);
      res.status(500).json({ message: "Could not load your profile. Please try again." });
    }
  }
);

router.patch(
  "/profile",
  requireAuth,
  async (
    req: Request<{}, ApiResponse, ProfileUpdateBody>,
    res: Response<ApiResponse, AuthLocals>
  ) => {
    try {
      if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
        res.status(400).json({ message: "Invalid profile data." });
        return;
      }

      const { name, email, phone, currentPassword, newPassword, profileImage } = req.body;
      if (
        (name !== undefined && typeof name !== "string") ||
        (email !== undefined && typeof email !== "string") ||
        (phone !== undefined && typeof phone !== "string") ||
        (currentPassword !== undefined && typeof currentPassword !== "string") ||
        (newPassword !== undefined && typeof newPassword !== "string") ||
        (profileImage !== undefined &&
          profileImage !== null &&
          typeof profileImage !== "string")
      ) {
        res.status(400).json({ message: "Invalid profile data." });
        return;
      }

      if (
        name === undefined &&
        email === undefined &&
        phone === undefined &&
        currentPassword === undefined &&
        newPassword === undefined &&
        profileImage === undefined
      ) {
        res.status(400).json({ message: "Make at least one profile change before saving." });
        return;
      }

      const updates: {
        name?: string;
        email?: string;
        phone?: string;
        profileImage?: string;
      } = {};

      if (name !== undefined) {
        const normalizedName = name.trim();
        if (!normalizedName) {
          res.status(400).json({ message: "Name cannot be empty." });
          return;
        }
        updates.name = normalizedName;
      }

      if (email !== undefined) {
        const normalizedEmail = email.trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
          res.status(400).json({ message: "Please enter a valid email address." });
          return;
        }
        updates.email = normalizedEmail;
      }

      if (phone !== undefined) {
        updates.phone = phone.trim();
      }

      if (profileImage !== undefined && profileImage !== null) {
        const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(
          profileImage
        );
        if (!match || Buffer.from(match[2], "base64").length > MAX_PROFILE_IMAGE_BYTES) {
          res.status(400).json({
            message: "Profile image must be PNG, JPEG, or WebP and no larger than 2 MB.",
          });
          return;
        }
        updates.profileImage = profileImage;
      }

      const user = await User.findById(res.locals.userId);
      if (!user) {
        res.status(404).json({ message: "This account no longer exists." });
        return;
      }

      if (updates.email && updates.email !== user.email) {
        const existingUser = await User.findOne({
          email: updates.email,
          _id: { $ne: user._id },
        }).select("_id");
        if (existingUser) {
          res.status(409).json({ message: "That email address is already in use." });
          return;
        }
      }

      if (updates.name !== undefined) user.name = updates.name;
      if (updates.email !== undefined) user.email = updates.email;
      if (updates.phone !== undefined) user.phone = updates.phone || undefined;
      if (profileImage === null) user.profileImage = undefined;
      else if (updates.profileImage !== undefined) user.profileImage = updates.profileImage;

      if (currentPassword !== undefined || newPassword !== undefined) {
        if (!currentPassword || !newPassword) {
          res.status(400).json({ message: "Enter both your current and new passwords." });
          return;
        }
        if (newPassword.length < 8) {
          res.status(400).json({ message: "New password must be at least 8 characters." });
          return;
        }
        const isMatch = await Bun.password.verify(currentPassword, user.password);
        if (!isMatch) {
          res.status(400).json({ message: "Your current password is incorrect." });
          return;
        }
        user.password = await Bun.password.hash(newPassword);
      }

      await user.save();
      res.json({
        message: "Profile updated successfully.",
        user: {
          id: user._id.toString(),
          name: user.name,
          email: user.email,
          dept: user.dept,
          usn: user.usn,
          semester: user.semester,
          role: user.role ?? "student",
          phone: user.phone,
          profileImage: user.profileImage,
        },
      });
    } catch (err) {
      if (typeof err === "object" && err !== null && "code" in err && err.code === 11000) {
        res.status(409).json({ message: "That email address is already in use." });
        return;
      }
      console.error("Profile update error:", err);
      res.status(500).json({ message: "Could not update your profile. Please try again." });
    }
  }
);

router.post(
  "/forgot-password",
  async (req: Request<{}, ApiResponse, { email?: string }>, res: Response<ApiResponse>) => {
    const smtpUrl = process.env.SMTP_URL;
    const mailFrom = process.env.MAIL_FROM;
    if (!smtpUrl || !mailFrom) {
      res.status(503).json({ message: "Password recovery email is not configured on this server." });
      return;
    }

    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ message: "Enter a valid email address." });
      return;
    }

    try {
      const user = await User.findOne({ email, active: { $ne: false } }).select("_id email");
      if (user) {
        const token = randomBytes(32).toString("hex");
        await PasswordReset.deleteMany({ userId: user._id });
        await PasswordReset.create({
          userId: user._id,
          tokenHash: hashToken(token),
          expiresAt: new Date(Date.now() + 15 * 60 * 1000),
        });

        const origin = (process.env.FRONTEND_ORIGIN || "http://localhost:5173").replace(/\/$/, "");
        const resetUrl = `${origin}/reset-password?token=${encodeURIComponent(token)}`;
        try {
          await nodemailer.createTransport(smtpUrl).sendMail({
            from: mailFrom,
            to: user.email,
            subject: "Reset your VV Login password",
            text: `Use this link within 15 minutes to reset your password: ${resetUrl}`,
            html: `<p>Use this link within 15 minutes to reset your password:</p><p><a href="${resetUrl}">Reset password</a></p>`,
          });
        } catch (err) {
          await PasswordReset.deleteOne({ userId: user._id, tokenHash: hashToken(token) });
          console.error("Password reset email error:", err);
          res.status(503).json({ message: "Could not send the password reset email. Please try again later." });
          return;
        }
      }

      res.json({ message: "If an active account matches that email, a reset link has been sent." });
    } catch (err) {
      console.error("Password reset request error:", err);
      res.status(500).json({ message: "Could not process your request. Please try again." });
    }
  }
);

router.post(
  "/reset-password",
  async (
    req: Request<{}, ApiResponse, { token?: string; password?: string }>,
    res: Response<ApiResponse>
  ) => {
    const { token, password } = req.body ?? {};
    if (typeof token !== "string" || !token || typeof password !== "string" || password.length < 8) {
      res.status(400).json({ message: "Enter a valid reset link and a password of at least 8 characters." });
      return;
    }

    try {
      const reset = await PasswordReset.findOne({
        tokenHash: hashToken(token),
        expiresAt: { $gt: new Date() },
      });
      if (!reset) {
        res.status(400).json({ message: "This reset link is invalid or has expired. Request a new one." });
        return;
      }

      const user = await User.findById(reset.userId).select("_id active");
      if (!user || user.active === false) {
        await PasswordReset.deleteOne({ _id: reset._id });
        res.status(400).json({ message: "This account cannot reset its password. Contact your administrator." });
        return;
      }

      await Promise.all([
        PasswordReset.deleteMany({ userId: user._id }),
        Session.deleteMany({ userId: user._id }),
      ]);
      user.password = await Bun.password.hash(password);
      await user.save();
      res.json({ message: "Password reset successfully. Please login with your new password." });
    } catch (err) {
      console.error("Password reset error:", err);
      res.status(500).json({ message: "Could not reset your password. Please try again." });
    }
  }
);

router.get(
  "/academic",
  requireAuth,
  async (_req: Request, res: Response<ApiResponse, AuthLocals>) => {
    try {
      const record = await AcademicRecord.findOne({ studentId: res.locals.userId }).lean();
      res.json({
        message: "Academic data loaded.",
        academic: record
          ? {
              attendance: record.attendance,
              results: record.results.map(({ exam, subject, marks, maxMarks }) => ({
                exam,
                subject,
                marks,
                maxMarks,
              })),
              timetable: record.timetable.map(({ day, startTime, endTime, subject, room }) => ({
                day,
                startTime,
                endTime,
                subject,
                room,
              })),
            }
          : { attendance: { attended: 0, total: 0 }, results: [], timetable: [] },
      });
    } catch (err) {
      console.error("Academic data load error:", err);
      res.status(500).json({ message: "Could not load academic data." });
    }
  }
);

router.get(
  "/announcements",
  requireAuth,
  async (_req: Request, res: Response<ApiResponse>) => {
    try {
      const announcements = await Announcement.find()
        .sort({ createdAt: -1 })
        .limit(50)
        .select("title body createdAt")
        .lean();
      res.json({
        message: "Announcements loaded.",
        announcements: announcements.map((item) => ({
          id: item._id.toString(),
          title: item.title,
          body: item.body,
          createdAt: item.createdAt.toISOString(),
        })),
      });
    } catch (err) {
      console.error("Announcement load error:", err);
      res.status(500).json({ message: "Could not load announcements." });
    }
  }
);

// ===================== LOGOUT =====================
router.delete(
  "/logout",
  requireAuth,
  async (req: Request, res: Response<ApiResponse>) => {
    const [, token] = req.get("authorization")?.split(" ") ?? [];
    if (!token) {
      res.status(401).json({ message: "Please login to continue." });
      return;
    }

    try {
      await Session.deleteOne({ tokenHash: hashToken(token) });
      res.json({ message: "Logged out successfully." });
    } catch (err) {
      console.error("Logout error:", err);
      res.status(500).json({ message: "Could not log out. Please try again." });
    }
  }
);

// ===================== DELETE ACCOUNT =====================
router.delete(
  "/account",
  requireAuth,
  async (_req: Request, res: Response<ApiResponse, AuthLocals>) => {
    try {
      // The account identity comes only from the validated session, never the request body.
      const user = await User.findById(res.locals.userId).select("_id");
      if (!user) {
        res.status(404).json({ message: "This account no longer exists." });
        return;
      }

      await Session.deleteMany({ userId: user._id });
      await Promise.all([
        User.findByIdAndDelete(user._id),
        AcademicRecord.deleteOne({ studentId: user._id }),
        PasswordReset.deleteMany({ userId: user._id }),
      ]);
      res.json({ message: "Your account has been deleted." });
    } catch (err) {
      console.error("Account deletion error:", err);
      res.status(500).json({ message: "Could not delete your account. Please try again." });
    }
  }
);

export default router;
