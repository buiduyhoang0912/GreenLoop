from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.dependencies.auth import get_current_user
from app.models.auth import User
from app.schemas.common import ok
from app.services import wallet_service

router = APIRouter(tags=["Wallet & Rewards"])


@router.get("/wallet")
def get_wallet(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return ok(wallet_service.get_wallet_summary(db, current_user))


@router.get("/wallet/transactions")
def get_wallet_transactions(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return ok(wallet_service.list_wallet_transactions(db, current_user))


@router.get("/rewards")
def list_rewards(db: Session = Depends(get_db)):
    return ok(wallet_service.list_rewards(db))


@router.get("/rewards/{reward_id}")
def get_reward(reward_id: int, db: Session = Depends(get_db)):
    return ok(wallet_service.get_reward(db, reward_id))


@router.post("/rewards/{reward_id}/redeem")
def redeem_reward(
    reward_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return ok(wallet_service.redeem_reward(db, current_user, reward_id), "Reward redeemed successfully")


@router.get("/my-vouchers")
def my_vouchers(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return ok(wallet_service.list_my_vouchers(db, current_user))
