import { useEffect, useState, type FormEvent } from "react";
import {
  Link,
  Navigate,
  Route,
  Routes,
  useNavigate,
} from "react-router-dom";
import type {
  ApiResponse,
  LoginBody,
  ProfileUpdateBody,
  PublicUser,
  SignupBody,
} from "../../shared/types";

const API_BASE_URL = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");

async function apiRequest(
  path: string,
  init: RequestInit = {}
): Promise<{ ok: boolean; status: number; result: ApiResponse }> {
  const response = await fetch(`${API_BASE_URL}${path}`, init);
  const result = (await response.json()) as ApiResponse;
  return { ok: response.ok, status: response.status, result };
}

function authHeaders(token: string): HeadersInit {
  return { Authorization: `Bearer ${token}` };
}

function clearSession(): void {
  localStorage.removeItem("vvUser");
  localStorage.removeItem("vvToken");
}

function getToken(): string | null {
  return localStorage.getItem("vvToken");
}

function Message({ text, success = false }: { text: string; success?: boolean }) {
  return (
    <p className={text ? (success ? "success" : "error") : ""} role="status" aria-live="polite">
      {text}
    </p>
  );
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  return getToken() ? <>{children}</> : <Navigate to="/login" replace />;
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
    try {
      const { ok, result } = await apiRequest("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(credentials),
      });
      setMessage(result.message);
      setSuccess(ok);
      if (ok && result.user && result.token) {
        const user: PublicUser = {
          id: result.user.id,
          name: result.user.name,
          email: result.user.email,
          dept: result.user.dept,
        };
        localStorage.setItem("vvUser", JSON.stringify(user));
        localStorage.setItem("vvToken", result.token);
        navigate("/dashboard");
      } else if (ok) {
        setMessage("Login response did not include a session. Please try again.");
        setSuccess(false);
      }
    } catch {
      setMessage("Cannot reach the server. Is it running?");
      setSuccess(false);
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
      dept: String(form.get("dept") ?? ""),
      email: String(form.get("email") ?? ""),
      password: String(form.get("password") ?? ""),
    };

    setBusy(true);
    try {
      const { ok, result } = await apiRequest("/api/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(signup),
      });
      setMessage(result.message);
      setSuccess(ok);
      if (ok) {
        formElement.reset();
        window.setTimeout(() => {
          setSignupMode(false);
          setMessage("Account created. Please login.");
          setSuccess(true);
        }, 1200);
      }
    } catch {
      setMessage("Cannot reach the server. Is it running?");
      setSuccess(false);
    } finally {
      setBusy(false);
    }
  }

  function switchMode(signup: boolean) {
    setSignupMode(signup);
    setMessage("");
  }

  return (
    <main className="card">
      <h1>VV Login</h1>
      <div className="tabs" role="tablist" aria-label="Account access">
        <button
          className={`tab${signupMode ? "" : " active"}`}
          type="button"
          role="tab"
          aria-selected={!signupMode}
          onClick={() => switchMode(false)}
        >
          Login
        </button>
        <button
          className={`tab${signupMode ? " active" : ""}`}
          type="button"
          role="tab"
          aria-selected={signupMode}
          onClick={() => switchMode(true)}
        >
          Sign Up
        </button>
      </div>

      {signupMode ? (
        <form onSubmit={submitSignup}>
          <label htmlFor="signupName">Full Name</label>
          <input id="signupName" name="name" type="text" placeholder="Your name" autoComplete="name" required />
          <label htmlFor="signupDept">Department</label>
          <input id="signupDept" name="dept" type="text" placeholder="CSE" required />
          <label htmlFor="signupEmail">Email</label>
          <input id="signupEmail" name="email" type="email" placeholder="you@example.com" autoComplete="email" required />
          <label htmlFor="signupPassword">Password</label>
          <input id="signupPassword" name="password" type="password" placeholder="At least 6 characters" minLength={6} autoComplete="new-password" required />
          <button className="btn" type="submit" disabled={busy}>
            {busy ? "Creating account..." : "Create Account"}
          </button>
        </form>
      ) : (
        <form onSubmit={submitLogin}>
          <label htmlFor="loginEmail">Email</label>
          <input id="loginEmail" name="email" type="email" placeholder="you@example.com" autoComplete="email" required />
          <label htmlFor="loginPassword">Password</label>
          <input id="loginPassword" name="password" type="password" placeholder="Your password" autoComplete="current-password" required />
          <button className="btn" type="submit" disabled={busy}>
            {busy ? "Logging in..." : "Login"}
          </button>
        </form>
      )}
      <Message text={message} success={success} />
    </main>
  );
}

