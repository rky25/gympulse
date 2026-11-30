"""FastAPI backend, multi-owner authentication, and daily morning automation scheduler."""

from __future__ import annotations

import asyncio
import hashlib
import hmac
import os
from contextlib import asynccontextmanager
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Literal

from dotenv import load_dotenv
from fastapi import Cookie, Depends, FastAPI, HTTPException, Query, Response
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from database import (
    compute_new_expiry,
    enrich_member,
    get_conn,
    hash_password,
    init_db,
    seed_demo_data,
    verify_password,
)
from notifier import dispatch_member_reminder, dispatch_owner_report

load_dotenv()

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"
GYM_NAME = os.getenv("GYM_NAME", "IronPulse Fitness")
SESSION_SECRET = os.getenv("SESSION_SECRET", "gympulse-dev-secret-change-me")
SESSION_COOKIE = "gympulse_session"
DAILY_REPORT_TIME = os.getenv("DAILY_REPORT_TIME", "07:00")


def _sign_session(owner_id: int) -> str:
    payload = str(owner_id)
    sig = hmac.new(SESSION_SECRET.encode(), payload.encode(), hashlib.sha256).hexdigest()
    return f"{payload}:{sig}"


def _verify_session(token: str | None) -> dict | None:
    if not token or ":" not in token:
        return None
    owner_id_str, sig = token.split(":", 1)
    if not owner_id_str.isdigit():
        return None
    expected = hmac.new(SESSION_SECRET.encode(), owner_id_str.encode(), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(sig, expected):
        return None
    with get_conn() as conn:
        row = conn.execute(
            "SELECT id, gym_name, owner_name, username FROM owners WHERE id = ?",
            (int(owner_id_str),),
        ).fetchone()
    return dict(row) if row else None


def require_owner(gympulse_session: str | None = Cookie(default=None)) -> dict:
    owner = _verify_session(gympulse_session)
    if not owner:
        raise HTTPException(status_code=401, detail="Authentication required.")
    return owner


def _set_session_cookie(response: Response, owner_id: int) -> None:
    response.set_cookie(
        key=SESSION_COOKIE,
        value=_sign_session(owner_id),
        httponly=True,
        samesite="lax",
        max_age=60 * 60 * 24 * 30,
    )


def run_morning_automation(force: bool = False, target_owner_id: int | None = None) -> dict:
    """Send 2-day advance reminders and generate/dispatch morning reports per gym owner."""
    today = date.today()
    target_2_days = (today + timedelta(days=2)).isoformat()
    today_iso = today.isoformat()
    yesterday_iso = (today - timedelta(days=1)).isoformat()

    with get_conn() as conn:
        if target_owner_id is not None:
            owners = conn.execute("SELECT * FROM owners WHERE id = ?", (target_owner_id,)).fetchall()
        else:
            owners = conn.execute("SELECT * FROM owners ORDER BY id ASC").fetchall()

    total_reminders = 0
    last_report_text = ""
    last_report_channel = "log"
    all_reminded: list[dict] = []

    for owner in owners:
        oid = owner["id"]
        gym_name = owner["gym_name"]

        with get_conn() as conn:
            rows = conn.execute(
                "SELECT * FROM members WHERE owner_id = ? ORDER BY name ASC",
                (oid,),
            ).fetchall()
            members = [enrich_member(r, today) for r in rows]
            yest_row = conn.execute(
                "SELECT COUNT(*) AS cnt, COALESCE(SUM(amount), 0) AS total FROM payments WHERE owner_id = ? AND paid_at = ?",
                (oid, yesterday_iso),
            ).fetchone()

        to_update_ids: list[int] = []
        for m in members:
            if m.get("expiry_date") == target_2_days:
                if force or m.get("last_reminded_expiry") != target_2_days:
                    channel = dispatch_member_reminder(m, gym_name, owner_id=oid)
                    to_update_ids.append(m["id"])
                    all_reminded.append({"id": m["id"], "name": m["name"], "phone": m["phone"], "channel": channel})

        if to_update_ids:
            with get_conn() as conn:
                conn.executemany(
                    "UPDATE members SET last_reminded_expiry = ? WHERE id = ? AND owner_id = ?",
                    [(target_2_days, mid, oid) for mid in to_update_ids],
                )
            total_reminders += len(to_update_ids)

        exp_2_days = [m for m in members if m.get("expiry_date") == target_2_days]
        exp_today = [m for m in members if m.get("expiry_date") == today_iso]
        expired = [m for m in members if m["status"] == "expired"]
        active = [m for m in members if m["status"] in ("active", "expiring_soon")]

        lines = [
            f"Morning Report - {gym_name} ({today.strftime('%d %b %Y')})",
            f"Active Members: {len(active)}",
            f"Expiring in 2 Days: {len(exp_2_days)}"
            + (f" ({', '.join(m['name'] for m in exp_2_days)})" if exp_2_days else ""),
            f"Expiring Today: {len(exp_today)}"
            + (f" ({', '.join(m['name'] for m in exp_today)})" if exp_today else ""),
            f"Expired (Unrenewed): {len(expired)}",
            f"Yesterday's Collection: Rs.{int(yest_row['total'])} ({yest_row['cnt']} payments)",
        ]
        last_report_text = "\n".join(lines)
        last_report_channel = dispatch_owner_report(last_report_text, gym_name, owner_id=oid)

    return {
        "date": today_iso,
        "reminders_sent": total_reminders,
        "reminded_members": all_reminded,
        "report_channel": last_report_channel,
        "report_text": last_report_text,
    }


async def _daily_scheduler_loop() -> None:
    """Lightweight background loop that triggers run_morning_automation once daily."""
    last_run_date: str | None = None
    while True:
        now = datetime.now()
        today_str = now.date().isoformat()
        hhmm = now.strftime("%H:%M")
        if hhmm >= DAILY_REPORT_TIME and last_run_date != today_str:
            try:
                run_morning_automation(force=False)
                last_run_date = today_str
            except Exception as exc:
                print(f"[Scheduler Error] {exc}")
        await asyncio.sleep(60)


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    seed_demo_data()
    task = asyncio.create_task(_daily_scheduler_loop())
    try:
        yield
    finally:
        task.cancel()


app = FastAPI(title="GymPulse Automation API", lifespan=lifespan)
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")


class MemberCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=80)
    phone: str = Field(..., min_length=7, max_length=20)
    email: str = ""
    join_date: str | None = None
    months_paid: int = Field(0, ge=0, le=36)
    amount: float = Field(0, ge=0)
    payment_method: Literal["UPI", "Cash", "Card"] = "UPI"
    notes: str = ""


