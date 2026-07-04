from pydantic import BaseModel, EmailStr, Field
from typing import Optional
from datetime import datetime


# ==================== AUTHENTICATION MODELS ====================

class RegisterRequest(BaseModel):
    """User registration request"""
    email: EmailStr
    password: str = Field(..., min_length=8, description="Password must be at least 8 characters")
    full_name: str = Field(..., min_length=2)
    role: str = Field(default="candidate", pattern="^(candidate|admin|recruiter|mentor|manager)$")
    
    class Config:
        example = {
            "email": "user@example.com",
            "password": "securepassword123",
            "full_name": "John Doe",
            "role": "candidate"
        }


class LoginRequest(BaseModel):
    """User login request"""
    email: EmailStr
    password: str
    
    class Config:
        example = {
            "email": "user@example.com",
            "password": "securepassword123"
        }


class TokenResponse(BaseModel):
    """JWT token response"""
    access_token: str
    token_type: str = "bearer"
    user_id: str
    email: str
    full_name: str
    role: str


class UserResponse(BaseModel):
    """User profile response"""
    user_id: str = Field(alias="_id")
    email: str
    full_name: str
    role: str
    is_active: bool
    is_verified: bool
    created_at: datetime
    updated_at: datetime
    last_login: Optional[datetime] = None
    
    class Config:
        populate_by_name = True


class ChangePasswordRequest(BaseModel):
    """Change password request"""
    current_password: str
    new_password: str = Field(..., min_length=8)
    
    class Config:
        example = {
            "current_password": "oldpassword123",
            "new_password": "newpassword123"
        }
