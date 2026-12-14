"""Optional accounts + per-account usage accounting.

Nobody has to log in: the middleware auto-provisions a guest account (one
row in ``users`` plus a session cookie / bearer token) on the first API call
and meters every request into ``usage_events``. Registering upgrades that
same guest row, so a visitor keeps their usage history; logging in is purely
optional and never blocks weather endpoints. Registered users manage their
profile, usage and personal API keys (``wegent_…``, sent as ``Bearer`` or
``X-API-Key``) from their account area; guests cannot mint keys.
"""

from __future__ import annotations

import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Header, HTTPException, Query, Request, Response
from pydantic import BaseModel, Field
from starlette.middleware.base import BaseHTTPMiddleware

from app.config import settings
from app.db import get_db

COOKIE_NAME = "wegent_account"
API_KEY_PREFIX = "wegent_"
_PBKDF2_ITERATIONS = 210_000

router = APIRouter()


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _iso(moment: datetime) -> str:
    return moment.isoformat()


def _hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, _PBKDF2_ITERATIONS)
    return f"pbkdf2_sha256${_PBKDF2_ITERATIONS}${salt.hex()}${digest.hex()}"


def _verify_password(password: str, stored: str | None) -> bool:
    if not stored:
        return False
    try:
        _scheme, iterations, salt_hex, digest_hex = stored.split("$")
        digest = hashlib.pbkdf2_hmac(
            "sha256", password.encode(), bytes.fromhex(salt_hex), int(iterations)
        )
    except (ValueError, TypeError):
        return False
    return hmac.compare_digest(digest.hex(), digest_hex)


def public_account(user: dict) -> dict:
    first_name = user.get("first_name") or ""
    last_name = user.get("last_name") or ""
    display_name = user.get("display_name") or ""
    if not display_name and (first_name or last_name):
        display_name = f"{first_name} {last_name}".strip()
    return {
        "id": user["id"],
        "kind": user["kind"],
        "email": user.get("email"),
        "display_name": display_name,
        "first_name": first_name,
        "last_name": last_name,
        "is_admin": bool(user.get("is_admin")),
        "created_at": user["created_at"],
        "last_seen_at": user["last_seen_at"],
    }


def create_session(conn, user_id: int) -> str:
    """Mint a session token; only its SHA-256 hash is stored."""
    token = secrets.token_urlsafe(32)
    now = _now()
    conn.execute(
        """
        INSERT INTO sessions (token_hash, user_id, created_at, expires_at, last_seen_at)
        VALUES (?, ?, ?, ?, ?)
        """,
        (
            _hash_token(token),
            user_id,
            _iso(now),
            _iso(now + timedelta(days=settings.account_session_days)),
            _iso(now),
        ),
    )
    return token


def create_guest(conn) -> tuple[dict, str]:
    now = _iso(_now())
    cursor = conn.execute(
        """
        INSERT INTO users (display_name, kind, created_at, last_seen_at)
        VALUES ('Guest', 'guest', ?, ?)
        """,
        (now, now),
    )
    user_id = cursor.lastrowid
    token = create_session(conn, user_id)
    row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    return dict(row), token


def resolve_token(conn, token: str | None) -> dict | None:
    if not token:
        return None
    row = conn.execute(
        """
        SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = ? AND s.expires_at > ?
        """,
        (_hash_token(token), _iso(_now())),
    ).fetchone()
    if row is None:
        return None
    conn.execute(
        "UPDATE users SET last_seen_at = ? WHERE id = ?",
        (_iso(_now()), row["id"]),
    )
    user = dict(row)
    user["last_seen_at"] = _iso(_now())
    return user


def extract_token(request: Request) -> str | None:
    """Bearer / X-API-Key / X-Account-Token header wins, then the session cookie.

    The bearer value may be a session token or a per-user API key (``wegent_…``);
    both are resolved by :func:`resolve_presented_token`.
    """
    authorization = request.headers.get("authorization", "")
    if authorization.lower().startswith("bearer "):
        return authorization[7:].strip() or None
    return (
        request.headers.get("x-api-key")
        or request.headers.get("x-account-token")
        or request.cookies.get(COOKIE_NAME)
    )


def create_api_key(conn, user_id: int, name: str | None) -> tuple[dict, str]:
    """Mint a per-user API key; only its SHA-256 hash + prefix are stored."""
    full_key = API_KEY_PREFIX + secrets.token_urlsafe(32)
    now = _iso(_now())
    cursor = conn.execute(
        """
        INSERT INTO api_keys (user_id, name, key_hash, key_prefix, created_at)
        VALUES (?, ?, ?, ?, ?)
        """,
        (user_id, (name or "").strip(), _hash_token(full_key), full_key[:11], now),
    )
    row = conn.execute("SELECT * FROM api_keys WHERE id = ?", (cursor.lastrowid,)).fetchone()
    return dict(row), full_key


