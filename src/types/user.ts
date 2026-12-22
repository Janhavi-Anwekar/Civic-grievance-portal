import type { LanguageCode } from './common';

export type UserRole = 'citizen' | 'officer' | 'admin';

export type GenderOption = 'male' | 'female' | 'other' | 'prefer_not_to_say';

export interface UserProfile {
  id: string;
  fullName: string;
  mobileNumber: string;
  email?: string;
  age?: number;
  gender?: GenderOption;
  residentialAddress?: string;
  preferredLanguage: LanguageCode;
  role: UserRole;
  departmentId?: string;
  designation?: string;
  isMobileVerified?: boolean;
  createdAt: string;
  isDemoAccount?: boolean;
}

export interface RegisterFormPayload {
  fullName: string;
  mobileNumber: string;
  email?: string;
  password?: string;
  address?: string;
  preferredLanguage: LanguageCode;
  consentAccepted: boolean;
}
