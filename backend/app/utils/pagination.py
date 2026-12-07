import math
from app.schemas.common import PaginationMeta


def build_pagination_meta(page: int, page_size: int, total: int) -> PaginationMeta:
    total_pages = max(1, math.ceil(total / page_size)) if page_size > 0 else 1
    return PaginationMeta(page=page, page_size=page_size, total=total, total_pages=total_pages)
