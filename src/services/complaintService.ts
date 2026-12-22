import { DEPARTMENTS } from '../mock-data/departments';
import type { LanguageCode } from '../types/common';
import type {
  Complaint,
  ComplaintStatus,
  ComplaintSubmissionAck,
  NewComplaintSubmission,
} from '../types/complaint';
import type { UserProfile, UserRole } from '../types/user';
import { ApiError, apiFetch } from './apiClient';
import { mapBackendUser } from './authService';

const LEGACY_STORAGE_KEY = 'civic_portal_demo_complaints_v1';
const STORAGE_KEY = 'civic_portal_complaints_v2';

export { ApiError as ComplaintApiError };

export interface BackendComplaintSummary {
  complaintId: string;
  userId: string;
  title?: string | null;
  description: string;
  category?: string | null;
  subcategory?: string | null;
  departmentId?: string | null;
  locationAddress: string;
  locationCity: string;
  locationArea: string;
  locationWard?: string | null;
  duration: string;
  affectedCount?: number | null;
  inputLanguage: LanguageCode;
  inputMethod?: 'text' | 'voice';
  status: ComplaintStatus;
  officerNotes?: string | null;
  createdAt: string;
  updatedAt: string;
  citizenName?: string;
}

export interface GuestInitiateResponse {
  success: boolean;
  submissionToken: string;
  expiresInSeconds: number;
  resendCooldownSeconds: number;
  deliveryMode: 'sms' | 'dev_local_file';
  message: string;
}

function mapBackendComplaint(
  row: BackendComplaintSummary,
  currentUser?: UserProfile | null
): Complaint {
  const deptId = row.departmentId || 'grievance-coordination';
  const dept = DEPARTMENTS.find((d) => d.id === deptId);
  const titleText =
    row.title?.trim() ||
    row.description.slice(0, 64).trim() + (row.description.length > 64 ? '…' : '');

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
  const currentStep = stepOrder[row.status] ?? 0;

  return {
    id: row.complaintId,
    citizenId: row.userId,
    citizenSnapshot: {
      fullName: row.citizenName ?? currentUser?.fullName ?? 'Citizen',
      mobileNumber: currentUser?.mobileNumber ?? '',
      residentialAddress: currentUser?.residentialAddress ?? '',
      preferredLanguage: row.inputLanguage,
    },
    title: titleText,
    description: row.description,
    originalLanguage: row.inputLanguage,
    category: row.category
      ? {
          en: row.category,
          hi: row.category,
          mr: row.category,
        }
      : dept
        ? dept.name
        : {
            en: 'Pending Categorization',
            hi: 'वर्गीकरण लंबित',
            mr: 'वर्गवारी प्रलंबित',
          },
    subcategory: row.subcategory
      ? {
          en: row.subcategory,
          hi: row.subcategory,
          mr: row.subcategory,
        }
      : dept?.subcategories[0]?.name ?? {
          en: 'General Grievance',
          hi: 'सामान्य शिकायत',
          mr: 'सर्वसाधारण तक्रार',
        },
    departmentId: deptId,
    location: {
      address: row.locationAddress,
      city: row.locationCity,
      area: row.locationArea,
      wardNumber: row.locationWard ?? undefined,
    },
    durationOfProblem: row.duration,
    affectedCount: row.affectedCount ?? undefined,
    attachments: [],
    inputMethod: row.inputMethod ?? 'text',
    status: row.status,
    urgency: 'medium',
    registeredAt: row.createdAt,
    lastUpdatedAt: row.updatedAt,
    officerNotes: row.officerNotes ?? undefined,
    timeline: [
      {
        step: 'submitted',
        timestamp: row.createdAt,
        completed: currentStep >= 0,
        actorRole: 'citizen',
      },
      { step: 'reviewed', completed: currentStep >= 1 },
      { step: 'assigned', completed: currentStep >= 2 },
      { step: 'in_progress', completed: currentStep >= 3 },
      { step: 'resolution_updated', completed: currentStep >= 4 },
      {
        step: 'resolved',
        timestamp: currentStep >= 5 ? row.updatedAt : undefined,
        completed: currentStep >= 5,
      },
    ],
    nextActionNote: row.officerNotes
      ? { en: row.officerNotes, hi: row.officerNotes, mr: row.officerNotes }
      : undefined,
    isDemoSample: false,
  };
}

