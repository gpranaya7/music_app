import { useEffect, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import api from "../api";
import NotificationBell from "../components/NotificationBell";
import RatingControl from "../components/RatingControl";

export default function Library() {
  const [items, setItems] = useState([]);
  const [ratings, setRatings] = useState({});
  const [tab, setTab] = useState("listen_later");
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");
  const navigate = useNavigate();

  const formatTime = (ms) => {
    if (!ms) return "";
    const total = Math.round(ms / 1000);
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
  };

  useEffect(() => {
    api.get("/library/songs")
      .then(({ data }) => setItems(data))
      .catch((err) => {
        if (err.response?.status === 401) {
          localStorage.removeItem("token");
          navigate("/signin");
          return;
        }
        setError(err.response?.data?.detail || "Could not load your library");
      });
  }, [navigate]);

  useEffect(() => {
    api.get("/songs/ratings")
      .then(({ data }) => setRatings(Object.fromEntries(
        data.map((item) => [item.song_id, item.score]),
      )))
      .catch(() => {});
  }, []);

  const counts = {
    listen_later: items.filter((item) => item.in_listen_later).length,
    favorite: items.filter((item) => item.is_favorite).length,
  };
  const visible = items.filter((item) => (
    tab === "favorite" ? item.is_favorite : item.in_listen_later
  ));

  const remove = async (song) => {
    if (pending === song.id) return;

    const field = tab === "favorite" ? "is_favorite" : "in_listen_later";
    const previous = items;
    setPending(song.id);
    setError("");
    setItems((current) => current.map((item) => (
      item.id === song.id ? { ...item, [field]: false } : item
    )));

    try {
      const { data } = await api.delete(`/library/songs/${encodeURIComponent(song.id)}`, {
        params: { list: tab },
      });
      setItems((current) => (data.is_favorite || data.in_listen_later
        ? current.map((item) => (item.id === song.id ? data : item))
        : current.filter((item) => item.id !== song.id)));
    } catch (err) {
      setItems(previous);
      if (err.response?.status === 401) {
        localStorage.removeItem("token");
        navigate("/signin");
        return;
      }
      setError(err.response?.data?.detail || "Could not remove the song");
    } finally {
      setPending("");
    }
  };

  const handleRate = async (songId, score) => {
    try {
      const { data } = await api.put(`/songs/${encodeURIComponent(songId)}/rating`, { score });
      setRatings((current) => ({ ...current, [data.song_id]: data.score }));
      setError("");
    } catch (err) {
      if (err.response?.status === 401) {
        localStorage.removeItem("token");
        navigate("/signin");
        return;
      }
      setError(err.response?.data?.detail || "Could not save your rating");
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
          <span className="is-active">Lists</span>
          <Link to="/people">People</Link>
        </nav>
        <div className="header-actions">
          <NotificationBell />
          <Link to="/songs" className="btn btn-search">Search songs</Link>
          <Link to="/dashboard" className="btn btn-ghost">← Dashboard</Link>
        </div>
      </header>

      <main className="songs-shell library-shell">
        <section className="library-head">
          <span className="auth-kicker">Your collection</span>
          <h2>My <em>lists</em></h2>
          <p className="auth-lede">Songs you saved from search, kept here for later.</p>
        </section>

        <div className="library-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "listen_later"}
            className={`library-tab ${tab === "listen_later" ? "is-active" : ""}`}
            onClick={() => setTab("listen_later")}
          >
            Listen Later <span>{counts.listen_later}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "favorite"}
            className={`library-tab ${tab === "favorite" ? "is-active" : ""}`}
            onClick={() => setTab("favorite")}
          >
            Favorites <span>{counts.favorite}</span>
          </button>
        </div>

        {error && <p className="form-error" role="alert">{error}</p>}

        {visible.length === 0 ? (
          <div className="empty-state empty-state--library">
            <p>{tab === "favorite" ? "No favorites yet." : "Nothing in Listen Later yet."}</p>
            <Link to="/songs" className="btn btn-search">Find songs</Link>
          </div>
        ) : (
          <div className="result-list">
            {visible.map((song) => (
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
                      className="btn btn-chip"
                      disabled={pending === song.id}
                      onClick={() => remove(song)}
                    >
                      Remove from {tab === "favorite" ? "Favorites" : "Listen Later"}
                    </button>
                    <RatingControl songId={song.id} value={ratings[song.id]} onChange={handleRate} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
