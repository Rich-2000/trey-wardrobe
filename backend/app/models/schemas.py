"""Pydantic request/response models. Every inbound field is typed, bounded and sanitised."""
import re
from datetime import datetime
from enum import Enum
from typing import Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator

from ..core.sanitize import clean_text, normalise_gh_phone

SIZE_RE = re.compile(r"^[A-Za-z0-9 ]{1,12}$")
HEX_RE = re.compile(r"^#[0-9a-fA-F]{6}$")
IMG_RE = re.compile(r"^(/api/media/[a-f0-9]{24}|https://[\w.-]+/[\w./%?=&-]*|/art/[\w-]+|/products/[\w.-]+\.(?:webp|jpg|jpeg|png))$")


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Gender(str, Enum):
    men = "men"
    women = "women"
    unisex = "unisex"


class Category(str, Enum):
    dresses = "dresses"
    tops = "tops"
    shirts = "shirts"
    tshirts = "tshirts"
    hoodies = "hoodies"
    jackets = "jackets"
    trousers = "trousers"
    jeans = "jeans"
    skirts = "skirts"
    shorts = "shorts"
    sets = "sets"
    accessories = "accessories"
    shoes = "shoes"
    wigs = "wigs"
    installations = "installations"


class GarmentType(str, Enum):
    tshirt = "tshirt"
    shirt = "shirt"
    hoodie = "hoodie"
    jacket = "jacket"
    dress = "dress"
    skirt = "skirt"
    trousers = "trousers"
    shorts = "shorts"
    set = "set"
    accessory = "accessory"


class Fit(str, Enum):
    slim = "slim"
    regular = "regular"
    oversized = "oversized"


class OrderStatus(str, Enum):
    pending_payment = "pending_payment"
    payment_confirmed = "payment_confirmed"
    processing = "processing"
    shipped = "shipped"
    delivered = "delivered"
    cancelled = "cancelled"


ALLOWED_TRANSITIONS: Dict[str, set] = {
    "pending_payment": {"payment_confirmed", "cancelled"},
    "payment_confirmed": {"processing", "shipped", "cancelled", "pending_payment"},
    "processing": {"shipped", "cancelled"},
    "shipped": {"delivered"},
    "delivered": set(),
    "cancelled": {"pending_payment"},
}


# ---------------- products ----------------
class ColorIn(Strict):
    name: str = Field(min_length=1, max_length=30)
    hex: str

    @field_validator("name")
    @classmethod
    def _n(cls, v):
        return clean_text(v, 30)

    @field_validator("hex")
    @classmethod
    def _h(cls, v):
        if not HEX_RE.match(v):
            raise ValueError("Colour must be a hex value like #1a1a1a")
        return v.lower()


def _v_name(v: str) -> str:
    v = clean_text(v, 100)
    if len(v) < 2:
        raise ValueError("Name is too short")
    return v


def _v_tags(v: List[str]) -> List[str]:
    return sorted({t for t in (clean_text(t, 24).lower() for t in v) if t})


def _v_stock(v: Dict[str, int]) -> Dict[str, int]:
    if len(v) > 20:
        raise ValueError("Too many sizes")
    out: Dict[str, int] = {}
    for size, qty in v.items():
        size = size.strip().upper()
        if not SIZE_RE.match(size):
            raise ValueError(f"Invalid size label: {size!r}")
        if not isinstance(qty, int) or qty < 0 or qty > 100_000:
            raise ValueError("Stock must be a whole number between 0 and 100000")
        out[size] = qty
    return out


def _v_images(v: List[str]) -> List[str]:
    for url in v:
        if len(url) > 500 or not IMG_RE.match(url):
            raise ValueError("Images must be uploaded files or https URLs")
    return v


