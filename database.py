"""SQLite database layer, multi-owner schema, and membership expiry calculations."""

from __future__ import annotations

import hashlib
import hmac
import os
import secrets
import sqlite3
from contextlib import contextmanager
from datetime import date, datetime
from pathlib import Path
from typing import Any, Iterator

from dateutil.relativedelta import relativedelta

DB_PATH = Path(__file__).resolve().parent / "gym_data.db"


def hash_password(password: str, salt: str | None = None) -> str:
    """Create a salted PBKDF2-SHA256 password hash."""
    s = salt or secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode(), s.encode(), 100_000).hex()
    return f"{s}${dk}"


def verify_password(password: str, stored_hash: str) -> bool:
    """Verify a plaintext password against a stored PBKDF2-SHA256 hash."""
    if "$" not in stored_hash:
        return False
    salt, expected = stored_hash.split("$", 1)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), 100_000).hex()
    return hmac.compare_digest(dk, expected)


@contextmanager
def get_conn() -> Iterator[sqlite3.Connection]:
    """Yield a SQLite connection with row_factory set to sqlite3.Row."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def _table_columns(conn: sqlite3.Connection, table: str) -> set[str]:
    rows = conn.execute(f"PRAGMA table_info({table})").fetchall()
    return {r["name"] for r in rows}


def init_db() -> None:
    """Create tables, migrate legacy single-owner tables if needed, and ensure default owner."""
    with get_conn() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS owners (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                gym_name TEXT NOT NULL,
                owner_name TEXT NOT NULL,
                username TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                email TEXT DEFAULT '',
                phone TEXT DEFAULT '',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS members (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                owner_id INTEGER NOT NULL DEFAULT 1,
                name TEXT NOT NULL,
                phone TEXT NOT NULL,
                email TEXT DEFAULT '',
                pin_hash TEXT DEFAULT '',
                join_date TEXT NOT NULL,
                expiry_date TEXT,
                last_reminded_expiry TEXT DEFAULT '',
                notes TEXT DEFAULT '',
                created_at TEXT NOT NULL,
                UNIQUE(owner_id, phone)
            );

            CREATE TABLE IF NOT EXISTS leads (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                owner_id INTEGER NOT NULL DEFAULT 1,
                name TEXT NOT NULL,
                phone TEXT NOT NULL,
                goal TEXT DEFAULT '',
                status TEXT NOT NULL DEFAULT 'new',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS payments (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                owner_id INTEGER NOT NULL DEFAULT 1,
                member_id INTEGER NOT NULL,
                months_paid INTEGER NOT NULL,
                amount REAL NOT NULL,
                payment_method TEXT NOT NULL DEFAULT 'UPI',
                paid_at TEXT NOT NULL,
                new_expiry_date TEXT NOT NULL,
                FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS notification_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                owner_id INTEGER NOT NULL DEFAULT 1,
                kind TEXT NOT NULL,
                recipient TEXT NOT NULL,
                channel TEXT NOT NULL,
                status TEXT NOT NULL,
                message TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            """
        )

        # Safe column migration for pre-existing single-owner databases
        for tbl in ("members", "payments", "notification_logs"):
            cols = _table_columns(conn, tbl)
            if "owner_id" not in cols:
                conn.execute(f"ALTER TABLE {tbl} ADD COLUMN owner_id INTEGER NOT NULL DEFAULT 1")
        if "pin_hash" not in _table_columns(conn, "members"):
            conn.execute("ALTER TABLE members ADD COLUMN pin_hash TEXT DEFAULT ''")

        conn.executescript(
            """
            CREATE INDEX IF NOT EXISTS idx_members_owner ON members(owner_id);
            CREATE INDEX IF NOT EXISTS idx_members_name ON members(name);
            CREATE INDEX IF NOT EXISTS idx_members_phone ON members(phone);
            CREATE INDEX IF NOT EXISTS idx_members_expiry ON members(expiry_date);
            """
        )

        # Ensure default demo owner (id=1) exists
        owner_count = conn.execute("SELECT COUNT(*) FROM owners").fetchone()[0]
        if owner_count == 0:
            default_user = os.getenv("OWNER_USERNAME", "admin")
            default_pass = os.getenv("OWNER_PASSWORD", "gym1234")
            default_gym = os.getenv("GYM_NAME", "IronPulse Fitness")
            default_owner = os.getenv("OWNER_NAME", "Owner")
            conn.execute(
                """
                INSERT INTO owners (gym_name, owner_name, username, password_hash, created_at)
                VALUES (?, ?, ?, ?, ?)
                """,
                (
                    default_gym,
                    default_owner,
                    default_user,
                    hash_password(default_pass),
                    datetime.now().isoformat(timespec="seconds"),
                ),
            )


