from typing import Optional
from pydantic import BaseModel, Field


class PostMediaInput(BaseModel):
    media_url: str
    media_type: str = Field(default="IMAGE", pattern="^(IMAGE|VIDEO)$")


class PostCreate(BaseModel):
    content: str = Field(min_length=1, max_length=5000)
    image_urls: list[str] = []
    media_items: list[PostMediaInput] = []


class PostUpdate(BaseModel):
    content: Optional[str] = Field(default=None, min_length=1, max_length=5000)
    status: Optional[str] = Field(default=None, pattern="^(PUBLISHED|HIDDEN|REJECTED)$")


class ReactionCreate(BaseModel):
    reaction_type: str = Field(default="LIKE", pattern="^(LIKE|LOVE|GREEN|CLAP|WOW)$")


class CommentCreate(BaseModel):
    content: str = Field(min_length=1, max_length=2000)
    parent_id: Optional[int] = None


class ReportCreate(BaseModel):
    target_type: str = Field(pattern="^(POST|PRODUCT|SCAN|USER)$")
    target_id: int
    reason: str = Field(min_length=3, max_length=1000)
