from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Request, status

from ..core.config import settings
from ..core.db import db, mongo
from ..core.ratelimit import check_lockout, clear_failures, client_ip, rate_limit, register_failure
from ..core.security import (
    create_access_token,
    hash_password,
    password_policy_errors,
    require_admin,
    verify_password,
)
from ..models.schemas import LoginIn, PasswordChange, ProfileUpdate, TokenOut, utcnow

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _admin_public(a: dict) -> dict:
    return {"id": str(a["_id"]), "email": a["email"], "name": a.get("name", "Admin"), "avatar": a.get("avatar") or None}


@router.post("/login", response_model=TokenOut, dependencies=[Depends(rate_limit(settings.RATE_LIMIT_AUTH, "auth"))])
async def login(body: LoginIn, request: Request):
    email = body.email.lower()
    ip = client_ip(request)
    # lock both the account and the IP, so attackers can't rotate either one
    keys = [f"acct:{email}", f"ip:{ip}"]
    for k in keys:
        await check_lockout(k)

    admin = await db().admins.find_one({"email": email, "is_active": True})
    if not verify_password(body.password, admin.get("password_hash") if admin else None):
        for k in keys:
            await register_failure(k)
        await db().audit_log.insert_one({"action": "login_failed", "email": email, "ip": ip, "created_at": utcnow()})
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Incorrect email or password")

    for k in keys:
        await clear_failures(k)
    await db().admins.update_one({"_id": admin["_id"]}, {"$set": {"last_login_at": utcnow(), "last_login_ip": ip}})
    await db().audit_log.insert_one({"action": "login", "email": email, "ip": ip, "created_at": utcnow()})
    token = create_access_token(str(admin["_id"]), email, admin.get("token_version", 0))
    return TokenOut(access_token=token, expires_in=settings.ACCESS_TOKEN_MINUTES * 60, admin=_admin_public(admin))


@router.get("/me")
async def me(admin=Depends(require_admin)):
    return _admin_public(admin)


@router.patch("/me")
async def update_me(body: ProfileUpdate, admin=Depends(require_admin)):
    """Update the signed-in admin's display name and/or profile photo."""
    changes = body.model_dump(exclude_none=True)
    if not changes:
        return _admin_public(admin)
    sets = {k: v for k, v in changes.items() if v != ""}
    unsets = {k: "" for k, v in changes.items() if v == ""}
    if "avatar" in sets and mongo.fs is not None and not await db()["media.files"].find_one({"_id": ObjectId(sets["avatar"].rsplit("/", 1)[1])}):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "That photo wasn't found; upload it again")
    update: dict = {}
    if sets:
        update["$set"] = sets
    if unsets:
        update["$unset"] = unsets
    await db().admins.update_one({"_id": admin["_id"]}, update)
    await db().audit_log.insert_one({"action": "profile_update", "email": admin["email"], "fields": sorted(changes), "created_at": utcnow()})
    return _admin_public(await db().admins.find_one({"_id": admin["_id"]}))


@router.post("/logout-all")
async def logout_all(admin=Depends(require_admin)):
    await db().admins.update_one({"_id": admin["_id"]}, {"$inc": {"token_version": 1}})
    return {"ok": True}


@router.post("/change-password", dependencies=[Depends(rate_limit(settings.RATE_LIMIT_AUTH, "auth"))])
async def change_password(body: PasswordChange, admin=Depends(require_admin)):
    if not verify_password(body.current_password, admin.get("password_hash")):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Current password is incorrect")
    errs = password_policy_errors(body.new_password)
    if errs:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Password needs " + ", ".join(errs))
    await db().admins.update_one(
        {"_id": admin["_id"]},
        {"$set": {"password_hash": hash_password(body.new_password)}, "$inc": {"token_version": 1}},
    )
    return {"ok": True, "message": "Password changed. Please sign in again."}
