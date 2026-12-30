from fastapi import APIRouter, BackgroundTasks, Depends, Request, status
from sqlalchemy.orm import Session
from api.dependencies import (
    get_current_user,
    require_csrf,
)
from config.settings import Settings, get_settings
from db.session import get_db
from models.user import User
from schemas.auth import OtpDispatchResponse
from schemas.complaint import (
    ClassificationNotice, TextClassification, TextClassificationRequest,
    ComplaintSubmissionRequest,
    ComplaintSubmissionResponse,
    ComplaintSummaryOut,
    GuestComplaintInitiateRequest,
    GuestComplaintInitiateResponse,
    GuestComplaintResendRequest,
    GuestComplaintVerifyRequest,
    PublicTrackComplaintRequest,
    PublicTrackComplaintResponse,
)
from services import complaint_service, incidents, rag_retrieval

router = APIRouter(prefix="/complaints", tags=["Complaints"])


@router.post("/classify-text", response_model=TextClassification | ClassificationNotice | None, response_model_exclude_none=True)
async def classify_text(payload: TextClassificationRequest, db: Session = Depends(get_db),
                        settings: Settings = Depends(get_settings)):
    return await complaint_service.classify_text(db, payload, settings)


@router.post(
    "/submit",
    response_model=ComplaintSubmissionResponse,
    status_code=status.HTTP_201_CREATED,
)
def submit_complaint(
    background: BackgroundTasks,
    payload: ComplaintSubmissionRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_csrf),
) -> ComplaintSubmissionResponse:
    """
    Validate and store a complaint strictly for an authenticated citizen.
    Personal information is read from current_user in PostgreSQL and never
    overwritten from the request body. Unregistered/logged-out users must use
    the /guest/initiate and /guest/verify-and-submit endpoints.
    """
    result = complaint_service.persist_complaint_submission(
        db, payload, authenticated_user=current_user
    )
    background.add_task(incidents.process, result.complaintId)
    if result.categoryId and result.departmentId:
        background.add_task(rag_retrieval.warm, result.complaintId)
    return result


@router.post(
    "/guest/initiate",
    response_model=GuestComplaintInitiateResponse,
)
def initiate_guest_complaint(
    payload: GuestComplaintInitiateRequest,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> GuestComplaintInitiateResponse:
    """
    Validate an unregistered or logged-out citizen's complaint submission and
    dispatch a verification OTP without creating any permanent DB user/complaint yet.
    Returns a generic response without leaking existing account existence.
    """
    return complaint_service.initiate_guest_complaint_submission(
        db, settings, payload
    )


@router.post(
    "/guest/verify-and-submit",
    response_model=ComplaintSubmissionResponse,
    status_code=status.HTTP_201_CREATED,
)
def verify_guest_and_submit(
    background: BackgroundTasks,
    payload: GuestComplaintVerifyRequest,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> ComplaintSubmissionResponse:
    """
    Verify OTP and atomically persist the user (or reuse existing verified account)
    and permanent complaint record inside one transaction.
    """
    result = complaint_service.verify_guest_and_submit_complaint(
        db, settings, payload
    )
    background.add_task(incidents.process, result.complaintId)
    if result.categoryId and result.departmentId:
        background.add_task(rag_retrieval.warm, result.complaintId)
    return result


@router.post(
    "/guest/resend-otp",
    response_model=OtpDispatchResponse,
)
def resend_guest_otp(
    payload: GuestComplaintResendRequest,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> OtpDispatchResponse:
    """Resend OTP for an active pending guest complaint submission."""
    return complaint_service.resend_guest_complaint_otp(db, settings, payload)


@router.post(
    "/track",
    response_model=PublicTrackComplaintResponse,
)
def track_complaint_public(
    payload: PublicTrackComplaintRequest,
    request: Request,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> PublicTrackComplaintResponse:
    """
    Publicly accessible tracking endpoint (no login required).
    Registered before /{complaint_id} so '/track' is never matched as a complaint_id.
    Requires both complaintId and the linked citizen's mobileNumber to match.
    Uses the verified peer IP resolved by ProxyHeadersMiddleware from trusted proxies only.
    """
    client_ip = request.client.host if request.client else "unknown"
    return complaint_service.track_complaint_public(
        db, settings, payload, client_ip=client_ip
    )


@router.get("/my", response_model=list[ComplaintSummaryOut])
def get_my_complaints(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[ComplaintSummaryOut]:
    return complaint_service.get_citizen_complaints(db, current_user)


@router.get("/{complaint_id}", response_model=ComplaintSummaryOut)
def get_complaint_details(
    complaint_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ComplaintSummaryOut:
    return complaint_service.get_authorized_complaint(db, complaint_id, current_user)
