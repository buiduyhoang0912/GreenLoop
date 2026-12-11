from datetime import datetime, timezone
import json
from typing import Any, Optional
import unicodedata
from urllib.parse import urljoin
import httpx
from fastapi import status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.config import get_ai_service_url, get_settings
from app.core.exceptions import AppException
from app.models.auth import User
from app.models.chat import Notification
from app.models.collection import (
    CollectionMaterial,
    CollectionPoint,
    CollectionRequest,
    CollectionRequestItem,
    RecyclingItem,
    RecyclingTransaction,
)
from app.models.wallet import CoinTransaction, Wallet
from app.models.waste import WasteMaterial
from app.schemas.collection import (
    CollectionPointCreate,
    CollectionPointUpdate,
    CollectionRequestCreate,
    ConfirmWeightRequest,
)
from app.utils.geo import haversine_km
from app.utils.state_machine import validate_collection_transition


def serialize_collection_point(cp: CollectionPoint, distance_km: Optional[float] = None) -> dict[str, Any]:
    hours = None
    if cp.opening_hours_json:
        try:
            hours = json.loads(cp.opening_hours_json)
        except json.JSONDecodeError:
            hours = None
    return {
        "id": cp.id,
        "collector_user_id": cp.collector_user_id,
        "name": cp.name,
        "contact_name": cp.contact_name,
        "address": cp.address,
        "latitude": cp.latitude,
        "longitude": cp.longitude,
        "phone": cp.phone,
        "facebook_url": cp.facebook_url,
        "description": cp.description,
        "opening_hours": hours,
        "service_radius_km": cp.service_radius_km,
        "status": cp.status,
        "verification_status": cp.verification_status,
        "distance_km": distance_km,
        "materials": [
            {
                "id": cm.id,
                "material_id": cm.material_id,
                "material_code": cm.material.material_code if cm.material else "",
                "material_name": cm.material.material_name if cm.material else "",
                "accepts_material": cm.accepts_material,
                "indicative_price": cm.indicative_price,
                "reward_rate": cm.reward_rate,
                "min_weight": cm.min_weight,
                "max_weight": cm.max_weight,
            }
            for cm in cp.materials
            if cm.accepts_material
        ],
    }


def list_collection_points(
    db: Session,
    material_code: Optional[str] = None,
    include_unverified: bool = False,
) -> list[dict[str, Any]]:
    stmt = select(CollectionPoint).options(
        selectinload(CollectionPoint.materials).selectinload(CollectionMaterial.material)
    )
    if not include_unverified:
        stmt = stmt.where(
            CollectionPoint.verification_status == "VERIFIED",
            CollectionPoint.status == "ACTIVE",
        )
    points = db.execute(stmt).scalars().all()
    results = []
    for cp in points:
        if material_code:
            has_mat = any(
                cm.accepts_material and cm.material and cm.material.material_code == material_code.upper()
                for cm in cp.materials
            )
            if not has_mat:
                continue
        results.append(serialize_collection_point(cp))
    return results


def find_nearby_collection_points(
    db: Session,
    lat: float,
    lng: float,
    radius_meters: int = 10000,
    material_code: Optional[str] = None,
) -> list[dict[str, Any]]:
    radius_km = radius_meters / 1000.0
    points = db.execute(
        select(CollectionPoint)
        .options(selectinload(CollectionPoint.materials).selectinload(CollectionMaterial.material))
        .where(CollectionPoint.verification_status == "VERIFIED", CollectionPoint.status == "ACTIVE")
    ).scalars().all()

    matched: list[tuple[float, dict[str, Any]]] = []
    for cp in points:
        dist = haversine_km(lat, lng, cp.latitude, cp.longitude)
        if dist > radius_km:
            continue
        if material_code:
            has_mat = any(
                cm.accepts_material and cm.material and cm.material.material_code == material_code.upper()
                for cm in cp.materials
            )
            if not has_mat:
                continue
        matched.append((dist, serialize_collection_point(cp, distance_km=dist)))

    matched.sort(key=lambda item: item[0])
    return [item[1] for item in matched]


