import React from 'react';
import { Shield, UserCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PrototypeNoticeBanner } from '../components/CommonStates';
import { Footer } from '../components/Footer';
import { Navbar } from '../components/Navbar';

interface LayoutProps {
  children: React.ReactNode;
}

export const PublicLayout: React.FC<LayoutProps> = ({ children }) => (
  <div className="flex min-h-screen flex-col bg-[#F6F8FB]">
    <Navbar />
    <PrototypeNoticeBanner />
    <main className="flex-1">{children}</main>
    <Footer />
  </div>
);

export const CitizenLayout: React.FC<LayoutProps> = ({ children }) => (
  <PublicLayout>{children}</PublicLayout>
);

export const OfficerLayout: React.FC<LayoutProps> = ({ children }) => {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-screen flex-col bg-[#F6F8FB]">
      <Navbar />
      <PrototypeNoticeBanner />
      <div className="border-b border-indigo-200 bg-indigo-50 px-4 py-2 text-xs font-medium text-indigo-950">
        <div className="mx-auto flex max-w-7xl items-center gap-2">
          <UserCheck className="h-4 w-4 text-indigo-700" aria-hidden="true" />
          <span>{t('officer.authWarning')}</span>
        </div>
      </div>
      <main className="flex-1">{children}</main>
      <Footer />
    </div>
  );
};

export const AdminLayout: React.FC<LayoutProps> = ({ children }) => {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-screen flex-col bg-[#F6F8FB]">
      <Navbar />
      <PrototypeNoticeBanner />
      <div className="border-b border-teal-200 bg-teal-50 px-4 py-2 text-xs font-medium text-teal-950">
        <div className="mx-auto flex max-w-7xl items-center gap-2">
          <Shield className="h-4 w-4 text-teal-700" aria-hidden="true" />
          <span>{t('admin.authWarning')}</span>
        </div>
      </div>
      <main className="flex-1">{children}</main>
      <Footer />
    </div>
  );
};
