"""End-to-end API tests against an in-memory Mongo (mongomock-motor)."""
import os

os.environ.update({"ADMIN_EMAIL": "trey@test.com", "ADMIN_PASSWORD": "Str0ngPassword!", "TRUSTED_PROXY_COUNT": "0",
                   "RATE_LIMIT_AUTH": "100/60", "RATE_LIMIT_ORDERS": "100/60", "RATE_LIMIT_DEFAULT": "1000/60"})

import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect
from mongomock_motor import AsyncMongoMockClient

from app.core import db as dbmod
from app.core.config import settings
from app.main import app


@pytest.fixture(scope="module")
def client():
    for k in ("ADMIN_EMAIL", "ADMIN_PASSWORD"):
        setattr(settings, k, os.environ[k])
    settings.RATE_LIMIT_AUTH = settings.RATE_LIMIT_ORDERS = "100/60"
    settings.RATE_LIMIT_DEFAULT = "1000/60"
    settings.TRUSTED_PROXY_COUNT = 0

    app.state.external_db = True
    with TestClient(app) as c:
        yield c


@pytest.fixture(scope="module", autouse=True)
def _mock_db():
    import asyncio

    loop = asyncio.new_event_loop()
    loop.run_until_complete(dbmod.connect(AsyncMongoMockClient()))
    loop.close()
    yield


def _token(client):
    r = client.post("/api/auth/login", json={"email": "trey@test.com", "password": "Str0ngPassword!"})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def test_catalogue_seeded(client):
    r = client.get("/api/products")
    assert r.status_code == 200
    body = r.json()
    assert body["total"] == 61  # 67 seeded, 6 brand-check items hidden
    assert all(p["is_fallback"] for p in body["items"])
    assert "stock" not in body["items"][0]  # exact stock is private


def test_sale_and_cart_sync(client):
    sale = client.get("/api/products?sale=true").json()["items"]
    assert sale and all(p["compare_at_price"] for p in sale)
    slugs = ",".join(p["slug"] for p in sale[:3]) + ",does-not-exist,<script>"
    got = client.get(f"/api/products/batch/by-slug?slugs={slugs}").json()["items"]
    assert len(got) == min(3, len(sale))


def test_filters_and_search(client):
    assert all(p["gender"] in ("men", "unisex") for p in client.get("/api/products?gender=men").json()["items"])
    assert client.get("/api/products?q=hoodie").json()["total"] >= 1
    assert client.get("/api/products?q=.*(a+)+$").status_code == 200  # regex input is escaped


def test_order_flow(client):
    products = client.get("/api/products?category=hoodies").json()["items"]
    p = products[0]
    size = p["sizes"][0]
    payload = {
        "items": [{"product_id": p["id"], "size": size, "color": p["colors"][0]["name"], "quantity": 2}],
        "customer": {"full_name": "Ama <script>alert(1)</script>Mensah", "phone": "+233 24 123 4567",
                     "contact_phone": "020 555 1234", "whatsapp": True, "call_time": "evening",
                     "address": "12 Ring Road", "city": "Accra", "region": "Greater Accra"},
        "delivery_method": "delivery",
    }
    r = client.post("/api/orders", json=payload, headers={"Idempotency-Key": "test-key-0001"})
    assert r.status_code == 201, r.text
    data = r.json()
    ref = data["order"]["reference"]
    assert data["order"]["status"] == "pending_payment"
    assert data["payment"]["reference"] == ref
    assert data["order"]["total"] == p["price"] * 2 + 30

    # idempotent replay returns the same order
    again = client.post("/api/orders", json=payload, headers={"Idempotency-Key": "test-key-0001"})
    assert again.json()["order"]["reference"] == ref

    # tracking requires the right phone
    assert client.get(f"/api/orders/track/{ref}?phone=0201111111").status_code == 404
    assert client.get(f"/api/orders/track/{ref}?phone=0241234567").status_code == 200

    claim = client.post(f"/api/orders/{ref}/payment-claim",
                        json={"phone": "0241234567", "payer_number": "0241234567", "transaction_id": "MP2412.1234"})
    assert claim.status_code == 200, claim.text

    h = _token(client)
    orders = client.get("/api/admin/orders?status=pending_payment", headers=h).json()
    o = next(x for x in orders["items"] if x["reference"] == ref)
    assert "<script>" not in o["customer"]["full_name"]
    assert o["customer"]["contact_phone"] == "0205551234" and o["call"]["confirmed"] is False
    assert any(x["reference"] == ref for x in client.get("/api/admin/orders?to_call=true", headers=h).json()["items"])
    called = client.patch(f"/api/admin/orders/{o['id']}/call", json={"confirmed": True}, headers=h)
    assert called.status_code == 200 and called.json()["call"]["confirmed"] is True
    assert o["payment"]["claimed"] is True

    # invalid transition rejected, valid accepted
    assert client.patch(f"/api/admin/orders/{o['id']}/status", json={"status": "delivered"}, headers=h).status_code == 409
    ok = client.patch(f"/api/admin/orders/{o['id']}/status", json={"status": "payment_confirmed"}, headers=h)
    assert ok.status_code == 200 and ok.json()["status"] == "payment_confirmed"

    stats = client.get("/api/admin/stats", headers=h).json()
    assert stats["revenue"] == o["total"]
