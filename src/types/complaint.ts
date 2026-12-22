import type { LanguageCode, LocalizedText } from './common';
import type { GenderOption, UserRole } from './user';

export type ComplaintStatus =
  | 'submitted'
  | 'under_review'
  | 'assigned'
  | 'in_progress'
  | 'awaiting_citizen'
  | 'resolved'
  | 'closed'
  | 'rejected';

export type UrgencyLevel = 'low' | 'medium' | 'high' | 'critical';

export type TimelineStepKey =
  | 'submitted'
  | 'reviewed'
  | 'assigned'
  | 'in_progress'
  | 'resolution_updated'
  | 'resolved';

export interface ComplaintTimelineEvent {
  step: TimelineStepKey;
  timestamp?: string;
  completed: boolean;
  note?: LocalizedText;
  actorRole?: UserRole | 'system';
}

export interface HistoricalResolutionReference {
  referenceId: string;
  summary: LocalizedText;
  resolutionSteps: LocalizedText;
  averageDuration: LocalizedText;
  verifiedSourceNote: LocalizedText;
  isProposalOnly: true;
}

export interface VerifiedResolutionDetails {
  actionTaken: LocalizedText;
  howResolved: LocalizedText;
  resolvedByDepartmentId: string;
  officerRoleLabel: LocalizedText;
  resolutionDate: string;
  actualDuration: LocalizedText;
  officialNotes: LocalizedText;
  verifiedByAuthorizedOfficer: true;
}

export interface ComplaintAttachment {
  id: string;
  name: string;
  previewUrl: string;
  sizeLabel: string;
}

export interface CitizenSnapshot {
  fullName: string;
  mobileNumber: string;
  email?: string;
  age?: number;
  gender?: GenderOption;
  residentialAddress: string;
  preferredLanguage: LanguageCode;
}

export interface ComplaintSubmissionAck {
  success: boolean;
  complaintId: string;
  status: 'submitted';
  submittedAt: string;
  acknowledgement: string;
  departmentId: string;
}

export interface ComplaintLocation {
  address: string;
  city: string;
  area: string;
  wardNumber?: string;
}

export interface Complaint {
  id: string;
  citizenId?: string;
  citizenSnapshot: CitizenSnapshot;
  title: string;
  localizedTitle?: LocalizedText;
  description: string;
  localizedDescription?: LocalizedText;
  englishTranslation?: string;
  originalLanguage: LanguageCode;
  category: LocalizedText;
  subcategory: LocalizedText;
  departmentId: string;
  preferredDepartmentId?: string;
  location: ComplaintLocation;
  durationOfProblem: string;
  affectedCount?: number;
  attachments: ComplaintAttachment[];
  inputMethod: 'text' | 'voice';
  voiceTranscript?: string;
  status: ComplaintStatus;
  urgency: UrgencyLevel;
  registeredAt: string;
  lastUpdatedAt: string;
  assignedOfficerLabel?: LocalizedText;
  timeline: ComplaintTimelineEvent[];
  aiProposedReference?: HistoricalResolutionReference;
  verifiedResolution?: VerifiedResolutionDetails;
  nextActionNote?: LocalizedText;
  officerNotes?: string;
  isSensitivePolicy?: boolean;
  isDemoSample: boolean;
}

export interface NewComplaintSubmission {
  citizenSnapshot?: CitizenSnapshot;
  title?: string;
  description: string;
  category?: string;
  subcategory?: string;
  inputLanguage: LanguageCode;
  location: ComplaintLocation;
  durationOfProblem: string;
  affectedCount?: number;
  preferredDepartmentId?: string;
  attachments: ComplaintAttachment[];
  inputMethod: 'text' | 'voice';
  voiceTranscript?: string;
  idempotencyKey?: string;
}
