import { DEMO_COMPLAINTS } from '../mock-data/complaints';
import { DEPARTMENTS } from '../mock-data/departments';
import type {
  Complaint,
  ComplaintStatus,
  ComplaintSubmissionAck,
  NewComplaintSubmission,
} from '../types/complaint';

const STORAGE_KEY = 'civic_portal_demo_complaints_v1';
const API_BASE_URL = (
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? 'http://localhost'
).replace(/\/$/, '');

export class ComplaintApiError extends Error {
  status?: number;
  isNetworkError: boolean;
  validationMessages: string[];

  constructor(
    message: string,
    options?: {
      status?: number;
      isNetworkError?: boolean;
      validationMessages?: string[];
    }
  ) {
    super(message);
    this.name = 'ComplaintApiError';
    this.status = options?.status;
    this.isNetworkError = options?.isNetworkError ?? false;
    this.validationMessages = options?.validationMessages ?? [];
  }
}

interface FastApiValidationDetail {
  loc?: Array<string | number>;
  msg?: string;
}

function parseFastApiErrors(detail: unknown): string[] {
  if (typeof detail === 'string') return [detail];
  if (!Array.isArray(detail)) return [];
  return detail
    .map((item) => {
      const entry = item as FastApiValidationDetail;
      const fieldPath = Array.isArray(entry.loc)
        ? entry.loc.filter((part) => part !== 'body').join('.')
        : '';
      if (fieldPath && entry.msg) return `${fieldPath}: ${entry.msg}`;
      return entry.msg ?? '';
    })
    .filter(Boolean);
}

