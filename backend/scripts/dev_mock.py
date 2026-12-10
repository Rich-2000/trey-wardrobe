"""Run the API against an in-memory database (no Atlas needed) for quick demos.

    python -m scripts.dev_mock      # http://localhost:8000  (admin: trey@demo.com / DemoPass123)

Data is lost on restart and image uploads are disabled. Use a real MONGODB_URI for anything else.
"""
import os

os.environ.setdefault("ADMIN_EMAIL", "trey@demo.com")
os.environ.setdefault("ADMIN_PASSWORD", "DemoPass123")
os.environ.setdefault("TRUSTED_PROXY_COUNT", "0")

import uvicorn
from mongomock_motor import AsyncMongoMockClient

from app.core import db as dbmod
from app.main import app

async def _connect_mock():
    await dbmod.connect(AsyncMongoMockClient())


app.state.external_db = True


if __name__ == "__main__":
    import asyncio

    async def main():
        await _connect_mock()
        config = uvicorn.Config(app, host="0.0.0.0", port=int(os.getenv("PORT", "8000")), log_level="info")
        await uvicorn.Server(config).serve()

    asyncio.run(main())
