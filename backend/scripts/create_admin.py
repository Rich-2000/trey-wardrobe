"""Create or reset the admin login and remove every other admin account:

    python -m scripts.create_admin owner@example.com
"""
import asyncio
import getpass
import sys

from app.core import db as dbmod
from app.core.security import hash_password, password_policy_errors
from app.models.schemas import utcnow


async def main(email: str) -> None:
    pw = getpass.getpass("New password: ")
    if pw != getpass.getpass("Repeat password: "):
        sys.exit("Passwords do not match")
    errs = password_policy_errors(pw)
    if errs:
        sys.exit("Password needs " + ", ".join(errs))
    await dbmod.connect()
    await dbmod.db().admins.update_one(
        {"email": email.lower()},
        {"$set": {"password_hash": hash_password(pw), "is_active": True, "name": "Trey"},
         "$inc": {"token_version": 1}, "$setOnInsert": {"created_at": utcnow()}},
        upsert=True,
    )
    removed = (await dbmod.db().admins.delete_many({"email": {"$ne": email.lower()}})).deleted_count
    print(f"Admin {email} is ready. It is now the only login" + (f" ({removed} other removed)." if removed else "."))
    await dbmod.close()


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Usage: python -m scripts.create_admin EMAIL")
    asyncio.run(main(sys.argv[1]))
