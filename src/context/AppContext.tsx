import React, { createContext, useContext, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { setPortalLanguage } from '../i18n';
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
import type { RegisterFormPayload, UserProfile, UserRole } from '../types/user';

interface AppContextValue {
  language: LanguageCode;
  changeLanguage: (lang: LanguageCode) => void;
  user: UserProfile | null;
  loginDemoRole: (role: UserRole) => UserProfile;
  loginCredentials: (identifier: string, password: string) => UserProfile | null;
  registerCitizen: (payload: RegisterFormPayload) => UserProfile;
  updateProfile: (updates: Partial<UserProfile>) => void;
  logout: () => void;
  complaints: Complaint[];
  submitComplaint: (
    payload: NewComplaintSubmission
  ) => Promise<{ complaint: Complaint; acknowledgement: ComplaintSubmissionAck }>;
  updateComplaintStatus: (
    complaintId: string,
    status: ComplaintStatus,
    note?: string,
    forwardToCoordination?: boolean
  ) => void;
  notifications: AppNotification[];
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { i18n } = useTranslation();
  const [user, setUser] = useState<UserProfile | null>(() => authService.loadSessionUser());
  const [complaints, setComplaints] = useState<Complaint[]>(() =>
    complaintService.loadInitial()
  );
  const [notifications, setNotifications] = useState<AppNotification[]>(() =>
    notificationService.getInitial()
  );

  const language = (i18n.language as LanguageCode) || 'en';

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const changeLanguage = (lang: LanguageCode) => {
    setPortalLanguage(lang);
    if (user) {
      const updated = { ...user, preferredLanguage: lang };
      setUser(updated);
      authService.saveSessionUser(updated);
    }
  };

  const loginDemoRole = (role: UserRole): UserProfile => {
    const demo = authService.loginDemoByRole(role);
    const syncedUser = { ...demo, preferredLanguage: language };
    setUser(syncedUser);
    authService.saveSessionUser(syncedUser);
    return syncedUser;
  };

  const loginCredentials = (identifier: string, password: string): UserProfile | null => {
    const logged = authService.loginDemoCredentials(identifier, password);
    if (!logged) return null;
    const syncedUser = { ...logged, preferredLanguage: language };
    setUser(syncedUser);
    authService.saveSessionUser(syncedUser);
    return syncedUser;
  };

  const registerCitizen = (payload: RegisterFormPayload): UserProfile => {
    const created = authService.createDemoRegisteredUser(payload);
    setUser(created);
    authService.saveSessionUser(created);
    setPortalLanguage(payload.preferredLanguage);
    return created;
  };

  const updateProfile = (updates: Partial<UserProfile>) => {
    if (!user) return;
    const updated = { ...user, ...updates };
    setUser(updated);
    authService.saveSessionUser(updated);
    if (updates.preferredLanguage && updates.preferredLanguage !== language) {
      setPortalLanguage(updates.preferredLanguage);
    }
  };

  const logout = () => {
    setUser(null);
    authService.saveSessionUser(null);
  };

  const submitComplaint = async (
    payload: NewComplaintSubmission
  ): Promise<{ complaint: Complaint; acknowledgement: ComplaintSubmissionAck }> => {
    const ack = await complaintService.submitComplaintToApi(payload);
    const created = complaintService.buildComplaintFromApiAck(
      payload,
      ack,
      user?.id
    );
    const nextList = [created, ...complaints];
    setComplaints(nextList);
    complaintService.saveAll(nextList);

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
        en: `Complaint ${created.id} was validated and acknowledged by the backend API.`,
        hi: `शिकायत ${created.id} को बैकएंड एपीआई द्वारा सत्यापित और स्वीकार किया गया।`,
        mr: `तक्रार ${created.id} बॅकएंड एपीआयद्वारे तपासली गेली आणि स्वीकारली गेली.`,
      },
      timestamp: created.registeredAt,
      read: false,
      targetRoles: ['citizen', 'officer', 'admin'],
    };
    setNotifications((prev) => [newNotification, ...prev]);

    return { complaint: created, acknowledgement: ack };
  };

  const updateComplaintStatus = (
    complaintId: string,
    status: ComplaintStatus,
    note?: string,
    forwardToCoordination?: boolean
  ) => {
    const nextList = complaints.map((item) => {
      if (item.id !== complaintId) return item;
      const updated = complaintService.getNextTimelineOnStatus(item, status, note);
      if (forwardToCoordination) {
        return {
          ...updated,
          departmentId: 'grievance-coordination',
        };
      }
      return updated;
    });
    setComplaints(nextList);
    complaintService.saveAll(nextList);

    const notif: AppNotification = {
      id: `notif-${Date.now()}`,
      complaintId,
      type: status === 'resolved' ? 'resolved' : forwardToCoordination ? 'forwarded' : 'in_progress',
      title: {
        en: forwardToCoordination
          ? 'Complaint Forwarded for Review'
          : 'Complaint Status Updated',
        hi: forwardToCoordination
          ? 'शिकायत समीक्षा हेतु अग्रेषित'
          : 'शिकायत की स्थिति अद्यतन हुई',
        mr: forwardToCoordination
          ? 'तक्रार फेरतपासणीसाठी पाठवली'
          : 'तक्रारीची स्थिती अद्यतनित झाली',
      },
      message: {
        en: `${complaintId} updated by demo officer.${note ? ` Note: ${note}` : ''}`,
        hi: `${complaintId} को डेमो अधिकारी द्वारा अद्यतन किया गया।${note ? ` टिप्पणी: ${note}` : ''}`,
        mr: `${complaintId} डेमो अधिकाऱ्याद्वारे अद्यतनित केले.${note ? ` नोंद: ${note}` : ''}`,
      },
      timestamp: new Date().toISOString(),
      read: false,
      targetRoles: ['citizen', 'officer', 'admin'],
    };
    setNotifications((prev) => [notif, ...prev]);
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
        loginDemoRole,
        loginCredentials,
        registerCitizen,
        updateProfile,
        logout,
        complaints,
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
