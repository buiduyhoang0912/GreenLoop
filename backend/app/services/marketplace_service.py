import json
from typing import Any, Optional
import unicodedata
from fastapi import status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.exceptions import AppException
from app.models.admin import AuditLog
from app.models.auth import User
from app.models.chat import Notification
from app.models.marketplace import Product, ProductCategory, ProductImage
from app.schemas.marketplace import ProductCreate, ProductStatusUpdate, ProductUpdate


def serialize_product(p: Product) -> dict[str, Any]:
    return {
        "id": p.id,
        "seller_id": p.seller_id,
        "seller_name": p.seller.full_name if p.seller else "",
        "category_id": p.category_id,
        "category_name": p.category.name if p.category else "",
        "title": p.title,
        "description": p.description,
        "price": p.price,
        "condition": p.condition,
        "address": p.address,
        "latitude": p.latitude,
        "longitude": p.longitude,
        "status": p.status,
        "created_at": p.created_at,
        "images": [{"id": img.id, "image_url": img.image_url, "display_order": img.display_order} for img in p.images],
    }


def list_categories(db: Session) -> list[dict[str, Any]]:
    cats = db.execute(select(ProductCategory)).scalars().all()
    return [{"id": c.id, "name": c.name, "description": c.description} for c in cats]


def _fold_vi(text: str | None) -> str:
    if not text:
        return ""
    decomposed = unicodedata.normalize("NFD", text.lower().replace("đ", "d").replace("Đ", "d"))
    return "".join(ch for ch in decomposed if unicodedata.category(ch) != "Mn")


def list_products(
    db: Session,
    q: Optional[str] = None,
    category_id: Optional[int] = None,
    min_price: Optional[float] = None,
    max_price: Optional[float] = None,
    include_all_statuses: bool = False,
) -> list[dict[str, Any]]:
    stmt = select(Product).options(
        selectinload(Product.seller),
        selectinload(Product.category),
        selectinload(Product.images),
    )
    if not include_all_statuses:
        stmt = stmt.where(Product.status.in_(["AVAILABLE", "RESERVED", "SOLD"]))
    if category_id:
        stmt = stmt.where(Product.category_id == category_id)
    if min_price is not None:
        stmt = stmt.where(Product.price >= min_price)
    if max_price is not None:
        stmt = stmt.where(Product.price <= max_price)

    products = db.execute(stmt.order_by(Product.created_at.desc())).scalars().all()
    if q and q.strip():
        raw_q = q.strip().lower()
        folded_q = _fold_vi(raw_q)
        products = [
            p
            for p in products
            if raw_q in (p.title or "").lower()
            or raw_q in (p.description or "").lower()
            or raw_q in (p.address or "").lower()
            or folded_q in _fold_vi(p.title)
            or folded_q in _fold_vi(p.description)
            or folded_q in _fold_vi(p.address)
        ]
    return [serialize_product(p) for p in products]


def get_product(db: Session, product_id: int) -> dict[str, Any]:
    p = db.execute(
        select(Product)
        .options(
            selectinload(Product.seller),
            selectinload(Product.category),
            selectinload(Product.images),
        )
        .where(Product.id == product_id)
    ).scalar_one_or_none()
    if not p:
        raise AppException("Product not found", status_code=status.HTTP_404_NOT_FOUND)
    return serialize_product(p)


def create_product(db: Session, user: User, payload: ProductCreate) -> dict[str, Any]:
    cat = db.execute(select(ProductCategory).where(ProductCategory.id == payload.category_id)).scalar_one_or_none()
    if not cat:
        raise AppException("Invalid product category", status_code=status.HTTP_400_BAD_REQUEST)
    cleaned_images = [u.strip() for u in payload.image_urls if u and u.strip()]
    if not cleaned_images:
        raise AppException("Vui lòng đính kèm ít nhất 1 ảnh sản phẩm", status_code=status.HTTP_400_BAD_REQUEST)
    p = Product(
        seller_id=user.id,
        category_id=payload.category_id,
        title=payload.title.strip(),
        description=payload.description.strip(),
        price=payload.price,
        condition=payload.condition.strip(),
        address=payload.address.strip(),
        latitude=payload.latitude,
        longitude=payload.longitude,
        status="AVAILABLE",
    )
    db.add(p)
    db.flush()
    for idx, url in enumerate(cleaned_images):
        db.add(ProductImage(product_id=p.id, image_url=url, display_order=idx))
    db.commit()
    return get_product(db, p.id)


