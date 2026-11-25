import httpx
from fastapi import HTTPException

ITUNES_URL = "https://itunes.apple.com/search"


def search_songs(term: str, limit: int = 25, country: str = "IN") -> list[dict]:
    try:
        response = httpx.get(
            ITUNES_URL,
            params={"term": term, "media": "music", "entity": "song",
                    "country": country, "limit": limit},
            timeout=10,
        )
        response.raise_for_status()
    except httpx.HTTPError:
        raise HTTPException(status_code=502, detail="Music service is unavailable")

    return [
        {
            "id": str(item.get("trackId")),
            "name": item.get("trackName"),
            "artist": item.get("artistName"),
            "album": item.get("collectionName"),
            "duration_ms": item.get("trackTimeMillis"),
            "artwork": (item.get("artworkUrl100") or "").replace("100x100", "300x300"),
            "preview_url": item.get("previewUrl"),
        }
        for item in response.json().get("results", [])
    ]