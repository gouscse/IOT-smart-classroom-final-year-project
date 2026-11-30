"""
app/main.py — FastAPI application factory with lifespan startup events.

Start with:
    uvicorn app.main:app --reload          (development)
    uvicorn app.main:app --host 0.0.0.0    (production)
"""
from __future__ import annotations

from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.api.health import router as health_router
from app.api.settings import router as settings_router
from app.api.sensors import router as sensors_router
from app.api.simulation import router as simulation_router
from app.api.energy import router as energy_router
from app.api.data import router as data_router
from app.api.devices import router as devices_router
from app.api.dashboard import router as dashboard_router
from app.api.history import router as history_router
from app.api.esp32 import router as esp32_router
from app.api.v1_devices import router as v1_devices_router
from app.database.init_db import init_db
from app.services.simulation import simulation_engine
from app.services.discovery_responder import discovery_responder


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: Initialize SQLite schema and seed defaults
    init_db()
    # Start background simulation worker (ticks every 1s when data_source="simulation")
    simulation_engine.start()
    # Start background UDP auto-discovery responder (port 4210)
    discovery_responder.start()
    yield
    # Shutdown: cleanly terminate background workers
    discovery_responder.stop()
    await simulation_engine.stop()


# ---------------------------------------------------------------------------
# App factory
# ---------------------------------------------------------------------------

def create_app() -> FastAPI:
    application = FastAPI(
        title=settings.app_title,
        version=settings.app_version,
        docs_url="/docs",
        redoc_url="/redoc",
        openapi_url="/openapi.json",
        lifespan=lifespan,
    )

    # ── CORS ──────────────────────────────────────────────────────────────
    is_wildcard = "*" in settings.cors_origins_list
    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        allow_credentials=not is_wildcard,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # ── Routers ───────────────────────────────────────────────────────────
    application.include_router(health_router, prefix="/api")
    application.include_router(settings_router, prefix="/api")
    application.include_router(sensors_router, prefix="/api")
    application.include_router(simulation_router, prefix="/api")
    application.include_router(energy_router, prefix="/api")
    application.include_router(data_router, prefix="/api")
    application.include_router(devices_router, prefix="/api")
    application.include_router(dashboard_router, prefix="/api")
    application.include_router(history_router, prefix="/api")
    application.include_router(esp32_router, prefix="/api")
    application.include_router(v1_devices_router, prefix="/api")

    return application


app = create_app()
