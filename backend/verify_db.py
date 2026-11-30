"""
Verification script for Prompt 6: Database models & seeding.
"""
from sqlalchemy import inspect
from app.database import engine, SessionLocal
from app.database.init_db import init_db
from app.models import (
    SettingsRow,
    DeviceState,
    RowActivity,
    EventLog,
)

def verify():
    print("1. Running init_db()...")
    init_db()

    print("\n2. Inspecting created tables...")
    inspector = inspect(engine)
    tables = inspector.get_table_names()
    print(f"Total tables found: {len(tables)}")
    for t in sorted(tables):
        cols = [c["name"] for c in inspector.get_columns(t)]
        idxs = [idx["name"] for idx in inspector.get_indexes(t)]
        print(f"  - Table: '{t}'")
        print(f"    Columns: {cols}")
        print(f"    Indexes: {idxs}")

    print("\n3. Verifying seeded records...")
    db = SessionLocal()
    try:
        settings = db.query(SettingsRow).first()
        print(f"  - Settings row 1: mode={settings.mode}, motion_timeout_s={settings.motion_timeout_s}, ldr_threshold={settings.ldr_threshold}, tariff={settings.tariff}")
        
        devices = db.query(DeviceState).all()
        print(f"  - Devices seeded ({len(devices)}): {[d.device_id for d in devices]}")
        for d in devices:
            print(f"    {d.device_id}: state={d.state}, mode={d.mode}, confirmed={d.confirmed}")

        rows = db.query(RowActivity).all()
        print(f"  - RowActivity rows ({len(rows)}): {[r.row for r in rows]}")

        events = db.query(EventLog).all()
        print(f"  - EventLog count: {len(events)}, latest message: '{events[-1].message}'")

        assert len(tables) == 8, f"Expected 8 tables, got {len(tables)}"
        assert len(devices) == 6, f"Expected 6 devices, got {len(devices)}"
        assert len(rows) == 3, f"Expected 3 rows, got {len(rows)}"
        assert settings is not None, "Settings row missing"
        print("\nALL DATABASE VERIFICATIONS PASSED!")
    finally:
        db.close()

if __name__ == "__main__":
    verify()

