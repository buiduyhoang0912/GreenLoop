from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.dependencies.auth import require_roles
from app.models.auth import User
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
from app.schemas.common import ok
from app.schemas.marketplace import ProductStatusUpdate
from app.schemas.wallet import RewardCreate, RewardUpdate
from app.services import admin_service, collection_service, community_service, marketplace_service, wallet_service

router = APIRouter(prefix="/admin", tags=["Admin Dashboard"])

ALL_ADMIN_ROLES = ("ADMIN", "SUPER_ADMIN", "SYSTEM_ADMIN", "WASTE_MANAGER", "MODERATOR")
CORE_ADMIN_ROLES = ("ADMIN", "SUPER_ADMIN", "SYSTEM_ADMIN")
WASTE_ADMIN_ROLES = ("ADMIN", "SUPER_ADMIN", "WASTE_MANAGER")
MOD_ADMIN_ROLES = ("ADMIN", "SUPER_ADMIN", "MODERATOR")


@router.get("/dashboard")
def get_dashboard(
    _: User = Depends(require_roles(*ALL_ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    return ok(admin_service.get_dashboard_stats(db))


@router.get("/analytics")
def get_analytics(
    _: User = Depends(require_roles(*ALL_ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    return ok(admin_service.get_analytics_overview(db))


@router.get("/users")
def list_users(
    _: User = Depends(require_roles(*ALL_ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    return ok(admin_service.list_users(db))


@router.get("/users/{user_id}/activity")
def get_user_activity(
    user_id: int,
    _: User = Depends(require_roles(*ALL_ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    return ok(admin_service.get_user_activity(db, user_id))


@router.patch("/users/{user_id}/status")
def update_user_status(
    user_id: int,
    payload: UserStatusUpdate,
    admin: User = Depends(require_roles(*CORE_ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    return ok(admin_service.update_user_status(db, admin, user_id, payload), "User status updated")


@router.patch("/users/{user_id}/roles")
def update_user_roles(
    user_id: int,
    payload: UserRolesUpdate,
    admin: User = Depends(require_roles("ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
):
    return ok(admin_service.update_user_roles(db, admin, user_id, payload), "User roles updated")


@router.get("/collectors")
def list_collectors(
    _: User = Depends(require_roles(*ALL_ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    return ok(admin_service.list_collectors(db))


@router.patch("/collectors/{collector_id}/verify")
def verify_collector(
    collector_id: int,
    payload: VerifyActionRequest,
    admin: User = Depends(require_roles(*WASTE_ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    return ok(admin_service.verify_collector(db, admin, collector_id, payload), "Collector verification updated")


@router.get("/collection-points")
def list_all_collection_points(
    _: User = Depends(require_roles(*ALL_ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    return ok(collection_service.list_collection_points(db, include_unverified=True))


@router.post("/collection-points", status_code=status.HTTP_201_CREATED)
def admin_create_collection_point(
    payload: AdminCreatePointRequest,
    admin: User = Depends(require_roles(*WASTE_ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    return ok(admin_service.admin_create_collection_point(db, admin, payload), "Collection point created")


@router.patch("/collection-points/{point_id}/verify")
def verify_collection_point(
    point_id: int,
    payload: VerifyActionRequest,
    admin: User = Depends(require_roles(*WASTE_ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    return ok(admin_service.verify_collection_point(db, admin, point_id, payload), "Collection point verified")


@router.patch("/collection-points/{point_id}/status")
def update_collection_point_status(
    point_id: int,
    payload: PointStatusUpdate,
    admin: User = Depends(require_roles(*WASTE_ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    return ok(admin_service.update_collection_point_status(db, admin, point_id, payload), "Point status updated")


@router.get("/recycler-performance")
def get_recycler_performance(
    _: User = Depends(require_roles(*ALL_ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    return ok(admin_service.get_recycler_performance(db))


@router.get("/waste-materials")
def list_waste_materials_admin(
    _: User = Depends(require_roles(*ALL_ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    return ok(admin_service.list_waste_materials_admin(db))


@router.post("/waste-materials", status_code=status.HTTP_201_CREATED)
def create_waste_material(
    payload: WasteMaterialCreate,
    admin: User = Depends(require_roles(*WASTE_ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    return ok(admin_service.create_waste_material(db, admin, payload), "Waste material created")


@router.patch("/waste-materials/{material_id}")
def update_waste_material(
    material_id: int,
    payload: WasteMaterialUpdate,
    admin: User = Depends(require_roles(*WASTE_ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    return ok(admin_service.update_waste_material(db, admin, material_id, payload), "Waste material updated")


@router.get("/waste-intelligence")
def get_waste_intelligence(
    _: User = Depends(require_roles(*ALL_ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    return ok(admin_service.get_waste_intelligence(db))


@router.post("/sorting-guides", status_code=status.HTTP_201_CREATED)
def create_sorting_guide(
    payload: SortingGuideCreate,
    admin: User = Depends(require_roles(*WASTE_ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    return ok(admin_service.create_sorting_guide(db, admin, payload), "Sorting guide created")


@router.get("/ai-scans")
def list_ai_scans_admin(
    _: User = Depends(require_roles(*ALL_ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    return ok(admin_service.list_ai_scans_admin(db))


@router.patch("/ai-scans/{scan_id}/correct")
def correct_ai_scan(
    scan_id: int,
    payload: AIScanCorrectionRequest,
    admin: User = Depends(require_roles(*WASTE_ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    return ok(admin_service.correct_ai_scan(db, admin, scan_id, payload), "AI scan corrected")


@router.get("/products")
def list_all_products(
    _: User = Depends(require_roles(*ALL_ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    return ok(marketplace_service.list_products(db, include_all_statuses=True))


@router.patch("/products/{product_id}/status")
def admin_update_product_status(
    product_id: int,
    payload: ProductStatusUpdate,
    admin: User = Depends(require_roles(*MOD_ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    return ok(marketplace_service.update_product_status(db, product_id, admin, payload), "Product status updated")


@router.get("/posts")
def list_all_posts(
    admin: User = Depends(require_roles(*ALL_ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    return ok(community_service.list_posts(db, current_user=admin, include_hidden=True))


@router.get("/collection-requests")
def list_collection_requests_admin(
    _: User = Depends(require_roles(*ALL_ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    return ok(admin_service.list_collection_requests_admin(db))


@router.patch("/collection-requests/{request_id}/status")
def admin_update_collection_request_status(
    request_id: int,
    payload: AdminCollectionRequestStatusUpdate,
    admin: User = Depends(require_roles(*WASTE_ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    return ok(
        admin_service.admin_update_collection_request_status(db, admin, request_id, payload),
        "Collection request updated",
    )


@router.get("/recycling-transactions")
def list_recycling_transactions(
    _: User = Depends(require_roles(*ALL_ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    return ok(admin_service.list_recycling_transactions(db))


@router.get("/rewards")
def list_all_rewards(
    _: User = Depends(require_roles(*ALL_ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    return ok(wallet_service.list_rewards(db, include_inactive=True))


@router.post("/rewards", status_code=status.HTTP_201_CREATED)
def create_reward(
    payload: RewardCreate,
    admin: User = Depends(require_roles(*CORE_ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    return ok(admin_service.create_reward(db, admin, payload), "Reward created")


@router.patch("/rewards/{reward_id}")
def update_reward(
    reward_id: int,
    payload: RewardUpdate,
    admin: User = Depends(require_roles(*CORE_ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    return ok(admin_service.update_reward(db, admin, reward_id, payload), "Reward updated")


@router.get("/coin-overview")
def get_coin_overview(
    _: User = Depends(require_roles(*ALL_ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    return ok(admin_service.get_coin_overview_admin(db))


@router.post("/coins/adjust")
def adjust_coins(
    payload: AdminCoinAdjustRequest,
    admin: User = Depends(require_roles(*CORE_ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    return ok(admin_service.admin_adjust_coins(db, admin, payload), "Coins adjusted")


@router.get("/reports")
def list_reports(
    _: User = Depends(require_roles(*ALL_ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    return ok(admin_service.list_reports(db))


@router.patch("/reports/{report_id}")
def update_report(
    report_id: int,
    payload: ReportStatusUpdate,
    admin: User = Depends(require_roles(*MOD_ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    return ok(admin_service.update_report_status(db, admin, report_id, payload), "Report updated")


@router.post("/notifications/broadcast")
def broadcast_notification(
    payload: AdminBroadcastNotificationRequest,
    admin: User = Depends(require_roles(*CORE_ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    return ok(admin_service.broadcast_notification(db, admin, payload), "Broadcast sent")


@router.get("/notifications/history")
def list_broadcast_history(
    _: User = Depends(require_roles(*ALL_ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    return ok(admin_service.list_broadcast_history(db))


@router.get("/audit-logs")
def list_audit_logs(
    _: User = Depends(require_roles(*CORE_ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    return ok(admin_service.list_audit_logs(db))


@router.get("/settings")
def get_system_settings(
    _: User = Depends(require_roles(*ALL_ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    return ok(admin_service.get_system_settings(db))


@router.patch("/settings")
def update_system_settings(
    payload: AdminSettingsUpdate,
    admin: User = Depends(require_roles(*CORE_ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    return ok(admin_service.update_system_settings(db, admin, payload), "Settings updated")
