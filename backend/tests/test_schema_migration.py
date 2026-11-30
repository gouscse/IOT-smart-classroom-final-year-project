"""
backend/tests/test_schema_migration.py
Test for lightweight, idempotent schema migration in init_db().
Verifies:
1. An existing database with old schema (missing override_* columns) is migrated cleanly.
2. Existing rows and their data are preserved.
3. Missing columns receive correct defaults.
4. Missing devices are seeded without OperationalError.
5. Migration is fully idempotent on subsequent calls.
"""
import sqlite3
import pytest
from sqlalchemy import create_engine, inspect
from sqlalchemy.orm import sessionmaker

from app.database.init_db import init_db
from app.models.entities import DeviceState


def test_schema_migration_preserves_old_data_and_adds_override_columns(tmp_path):
    """
    Simulates upgrading an existing database created before override_* columns
    were added to DeviceState.
    """
    db_file = tmp_path / "legacy_classroom.db"
    db_url = f"sqlite:///{db_file}"

    # 1. Manually create the old-schema table with raw SQLite
    conn = sqlite3.connect(str(db_file))
    cursor = conn.cursor()
    cursor.execute("""
        CREATE TABLE device_states (
            device_id VARCHAR(20) PRIMARY KEY,
            state BOOLEAN NOT NULL DEFAULT 0,
            mode VARCHAR(20) NOT NULL DEFAULT 'automatic',
            confirmed BOOLEAN NOT NULL DEFAULT 1,
            updated_at DATETIME,
            source VARCHAR(20) NOT NULL DEFAULT 'startup'
        )
    """)
    # Insert existing legacy device rows
    cursor.execute("""
        INSERT INTO device_states (device_id, state, mode, confirmed, updated_at, source)
        VALUES 
            ('fan1', 1, 'automatic', 1, '2026-11-01 10:00:00', 'hardware'),
            ('light1', 0, 'manual', 1, '2026-11-01 10:05:00', 'manual')
    """)
    # Create old command_logs and event_logs without audit columns
    cursor.execute("""
        CREATE TABLE command_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            ts DATETIME NOT NULL,
            device_id VARCHAR(20) NOT NULL,
            requested_state BOOLEAN NOT NULL,
            status VARCHAR(20) NOT NULL,
            message VARCHAR(255)
        )
    """)
    cursor.execute("""
        CREATE TABLE event_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            ts DATETIME NOT NULL,
            type VARCHAR(50) NOT NULL,
            row INTEGER,
            message VARCHAR(255) NOT NULL,
            data_source VARCHAR(20) NOT NULL
        )
    """)
    conn.commit()
    conn.close()

    # Verify initial schema does NOT contain override columns
    temp_engine = create_engine(db_url)
    inspector_before = inspect(temp_engine)
    cols_before = {c["name"] for c in inspector_before.get_columns("device_states")}
    assert "override_active" not in cols_before
    assert "override_state" not in cols_before
    assert "override_until" not in cols_before

    # 2. Run init_db using a session bound to the legacy database
    TestSessionLocal = sessionmaker(bind=temp_engine)
    session = TestSessionLocal()
    try:
        init_db(session)

        # 3. Inspect updated schema
        inspector_after = inspect(temp_engine)
        cols_after = {c["name"] for c in inspector_after.get_columns("device_states")}
        assert "override_active" in cols_after
        assert "override_state" in cols_after
        assert "override_until" in cols_after

        # Verify command_logs and event_logs also received new audit columns
        cmd_cols = {c["name"] for c in inspector_after.get_columns("command_logs")}
        assert "action" in cmd_cols
        assert "duration_minutes" in cmd_cols
        assert "source_ip" in cmd_cols
        assert "user_agent" in cmd_cols

        evt_cols = {c["name"] for c in inspector_after.get_columns("event_logs")}
        assert "source_ip" in evt_cols
        assert "user_agent" in evt_cols

        # 4. Assert existing rows are preserved with original values
        fan1 = session.query(DeviceState).filter(DeviceState.device_id == "fan1").first()
        assert fan1 is not None
        assert fan1.state is True  # preserved original state
        assert fan1.source == "hardware"
        assert fan1.override_active is False  # default applied
        assert fan1.override_state is None
        assert fan1.override_until is None

        light1 = session.query(DeviceState).filter(DeviceState.device_id == "light1").first()
        assert light1 is not None
        assert light1.state is False
        assert light1.mode == "manual"
        assert light1.override_active is False

        # 5. Assert missing devices (fan2, fan3, light2, light3) were seeded
        all_devices = session.query(DeviceState).all()
        assert len(all_devices) == 6
        device_ids = {d.device_id for d in all_devices}
        assert device_ids == {"fan1", "fan2", "fan3", "light1", "light2", "light3"}

        # 6. Verify second run is idempotent (no errors)
        init_db(session)
    finally:
        session.close()
        temp_engine.dispose()