def _assert_product_owner_or_admin(product: Product, user: User) -> None:
    if product.seller_id != user.id and not any(
        r in user.role_names for r in ("ADMIN", "SUPER_ADMIN", "MODERATOR")
    ):
        raise AppException(
            "Only the product owner or Admin can modify this listing",
            status_code=status.HTTP_403_FORBIDDEN,
        )


def update_product(db: Session, product_id: int, user: User, payload: ProductUpdate) -> dict[str, Any]:
    p = db.execute(
        select(Product).options(selectinload(Product.images)).where(Product.id == product_id)
    ).scalar_one_or_none()
    if not p:
        raise AppException("Product not found", status_code=status.HTTP_404_NOT_FOUND)
    _assert_product_owner_or_admin(p, user)

    if payload.category_id is not None:
        p.category_id = payload.category_id
    if payload.title is not None:
        p.title = payload.title.strip()
    if payload.description is not None:
        p.description = payload.description
    if payload.price is not None:
        p.price = payload.price
    if payload.condition is not None:
        p.condition = payload.condition
    if payload.address is not None:
        p.address = payload.address
    if payload.image_urls is not None:
        for old in list(p.images):
            db.delete(old)
        db.flush()
        for idx, url in enumerate(payload.image_urls):
            db.add(ProductImage(product_id=p.id, image_url=url, display_order=idx))
    db.commit()
    return get_product(db, p.id)


def update_product_status(
    db: Session, product_id: int, user: User, payload: ProductStatusUpdate
) -> dict[str, Any]:
    p = db.execute(select(Product).where(Product.id == product_id)).scalar_one_or_none()
    if not p:
        raise AppException("Product not found", status_code=status.HTTP_404_NOT_FOUND)
    _assert_product_owner_or_admin(p, user)
    is_admin = any(r in user.role_names for r in ("ADMIN", "SUPER_ADMIN", "MODERATOR"))
    if payload.status == "REJECTED" and not is_admin:
        raise AppException("Only Admin can reject listings", status_code=status.HTTP_403_FORBIDDEN)

    reason = (payload.reason or "").strip()
    if is_admin and payload.status in ("HIDDEN", "REJECTED") and p.seller_id != user.id and len(reason) < 3:
        raise AppException(
            "Vui lòng nhập lý do ẩn hoặc gỡ bài đăng vi phạm (ít nhất 3 ký tự)",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    old_status = p.status
    p.status = payload.status

    if is_admin and p.seller_id != user.id:
        db.add(
            AuditLog(
                actor_id=user.id,
                action="ADMIN_UPDATE_PRODUCT_STATUS",
                entity_type="PRODUCT",
                entity_id=p.id,
                old_value_json=json.dumps({"status": old_status}, ensure_ascii=False),
                new_value_json=json.dumps({"status": payload.status, "reason": reason or None}, ensure_ascii=False),
            )
        )
        if payload.status in ("HIDDEN", "REJECTED"):
            action_label = "bị ẩn" if payload.status == "HIDDEN" else "bị gỡ do vi phạm"
            db.add(
                Notification(
                    user_id=p.seller_id,
                    type="SYSTEM",
                    title=f"Bài đăng Marketplace đã {action_label}",
                    content=f"Sản phẩm '{p.title}' đã {action_label} bởi quản trị viên. Lý do: {reason}",
                    reference_type="PRODUCT",
                    reference_id=p.id,
                )
            )
        elif payload.status == "AVAILABLE" and old_status in ("HIDDEN", "REJECTED"):
            db.add(
                Notification(
                    user_id=p.seller_id,
                    type="SYSTEM",
                    title="Bài đăng Marketplace đã được khôi phục",
                    content=f"Sản phẩm '{p.title}' đã được quản trị viên mở hiển thị trở lại.",
                    reference_type="PRODUCT",
                    reference_id=p.id,
                )
            )

    db.commit()
    return get_product(db, p.id)


def hide_product(db: Session, product_id: int, user: User) -> dict[str, Any]:
    p = db.execute(select(Product).where(Product.id == product_id)).scalar_one_or_none()
    if not p:
        raise AppException("Product not found", status_code=status.HTTP_404_NOT_FOUND)
    _assert_product_owner_or_admin(p, user)
    p.status = "HIDDEN"
    db.commit()
    return {"id": p.id, "status": p.status}
