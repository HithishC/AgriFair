"""Password hashing and revocable opaque browser sessions."""

import hashlib
import secrets
import time

from app.database import connect, transaction


SESSION_COOKIE = "agrifair_session"
SESSION_SECONDS = 12 * 60 * 60
PASSWORD_ITERATIONS = 310_000


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, PASSWORD_ITERATIONS)
    return f"pbkdf2_sha256${PASSWORD_ITERATIONS}${salt.hex()}${digest.hex()}"


def verify_password(password: str, encoded: str) -> bool:
    try:
        algorithm, iterations, salt_hex, digest_hex = encoded.split("$", 3)
        if algorithm != "pbkdf2_sha256":
            return False
        calculated = hashlib.pbkdf2_hmac(
            "sha256", password.encode("utf-8"), bytes.fromhex(salt_hex), int(iterations)
        )
        return secrets.compare_digest(calculated.hex(), digest_hex)
    except (ValueError, TypeError, AttributeError):
        return False


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode("ascii")).hexdigest()


def create_session(account: dict) -> str:
    token = secrets.token_urlsafe(32)
    expires = int(time.time()) + SESSION_SECONDS
    with transaction(immediate=True) as connection:
        connection.execute(
            "INSERT INTO sessions (token_hash, user_id, role, expires_at) VALUES (?, ?, ?, ?)",
            (_token_hash(token), account["id"], account["role"], expires),
        )
    return token


def read_session(token: str) -> dict | None:
    if len(token) > 128:
        return None
    with connect() as connection:
        row = connection.execute(
            "SELECT user_id, role, expires_at FROM sessions WHERE token_hash = ?",
            (_token_hash(token),),
        ).fetchone()
    if row is None:
        return None
    if row["expires_at"] <= int(time.time()):
        revoke_session(token)
        return None
    return {"sub": str(row["user_id"]), "role": row["role"], "exp": row["expires_at"]}


def revoke_session(token: str | None) -> None:
    if not token or len(token) > 128:
        return
    with transaction(immediate=True) as connection:
        connection.execute("DELETE FROM sessions WHERE token_hash = ?", (_token_hash(token),))
