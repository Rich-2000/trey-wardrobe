"""New-order alerts to Trey: an email (Gmail SMTP, or Brevo over HTTPS) and an SMS through Arkesel.

Alerts run in the background after the order is saved, so a slow or failing mail/SMS
provider never delays or breaks checkout for the customer. Failures are logged and
recorded on the order (`alerts`), never raised.
"""
import asyncio
import json
import logging
import smtplib
import socket
import ssl
import urllib.error
import urllib.request
from email.message import EmailMessage
from email.utils import formataddr, make_msgid
from html import escape
from typing import Any, Dict, List

from ..core.config import settings
from ..core.db import db
from ..core.sanitize import normalise_gh_phone
from ..models.schemas import utcnow

log = logging.getLogger("trey.notify")
_tasks: set[asyncio.Task] = set()

METHOD = {"momo": "Mobile money", "bank": "Bank transfer"}
DELIVERY = {"delivery": "Delivery", "pickup": "Pickup"}


def _money(minor: int | None) -> str:
    return f"GHS {((minor or 0) / 100):,.2f}"


def _site() -> str:
    base = settings.SITE_URL or (settings.CORS_ORIGINS[0] if settings.CORS_ORIGINS else "")
    return base.rstrip("/")


def smtp_configured() -> bool:
    return bool(settings.SMTP_USERNAME and settings.SMTP_PASSWORD)


def brevo_configured() -> bool:
    return bool(settings.BREVO_API_KEY and _from_address())


def email_enabled() -> bool:
    return smtp_configured() or brevo_configured()


def _from_address() -> str:
    return (settings.ALERT_FROM_EMAIL or settings.SMTP_USERNAME).strip()


def recipients() -> List[str]:
    return [x for x in (settings.ORDER_ALERT_EMAILS or [settings.ADMIN_EMAIL]) if x]


def arkesel_ready() -> bool:
    return bool(settings.ARKESEL_API_KEY and settings.ARKESEL_SENDER_ID)


def sms_enabled() -> bool:
    return arkesel_ready() and bool(settings.ORDER_ALERT_PHONES)


def _intl(phone: str) -> str | None:
    """0241234567 -> 233241234567 (the format Arkesel expects)."""
    try:
        return "233" + normalise_gh_phone(phone)[1:]
    except ValueError:
        log.warning("ORDER_ALERT_PHONES has an invalid Ghana number: %r", phone)
        return None


def _pay_label(order: Dict[str, Any]) -> str:
    p = order.get("payment") or {}
    label = METHOD.get(p.get("method"), p.get("method") or "-")
    return f"{label} ({p['payer_network']})" if p.get("payer_network") else label


# ---------- message content ----------

def build_sms(order: Dict[str, Any]) -> str:
    c = order.get("customer") or {}
    count = sum(i.get("quantity", 0) for i in order.get("items", []))
    check = " Check on call." if "possible_bot" in (order.get("flags") or []) else ""
    name = (c.get("full_name") or "Customer")[:28]
    where = DELIVERY.get(order.get("delivery_method"), "")
    if order.get("delivery_method") == "delivery" and c.get("city"):
        where += f" to {c['city'][:20]}"
    return (
        f"New Trey order {order['reference']}: {_money(order.get('total_minor'))}, "
        f"{count} item{'s' if count != 1 else ''}. {name}, {c.get('contact_phone') or c.get('phone', '')}. "
        f"{_pay_label(order)}. {where}.{check}"
    ).replace(" .", ".")


