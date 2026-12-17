from fastapi import APIRouter, HTTPException, Depends, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from app.core.database import get_db
from app.core.security import (
    hash_password,
    verify_password,
    create_access_token,
    decode_access_token,
)
from app.models.auth_schemas import (
    RegisterRequest,
    LoginRequest,
    TokenResponse,
    ChangePasswordRequest,
    ForgotPasswordRequest,
    PasswordOtpRequest,
    ResetPasswordWithOtpRequest,
    ChangePasswordWithOtpRequest,
)
from app.services.email_service import send_otp_email, email_dev_mode
from app.services.otp_service import create_and_store_otp, verify_otp
from bson import ObjectId
from datetime import datetime
import logging

logger = logging.getLogger(__name__)

OTP_PURPOSE_RESET = "password_reset"
OTP_PURPOSE_CHANGE = "password_change"

router = APIRouter(prefix="/api/auth", tags=["authentication"])
# auto_error=False so a missing/malformed Authorization header raises 401 (Unauthorized)
# instead of FastAPI's default 403 (Forbidden), which was misleading during auth transitions.
security = HTTPBearer(auto_error=False)

# ==================== LOGIN BRUTE-FORCE PROTECTION ====================
# Tracked in MongoDB (not an in-memory dict) so lockouts survive a restart and
# stay correct if the API is ever scaled to multiple worker processes.
MAX_FAILED_LOGIN_ATTEMPTS = 5
LOGIN_LOCKOUT_MINUTES = 15
LOGIN_ATTEMPT_WINDOW_MINUTES = 15


async def _check_login_lockout(db, email: str) -> None:
    """Raise 429 if this email is currently locked out from too many failed attempts."""
    from datetime import timedelta
    record = await db.login_attempts.find_one({"email": email})
    if record and record.get("locked_until") and record["locked_until"] > datetime.utcnow():
        remaining_seconds = (record["locked_until"] - datetime.utcnow()).total_seconds()
        remaining_minutes = max(1, round(remaining_seconds / 60))
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Too many failed login attempts. Try again in {remaining_minutes} minute(s).",
        )


async def _record_failed_login(db, email: str) -> None:
    """Increment the failed-attempt counter for this email and lock it out if the threshold is hit."""
    from datetime import timedelta
    now = datetime.utcnow()
    record = await db.login_attempts.find_one({"email": email})

    window_expired = (
        not record
        or not record.get("first_failed_at")
        or (now - record["first_failed_at"]) > timedelta(minutes=LOGIN_ATTEMPT_WINDOW_MINUTES)
    )
    failed_count = 1 if window_expired else record.get("failed_count", 0) + 1
    first_failed_at = now if window_expired else record["first_failed_at"]

    update = {"email": email, "failed_count": failed_count, "first_failed_at": first_failed_at}
    if failed_count >= MAX_FAILED_LOGIN_ATTEMPTS:
        update["locked_until"] = now + timedelta(minutes=LOGIN_LOCKOUT_MINUTES)
        logger.warning("Login lockout triggered for %s after %d failed attempts", email, failed_count)

    await db.login_attempts.update_one({"email": email}, {"$set": update}, upsert=True)


async def _clear_failed_login(db, email: str) -> None:
    """Reset the failed-attempt counter after a successful login."""
    await db.login_attempts.delete_one({"email": email})


# ==================== AUTH DEPENDENCY ====================

