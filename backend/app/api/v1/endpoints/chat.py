import json
from typing import Optional
import jwt
from fastapi import APIRouter, Depends, Query, WebSocket, WebSocketDisconnect, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import SessionLocal, get_db
from app.core.security import decode_token
from app.dependencies.auth import get_current_user
from app.models.auth import User
from app.schemas.chat import ConversationCreate, MessageCreate
from app.schemas.common import ok
from app.services import chat_service

router = APIRouter(tags=["Chat & Notifications"])


@router.post("/conversations", status_code=status.HTTP_201_CREATED)
def create_conversation(
    payload: ConversationCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return ok(chat_service.create_or_get_conversation(db, current_user, payload), "Conversation ready")


@router.get("/conversations")
def list_conversations(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return ok(chat_service.list_conversations(db, current_user))


@router.get("/conversations/{conversation_id}/messages")
def get_messages(
    conversation_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return ok(chat_service.list_messages(db, conversation_id, current_user))


@router.post("/conversations/{conversation_id}/messages", status_code=status.HTTP_201_CREATED)
async def send_message(
    conversation_id: int,
    payload: MessageCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    data = await chat_service.send_message(db, conversation_id, current_user, payload)
    return ok(data, "Message sent")


@router.patch("/conversations/{conversation_id}/read")
def mark_read(
    conversation_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return ok(chat_service.mark_conversation_read(db, conversation_id, current_user), "Marked as read")


@router.get("/notifications")
def list_notifications(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return ok(chat_service.list_notifications(db, current_user))


@router.patch("/notifications/read-all")
def mark_all_notifications_read(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return ok(chat_service.mark_all_notifications_read(db, current_user), "All notifications read")


@router.patch("/notifications/{notification_id}/read")
def mark_notification_read(
    notification_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return ok(chat_service.mark_notification_read(db, notification_id, current_user), "Notification read")


@router.websocket("/ws/conversations/{conversation_id}")
async def conversation_websocket(
    websocket: WebSocket,
    conversation_id: int,
    token: Optional[str] = Query(default=None),
):
    auth_header = websocket.headers.get("authorization", "")
    raw_token = token
    if not raw_token and auth_header.lower().startswith("bearer "):
        raw_token = auth_header.split(" ", 1)[1].strip()

    if not raw_token:
        await websocket.close(code=1008)
        return

    db = SessionLocal()
    try:
        try:
            payload = decode_token(raw_token)
            if payload.get("type") != "access":
                await websocket.close(code=1008)
                return
            user_id = int(payload["sub"])
        except (jwt.PyJWTError, ValueError):
            await websocket.close(code=1008)
            return

        user = db.execute(select(User).where(User.id == user_id)).scalar_one_or_none()
        if not user or user.status != "active":
            await websocket.close(code=1008)
            return

        if not chat_service.is_conversation_member(db, conversation_id, user.id):
            await websocket.close(code=1008)
            return

        await chat_service.ws_manager.connect(conversation_id, websocket)
        try:
            while True:
                raw_text = await websocket.receive_text()
                try:
                    data = json.loads(raw_text)
                    content = str(data.get("content", "")).strip()
                    msg_type = str(data.get("message_type", "TEXT"))
                except json.JSONDecodeError:
                    content = raw_text.strip()
                    msg_type = "TEXT"

                if content:
                    await chat_service.send_message(
                        db,
                        conversation_id,
                        user,
                        MessageCreate(content=content, message_type=msg_type if msg_type in ("TEXT", "IMAGE", "SYSTEM") else "TEXT"),
                    )
        except WebSocketDisconnect:
            chat_service.ws_manager.disconnect(conversation_id, websocket)
    finally:
        db.close()
