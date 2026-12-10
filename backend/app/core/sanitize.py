"""Input sanitisation helpers (defence in depth on top of Pydantic validation)."""
import re
import unicodedata

import bleach

_CONTROL = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")
_SLUG = re.compile(r"[^a-z0-9]+")
_PHONE = re.compile(r"[^\d+]")


def clean_text(value: str | None, max_len: int = 500) -> str:
    """Strip all HTML/script, control chars and normalise whitespace."""
    if value is None:
        return ""
    value = unicodedata.normalize("NFKC", str(value))
    value = _CONTROL.sub("", value)
    value = bleach.clean(value, tags=[], attributes={}, strip=True)
    # bleach escapes & < >; un-escape the harmless ampersand for display text
    value = value.replace("&amp;", "&").strip()
    value = re.sub(r"[ \t]+", " ", value)
    return value[:max_len]


def slugify(value: str) -> str:
    value = unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode()
    return _SLUG.sub("-", value.lower()).strip("-")[:80] or "item"


def normalise_gh_phone(value: str) -> str:
    """Return a Ghana number in local 10-digit form (0XXXXXXXXX) or raise ValueError."""
    raw = _PHONE.sub("", value or "")
    if raw.startswith("+233"):
        raw = "0" + raw[4:]
    elif raw.startswith("233") and len(raw) == 12:
        raw = "0" + raw[3:]
    if not re.fullmatch(r"0[235]\d{8}", raw):
        raise ValueError("Enter a valid Ghana phone number, e.g. 0241234567")
    return raw


def safe_regex(term: str) -> str:
    """Escape user search input before using it in a Mongo $regex (prevents ReDoS/injection)."""
    return re.escape(clean_text(term, 60))


def strip_mongo_operators(obj):
    """Recursively drop keys starting with '$' or containing '.', blocking NoSQL injection."""
    if isinstance(obj, dict):
        return {k: strip_mongo_operators(v) for k, v in obj.items() if not str(k).startswith("$") and "." not in str(k)}
    if isinstance(obj, list):
        return [strip_mongo_operators(v) for v in obj]
    return obj
