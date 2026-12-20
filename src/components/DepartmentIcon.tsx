import React from 'react';
import {
  AlertTriangle,
  Baby,
  Building2,
  Bus,
  Compass,
  Construction,
  Droplets,
  FileSpreadsheet,
  GraduationCap,
  HeartPulse,
  Landmark,
  PawPrint,
  Scale,
  ShieldAlert,
  ShieldCheck,
  ShoppingBasket,
  Sprout,
  Trash2,
  Trees,
  Zap,
} from 'lucide-react';

const ICON_MAP = {
  Construction,
  Droplets,
  Trash2,
  HeartPulse,
  Zap,
  FileSpreadsheet,
  Trees,
  Building2,
  ShieldCheck,
  Baby,
  Scale,
  GraduationCap,
  Bus,
  Sprout,
  PawPrint,
  ShoppingBasket,
  ShieldAlert,
  AlertTriangle,
  Compass,
} as const;

export const DepartmentIcon: React.FC<{
  iconName: string;
  className?: string;
}> = ({ iconName, className = 'h-5 w-5' }) => {
  const Icon = ICON_MAP[iconName as keyof typeof ICON_MAP] ?? Landmark;
  return <Icon className={className} aria-hidden="true" />;
};
