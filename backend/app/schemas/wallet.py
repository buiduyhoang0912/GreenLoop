from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field


class WalletOut(BaseModel):
    id: int
    user_id: int
    balance: int
    updated_at: datetime

    model_config = {"from_attributes": True}


class CoinTransactionOut(BaseModel):
    id: int
    wallet_id: int
    transaction_type: str
    amount: int
    balance_before: int
    balance_after: int
    reference_type: Optional[str] = None
    reference_id: Optional[int] = None
    idempotency_key: str
    description: Optional[str] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class RewardCreate(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    description: Optional[str] = None
    image_url: Optional[str] = None
    coin_cost: int = Field(gt=0)
    quantity_available: int = Field(ge=0)
    status: str = Field(default="ACTIVE", pattern="^(ACTIVE|INACTIVE)$")
    valid_from: Optional[datetime] = None
    valid_until: Optional[datetime] = None


class RewardUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=200)
    description: Optional[str] = None
    image_url: Optional[str] = None
    coin_cost: Optional[int] = Field(default=None, gt=0)
    quantity_available: Optional[int] = Field(default=None, ge=0)
    status: Optional[str] = Field(default=None, pattern="^(ACTIVE|INACTIVE)$")
    valid_from: Optional[datetime] = None
    valid_until: Optional[datetime] = None


class RewardOut(BaseModel):
    id: int
    name: str
    description: Optional[str] = None
    image_url: Optional[str] = None
    coin_cost: int
    quantity_available: int
    status: str
    valid_from: Optional[datetime] = None
    valid_until: Optional[datetime] = None

    model_config = {"from_attributes": True}


class RewardRedemptionOut(BaseModel):
    id: int
    user_id: int
    reward_id: int
    reward_name: str
    coin_cost: int
    voucher_code: str
    status: str
    redeemed_at: datetime
    expires_at: Optional[datetime] = None