function DashboardPage() {
  const navigate = useNavigate();
  const token = getToken()!;
  const [user, setUser] = useState<PublicUser | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [message, setMessage] = useState("");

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
          setMessage(result.message || "Could not load profile.");
          return;
        }
        if (active) setUser(result.user);
      })
      .catch(() => setMessage("Cannot reach the server. Please try again."));
    return () => {
      active = false;
    };
  }, [navigate, token]);

  useEffect(() => {
    function closeMenu(event: MouseEvent) {
      if (!(event.target instanceof Element) || !event.target.closest(".profile-nav")) {
        setMenuOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setMenuOpen(false);
    }
    document.addEventListener("click", closeMenu);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("click", closeMenu);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  async function logout() {
    try {
      await apiRequest("/api/logout", { method: "DELETE", headers: authHeaders(token) });
    } catch {
      setMessage("Could not reach the server to end your session.");
    } finally {
      clearSession();
      navigate("/login", { replace: true });
    }
  }

  async function deleteAccount() {
    if (!window.confirm("Are you sure you want to delete your account?")) return;
    try {
      const { ok, result } = await apiRequest("/api/account", {
        method: "DELETE",
        headers: authHeaders(token),
      });
      if (!ok) {
        window.alert(result.message || "Could not delete your account. Please try again.");
        return;
      }
      clearSession();
      navigate("/login", { replace: true });
    } catch {
      window.alert("Could not confirm account deletion. Check your connection and try again.");
    }
  }

  return (
    <>
      <header className="profile-nav">
        <button
          className="profile-toggle"
          type="button"
          aria-label="Open profile menu"
          aria-expanded={menuOpen}
          aria-haspopup="true"
          onClick={() => setMenuOpen((open) => !open)}
        >
          {user?.profileImage ? <img src={user.profileImage} alt="" /> : <span aria-hidden="true">👤</span>}
        </button>
        {menuOpen && (
          <nav className="profile-menu" aria-label="Profile menu">
            <Link className="menu-action" to="/profile">Edit Profile</Link>
            <Link className="menu-action" to="/password">Change Password</Link>
            <button className="menu-action" type="button" onClick={logout}>Logout</button>
            <button className="menu-action danger" type="button" onClick={deleteAccount}>Delete Account</button>
          </nav>
        )}
      </header>
      <main className="card">
        <h1>Dashboard</h1>
        <p className="welcome">Hello, <strong>{user?.name ?? "..."}</strong> 👋</p>
        <p>You are logged in as {user?.email ?? "..."}</p>
        <Message text={message} />
      </main>
    </>
  );
}

function ProfilePage() {
  const navigate = useNavigate();
  const token = getToken()!;
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [profileImage, setProfileImage] = useState<string>();
  const [imageUpdate, setImageUpdate] = useState<string | null | undefined>();
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);
  const [busy, setBusy] = useState(false);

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
          setMessage(result.message || "Could not load your profile.");
          return;
        }
        if (active) {
          setName(result.user.name);
          setEmail(result.user.email);
          setPhone(result.user.phone ?? "");
          setProfileImage(result.user.profileImage);
        }
      })
      .catch(() => setMessage("Cannot reach the server. Please try again."));
    return () => {
      active = false;
    };
  }, [navigate, token]);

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
        reader.addEventListener("load", () => {
          if (typeof reader.result === "string") resolve(reader.result);
          else reject(new Error("Could not read the selected image."));
        });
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
    setMessage("Saving changes...");
    setSuccess(true);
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
        setSuccess(false);
        return;
      }
      const updatedUser: PublicUser = {
        id: result.user.id,
        name: result.user.name,
        email: result.user.email,
        dept: result.user.dept,
        phone: result.user.phone,
        profileImage: result.user.profileImage,
      };
      localStorage.setItem("vvUser", JSON.stringify(updatedUser));
      setMessage("Profile updated successfully.");
      window.setTimeout(() => navigate("/dashboard"), 700);
    } catch {
      setMessage("Could not reach the server. Please try again.");
      setSuccess(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="card profile-card">
      <h1>Edit Profile</h1>
      <form onSubmit={saveProfile}>
        <label htmlFor="profileName">Name</label>
        <input id="profileName" autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} required />
        <label htmlFor="profileEmail">Email</label>
        <input id="profileEmail" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
        <label htmlFor="profilePhone">Phone number (optional)</label>
        <input id="profilePhone" type="tel" autoComplete="tel" value={phone} onChange={(event) => setPhone(event.target.value)} />
        <label htmlFor="profileImage">Profile image (optional)</label>
        <div className="image-controls">
          {profileImage && <img className="image-preview" src={profileImage} alt="Profile image preview" />}
          <input id="profileImage" type="file" accept="image/png,image/jpeg,image/webp" onInput={chooseImage} />
          <button
            className="secondary-btn"
            type="button"
            disabled={!profileImage}
            onClick={() => {
              setProfileImage(undefined);
              setImageUpdate(null);
              const input = document.getElementById("profileImage") as HTMLInputElement | null;
              if (input) input.value = "";
            }}
          >
            Remove image
          </button>
        </div>
        <p className="form-hint">PNG, JPEG, or WebP; maximum 2 MB.</p>
        <button className="btn" type="submit" disabled={busy}>{busy ? "Saving..." : "Save Changes"}</button>
        <Link className="cancel-link" to="/dashboard">Cancel</Link>
      </form>
      <Message text={message} success={success} />
    </main>
  );
}

