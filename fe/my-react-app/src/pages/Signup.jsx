import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import api from "../api";

export default function Signup() {
  const [form, setForm] = useState({ full_name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const navigate = useNavigate();

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    try {
      await api.post("/auth/signup", form);
      navigate("/signin");
    } catch (err) {
      const detail = err.response?.data?.detail;
      setError(typeof detail === "string" ? detail : "Signup failed. Check your details.");
    }
  };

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
        <form onSubmit={handleSubmit} className="auth-card">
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
          <button type="submit" className="btn btn-primary btn-block">Create account</button>
          <p className="auth-footer">Already have an account? <Link to="/signin">Sign in</Link></p>
          <p className="auth-note">Your listening log stays yours.</p>
        </form>
      </main>
    </div>
  );
}