def test_payment_options_momo_networks_and_bank(client):
    """Mobile money from any network, bank transfer once Trey turns it on, and switching before paying."""
    h = _token(client)
    opts = client.get("/api/settings").json()["payment_options"]
    assert opts["methods"] == ["momo"] and {n["id"] for n in opts["momo"]["networks"]} == {"MTN", "Telecel", "AirtelTigo"}

    p = client.get("/api/products?category=hoodies").json()["items"][0]
    base = {"items": [{"product_id": p["id"], "size": p["sizes"][0], "quantity": 1}],
            "customer": {"full_name": "Kofi Boateng", "phone": "0201234567", "address": "5 Liberation Rd", "city": "Accra", "region": "Greater Accra"},
            "delivery_method": "delivery"}

    # bank is off: friendly 422 before any stock is reserved
    stock_before = client.get(f"/api/products/{p['slug']}").json()
    r = client.post("/api/orders", json={**base, "payment_method": "bank"}, headers={"Idempotency-Key": "pay-bank-off-1"})
    assert r.status_code == 422 and "mobile money" in r.json()["detail"]
    assert client.get(f"/api/products/{p['slug']}").json() == stock_before

    # Telecel customer paying Trey's MTN account: cross-network steps and *110#
    r = client.post("/api/orders", json={**base, "payment_method": "momo", "momo_network": "Telecel"}, headers={"Idempotency-Key": "pay-telecel-1"})
    assert r.status_code == 201, r.text
    pay = r.json()["payment"]
    assert pay["method"] == "momo" and pay["dial_code"] == "*110#" and pay["to"]["network"] == "MTN"
    assert any("Other networks" in s for s in pay["steps"])
    ref = r.json()["order"]["reference"]

    # Trey turns on bank transfer; an incomplete bank form is rejected
    cur = client.get("/api/admin/settings", headers=h).json()
    keep = {k: cur[k] for k in ("store_name", "whatsapp", "delivery_fee", "free_delivery_threshold", "pickup_address", "announcement", "instagram") if k in cur}
    bad = client.put("/api/admin/settings", headers=h, json={**keep, "momo_accounts": cur["momo_accounts"], "bank": {"enabled": True, "bank_name": "GCB"}})
    assert bad.status_code == 422
    bank = {"enabled": True, "bank_name": "GCB Bank", "account_name": "Trey Wardrobe", "account_number": "1011 2233 4455", "branch": "Osu"}
    ok = client.put("/api/admin/settings", headers=h, json={**keep, "momo_accounts": cur["momo_accounts"], "bank": bank})
    assert ok.status_code == 200, ok.text
    assert client.get("/api/settings").json()["payment_options"]["methods"] == ["momo", "bank"]

    # customer switches to bank before paying, then reports the transfer
    r = client.post(f"/api/orders/{ref}/payment-method", json={"phone": "0201234567", "payment_method": "bank"})
    assert r.status_code == 200 and r.json()["payment"]["to"]["account_number"] == "101122334455"
    r = client.post(f"/api/orders/{ref}/payment-claim", json={"phone": "0201234567"})
    assert r.status_code == 422
    r = client.post(f"/api/orders/{ref}/payment-claim", json={"phone": "0201234567", "payer_name": "Kofi Boateng", "transaction_id": "FT2612080001"})
    assert r.status_code == 200 and r.json()["order"]["payment"]["claimed"]
    # once reported, the method is locked
    r = client.post(f"/api/orders/{ref}/payment-method", json={"phone": "0201234567", "payment_method": "momo", "momo_network": "MTN"})
    assert r.status_code == 409
    # Trey can't switch every method off
    off = client.put("/api/admin/settings", headers=h, json={**keep, "momo_accounts": [], "bank": {**bank, "enabled": False}})
    assert off.status_code == 422


