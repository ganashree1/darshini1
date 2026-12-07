import { timingSafeEqual } from "node:crypto";
import { Router, type Request, type RequestHandler, type Response } from "express";
import mongoose from "mongoose";
import AcademicRecord from "../models/AcademicRecord";
import Announcement from "../models/Announcement";
import PasswordReset from "../models/PasswordReset";
import Session from "../models/Session";
import User from "../models/User";
import { requireAuth, type AuthLocals } from "./auth";
import type { AcademicData, ApiResponse } from "../../shared/types";

const router = Router();

const requireAdmin: RequestHandler<{}, ApiResponse, unknown, {}, AuthLocals> = async (
  _req,
  res,
  next
) => {
  try {
    const user = await User.findById(res.locals.userId).select("role active");
    if (!user || user.active === false) {
      res.status(401).json({ message: "Your account is unavailable. Please login again." });
      return;
    }
    if (user.role !== "admin") {
      res.status(403).json({ message: "Administrator access is required." });
      return;
    }
    next();
  } catch (err) {
    console.error("Admin authorization error:", err);
    res.status(500).json({ message: "Could not verify administrator access." });
  }
};

function isValidAcademicData(value: unknown): value is AcademicData {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const data = value as Partial<AcademicData>;
  if (
    !data.attendance ||
    !Number.isInteger(data.attendance.attended) ||
    !Number.isInteger(data.attendance.total) ||
    data.attendance.attended < 0 ||
    data.attendance.total < data.attendance.attended ||
    data.attendance.total > 10000 ||
    !Array.isArray(data.results) ||
    data.results.length > 100 ||
    !Array.isArray(data.timetable) ||
    data.timetable.length > 100
  ) {
    return false;
  }

  const resultsValid = data.results.every(
    (result) =>
      (result.exam === "internal" || result.exam === "semester") &&
      typeof result.subject === "string" &&
      result.subject.trim().length > 0 &&
      result.subject.length <= 100 &&
      Number.isFinite(result.marks) &&
      Number.isFinite(result.maxMarks) &&
      result.marks >= 0 &&
      result.maxMarks > 0 &&
      result.marks <= result.maxMarks
  );
  const timetableValid = data.timetable.every(
    (item) =>
      typeof item.day === "string" &&
      ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].includes(
        item.day
      ) &&
      typeof item.startTime === "string" &&
      /^([01]\d|2[0-3]):[0-5]\d$/.test(item.startTime) &&
      typeof item.endTime === "string" &&
      /^([01]\d|2[0-3]):[0-5]\d$/.test(item.endTime) &&
      item.startTime < item.endTime &&
      typeof item.subject === "string" &&
      item.subject.trim().length > 0 &&
      item.subject.length <= 100 &&
      typeof item.room === "string" &&
      item.room.length <= 80
  );
  return resultsValid && timetableValid;
}

interface ValidStudentFields {
  name: string;
  email: string;
  dept: string;
  usn: string;
  semester: number;
}

function isValidStudentFields(
  input: Record<string, unknown>
): input is Record<string, unknown> & ValidStudentFields {
  return (
    typeof input.name === "string" &&
    input.name.trim().length > 0 &&
    input.name.trim().length <= 100 &&
    typeof input.email === "string" &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim()) &&
    typeof input.dept === "string" &&
    input.dept.trim().length > 0 &&
    input.dept.trim().length <= 100 &&
    typeof input.usn === "string" &&
    /^[A-Za-z0-9-]{4,20}$/.test(input.usn.trim()) &&
    typeof input.semester === "number" &&
    Number.isInteger(input.semester) &&
    input.semester >= 1 &&
    input.semester <= 12
  );
}

router.post(
  "/bootstrap",
  requireAuth,
  async (
    req: Request<{}, ApiResponse, { setupKey?: string }>,
    res: Response<ApiResponse, AuthLocals>
  ) => {
    const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    const configuredKey = process.env.ADMIN_SETUP_KEY;
    const suppliedKey = req.body?.setupKey;
    if (!adminEmail || !configuredKey) {
      res.status(503).json({ message: "Administrator setup is not configured on this server." });
      return;
    }
    if (typeof suppliedKey !== "string") {
      res.status(403).json({ message: "The administrator setup key is invalid." });
      return;
    }
    const suppliedKeyBuffer = Buffer.from(suppliedKey);
    const configuredKeyBuffer = Buffer.from(configuredKey);
    if (
      suppliedKeyBuffer.length !== configuredKeyBuffer.length ||
      !timingSafeEqual(suppliedKeyBuffer, configuredKeyBuffer)
    ) {
      res.status(403).json({ message: "The administrator setup key is invalid." });
      return;
    }

    try {
      const [existingAdmin, user] = await Promise.all([
        User.exists({ role: "admin" }),
        User.findById(res.locals.userId),
      ]);
      if (existingAdmin) {
        res.status(409).json({ message: "Initial administrator setup has already been completed." });
        return;
      }
      if (!user || user.active === false || user.email !== adminEmail) {
        res.status(403).json({ message: "Login with the account matching ADMIN_EMAIL before setup." });
        return;
      }

      user.role = "admin";
      await user.save();
      res.json({
        message: "Administrator account set up successfully. Please login again.",
        user: {
          id: user._id.toString(),
          name: user.name,
          email: user.email,
          dept: user.dept,
          usn: user.usn,
          semester: user.semester,
          role: user.role,
        },
      });
    } catch (err) {
      console.error("Admin bootstrap error:", err);
      res.status(500).json({ message: "Could not set up the administrator account." });
    }
  }
);

