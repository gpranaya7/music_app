import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import api from "../api";

export default function Signup() {
  const [form, setForm] = useState({ full_name: "", email: "", password: "" });
  const [otp, setOtp] = useState("");
  const [notice, setNotice] = useState("");
  const [step, setStep] = useState("details");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const handleDetails = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { data } = await api.post("/auth/signup", form);
      if (data.access_token) {
        localStorage.setItem("token", data.access_token);
        navigate("/dashboard");
        return;
      }
      setNotice(data.message);
      setStep("otp");
    } catch (err) {
      setError(err.response?.data?.detail || "Signup failed. Check your details.");
    } finally {
      setBusy(false);
    }
  };

  const handleVerify = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { data } = await api.post("/auth/verify-signup", { email: form.email, otp });
      localStorage.setItem("token", data.access_token);
      navigate("/dashboard");
    } catch (err) {
      setError(err.response?.data?.detail || "Could not verify the code");
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    setBusy(true);
    setError("");
    try {
      const { data } = await api.post("/auth/resend-otp", { email: form.email, purpose: "signup" });
      setNotice(data.message);
    } catch (err) {
      setError(err.response?.data?.detail || "Could not resend the code");
    } finally {
      setBusy(false);
    }
  };

  if (step === "otp") {
    return (
      <div className="auth-shell">
        <section className="auth-showcase" aria-hidden="true">
          <div className="brand">
            <span className="brand-mark"><i></i><i></i><i></i></span>
            <span>Soundlog</span>
          </div>
          <span className="auth-kicker">One last step</span>
          <h1>Verify your <em>email.</em></h1>
          <p className="auth-lede">Your code keeps your listening diary yours.</p>
          <div className="poster-wall">
            <div className="poster" data-label="SIDE A" style={{ "--tilt": "-4deg" }}></div>
            <div className="poster" data-label="LP / 02" style={{ "--tilt": "3deg" }}></div>
            <div className="poster" data-label="MIXTAPE" style={{ "--tilt": "-2deg" }}></div>
            <div className="poster" data-label="SIDE B" style={{ "--tilt": "5deg" }}></div>
          </div>
        </section>

        <main className="auth-panel">
          <form onSubmit={handleVerify} className="auth-card">
            <h2>Check your email</h2>
            <p className="auth-subtitle">Enter the 6-digit code sent to <strong>{form.email}</strong>.</p>
            <div className="field">
              <label htmlFor="signup-otp">Verification code</label>
              <input
                id="signup-otp"
                className="otp-input"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="000000"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                required
              />
            </div>
            {notice && <p className="auth-note">{notice}</p>}
            {error && <p className="form-error" role="alert">{error}</p>}
            <button type="submit" className="btn btn-primary btn-block" disabled={busy || otp.length !== 6}>
              {busy ? "Checking..." : "Verify and continue"}
            </button>
            <button type="button" className="btn btn-ghost btn-block" onClick={resend} disabled={busy}>
              Resend code
            </button>
            <button type="button" className="auth-link-button" onClick={() => setStep("details")}>
              Use different details
            </button>
          </form>
        </main>
      </div>
    );
  }

  return (
    <div className="auth-shell">
      <section className="auth-showcase" aria-hidden="true">
        <div className="brand">
          <span className="brand-mark"><i></i><i></i><i></i></span>
          <span>Soundlog</span>
        </div>
        <span className="auth-kicker">Join the log</span>
        <h1>Every album deserves a <em>second listen.</em></h1>
        <p className="auth-lede">Keep track of what you love, what you skipped, and what you keep coming back to.</p>
        <div className="poster-wall">
          <div className="poster" data-label="SIDE A" style={{ "--tilt": "-4deg" }}></div>
          <div className="poster" data-label="LP / 02" style={{ "--tilt": "3deg" }}></div>
          <div className="poster" data-label="MIXTAPE" style={{ "--tilt": "-2deg" }}></div>
          <div className="poster" data-label="SIDE B" style={{ "--tilt": "5deg" }}></div>
        </div>
      </section>

      <main className="auth-panel">
        <form onSubmit={handleDetails} className="auth-card">
          <h2>Sign up</h2>
          <p className="auth-subtitle">Create an account and start your diary.</p>
          <div className="field">
            <label htmlFor="signup-name">Full name</label>
            <input id="signup-name" name="full_name" placeholder="Full name" onChange={handleChange} required />
          </div>
          <div className="field">
            <label htmlFor="signup-email">Email</label>
            <input id="signup-email" name="email" type="email" placeholder="Email" onChange={handleChange} required />
          </div>
          <div className="field">
            <label htmlFor="signup-password">Password</label>
            <input id="signup-password" name="password" type="password" placeholder="Password (min 8 chars)" onChange={handleChange} required />
          </div>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
            {busy ? "Sending code..." : "Create account"}
          </button>
          <p className="auth-footer">Already have an account? <Link to="/signin">Sign in</Link></p>
          <p className="auth-note">Your listening log stays yours.</p>
        </form>
      </main>
    </div>
  );
}
