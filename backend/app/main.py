from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
import os
import secrets
import smtplib

import jwt
from fastapi import FastAPI, Depends, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from sqlalchemy.orm import Session

from . import models, schemas, security, music_search
from .database import engine, get_db

models.Base.metadata.create_all(bind=engine)   # creates tables on startup

app = FastAPI(title="My API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],   # React dev server
    allow_methods=["*"],
    allow_headers=["*"],
)

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/signin")

OTP_TTL_MINUTES = 10
OTP_RESEND_SECONDS = 60
OTP_MAX_ATTEMPTS = 5


def _two_factor_enabled() -> bool:
    override = os.getenv("TWO_FA_ENABLED")
    if override is not None:
        return override.strip().lower() in ("1", "true", "yes", "on")
    return bool(os.getenv("SMTP_USER") and os.getenv("SMTP_PASSWORD"))


def _token_response(user: models.User) -> dict:
    return {"access_token": security.create_access_token(user.email), "token_type": "bearer"}


def _as_utc(value: datetime) -> datetime:
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


def _send_otp_email(to_email: str, code: str, purpose: str) -> None:
    host = os.getenv("SMTP_HOST", "smtp.gmail.com")
    port = int(os.getenv("SMTP_PORT", "587"))
    username = os.getenv("SMTP_USER")
    password = os.getenv("SMTP_PASSWORD")
    sender = os.getenv("SMTP_FROM") or username
    if not username or not password or not sender:
        raise RuntimeError("SMTP_USER, SMTP_PASSWORD and SMTP_FROM must be configured")

    label = "verification" if purpose == "signup" else "sign-in"
    message = EmailMessage()
    message["Subject"] = f"Your Soundlog {label} code"
    message["From"] = sender
    message["To"] = to_email
    message.set_content(
        f"Your Soundlog code is {code}.\n"
        f"It expires in {OTP_TTL_MINUTES} minutes.\n"
        "If you did not request this code, you can ignore this email."
    )

    if port == 465:
        with smtplib.SMTP_SSL(host, port, timeout=10) as smtp:
            smtp.login(username, password)
            smtp.send_message(message)
        return

    with smtplib.SMTP(host, port, timeout=10) as smtp:
        smtp.starttls()
        smtp.login(username, password)
        smtp.send_message(message)


def _issue_otp(db: Session, user: models.User, purpose: str) -> dict:
    db.query(models.OtpCode).filter(
        models.OtpCode.user_id == user.id,
        models.OtpCode.purpose == purpose,
        models.OtpCode.consumed.is_(False),
    ).delete(synchronize_session=False)
    code = f"{secrets.randbelow(1000000):06d}"
    db.add(models.OtpCode(
        user_id=user.id,
        purpose=purpose,
        code_hash=security.hash_password(code),
        expires_at=datetime.now(timezone.utc) + timedelta(minutes=OTP_TTL_MINUTES),
    ))
    db.commit()
    try:
        _send_otp_email(user.email, code, purpose)
    except (RuntimeError, smtplib.SMTPException, OSError) as exc:
        raise HTTPException(status_code=503, detail="Could not send the code email. Check your SMTP settings.") from exc
    return {
        "email": user.email,
        "purpose": purpose,
        "message": f"Check {user.email} for your 6-digit code.",
    }


def _verify_otp(db: Session, user: models.User, purpose: str, code: str) -> None:
    record = db.query(models.OtpCode).filter(
        models.OtpCode.user_id == user.id,
        models.OtpCode.purpose == purpose,
        models.OtpCode.consumed.is_(False),
    ).order_by(models.OtpCode.id.desc()).first()
    if record is None:
        raise HTTPException(status_code=400, detail="No active code. Request a new one.")
    if _as_utc(record.expires_at) < datetime.now(timezone.utc):
        raise HTTPException(status_code=400, detail="This code has expired. Request a new one.")
    if record.attempts >= OTP_MAX_ATTEMPTS:
        raise HTTPException(status_code=429, detail="Too many attempts. Request a new code.")
    if not security.verify_password(code, record.code_hash):
        record.attempts += 1
        db.commit()
        raise HTTPException(status_code=400, detail="Incorrect code")
    record.consumed = True
    db.commit()


def _signup_verified(db: Session, user_id: int) -> bool:
    return db.query(models.OtpCode).filter(
        models.OtpCode.user_id == user_id,
        models.OtpCode.purpose == "signup",
        models.OtpCode.consumed.is_(True),
    ).first() is not None


