from datetime import datetime, timedelta, timezone
from typing import Any
import uuid
from fastapi import status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.exceptions import AppException
from app.models.auth import User
from app.models.chat import Notification
from app.models.wallet import CoinTransaction, Reward, RewardRedemption, Wallet


def get_or_create_wallet(db: Session, user_id: int) -> Wallet:
    wallet = db.execute(select(Wallet).where(Wallet.user_id == user_id)).scalar_one_or_none()
    if not wallet:
        wallet = Wallet(user_id=user_id, balance=0)
        db.add(wallet)
        db.commit()
        db.refresh(wallet)
    return wallet


def get_wallet_summary(db: Session, user: User) -> dict[str, Any]:
    wallet = get_or_create_wallet(db, user.id)
    return {
        "id": wallet.id,
        "user_id": wallet.user_id,
        "balance": wallet.balance,
        "updated_at": wallet.updated_at,
    }


def list_wallet_transactions(db: Session, user: User) -> list[dict[str, Any]]:
    wallet = get_or_create_wallet(db, user.id)
    txs = db.execute(
        select(CoinTransaction)
        .where(CoinTransaction.wallet_id == wallet.id)
        .order_by(CoinTransaction.created_at.desc())
    ).scalars().all()
    return [
        {
            "id": t.id,
            "wallet_id": t.wallet_id,
            "transaction_type": t.transaction_type,
            "amount": t.amount,
            "balance_before": t.balance_before,
            "balance_after": t.balance_after,
            "reference_type": t.reference_type,
            "reference_id": t.reference_id,
            "idempotency_key": t.idempotency_key,
            "description": t.description,
            "created_at": t.created_at,
        }
        for t in txs
    ]


def list_rewards(db: Session, include_inactive: bool = False) -> list[dict[str, Any]]:
    stmt = select(Reward)
    if not include_inactive:
        stmt = stmt.where(Reward.status == "ACTIVE")
    rewards = db.execute(stmt.order_by(Reward.coin_cost.asc())).scalars().all()
    return [
        {
            "id": r.id,
            "name": r.name,
            "description": r.description,
            "image_url": r.image_url,
            "coin_cost": r.coin_cost,
            "quantity_available": r.quantity_available,
            "status": r.status,
            "valid_from": r.valid_from,
            "valid_until": r.valid_until,
        }
        for r in rewards
    ]


def get_reward(db: Session, reward_id: int) -> dict[str, Any]:
    r = db.execute(select(Reward).where(Reward.id == reward_id)).scalar_one_or_none()
    if not r:
        raise AppException("Reward not found", status_code=status.HTTP_404_NOT_FOUND)
    return {
        "id": r.id,
        "name": r.name,
        "description": r.description,
        "image_url": r.image_url,
        "coin_cost": r.coin_cost,
        "quantity_available": r.quantity_available,
        "status": r.status,
        "valid_from": r.valid_from,
        "valid_until": r.valid_until,
    }


def redeem_reward(db: Session, user: User, reward_id: int) -> dict[str, Any]:
    try:
        wallet = db.execute(
            select(Wallet).where(Wallet.user_id == user.id).with_for_update()
        ).scalar_one_or_none()
        if not wallet:
            wallet = Wallet(user_id=user.id, balance=0)
            db.add(wallet)
            db.flush()

        reward = db.execute(
            select(Reward).where(Reward.id == reward_id).with_for_update()
        ).scalar_one_or_none()
        if not reward or reward.status != "ACTIVE":
            raise AppException("Reward is not available", status_code=status.HTTP_404_NOT_FOUND)

        now = datetime.now(timezone.utc)
        if reward.valid_until:
            valid_until = (
                reward.valid_until.replace(tzinfo=timezone.utc)
                if reward.valid_until.tzinfo is None
                else reward.valid_until
            )
            if now > valid_until:
                raise AppException("Reward has expired", status_code=status.HTTP_400_BAD_REQUEST)

        if reward.quantity_available <= 0:
            raise AppException("Reward is out of stock", status_code=status.HTTP_400_BAD_REQUEST)

        if wallet.balance < reward.coin_cost:
            raise AppException("Insufficient Green Coins balance", status_code=status.HTTP_400_BAD_REQUEST)

        balance_before = wallet.balance
        balance_after = balance_before - reward.coin_cost
        wallet.balance = balance_after
        reward.quantity_available -= 1

        coin_tx = CoinTransaction(
            wallet_id=wallet.id,
            transaction_type="REDEEM",
            amount=-reward.coin_cost,
            balance_before=balance_before,
            balance_after=balance_after,
            reference_type="REWARD",
            reference_id=reward.id,
            idempotency_key=f"redeem-{user.id}-{reward.id}-{uuid.uuid4().hex}",
            description=f"Đổi thưởng: {reward.name}",
        )
        db.add(coin_tx)
        db.flush()

        voucher_code = f"GL-{uuid.uuid4().hex[:10].upper()}"
        redemption = RewardRedemption(
            user_id=user.id,
            reward_id=reward.id,
            coin_transaction_id=coin_tx.id,
            voucher_code=voucher_code,
            status="ACTIVE",
            expires_at=reward.valid_until or (now + timedelta(days=90)),
        )
        db.add(redemption)
        db.add(
            Notification(
                user_id=user.id,
                type="REWARD",
                title="Đổi voucher thành công",
                content=f"Bạn đã đổi thành công '{reward.name}'. Mã voucher: {voucher_code}",
                reference_type="REWARD_REDEMPTION",
                reference_id=reward.id,
            )
        )
        db.commit()
        db.refresh(redemption)
        return {
            "id": redemption.id,
            "user_id": redemption.user_id,
            "reward_id": redemption.reward_id,
            "reward_name": reward.name,
            "coin_cost": reward.coin_cost,
            "voucher_code": redemption.voucher_code,
            "status": redemption.status,
            "redeemed_at": redemption.redeemed_at,
            "expires_at": redemption.expires_at,
        }
    except AppException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise


def list_my_vouchers(db: Session, user: User) -> list[dict[str, Any]]:
    redemptions = db.execute(
        select(RewardRedemption)
        .options(selectinload(RewardRedemption.reward))
        .where(RewardRedemption.user_id == user.id)
        .order_by(RewardRedemption.redeemed_at.desc())
    ).scalars().all()
    return [
        {
            "id": r.id,
            "user_id": r.user_id,
            "reward_id": r.reward_id,
            "reward_name": r.reward.name if r.reward else "Reward",
            "coin_cost": r.reward.coin_cost if r.reward else 0,
            "voucher_code": r.voucher_code,
            "status": r.status,
            "redeemed_at": r.redeemed_at,
            "expires_at": r.expires_at,
        }
        for r in redemptions
    ]