class ProductBase(Strict):
    name: str = Field(min_length=2, max_length=100)
    description: str = Field(default="", max_length=2000)
    price: float = Field(gt=0, le=1_000_000)
    compare_at_price: Optional[float] = Field(default=None, gt=0, le=1_000_000)
    category: Category
    gender: Gender
    garment_type: GarmentType
    fit: Fit = Fit.regular
    colors: List[ColorIn] = Field(default_factory=list, max_length=12)
    stock: Dict[str, int] = Field(default_factory=dict)  # size -> quantity
    images: List[str] = Field(default_factory=list, max_length=8)
    tags: List[str] = Field(default_factory=list, max_length=15)
    is_active: bool = True
    is_featured: bool = False
    is_new: bool = True

    @field_validator("name")
    @classmethod
    def _name(cls, v):
        return _v_name(v)

    @field_validator("description")
    @classmethod
    def _desc(cls, v):
        return clean_text(v, 2000)

    @field_validator("tags")
    @classmethod
    def _tags(cls, v):
        return _v_tags(v)

    @field_validator("stock")
    @classmethod
    def _stock(cls, v):
        return _v_stock(v)

    @field_validator("images")
    @classmethod
    def _imgs(cls, v):
        return _v_images(v)

    @model_validator(mode="after")
    def _compare(self):
        if self.compare_at_price is not None and self.compare_at_price <= self.price:
            self.compare_at_price = None
        return self


class ProductCreate(ProductBase):
    pass


class ProductUpdate(Strict):
    """Partial update; every field optional but validated the same way."""

    name: Optional[str] = Field(default=None, min_length=2, max_length=100)
    description: Optional[str] = Field(default=None, max_length=2000)
    price: Optional[float] = Field(default=None, gt=0, le=1_000_000)
    compare_at_price: Optional[float] = Field(default=None, ge=0, le=1_000_000)
    category: Optional[Category] = None
    gender: Optional[Gender] = None
    garment_type: Optional[GarmentType] = None
    fit: Optional[Fit] = None
    colors: Optional[List[ColorIn]] = Field(default=None, max_length=12)
    stock: Optional[Dict[str, int]] = None
    images: Optional[List[str]] = Field(default=None, max_length=8)
    tags: Optional[List[str]] = Field(default=None, max_length=15)
    is_active: Optional[bool] = None
    is_featured: Optional[bool] = None
    is_new: Optional[bool] = None

    @field_validator("name")
    @classmethod
    def _name(cls, v):
        return v if v is None else _v_name(v)

    @field_validator("description")
    @classmethod
    def _desc(cls, v):
        return v if v is None else clean_text(v, 2000)

    @field_validator("tags")
    @classmethod
    def _tags(cls, v):
        return v if v is None else _v_tags(v)

    @field_validator("stock")
    @classmethod
    def _stock(cls, v):
        return v if v is None else _v_stock(v)

    @field_validator("images")
    @classmethod
    def _imgs(cls, v):
        return v if v is None else _v_images(v)


# ---------------- orders ----------------
class CartItemIn(Strict):
    product_id: str = Field(pattern=r"^[a-f0-9]{24}$")
    size: str = Field(min_length=1, max_length=12)
    color: Optional[str] = Field(default=None, max_length=30)
    quantity: int = Field(ge=1, le=50)

    @field_validator("size")
    @classmethod
    def _size(cls, v):
        v = v.strip().upper()
        if not SIZE_RE.match(v):
            raise ValueError("Invalid size")
        return v

    @field_validator("color")
    @classmethod
    def _color(cls, v):
        return clean_text(v, 30) if v else None


class BodyProfile(Strict):
    height_cm: int = Field(ge=120, le=220)
    bust_cm: int = Field(ge=60, le=160)
    waist_cm: int = Field(ge=50, le=160)
    hips_cm: int = Field(ge=60, le=170)
    shape: str = Field(max_length=24)
    recommended_size: Optional[str] = Field(default=None, max_length=12)

    @field_validator("shape")
    @classmethod
    def _shape(cls, v):
        return clean_text(v, 24)


class CallTime(str, Enum):
    anytime = "anytime"
    morning = "morning"
    afternoon = "afternoon"
    evening = "evening"


