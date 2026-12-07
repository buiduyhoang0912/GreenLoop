from typing import Optional
from pydantic import BaseModel, Field


class ConversationCreate(BaseModel):
    recipient_id: int
    type: str = Field(default="DIRECT", pattern="^(DIRECT|MARKETPLACE)$")
    related_product_id: Optional[int] = None


class MessageCreate(BaseModel):
    content: str = Field(min_length=1, max_length=3000)
    message_type: str = Field(default="TEXT", pattern="^(TEXT|IMAGE|SYSTEM)$")
