import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../api";

const labels = {
  like: "liked your post",
  comment: "commented on your post",
  follow: "started following you",
  follow_request: "wants to follow you",
  follow_accepted: "accepted your follow request",
  follow_rejected: "declined your follow request",
};

export default function NotificationBell() {
  const [notes, setNotes] = useState([]);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  const load = useCallback(async () => {
    try {
      const { data } = await api.get("/notifications");
      setNotes(data);
    } catch (err) {
      if (err.response?.status === 401) {
        localStorage.removeItem("token");
        navigate("/signin");
        return;
      }
      setError(err.response?.data?.detail || "Could not load notifications");
    }
  }, [navigate]);

  useEffect(() => {
    const initial = setTimeout(load, 0);
    const timer = setInterval(load, 30000);
    return () => {
      clearTimeout(initial);
      clearInterval(timer);
    };
  }, [load]);

  const formatDate = (value) => new Date(value).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });

  const markRead = async (note) => {
    try {
      const { data } = await api.post(`/notifications/${note.id}/read`);
      setNotes((current) => current.map((item) => (item.id === note.id ? data : item)));
      if (note.post_id) {
        setOpen(false);
        navigate("/timeline");
      }
    } catch (err) {
      setError(err.response?.data?.detail || "Could not update the notification");
    }
  };

  const markAll = async () => {
    try {
      await api.post("/notifications/read-all");
      setNotes((current) => current.map((item) => ({ ...item, read: true })));
    } catch (err) {
      setError(err.response?.data?.detail || "Could not update notifications");
    }
  };

  const unread = notes.filter((note) => !note.read).length;

  return (
    <div className="notification-wrap">
      <button
        type="button"
        className="btn btn-ghost bell-button"
        aria-label="Notifications"
        onClick={() => setOpen((current) => !current)}
      >
        <svg className="bell-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 3a6 6 0 0 0-6 6v4l-2 3h16l-2-3V9a6 6 0 0 0-6-6Z"></path>
          <path d="M10 20h4"></path>
        </svg>
        {unread > 0 && <span className="notification-badge">{unread}</span>}
      </button>

      {open && (
        <div className="notification-panel">
          <div className="notification-head">
            <strong>Notifications</strong>
            <button type="button" className="btn btn-chip" onClick={markAll}>Mark all read</button>
          </div>
          {error && <p className="form-error" role="alert">{error}</p>}
          {notes.length === 0 ? (
            <p className="notification-empty">Nothing here yet.</p>
          ) : (
            notes.map((note) => (
              <button
                type="button"
                key={note.id}
                className={`notification-item ${note.read ? "" : "is-unread"}`}
                onClick={() => markRead(note)}
              >
                <span>
                  <strong>{note.actor_name}</strong> {labels[note.type] ?? note.type}
                </span>
                {note.preview && <span className="notification-preview">{note.preview}</span>}
                <small>{formatDate(note.created_at)}</small>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
