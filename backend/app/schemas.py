from datetime import datetime
from enum import Enum
from typing import Literal
from urllib.parse import urlparse

from pydantic import BaseModel, EmailStr, Field, field_validator


class ListType(str, Enum):
    favorite = "favorite"
    listen_later = "listen_later"


class UserCreate(BaseModel):
    email: EmailStr
    full_name: str
    password: str = Field(min_length=8, max_length=72)


class UserOut(BaseModel):
    id: int
    email: EmailStr
    full_name: str
    model_config = {"from_attributes": True}


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


class AuthResponse(BaseModel):
    access_token: str | None = None
    token_type: str = "bearer"
    email: EmailStr | None = None
    purpose: Literal["signup", "signin"] | None = None
    message: str | None = None


class OtpActionResponse(BaseModel):
    email: EmailStr
    purpose: Literal["signup", "signin"]
    message: str


class OtpRequest(BaseModel):
    email: EmailStr
    purpose: Literal["signup", "signin"] = "signin"


class OtpVerify(BaseModel):
    email: EmailStr
    otp: str = Field(min_length=6, max_length=6, pattern=r"^\d{6}$")


class SongBase(BaseModel):
    id: str = Field(min_length=1, max_length=64)
    name: str = Field(min_length=1, max_length=300)
    artist: str = Field(default="", max_length=300)
    album: str = Field(default="", max_length=300)
    duration_ms: int | None = Field(default=None, ge=0)
    artwork: str | None = Field(default=None, max_length=1000)
    preview_url: str | None = Field(default=None, max_length=1000)

    @field_validator("artwork", "preview_url")
    @classmethod
    def check_url(cls, value: str | None) -> str | None:
        if value and urlparse(value).scheme not in ("http", "https"):
            raise ValueError("URL must start with http or https")
        return value or None


class SaveSongRequest(BaseModel):
    song: SongBase
    list_name: ListType = Field(alias="list")


class SavedSongOut(BaseModel):
    id: str
    name: str
    artist: str
    album: str
    duration_ms: int | None
    artwork: str | None
    preview_url: str | None
    is_favorite: bool
    in_listen_later: bool


class PostCreate(BaseModel):
    text: str = Field(min_length=1, max_length=1000)
    song: SongBase
    rating: int = Field(ge=1, le=10)


class CommentCreate(BaseModel):
    text: str = Field(min_length=1, max_length=500)


class CommentOut(BaseModel):
    id: int
    author: str
    text: str
    created_at: datetime


class PostOut(BaseModel):
    id: int
    text: str
    author: str
    created_at: datetime
    song: SongBase
    rating: int | None = None
    like_count: int = 0
    comment_count: int = 0
    liked_by_me: bool = False
    comments: list[CommentOut] = []


class MeOut(UserOut):
    is_public: bool = True


class PrivacyUpdate(BaseModel):
    is_public: bool


class UserListItem(BaseModel):
    id: int
    full_name: str
    is_public: bool
    follow_status: str
    followers: int
    following: int


class FollowOut(BaseModel):
    user_id: int
    status: str


class FollowRequestOut(BaseModel):
    user_id: int
    full_name: str
    created_at: datetime


class NotificationOut(BaseModel):
    id: int
    type: str
    actor_id: int
    actor_name: str
    post_id: int | None
    preview: str | None
    read: bool
    created_at: datetime


class RatingCreate(BaseModel):
    score: int = Field(ge=1, le=10)


class RatingOut(BaseModel):
    song_id: str
    score: int