async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Get current authenticated user"""
    if not credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
            headers={"WWW-Authenticate": "Bearer"},
        )
    token = credentials.credentials

    payload = decode_access_token(token)

    if not payload or "user_id" not in payload:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
        )

    db = get_db()

    try:
        user = await db["users"].find_one(
            {"_id": ObjectId(payload["user_id"])}
        )
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token payload",
        )

    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found",
        )

    if not user.get("is_active", True):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is disabled",
        )

    return user


class RoleChecker:
    def __init__(self, allowed_roles: list):
        self.allowed_roles = allowed_roles

    def __call__(self, user: dict = Depends(get_current_user)):
        if user.get("role") not in self.allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Role '{user.get('role')}' does not have enough permissions. Required: {self.allowed_roles}",
            )
        return user


require_admin = RoleChecker(["admin"])
require_manager = RoleChecker(["admin", "manager"])
require_recruiter = RoleChecker(["admin", "recruiter"])
require_mentor = RoleChecker(["admin", "mentor"])
require_candidate = RoleChecker(["admin", "candidate", "employee", "recruiter", "mentor", "manager"])


async def get_manager_employees(
    current_user: dict = Depends(get_current_user),
):
    """Return None (admin sees all) or List[str] of managed employee IDs for a manager."""
    from fastapi import HTTPException
    role = current_user.get("role", "")
    if role == "admin":
        return None
    if role == "manager":
        db = get_db()
        cursor = db["users"].find({"manager_id": str(current_user["_id"])}, {"_id": 1})
        return [str(u["_id"]) async for u in cursor]
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Access denied: admin or manager role required",
    )


# ==================== REGISTER (DISABLED) ====================

@router.post("/register")
async def register(_: RegisterRequest):
    """Public registration is disabled. Use admin panel to create accounts."""
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Self-registration is disabled. Contact your administrator to create an account.",
    )


# ==================== LOGIN ====================

@router.post("/login", response_model=TokenResponse)
async def login(request: LoginRequest):
    db = get_db()
    email = request.email.strip().lower()

    await _check_login_lockout(db, email)

    user = await db["users"].find_one({"email": email})

    if not user or not verify_password(request.password, user["password"]):
        await _record_failed_login(db, email)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )

    if not user.get("is_active", True):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is disabled",
        )

    await _clear_failed_login(db, email)

    user_id = str(user["_id"])
    role = user.get("role", "candidate")

    # Update last login
    await db["users"].update_one(
        {"_id": user["_id"]},
        {"$set": {"last_login": datetime.utcnow()}}
    )

    access_token = create_access_token(user_id, user["email"], role)
    must_change = bool(user.get("must_change_password", False))

    logger.info(f"User logged in: {email} must_change_password={must_change}")

    return TokenResponse(
        access_token=access_token,
        user_id=user_id,
        email=user["email"],
        full_name=user["full_name"],
        role=role,
        must_change_password=must_change,
    )


# ==================== GET PROFILE ====================

@router.get("/me")
async def get_current_user_profile(
    current_user: dict = Depends(get_current_user),
):
    return {
        "user_id": str(current_user["_id"]),
        "email": current_user["email"],
        "full_name": current_user["full_name"],
        "role": current_user.get("role", "candidate"),
        "is_active": current_user.get("is_active", True),
        "is_verified": current_user.get("is_verified", False),
        "must_change_password": bool(current_user.get("must_change_password", False)),
        "employee_id": current_user.get("employee_id"),
        "department_id": current_user.get("department_id"),
        "manager_id": current_user.get("manager_id"),
        "created_at": current_user["created_at"].isoformat() if current_user.get("created_at") else None,
        "updated_at": current_user["updated_at"].isoformat() if current_user.get("updated_at") else None,
        "last_login": current_user["last_login"].isoformat() if current_user.get("last_login") else None,
    }


# ==================== EMAIL OTP PASSWORD FLOWS ====================

def _generic_otp_sent_response(email: str, send_result: dict) -> dict:
    payload = {
        "message": "If an account exists for that email, a verification code has been sent.",
        "email": email,
        "expires_in_minutes": 10,
    }
    # Only expose OTP in local/dev mode so QA can test without Graph.
    if email_dev_mode() and send_result.get("dev_otp"):
        payload["dev_otp"] = send_result["dev_otp"]
        payload["mode"] = "dev"
    return payload


async def _send_otp_for_email(email: str, purpose: str) -> dict:
    otp = await create_and_store_otp(email, purpose)
    purpose_label = "password reset" if purpose == OTP_PURPOSE_RESET else "password change"
    try:
        result = await send_otp_email(email, otp, purpose=purpose_label)
    except Exception as exc:
        logger.error("Failed to send OTP email to %s: %s", email, exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to send verification email right now. Please try again later.",
        ) from exc
    if email_dev_mode():
        result["dev_otp"] = otp
    return result


@router.post("/forgot-password")
async def forgot_password(request: ForgotPasswordRequest):
    """
    Unauthenticated: send a password-reset OTP to the user's CompanyXYZ mailbox.
    Always returns a generic success message to avoid email enumeration.
    """
    email = request.email.strip().lower()
    db = get_db()
    user = await db["users"].find_one({"email": email, "is_active": True})

    if not user:
        # Same shape as success — do not reveal whether the account exists.
        return {
            "message": "If an account exists for that email, a verification code has been sent.",
            "email": email,
            "expires_in_minutes": 10,
        }

    try:
        send_result = await _send_otp_for_email(email, OTP_PURPOSE_RESET)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=str(exc)) from exc

    return _generic_otp_sent_response(email, send_result)


@router.post("/reset-password")
async def reset_password_with_otp(request: ResetPasswordWithOtpRequest):
    """Unauthenticated: verify OTP and set a new password."""
    email = request.email.strip().lower()
    db = get_db()
    user = await db["users"].find_one({"email": email})
    if not user or not user.get("is_active", True):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid email or verification code.")

    try:
        await verify_otp(email, request.otp, OTP_PURPOSE_RESET, consume=True)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    await db["users"].update_one(
        {"_id": user["_id"]},
        {
            "$set": {
                "password": hash_password(request.new_password),
                "must_change_password": False,
                "updated_at": datetime.utcnow(),
            }
        },
    )
    logger.info("Password reset via OTP: %s", email)
    return {"message": "Password updated successfully. You can sign in with your new password."}


@router.post("/password-otp")
async def request_password_otp(
    request: PasswordOtpRequest,
    current_user: dict = Depends(get_current_user),
):
    """Authenticated: send OTP to the logged-in user's email for password change."""
    email = current_user["email"].strip().lower()
    # First-time forced change and voluntary change both use password_change purpose.
    _ = request.purpose

    try:
        send_result = await _send_otp_for_email(email, OTP_PURPOSE_CHANGE)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=str(exc)) from exc

    payload = {
        "message": f"A verification code was sent to {email}.",
        "email": email,
        "expires_in_minutes": 10,
    }
    if email_dev_mode() and send_result.get("dev_otp"):
        payload["dev_otp"] = send_result["dev_otp"]
        payload["mode"] = "dev"
    return payload


