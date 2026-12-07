from app.models.base import Base
from app.models.auth import CollectorProfile, PasswordResetOTP, Role, User, UserRole
from app.models.waste import AIScan, ScanResult, SortingGuide, WasteCategory, WasteMaterial
from app.models.collection import (
    CollectionMaterial,
    CollectionPoint,
    CollectionRequest,
    CollectionRequestItem,
    RecyclingItem,
    RecyclingTransaction,
)
from app.models.wallet import CoinTransaction, Reward, RewardRedemption, Wallet
from app.models.marketplace import Product, ProductCategory, ProductImage
from app.models.community import Comment, CommentReaction, Post, PostImage, PostLike
from app.models.chat import Conversation, ConversationMember, Message, Notification
from app.models.admin import AuditLog, Report, SystemSetting

__all__ = [
    "Base",
    "User",
    "Role",
    "UserRole",
    "CollectorProfile",
    "PasswordResetOTP",
    "WasteCategory",
    "WasteMaterial",
    "SortingGuide",
    "AIScan",
    "ScanResult",
    "CollectionPoint",
    "CollectionMaterial",
    "CollectionRequest",
    "CollectionRequestItem",
    "RecyclingTransaction",
    "RecyclingItem",
    "Wallet",
    "CoinTransaction",
    "Reward",
    "RewardRedemption",
    "ProductCategory",
    "Product",
    "ProductImage",
    "Post",
    "PostImage",
    "Comment",
    "CommentReaction",
    "PostLike",
    "Conversation",
    "ConversationMember",
    "Message",
    "Notification",
    "Report",
    "AuditLog",
    "SystemSetting",
]