def build_email(order: Dict[str, Any]) -> EmailMessage:
    c = order.get("customer") or {}
    ref = order["reference"]
    link = f"{_site()}/admin/orders" if _site() else ""
    rows_txt, rows_html = [], []
    for i in order.get("items", []):
        opts = " / ".join(x for x in (i.get("size"), i.get("color")) if x)
        line = _money(i.get("price_minor", 0) * i.get("quantity", 0))
        rows_txt.append(f"  - {i.get('quantity')} x {i.get('name')} ({opts})  {line}")
        rows_html.append(
            f"<tr><td style='padding:6px 0'>{i.get('quantity')} × {escape(i.get('name', ''))}"
            f"<br><span style='color:#777;font-size:12px'>{escape(opts)}</span></td>"
            f"<td style='padding:6px 0;text-align:right;white-space:nowrap'>{line}</td></tr>"
        )

    details = [
        ("Customer", c.get("full_name", "")),
        ("Pays from", c.get("phone", "")),
        ("Call on", (c.get("contact_phone") or c.get("phone", "")) + (" (WhatsApp OK)" if c.get("whatsapp") else "")),
        ("Best time to call", str(getattr(c.get("call_time"), "value", c.get("call_time") or ""))),
        ("Email", c.get("email") or ""),
        ("Fulfilment", DELIVERY.get(order.get("delivery_method"), order.get("delivery_method", ""))),
        ("Address", ", ".join(x for x in (c.get("address"), c.get("city"), c.get("region")) if x)),
        ("Payment", _pay_label(order) + " · awaiting payment"),
        ("Notes", c.get("notes") or ""),
        ("Check", "Anti-spam field was filled in (often browser autofill). Confirm on the call."
         if "possible_bot" in (order.get("flags") or []) else ""),
    ]
    details = [(k, v) for k, v in details if v]

    text = "\n".join(
        [f"New order {ref}", "", *(f"{k}: {v}" for k, v in details), "", "Items:", *rows_txt, "",
         f"Subtotal: {_money(order.get('subtotal_minor'))}",
         f"Delivery: {_money(order.get('delivery_minor')) if order.get('delivery_minor') else 'Free'}",
         f"Total:    {_money(order.get('total_minor'))}", "",
         *( [f"Open the dashboard: {link}"] if link else [] )]
    )
    detail_html = "".join(
        f"<tr><td style='padding:3px 12px 3px 0;color:#777;vertical-align:top'>{escape(k)}</td>"
        f"<td style='padding:3px 0'>{escape(v)}</td></tr>" for k, v in details
    )
    button = (f"<p style='margin:24px 0 0'><a href='{escape(link)}' style='background:#111;color:#fff;"
              f"padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:600'>Open orders dashboard</a></p>"
              if link else "")
    html = f"""<!doctype html><html><body style="margin:0;background:#f4f1ec;font-family:Arial,Helvetica,sans-serif;color:#111">
<div style="max-width:560px;margin:0 auto;padding:24px">
 <div style="background:#fff;border-radius:16px;padding:24px">
  <p style="margin:0;font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:#c2410c">New order</p>
  <h1 style="margin:4px 0 2px;font-size:22px">{escape(ref)}</h1>
  <p style="margin:0 0 18px;font-size:28px;font-weight:700">{_money(order.get('total_minor'))}</p>
  <table style="width:100%;border-collapse:collapse;font-size:14px">{detail_html}</table>
  <hr style="border:none;border-top:1px solid #eee;margin:18px 0">
  <table style="width:100%;border-collapse:collapse;font-size:14px">{''.join(rows_html)}
   <tr><td style="padding-top:10px;color:#777">Subtotal</td><td style="padding-top:10px;text-align:right">{_money(order.get('subtotal_minor'))}</td></tr>
   <tr><td style="color:#777">Delivery</td><td style="text-align:right">{_money(order.get('delivery_minor')) if order.get('delivery_minor') else 'Free'}</td></tr>
   <tr><td style="padding-top:6px;font-weight:700">Total</td><td style="padding-top:6px;text-align:right;font-weight:700">{_money(order.get('total_minor'))}</td></tr>
  </table>{button}
 </div>
 <p style="text-align:center;color:#999;font-size:11px;margin-top:14px">The order is reserved and pending until you confirm payment.</p>
</div></body></html>"""

    msg = EmailMessage()
    flagged = "possible_bot" in (order.get("flags") or [])
    msg["Subject"] = (("Check: " if flagged else "") +
                      f"New order {ref} · {_money(order.get('total_minor'))} · {c.get('full_name', '')}").strip(" ·")
    msg["From"] = formataddr((settings.SMTP_FROM_NAME, _from_address()))
    msg["To"] = ", ".join(recipients())
    if c.get("email"):
        msg["Reply-To"] = c["email"]
    msg["Message-ID"] = make_msgid(domain=_from_address().split("@")[-1] or None)
    msg.set_content(text)
    msg.add_alternative(html, subtype="html")
    return msg


