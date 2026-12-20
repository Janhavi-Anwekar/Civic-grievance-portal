import { DEMO_NOTIFICATIONS } from '../mock-data/notifications';
import type { AppNotification } from '../types/notification';
import type { UserRole } from '../types/user';

export const notificationService = {
  getForRole(notifications: AppNotification[], role: UserRole): AppNotification[] {
    return notifications.filter((n) => n.targetRoles.includes(role));
  },

  getInitial(): AppNotification[] {
    return DEMO_NOTIFICATIONS;
  },
};