def resolve_api_key(conn, key: str) -> dict | None:
    if not key:
        return None
    row = conn.execute(
        """
        SELECT u.* FROM api_keys k JOIN users u ON u.id = k.user_id
        WHERE k.key_hash = ? AND k.revoked_at IS NULL
        """,
        (_hash_token(key),),
    ).fetchone()
    if row is None:
        return None
    now = _iso(_now())
    conn.execute("UPDATE api_keys SET last_used_at = ? WHERE key_hash = ?", (now, _hash_token(key)))
    conn.execute("UPDATE users SET last_seen_at = ? WHERE id = ?", (now, row["id"]))
    user = dict(row)
    user["last_seen_at"] = now
    return user


def resolve_presented_token(conn, token: str | None) -> dict | None:
    user = resolve_token(conn, token)
    # shortcut: legacy wa_ keys (pre-Wegent rename) still resolve by hash;
    # drop "wa_" once every issued key has been re-minted as wegent_.
    if user is None and token and token.startswith((API_KEY_PREFIX, "wa_")):
        user = resolve_api_key(conn, token)
    return user


def public_api_key(row: dict) -> dict:
    return {
        "id": row["id"],
        "name": row.get("name") or "",
        "key_prefix": row["key_prefix"],
        "created_at": row["created_at"],
        "last_used_at": row.get("last_used_at"),
        "revoked_at": row.get("revoked_at"),
    }


def list_api_keys(user_id: int) -> list[dict]:
    with get_db() as conn:
        rows = conn.execute(
            "SELECT * FROM api_keys WHERE user_id = ? ORDER BY id DESC", (user_id,)
        ).fetchall()
    return [dict(r) for r in rows]


def revoke_api_key(user_id: int, key_id: int) -> dict | None:
    """Soft-revoke the caller's own key; returns the row, or None if not theirs."""
    with get_db() as conn:
        row = conn.execute(
            "SELECT * FROM api_keys WHERE id = ? AND user_id = ?", (key_id, user_id)
        ).fetchone()
        if row is None:
            return None
        if row["revoked_at"] is None:
            conn.execute(
                "UPDATE api_keys SET revoked_at = ? WHERE id = ?", (_iso(_now()), key_id)
            )
            row = conn.execute("SELECT * FROM api_keys WHERE id = ?", (key_id,)).fetchone()
        return dict(row)


def endpoint_label(path: str) -> str:
    if path.startswith("/api/cities/"):
        return "/api/cities/{slug}"
    return path


def cost_for(method: str, path: str) -> int:
    """Metering weights: live provider fan-out costs more than a cache read."""
    if path == "/api/sync":
        return 10
    if path in ("/api/location", "/api/weather", "/api/location/search"):
        return 5
    if path.startswith("/api/cities/"):
        return 3
    return 1


