"""Pluggable notification dispatcher (Telegram, Email, WhatsApp Cloud API, and local log)."""

from __future__ import annotations

import os
import smtplib
from datetime import datetime
from email.message import EmailMessage

import httpx

from database import get_conn


def _log_notification(owner_id: int, kind: str, recipient: str, channel: str, status: str, message: str) -> None:
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO notification_logs (owner_id, kind, recipient, channel, status, message, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (owner_id, kind, recipient, channel, status, message, datetime.now().isoformat(timespec="seconds")),
        )


def send_telegram(text: str) -> tuple[bool, str]:
    """Send a message to the gym owner's Telegram chat if configured."""
    token = os.getenv("TELEGRAM_BOT_TOKEN", "").strip()
    chat_id = os.getenv("TELEGRAM_OWNER_CHAT_ID", "").strip()
    if not token or not chat_id:
        return False, "not_configured"
    try:
        resp = httpx.post(
            f"https://api.telegram.org/bot{token}/sendMessage",
            json={"chat_id": chat_id, "text": text, "parse_mode": "HTML"},
            timeout=10.0,
        )
        return resp.status_code == 200, "sent" if resp.status_code == 200 else f"http_{resp.status_code}"
    except Exception as exc:
        return False, str(exc)


def send_email(to_email: str, subject: str, body: str) -> tuple[bool, str]:
    """Send an email via SMTP if configured."""
    user = os.getenv("SMTP_USER", "").strip()
    password = os.getenv("SMTP_PASSWORD", "").strip()
    host = os.getenv("SMTP_HOST", "smtp.gmail.com").strip()
    port = int(os.getenv("SMTP_PORT", "587"))
    if not user or not password or not to_email:
        return False, "not_configured"
    try:
        msg = EmailMessage()
        msg["Subject"] = subject
        msg["From"] = user
        msg["To"] = to_email
        msg.set_content(body)
        with smtplib.SMTP(host, port, timeout=10) as server:
            server.starttls()
            server.login(user, password)
            server.send_message(msg)
        return True, "sent"
    except Exception as exc:
        return False, str(exc)


def send_whatsapp_template(phone: str, member_name: str, expiry_date: str, gym_name: str) -> tuple[bool, str]:
    """Send a WhatsApp Cloud API utility template message if configured."""
    token = os.getenv("WHATSAPP_ACCESS_TOKEN", "").strip()
    phone_id = os.getenv("WHATSAPP_PHONE_NUMBER_ID", "").strip()
    template = os.getenv("WHATSAPP_TEMPLATE_NAME", "membership_expiry_reminder").strip()
    if not token or not phone_id:
        return False, "not_configured"

    digits = "".join(ch for ch in phone if ch.isdigit())
    if len(digits) == 10:
        digits = "91" + digits

    payload = {
        "messaging_product": "whatsapp",
        "to": digits,
        "type": "template",
        "template": {
            "name": template,
            "language": {"code": "en"},
            "components": [
                {
                    "type": "body",
                    "parameters": [
                        {"type": "text", "text": member_name},
                        {"type": "text", "text": gym_name},
                        {"type": "text", "text": expiry_date},
                    ],
                }
            ],
        },
    }
    try:
        resp = httpx.post(
            f"https://graph.facebook.com/v21.0/{phone_id}/messages",
            headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
            json=payload,
            timeout=10.0,
        )
        return resp.status_code in (200, 201), "sent" if resp.status_code in (200, 201) else f"http_{resp.status_code}"
    except Exception as exc:
        return False, str(exc)


def dispatch_member_reminder(member: dict, gym_name: str, owner_id: int = 1) -> str:
    """Send 2-day expiry reminder via WhatsApp/Email if configured, and always log it."""
    text = (
        f"Hi {member['name']}, your membership at {gym_name} expires in 2 days "
        f"({member['expiry_date']}). Renew today to keep your fitness streak going!"
    )
    ok_wa, _ = send_whatsapp_template(member["phone"], member["name"], member["expiry_date"], gym_name)
    if ok_wa:
        _log_notification(owner_id, "member_reminder", f"{member['name']} ({member['phone']})", "whatsapp", "sent", text)
        return "whatsapp"

    if member.get("email"):
        ok_em, _ = send_email(member["email"], f"{gym_name}: Membership Expiring in 2 Days", text)
        if ok_em:
            _log_notification(owner_id, "member_reminder", member["email"], "email", "sent", text)
            return "email"

    _log_notification(owner_id, "member_reminder", f"{member['name']} ({member['phone']})", "log", "logged", text)
    return "log"


def dispatch_owner_report(report_text: str, gym_name: str, owner_id: int = 1) -> str:
    """Send the morning summary report to the gym owner via Telegram/Email, and log it."""
    ok_tg, _ = send_telegram(report_text)
    if ok_tg:
        _log_notification(owner_id, "owner_report", "Owner (Telegram)", "telegram", "sent", report_text)
        return "telegram"

    owner_email = os.getenv("OWNER_EMAIL", "").strip()
    if owner_email:
        ok_em, _ = send_email(owner_email, f"{gym_name} - Morning Report", report_text)
        if ok_em:
            _log_notification(owner_id, "owner_report", owner_email, "email", "sent", report_text)
            return "email"

    _log_notification(owner_id, "owner_report", "Owner (Dashboard Log)", "log", "logged", report_text)
    return "log"

