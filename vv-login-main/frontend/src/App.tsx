import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Link,
  Navigate,
  Route,
  Routes,
  useNavigate,
} from "react-router-dom";
import type {
  AcademicData,
  Announcement,
  ApiResponse,
  LoginBody,
  ProfileUpdateBody,
  PublicUser,
  SignupBody,
  StudentAdminRecord,
} from "../../shared/types";

const API_BASE_URL = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");

async function apiRequest(
  path: string,
  init: RequestInit = {}
): Promise<{ ok: boolean; status: number; result: ApiResponse }> {
  const response = await fetch(`${API_BASE_URL}${path}`, init);
  const text = await response.text();
  let result: ApiResponse;
  try {
    result = JSON.parse(text) as ApiResponse;
  } catch {
    result = { message: "The API returned a non-JSON response. Check that the backend is running on port 3001." };
  }
  return { ok: response.ok, status: response.status, result };
}

function authHeaders(token = getToken()): HeadersInit {
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function getToken(): string | null {
  return localStorage.getItem("vvToken");
}

function clearSession(): void {
  localStorage.removeItem("vvUser");
  localStorage.removeItem("vvToken");
}

function saveUser(user: PublicUser): void {
  localStorage.setItem("vvUser", JSON.stringify(user));
}

function Message({ text, success = false }: { text: string; success?: boolean }) {
  if (!text) return null;
  return <p className={success ? "notice success" : "notice error"} role="status">{text}</p>;
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  return getToken() ? <>{children}</> : <Navigate to="/login" replace />;
}

function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="auth-layout">
      <section className="auth-brand">
        <div className="brand-lockup"><span className="brand-mark">V</span><span>VV Campus</span></div>
        <div>
          <p className="eyebrow">YOUR CAMPUS, CONNECTED</p>
          <h1>Everything you need for your student journey.</h1>
          <p className="brand-copy">One secure place for your classes, attendance, results and college updates.</p>
        </div>
        <p className="brand-footnote">A smarter way to stay on top of campus life.</p>
      </section>
      <section className="auth-panel">{children}</section>
    </main>
  );
}

function LoginPage() {
  const navigate = useNavigate();
  const [signupMode, setSignupMode] = useState(false);
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submitLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const credentials: LoginBody = {
      email: String(form.get("email") ?? ""),
      password: String(form.get("password") ?? ""),
    };
    setBusy(true);
    setMessage("");
    try {
      const { ok, result } = await apiRequest("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(credentials),
      });
      if (!ok || !result.user || !result.token) {
        setMessage(result.message || "Could not login. Please try again.");
        return;
      }
      saveUser(result.user);
      localStorage.setItem("vvToken", result.token);
      navigate(result.user.role === "admin" ? "/admin" : "/dashboard");
    } catch {
      setMessage("Cannot reach the server. Check that the backend is running.");
    } finally {
      setBusy(false);
    }
  }

  async function submitSignup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const signup: SignupBody = {
      name: String(form.get("name") ?? ""),
      usn: String(form.get("usn") ?? ""),
      dept: String(form.get("branch") ?? ""),
      semester: Number(form.get("semester")),
      email: String(form.get("email") ?? ""),
      password: String(form.get("password") ?? ""),
    };
    setBusy(true);
    setMessage("");
    try {
      const { ok, result } = await apiRequest("/api/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(signup),
      });
      if (!ok) {
        setMessage(result.message || "Could not create your account.");
        return;
      }
      formElement.reset();
      setSignupMode(false);
      setSuccess(true);
      setMessage("Account created. Login to view your student portal.");
    } catch {
      setMessage("Cannot reach the server. Check that the backend is running.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout>
      <div className="auth-card">
        <div className="mobile-brand"><span className="brand-mark">V</span> VV Campus</div>
        <p className="eyebrow">{signupMode ? "JOIN YOUR CAMPUS" : "WELCOME BACK"}</p>
        <h2>{signupMode ? "Create your account" : "Sign in to your portal"}</h2>
        <p className="auth-subtitle">
          {signupMode ? "Enter your student details to get started." : "Your campus life, all in one place."}
        </p>
        <div className="tabs" role="tablist" aria-label="Account access">
          <button className={`tab${!signupMode ? " active" : ""}`} type="button" role="tab" aria-selected={!signupMode} onClick={() => { setSignupMode(false); setMessage(""); }}>
            Sign in
          </button>
          <button className={`tab${signupMode ? " active" : ""}`} type="button" role="tab" aria-selected={signupMode} onClick={() => { setSignupMode(true); setMessage(""); }}>
            Create account
          </button>
        </div>
        {signupMode ? (
          <form className="form-stack" onSubmit={submitSignup}>
            <label htmlFor="signupName">Full name</label>
            <input id="signupName" name="name" autoComplete="name" placeholder="e.g. Aanya Rao" maxLength={100} required />
            <div className="form-row">
              <div><label htmlFor="signupUsn">Student USN</label><input id="signupUsn" name="usn" placeholder="e.g. 1VV24CS001" minLength={4} maxLength={20} required /></div>
              <div><label htmlFor="signupSemester">Semester</label><select id="signupSemester" name="semester" defaultValue="" required><option value="" disabled>Select</option>{Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}</select></div>
            </div>
            <label htmlFor="signupBranch">Branch</label>
            <input id="signupBranch" name="branch" placeholder="e.g. Computer Science" maxLength={100} required />
            <label htmlFor="signupEmail">College email</label>
            <input id="signupEmail" name="email" type="email" autoComplete="email" placeholder="you@college.edu" required />
            <label htmlFor="signupPassword">Password</label>
            <input id="signupPassword" name="password" type="password" autoComplete="new-password" minLength={8} placeholder="At least 8 characters" required />
            <button className="btn" type="submit" disabled={busy}>{busy ? "Creating account..." : "Create account"}</button>
          </form>
        ) : (
          <form className="form-stack" onSubmit={submitLogin}>
            <label htmlFor="loginEmail">Email address</label>
            <input id="loginEmail" name="email" type="email" autoComplete="email" placeholder="you@college.edu" required />
            <div className="password-label"><label htmlFor="loginPassword">Password</label><Link to="/forgot-password">Forgot password?</Link></div>
            <input id="loginPassword" name="password" type="password" autoComplete="current-password" placeholder="Enter your password" required />
            <button className="btn" type="submit" disabled={busy}>{busy ? "Signing in..." : "Sign in"}</button>
          </form>
        )}
        <Message text={message} success={success} />
        <p className="auth-terms">Secure access for VV Campus students and staff.</p>
      </div>
    </AuthLayout>
  );
}

