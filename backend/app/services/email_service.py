"""
Microsoft Graph email sender.

Uses app-only (client credentials) auth to send mail as MS_SENDER_EMAIL.
When Graph credentials are missing or EMAIL_DEV_MODE=true, emails are logged
instead of sent so local development still works.
"""

from __future__ import annotations

import logging
import os
from typing import Optional

import httpx

logger = logging.getLogger(__name__)

GRAPH_TOKEN_URL = "https://login.microsoftonline.com/{tenant}/oauth2/v2.0/token"
GRAPH_SEND_URL = "https://graph.microsoft.com/v1.0/users/{sender}/sendMail"


def _env(name: str, default: str = "") -> str:
    return (os.getenv(name) or default).strip()


def email_configured() -> bool:
    return bool(
        _env("MS_TENANT_ID")
        and _env("MS_CLIENT_ID")
        and _env("MS_CLIENT_SECRET")
        and _env("MS_SENDER_EMAIL")
    )


def email_dev_mode() -> bool:
    flag = _env("EMAIL_DEV_MODE", "").lower()
    if flag in {"1", "true", "yes", "on"}:
        return True
    if flag in {"0", "false", "no", "off"}:
        return False
    # Default: log-only when Graph is not configured
    return not email_configured()


async def _get_graph_token() -> str:
    tenant = _env("MS_TENANT_ID")
    data = {
        "client_id": _env("MS_CLIENT_ID"),
        "client_secret": _env("MS_CLIENT_SECRET"),
        "scope": "https://graph.microsoft.com/.default",
        "grant_type": "client_credentials",
    }
    async with httpx.AsyncClient(timeout=30) as client:
        resp = await client.post(GRAPH_TOKEN_URL.format(tenant=tenant), data=data)
        resp.raise_for_status()
        token = resp.json().get("access_token")
        if not token:
            raise RuntimeError("Microsoft Graph token response missing access_token")
        return token


async def send_email(
    to_email: str,
    subject: str,
    html_body: str,
    text_body: Optional[str] = None,
) -> dict:
    """
    Send an email via Microsoft Graph.
    Returns {"sent": True/False, "mode": "graph"|"dev", "detail": str}.
    """
    to_email = (to_email or "").strip().lower()
    if not to_email:
        raise ValueError("Recipient email is required")

    if email_dev_mode():
        logger.warning(
            "[EMAIL_DEV_MODE] To=%s Subject=%s\n%s",
            to_email,
            subject,
            text_body or html_body,
        )
        return {"sent": True, "mode": "dev", "detail": "Logged locally (EMAIL_DEV_MODE)"}

    if not email_configured():
        raise RuntimeError(
            "Microsoft Graph email is not configured. "
            "Set MS_TENANT_ID, MS_CLIENT_ID, MS_CLIENT_SECRET, MS_SENDER_EMAIL."
        )

    sender = _env("MS_SENDER_EMAIL")
    token = await _get_graph_token()
    payload = {
        "message": {
            "subject": subject,
            "body": {
                "contentType": "HTML",
                "content": html_body,
            },
            "toRecipients": [
                {"emailAddress": {"address": to_email}},
            ],
        },
        "saveToSentItems": "false",
    }
    if text_body:
        # Graph uses a single body; HTML is primary. Text kept for logging only.
        pass

    async with httpx.AsyncClient(timeout=30) as client:
        resp = await client.post(
            GRAPH_SEND_URL.format(sender=sender),
            headers={
                "Authorization": f"Bearer {token}",
                "Content-Type": "application/json",
            },
            json=payload,
        )
        if resp.status_code >= 400:
            logger.error("Graph sendMail failed (%s): %s", resp.status_code, resp.text)
            resp.raise_for_status()

    logger.info("Email sent via Graph to %s — %s", to_email, subject)
    return {"sent": True, "mode": "graph", "detail": "Sent via Microsoft Graph"}


async def send_otp_email(to_email: str, otp: str, purpose: str = "password change") -> dict:
    subject = "Talent Orbit — your verification code"
    text_body = (
        f"Your Talent Orbit verification code for {purpose} is: {otp}\n\n"
        f"This code expires in 10 minutes. If you did not request this, ignore this email."
    )
    html_body = f"""
    <div style="font-family:Segoe UI,Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#111827">
      <h2 style="margin:0 0 8px;font-size:20px">Talent Orbit</h2>
      <p style="margin:0 0 16px;color:#4B5563">Use this code to approve your {purpose}.</p>
      <div style="font-size:32px;font-weight:700;letter-spacing:8px;padding:16px 20px;
                  background:#F3F4F6;border-radius:10px;display:inline-block;color:#111827">
        {otp}
      </div>
      <p style="margin:20px 0 0;color:#6B7280;font-size:13px">
        This code expires in <strong>10 minutes</strong>. If you did not request this, you can ignore this email.
      </p>
    </div>
    """
    return await send_email(to_email, subject, html_body, text_body=text_body)
