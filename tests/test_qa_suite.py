"""Comprehensive QA test suite for GymPulse / The Sweat Arena."""

from __future__ import annotations

from datetime import date, timedelta

import socket
import threading
import time

import httpx
import pytest
import uvicorn
from dateutil.relativedelta import relativedelta

import app as app_module
import database


def _free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


@pytest.fixture()
def client(tmp_path, monkeypatch):
    """Run a real Uvicorn server against an isolated temporary SQLite database."""
    test_db = tmp_path / "qa_test.db"
    monkeypatch.setattr(database, "DB_PATH", test_db)
    app_module._MEMBER_OTPS.clear()
    database.init_db()
    database.seed_demo_data()

    port = _free_port()
    config = uvicorn.Config(app_module.app, host="127.0.0.1", port=port, log_level="warning")
    server = uvicorn.Server(config)
    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()

    base_url = f"http://127.0.0.1:{port}"
    for _ in range(40):
        try:
            if httpx.get(f"{base_url}/", timeout=1.0).status_code == 200:
                break
        except Exception:
            time.sleep(0.1)

    with httpx.Client(base_url=base_url, timeout=5.0) as c:
        yield c

    server.should_exit = True
    thread.join(timeout=3.0)


def _login_admin(c: httpx.Client, username: str = "admin", password: str = "gym1234"):
    return c.post("/api/auth/login", json={"username": username, "password": password})


def test_public_pages_and_security_boundaries(client: httpx.Client):
    res = client.get("/")
    assert res.status_code == 200

    # All protected endpoints must reject unauthenticated callers
    for method, path in [
        ("GET", "/api/dashboard"),
        ("GET", "/api/members/search"),
        ("GET", "/api/expiring"),
        ("GET", "/api/leads"),
        ("GET", "/api/automation/logs"),
        ("GET", "/api/member/me"),
    ]:
        r = client.request(method, path)
        assert r.status_code == 401, f"{method} {path} should require auth"


def test_owner_register_login_and_tenant_isolation(client: httpx.Client):
    # Register a second gym owner
    r = client.post(
        "/api/auth/register",
        json={
            "gym_name": "Iron Test Club",
            "owner_name": "QA Tester",
            "username": "qagym",
            "password": "qa1234",
        },
    )
    assert r.status_code == 201
    assert r.json()["registered"] is True

    # Duplicate username must fail with 409
    dup = client.post(
        "/api/auth/register",
        json={
            "gym_name": "Dup Gym",
            "owner_name": "Dup",
            "username": "qagym",
            "password": "qa1234",
        },
    )
    assert dup.status_code == 409

    # New owner logs in and sees 0 members (isolated from admin's 6 seeded members)
    l = _login_admin(client, "qagym", "qa1234")
    assert l.status_code == 200
    d = client.get("/api/dashboard").json()
    assert d["total_members"] == 0
    assert d["gym_name"] == "Iron Test Club"

    # Owner B cannot access Owner A's member #1
    forbidden = client.get("/api/members/1")
    assert forbidden.status_code == 404


def test_member_registration_payment_renewal_and_undo(client: httpx.Client):
    assert _login_admin(client).status_code == 200

    # Invalid phone rejected (Pydantic 422 or custom 400)
    bad = client.post("/api/members", json={"name": "Bad Phone", "phone": "123", "months_paid": 0})
    assert bad.status_code in (400, 422)

    # Register member with 1 month initial plan
    m = client.post(
        "/api/members",
        json={
            "name": "QA Member",
            "phone": "9001122334",
            "months_paid": 1,
            "amount": 1500,
            "payment_method": "UPI",
        },
    )
    assert m.status_code == 201
    member = m.json()
    expected_1m = (date.today() + relativedelta(months=1)).isoformat()
    assert member["expiry_date"] == expected_1m

    # Duplicate phone in same gym rejected
    dup = client.post("/api/members", json={"name": "Dup Member", "phone": "9001122334", "months_paid": 0})
    assert dup.status_code == 409

    # Queued renewal: paying 3 more months extends from current_expiry (zero lost days)
    renewed = client.post(
        "/api/payments",
        json={"member_id": member["id"], "months_paid": 3, "amount": 4000, "payment_method": "Card"},
    )
    assert renewed.status_code == 200 or renewed.status_code == 201
    expected_4m = (date.fromisoformat(expected_1m) + relativedelta(months=3)).isoformat()
    assert renewed.json()["expiry_date"] == expected_4m

    # Detail lookup includes 2 payments; undo latest payment restores 1-month expiry
    detail = client.get(f"/api/members/{member['id']}").json()
    assert len(detail["payments"]) == 2
    latest_pay_id = detail["payments"][0]["id"]
    after_undo = client.delete(f"/api/payments/{latest_pay_id}")
    assert after_undo.status_code == 200
    assert after_undo.json()["expiry_date"] == expected_1m


def test_search_edit_and_csv_import(client: httpx.Client):
    assert _login_admin(client).status_code == 200

    # Search by name and mobile
    by_name = client.get("/api/members/search?q=Rahul").json()
    assert len(by_name) == 1
    by_phone = client.get("/api/members/search?q=987654").json()
    assert len(by_phone) == 1

    # Edit member
    mid = by_name[0]["id"]
    upd = client.put(
        f"/api/members/{mid}",
        json={"name": "Rahul Sharma Updated", "phone": "9876543210", "email": "rahul@example.com"},
    )
    assert upd.status_code == 200
    assert upd.json()["name"] == "Rahul Sharma Updated"

    # CSV Import (1 valid new, 1 duplicate phone, 1 invalid short phone)
    csv_payload = "name,phone,expiry_date\nCSV User,9123456789,2026-12-31\nDup User,9876543210,2026-12-31\nBad,12,2026-12-31"
    imp = client.post("/api/members/import-csv", json={"csv_text": csv_payload})
    assert imp.status_code == 200
    assert imp.json() == {"added": 1, "skipped": 2}


