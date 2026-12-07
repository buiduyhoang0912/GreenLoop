from collections import Counter, defaultdict
from datetime import datetime, timezone
import json
from typing import Any
import uuid
from fastapi import status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.core.exceptions import AppException
from app.models.admin import AuditLog, Report, SystemSetting
from app.models.auth import CollectorProfile, Role, User, UserRole
from app.models.chat import Notification
from app.models.collection import (
    CollectionMaterial,
    CollectionPoint,
    CollectionRequest,
    CollectionRequestItem,
    RecyclingTransaction,
)
from app.models.community import Post
from app.models.marketplace import Product
from app.models.wallet import CoinTransaction, Reward, RewardRedemption, Wallet
from app.models.waste import AIScan, ScanResult, SortingGuide, WasteCategory, WasteMaterial
from app.schemas.admin import (
    AdminBroadcastNotificationRequest,
    AdminCoinAdjustRequest,
    AdminCollectionRequestStatusUpdate,
    AdminCreatePointRequest,
    AdminSettingsUpdate,
    AIScanCorrectionRequest,
    PointStatusUpdate,
    ReportStatusUpdate,
    SortingGuideCreate,
    UserRolesUpdate,
    UserStatusUpdate,
    VerifyActionRequest,
    WasteMaterialCreate,
    WasteMaterialUpdate,
)
from app.schemas.wallet import RewardCreate, RewardUpdate
from app.services.auth_service import serialize_user
from app.services.collection_service import serialize_collection_point
from app.services.waste_service import serialize_guide


DEFAULT_SETTINGS: dict[str, Any] = {
    "site_name": "GreenLoop",
    "ai_high_threshold": 90,
    "ai_medium_threshold": 70,
    "maintenance_mode": False,
    "allow_public_registration": True,
    "default_reward_bonus": 5,
}


def _audit(
    db: Session,
    actor_id: int,
    action: str,
    entity_type: str,
    entity_id: int | None,
    old_val: Any = None,
    new_val: Any = None,
) -> None:
    db.add(
        AuditLog(
            actor_id=actor_id,
            action=action,
            entity_type=entity_type,
            entity_id=entity_id,
            old_value_json=json.dumps(old_val, ensure_ascii=False, default=str) if old_val is not None else None,
            new_value_json=json.dumps(new_val, ensure_ascii=False, default=str) if new_val is not None else None,
        )
    )


def get_dashboard_stats(db: Session) -> dict[str, Any]:
    total_users = db.execute(select(func.count(User.id))).scalar() or 0
    active_users = db.execute(select(func.count(User.id)).where(User.status == "active")).scalar() or 0
    total_collectors = db.execute(select(func.count(CollectorProfile.id))).scalar() or 0
    pending_collectors = db.execute(
        select(func.count(CollectorProfile.id)).where(CollectorProfile.verification_status == "PENDING")
    ).scalar() or 0
    total_points = db.execute(select(func.count(CollectionPoint.id))).scalar() or 0
    active_points = db.execute(
        select(func.count(CollectionPoint.id)).where(
            CollectionPoint.status == "ACTIVE",
            CollectionPoint.verification_status == "VERIFIED",
        )
    ).scalar() or 0
    pending_points = db.execute(
        select(func.count(CollectionPoint.id)).where(CollectionPoint.verification_status == "PENDING")
    ).scalar() or 0

    total_ai_scans = db.execute(select(func.count(AIScan.id))).scalar() or 0
    needs_review_scans = db.execute(
        select(func.count(AIScan.id)).where(
            AIScan.scan_status.in_(["NEEDS_CONFIRMATION", "FAILED"]) | AIScan.feedback_note.is_not(None)
        )
    ).scalar() or 0
    completed_txs = db.execute(
        select(func.count(RecyclingTransaction.id)).where(RecyclingTransaction.status == "COMPLETED")
    ).scalar() or 0
    total_weight_kg = db.execute(
        select(func.coalesce(func.sum(RecyclingTransaction.actual_weight), 0.0)).where(
            RecyclingTransaction.status == "COMPLETED"
        )
    ).scalar() or 0.0
    total_coins_issued = db.execute(
        select(func.coalesce(func.sum(CoinTransaction.amount), 0)).where(
            CoinTransaction.amount > 0
        )
    ).scalar() or 0
    total_coins_spent = db.execute(
        select(func.coalesce(func.sum(CoinTransaction.amount), 0)).where(
            CoinTransaction.amount < 0
        )
    ).scalar() or 0
    total_products = db.execute(select(func.count(Product.id))).scalar() or 0
    total_posts = db.execute(select(func.count(Post.id))).scalar() or 0
    open_reports = db.execute(select(func.count(Report.id)).where(Report.status == "OPEN")).scalar() or 0
    issue_requests = db.execute(
        select(func.count(CollectionRequest.id)).where(CollectionRequest.status.in_(["PENDING", "CANCELLED"]))
    ).scalar() or 0

    return {
        "total_users": total_users,
        "active_users": active_users,
        "total_collectors": total_collectors,
        "pending_collectors": pending_collectors,
        "total_collection_points": total_points,
        "active_collection_points": active_points,
        "pending_collection_points": pending_points,
        "total_ai_scans": total_ai_scans,
        "needs_review_scans": needs_review_scans,
        "completed_transactions": completed_txs,
        "total_recycled_weight_kg": round(float(total_weight_kg), 2),
        "total_coins_issued": int(total_coins_issued),
        "total_coins_spent": abs(int(total_coins_spent)),
        "total_products": total_products,
        "total_posts": total_posts,
        "open_reports": open_reports,
        "issue_requests": issue_requests,
    }


