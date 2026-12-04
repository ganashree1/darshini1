// ------------------------------------------------------------
// routes/auth.ts
// Contains signup, login, logout, and account deletion API routes.
// ------------------------------------------------------------

import { createHash, randomBytes } from "node:crypto";
import { Router, type Request, type RequestHandler, type Response } from "express";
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
type AuthLocals = { userId: string };

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

const requireAuth: RequestHandler<{}, ApiResponse, unknown, {}, AuthLocals> = async (
  req,
  res,
  next
) => {
  const [scheme, token] = req.get("authorization")?.split(" ") ?? [];
  if (scheme !== "Bearer" || !token) {
    res.status(401).json({ message: "Please login to continue." });
    return;
  }

  try {
    const session = await Session.findOne({
      tokenHash: hashToken(token),
      expiresAt: { $gt: new Date() },
    }).select("userId");

    if (!session) {
      res.status(401).json({ message: "Your session has expired. Please login again." });
      return;
    }

    res.locals.userId = session.userId.toString();
    next();
  } catch (err) {
    console.error("Authentication error:", err);
    res.status(500).json({ message: "Something went wrong. Please try again." });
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
      const { name, email, dept, password } = req.body;

      // 1. Check that all fields are filled
      if (!name || !email || !dept || !password) {
        res.status(400).json({ message: "Please fill in all fields." });
        return;
      }
      if (password.length < 6) {
        res.status(400).json({ message: "Password must be at least 6 characters." });
        return;
      }

      // 2. Check if the email is already registered
      const existingUser = await User.findOne({ email: email.toLowerCase() });
      if (existingUser) {
        res.status(400).json({ message: "This email is already registered. Please login." });
        return;
      }

      // 3. Hash (scramble) the password before saving it
      //    Bun.password is built into Bun - it uses the strong "argon2" algorithm
      const hashedPassword = await Bun.password.hash(password);

      // 4. Save the new user in MongoDB
            const user = await User.create({ name, email, dept, password: hashedPassword });
      // 5. Send a success reply (never send the password back!)
           res.status(201).json({
        message: "Signup successful! You can now login.",
        user: { id: user._id.toString(), name: user.name, email: user.email, dept: user.dept },
      });


    } catch (err) {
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

      // 3. Compare the typed password with the saved hash
      const isMatch = await Bun.password.verify(password, user.password);
      if (!isMatch) {
        res.status(401).json({ message: "Invalid email or password." });
        return;
      }

      // 4. Success!
      const token = randomBytes(32).toString("hex");
      await Session.create({
        userId: user._id,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + SESSION_DURATION_MS),
      });

      res.json({
        message: `Welcome back, ${user.name}!`,
        user: {
          id: user._id.toString(),
          name: user.name,
          email: user.email,
          dept: user.dept,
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
        if (newPassword.length < 6) {
          res.status(400).json({ message: "New password must be at least 6 characters." });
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
      await User.findByIdAndDelete(user._id);
      res.json({ message: "Your account has been deleted." });
    } catch (err) {
      console.error("Account deletion error:", err);
      res.status(500).json({ message: "Could not delete your account. Please try again." });
    }
  }
);

export default router;
