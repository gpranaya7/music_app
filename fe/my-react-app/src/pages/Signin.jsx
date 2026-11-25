import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import api from "../api";

export default function Signin() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    try {
      // FastAPI's OAuth2 form expects form-encoded data with "username" and "password"
      const body = new URLSearchParams({ username: email, password });
      const { data } = await api.post("/auth/signin", body);
      localStorage.setItem("token", data.access_token);
      navigate("/dashboard");
    } catch (err) {
      setError(err.response?.data?.detail || "Signin failed");
    }
  };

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
        <form onSubmit={handleSubmit} className="auth-card">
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
          <button type="submit" className="btn btn-primary btn-block">Sign in</button>
          <p className="auth-footer">No account? <Link to="/signup">Sign up</Link></p>
          <p className="auth-note">Your listening log stays yours.</p>
        </form>
      </main>
    </div>
  );
}
