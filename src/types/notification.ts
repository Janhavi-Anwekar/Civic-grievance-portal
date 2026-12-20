import type { LocalizedText } from './common';
import type { UserRole } from './user';

export type NotificationType =
  | 'registered'
  | 'forwarded'
  | 'reviewed'
  | 'info_required'
  | 'in_progress'
  | 'resolved'
  | 'closed';

export interface AppNotification {
  id: string;
  complaintId: string;
  type: NotificationType;
  title: LocalizedText;
  message: LocalizedText;
  timestamp: string;
  read: boolean;
  targetRoles: UserRole[];
}
