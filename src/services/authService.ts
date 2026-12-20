import { DEMO_USERS } from '../mock-data/users';
import type { RegisterFormPayload, UserProfile, UserRole } from '../types/user';

const USER_STORAGE_KEY = 'civic_portal_demo_user_v1';

export const authService = {
  loadSessionUser(): UserProfile | null {
    try {
      const raw = localStorage.getItem(USER_STORAGE_KEY);
      if (!raw) return null;
      return JSON.parse(raw) as UserProfile;
    } catch {
      return null;
    }
  },

  saveSessionUser(user: UserProfile | null): void {
    try {
      if (!user) {
        localStorage.removeItem(USER_STORAGE_KEY);
      } else {
        localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
      }
    } catch {
      // Ignore storage errors
    }
  },

  loginDemoByRole(role: UserRole): UserProfile {
    return DEMO_USERS.find((u) => u.role === role) ?? DEMO_USERS[0];
  },

  loginDemoCredentials(identifier: string, _password: string): UserProfile | null {
    const clean = identifier.trim().toLowerCase();
    if (!clean) return null;

    const matched = DEMO_USERS.find(
      (u) =>
        u.mobileNumber.toLowerCase() === clean ||
        (u.email && u.email.toLowerCase() === clean)
    );
    if (matched) return matched;

    // For prototype UX, allow any valid 10-digit mobile or email to sign in as a Demo Citizen
    return {
      ...DEMO_USERS[0],
      id: `demo-citizen-${Date.now()}`,
      fullName: clean.includes('@') ? clean.split('@')[0] : `Citizen (${clean})`,
      mobileNumber: /^\d{10}$/.test(clean) ? clean : '9800000001',
      email: clean.includes('@') ? clean : undefined,
      isDemoAccount: true,
    };
  },

  createDemoRegisteredUser(payload: RegisterFormPayload): UserProfile {
    return {
      id: `demo-user-${Date.now()}`,
      fullName: payload.fullName.trim(),
      mobileNumber: payload.mobileNumber.trim(),
      email: payload.email?.trim() || undefined,
      preferredLanguage: payload.preferredLanguage,
      role: 'citizen',
      createdAt: new Date().toISOString(),
      isDemoAccount: true,
    };
  },
};
