from datetime import datetime
from typing import Any, Optional
from pydantic import BaseModel, Field


class WasteCategoryOut(BaseModel):
    id: int
    name: str
    description: Optional[str] = None
    icon_url: Optional[str] = None
    status: str

    model_config = {"from_attributes": True}


class SortingGuideOut(BaseModel):
    id: int
    material_id: int
    preparation_steps: list[str]
    cleaning_instructions: Optional[str] = None
    packaging_instructions: Optional[str] = None
    safety_warnings: list[str]
    disposal_method: Optional[str] = None
    version: int
    is_active: bool


class WasteMaterialOut(BaseModel):
    id: int
    category_id: int
    material_code: str
    material_name: str
    description: Optional[str] = None
    recyclable_status: str
    safety_level: str
    status: str

    model_config = {"from_attributes": True}


class ScanResultOut(BaseModel):
    id: int
    material_id: Optional[int] = None
    material_code: Optional[str] = None
    material_name: Optional[str] = None
    detected_label: str
    confidence_score: float
    bounding_box: Optional[dict[str, Any] | list[float]] = None
    user_confirmed: bool
    is_hazardous: bool
    sorting_guide: Optional[SortingGuideOut] = None


class AIScanOut(BaseModel):
    id: int
    user_id: int
    image_url: str
    model_version: str
    scan_status: str
    processing_time_ms: int
    llm_guidance: Optional[dict[str, Any]] = None
    feedback_note: Optional[str] = None
    created_at: datetime
    results: list[ScanResultOut]


class ScanConfirmRequest(BaseModel):
    result_id: Optional[int] = None
    material_code: str = Field(min_length=1, max_length=50)


class ScanFeedbackRequest(BaseModel):
    note: str = Field(min_length=3, max_length=1000)
    expected_material_code: Optional[str] = None
