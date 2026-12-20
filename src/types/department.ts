import type { LocalizedList, LocalizedText } from './common';

export type DepartmentDomain =
  | 'infrastructure'
  | 'utilities'
  | 'health_sanitation'
  | 'social_welfare'
  | 'governance_safety'
  | 'agriculture_food';

export interface DepartmentSubcategory {
  id: string;
  name: LocalizedText;
  autoResolutionEligible: boolean;
  requiresHumanReview: boolean;
}

export interface DepartmentContactPlaceholder {
  phone: string;
  email: string;
  officeAddress: LocalizedText;
  workingHours: LocalizedText;
  isPlaceholder: true;
}

export interface Department {
  id: string;
  number: number;
  code: string;
  iconName: string;
  domain: DepartmentDomain;
  name: LocalizedText;
  shortDescription: LocalizedText;
  detailedDescription: LocalizedText;
  servicesHandled: LocalizedList;
  commonGrievances: LocalizedList;
  subcategories: DepartmentSubcategory[];
  contactPlaceholder: DepartmentContactPlaceholder;
}