def get_analytics_overview(db: Session) -> dict[str, Any]:
    stats = get_dashboard_stats(db)

    users = db.execute(select(User).order_by(User.created_at.desc())).scalars().all()
    scans = db.execute(
        select(AIScan).options(selectinload(AIScan.results).selectinload(ScanResult.material)).order_by(AIScan.created_at.desc())
    ).scalars().all()
    points = db.execute(select(CollectionPoint)).scalars().all()
    requests = db.execute(
        select(CollectionRequest).options(
            selectinload(CollectionRequest.items).selectinload(CollectionRequestItem.material),
            selectinload(CollectionRequest.transaction),
            selectinload(CollectionRequest.collection_point),
            selectinload(CollectionRequest.user),
        ).order_by(CollectionRequest.created_at.desc())
    ).scalars().all()
    products = db.execute(select(Product).options(selectinload(Product.seller)).order_by(Product.created_at.desc())).scalars().all()
    reports = db.execute(select(Report).order_by(Report.created_at.desc())).scalars().all()
    coin_txs = db.execute(select(CoinTransaction).order_by(CoinTransaction.created_at.desc())).scalars().all()

    # Daily/date series (latest 7 active days)
    user_days: dict[str, int] = defaultdict(int)
    for u in users:
        user_days[u.created_at.strftime("%d/%m")] += 1
    scan_days: dict[str, int] = defaultdict(int)
    for s in scans:
        scan_days[s.created_at.strftime("%d/%m")] += 1

    # Waste breakdown from AI scans
    ai_material_counts: Counter[str] = Counter()
    for s in scans:
        for r in s.results:
            label = r.material.material_name if r.material else (r.detected_label or "Khác")
            ai_material_counts[label] += 1

    # Recycled kg by material from collection requests/transactions
    recycled_by_material: dict[str, float] = defaultdict(float)
    for req in requests:
        if req.status == "COMPLETED" and req.transaction:
            for item in req.items:
                mat_name = item.material.material_name if item.material else "Khác"
                recycled_by_material[mat_name] += float(item.estimated_weight or 0.0)

    # Collection points by status bucket
    point_status_counts = {
        "Hoạt động": sum(1 for p in points if p.status == "ACTIVE" and p.verification_status == "VERIFIED"),
        "Chờ duyệt": sum(1 for p in points if p.verification_status == "PENDING"),
        "Tạm ngừng": sum(1 for p in points if p.status != "ACTIVE"),
        "Từ chối": sum(1 for p in points if p.verification_status == "REJECTED"),
    }

    # Coins flow
    coins_earned = sum(tx.amount for tx in coin_txs if tx.amount > 0)
    coins_redeemed = abs(sum(tx.amount for tx in coin_txs if tx.amount < 0))

    # Recent activity feed
    activities: list[dict[str, Any]] = []
    for u in users[:4]:
        activities.append({
            "kind": "USER",
            "title": f"Người dùng mới: {u.full_name}",
            "detail": u.email,
            "created_at": u.created_at,
        })
    for p in products[:4]:
        activities.append({
            "kind": "MARKETPLACE",
            "title": f"Tin đăng mới: {p.title}",
            "detail": f"{int(p.price):,} đ • {p.seller.full_name if p.seller else ''}",
            "created_at": p.created_at,
        })
    for r in reports[:4]:
        activities.append({
            "kind": "REPORT",
            "title": f"Báo cáo {r.target_type} #{r.target_id}",
            "detail": f"{r.reason[:80]} ({r.status})",
            "created_at": r.created_at,
        })
    for req in requests[:4]:
        activities.append({
            "kind": "COLLECTION",
            "title": f"Yêu cầu thu gom #{req.id} ({req.status})",
            "detail": f"{req.user.full_name if req.user else ''} → {req.collection_point.name if req.collection_point else ''}",
            "created_at": req.created_at,
        })
    activities.sort(key=lambda item: item["created_at"], reverse=True)

    return {
        "stats": stats,
        "charts": {
            "daily_users": [{"label": k, "value": v} for k, v in list(user_days.items())[:7]][::-1],
            "daily_scans": [{"label": k, "value": v} for k, v in list(scan_days.items())[:7]][::-1],
            "ai_materials": [{"label": k, "value": v} for k, v in ai_material_counts.most_common(6)],
            "recycled_materials": [
                {"label": k, "value": round(v, 2)}
                for k, v in sorted(recycled_by_material.items(), key=lambda kv: kv[1], reverse=True)[:6]
            ],
            "points_by_status": [{"label": k, "value": v} for k, v in point_status_counts.items()],
            "coins_flow": [
                {"label": "Xu đã phát hành", "value": int(coins_earned)},
                {"label": "Xu đã sử dụng", "value": int(coins_redeemed)},
            ],
        },
        "recent_activities": activities[:10],
        "environmental_impact": {
            "total_recycled_kg": stats["total_recycled_weight_kg"],
            "completed_dropoffs": stats["completed_transactions"],
            "active_participants": len({req.user_id for req in requests}) + len({s.user_id for s in scans}),
            "top_materials": [
                {"material": k, "weight_kg": round(v, 2)}
                for k, v in sorted(recycled_by_material.items(), key=lambda kv: kv[1], reverse=True)
            ],
        },
    }


def list_users(db: Session) -> list[dict[str, Any]]:
    users = db.execute(
        select(User)
        .options(
            selectinload(User.user_roles).selectinload(UserRole.role),
            selectinload(User.collector_profile),
            selectinload(User.wallet),
        )
        .order_by(User.created_at.desc())
    ).scalars().all()
    scan_counts = dict(db.execute(select(AIScan.user_id, func.count(AIScan.id)).group_by(AIScan.user_id)).all())
    req_counts = dict(
        db.execute(select(CollectionRequest.user_id, func.count(CollectionRequest.id)).group_by(CollectionRequest.user_id)).all()
    )

    result = []
    for u in users:
        item = serialize_user(u)
        item["wallet_balance"] = u.wallet.balance if u.wallet else 0
        item["scan_count"] = int(scan_counts.get(u.id, 0))
        item["request_count"] = int(req_counts.get(u.id, 0))
        result.append(item)
    return result


