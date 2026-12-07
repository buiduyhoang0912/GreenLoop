from typing import Optional
from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.dependencies.auth import get_current_user
from app.models.auth import User
from app.schemas.common import ok
from app.schemas.marketplace import ProductCreate, ProductStatusUpdate, ProductUpdate
from app.services import marketplace_service

router = APIRouter(tags=["Marketplace"])


@router.get("/product-categories")
def get_product_categories(db: Session = Depends(get_db)):
    return ok(marketplace_service.list_categories(db))


@router.get("/products")
def list_products(
    q: Optional[str] = Query(default=None),
    category_id: Optional[int] = Query(default=None),
    min_price: Optional[float] = Query(default=None, ge=0),
    max_price: Optional[float] = Query(default=None, ge=0),
    db: Session = Depends(get_db),
):
    return ok(marketplace_service.list_products(db, q=q, category_id=category_id, min_price=min_price, max_price=max_price))


@router.get("/products/{product_id}")
def get_product(product_id: int, db: Session = Depends(get_db)):
    return ok(marketplace_service.get_product(db, product_id))


@router.post("/products", status_code=status.HTTP_201_CREATED)
def create_product(
    payload: ProductCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return ok(marketplace_service.create_product(db, current_user, payload), "Product listed")


@router.patch("/products/{product_id}")
def update_product(
    product_id: int,
    payload: ProductUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return ok(marketplace_service.update_product(db, product_id, current_user, payload), "Product updated")


@router.patch("/products/{product_id}/status")
def update_product_status(
    product_id: int,
    payload: ProductStatusUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return ok(marketplace_service.update_product_status(db, product_id, current_user, payload), "Product status updated")


@router.delete("/products/{product_id}")
def delete_product(
    product_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return ok(marketplace_service.hide_product(db, product_id, current_user), "Product hidden")
