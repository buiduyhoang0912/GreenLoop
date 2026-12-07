from collections import Counter
from typing import Any, Optional
from fastapi import status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.exceptions import AppException
from app.models.admin import Report
from app.models.auth import User
from app.models.chat import Notification
from app.models.community import Comment, CommentReaction, Post, PostImage, PostLike
from app.schemas.community import CommentCreate, PostCreate, PostUpdate, ReportCreate


def _summarize_reactions(reactions: list[Any], current_user_id: Optional[int]) -> tuple[dict[str, int], Optional[str]]:
    counts = dict(Counter(r.reaction_type for r in reactions))
    my_reaction = None
    if current_user_id:
        mine = next((r for r in reactions if r.user_id == current_user_id), None)
        if mine:
            my_reaction = mine.reaction_type
    return counts, my_reaction


def serialize_post(post: Post, current_user_id: Optional[int] = None) -> dict[str, Any]:
    reactions_summary, my_reaction = _summarize_reactions(post.likes, current_user_id)
    media = [{"url": m.image_url, "media_type": m.media_type} for m in post.images]
    return {
        "id": post.id,
        "user_id": post.user_id,
        "author_name": post.author.full_name if post.author else "",
        "author_avatar": post.author.avatar_url if post.author else None,
        "content": post.content,
        "status": post.status,
        "created_at": post.created_at,
        "images": [m.image_url for m in post.images if m.media_type == "IMAGE"],
        "media": media,
        "likes_count": len(post.likes),
        "comments_count": len(post.comments),
        "liked_by_me": my_reaction is not None,
        "my_reaction": my_reaction,
        "reactions_summary": reactions_summary,
    }


def list_posts(db: Session, current_user: Optional[User] = None, include_hidden: bool = False) -> list[dict[str, Any]]:
    stmt = select(Post).options(
        selectinload(Post.author),
        selectinload(Post.images),
        selectinload(Post.likes),
        selectinload(Post.comments),
    )
    if not include_hidden:
        stmt = stmt.where(Post.status == "PUBLISHED")
    posts = db.execute(stmt.order_by(Post.created_at.desc())).scalars().all()
    uid = current_user.id if current_user else None
    return [serialize_post(p, uid) for p in posts]


def get_post(db: Session, post_id: int, current_user: Optional[User] = None) -> dict[str, Any]:
    post = db.execute(
        select(Post)
        .options(
            selectinload(Post.author),
            selectinload(Post.images),
            selectinload(Post.likes),
            selectinload(Post.comments),
        )
        .where(Post.id == post_id)
    ).scalar_one_or_none()
    if not post:
        raise AppException("Post not found", status_code=status.HTTP_404_NOT_FOUND)
    return serialize_post(post, current_user.id if current_user else None)


def create_post(db: Session, user: User, payload: PostCreate) -> dict[str, Any]:
    post = Post(user_id=user.id, content=payload.content.strip(), status="PUBLISHED")
    db.add(post)
    db.flush()
    for item in payload.media_items:
        db.add(PostImage(post_id=post.id, image_url=item.media_url, media_type=item.media_type))
    if not payload.media_items:
        for url in payload.image_urls:
            db.add(PostImage(post_id=post.id, image_url=url, media_type="IMAGE"))
    db.commit()
    return get_post(db, post.id, user)


def update_post(db: Session, post_id: int, user: User, payload: PostUpdate) -> dict[str, Any]:
    post = db.execute(select(Post).where(Post.id == post_id)).scalar_one_or_none()
    if not post:
        raise AppException("Post not found", status_code=status.HTTP_404_NOT_FOUND)
    if post.user_id != user.id and "ADMIN" not in user.role_names:
        raise AppException("Forbidden", status_code=status.HTTP_403_FORBIDDEN)
    if payload.content is not None:
        post.content = payload.content.strip()
    if payload.status is not None:
        if payload.status == "REJECTED" and "ADMIN" not in user.role_names:
            raise AppException("Only Admin can reject posts", status_code=status.HTTP_403_FORBIDDEN)
        post.status = payload.status
    db.commit()
    return get_post(db, post.id, user)


def delete_post(db: Session, post_id: int, user: User) -> dict[str, Any]:
    post = db.execute(select(Post).where(Post.id == post_id)).scalar_one_or_none()
    if not post:
        raise AppException("Post not found", status_code=status.HTTP_404_NOT_FOUND)
    if post.user_id != user.id and "ADMIN" not in user.role_names:
        raise AppException("Forbidden", status_code=status.HTTP_403_FORBIDDEN)
    db.delete(post)
    db.commit()
    return {"deleted_id": post_id}


def like_post(db: Session, post_id: int, user: User, reaction_type: str = "LIKE") -> dict[str, Any]:
    post = db.execute(select(Post).where(Post.id == post_id)).scalar_one_or_none()
    if not post:
        raise AppException("Post not found", status_code=status.HTTP_404_NOT_FOUND)
    existing = db.execute(
        select(PostLike).where(PostLike.post_id == post_id, PostLike.user_id == user.id)
    ).scalar_one_or_none()
    if not existing:
        db.add(PostLike(post_id=post_id, user_id=user.id, reaction_type=reaction_type))
        if post.user_id != user.id:
            db.add(
                Notification(
                    user_id=post.user_id,
                    type="COMMUNITY",
                    title="Cảm xúc mới trên bài viết",
                    content=f"{user.full_name} đã thả cảm xúc ({reaction_type}) vào bài viết của bạn.",
                    reference_type="POST",
                    reference_id=post_id,
                )
            )
    else:
        existing.reaction_type = reaction_type
    db.commit()
    return get_post(db, post_id, user)