class CustomerIn(Strict):
    full_name: str = Field(min_length=2, max_length=80)
    phone: str = Field(min_length=9, max_length=16)  # MoMo number used to pay
    contact_phone: Optional[str] = Field(default=None, max_length=16)  # number Trey calls to confirm
    whatsapp: bool = False  # customer is happy to be contacted on WhatsApp
    call_time: CallTime = CallTime.anytime
    email: Optional[EmailStr] = None
    address: str = Field(default="", max_length=200)
    city: str = Field(default="", max_length=60)
    region: str = Field(default="", max_length=60)
    notes: str = Field(default="", max_length=400)

    @field_validator("full_name", "address", "city", "region", "notes")
    @classmethod
    def _clean(cls, v):
        return clean_text(v, 400)

    @field_validator("phone")
    @classmethod
    def _phone(cls, v):
        return normalise_gh_phone(v)

    @field_validator("contact_phone")
    @classmethod
    def _contact(cls, v):
        return normalise_gh_phone(v) if v else None

    @model_validator(mode="after")
    def _default_contact(self):
        if not self.contact_phone:
            self.contact_phone = self.phone
        return self


class CallUpdate(Strict):
    confirmed: bool = True
    note: str = Field(default="", max_length=300)

    @field_validator("note")
    @classmethod
    def _n(cls, v):
        return clean_text(v, 300)


class PaymentMethodChange(Strict):
    phone: str
    payment_method: Literal["momo", "bank"]
    momo_network: Optional[Literal["MTN", "Telecel", "AirtelTigo"]] = None

    @field_validator("phone")
    @classmethod
    def _p(cls, v):
        return normalise_gh_phone(v)


class DeliveryMethod(str, Enum):
    delivery = "delivery"
    pickup = "pickup"


class OrderCreate(Strict):
    items: List[CartItemIn] = Field(min_length=1, max_length=40)
    customer: CustomerIn
    delivery_method: DeliveryMethod = DeliveryMethod.delivery
    body_profile: Optional[BodyProfile] = None
    payment_method: Literal["momo", "bank"] = "momo"
    # the network the customer will pay from (MTN, Telecel, AirtelTigo); only used for mobile money
    momo_network: Optional[Literal["MTN", "Telecel", "AirtelTigo"]] = None
    # Honeypot. Browser autofill and password managers sometimes fill hidden fields, so a
    # filled value never blocks the order: it is only flagged for Trey to double-check.
    website: str = Field(default="", max_length=500)

    @model_validator(mode="after")
    def _address_required(self):
        if self.delivery_method == DeliveryMethod.delivery and len(self.customer.address) < 4:
            raise ValueError("A delivery address is required for delivery orders")
        return self


class PaymentClaim(Strict):
    phone: str
    payer_number: Optional[str] = None  # mobile money: the number they paid from
    payer_name: str = Field(default="", max_length=80)  # bank: name on the account they paid from
    transaction_id: str = Field(default="", max_length=40)

    @field_validator("phone")
    @classmethod
    def _p(cls, v):
        return normalise_gh_phone(v)

    @field_validator("payer_number")
    @classmethod
    def _pn(cls, v):
        return normalise_gh_phone(v) if v else None

    @field_validator("payer_name")
    @classmethod
    def _pname(cls, v):
        return clean_text(v, 80)

    @field_validator("transaction_id")
    @classmethod
    def _t(cls, v):
        v = clean_text(v, 40)
        if v and not re.fullmatch(r"[A-Za-z0-9.\-]{4,40}", v):
            raise ValueError("Transaction ID should only contain letters and numbers")
        return v


class StatusUpdate(Strict):
    status: OrderStatus
    note: str = Field(default="", max_length=300)

    @field_validator("note")
    @classmethod
    def _n(cls, v):
        return clean_text(v, 300)


# ---------------- auth / settings ----------------
AVATAR_RE = re.compile(r"^/api/media/[a-f0-9]{24}$")


class ProfileUpdate(Strict):
    """Admin's own name and profile photo. avatar="" removes the photo (falls back to the initial)."""
    name: str | None = Field(default=None, min_length=1, max_length=60)
    avatar: str | None = Field(default=None, max_length=60)

    @field_validator("name")
    @classmethod
    def _name(cls, v):
        if v is None:
            return v
        v = clean_text(v)
        if not v:
            raise ValueError("Name can't be empty")
        return v

    @field_validator("avatar")
    @classmethod
    def _avatar(cls, v):
        if v is None or v == "":
            return v
        if not AVATAR_RE.match(v):
            raise ValueError("Profile photo must be an uploaded image")
        return v


class LoginIn(Strict):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class PasswordChange(Strict):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=10, max_length=128)