def test_autofilled_honeypot_does_not_block_order(client):
    """Browser autofill can fill the hidden field; the order must still go through (flagged)."""
    p = client.get("/api/products?category=hoodies").json()["items"][0]
    size = p["sizes"][0]
    body = {
        "items": [{"product_id": p["id"], "size": size, "quantity": 1}],
        "customer": {"full_name": "Ama Mensah", "phone": "0241234567", "address": "12 Ring Road, Osu", "city": "Accra", "region": "Greater Accra"},
        "delivery_method": "delivery",
        "website": "https://autofilled.example",
    }
    r = client.post("/api/orders", json=body, headers={"Idempotency-Key": "honeypot-autofill-1"})
    assert r.status_code in (200, 201), r.text


def test_overselling_blocked(client):
    h = _token(client)
    created = client.post("/api/admin/products", headers=h, json={
        "name": "Limited Drop Tee", "price": 99.5, "category": "tshirts", "gender": "unisex",
        "garment_type": "tshirt", "stock": {"M": 1}, "colors": [{"name": "Black", "hex": "#000000"}]})
    assert created.status_code == 201, created.text
    pid = created.json()["id"]
    order = lambda: client.post("/api/orders", json={
        "items": [{"product_id": pid, "size": "M", "quantity": 1}],
        "customer": {"full_name": "Kofi", "phone": "0551234567"}, "delivery_method": "pickup"})
    assert order().status_code == 201
    assert order().status_code == 409


def test_validation_and_auth(client):
    assert client.get("/api/admin/stats").status_code == 401
    assert client.post("/api/orders", json={"items": [], "customer": {}}).status_code == 422
    bad_phone = client.post("/api/orders", json={
        "items": [{"product_id": "a" * 24, "size": "M", "quantity": 1}],
        "customer": {"full_name": "Esi", "phone": "12345"}, "delivery_method": "pickup"})
    assert bad_phone.status_code == 422
    # NoSQL operator injection is rejected by schema
    inj = client.post("/api/auth/login", json={"email": {"$ne": None}, "password": "x"})
    assert inj.status_code == 422


