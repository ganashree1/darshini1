// ------------------------------------------------------------
// models/User.ts
// A "model" describes what a User looks like in the database.
// Mongoose will create a collection called "users" in MongoDB.
// ------------------------------------------------------------

import mongoose, { Schema } from "mongoose";
import type { UserRole } from "../../shared/types";

// 1. A TypeScript interface: the shape of a user in our code
export interface IUser {
  name: string;
  email: string;
  dept: string;
  usn?: string;
  semester?: number;
  role: UserRole;
  active: boolean;
  phone?: string;
  password: string; // this is the HASH, never the real password
  profileImage?: string;
  createdAt: Date;
  updatedAt: Date;
}

// 2. A Mongoose schema: the rules for a user in the database
//    <IUser> links the two, so TypeScript knows what fields a user has
const userSchema = new Schema<IUser>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true, // two users cannot have the same email
      lowercase: true, // "Ravi@Mail.com" is saved as "ravi@mail.com"
      trim: true,
    },   
     dept: {
      type: String,
      required: true,
      trim: true,
    },
    usn: {
      type: String,
      trim: true,
      uppercase: true,
      unique: true,
      sparse: true,
    },
    semester: {
      type: Number,
      min: 1,
      max: 12,
    },
    role: {
      type: String,
      enum: ["student", "admin"],
      default: "student",
      required: true,
    },
    active: {
      type: Boolean,
      default: true,
      required: true,
    },
    phone: {
      type: String,
      required: false,
      trim: true,
    },
    password: {
      type: String,
      required: true,
      // NOTE: we never save the real password.
      // We save a "hash" (scrambled version) made by Bun.password.
    },
    profileImage: {
      type: String,
      required: false,
    },
  },
  {
    timestamps: true, // automatically adds createdAt and updatedAt
  }
);

// 3. The model: what we use to find, create and update users
const User = mongoose.model<IUser>("User", userSchema);

export default User;