class MomoAccount(Strict):
    network: Literal["MTN", "Telecel", "AirtelTigo"]
    number: str
    name: str = Field(max_length=60)
    enabled: bool = True

    @field_validator("number")
    @classmethod
    def _n(cls, v):
        return normalise_gh_phone(v)

    @field_validator("name")
    @classmethod
    def _nm(cls, v):
        return clean_text(v, 60)


class BankAccount(Strict):
    enabled: bool = False
    bank_name: str = Field(default="", max_length=60)
    account_name: str = Field(default="", max_length=80)
    account_number: str = Field(default="", max_length=30)
    branch: str = Field(default="", max_length=60)

    @field_validator("bank_name", "account_name", "branch")
    @classmethod
    def _c(cls, v):
        return clean_text(v, 80)

    @field_validator("account_number")
    @classmethod
    def _acct(cls, v):
        v = re.sub(r"[\s-]", "", v or "")
        if v and not re.fullmatch(r"[0-9A-Za-z]{6,30}", v):
            raise ValueError("Account number should only contain digits (and letters for some banks)")
        return v

    @model_validator(mode="after")
    def _complete(self):
        if self.enabled and not (self.bank_name and self.account_name and self.account_number):
            raise ValueError("To turn on bank transfer, fill in the bank, account name and account number")
        return self


class StoreSettings(Strict):
    store_name: str = Field(default="Trey Wardrobe", max_length=60)
    momo_accounts: List[MomoAccount] = Field(default_factory=list, max_length=3)
    bank: BankAccount = Field(default_factory=BankAccount)
    # older single-account fields, kept in step with the first enabled MoMo account
    momo_number: str = ""
    momo_name: str = Field(default="", max_length=60)
    momo_network: str = Field(default="MTN", max_length=20)
    whatsapp: str = Field(default="", max_length=16)
    delivery_fee: float = Field(default=30, ge=0, le=10_000)
    free_delivery_threshold: float = Field(default=1000, ge=0, le=1_000_000)
    pickup_address: str = Field(default="", max_length=200)
    announcement: str = Field(default="", max_length=160)
    instagram: str = Field(default="", max_length=60)

    @field_validator("momo_number")
    @classmethod
    def _momo(cls, v):
        return normalise_gh_phone(v) if v else ""

    @model_validator(mode="after")
    def _payments(self):
        nets = [a.network for a in self.momo_accounts]
        if len(nets) != len(set(nets)):
            raise ValueError("Add each mobile money network only once")
        first = next((a for a in self.momo_accounts if a.enabled), None)
        if not first and not self.bank.enabled:
            raise ValueError("Turn on at least one way for customers to pay")
        if first:
            self.momo_number, self.momo_name, self.momo_network = first.number, first.name, first.network
        return self

    @field_validator("whatsapp")
    @classmethod
    def _wa(cls, v):
        return normalise_gh_phone(v) if v else ""

    @field_validator("store_name", "momo_name", "momo_network", "pickup_address", "announcement", "instagram")
    @classmethod
    def _c(cls, v):
        return clean_text(v, 200)


class StoreBasics(Strict):
    """The Store card. Only the store name is required; a field left out (or a blank amount)
    keeps its saved value, so changing the announcement never needs anything else filled in."""
    store_name: str = Field(min_length=1, max_length=60)
    announcement: Optional[str] = Field(default=None, max_length=160)
    delivery_fee: Optional[float] = Field(default=None, ge=0, le=10_000)
    free_delivery_threshold: Optional[float] = Field(default=None, ge=0, le=1_000_000)
    pickup_address: Optional[str] = Field(default=None, max_length=200)
    whatsapp: Optional[str] = Field(default=None, max_length=16)
    instagram: Optional[str] = Field(default=None, max_length=60)

    @field_validator("whatsapp")
    @classmethod
    def _wa(cls, v):
        return normalise_gh_phone(v) if v else v

    @field_validator("store_name", "announcement", "pickup_address", "instagram")
    @classmethod
    def _c(cls, v):
        return clean_text(v, 200) if v is not None else v


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    admin: dict


class Page(BaseModel):
    items: list
    total: int
    page: int
    pages: int


def utcnow() -> datetime:
    from datetime import timezone

    return datetime.now(timezone.utc)