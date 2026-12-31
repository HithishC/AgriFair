"""Role-protected authentication, inventory, cart and order API."""

import ipaddress
import re
from pathlib import Path
from typing import Literal
from urllib.parse import urlsplit

from fastapi import APIRouter, Cookie, Depends, File, HTTPException, Query, Request, Response, UploadFile
from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.services import auth, marketplace, media


router = APIRouter()
EMAIL_PATTERN = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
PHONE_PATTERN = re.compile(r"^[0-9+().\-\s]{7,24}$")
CATEGORIES = {"Vegetables", "Fruits", "Grains", "Pulses", "Dairy", "Other"}


class RequestModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class FarmerRegistration(RequestModel):
    name: str = Field(min_length=2, max_length=100)
    email: str = Field(min_length=5, max_length=254)
    phone: str = Field(min_length=7, max_length=24)
    password: str = Field(min_length=10, max_length=128)
    location: str = Field(min_length=2, max_length=180)

    @field_validator("email")
    @classmethod
    def valid_email(cls, value):
        value = value.strip().lower()
        if not EMAIL_PATTERN.match(value):
            raise ValueError("Enter a valid email address.")
        return value

    @field_validator("phone")
    @classmethod
    def valid_phone(cls, value):
        if not PHONE_PATTERN.fullmatch(value.strip()) or not 7 <= sum(ch.isdigit() for ch in value) <= 15:
            raise ValueError("Enter a valid phone number.")
        return value.strip()


class BuyerRegistration(RequestModel):
    name: str = Field(min_length=2, max_length=100)
    email: str = Field(min_length=5, max_length=254)
    phone: str = Field(min_length=7, max_length=24)
    password: str = Field(min_length=10, max_length=128)
    delivery_address: str = Field(min_length=5, max_length=500)

    @field_validator("email")
    @classmethod
    def valid_email(cls, value):
        value = value.strip().lower()
        if not EMAIL_PATTERN.match(value):
            raise ValueError("Enter a valid email address.")
        return value

    @field_validator("phone")
    @classmethod
    def valid_phone(cls, value):
        if not PHONE_PATTERN.fullmatch(value.strip()) or not 7 <= sum(ch.isdigit() for ch in value) <= 15:
            raise ValueError("Enter a valid phone number.")
        return value.strip()


class LoginRequest(RequestModel):
    email: str = Field(min_length=5, max_length=254)
    password: str = Field(min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value):
        return value.strip().lower()


class ProfileUpdate(RequestModel):
    name: str | None = Field(default=None, min_length=2, max_length=100)
    phone: str | None = Field(default=None, min_length=7, max_length=24)
    location: str | None = Field(default=None, min_length=2, max_length=180)
    delivery_address: str | None = Field(default=None, min_length=5, max_length=500)


def _safe_image_url(value: str | None):
    if value is None or not value.strip():
        return None
    candidate = value.strip()
    if len(candidate) > 2048:
        raise ValueError("Image URL must be 2,048 characters or shorter.")
    parsed = urlsplit(candidate)
    if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password:
        raise ValueError("Use a public HTTPS image URL.")
    host = parsed.hostname.lower().rstrip(".")
    if host == "localhost" or host.endswith((".localhost", ".local", ".internal")):
        raise ValueError("Private or local image hosts are not allowed.")
    try:
        address = ipaddress.ip_address(host)
        if not address.is_global:
            raise ValueError("Private or local image hosts are not allowed.")
    except ValueError as error:
        if "Private or local" in str(error):
            raise
    return candidate


