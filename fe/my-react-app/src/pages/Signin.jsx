import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import api from "../api";

export default function Signin() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [purpose, setPurpose] = useState("signin");
  const [notice, setNotice] = useState("");
  const [step, setStep] = useState("credentials");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  const handleCredentials = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const body = new URLSearchParams({ username: email, password });
      const { data } = await api.post("/auth/signin", body);
      if (data.access_token) {
        localStorage.setItem("token", data.access_token);
        navigate("/dashboard");
        return;
      }
      setPurpose(data.purpose);
      setNotice(data.message);
      setStep("otp");
    } catch (err) {
      setError(err.response?.data?.detail || "Signin failed");
    } finally {
      setBusy(false);
    }
  };

  const handleVerify = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const endpoint = purpose === "signup" ? "/auth/verify-signup" : "/auth/verify-signin";
      const { data } = await api.post(endpoint, { email, otp });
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
      const { data } = await api.post("/auth/resend-otp", { email, purpose });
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
          <span className="auth-kicker">Two-step sign in</span>
          <h1>Your diary, <em>protected.</em></h1>
          <p className="auth-lede">One more code and you are back in.</p>
          <div className="poster-wall">
            <div className="poster" data-label="SIDE A" style={{ "--tilt": "-4deg" }}></div>
            <div className="poster" data-label="LP / 02" style={{ "--tilt": "3deg" }}></div>
            <div className="poster" data-label="MIXTAPE" style={{ "--tilt": "-2deg" }}></div>
            <div className="poster" data-label="SIDE B" style={{ "--tilt": "5deg" }}></div>
          </div>
        </section>

        <main className="auth-panel">
          <form onSubmit={handleVerify} className="auth-card">
            <h2>Enter your code</h2>
            <p className="auth-subtitle">We sent a 6-digit code to <strong>{email}</strong>.</p>
            <div className="field">
              <label htmlFor="signin-otp">Verification code</label>
              <input
                id="signin-otp"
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
              {busy ? "Checking..." : "Sign in"}
            </button>
            <button type="button" className="btn btn-ghost btn-block" onClick={resend} disabled={busy}>
              Resend code
            </button>
            <button type="button" className="auth-link-button" onClick={() => setStep("credentials")}>
              Use different email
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
        <span className="auth-kicker">Your music, remembered</span>
        <h1>Keep a <em>diary</em> for everything you listen to.</h1>
        <p className="auth-lede">Rate albums, log what you played, and build a listening history worth looking back on.</p>
        <div className="poster-wall">
          <div className="poster" data-label="SIDE A" style={{ "--tilt": "-4deg" }}></div>
          <div className="poster" data-label="LP / 02" style={{ "--tilt": "3deg" }}></div>
          <div className="poster" data-label="MIXTAPE" style={{ "--tilt": "-2deg" }}></div>
          <div className="poster" data-label="SIDE B" style={{ "--tilt": "5deg" }}></div>
        </div>
      </section>

      <main className="auth-panel">
        <form onSubmit={handleCredentials} className="auth-card">
          <h2>Sign in</h2>
          <p className="auth-subtitle">Welcome back. Pick up where you left off.</p>
          <div className="field">
            <label htmlFor="signin-email">Email</label>
            <input id="signin-email" type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div className="field">
            <label htmlFor="signin-password">Password</label>
            <input id="signin-password" type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </div>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
            {busy ? "Sending code..." : "Sign in"}
          </button>
          <p className="auth-footer">No account? <Link to="/signup">Sign up</Link></p>
          <p className="auth-note">Your listening log stays yours.</p>
        </form>
      </main>
    </div>
  );
}
