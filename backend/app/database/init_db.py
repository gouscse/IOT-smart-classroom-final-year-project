"""
Database initialization and seeding routines.
Invoked at application startup to ensure schema and initial records exist.
"""
from __future__ import annotations

import logging
from sqlalchemy import inspect, text
from sqlalchemy.orm import Session
from app.database.session import engine, Base, SessionLocal
from app.config import settings
from app.models.entities import (
    SettingsRow,
    DeviceState,
    RowActivity,
    EventLog,
    utc_now,
)

logger = logging.getLogger("smart_classroom.database")


def migrate_missing_columns(bind_engine=None) -> list[str]:
    """
    Idempotent, lightweight schema migration.
    Inspects all tables declared in Base.metadata and compares declared columns
    against physical database columns. Runs ALTER TABLE ... ADD COLUMN
    for any missing columns without dropping or modifying existing data.
    """
    eng = bind_engine or engine
    inspector = inspect(eng)
    dialect = eng.dialect
    added_columns: list[str] = []

    with eng.connect() as conn:
        for table_name, table in Base.metadata.tables.items():
            if not inspector.has_table(table_name):
                continue
            existing_cols = {c["name"] for c in inspector.get_columns(table_name)}
            for col in table.columns:
                if col.name not in existing_cols:
                    type_sql = col.type.compile(dialect=dialect)
                    default_clause = ""
                    null_clause = ""

                    if col.default is not None and hasattr(col.default, "arg"):
                        arg = col.default.arg
                        if not callable(arg):
                            if isinstance(arg, bool):
                                default_clause = f" DEFAULT {1 if arg else 0}"
                            elif isinstance(arg, (int, float)):
                                default_clause = f" DEFAULT {arg}"
                            elif isinstance(arg, str):
                                default_clause = f" DEFAULT '{arg}'"

                    if not col.nullable:
                        if not default_clause:
                            type_upper = str(type_sql).upper()
                            if "INT" in type_upper or "BOOL" in type_upper:
                                default_clause = " DEFAULT 0"
                            elif "VARCHAR" in type_upper or "TEXT" in type_upper:
                                default_clause = " DEFAULT ''"
                            else:
                                default_clause = " DEFAULT 0"
                        null_clause = " NOT NULL"

                    sql = text(f"ALTER TABLE {table_name} ADD COLUMN {col.name} {type_sql}{null_clause}{default_clause}")
                    try:
                        conn.execute(sql)
                        col_id = f"{table_name}.{col.name}"
                        added_columns.append(col_id)
                        logger.info(f"Schema migration: added column {col_id} via ALTER TABLE")
                    except Exception as ex:
                        logger.warning(f"Schema migration could not add column {table_name}.{col.name}: {ex}")
        conn.commit()

    if added_columns:
        logger.info(f"Schema migration completed: added {len(added_columns)} missing columns: {', '.join(added_columns)}")
    else:
        logger.debug("Schema migration: all table columns up to date.")

    return added_columns


def init_db(db: Session | None = None) -> None:
    """
    Creates all tables in the SQLite database, migrates any missing columns,
    and seeds default records if they do not already exist.
    """
    bind_engine = db.get_bind() if (db is not None and hasattr(db, "get_bind") and db.get_bind() is not None) else engine

    # 1. Create all tables defined in Base metadata (if not already present)
    Base.metadata.create_all(bind=bind_engine)

    # 2. Idempotent schema migration: inspect & add any missing columns in existing tables
    migrate_missing_columns(bind_engine)

    close_session = False
    if db is None:
        db = SessionLocal()
        close_session = True

    try:
        # 1. Seed singleton SettingsRow (id=1)
        existing_settings = db.query(SettingsRow).filter(SettingsRow.id == 1).first()
        if not existing_settings:
            default_settings = SettingsRow(
                id=1,
                mode="automatic",
                motion_timeout_s=10,
                ldr_threshold=2000,
                ldr_dark_when="below",
                stale_threshold_s=15,
                tariff=8.0,
                fan1_w=75.0,
                fan2_w=75.0,
                fan3_w=75.0,
                light1_w=18.0,
                light2_w=18.0,
                light3_w=18.0,
                data_source=settings.default_data_mode,
                updated_at=utc_now(),
            )
            db.add(default_settings)
            logger.info("Seeded default settings row (id=1).")

        # 2. Seed 6 hardware devices (3 fans, 3 lights)
        device_ids = ["fan1", "fan2", "fan3", "light1", "light2", "light3"]
        for dev_id in device_ids:
            existing_dev = db.query(DeviceState).filter(DeviceState.device_id == dev_id).first()
            if not existing_dev:
                dev = DeviceState(
                    device_id=dev_id,
                    state=False,
                    mode="automatic",
                    confirmed=True,
                    source="startup",
                    updated_at=utc_now(),
                )
                db.add(dev)
                logger.info(f"Seeded device: {dev_id}")

        # 3. Seed 3 classroom rows for motion tracking
        for row_num in [1, 2, 3]:
            existing_row = db.query(RowActivity).filter(RowActivity.row == row_num).first()
            if not existing_row:
                row_act = RowActivity(
                    row=row_num,
                    last_motion_at=None,
                )
                db.add(row_act)
                logger.info(f"Seeded row activity tracker: Row {row_num}")

        # 4. Record initialization event in EventLog
        init_event = EventLog(
            ts=utc_now(),
            type="system",
            row=None,
            message="Database initialized and seeded with default settings and 6 devices.",
            data_source=settings.default_data_mode,
        )
        db.add(init_event)

        db.commit()
        logger.info("Database initialized and default records confirmed.")

    except Exception as e:
        db.rollback()
        logger.error(f"Error during init_db: {e}", exc_info=True)
        raise
    finally:
        if close_session:
            db.close()