def test_live_tracking_and_privacy(client):
    """Customers get pushed updates for their own order only, and never see staff details."""
    h = _token(client)
    p = next(x for x in client.get("/api/admin/products?limit=100", headers=h).json()["items"]
             if x.get("is_active") and any(v > 2 for v in x["stock"].values()))
    size = next(k for k, v in p["stock"].items() if v > 2)
    payload = {"items": [{"product_id": p["id"], "size": size, "color": p["colors"][0]["name"], "quantity": 1}],
               "customer": {"full_name": "Efua Owusu", "phone": "0277654321", "address": "5 Oxford St", "city": "Accra",
                            "region": "Greater Accra"}, "delivery_method": "delivery"}
    o = client.post("/api/orders", json=payload, headers={"Idempotency-Key": "live-track-0001"}).json()["order"]
    ref = o["reference"]
    tr = client.get(f"/api/orders/track/{ref}?phone=0277654321").json()
    token = tr["live_token"]
    admin_order = next(x for x in client.get("/api/admin/orders", headers=h).json()["items"] if x["reference"] == ref)

    # forged or tampered tokens are refused
    for bad in ("nope", token[:-1] + ("0" if token[-1] != "0" else "1"), admin_order["id"] + ".9999999999.deadbeef"):
        with client.websocket_connect("/ws/order") as ws:
            ws.send_text(bad)
            try:
                got = ws.receive_text()
            except WebSocketDisconnect as e:  # server closes with 4401
                assert e.code == 4401
            else:
                raise AssertionError(f"bad token accepted: {got}")

    with client.websocket_connect("/ws/order") as ws:
        ws.send_text(token)
        assert '"ready"' in ws.receive_text()
        client.patch(f"/api/admin/orders/{admin_order['id']}/call", json={"confirmed": True, "note": "Asked for evening drop-off"}, headers=h)
        assert '"order.updated"' in ws.receive_text()
        client.patch(f"/api/admin/orders/{admin_order['id']}/status", json={"status": "payment_confirmed", "note": "Thanks!"}, headers=h)
        msg = ws.receive_text()
        assert '"payment_confirmed"' in msg and "@" not in msg  # bare status only

    pub = client.get(f"/api/orders/track/{ref}?phone=0277654321").json()["order"]
    blob = str(pub)
    assert "trey@test.com" not in blob and "evening drop-off" not in blob  # no staff email or call notes
    assert [x["status"] for x in pub["history"]] == ["pending_payment", "payment_confirmed"]
    assert pub["history"][-1]["note"] == "Thanks!" and pub["call"]["confirmed"] is True


def test_bruteforce_lockout(client):
    settings.LOGIN_MAX_ATTEMPTS = 3
    for _ in range(3):
        assert client.post("/api/auth/login", json={"email": "ghost@test.com", "password": "wrong"}).status_code == 401
    assert client.post("/api/auth/login", json={"email": "ghost@test.com", "password": "wrong"}).status_code == 423
    settings.LOGIN_MAX_ATTEMPTS = 5


def test_delete_fallback(client):
    import asyncio
    from app.core.db import db

    loop = asyncio.new_event_loop()  # clear the IP lockout left by the previous test
    loop.run_until_complete(db().login_attempts.delete_many({}))
    loop.close()
    h = _token(client)
    r = client.delete("/api/admin/fallback-products", headers=h)
    assert r.status_code == 200 and r.json()["deleted"] >= 15
    assert all(not p["is_fallback"] for p in client.get("/api/products").json()["items"])


def test_single_admin_seeding(client):
    """Only the ADMIN_EMAIL login survives a boot; any other admin account is removed."""
    import asyncio

    from app.core.security import hash_password
    from app.services.seed import seed

    async def run():
        d = dbmod.db()
        await d.admins.insert_one({"email": "intruder@test.com", "password_hash": hash_password("Other0Password"),
                                   "is_active": True, "token_version": 0})
        await seed()
        return sorted([a["email"] async for a in d.admins.find({}, {"email": 1})])

    assert client.portal.call(run) == ["trey@test.com"]
    bad = client.post("/api/auth/login", json={"email": "intruder@test.com", "password": "Other0Password"})
    assert bad.status_code == 401
    assert _token(client)


