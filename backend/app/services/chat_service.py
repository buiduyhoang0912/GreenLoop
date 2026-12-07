from collections import defaultdict
from datetime import datetime, timezone
from typing import Any
from fastapi import WebSocket, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.exceptions import AppException
from app.models.auth import User
from app.models.chat import Conversation, ConversationMember, Message, Notification
from app.schemas.chat import ConversationCreate, MessageCreate


class ConnectionManager:
    """In-memory WebSocket connection registry keyed by conversation_id."""

    def __init__(self) -> None:
        self._rooms: dict[int, list[WebSocket]] = defaultdict(list)

    async def connect(self, conversation_id: int, websocket: WebSocket) -> None:
        await websocket.accept()
        self._rooms[conversation_id].append(websocket)

    def disconnect(self, conversation_id: int, websocket: WebSocket) -> None:
        if websocket in self._rooms.get(conversation_id, []):
            self._rooms[conversation_id].remove(websocket)

    async def broadcast(self, conversation_id: int, payload: dict[str, Any]) -> None:
        dead: list[WebSocket] = []
        for ws in list(self._rooms.get(conversation_id, [])):
            try:
                await ws.send_json(payload)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(conversation_id, ws)


ws_manager = ConnectionManager()


def is_conversation_member(db: Session, conversation_id: int, user_id: int) -> bool:
    member = db.execute(
        select(ConversationMember).where(
            ConversationMember.conversation_id == conversation_id,
            ConversationMember.user_id == user_id,
        )
    ).scalar_one_or_none()
    return member is not None


def _assert_member(db: Session, conversation_id: int, user_id: int) -> Conversation:
    conv = db.execute(
        select(Conversation)
        .options(
            selectinload(Conversation.members).selectinload(ConversationMember.user),
            selectinload(Conversation.related_product),
        )
        .where(Conversation.id == conversation_id)
    ).scalar_one_or_none()
    if not conv:
        raise AppException("Conversation not found", status_code=status.HTTP_404_NOT_FOUND)
    if not any(m.user_id == user_id for m in conv.members):
        raise AppException("You are not a member of this conversation", status_code=status.HTTP_403_FORBIDDEN)
    return conv


def serialize_conversation(conv: Conversation) -> dict[str, Any]:
    last_msg = conv.messages[-1] if conv.messages else None
    return {
        "id": conv.id,
        "type": conv.type,
        "related_product_id": conv.related_product_id,
        "related_product_title": conv.related_product.title if conv.related_product else None,
        "created_at": conv.created_at,
        "members": [
            {
                "user_id": m.user_id,
                "full_name": m.user.full_name if m.user else "",
                "last_read_at": m.last_read_at,
            }
            for m in conv.members
        ],
        "last_message": {
            "id": last_msg.id,
            "sender_id": last_msg.sender_id,
            "content": last_msg.content,
            "created_at": last_msg.created_at,
        }
        if last_msg
        else None,
    }


def create_or_get_conversation(db: Session, user: User, payload: ConversationCreate) -> dict[str, Any]:
    if payload.recipient_id == user.id:
        raise AppException("Cannot start a conversation with yourself", status_code=status.HTTP_400_BAD_REQUEST)
    recipient = db.execute(select(User).where(User.id == payload.recipient_id)).scalar_one_or_none()
    if not recipient:
        raise AppException("Recipient not found", status_code=status.HTTP_404_NOT_FOUND)

    # Check if an existing conversation between the two users (for the same product if specified) already exists
    my_convs = db.execute(
        select(Conversation)
        .join(ConversationMember)
        .options(
            selectinload(Conversation.members).selectinload(ConversationMember.user),
            selectinload(Conversation.related_product),
            selectinload(Conversation.messages),
        )
        .where(ConversationMember.user_id == user.id)
    ).scalars().all()

    for conv in my_convs:
        member_ids = {m.user_id for m in conv.members}
        if member_ids == {user.id, payload.recipient_id} and conv.related_product_id == payload.related_product_id:
            return serialize_conversation(conv)

    conv = Conversation(type=payload.type, related_product_id=payload.related_product_id)
    db.add(conv)
    db.flush()
    db.add(ConversationMember(conversation_id=conv.id, user_id=user.id))
    db.add(ConversationMember(conversation_id=conv.id, user_id=payload.recipient_id))
    db.commit()

    loaded = db.execute(
        select(Conversation)
        .options(
            selectinload(Conversation.members).selectinload(ConversationMember.user),
            selectinload(Conversation.related_product),
            selectinload(Conversation.messages),
        )
        .where(Conversation.id == conv.id)
    ).scalar_one()
    return serialize_conversation(loaded)


