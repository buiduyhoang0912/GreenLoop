from typing import Literal, Optional
from pydantic import BaseModel, Field


class UserStatusUpdate(BaseModel):
    status: str = Field(pattern="^(active|locked|pending)$")
    reason: Optional[str] = Field(default=None, max_length=500)


class UserRolesUpdate(BaseModel):
    roles: list[Literal["USER", "COLLECTOR", "ADMIN", "SUPER_ADMIN", "SYSTEM_ADMIN", "WASTE_MANAGER", "MODERATOR"]] = Field(
        min_length=1
    )


class VerifyActionRequest(BaseModel):
    verification_status: str = Field(pattern="^(VERIFIED|REJECTED)$")
    reason: Optional[str] = Field(default=None, max_length=500)


class PointStatusUpdate(BaseModel):
    status: Literal["ACTIVE", "INACTIVE"]


class AdminCreatePointRequest(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    contact_name: Optional[str] = Field(default=None, max_length=150)
    address: str = Field(min_length=5, max_length=300)
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    phone: Optional[str] = Field(default=None, max_length=20)
    facebook_url: Optional[str] = Field(default=None, max_length=300)
    description: Optional[str] = None
    service_radius_km: float = Field(default=15.0, gt=0)


class WasteMaterialCreate(BaseModel):
    category_id: int
    material_code: str = Field(min_length=2, max_length=50)
    material_name: str = Field(min_length=2, max_length=150)
    description: Optional[str] = None
    recyclable_status: Literal["RECYCLABLE", "HAZARDOUS", "NON_RECYCLABLE", "CHECK_LOCAL"] = "RECYCLABLE"
    safety_level: Literal["SAFE", "CAUTION", "HAZARDOUS"] = "SAFE"


class WasteMaterialUpdate(BaseModel):
    category_id: Optional[int] = None
    material_name: Optional[str] = Field(default=None, min_length=2, max_length=150)
    description: Optional[str] = None
    recyclable_status: Optional[Literal["RECYCLABLE", "HAZARDOUS", "NON_RECYCLABLE", "CHECK_LOCAL"]] = None
    safety_level: Optional[Literal["SAFE", "CAUTION", "HAZARDOUS"]] = None
    status: Optional[Literal["ACTIVE", "INACTIVE"]] = None


class SortingGuideCreate(BaseModel):
    material_id: int
    preparation_steps: list[str] = Field(min_length=1)
    cleaning_instructions: Optional[str] = None
    packaging_instructions: Optional[str] = None
    safety_warnings: list[str] = []
    disposal_method: Optional[str] = None


class AIScanCorrectionRequest(BaseModel):
    material_code: str = Field(min_length=2, max_length=50)
    admin_note: Optional[str] = Field(default=None, max_length=500)


class AdminCoinAdjustRequest(BaseModel):
    user_id: int
    amount: int = Field(ne=0)
    reason: str = Field(min_length=3, max_length=300)


class AdminBroadcastNotificationRequest(BaseModel):
    target_group: Literal["ALL", "USER", "COLLECTOR"] = "ALL"
    title: str = Field(min_length=2, max_length=200)
    content: str = Field(min_length=3, max_length=1000)


class AdminCollectionRequestStatusUpdate(BaseModel):
    status: Literal["PENDING", "CONFIRMED", "IN_TRANSIT", "COMPLETED", "CANCELLED"]
    note: Optional[str] = Field(default=None, max_length=500)


class AdminSettingsUpdate(BaseModel):
    site_name: Optional[str] = Field(default=None, min_length=2, max_length=100)
    ai_high_threshold: Optional[int] = Field(default=None, ge=70, le=100)
    ai_medium_threshold: Optional[int] = Field(default=None, ge=40, le=89)
    maintenance_mode: Optional[bool] = None
    allow_public_registration: Optional[bool] = None
    default_reward_bonus: Optional[int] = Field(default=None, ge=0, le=500)


class ReportStatusUpdate(BaseModel):
    status: str = Field(pattern="^(OPEN|REVIEWED|DISMISSED)$")
