"""
backend/app/services/esp32_service.py
Service for tracking ESP32 microcontroller registration, connectivity state, and Wi-Fi telemetry metrics.
"""
from __future__ import annotations

import logging
from datetime import datetime
from typing import Optional
from sqlalchemy.orm import Session

from app.models.entities import ESP32Device, EventLog, utc_now
from app.schemas.esp32 import ESP32StatusResponse
from app.schemas.telemetry import TelemetryPayload
from app.services.settings_service import get_settings
from app.services.energy import ensure_utc

logger = logging.getLogger("smart_classroom.esp32")


def update_esp32_registry(
    db: Session,
    payload: TelemetryPayload,
    client_ip: Optional[str],
    ts: datetime,
) -> ESP32Device:
    """
    Register or update an ESP32 microcontroller in the registry.
    Audit-logs first detection and any subsequent IP address change.
    """
    effective_ip = client_ip if client_ip and client_ip not in ("unknown", "testclient") else None
    device_id = payload.device_id or (f"esp32-{effective_ip}" if effective_ip else "esp32-default")

    esp_dev = db.query(ESP32Device).filter(ESP32Device.device_id == device_id).first()

    if not esp_dev:
        # Check if there is an existing esp32-default that should be adopted
        if device_id != "esp32-default":
            fallback_dev = db.query(ESP32Device).filter(ESP32Device.device_id == "esp32-default").first()
            if fallback_dev:
                fallback_dev.device_id = device_id
                esp_dev = fallback_dev

    if not esp_dev:
        # First detection of this device
        esp_dev = ESP32Device(
            device_id=device_id,
            ip=effective_ip,
            fw_version=payload.fw_version or "1.0.0",
            wifi_rssi=payload.wifi_rssi,
            wifi_ssid=payload.wifi_ssid,
            first_seen=ts,
            last_seen=ts,
        )
        db.add(esp_dev)
        db.add(
            EventLog(
                ts=ts,
                type="esp32_discovered",
                row=None,
                message=f"ESP32 auto-detected: ID {device_id} at IP {effective_ip or 'unknown'}",
                data_source="hardware",
                source_ip=effective_ip,
            )
        )
        logger.info(f"ESP32 auto-detected: ID {device_id} at IP {effective_ip or 'unknown'}")
    else:
        # Check if IP address changed
        if effective_ip and esp_dev.ip and esp_dev.ip != effective_ip:
            old_ip = esp_dev.ip
            esp_dev.ip = effective_ip
            db.add(
                EventLog(
                    ts=ts,
                    type="esp32_ip_change",
                    row=None,
                    message=f"ESP32 {device_id} IP changed: {old_ip} -> {effective_ip}",
                    data_source="hardware",
                    source_ip=effective_ip,
                )
            )
            logger.info(f"ESP32 {device_id} IP changed: {old_ip} -> {effective_ip}")
        elif effective_ip and not esp_dev.ip:
            esp_dev.ip = effective_ip

        if payload.fw_version:
            esp_dev.fw_version = payload.fw_version
        if payload.wifi_rssi is not None:
            esp_dev.wifi_rssi = payload.wifi_rssi
        if payload.wifi_ssid:
            esp_dev.wifi_ssid = payload.wifi_ssid

        esp_dev.last_seen = ts

    return esp_dev


def get_esp32_status(db: Session, now: Optional[datetime] = None) -> ESP32StatusResponse:
    """
    Determine current ESP32 connectivity state and telemetry metrics.
    States:
      - 'searching': No ESP32 hardware device has ever transmitted telemetry
      - 'connected': Telemetry received within stale_threshold_s (default 15s)
      - 'stale': Telemetry age is between stale_threshold_s and 60.0s
      - 'offline': Telemetry age exceeds 60.0s
    """
    ts = ensure_utc(now or utc_now())
    settings = get_settings(db)
    stale_cutoff = float(settings.stale_threshold_s)

    # Fetch the most recently seen ESP32
    esp_dev = db.query(ESP32Device).order_by(ESP32Device.last_seen.desc()).first()
    if not esp_dev:
        return ESP32StatusResponse(
            state="searching",
            device_id=None,
            ip=None,
            rssi=None,
            ssid=None,
            fw_version=None,
            first_seen=None,
            last_seen=None,
            age_s=None,
        )

    last_seen_utc = ensure_utc(esp_dev.last_seen)
    age_s = max(0.0, round((ts - last_seen_utc).total_seconds(), 1))

    if age_s > 60.0:
        state = "offline"
    elif age_s > stale_cutoff:
        state = "stale"
    else:
        state = "connected"

    return ESP32StatusResponse(
        state=state,
        device_id=esp_dev.device_id,
        ip=esp_dev.ip,
        rssi=esp_dev.wifi_rssi,
        ssid=esp_dev.wifi_ssid,
        fw_version=esp_dev.fw_version,
        first_seen=ensure_utc(esp_dev.first_seen),
        last_seen=last_seen_utc,
        age_s=age_s,
    )

