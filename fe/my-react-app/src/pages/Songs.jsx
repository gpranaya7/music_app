import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import api from "../api";

export default function Songs() {
  const [query, setQuery] = useState("");
  const [songs, setSongs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [searched, setSearched] = useState(false);
  const navigate = useNavigate();

  const formatTime = (ms) => {
    if (!ms) return "";
    const total = Math.round(ms / 1000);
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
  };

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

  return (
    <div style={{ maxWidth: 700, margin: "40px auto", padding: "0 16px" }}>
      <p><Link to="/dashboard">← Dashboard</Link></p>
      <h2>Search songs</h2>

      <form onSubmit={handleSearch} style={{ display: "flex", gap: 8 }}>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Song or artist name"
          style={{ flex: 1, padding: 8 }}
        />
        <button type="submit" disabled={loading}>
          {loading ? "Searching..." : "Search"}
        </button>
      </form>

      {error && <p style={{ color: "red" }}>{error}</p>}
      {searched && !loading && songs.length === 0 && !error && <p>No songs found.</p>}

      <div style={{ marginTop: 20 }}>
        {songs.map((song) => (
          <div
            key={song.id}
            style={{ display: "flex", gap: 14, padding: "12px 0", borderBottom: "1px solid #ddd" }}
          >
            <img src={song.artwork} alt="" width={70} height={70} style={{ borderRadius: 6 }} />
            <div style={{ flex: 1 }}>
              <strong>{song.name}</strong>
              <div>{song.artist}</div>
              <div style={{ fontSize: 13, color: "#666" }}>
                {song.album} {song.duration_ms && `· ${formatTime(song.duration_ms)}`}
              </div>
              {song.preview_url && (
                <audio controls preload="none" src={song.preview_url} style={{ marginTop: 6, height: 32 }} />
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}