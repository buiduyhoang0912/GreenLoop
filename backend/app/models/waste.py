from datetime import datetime
from typing import Optional
from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, FKInt, PKInt, utcnow


class WasteCategory(Base):
    __tablename__ = "waste_categories"

    id: Mapped[int] = mapped_column(PKInt, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    icon_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(20), default="ACTIVE", nullable=False)

    materials: Mapped[list["WasteMaterial"]] = relationship(back_populates="category")


class WasteMaterial(Base):
    __tablename__ = "waste_materials"

    id: Mapped[int] = mapped_column(PKInt, primary_key=True, autoincrement=True)
    category_id: Mapped[int] = mapped_column(
        FKInt, ForeignKey("waste_categories.id", ondelete="RESTRICT"), nullable=False
    )
    material_code: Mapped[str] = mapped_column(String(50), unique=True, index=True, nullable=False)
    material_name: Mapped[str] = mapped_column(String(150), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    recyclable_status: Mapped[str] = mapped_column(
        String(32), default="RECYCLABLE", nullable=False
    )  # RECYCLABLE, HAZARDOUS, NON_RECYCLABLE, CHECK_LOCAL
    safety_level: Mapped[str] = mapped_column(
        String(32), default="SAFE", nullable=False
    )  # SAFE, CAUTION, HAZARDOUS
    status: Mapped[str] = mapped_column(String(20), default="ACTIVE", nullable=False)

    category: Mapped["WasteCategory"] = relationship(back_populates="materials")
    sorting_guides: Mapped[list["SortingGuide"]] = relationship(
        back_populates="material", cascade="all, delete-orphan"
    )


class SortingGuide(Base):
    __tablename__ = "sorting_guides"

    id: Mapped[int] = mapped_column(PKInt, primary_key=True, autoincrement=True)
    material_id: Mapped[int] = mapped_column(
        FKInt, ForeignKey("waste_materials.id", ondelete="CASCADE"), nullable=False
    )
    preparation_steps: Mapped[str] = mapped_column(Text, nullable=False)  # JSON list or text
    cleaning_instructions: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    packaging_instructions: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    safety_warnings: Mapped[Optional[str]] = mapped_column(Text, nullable=True)  # JSON list or text
    disposal_method: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    material: Mapped["WasteMaterial"] = relationship(back_populates="sorting_guides")


class AIScan(Base):
    __tablename__ = "ai_scans"

    id: Mapped[int] = mapped_column(PKInt, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(FKInt, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    image_url: Mapped[str] = mapped_column(Text, nullable=False)
    model_version: Mapped[str] = mapped_column(String(64), default="greenloop-v1", nullable=False)
    scan_status: Mapped[str] = mapped_column(
        String(32), default="PENDING", nullable=False
    )  # PENDING, PROCESSING, COMPLETED, NEEDS_CONFIRMATION, FAILED
    processing_time_ms: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    llm_guidance_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    feedback_note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    results: Mapped[list["ScanResult"]] = relationship(
        back_populates="scan", cascade="all, delete-orphan"
    )


class ScanResult(Base):
    __tablename__ = "scan_results"

    id: Mapped[int] = mapped_column(PKInt, primary_key=True, autoincrement=True)
    scan_id: Mapped[int] = mapped_column(FKInt, ForeignKey("ai_scans.id", ondelete="CASCADE"), nullable=False)
    material_id: Mapped[Optional[int]] = mapped_column(
        FKInt, ForeignKey("waste_materials.id", ondelete="SET NULL"), nullable=True
    )
    detected_label: Mapped[str] = mapped_column(String(100), nullable=False)
    confidence_score: Mapped[float] = mapped_column(Float, nullable=False)
    bounding_box_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    user_confirmed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_hazardous: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    scan: Mapped["AIScan"] = relationship(back_populates="results")
    material: Mapped[Optional["WasteMaterial"]] = relationship()
