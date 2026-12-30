import type { LanguageCode } from '../types/common';
import { ApiError, apiFetch } from './apiClient';

export { ApiError as VoiceApiError };

export interface VoiceUploadResult {
  success: boolean;
  filename: string;
  contentType: string;
  sizeBytes: number;
  language: LanguageCode;
  message: string;
}

export interface VoiceTranscribeResult {
  transcript: string;
  detectedLanguage: LanguageCode;
  provider: 'remote_whisper' | 'grievance_ai';
  extraction?: VoiceExtractResult;
}

export interface ExtractedCitizenFields {
  fullName?: string | null;
  mobileNumber?: string | null;
  email?: string | null;
  age?: number | null;
  gender?: string | null;
}

export interface ExtractedComplaintFields {
  title?: string | null;
  description?: string | null;
  category?: string | null;
  subcategory?: string | null;
  locationAddress?: string | null;
  city?: string | null;
  area?: string | null;
  wardNumber?: string | null;
  durationOfProblem?: string | null;
  affectedCount?: number | null;
  preferredDepartmentId?: string | null;
  officialDepartmentId?: string | null;
}

export interface VoiceExtractionContext {
  previousText?: string;
  existingCitizen?: ExtractedCitizenFields;
  existingComplaint?: ExtractedComplaintFields;
  targetFields?: string[];
  overwriteFields?: string[];
}

export interface VoiceExtractResult {
  coordinationToken?: string | null;
  securityNotice?: "filtered" | "review" | null;
  grievance?: {
    category_id: string | number | null;
    category: string | null;
    complaint_subcategory: string | null;
    responsible_department_id: string | number | null;
    responsible_department: string | null;
  } | null;
  citizenFields: ExtractedCitizenFields;
  complaintFields: ExtractedComplaintFields;
  missingFields: string[];
  unclearFields: string[];
  validated: boolean;
  validationErrors: Record<string, string>;
  updatedFields: string[];
  provider: 'remote_qwen' | 'grievance_ai';
  followUpQuestions?: string[];
}

export const voiceService = {
  async uploadVoiceAudio(
    audioFile: File | Blob,
    language: LanguageCode
  ): Promise<VoiceUploadResult> {
    const formData = new FormData();
    const mime = audioFile.type || 'audio/webm';
    const ext = mime.includes('ogg')
      ? 'ogg'
      : mime.includes('mp4')
        ? 'mp4'
        : mime.includes('wav')
          ? 'wav'
          : 'webm';
    const fileObj =
      audioFile instanceof File
        ? audioFile
        : new File([audioFile], `complaint.${ext}`, { type: mime });
    formData.append('file', fileObj, fileObj.name);
    formData.append('language', language);

    return apiFetch<VoiceUploadResult>('/api/voice/upload', {
      method: 'POST',
      body: formData,
    });
  },

  async transcribeVoiceAudio(
    audioBlob: Blob,
    language: LanguageCode,
    context?: VoiceExtractionContext
  ): Promise<VoiceTranscribeResult> {
    const formData = new FormData();
    if (context) formData.append('context', JSON.stringify(context));
    const ext = audioBlob.type.includes('ogg') ? 'ogg' : audioBlob.type.includes('mp4') ? 'mp4' : 'webm';
    formData.append('file', audioBlob, `complaint.${ext}`);
    formData.append('language', language);

    return apiFetch<VoiceTranscribeResult>('/api/voice/transcribe', {
      method: 'POST',
      body: formData,
    });
  },

  async extractVoiceDetails(
    transcript: string,
    spokenLanguage: LanguageCode,
    context?: VoiceExtractionContext
  ): Promise<VoiceExtractResult> {
    return apiFetch<VoiceExtractResult>('/api/voice/extract', {
      method: 'POST',
      body: JSON.stringify({
        transcript,
        spokenLanguage,
        previousText: context?.previousText,
        ...(context?.existingCitizen ? { existingCitizen: context.existingCitizen } : {}),
        ...(context?.existingComplaint ? { existingComplaint: context.existingComplaint } : {}),
        ...(context?.targetFields?.length ? { targetFields: context.targetFields } : {}),
        ...(context?.overwriteFields?.length ? { overwriteFields: context.overwriteFields } : {}),
      }),
    });
  },
};