def unlike_post(db: Session, post_id: int, user: User) -> dict[str, Any]:
    existing = db.execute(
        select(PostLike).where(PostLike.post_id == post_id, PostLike.user_id == user.id)
    ).scalar_one_or_none()
    if existing:
        db.delete(existing)
        db.commit()
    return get_post(db, post_id, user)


def serialize_comment(c: Comment, current_user_id: Optional[int]) -> dict[str, Any]:
    summary, my_reaction = _summarize_reactions(c.reactions, current_user_id)
    return {
        "id": c.id,
        "post_id": c.post_id,
        "user_id": c.user_id,
        "author_name": c.author.full_name if c.author else "",
        "author_avatar": c.author.avatar_url if c.author else None,
        "parent_id": c.parent_id,
        "content": c.content,
        "created_at": c.created_at,
        "likes_count": len(c.reactions),
        "my_reaction": my_reaction,
        "reactions_summary": summary,
    }


def list_comments(db: Session, post_id: int, current_user: Optional[User] = None) -> list[dict[str, Any]]:
    comments = db.execute(
        select(Comment)
        .options(selectinload(Comment.author), selectinload(Comment.reactions))
        .where(Comment.post_id == post_id)
        .order_by(Comment.created_at.asc())
    ).scalars().all()
    uid = current_user.id if current_user else None
    return [serialize_comment(c, uid) for c in comments]


def add_comment(db: Session, post_id: int, user: User, payload: CommentCreate) -> dict[str, Any]:
    post = db.execute(select(Post).where(Post.id == post_id)).scalar_one_or_none()
    if not post:
        raise AppException("Post not found", status_code=status.HTTP_404_NOT_FOUND)

    parent_comment = None
    if payload.parent_id is not None:
        parent_comment = db.execute(
            select(Comment).where(Comment.id == payload.parent_id, Comment.post_id == post_id)
        ).scalar_one_or_none()
        if not parent_comment:
            raise AppException("Parent comment not found", status_code=status.HTTP_404_NOT_FOUND)

    c = Comment(post_id=post_id, user_id=user.id, parent_id=payload.parent_id, content=payload.content.strip())
    db.add(c)
    db.flush()

    if post.user_id != user.id:
        db.add(
            Notification(
                user_id=post.user_id,
                type="SYSTEM",
                title="Bình luận mới trên bài viết",
                content=f"{user.full_name}: {payload.content.strip()[:100]}",
                reference_type="POST",
                reference_id=post_id,
            )
        )
    if parent_comment and parent_comment.user_id not in (user.id, post.user_id):
        db.add(
            Notification(
                user_id=parent_comment.user_id,
                type="SYSTEM",
                title="Có người trả lời bình luận của bạn",
                content=f"{user.full_name}: {payload.content.strip()[:100]}",
                reference_type="POST",
                reference_id=post_id,
            )
        )

    db.commit()
    loaded = db.execute(
        select(Comment)
        .options(selectinload(Comment.author), selectinload(Comment.reactions))
        .where(Comment.id == c.id)
    ).scalar_one()
    return serialize_comment(loaded, user.id)


def react_comment(db: Session, comment_id: int, user: User, reaction_type: str = "LIKE") -> dict[str, Any]:
    c = db.execute(
        select(Comment).options(selectinload(Comment.author), selectinload(Comment.reactions)).where(Comment.id == comment_id)
    ).scalar_one_or_none()
    if not c:
        raise AppException("Comment not found", status_code=status.HTTP_404_NOT_FOUND)
    existing = db.execute(
        select(CommentReaction).where(CommentReaction.comment_id == comment_id, CommentReaction.user_id == user.id)
    ).scalar_one_or_none()
    if not existing:
        db.add(CommentReaction(comment_id=comment_id, user_id=user.id, reaction_type=reaction_type))
        if c.user_id != user.id:
            db.add(
                Notification(
                    user_id=c.user_id,
                    type="COMMUNITY",
                    title="Cảm xúc mới trên bình luận",
                    content=f"{user.full_name} đã thả cảm xúc ({reaction_type}) vào bình luận của bạn.",
                    reference_type="POST",
                    reference_id=c.post_id,
                )
            )
    else:
        existing.reaction_type = reaction_type
    db.commit()
    db.refresh(c)
    loaded = db.execute(
        select(Comment).options(selectinload(Comment.author), selectinload(Comment.reactions)).where(Comment.id == comment_id)
    ).scalar_one()
    return serialize_comment(loaded, user.id)


def unreact_comment(db: Session, comment_id: int, user: User) -> dict[str, Any]:
    existing = db.execute(
        select(CommentReaction).where(CommentReaction.comment_id == comment_id, CommentReaction.user_id == user.id)
    ).scalar_one_or_none()
    if existing:
        db.delete(existing)
        db.commit()
    loaded = db.execute(
        select(Comment).options(selectinload(Comment.author), selectinload(Comment.reactions)).where(Comment.id == comment_id)
    ).scalar_one_or_none()
    if not loaded:
        raise AppException("Comment not found", status_code=status.HTTP_404_NOT_FOUND)
    return serialize_comment(loaded, user.id)


def create_report(db: Session, user: User, payload: ReportCreate) -> dict[str, Any]:
    report = Report(
        reporter_id=user.id,
        target_type=payload.target_type,
        target_id=payload.target_id,
        reason=payload.reason.strip(),
        status="OPEN",
    )
    db.add(report)
    db.commit()
    db.refresh(report)
    return {
        "id": report.id,
        "target_type": report.target_type,
        "target_id": report.target_id,
        "reason": report.reason,
        "status": report.status,
        "created_at": report.created_at,
    }
