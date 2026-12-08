"""FastAPI backend, multi-owner authentication, and daily morning automation scheduler."""

from __future__ import annotations

import asyncio
import hashlib
import hmac
import os
import re
import secrets
from contextlib import asynccontextmanager
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Literal

from dotenv import load_dotenv
from fastapi import Cookie, Depends, FastAPI, HTTPException, Query, Response
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, field_validator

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
REACT_DIST_DIR = BASE_DIR / "the-sweat-arena" / "dist"
GYM_NAME = os.getenv("GYM_NAME", "The Sweat Arena")
SESSION_SECRET = os.getenv("SESSION_SECRET", "gympulse-dev-secret-change-me")
SESSION_COOKIE = "gympulse_session"
MEMBER_COOKIE = "gympulse_member_session"
DAILY_REPORT_TIME = os.getenv("DAILY_REPORT_TIME", "07:00")


_URL_RE = re.compile(r"(https?://|www\.|[a-zA-Z0-9-]+\.(com|in|org|net|io|co|xyz|app|dev|gg)\b)", re.IGNORECASE)
_EMOJI_RE = re.compile(r"[\U0001F000-\U0001FAFF\u2600-\u27BF\uFE0F]")


def _clean_text(value: str, field_label: str = "Field") -> str:
    v = " ".join(value.strip().split())
    if not v:
        raise ValueError(f"{field_label} cannot be empty.")
    if "<" in v or ">" in v:
        raise ValueError(f"HTML tags are not allowed in {field_label}.")
    if _URL_RE.search(v):
        raise ValueError(f"Links or URLs are not allowed in {field_label}.")
    if _EMOJI_RE.search(v):
        raise ValueError(f"Emojis are not allowed in {field_label}.")
    return v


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


def _sign_member_session(member_id: int) -> str:
    payload = f"m:{member_id}"
    sig = hmac.new(SESSION_SECRET.encode(), payload.encode(), hashlib.sha256).hexdigest()
    return f"{member_id}:{sig}"


def _verify_member_session(token: str | None) -> dict | None:
    if not token or ":" not in token:
        return None
    mid_str, sig = token.split(":", 1)
    if not mid_str.isdigit():
        return None
    expected = hmac.new(SESSION_SECRET.encode(), f"m:{mid_str}".encode(), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(sig, expected):
        return None
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM members WHERE id = ?", (int(mid_str),)).fetchone()
    return dict(row) if row else None


def require_member(gympulse_member_session: str | None = Cookie(default=None)) -> dict:
    member = _verify_member_session(gympulse_member_session)
    if not member:
        raise HTTPException(status_code=401, detail="Member authentication required.")
    return member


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
if (REACT_DIST_DIR / "assets").exists():
    app.mount("/assets", StaticFiles(directory=REACT_DIST_DIR / "assets"), name="react-assets")


class MemberCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=80)
    phone: str = Field(..., min_length=7, max_length=20)
    email: str = ""
    join_date: str | None = None
    months_paid: int = Field(0, ge=0, le=36)
    amount: float = Field(0, ge=0)
    payment_method: Literal["UPI", "Cash", "Card"] = "UPI"
    notes: str = ""

    @field_validator("name")
    @classmethod
    def check_name(cls, v: str) -> str:
        return _clean_text(v, "Name")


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

    @field_validator("name")
    @classmethod
    def check_name(cls, v: str) -> str:
        return _clean_text(v, "Name")


class LoginPayload(BaseModel):
    username: str = Field(..., min_length=1)
    password: str = Field(..., min_length=1)


class OwnerRegisterPayload(BaseModel):
    gym_name: str = Field(..., min_length=2, max_length=80)
    owner_name: str = Field(..., min_length=2, max_length=80)
    username: str = Field(..., min_length=3, max_length=40)
    password: str = Field(..., min_length=4, max_length=80)

    @field_validator("gym_name")
    @classmethod
    def check_gym_name(cls, v: str) -> str:
        return _clean_text(v, "Gym Name")

    @field_validator("owner_name")
    @classmethod
    def check_owner_name(cls, v: str) -> str:
        return _clean_text(v, "Owner Name")