def list_conversations(db: Session, user: User) -> list[dict[str, Any]]:
    convs = db.execute(
        select(Conversation)
        .join(ConversationMember)
        .options(
            selectinload(Conversation.members).selectinload(ConversationMember.user),
            selectinload(Conversation.related_product),
            selectinload(Conversation.messages),
        )
        .where(ConversationMember.user_id == user.id)
        .order_by(Conversation.created_at.desc())
    ).scalars().all()
    return [serialize_conversation(c) for c in convs]


def list_messages(db: Session, conversation_id: int, user: User) -> list[dict[str, Any]]:
    _assert_member(db, conversation_id, user.id)
    msgs = db.execute(
        select(Message)
        .options(selectinload(Message.sender))
        .where(Message.conversation_id == conversation_id)
        .order_by(Message.created_at.asc())
    ).scalars().all()
    return [
        {
            "id": m.id,
            "conversation_id": m.conversation_id,
            "sender_id": m.sender_id,
            "sender_name": m.sender.full_name if m.sender else "",
            "content": m.content,
            "message_type": m.message_type,
            "created_at": m.created_at,
        }
        for m in msgs
    ]


async def send_message(
    db: Session, conversation_id: int, user: User, payload: MessageCreate
) -> dict[str, Any]:
    conv = _assert_member(db, conversation_id, user.id)
    msg = Message(
        conversation_id=conversation_id,
        sender_id=user.id,
        content=payload.content.strip(),
        message_type=payload.message_type,
    )
    db.add(msg)
    for member in conv.members:
        if member.user_id != user.id:
            db.add(
                Notification(
                    user_id=member.user_id,
                    type="CHAT",
                    title=f"Tin nhắn mới từ {user.full_name}",
                    content=payload.content[:120],
                    reference_type="CONVERSATION",
                    reference_id=conversation_id,
                )
            )
    db.commit()
    db.refresh(msg)

    msg_data = {
        "id": msg.id,
        "conversation_id": msg.conversation_id,
        "sender_id": msg.sender_id,
        "sender_name": user.full_name,
        "content": msg.content,
        "message_type": msg.message_type,
        "created_at": msg.created_at.isoformat(),
    }
    await ws_manager.broadcast(conversation_id, {"event": "new_message", "data": msg_data})
    return msg_data


def mark_conversation_read(db: Session, conversation_id: int, user: User) -> dict[str, Any]:
    _assert_member(db, conversation_id, user.id)
    member = db.execute(
        select(ConversationMember).where(
            ConversationMember.conversation_id == conversation_id,
            ConversationMember.user_id == user.id,
        )
    ).scalar_one()
    member.last_read_at = datetime.now(timezone.utc)
    db.commit()
    return {"conversation_id": conversation_id, "last_read_at": member.last_read_at}


def list_notifications(db: Session, user: User) -> list[dict[str, Any]]:
    notifs = db.execute(
        select(Notification)
        .where(Notification.user_id == user.id)
        .order_by(Notification.created_at.desc())
    ).scalars().all()
    return [
        {
            "id": n.id,
            "type": n.type,
            "title": n.title,
            "content": n.content,
            "reference_type": n.reference_type,
            "reference_id": n.reference_id,
            "is_read": n.is_read,
            "created_at": n.created_at,
        }
        for n in notifs
    ]


def mark_notification_read(db: Session, notification_id: int, user: User) -> dict[str, Any]:
    notif = db.execute(
        select(Notification).where(Notification.id == notification_id, Notification.user_id == user.id)
    ).scalar_one_or_none()
    if not notif:
        raise AppException("Notification not found", status_code=status.HTTP_404_NOT_FOUND)
    notif.is_read = True
    db.commit()
    return {"id": notif.id, "is_read": notif.is_read}


def mark_all_notifications_read(db: Session, user: User) -> dict[str, Any]:
    notifs = db.execute(
        select(Notification).where(Notification.user_id == user.id, Notification.is_read.is_(False))
    ).scalars().all()
    for n in notifs:
        n.is_read = True
    db.commit()
    return {"updated_count": len(notifs)}