@app.post("/auth/signup", response_model=schemas.AuthResponse, status_code=201)
def signup(data: schemas.UserCreate, db: Session = Depends(get_db)):
    email = data.email.lower()
    if db.query(models.User).filter(models.User.email == email).first():
        raise HTTPException(status_code=400, detail="Email already registered")
    user = models.User(
        email=email,
        full_name=data.full_name,
        hashed_password=security.hash_password(data.password),
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    if not _two_factor_enabled():
        return _token_response(user)
    return _issue_otp(db, user, "signup")


@app.post("/auth/signin", response_model=schemas.AuthResponse)
def signin(form: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    user = db.query(models.User).filter(models.User.email == form.username.lower()).first()
    if not user or not security.verify_password(form.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Incorrect email or password")
    if not _two_factor_enabled():
        return _token_response(user)
    purpose = "signin" if _signup_verified(db, user.id) else "signup"
    return _issue_otp(db, user, purpose)


@app.post("/auth/resend-otp", response_model=schemas.OtpActionResponse)
def resend_otp(data: schemas.OtpRequest, db: Session = Depends(get_db)):
    if not _two_factor_enabled():
        return {
            "email": data.email,
            "purpose": data.purpose,
            "message": "Two-factor authentication is not enabled.",
        }
    user = db.query(models.User).filter(models.User.email == data.email.lower()).first()
    if user is None:
        return {
            "email": data.email,
            "purpose": data.purpose,
            "message": "If the account exists, a code has been sent.",
        }
    latest = db.query(models.OtpCode).filter(
        models.OtpCode.user_id == user.id,
        models.OtpCode.purpose == data.purpose,
    ).order_by(models.OtpCode.id.desc()).first()
    if latest and datetime.now(timezone.utc) - _as_utc(latest.created_at) < timedelta(seconds=OTP_RESEND_SECONDS):
        return {
            "email": user.email,
            "purpose": data.purpose,
            "message": "A code was already sent. Please wait a moment.",
        }
    return _issue_otp(db, user, data.purpose)


@app.post("/auth/verify-signup", response_model=schemas.Token)
def verify_signup(data: schemas.OtpVerify, db: Session = Depends(get_db)):
    user = db.query(models.User).filter(models.User.email == data.email.lower()).first()
    if user is None:
        raise HTTPException(status_code=400, detail="Incorrect code")
    _verify_otp(db, user, "signup", data.otp)
    return {"access_token": security.create_access_token(user.email), "token_type": "bearer"}


@app.post("/auth/verify-signin", response_model=schemas.Token)
def verify_signin(data: schemas.OtpVerify, db: Session = Depends(get_db)):
    user = db.query(models.User).filter(models.User.email == data.email.lower()).first()
    if user is None:
        raise HTTPException(status_code=400, detail="Incorrect code")
    if not _signup_verified(db, user.id):
        raise HTTPException(status_code=403, detail="Verify your email before signing in")
    _verify_otp(db, user, "signin", data.otp)
    return {"access_token": security.create_access_token(user.email), "token_type": "bearer"}


def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)):
    try:
        email = security.decode_token(token).get("sub")
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    user = db.query(models.User).filter(models.User.email == email).first()
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user


def _profile_for(db: Session, user_id: int) -> models.Profile | None:
    return db.query(models.Profile).filter(models.Profile.user_id == user_id).first()


def _is_public(db: Session, user_id: int) -> bool:
    profile = _profile_for(db, user_id)
    return profile is None or profile.is_public


def _follow_status(db: Session, follower_id: int, following_id: int) -> str:
    row = db.query(models.Follow).filter(
        models.Follow.follower_id == follower_id,
        models.Follow.following_id == following_id,
    ).first()
    return row.status if row else "none"


def _notify(
    db: Session,
    recipient_id: int,
    actor_id: int,
    note_type: str,
    post_id: int | None = None,
    preview: str | None = None,
) -> None:
    if recipient_id == actor_id:
        return
    query = db.query(models.Notification).filter(
        models.Notification.user_id == recipient_id,
        models.Notification.actor_id == actor_id,
        models.Notification.type == note_type,
    )
    if post_id is None:
        query = query.filter(models.Notification.post_id.is_(None))
    else:
        query = query.filter(models.Notification.post_id == post_id)
    note = query.first()
    if note is None:
        note = models.Notification(
            user_id=recipient_id,
            actor_id=actor_id,
            type=note_type,
            post_id=post_id,
            preview=preview,
        )
        db.add(note)
    else:
        note.read = False
        note.created_at = datetime.now(timezone.utc)
        note.preview = preview
    db.flush()


def _notification_out(db: Session, note: models.Notification) -> dict:
    actor = db.query(models.User).filter(models.User.id == note.actor_id).first()
    return {
        "id": note.id,
        "type": note.type,
        "actor_id": note.actor_id,
        "actor_name": actor.full_name if actor else "Someone",
        "post_id": note.post_id,
        "preview": note.preview,
        "read": note.read,
        "created_at": note.created_at,
    }


@app.get("/users/me", response_model=schemas.MeOut)
def read_me(db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    return {
        "id": user.id,
        "email": user.email,
        "full_name": user.full_name,
        "is_public": _is_public(db, user.id),
    }


@app.patch("/users/me/privacy", response_model=schemas.MeOut)
def update_privacy(
    data: schemas.PrivacyUpdate,
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    profile = _profile_for(db, user.id)
    if profile is None:
        db.add(models.Profile(user_id=user.id, is_public=data.is_public))
    else:
        profile.is_public = data.is_public
    db.commit()
    return {
        "id": user.id,
        "email": user.email,
        "full_name": user.full_name,
        "is_public": data.is_public,
    }


@app.get("/users", response_model=list[schemas.UserListItem])
def list_users(
    limit: int = Query(50, ge=1, le=100),
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    rows = (
        db.query(models.User)
        .filter(models.User.id != user.id)
        .order_by(models.User.id.desc())
        .limit(limit)
        .all()
    )
    result = []
    for other in rows:
        result.append({
            "id": other.id,
            "full_name": other.full_name,
            "is_public": _is_public(db, other.id),
            "follow_status": _follow_status(db, user.id, other.id),
            "followers": db.query(models.Follow)
            .filter(models.Follow.following_id == other.id, models.Follow.status == "accepted")
            .count(),
            "following": db.query(models.Follow)
            .filter(models.Follow.follower_id == other.id, models.Follow.status == "accepted")
            .count(),
        })
    return result


@app.get("/follow/requests", response_model=list[schemas.FollowRequestOut])
def list_follow_requests(
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    rows = (
        db.query(models.Follow, models.User)
        .join(models.User, models.Follow.follower_id == models.User.id)
        .filter(
            models.Follow.following_id == user.id,
            models.Follow.status == "pending",
        )
        .order_by(models.Follow.id.desc())
        .all()
    )
    return [
        {
            "user_id": follower.id,
            "full_name": follower.full_name,
            "created_at": follow.created_at,
        }
        for follow, follower in rows
    ]


@app.post("/follow/requests/{follower_id}/accept", response_model=schemas.FollowOut)
def accept_follow_request(
    follower_id: int,
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    follow = db.query(models.Follow).filter(
        models.Follow.follower_id == follower_id,
        models.Follow.following_id == user.id,
        models.Follow.status == "pending",
    ).first()
    if follow is None:
        raise HTTPException(status_code=404, detail="Follow request not found")
    follow.status = "accepted"
    _notify(db, follower_id, user.id, "follow_accepted")
    db.commit()
    return {"user_id": follower_id, "status": "accepted"}


@app.post("/follow/requests/{follower_id}/reject", response_model=schemas.FollowOut)
def reject_follow_request(
    follower_id: int,
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    follow = db.query(models.Follow).filter(
        models.Follow.follower_id == follower_id,
        models.Follow.following_id == user.id,
        models.Follow.status == "pending",
    ).first()
    if follow is None:
        raise HTTPException(status_code=404, detail="Follow request not found")
    db.delete(follow)
    _notify(db, follower_id, user.id, "follow_rejected")
    db.commit()
    return {"user_id": follower_id, "status": "none"}


@app.post("/follow/{user_id}", response_model=schemas.FollowOut)
def follow_user(
    user_id: int,
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    if user_id == user.id:
        raise HTTPException(status_code=400, detail="You cannot follow yourself")
    target = db.query(models.User).filter(models.User.id == user_id).first()
    if target is None:
        raise HTTPException(status_code=404, detail="User not found")

    status = "accepted" if _is_public(db, user_id) else "pending"
    follow = db.query(models.Follow).filter(
        models.Follow.follower_id == user.id,
        models.Follow.following_id == user_id,
    ).first()
    if follow is None:
        db.add(models.Follow(follower_id=user.id, following_id=user_id, status=status))
    elif follow.status != "accepted":
        follow.status = status
        follow.created_at = datetime.now(timezone.utc)
    db.flush()

    _notify(db, user_id, user.id, "follow_request" if status == "pending" else "follow")
    db.commit()
    return {"user_id": user_id, "status": status}


@app.delete("/follow/{user_id}", response_model=schemas.FollowOut)
def unfollow_user(
    user_id: int,
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    follow = db.query(models.Follow).filter(
        models.Follow.follower_id == user.id,
        models.Follow.following_id == user_id,
    ).first()
    if follow is not None:
        db.delete(follow)
        db.commit()
    return {"user_id": user_id, "status": "none"}


@app.get("/notifications", response_model=list[schemas.NotificationOut])
def list_notifications(
    limit: int = Query(50, ge=1, le=100),
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    rows = (
        db.query(models.Notification)
        .filter(models.Notification.user_id == user.id)
        .order_by(models.Notification.id.desc())
        .limit(limit)
        .all()
    )
    return [_notification_out(db, note) for note in rows]


@app.post("/notifications/{notification_id}/read", response_model=schemas.NotificationOut)
def mark_notification_read(
    notification_id: int,
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    note = db.query(models.Notification).filter(
        models.Notification.id == notification_id,
        models.Notification.user_id == user.id,
    ).first()
    if note is None:
        raise HTTPException(status_code=404, detail="Notification not found")
    note.read = True
    db.commit()
    return _notification_out(db, note)


@app.post("/notifications/read-all")
def mark_all_notifications_read(
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    updated = (
        db.query(models.Notification)
        .filter(models.Notification.user_id == user.id, models.Notification.read.is_(False))
        .update({"read": True}, synchronize_session=False)
    )
    db.commit()
    return {"updated": updated}


@app.get("/songs/search")
def songs_search(
    q: str = Query(..., min_length=1, description="Song or artist name"),
    limit: int = Query(25, ge=1, le=50),
    user: models.User = Depends(get_current_user),   # remove this line to make search public
):
    return music_search.search_songs(q.strip(), limit)


def _library_item(song: models.Song, link: models.UserSong | None) -> dict:
    return {
        "id": song.external_id,
        "name": song.name,
        "artist": song.artist,
        "album": song.album,
        "duration_ms": song.duration_ms,
        "artwork": song.artwork,
        "preview_url": song.preview_url,
        "is_favorite": bool(link and link.is_favorite),
        "in_listen_later": bool(link and link.in_listen_later),
    }


def _upsert_song(db: Session, data: schemas.SongBase) -> models.Song:
    song = db.query(models.Song).filter(models.Song.external_id == data.id).first()
    if song is None:
        song = models.Song(
            external_id=data.id,
            name=data.name,
            artist=data.artist,
            album=data.album,
            duration_ms=data.duration_ms,
            artwork=data.artwork,
            preview_url=data.preview_url,
        )
        db.add(song)
    else:
        song.name = data.name
        song.artist = data.artist
        song.album = data.album
        song.duration_ms = data.duration_ms
        song.artwork = data.artwork
        song.preview_url = data.preview_url
    db.flush()
    return song


@app.post("/library/songs", response_model=schemas.SavedSongOut)
def save_song(
    data: schemas.SaveSongRequest,
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    song = _upsert_song(db, data.song)

    link = db.query(models.UserSong).filter(
        models.UserSong.user_id == user.id,
        models.UserSong.song_id == song.id,
    ).first()
    if link is None:
        link = models.UserSong(user_id=user.id, song_id=song.id)
        db.add(link)
        db.flush()

    if data.list_name == schemas.ListType.favorite:
        link.is_favorite = True
        link.favorited_at = datetime.now(timezone.utc)
    else:
        link.in_listen_later = True

    db.commit()
    return _library_item(song, link)


@app.get("/library/songs", response_model=list[schemas.SavedSongOut])
def list_library_songs(
    list_name: schemas.ListType | None = Query(None, alias="list"),
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    query = (
        db.query(models.UserSong, models.Song)
        .join(models.Song, models.UserSong.song_id == models.Song.id)
        .filter(models.UserSong.user_id == user.id)
    )
    if list_name == schemas.ListType.favorite:
        query = query.filter(models.UserSong.is_favorite.is_(True))
    elif list_name == schemas.ListType.listen_later:
        query = query.filter(models.UserSong.in_listen_later.is_(True))

    rows = query.order_by(models.UserSong.id.desc()).all()
    return [_library_item(song, link) for link, song in rows]


@app.delete("/library/songs/{song_id}", response_model=schemas.SavedSongOut)
def remove_song_from_library(
    song_id: str,
    list_name: schemas.ListType = Query(..., alias="list"),
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    song = db.query(models.Song).filter(models.Song.external_id == song_id).first()
    link = None
    if song is not None:
        link = db.query(models.UserSong).filter(
            models.UserSong.user_id == user.id,
            models.UserSong.song_id == song.id,
        ).first()
    if link is None:
        raise HTTPException(status_code=404, detail="Song is not in your library")

    if list_name == schemas.ListType.favorite:
        link.is_favorite = False
        link.favorited_at = None
    else:
        link.in_listen_later = False

    result = _library_item(song, link)
    if not link.is_favorite and not link.in_listen_later:
        db.delete(link)
    db.commit()
    return result


def _song_out(song: models.Song) -> dict:
    return {
        "id": song.external_id,
        "name": song.name,
        "artist": song.artist,
        "album": song.album,
        "duration_ms": song.duration_ms,
        "artwork": song.artwork,
        "preview_url": song.preview_url,
    }


def _comment_out(comment: models.Comment, author: models.User) -> dict:
    return {
        "id": comment.id,
        "author": author.full_name,
        "text": comment.text,
        "created_at": comment.created_at,
    }


def _comments_for(db: Session, post_id: int) -> list[dict]:
    rows = (
        db.query(models.Comment, models.User)
        .join(models.User, models.Comment.user_id == models.User.id)
        .filter(models.Comment.post_id == post_id)
        .order_by(models.Comment.id.asc())
        .all()
    )
    return [_comment_out(comment, author) for comment, author in rows]


def _save_rating(db: Session, user_id: int, song_id: int, score: int) -> None:
    rating = db.query(models.SongRating).filter(
        models.SongRating.user_id == user_id,
        models.SongRating.song_id == song_id,
    ).first()
    if rating is None:
        db.add(models.SongRating(user_id=user_id, song_id=song_id, score=score))
    else:
        rating.score = score
        rating.updated_at = datetime.now(timezone.utc)


def _post_out(
    post: models.Post,
    author: models.User,
    song: models.Song,
    like_count: int = 0,
    comment_count: int = 0,
    liked_by_me: bool = False,
    comments: list[dict] | None = None,
    rating: int | None = None,
) -> dict:
    return {
        "id": post.id,
        "text": post.text,
        "author": author.full_name,
        "created_at": post.created_at,
        "song": _song_out(song),
        "rating": rating,
        "like_count": like_count,
        "comment_count": comment_count,
        "liked_by_me": liked_by_me,
        "comments": comments if comments is not None else [],
    }


@app.post("/posts", response_model=schemas.PostOut, status_code=201)
def create_post(
    data: schemas.PostCreate,
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    if not data.text.strip():
        raise HTTPException(status_code=400, detail="Post cannot be empty")

    song = _upsert_song(db, data.song)
    _save_rating(db, user.id, song.id, data.rating)
    post = models.Post(user_id=user.id, song_id=song.id, text=data.text.strip())
    db.add(post)
    db.commit()
    db.refresh(post)
    return _post_out(post, user, song, rating=data.rating)


@app.get("/posts", response_model=list[schemas.PostOut])
def list_posts(
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    private_ids = {
        row[0] for row in db.query(models.Profile.user_id)
        .filter(models.Profile.is_public.is_(False)).all()
    }
    followed_ids = {
        row[0] for row in db.query(models.Follow.following_id)
        .filter(
            models.Follow.follower_id == user.id,
            models.Follow.status == "accepted",
        ).all()
    }
    hidden_ids = private_ids - followed_ids - {user.id}

    rows = (
        db.query(models.Post, models.User, models.Song)
        .join(models.User, models.Post.user_id == models.User.id)
        .join(models.Song, models.Post.song_id == models.Song.id)
        .filter(~models.Post.user_id.in_(hidden_ids))
        .order_by(models.Post.id.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )
    post_ids = [post.id for post, _, _ in rows]
    ratings_by_key = {}
    if rows:
        rating_rows = (
            db.query(models.SongRating)
            .filter(
                models.SongRating.song_id.in_([song.id for _, _, song in rows]),
                models.SongRating.user_id.in_([author.id for _, author, _ in rows]),
            )
            .all()
        )
        ratings_by_key = {
            (rating.user_id, rating.song_id): rating.score
            for rating in rating_rows
        }
    like_rows = (
        db.query(models.PostLike)
        .filter(models.PostLike.post_id.in_(post_ids))
        .all()
        if post_ids else []
    )
    like_counts = Counter(row.post_id for row in like_rows)
    liked_ids = {row.post_id for row in like_rows if row.user_id == user.id}

    comments_by_post = defaultdict(list)
    if post_ids:
        comment_rows = (
            db.query(models.Comment, models.User)
            .join(models.User, models.Comment.user_id == models.User.id)
            .filter(models.Comment.post_id.in_(post_ids))
            .order_by(models.Comment.id.asc())
            .all()
        )
        for comment, author in comment_rows:
            comments_by_post[comment.post_id].append(_comment_out(comment, author))

    return [
        _post_out(
            post,
            author,
            song,
            like_counts[post.id],
            len(comments_by_post[post.id]),
            post.id in liked_ids,
            comments_by_post[post.id],
            ratings_by_key.get((author.id, song.id)),
        )
        for post, author, song in rows
    ]


@app.post("/posts/{post_id}/like", response_model=schemas.PostOut)
def toggle_post_like(
    post_id: int,
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    post = db.query(models.Post).filter(models.Post.id == post_id).first()
    if post is None:
        raise HTTPException(status_code=404, detail="Post not found")

    like = db.query(models.PostLike).filter(
        models.PostLike.post_id == post_id,
        models.PostLike.user_id == user.id,
    ).first()
    liked = like is None
    if like is None:
        db.add(models.PostLike(post_id=post_id, user_id=user.id))
    else:
        db.delete(like)
    if liked:
        _notify(db, post.user_id, user.id, "like", post_id=post_id)
    db.commit()

    author = db.query(models.User).filter(models.User.id == post.user_id).first()
    song = db.query(models.Song).filter(models.Song.id == post.song_id).first()
    like_count = db.query(models.PostLike).filter(models.PostLike.post_id == post_id).count()
    comments = _comments_for(db, post_id)
    rating = db.query(models.SongRating).filter(
        models.SongRating.user_id == post.user_id,
        models.SongRating.song_id == post.song_id,
    ).first()
    return _post_out(
        post,
        author,
        song,
        like_count,
        len(comments),
        liked,
        comments,
        rating.score if rating else None,
    )


@app.post("/posts/{post_id}/comments", response_model=schemas.CommentOut, status_code=201)
def create_comment(
    post_id: int,
    data: schemas.CommentCreate,
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    post = db.query(models.Post).filter(models.Post.id == post_id).first()
    if post is None:
        raise HTTPException(status_code=404, detail="Post not found")
    if not data.text.strip():
        raise HTTPException(status_code=400, detail="Comment cannot be empty")

    comment = models.Comment(post_id=post_id, user_id=user.id, text=data.text.strip())
    db.add(comment)
    _notify(db, post.user_id, user.id, "comment", post_id=post_id, preview=comment.text[:200])
    db.commit()
    db.refresh(comment)
    return _comment_out(comment, user)


@app.get("/songs/ratings", response_model=list[schemas.RatingOut])
def list_song_ratings(
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    rows = (
        db.query(models.SongRating, models.Song)
        .join(models.Song, models.SongRating.song_id == models.Song.id)
        .filter(models.SongRating.user_id == user.id)
        .all()
    )
    return [{"song_id": song.external_id, "score": rating.score} for rating, song in rows]


@app.put("/songs/{song_id}/rating", response_model=schemas.RatingOut)
def rate_song(
    song_id: str,
    data: schemas.RatingCreate,
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    song = db.query(models.Song).filter(models.Song.external_id == song_id).first()
    if song is None:
        raise HTTPException(status_code=404, detail="Save the song before rating it")

    _save_rating(db, user.id, song.id, data.score)
    db.commit()
    return {"song_id": song.external_id, "score": data.score}