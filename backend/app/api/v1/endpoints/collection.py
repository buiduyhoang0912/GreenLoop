from typing import Optional
from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.database import get_db
from app.dependencies.auth import get_current_user, require_roles, require_verified_collector
from app.models.auth import User
from app.models.collection import CollectionMaterial, CollectionPoint
from app.schemas.collection import (
    CollectionPointCreate,
    CollectionPointUpdate,
    CollectionRequestCreate,
    ConfirmWeightRequest,
)
from app.schemas.common import ok
from app.services import collection_service

router = APIRouter(tags=["Collection Points & Recycling Workflow"])


@router.get("/collection-points")
def list_points(
    material: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    return ok(collection_service.list_collection_points(db, material_code=material))


@router.get("/collection-points/nearby")
def nearby_points(
    lat: float = Query(..., ge=-90, le=90),
    lng: float = Query(..., ge=-180, le=180),
    radius: int = Query(default=10000, ge=100, le=200000),
    material: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    return ok(
        collection_service.find_nearby_collection_points(
            db, lat=lat, lng=lng, radius_meters=radius, material_code=material
        )
    )


@router.get("/collection-points/nearby-by-address")
async def nearby_points_by_address(
    address: str = Query(..., min_length=2),
    radius: int = Query(default=50000, ge=100, le=500000),
    material: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    data = await collection_service.find_nearby_by_address(
        db, address=address, radius_meters=radius, material_code=material
    )
    return ok(data)


@router.get("/collection-points/{point_id}")
def get_point(point_id: int, db: Session = Depends(get_db)):
    return ok(collection_service.get_collection_point(db, point_id))


@router.get("/collection-points/{point_id}/materials")
def get_point_materials(point_id: int, db: Session = Depends(get_db)):
    point = collection_service.get_collection_point(db, point_id)
    return ok(point["materials"])


@router.get("/collector/collection-points")
def list_my_points(
    collector: User = Depends(require_roles("COLLECTOR", "ADMIN")),
    db: Session = Depends(get_db),
):
    pts = db.execute(
        select(CollectionPoint)
        .options(selectinload(CollectionPoint.materials).selectinload(CollectionMaterial.material))
        .where(CollectionPoint.collector_user_id == collector.id)
    ).scalars().all()
    return ok([collection_service.serialize_collection_point(p) for p in pts])


@router.post("/collector/collection-points", status_code=status.HTTP_201_CREATED)
def create_point(
    payload: CollectionPointCreate,
    collector: User = Depends(require_roles("COLLECTOR", "ADMIN")),
    db: Session = Depends(get_db),
):
    return ok(collection_service.create_collection_point(db, collector, payload), "Collection point created (pending verification)")


@router.patch("/collector/collection-points/{point_id}")
def update_point(
    point_id: int,
    payload: CollectionPointUpdate,
    collector: User = Depends(require_roles("COLLECTOR", "ADMIN")),
    db: Session = Depends(get_db),
):
    return ok(collection_service.update_collection_point(db, point_id, collector, payload), "Collection point updated")


@router.post("/collection-requests", status_code=status.HTTP_201_CREATED)
def create_request(
    payload: CollectionRequestCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return ok(collection_service.create_collection_request(db, current_user, payload), "Collection request created")


@router.get("/collection-requests")
def list_my_requests(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return ok(collection_service.list_requests_for_user(db, current_user))


@router.get("/collection-requests/{request_id}")
def get_request(
    request_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return ok(collection_service.get_request_detail(db, request_id, current_user))


@router.patch("/collection-requests/{request_id}/cancel")
def cancel_request(
    request_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return ok(collection_service.cancel_request(db, request_id, current_user), "Collection request cancelled")


@router.get("/collector/requests")
def list_collector_requests(
    collector: User = Depends(require_verified_collector),
    db: Session = Depends(get_db),
):
    return ok(collection_service.list_requests_for_collector(db, collector))


@router.patch("/collector/requests/{request_id}/accept")
def accept_request(
    request_id: int,
    collector: User = Depends(require_verified_collector),
    db: Session = Depends(get_db),
):
    return ok(collection_service.collector_accept_request(db, request_id, collector), "Request accepted")


@router.patch("/collector/requests/{request_id}/reject")
def reject_request(
    request_id: int,
    collector: User = Depends(require_verified_collector),
    db: Session = Depends(get_db),
):
    return ok(collection_service.collector_reject_request(db, request_id, collector), "Request rejected")


@router.post("/collector/requests/{request_id}/confirm-weight")
def confirm_weight(
    request_id: int,
    payload: ConfirmWeightRequest,
    collector: User = Depends(require_verified_collector),
    db: Session = Depends(get_db),
):
    return ok(collection_service.confirm_weight(db, request_id, collector, payload), "Actual weight confirmed")


@router.post("/collector/requests/{request_id}/complete")
def complete_request(
    request_id: int,
    collector: User = Depends(require_verified_collector),
    db: Session = Depends(get_db),
):
    return ok(collection_service.complete_transaction(db, request_id, collector), "Recycling transaction completed")
