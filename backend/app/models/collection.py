from datetime import datetime
from typing import Optional
from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, FKInt, PKInt, utcnow


class CollectionPoint(Base):
    __tablename__ = "collection_points"

    id: Mapped[int] = mapped_column(PKInt, primary_key=True, autoincrement=True)
    collector_user_id: Mapped[int] = mapped_column(
        FKInt, ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    contact_name: Mapped[Optional[str]] = mapped_column(String(150), nullable=True)
    address: Mapped[str] = mapped_column(String(300), nullable=False)
    latitude: Mapped[float] = mapped_column(Float, nullable=False)
    longitude: Mapped[float] = mapped_column(Float, nullable=False)
    phone: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    facebook_url: Mapped[Optional[str]] = mapped_column(String(300), nullable=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    opening_hours_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    service_radius_km: Mapped[float] = mapped_column(Float, default=15.0, nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="ACTIVE", nullable=False)  # ACTIVE, INACTIVE
    verification_status: Mapped[str] = mapped_column(
        String(20), default="PENDING", nullable=False
    )  # PENDING, VERIFIED, REJECTED

    materials: Mapped[list["CollectionMaterial"]] = relationship(
        back_populates="collection_point", cascade="all, delete-orphan"
    )
    collector_user: Mapped["User"] = relationship()


class CollectionMaterial(Base):
    __tablename__ = "collection_materials"
    __table_args__ = (
        UniqueConstraint("collection_point_id", "material_id", name="uq_collection_point_material"),
    )

    id: Mapped[int] = mapped_column(PKInt, primary_key=True, autoincrement=True)
    collection_point_id: Mapped[int] = mapped_column(
        FKInt, ForeignKey("collection_points.id", ondelete="CASCADE"), nullable=False
    )
    material_id: Mapped[int] = mapped_column(
        FKInt, ForeignKey("waste_materials.id", ondelete="CASCADE"), nullable=False
    )
    accepts_material: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    indicative_price: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    reward_rate: Mapped[int] = mapped_column(Integer, default=10, nullable=False)  # coins per kg
    min_weight: Mapped[float] = mapped_column(Float, default=0.1, nullable=False)
    max_weight: Mapped[float] = mapped_column(Float, default=500.0, nullable=False)

    collection_point: Mapped["CollectionPoint"] = relationship(back_populates="materials")
    material: Mapped["WasteMaterial"] = relationship()


class CollectionRequest(Base):
    __tablename__ = "collection_requests"

    id: Mapped[int] = mapped_column(PKInt, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(FKInt, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    collection_point_id: Mapped[int] = mapped_column(
        FKInt, ForeignKey("collection_points.id", ondelete="CASCADE"), nullable=False
    )
    delivery_method: Mapped[str] = mapped_column(String(20), nullable=False)  # DROP_OFF, PICKUP
    pickup_address: Mapped[Optional[str]] = mapped_column(String(300), nullable=True)
    pickup_latitude: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    pickup_longitude: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    scheduled_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    status: Mapped[str] = mapped_column(String(32), default="PENDING", nullable=False)
    image_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    estimated_note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    user: Mapped["User"] = relationship()
    collection_point: Mapped["CollectionPoint"] = relationship()
    items: Mapped[list["CollectionRequestItem"]] = relationship(
        back_populates="request", cascade="all, delete-orphan"
    )
    transaction: Mapped[Optional["RecyclingTransaction"]] = relationship(
        back_populates="request", uselist=False, cascade="all, delete-orphan"
    )


class CollectionRequestItem(Base):
    __tablename__ = "collection_request_items"

    id: Mapped[int] = mapped_column(PKInt, primary_key=True, autoincrement=True)
    request_id: Mapped[int] = mapped_column(
        FKInt, ForeignKey("collection_requests.id", ondelete="CASCADE"), nullable=False
    )
    material_id: Mapped[int] = mapped_column(
        FKInt, ForeignKey("waste_materials.id", ondelete="RESTRICT"), nullable=False
    )
    estimated_weight: Mapped[float] = mapped_column(Float, nullable=False)
    note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    request: Mapped["CollectionRequest"] = relationship(back_populates="items")
    material: Mapped["WasteMaterial"] = relationship()


class RecyclingTransaction(Base):
    __tablename__ = "recycling_transactions"

    id: Mapped[int] = mapped_column(PKInt, primary_key=True, autoincrement=True)
    request_id: Mapped[int] = mapped_column(
        FKInt, ForeignKey("collection_requests.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    collector_user_id: Mapped[int] = mapped_column(
        FKInt, ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    status: Mapped[str] = mapped_column(String(32), default="WEIGHT_CONFIRMED", nullable=False)
    actual_weight: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    total_coins: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    verified_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    request: Mapped["CollectionRequest"] = relationship(back_populates="transaction")
    items: Mapped[list["RecyclingItem"]] = relationship(
        back_populates="transaction", cascade="all, delete-orphan"
    )


class RecyclingItem(Base):
    __tablename__ = "recycling_items"

    id: Mapped[int] = mapped_column(PKInt, primary_key=True, autoincrement=True)
    transaction_id: Mapped[int] = mapped_column(
        FKInt, ForeignKey("recycling_transactions.id", ondelete="CASCADE"), nullable=False
    )
    material_id: Mapped[int] = mapped_column(
        FKInt, ForeignKey("waste_materials.id", ondelete="RESTRICT"), nullable=False
    )
    actual_weight: Mapped[float] = mapped_column(Float, nullable=False)
    coin_rate: Mapped[int] = mapped_column(Integer, nullable=False)
    earned_coins: Mapped[int] = mapped_column(Integer, nullable=False)

    transaction: Mapped["RecyclingTransaction"] = relationship(back_populates="items")
    material: Mapped["WasteMaterial"] = relationship()