function PasswordPage() {
  const navigate = useNavigate();
  const token = getToken()!;
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);
  const [busy, setBusy] = useState(false);

  async function updatePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const currentPassword = String(values.get("currentPassword") ?? "");
    const newPassword = String(values.get("newPassword") ?? "");
    const confirmPassword = String(values.get("confirmPassword") ?? "");
    if (newPassword !== confirmPassword) {
      setMessage("The new passwords do not match.");
      setSuccess(false);
      document.getElementById("confirmPassword")?.focus();
      return;
    }
    if (newPassword.length < 6) {
      setMessage("New password must be at least 6 characters.");
      setSuccess(false);
      document.getElementById("newPassword")?.focus();
      return;
    }

    setBusy(true);
    setMessage("Updating password...");
    setSuccess(true);
    try {
      const updates: ProfileUpdateBody = { currentPassword, newPassword };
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
      if (!ok) {
        setMessage(result.message || "Could not change your password.");
        setSuccess(false);
        return;
      }
      form.reset();
      setMessage("Password changed successfully.");
    } catch {
      setMessage("Could not reach the server. Please try again.");
      setSuccess(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="card password-card">
      <h1>Change Password</h1>
      <form onSubmit={updatePassword}>
        <label htmlFor="currentPassword">Current password</label>
        <input id="currentPassword" name="currentPassword" type="password" autoComplete="current-password" required />
        <label htmlFor="newPassword">New password</label>
        <input id="newPassword" name="newPassword" type="password" autoComplete="new-password" minLength={6} required />
        <label htmlFor="confirmPassword">Confirm new password</label>
        <input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" minLength={6} required />
        <p className="form-hint">Use at least 6 characters.</p>
        <button className="btn" type="submit" disabled={busy}>{busy ? "Updating..." : "Update Password"}</button>
        <Link className="cancel-link" to="/dashboard">Cancel</Link>
      </form>
      <Message text={message} success={success} />
    </main>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/dashboard" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
      <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
      <Route path="/password" element={<ProtectedRoute><PasswordPage /></ProtectedRoute>} />
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}