# ---------- customer confirmation ----------

def _track_link(order: Dict[str, Any]) -> str:
    c = order.get("customer") or {}
    if not _site():
        return ""
    from urllib.parse import urlencode
    return f"{_site()}/track?" + urlencode({"ref": order["reference"], "phone": c.get("phone", "")})


def _store_name(store: Dict[str, Any]) -> str:
    return (store.get("store_name") or settings.SMTP_FROM_NAME or "Trey Wardrobe").strip()


def build_customer_sms(order: Dict[str, Any], pay: Dict[str, Any], store: Dict[str, Any]) -> str:
    """One short SMS (under 160 plain characters, so a single unit): order number, total, tracking."""
    site = _site().split("://", 1)[-1]
    msg = f"{_store_name(store)}: Your order {order['reference']} ({_money(order.get('total_minor'))}) has been received."
    return msg + (f" Track it at {site}/track" if site else "")


def build_customer_email(order: Dict[str, Any], pay: Dict[str, Any], store: Dict[str, Any]) -> EmailMessage:
    c = order.get("customer") or {}
    ref = order["reference"]
    name = (c.get("full_name") or "").split(" ")[0] or "there"
    shop = _store_name(store)
    track = _track_link(order)
    total = _money(order.get("total_minor"))
    delivery = _money(order.get("delivery_minor")) if order.get("delivery_minor") else "Free"
    if order.get("delivery_method") == "pickup":
        where = "Pick-up" + (f": {store['pickup_address']}" if store.get("pickup_address") else "")
    else:
        where = "Delivery to " + ", ".join(x for x in (c.get("address"), c.get("city"), c.get("region")) if x)

    items_txt, items_html = [], []
    for i in order.get("items", []):
        opts = " / ".join(x for x in (i.get("size"), i.get("color")) if x)
        line = _money(i.get("price_minor", 0) * i.get("quantity", 0))
        items_txt.append(f"  {i.get('quantity')} x {i.get('name')} ({opts})  {line}")
        items_html.append(
            f"<tr><td style='padding:8px 0;border-bottom:1px solid #f0ece6'>{escape(i.get('name', ''))}"
            f"<br><span style='color:#8a8580;font-size:12px'>{escape(opts)}{' · ' if opts else ''}Qty {i.get('quantity')}</span></td>"
            f"<td style='padding:8px 0;border-bottom:1px solid #f0ece6;text-align:right;white-space:nowrap'>{line}</td></tr>"
        )
    steps = pay.get("steps") or []
    steps_html = "".join(f"<li style='margin:0 0 6px'>{escape(s)}</li>" for s in steps)

    text = "\n".join([
        f"Hi {name},", "", f"Thank you for your order. Your order number is {ref}.", "",
        "Items:", *items_txt, "",
        f"Subtotal: {_money(order.get('subtotal_minor'))}", f"Delivery: {delivery}", f"Total: {total}", "",
        where, "",
        pay.get("title") or "How to pay", *(f"  {n}. {s}" for n, s in enumerate(steps, 1)), "",
        "Your items are reserved while we wait for payment. We will call to confirm before sending.",
        *([f"Track your order: {track}"] if track else []), "", shop,
    ])
    button = (f"<p style='margin:26px 0 0'><a href='{escape(track)}' style='display:inline-block;background:#111;color:#fff;"
              f"padding:13px 22px;border-radius:999px;text-decoration:none;font-weight:600;font-size:14px'>Track your order</a></p>"
              if track else "")
    html = f"""<!doctype html><html><body style="margin:0;background:#f4f1ec;font-family:Arial,Helvetica,sans-serif;color:#111">
<div style="max-width:560px;margin:0 auto;padding:28px 18px">
 <p style="margin:0 0 14px;font-size:15px;font-weight:700;letter-spacing:.02em">{escape(shop)}</p>
 <div style="background:#fff;border-radius:18px;padding:28px">
  <p style="margin:0;font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:#c2410c">Order received</p>
  <h1 style="margin:6px 0 4px;font-size:24px">Thank you, {escape(name)}</h1>
  <p style="margin:0;color:#555;font-size:14px">Your order number is <strong style="color:#111;font-family:Menlo,Consolas,monospace">{escape(ref)}</strong></p>
  <table style="width:100%;border-collapse:collapse;font-size:14px;margin-top:22px">{''.join(items_html)}
   <tr><td style="padding-top:12px;color:#8a8580">Subtotal</td><td style="padding-top:12px;text-align:right">{_money(order.get('subtotal_minor'))}</td></tr>
   <tr><td style="padding-top:4px;color:#8a8580">Delivery</td><td style="padding-top:4px;text-align:right">{delivery}</td></tr>
   <tr><td style="padding-top:8px;font-weight:700;font-size:16px">Total</td><td style="padding-top:8px;text-align:right;font-weight:700;font-size:16px">{total}</td></tr>
  </table>
  <p style="margin:20px 0 0;font-size:13px;color:#555">{escape(where)}</p>
  <div style="margin-top:22px;background:#faf8f5;border-radius:14px;padding:18px">
   <p style="margin:0 0 10px;font-weight:700;font-size:14px">{escape(pay.get('title') or 'How to pay')}</p>
   <ol style="margin:0;padding-left:18px;font-size:13px;color:#333;line-height:1.5">{steps_html}</ol>
  </div>
  <p style="margin:18px 0 0;font-size:13px;color:#555">Your items are reserved while we wait for payment. We will call to confirm before sending.</p>
  {button}
 </div>
 <p style="text-align:center;color:#999;font-size:11px;margin-top:16px">{escape(shop)} · You received this email because you placed an order.</p>
</div></body></html>"""

    msg = EmailMessage()
    msg["Subject"] = f"Order {ref} received · {shop}"
    msg["From"] = formataddr((shop, _from_address()))
    msg["To"] = c["email"]
    msg["Message-ID"] = make_msgid(domain=_from_address().split("@")[-1] or None)
    msg.set_content(text)
    msg.add_alternative(html, subtype="html")
    return msg