_VN_FALLBACK_COORDS: list[tuple[str, str, float, float]] = [
    ("hoan kiem", "Hoàn Kiếm, Hà Nội", 21.0285, 105.8542),
    ("cau giay", "Cầu Giấy, Hà Nội", 21.0362, 105.7906),
    ("dong da", "Đống Đa, Hà Nội", 21.0181, 105.8299),
    ("ba dinh", "Ba Đình, Hà Nội", 21.0338, 105.8142),
    ("hai ba trung", "Hai Bà Trưng, Hà Nội", 21.0094, 105.8547),
    ("thanh xuan", "Thanh Xuân, Hà Nội", 20.9949, 105.8065),
    ("hoang mai", "Hoàng Mai, Hà Nội", 20.9746, 105.8473),
    ("tay ho", "Tây Hồ, Hà Nội", 21.0686, 105.8186),
    ("long bien", "Long Biên, Hà Nội", 21.0457, 105.8946),
    ("ha dong", "Hà Đông, Hà Nội", 20.9718, 105.7775),
    ("nam tu liem", "Nam Từ Liêm, Hà Nội", 21.0169, 105.7623),
    ("bac tu liem", "Bắc Từ Liêm, Hà Nội", 21.0697, 105.7586),
    ("ha noi", "Hà Nội", 21.0285, 105.8542),
    ("quan 1", "Quận 1, TP. Hồ Chí Minh", 10.7757, 106.7004),
    ("quan 3", "Quận 3, TP. Hồ Chí Minh", 10.7844, 106.6844),
    ("quan 5", "Quận 5, TP. Hồ Chí Minh", 10.7556, 106.6669),
    ("quan 7", "Quận 7, TP. Hồ Chí Minh", 10.7340, 106.7218),
    ("quan 10", "Quận 10, TP. Hồ Chí Minh", 10.7734, 106.6677),
    ("binh thanh", "Bình Thạnh, TP. Hồ Chí Minh", 10.8106, 106.7091),
    ("tan binh", "Tân Bình, TP. Hồ Chí Minh", 10.8015, 106.6526),
    ("phu nhuan", "Phú Nhuận, TP. Hồ Chí Minh", 10.7992, 106.6803),
    ("thu duc", "TP. Thủ Đức, TP. Hồ Chí Minh", 10.8494, 106.7537),
    ("ho chi minh", "TP. Hồ Chí Minh", 10.7769, 106.7009),
    ("tp hcm", "TP. Hồ Chí Minh", 10.7769, 106.7009),
    ("tphcm", "TP. Hồ Chí Minh", 10.7769, 106.7009),
    ("da nang", "Đà Nẵng", 16.0544, 108.2022),
    ("hai phong", "Hải Phòng", 20.8449, 106.6881),
    ("can tho", "Cần Thơ", 10.0452, 105.7469),
]


def _normalize_vn(text: str) -> str:
    text = text.replace("đ", "d").replace("Đ", "D")
    nfkd = unicodedata.normalize("NFKD", text)
    ascii_str = "".join(c for c in nfkd if not unicodedata.combining(c))
    return " ".join(ascii_str.lower().split())


