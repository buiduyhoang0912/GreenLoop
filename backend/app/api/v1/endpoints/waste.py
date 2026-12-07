from typing import Optional
from fastapi import APIRouter, Depends, File, Query, UploadFile, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.dependencies.auth import get_current_user
from app.models.auth import User
from app.schemas.common import ok
from app.schemas.waste import ScanConfirmRequest, ScanFeedbackRequest
from app.services import waste_service

router = APIRouter(tags=["AI Waste Recognition & Guides"])


@router.post("/ai/scans", status_code=status.HTTP_201_CREATED)
async def create_ai_scan(
    image: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    data = await waste_service.process_ai_scan(db, current_user, image)
    return ok(data, "AI scan completed")


@router.get("/ai/scans")
def list_scans(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return ok(waste_service.list_user_scans(db, current_user.id))


@router.get("/ai/scans/{scan_id}")
def get_scan(
    scan_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return ok(waste_service.get_scan_detail(db, scan_id, current_user))


@router.post("/ai/scans/{scan_id}/confirm")
def confirm_scan(
    scan_id: int,
    payload: ScanConfirmRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return ok(waste_service.confirm_scan(db, scan_id, current_user, payload), "Scan result confirmed")


@router.post("/ai/scans/{scan_id}/feedback")
def feedback_scan(
    scan_id: int,
    payload: ScanFeedbackRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return ok(waste_service.submit_scan_feedback(db, scan_id, current_user, payload), "Feedback submitted")


@router.get("/waste/categories")
def get_categories(db: Session = Depends(get_db)):
    return ok(waste_service.list_categories(db))


@router.get("/waste/materials")
def get_materials(
    category_id: Optional[int] = Query(default=None),
    db: Session = Depends(get_db),
):
    return ok(waste_service.list_materials(db, category_id=category_id))


@router.get("/waste/materials/{material_id}/guide")
def get_material_guide(material_id: int, db: Session = Depends(get_db)):
    return ok(waste_service.get_material_guide(db, material_id))