# ---------- transports (blocking; run in a worker thread) ----------

def _smtp_once(port: int, msg: EmailMessage) -> None:
    ctx = ssl.create_default_context()
    if port == 465:
        with smtplib.SMTP_SSL(settings.SMTP_HOST, port, timeout=settings.SMTP_TIMEOUT, context=ctx) as s:
            s.login(settings.SMTP_USERNAME, settings.SMTP_PASSWORD)
            s.send_message(msg)
    else:
        with smtplib.SMTP(settings.SMTP_HOST, port, timeout=settings.SMTP_TIMEOUT) as s:
            s.starttls(context=ctx)
            s.login(settings.SMTP_USERNAME, settings.SMTP_PASSWORD)
            s.send_message(msg)


def _send_smtp(msg: EmailMessage) -> None:
    """Send through SMTP. If the port cannot be reached, try the other Gmail port once."""
    try:
        _smtp_once(settings.SMTP_PORT, msg)
    except (socket.timeout, TimeoutError, ConnectionError, OSError) as first:
        if isinstance(first, smtplib.SMTPException):
            raise
        other = {465: 587, 587: 465}.get(settings.SMTP_PORT)
        if not other:
            raise
        log.warning("SMTP port %s unreachable (%s); trying port %s", settings.SMTP_PORT, first, other)
        _smtp_once(other, msg)