class PaymentCreate(BaseModel):
    member_id: int
    months_paid: int = Field(..., ge=1, le=36)
    amount: float = Field(..., ge=0)
    payment_method: Literal["UPI", "Cash", "Card"] = "UPI"
    paid_at: str | None = None


class MemberUpdate(BaseModel):
    name: str = Field(..., min_length=2, max_length=80)
    phone: str = Field(..., min_length=7, max_length=20)
    email: str = ""
    notes: str = ""


class LoginPayload(BaseModel):
    username: str = Field(..., min_length=1)
    password: str = Field(..., min_length=1)


class OwnerRegisterPayload(BaseModel):
    gym_name: str = Field(..., min_length=2, max_length=80)
    owner_name: str = Field(..., min_length=2, max_length=80)
    username: str = Field(..., min_length=3, max_length=40)
    password: str = Field(..., min_length=4, max_length=80)


@app.post("/api/auth/register", status_code=201)
def register_owner(payload: OwnerRegisterPayload) -> dict:
    clean_user = payload.username.strip().lower()
    if not clean_user:
        raise HTTPException(status_code=400, detail="Username is required.")
    now_iso = datetime.now().isoformat(timespec="seconds")

    with get_conn() as conn:
        existing = conn.execute("SELECT id FROM owners WHERE LOWER(username) = ?", (clean_user,)).fetchone()
        if existing:
            raise HTTPException(status_code=409, detail="This username is already taken. Try another.")

        cur = conn.execute(
            """
            INSERT INTO owners (gym_name, owner_name, username, password_hash, created_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (
                payload.gym_name.strip(),
                payload.owner_name.strip(),
                clean_user,
                hash_password(payload.password),
                now_iso,
            ),
        )
        owner_id = cur.lastrowid

    return {
        "registered": True,
        "owner_id": owner_id,
        "username": clean_user,
        "gym_name": payload.gym_name.strip(),
    }


@app.post("/api/auth/login")
def login(payload: LoginPayload, response: Response) -> dict:
    clean_user = payload.username.strip().lower()
    with get_conn() as conn:
        owner = conn.execute("SELECT * FROM owners WHERE LOWER(username) = ?", (clean_user,)).fetchone()

    if not owner or not verify_password(payload.password, owner["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid username or password.")

    _set_session_cookie(response, owner["id"])
    return {
        "authenticated": True,
        "owner_id": owner["id"],
        "owner_name": owner["owner_name"],
        "gym_name": owner["gym_name"],
    }


@app.post("/api/auth/logout")
def logout(response: Response) -> dict:
    response.delete_cookie(SESSION_COOKIE)
    return {"authenticated": False}


@app.get("/api/auth/me")
def auth_me(gympulse_session: str | None = Cookie(default=None)) -> dict:
    owner = _verify_session(gympulse_session)
    return {
        "authenticated": bool(owner),
        "owner_id": owner["id"] if owner else None,
        "owner_name": owner["owner_name"] if owner else None,
        "gym_name": owner["gym_name"] if owner else GYM_NAME,
    }


@app.get("/")
def serve_home() -> FileResponse:
    return FileResponse(STATIC_DIR / "index.html")


@app.get("/api/dashboard")
def get_dashboard(owner: dict = Depends(require_owner)) -> dict:
    oid = owner["id"]
    today = date.today()
    month_prefix = today.strftime("%Y-%m")
    today_iso = today.isoformat()

    with get_conn() as conn:
        rows = conn.execute("SELECT * FROM members WHERE owner_id = ?", (oid,)).fetchall()
        members = [enrich_member(r, today) for r in rows]

        month_rev = conn.execute(
            "SELECT COALESCE(SUM(amount), 0) FROM payments WHERE owner_id = ? AND paid_at LIKE ?",
            (oid, f"{month_prefix}%"),
        ).fetchone()[0]
        today_rev = conn.execute(
            "SELECT COALESCE(SUM(amount), 0) FROM payments WHERE owner_id = ? AND paid_at = ?",
            (oid, today_iso),
        ).fetchone()[0]

        revenue_7d = []
        for offset in range(6, -1, -1):
            d = today - timedelta(days=offset)
            d_iso = d.isoformat()
            amt = conn.execute(
                "SELECT COALESCE(SUM(amount), 0) FROM payments WHERE owner_id = ? AND paid_at = ?",
                (oid, d_iso),
            ).fetchone()[0]
            revenue_7d.append({"date": d_iso, "label": d.strftime("%a"), "amount": amt})

    return {
        "gym_name": owner["gym_name"],
        "owner_name": owner["owner_name"],
        "daily_report_time": DAILY_REPORT_TIME,
        "total_members": len(members),
        "active_count": sum(1 for m in members if m["status"] == "active"),
        "expiring_soon_count": sum(1 for m in members if m["status"] == "expiring_soon"),
        "expired_count": sum(1 for m in members if m["status"] == "expired"),
        "month_revenue": month_rev,
        "today_revenue": today_rev,
        "revenue_7d": revenue_7d,
    }


@app.post("/api/members", status_code=201)
def create_member(payload: MemberCreate, owner: dict = Depends(require_owner)) -> dict:
    oid = owner["id"]
    clean_phone = "".join(ch for ch in payload.phone if ch.isdigit() or ch == "+")
    if len(clean_phone) < 7:
        raise HTTPException(status_code=400, detail="Enter a valid mobile number.")

    join_d = date.fromisoformat(payload.join_date) if payload.join_date else date.today()
    expiry_str = compute_new_expiry(None, payload.months_paid, join_d) if payload.months_paid > 0 else None
    now_iso = datetime.now().isoformat(timespec="seconds")

    with get_conn() as conn:
        existing = conn.execute(
            "SELECT id FROM members WHERE owner_id = ? AND phone = ?",
            (oid, clean_phone),
        ).fetchone()
        if existing:
            raise HTTPException(status_code=409, detail="A member with this mobile number already exists.")

        cur = conn.execute(
            """
            INSERT INTO members (owner_id, name, phone, email, join_date, expiry_date, notes, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                oid,
                payload.name.strip(),
                clean_phone,
                payload.email.strip(),
                join_d.isoformat(),
                expiry_str,
                payload.notes.strip(),
                now_iso,
            ),
        )
        member_id = cur.lastrowid

        if payload.months_paid > 0 and expiry_str:
            conn.execute(
                """
                INSERT INTO payments (owner_id, member_id, months_paid, amount, payment_method, paid_at, new_expiry_date)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (oid, member_id, payload.months_paid, payload.amount, payload.payment_method, join_d.isoformat(), expiry_str),
            )

        row = conn.execute("SELECT * FROM members WHERE id = ? AND owner_id = ?", (member_id, oid)).fetchone()
        return enrich_member(row)


@app.get("/api/members/search")
def search_members(q: str = Query("", max_length=80), owner: dict = Depends(require_owner)) -> list[dict]:
    oid = owner["id"]
    term = f"%{q.strip()}%"
    with get_conn() as conn:
        if q.strip():
            rows = conn.execute(
                """
                SELECT * FROM members
                WHERE owner_id = ? AND (name LIKE ? OR phone LIKE ?)
                ORDER BY name ASC
                LIMIT 50
                """,
                (oid, term, term),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM members WHERE owner_id = ? ORDER BY id DESC LIMIT 50",
                (oid,),
            ).fetchall()
    return [enrich_member(r) for r in rows]


@app.get("/api/members/{member_id}")
def get_member_detail(member_id: int, owner: dict = Depends(require_owner)) -> dict:
    oid = owner["id"]
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM members WHERE id = ? AND owner_id = ?", (member_id, oid)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Member not found.")
        payments = conn.execute(
            "SELECT * FROM payments WHERE member_id = ? AND owner_id = ? ORDER BY paid_at DESC, id DESC",
            (member_id, oid),
        ).fetchall()

    member = enrich_member(row)
    member["payments"] = [dict(p) for p in payments]
    return member


@app.post("/api/payments", status_code=201)
def record_payment(payload: PaymentCreate, owner: dict = Depends(require_owner)) -> dict:
    oid = owner["id"]
    paid_d = date.fromisoformat(payload.paid_at) if payload.paid_at else date.today()
    with get_conn() as conn:
        row = conn.execute(
            "SELECT * FROM members WHERE id = ? AND owner_id = ?",
            (payload.member_id, oid),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Member not found.")

        new_exp = compute_new_expiry(row["expiry_date"], payload.months_paid, paid_d)
        conn.execute(
            """
            INSERT INTO payments (owner_id, member_id, months_paid, amount, payment_method, paid_at, new_expiry_date)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (oid, payload.member_id, payload.months_paid, payload.amount, payload.payment_method, paid_d.isoformat(), new_exp),
        )
        conn.execute(
            "UPDATE members SET expiry_date = ?, last_reminded_expiry = '' WHERE id = ? AND owner_id = ?",
            (new_exp, payload.member_id, oid),
        )
        updated = conn.execute("SELECT * FROM members WHERE id = ? AND owner_id = ?", (payload.member_id, oid)).fetchone()
        return enrich_member(updated)