class ProductCreate(RequestModel):
    name: str = Field(min_length=2, max_length=100)
    crop: str = Field(min_length=2, max_length=80)
    category: str = Field(min_length=2, max_length=40)
    grade: str = Field(default="", max_length=100)
    description: str = Field(default="", max_length=2000)
    price_per_kg: float = Field(gt=0, le=100_000_000, allow_inf_nan=False)
    quantity_kg: float = Field(gt=0, le=100_000_000, allow_inf_nan=False)
    image_url: str | None = Field(default=None, max_length=2048)
    location: str = Field(min_length=2, max_length=180)
    market: str = Field(default="", max_length=180)
    available: bool = True

    @field_validator("category")
    @classmethod
    def valid_category(cls, value):
        value = value.strip()
        if value not in CATEGORIES:
            raise ValueError("Choose a supported product category.")
        return value

    @field_validator("image_url")
    @classmethod
    def valid_image_url(cls, value):
        return _safe_image_url(value)


class ProductUpdate(RequestModel):
    name: str | None = Field(default=None, min_length=2, max_length=100)
    crop: str | None = Field(default=None, min_length=2, max_length=80)
    category: str | None = Field(default=None, min_length=2, max_length=40)
    grade: str | None = Field(default=None, max_length=100)
    description: str | None = Field(default=None, max_length=2000)
    price_per_kg: float | None = Field(default=None, gt=0, le=100_000_000, allow_inf_nan=False)
    quantity_kg: float | None = Field(default=None, ge=0, le=100_000_000, allow_inf_nan=False)
    image_url: str | None = Field(default=None, max_length=2048)
    location: str | None = Field(default=None, min_length=2, max_length=180)
    market: str | None = Field(default=None, max_length=180)
    available: bool | None = None

    @field_validator("category")
    @classmethod
    def valid_category(cls, value):
        if value is not None and value.strip() not in CATEGORIES:
            raise ValueError("Choose a supported product category.")
        return value.strip() if value is not None else value

    @field_validator("image_url")
    @classmethod
    def valid_image_url(cls, value):
        return _safe_image_url(value)


class FarmProfileUpdate(RequestModel):
    farm_name: str = Field(min_length=2, max_length=120)
    village: str = Field(min_length=2, max_length=120)
    district: str = Field(min_length=2, max_length=120)
    state: str = Field(min_length=2, max_length=120)
    description: str = Field(default="", max_length=3000)
    crops_grown: list[str] = Field(default_factory=list, max_length=40)
    farming_practices: str = Field(default="", max_length=2000)

    @field_validator("crops_grown")
    @classmethod
    def clean_crops(cls, values):
        crops = [" ".join(value.strip().split()) for value in values if value.strip()]
        if any(len(crop) > 80 for crop in crops):
            raise ValueError("Each crop name must be 80 characters or shorter.")
        return list(dict.fromkeys(crops))


IMAGE_TYPES = {
    ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
    ".png": "image/png", ".webp": "image/webp",
}


async def _store_upload(file: UploadFile) -> str:
    suffix = Path(file.filename or "").suffix.lower()
    expected_type = IMAGE_TYPES.get(suffix)
    if not expected_type or file.content_type != expected_type:
        raise HTTPException(status_code=415, detail="Use a JPG, JPEG, PNG or WEBP image.")
    if file.size and file.size > media.MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="Images must be 8 MB or smaller.")
    content = await file.read(media.MAX_IMAGE_BYTES + 1)
    try:
        return media.save_image(content)
    except media.MediaError as error:
        raise HTTPException(status_code=413 if len(content) > media.MAX_IMAGE_BYTES else 422, detail=str(error)) from error


class CartItemRequest(RequestModel):
    product_id: int = Field(gt=0)
    quantity_kg: float = Field(gt=0, le=100_000, allow_inf_nan=False)


class CartQuantityRequest(RequestModel):
    quantity_kg: float = Field(gt=0, le=100_000, allow_inf_nan=False)


class CheckoutRequest(RequestModel):
    delivery_address: str = Field(min_length=5, max_length=500)
    payment_method: Literal["COD_DEMO", "DEMO"] = "COD_DEMO"


class OrderStatusUpdate(RequestModel):
    status: Literal["Accepted", "Rejected", "Processing", "Shipped", "Delivered"]


