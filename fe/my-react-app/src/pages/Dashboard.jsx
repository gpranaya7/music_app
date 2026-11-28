import { useEffect, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import api from "../api";
import PostCard from "../components/PostCard";
import NotificationBell from "../components/NotificationBell";

export default function Dashboard() {
  const [user, setUser] = useState(null);
  const [counts, setCounts] = useState({ listenLater: 0, favorites: 0 });
  const [posts, setPosts] = useState([]);
  const [isPublic, setIsPublic] = useState(true);
  const [actionError, setActionError] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    api.get("/users/me")
      .then((res) => {
        setUser(res.data);
        setIsPublic(res.data.is_public);
      })
      .catch(() => {
        localStorage.removeItem("token");
        navigate("/signin");
      });
  }, [navigate]);

  useEffect(() => {
    api.get("/library/songs")
      .then(({ data }) => setCounts({
        listenLater: data.filter((item) => item.in_listen_later).length,
        favorites: data.filter((item) => item.is_favorite).length,
      }))
      .catch(() => {});
  }, []);

  useEffect(() => {
    api.get("/posts", { params: { limit: 3 } })
      .then(({ data }) => setPosts(data))
      .catch(() => {});
  }, []);

  const signout = () => {
    localStorage.removeItem("token");
    navigate("/signin");
  };

  const handleLike = async (postId) => {
    try {
      const { data } = await api.post(`/posts/${postId}/like`);
      setPosts((current) => current.map((post) => (post.id === postId ? data : post)));
      setActionError("");
      return true;
    } catch (err) {
      if (err.response?.status === 401) {
        localStorage.removeItem("token");
        navigate("/signin");
        return false;
      }
      setActionError(err.response?.data?.detail || "Could not update the like");
      return false;
    }
  };

  const handleComment = async (postId, commentText) => {
    try {
      const { data } = await api.post(`/posts/${postId}/comments`, { text: commentText });
      setPosts((current) => current.map((post) => (post.id === postId
        ? {
          ...post,
          comments: [...(post.comments ?? []), data],
          comment_count: (post.comment_count ?? 0) + 1,
        }
        : post)));
      setActionError("");
      return true;
    } catch (err) {
      if (err.response?.status === 401) {
        localStorage.removeItem("token");
        navigate("/signin");
        return false;
      }
      setActionError(err.response?.data?.detail || "Could not add your comment");
      return false;
    }
  };

  const togglePrivacy = async () => {
    const next = !isPublic;
    setIsPublic(next);
    try {
      const { data } = await api.patch("/users/me/privacy", { is_public: next });
      setIsPublic(data.is_public);
      setActionError("");
    } catch (err) {
      if (err.response?.status === 401) {
        localStorage.removeItem("token");
        navigate("/signin");
        return;
      }
      setIsPublic(!next);
      setActionError(err.response?.data?.detail || "Could not update your privacy");
    }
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
          <Link to="/timeline" className="is-active">Timeline</Link>
          <span>Albums</span>
          <Link to="/library">Lists</Link>
          <Link to="/people">People</Link>
        </nav>
        <div className="header-actions">
          <NotificationBell />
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
            <button type="button" className="privacy-toggle" onClick={togglePrivacy}>
              {isPublic ? "Public profile" : "Private profile"} · click to switch
            </button>
          </div>
          <div className="stats">
            <div className="stat"><strong>{counts.listenLater}</strong><span>Listen Later</span></div>
            <div className="stat"><strong>{counts.favorites}</strong><span>Favorites</span></div>
          </div>
        </section>

        <div className="section-head">
          <h3>Timeline</h3>
          <Link to="/timeline" className="section-link">Open full timeline →</Link>
        </div>
        {actionError && <p className="form-error" role="alert">{actionError}</p>}
        {posts.length === 0 ? (
          <section className="diary-grid">
            <div className="diary-empty">
              <div className="placeholder-covers" aria-hidden="true">
                <div className="placeholder-cover"></div>
                <div className="placeholder-cover"></div>
                <div className="placeholder-cover"></div>
              </div>
              <div>
                <h4>No posts yet</h4>
                <p>Tag a song and write the first entry in your timeline.</p>
                <Link to="/timeline" className="btn btn-search">Write a post</Link>
              </div>
            </div>
          </section>
        ) : (
          <section className="timeline timeline--preview">
            {posts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                onLike={handleLike}
                onComment={handleComment}
              />
            ))}
          </section>
        )}
      </main>
    </div>
  );
}