@app.put("/api/members/{member_id}")
def update_member(member_id: int, payload: MemberUpdate, owner: dict = Depends(require_owner)) -> dict:
    oid = owner["id"]
    clean_phone = "".join(ch for ch in payload.phone if ch.isdigit() or ch == "+")
    if len(clean_phone) < 7:
        raise HTTPException(status_code=400, detail="Enter a valid mobile number.")

    with get_conn() as conn:
        existing = conn.execute("SELECT id FROM members WHERE id = ? AND owner_id = ?", (member_id, oid)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Member not found.")
        dup = conn.execute(
            "SELECT id FROM members WHERE owner_id = ? AND phone = ? AND id != ?",
            (oid, clean_phone, member_id),
        ).fetchone()
        if dup:
            raise HTTPException(status_code=409, detail="Another member already uses this mobile number.")
        conn.execute(
            "UPDATE members SET name = ?, phone = ?, email = ?, notes = ? WHERE id = ? AND owner_id = ?",
            (payload.name.strip(), clean_phone, payload.email.strip(), payload.notes.strip(), member_id, oid),
        )
        row = conn.execute("SELECT * FROM members WHERE id = ? AND owner_id = ?", (member_id, oid)).fetchone()
        return enrich_member(row)


@app.delete("/api/payments/{payment_id}")
def delete_payment(payment_id: int, owner: dict = Depends(require_owner)) -> dict:
    oid = owner["id"]
    with get_conn() as conn:
        pay = conn.execute("SELECT * FROM payments WHERE id = ? AND owner_id = ?", (payment_id, oid)).fetchone()
        if not pay:
            raise HTTPException(status_code=404, detail="Payment not found.")
        member_id = pay["member_id"]
        conn.execute("DELETE FROM payments WHERE id = ? AND owner_id = ?", (payment_id, oid))
        remaining = conn.execute(
            "SELECT * FROM payments WHERE member_id = ? AND owner_id = ? ORDER BY paid_at ASC, id ASC",
            (member_id, oid),
        ).fetchall()

        recomputed_exp: str | None = None
        for p in remaining:
            recomputed_exp = compute_new_expiry(recomputed_exp, p["months_paid"], date.fromisoformat(p["paid_at"]))

        conn.execute("UPDATE members SET expiry_date = ? WHERE id = ? AND owner_id = ?", (recomputed_exp, member_id, oid))
        updated = conn.execute("SELECT * FROM members WHERE id = ? AND owner_id = ?", (member_id, oid)).fetchone()
        return enrich_member(updated)


@app.get("/api/expiring")
def get_expiring(owner: dict = Depends(require_owner)) -> dict:
    oid = owner["id"]
    today = date.today()
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM members WHERE owner_id = ? AND expiry_date IS NOT NULL ORDER BY expiry_date ASC",
            (oid,),
        ).fetchall()

    members = [enrich_member(r, today) for r in rows]
    return {
        "in_two_days": [m for m in members if m["days_left"] in (1, 2)],
        "today": [m for m in members if m["days_left"] == 0],
        "expired": [m for m in members if m["days_left"] is not None and m["days_left"] < 0],
    }


@app.post("/api/automation/run-morning")
def trigger_morning_automation(force: bool = True, owner: dict = Depends(require_owner)) -> dict:
    return run_morning_automation(force=force, target_owner_id=owner["id"])


@app.get("/api/automation/logs")
def get_automation_logs(owner: dict = Depends(require_owner)) -> list[dict]:
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM notification_logs WHERE owner_id = ? ORDER BY id DESC LIMIT 30",
            (owner["id"],),
        ).fetchall()
    return [dict(r) for r in rows]
