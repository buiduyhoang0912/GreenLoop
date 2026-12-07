from datetime import datetime
from typing import Literal, Optional
from pydantic import BaseModel, EmailStr, Field


class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=150)
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)
    phone: Optional[str] = Field(default=None, max_length=20)
    role: str = Field(default="USER", pattern="^(USER|COLLECTOR)$")
    organization_name: Optional[str] = Field(default=None, max_length=200)
    business_license: Optional[str] = Field(default=None, max_length=120)
    description: Optional[str] = None


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class RefreshRequest(BaseModel):
    refresh_token: str


class LogoutRequest(BaseModel):
    refresh_token: Optional[str] = None


class ForgotPasswordRequest(BaseModel):
    channel: Literal["EMAIL", "PHONE"] = "EMAIL"
    email: Optional[EmailStr] = None
    phone: Optional[str] = Field(default=None, max_length=25)
    identifier: Optional[str] = Field(default=None, max_length=255)


class ResetPasswordRequest(BaseModel):
    reset_token: Optional[str] = None
    channel: Optional[Literal["EMAIL", "PHONE"]] = None
    identifier: Optional[str] = Field(default=None, max_length=255)
    otp_code: Optional[str] = Field(default=None, min_length=4, max_length=12)
    new_password: str = Field(min_length=6, max_length=128)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=6, max_length=128)


class UserUpdateRequest(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=150)
    phone: Optional[str] = Field(default=None, max_length=20)
    avatar_url: Optional[str] = None


class CollectorProfileOut(BaseModel):
    id: int
    organization_name: str
    business_license: Optional[str] = None
    description: Optional[str] = None
    verification_status: str
    verified_at: Optional[datetime] = None

    model_config = {"from_attributes": True}


class UserOut(BaseModel):
    id: int
    full_name: str
    email: EmailStr
    phone: Optional[str] = None
    avatar_url: Optional[str] = None
    status: str
    roles: list[str]
    collector_profile: Optional[CollectorProfileOut] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class TokenData(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    user: UserOut