async def geocode_address(address: str) -> dict[str, Any]:
    settings = get_settings()
    cleaned = address.strip()
    if len(cleaned) < 2:
        raise AppException("Vui lòng nhập địa chỉ cụ thể hơn.", status_code=status.HTTP_400_BAD_REQUEST)

    # 1. Official Google Maps Geocoding API (when GOOGLE_MAPS_API_KEY is configured)
    if settings.GOOGLE_MAPS_API_KEY:
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                resp = await client.get(
                    "https://maps.googleapis.com/maps/api/geocode/json",
                    params={"address": f"{cleaned}, Vietnam", "key": settings.GOOGLE_MAPS_API_KEY, "language": "vi"},
                )
                if resp.status_code == 200:
                    data = resp.json()
                    if data.get("status") == "OK" and data.get("results"):
                        top = data["results"][0]
                        loc = top["geometry"]["location"]
                        return {
                            "query": cleaned,
                            "display_name": top.get("formatted_address", cleaned),
                            "latitude": float(loc["lat"]),
                            "longitude": float(loc["lng"]),
                            "source": "google_maps",
                        }
        except Exception:
            pass

    # 2. OpenStreetMap Nominatim (if reachable)
    try:
        async with httpx.AsyncClient(timeout=4.0) as client:
            resp = await client.get(
                "https://nominatim.openstreetmap.org/search",
                params={"q": cleaned, "format": "json", "countrycodes": "vn", "limit": 1},
                headers={"User-Agent": "GreenLoop/1.0 (contact@greenloop.vn)"},
            )
            if resp.status_code == 200:
                items = resp.json()
                if isinstance(items, list) and items:
                    top = items[0]
                    return {
                        "query": cleaned,
                        "display_name": top.get("display_name", cleaned),
                        "latitude": float(top["lat"]),
                        "longitude": float(top["lon"]),
                        "source": "nominatim",
                    }
    except Exception:
        pass

    # 3. Built-in Vietnam district/city directory
    norm = _normalize_vn(cleaned)
    for keyword, label, lat, lng in _VN_FALLBACK_COORDS:
        if keyword in norm:
            return {
                "query": cleaned,
                "display_name": label,
                "latitude": lat,
                "longitude": lng,
                "source": "vn_directory",
            }

    # 4. AI Service smart Vietnamese street/ward resolver (handles alleys like "số 10 ngõ 275 đường trung văn")
    try:
        ai_base_url = get_ai_service_url().rstrip("/") + "/"
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(
                urljoin(ai_base_url, "v1/resolve-address"),
                json={"address": cleaned},
            )
            if resp.status_code == 200:
                resolved = resp.json()
                if resolved.get("found"):
                    return {
                        "query": cleaned,
                        "display_name": resolved["display_name"],
                        "latitude": float(resolved["latitude"]),
                        "longitude": float(resolved["longitude"]),
                        "source": "ai_geocoder",
                    }
    except Exception:
        pass

    raise AppException(
        "Không tìm thấy tọa độ cho địa chỉ này. Vui lòng nhập thêm tên quận/huyện hoặc thành phố (VD: Cầu Giấy, Hà Nội).",
        status_code=status.HTTP_400_BAD_REQUEST,
    )


async def find_nearby_by_address(
    db: Session,
    address: str,
    radius_meters: int = 50000,
    material_code: Optional[str] = None,
) -> dict[str, Any]:
    loc = await geocode_address(address)
    points = find_nearby_collection_points(
        db,
        lat=loc["latitude"],
        lng=loc["longitude"],
        radius_meters=radius_meters,
        material_code=material_code,
    )
    within_radius = True
    if not points:
        within_radius = False
        # Return all matching verified points sorted by distance so user still sees nearest options
        points = find_nearby_collection_points(
            db,
            lat=loc["latitude"],
            lng=loc["longitude"],
            radius_meters=20000000,
            material_code=material_code,
        )
    return {
        "resolved_location": loc,
        "within_radius": within_radius,
        "points": points,
    }


def get_collection_point(db: Session, point_id: int) -> dict[str, Any]:
    cp = db.execute(
        select(CollectionPoint)
        .options(selectinload(CollectionPoint.materials).selectinload(CollectionMaterial.material))
        .where(CollectionPoint.id == point_id)
    ).scalar_one_or_none()
    if not cp:
        raise AppException("Collection point not found", status_code=status.HTTP_404_NOT_FOUND)
    return serialize_collection_point(cp)