function ForgotPasswordPage() {
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get("email") ?? "");
    setBusy(true);
    setMessage("");
    try {
      const { ok, result } = await apiRequest("/api/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      setMessage(result.message);
      setSuccess(ok);
    } catch {
      setMessage("Cannot reach the server. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <AuthLayout>
      <div className="auth-card">
        <div className="mobile-brand"><span className="brand-mark">V</span> VV Campus</div>
        <p className="eyebrow">ACCOUNT RECOVERY</p>
        <h2>Forgot your password?</h2>
        <p className="auth-subtitle">Enter your account email and we’ll send a secure reset link.</p>
        <form className="form-stack" onSubmit={submit}>
          <label htmlFor="resetEmail">Email address</label>
          <input id="resetEmail" name="email" type="email" autoComplete="email" placeholder="you@college.edu" required />
          <button className="btn" type="submit" disabled={busy}>{busy ? "Sending link..." : "Send reset link"}</button>
        </form>
        <Message text={message} success={success} />
        <Link className="back-link" to="/login">← Back to sign in</Link>
      </div>
    </AuthLayout>
  );
}

function ResetPasswordPage() {
  const navigate = useNavigate();
  const token = useMemo(() => new URLSearchParams(window.location.search).get("token") ?? "", []);
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const password = String(values.get("password") ?? "");
    const confirmation = String(values.get("confirmation") ?? "");
    if (password !== confirmation) {
      setMessage("The passwords do not match.");
      setSuccess(false);
      return;
    }
    setBusy(true);
    try {
      const { ok, result } = await apiRequest("/api/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      setMessage(result.message);
      setSuccess(ok);
      if (ok) window.setTimeout(() => navigate("/login"), 1300);
    } catch {
      setMessage("Cannot reach the server. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <AuthLayout>
      <div className="auth-card">
        <div className="mobile-brand"><span className="brand-mark">V</span> VV Campus</div>
        <p className="eyebrow">SECURE YOUR ACCOUNT</p>
        <h2>Choose a new password</h2>
        <p className="auth-subtitle">Reset links expire after 15 minutes.</p>
        <form className="form-stack" onSubmit={submit}>
          <label htmlFor="newPassword">New password</label>
          <input id="newPassword" name="password" type="password" autoComplete="new-password" minLength={8} required />
          <label htmlFor="confirmation">Confirm new password</label>
          <input id="confirmation" name="confirmation" type="password" autoComplete="new-password" minLength={8} required />
          <button className="btn" type="submit" disabled={busy || !token}>{busy ? "Updating..." : "Reset password"}</button>
        </form>
        {!token && <Message text="This reset link is incomplete. Request a new one." />}
        <Message text={message} success={success} />
        <Link className="back-link" to="/login">← Back to sign in</Link>
      </div>
    </AuthLayout>
  );
}

function PortalLayout({ children, user, admin = false, onLogout }: {
  children: React.ReactNode;
  user?: PublicUser | null;
  admin?: boolean;
  onLogout?: () => void;
}) {
  return (
    <div className="portal">
      <aside className="sidebar">
        <Link className="brand-lockup" to={admin ? "/admin" : "/dashboard"}><span className="brand-mark">V</span><span>VV Campus</span></Link>
        <p className="side-label">{admin ? "ADMINISTRATION" : "STUDENT SPACE"}</p>
        <nav className="side-nav">
          <Link to={admin ? "/admin" : "/dashboard"} className="side-link">{admin ? "▦" : "⌂"}<span>{admin ? "Overview" : "Dashboard"}</span></Link>
          {!admin && <Link to="/profile" className="side-link"><span>◉</span><span>My profile</span></Link>}
          {!admin && <Link to="/password" className="side-link"><span>▣</span><span>Security</span></Link>}
          {admin && user?.role !== "admin" && <Link to="/admin/setup" className="side-link"><span>⚙</span><span>Admin setup</span></Link>}
        </nav>
        <div className="sidebar-bottom">
          <div className="mini-profile">
            {user?.profileImage ? <img src={user.profileImage} alt="" /> : <span className="avatar-placeholder">{user?.name?.slice(0, 1) ?? "V"}</span>}
            <div><strong>{user?.name ?? (admin ? "Administrator" : "Student")}</strong><small>{admin ? "Administrator" : user?.usn ?? "Student"}</small></div>
          </div>
          <button className="side-link logout-link" type="button" onClick={onLogout}><span>↪</span><span>Sign out</span></button>
        </div>
      </aside>
      <main className="portal-main">{children}</main>
    </div>
  );
}

function usePortalUser(navigate: ReturnType<typeof useNavigate>) {
  const token = getToken()!;
  const [user, setUser] = useState<PublicUser | null>(null);
  const [loadError, setLoadError] = useState("");
  useEffect(() => {
    let active = true;
    void apiRequest("/api/profile", { headers: authHeaders(token) })
      .then(({ ok, status, result }) => {
        if (status === 401) {
          clearSession();
          navigate("/login", { replace: true });
          return;
        }
        if (!ok || !result.user) {
          setLoadError(result.message || "Could not load your account.");
          return;
        }
        if (active) {
          setUser(result.user);
          saveUser(result.user);
        }
      })
      .catch(() => setLoadError("Cannot reach the server. Please try again."));
    return () => { active = false; };
  }, [navigate, token]);
  return { user, setUser, loadError, token };
}

function useLogout(navigate: ReturnType<typeof useNavigate>) {
  return async function logout() {
    const token = getToken();
    try {
      if (token) {
        const { ok, result } = await apiRequest("/api/logout", {
          method: "DELETE",
          headers: authHeaders(token),
        });
        if (!ok) window.alert(result.message || "Could not revoke your server session.");
      }
    } catch {
      window.alert("Could not contact the server to revoke your session. It may remain active until it expires.");
    } finally {
      clearSession();
      navigate("/login", { replace: true });
    }
  };
}

function DashboardPage() {
  const navigate = useNavigate();
  const { user, loadError, token } = usePortalUser(navigate);
  const logout = useLogout(navigate);
  const [academic, setAcademic] = useState<AcademicData | null>(null);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    if (user?.role === "admin") navigate("/admin", { replace: true });
  }, [navigate, user]);

  useEffect(() => {
    let active = true;
    void Promise.all([
      apiRequest("/api/academic", { headers: authHeaders(token) }),
      apiRequest("/api/announcements", { headers: authHeaders(token) }),
    ]).then(([academicResult, announcementResult]) => {
      if (!active) return;
      if (academicResult.status === 401 || announcementResult.status === 401) {
        clearSession();
        navigate("/login", { replace: true });
        return;
      }
      if (academicResult.ok && academicResult.result.academic) setAcademic(academicResult.result.academic);
      else setError(academicResult.result.message || "Academic data could not be loaded.");
      if (announcementResult.ok) setAnnouncements(announcementResult.result.announcements ?? []);
      else setError(announcementResult.result.message || "Announcements could not be loaded.");
    }).catch(() => setError("Cannot load your student information. Check your connection."));
    return () => { active = false; };
  }, [navigate, token]);

  const percentage = academic?.attendance.total
    ? Math.round((academic.attendance.attended / academic.attendance.total) * 100)
    : 0;
  const internalResults = academic?.results.filter((result) => result.exam === "internal") ?? [];
  const semesterResults = academic?.results.filter((result) => result.exam === "semester") ?? [];
  const dayOrder = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const periods = [...(academic?.timetable ?? [])].sort(
    (left, right) =>
      dayOrder.indexOf(left.day) - dayOrder.indexOf(right.day) ||
      left.startTime.localeCompare(right.startTime)
  );

  return (
    <PortalLayout user={user} onLogout={() => { void logout(); }}>
      <header className="page-header">
        <div><p className="eyebrow">STUDENT PORTAL</p><h1>Your dashboard</h1><p className="muted">A clear view of your campus progress and what’s next.</p></div>
        <Link className="header-profile" to="/profile">{user?.profileImage ? <img src={user.profileImage} alt="" /> : <span>{user?.name?.slice(0, 1) ?? "…"}</span>}<span>My profile</span></Link>
      </header>
      {(loadError || error) && <Message text={loadError || error} />}
      <section className="welcome-banner">
        <div><p className="eyebrow light">YOUR CAMPUS, YOUR PROGRESS</p><h2>Welcome back, {user?.name?.split(" ")[0] ?? "student"}!</h2><p>{user?.dept ?? "Your branch"}{user?.semester ? ` · Semester ${user.semester}` : ""}{user?.usn ? ` · ${user.usn}` : ""}</p></div>
        <div className="welcome-icon" aria-hidden="true">✦</div>
      </section>
      <section className="stat-grid" aria-label="Student summary">
        <article className="stat-card"><span className="stat-icon violet">◉</span><div><span className="stat-label">Attendance</span><strong>{percentage}%</strong><small>{academic?.attendance.attended ?? 0} of {academic?.attendance.total ?? 0} classes attended</small></div><div className="progress-track"><span style={{ width: `${percentage}%` }} /></div></article>
        <article className="stat-card"><span className="stat-icon peach">▤</span><div><span className="stat-label">Internal marks</span><strong>{internalResults.length}</strong><small>Subjects with marks recorded</small></div></article>
        <article className="stat-card"><span className="stat-icon blue">▣</span><div><span className="stat-label">Semester results</span><strong>{semesterResults.length}</strong><small>Subjects with results recorded</small></div></article>
      </section>
      <div className="content-grid">
        <section className="panel results-panel">
          <div className="section-heading"><div><p className="eyebrow">ACADEMICS</p><h2>Results</h2></div><span className="pill">{academic?.results.length ?? 0} subjects</span></div>
          <div className="result-columns">
            <div><h3>Internal assessment</h3>{internalResults.length ? internalResults.map((item, index) => <div className="result-row" key={`i-${index}`}><span>{item.subject}</span><strong>{item.marks}<small> / {item.maxMarks}</small></strong></div>) : <p className="empty-state">Internal marks will appear here when published.</p>}</div>
            <div><h3>Semester examination</h3>{semesterResults.length ? semesterResults.map((item, index) => <div className="result-row" key={`s-${index}`}><span>{item.subject}</span><strong>{item.marks}<small> / {item.maxMarks}</small></strong></div>) : <p className="empty-state">Semester results will appear here when published.</p>}</div>
          </div>
        </section>
        <section className="panel timetable-panel">
          <div className="section-heading"><div><p className="eyebrow">TODAY & THIS WEEK</p><h2>Class timetable</h2></div><span className="pill">{periods.length} classes</span></div>
          {periods.length ? <div className="timetable-list">{periods.map((item, index) => <article className="class-row" key={`${item.day}-${item.startTime}-${index}`}><time>{item.startTime}<small>{item.endTime}</small></time><span className="class-marker" /><div><strong>{item.subject}</strong><small>{item.day}{item.room ? ` · ${item.room}` : ""}</small></div></article>)}</div> : <p className="empty-state">Your class schedule will show here when it’s added by your college.</p>}
        </section>
      </div>
      <section className="panel announcement-panel">
        <div className="section-heading"><div><p className="eyebrow">CAMPUS UPDATES</p><h2>Announcements</h2></div><span className="pill">{announcements.length} updates</span></div>
        {announcements.length ? <div className="announcement-list">{announcements.map((item) => <article className="announcement" key={item.id}><span className="announcement-icon">✦</span><div><h3>{item.title}</h3><p>{item.body}</p><small>{new Date(item.createdAt).toLocaleString()}</small></div></article>)}</div> : <p className="empty-state">No announcements yet. New college updates will appear here.</p>}
      </section>
      <footer className="portal-footer">VV Campus · Your student portal</footer>
    </PortalLayout>
  );
}

function ProfilePage() {
  const navigate = useNavigate();
  const { user, setUser, loadError, token } = usePortalUser(navigate);
  const logout = useLogout(navigate);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [profileImage, setProfileImage] = useState<string>();
  const [imageUpdate, setImageUpdate] = useState<string | null | undefined>();
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user) return;
    setName(user.name);
    setEmail(user.email);
    setPhone(user.phone ?? "");
    setProfileImage(user.profileImage);
  }, [user]);

  async function chooseImage(event: FormEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 2 * 1024 * 1024) {
      input.value = "";
      setMessage("Choose a PNG, JPEG, or WebP image no larger than 2 MB.");
      setSuccess(false);
      return;
    }
    try {
      const image = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.addEventListener("load", () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Could not read the selected image.")));
        reader.addEventListener("error", () => reject(new Error("Could not read the selected image.")));
        reader.readAsDataURL(file);
      });
      setProfileImage(image);
      setImageUpdate(image);
      setMessage("");
    } catch {
      setMessage("Could not read the selected image.");
      setSuccess(false);
    }
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const updates: ProfileUpdateBody = { name: name.trim(), email: email.trim(), phone: phone.trim() };
    if (imageUpdate !== undefined) updates.profileImage = imageUpdate;
    setBusy(true);
    setMessage("");
    try {
      const { ok, status, result } = await apiRequest("/api/profile", {
        method: "PATCH",
        headers: { ...authHeaders(token), "Content-Type": "application/json" },
        body: JSON.stringify(updates),
      });
      if (status === 401) {
        clearSession();
        navigate("/login", { replace: true });
        return;
      }
      if (!ok || !result.user) {
        setMessage(result.message || "Could not update your profile.");
        return;
      }
      setUser(result.user);
      saveUser(result.user);
      setSuccess(true);
      setMessage("Profile updated.");
    } catch {
      setMessage("Could not reach the server. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteAccount() {
    if (!window.confirm("Permanently delete your account and student data?")) return;
    try {
      const { ok, result } = await apiRequest("/api/account", {
        method: "DELETE",
        headers: authHeaders(token),
      });
      if (!ok) {
        setMessage(result.message || "Could not delete your account.");
        setSuccess(false);
        return;
      }
      clearSession();
      navigate("/login", { replace: true });
    } catch {
      setMessage("Could not confirm account deletion. Check your connection and try again.");
      setSuccess(false);
    }
  }

  return (
    <PortalLayout user={user} onLogout={() => { void logout(); }}>
      <header className="page-header"><div><p className="eyebrow">YOUR DETAILS</p><h1>Student profile</h1><p className="muted">Keep your contact details and profile photo up to date.</p></div><Link className="back-link" to="/dashboard">← Dashboard</Link></header>
      {loadError && <Message text={loadError} />}
      <section className="panel profile-panel">
        <form className="profile-form" onSubmit={saveProfile}>
          <div className="profile-photo-area">
            {profileImage ? <img className="profile-photo" src={profileImage} alt="Student profile" /> : <span className="profile-photo initials">{name.slice(0, 1) || "S"}</span>}
            <div><label className="upload-label" htmlFor="profileImage">Upload photo</label><input className="file-input" id="profileImage" type="file" accept="image/png,image/jpeg,image/webp" onInput={chooseImage} /><small>PNG, JPG or WebP · up to 2 MB</small></div>
            {profileImage && <button className="text-button danger-text" type="button" onClick={() => { setProfileImage(undefined); setImageUpdate(null); const input = document.getElementById("profileImage") as HTMLInputElement | null; if (input) input.value = ""; }}>Remove</button>}
          </div>
          <div className="profile-fields">
            <div className="form-row"><div><label htmlFor="profileName">Full name</label><input id="profileName" value={name} onChange={(event) => setName(event.target.value)} maxLength={100} required /></div><div><label htmlFor="profileUsn">USN</label><input id="profileUsn" value={user?.usn ?? "Not added"} readOnly /></div></div>
            <div className="form-row"><div><label htmlFor="profileBranch">Branch</label><input id="profileBranch" value={user?.dept ?? "Not added"} readOnly /></div><div><label htmlFor="profileSemester">Semester</label><input id="profileSemester" value={user?.semester ?? "Not added"} readOnly /></div></div>
            <label htmlFor="profileEmail">Email address</label><input id="profileEmail" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
            <label htmlFor="profilePhone">Phone number <span className="optional">(optional)</span></label><input id="profilePhone" type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} autoComplete="tel" />
          </div>
          <div className="form-actions"><button className="btn compact" type="submit" disabled={busy}>{busy ? "Saving..." : "Save changes"}</button><Link className="cancel-link" to="/dashboard">Cancel</Link></div>
        </form>
        <Message text={message} success={success} />
      </section>
      <section className="panel danger-panel">
        <div><h2>Delete account</h2><p>This permanently removes your account, sessions, and student records.</p></div>
        <button className="danger-outline" type="button" onClick={() => { void deleteAccount(); }}>Delete my account</button>
      </section>
    </PortalLayout>
  );
}

