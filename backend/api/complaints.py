from fastapi import APIRouter, status
from schemas.complaint import (
    ComplaintSubmissionRequest,
    ComplaintSubmissionResponse,
)
from services.complaint_service import create_temporary_complaint_ack

router = APIRouter(prefix="/complaints", tags=["Complaints"])


@router.post(
    "/submit",
    response_model=ComplaintSubmissionResponse,
    status_code=status.HTTP_201_CREATED,
)
def submit_complaint(
    payload: ComplaintSubmissionRequest,
) -> ComplaintSubmissionResponse:
    """
    Validate incoming complaint submission and return a temporary Phase-1
    acknowledgement without persisting to a database or exposing personal data.
    """
    return create_temporary_complaint_ack(payload)