def test_profile_photo_and_name(client):
    h = _token(client)
    assert client.get("/api/auth/me", headers=h).json()["avatar"] is None
    r = client.patch("/api/auth/me", headers=h, json={"name": "Trey A.", "avatar": "/api/media/" + "a" * 24})
    assert r.status_code == 200, r.text
    assert r.json()["name"] == "Trey A." and r.json()["avatar"].endswith("a" * 24)
    # only uploaded media is accepted; outside links and scripts are rejected
    for bad in ("https://evil.example/x.png", "javascript:alert(1)", "/api/media/../../etc"):
        assert client.patch("/api/auth/me", headers=h, json={"avatar": bad}).status_code == 422
    assert client.patch("/api/auth/me", headers=h, json={"name": "<b></b>"}).status_code == 422
    r = client.patch("/api/auth/me", headers=h, json={"avatar": ""})
    assert r.json()["avatar"] is None
    assert client.patch("/api/auth/me", json={"name": "x"}).status_code == 401



def test_new_order_alerts_email_and_sms(client, monkeypatch):
    """A new order alerts Trey and confirms to the customer by email and SMS; replays and failures never break checkout."""
    import time
    from app.services import notify

    sent = {"email": [], "sms": []}
    monkeypatch.setattr(settings, "SMTP_USERNAME", "treyalerts@gmail.com")
    monkeypatch.setattr(settings, "SMTP_PASSWORD", "abcdabcdabcdabcd")
    monkeypatch.setattr(settings, "ORDER_ALERT_EMAILS", ["trey@test.com"])
    monkeypatch.setattr(settings, "ARKESEL_API_KEY", "test-key")
    monkeypatch.setattr(settings, "ORDER_ALERT_PHONES", ["024 123 4567", "not-a-phone"])
    monkeypatch.setattr(notify, "_send_email_sync", lambda msg: sent["email"].append(msg))
    monkeypatch.setattr(notify, "_send_sms_sync", lambda m, to: sent["sms"].append((m, to)) or {"status": "success"})

    created = client.post("/api/admin/products", headers=_token(client), json={
        "name": "Alert Test Hoodie", "price": 250, "category": "hoodies", "gender": "unisex",
        "garment_type": "hoodie", "stock": {"L": 10}, "colors": [{"name": "Black", "hex": "#000000"}]})
    assert created.status_code == 201, created.text
    payload = {
        "items": [{"product_id": created.json()["id"], "size": "L", "quantity": 1}],
        "customer": {"full_name": "Kofi <b>Boateng</b>", "phone": "0241112222", "call_time": "morning",
                     "email": "kofi@example.com", "address": "5 Oxford St", "city": "Osu"},
        "delivery_method": "delivery",
        "payment_method": "momo", "momo_network": "MTN",
    }
    r = client.post("/api/orders", json=payload, headers={"Idempotency-Key": "alert-order-0001"})
    assert r.status_code == 201, r.text
    ref = r.json()["order"]["reference"]
    for _ in range(50):
        if len(sent["email"]) >= 2 and len(sent["sms"]) >= 2:
            break
        time.sleep(0.05)

    assert len(sent["email"]) == 2 and len(sent["sms"]) == 2
    msg = next(m for m in sent["email"] if m["To"] == "trey@test.com")
    assert ref in msg["Subject"] and msg["To"] == "trey@test.com" and msg["Reply-To"] == "kofi@example.com"
    html = msg.get_body(("html",)).get_content()
    assert "<b>Boateng" not in html and "morning" in html and "Mobile money (MTN)" in html
    text, to = next(s for s in sent["sms"] if s[1] == ["233241234567"])  # invalid number skipped, valid one in 233 form
    assert ref in text and "GHS" in text and "Osu" in text

    # the customer gets a confirmation with the order number and how to pay
    cmsg = next(m for m in sent["email"] if m["To"] == "kofi@example.com")
    chtml = cmsg.get_body(("html",)).get_content()
    assert ref in cmsg["Subject"] and ref in chtml and "<b>Boateng" not in chtml and "Pay with" in chtml
    ctext, cto = next(s for s in sent["sms"] if s[1] == ["233241112222"])
    assert ref in ctext and "GHS" in ctext and len(ctext) <= 160

    # replaying the same order does not alert twice
    client.post("/api/orders", json=payload, headers={"Idempotency-Key": "alert-order-0001"})
    time.sleep(0.2)
    assert len(sent["email"]) == 2 and len(sent["sms"]) == 2

    # a provider outage is logged, not shown to the customer
    def boom(*_a):
        raise RuntimeError("provider down")
    monkeypatch.setattr(notify, "_send_email_sync", boom)
    monkeypatch.setattr(notify, "_send_sms_sync", boom)
    r = client.post("/api/orders", json=payload, headers={"Idempotency-Key": "alert-order-0002"})
    assert r.status_code == 201