def record_usage(user_id: int, method: str, path: str, status_code: int, ip: str | None) -> None:
    with get_db() as conn:
        conn.execute(
            """
            INSERT INTO usage_events
                (user_id, endpoint, method, status_code, cost_units, ip_address, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (user_id, endpoint_label(path), method, status_code, cost_for(method, path), ip, _iso(_now())),
        )


def usage_summary(user_id: int, include_recent: bool = True) -> dict:
    now = _now()
    today = now.date().isoformat()
    last_7d = _iso(now - timedelta(days=7))
    with get_db() as conn:
        totals = conn.execute(
            """
            SELECT COUNT(*) AS requests, COALESCE(SUM(cost_units), 0) AS units,
                   SUM(CASE WHEN substr(created_at, 1, 10) = ? THEN 1 ELSE 0 END) AS today_requests,
                   SUM(CASE WHEN substr(created_at, 1, 10) = ? THEN cost_units ELSE 0 END) AS today_units,
                   SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) AS last_7d_requests,
                   SUM(CASE WHEN created_at >= ? THEN cost_units ELSE 0 END) AS last_7d_units
            FROM usage_events WHERE user_id = ?
            """,
            (today, today, last_7d, last_7d, user_id),
        ).fetchone()
        by_endpoint = conn.execute(
            """
            SELECT endpoint, COUNT(*) AS requests, SUM(cost_units) AS units
            FROM usage_events WHERE user_id = ?
            GROUP BY endpoint ORDER BY units DESC, endpoint
            """,
            (user_id,),
        ).fetchall()
        recent = []
        if include_recent:
            recent = [
                dict(r)
                for r in conn.execute(
                    """
                    SELECT endpoint, method, status_code, cost_units, created_at
                    FROM usage_events WHERE user_id = ? ORDER BY id DESC LIMIT 20
                    """,
                    (user_id,),
                ).fetchall()
            ]
    return {
        "total_requests": totals["requests"] or 0,
        "total_units": totals["units"] or 0,
        "today_requests": totals["today_requests"] or 0,
        "today_units": totals["today_units"] or 0,
        "last_7d_requests": totals["last_7d_requests"] or 0,
        "last_7d_units": totals["last_7d_units"] or 0,
        "by_endpoint": [dict(r) for r in by_endpoint],
        "recent": recent,
    }


def normalize_email(email: str) -> str:
    email = email.strip().lower()
    if len(email) < 3 or "@" not in email:
        raise ValueError("Enter a valid email address")
    return email


def register_account(user_id: int, email: str, password: str, display_name: str | None) -> dict:
    """Upgrade a guest row in place so its usage history carries over."""
    email = normalize_email(email)
    with get_db() as conn:
        current = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        if current is None:
            raise LookupError("Account not found")
        if current["kind"] == "user":
            raise ValueError("This account is already registered")
        taken = conn.execute(
            "SELECT id FROM users WHERE email = ? AND id != ?", (email, user_id)
        ).fetchone()
        if taken:
            raise ValueError("An account with this email already exists")
        conn.execute(
            """
            UPDATE users SET kind = 'user', email = ?, password_hash = ?,
                   display_name = COALESCE(NULLIF(?, ''), display_name)
            WHERE id = ?
            """,
            (email, _hash_password(password), (display_name or "").strip(), user_id),
        )
        return dict(conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone())


def login_account(email: str, password: str) -> tuple[dict, str] | None:
    try:
        email = normalize_email(email)
    except ValueError:
        return None
    with get_db() as conn:
        row = conn.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
        if row is None or not _verify_password(password, row["password_hash"]):
            return None
        token = create_session(conn, row["id"])
        return dict(row), token


def ensure_admin_account() -> dict:
    """Idempotently seed the default admin (ADMIN_* settings).

    Creates the account on first run; on later runs only promotes/fills
    missing fields — an existing password is never reset.
    """
    email = normalize_email(settings.admin_email)
    first_name = (settings.admin_first_name or "").strip()
    last_name = (settings.admin_last_name or "").strip()
    display_name = f"{first_name} {last_name}".strip() or email.split("@")[0]
    now = _iso(_now())
    with get_db() as conn:
        row = conn.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
        if row is None:
            conn.execute(
                """
                INSERT INTO users
                    (email, password_hash, display_name, first_name, last_name,
                     is_admin, kind, created_at, last_seen_at)
                VALUES (?, ?, ?, ?, ?, 1, 'user', ?, ?)
                """,
                (email, _hash_password(settings.admin_password), display_name,
                 first_name, last_name, now, now),
            )
        else:
            conn.execute(
                """
                UPDATE users SET kind = 'user', is_admin = 1,
                    password_hash = COALESCE(password_hash, ?),
                    display_name = CASE WHEN display_name = '' THEN ? ELSE display_name END,
                    first_name = CASE WHEN first_name = '' THEN ? ELSE first_name END,
                    last_name = CASE WHEN last_name = '' THEN ? ELSE last_name END
                WHERE id = ?
                """,
                (_hash_password(settings.admin_password), display_name,
                 first_name, last_name, row["id"]),
            )
        return dict(conn.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone())


def _client_ip(request: Request) -> str | None:
    # shortcut: trust the proxy headers nginx sets; upgrade to a trusted-proxy
    # check when the API is ever exposed without the bundled nginx.
    forwarded = request.headers.get("x-forwarded-for") or request.headers.get("x-real-ip")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else None


def _set_session_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        COOKIE_NAME,
        token,
        max_age=settings.account_session_days * 86_400,
        path="/",
        httponly=True,
        samesite="lax",
    )


class AccountMiddleware(BaseHTTPMiddleware):
    """Resolve-or-create the caller's account and meter the request.

    Never rejects: unknown/expired tokens simply mint a fresh guest, so every
    endpoint stays usable without login.
    """

    async def dispatch(self, request: Request, call_next):
        path = request.url.path
        if (
            not path.startswith("/api")
            or path == "/api/health"
            or request.method == "OPTIONS"
        ):
            return await call_next(request)

        skip_create = (
            path == "/api/auth/login"
            or path.startswith("/api/admin/")
            or path.startswith("/api/account/api-keys")
        )
        user: dict | None = None
        token: str | None = None
        is_new = False
        with get_db() as conn:
            user = resolve_presented_token(conn, extract_token(request))
            if user is None and not skip_create:
                user, token = create_guest(conn)
                is_new = True
            elif user is not None:
                token = extract_token(request)

        request.state.account = user
        request.state.account_token = token

        response = await call_next(request)

        if is_new and token:
            _set_session_cookie(response, token)
            response.headers["X-Account-Id"] = str(user["id"])
            response.headers["X-Account-Token"] = token

        metered = not (
            path.startswith("/api/auth")
            or path.startswith("/api/admin")
            or path.startswith("/api/account/")
        )
        if user is not None and metered:
            record_usage(user["id"], request.method, path, response.status_code, _client_ip(request))
        return response


class RegisterRequest(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=8, max_length=128)
    display_name: str | None = Field(default=None, max_length=80)


class LoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=128)


@router.get("/api/auth/me")
def me(request: Request):
    user = request.state.account
    if user is None:  # middleware guarantees one; kept for direct calls
        raise HTTPException(401, "No account")
    return {"account": public_account(user), "usage": usage_summary(user["id"], include_recent=False)}


@router.get("/api/account/usage")
def my_usage(request: Request):
    user = request.state.account
    if user is None:
        raise HTTPException(401, "No account")
    return {"account": public_account(user), "usage": usage_summary(user["id"])}


class CreateApiKeyRequest(BaseModel):
    name: str | None = Field(default=None, max_length=80)


def _require_registered(request: Request) -> dict:
    user = request.state.account
    if user is None:
        raise HTTPException(401, "Sign in required")
    if user["kind"] != "user":
        raise HTTPException(403, "Create an account to use API keys")
    return user


@router.get("/api/account/api-keys")
def my_api_keys(request: Request):
    user = _require_registered(request)
    return {"api_keys": [public_api_key(k) for k in list_api_keys(user["id"])]}


@router.post("/api/account/api-keys", status_code=201)
def create_my_api_key(request: Request, body: CreateApiKeyRequest | None = None):
    user = _require_registered(request)
    with get_db() as conn:
        row, full_key = create_api_key(conn, user["id"], (body.name if body else None))
    # The full key is returned once here; only its hash is stored.
    return {**public_api_key(row), "api_key": full_key}


@router.delete("/api/account/api-keys/{key_id}")
def revoke_my_api_key(key_id: int, request: Request):
    user = _require_registered(request)
    row = revoke_api_key(user["id"], key_id)
    if row is None:
        raise HTTPException(404, "API key not found")
    return public_api_key(row)


@router.post("/api/auth/register")
def register(body: RegisterRequest, request: Request):
    user = request.state.account
    if user is None:
        raise HTTPException(401, "No account")
    try:
        updated = register_account(user["id"], body.email, body.password, body.display_name)
    except ValueError as exc:
        raise HTTPException(409, str(exc)) from exc
    return {"account": public_account(updated), "token": request.state.account_token}


@router.post("/api/auth/login")
def login(body: LoginRequest, response: Response):
    result = login_account(body.email, body.password)
    if result is None:
        raise HTTPException(401, "Invalid email or password")
    user, token = result
    _set_session_cookie(response, token)
    response.headers["X-Account-Token"] = token
    response.headers["X-Account-Id"] = str(user["id"])
    return {"account": public_account(user), "token": token}


@router.post("/api/auth/logout")
def logout(request: Request, response: Response):
    token = extract_token(request)
    if token:
        with get_db() as conn:
            conn.execute("DELETE FROM sessions WHERE token_hash = ?", (_hash_token(token),))
    response.delete_cookie(COOKIE_NAME, path="/")
    return {"ok": True}


@router.get("/api/admin/accounts")
def admin_accounts(
    x_admin_token: str | None = Header(default=None, alias="X-Admin-Token"),
    limit: int = Query(default=100, ge=1, le=500),
):
    """Operator accounting: per-account totals. Disabled unless a token is set."""
    if not settings.accounting_admin_token:
        raise HTTPException(404, "Not found")
    if not x_admin_token or not hmac.compare_digest(x_admin_token, settings.accounting_admin_token):
        raise HTTPException(401, "Invalid admin token")
    with get_db() as conn:
        rows = conn.execute(
            """
            SELECT u.id, u.kind, u.email, u.display_name, u.created_at, u.last_seen_at,
                   COUNT(e.id) AS total_requests,
                   COALESCE(SUM(e.cost_units), 0) AS total_units,
                   MAX(e.created_at) AS last_request_at
            FROM users u LEFT JOIN usage_events e ON e.user_id = u.id
            GROUP BY u.id ORDER BY total_units DESC, u.id LIMIT ?
            """,
            (limit,),
        ).fetchall()
    return {
        "generated_at": _iso(_now()),
        "accounts": [
            {
                "id": r["id"],
                "kind": r["kind"],
                "email": r["email"],
                "display_name": r["display_name"],
                "created_at": r["created_at"],
                "last_seen_at": r["last_seen_at"],
                "total_requests": r["total_requests"],
                "total_units": r["total_units"],
                "last_request_at": r["last_request_at"],
            }
            for r in rows
        ],
    }
