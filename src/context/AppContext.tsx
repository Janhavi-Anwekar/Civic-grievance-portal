import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { setPortalLanguage } from '../i18n';
import { setCsrfToken } from '../services/apiClient';
import { authService } from '../services/authService';
import { complaintService } from '../services/complaintService';
import { notificationService } from '../services/notificationService';
import type { LanguageCode } from '../types/common';
import type {
  Complaint,
  ComplaintStatus,
  ComplaintSubmissionAck,
  NewComplaintSubmission,
} from '../types/complaint';
import type { AppNotification } from '../types/notification';
import type { UserProfile } from '../types/user';

interface AppContextValue {
  language: LanguageCode;
  changeLanguage: (lang: LanguageCode) => void;
  user: UserProfile | null;
  authLoading: boolean;
  staffSessionEnded: boolean;
  setAuthenticatedSession: (profile: UserProfile) => Promise<void>;
  updateProfile: (updates: {
    fullName?: string;
    email?: string | null;
    residentialAddress?: string;
    preferredLanguage?: LanguageCode;
  }) => Promise<void>;
  logout: () => Promise<void>;
  complaints: Complaint[];
  refreshComplaints: () => Promise<void>;
  submitComplaint: (
    payload: NewComplaintSubmission
  ) => Promise<{ complaint: Complaint; acknowledgement: ComplaintSubmissionAck }>;
  updateComplaintStatus: (
    complaintId: string,
    status: ComplaintStatus,
    note?: string,
    forwardToCoordination?: boolean
  ) => Promise<void>;
  notifications: AppNotification[];
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { i18n } = useTranslation();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const complaintRequest = React.useRef(0);
  const [complaints, setComplaints] = useState<Complaint[]>(() =>
    complaintService.loadInitial()
  );
  const [notifications, setNotifications] = useState<AppNotification[]>(() =>
    notificationService.getInitial()
  );

  const [staffSessionEnded, setStaffSessionEnded] = useState(false);
  useEffect(() => {
    const onSessionEnded = () => {
      if (user?.role !== 'admin' && user?.role !== 'officer') return;
      setCsrfToken(null);
      complaintRequest.current++;
      setStaffSessionEnded(true);
      setUser(null);
      setComplaints([]);
    };
    window.addEventListener('civicresolve:staff-session-ended', onSessionEnded);
    return () => window.removeEventListener('civicresolve:staff-session-ended', onSessionEnded);
  }, [user]);

  const language = (i18n.language as LanguageCode) || 'en';

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const loadComplaintsForUser = useCallback(async (profile: UserProfile | null) => {
    const request=++complaintRequest.current;
    if (!profile) {
      setComplaints(complaintService.loadInitial());
      return;
    }
    try {
      const rows = await complaintService.fetchRoleComplaints(profile);
      if(request===complaintRequest.current)setComplaints(rows);
    } catch {
      if(profile.role==='officer' && request===complaintRequest.current)setComplaints([]);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const sessionUser = await authService.fetchCurrentSession();
        if (!active) return;
        setUser(sessionUser);
        if (sessionUser) {
          setPortalLanguage(sessionUser.preferredLanguage);
          await loadComplaintsForUser(sessionUser);
        }
      } catch {
        if (active) setUser(null);
      } finally {
        if (active) setAuthLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [loadComplaintsForUser]);

  const changeLanguage = (lang: LanguageCode) => {
    setPortalLanguage(lang);
    if (user) {
      setUser({ ...user, preferredLanguage: lang });
      void authService.updateMyProfile({ preferredLanguage: lang }).catch(() => {});
    }
  };

  const setAuthenticatedSession = async (profile: UserProfile) => {
    setStaffSessionEnded(false);
    setComplaints([]);
    setUser(profile);
    setPortalLanguage(profile.preferredLanguage);
    await loadComplaintsForUser(profile);
  };

  const refreshComplaints = async () => {
    await loadComplaintsForUser(user);
  };

  const updateProfile = async (updates: {
    fullName?: string;
    email?: string | null;
    residentialAddress?: string;
    preferredLanguage?: LanguageCode;
  }) => {
    if (!user) return;
    const updated = await authService.updateMyProfile({
      fullName: updates.fullName,
      email: updates.email,
      address: updates.residentialAddress,
      preferredLanguage: updates.preferredLanguage,
    });
    setUser(updated);
    if (updated.preferredLanguage !== language) {
      setPortalLanguage(updated.preferredLanguage);
    }
  };

  const logout = async () => {
    await authService.logoutSession();
    complaintRequest.current++;
    setUser(null);
    setComplaints(complaintService.loadInitial());
  };

  const submitComplaint = async (
    payload: NewComplaintSubmission
  ): Promise<{ complaint: Complaint; acknowledgement: ComplaintSubmissionAck }> => {
    if (!user) {
      throw new Error('Logged-out users must complete mobile OTP verification before submitting.');
    }
    const ack = await complaintService.submitComplaintToApi(payload);
    const created = complaintService.buildComplaintFromApiAck(payload, ack, user);
    setComplaints((prev) => [created, ...prev.filter(item=>item.id!==created.id)]);

    const newNotification: AppNotification = {
      id: `notif-${Date.now()}`,
      complaintId: created.id,
      type: 'registered',
      title: {
        en: 'Complaint Successfully Registered',
        hi: 'शिकायत सफलतापूर्वक दर्ज हुई',
        mr: 'तक्रार यशस्वीरित्या नोंदवली गेली',
      },
      message: {
        en: `Complaint ${created.id} was validated and stored in PostgreSQL.`,
        hi: `शिकायत ${created.id} को सत्यापित कर डेटाबेस में सहेजा गया।`,
        mr: `तक्रार ${created.id} तपासली गेली आणि डेटाबेसमध्ये जतन केली गेली.`,
      },
      timestamp: created.registeredAt,
      read: false,
      targetRoles: ['citizen', 'officer', 'admin'],
    };
    setNotifications((prev) => [newNotification, ...prev]);

    return { complaint: created, acknowledgement: ack };
  };

  const updateComplaintStatus = async (
    complaintId: string,
    status: ComplaintStatus,
    note?: string,
    forwardToCoordination?: boolean
  ) => {
    const updated = await complaintService.updateOfficerComplaint(
      complaintId,
      {
        status,
        officerNotes: note,
        forwardToCoordination,
      },
      user
    );
    setComplaints((prev) =>
      prev.map((item) => (item.id === complaintId ? updated : item))
    );
  };

  const markNotificationRead = (id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
  };

  const markAllNotificationsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  return (
    <AppContext.Provider
      value={{
        language,
        changeLanguage,
        user,
        authLoading,
        staffSessionEnded,
        setAuthenticatedSession,
        updateProfile,
        logout,
        complaints,
        refreshComplaints,
        submitComplaint,
        updateComplaintStatus,
        notifications,
        markNotificationRead,
        markAllNotificationsRead,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = (): AppContextValue => {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
};
