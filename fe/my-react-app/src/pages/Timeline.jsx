import { useEffect, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import api from "../api";
import PostCard from "../components/PostCard";
import NotificationBell from "../components/NotificationBell";

export default function Timeline() {
  const [posts, setPosts] = useState([]);
  const [ratings, setRatings] = useState({});
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [selectedSong, setSelectedSong] = useState(null);
  const [rating, setRating] = useState("");
  const [searched, setSearched] = useState(false);
  const [searching, setSearching] = useState(false);
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    api.get("/posts")
      .then(({ data }) => setPosts(data))
      .catch((err) => {
        if (err.response?.status === 401) {
          localStorage.removeItem("token");
          navigate("/signin");
          return;
        }
        setError(err.response?.data?.detail || "Could not load the timeline");
      });
  }, [navigate]);

  useEffect(() => {
    api.get("/songs/ratings")
      .then(({ data }) => setRatings(Object.fromEntries(
        data.map((item) => [item.song_id, item.score]),
      )))
      .catch(() => {});
  }, []);

  const handleSearch = async () => {
    if (!query.trim() || searching) return;

    setSearching(true);
    setError("");
    try {
      const { data } = await api.get("/songs/search", { params: { q: query, limit: 8 } });
      setResults(data);
      setSearched(true);
    } catch (err) {
      if (err.response?.status === 401) {
        localStorage.removeItem("token");
        navigate("/signin");
        return;
      }
      setError(err.response?.data?.detail || "Search failed");
    } finally {
      setSearching(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!text.trim() || !selectedSong || !rating || posting) return;

    setPosting(true);
    setError("");
    try {
      const { data } = await api.post("/posts", {
        text,
        song: selectedSong,
        rating: Number(rating),
      });
      setPosts((current) => [data, ...current]);
      setRatings((current) => ({ ...current, [selectedSong.id]: Number(rating) }));
      setText("");
      setQuery("");
      setSelectedSong(null);
      setRating("");
      setResults([]);
      setSearched(false);
    } catch (err) {
      if (err.response?.status === 401) {
        localStorage.removeItem("token");
        navigate("/signin");
        return;
      }
      setError(err.response?.data?.detail || "Could not publish your post");
    } finally {
      setPosting(false);
    }
  };

  const handleLike = async (postId) => {
    try {
      const { data } = await api.post(`/posts/${postId}/like`);
      setPosts((current) => current.map((post) => (post.id === postId ? data : post)));
      return true;
    } catch (err) {
      if (err.response?.status === 401) {
        localStorage.removeItem("token");
        navigate("/signin");
        return false;
      }
      setError(err.response?.data?.detail || "Could not update the like");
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
      return true;
    } catch (err) {
      if (err.response?.status === 401) {
        localStorage.removeItem("token");
        navigate("/signin");
        return false;
      }
      setError(err.response?.data?.detail || "Could not add your comment");
      return false;
    }
  };

  return (
    <div className="dashboard-page">
      <header className="app-header">
        <div className="brand">
          <span className="brand-mark"><i></i><i></i><i></i></span>
          <span>Soundlog</span>
        </div>
        <nav className="main-nav" aria-label="Sections">
          <span className="is-active">Timeline</span>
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
          <Link to="/dashboard" className="btn btn-ghost">Profile</Link>
        </div>
      </header>

      <main className="timeline-shell">
        <section className="composer">
          <div className="section-head">
            <h3>New post</h3>
            <span>Write about a song</span>
          </div>
          <form onSubmit={handleSubmit}>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="What did this song make you feel?"
              className="composer-text"
              rows={3}
            />

            <div className="picker-head">
              <span className="picker-label">Tag a song</span>
            </div>
            <div className="song-picker">
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by song name"
                className="picker-input"
              />
              <button type="button" className="btn btn-ghost" disabled={searching} onClick={handleSearch}>
                {searching ? "Searching..." : "Find song"}
              </button>
            </div>

            {searched && !searching && results.length === 0 && !error && (
              <p className="picker-empty">No songs found.</p>
            )}
            {results.length > 0 && (
              <div className="picker-results">
                {results.map((song) => (
                  <button
                    type="button"
                    key={song.id}
                    className="picker-result"
                    onClick={() => {
                      setSelectedSong(song);
                      setRating(String(ratings[song.id] ?? ""));
                      setResults([]);
                      setSearched(false);
                      setError("");
                    }}
                  >
                    <img src={song.artwork} alt="" />
                    <span>
                      <strong>{song.name}</strong>
                      <small>{song.artist}</small>
                    </span>
                  </button>
                ))}
              </div>
            )}

            {selectedSong && (
              <div className="selected-song">
                <img src={selectedSong.artwork} alt="" />
                <div>
                  <strong>{selectedSong.name}</strong>
                  <div className="post-song-meta">{selectedSong.artist}</div>
                </div>
                <label className="rating-control composer-rating">
                  <span>Rate this song</span>
                  <select
                    value={rating}
                    onChange={(e) => setRating(e.target.value)}
                    required
                  >
                    <option value="">Rate</option>
                    {Array.from({ length: 10 }, (_, index) => index + 1).map((score) => (
                      <option key={score} value={score}>{score}/10</option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  className="btn btn-chip"
                  onClick={() => {
                    setSelectedSong(null);
                    setRating("");
                  }}
                >
                  Remove
                </button>
              </div>
            )}

            {error && <p className="form-error" role="alert">{error}</p>}

            <div className="composer-actions">
              <button
                type="submit"
                className="btn btn-primary"
                disabled={!text.trim() || !selectedSong || !rating || posting}
              >
                {posting ? "Posting..." : "Post to timeline"}
              </button>
            </div>
          </form>
        </section>

        <section className="timeline">
          <div className="section-head">
            <h3>Timeline</h3>
            <span>{posts.length} posts · public accounts and people you follow</span>
          </div>

          {posts.length === 0 ? (
            <div className="empty-state">No posts yet. Follow people or tag a song above and start the conversation.</div>
          ) : (
            posts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                onLike={handleLike}
                onComment={handleComment}
              />
            ))
          )}
        </section>
      </main>
    </div>
  );
}
