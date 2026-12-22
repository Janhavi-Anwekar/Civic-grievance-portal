import type { LanguageCode } from '../types/common';
import type { RegisterFormPayload, UserProfile, UserRole } from '../types/user';
import { ApiError, apiFetch, setCsrfToken } from './apiClient';

export interface OtpDispatchResponse {
  success: boolean;
  message: string;
  expiresInSeconds: number;
  resendCooldownSeconds: number;
  deliveryMode: 'sms' | 'dev_local_file';
}

interface BackendUserProfile {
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
}

interface BackendAuthSessionResponse {
  success: boolean;
  user: BackendUserProfile;
  csrfToken: string;
}

export function mapBackendUser(raw: BackendUserProfile): UserProfile {
  return {
    id: raw.userId,
    fullName: raw.fullName,
    mobileNumber: raw.mobileNumber,
    email: raw.email ?? undefined,
    residentialAddress: raw.address,
    preferredLanguage: raw.preferredLanguage,
    role: raw.role,
    departmentId: raw.departmentId ?? undefined,
    isMobileVerified: raw.isMobileVerified,
    createdAt: raw.createdAt,
    isDemoAccount: false,
  };
}

export const authService = {
  clearLegacyDemoStorage(): void {
    try {
      localStorage.removeItem('civic_portal_demo_user_v1');
    } catch {
      // Ignore storage errors
    }
  },

  async fetchCurrentSession(): Promise<UserProfile | null> {
    this.clearLegacyDemoStorage();
    try {
      const res = await apiFetch<BackendAuthSessionResponse>('/api/auth/me');
      setCsrfToken(res.csrfToken);
      return mapBackendUser(res.user);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setCsrfToken(null);
        return null;
      }
      throw err;
    }
  },

  async registerStart(payload: RegisterFormPayload): Promise<OtpDispatchResponse> {
    return apiFetch<OtpDispatchResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        fullName: payload.fullName.trim(),
        mobileNumber: payload.mobileNumber.trim(),
        email: payload.email?.trim() || undefined,
        password: payload.password || undefined,
        address: payload.address?.trim() || '',
        preferredLanguage: payload.preferredLanguage,
        consentAccepted: payload.consentAccepted,
      }),
    });
  },

  async verifyRegistrationOtp(
    mobileNumber: string,
    otp: string
  ): Promise<UserProfile> {
    const res = await apiFetch<BackendAuthSessionResponse>(
      '/api/auth/register/verify-otp',
      {
        method: 'POST',
        body: JSON.stringify({ mobileNumber, otp }),
      }
    );
    setCsrfToken(res.csrfToken);
    return mapBackendUser(res.user);
  },

  async resendOtp(
    mobileNumber: string,
    purpose: 'register' | 'login'
  ): Promise<OtpDispatchResponse> {
    return apiFetch<OtpDispatchResponse>('/api/auth/otp/resend', {
      method: 'POST',
      body: JSON.stringify({ mobileNumber, purpose }),
    });
  },

  async requestLoginOtp(mobileNumber: string): Promise<OtpDispatchResponse> {
    return apiFetch<OtpDispatchResponse>('/api/auth/login/request-otp', {
      method: 'POST',
      body: JSON.stringify({ mobileNumber }),
    });
  },

  async verifyLoginOtp(mobileNumber: string, otp: string): Promise<UserProfile> {
    const res = await apiFetch<BackendAuthSessionResponse>(
      '/api/auth/login/verify-otp',
      {
        method: 'POST',
        body: JSON.stringify({ mobileNumber, otp }),
      }
    );
    setCsrfToken(res.csrfToken);
    return mapBackendUser(res.user);
  },

  async updateMyProfile(updates: {
    fullName?: string;
    email?: string | null;
    address?: string;
    preferredLanguage?: LanguageCode;
  }): Promise<UserProfile> {
    const res = await apiFetch<BackendUserProfile>('/api/auth/me', {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
    return mapBackendUser(res);
  },

  async logoutSession(): Promise<void> {
    try {
      await apiFetch<{ success: boolean }>('/api/auth/logout', {
        method: 'POST',
      });
    } finally {
      setCsrfToken(null);
      this.clearLegacyDemoStorage();
    }
  },
};
