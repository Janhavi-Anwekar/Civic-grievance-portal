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
  provider: 'remote_whisper';
}

export interface ExtractedCitizenFields {
  fullName?: string | null;
  mobileNumber?: string | null;
  email?: string | null;
  age?: number | null;
  gender?: string | null;
  residentialAddress?: string | null;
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
}

export interface VoiceExtractionContext {
  existingCitizen?: ExtractedCitizenFields;
  existingComplaint?: ExtractedComplaintFields;
  targetFields?: string[];
  overwriteFields?: string[];
}

export interface VoiceExtractResult {
  citizenFields: ExtractedCitizenFields;
  complaintFields: ExtractedComplaintFields;
  missingFields: string[];
  unclearFields: string[];
  validated: boolean;
  validationErrors: Record<string, string>;
  updatedFields: string[];
  provider: 'remote_qwen';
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
    language: LanguageCode
  ): Promise<VoiceTranscribeResult> {
    const formData = new FormData();
    const ext = audioBlob.type.includes('mp4') ? 'mp4' : 'webm';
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
        ...(context?.existingCitizen ? { existingCitizen: context.existingCitizen } : {}),
        ...(context?.existingComplaint ? { existingComplaint: context.existingComplaint } : {}),
        ...(context?.targetFields?.length ? { targetFields: context.targetFields } : {}),
        ...(context?.overwriteFields?.length ? { overwriteFields: context.overwriteFields } : {}),
      }),
    });
  },
};
