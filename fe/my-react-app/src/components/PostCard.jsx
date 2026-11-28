import { useState } from "react";

export default function PostCard({ post, onLike, onComment }) {
  const [commentText, setCommentText] = useState("");
  const [pendingLike, setPendingLike] = useState(false);
  const [pendingComment, setPendingComment] = useState(false);

  const formatDate = (value) => new Date(value).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });

  const handleLike = async () => {
    if (pendingLike) return;
    setPendingLike(true);
    await onLike(post.id);
    setPendingLike(false);
  };

  const handleComment = async (e) => {
    e.preventDefault();
    if (!commentText.trim() || pendingComment) return;

    setPendingComment(true);
    const added = await onComment(post.id, commentText.trim());
    if (added) setCommentText("");
    setPendingComment(false);
  };

  const comments = post.comments ?? [];

  return (
    <article className="post-card">
      <header className="post-head">
        <div className="post-avatar" aria-hidden="true">{post.author.charAt(0).toUpperCase()}</div>
        <div>
          <strong className="post-author">{post.author}</strong>
          <div className="post-time">{formatDate(post.created_at)}</div>
        </div>
      </header>
      <p className="post-body">{post.text}</p>
      <div className="post-song">
        <img src={post.song.artwork} alt="" className="post-song-art" />
        <div>
          <span className="post-song-label">Tagged song</span>
          <strong>{post.song.name}</strong>
          <div className="post-song-meta">
            {post.song.artist}{post.song.album ? ` · ${post.song.album}` : ""}
          </div>
          {post.rating != null && <span className="song-rating">{post.rating}/10</span>}
        </div>
        {post.song.preview_url && (
          <audio controls preload="none" src={post.song.preview_url} className="post-audio" />
        )}
      </div>

      <div className="post-actions">
        <button
          type="button"
          className={`btn btn-chip ${post.liked_by_me ? "is-liked" : ""}`}
          disabled={pendingLike}
          onClick={handleLike}
        >
          {post.liked_by_me ? "Liked" : "Like"} ({post.like_count})
        </button>
        <span className="comment-count">{post.comment_count} comments</span>
      </div>

      {comments.length > 0 && (
        <div className="comments">
          {comments.map((comment) => (
            <div key={comment.id} className="comment">
              <div className="comment-avatar" aria-hidden="true">{comment.author.charAt(0).toUpperCase()}</div>
              <div className="comment-body">
                <span className="comment-author">{comment.author}</span>
                <span className="comment-time">{formatDate(comment.created_at)}</span>
                <p className="comment-text">{comment.text}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      <form className="comment-form" onSubmit={handleComment}>
        <input
          value={commentText}
          onChange={(e) => setCommentText(e.target.value)}
          placeholder="Add a comment"
          className="comment-input"
        />
        <button type="submit" className="btn btn-ghost" disabled={pendingComment || !commentText.trim()}>
          Comment
        </button>
      </form>
    </article>
  );
}
