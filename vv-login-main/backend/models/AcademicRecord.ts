import mongoose, { Schema } from "mongoose";
import type { AcademicData } from "../../shared/types";

interface IAcademicRecord extends AcademicData {
  studentId: mongoose.Types.ObjectId;
}

const academicRecordSchema = new Schema<IAcademicRecord>(
  {
    studentId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },
    attendance: {
      attended: { type: Number, min: 0, default: 0 },
      total: { type: Number, min: 0, default: 0 },
    },
    results: [
      {
        exam: { type: String, enum: ["internal", "semester"], required: true },
        subject: { type: String, required: true, trim: true },
        marks: { type: Number, min: 0, required: true },
        maxMarks: { type: Number, min: 1, required: true },
      },
    ],
    timetable: [
      {
        day: { type: String, required: true, trim: true },
        startTime: { type: String, required: true, trim: true },
        endTime: { type: String, required: true, trim: true },
        subject: { type: String, required: true, trim: true },
        room: { type: String, default: "", trim: true },
      },
    ],
  },
  { timestamps: true }
);

const AcademicRecord = mongoose.model<IAcademicRecord>("AcademicRecord", academicRecordSchema);

export default AcademicRecord;
