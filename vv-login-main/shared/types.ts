// ------------------------------------------------------------
// shared/types.ts
// Types used by BOTH the server and the browser code.
// Sharing them means the server and browser always agree on
// what the data looks like - TypeScript warns us if they don't.
// ------------------------------------------------------------

// The user info we send to the browser (never includes the password!)
export type UserRole = "student" | "admin";

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  dept: string;
  usn?: string;
  semester?: number;
  role: UserRole;
  phone?: string;
  profileImage?: string;
}

// What the browser sends to POST /api/signup
export interface SignupBody {
  name: string;
  email: string;
  dept: string;
  usn: string;
  semester: number;
  password: string;
}

// What the browser sends to POST /api/login
export interface LoginBody {
  email: string;
  password: string;
}

export interface ProfileUpdateBody {
  name?: string;
  email?: string;
  phone?: string;
  currentPassword?: string;
  newPassword?: string;
  profileImage?: string | null;
}

export interface AcademicData {
  attendance: {
    attended: number;
    total: number;
  };
  results: Array<{
    exam: "internal" | "semester";
    subject: string;
    marks: number;
    maxMarks: number;
  }>;
  timetable: Array<{
    day: string;
    startTime: string;
    endTime: string;
    subject: string;
    room: string;
  }>;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  createdAt: string;
}

export interface StudentAdminRecord extends PublicUser {
  active: boolean;
}

// Every reply from our API has a message, and sometimes a user
export interface ApiResponse {
  message: string;
  user?: PublicUser; // "?" means this field is optional
  student?: StudentAdminRecord;
  students?: StudentAdminRecord[];
  academic?: AcademicData;
  announcements?: Announcement[];
  token?: string;
}
