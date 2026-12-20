import React, { useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';

export const NotificationBell: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const {
    user,
    language,
    notifications,
    markNotificationRead,
    markAllNotificationsRead,
  } = useApp();

  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  if (!user) return null;

  const visibleNotifications = notifications.filter((n) =>
    n.targetRoles.includes(user.role)
  );
  const unreadCount = visibleNotifications.filter((n) => !n.read).length;

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={t('notifications.title')}
        aria-expanded={open}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/20 bg-[#133658] text-white transition hover:bg-[#1a4773]"
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#0D7A6F] px-1 text-[10px] font-bold text-white ring-2 ring-[#0F2942]">
            {unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-lg sm:w-96">
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-[#0F2942]">
                {t('notifications.title')}
              </h3>
              {unreadCount > 0 && (
                <span className="rounded-full bg-[#E6F4F2] px-2 py-0.5 text-xs font-semibold text-[#0D7A6F]">
                  {unreadCount} {t('notifications.unreadCount')}
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllNotificationsRead}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#0D7A6F] hover:underline"
              >
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                {t('notifications.markAllRead')}
              </button>
            )}
          </div>

          <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
            {visibleNotifications.length === 0 ? (
              <p className="p-6 text-center text-sm text-slate-500">
                {t('notifications.empty')}
              </p>
            ) : (
              visibleNotifications.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    markNotificationRead(item.id);
                    setOpen(false);
                    if (user.role === 'officer') {
                      navigate('/officer');
                    } else {
                      navigate(`/profile/complaints/${item.complaintId}`);
                    }
                  }}
                  className={`block w-full px-4 py-3 text-left transition hover:bg-slate-50 ${
                    !item.read ? 'bg-teal-50/40' : 'bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-semibold text-[#0F2942]">
                      {item.title[language]}
                    </p>
                    {!item.read && (
                      <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#0D7A6F]" />
                    )}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    {item.message[language]}
                  </p>
                  <p className="mt-1.5 text-[11px] font-medium text-[#0D7A6F]">
                    {item.complaintId} · {t('notifications.viewComplaint')}
                  </p>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
