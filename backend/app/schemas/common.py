from typing import Any, Generic, Optional, TypeVar
from pydantic import BaseModel

T = TypeVar("T")


class PaginationMeta(BaseModel):
    page: int
    page_size: int
    total: int
    total_pages: int


class ApiResponse(BaseModel, Generic[T]):
    success: bool = True
    message: str = "Request successful"
    data: Optional[T] = None
    meta: Optional[PaginationMeta | dict[str, Any]] = None


def ok(
    data: Any = None,
    message: str = "Request successful",
    meta: Optional[PaginationMeta | dict[str, Any]] = None,
) -> dict[str, Any]:
    return {
        "success": True,
        "message": message,
        "data": data,
        "meta": meta.model_dump() if isinstance(meta, BaseModel) else meta,
    }