class TrialLeadPayload(BaseModel):
    name: str = Field(..., min_length=2, max_length=80)
    phone: str = Field(..., min_length=7, max_length=20)
    goal: str = "General Fitness"

    @field_validator("name")
    @classmethod
    def check_name(cls, v: str) -> str:
        return _clean_text(v, "Name")

    @field_validator("goal")
    @classmethod
    def check_goal(cls, v: str) -> str:
        return _clean_text(v, "Goal")


class MemberLoginPayload(BaseModel):
    phone: str = Field(..., min_length=7, max_length=20)
    pin: str = Field(..., min_length=4, max_length=20)


class MemberOtpRequestPayload(BaseModel):
    phone: str = Field(..., min_length=7, max_length=20)


class MemberOtpVerifyPayload(BaseModel):
    phone: str = Field(..., min_length=7, max_length=20)
    otp: str = Field(..., min_length=4, max_length=8)


# In-memory short-lived OTP store: {member_id: {"otp": "123456", "expires_at": datetime}}
_MEMBER_OTPS: dict[int, dict] = {}


class CsvImportPayload(BaseModel):
    csv_text: str = Field(..., min_length=5)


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
    response.delete_cookie(MEMBER_COOKIE)
    return {"authenticated": False}


@app.post("/api/public/trial", status_code=201)
def create_trial_lead(payload: TrialLeadPayload) -> dict:
    clean_phone = "".join(ch for ch in payload.phone if ch.isdigit() or ch == "+")
    if len(clean_phone) < 7:
        raise HTTPException(status_code=400, detail="Enter a valid mobile number.")
    now_iso = datetime.now().isoformat(timespec="seconds")
    with get_conn() as conn:
        cur = conn.execute(
            """
            INSERT INTO leads (owner_id, name, phone, goal, status, created_at)
            VALUES (1, ?, ?, ?, 'new', ?)
            """,
            (payload.name.strip(), clean_phone, payload.goal.strip(), now_iso),
        )
        lead_id = cur.lastrowid
    return {"id": lead_id, "name": payload.name.strip(), "phone": clean_phone, "status": "new"}


def _find_member_by_phone(phone: str) -> dict | None:
    digits = "".join(ch for ch in phone if ch.isdigit())
    if len(digits) < 7:
        return None
    with get_conn() as conn:
        rows = conn.execute("SELECT * FROM members ORDER BY id DESC").fetchall()
    for r in rows:
        r_digits = "".join(ch for ch in r["phone"] if ch.isdigit())
        if r_digits == digits or r_digits.endswith(digits[-10:]):
            return dict(r)
    return None


@app.post("/api/auth/member-otp/request")
def request_member_otp(payload: MemberOtpRequestPayload) -> dict:
    matched = _find_member_by_phone(payload.phone)
    if not matched:
        raise HTTPException(
            status_code=404,
            detail="This mobile number is not registered. Please contact the front desk.",
        )

    otp = f"{secrets.randbelow(900000) + 100000}"
    _MEMBER_OTPS[matched["id"]] = {
        "otp": otp,
        "expires_at": datetime.now() + timedelta(minutes=5),
    }

    # Log OTP dispatch (and send via WhatsApp/Email if configured)
    from notifier import _log_notification, send_email, send_whatsapp_template

    sent_channel = "demo"
    ok_wa, _ = send_whatsapp_template(matched["phone"], matched["name"], f"OTP: {otp}", GYM_NAME)
    if ok_wa:
        sent_channel = "whatsapp"
    elif matched.get("email"):
        ok_em, _ = send_email(matched["email"], f"{GYM_NAME} Login Code", f"Your login code is {otp} (valid 5 mins).")
        if ok_em:
            sent_channel = "email"

    _log_notification(
        matched["owner_id"],
        "member_otp",
        f"{matched['name']} ({matched['phone']})",
        sent_channel,
        "sent" if sent_channel != "demo" else "logged",
        f"Login OTP {otp} requested",
    )

    resp: dict = {
        "sent": True,
        "channel": sent_channel,
        "message": f"6-digit code sent to {matched['phone']}",
    }
    if sent_channel == "demo":
        resp["demo_otp"] = otp
    return resp


