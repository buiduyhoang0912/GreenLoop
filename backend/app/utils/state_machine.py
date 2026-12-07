from fastapi import status
from app.core.exceptions import AppException

# Strict recycling collection state machine (Blueprint Section 9.1)
ALLOWED_COLLECTION_TRANSITIONS: dict[str, set[str]] = {
    "PENDING": {"ACCEPTED", "REJECTED", "CANCELLED"},
    "ACCEPTED": {"SCHEDULED", "RECEIVED", "WEIGHT_CONFIRMED", "CANCELLED"},
    "SCHEDULED": {"RECEIVED", "WEIGHT_CONFIRMED", "CANCELLED"},
    "RECEIVED": {"WEIGHT_CONFIRMED", "DISPUTED"},
    "WEIGHT_CONFIRMED": {"COMPLETED", "DISPUTED"},
    "COMPLETED": set(),
    "REJECTED": set(),
    "CANCELLED": set(),
    "DISPUTED": {"COMPLETED", "CANCELLED"},
}


def validate_collection_transition(current_status: str, next_status: str) -> None:
    allowed = ALLOWED_COLLECTION_TRANSITIONS.get(current_status, set())
    if next_status not in allowed:
        raise AppException(
            message=f"Invalid status transition from {current_status} to {next_status}",
            status_code=status.HTTP_400_BAD_REQUEST,
        )
