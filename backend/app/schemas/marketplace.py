from typing import Optional
from pydantic import BaseModel, Field, field_validator


class ProductCreate(BaseModel):
    category_id: int
    title: str = Field(min_length=2, max_length=200)
    description: str = Field(min_length=5, max_length=2000)
    price: float = Field(gt=0)
    condition: str = Field(default="GOOD", min_length=2, max_length=40)
    address: str = Field(min_length=5, max_length=300)
    latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    longitude: Optional[float] = Field(default=None, ge=-180, le=180)
    image_urls: list[str] = Field(min_length=1)

    @field_validator("title", "description", "address", "condition")
    @classmethod
    def _strip_required(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Trường này không được để trống")
        return cleaned

    @field_validator("image_urls")
    @classmethod
    def _validate_images(cls, v: list[str]) -> list[str]:
        cleaned = [u.strip() for u in v if u and u.strip()]
        if not cleaned:
            raise ValueError("Cần ít nhất 1 ảnh minh họa cho sản phẩm")
        return cleaned


class ProductUpdate(BaseModel):
    category_id: Optional[int] = None
    title: Optional[str] = Field(default=None, min_length=2, max_length=200)
    description: Optional[str] = None
    price: Optional[float] = Field(default=None, ge=0)
    condition: Optional[str] = Field(default=None, max_length=40)
    address: Optional[str] = Field(default=None, max_length=300)
    image_urls: Optional[list[str]] = None


class ProductStatusUpdate(BaseModel):
    status: str = Field(pattern="^(AVAILABLE|RESERVED|SOLD|HIDDEN|REJECTED)$")
    reason: Optional[str] = Field(default=None, max_length=500)
