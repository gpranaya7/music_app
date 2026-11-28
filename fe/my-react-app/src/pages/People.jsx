import { useEffect, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import api from "../api";
import NotificationBell from "../components/NotificationBell";

export default function People() {
  const [users, setUsers] = useState([]);
  const [requests, setRequests] = useState([]);
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    Promise.all([api.get("/users"), api.get("/follow/requests")])
      .then(([userResponse, requestResponse]) => {
        setUsers(userResponse.data);
        setRequests(requestResponse.data);
      })
      .catch((err) => {
        if (err.response?.status === 401) {
          localStorage.removeItem("token");
          navigate("/signin");
          return;
        }
        setError(err.response?.data?.detail || "Could not load people");
      });
  }, [navigate]);

  const runAction = async (key, request) => {
    if (pending) return;
    setPending(key);
    setError("");
    try {
      await request();
    } catch (err) {
      if (err.response?.status === 401) {
        localStorage.removeItem("token");
        navigate("/signin");
        return;
      }
      setError(err.response?.data?.detail || "Could not update the follow");
    } finally {
      setPending("");
    }
  };

  const toggleFollow = (person) => runAction(`follow-${person.id}`, async () => {
    if (person.follow_status === "none") {
      const { data } = await api.post(`/follow/${person.id}`);
      setUsers((current) => current.map((item) => (
        item.id === person.id ? { ...item, follow_status: data.status } : item
      )));
      return;
    }
    const { data } = await api.delete(`/follow/${person.id}`);
    setUsers((current) => current.map((item) => (
      item.id === person.id ? { ...item, follow_status: data.status } : item
    )));
  });

  const respond = (request, action) => runAction(`${action}-${request.user_id}`, async () => {
    const { data } = await api.post(`/follow/requests/${request.user_id}/${action}`);
    setUsers((current) => current.map((item) => (
      item.id === request.user_id ? { ...item, follow_status: data.status } : item
    )));
    setRequests((current) => current.filter((item) => item.user_id !== request.user_id));
  });

  const followLabel = (status) => {
    if (status === "accepted") return "Following";
    if (status === "pending") return "Cancel request";
    return "Follow";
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
          <span className="is-active">People</span>
        </nav>
        <div className="header-actions">
          <NotificationBell />
          <Link to="/dashboard" className="btn btn-ghost">Profile</Link>
        </div>
      </header>

      <main className="people-shell">
        {error && <p className="form-error" role="alert">{error}</p>}

        {requests.length > 0 && (
          <section className="composer">
            <div className="section-head">
              <h3>Follow requests</h3>
              <span>{requests.length} waiting</span>
            </div>
            {requests.map((request) => (
              <div key={request.user_id} className="person-row">
                <div className="post-avatar" aria-hidden="true">{(request.full_name || "?").charAt(0).toUpperCase()}</div>
                <div className="person-info">
                  <strong>{request.full_name}</strong>
                  <span>wants to follow you</span>
                </div>
                <div className="person-actions">
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={Boolean(pending)}
                    onClick={() => respond(request, "accept")}
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    className="btn btn-chip"
                    disabled={Boolean(pending)}
                    onClick={() => respond(request, "reject")}
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </section>
        )}

        <section className="people-list">
          <div className="section-head">
            <h3>People</h3>
            <span>Follow to see their posts</span>
          </div>
          {users.map((person) => (
            <div key={person.id} className="person-row">
              <div className="post-avatar" aria-hidden="true">{(person.full_name || "?").charAt(0).toUpperCase()}</div>
              <div className="person-info">
                <strong>{person.full_name}</strong>
                <span>
                  {person.is_public ? "Public" : "Private"} · {person.followers} followers · {person.following} following
                </span>
              </div>
              <div className="person-actions">
                <button
                  type="button"
                  className={`btn btn-chip ${person.follow_status === "accepted" ? "is-saved" : ""}`}
                  disabled={Boolean(pending)}
                  onClick={() => toggleFollow(person)}
                >
                  {followLabel(person.follow_status)}
                </button>
              </div>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