def create_collection_point(db: Session, collector: User, payload: CollectionPointCreate) -> dict[str, Any]:
    cp = CollectionPoint(
        collector_user_id=collector.id,
        name=payload.name,
        contact_name=payload.contact_name,
        address=payload.address,
        latitude=payload.latitude,
        longitude=payload.longitude,
        phone=payload.phone,
        facebook_url=payload.facebook_url,
        description=payload.description,
        opening_hours_json=json.dumps(payload.opening_hours, ensure_ascii=False) if payload.opening_hours else None,
        service_radius_km=payload.service_radius_km,
        status="ACTIVE",
        verification_status="PENDING",
    )
    db.add(cp)
    db.flush()

    for m_in in payload.materials:
        mat = db.execute(select(WasteMaterial).where(WasteMaterial.id == m_in.material_id)).scalar_one_or_none()
        if not mat:
            raise AppException(f"Invalid material_id: {m_in.material_id}", status_code=status.HTTP_400_BAD_REQUEST)
        db.add(
            CollectionMaterial(
                collection_point_id=cp.id,
                material_id=m_in.material_id,
                accepts_material=m_in.accepts_material,
                indicative_price=m_in.indicative_price,
                reward_rate=m_in.reward_rate,
                min_weight=m_in.min_weight,
                max_weight=m_in.max_weight,
            )
        )
    db.commit()
    return get_collection_point(db, cp.id)


def update_collection_point(
    db: Session, point_id: int, collector: User, payload: CollectionPointUpdate
) -> dict[str, Any]:
    cp = db.execute(
        select(CollectionPoint)
        .options(selectinload(CollectionPoint.materials))
        .where(CollectionPoint.id == point_id)
    ).scalar_one_or_none()
    if not cp:
        raise AppException("Collection point not found", status_code=status.HTTP_404_NOT_FOUND)
    if cp.collector_user_id != collector.id and "ADMIN" not in collector.role_names:
        raise AppException("Forbidden", status_code=status.HTTP_403_FORBIDDEN)

    if payload.name is not None:
        cp.name = payload.name
    if payload.contact_name is not None:
        cp.contact_name = payload.contact_name
    if payload.address is not None:
        cp.address = payload.address
    if payload.latitude is not None:
        cp.latitude = payload.latitude
    if payload.longitude is not None:
        cp.longitude = payload.longitude
    if payload.phone is not None:
        cp.phone = payload.phone
    if payload.facebook_url is not None:
        cp.facebook_url = payload.facebook_url
    if payload.description is not None:
        cp.description = payload.description
    if payload.opening_hours is not None:
        cp.opening_hours_json = json.dumps(payload.opening_hours, ensure_ascii=False)
    if payload.service_radius_km is not None:
        cp.service_radius_km = payload.service_radius_km
    if payload.status is not None:
        cp.status = payload.status
    if payload.materials is not None:
        for old in list(cp.materials):
            db.delete(old)
        db.flush()
        for m_in in payload.materials:
            db.add(
                CollectionMaterial(
                    collection_point_id=cp.id,
                    material_id=m_in.material_id,
                    accepts_material=m_in.accepts_material,
                    indicative_price=m_in.indicative_price,
                    reward_rate=m_in.reward_rate,
                    min_weight=m_in.min_weight,
                    max_weight=m_in.max_weight,
                )
            )
    db.commit()
    return get_collection_point(db, cp.id)


def serialize_request(req: CollectionRequest) -> dict[str, Any]:
    tx = None
    if req.transaction:
        tx = {
            "id": req.transaction.id,
            "status": req.transaction.status,
            "actual_weight": req.transaction.actual_weight,
            "total_coins": req.transaction.total_coins,
            "verified_at": req.transaction.verified_at,
            "completed_at": req.transaction.completed_at,
            "items": [
                {
                    "id": item.id,
                    "material_id": item.material_id,
                    "material_code": item.material.material_code if item.material else "",
                    "material_name": item.material.material_name if item.material else "",
                    "actual_weight": item.actual_weight,
                    "coin_rate": item.coin_rate,
                    "earned_coins": item.earned_coins,
                }
                for item in req.transaction.items
            ],
        }
    return {
        "id": req.id,
        "user_id": req.user_id,
        "user_name": req.user.full_name if req.user else None,
        "collection_point_id": req.collection_point_id,
        "collection_point_name": req.collection_point.name if req.collection_point else None,
        "delivery_method": req.delivery_method,
        "pickup_address": req.pickup_address,
        "scheduled_at": req.scheduled_at,
        "status": req.status,
        "image_url": req.image_url,
        "estimated_note": req.estimated_note,
        "created_at": req.created_at,
        "items": [
            {
                "id": i.id,
                "material_id": i.material_id,
                "material_code": i.material.material_code if i.material else "",
                "material_name": i.material.material_name if i.material else "",
                "estimated_weight": i.estimated_weight,
                "note": i.note,
            }
            for i in req.items
        ],
        "transaction": tx,
    }