def compute_new_expiry(current_expiry: str | None, months_paid: int, paid_on: date | None = None) -> str:
    """Extend from current_expiry if still active, otherwise from paid_on/today."""
    ref_day = paid_on or date.today()
    if current_expiry:
        exp = date.fromisoformat(current_expiry)
        base = exp if exp >= ref_day else ref_day
    else:
        base = ref_day
    return (base + relativedelta(months=months_paid)).isoformat()


def enrich_member(row: sqlite3.Row | dict[str, Any], today: date | None = None) -> dict[str, Any]:
    """Attach computed status and days_left fields to a member record."""
    m = dict(row)
    ref = today or date.today()
    exp_str = m.get("expiry_date")
    if not exp_str:
        m["days_left"] = None
        m["status"] = "no_plan"
        return m

    exp_date = date.fromisoformat(exp_str)
    days_left = (exp_date - ref).days
    m["days_left"] = days_left
    if days_left < 0:
        m["status"] = "expired"
    elif days_left <= 2:
        m["status"] = "expiring_soon"
    else:
        m["status"] = "active"
    return m


def seed_demo_data() -> None:
    """Populate realistic sample members for owner 1 on first run."""
    with get_conn() as conn:
        count = conn.execute("SELECT COUNT(*) FROM members").fetchone()[0]
        if count > 0:
            return

        today = date.today()
        now_iso = datetime.now().isoformat(timespec="seconds")

        samples = [
            ("Rahul Sharma", "9876543210", "", (today - relativedelta(months=1)).isoformat(), (today + relativedelta(days=2)).isoformat(), 1, 1500, "UPI"),
            ("Priya Verma", "9820112233", "", (today - relativedelta(months=3)).isoformat(), (today + relativedelta(days=2)).isoformat(), 3, 4000, "UPI"),
            ("Amit Patel", "9811223344", "", (today - relativedelta(months=1)).isoformat(), today.isoformat(), 1, 1500, "Cash"),
            ("Sneha Nair", "9900112233", "", (today - relativedelta(months=2)).isoformat(), (today - relativedelta(days=3)).isoformat(), 1, 1500, "UPI"),
            ("Vikram Singh", "9765432109", "", (today - relativedelta(days=10)).isoformat(), (today + relativedelta(days=20)).isoformat(), 1, 1500, "UPI"),
            ("Karan Malhotra", "9898989898", "", (today - relativedelta(months=1)).isoformat(), (today + relativedelta(days=50)).isoformat(), 3, 4000, "Card"),
        ]

        for name, phone, email, join_d, exp_d, months, amt, method in samples:
            cur = conn.execute(
                """
                INSERT INTO members (owner_id, name, phone, email, join_date, expiry_date, created_at)
                VALUES (1, ?, ?, ?, ?, ?, ?)
                """,
                (name, phone, email, join_d, exp_d, now_iso),
            )
            member_id = cur.lastrowid
            conn.execute(
                """
                INSERT INTO payments (owner_id, member_id, months_paid, amount, payment_method, paid_at, new_expiry_date)
                VALUES (1, ?, ?, ?, ?, ?, ?)
                """,
                (member_id, months, amt, method, join_d, exp_d),
            )