def test_trial_leads_and_conversion(client: httpx.Client):
    # Public visitor submits free trial
    t = client.post("/api/public/trial", json={"name": "Lead Visitor", "phone": "9445566778", "goal": "Strength"})
    assert t.status_code == 201
    lead_id = t.json()["id"]

    # Admin sees lead and converts to member
    assert _login_admin(client).status_code == 200
    leads = client.get("/api/leads").json()
    assert any(l["id"] == lead_id and l["status"] == "new" for l in leads)

    conv = client.post(f"/api/leads/{lead_id}/convert")
    assert conv.status_code == 200
    assert conv.json()["name"] == "Lead Visitor"

    leads_after = client.get("/api/leads").json()
    assert any(l["id"] == lead_id and l["status"] == "converted" for l in leads_after)


def test_member_phone_otp_flow_and_role_isolation(client: httpx.Client):
    # Unregistered phone rejected
    bad = client.post("/api/auth/member-otp/request", json={"phone": "9000000000"})
    assert bad.status_code == 404

    # Registered phone issues OTP
    req = client.post("/api/auth/member-otp/request", json={"phone": "9876543210"})
    assert req.status_code == 200
    otp = req.json()["demo_otp"]
    assert len(otp) == 6

    # Wrong OTP rejected
    wrong = client.post("/api/auth/member-otp/verify", json={"phone": "9876543210", "otp": "000000"})
    assert wrong.status_code == 401

    # Valid OTP logs in member
    ok = client.post("/api/auth/member-otp/verify", json={"phone": "9876543210", "otp": otp})
    assert ok.status_code == 200

    # OTP cannot be reused
    reuse = client.post("/api/auth/member-otp/verify", json={"phone": "9876543210", "otp": otp})
    assert reuse.status_code == 401

    # Member can view their own portal, but is blocked from Admin endpoints
    me = client.get("/api/member/me")
    assert me.status_code == 200
    assert me.json()["name"] == "Rahul Sharma"
    assert client.get("/api/dashboard").status_code == 401


def test_morning_automation_deduplication(client: httpx.Client):
    assert _login_admin(client).status_code == 200

    # Forced run sends 2 reminders for members expiring in 2 days
    res1 = client.post("/api/automation/run-morning?force=true")
    assert res1.status_code == 200
    assert res1.json()["reminders_sent"] == 2

    # Second automatic run on same day must NOT duplicate reminders
    res2 = app_module.run_morning_automation(force=False, target_owner_id=1)
    assert res2["reminders_sent"] == 0


def test_rejects_emojis_links_and_html_tags(client: httpx.Client):
    # Public trial form blocks emojis, URLs, and HTML tags
    for bad_name in ["Rahul 💪🔥", "https://spam.com", "visit www.evil.in", "<script>alert(1)</script>"]:
        r = client.post("/api/public/trial", json={"name": bad_name, "phone": "9876500001", "goal": "Fitness"})
        assert r.status_code == 422

    # Admin member registration blocks emojis, URLs, and HTML tags
    assert _login_admin(client).status_code == 200
    for bad_name in ["John 🔥", "http://phish.org", "<img src=x>"]:
        r = client.post("/api/members", json={"name": bad_name, "phone": "9876500002", "months_paid": 0})
        assert r.status_code == 422

    # Clean normal name works
    ok = client.post("/api/members", json={"name": "Clean Name", "phone": "9876500003", "months_paid": 0})
    assert ok.status_code == 201


def test_adversarial_qa_edge_cases(client: httpx.Client):
    # SQL injection attempt on login must fail safely with 401
    sqli = client.post("/api/auth/login", json={"username": "' OR '1'='1", "password": "' OR '1'='1"})
    assert sqli.status_code == 401

    assert _login_admin(client).status_code == 200

    # SQL injection attempt in member search must return [] without 500 error
    srch = client.get("/api/members/search?q='; DROP TABLE members; --")
    assert srch.status_code == 200
    assert srch.json() == []

    # Negative payment amount or invalid months rejected with 422
    neg = client.post("/api/payments", json={"member_id": 1, "months_paid": 1, "amount": -500})
    assert neg.status_code == 422
    zero_m = client.post("/api/payments", json={"member_id": 1, "months_paid": 0, "amount": 500})
    assert zero_m.status_code == 422
    huge_m = client.post("/api/payments", json={"member_id": 1, "months_paid": 999, "amount": 500})
    assert huge_m.status_code == 422

    # Invalid date format returns 400 cleanly (never 500)
    bad_date = client.post("/api/members", json={"name": "Date Test", "phone": "9876500099", "join_date": "not-a-date"})
    assert bad_date.status_code == 400

    # CSV import skips rows containing emojis or URLs
    csv_bad = "name,phone,expiry_date\nSpam https://evil.com,9876500088,2026-12-31\nEmoji 🔥,9876500077,2026-12-31"
    imp = client.post("/api/members/import-csv", json={"csv_text": csv_bad})
    assert imp.status_code == 200
    assert imp.json() == {"added": 0, "skipped": 2}
