from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field


class CollectionMaterialInput(BaseModel):
    material_id: int
    accepts_material: bool = True
    indicative_price: float = Field(default=0.0, ge=0)
    reward_rate: int = Field(default=10, ge=1)
    min_weight: float = Field(default=0.1, ge=0.05)
    max_weight: float = Field(default=500.0, gt=0)


class CollectionMaterialOut(BaseModel):
    id: int
    material_id: int
    material_code: str
    material_name: str
    accepts_material: bool
    indicative_price: float
    reward_rate: int
    min_weight: float
    max_weight: float


class CollectionPointCreate(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    contact_name: Optional[str] = Field(default=None, max_length=150)
    address: str = Field(min_length=5, max_length=300)
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    phone: Optional[str] = Field(default=None, max_length=20)
    facebook_url: Optional[str] = Field(default=None, max_length=300)
    description: Optional[str] = None
    opening_hours: Optional[dict[str, str]] = None
    service_radius_km: float = Field(default=15.0, ge=1, le=200)
    materials: list[CollectionMaterialInput] = []


class CollectionPointUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=200)
    contact_name: Optional[str] = Field(default=None, max_length=150)
    address: Optional[str] = Field(default=None, min_length=5, max_length=300)
    latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    longitude: Optional[float] = Field(default=None, ge=-180, le=180)
    phone: Optional[str] = Field(default=None, max_length=20)
    facebook_url: Optional[str] = Field(default=None, max_length=300)
    description: Optional[str] = None
    opening_hours: Optional[dict[str, str]] = None
    service_radius_km: Optional[float] = Field(default=None, ge=1, le=200)
    status: Optional[str] = Field(default=None, pattern="^(ACTIVE|INACTIVE)$")
    materials: Optional[list[CollectionMaterialInput]] = None


class CollectionPointOut(BaseModel):
    id: int
    collector_user_id: int
    name: str
    contact_name: Optional[str] = None
    address: str
    latitude: float
    longitude: float
    phone: Optional[str] = None
    facebook_url: Optional[str] = None
    description: Optional[str] = None
    opening_hours: Optional[dict[str, str]] = None
    service_radius_km: float
    status: str
    verification_status: str
    distance_km: Optional[float] = None
    materials: list[CollectionMaterialOut] = []


class CollectionRequestItemInput(BaseModel):
    material_id: int
    estimated_weight: float = Field(gt=0, le=1000)
    note: Optional[str] = None


class CollectionRequestCreate(BaseModel):
    collection_point_id: int
    delivery_method: str = Field(pattern="^(DROP_OFF|PICKUP)$")
    pickup_address: Optional[str] = Field(default=None, max_length=300)
    pickup_latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    pickup_longitude: Optional[float] = Field(default=None, ge=-180, le=180)
    scheduled_at: Optional[datetime] = None
    image_url: Optional[str] = None
    estimated_note: Optional[str] = None
    items: list[CollectionRequestItemInput] = Field(min_length=1)


class ConfirmWeightItemInput(BaseModel):
    material_id: int
    actual_weight: float = Field(gt=0, le=5000)


class ConfirmWeightRequest(BaseModel):
    items: list[ConfirmWeightItemInput] = Field(min_length=1)