function PasswordPage() {
  const navigate = useNavigate();
  const { user, loadError, token } = usePortalUser(navigate);
  const logout = useLogout(navigate);
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);
  const [busy, setBusy] = useState(false);
  async function updatePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const currentPassword = String(values.get("currentPassword") ?? "");
    const newPassword = String(values.get("newPassword") ?? "");
    const confirmation = String(values.get("confirmation") ?? "");
    if (newPassword !== confirmation) {
      setMessage("The new passwords do not match.");
      setSuccess(false);
      return;
    }
    setBusy(true);
    try {
      const { ok, status, result } = await apiRequest("/api/profile", {
        method: "PATCH",
        headers: { ...authHeaders(token), "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      if (status === 401) {
        clearSession();
        navigate("/login", { replace: true });
        return;
      }
      setMessage(result.message);
      setSuccess(ok);
      if (ok) form.reset();
    } catch {
      setMessage("Could not reach the server. Please try again.");
      setSuccess(false);
    } finally {
      setBusy(false);
    }
  }
  return (
    <PortalLayout user={user} onLogout={() => { void logout(); }}>
      <header className="page-header"><div><p className="eyebrow">ACCOUNT SECURITY</p><h1>Change password</h1><p className="muted">Choose a strong password you don’t use elsewhere.</p></div><Link className="back-link" to="/dashboard">← Dashboard</Link></header>
      {loadError && <Message text={loadError} />}
      <section className="panel narrow-panel">
        <form className="form-stack" onSubmit={updatePassword}>
          <label htmlFor="currentPassword">Current password</label><input id="currentPassword" name="currentPassword" type="password" autoComplete="current-password" required />
          <label htmlFor="newPassword">New password</label><input id="newPassword" name="newPassword" type="password" autoComplete="new-password" minLength={8} required />
          <label htmlFor="confirmation">Confirm new password</label><input id="confirmation" name="confirmation" type="password" autoComplete="new-password" minLength={8} required />
          <p className="form-hint">Use at least 8 characters.</p>
          <button className="btn compact" type="submit" disabled={busy}>{busy ? "Updating..." : "Update password"}</button>
        </form>
        <Message text={message} success={success} />
      </section>
    </PortalLayout>
  );
}

