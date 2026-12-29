import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Landmark,
  LogOut,
  Menu,
  Shield,
  UserCheck,
  UserCircle2,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, NavLink, useMatch, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { LanguageSelector } from './LanguageSelector';
import { NotificationBell } from './NotificationBell';

function LoginChoice({ className, mobile, onSelect }: {
  className: string;
  mobile?: boolean;
  onSelect?: () => void;
}) {
  const { t } = useTranslation();
  const home = useMatch('/');
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (!panel.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [open]);

  if (!home) {
    return <Link to="/login" className={className} onClick={onSelect}>{t('nav.login')}</Link>;
  }

  const select = () => {
    setOpen(false);
    onSelect?.();
  };
  const option = 'flex items-center gap-2 rounded-md px-3 py-2.5 text-sm font-semibold hover:bg-teal-50 focus-visible:bg-teal-50';

  return (
    <div
      ref={panel}
      className="relative"
      onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}
      onKeyDown={e => {
        if (open && e.key === 'Escape') {
          setOpen(false);
          trigger.current?.focus();
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        className={className + ' flex w-full items-center justify-center gap-1'}
        aria-expanded={open}
        onClick={() => setOpen(value => !value)}
      >
        {t('nav.login')}
        <ChevronDown aria-hidden="true" className={open ? 'h-4 w-4 rotate-180' : 'h-4 w-4'} />
      </button>
      {open && (
        <div className={'absolute z-50 w-52 rounded-lg border border-slate-200 bg-white p-1 text-[#0F2942] shadow-lg ' +
          (mobile ? 'bottom-full left-0 mb-2' : 'right-0 top-full mt-2')}>
          <Link to="/login" onClick={select} className={option}>
            <UserCircle2 className="h-4 w-4 text-[#0D7A6F]" aria-hidden="true" />
            {t('nav.citizenLogin')}
          </Link>
          <Link to="/staff" onClick={select} className={option}>
            <Shield className="h-4 w-4 text-[#0D7A6F]" aria-hidden="true" />
            {t('nav.staffLogin')}
          </Link>
        </div>
      )}
    </div>
  );
}

export const Navbar: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user, logout } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems = [
    { to: '/', label: t('nav.home'), end: true },
    { to: '/departments', label: t('nav.departments') },
    { to: '/track', label: t('nav.trackComplaint') },
    { to: '/guidelines', label: t('nav.guidelines') },
    { to: '/about', label: t('nav.aboutUs') },
  ];

  const handleLogout = async () => {
    await logout();
    setMobileOpen(false);
    navigate('/');
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#183d61] bg-[#0F2942] text-white shadow-sm">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {/* Brand */}
        <Link
          to="/"
          className="flex items-center gap-2.5 rounded-lg focus-visible:outline-white"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0D7A6F] text-white shadow-xs">
            <Landmark className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <span className="block text-base font-bold leading-tight tracking-tight text-white">
              {t('brand.name')}
            </span>
            <span className="block text-[11px] font-medium text-slate-300">
              {t('brand.tagline')}
            </span>
          </div>
        </Link>

        {/* Desktop Nav Links */}
        <nav
          aria-label="Primary"
          className="hidden items-center gap-0.5 lg:flex xl:gap-1"
        >
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `whitespace-nowrap rounded-lg px-2.5 py-2 text-[13px] font-medium transition xl:px-3 xl:text-sm ${
                  isActive
                    ? 'bg-white/15 text-white'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        {/* Desktop Right Controls */}
        <div className="hidden items-center gap-2 lg:flex">
          <LanguageSelector darkSurface />

          {!user ? (
            <div className="flex items-center gap-2 pl-1">
              <LoginChoice className="whitespace-nowrap rounded-lg border border-white/25 px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-white/10" />
              <Link
                to="/register"
                className="whitespace-nowrap rounded-lg bg-[#0D7A6F] px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-[#0b665d]"
              >
                {t('nav.register')}
              </Link>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 pl-1">
              <NotificationBell />

              {user.role === 'officer' && (
                <Link
                  to="/officer"
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-amber-500/20 px-2.5 py-1.5 text-xs font-semibold text-amber-100 ring-1 ring-amber-400/40 hover:bg-amber-500/30"
                >
                  <UserCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {t('nav.officerDashboard')}
                </Link>
              )}

              {user.role === 'admin' && (
                <Link
                  to="/admin"
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-teal-500/20 px-2.5 py-1.5 text-xs font-semibold text-teal-100 ring-1 ring-teal-400/40 hover:bg-teal-500/30"
                >
                  <Shield className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {t('nav.adminDashboard')}
                </Link>
              )}

              <Link
                to="/profile"
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/20 bg-[#133658] px-2.5 py-1.5 text-xs font-medium text-white transition hover:bg-[#1a4773] xl:text-sm"
              >
                <UserCircle2 className="h-4 w-4 shrink-0 text-teal-300" aria-hidden="true" />
                <span className="max-w-24 truncate">{t('nav.profile')}</span>
              </Link>

              <button
                type="button"
                onClick={handleLogout}
                aria-label={t('nav.logout')}
                title={t('nav.logout')}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/20 text-slate-200 transition hover:bg-white/10 hover:text-white"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>

        {/* Mobile Right Controls */}
        <div className="flex items-center gap-2 lg:hidden">
          {user && <NotificationBell />}
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? t('nav.menuClose') : t('nav.menuOpen')}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-white/25 text-white hover:bg-white/10"
          >
            {mobileOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Collapsible Menu */}
      {mobileOpen && (
        <div className="border-t border-white/15 bg-[#0C2136] px-4 py-4 lg:hidden">
          <nav aria-label="Mobile Primary" className="space-y-1">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `block rounded-lg px-3 py-2.5 text-sm font-medium ${
                    isActive
                      ? 'bg-[#0D7A6F] text-white'
                      : 'text-slate-200 hover:bg-white/10'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="mt-4 border-t border-white/15 pt-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-300">
                {t('nav.languageLabel')}
              </span>
              <LanguageSelector compact darkSurface />
            </div>

            {!user ? (
              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <LoginChoice mobile onSelect={() => setMobileOpen(false)} className="rounded-lg border border-white/25 px-3 py-2 text-center text-sm font-semibold text-white" />
                <Link
                  to="/register"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg bg-[#0D7A6F] px-3 py-2 text-center text-sm font-semibold text-white"
                >
                  {t('nav.register')}
                </Link>
              </div>
            ) : (
              <div className="mt-4 space-y-2">
                {user.role === 'officer' && (
                  <Link
                    to="/officer"
                    onClick={() => setMobileOpen(false)}
                    className="block rounded-lg bg-amber-500/20 px-3 py-2 text-sm font-semibold text-amber-100"
                  >
                    {t('nav.officerDashboard')}
                  </Link>
                )}
                {user.role === 'admin' && (
                  <Link
                    to="/admin"
                    onClick={() => setMobileOpen(false)}
                    className="block rounded-lg bg-teal-500/20 px-3 py-2 text-sm font-semibold text-teal-100"
                  >
                    {t('nav.adminDashboard')}
                  </Link>
                )}
                <Link
                  to="/profile"
                  onClick={() => setMobileOpen(false)}
                  className="block rounded-lg bg-white/10 px-3 py-2 text-sm font-semibold text-white"
                >
                  {t('nav.profile')} ({user.fullName})
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full rounded-lg border border-white/20 px-3 py-2 text-left text-sm font-medium text-slate-200 hover:bg-white/10"
                >
                  {t('nav.logout')}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
