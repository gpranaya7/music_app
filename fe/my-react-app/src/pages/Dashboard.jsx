import { useEffect, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import api from "../api";

export default function Dashboard() {
  const [user, setUser] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    api.get("/users/me")
      .then((res) => setUser(res.data))
      .catch(() => {
        localStorage.removeItem("token");
        navigate("/signin");
      });
  }, [navigate]);

  const signout = () => {
    localStorage.removeItem("token");
    navigate("/signin");
  };

  if (!user) return <p className="loading">Loading...</p>;

  return (
    <div className="dashboard-page">
      <header className="app-header">
        <div className="brand">
          <span className="brand-mark"><i></i><i></i><i></i></span>
          <span>Soundlog</span>
        </div>
        <nav className="main-nav" aria-label="Sections">
          <span className="is-active">Diary</span>
          <span>Albums</span>
          <span>Lists</span>
          <span>Members</span>
        </nav>
        <div className="header-actions">
          <Link to="/songs" className="btn btn-search">
            <svg className="search-icon" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="11" cy="11" r="7"></circle>
              <path d="M16.5 16.5 21 21"></path>
            </svg>
            Search songs
          </Link>
          <button type="button" className="btn btn-ghost" onClick={signout}>Sign out</button>
        </div>
      </header>

      <main className="dashboard">
        <section className="profile-head">
          <div className="avatar" aria-hidden="true">{user.full_name ? user.full_name.charAt(0).toUpperCase() : "S"}</div>
          <div>
            <h2>Welcome, {user.full_name}!</h2>
            <p className="profile-email">{user.email}</p>
            <p className="profile-tagline">Listening journal · Member since today</p>
          </div>
          <div className="stats">
            <div className="stat"><strong>0</strong><span>Albums</span></div>
            <div className="stat"><strong>0</strong><span>Ratings</span></div>
            <div className="stat"><strong>0</strong><span>Reviews</span></div>
          </div>
        </section>

        <div className="section-head">
          <h3>Recent listens</h3>
          <span>Your diary</span>
        </div>
        <section className="diary-grid">
          <div className="diary-empty">
            <div className="placeholder-covers" aria-hidden="true">
              <div className="placeholder-cover"></div>
              <div className="placeholder-cover"></div>
              <div className="placeholder-cover"></div>
            </div>
            <div>
              <h4>Your diary is a blank sleeve</h4>
              <p>Once you start logging albums, your listening history will show up here.</p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