def _raise_store_error(error: marketplace.MarketplaceError):
    raise HTTPException(status_code=error.status_code, detail=error.message)


def _create_account_response(request: Request, response: Response, account: dict):
    response.set_cookie(
        key=auth.SESSION_COOKIE,
        value=auth.create_session(account),
        max_age=auth.SESSION_SECONDS,
        httponly=True,
        secure=request.url.scheme == "https",
        samesite="lax",
        path="/",
    )
    return {"user": account}


def current_user(agrifair_session: str | None = Cookie(default=None)):
    if not agrifair_session:
        raise HTTPException(status_code=401, detail="Sign in to continue.")
    claims = auth.read_session(agrifair_session)
    if claims is None:
        raise HTTPException(status_code=401, detail="Your session expired. Sign in again.")
    account = marketplace.get_user(int(claims["sub"]))
    if account is None or account["role"] != claims["role"]:
        raise HTTPException(status_code=401, detail="Your session is no longer valid.")
    return account


def require_role(role: str):
    def dependency(account=Depends(current_user)):
        if account["role"] != role:
            raise HTTPException(status_code=403, detail=f"A {role} account is required.")
        return account
    return dependency


farmer_user = require_role("farmer")
buyer_user = require_role("buyer")


@router.post("/api/auth/register/farmer", status_code=201)
def register_farmer(payload: FarmerRegistration, request: Request, response: Response):
    try:
        account = marketplace.create_user(
            name=payload.name, email=payload.email, phone=payload.phone,
            password_hash=auth.hash_password(payload.password), role="farmer",
            location=payload.location,
        )
    except marketplace.MarketplaceError as error:
        _raise_store_error(error)
    return _create_account_response(request, response, account)


@router.post("/api/auth/register/buyer", status_code=201)
def register_buyer(payload: BuyerRegistration, request: Request, response: Response):
    try:
        account = marketplace.create_user(
            name=payload.name, email=payload.email, phone=payload.phone,
            password_hash=auth.hash_password(payload.password), role="buyer",
            delivery_address=payload.delivery_address,
        )
    except marketplace.MarketplaceError as error:
        _raise_store_error(error)
    return _create_account_response(request, response, account)


@router.post("/api/auth/login/{role}")
def login(role: Literal["farmer", "buyer"], payload: LoginRequest, request: Request, response: Response):
    row = marketplace.get_user_by_email(payload.email)
    valid = auth.verify_password(payload.password, row["password_hash"] if row else "")
    if not row or row["role"] != role or not valid:
        raise HTTPException(status_code=401, detail="Email, password or account type is incorrect.")
    account = marketplace.public_user(row)
    return _create_account_response(request, response, account)


@router.post("/api/auth/logout")
def logout(request: Request, response: Response, agrifair_session: str | None = Cookie(default=None)):
    auth.revoke_session(agrifair_session)
    response.delete_cookie(
        key=auth.SESSION_COOKIE, path="/", httponly=True,
        secure=request.url.scheme == "https", samesite="lax"
    )
    return {"success": True}


@router.get("/api/auth/me")
def who_am_i(account=Depends(current_user)):
    return {"user": account}


@router.patch("/api/auth/me")
def update_my_profile(payload: ProfileUpdate, account=Depends(current_user)):
    changes = payload.model_dump(exclude_unset=True)
    try:
        updated = marketplace.update_profile(account["id"], account["role"], changes)
    except marketplace.MarketplaceError as error:
        _raise_store_error(error)
    return {"user": updated}


@router.get("/api/products")
def marketplace_products(
    q: str | None = Query(default=None, max_length=100),
    category: str | None = Query(default=None, max_length=40),
    location: str | None = Query(default=None, max_length=180),
    min_price: float | None = Query(default=None, ge=0),
    max_price: float | None = Query(default=None, ge=0),
    sort: Literal["newest", "oldest", "price_asc", "price_desc", "quantity_desc"] = "newest",
):
    products = marketplace.list_products(
        query=q, category=category, location=location,
        min_price=min_price, max_price=max_price, sort=sort,
    )
    return {"data_mode": "FARMER MARKETPLACE", "products": products}