router.get("/students", requireAuth, requireAdmin, async (_req, res: Response<ApiResponse>) => {
  try {
    const students = await User.find({ role: { $ne: "admin" } })
      .select("name email dept usn semester active")
      .sort({ name: 1 })
      .lean();
    res.json({
      message: "Students loaded.",
      students: students.map((student) => ({
        id: student._id.toString(),
        name: student.name,
        email: student.email,
        dept: student.dept,
        usn: student.usn,
        semester: student.semester,
        role: "student" as const,
        active: student.active !== false,
      })),
    });
  } catch (err) {
    console.error("Admin student list error:", err);
    res.status(500).json({ message: "Could not load student accounts." });
  }
});

router.post(
  "/students",
  requireAuth,
  requireAdmin,
  async (
    req: Request<{}, ApiResponse, Record<string, unknown>>,
    res: Response<ApiResponse, AuthLocals>
  ) => {
    const input = req.body ?? {};
    const password = input.password;
    if (
      !isValidStudentFields(input) ||
      typeof password !== "string" ||
      password.length < 8
    ) {
      res.status(400).json({ message: "Enter valid student details and a password of at least 8 characters." });
      return;
    }
    try {
      const normalizedEmail = input.email.trim().toLowerCase();
      const normalizedUsn = input.usn.trim().toUpperCase();
      if (await User.exists({ $or: [{ email: normalizedEmail }, { usn: normalizedUsn }] })) {
        res.status(409).json({ message: "A student already uses that email or USN." });
        return;
      }
      const student = await User.create({
        name: input.name.trim(),
        email: normalizedEmail,
        dept: input.dept.trim(),
        usn: normalizedUsn,
        semester: input.semester,
        password: await Bun.password.hash(password),
      });
      res.status(201).json({
        message: "Student account created.",
        student: {
          id: student._id.toString(),
          name: student.name,
          email: student.email,
          dept: student.dept,
          usn: student.usn,
          semester: student.semester,
          role: "student",
          active: student.active !== false,
        },
      });
    } catch (err) {
      if (typeof err === "object" && err !== null && "code" in err && err.code === 11000) {
        res.status(409).json({ message: "A student already uses that email or USN." });
        return;
      }
      console.error("Admin create student error:", err);
      res.status(500).json({ message: "Could not create the student account." });
    }
  }
);

router.patch(
  "/students/:id",
  requireAuth,
  requireAdmin,
  async (
    req: Request<{ id: string }, ApiResponse, Record<string, unknown>>,
    res: Response<ApiResponse, AuthLocals>
  ) => {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400).json({ message: "Invalid student ID." });
      return;
    }
    const updates = req.body ?? {};
    const allowedKeys = ["name", "email", "dept", "usn", "semester", "active"];
    if (!Object.keys(updates).length || Object.keys(updates).some((key) => !allowedKeys.includes(key))) {
      res.status(400).json({ message: "Provide valid student account fields to update." });
      return;
    }
    if (
      (updates.name !== undefined &&
        (typeof updates.name !== "string" || !updates.name.trim() || updates.name.length > 100)) ||
      (updates.email !== undefined &&
        (typeof updates.email !== "string" ||
          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(updates.email.trim()))) ||
      (updates.dept !== undefined &&
        (typeof updates.dept !== "string" || !updates.dept.trim() || updates.dept.length > 100)) ||
      (updates.usn !== undefined &&
        (typeof updates.usn !== "string" || !/^[A-Za-z0-9-]{4,20}$/.test(updates.usn.trim()))) ||
      (updates.semester !== undefined &&
        (typeof updates.semester !== "number" ||
          !Number.isInteger(updates.semester) ||
          updates.semester < 1 ||
          updates.semester > 12)) ||
      (updates.active !== undefined && typeof updates.active !== "boolean")
    ) {
      res.status(400).json({ message: "One or more student fields are invalid." });
      return;
    }

    try {
      const student = await User.findOne({ _id: id, role: { $ne: "admin" } });
      if (!student) {
        res.status(404).json({ message: "Student account not found." });
        return;
      }
      if (updates.email !== undefined) student.email = (updates.email as string).trim().toLowerCase();
      if (updates.name !== undefined) student.name = (updates.name as string).trim();
      if (updates.dept !== undefined) student.dept = (updates.dept as string).trim();
      if (updates.usn !== undefined) student.usn = (updates.usn as string).trim().toUpperCase();
      if (updates.semester !== undefined) student.semester = updates.semester as number;
      if (updates.active !== undefined) student.active = updates.active as boolean;
      await student.save();
      if (student.active === false) await Session.deleteMany({ userId: student._id });
      res.json({
        message: "Student account updated.",
        student: {
          id: student._id.toString(),
          name: student.name,
          email: student.email,
          dept: student.dept,
          usn: student.usn,
          semester: student.semester,
          role: "student",
          active: student.active !== false,
        },
      });
    } catch (err) {
      if (typeof err === "object" && err !== null && "code" in err && err.code === 11000) {
        res.status(409).json({ message: "That email or USN is already in use." });
        return;
      }
      console.error("Admin update student error:", err);
      res.status(500).json({ message: "Could not update the student account." });
    }
  }
);

