import { DEMO_COMPLAINTS } from '../mock-data/complaints';
import { DEPARTMENTS } from '../mock-data/departments';
import type {
  Complaint,
  ComplaintStatus,
  NewComplaintSubmission,
} from '../types/complaint';

const STORAGE_KEY = 'civic_portal_demo_complaints_v1';

export const complaintService = {
  loadInitial(): Complaint[] {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Complaint[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch {
      // Fallback to static demonstration samples
    }
    return DEMO_COMPLAINTS;
  },

  saveAll(complaints: Complaint[]): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(complaints));
    } catch {
      // Ignore storage quota errors in prototype mode
    }
  },

  createDemoComplaint(
    payload: NewComplaintSubmission,
    citizenId?: string
  ): Complaint {
    const now = new Date().toISOString();
    const randomNum = Math.floor(2000 + Math.random() * 7999);
    const id = `DEMO-CR-2026-${randomNum}`;

    const selectedDept = payload.preferredDepartmentId
      ? DEPARTMENTS.find((d) => d.id === payload.preferredDepartmentId)
      : undefined;

    const assignedDept = selectedDept ?? DEPARTMENTS[18]; // District Grievance Coordination Cell for unassigned triage

    const defaultTitle =
      payload.title?.trim() ||
      payload.description.slice(0, 64).trim() +
        (payload.description.length > 64 ? '…' : '');

    return {
      id,
      citizenId,
      citizenSnapshot: payload.citizenSnapshot,
      title: defaultTitle,
      description: payload.description,
      originalLanguage: payload.inputLanguage,
      category: selectedDept
        ? selectedDept.name
        : {
            en: 'Pending AI Categorization (Demo)',
            hi: 'एआई वर्गीकरण लंबित (डेमो)',
            mr: 'एआय वर्गीकरण प्रलंबित (डेमो)',
          },
      subcategory: selectedDept?.subcategories[0]?.name ?? {
        en: 'Multi-Department Triage & Escalation',
        hi: 'बहु-विभागीय समन्वय एवं समीक्षा',
        mr: 'बहु-विभागीय समन्वय व फेरतपासणी',
      },
      departmentId: assignedDept.id,
      preferredDepartmentId: payload.preferredDepartmentId || undefined,
      location: payload.location,
      durationOfProblem: payload.durationOfProblem,
      affectedCount: payload.affectedCount,
      attachments: payload.attachments,
      inputMethod: payload.inputMethod,
      voiceTranscript: payload.voiceTranscript,
      status: 'submitted',
      urgency: 'medium',
      registeredAt: now,
      lastUpdatedAt: now,
      timeline: [
        {
          step: 'submitted',
          timestamp: now,
          completed: true,
          actorRole: 'citizen',
          note: {
            en: 'Submitted via Phase-1 UI prototype (mock storage only).',
            hi: 'फेज-1 यूआई प्रोटोटाइप के माध्यम से दर्ज (केवल मॉक डेटा)।',
            mr: 'फेज-१ यूआय प्रोटोटाइपद्वारे नोंदवली (केवळ मॉक डेटा).',
          },
        },
        { step: 'reviewed', completed: false },
        { step: 'assigned', completed: false },
        { step: 'in_progress', completed: false },
        { step: 'resolution_updated', completed: false },
        { step: 'resolved', completed: false },
      ],
      nextActionNote: {
        en: 'Queued for future AI extraction, category master validation, and department routing.',
        hi: 'भविष्य के एआई निष्कर्षण, श्रेणी सत्यापन और विभागीय आवंटन हेतु कतारबद्ध।',
        mr: 'भविष्यातील एआय विश्लेषण, विभाग पडताळणी व पुढील कार्यवाहीसाठी रांगेत.',
      },
      isDemoSample: true,
    };
  },

  verifyPublicTracking(
    complaints: Complaint[],
    trackingId: string,
    mobileNumber: string
  ): { found: boolean; verified: boolean; complaint?: Complaint } {
    const cleanedId = trackingId.trim().toUpperCase();
    const cleanedMobile = mobileNumber.replace(/\D/g, '').slice(-10);

    const match = complaints.find((c) => c.id.toUpperCase() === cleanedId);
    if (!match) {
      return { found: false, verified: false };
    }

    const storedMobile = match.citizenSnapshot.mobileNumber
      .replace(/\D/g, '')
      .slice(-10);

    if (!cleanedMobile || storedMobile !== cleanedMobile) {
      return { found: true, verified: false };
    }

    return { found: true, verified: true, complaint: match };
  },

  getNextTimelineOnStatus(
    complaint: Complaint,
    newStatus: ComplaintStatus,
    noteText?: string
  ): Complaint {
    const now = new Date().toISOString();
    const noteObj = noteText
      ? { en: noteText, hi: noteText, mr: noteText }
      : undefined;

    const stepOrder: Record<ComplaintStatus, number> = {
      submitted: 0,
      under_review: 1,
      assigned: 2,
      in_progress: 3,
      awaiting_citizen: 3,
      resolved: 5,
      closed: 5,
      rejected: 1,
    };

    const targetIdx = stepOrder[newStatus];
    const updatedTimeline = complaint.timeline.map((ev, index) => {
      if (index <= targetIdx) {
        return {
          ...ev,
          completed: true,
          timestamp: ev.timestamp ?? now,
          actorRole: ev.actorRole ?? ('officer' as const),
          note: index === targetIdx && noteObj ? noteObj : ev.note,
        };
      }
      return ev;
    });

    return {
      ...complaint,
      status: newStatus,
      lastUpdatedAt: now,
      officerNotes: noteText ?? complaint.officerNotes,
      timeline: updatedTimeline,
      verifiedResolution:
        newStatus === 'resolved' || newStatus === 'closed'
          ? complaint.verifiedResolution ?? {
              actionTaken: noteObj ?? {
                en: 'Verified resolution recorded by demo officer.',
                hi: 'डेमो अधिकारी द्वारा सत्यापित समाधान दर्ज किया गया।',
                mr: 'डेमो अधिकाऱ्याद्वारे अधिकृत निवारण नोंदवले गेले.',
              },
              howResolved: noteObj ?? {
                en: 'Inspection completed and corrective civic action verified in prototype.',
                hi: 'प्रोटोटाइप में निरीक्षण पूर्ण कर सुधारात्मक कार्रवाई सत्यापित की गई।',
                mr: 'प्रोटोटाइपमध्ये तपासणी पूर्ण करून सुधारात्मक कार्यवाहीची खात्री केली.',
              },
              resolvedByDepartmentId: complaint.departmentId,
              officerRoleLabel: {
                en: 'Department Officer (Demo Verification)',
                hi: 'विभागीय अधिकारी (डेमो सत्यापन)',
                mr: 'विभागीय अधिकारी (डेमो पडताळणी)',
              },
              resolutionDate: now,
              actualDuration: {
                en: 'Updated in Demo Session',
                hi: 'डेमो सत्र में अद्यतन',
                mr: 'डेमो सत्रात अद्यतनित',
              },
              officialNotes: noteObj ?? {
                en: 'Marked resolved by authorized department officer role (prototype).',
                hi: 'अधिकृत विभागीय अधिकारी भूमिका द्वारा समाधानित चिह्नित (प्रोटोटाइप)।',
                mr: 'अधिकृत विभागीय अधिकारी भूमिकेद्वारे निवारण नोंदवले (प्रोटोटाइप).',
              },
              verifiedByAuthorizedOfficer: true,
            }
          : complaint.verifiedResolution,
    };
  },
};
