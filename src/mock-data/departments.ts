import type { Department } from '../types/department';

export const DEPARTMENTS: Department[] = [
  {
    id: 'pwd',
    number: 1,
    code: 'PWD-01',
    iconName: 'Construction',
    domain: 'infrastructure',
    name: {
      en: 'Public Works Department',
      hi: 'लोक निर्माण विभाग',
      mr: 'सार्वजनिक बांधकाम विभाग',
    },
    shortDescription: {
      en: 'Maintains civic roads, bridges, footpaths, stormwater culverts, and public buildings.',
      hi: 'सड़कों, पुलों, फुटपाथों, नालियों और सार्वजनिक भवनों के निर्माण एवं रखरखाव की जिम्मेदारी।',
      mr: 'रस्ते, पूल, पदपथ, पावसाळी गटारे आणि सार्वजनिक इमारतींची देखभाल व दुरुस्ती.',
    },
    detailedDescription: {
      en: 'Handles repair and maintenance of municipal and district roads, potholes, broken footpaths, road safety signage, public bridges, and government building infrastructure.',
      hi: 'नगर और जिला सड़कों की मरम्मत, गड्ढों, टूटे फुटपाथ, सड़क सुरक्षा संकेतक, पुलों और सरकारी भवनों के बुनियादी ढांचे से संबंधित शिकायतों का निपटारा करता है।',
      mr: 'शहर व जिल्हा रस्त्यांची दुरुस्ती, खड्डे बुजवणे, तुटलेले पदपथ, रस्ता सुरक्षा फलक, पूल आणि शासकीय इमारतींच्या पायाभूत सुविधांशी संबंधित तक्रारी हाताळतो.',
    },
    servicesHandled: {
      en: ['Road & Pothole Repair', 'Footpath Maintenance', 'Bridge & Culvert Safety', 'Public Building Repairs'],
      hi: ['सड़क एवं गड्ढा मरम्मत', 'फुटपाथ रखरखाव', 'पुल एवं पुलिया सुरक्षा', 'सार्वजनिक भवन मरम्मत'],
      mr: ['रस्ते व खड्डे दुरुस्ती', 'पदपथ देखभाल', 'पूल व मोरी सुरक्षा', 'सार्वजनिक इमारत दुरुस्ती'],
    },
    commonGrievances: {
      en: ['Severe potholes on main road', 'Damaged footpath or divider', 'Waterlogged road due to blocked culvert', 'Unsafe bridge railing'],
      hi: ['मुख्य सड़क पर बड़े गड्ढे', 'टूटा हुआ फुटपाथ या डिवाइडर', 'पुलिया बंद होने से सड़क पर जलभराव', 'असुरक्षित पुल की रेलिंग'],
      mr: ['मुख्य रस्त्यावरील मोठे खड्डे', 'तुटलेला पदपथ किंवा दुभाजक', 'मोरी तुंबल्यामुळे रस्त्यावर साचलेले पाणी', 'पुलाचे असुरक्षित कठडे'],
    },
    subcategories: [
      {
        id: 'pwd-pothole',
        name: { en: 'Road Potholes & Resurfacing', hi: 'सड़क गड्ढे और डामरीकरण', mr: 'रस्त्यावरील खड्डे व डांबरीकरण' },
        autoResolutionEligible: false,
        requiresHumanReview: true,
      },
      {
        id: 'pwd-footpath',
        name: { en: 'Footpath & Drainage Cover Repair', hi: 'फुटपाथ और नाली ढक्कन मरम्मत', mr: 'पदपथ व गटार झाकण दुरुस्ती' },
        autoResolutionEligible: true,
        requiresHumanReview: false,
      },
    ],
    contactPlaceholder: {
      phone: '[Demo Placeholder: +91-0000-100101]',
      email: 'pwd.demo@civicportal.example',
      officeAddress: {
        en: '[Demo Placeholder] Executive Engineer Office, Civic Infrastructure Wing',
        hi: '[डेमो प्लेसहोल्डर] कार्यपालन अभियंता कार्यालय, नागरिक अवसंरचना प्रभाग',
        mr: '[डेमो प्लेसहोल्डर] कार्यकारी अभियंता कार्यालय, नागरी पायाभूत सुविधा विभाग',
      },
      workingHours: {
        en: 'Mon–Fri, 10:00 AM – 5:30 PM (Demo Schedule)',
        hi: 'सोम–शुक्र, सुबह 10:00 – शाम 5:30 (डेमो समय)',
        mr: 'सोम–शुक्र, सकाळी १०:०० – सायं ५:३० (डेमो वेळ)',
      },
      isPlaceholder: true,
    },
  },
  {
    id: 'water-supply',
    number: 2,
    code: 'WSD-02',
    iconName: 'Droplets',
    domain: 'utilities',
    name: {
      en: 'Water Supply Department',
      hi: 'जल आपूर्ति विभाग',
      mr: 'पाणीपुरवठा विभाग',
    },
    shortDescription: {
      en: 'Manages drinking water pipelines, supply schedules, water quality, and leakages.',
      hi: 'पेयजल पाइपलाइन, जलापूर्ति समय, पानी की गुणवत्ता और रिसाव की रोकथाम का प्रबंधन।',
      mr: 'पिण्याच्या पाण्याच्या जलवाहिन्या, पाणीपुरवठा वेळापत्रक, पाण्याची गुणवत्ता व गळती व्यवस्थापन.',
    },
    detailedDescription: {
      en: 'Responsible for clean drinking water supply, main pipeline burst repairs, low pressure resolution, water contamination testing, and public standpost maintenance.',
      hi: 'स्वच्छ पेयजल की आपूर्ति, मुख्य पाइपलाइन टूटने की मरम्मत, कम दबाव की समस्या, पानी के दूषित होने की जांच और सार्वजनिक नलों के रखरखाव के लिए जिम्मेदार।',
      mr: 'स्वच्छ पिण्याच्या पाण्याचा पुरवठा, मुख्य जलवाहिनी गळती दुरुस्ती, कमी दाबाची समस्या, दूषित पाण्याची तपासणी व सार्वजनिक नळ देखभालीसाठी जबाबदार.',
    },
    servicesHandled: {
      en: ['Drinking Water Supply', 'Pipeline Leak Repair', 'Water Quality Testing', 'New Tap Connections'],
      hi: ['पेयजल आपूर्ति', 'पाइपलाइन रिसाव मरम्मत', 'जल गुणवत्ता जांच', 'नया नल कनेक्शन'],
      mr: ['पिण्याचा पाणीपुरवठा', 'जलवाहिनी गळती दुरुस्ती', 'पाणी गुणवत्ता तपासणी', 'नवीन नळ जोडणी'],
    },
    commonGrievances: {
      en: ['Irregular or no water supply', 'Contaminated or muddy tap water', 'Major pipeline leakage on street', 'Low water pressure in ward'],
      hi: ['अनियमित या बंद जल आपूर्ति', 'नल से गंदा या मटमैला पानी आना', 'सड़क पर मुख्य पाइपलाइन से रिसाव', 'वार्ड में कम पानी का दबाव'],
      mr: ['अनियमित किंवा बंद पाणीपुरवठा', 'नळाला गढूळ किंवा दूषित पाणी येणे', 'रस्त्यावर मुख्य जलवाहिनीतून गळती', 'प्रभागात कमी दाबाने पाणी येणे'],
    },
    subcategories: [
      {
        id: 'wsd-leakage',
        name: { en: 'Pipeline Burst / Leakage', hi: 'पाइपलाइन रिसाव / टूटना', mr: 'जलवाहिनी गळती / फुटणे' },
        autoResolutionEligible: false,
        requiresHumanReview: true,
      },
      {
        id: 'wsd-quality',
        name: { en: 'Water Contamination / Low Pressure', hi: 'दूषित जल / कम दबाव', mr: 'दूषित पाणी / कमी दाब' },
        autoResolutionEligible: true,
        requiresHumanReview: false,
      },
    ],
    contactPlaceholder: {
      phone: '[Demo Placeholder: +91-0000-100102]',
      email: 'water.demo@civicportal.example',
      officeAddress: {
        en: '[Demo Placeholder] Municipal Water Works Office, Central Utility Block',
        hi: '[डेमो प्लेसहोल्डर] नगर जल कार्य कार्यालय, केंद्रीय उपयोगिता खंड',
        mr: '[डेमो प्लेसहोल्डर] महानगर जलपुरवठा कार्यालय, मध्यवर्ती सुविधा केंद्र',
      },
      workingHours: {
        en: 'Mon–Sat, 9:30 AM – 6:00 PM (Demo Schedule)',
        hi: 'सोम–शनि, सुबह 9:30 – शाम 6:00 (डेमो समय)',
        mr: 'सोम–शनि, सकाळी ९:३० – सायं ६:०० (डेमो वेळ)',
      },
      isPlaceholder: true,
    },
  },
  {
    id: 'sanitation',
    number: 3,
    code: 'SAN-03',
    iconName: 'Trash2',
    domain: 'health_sanitation',
    name: {
      en: 'Sanitation Department',
      hi: 'स्वच्छता एवं सफाई विभाग',
      mr: 'स्वच्छता व घनकचरा व्यवस्थापन विभाग',
    },
    shortDescription: {
      en: 'Oversees door-to-door waste collection, street sweeping, open drains, and public toilets.',
      hi: 'घर-घर कचरा संग्रहण, सड़क सफाई, खुली नालियों और सार्वजनिक शौचालयों की देखरेख।',
      mr: 'घरोघरी कचरा संकलन, रस्ते सफाई, उघडी गटारे आणि सार्वजनिक स्वच्छतागृहांची देखभाल.',
    },
    detailedDescription: {
      en: 'Ensures urban and semi-urban cleanliness, solid waste management, clearing choked drains, removal of garbage dumps, and upkeep of community sanitation facilities.',
      hi: 'शहरी और कस्बाई स्वच्छता, ठोस अपशिष्ट प्रबंधन, जाम नालियों की सफाई, कचरे के ढेर हटाने और सामुदायिक शौचालयों के रखरखाव को सुनिश्चित करता है।',
      mr: 'शहरी स्वच्छता, घनकचरा व्यवस्थापन, तुंबलेली गटारे साफ करणे, कचऱ्याचे ढीग हटवणे व सार्वजनिक शौचालयांची स्वच्छता सुनिश्चित करतो.',
    },
    servicesHandled: {
      en: ['Door-to-Door Waste Collection', 'Drain Desilting', 'Street Sweeping', 'Public Toilet Maintenance'],
      hi: ['घर-घर कचरा संग्रहण', 'नाली की सफाई', 'सड़क झाड़ू व्यवस्था', 'सार्वजनिक शौचालय रखरखाव'],
      mr: ['घरोघरी कचरा संकलन', 'गटार सफाई', 'रस्ते झाडलोट व्यवस्था', 'सार्वजनिक स्वच्छतागृह देखभाल'],
    },
    commonGrievances: {
      en: ['Garbage van not visiting area', 'Overflowing open drain', 'Illegal garbage dumping spot', 'Unclean public washroom'],
      hi: ['क्षेत्र में कचरा गाड़ी न आना', 'खुली नाली से गंदा पानी बहना', 'अवैध कचरा डंपिंग स्थल', 'सार्वजनिक शौचालय में गंदगी'],
      mr: ['परिसरात कचरा गाडी न येणे', 'तुंबलेल्या गटाराचे पाणी रस्त्यावर येणे', 'बेकायदेशीर कचरा टाकण्याचे ठिकाण', 'अस्वच्छ सार्वजनिक स्वच्छतागृह'],
    },
    subcategories: [
      {
        id: 'san-waste',
        name: { en: 'Garbage Collection Delay', hi: 'कचरा संग्रहण में देरी', mr: 'कचरा संकलनास विलंब' },
        autoResolutionEligible: true,
        requiresHumanReview: false,
      },
      {
        id: 'san-drain',
        name: { en: 'Blocked Sewer / Open Drain', hi: 'जाम सीवर / खुली नाली', mr: 'तुंबलेले गटार / सांडपाणी' },
        autoResolutionEligible: false,
        requiresHumanReview: true,
      },
    ],
    contactPlaceholder: {
      phone: '[Demo Placeholder: +91-0000-100103]',
      email: 'sanitation.demo@civicportal.example',
      officeAddress: {
        en: '[Demo Placeholder] Solid Waste & Sanitation Cell, Civic Bhavan',
        hi: '[डेमो प्लेसहोल्डर] ठोस अपशिष्ट एवं स्वच्छता प्रकोष्ठ, नागरिक भवन',
        mr: '[डेमो प्लेसहोल्डर] घनकचरा व स्वच्छता कक्ष, नागरी भवन',
      },
      workingHours: {
        en: 'Mon–Sat, 7:00 AM – 4:00 PM (Demo Schedule)',
        hi: 'सोम–शनि, सुबह 7:00 – शाम 4:00 (डेमो समय)',
        mr: 'सोम–शनि, सकाळी ७:०० – दु. ४:०० (डेमो वेळ)',
      },
      isPlaceholder: true,
    },
  },
  {
    id: 'public-health',
    number: 4,
    code: 'PHD-04',
    iconName: 'HeartPulse',
    domain: 'health_sanitation',
    name: {
      en: 'Public Health Department',
      hi: 'लोक स्वास्थ्य विभाग',
      mr: 'सार्वजनिक आरोग्य विभाग',
    },
    shortDescription: {
      en: 'Handles primary health centres, vector control, immunization camps, and civic hygiene.',
      hi: 'प्राथमिक स्वास्थ्य केंद्र, मच्छर नियंत्रण, टीकाकरण शिविर और जन स्वास्थ्य सेवाओं का संचालन।',
      mr: 'प्राथमिक आरोग्य केंद्रे, कीटक नियंत्रण, लसीकरण शिबिरे व नागरी आरोग्य सेवांचे व्यवस्थापन.',
    },
    detailedDescription: {
      en: 'Coordinates civic hospitals, primary health clinics, dengue/malaria fogging drives, outbreak prevention, and medicine availability in public dispensaries.',
      hi: 'सरकारी चिकित्सालयों, प्राथमिक स्वास्थ्य केंद्रों, डेंगू/मलेरिया फॉगिंग अभियान, महामारी रोकथाम और औषधालयों में दवाओं की उपलब्धता का समन्वय करता है।',
      mr: 'शासकीय दवाखाने, प्राथमिक आरोग्य केंद्रे, डेंग्यू/मलेरिया धूरफवारणी मोहीम, साथरोग प्रतिबंध व औषध उपलब्धतेचे समन्वय करतो.',
    },
    servicesHandled: {
      en: ['Primary Health Centres', 'Vector & Mosquito Control', 'Disease Prevention', 'Public Dispensary Services'],
      hi: ['प्राथमिक स्वास्थ्य केंद्र', 'मच्छर एवं वेक्टर नियंत्रण', 'रोग रोकथाम अभियान', 'सरकारी औषधालय सेवाएं'],
      mr: ['प्राथमिक आरोग्य केंद्रे', 'डास व कीटक नियंत्रण', 'साथरोग प्रतिबंध मोहीम', 'शासकीय दवाखाना सेवा'],
    },
    commonGrievances: {
      en: ['Need for mosquito fogging in locality', 'Shortage of essential medicines at clinic', 'Unclean hospital premises', 'Seasonal health checkup request'],
      hi: ['मोहल्ले में मच्छर फॉगिंग की आवश्यकता', 'स्वास्थ्य केंद्र में आवश्यक दवाओं की कमी', 'अस्पताल परिसर में गंदगी', 'मौसमी स्वास्थ्य जांच शिविर का अनुरोध'],
      mr: ['परिसरात डास धूरफवारणीची आवश्यकता', 'आरोग्य केंद्रात आवश्यक औषधांचा तुटवडा', 'रुग्णालय परिसरातील अस्वच्छता', 'हंगामी आरोग्य तपासणी शिबिराची मागणी'],
    },
    subcategories: [
      {
        id: 'phd-fogging',
        name: { en: 'Mosquito Fogging & Vector Control', hi: 'मच्छर फॉगिंग एवं नियंत्रण', mr: 'डास धूरफवारणी व कीटक नियंत्रण' },
        autoResolutionEligible: true,
        requiresHumanReview: false,
      },
      {
        id: 'phd-clinic',
        name: { en: 'Health Centre Service Quality', hi: 'स्वास्थ्य केंद्र सेवा गुणवत्ता', mr: 'आरोग्य केंद्र सेवा गुणवत्ता' },
        autoResolutionEligible: false,
        requiresHumanReview: true,
      },
    ],
    contactPlaceholder: {
      phone: '[Demo Placeholder: +91-0000-100104]',
      email: 'health.demo@civicportal.example',
      officeAddress: {
        en: '[Demo Placeholder] District Health Officer Wing, Civic Health Complex',
        hi: '[डेमो प्लेसहोल्डर] जिला स्वास्थ्य अधिकारी प्रभाग, स्वास्थ्य परिसर',
        mr: '[डेमो प्लेसहोल्डर] जिल्हा आरोग्य अधिकारी कार्यालय, आरोग्य संकुल',
      },
      workingHours: {
        en: 'Mon–Sat, 9:00 AM – 5:00 PM (Demo Schedule)',
        hi: 'सोम–शनि, सुबह 9:00 – शाम 5:00 (डेमो समय)',
        mr: 'सोम–शनि, सकाळी ९:०० – सायं ५:०० (डेमो वेळ)',
      },
      isPlaceholder: true,
    },
  },
  {
    id: 'electricity',
    number: 5,
    code: 'ELD-05',
    iconName: 'Zap',
    domain: 'utilities',
    name: {
      en: 'Electricity Distribution Department',
      hi: 'विद्युत वितरण विभाग',
      mr: 'विद्युत वितरण विभाग',
    },
    shortDescription: {
      en: 'Manages power supply, street lights, transformers, fallen wires, and billing grievances.',
      hi: 'बिजली आपूर्ति, स्ट्रीट लाइट, ट्रांसफार्मर, टूटे तार और बिजली बिल शिकायतों का समाधान।',
      mr: 'वीजपुरवठा, पथदिवे, ट्रान्सफॉर्मर, तुटलेल्या वीज तारा आणि वीज बिलांच्या तक्रारींचे निवारण.',
    },
    detailedDescription: {
      en: 'Addresses power outages, faulty transformers, hazardous exposed cables, non-functional municipal streetlights, and meter or billing discrepancies.',
      hi: 'बिजली कटौती, खराब ट्रांसफार्मर, खुले या लटकते खतरनाक तार, बंद स्ट्रीट लाइट और मीटर या बिलिंग त्रुटियों का निवारण करता है।',
      mr: 'वीज खंडित होणे, नादुरुस्त ट्रान्सफॉर्मर, लोंबकळणाऱ्या धोकादायक तारा, बंद पथदिवे आणि मीटर किंवा बिलातील त्रुटींचे निराकरण करतो.',
    },
    servicesHandled: {
      en: ['Power Outage Restoration', 'Streetlight Maintenance', 'Transformer & Pole Safety', 'Meter & Billing Review'],
      hi: ['विद्युत आपूर्ति बहाली', 'स्ट्रीट लाइट रखरखाव', 'ट्रांसफार्मर एवं खंभा सुरक्षा', 'मीटर एवं बिल समीक्षा'],
      mr: ['वीजपुरवठा पूर्ववत करणे', 'पथदिवे देखभाल', 'ट्रान्सफॉर्मर व खांब सुरक्षा', 'मीटर व बिल तपासणी'],
    },
    commonGrievances: {
      en: ['Streetlights non-functional for days', 'Frequent power tripping', 'Sparking or hanging electric wire', 'Faulty electricity meter reading'],
      hi: ['कई दिनों से स्ट्रीट लाइट बंद होना', 'बार-बार बिजली ट्रिप होना', 'खंभे से तार में चिंगारी या लटकना', 'बिजली मीटर रीडिंग में गड़बड़ी'],
      mr: ['अनेक दिवसांपासून पथदिवे बंद असणे', 'वारंवार वीज पुरवठा खंडित होणे', 'खांबावरून लोंबकळणारी किंवा ठिणग्या उडणारी तार', 'वीज मीटर रिडिंगमधील चूक'],
    },
    subcategories: [
      {
        id: 'eld-streetlight',
        name: { en: 'Streetlight Non-Functional', hi: 'स्ट्रीट लाइट बंद होना', mr: 'पथदिवे बंद असणे' },
        autoResolutionEligible: true,
        requiresHumanReview: false,
      },
      {
        id: 'eld-hazard',
        name: { en: 'Live Wire / Transformer Hazard', hi: 'खुला तार / ट्रांसफार्मर खतरा', mr: 'धोकादायक वीज तार / ट्रान्सफॉर्मर' },
        autoResolutionEligible: false,
        requiresHumanReview: true,
      },
    ],
    contactPlaceholder: {
      phone: '[Demo Placeholder: +91-0000-100105]',
      email: 'electricity.demo@civicportal.example',
      officeAddress: {
        en: '[Demo Placeholder] Power Distribution Sub-Division Office',
        hi: '[डेमो प्लेसहोल्डर] विद्युत वितरण उप-संभाग कार्यालय',
        mr: '[डेमो प्लेसहोल्डर] विद्युत वितरण उपविभागीय कार्यालय',
      },
      workingHours: {
        en: 'Mon–Sat, 9:30 AM – 5:30 PM (Demo Schedule)',
        hi: 'सोम–शनि, सुबह 9:30 – शाम 5:30 (डेमो समय)',
        mr: 'सोम–शनि, सकाळी ९:३० – सायं ५:३० (डेमो वेळ)',
      },
      isPlaceholder: true,
    },
  },
  {
    id: 'revenue',
    number: 6,
    code: 'REV-06',
    iconName: 'FileSpreadsheet',
    domain: 'governance_safety',
    name: {
      en: 'Revenue Department',
      hi: 'राजस्व विभाग',
      mr: 'महसूल विभाग',
    },
    shortDescription: {
      en: 'Handles land records, property mutation, income/caste/domicile certificates, and tax records.',
      hi: 'भूमि अभिलेख, नामांतरण, आय/जाति/निवास प्रमाणपत्र और राजस्व कर अभिलेखों का प्रबंधन।',
      mr: 'जमीन दप्तर, फेरफार नोंदी, उत्पन्न/जात/रहिवासी दाखले आणि महसूल कर नोंदींचे कामकाज.',
    },
    detailedDescription: {
      en: 'Facilitates land record corrections, 7/12 or khata extracts, mutation delays, revenue certificate issuance, and encroachment reporting on public revenue land.',
      hi: 'भूमि अभिलेख सुधार, खतौनी/7-12 उद्धरण, नामांतरण में देरी, प्रमाणपत्र जारी करने और सरकारी राजस्व भूमि पर अतिक्रमण से जुड़े मामलों का निराकरण करता है।',
      mr: 'जमीन दप्तर दुरुस्ती, ७/१२ उतारा, फेरफार प्रलंबित प्रकरणे, शासकीय दाखले वितरण व शासकीय जमिनीवरील अतिक्रमणाशी संबंधित तक्रारी हाताळतो.',
    },
    servicesHandled: {
      en: ['Land & Property Records', 'Certificate Issuance Delays', 'Mutation Corrections', 'Public Land Encroachment'],
      hi: ['भूमि एवं संपत्ति अभिलेख', 'प्रमाणपत्र वितरण विलंब', 'नामांतरण सुधार', 'सरकारी भूमि अतिक्रमण'],
      mr: ['जमीन व मालमत्ता नोंदी', 'दाखले वितरणातील विलंब', 'फेरफार दुरुस्ती', 'शासकीय जमिनीवरील अतिक्रमण'],
    },
    commonGrievances: {
      en: ['Delay in domicile or income certificate', 'Error in land record entry', 'Pending property mutation application', 'Encroachment on public land'],
      hi: ['निवास या आय प्रमाणपत्र में देरी', 'भूमि अभिलेख प्रविष्टि में त्रुटि', 'लंबित नामांतरण आवेदन', 'सार्वजनिक भूमि पर अतिक्रमण'],
      mr: ['उत्पन्न किंवा रहिवासी दाखल्यास विलंब', '७/१२ उताऱ्यातील नावात किंवा क्षेत्रात चूक', 'प्रलंबित फेरफार नोंद अर्ज', 'सार्वजनिक जागेवरील अतिक्रमण'],
    },
    subcategories: [
      {
        id: 'rev-cert',
        name: { en: 'Certificate / Document Delay', hi: 'प्रमाणपत्र / दस्तावेज विलंब', mr: 'दाखला / दस्तऐवज विलंब' },
        autoResolutionEligible: true,
        requiresHumanReview: false,
      },
      {
        id: 'rev-land',
        name: { en: 'Land Record / Encroachment', hi: 'भूमि अभिलेख / अतिक्रमण', mr: 'जमीन नोंद / अतिक्रमण' },
        autoResolutionEligible: false,
        requiresHumanReview: true,
      },
    ],
    contactPlaceholder: {
      phone: '[Demo Placeholder: +91-0000-100106]',
      email: 'revenue.demo@civicportal.example',
      officeAddress: {
        en: '[Demo Placeholder] Tehsil & Revenue Office, Collectorate Annexe',
        hi: '[डेमो प्लेसहोल्डर] तहसील एवं राजस्व कार्यालय, कलेक्ट्रेट परिसर',
        mr: '[डेमो प्लेसहोल्डर] तहसील व महसूल कार्यालय, जिल्हाधिकारी संकुल',
      },
      workingHours: {
        en: 'Mon–Fri, 10:00 AM – 5:45 PM (Demo Schedule)',
        hi: 'सोम–शुक्र, सुबह 10:00 – शाम 5:45 (डेमो समय)',
        mr: 'सोम–शुक्र, सकाळी १०:०० – सायं ५:४५ (डेमो वेळ)',
      },
      isPlaceholder: true,
    },
  },
  {
    id: 'rural-development',
    number: 7,
    code: 'RDD-07',
    iconName: 'Trees',
    domain: 'infrastructure',
    name: {
      en: 'Rural Development Department',
      hi: 'ग्रामीण विकास विभाग',
      mr: 'ग्रामविकास विभाग',
    },
    shortDescription: {
      en: 'Supports Gram Panchayat infrastructure, village roads, rural housing, and drinking water.',
      hi: 'ग्राम पंचायत बुनियादी ढांचे, ग्रामीण सड़कों, आवास और ग्रामीण पेयजल योजनाओं का संचालन।',
      mr: 'ग्रामपंचायत पायाभूत सुविधा, ग्रामीण रस्ते, घरकुल योजना व ग्रामीण पाणीपुरवठा कामे.',
    },
    detailedDescription: {
      en: 'Manages Panchayat-level civic amenities, rural connectivity roads, community halls, rural employment works, and village sanitation initiatives.',
      hi: 'ग्राम पंचायत स्तर की नागरिक सुविधाओं, ग्रामीण संपर्क मार्गों, सामुदायिक भवनों, रोजगार योजनाओं और ग्राम स्वच्छता कार्यों का प्रबंधन करता है।',
      mr: 'ग्रामपंचायत स्तरावरील नागरी सुविधा, ग्रामीण जोड रस्ते, समाज मंदिरे, रोजगार हमी कामे व ग्राम स्वच्छता उपक्रमांचे व्यवस्थापन करतो.',
    },
    servicesHandled: {
      en: ['Village Roads & Drainage', 'Gram Panchayat Services', 'Rural Housing Schemes', 'Community Infrastructure'],
      hi: ['ग्रामीण सड़क एवं नाली', 'ग्राम पंचायत सेवाएं', 'ग्रामीण आवास योजनाएं', 'सामुदायिक अवसंरचना'],
      mr: ['ग्रामीण रस्ते व गटारे', 'ग्रामपंचायत सेवा', 'ग्रामीण घरकुल योजना', 'सामुदायिक पायाभूत सुविधा'],
    },
    commonGrievances: {
      en: ['Damaged village approach road', 'Non-working village handpump', 'Delay in Panchayat scheme verification', 'Village drainage stagnation'],
      hi: ['गांव की मुख्य संपर्क सड़क खराब होना', 'गांव का हैंडपंप खराब होना', 'पंचायत योजना सत्यापन में देरी', 'गांव की नाली में पानी रुकना'],
      mr: ['गावाकडे येणारा मुख्य रस्ता खराब असणे', 'गावातील हातपंप नादुरुस्त असणे', 'ग्रामपंचायत योजना पडताळणीस विलंब', 'गावातील सांडपाणी साचणे'],
    },
    subcategories: [
      {
        id: 'rdd-infra',
        name: { en: 'Village Road & Handpump Repair', hi: 'ग्रामीण सड़क एवं हैंडपंप मरम्मत', mr: 'ग्रामीण रस्ता व हातपंप दुरुस्ती' },
        autoResolutionEligible: false,
        requiresHumanReview: true,
      },
    ],
    contactPlaceholder: {
      phone: '[Demo Placeholder: +91-0000-100107]',
      email: 'rural.demo@civicportal.example',
      officeAddress: {
        en: '[Demo Placeholder] Zilla Parishad Rural Development Wing',
        hi: '[डेमो प्लेसहोल्डर] जिला परिषद ग्रामीण विकास प्रभाग',
        mr: '[डेमो प्लेसहोल्डर] जिल्हा परिषद ग्रामविकास विभाग',
      },
      workingHours: {
        en: 'Mon–Fri, 10:00 AM – 5:30 PM (Demo Schedule)',
        hi: 'सोम–शुक्र, सुबह 10:00 – शाम 5:30 (डेमो समय)',
        mr: 'सोम–शुक्र, सकाळी १०:०० – सायं ५:३० (डेमो वेळ)',
      },
      isPlaceholder: true,
    },
  },
  {
    id: 'municipal-admin',
    number: 8,
    code: 'MAD-08',
    iconName: 'Building2',
    domain: 'governance_safety',
    name: {
      en: 'Municipal Administration',
      hi: 'नगर प्रशासन विभाग',
      mr: 'नगर प्रशासन विभाग',
    },
    shortDescription: {
      en: 'Handles municipal licensing, birth/death certificates, parks, property tax, and ward issues.',
      hi: 'नगर पालिका लाइसेंस, जन्म/मृत्यु प्रमाणपत्र, उद्यान, संपत्ति कर और वार्ड सेवाओं का प्रबंधन।',
      mr: 'नगरपालिका परवाने, जन्म/मृत्यू दाखले, उद्याने, मालमत्ता कर आणि प्रभाग स्तरावरील सेवा.',
    },
    detailedDescription: {
      en: 'Coordinates ward-level municipal services, birth and death registration certificates, public parks, trade licenses, stray animal control, and building permissions.',
      hi: 'वार्ड स्तरीय नगर सेवाओं, जन्म एवं मृत्यु पंजीकरण प्रमाणपत्र, सार्वजनिक उद्यानों, व्यापार लाइसेंस और भवन अनुमति से जुड़ी शिकायतों का समन्वय करता है।',
      mr: 'प्रभाग स्तरावरील नागरी सेवा, जन्म व मृत्यू नोंदणी दाखले, सार्वजनिक उद्याने, व्यवसाय परवाने व बांधकाम परवानगीशी संबंधित तक्रारी हाताळतो.',
    },
    servicesHandled: {
      en: ['Birth & Death Certificates', 'Property Tax Queries', 'Public Parks Maintenance', 'Trade & Building Permits'],
      hi: ['जन्म एवं मृत्यु प्रमाणपत्र', 'संपत्ति कर प्रश्न', 'सार्वजनिक उद्यान रखरखाव', 'व्यापार एवं भवन अनुमति'],
      mr: ['जन्म व मृत्यू दाखले', 'मालमत्ता कर तक्रारी', 'सार्वजनिक उद्यान देखभाल', 'व्यवसाय व बांधकाम परवाना'],
    },
    commonGrievances: {
      en: ['Delay in birth certificate correction', 'Broken swings or lights in civic park', 'Property tax assessment discrepancy', 'Unauthorized commercial hoarding'],
      hi: ['जन्म प्रमाणपत्र सुधार में देरी', 'सार्वजनिक पार्क में झूले या लाइट खराब होना', 'संपत्ति कर मूल्यांकन में त्रुटि', 'अनधिकृत व्यावसायिक होर्डिंग'],
      mr: ['जन्म दाखल्यातील दुरुस्तीस विलंब', 'उद्यानातील खेळणी किंवा दिवे नादुरुस्त असणे', 'मालमत्ता कर आकारणीतील तफावत', 'अनधिकृत जाहिरात फलक'],
    },
    subcategories: [
      {
        id: 'mad-certs',
        name: { en: 'Municipal Certificate / Tax Query', hi: 'नगर प्रमाणपत्र / कर प्रश्न', mr: 'महानगर दाखला / कर चौकशी' },
        autoResolutionEligible: true,
        requiresHumanReview: false,
      },
      {
        id: 'mad-parks',
        name: { en: 'Civic Park & Ward Amenities', hi: 'सार्वजनिक पार्क एवं वार्ड सुविधाएं', mr: 'उद्यान व प्रभाग सुविधा' },
        autoResolutionEligible: false,
        requiresHumanReview: true,
      },
    ],
    contactPlaceholder: {
      phone: '[Demo Placeholder: +91-0000-100108]',
      email: 'municipal.demo@civicportal.example',
      officeAddress: {
        en: '[Demo Placeholder] Municipal Corporation Citizen Facilitation Centre',
        hi: '[डेमो प्लेसहोल्डर] नगर निगम नागरिक सुविधा केंद्र',
        mr: '[डेमो प्लेसहोल्डर] महानगरपालिका नागरी सुविधा केंद्र',
      },
      workingHours: {
        en: 'Mon–Sat, 9:30 AM – 5:30 PM (Demo Schedule)',
        hi: 'सोम–शनि, सुबह 9:30 – शाम 5:30 (डेमो समय)',
        mr: 'सोम–शनि, सकाळी ९:३० – सायं ५:३० (डेमो वेळ)',
      },
      isPlaceholder: true,
    },
  },
  {
    id: 'women-support',
    number: 9,
    code: 'WSC-09',
    iconName: 'ShieldCheck',
    domain: 'social_welfare',
    name: {
      en: 'District Women Support Cell',
      hi: 'जिला महिला सहायता प्रकोष्ठ',
      mr: 'जिल्हा महिला सहाय्यता कक्ष',
    },
    shortDescription: {
      en: 'Provides confidential grievance assistance, welfare scheme support, and women safety guidance.',
      hi: 'महिलाओं के लिए गोपनीय शिकायत सहायता, कल्याणकारी योजना सहयोग और सुरक्षा मार्गदर्शन।',
      mr: 'महिलांसाठी गोपनीय तक्रार सहाय्य, कल्याणकारी योजना मदत आणि सुरक्षितता मार्गदर्शन.',
    },
    detailedDescription: {
      en: 'Handles women welfare schemes, workplace safety grievances, One Stop Centre referrals, and confidential support requests under strict identity-protection rules.',
      hi: 'महिला कल्याण योजनाओं, कार्यस्थल सुरक्षा शिकायतों, वन-स्टॉप सेंटर सहायता और सख्त पहचान-गोपनीयता नियमों के तहत संवेदनशील आवेदनों का निराकरण करता है।',
      mr: 'महिला कल्याण योजना, कामाच्या ठिकाणी सुरक्षिततेबाबत तक्रारी, वन स्टॉप सेंटर सहाय्य व कडक गोपनीयता नियमांतर्गत संवेदनशील प्रकरणांची हाताळणी करतो.',
    },
    servicesHandled: {
      en: ['Confidential Support Intake', 'Women Welfare Schemes', 'Workplace Safety Escalation', 'Legal Aid Referral'],
      hi: ['गोपनीय सहायता पंजीकरण', 'महिला कल्याण योजनाएं', 'कार्यस्थल सुरक्षा सहायता', 'विधिक सहायता संदर्भ'],
      mr: ['गोपनीय सहाय्य नोंदणी', 'महिला कल्याण योजना', 'कामाच्या ठिकाणी सुरक्षितता', 'कायदेशीर सल्ला संदर्भ'],
    },
    commonGrievances: {
      en: ['Delay in women welfare pension/benefit', 'Need for safe transit lighting near hostel', 'Confidential workplace grievance', 'Support centre access issue'],
      hi: ['महिला कल्याण लाभ या पेंशन में देरी', 'छात्रावास के पास स्ट्रीट लाइट सुरक्षा की मांग', 'कार्यस्थल संबंधी गोपनीय शिकायत', 'सहायता केंद्र तक पहुंच में कठिनाई'],
      mr: ['महिला कल्याण लाभास विलंब', 'वसतिगृहाजवळ सुरक्षित पथदिव्यांची आवश्यकता', 'कामाच्या ठिकाणची गोपनीय तक्रार', 'सहाय्यता केंद्र सेवेतील अडचण'],
    },
    subcategories: [
      {
        id: 'wsc-sensitive',
        name: { en: 'Confidential Support & Safety', hi: 'गोपनीय सहायता एवं सुरक्षा', mr: 'गोपनीय सहाय्य व सुरक्षा' },
        autoResolutionEligible: false,
        requiresHumanReview: true,
      },
    ],
    contactPlaceholder: {
      phone: '[Demo Placeholder: +91-0000-100109]',
      email: 'womensupport.demo@civicportal.example',
      officeAddress: {
        en: '[Demo Placeholder] Women & Child Welfare Wing, District Complex',
        hi: '[डेमो प्लेसहोल्डर] महिला एवं बाल कल्याण प्रभाग, जिला परिसर',
        mr: '[डेमो प्लेसहोल्डर] महिला व बाल विकास कक्ष, जिल्हा संकुल',
      },
      workingHours: {
        en: 'Mon–Sat, 10:00 AM – 6:00 PM (Demo Schedule)',
        hi: 'सोम–शनि, सुबह 10:00 – शाम 6:00 (डेमो समय)',
        mr: 'सोम–शनि, सकाळी १०:०० – सायं ६:०० (डेमो वेळ)',
      },
      isPlaceholder: true,
    },
  },
  {
    id: 'child-protection',
    number: 10,
    code: 'CPU-10',
    iconName: 'Baby',
    domain: 'social_welfare',
    name: {
      en: 'District Child Protection Unit',
      hi: 'जिला बाल संरक्षण इकाई',
      mr: 'जिल्हा बाल संरक्षण कक्ष',
    },
    shortDescription: {
      en: 'Safeguards child rights, nutrition centres, school dropout prevention, and child welfare.',
      hi: 'बाल अधिकारों की रक्षा, आंगनवाड़ी पोषण केंद्रों, शिक्षा निरंतरता और बाल कल्याण की देखरेख।',
      mr: 'बाल हक्कांचे संरक्षण, अंगणवाडी पोषण केंद्रे, शाळाबाह्य मुलांचे पुनर्वसन व बाल कल्याण.',
    },
    detailedDescription: {
      en: 'Focuses on child protection, Anganwadi service monitoring, child safety around schools, and mandatory human-reviewed welfare interventions.',
      hi: 'बाल सुरक्षा, आंगनवाड़ी सेवाओं की निगरानी, विद्यालयों के आसपास बाल सुरक्षा और मानवीय समीक्षा आधारित बाल कल्याण हस्तक्षेप पर कार्य करता है।',
      mr: 'बाल संरक्षण, अंगणवाडी सेवांचे पर्यवेक्षण, शाळा परिसरातील बाल सुरक्षा आणि मानवी पडताळणीद्वारे बाल कल्याण विषयक मदत करतो.',
    },
    servicesHandled: {
      en: ['Child Welfare & Protection', 'Anganwadi Monitoring', 'Child Safety Alerts', 'Care Institution Oversight'],
      hi: ['बाल कल्याण एवं संरक्षण', 'आंगनवाड़ी निगरानी', 'बाल सुरक्षा सूचनाएं', 'बाल देखरेख संस्थान समन्वय'],
      mr: ['बाल कल्याण व संरक्षण', 'अंगणवाडी सेवा देखरेख', 'बाल सुरक्षा सूचना', 'बाल निरीक्षण गृह समन्वय'],
    },
    commonGrievances: {
      en: ['Irregular nutrition supply at Anganwadi', 'Unsafe road crossing near primary school', 'Child labour or out-of-school alert', 'Child welfare scheme assistance'],
      hi: ['आंगनवाड़ी में पोषण आहार वितरण में अनियमितता', 'प्राथमिक विद्यालय के पास असुरक्षित सड़क पार', 'बाल श्रम या स्कूल से बाहर बच्चों की सूचना', 'बाल कल्याण योजना सहायता'],
      mr: ['अंगणवाडीत पोषण आहार वितरणात अनियमितता', 'प्राथमिक शाळेजवळ असुरक्षित रस्ता', 'बालकामगार किंवा शाळाबाह्य मुलांबाबत तक्रार', 'बाल कल्याण योजना सहाय्य'],
    },
    subcategories: [
      {
        id: 'cpu-protection',
        name: { en: 'Child Protection & Welfare Review', hi: 'बाल संरक्षण एवं कल्याण समीक्षा', mr: 'बाल संरक्षण व कल्याण पडताळणी' },
        autoResolutionEligible: false,
        requiresHumanReview: true,
      },
    ],
    contactPlaceholder: {
      phone: '[Demo Placeholder: +91-0000-100110]',
      email: 'childprotection.demo@civicportal.example',
      officeAddress: {
        en: '[Demo Placeholder] District Child Protection Office, Social Welfare Bhavan',
        hi: '[डेमो प्लेसहोल्डर] जिला बाल संरक्षण कार्यालय, समाज कल्याण भवन',
        mr: '[डेमो प्लेसहोल्डर] जिल्हा बाल संरक्षण कार्यालय, समाज कल्याण भवन',
      },
      workingHours: {
        en: 'Mon–Fri, 10:00 AM – 5:30 PM (Demo Schedule)',
        hi: 'सोम–शुक्र, सुबह 10:00 – शाम 5:30 (डेमो समय)',
        mr: 'सोम–शुक्र, सकाळी १०:०० – सायं ५:३० (डेमो वेळ)',
      },
      isPlaceholder: true,
    },
  },
  {
    id: 'social-justice',
    number: 11,
    code: 'SJD-11',
    iconName: 'Scale',
    domain: 'social_welfare',
    name: {
      en: 'Social Justice Department',
      hi: 'सामाजिक न्याय विभाग',
      mr: 'सामाजिक न्याय विभाग',
    },
    shortDescription: {
      en: 'Administers senior citizen pensions, disability support, scholarships, and social inclusion.',
      hi: 'वरिष्ठ नागरिक पेंशन, दिव्यांग सहायता, छात्रवृत्ति और सामाजिक समावेशन योजनाओं का संचालन।',
      mr: 'ज्येष्ठ नागरिक निवृत्तीवेतन, दिव्यांग सहाय्य, शिष्यवृत्ती व सामाजिक कल्याण योजनांचे कामकाज.',
    },
    detailedDescription: {
      en: 'Supports elderly pension disbursements, assistive devices for persons with disabilities, hostel facilities, and student scholarship grievances.',
      hi: 'वरिष्ठ नागरिक पेंशन वितरण, दिव्यांगजनों के लिए सहायक उपकरण, छात्रावास सुविधाओं और छात्रवृत्ति से जुड़ी शिकायतों का निवारण करता है।',
      mr: 'ज्येष्ठ नागरिक पेन्शन वितरण, दिव्यांग व्यक्तींसाठी सहाय्यक साधने, वसतिगृह सुविधा आणि विद्यार्थ्यांच्या शिष्यवृत्ती तक्रारींचे निवारण करतो.',
    },
    servicesHandled: {
      en: ['Senior Citizen Pension', 'Disability Certificates & Aid', 'Student Scholarships', 'Social Welfare Hostels'],
      hi: ['वरिष्ठ नागरिक पेंशन', 'दिव्यांग प्रमाणपत्र एवं सहायता', 'छात्रवृत्ति योजनाएं', 'सामाजिक कल्याण छात्रावास'],
      mr: ['ज्येष्ठ नागरिक पेन्शन', 'दिव्यांग प्रमाणपत्र व सहाय्य', 'विद्यार्थी शिष्यवृत्ती', 'सामाजिक न्याय वसतिगृहे'],
    },
    commonGrievances: {
      en: ['Delayed senior citizen pension', 'Scholarship verification pending', 'Accessibility ramp missing at public office', 'Hostel maintenance complaint'],
      hi: ['वरिष्ठ नागरिक पेंशन में देरी', 'छात्रवृत्ति सत्यापन लंबित होना', 'सरकारी कार्यालय में दिव्यांग रैंप न होना', 'छात्रावास रखरखाव की शिकायत'],
      mr: ['ज्येष्ठ नागरिक पेन्शन मिळण्यास विलंब', 'शिष्यवृत्ती पडताळणी प्रलंबित असणे', 'सार्वजनिक कार्यालयात दिव्यांग रॅम्प नसणे', 'वसतिगृह देखभालीची तक्रार'],
    },
    subcategories: [
      {
        id: 'sjd-pension',
        name: { en: 'Pension / Scholarship Disbursement', hi: 'पेंशन / छात्रवृत्ति वितरण', mr: 'पेन्शन / शिष्यवृत्ती वितरण' },
        autoResolutionEligible: false,
        requiresHumanReview: true,
      },
    ],
    contactPlaceholder: {
      phone: '[Demo Placeholder: +91-0000-100111]',
      email: 'socialjustice.demo@civicportal.example',
      officeAddress: {
        en: '[Demo Placeholder] Social Justice & Empowerment Wing, Civic Complex',
        hi: '[डेमो प्लेसहोल्डर] सामाजिक न्याय एवं अधिकारिता कार्यालय, नागरिक परिसर',
        mr: '[डेमो प्लेसहोल्डर] सामाजिक न्याय व सक्षमीकरण कार्यालय, नागरी संकुल',
      },
      workingHours: {
        en: 'Mon–Fri, 10:00 AM – 5:30 PM (Demo Schedule)',
        hi: 'सोम–शुक्र, सुबह 10:00 – शाम 5:30 (डेमो समय)',
        mr: 'सोम–शुक्र, सकाळी १०:०० – सायं ५:३० (डेमो वेळ)',
      },
      isPlaceholder: true,
    },
  },
  {
    id: 'education',
    number: 12,
    code: 'EDU-12',
    iconName: 'GraduationCap',
    domain: 'social_welfare',
    name: {
      en: 'Education Department',
      hi: 'शिक्षा विभाग',
      mr: 'शिक्षण विभाग',
    },
    shortDescription: {
      en: 'Oversees public schools, mid-day meal quality, school infrastructure, and textbook access.',
      hi: 'सरकारी विद्यालयों, मध्याह्न भोजन गुणवत्ता, स्कूल भवन और पाठ्यपुस्तक उपलब्धता की देखरेख।',
      mr: 'शासकीय शाळा, शालेय पोषण आहार गुणवत्ता, शाळा इमारत सुविधा व पाठ्यपुस्तक उपलब्धता.',
    },
    detailedDescription: {
      en: 'Resolves grievances regarding government school facilities, drinking water and toilets in schools, teacher attendance, mid-day meals, and admission guidelines.',
      hi: 'सरकारी स्कूलों की सुविधाओं, पेयजल एवं शौचालय व्यवस्था, शिक्षक उपस्थिति, मध्याह्न भोजन और प्रवेश दिशानिर्देशों से जुड़ी शिकायतों का समाधान करता है।',
      mr: 'शासकीय शाळांमधील सोयीसुविधा, पिण्याचे पाणी व स्वच्छतागृहे, शिक्षक उपस्थिती, पोषण आहार व प्रवेश प्रक्रियेसंबंधी तक्रारी सोडवतो.',
    },
    servicesHandled: {
      en: ['School Infrastructure', 'Mid-Day Meal Quality', 'Textbook & Uniform Distribution', 'Admission & RTE Support'],
      hi: ['विद्यालय बुनियादी ढांचा', 'मध्याह्न भोजन गुणवत्ता', 'पुस्तक एवं गणवेश वितरण', 'प्रवेश एवं आरटीई सहायता'],
      mr: ['शाळा पायाभूत सुविधा', 'शालेय पोषण आहार गुणवत्ता', 'पाठ्यपुस्तक व गणवेश वितरण', 'प्रवेश व आरटीई सहाय्य'],
    },
    commonGrievances: {
      en: ['Damaged classroom roof or furniture', 'Lack of clean drinking water at school', 'Delay in textbook delivery', 'Mid-day meal hygiene concern'],
      hi: ['कक्षा की छत या फर्नीचर खराब होना', 'स्कूल में स्वच्छ पेयजल की कमी', 'पाठ्यपुस्तक वितरण में देरी', 'मध्याह्न भोजन स्वच्छता की शिकायत'],
      mr: ['वर्गखोलीचे छत किंवा बाके खराब असणे', 'शाळेत स्वच्छ पिण्याच्या पाण्याची कमतरता', 'पाठ्यपुस्तके मिळण्यास विलंब', 'पोषण आहाराच्या स्वच्छतेबाबत तक्रार'],
    },
    subcategories: [
      {
        id: 'edu-infra',
        name: { en: 'School Facility & Sanitation', hi: 'स्कूल सुविधा एवं स्वच्छता', mr: 'शाळा सुविधा व स्वच्छता' },
        autoResolutionEligible: false,
        requiresHumanReview: true,
      },
    ],
    contactPlaceholder: {
      phone: '[Demo Placeholder: +91-0000-100112]',
      email: 'education.demo@civicportal.example',
      officeAddress: {
        en: '[Demo Placeholder] District Education Officer Building',
        hi: '[डेमो प्लेसहोल्डर] जिला शिक्षा अधिकारी भवन',
        mr: '[डेमो प्लेसहोल्डर] जिल्हा शिक्षणाधिकारी कार्यालय इमारत',
      },
      workingHours: {
        en: 'Mon–Sat, 10:00 AM – 5:00 PM (Demo Schedule)',
        hi: 'सोम–शनि, सुबह 10:00 – शाम 5:00 (डेमो समय)',
        mr: 'सोम–शनि, सकाळी १०:०० – सायं ५:०० (डेमो वेळ)',
      },
      isPlaceholder: true,
    },
  },
  {
    id: 'transport',
    number: 13,
    code: 'TRN-13',
    iconName: 'Bus',
    domain: 'infrastructure',
    name: {
      en: 'Transport Department',
      hi: 'परिवहन विभाग',
      mr: 'परिवहन विभाग',
    },
    shortDescription: {
      en: 'Manages public bus routes, bus stops, traffic signals, road permits, and commuter safety.',
      hi: 'सार्वजनिक बस मार्ग, बस स्टॉप, ट्रैफिक सिग्नल, परमिट और यात्री सुरक्षा का प्रबंधन।',
      mr: 'सार्वजनिक बस मार्ग, बस स्थानके, वाहतूक सिग्नल, परवाने आणि प्रवासी सुरक्षा व्यवस्थापन.',
    },
    detailedDescription: {
      en: 'Addresses public transit frequency, dilapidated bus shelters, malfunctioning traffic signals, auto/taxi fare violations, and license/registration desk delays.',
      hi: 'सार्वजनिक बस सेवा की नियमितता, जर्जर बस स्टॉप, खराब ट्रैफिक सिग्नल, अधिक किराया वसूली और परिवहन कार्यालय संबंधी देरी का निवारण करता है।',
      mr: 'सार्वजनिक बस सेवेची वारंवारता, मोडकळीस आलेले बस थांबे, बंद वाहतूक सिग्नल, जादा भाडे आकारणी आणि आरटीओ सेवा विलंबाच्या तक्रारी हाताळतो.',
    },
    servicesHandled: {
      en: ['Public Bus Services', 'Traffic Signal Maintenance', 'Bus Shelter Upkeep', 'Commuter Fare Compliance'],
      hi: ['सार्वजनिक बस सेवाएं', 'ट्रैफिक सिग्नल रखरखाव', 'बस शेल्टर सुधार', 'यात्री किराया नियम पालन'],
      mr: ['सार्वजनिक बस सेवा', 'वाहतूक सिग्नल दुरुस्ती', 'बस थांबा देखभाल', 'प्रवासी भाडे नियम पालन'],
    },
    commonGrievances: {
      en: ['Traffic signal stuck or off at busy junction', 'Lack of evening bus service on route', 'Damaged bus stop shed', 'Overcharging by public transport'],
      hi: ['व्यस्त चौराहे पर ट्रैफिक सिग्नल खराब होना', 'रूट पर शाम की बस सेवा की कमी', 'टूटा हुआ बस स्टॉप शेड', 'सार्वजनिक वाहन द्वारा अधिक किराया वसूली'],
      mr: ['वर्दळीच्या चौकात वाहतूक सिग्नल बंद असणे', 'सायंकाळच्या बस फेऱ्यांची कमतरता', 'तुटलेला बस थांबा निवारा', 'प्रवाशांकडून जादा भाडे आकारणी'],
    },
    subcategories: [
      {
        id: 'trn-signal',
        name: { en: 'Traffic Signal / Bus Stop Repair', hi: 'ट्रैफिक सिग्नल / बस स्टॉप मरम्मत', mr: 'वाहतूक सिग्नल / बस थांबा दुरुस्ती' },
        autoResolutionEligible: true,
        requiresHumanReview: false,
      },
      {
        id: 'trn-route',
        name: { en: 'Public Transit Route & Safety', hi: 'सार्वजनिक परिवहन मार्ग एवं सुरक्षा', mr: 'सार्वजनिक वाहतूक मार्ग व सुरक्षा' },
        autoResolutionEligible: false,
        requiresHumanReview: true,
      },
    ],
    contactPlaceholder: {
      phone: '[Demo Placeholder: +91-0000-100113]',
      email: 'transport.demo@civicportal.example',
      officeAddress: {
        en: '[Demo Placeholder] Regional Transport & Transit Office',
        hi: '[डेमो प्लेसहोल्डर] क्षेत्रीय परिवहन एवं यातायात कार्यालय',
        mr: '[डेमो प्लेसहोल्डर] प्रादेशिक परिवहन व वाहतूक कार्यालय',
      },
      workingHours: {
        en: 'Mon–Sat, 10:00 AM – 5:30 PM (Demo Schedule)',
        hi: 'सोम–शनि, सुबह 10:00 – शाम 5:30 (डेमो समय)',
        mr: 'सोम–शनि, सकाळी १०:०० – सायं ५:३० (डेमो वेळ)',
      },
      isPlaceholder: true,
    },
  },
  {
    id: 'agriculture',
    number: 14,
    code: 'AGR-14',
    iconName: 'Sprout',
    domain: 'agriculture_food',
    name: {
      en: 'Agriculture Department',
      hi: 'कृषि विभाग',
      mr: 'कृषी विभाग',
    },
    shortDescription: {
      en: 'Supports farmers with seeds, fertilizers, irrigation schemes, crop insurance, and market yards.',
      hi: 'किसानों के लिए बीज, उर्वरक, सिंचाई योजनाओं, फसल बीमा और कृषि मंडी सहायता।',
      mr: 'शेतकऱ्यांसाठी बियाणे, खते, सिंचन योजना, पीक विमा व कृषी उत्पन्न बाजार समिती सहाय्य.',
    },
    detailedDescription: {
      en: 'Handles complaints regarding quality of seeds and fertilizers, crop loss assessment delays, irrigation canal maintenance, and agricultural subsidy disbursement.',
      hi: 'बीज एवं उर्वरक की गुणवत्ता, फसल नुकसान आकलन में देरी, सिंचाई नहर रखरखाव और कृषि सब्सिडी वितरण संबंधी शिकायतों का निवारण करता है।',
      mr: 'बियाणे व खतांची गुणवत्ता, पीक नुकसान पंचनाम्यातील विलंब, सिंचन कालवे देखभाल व कृषी अनुदान वितरणासंबंधी तक्रारी सोडवतो.',
    },
    servicesHandled: {
      en: ['Seed & Fertilizer Quality', 'Crop Insurance & Assessment', 'Irrigation Support', 'Farmer Subsidy Schemes'],
      hi: ['बीज एवं उर्वरक गुणवत्ता', 'फसल बीमा एवं आकलन', 'सिंचाई सहायता', 'किसान सब्सिडी योजनाएं'],
      mr: ['बियाणे व खत गुणवत्ता', 'पीक विमा व पंचनामे', 'सिंचन सहाय्य', 'शेतकरी अनुदान योजना'],
    },
    commonGrievances: {
      en: ['Delay in crop damage survey', 'Shortage of certified seeds or urea', 'Blocked minor irrigation canal', 'Pending drip irrigation subsidy'],
      hi: ['फसल नुकसान सर्वेक्षण में देरी', 'प्रमाणित बीज या खाद की कमी', 'सिंचाई नहर में अवरोध', 'ड्रिप सिंचाई सब्सिडी लंबित होना'],
      mr: ['पीक नुकसानीच्या पंचनाम्यास विलंब', 'प्रमाणित बियाणे किंवा खतांचा तुटवडा', 'सिंचन कालवा गाळाने बुजणे', 'ठिबक सिंचन अनुदान प्रलंबित असणे'],
    },
    subcategories: [
      {
        id: 'agr-input',
        name: { en: 'Seeds / Fertilizer / Subsidy', hi: 'बीज / उर्वरक / सब्सिडी', mr: 'बियाणे / खते / अनुदान' },
        autoResolutionEligible: false,
        requiresHumanReview: true,
      },
    ],
    contactPlaceholder: {
      phone: '[Demo Placeholder: +91-0000-100114]',
      email: 'agriculture.demo@civicportal.example',
      officeAddress: {
        en: '[Demo Placeholder] District Agriculture Office, Krishi Bhavan',
        hi: '[डेमो प्लेसहोल्डर] जिला कृषि कार्यालय, कृषि भवन',
        mr: '[डेमो प्लेसहोल्डर] जिल्हा कृषी अधिकारी कार्यालय, कृषी भवन',
      },
      workingHours: {
        en: 'Mon–Fri, 10:00 AM – 5:45 PM (Demo Schedule)',
        hi: 'सोम–शुक्र, सुबह 10:00 – शाम 5:45 (डेमो समय)',
        mr: 'सोम–शुक्र, सकाळी १०:०० – सायं ५:४५ (डेमो वेळ)',
      },
      isPlaceholder: true,
    },
  },
  {
    id: 'animal-husbandry',
    number: 15,
    code: 'AHD-15',
    iconName: 'PawPrint',
    domain: 'agriculture_food',
    name: {
      en: 'Animal Husbandry Department',
      hi: 'पशुपालन विभाग',
      mr: 'पशुसंवर्धन विभाग',
    },
    shortDescription: {
      en: 'Provides veterinary clinics, livestock vaccination, dairy support, and stray animal care.',
      hi: 'पशु चिकित्सालय, पशु टीकाकरण, डेयरी सहायता और आवारा पशु देखभाल सेवाएं।',
      mr: 'पशुवैद्यकीय दवाखाने, पशु लसीकरण, दुग्ध व्यवसाय सहाय्य व भटक्या प्राण्यांची काळजी.',
    },
    detailedDescription: {
      en: 'Manages veterinary hospital services, livestock disease vaccination camps, dairy farmer support schemes, and humane coordination for injured or stray animals.',
      hi: 'पशु चिकित्सालय सेवाओं, पशु रोग टीकाकरण शिविरों, डेयरी किसान सहायता और घायल या आवारा पशुओं के मानवीय उपचार का समन्वय करता है।',
      mr: 'पशुवैद्यकीय रुग्णालय सेवा, पशुधन लसीकरण मोहीम, दुग्ध उत्पादक योजना व जखमी किंवा भटक्या प्राण्यांच्या उपचाराचे समन्वय करतो.',
    },
    servicesHandled: {
      en: ['Veterinary Clinic Services', 'Livestock Vaccination', 'Injured Animal Rescue', 'Dairy Development Support'],
      hi: ['पशु चिकित्सा सेवाएं', 'पशुधन टीकाकरण', 'घायल पशु सहायता', 'डेयरी विकास सहयोग'],
      mr: ['पशुवैद्यकीय सेवा', 'पशुधन लसीकरण', 'जखमी प्राणी सहाय्य', 'दुग्ध विकास योजना'],
    },
    commonGrievances: {
      en: ['Veterinary doctor unavailable at local clinic', 'Need for livestock vaccination drive', 'Injured stray animal requiring rescue', 'Delay in cattle shelter support'],
      hi: ['स्थानीय पशु चिकित्सालय में डॉक्टर अनुपस्थित', 'पशुधन टीकाकरण अभियान की आवश्यकता', 'घायल आवारा पशु के उपचार की जरूरत', 'पशु आश्रय सहायता में देरी'],
      mr: ['स्थानिक पशुवैद्यकीय दवाखान्यात डॉक्टर नसणे', 'पशुधन लसीकरण शिबिराची गरज', 'जखमी प्राण्यासाठी तात्काळ उपचाराची आवश्यकता', 'गोशाळा सहाय्यास विलंब'],
    },
    subcategories: [
      {
        id: 'ahd-vet',
        name: { en: 'Veterinary Care & Vaccination', hi: 'पशु चिकित्सा एवं टीकाकरण', mr: 'पशुवैद्यकीय उपचार व लसीकरण' },
        autoResolutionEligible: false,
        requiresHumanReview: true,
      },
    ],
    contactPlaceholder: {
      phone: '[Demo Placeholder: +91-0000-100115]',
      email: 'animalhusbandry.demo@civicportal.example',
      officeAddress: {
        en: '[Demo Placeholder] District Veterinary Polyclinic Wing',
        hi: '[डेमो प्लेसहोल्डर] जिला पशु चिकित्सा पॉलीक्लिनिक प्रभाग',
        mr: '[डेमो प्लेसहोल्डर] जिल्हा पशुवैद्यकीय सर्वचिकित्सालय विभाग',
      },
      workingHours: {
        en: 'Mon–Sat, 9:00 AM – 4:30 PM (Demo Schedule)',
        hi: 'सोम–शनि, सुबह 9:00 – शाम 4:30 (डेमो समय)',
        mr: 'सोम–शनि, सकाळी ९:०० – दु. ४:३० (डेमो वेळ)',
      },
      isPlaceholder: true,
    },
  },
  {
    id: 'food-civil-supplies',
    number: 16,
    code: 'FCS-16',
    iconName: 'ShoppingBasket',
    domain: 'agriculture_food',
    name: {
      en: 'Food and Civil Supplies Department',
      hi: 'खाद्य एवं नागरिक आपूर्ति विभाग',
      mr: 'अन्न व नागरी पुरवठा विभाग',
    },
    shortDescription: {
      en: 'Oversees ration cards, fair price shops, grain quality, and essential commodity supply.',
      hi: 'राशन कार्ड, उचित मूल्य दुकानों, खाद्यान्न गुणवत्ता और आवश्यक वस्तुओं की आपूर्ति की निगरानी।',
      mr: 'शिधापत्रिका (रेशन कार्ड), स्वस्त धान्य दुकाने, धान्य गुणवत्ता व जीवनावश्यक वस्तूंचा पुरवठा.',
    },
    detailedDescription: {
      en: 'Resolves ration card addition/deletion delays, e-KYC issues, fair price shop irregularities, underweight grain distribution, and food safety complaints.',
      hi: 'राशन कार्ड में नाम जोड़ने/सुधार में देरी, ई-केवाईसी समस्या, उचित मूल्य दुकान की अनियमितताओं, कम तौल और खाद्य गुणवत्ता शिकायतों का समाधान करता है।',
      mr: 'रेशन कार्डमधील नाव नोंदणी/दुरुस्ती विलंब, ई-केवायसी अडचणी, स्वस्त धान्य दुकानातील अनियमितता, कमी वजन व धान्य गुणवत्तेच्या तक्रारी हाताळतो.',
    },
    servicesHandled: {
      en: ['Ration Card Services', 'Fair Price Shop Monitoring', 'Food Grain Quality Checks', 'LPG & Essential Supply'],
      hi: ['राशन कार्ड सेवाएं', 'उचित मूल्य दुकान निगरानी', 'खाद्यान्न गुणवत्ता जांच', 'आवश्यक वस्तु आपूर्ति'],
      mr: ['रेशन कार्ड सेवा', 'स्वस्त धान्य दुकान तपासणी', 'अन्नधान्य गुणवत्ता तपासणी', 'जीवनावश्यक पुरवठा'],
    },
    commonGrievances: {
      en: ['Fair price shop closed during working hours', 'Ration card member update stuck', 'Poor quality or underweight grain', 'Biometric authentication failure at shop'],
      hi: ['तय समय पर राशन दुकान बंद रहना', 'राशन कार्ड में सदस्य जोड़ने का आवेदन लंबित', 'खराब गुणवत्ता या कम तौल अनाज', 'दुकान पर बायोमेट्रिक सत्यापन विफल होना'],
      mr: ['निर्धारित वेळेत स्वस्त धान्य दुकान बंद असणे', 'रेशन कार्डमध्ये नाव समाविष्ट करण्यास विलंब', 'निकृष्ट दर्जाचे किंवा कमी वजनाचे धान्य', 'दुकानात बायोमेट्रिक पडताळणीची अडचण'],
    },
    subcategories: [
      {
        id: 'fcs-ration',
        name: { en: 'Ration Card & Fair Price Shop', hi: 'राशन कार्ड एवं राशन दुकान', mr: 'रेशन कार्ड व स्वस्त धान्य दुकान' },
        autoResolutionEligible: true,
        requiresHumanReview: false,
      },
    ],
    contactPlaceholder: {
      phone: '[Demo Placeholder: +91-0000-100116]',
      email: 'civilsupplies.demo@civicportal.example',
      officeAddress: {
        en: '[Demo Placeholder] District Supply Office, Collectorate Block',
        hi: '[डेमो प्लेसहोल्डर] जिला आपूर्ति कार्यालय, कलेक्ट्रेट खंड',
        mr: '[डेमो प्लेसहोल्डर] जिल्हा पुरवठा अधिकारी कार्यालय, जिल्हाधिकारी संकुल',
      },
      workingHours: {
        en: 'Mon–Fri, 10:00 AM – 5:45 PM (Demo Schedule)',
        hi: 'सोम–शुक्र, सुबह 10:00 – शाम 5:45 (डेमो समय)',
        mr: 'सोम–शुक्र, सकाळी १०:०० – सायं ५:४५ (डेमो वेळ)',
      },
      isPlaceholder: true,
    },
  },
  {
    id: 'police-safety',
    number: 17,
    code: 'PSL-17',
    iconName: 'ShieldAlert',
    domain: 'governance_safety',
    name: {
      en: 'Police / Public Safety Liaison',
      hi: 'पुलिस / जन सुरक्षा समन्वय प्रकोष्ठ',
      mr: 'पोलीस / सार्वजनिक सुरक्षा समन्वय कक्ष',
    },
    shortDescription: {
      en: 'Coordinates non-emergency neighbourhood safety, traffic enforcement, and public nuisance issues.',
      hi: 'गैर-आपातकालीन मोहल्ला सुरक्षा, यातायात अनुशासन और सार्वजनिक उपद्रव शिकायतों का समन्वय।',
      mr: 'बिगर-आणीबाणी परिसर सुरक्षा, वाहतूक नियम अंमलबजावणी व सार्वजनिक शांतता तक्रारींचा समन्वय.',
    },
    detailedDescription: {
      en: 'Liaises on non-emergency public safety concerns, night patrolling requests, illegal parking obstructions, noise violations, and CCTV coverage suggestions. (For active emergencies, citizens must always call official emergency helplines.)',
      hi: 'गैर-आपातकालीन जन सुरक्षा मामलों, रात्रि गश्त अनुरोध, अवैध पार्किंग अवरोध, ध्वनि प्रदूषण और सीसीटीवी निगरानी अनुरोधों का समन्वय करता है। (आपात स्थिति में सदैव आधिकारिक आपातकालीन नंबर पर कॉल करें।)',
      mr: 'बिगर-आणीबाणी सार्वजनिक सुरक्षा तक्रारी, रात्रीची गस्त वाढवणे, बेकायदेशीर पार्किंग अडथळे, ध्वनी प्रदूषण व सीसीटीव्ही मागणी यावर समन्वय साधतो. (तातडीच्या आणीबाणीत नेहमी अधिकृत आपत्कालीन क्रमांकावर संपर्क साधावा.)',
    },
    servicesHandled: {
      en: ['Neighbourhood Patrol Requests', 'Traffic & Parking Obstruction', 'Noise Nuisance Reporting', 'Public Safety CCTV Requests'],
      hi: ['मोहल्ला गश्त अनुरोध', 'यातायात एवं पार्किंग अवरोध', 'ध्वनि प्रदूषण शिकायत', 'सार्वजनिक सुरक्षा सीसीटीवी अनुरोध'],
      mr: ['परिसर गस्त मागणी', 'वाहतूक व पार्किंग अडथळे', 'ध्वनी प्रदूषण तक्रार', 'सार्वजनिक सुरक्षा सीसीटीव्ही मागणी'],
    },
    commonGrievances: {
      en: ['Chronic illegal parking blocking ambulance access', 'Late night loudspeaker noise', 'Dark isolated stretch needing patrol', 'Traffic congestion near school zone'],
      hi: ['अवैध पार्किंग से एम्बुलेंस मार्ग अवरुद्ध होना', 'देर रात लाउडस्पीकर का शोर', 'सुनसान अंधेरी सड़क पर गश्त की मांग', 'स्कूल क्षेत्र के पास यातायात जाम'],
      mr: ['बेकायदेशीर पार्किंगमुळे रुग्णवाहिकेचा मार्ग अडणे', 'रात्री उशिरापर्यंत मोठ्या आवाजात स्पीकर वाजवणे', 'अंधाऱ्या रस्त्यावर पोलीस गस्तीची आवश्यकता', 'शाळा परिसरातील वाहतूक कोंडी'],
    },
    subcategories: [
      {
        id: 'psl-safety',
        name: { en: 'Public Safety & Traffic Liaison', hi: 'जन सुरक्षा एवं यातायात समन्वय', mr: 'सार्वजनिक सुरक्षा व वाहतूक समन्वय' },
        autoResolutionEligible: false,
        requiresHumanReview: true,
      },
    ],
    contactPlaceholder: {
      phone: '[Demo Placeholder: +91-0000-100117]',
      email: 'safety.demo@civicportal.example',
      officeAddress: {
        en: '[Demo Placeholder] Public Safety Liaison Desk, District Headquarters',
        hi: '[डेमो प्लेसहोल्डर] जन सुरक्षा समन्वय डेस्क, जिला मुख्यालय',
        mr: '[डेमो प्लेसहोल्डर] सार्वजनिक सुरक्षा समन्वय कक्ष, जिल्हा मुख्यालय',
      },
      workingHours: {
        en: 'Mon–Sun, 24x7 Liaison Desk (Demo Placeholder)',
        hi: 'सोम–रवि, 24x7 समन्वय डेस्क (डेमो प्लेसहोल्डर)',
        mr: 'सोम–रवि, २४x७ समन्वय कक्ष (डेमो प्लेसहोल्डर)',
      },
      isPlaceholder: true,
    },
  },
  {
    id: 'disaster-management',
    number: 18,
    code: 'DMC-18',
    iconName: 'AlertTriangle',
    domain: 'governance_safety',
    name: {
      en: 'Disaster Management Cell',
      hi: 'आपदा प्रबंधन प्रकोष्ठ',
      mr: 'आपत्ती व्यवस्थापन कक्ष',
    },
    shortDescription: {
      en: 'Coordinates flood preparedness, fallen trees, landslide alerts, and relief support.',
      hi: 'बाढ़ तैयारी, गिरे हुए पेड़, जलभराव संकट, भूस्खलन चेतावनी और राहत कार्यों का समन्वय।',
      mr: 'पूर नियंत्रण तयारी, पडलेली झाडे, दरड कोसळणे सूचना आणि आपत्ती मदत कार्याचा समन्वय.',
    },
    detailedDescription: {
      en: 'Monitors monsoon waterlogging, fallen trees blocking roads, unstable retaining walls, fire hazard alerts, and disaster relief assessment coordination.',
      hi: 'मानसून जलभराव, सड़कों पर गिरे पेड़ों, असुरक्षित दीवारों, अग्नि सुरक्षा खतरों और आपदा राहत आकलन का त्वरित समन्वय करता है।',
      mr: 'पावसाळ्यातील पाणी साचणे, रस्त्यावर पडलेली झाडे, धोकादायक संरक्षण भिंती, आग प्रतिबंधक सूचना व आपत्ती मदत कार्याचा समन्वय करतो.',
    },
    servicesHandled: {
      en: ['Flood & Waterlogging Response', 'Fallen Tree Clearance', 'Structural Collapse Alerts', 'Relief & Shelter Coordination'],
      hi: ['बाढ़ एवं जलभराव सहायता', 'गिरे पेड़ हटाना', 'जर्जर संरचना चेतावनी', 'राहत एवं आश्रय समन्वय'],
      mr: ['पूर व पाणी साचणे मदत', 'पडलेली झाडे हटवणे', 'धोकादायक बांधकाम सूचना', 'मदत व निवारा समन्वय'],
    },
    commonGrievances: {
      en: ['Fallen tree blocking main street', 'Severe monsoon waterlogging in low-lying ward', 'Hazardous leaning electric pole or wall', 'Relief kit verification after storm'],
      hi: ['मुख्य सड़क पर बड़ा पेड़ गिरना', 'निचले वार्ड में भारी मानसून जलभराव', 'गिरने की स्थिति में दीवार या खंभा', 'तूफान के बाद राहत सहायता आकलन'],
      mr: ['मुख्य रस्त्यावर झाड कोसळणे', 'सखल भागात पावसाचे पाणी साचणे', 'कोसळण्याच्या स्थितीतील धोकादायक भिंत', 'वादळानंतरच्या नुकसानीची मदत तपासणी'],
    },
    subcategories: [
      {
        id: 'dmc-hazard',
        name: { en: 'Hazard Clearance & Relief', hi: 'आपात अवरोध हटाना एवं राहत', mr: 'आपत्ती अडथळा निवारण व मदत' },
        autoResolutionEligible: false,
        requiresHumanReview: true,
      },
    ],
    contactPlaceholder: {
      phone: '[Demo Placeholder: +91-0000-100118]',
      email: 'disaster.demo@civicportal.example',
      officeAddress: {
        en: '[Demo Placeholder] District Emergency Operations Centre (Demo)',
        hi: '[डेमो प्लेसहोल्डर] जिला आपातकालीन संचालन केंद्र (डेमो)',
        mr: '[डेमो प्लेसहोल्डर] जिल्हा आपत्ती नियंत्रण कक्ष (डेमो)',
      },
      workingHours: {
        en: '24x7 Preparedness Cell (Demo Placeholder)',
        hi: '24x7 तैयारी प्रकोष्ठ (डेमो प्लेसहोल्डर)',
        mr: '२४x७ नियंत्रण कक्ष (डेमो प्लेसहोल्डर)',
      },
      isPlaceholder: true,
    },
  },
  {
    id: 'grievance-coordination',
    number: 19,
    code: 'GCC-19',
    iconName: 'Compass',
    domain: 'governance_safety',
    name: {
      en: 'District Grievance Coordination Cell',
      hi: 'जिला शिकायत समन्वय प्रकोष्ठ',
      mr: 'जिल्हा तक्रार समन्वय कक्ष',
    },
    shortDescription: {
      en: 'Handles cross-departmental complaints, escalations, and unclassified citizen grievances.',
      hi: 'अंतर-विभागीय शिकायतों, उच्च स्तरीय समीक्षा और अवर्गीकृत नागरिक शिकायतों का समन्वय।',
      mr: 'आंतर-विभागीय तक्रारी, फेरतपासणी प्रकरणे आणि विभाग निश्चित नसलेल्या तक्रारींचा समन्वय.',
    },
    detailedDescription: {
      en: 'Acts as the central triage and escalation hub when a complaint spans multiple departments, needs reassignment, or awaits citizen-assisted AI categorization.',
      hi: 'जब कोई शिकायत कई विभागों से जुड़ी हो, पुनः आवंटन की आवश्यकता हो या स्वचालित वर्गीकरण की प्रतीक्षा में हो, तो यह केंद्रीय समन्वय केंद्र के रूप में कार्य करता है।',
      mr: 'जेव्हा एखादी तक्रार एकापेक्षा जास्त विभागांशी संबंधित असते, फेरनियुक्ती आवश्यक असते किंवा तक्रार वर्गीकरणाची आवश्यकता असते तेव्हा हा कक्ष मध्यवर्ती समन्वयक म्हणून कार्य करतो.',
    },
    servicesHandled: {
      en: ['Multi-Department Triage', 'Escalation & Reassignment', 'Unclassified Grievance Routing', 'Resolution Audit'],
      hi: ['बहु-विभागीय समन्वय', 'पुनः आवंटन एवं उच्च समीक्षा', 'अवर्गीकृत शिकायत मार्गदर्शन', 'समाधान गुणवत्ता समीक्षा'],
      mr: ['बहु-विभागीय समन्वय', 'फेरतपासणी व पुनर्नियुक्ती', 'अवर्गीकृत तक्रार वर्गवारी', 'निराकरण गुणवत्ता पडताळणी'],
    },
    commonGrievances: {
      en: ['Complaint requiring joint PWD & Water Supply action', 'Unresolved complaint escalation', 'Citizen unsure of responsible department', 'Cross-ward civic coordination'],
      hi: ['लोक निर्माण और जल विभाग के संयुक्त कार्य की शिकायत', 'लंबित शिकायत की पुनः समीक्षा', 'संबंधित विभाग की जानकारी न होना', 'अंतर-वार्ड नागरिक समन्वय'],
      mr: ['बांधकाम व पाणीपुरवठा विभागाच्या संयुक्त कार्यवाहीची गरज', 'प्रलंबित तक्रारीची फेरतपासणी', 'योग्य विभागाची माहिती नसलेली तक्रार', 'दोन प्रभागांमधील समन्वय समस्या'],
    },
    subcategories: [
      {
        id: 'gcc-triage',
        name: { en: 'Multi-Department Triage & Escalation', hi: 'बहु-विभागीय समन्वय एवं समीक्षा', mr: 'बहु-विभागीय समन्वय व फेरतपासणी' },
        autoResolutionEligible: false,
        requiresHumanReview: true,
      },
    ],
    contactPlaceholder: {
      phone: '[Demo Placeholder: +91-0000-100119]',
      email: 'coordination.demo@civicportal.example',
      officeAddress: {
        en: '[Demo Placeholder] Central Grievance Coordination Wing, Collectorate',
        hi: '[डेमो प्लेसहोल्डर] केंद्रीय शिकायत समन्वय प्रभाग, कलेक्ट्रेट',
        mr: '[डेमो प्लेसहोल्डर] मध्यवर्ती तक्रार समन्वय कक्ष, जिल्हाधिकारी कार्यालय',
      },
      workingHours: {
        en: 'Mon–Sat, 10:00 AM – 6:00 PM (Demo Schedule)',
        hi: 'सोम–शनि, सुबह 10:00 – शाम 6:00 (डेमो समय)',
        mr: 'सोम–शनि, सकाळी १०:०० – सायं ६:०० (डेमो वेळ)',
      },
      isPlaceholder: true,
    },
  },
];