def test_alert_settings_parse():
    from app.core.config import Settings
    s = Settings(ORDER_ALERT_PHONES="0241234567; 0551234567", ORDER_ALERT_EMAILS="a@x.com,b@x.com",
                 SMTP_PASSWORD="abcd efgh ijkl mnop")
    assert s.ORDER_ALERT_PHONES == ["0241234567", "0551234567"]
    assert s.ORDER_ALERT_EMAILS == ["a@x.com", "b@x.com"]
    assert s.SMTP_PASSWORD == "abcdefghijklmnop"
    with pytest.raises(Exception):
        Settings(ARKESEL_SENDER_ID="TreyWardrobeGH")


def test_store_name_and_announcement_save_on_their_own(client):
    h = _token(client)
    before = client.get("/api/admin/settings", headers=h).json()
    msg = "❄️ 'Tis the season to shine! Discover your perfect Christmas outfit 🎁💫"
    r = client.put("/api/admin/settings/store", headers=h, json={"store_name": "Trey Wardrobe", "announcement": msg})
    assert r.status_code == 200, r.text
    pub = client.get("/api/settings")
    assert pub.json()["announcement"] == msg and pub.headers["cache-control"] == "no-store"
    after = client.get("/api/admin/settings", headers=h).json()
    # nothing else was reset
    for k in ("delivery_fee", "free_delivery_threshold", "pickup_address", "momo_accounts", "bank"):
        assert after[k] == before[k]
    # announcement can be cleared; store name is required
    assert client.put("/api/admin/settings/store", headers=h, json={"store_name": "Trey Wardrobe", "announcement": ""}).status_code == 200
    assert client.get("/api/settings").json()["announcement"] == ""
    assert client.put("/api/admin/settings/store", headers=h, json={"store_name": "", "announcement": "x"}).status_code == 422
    # the other store fields save from the same card; blank amounts keep their value
    r = client.put("/api/admin/settings/store", headers=h, json={"store_name": "Trey Wardrobe", "announcement": msg, "delivery_fee": 45, "pickup_address": "Osu, Accra"})
    assert r.status_code == 200 and r.json()["delivery_fee"] == 45 and r.json()["pickup_address"] == "Osu, Accra"
    assert r.json()["free_delivery_threshold"] == before["free_delivery_threshold"]
    before["delivery_fee"] = 45
    # saving only payment details keeps the store name and announcement
    client.put("/api/admin/settings/store", headers=h, json={"store_name": "Trey Wardrobe", "announcement": msg})
    ok = client.put("/api/admin/settings", headers=h, json={"momo_accounts": after["momo_accounts"], "bank": after["bank"]})
    assert ok.status_code == 200, ok.text
    assert ok.json()["announcement"] == msg and ok.json()["delivery_fee"] == before["delivery_fee"]


def test_one_save_for_all_settings_keeps_blank_amounts(client):
    h = _token(client)
    cur = client.get("/api/admin/settings", headers=h).json()
    body = {"store_name": "Trey Wardrobe", "announcement": "New drop 🎄", "pickup_address": "Osu, Accra", "whatsapp": "", "instagram": "trey",
            "momo_accounts": cur["momo_accounts"], "bank": cur["bank"]}  # amounts left blank
    r = client.put("/api/admin/settings", headers=h, json=body)
    assert r.status_code == 200, r.text
    out = r.json()
    assert out["announcement"] == "New drop 🎄" and out["instagram"] == "trey"
    assert out["delivery_fee"] == cur["delivery_fee"] and out["free_delivery_threshold"] == cur["free_delivery_threshold"]