from typing import Optional
from pydantic import BaseModel


class ConditionAssessment(BaseModel):
    quality_label: str = "Cần kiểm tra trực tiếp"
    cleanliness: str = "Cần kiểm tra sạch/bẩn"
    biodegradability: str = "Chưa xác định"
    hazard_level: str = "Thấp trong điều kiện bình thường"
    reusable: bool = False
    notes: str = ""


class LLMGuidance(BaseModel):
    product_name: Optional[str] = None
    product_definition: Optional[str] = None
    legal_group: Optional[str] = None
    sub_group_code: Optional[str] = None
    sub_group_name: Optional[str] = None
    biodegradability: Optional[str] = None
    hazard_level: Optional[str] = None
    condition_assessment: Optional[ConditionAssessment] = None
    material_name: str
    classification: str
    summary: str
    sorting_steps: list[str]
    safety_warnings: list[str]
    preparation_tips: list[str]
    collection_advice: str


class DetectionBox(BaseModel):
    label: str
    confidence: float
    bbox: Optional[list[float]] = None
    product_name: Optional[str] = None
    product_definition: Optional[str] = None
    condition_assessment: Optional[ConditionAssessment] = None
    guidance: Optional[LLMGuidance] = None


class AnalyzeResponse(BaseModel):
    model_version: str
    detections: list[DetectionBox]
    llm_guidance: Optional[LLMGuidance] = None