@router.get("/api/products/{product_id}")
def marketplace_product_detail(product_id: int):
    try:
        return marketplace.get_product(product_id)
    except marketplace.MarketplaceError as error:
        _raise_store_error(error)


@router.get("/api/farms")
def public_farms():
    return {"farms": marketplace.list_farms()}


@router.get("/api/farms/{farm_id}")
def public_farm_detail(farm_id: int):
    try:
        return marketplace.get_farm(farm_id)
    except marketplace.MarketplaceError as error:
        _raise_store_error(error)


@router.get("/api/media/{filename}")
def read_image(filename: str):
    image = media.image_path("/media/" + filename)
    if image is None:
        raise HTTPException(status_code=404, detail="Image not found.")
    from fastapi.responses import FileResponse
    return FileResponse(image, media_type="image/webp", headers={"Cache-Control": "public, max-age=86400"})


@router.get("/api/farmer/farm-profile")
def farmer_farm_profile(account=Depends(farmer_user)):
    return {"farm": marketplace.get_farmer_farm(account["id"])}


@router.put("/api/farmer/farm-profile")
def save_farmer_farm_profile(payload: FarmProfileUpdate, account=Depends(farmer_user)):
    return {"farm": marketplace.save_farmer_farm(account["id"], payload.model_dump())}


@router.post("/api/farmer/farm-profile/cover-image")
async def upload_farm_cover(file: UploadFile = File(...), account=Depends(farmer_user)):
    image_ref = await _store_upload(file)
    try:
        old_image = marketplace.set_farm_cover(account["id"], image_ref)
    except marketplace.MarketplaceError as error:
        media.delete_image(image_ref)
        _raise_store_error(error)
    media.delete_image(old_image)
    return {"image_url": image_ref}


@router.delete("/api/farmer/farm-profile/cover-image")
def delete_farm_cover(account=Depends(farmer_user)):
    try:
        old_image = marketplace.clear_farm_cover(account["id"])
    except marketplace.MarketplaceError as error:
        _raise_store_error(error)
    media.delete_image(old_image)
    return {"deleted": bool(old_image)}


@router.post("/api/farmer/farm-profile/photos", status_code=201)
async def add_farm_gallery_photo(file: UploadFile = File(...), account=Depends(farmer_user)):
    image_ref = await _store_upload(file)
    try:
        photo = marketplace.add_farm_photo(account["id"], image_ref)
    except marketplace.MarketplaceError as error:
        media.delete_image(image_ref)
        _raise_store_error(error)
    return photo


@router.delete("/api/farmer/farm-profile/photos/{photo_id}")
def delete_farm_gallery_photo(photo_id: int, account=Depends(farmer_user)):
    try:
        image_ref = marketplace.remove_farm_photo(account["id"], photo_id)
    except marketplace.MarketplaceError as error:
        _raise_store_error(error)
    media.delete_image(image_ref)
    return {"deleted": True, "photo_id": photo_id}


@router.get("/api/farmer/products")
def farmer_products(account=Depends(farmer_user)):
    return {"products": marketplace.list_products(
        farmer_id=account["id"], include_unavailable=True, sort="newest"
    )}


@router.post("/api/farmer/products", status_code=201)
def create_farmer_product(payload: ProductCreate, account=Depends(farmer_user)):
    try:
        return marketplace.create_product(account["id"], payload.model_dump())
    except marketplace.MarketplaceError as error:
        _raise_store_error(error)