def get_user_activity(db: Session, user_id: int) -> dict[str, Any]:
    user = db.execute(
        select(User).options(selectinload(User.wallet)).where(User.id == user_id)
    ).scalar_one_or_none()
    if not user:
        raise AppException("User not found", status_code=status.HTTP_404_NOT_FOUND)

    coin_txs = []
    if user.wallet:
        txs = db.execute(
            select(CoinTransaction)
            .where(CoinTransaction.wallet_id == user.wallet.id)
            .order_by(CoinTransaction.created_at.desc())
            .limit(20)
        ).scalars().all()
        coin_txs = [
            {
                "id": tx.id,
                "transaction_type": tx.transaction_type,
                "amount": tx.amount,
                "balance_after": tx.balance_after,
                "description": tx.description,
                "created_at": tx.created_at,
            }
            for tx in txs
        ]

    scans = db.execute(
        select(AIScan).where(AIScan.user_id == user_id).order_by(AIScan.created_at.desc()).limit(10)
    ).scalars().all()
    reqs = db.execute(
        select(CollectionRequest)
        .options(selectinload(CollectionRequest.collection_point))
        .where(CollectionRequest.user_id == user_id)
        .order_by(CollectionRequest.created_at.desc())
        .limit(10)
    ).scalars().all()

    return {
        "wallet_balance": user.wallet.balance if user.wallet else 0,
        "coin_transactions": coin_txs,
        "recent_scans": [
            {"id": s.id, "scan_status": s.scan_status, "created_at": s.created_at, "image_url": s.image_url}
            for s in scans
        ],
        "recent_requests": [
            {
                "id": r.id,
                "status": r.status,
                "collection_point_name": r.collection_point.name if r.collection_point else "",
                "delivery_method": r.delivery_method,
                "created_at": r.created_at,
            }
            for r in reqs
        ],
    }


