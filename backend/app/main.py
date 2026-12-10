"""Trey Wardrobe API: FastAPI + MongoDB Atlas."""
import logging
import time
import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse, ORJSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from .core import db as dbmod
from .core.config import settings
from .core.ratelimit import client_ip, limiter
from .core.realtime import hub
from .routers import admin, auth, orders, products, public
from .services import notify
from .services.seed import seed

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("trey")
MAX_BODY = 6 * 1024 * 1024


@asynccontextmanager
async def lifespan(app: FastAPI):
    if not getattr(app.state, "external_db", False):
        await dbmod.connect()
    await seed()
    await hub.start()
    notify.log_status()
    yield
    await notify.drain()
    await hub.stop()
    await dbmod.close()


app = FastAPI(
    title=settings.APP_NAME,
    version="1.0.0",
    lifespan=lifespan,
    default_response_class=ORJSONResponse,
    docs_url=None if settings.is_production else "/docs",
    redoc_url=None,
    openapi_url=None if settings.is_production else "/openapi.json",
)

app.add_middleware(GZipMiddleware, minimum_size=1024)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Idempotency-Key"],
    max_age=600,
)


@app.middleware("http")
async def guard(request: Request, call_next):
    rid = request.headers.get("x-request-id", "")[:64] or uuid.uuid4().hex
    # reject oversize bodies before reading them
    cl = request.headers.get("content-length")
    if cl and cl.isdigit() and int(cl) > MAX_BODY:
        return JSONResponse({"detail": "Request too large"}, status_code=413)
    # global per-IP limit (route-specific limits are stricter)
    if request.url.path.startswith("/api") and request.method != "OPTIONS":
        ok, remaining, retry = await limiter.hit(f"global:{client_ip(request)}", settings.RATE_LIMIT_DEFAULT)
        if not ok:
            return JSONResponse({"detail": "Too many requests"}, status_code=429, headers={"Retry-After": str(retry)})
    start = time.perf_counter()
    response = await call_next(request)
    h = response.headers
    h["X-Request-ID"] = rid
    h["X-Content-Type-Options"] = "nosniff"
    h["X-Frame-Options"] = "DENY"
    h["Referrer-Policy"] = "strict-origin-when-cross-origin"
    h["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    h["Cross-Origin-Opener-Policy"] = "same-origin"
    if request.url.path == "/docs" and not settings.is_production:
        # Swagger UI needs its CDN script/styles and an inline bootstrap script.
        h["Content-Security-Policy"] = (
            "default-src 'none'; script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; "
            "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; "
            "img-src 'self' data: https://fastapi.tiangolo.com; connect-src 'self'; frame-ancestors 'none'"
        )
    else:
        h["Content-Security-Policy"] = "default-src 'none'; img-src 'self' data:; frame-ancestors 'none'"
    if settings.is_production:
        h["Strict-Transport-Security"] = "max-age=63072000; includeSubDomains; preload"
    if request.url.path.startswith("/api/admin") or request.url.path.startswith("/api/auth"):
        h["Cache-Control"] = "no-store"
    log.info("%s %s %s %.1fms rid=%s", request.method, request.url.path, response.status_code,
             (time.perf_counter() - start) * 1000, rid)
    return response


@app.exception_handler(RequestValidationError)
async def validation_handler(request: Request, exc: RequestValidationError):
    errors = []
    for e in exc.errors():
        loc = ".".join(str(x) for x in e.get("loc", []) if x not in ("body", "query", "path"))
        msg = str(e.get("msg", "Invalid value")).replace("Value error, ", "")
        errors.append({"field": loc, "message": msg})
    first = errors[0]["message"] if errors else "Invalid input"
    return JSONResponse({"detail": first, "errors": errors}, status_code=422)


@app.exception_handler(StarletteHTTPException)
async def http_handler(request: Request, exc: StarletteHTTPException):
    return JSONResponse({"detail": exc.detail}, status_code=exc.status_code, headers=getattr(exc, "headers", None))


@app.exception_handler(Exception)
async def unhandled(request: Request, exc: Exception):
    log.exception("Unhandled error on %s", request.url.path)
    return JSONResponse({"detail": "Something went wrong. Please try again."}, status_code=500)


for r in (auth.router, products.router, orders.router, admin.router, public.router):
    app.include_router(r)