@app.post("/api/auth/member-otp/verify")
def verify_member_otp(payload: MemberOtpVerifyPayload, response: Response) -> dict:
    matched = _find_member_by_phone(payload.phone)
    if not matched:
        raise HTTPException(status_code=401, detail="Mobile number not registered.")

    record = _MEMBER_OTPS.get(matched["id"])
    if not record or datetime.now() > record["expires_at"]:
        _MEMBER_OTPS.pop(matched["id"], None)
        raise HTTPException(status_code=401, detail="Code expired. Please request a new code.")

    if not hmac.compare_digest(payload.otp.strip(), record["otp"]):
        raise HTTPException(status_code=401, detail="Incorrect verification code.")

    _MEMBER_OTPS.pop(matched["id"], None)
    response.set_cookie(
        key=MEMBER_COOKIE,
        value=_sign_member_session(matched["id"]),
        httponly=True,
        samesite="lax",
        max_age=60 * 60 * 24 * 30,
    )
    return {"authenticated": True, "role": "member", "member_id": matched["id"], "name": matched["name"]}


@app.post("/api/auth/member-login")
def member_login(payload: MemberLoginPayload, response: Response) -> dict:
    digits = "".join(ch for ch in payload.phone if ch.isdigit())
    if len(digits) < 7:
        raise HTTPException(status_code=400, detail="Enter a valid mobile number.")
    with get_conn() as conn:
        rows = conn.execute("SELECT * FROM members ORDER BY id DESC").fetchall()
    matched = None
    for r in rows:
        r_digits = "".join(ch for ch in r["phone"] if ch.isdigit())
        if r_digits == digits or r_digits.endswith(digits[-10:]):
            matched = dict(r)
            break
    if not matched:
        raise HTTPException(status_code=401, detail="Mobile number not found. Contact front desk.")

    pin_ok = False
    if matched.get("pin_hash"):
        pin_ok = verify_password(payload.pin, matched["pin_hash"])
    else:
        default_pin = "".join(ch for ch in matched["phone"] if ch.isdigit())[-4:]
        pin_ok = hmac.compare_digest(payload.pin.strip(), default_pin)

    if not pin_ok:
        raise HTTPException(status_code=401, detail="Incorrect PIN. Default PIN is last 4 digits of your mobile.")

    response.set_cookie(
        key=MEMBER_COOKIE,
        value=_sign_member_session(matched["id"]),
        httponly=True,
        samesite="lax",
        max_age=60 * 60 * 24 * 30,
    )
    return {"authenticated": True, "role": "member", "member_id": matched["id"], "name": matched["name"]}


@app.get("/api/member/me")
def get_member_portal(member: dict = Depends(require_member)) -> dict:
    with get_conn() as conn:
        owner = conn.execute("SELECT gym_name FROM owners WHERE id = ?", (member["owner_id"],)).fetchone()
        payments = conn.execute(
            "SELECT * FROM payments WHERE member_id = ? ORDER BY paid_at DESC, id DESC",
            (member["id"],),
        ).fetchall()
    data = enrich_member(member)
    data.pop("pin_hash", None)
    data["gym_name"] = owner["gym_name"] if owner else GYM_NAME
    data["payments"] = [dict(p) for p in payments]
    return data


@app.get("/api/auth/me")
def auth_me(gympulse_session: str | None = Cookie(default=None)) -> dict:
    owner = _verify_session(gympulse_session)
    return {
        "authenticated": bool(owner),
        "owner_id": owner["id"] if owner else None,
        "owner_name": owner["owner_name"] if owner else None,
        "gym_name": owner["gym_name"] if owner else GYM_NAME,
    }