def update_user_status(db: Session, admin: User, user_id: int, payload: UserStatusUpdate) -> dict[str, Any]:
    user = db.execute(
        select(User)
        .options(
            selectinload(User.user_roles).selectinload(UserRole.role),
            selectinload(User.collector_profile),
            selectinload(User.wallet),
        )
        .where(User.id == user_id)
    ).scalar_one_or_none()
    if not user:
        raise AppException("User not found", status_code=status.HTTP_404_NOT_FOUND)

    reason = (payload.reason or "").strip()
    if payload.status == "locked" and len(reason) < 3:
        raise AppException(
            "Vui lòng nhập lý do khóa tài khoản (ít nhất 3 ký tự)",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    old_status = user.status
    user.status = payload.status
    _audit(
        db,
        admin.id,
        "UPDATE_USER_STATUS",
        "USER",
        user.id,
        {"status": old_status},
        {"status": payload.status, "reason": reason or None},
    )
    if payload.status == "locked":
        db.add(
            Notification(
                user_id=user.id,
                type="SYSTEM",
                title="Tài khoản của bạn đã bị khóa",
                content=f"Tài khoản GreenLoop của bạn đã bị quản trị viên khóa. Lý do: {reason}",
                reference_type="USER",
                reference_id=user.id,
            )
        )
    elif payload.status == "active" and old_status == "locked":
        note = f" Ghi chú: {reason}" if reason else ""
        db.add(
            Notification(
                user_id=user.id,
                type="SYSTEM",
                title="Tài khoản đã được mở khóa",
                content=f"Quản trị viên đã mở khóa tài khoản GreenLoop của bạn.{note}",
                reference_type="USER",
                reference_id=user.id,
            )
        )
    db.commit()
    item = serialize_user(user)
    item["wallet_balance"] = user.wallet.balance if user.wallet else 0
    return item


def update_user_roles(db: Session, admin: User, user_id: int, payload: UserRolesUpdate) -> dict[str, Any]:
    user = db.execute(
        select(User)
        .options(selectinload(User.user_roles).selectinload(UserRole.role), selectinload(User.collector_profile))
        .where(User.id == user_id)
    ).scalar_one_or_none()
    if not user:
        raise AppException("User not found", status_code=status.HTTP_404_NOT_FOUND)

    old_roles = list(user.role_names)
    new_roles_unique = list(dict.fromkeys(payload.roles))

    # Remove old Role links cleanly and assign new ones
    for existing in list(user.user_roles):
        db.delete(existing)
    db.flush()

    for r_name in new_roles_unique:
        role = db.execute(select(Role).where(Role.name == r_name)).scalar_one_or_none()
        if not role:
            role = Role(name=r_name)
            db.add(role)
            db.flush()
        db.add(UserRole(user_id=user.id, role_id=role.id))

    _audit(db, admin.id, "UPDATE_USER_ROLES", "USER", user.id, {"roles": old_roles}, {"roles": new_roles_unique})
    db.commit()
    return serialize_user(
        db.execute(
            select(User)
            .options(selectinload(User.user_roles).selectinload(UserRole.role), selectinload(User.collector_profile))
            .where(User.id == user_id)
        ).scalar_one()
    )


def list_collectors(db: Session) -> list[dict[str, Any]]:
    profiles = db.execute(
        select(CollectorProfile).options(selectinload(CollectorProfile.user)).order_by(CollectorProfile.id.desc())
    ).scalars().all()
    return [
        {
            "id": p.id,
            "user_id": p.user_id,
            "user_name": p.user.full_name if p.user else "",
            "user_email": p.user.email if p.user else "",
            "organization_name": p.organization_name,
            "business_license": p.business_license,
            "description": p.description,
            "verification_status": p.verification_status,
            "verified_at": p.verified_at,
        }
        for p in profiles
    ]


def verify_collector(db: Session, admin: User, collector_profile_id: int, payload: VerifyActionRequest) -> dict[str, Any]:
    profile = db.execute(
        select(CollectorProfile).where(CollectorProfile.id == collector_profile_id)
    ).scalar_one_or_none()
    if not profile:
        raise AppException("Collector profile not found", status_code=status.HTTP_404_NOT_FOUND)
    old_status = profile.verification_status
    profile.verification_status = payload.verification_status
    profile.verified_at = datetime.now(timezone.utc) if payload.verification_status == "VERIFIED" else None
    _audit(
        db,
        admin.id,
        "VERIFY_COLLECTOR",
        "COLLECTOR_PROFILE",
        profile.id,
        {"verification_status": old_status},
        {"verification_status": payload.verification_status, "reason": payload.reason},
    )
    reason_suffix = f" Lý do: {payload.reason}" if payload.reason else ""
    db.add(
        Notification(
            user_id=profile.user_id,
            type="SYSTEM",
            title="Cập nhật duyệt đơn vị thu gom",
            content=f"Hồ sơ '{profile.organization_name}' đã được chuyển sang trạng thái {payload.verification_status}.{reason_suffix}",
            reference_type="COLLECTOR_PROFILE",
            reference_id=profile.id,
        )
    )
    db.commit()
    return {
        "id": profile.id,
        "user_id": profile.user_id,
        "organization_name": profile.organization_name,
        "verification_status": profile.verification_status,
        "verified_at": profile.verified_at,
    }


def admin_create_collection_point(db: Session, admin: User, payload: AdminCreatePointRequest) -> dict[str, Any]:
    cp = CollectionPoint(
        collector_user_id=admin.id,
        name=payload.name.strip(),
        contact_name=payload.contact_name,
        address=payload.address.strip(),
        latitude=payload.latitude,
        longitude=payload.longitude,
        phone=payload.phone,
        facebook_url=payload.facebook_url,
        description=payload.description,
        service_radius_km=payload.service_radius_km,
        status="ACTIVE",
        verification_status="VERIFIED",
    )
    db.add(cp)
    db.flush()

    mats = db.execute(select(WasteMaterial).where(WasteMaterial.status == "ACTIVE")).scalars().all()
    for m in mats[:6]:
        db.add(
            CollectionMaterial(
                collection_point_id=cp.id,
                material_id=m.id,
                accepts_material=True,
                indicative_price=2000.0,
                reward_rate=10,
                min_weight=0.5,
                max_weight=500.0,
            )
        )
    _audit(db, admin.id, "ADMIN_CREATE_COLLECTION_POINT", "COLLECTION_POINT", cp.id, None, {"name": cp.name})
    db.commit()
    loaded = db.execute(
        select(CollectionPoint)
        .options(selectinload(CollectionPoint.materials).selectinload(CollectionMaterial.material))
        .where(CollectionPoint.id == cp.id)
    ).scalar_one()
    return serialize_collection_point(loaded)


def verify_collection_point(
    db: Session, admin: User, point_id: int, payload: VerifyActionRequest
) -> dict[str, Any]:
    cp = db.execute(
        select(CollectionPoint)
        .options(selectinload(CollectionPoint.materials).selectinload(CollectionMaterial.material))
        .where(CollectionPoint.id == point_id)
    ).scalar_one_or_none()
    if not cp:
        raise AppException("Collection point not found", status_code=status.HTTP_404_NOT_FOUND)
    old_status = cp.verification_status
    cp.verification_status = payload.verification_status
    _audit(
        db,
        admin.id,
        "VERIFY_COLLECTION_POINT",
        "COLLECTION_POINT",
        cp.id,
        {"verification_status": old_status},
        {"verification_status": payload.verification_status, "reason": payload.reason},
    )
    reason_suffix = f" Lý do: {payload.reason}" if payload.reason else ""
    db.add(
        Notification(
            user_id=cp.collector_user_id,
            type="COLLECTION",
            title="Cập nhật duyệt điểm thu gom",
            content=f"Điểm thu gom '{cp.name}' đã được Admin cập nhật trạng thái: {payload.verification_status}.{reason_suffix}",
            reference_type="COLLECTION_POINT",
            reference_id=cp.id,
        )
    )
    db.commit()
    return serialize_collection_point(cp)


def update_collection_point_status(
    db: Session, admin: User, point_id: int, payload: PointStatusUpdate
) -> dict[str, Any]:
    cp = db.execute(
        select(CollectionPoint)
        .options(selectinload(CollectionPoint.materials).selectinload(CollectionMaterial.material))
        .where(CollectionPoint.id == point_id)
    ).scalar_one_or_none()
    if not cp:
        raise AppException("Collection point not found", status_code=status.HTTP_404_NOT_FOUND)
    old_status = cp.status
    cp.status = payload.status
    _audit(db, admin.id, "UPDATE_POINT_STATUS", "COLLECTION_POINT", cp.id, {"status": old_status}, {"status": payload.status})
    db.commit()
    return serialize_collection_point(cp)


def get_recycler_performance(db: Session) -> list[dict[str, Any]]:
    points = db.execute(
        select(CollectionPoint).options(selectinload(CollectionPoint.collector_user))
    ).scalars().all()
    requests = db.execute(
        select(CollectionRequest).options(selectinload(CollectionRequest.transaction))
    ).scalars().all()
    reports = db.execute(select(Report).where(Report.target_type == "COLLECTION_POINT")).scalars().all()

    by_point: dict[int, list[CollectionRequest]] = defaultdict(list)
    for r in requests:
        by_point[r.collection_point_id].append(r)

    rep_count: Counter[int] = Counter(r.target_id for r in reports)
    perf = []
    for pt in points:
        reqs = by_point.get(pt.id, [])
        completed = [r for r in reqs if r.status == "COMPLETED"]
        total_kg = sum(float(r.transaction.actual_weight) for r in completed if r.transaction)
        rate = round((len(completed) / len(reqs)) * 100, 1) if reqs else 100.0
        perf.append({
            "point_id": pt.id,
            "name": pt.name,
            "address": pt.address,
            "status": pt.status,
            "verification_status": pt.verification_status,
            "total_requests": len(reqs),
            "completed_requests": len(completed),
            "completion_rate_pct": rate,
            "total_recycled_kg": round(total_kg, 2),
            "reports_count": int(rep_count.get(pt.id, 0)),
        })
    perf.sort(key=lambda x: x["total_recycled_kg"], reverse=True)
    return perf


def list_waste_materials_admin(db: Session) -> dict[str, Any]:
    categories = db.execute(select(WasteCategory).order_by(WasteCategory.id.asc())).scalars().all()
    materials = db.execute(
        select(WasteMaterial)
        .options(selectinload(WasteMaterial.category), selectinload(WasteMaterial.sorting_guides))
        .order_by(WasteMaterial.id.asc())
    ).scalars().all()

    return {
        "categories": [{"id": c.id, "name": c.name, "description": c.description} for c in categories],
        "materials": [
            {
                "id": m.id,
                "category_id": m.category_id,
                "category_name": m.category.name if m.category else "",
                "material_code": m.material_code,
                "material_name": m.material_name,
                "description": m.description,
                "recyclable_status": m.recyclable_status,
                "safety_level": m.safety_level,
                "status": m.status,
                "active_guide": next((serialize_guide(g) for g in m.sorting_guides if g.is_active), None),
            }
            for m in materials
        ],
    }


def create_waste_material(db: Session, admin: User, payload: WasteMaterialCreate) -> dict[str, Any]:
    existing = db.execute(
        select(WasteMaterial).where(WasteMaterial.material_code == payload.material_code.strip().upper())
    ).scalar_one_or_none()
    if existing:
        raise AppException("Mã vật liệu đã tồn tại", status_code=status.HTTP_409_CONFLICT)

    mat = WasteMaterial(
        category_id=payload.category_id,
        material_code=payload.material_code.strip().upper(),
        material_name=payload.material_name.strip(),
        description=payload.description,
        recyclable_status=payload.recyclable_status,
        safety_level=payload.safety_level,
        status="ACTIVE",
    )
    db.add(mat)
    db.flush()
    _audit(db, admin.id, "CREATE_WASTE_MATERIAL", "WASTE_MATERIAL", mat.id, None, {"code": mat.material_code})
    db.commit()
    return {"id": mat.id, "material_code": mat.material_code, "material_name": mat.material_name}


def update_waste_material(db: Session, admin: User, material_id: int, payload: WasteMaterialUpdate) -> dict[str, Any]:
    mat = db.execute(select(WasteMaterial).where(WasteMaterial.id == material_id)).scalar_one_or_none()
    if not mat:
        raise AppException("Waste material not found", status_code=status.HTTP_404_NOT_FOUND)
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(mat, k, v)
    _audit(db, admin.id, "UPDATE_WASTE_MATERIAL", "WASTE_MATERIAL", mat.id, None, payload.model_dump(exclude_unset=True))
    db.commit()
    return {"id": mat.id, "material_code": mat.material_code, "material_name": mat.material_name, "status": mat.status}


def get_waste_intelligence(db: Session) -> dict[str, Any]:
    materials = db.execute(select(WasteMaterial)).scalars().all()
    scans = db.execute(select(AIScan).options(selectinload(AIScan.results).selectinload(ScanResult.material))).scalars().all()
    points = db.execute(select(CollectionPoint).options(selectinload(CollectionPoint.materials))).scalars().all()

    scan_count_by_code: Counter[str] = Counter()
    low_conf_by_code: Counter[str] = Counter()
    for s in scans:
        for r in s.results:
            code = r.material.material_code if r.material else (r.detected_label or "UNKNOWN")
            scan_count_by_code[code] += 1
            if r.confidence_score < 0.75 or s.scan_status == "NEEDS_CONFIRMATION":
                low_conf_by_code[code] += 1

    point_count_by_mat_id: Counter[int] = Counter()
    for pt in points:
        if pt.status == "ACTIVE" and pt.verification_status == "VERIFIED":
            for pm in pt.materials:
                if pm.accepts_material:
                    point_count_by_mat_id[pm.material_id] += 1

    coverage = [
        {
            "material_code": m.material_code,
            "material_name": m.material_name,
            "scan_count": int(scan_count_by_code.get(m.material_code, 0)),
            "low_confidence_count": int(low_conf_by_code.get(m.material_code, 0)),
            "collection_point_count": int(point_count_by_mat_id.get(m.id, 0)),
        }
        for m in materials
    ]
    coverage.sort(key=lambda x: x["scan_count"], reverse=True)
    gaps = [c for c in coverage if c["collection_point_count"] == 0]
    return {
        "material_insights": coverage,
        "missing_collection_coverage": gaps,
        "top_scanned": coverage[:5],
    }


def list_ai_scans_admin(db: Session) -> dict[str, Any]:
    scans = db.execute(
        select(AIScan)
        .options(selectinload(AIScan.results).selectinload(ScanResult.material))
        .order_by(AIScan.created_at.desc())
        .limit(80)
    ).scalars().all()
    user_map = {u.id: u for u in db.execute(select(User)).scalars().all()}

    items = []
    high_conf = medium_conf = low_conf = hazardous_count = feedback_count = confirmed_count = 0
    confusion_counter: Counter[str] = Counter()

    for s in scans:
        u = user_map.get(s.user_id)
        primary = s.results[0] if s.results else None
        conf = float(primary.confidence_score) if primary else 0.0
        pct = round(conf * 100, 1)
        if pct >= 90:
            tier = "HIGH"
            high_conf += 1
        elif pct >= 70:
            tier = "MEDIUM"
            medium_conf += 1
        else:
            tier = "LOW"
            low_conf += 1

        if primary and primary.is_hazardous:
            hazardous_count += 1
        if s.feedback_note:
            feedback_count += 1
        if primary and primary.user_confirmed:
            confirmed_count += 1
        if primary and primary.material and primary.detected_label and primary.detected_label != primary.material.material_code:
            confusion_counter[f"{primary.detected_label} → {primary.material.material_code}"] += 1

        items.append({
            "id": s.id,
            "user_id": s.user_id,
            "user_name": u.full_name if u else f"User #{s.user_id}",
            "image_url": s.image_url,
            "model_version": s.model_version,
            "scan_status": s.scan_status,
            "processing_time_ms": s.processing_time_ms,
            "feedback_note": s.feedback_note,
            "created_at": s.created_at,
            "detected_label": primary.detected_label if primary else "",
            "material_code": primary.material.material_code if (primary and primary.material) else None,
            "material_name": primary.material.material_name if (primary and primary.material) else None,
            "confidence_pct": pct,
            "confidence_tier": tier,
            "user_confirmed": primary.user_confirmed if primary else False,
            "is_hazardous": primary.is_hazardous if primary else False,
        })

    total = len(scans)
    accuracy_est = round(((high_conf + medium_conf * 0.8) / total) * 100, 1) if total else 0.0
    return {
        "metrics": {
            "total_scans": total,
            "high_confidence_count": high_conf,
            "medium_confidence_count": medium_conf,
            "low_confidence_count": low_conf,
            "hazardous_count": hazardous_count,
            "feedback_count": feedback_count,
            "confirmed_count": confirmed_count,
            "estimated_accuracy_pct": accuracy_est,
            "confusion_pairs": [{"pair": k, "count": v} for k, v in confusion_counter.most_common(5)],
        },
        "scans": items,
    }


def correct_ai_scan(db: Session, admin: User, scan_id: int, payload: AIScanCorrectionRequest) -> dict[str, Any]:
    scan = db.execute(
        select(AIScan).options(selectinload(AIScan.results)).where(AIScan.id == scan_id)
    ).scalar_one_or_none()
    if not scan:
        raise AppException("AI Scan not found", status_code=status.HTTP_404_NOT_FOUND)

    mat = db.execute(
        select(WasteMaterial).where(WasteMaterial.material_code == payload.material_code.strip().upper())
    ).scalar_one_or_none()
    if not mat:
        raise AppException("Invalid material code", status_code=status.HTTP_400_BAD_REQUEST)

    primary = scan.results[0] if scan.results else None
    old_code = primary.material.material_code if (primary and primary.material) else None
    if primary:
        primary.material_id = mat.id
        primary.user_confirmed = True
        primary.is_hazardous = mat.recyclable_status == "HAZARDOUS" or mat.safety_level == "HAZARDOUS"
    scan.scan_status = "COMPLETED"
    if payload.admin_note:
        scan.feedback_note = f"[Admin] {payload.admin_note.strip()}"

    _audit(
        db,
        admin.id,
        "CORRECT_AI_SCAN",
        "AI_SCAN",
        scan.id,
        {"material_code": old_code},
        {"material_code": mat.material_code, "note": payload.admin_note},
    )
    db.commit()
    return {"id": scan.id, "material_code": mat.material_code, "scan_status": scan.scan_status}


def list_collection_requests_admin(db: Session) -> list[dict[str, Any]]:
    reqs = db.execute(
        select(CollectionRequest)
        .options(
            selectinload(CollectionRequest.user),
            selectinload(CollectionRequest.collection_point),
            selectinload(CollectionRequest.items).selectinload(CollectionRequestItem.material),
            selectinload(CollectionRequest.transaction),
        )
        .order_by(CollectionRequest.created_at.desc())
    ).scalars().all()

    return [
        {
            "id": r.id,
            "user_id": r.user_id,
            "user_name": r.user.full_name if r.user else "",
            "collection_point_id": r.collection_point_id,
            "collection_point_name": r.collection_point.name if r.collection_point else "",
            "delivery_method": r.delivery_method,
            "pickup_address": r.pickup_address,
            "status": r.status,
            "image_url": r.image_url,
            "estimated_note": r.estimated_note,
            "created_at": r.created_at,
            "estimated_weight_kg": round(sum(float(i.estimated_weight or 0.0) for i in r.items), 2),
            "materials_summary": ", ".join(
                f"{i.material.material_name if i.material else ''} ({i.estimated_weight} kg)" for i in r.items
            ),
            "actual_weight_kg": r.transaction.actual_weight if r.transaction else None,
            "total_coins": r.transaction.total_coins if r.transaction else 0,
        }
        for r in reqs
    ]


def admin_update_collection_request_status(
    db: Session, admin: User, request_id: int, payload: AdminCollectionRequestStatusUpdate
) -> dict[str, Any]:
    req = db.execute(select(CollectionRequest).where(CollectionRequest.id == request_id)).scalar_one_or_none()
    if not req:
        raise AppException("Collection request not found", status_code=status.HTTP_404_NOT_FOUND)
    old_status = req.status
    req.status = payload.status
    _audit(
        db,
        admin.id,
        "ADMIN_UPDATE_COLLECTION_REQUEST",
        "COLLECTION_REQUEST",
        req.id,
        {"status": old_status},
        {"status": payload.status, "note": payload.note},
    )
    db.add(
        Notification(
            user_id=req.user_id,
            type="COLLECTION",
            title=f"Admin cập nhật yêu cầu #{req.id}",
            content=f"Trạng thái yêu cầu thu gom đã chuyển sang {payload.status}." + (f" Ghi chú: {payload.note}" if payload.note else ""),
            reference_type="COLLECTION_REQUEST",
            reference_id=req.id,
        )
    )
    db.commit()
    return {"id": req.id, "status": req.status}


def list_recycling_transactions(db: Session) -> list[dict[str, Any]]:
    txs = db.execute(
        select(RecyclingTransaction)
        .options(selectinload(RecyclingTransaction.request))
        .order_by(RecyclingTransaction.id.desc())
    ).scalars().all()
    return [
        {
            "id": t.id,
            "request_id": t.request_id,
            "collector_user_id": t.collector_user_id,
            "status": t.status,
            "actual_weight": t.actual_weight,
            "total_coins": t.total_coins,
            "verified_at": t.verified_at,
            "completed_at": t.completed_at,
        }
        for t in txs
    ]


def get_coin_overview_admin(db: Session) -> dict[str, Any]:
    wallets = db.execute(select(Wallet).options(selectinload(Wallet.user))).scalars().all()
    txs = db.execute(
        select(CoinTransaction)
        .options(selectinload(CoinTransaction.wallet).selectinload(Wallet.user))
        .order_by(CoinTransaction.created_at.desc())
        .limit(50)
    ).scalars().all()
    redemptions = db.execute(
        select(RewardRedemption).options(selectinload(RewardRedemption.reward)).order_by(RewardRedemption.redeemed_at.desc()).limit(25)
    ).scalars().all()

    total_circulating = sum(w.balance for w in wallets)
    total_issued = sum(tx.amount for tx in txs if tx.amount > 0)
    total_spent = abs(sum(tx.amount for tx in txs if tx.amount < 0))

    return {
        "summary": {
            "total_issued": int(total_issued),
            "total_spent": int(total_spent),
            "total_circulating": int(total_circulating),
        },
        "transactions": [
            {
                "id": tx.id,
                "user_name": tx.wallet.user.full_name if (tx.wallet and tx.wallet.user) else "",
                "user_email": tx.wallet.user.email if (tx.wallet and tx.wallet.user) else "",
                "transaction_type": tx.transaction_type,
                "amount": tx.amount,
                "balance_after": tx.balance_after,
                "description": tx.description,
                "created_at": tx.created_at,
            }
            for tx in txs
        ],
        "redemptions": [
            {
                "id": rd.id,
                "user_id": rd.user_id,
                "reward_name": rd.reward.name if rd.reward else "",
                "voucher_code": rd.voucher_code,
                "status": rd.status,
                "redeemed_at": rd.redeemed_at,
            }
            for rd in redemptions
        ],
    }


def admin_adjust_coins(db: Session, admin: User, payload: AdminCoinAdjustRequest) -> dict[str, Any]:
    wallet = db.execute(select(Wallet).where(Wallet.user_id == payload.user_id)).scalar_one_or_none()
    if not wallet:
        raise AppException("Wallet not found for user", status_code=status.HTTP_404_NOT_FOUND)

    before = wallet.balance
    after = before + payload.amount
    if after < 0:
        raise AppException("Không thể trừ vượt quá số dư hiện tại của người dùng", status_code=status.HTTP_400_BAD_REQUEST)

    wallet.balance = after
    db.add(
        CoinTransaction(
            wallet_id=wallet.id,
            transaction_type="ADJUST",
            amount=payload.amount,
            balance_before=before,
            balance_after=after,
            reference_type="ADMIN_ADJUST",
            reference_id=admin.id,
            idempotency_key=f"admin-adjust-{admin.id}-{wallet.id}-{uuid.uuid4()}",
            description=f"[Admin] {payload.reason.strip()}",
        )
    )
    _audit(
        db,
        admin.id,
        "ADMIN_ADJUST_COINS",
        "WALLET",
        wallet.id,
        {"balance": before},
        {"balance": after, "amount": payload.amount, "reason": payload.reason},
    )
    db.add(
        Notification(
            user_id=wallet.user_id,
            type="COIN",
            title="Điều chỉnh Xu Xanh từ Quản trị viên",
            content=f"Ví của bạn được điều chỉnh {'+' if payload.amount > 0 else ''}{payload.amount} Xu. Lý do: {payload.reason.strip()}",
            reference_type="WALLET",
            reference_id=wallet.id,
        )
    )
    db.commit()
    return {"wallet_id": wallet.id, "user_id": wallet.user_id, "balance": wallet.balance}


def list_reports(db: Session) -> list[dict[str, Any]]:
    reports = db.execute(select(Report).order_by(Report.created_at.desc())).scalars().all()
    user_map = {u.id: u for u in db.execute(select(User)).scalars().all()}
    return [
        {
            "id": r.id,
            "reporter_id": r.reporter_id,
            "reporter_name": user_map[r.reporter_id].full_name if r.reporter_id in user_map else f"User #{r.reporter_id}",
            "target_type": r.target_type,
            "target_id": r.target_id,
            "reason": r.reason,
            "status": r.status,
            "created_at": r.created_at,
        }
        for r in reports
    ]


def update_report_status(db: Session, admin: User, report_id: int, payload: ReportStatusUpdate) -> dict[str, Any]:
    r = db.execute(select(Report).where(Report.id == report_id)).scalar_one_or_none()
    if not r:
        raise AppException("Report not found", status_code=status.HTTP_404_NOT_FOUND)
    r.status = payload.status
    _audit(db, admin.id, "UPDATE_REPORT", "REPORT", r.id, None, {"status": payload.status})
    db.commit()
    return {"id": r.id, "status": r.status}


def create_reward(db: Session, admin: User, payload: RewardCreate) -> dict[str, Any]:
    reward = Reward(**payload.model_dump())
    db.add(reward)
    db.flush()
    _audit(db, admin.id, "CREATE_REWARD", "REWARD", reward.id, None, {"name": reward.name})
    db.commit()
    db.refresh(reward)
    return {
        "id": reward.id,
        "name": reward.name,
        "description": reward.description,
        "image_url": reward.image_url,
        "coin_cost": reward.coin_cost,
        "quantity_available": reward.quantity_available,
        "status": reward.status,
        "valid_from": reward.valid_from,
        "valid_until": reward.valid_until,
    }


def update_reward(db: Session, admin: User, reward_id: int, payload: RewardUpdate) -> dict[str, Any]:
    reward = db.execute(select(Reward).where(Reward.id == reward_id)).scalar_one_or_none()
    if not reward:
        raise AppException("Reward not found", status_code=status.HTTP_404_NOT_FOUND)
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(reward, k, v)
    _audit(db, admin.id, "UPDATE_REWARD", "REWARD", reward.id, None, payload.model_dump(exclude_unset=True, mode="json"))
    db.commit()
    db.refresh(reward)
    return {
        "id": reward.id,
        "name": reward.name,
        "description": reward.description,
        "image_url": reward.image_url,
        "coin_cost": reward.coin_cost,
        "quantity_available": reward.quantity_available,
        "status": reward.status,
        "valid_from": reward.valid_from,
        "valid_until": reward.valid_until,
    }


def create_sorting_guide(db: Session, admin: User, payload: SortingGuideCreate) -> dict[str, Any]:
    mat = db.execute(select(WasteMaterial).where(WasteMaterial.id == payload.material_id)).scalar_one_or_none()
    if not mat:
        raise AppException("Material not found", status_code=status.HTTP_404_NOT_FOUND)

    existing_guides = db.execute(
        select(SortingGuide).where(SortingGuide.material_id == payload.material_id)
    ).scalars().all()
    next_version = max((g.version for g in existing_guides), default=0) + 1
    for g in existing_guides:
        g.is_active = False

    guide = SortingGuide(
        material_id=payload.material_id,
        preparation_steps=json.dumps(payload.preparation_steps, ensure_ascii=False),
        cleaning_instructions=payload.cleaning_instructions,
        packaging_instructions=payload.packaging_instructions,
        safety_warnings=json.dumps(payload.safety_warnings, ensure_ascii=False),
        disposal_method=payload.disposal_method,
        version=next_version,
        is_active=True,
    )
    db.add(guide)
    db.flush()
    _audit(db, admin.id, "CREATE_SORTING_GUIDE", "SORTING_GUIDE", guide.id, None, {"material_id": mat.id, "version": next_version})
    db.commit()
    db.refresh(guide)
    return serialize_guide(guide)


def broadcast_notification(db: Session, admin: User, payload: AdminBroadcastNotificationRequest) -> dict[str, Any]:
    users = db.execute(
        select(User).options(selectinload(User.user_roles).selectinload(UserRole.role)).where(User.status == "active")
    ).scalars().all()
    targets = []
    for u in users:
        if payload.target_group == "ALL":
            targets.append(u)
        elif payload.target_group in u.role_names:
            targets.append(u)

    for u in targets:
        db.add(
            Notification(
                user_id=u.id,
                type="SYSTEM",
                title=payload.title.strip(),
                content=payload.content.strip(),
                reference_type="BROADCAST",
                reference_id=admin.id,
            )
        )
    _audit(
        db,
        admin.id,
        "BROADCAST_NOTIFICATION",
        "NOTIFICATION",
        None,
        None,
        {"target_group": payload.target_group, "count": len(targets), "title": payload.title.strip()},
    )
    db.commit()
    return {"sent_count": len(targets), "target_group": payload.target_group}


def list_broadcast_history(db: Session) -> list[dict[str, Any]]:
    logs = db.execute(
        select(AuditLog)
        .where(AuditLog.action == "BROADCAST_NOTIFICATION")
        .order_by(AuditLog.created_at.desc())
        .limit(30)
    ).scalars().all()
    return [
        {
            "id": log.id,
            "actor_id": log.actor_id,
            "details": json.loads(log.new_value_json) if log.new_value_json else {},
            "created_at": log.created_at,
        }
        for log in logs
    ]


def list_audit_logs(db: Session) -> list[dict[str, Any]]:
    logs = db.execute(select(AuditLog).order_by(AuditLog.created_at.desc()).limit(80)).scalars().all()
    user_map = {u.id: u for u in db.execute(select(User)).scalars().all()}
    return [
        {
            "id": log.id,
            "actor_id": log.actor_id,
            "actor_name": user_map[log.actor_id].full_name if log.actor_id in user_map else "System",
            "action": log.action,
            "entity_type": log.entity_type,
            "entity_id": log.entity_id,
            "old_value_json": log.old_value_json,
            "new_value_json": log.new_value_json,
            "created_at": log.created_at,
        }
        for log in logs
    ]


def get_system_settings(db: Session) -> dict[str, Any]:
    rows = db.execute(select(SystemSetting)).scalars().all()
    data = dict(DEFAULT_SETTINGS)
    for row in rows:
        try:
            data[row.setting_key] = json.loads(row.setting_value)
        except json.JSONDecodeError:
            data[row.setting_key] = row.setting_value
    return data


def update_system_settings(db: Session, admin: User, payload: AdminSettingsUpdate) -> dict[str, Any]:
    updates = payload.model_dump(exclude_unset=True)
    for k, v in updates.items():
        row = db.execute(select(SystemSetting).where(SystemSetting.setting_key == k)).scalar_one_or_none()
        serialized = json.dumps(v, ensure_ascii=False)
        if row:
            row.setting_value = serialized
            row.updated_by = admin.id
        else:
            db.add(SystemSetting(setting_key=k, setting_value=serialized, updated_by=admin.id))
    _audit(db, admin.id, "UPDATE_SYSTEM_SETTINGS", "SYSTEM_SETTING", None, None, updates)
    db.commit()
    return get_system_settings(db)