@router.post("/change-password-otp")
async def change_password_with_otp(
    request: ChangePasswordWithOtpRequest,
    current_user: dict = Depends(get_current_user),
):
    """
    Authenticated password change verified by email OTP.
    If must_change_password is false and current_password is provided, it is checked.
    For first-time forced change, current_password is optional (user already logged in).
    """
    db = get_db()
    email = current_user["email"].strip().lower()
    must_change = bool(current_user.get("must_change_password", False))

    if not must_change and request.current_password:
        if not verify_password(request.current_password, current_user["password"]):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Current password is incorrect",
            )

    try:
        await verify_otp(email, request.otp, OTP_PURPOSE_CHANGE, consume=True)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    await db["users"].update_one(
        {"_id": current_user["_id"]},
        {
            "$set": {
                "password": hash_password(request.new_password),
                "must_change_password": False,
                "updated_at": datetime.utcnow(),
            }
        },
    )
    logger.info("Password changed via OTP: %s", email)
    return {"message": "Password changed successfully", "must_change_password": False}


# ==================== CHANGE PASSWORD ====================

@router.post("/change-password")
async def change_password(
    request: ChangePasswordRequest,
    current_user: dict = Depends(get_current_user),
):
    """
    Legacy change-password (current password only).
    Blocked when must_change_password is set — use the OTP flow instead.
    """
    if current_user.get("must_change_password"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Email verification is required. Request a code and use /change-password-otp.",
        )

    db = get_db()

    if not verify_password(request.current_password, current_user["password"]):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Current password is incorrect",
        )

    hashed_new_password = hash_password(request.new_password)

    await db["users"].update_one(
        {"_id": current_user["_id"]},
        {
            "$set": {
                "password": hashed_new_password,
                "must_change_password": False,
                "updated_at": datetime.utcnow(),
            }
        },
    )

    logger.info(f"Password changed: {current_user['email']}")

    return {"message": "Password changed successfully"}


# ==================== LOGOUT ====================

@router.post("/logout")
async def logout(current_user: dict = Depends(get_current_user)):
    logger.info(f"User logged out: {current_user['email']}")
    return {"message": "Logged out successfully"}