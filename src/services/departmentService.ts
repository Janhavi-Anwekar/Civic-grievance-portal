import { DEPARTMENTS } from '../mock-data/departments';
import type { LanguageCode } from '../types/common';
import type { Department, DepartmentDomain } from '../types/department';

export const departmentService = {
  getAll(): Department[] {
    return DEPARTMENTS;
  },

  getById(id: string): Department | undefined {
    return DEPARTMENTS.find((dept) => dept.id === id);
  },

  search(query: string, domain: DepartmentDomain | 'all', lang: LanguageCode): Department[] {
    const normalized = query.trim().toLowerCase();
    return DEPARTMENTS.filter((dept) => {
      const matchesDomain = domain === 'all' || dept.domain === domain;
      if (!matchesDomain) return false;
      if (!normalized) return true;

      const haystack = [
        dept.name[lang],
        dept.name.en,
        dept.shortDescription[lang],
        dept.code,
        ...dept.commonGrievances[lang],
        ...dept.servicesHandled[lang],
      ]
        .join(' ')
        .toLowerCase();

      return haystack.includes(normalized);
    });
  },
};
