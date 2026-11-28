import { useEffect, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import api from "../api";
import NotificationBell from "../components/NotificationBell";

export default function Songs() {
  const [query, setQuery] = useState("");
  const [songs, setSongs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [searched, setSearched] = useState(false);
  const [saved, setSaved] = useState({});
  const [pending, setPending] = useState({});
  const [actionError, setActionError] = useState("");
  const navigate = useNavigate();

  const formatTime = (ms) => {
    if (!ms) return "";
    const total = Math.round(ms / 1000);
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
  };

  useEffect(() => {
    api.get("/library/songs")
      .then(({ data }) => {
        const next = {};
        data.forEach((item) => {
          next[item.id] = { favorite: item.is_favorite, listenLater: item.in_listen_later };
        });
        setSaved(next);
      })
      .catch((err) => {
        if (err.response?.status === 401) {
          localStorage.removeItem("token");
          navigate("/signin");
        }
      });
  }, [navigate]);

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!query.trim()) return;

    setLoading(true);
    setError("");
    try {
      const { data } = await api.get("/songs/search", { params: { q: query, limit: 25 } });
      setSongs(data);
      setSearched(true);
    } catch (err) {
      if (err.response?.status === 401) {
        localStorage.removeItem("token");
        navigate("/signin");
        return;
      }
      setError(err.response?.data?.detail || "Search failed");
    } finally {
      setLoading(false);
    }
  };

  const toggleSave = async (song, listName) => {
    const key = `${song.id}:${listName}`;
    if (pending[key]) return;

    const field = listName === "favorite" ? "favorite" : "listenLater";
    const isSaved = Boolean(saved[song.id]?.[field]);

    setPending((current) => ({ ...current, [key]: true }));
    setActionError("");
    setSaved((current) => ({
      ...current,
      [song.id]: { ...current[song.id], [field]: !isSaved },
    }));

    try {
      if (isSaved) {
        await api.delete(`/library/songs/${encodeURIComponent(song.id)}`, { params: { list: listName } });
      } else {
        await api.post("/library/songs", {
          song: {
            id: song.id,
            name: song.name,
            artist: song.artist,
            album: song.album,
            duration_ms: song.duration_ms,
            artwork: song.artwork,
            preview_url: song.preview_url,
          },
          list: listName,
        });
      }
    } catch (err) {
      setSaved((current) => ({
        ...current,
        [song.id]: { ...current[song.id], [field]: isSaved },
      }));
      if (err.response?.status === 401) {
        localStorage.removeItem("token");
        navigate("/signin");
        return;
      }
      setActionError(err.response?.data?.detail || "Could not update your library");
    } finally {
      setPending((current) => ({ ...current, [key]: false }));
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
          <Link to="/timeline">Timeline</Link>
          <Link to="/library">Lists</Link>
          <Link to="/people">People</Link>
        </nav>
        <div className="header-actions">
          <NotificationBell />
          <Link to="/library" className="btn btn-ghost">My lists</Link>
          <Link to="/dashboard" className="btn btn-ghost">← Dashboard</Link>
        </div>
      </header>

      <main className="songs-shell">
        <section className="search-hero">
          <span className="auth-kicker">The library</span>
          <h2>Find your next <em>favorite.</em></h2>
          <p className="auth-lede">Search by song or artist and save what you find to Listen Later or Favorites.</p>
          <form onSubmit={handleSearch} className="search-form">
            <svg className="search-icon" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="11" cy="11" r="7"></circle>
              <path d="M16.5 16.5 21 21"></path>
            </svg>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Song or artist name"
              className="search-input"
            />
            <button type="submit" disabled={loading} className="btn btn-primary search-submit">
              {loading ? "Searching..." : "Search"}
            </button>
          </form>
        </section>

        {error && <p className="form-error" role="alert">{error}</p>}
        {actionError && <p className="form-error" role="alert">{actionError}</p>}
        {searched && !loading && songs.length === 0 && !error && (
          <p className="empty-state">No songs found.</p>
        )}

        <div className="result-list">
          {songs.map((song) => (
            <div key={song.id} className="result-row">
              <img src={song.artwork} alt="" width={70} height={70} className="result-art" />
              <div className="result-info">
                <strong className="result-title">{song.name}</strong>
                <div>{song.artist}</div>
                <div className="result-meta">
                  {song.album} {song.duration_ms && `· ${formatTime(song.duration_ms)}`}
                </div>
                {song.preview_url && (
                  <audio controls preload="none" src={song.preview_url} className="result-audio" />
                )}
                <div className="result-actions">
                  <button
                    type="button"
                    className={`btn btn-chip ${saved[song.id]?.listenLater ? "is-saved" : ""}`}
                    disabled={Boolean(pending[`${song.id}:listen_later`])}
                    onClick={() => toggleSave(song, "listen_later")}
                  >
                    {saved[song.id]?.listenLater ? "In Listen Later" : "Listen Later"}
                  </button>
                  <button
                    type="button"
                    className={`btn btn-chip is-favorite-chip ${saved[song.id]?.favorite ? "is-saved" : ""}`}
                    disabled={Boolean(pending[`${song.id}:favorite`])}
                    onClick={() => toggleSave(song, "favorite")}
                  >
                    {saved[song.id]?.favorite ? "Favorited" : "Favorite"}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
