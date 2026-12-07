from typing import Optional
from fastapi import APIRouter, Body, Depends, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.dependencies.auth import get_current_user, get_optional_user
from app.models.auth import User
from app.schemas.common import ok
from app.schemas.community import CommentCreate, PostCreate, PostUpdate, ReactionCreate, ReportCreate
from app.services import community_service

router = APIRouter(tags=["Green Community & Reports"])


@router.get("/posts")
def list_posts(
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    return ok(community_service.list_posts(db, current_user=current_user))


@router.post("/posts", status_code=status.HTTP_201_CREATED)
def create_post(
    payload: PostCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return ok(community_service.create_post(db, current_user, payload), "Post published")


@router.get("/posts/{post_id}")
def get_post(
    post_id: int,
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    return ok(community_service.get_post(db, post_id, current_user=current_user))


@router.patch("/posts/{post_id}")
def update_post(
    post_id: int,
    payload: PostUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return ok(community_service.update_post(db, post_id, current_user, payload), "Post updated")


@router.delete("/posts/{post_id}")
def delete_post(
    post_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return ok(community_service.delete_post(db, post_id, current_user), "Post deleted")


@router.post("/posts/{post_id}/like")
def like_post(
    post_id: int,
    payload: Optional[ReactionCreate] = Body(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    reaction = payload.reaction_type if payload else "LIKE"
    return ok(community_service.like_post(db, post_id, current_user, reaction_type=reaction), "Reaction updated")


@router.delete("/posts/{post_id}/like")
def unlike_post(
    post_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return ok(community_service.unlike_post(db, post_id, current_user), "Reaction removed")


@router.get("/posts/{post_id}/comments")
def list_comments(
    post_id: int,
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    return ok(community_service.list_comments(db, post_id, current_user=current_user))


@router.post("/posts/{post_id}/comments", status_code=status.HTTP_201_CREATED)
def add_comment(
    post_id: int,
    payload: CommentCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return ok(community_service.add_comment(db, post_id, current_user, payload), "Comment added")


@router.post("/comments/{comment_id}/react")
def react_comment(
    comment_id: int,
    payload: Optional[ReactionCreate] = Body(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    reaction = payload.reaction_type if payload else "LIKE"
    return ok(community_service.react_comment(db, comment_id, current_user, reaction_type=reaction), "Comment reaction updated")


@router.delete("/comments/{comment_id}/react")
def unreact_comment(
    comment_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return ok(community_service.unreact_comment(db, comment_id, current_user), "Comment reaction removed")


@router.post("/reports", status_code=status.HTTP_201_CREATED)
def submit_report(
    payload: ReportCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return ok(community_service.create_report(db, current_user, payload), "Report submitted")
