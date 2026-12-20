import type { AppNotification } from '../types/notification';

export const DEMO_NOTIFICATIONS: AppNotification[] = [
  {
    id: 'notif-1',
    complaintId: 'CR-2026-1042',
    type: 'in_progress',
    title: {
      en: 'Complaint Work In Progress',
      hi: 'शिकायत पर कार्य प्रगति पर है',
      mr: 'तक्रारीवर काम सुरू झाले आहे',
    },
    message: {
      en: 'Water Supply Department updated CR-2026-1042: Valve isolation and clamp replacement underway (Demo).',
      hi: 'जल आपूर्ति विभाग ने CR-2026-1042 अपडेट किया: वाल्व आइसोलेशन और क्लैंप बदलने का कार्य जारी (डेमो)।',
      mr: 'पाणीपुरवठा विभागाने CR-2026-1042 अद्यतनित केली: व्हॉल्व्ह बंद करून क्लॅम्प दुरुस्ती सुरू (डेमो).',
    },
    timestamp: '2026-12-18T14:20:00Z',
    read: false,
    targetRoles: ['citizen', 'officer', 'admin'],
  },
  {
    id: 'notif-2',
    complaintId: 'CR-2026-1015',
    type: 'info_required',
    title: {
      en: 'Additional Information Requested',
      hi: 'अतिरिक्त जानकारी की आवश्यकता है',
      mr: 'अतिरिक्त माहितीची आवश्यकता आहे',
    },
    message: {
      en: 'Sanitation Inspector requested exact landmark near Lane 3 junction for CR-2026-1015 (Demo).',
      hi: 'स्वच्छता निरीक्षक ने CR-2026-1015 के लिए गली 3 के पास सटीक स्थान की जानकारी मांगी है (डेमो)।',
      mr: 'स्वच्छता निरीक्षकांनी CR-2026-1015 साठी गल्ली ३ जवळील नेमकी खूण विचारली आहे (डेमो).',
    },
    timestamp: '2026-12-17T11:05:00Z',
    read: false,
    targetRoles: ['citizen'],
  },
  {
    id: 'notif-3',
    complaintId: 'CR-2026-1051',
    type: 'forwarded',
    title: {
      en: 'Complaint Forwarded to Department',
      hi: 'शिकायत संबंधित विभाग को भेजी गई',
      mr: 'तक्रार संबंधित विभागाकडे पाठवली',
    },
    message: {
      en: 'CR-2026-1051 was reviewed and forwarded to Public Works Department (Demo).',
      hi: 'CR-2026-1051 की समीक्षा कर इसे लोक निर्माण विभाग को भेजा गया है (डेमो)।',
      mr: 'CR-2026-1051 तपासून सार्वजनिक बांधकाम विभागाकडे पाठवली आहे (डेमो).',
    },
    timestamp: '2026-12-19T09:20:00Z',
    read: true,
    targetRoles: ['citizen', 'admin'],
  },
  {
    id: 'notif-4',
    complaintId: 'CR-2026-0987',
    type: 'resolved',
    title: {
      en: 'Official Resolution Recorded',
      hi: 'आधिकारिक समाधान दर्ज किया गया',
      mr: 'अधिकृत निवारण नोंदवले गेले',
    },
    message: {
      en: 'Electricity Distribution Department marked CR-2026-0987 as Resolved (Demo).',
      hi: 'विद्युत वितरण विभाग ने CR-2026-0987 को समाधानित के रूप में चिह्नित किया है (डेमो)।',
      mr: 'विद्युत वितरण विभागाने CR-2026-0987 चे निवारण झाल्याचे नोंदवले आहे (डेमो).',
    },
    timestamp: '2026-12-06T17:30:00Z',
    read: true,
    targetRoles: ['citizen'],
  },
  {
    id: 'notif-5',
    complaintId: 'CR-2026-1055',
    type: 'reviewed',
    title: {
      en: 'Department Review Started',
      hi: 'विभाग द्वारा समीक्षा प्रारंभ',
      mr: 'विभागाकडून तपासणी सुरू',
    },
    message: {
      en: 'Water Supply Officer started reviewing CR-2026-1055 (Low water pressure in Ganesh Nagar) (Demo).',
      hi: 'जल आपूर्ति अधिकारी ने CR-2026-1055 (गणेश नगर में कम दबाव) की समीक्षा शुरू की (डेमो)।',
      mr: 'पाणीपुरवठा अधिकाऱ्याने CR-2026-1055 (गणेश नगर कमी दाब) ची तपासणी सुरू केली (डेमो).',
    },
    timestamp: '2026-12-19T13:10:00Z',
    read: false,
    targetRoles: ['officer', 'admin'],
  },
];