@router.post("/api/farmer/products/{product_id}/image")
async def upload_product_image(product_id: int, file: UploadFile = File(...), account=Depends(farmer_user)):
    image_ref = await _store_upload(file)
    try:
        product, old_image = marketplace.set_product_image(account["id"], product_id, image_ref)
    except marketplace.MarketplaceError as error:
        media.delete_image(image_ref)
        _raise_store_error(error)
    media.delete_image(old_image)
    return product


@router.patch("/api/farmer/products/{product_id}")
def edit_farmer_product(product_id: int, payload: ProductUpdate, account=Depends(farmer_user)):
    changes = payload.model_dump(exclude_unset=True)
    required = {"name", "crop", "category", "price_per_kg", "quantity_kg", "location"}
    if any(key in changes and changes[key] is None for key in required):
        raise HTTPException(status_code=422, detail="Required product fields cannot be null.")
    try:
        return marketplace.update_product(account["id"], product_id, changes)
    except marketplace.MarketplaceError as error:
        _raise_store_error(error)


@router.delete("/api/farmer/products/{product_id}")
def remove_farmer_product(product_id: int, account=Depends(farmer_user)):
    try:
        product = marketplace.get_product(product_id, public_only=False)
        if product["farmer_id"] != account["id"]:
            raise marketplace.MarketplaceError(404, "Product not found.")
        result = marketplace.delete_product(account["id"], product_id)
        media.delete_image(product["image_url"])
        return result
    except marketplace.MarketplaceError as error:
        _raise_store_error(error)


@router.get("/api/farmer/summary")
def farmer_dashboard_summary(account=Depends(farmer_user)):
    return marketplace.farmer_summary(account["id"])


@router.get("/api/farmer/orders")
def farmer_order_list(account=Depends(farmer_user)):
    return {"orders": marketplace.farmer_orders(account["id"])}


@router.patch("/api/farmer/orders/{farmer_order_id}/status")
def change_farmer_order_status(
    farmer_order_id: int,
    payload: OrderStatusUpdate,
    account=Depends(farmer_user),
):
    try:
        return marketplace.update_farmer_order(
            account["id"], farmer_order_id, payload.status
        )
    except marketplace.MarketplaceError as error:
        _raise_store_error(error)


@router.get("/api/cart")
def read_cart(account=Depends(buyer_user)):
    return marketplace.get_cart(account["id"])


@router.post("/api/cart/items")
def add_cart_item(payload: CartItemRequest, account=Depends(buyer_user)):
    try:
        return marketplace.add_cart_item(
            account["id"], payload.product_id, payload.quantity_kg
        )
    except marketplace.MarketplaceError as error:
        _raise_store_error(error)


@router.put("/api/cart/items/{product_id}")
def change_cart_quantity(product_id: int, payload: CartQuantityRequest, account=Depends(buyer_user)):
    try:
        return marketplace.update_cart_item(
            account["id"], product_id, payload.quantity_kg
        )
    except marketplace.MarketplaceError as error:
        _raise_store_error(error)


@router.delete("/api/cart/items/{product_id}")
def delete_cart_item(product_id: int, account=Depends(buyer_user)):
    return marketplace.remove_cart_item(account["id"], product_id)


@router.post("/api/orders", status_code=201)
def checkout(payload: CheckoutRequest, account=Depends(buyer_user)):
    try:
        order = marketplace.create_order(
            account["id"], payload.delivery_address, payload.payment_method
        )
        marketplace.update_profile(
            account["id"], "buyer", {"delivery_address": payload.delivery_address}
        )
        return order
    except marketplace.MarketplaceError as error:
        _raise_store_error(error)


@router.get("/api/orders")
def list_buyer_orders(account=Depends(buyer_user)):
    return {"orders": marketplace.buyer_orders(account["id"])}


@router.get("/api/orders/{order_code}")
def read_buyer_order(order_code: str, account=Depends(buyer_user)):
    try:
        return marketplace.buyer_order(account["id"], order_code)
    except marketplace.MarketplaceError as error:
        _raise_store_error(error)
