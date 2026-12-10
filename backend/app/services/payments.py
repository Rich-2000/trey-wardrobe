"""Ways to pay: mobile money (any Ghana network) or bank transfer.

One place knows each network's dial code and menu wording, which of Trey's accounts a
customer should pay into, and the step-by-step instructions shown after ordering.
Customers can pay from any network: Ghana mobile money is interoperable, so when Trey has
no account on the customer's network they send to his main account via "other networks".
"""
from typing import Optional

NETWORKS: dict[str, dict] = {
    "MTN": {"label": "MTN MoMo", "dial": "*170#", "app": "the MoMo app"},
    "Telecel": {"label": "Telecel Cash", "dial": "*110#", "app": "the Telecel Cash app"},
    "AirtelTigo": {"label": "AT Money", "dial": "*110#", "app": "the AT Money app"},
}
NETWORK_ALIASES = {"mtn": "MTN", "telecel": "Telecel", "vodafone": "Telecel", "airteltigo": "AirtelTigo", "at": "AirtelTigo", "tigo": "AirtelTigo", "airtel": "AirtelTigo"}
METHODS = ("momo", "bank")


def norm_network(value: Optional[str]) -> Optional[str]:
    if not value:
        return None
    key = value.strip().lower().replace(" ", "").replace("-", "")
    return NETWORK_ALIASES.get(key) or (value if value in NETWORKS else None)


def momo_accounts(store: dict) -> list[dict]:
    """Trey's enabled mobile money accounts (falls back to the older single-number settings)."""
    accounts = store.get("momo_accounts")
    if accounts is None and store.get("momo_number"):
        accounts = [{"network": norm_network(store.get("momo_network")) or "MTN", "number": store["momo_number"],
                     "name": store.get("momo_name") or store.get("store_name") or "", "enabled": True}]
    return [a for a in (accounts or []) if a.get("enabled") and a.get("number")]


def bank_account(store: dict) -> Optional[dict]:
    b = store.get("bank") or {}
    if b.get("enabled") and b.get("bank_name") and b.get("account_number") and b.get("account_name"):
        return {k: b.get(k, "") for k in ("bank_name", "account_name", "account_number", "branch")}
    return None


def available_methods(store: dict) -> list[str]:
    out = []
    if momo_accounts(store):
        out.append("momo")
    if bank_account(store):
        out.append("bank")
    return out


def public_options(store: dict) -> dict:
    """What the checkout needs to show the choices (details are shown after ordering)."""
    accounts = momo_accounts(store)
    bank = bank_account(store)
    return {
        "methods": available_methods(store),
        "momo": {
            "networks": [{"id": k, "label": v["label"]} for k, v in NETWORKS.items()],
            "accounts": [{"network": a["network"], "label": NETWORKS.get(a["network"], {}).get("label", a["network"])} for a in accounts],
        },
        "bank": {"bank_name": bank["bank_name"]} if bank else None,
    }


def _pick_account(accounts: list[dict], payer_network: Optional[str]) -> dict:
    return next((a for a in accounts if a["network"] == payer_network), accounts[0])


def resolve_method(store: dict, method: Optional[str]) -> Optional[str]:
    """The method to use: the requested one if Trey offers it, else the first he does."""
    avail = available_methods(store)
    if method in avail:
        return method
    return avail[0] if avail else None


def instructions(store: dict, order: dict) -> dict:
    payment = order.get("payment") or {}
    requested = "momo" if payment.get("method") in (None, "mtn_momo", "momo") else payment.get("method")
    method = resolve_method(store, requested)
    amount = round(order["total_minor"] / 100, 2)
    reference = order["reference"]
    base = {"method": method, "amount": amount, "reference": reference, "available_methods": available_methods(store)}

    if method == "bank":
        b = bank_account(store)
        return {
            **base,
            "title": "Pay by bank transfer",
            "to": b,
            "steps": [
                "Open your bank app, internet banking or visit any branch",
                f"Transfer to {b['account_name']}, {b['bank_name']}, account {b['account_number']}",
                f"Send exactly GH₵{amount:,.2f}",
                f"Write {reference} in the narration or reference box",
                "Keep your receipt, then tap “I’ve paid” and enter the transfer reference",
            ],
            "app_hint": "Transfers from other banks can take a few hours to arrive. Your items stay reserved meanwhile.",
        }

    if method == "momo":
        accounts = momo_accounts(store)
        payer_net = norm_network(payment.get("payer_network")) or accounts[0]["network"]
        acct = _pick_account(accounts, payer_net)
        net = NETWORKS.get(payer_net, NETWORKS["MTN"])
        to_label = NETWORKS.get(acct["network"], {}).get("label", acct["network"])
        same = payer_net == acct["network"]
        if payer_net == "MTN" and same:
            send = ["Choose 1: Transfer Money, then 1: MoMo User"]
        elif same:
            send = ["Choose Send Money, then send to a mobile money user on the same network"]
        else:
            send = [f"Choose Send Money (or Transfer Money), then Other networks, then {to_label}"]
        return {
            **base,
            "title": f"Pay with {net['label']}",
            "network": payer_net,
            "network_label": net["label"],
            "dial_code": net["dial"],
            "to": {"network": acct["network"], "network_label": to_label, "number": acct["number"], "name": acct.get("name", "")},
            # kept for older clients
            "number": acct["number"],
            "name": acct.get("name", ""),
            "steps": [
                f"Dial {net['dial']} on your {net['label']} line",
                *send,
                f"Enter Trey’s number {acct['number']} and confirm it",
                f"Enter the amount GH₵{amount:,.2f}",
                f"Enter the reference {reference}",
                "Enter your PIN to approve",
                "Wait for the confirmation SMS, then tap “I’ve paid”",
            ],
            "app_hint": f"You can also pay in {net['app']}: Send Money, then enter the details above."
            + ("" if same else f" Sending from {net['label']} to {to_label} is supported by all networks."),
        }

    return {**base, "title": "Payment", "steps": ["Trey will call you to arrange payment."], "app_hint": ""}