export const complaintService = {
  loadInitial(): Complaint[] {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Complaint[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch {
      // Fallback to static demonstration samples
    }
    return DEMO_COMPLAINTS;
  },

  saveAll(complaints: Complaint[]): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(complaints));
    } catch {
      // Ignore storage quota errors in prototype mode
    }
  },

  async submitComplaintToApi(
    payload: NewComplaintSubmission
  ): Promise<ComplaintSubmissionAck> {
    // Strip browser-only previewUrl before sending attachment metadata to FastAPI
    const sanitizedPayload = {
      ...payload,
      attachments: payload.attachments.map(({ id, name, sizeLabel }) => ({
        id,
        name,
        sizeLabel,
      })),
    };

    let response: Response;
    try {
      response = await fetch(`${API_BASE_URL}/api/complaints/submit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(sanitizedPayload),
      });
    } catch {
      throw new ComplaintApiError('Network error while contacting backend API.', {
        isNetworkError: true,
      });
    }

    if (!response.ok) {
      let messages: string[] = [];
      try {
        const body = (await response.json()) as { detail?: unknown };
        messages = parseFastApiErrors(body?.detail);
      } catch {
        // Non-JSON error body (e.g., 502 Bad Gateway from Nginx when FastAPI is down)
      }

      if (response.status === 502 || response.status === 503 || response.status === 504) {
        throw new ComplaintApiError(
          `Backend service unavailable (HTTP ${response.status}).`,
          { status: response.status, isNetworkError: true }
        );
      }

      throw new ComplaintApiError(
        messages.join(' | ') || `Request failed with HTTP ${response.status}.`,
        {
          status: response.status,
          isNetworkError: false,
          validationMessages: messages,
        }
      );
    }

    return (await response.json()) as ComplaintSubmissionAck;
  },

  buildComplaintFromApiAck(
    payload: NewComplaintSubmission,
    ack: ComplaintSubmissionAck,
    citizenId?: string
  ): Complaint {
    const selectedDept = payload.preferredDepartmentId
      ? DEPARTMENTS.find((d) => d.id === payload.preferredDepartmentId)
      : undefined;

    const assignedDept =
      DEPARTMENTS.find((d) => d.id === ack.departmentId) ??
      selectedDept ??
      DEPARTMENTS[18];

    const defaultTitle =
      payload.title?.trim() ||
      payload.description.slice(0, 64).trim() +
        (payload.description.length > 64 ? '…' : '');

    return {
      id: ack.complaintId,
      citizenId,
      citizenSnapshot: payload.citizenSnapshot,
      title: defaultTitle,
      description: payload.description,
      originalLanguage: payload.inputLanguage,
      category: selectedDept
        ? selectedDept.name
        : {
            en: 'Pending AI Categorization (Phase 3/4)',
            hi: 'एआई वर्गीकरण लंबित (फेज 3/4)',
            mr: 'एआय वर्गीकरण प्रलंबित (फेज ३/४)',
          },
      subcategory: selectedDept?.subcategories[0]?.name ?? {
        en: 'Multi-Department Triage & Escalation',
        hi: 'बहु-विभागीय समन्वय एवं समीक्षा',
        mr: 'बहु-विभागीय समन्वय व फेरतपासणी',
      },
      departmentId: assignedDept.id,
      preferredDepartmentId: payload.preferredDepartmentId || undefined,
      location: payload.location,
      durationOfProblem: payload.durationOfProblem,
      affectedCount: payload.affectedCount,
      attachments: payload.attachments,
      inputMethod: payload.inputMethod,
      voiceTranscript: payload.voiceTranscript,
      status: ack.status,
      urgency: 'medium',
      registeredAt: ack.submittedAt,
      lastUpdatedAt: ack.submittedAt,
      timeline: [
        {
          step: 'submitted',
          timestamp: ack.submittedAt,
          completed: true,
          actorRole: 'citizen',
          note: {
            en: ack.acknowledgement,
            hi: ack.acknowledgement,
            mr: ack.acknowledgement,
          },
        },
        { step: 'reviewed', completed: false },
        { step: 'assigned', completed: false },
        { step: 'in_progress', completed: false },
        { step: 'resolution_updated', completed: false },
        { step: 'resolved', completed: false },
      ],
      nextActionNote: {
        en: ack.acknowledgement,
        hi: ack.acknowledgement,
        mr: ack.acknowledgement,
      },
      isDemoSample: false,
    };
  },

  verifyPublicTracking(
    complaints: Complaint[],
    trackingId: string,
    mobileNumber: string
  ): { found: boolean; verified: boolean; complaint?: Complaint } {
    const cleanedId = trackingId.trim().toUpperCase();
    const cleanedMobile = mobileNumber.replace(/\D/g, '').slice(-10);

    const match = complaints.find((c) => c.id.toUpperCase() === cleanedId);
    if (!match) {
      return { found: false, verified: false };
    }

    const storedMobile = match.citizenSnapshot.mobileNumber
      .replace(/\D/g, '')
      .slice(-10);

    if (!cleanedMobile || storedMobile !== cleanedMobile) {
      return { found: true, verified: false };
    }

    return { found: true, verified: true, complaint: match };
  },

  getNextTimelineOnStatus(
    complaint: Complaint,
    newStatus: ComplaintStatus,
    noteText?: string
  ): Complaint {
    const now = new Date().toISOString();
    const noteObj = noteText
      ? { en: noteText, hi: noteText, mr: noteText }
      : undefined;

    const stepOrder: Record<ComplaintStatus, number> = {
      submitted: 0,
      under_review: 1,
      assigned: 2,
      in_progress: 3,
      awaiting_citizen: 3,
      resolved: 5,
      closed: 5,
      rejected: 1,
    };

    const targetIdx = stepOrder[newStatus];
    const updatedTimeline = complaint.timeline.map((ev, index) => {
      if (index <= targetIdx) {
        return {
          ...ev,
          completed: true,
          timestamp: ev.timestamp ?? now,
          actorRole: ev.actorRole ?? ('officer' as const),
          note: index === targetIdx && noteObj ? noteObj : ev.note,
        };
      }
      return ev;
    });

    return {
      ...complaint,
      status: newStatus,
      lastUpdatedAt: now,
      officerNotes: noteText ?? complaint.officerNotes,
      timeline: updatedTimeline,
      verifiedResolution:
        newStatus === 'resolved' || newStatus === 'closed'
          ? complaint.verifiedResolution ?? {
              actionTaken: noteObj ?? {
                en: 'Verified resolution recorded by demo officer.',
                hi: 'डेमो अधिकारी द्वारा सत्यापित समाधान दर्ज किया गया।',
                mr: 'डेमो अधिकाऱ्याद्वारे अधिकृत निवारण नोंदवले गेले.',
              },
              howResolved: noteObj ?? {
                en: 'Inspection completed and corrective civic action verified in prototype.',
                hi: 'प्रोटोटाइप में निरीक्षण पूर्ण कर सुधारात्मक कार्रवाई सत्यापित की गई।',
                mr: 'प्रोटोटाइपमध्ये तपासणी पूर्ण करून सुधारात्मक कार्यवाहीची खात्री केली.',
              },
              resolvedByDepartmentId: complaint.departmentId,
              officerRoleLabel: {
                en: 'Department Officer (Demo Verification)',
                hi: 'विभागीय अधिकारी (डेमो सत्यापन)',
                mr: 'विभागीय अधिकारी (डेमो पडताळणी)',
              },
              resolutionDate: now,
              actualDuration: {
                en: 'Updated in Demo Session',
                hi: 'डेमो सत्र में अद्यतन',
                mr: 'डेमो सत्रात अद्यतनित',
              },
              officialNotes: noteObj ?? {
                en: 'Marked resolved by authorized department officer role (prototype).',
                hi: 'अधिकृत विभागीय अधिकारी भूमिका द्वारा समाधानित चिह्नित (प्रोटोटाइप)।',
                mr: 'अधिकृत विभागीय अधिकारी भूमिकेद्वारे निवारण नोंदवले (प्रोटोटाइप).',
              },
              verifiedByAuthorizedOfficer: true,
            }
          : complaint.verifiedResolution,
    };
  },
};