@app.api_route("/", methods=["GET", "HEAD"])
def serve_home() -> FileResponse:
    react_index = REACT_DIST_DIR / "index.html"
    if react_index.exists():
        return FileResponse(react_index)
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

    join_d = date.today()
    if payload.join_date:
        try:
            join_d = date.fromisoformat(payload.join_date)
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid join date format (use YYYY-MM-DD).")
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
    paid_d = date.today()
    if payload.paid_at:
        try:
            paid_d = date.fromisoformat(payload.paid_at)
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid payment date format (use YYYY-MM-DD).")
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


@app.get("/api/leads")
def get_leads(owner: dict = Depends(require_owner)) -> list[dict]:
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM leads WHERE owner_id = ? ORDER BY id DESC LIMIT 100",
            (owner["id"],),
        ).fetchall()
    return [dict(r) for r in rows]


@app.post("/api/leads/{lead_id}/convert")
def convert_lead_to_member(lead_id: int, owner: dict = Depends(require_owner)) -> dict:
    oid = owner["id"]
    now_iso = datetime.now().isoformat(timespec="seconds")
    today_iso = date.today().isoformat()
    with get_conn() as conn:
        lead = conn.execute("SELECT * FROM leads WHERE id = ? AND owner_id = ?", (lead_id, oid)).fetchone()
        if not lead:
            raise HTTPException(status_code=404, detail="Lead not found.")
        existing = conn.execute(
            "SELECT * FROM members WHERE owner_id = ? AND phone = ?",
            (oid, lead["phone"]),
        ).fetchone()
        if existing:
            conn.execute("UPDATE leads SET status = 'converted' WHERE id = ?", (lead_id,))
            return enrich_member(existing)
        default_pin = "".join(ch for ch in lead["phone"] if ch.isdigit())[-4:] or "1234"
        cur = conn.execute(
            """
            INSERT INTO members (owner_id, name, phone, email, pin_hash, join_date, expiry_date, notes, created_at)
            VALUES (?, ?, ?, '', ?, ?, NULL, ?, ?)
            """,
            (oid, lead["name"], lead["phone"], hash_password(default_pin), today_iso, f"Trial Goal: {lead['goal']}", now_iso),
        )
        conn.execute("UPDATE leads SET status = 'converted' WHERE id = ?", (lead_id,))
        row = conn.execute("SELECT * FROM members WHERE id = ?", (cur.lastrowid,)).fetchone()
        return enrich_member(row)


@app.post("/api/members/import-csv")
def import_members_csv(payload: CsvImportPayload, owner: dict = Depends(require_owner)) -> dict:
    import csv
    import io

    oid = owner["id"]
    now_iso = datetime.now().isoformat(timespec="seconds")
    today_iso = date.today().isoformat()
    reader = csv.DictReader(io.StringIO(payload.csv_text.strip()))
    added = 0
    skipped = 0
    with get_conn() as conn:
        for row in reader:
            norm = {k.strip().lower(): (v or "").strip() for k, v in row.items() if k}
            name = norm.get("name") or norm.get("full name") or ""
            phone = "".join(ch for ch in (norm.get("phone") or norm.get("mobile") or "") if ch.isdigit() or ch == "+")
            expiry = norm.get("expiry_date") or norm.get("expiry") or ""
            if not name or len(phone) < 7:
                skipped += 1
                continue
            try:
                name = _clean_text(name, "Name")
            except ValueError:
                skipped += 1
                continue
            exp_val = expiry if len(expiry) == 10 else None
            default_pin = "".join(ch for ch in phone if ch.isdigit())[-4:] or "1234"
            exists = conn.execute("SELECT id FROM members WHERE owner_id = ? AND phone = ?", (oid, phone)).fetchone()
            if exists:
                skipped += 1
                continue
            conn.execute(
                """
                INSERT INTO members (owner_id, name, phone, email, pin_hash, join_date, expiry_date, notes, created_at)
                VALUES (?, ?, ?, '', ?, ?, ?, 'CSV Import', ?)
                """,
                (oid, name, phone, hash_password(default_pin), today_iso, exp_val, now_iso),
            )
            added += 1
    return {"added": added, "skipped": skipped}
