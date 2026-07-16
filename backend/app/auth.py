import os
import time
from typing import Optional
from fastapi import Request, HTTPException, Depends
from fastapi.security import APIKeyCookie, APIKeyHeader
import bcrypt
import jwt

JWT_SECRET = os.environ.get("JWT_SECRET", "super_secret_ross_notes_key_123!")

cookie_sec = APIKeyCookie(name="token", auto_error=False)
header_sec = APIKeyHeader(name="Authorization", auto_error=False)

def hash_password(password: str) -> str:
    pwd_bytes = password.encode('utf-8')
    salt = bcrypt.gensalt(rounds=10)
    hashed = bcrypt.hashpw(pwd_bytes, salt)
    return hashed.decode('utf-8')

def verify_password(plain_password: str, hashed_password: str) -> bool:
    try:
        plain_bytes = plain_password.encode('utf-8')
        hashed_bytes = hashed_password.encode('utf-8')
        return bcrypt.checkpw(plain_bytes, hashed_bytes)
    except Exception:
        return False

def generate_access_token(user_id: str, email: str) -> str:
    payload = {
        "userId": user_id,
        "email": email,
        "exp": int(time.time()) + (24 * 60 * 60) # 24 hours
    }
    return jwt.encode(payload, JWT_SECRET, algorithm="HS256")

def generate_refresh_token() -> str:
    import uuid
    return str(uuid.uuid4())

def get_current_user_id(
    request: Request,
    token_cookie: Optional[str] = Depends(cookie_sec),
    token_header: Optional[str] = Depends(header_sec)
) -> str:
    token = None
    if token_cookie:
        token = token_cookie
    elif token_header and token_header.startswith("Bearer "):
        token = token_header[7:]
        
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated. Please log in.")
        
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=["HS256"])
        return payload["userId"]
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Invalid token. Please log in again.")