export const complaintService = {
  loadInitial(): Complaint[] {
    try {
      localStorage.removeItem(LEGACY_STORAGE_KEY);
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Complaint[];
        if (Array.isArray(parsed)) {
          return parsed.filter((c) => !c.isDemoSample);
        }
      }
    } catch {
      // Ignore invalid localStorage payload
    }
    return [];
  },

  saveAll(complaints: Complaint[]): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(complaints));
    } catch {
      // Ignore storage errors
    }
  },

  async submitComplaintToApi(
    payload: NewComplaintSubmission
  ): Promise<ComplaintSubmissionAck> {
    const { citizenSnapshot: _ignoredSnapshot, ...complaintFields } = payload;
    const sanitizedPayload = {
      ...complaintFields,
      attachments: payload.attachments.map(({ id, name, sizeLabel }) => ({
        id,
        name,
        sizeLabel,
      })),
    };

    return apiFetch<ComplaintSubmissionAck>('/api/complaints/submit', {
      method: 'POST',
      body: JSON.stringify(sanitizedPayload),
    });
  },

  async initiateGuestComplaint(
    payload: NewComplaintSubmission & { idempotencyKey: string }
  ): Promise<GuestInitiateResponse> {
    const sanitizedPayload = {
      ...payload,
      attachments: payload.attachments.map(({ id, name, sizeLabel }) => ({
        id,
        name,
        sizeLabel,
      })),
    };

    return apiFetch<GuestInitiateResponse>('/api/complaints/guest/initiate', {
      method: 'POST',
      body: JSON.stringify(sanitizedPayload),
    });
  },

  async verifyGuestComplaintOtp(
    submissionToken: string,
    otp: string
  ): Promise<ComplaintSubmissionAck> {
    return apiFetch<ComplaintSubmissionAck>('/api/complaints/guest/verify-and-submit', {
      method: 'POST',
      body: JSON.stringify({ submissionToken, otp }),
    });
  },

  async resendGuestComplaintOtp(submissionToken: string): Promise<{
    success: boolean;
    message: string;
    expiresInSeconds: number;
    resendCooldownSeconds: number;
    deliveryMode: 'sms' | 'dev_local_file';
  }> {
    return apiFetch('/api/complaints/guest/resend-otp', {
      method: 'POST',
      body: JSON.stringify({ submissionToken }),
    });
  },

  async fetchRoleComplaints(user: UserProfile): Promise<Complaint[]> {
    const endpoint =
      user.role === 'officer'
        ? '/api/officer/complaints'
        : user.role === 'admin'
          ? '/api/admin/complaints'
          : '/api/complaints/my';

    const rows = await apiFetch<BackendComplaintSummary[]>(endpoint);
    return rows.map((row) => mapBackendComplaint(row, user));
  },

  async fetchComplaintDetails(
    complaintId: string,
    user?: UserProfile | null
  ): Promise<Complaint> {
    const row = await apiFetch<BackendComplaintSummary>(
      `/api/complaints/${encodeURIComponent(complaintId)}`
    );
    return mapBackendComplaint(row, user);
  },

  async updateOfficerComplaint(
    complaintId: string,
    payload: {
      status: ComplaintStatus;
      officerNotes?: string;
      forwardToCoordination?: boolean;
    },
    user?: UserProfile | null
  ): Promise<Complaint> {
    const row = await apiFetch<BackendComplaintSummary>(
      `/api/officer/complaints/${encodeURIComponent(complaintId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
    return mapBackendComplaint(row, user);
  },

  async fetchAdminUsers(): Promise<UserProfile[]> {
    const rows = await apiFetch<
      Array<{
        userId: string;
        fullName: string;
        mobileNumber: string;
        email?: string | null;
        address: string;
        preferredLanguage: LanguageCode;
        role: UserRole;
        departmentId?: string | null;
        isMobileVerified: boolean;
        createdAt: string;
      }>
    >('/api/admin/users');
    return rows.map(mapBackendUser);
  },

  async updateAdminUserRole(
    userId: string,
    payload: { role: UserRole; departmentId?: string; isActive?: boolean }
  ): Promise<UserProfile> {
    const row = await apiFetch<{
      userId: string;
      fullName: string;
      mobileNumber: string;
      email?: string | null;
      address: string;
      preferredLanguage: LanguageCode;
      role: UserRole;
      departmentId?: string | null;
      isMobileVerified: boolean;
      createdAt: string;
    }>(`/api/admin/users/${encodeURIComponent(userId)}/role`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    return mapBackendUser(row);
  },

  buildComplaintFromApiAck(
    payload: NewComplaintSubmission,
    ack: ComplaintSubmissionAck,
    citizenUser?: UserProfile | null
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

    const snapshot = citizenUser
      ? {
          fullName: citizenUser.fullName,
          mobileNumber: citizenUser.mobileNumber,
          email: citizenUser.email,
          residentialAddress: citizenUser.residentialAddress ?? '',
          preferredLanguage: citizenUser.preferredLanguage,
        }
      : payload.citizenSnapshot ?? {
          fullName: 'Citizen',
          mobileNumber: '',
          residentialAddress: '',
          preferredLanguage: payload.inputLanguage,
        };

    return {
      id: ack.complaintId,
      citizenId: citizenUser?.id,
      citizenSnapshot: snapshot,
      title: defaultTitle,
      description: payload.description,
      originalLanguage: payload.inputLanguage,
      category: payload.category
        ? { en: payload.category, hi: payload.category, mr: payload.category }
        : selectedDept
          ? selectedDept.name
          : {
              en: 'Pending AI Categorization (Phase 3/4)',
              hi: 'एआई वर्गीकरण लंबित (फेज 3/4)',
              mr: 'एआय वर्गीकरण प्रलंबित (फेज ३/४)',
            },
      subcategory: payload.subcategory
        ? { en: payload.subcategory, hi: payload.subcategory, mr: payload.subcategory }
        : selectedDept?.subcategories[0]?.name ?? {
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

  async trackComplaintPublic(
    complaintId: string,
    mobileNumber: string
  ): Promise<Complaint> {
    const res = await apiFetch<{
      complaintId: string;
      departmentId: string;
      status: ComplaintStatus;
      createdAt: string;
      updatedAt: string;
      statusSummary: string;
    }>('/api/complaints/track', {
      method: 'POST',
      body: JSON.stringify({
        complaintId: complaintId.trim().toUpperCase(),
        mobileNumber: mobileNumber.trim(),
      }),
    });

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
    const currentStep = stepOrder[res.status] ?? 0;

    return {
      id: res.complaintId,
      citizenSnapshot: {
        fullName: '',
        mobileNumber: '',
        residentialAddress: '',
        preferredLanguage: 'en',
      },
      title: res.complaintId,
      description: '',
      originalLanguage: 'en',
      category: { en: '', hi: '', mr: '' },
      subcategory: { en: '', hi: '', mr: '' },
      departmentId: res.departmentId,
      location: { address: '', city: '', area: '' },
      durationOfProblem: '',
      attachments: [],
      inputMethod: 'text',
      status: res.status,
      urgency: 'medium',
      registeredAt: res.createdAt,
      lastUpdatedAt: res.updatedAt,
      timeline: [
        {
          step: 'submitted',
          timestamp: res.createdAt,
          completed: currentStep >= 0,
        },
        { step: 'reviewed', completed: currentStep >= 1 },
        { step: 'assigned', completed: currentStep >= 2 },
        { step: 'in_progress', completed: currentStep >= 3 },
        { step: 'resolution_updated', completed: currentStep >= 4 },
        {
          step: 'resolved',
          timestamp: currentStep >= 5 ? res.updatedAt : undefined,
          completed: currentStep >= 5,
        },
      ],
      nextActionNote: {
        en: res.statusSummary,
        hi: res.statusSummary,
        mr: res.statusSummary,
      },
      isDemoSample: false,
    };
  },
};
