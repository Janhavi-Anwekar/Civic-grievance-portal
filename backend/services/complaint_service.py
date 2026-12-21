from datetime import datetime, timezone
import uuid
from schemas.complaint import (
    ComplaintSubmissionRequest,
    ComplaintSubmissionResponse,
)


def create_temporary_complaint_ack(
    payload: ComplaintSubmissionRequest,
) -> ComplaintSubmissionResponse:
    """
    Phase-1 temporary submission handler (no database persistence yet).
    Generates a unique temporary complaint ID and returns a privacy-safe
    acknowledgement without echoing citizenSnapshot or personal details.
    """
    year = datetime.now(timezone.utc).year
    short_token = uuid.uuid4().hex[:6].upper()
    complaint_id = f"CR-{year}-{short_token}"
    submitted_at = datetime.now(timezone.utc).isoformat()
    assigned_department = payload.preferredDepartmentId or "grievance-coordination"

    return ComplaintSubmissionResponse(
        success=True,
        complaintId=complaint_id,
        status="submitted",
        submittedAt=submitted_at,
        acknowledgement=(
            "Complaint validated and temporarily acknowledged by Phase-1 API. "
            "Persistent storage will be enabled in Phase 2."
        ),
        departmentId=assigned_department,
    )