router.delete(
  "/students/:id",
  requireAuth,
  requireAdmin,
  async (
    req: Request<{ id: string }, ApiResponse>,
    res: Response<ApiResponse, AuthLocals>
  ) => {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400).json({ message: "Invalid student ID." });
      return;
    }
    try {
      const student = await User.findOne({ _id: id, role: { $ne: "admin" } }).select("_id");
      if (!student) {
        res.status(404).json({ message: "Student account not found." });
        return;
      }
      await Promise.all([
        User.deleteOne({ _id: student._id }),
        Session.deleteMany({ userId: student._id }),
        AcademicRecord.deleteOne({ studentId: student._id }),
        PasswordReset.deleteMany({ userId: student._id }),
      ]);
      res.json({ message: "Student account deleted." });
    } catch (err) {
      console.error("Admin delete student error:", err);
      res.status(500).json({ message: "Could not delete the student account." });
    }
  }
);

router.get(
  "/students/:id/academic",
  requireAuth,
  requireAdmin,
  async (req: Request<{ id: string }, ApiResponse>, res: Response<ApiResponse>) => {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400).json({ message: "Invalid student ID." });
      return;
    }
    try {
      const student = await User.exists({ _id: id, role: { $ne: "admin" } });
      if (!student) {
        res.status(404).json({ message: "Student account not found." });
        return;
      }
      const record = await AcademicRecord.findOne({ studentId: id }).lean();
      res.json({
        message: "Academic record loaded.",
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
      console.error("Admin academic load error:", err);
      res.status(500).json({ message: "Could not load academic data." });
    }
  }
);

router.put(
  "/students/:id/academic",
  requireAuth,
  requireAdmin,
  async (
    req: Request<{ id: string }, ApiResponse, unknown>,
    res: Response<ApiResponse>
  ) => {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400).json({ message: "Invalid student ID." });
      return;
    }
    if (!isValidAcademicData(req.body)) {
      res.status(400).json({ message: "Attendance, results, or timetable contains invalid data." });
      return;
    }
    try {
      const student = await User.exists({ _id: id, role: { $ne: "admin" } });
      if (!student) {
        res.status(404).json({ message: "Student account not found." });
        return;
      }
      const academic = await AcademicRecord.findOneAndUpdate(
        { studentId: id },
        { $set: { ...req.body, studentId: id } },
        { upsert: true, new: true, runValidators: true }
      ).lean();
      if (!academic) {
        res.status(500).json({ message: "Could not save academic data." });
        return;
      }
      res.json({ message: "Academic data saved.", academic });
    } catch (err) {
      console.error("Admin academic save error:", err);
      res.status(500).json({ message: "Could not save academic data." });
    }
  }
);

router.post(
  "/announcements",
  requireAuth,
  requireAdmin,
  async (
    req: Request<{}, ApiResponse, { title?: string; body?: string }>,
    res: Response<ApiResponse, AuthLocals>
  ) => {
    const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
    const body = typeof req.body?.body === "string" ? req.body.body.trim() : "";
    if (!title || title.length > 120 || !body || body.length > 2000) {
      res.status(400).json({ message: "Enter a title (up to 120 characters) and announcement (up to 2,000)." });
      return;
    }
    try {
      const announcement = await Announcement.create({
        title,
        body,
        createdBy: res.locals.userId,
      });
      res.status(201).json({
        message: "Announcement published.",
        announcements: [
          {
            id: announcement._id.toString(),
            title: announcement.title,
            body: announcement.body,
            createdAt: announcement.createdAt.toISOString(),
          },
        ],
      });
    } catch (err) {
      console.error("Admin announcement create error:", err);
      res.status(500).json({ message: "Could not publish the announcement." });
    }
  }
);

router.delete(
  "/announcements/:id",
  requireAuth,
  requireAdmin,
  async (req: Request<{ id: string }, ApiResponse>, res: Response<ApiResponse>) => {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400).json({ message: "Invalid announcement ID." });
      return;
    }
    try {
      const result = await Announcement.deleteOne({ _id: id });
      if (!result.deletedCount) {
        res.status(404).json({ message: "Announcement not found." });
        return;
      }
      res.json({ message: "Announcement deleted." });
    } catch (err) {
      console.error("Admin announcement delete error:", err);
      res.status(500).json({ message: "Could not delete the announcement." });
    }
  }
);

export default router;