def _load_request(db: Session, request_id: int) -> CollectionRequest:
    req = db.execute(
        select(CollectionRequest)
        .options(
            selectinload(CollectionRequest.user),
            selectinload(CollectionRequest.collection_point).selectinload(CollectionPoint.materials),
            selectinload(CollectionRequest.items).selectinload(CollectionRequestItem.material),
            selectinload(CollectionRequest.transaction)
            .selectinload(RecyclingTransaction.items)
            .selectinload(RecyclingItem.material),
        )
        .where(CollectionRequest.id == request_id)
    ).scalar_one_or_none()
    if not req:
        raise AppException("Collection request not found", status_code=status.HTTP_404_NOT_FOUND)
    return req


def create_collection_request(db: Session, user: User, payload: CollectionRequestCreate) -> dict[str, Any]:
    cp = db.execute(
        select(CollectionPoint)
        .options(selectinload(CollectionPoint.materials))
        .where(CollectionPoint.id == payload.collection_point_id)
    ).scalar_one_or_none()
    if not cp or cp.verification_status != "VERIFIED" or cp.status != "ACTIVE":
        raise AppException(
            "Collection point is not available or not verified",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    if payload.delivery_method == "PICKUP":
        if not payload.pickup_address:
            raise AppException(
                "Pickup address is required for PICKUP delivery method",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        if payload.pickup_latitude is not None and payload.pickup_longitude is not None:
            dist = haversine_km(cp.latitude, cp.longitude, payload.pickup_latitude, payload.pickup_longitude)
            if dist > cp.service_radius_km:
                raise AppException(
                    f"Pickup address is outside collector service radius ({cp.service_radius_km} km)",
                    status_code=status.HTTP_400_BAD_REQUEST,
                )

    accepted_ids = {cm.material_id for cm in cp.materials if cm.accepts_material}
    for item in payload.items:
        if item.material_id not in accepted_ids:
            raise AppException(
                f"Collection point does not accept material_id {item.material_id}",
                status_code=status.HTTP_400_BAD_REQUEST,
            )

    req = CollectionRequest(
        user_id=user.id,
        collection_point_id=cp.id,
        delivery_method=payload.delivery_method,
        pickup_address=payload.pickup_address,
        pickup_latitude=payload.pickup_latitude,
        pickup_longitude=payload.pickup_longitude,
        scheduled_at=payload.scheduled_at,
        status="PENDING",
        image_url=payload.image_url,
        estimated_note=payload.estimated_note,
    )
    db.add(req)
    db.flush()

    for item in payload.items:
        db.add(
            CollectionRequestItem(
                request_id=req.id,
                material_id=item.material_id,
                estimated_weight=item.estimated_weight,
                note=item.note,
            )
        )

    db.add(
        Notification(
            user_id=cp.collector_user_id,
            type="COLLECTION",
            title="Yêu cầu thu gom mới",
            content=f"{user.full_name} vừa gửi yêu cầu giao rác tới {cp.name}.",
            reference_type="COLLECTION_REQUEST",
            reference_id=req.id,
        )
    )
    db.commit()
    return serialize_request(_load_request(db, req.id))


def list_requests_for_user(db: Session, user: User) -> list[dict[str, Any]]:
    reqs = db.execute(
        select(CollectionRequest)
        .options(
            selectinload(CollectionRequest.user),
            selectinload(CollectionRequest.collection_point),
            selectinload(CollectionRequest.items).selectinload(CollectionRequestItem.material),
            selectinload(CollectionRequest.transaction)
            .selectinload(RecyclingTransaction.items)
            .selectinload(RecyclingItem.material),
        )
        .where(CollectionRequest.user_id == user.id)
        .order_by(CollectionRequest.created_at.desc())
    ).scalars().all()
    return [serialize_request(r) for r in reqs]


def list_requests_for_collector(db: Session, collector: User) -> list[dict[str, Any]]:
    point_ids = db.execute(
        select(CollectionPoint.id).where(CollectionPoint.collector_user_id == collector.id)
    ).scalars().all()
    if not point_ids:
        return []
    reqs = db.execute(
        select(CollectionRequest)
        .options(
            selectinload(CollectionRequest.user),
            selectinload(CollectionRequest.collection_point),
            selectinload(CollectionRequest.items).selectinload(CollectionRequestItem.material),
            selectinload(CollectionRequest.transaction)
            .selectinload(RecyclingTransaction.items)
            .selectinload(RecyclingItem.material),
        )
        .where(CollectionRequest.collection_point_id.in_(point_ids))
        .order_by(CollectionRequest.created_at.desc())
    ).scalars().all()
    return [serialize_request(r) for r in reqs]


def get_request_detail(db: Session, request_id: int, user: User) -> dict[str, Any]:
    req = _load_request(db, request_id)
    is_owner = req.user_id == user.id
    is_point_collector = req.collection_point and req.collection_point.collector_user_id == user.id
    is_admin = "ADMIN" in user.role_names
    if not (is_owner or is_point_collector or is_admin):
        raise AppException("Forbidden", status_code=status.HTTP_403_FORBIDDEN)
    return serialize_request(req)


def cancel_request(db: Session, request_id: int, user: User) -> dict[str, Any]:
    req = _load_request(db, request_id)
    if req.user_id != user.id and "ADMIN" not in user.role_names:
        raise AppException("Forbidden", status_code=status.HTTP_403_FORBIDDEN)
    validate_collection_transition(req.status, "CANCELLED")
    req.status = "CANCELLED"
    if req.collection_point and req.collection_point.collector_user_id != user.id:
        db.add(
            Notification(
                user_id=req.collection_point.collector_user_id,
                type="COLLECTION",
                title="Yêu cầu thu gom đã bị hủy",
                content=f"Người dùng đã hủy yêu cầu giao rác #{req.id}.",
                reference_type="COLLECTION_REQUEST",
                reference_id=req.id,
            )
        )
    db.commit()
    return serialize_request(_load_request(db, req.id))


def _assert_collector_owns_request(req: CollectionRequest, collector: User) -> None:
    if not req.collection_point or req.collection_point.collector_user_id != collector.id:
        raise AppException(
            "You do not manage this collection point",
            status_code=status.HTTP_403_FORBIDDEN,
        )


def collector_accept_request(db: Session, request_id: int, collector: User) -> dict[str, Any]:
    req = _load_request(db, request_id)
    _assert_collector_owns_request(req, collector)
    validate_collection_transition(req.status, "ACCEPTED")
    req.status = "ACCEPTED"
    db.add(
        Notification(
            user_id=req.user_id,
            type="COLLECTION",
            title="Yêu cầu đã được tiếp nhận",
            content=f"Đơn vị thu gom đã chấp nhận yêu cầu #{req.id}.",
            reference_type="COLLECTION_REQUEST",
            reference_id=req.id,
        )
    )
    db.commit()
    return serialize_request(_load_request(db, req.id))


def collector_reject_request(db: Session, request_id: int, collector: User) -> dict[str, Any]:
    req = _load_request(db, request_id)
    _assert_collector_owns_request(req, collector)
    validate_collection_transition(req.status, "REJECTED")
    req.status = "REJECTED"
    db.add(
        Notification(
            user_id=req.user_id,
            type="COLLECTION",
            title="Yêu cầu bị từ chối",
            content=f"Yêu cầu #{req.id} không thể tiếp nhận lúc này.",
            reference_type="COLLECTION_REQUEST",
            reference_id=req.id,
        )
    )
    db.commit()
    return serialize_request(_load_request(db, req.id))


def confirm_weight(
    db: Session, request_id: int, collector: User, payload: ConfirmWeightRequest
) -> dict[str, Any]:
    req = _load_request(db, request_id)
    _assert_collector_owns_request(req, collector)
    validate_collection_transition(req.status, "WEIGHT_CONFIRMED")

    rate_by_material = {
        cm.material_id: cm.reward_rate for cm in req.collection_point.materials if cm.accepts_material
    }

    tx = req.transaction
    if not tx:
        tx = RecyclingTransaction(
            request_id=req.id,
            collector_user_id=collector.id,
            status="WEIGHT_CONFIRMED",
        )
        db.add(tx)
        db.flush()
    else:
        for old_item in list(tx.items):
            db.delete(old_item)
        db.flush()

    total_weight = 0.0
    total_coins = 0
    for item_in in payload.items:
        if item_in.material_id not in rate_by_material:
            raise AppException(
                f"Material {item_in.material_id} is not configured at this collection point",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        rate = rate_by_material[item_in.material_id]
        earned = max(1, int(round(item_in.actual_weight * rate)))
        total_weight += item_in.actual_weight
        total_coins += earned
        db.add(
            RecyclingItem(
                transaction_id=tx.id,
                material_id=item_in.material_id,
                actual_weight=item_in.actual_weight,
                coin_rate=rate,
                earned_coins=earned,
            )
        )

    tx.actual_weight = round(total_weight, 3)
    tx.total_coins = total_coins
    tx.status = "WEIGHT_CONFIRMED"
    tx.verified_at = datetime.now(timezone.utc)
    req.status = "WEIGHT_CONFIRMED"
    db.add(
        Notification(
            user_id=req.user_id,
            type="COLLECTION",
            title="Đã xác nhận khối lượng rác",
            content=f"Yêu cầu #{req.id} đã cân thực tế {tx.actual_weight} kg (dự kiến +{tx.total_coins} Xu Xanh).",
            reference_type="COLLECTION_REQUEST",
            reference_id=req.id,
        )
    )
    db.commit()
    return serialize_request(_load_request(db, req.id))


def complete_transaction(db: Session, request_id: int, collector: User) -> dict[str, Any]:
    req = _load_request(db, request_id)
    _assert_collector_owns_request(req, collector)

    # Idempotency guard (BR-05, TC-10): if already COMPLETED, return safely without double-crediting
    if req.status == "COMPLETED" and req.transaction and req.transaction.status == "COMPLETED":
        return serialize_request(req)

    validate_collection_transition(req.status, "COMPLETED")
    tx = req.transaction
    if not tx or tx.total_coins <= 0:
        raise AppException(
            "Actual weight must be confirmed before completing transaction",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    idem_key = f"recycling-tx-{tx.id}"
    existing_coin_tx = db.execute(
        select(CoinTransaction).where(CoinTransaction.idempotency_key == idem_key)
    ).scalar_one_or_none()
    if existing_coin_tx:
        req.status = "COMPLETED"
        tx.status = "COMPLETED"
        db.commit()
        return serialize_request(_load_request(db, req.id))

    wallet = db.execute(
        select(Wallet).where(Wallet.user_id == req.user_id).with_for_update()
    ).scalar_one_or_none()
    if not wallet:
        wallet = Wallet(user_id=req.user_id, balance=0)
        db.add(wallet)
        db.flush()

    balance_before = wallet.balance
    balance_after = balance_before + tx.total_coins
    wallet.balance = balance_after

    db.add(
        CoinTransaction(
            wallet_id=wallet.id,
            transaction_type="EARN",
            amount=tx.total_coins,
            balance_before=balance_before,
            balance_after=balance_after,
            reference_type="RECYCLING_TRANSACTION",
            reference_id=tx.id,
            idempotency_key=idem_key,
            description=f"Thưởng tái chế từ yêu cầu #{req.id} ({tx.actual_weight} kg)",
        )
    )

    tx.status = "COMPLETED"
    tx.completed_at = datetime.now(timezone.utc)
    req.status = "COMPLETED"

    db.add(
        Notification(
            user_id=req.user_id,
            type="COIN",
            title="Nhận Xu Xanh thành công!",
            content=f"Bạn đã nhận +{tx.total_coins} Xu Xanh từ giao dịch tái chế #{req.id}.",
            reference_type="RECYCLING_TRANSACTION",
            reference_id=tx.id,
        )
    )
    db.commit()
    return serialize_request(_load_request(db, req.id))