def _send_brevo(msg: EmailMessage) -> None:
    text = msg.get_body(("plain",))
    html = msg.get_body(("html",))
    payload: Dict[str, Any] = {
        "sender": {"name": settings.SMTP_FROM_NAME, "email": _from_address()},
        "to": [{"email": r.strip()} for r in str(msg["To"]).split(",") if r.strip()],
        "subject": str(msg["Subject"]),
        "textContent": text.get_content() if text else "",
        "htmlContent": html.get_content() if html else "",
    }
    if msg["Reply-To"]:
        payload["replyTo"] = {"email": str(msg["Reply-To"])}
    req = urllib.request.Request(
        "https://api.brevo.com/v3/smtp/email", data=json.dumps(payload).encode(), method="POST",
        headers={"api-key": settings.BREVO_API_KEY, "Content-Type": "application/json", "Accept": "application/json"},
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            r.read()
    except urllib.error.HTTPError as e:
        detail = e.read()[:300].decode(errors="replace")
        raise RuntimeError(f"Brevo HTTP {e.code}: {detail}") from None


def _send_email_sync(msg: EmailMessage) -> None:
    if brevo_configured():
        _send_brevo(msg)
    else:
        _send_smtp(msg)


def explain(exc: Exception) -> str:
    """Turn a mail/SMS error into a plain reason Trey or the developer can act on."""
    if isinstance(exc, smtplib.SMTPAuthenticationError):
        return ("Gmail refused the login. SMTP_PASSWORD must be a 16-character Google App Password "
                "(Google Account > Security > 2-Step Verification > App passwords), not the normal Gmail "
                "password, and SMTP_USERNAME must be the full Gmail address it belongs to.")
    if isinstance(exc, smtplib.SMTPRecipientsRefused):
        return f"The mail server rejected the recipient address(es): {', '.join(exc.recipients)}."
    if isinstance(exc, smtplib.SMTPSenderRefused):
        return f"The mail server rejected the sender address {exc.sender!r}."
    if isinstance(exc, (socket.timeout, TimeoutError, ConnectionError)) or (
        isinstance(exc, OSError) and not isinstance(exc, smtplib.SMTPException)
    ):
        ports = " or ".join(str(p) for p in dict.fromkeys([settings.SMTP_PORT, {465: 587, 587: 465}.get(settings.SMTP_PORT)]) if p)
        return (f"Could not reach {settings.SMTP_HOST} on port {ports} ({exc}). The server hosting the API "
                "is most likely blocking outgoing email ports. Ask the host to open them, or set BREVO_API_KEY "
                "to send over HTTPS instead.")
    return str(exc) or exc.__class__.__name__


def _send_sms_sync(message: str, recipients: List[str]) -> Dict[str, Any]:
    body = json.dumps({"sender": settings.ARKESEL_SENDER_ID, "message": message, "recipients": recipients}).encode()
    req = urllib.request.Request(
        settings.ARKESEL_URL, data=body, method="POST",
        headers={"api-key": settings.ARKESEL_API_KEY, "Content-Type": "application/json", "Accept": "application/json"},
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            data = json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e:
        detail = e.read()[:300].decode(errors="replace")
        raise RuntimeError(f"Arkesel HTTP {e.code}: {detail}") from None
    if str(data.get("status", "")).lower() != "success":
        raise RuntimeError(f"Arkesel refused the SMS: {data}")
    return data


# ---------- orchestration ----------

async def _with_retry(fn, *args, attempts: int = 3):
    for n in range(1, attempts + 1):
        try:
            return await asyncio.to_thread(fn, *args)
        except (smtplib.SMTPAuthenticationError, smtplib.SMTPRecipientsRefused, smtplib.SMTPSenderRefused):
            raise  # wrong settings will not fix themselves
        except Exception:
            if n == attempts:
                raise
            await asyncio.sleep(2 * n)


async def _alert(order: Dict[str, Any], pay: Dict[str, Any], store: Dict[str, Any]) -> None:
    result: Dict[str, Any] = {}
    if email_enabled():
        try:
            await _with_retry(_send_email_sync, build_email(order))
            result["email"] = "sent"
            result["email_to"] = recipients()
        except Exception as exc:
            result["email"] = "failed"
            result["email_error"] = explain(exc)
            log.error("Order %s: email alert failed: %s", order.get("reference"), result["email_error"])
    if sms_enabled():
        phones = [p for p in (_intl(x) for x in settings.ORDER_ALERT_PHONES) if p]
        if phones:
            try:
                await _with_retry(_send_sms_sync, build_sms(order), phones)
                result["sms"] = "sent"
            except Exception as exc:
                result["sms"] = "failed"
                result["sms_error"] = explain(exc)
                log.error("Order %s: SMS alert failed: %s", order.get("reference"), result["sms_error"])

    # Confirmation to the customer
    c = order.get("customer") or {}
    if settings.CUSTOMER_CONFIRMATION_EMAIL and email_enabled() and c.get("email"):
        try:
            await _with_retry(_send_email_sync, build_customer_email(order, pay, store))
            result["customer_email"] = "sent"
        except Exception as exc:
            result["customer_email"] = "failed"
            result["customer_email_error"] = explain(exc)
            log.error("Order %s: customer email failed: %s", order.get("reference"), result["customer_email_error"])
    to = _intl(c.get("contact_phone") or c.get("phone") or "")
    if settings.CUSTOMER_CONFIRMATION_SMS and arkesel_ready() and to:
        try:
            await _with_retry(_send_sms_sync, build_customer_sms(order, pay, store), [to])
            result["customer_sms"] = "sent"
        except Exception as exc:
            result["customer_sms"] = "failed"
            result["customer_sms_error"] = explain(exc)
            log.error("Order %s: customer SMS failed: %s", order.get("reference"), result["customer_sms_error"])
    if result:
        log.info("Order %s alerts: %s", order.get("reference"), {k: v for k, v in result.items() if not k.endswith("_error")})
        try:
            await db().orders.update_one({"_id": order["_id"]}, {"$set": {"alerts": {**result, "at": utcnow()}}})
        except Exception:
            pass


async def order_placed(order: Dict[str, Any], pay: Dict[str, Any] | None = None, store: Dict[str, Any] | None = None) -> None:
    """Alert Trey and confirm to the customer.

    Normally fire-and-forget, so checkout is not held up. With ALERTS_INLINE (serverless hosts),
    the alerts are sent before the response returns, capped at ALERTS_INLINE_TIMEOUT seconds."""
    if not (email_enabled() or arkesel_ready()):
        log.warning("Order %s: no alert sent, email and SMS are both switched off (see /api/admin/alerts)",
                    order.get("reference"))
        return
    if settings.ALERTS_INLINE:
        try:
            await asyncio.wait_for(_alert(order, pay or {}, store or {}), timeout=settings.ALERTS_INLINE_TIMEOUT)
        except Exception as exc:  # an alert problem must never fail the customer's order
            log.warning("Order %s: alert not completed: %s", order.get("reference"), exc)
        return
    task = asyncio.create_task(_alert(order, pay or {}, store or {}))
    _tasks.add(task)
    task.add_done_callback(_tasks.discard)


# ---------- admin check ----------

def _mask(addr: str) -> str:
    name, _, domain = addr.partition("@")
    return (name[:2] + "***@" + domain) if domain else addr


def status() -> Dict[str, Any]:
    to = recipients()
    warnings: List[str] = []
    if not email_enabled():
        warnings.append("Email is off: SMTP_USERNAME and SMTP_PASSWORD are not set where the API is running.")
    if settings.ADMIN_EMAIL.lower().endswith("@treywardrobe.com") and not settings.ORDER_ALERT_EMAILS:
        warnings.append(f"Alerts go to {settings.ADMIN_EMAIL}. If that mailbox does not exist yet, set "
                        "ORDER_ALERT_EMAILS to the inbox Trey actually reads.")
    if smtp_configured() and not brevo_configured() and any(r.lower() == settings.SMTP_USERNAME.lower() for r in to):
        warnings.append("The alert is sent from and to the same Gmail address. Gmail can file such mail "
                        "under Sent instead of the inbox; add a second address to ORDER_ALERT_EMAILS.")
    return {
        "email": {
            "enabled": email_enabled(),
            "via": "Brevo (HTTPS)" if brevo_configured() else ("Gmail SMTP" if smtp_configured() else None),
            "server": None if brevo_configured() else f"{settings.SMTP_HOST}:{settings.SMTP_PORT}",
            "sender": _mask(_from_address()) if _from_address() else None,
            "to": to,
        },
        "sms": {"enabled": sms_enabled(), "to": settings.ORDER_ALERT_PHONES},
        "customer": {
            "email": bool(settings.CUSTOMER_CONFIRMATION_EMAIL and email_enabled()),
            "sms": bool(settings.CUSTOMER_CONFIRMATION_SMS and arkesel_ready()),
        },
        "warnings": warnings,
    }


def _sample_order() -> Dict[str, Any]:
    return {
        "reference": "TEST-ALERT",
        "customer": {"full_name": "Test customer", "phone": "0240000000", "city": "Accra"},
        "delivery_method": "pickup",
        "payment": {"method": "momo"},
        "items": [{"name": "Test item", "quantity": 1, "price_minor": 100, "size": "M"}],
        "subtotal_minor": 100,
        "delivery_minor": 0,
        "total_minor": 100,
    }


async def send_test(channel: str) -> Dict[str, Any]:
    """Send one test alert now and report exactly what happened."""
    sample = _sample_order()
    try:
        if channel == "email":
            if not email_enabled():
                return {"ok": False, "error": "Email is off: SMTP_USERNAME and SMTP_PASSWORD are not set on the server."}
            msg = build_email(sample)
            msg.replace_header("Subject", "Trey Wardrobe: test order alert")
            await asyncio.to_thread(_send_email_sync, msg)
            return {"ok": True, "to": recipients()}
        if not sms_enabled():
            return {"ok": False, "error": "SMS is off: set ARKESEL_API_KEY, ARKESEL_SENDER_ID and ORDER_ALERT_PHONES."}
        phones = [p for p in (_intl(x) for x in settings.ORDER_ALERT_PHONES) if p]
        await asyncio.to_thread(_send_sms_sync, "Trey Wardrobe: test order alert.", phones)
        return {"ok": True, "to": settings.ORDER_ALERT_PHONES}
    except Exception as exc:
        log.error("Test %s alert failed: %s", channel, exc)
        return {"ok": False, "error": explain(exc)}


async def drain(timeout: float = 30) -> None:
    """On shutdown, give in-flight alerts a moment to finish."""
    if _tasks:
        await asyncio.wait(list(_tasks), timeout=timeout)


def log_status() -> None:
    log.info("Order alerts: email %s, SMS %s",
             f"on via {'Brevo' if brevo_configured() else 'SMTP'} to {', '.join(recipients())}" if email_enabled()
             else "off (set SMTP_USERNAME and SMTP_PASSWORD)",
             "on" if sms_enabled() else "off (set ARKESEL_API_KEY and ORDER_ALERT_PHONES)")