interface StudentDraft {
  id?: string;
  name: string;
  email: string;
  usn: string;
  dept: string;
  semester: number;
  active: boolean;
  password: string;
}

const emptyStudent: StudentDraft = { name: "", email: "", usn: "", dept: "", semester: 1, active: true, password: "" };
const emptyAcademic: AcademicData = { attendance: { attended: 0, total: 0 }, results: [], timetable: [] };

function AdminPage() {
  const navigate = useNavigate();
  const { user, loadError, token } = usePortalUser(navigate);
  const logout = useLogout(navigate);
  const [students, setStudents] = useState<StudentAdminRecord[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [studentDraft, setStudentDraft] = useState<StudentDraft>(emptyStudent);
  const [academic, setAcademic] = useState<AcademicData>(emptyAcademic);
  const [announcementTitle, setAnnouncementTitle] = useState("");
  const [announcementBody, setAnnouncementBody] = useState("");
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);
  const [busy, setBusy] = useState(false);

  async function loadAdminData() {
    const [studentResult, announcementResult] = await Promise.all([
      apiRequest("/api/admin/students", { headers: authHeaders(token) }),
      apiRequest("/api/announcements", { headers: authHeaders(token) }),
    ]);
    if (studentResult.status === 401) {
      clearSession();
      navigate("/login", { replace: true });
      return;
    }
    if (studentResult.status === 403) {
      navigate("/dashboard", { replace: true });
      return;
    }
    if (!studentResult.ok) {
      setMessage(studentResult.result.message);
      return;
    }
    setStudents(studentResult.result.students ?? []);
    setAnnouncements(announcementResult.result.announcements ?? []);
    if (!selectedId) setStudentDraft(emptyStudent);
  }

  useEffect(() => {
    if (user && user.role !== "admin") navigate("/dashboard", { replace: true });
  }, [navigate, user]);

  useEffect(() => {
    if (user?.role === "admin") {
      void loadAdminData().catch(() => setMessage("Could not load admin data. Check your connection."));
    }
  }, [user, token]);

  async function selectStudent(id: string) {
    setSelectedId(id);
    const student = students.find((item) => item.id === id);
    if (!student) return;
    setStudentDraft({
      id: student.id,
      name: student.name,
      email: student.email,
      usn: student.usn ?? "",
      dept: student.dept,
      semester: student.semester ?? 1,
      active: student.active,
      password: "",
    });
    try {
      const { ok, result } = await apiRequest(`/api/admin/students/${id}/academic`, { headers: authHeaders(token) });
      if (ok) setAcademic(result.academic ?? emptyAcademic);
      else setMessage(result.message);
    } catch {
      setMessage("Could not load this student’s academic record.");
    }
  }

  async function saveStudent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    const isEditing = Boolean(studentDraft.id);
    const path = isEditing ? `/api/admin/students/${studentDraft.id}` : "/api/admin/students";
    const payload = {
      name: studentDraft.name,
      email: studentDraft.email,
      usn: studentDraft.usn,
      dept: studentDraft.dept,
      semester: studentDraft.semester,
      ...(isEditing ? {} : { password: studentDraft.password }),
    };
    try {
      const { ok, result } = await apiRequest(path, {
        method: isEditing ? "PATCH" : "POST",
        headers: { ...authHeaders(token), "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      setMessage(result.message);
      setSuccess(ok);
      if (ok) {
        const saved = result.student;
        if (saved) {
          setStudents((current) => isEditing ? current.map((item) => item.id === saved.id ? saved : item) : [...current, saved].sort((a, b) => a.name.localeCompare(b.name)));
          setSelectedId(saved.id);
          setStudentDraft({
            id: saved.id,
            name: saved.name,
            email: saved.email,
            usn: saved.usn ?? "",
            dept: saved.dept,
            semester: saved.semester ?? 1,
            active: saved.active,
            password: "",
          });
        }
      }
    } catch {
      setMessage("Could not save this student account.");
      setSuccess(false);
    } finally {
      setBusy(false);
    }
  }

  async function toggleStudentActive(student: StudentAdminRecord) {
    try {
      const { ok, result } = await apiRequest(`/api/admin/students/${student.id}`, {
        method: "PATCH",
        headers: { ...authHeaders(token), "Content-Type": "application/json" },
        body: JSON.stringify({ active: !student.active }),
      });
      if (!ok) {
        setMessage(result.message);
        setSuccess(false);
        return;
      }
      setStudents((current) => current.map((item) => item.id === student.id ? { ...item, active: !student.active } : item));
      setMessage(`Account ${student.active ? "disabled" : "enabled"}.`);
      setSuccess(true);
    } catch {
      setMessage("Could not update the account status.");
      setSuccess(false);
    }
  }

  async function deleteStudent(student: StudentAdminRecord) {
    if (!window.confirm(`Permanently delete ${student.name}'s account and academic data?`)) return;
    try {
      const { ok, result } = await apiRequest(`/api/admin/students/${student.id}`, {
        method: "DELETE",
        headers: authHeaders(token),
      });
      if (!ok) {
        setMessage(result.message);
        setSuccess(false);
        return;
      }
      setStudents((current) => current.filter((item) => item.id !== student.id));
      if (selectedId === student.id) {
        setSelectedId("");
        setStudentDraft(emptyStudent);
        setAcademic(emptyAcademic);
      }
      setMessage(result.message);
      setSuccess(true);
    } catch {
      setMessage("Could not delete the student account.");
      setSuccess(false);
    }
  }

  async function saveAcademic(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedId) return;
    setBusy(true);
    try {
      const { ok, result } = await apiRequest(`/api/admin/students/${selectedId}/academic`, {
        method: "PUT",
        headers: { ...authHeaders(token), "Content-Type": "application/json" },
        body: JSON.stringify(academic),
      });
      setMessage(result.message);
      setSuccess(ok);
      if (ok && result.academic) setAcademic(result.academic);
    } catch {
      setMessage("Could not save academic data.");
      setSuccess(false);
    } finally {
      setBusy(false);
    }
  }

  async function publishAnnouncement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      const { ok, result } = await apiRequest("/api/admin/announcements", {
        method: "POST",
        headers: { ...authHeaders(token), "Content-Type": "application/json" },
        body: JSON.stringify({ title: announcementTitle, body: announcementBody }),
      });
      setMessage(result.message);
      setSuccess(ok);
      if (ok) {
        setAnnouncements((current) => [...(result.announcements ?? []), ...current]);
        setAnnouncementTitle("");
        setAnnouncementBody("");
      }
    } catch {
      setMessage("Could not publish the announcement.");
      setSuccess(false);
    } finally {
      setBusy(false);
    }
  }

  async function deleteAnnouncement(id: string) {
    try {
      const { ok, result } = await apiRequest(`/api/admin/announcements/${id}`, {
        method: "DELETE",
        headers: authHeaders(token),
      });
      if (!ok) {
        setMessage(result.message);
        setSuccess(false);
        return;
      }
      setAnnouncements((current) => current.filter((item) => item.id !== id));
      setMessage(result.message);
      setSuccess(true);
    } catch {
      setMessage("Could not delete the announcement.");
      setSuccess(false);
    }
  }

  function addResult(exam: "internal" | "semester") {
    setAcademic((current) => ({ ...current, results: [...current.results, { exam, subject: "", marks: 0, maxMarks: 100 }] }));
  }
  function addPeriod() {
    setAcademic((current) => ({ ...current, timetable: [...current.timetable, { day: "Monday", startTime: "09:00", endTime: "10:00", subject: "", room: "" }] }));
  }

  if (user && user.role !== "admin") return <Navigate to="/dashboard" replace />;

  return (
    <PortalLayout user={user} admin onLogout={() => { void logout(); }}>
      <header className="page-header"><div><p className="eyebrow">CAMPUS CONTROL CENTER</p><h1>Admin dashboard</h1><p className="muted">Manage student accounts, academic records, and campus updates.</p></div><span className="admin-badge">ADMIN</span></header>
      {(loadError || message) && <Message text={loadError || message} success={!loadError && success} />}
      <section className="admin-summary"><article><span>Total students</span><strong>{students.length}</strong></article><article><span>Active accounts</span><strong>{students.filter((item) => item.active).length}</strong></article><article><span>Announcements</span><strong>{announcements.length}</strong></article></section>
      <section className="panel admin-panel">
        <div className="section-heading"><div><p className="eyebrow">STUDENT DIRECTORY</p><h2>Student accounts</h2></div><button className="secondary-btn" type="button" onClick={() => { setSelectedId(""); setStudentDraft(emptyStudent); setAcademic(emptyAcademic); setMessage(""); }}>＋ Add student</button></div>
        <div className="admin-directory">
          <div className="student-list">{students.length ? students.map((student) => <article className={`student-list-item${selectedId === student.id ? " selected" : ""}`} key={student.id}><button className="student-select" type="button" onClick={() => { void selectStudent(student.id); }}><span className="avatar-placeholder small">{student.name.slice(0, 1)}</span><span><strong>{student.name}</strong><small>{student.usn || student.email}</small></span></button><span className={`status-pill${student.active ? " active" : ""}`}>{student.active ? "Active" : "Disabled"}</span></article>) : <p className="empty-state">No student accounts yet.</p>}</div>
          <form className="student-edit-form" onSubmit={saveStudent}>
            <h3>{studentDraft.id ? "Edit student account" : "Create student account"}</h3>
            <div className="form-row"><div><label htmlFor="adminStudentName">Full name</label><input id="adminStudentName" value={studentDraft.name} onChange={(event) => setStudentDraft({ ...studentDraft, name: event.target.value })} maxLength={100} required /></div><div><label htmlFor="adminStudentUsn">USN</label><input id="adminStudentUsn" value={studentDraft.usn} onChange={(event) => setStudentDraft({ ...studentDraft, usn: event.target.value })} minLength={4} maxLength={20} required /></div></div>
            <div className="form-row"><div><label htmlFor="adminStudentEmail">Email</label><input id="adminStudentEmail" type="email" value={studentDraft.email} onChange={(event) => setStudentDraft({ ...studentDraft, email: event.target.value })} required /></div><div><label htmlFor="adminStudentSemester">Semester</label><select id="adminStudentSemester" value={studentDraft.semester} onChange={(event) => setStudentDraft({ ...studentDraft, semester: Number(event.target.value) })}>{Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}</select></div></div>
            <label htmlFor="adminStudentBranch">Branch</label><input id="adminStudentBranch" value={studentDraft.dept} onChange={(event) => setStudentDraft({ ...studentDraft, dept: event.target.value })} maxLength={100} required />
            {!studentDraft.id && <><label htmlFor="adminStudentPassword">Initial password</label><input id="adminStudentPassword" type="password" value={studentDraft.password} onChange={(event) => setStudentDraft({ ...studentDraft, password: event.target.value })} minLength={8} required /></>}
            <div className="form-actions"><button className="btn compact" type="submit" disabled={busy}>{busy ? "Saving..." : studentDraft.id ? "Save student" : "Create student"}</button>{studentDraft.id && <><button className="secondary-btn" type="button" onClick={() => { const student = students.find((item) => item.id === studentDraft.id); if (student) void toggleStudentActive(student); }}>{studentDraft.active ? "Disable account" : "Enable account"}</button><button className="text-button danger-text" type="button" onClick={() => { const student = students.find((item) => item.id === studentDraft.id); if (student) void deleteStudent(student); }}>Delete</button></>}</div>
          </form>
        </div>
      </section>
      <section className="panel admin-panel">
        <div className="section-heading"><div><p className="eyebrow">STUDENT PERFORMANCE</p><h2>Attendance, results & timetable</h2></div></div>
        {!studentDraft.id ? <p className="empty-state">Select a student above to manage their academic record.</p> : (
          <form className="academic-editor" onSubmit={saveAcademic}>
            <h3>Attendance</h3>
            <div className="form-row attendance-fields"><div><label htmlFor="attended">Classes attended</label><input id="attended" type="number" min={0} max={10000} value={academic.attendance.attended} onChange={(event) => setAcademic({ ...academic, attendance: { ...academic.attendance, attended: Number(event.target.value) } })} /></div><div><label htmlFor="totalClasses">Total classes</label><input id="totalClasses" type="number" min={academic.attendance.attended} max={10000} value={academic.attendance.total} onChange={(event) => setAcademic({ ...academic, attendance: { ...academic.attendance, total: Number(event.target.value) } })} /></div></div>
            <div className="editor-heading"><h3>Results</h3><div><button className="secondary-btn" type="button" onClick={() => addResult("internal")}>＋ Internal</button><button className="secondary-btn" type="button" onClick={() => addResult("semester")}>＋ Semester</button></div></div>
            {academic.results.map((result, index) => <div className="editable-row" key={`result-${index}`}><select aria-label="Exam type" value={result.exam} onChange={(event) => setAcademic({ ...academic, results: academic.results.map((item, i) => i === index ? { ...item, exam: event.target.value as "internal" | "semester" } : item) })}><option value="internal">Internal</option><option value="semester">Semester</option></select><input aria-label="Subject" placeholder="Subject" value={result.subject} onChange={(event) => setAcademic({ ...academic, results: academic.results.map((item, i) => i === index ? { ...item, subject: event.target.value } : item) })} required /><input aria-label="Marks" type="number" min={0} value={result.marks} onChange={(event) => setAcademic({ ...academic, results: academic.results.map((item, i) => i === index ? { ...item, marks: Number(event.target.value) } : item) })} /><input aria-label="Maximum marks" type="number" min={1} value={result.maxMarks} onChange={(event) => setAcademic({ ...academic, results: academic.results.map((item, i) => i === index ? { ...item, maxMarks: Number(event.target.value) } : item) })} /><button className="icon-button danger-text" type="button" aria-label="Remove result" onClick={() => setAcademic({ ...academic, results: academic.results.filter((_, i) => i !== index) })}>×</button></div>)}
            <div className="editor-heading"><h3>Weekly timetable</h3><button className="secondary-btn" type="button" onClick={addPeriod}>＋ Add class</button></div>
            {academic.timetable.map((period, index) => <div className="editable-row timetable-edit-row" key={`period-${index}`}><select aria-label="Day" value={period.day} onChange={(event) => setAcademic({ ...academic, timetable: academic.timetable.map((item, i) => i === index ? { ...item, day: event.target.value } : item) })}>{["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map((day) => <option key={day}>{day}</option>)}</select><input aria-label="Subject" placeholder="Subject" value={period.subject} onChange={(event) => setAcademic({ ...academic, timetable: academic.timetable.map((item, i) => i === index ? { ...item, subject: event.target.value } : item) })} required /><input aria-label="Start time" type="time" value={period.startTime} onChange={(event) => setAcademic({ ...academic, timetable: academic.timetable.map((item, i) => i === index ? { ...item, startTime: event.target.value } : item) })} /><input aria-label="End time" type="time" value={period.endTime} onChange={(event) => setAcademic({ ...academic, timetable: academic.timetable.map((item, i) => i === index ? { ...item, endTime: event.target.value } : item) })} /><input aria-label="Room" placeholder="Room" value={period.room} onChange={(event) => setAcademic({ ...academic, timetable: academic.timetable.map((item, i) => i === index ? { ...item, room: event.target.value } : item) })} /><button className="icon-button danger-text" type="button" aria-label="Remove class" onClick={() => setAcademic({ ...academic, timetable: academic.timetable.filter((_, i) => i !== index) })}>×</button></div>)}
            <button className="btn compact" type="submit" disabled={busy}>{busy ? "Saving..." : "Save academic record"}</button>
          </form>
        )}
      </section>
      <section className="panel admin-panel">
        <div className="section-heading"><div><p className="eyebrow">CAMPUS COMMUNICATION</p><h2>Announcements</h2></div></div>
        <form className="announcement-form" onSubmit={publishAnnouncement}>
          <label htmlFor="announcementTitle">Title</label><input id="announcementTitle" value={announcementTitle} onChange={(event) => setAnnouncementTitle(event.target.value)} maxLength={120} required />
          <label htmlFor="announcementBody">Message</label><textarea id="announcementBody" value={announcementBody} onChange={(event) => setAnnouncementBody(event.target.value)} maxLength={2000} rows={3} required />
          <button className="btn compact" type="submit" disabled={busy}>{busy ? "Publishing..." : "Publish announcement"}</button>
        </form>
        <div className="admin-announcements">{announcements.map((item) => <article key={item.id}><div><strong>{item.title}</strong><p>{item.body}</p></div><button className="text-button danger-text" type="button" onClick={() => { void deleteAnnouncement(item.id); }}>Delete</button></article>)}</div>
      </section>
      <footer className="portal-footer">VV Campus administration</footer>
    </PortalLayout>
  );
}

function AdminSetupPage() {
  const navigate = useNavigate();
  const { user, loadError, token } = usePortalUser(navigate);
  const logout = useLogout(navigate);
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const setupKey = String(new FormData(event.currentTarget).get("setupKey") ?? "");
    setBusy(true);
    try {
      const { ok, result } = await apiRequest("/api/admin/bootstrap", {
        method: "POST",
        headers: { ...authHeaders(token), "Content-Type": "application/json" },
        body: JSON.stringify({ setupKey }),
      });
      setMessage(result.message);
      setSuccess(ok);
      if (ok && result.user) {
        saveUser(result.user);
        window.setTimeout(() => navigate("/admin"), 700);
      }
    } catch {
      setMessage("Could not reach the server. Please try again.");
      setSuccess(false);
    } finally {
      setBusy(false);
    }
  }
  return (
    <PortalLayout user={user} admin onLogout={() => { void logout(); }}>
      <header className="page-header"><div><p className="eyebrow">ONE-TIME SECURITY STEP</p><h1>Set up administrator</h1><p className="muted">Use the setup key configured by your system administrator.</p></div><Link className="back-link" to="/admin">← Admin dashboard</Link></header>
      {loadError && <Message text={loadError} />}
      <section className="panel narrow-panel">
        <p className="setup-note">This one-time action grants administrator access to the account matching the server’s <code>ADMIN_EMAIL</code>. Keep the setup key private.</p>
        <form className="form-stack" onSubmit={submit}>
          <label htmlFor="setupKey">Administrator setup key</label><input id="setupKey" name="setupKey" type="password" autoComplete="off" required />
          <button className="btn compact" type="submit" disabled={busy}>{busy ? "Setting up..." : "Set up administrator"}</button>
        </form>
        <Message text={message} success={success} />
      </section>
    </PortalLayout>
  );
}

function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/dashboard" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
      <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
      <Route path="/password" element={<ProtectedRoute><PasswordPage /></ProtectedRoute>} />
      <Route path="/admin" element={<ProtectedRoute><AdminPage /></ProtectedRoute>} />
      <Route path="/admin/setup" element={<ProtectedRoute><AdminSetupPage /></ProtectedRoute>} />
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}

export default App;
