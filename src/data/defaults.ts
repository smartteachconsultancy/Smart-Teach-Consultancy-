import type {
  Opportunity,
  RecruitmentStage,
  SystemSettings,
  AgreementFeeItem,
} from '../types.ts';

export const OFFICIAL_LOGO_PATH = '/assets/aistudio/B6A0A9FC-694B-42D5-91E3-141F0FBC943A_03cae333.png';
export const HERO_NYC_PATH = '/src/assets/images/hero_nyc_skyline_1796737319852.jpg';
export const ABOUT_CLASSROOM_PATH = '/src/assets/images/about_us_classroom_1796737319306.jpg';
export const PROCESS_OFFICE_PATH = '/src/assets/images/process_interview_prep_1796737320360.jpg';

export const DEFAULT_WHATSAPP_NUMBER = '+91 9482373435';

export const DRIVE_ROOT_FOLDER_NAME = 'SMART TEACH CONSULTANCY';
export const DRIVE_ROOT_SUBFOLDERS = [
  '01_APPLICANTS',
  '02_AGREEMENTS',
  '03_PAYMENT_RECORDS',
  '04_ADMINISTRATION',
  '05_ARCHIVED_APPLICANTS',
] as const;

export const DRIVE_APPLICANT_SUBFOLDERS = [
  '01_CV',
  '02_INTRODUCTION_VIDEO',
  '03_EVALUATION',
  '04_SCHOOL_REFERRAL',
  '05_INTERVIEW',
  '06_AGREEMENTS',
  '07_VISA_DOCUMENTS',
  '08_OTHER_DOCUMENTS',
] as const;

export const SCHOOL_REFERRAL_STATUSES = [
  'Waiting for Referral',
  'Profile Under Review',
  'Referred to School',
  'Awaiting School Response',
  'Interview Opportunity Received',
  'Completed',
] as const;

export const CONSULAR_LOCATIONS = {
  INDIA: ['New Delhi', 'Kolkata', 'Hyderabad', 'Chennai', 'Mumbai'],
  'UNITED ARAB EMIRATES': ['Abu Dhabi', 'Dubai'],
} as const;

export const DEFAULT_SYSTEM_SETTINGS: SystemSettings = {
  id: 'public',
  companyName: 'SMART TEACH CONSULTANCY',
  tagline: 'Your Gateway to International Teaching Opportunities.',
  whatsappNumber: '+91 9482373435',
  email: 'smartteachconsultancy@gmail.com',
  contactPhone: '+91 9482373435',
  applicantIdPrefix: 'STC',
  primaryColorNavy: '#0B1B3F',
  primaryColorPurple: '#5B1987',
  agreementCompanyLegalDetails:
    'Smart Teach Consultancy — International Teacher Recruitment & Advisory Services (Email: smartteachconsultancy@gmail.com | WhatsApp: +91 9482373435)',
  updatedAt: new Date().toISOString(),
};

export const DEFAULT_OPPORTUNITIES: Opportunity[] = [
  {
    id: 'opp-special-ed',
    title: 'Special Education Teacher',
    subject: 'Special Education (K-12)',
    location: 'United States (40+ Participating States)',
    description:
      'Support students with diverse learning needs in accredited American K-12 public and charter school districts through cultural exchange teacher placement.',
    eligibility:
      'Valid home-country teaching license or certification, fluent English communication, and eligibility for US exchange visitor teaching programs.',
    educationRequirements:
      'Bachelor’s degree or higher in Special Education or Education with specialized coursework (subject to foreign credential evaluation).',
    experienceRequirements:
      'Minimum 2 years of full-time classroom teaching experience in Special Education or inclusive K-12 settings.',
    availabilityStatus: 'OPEN',
    isActive: true,
    createdAt: '2026-12-01T09:00:00.000Z',
    updatedAt: '2026-12-01T09:00:00.000Z',
  },
  {
    id: 'opp-spanish',
    title: 'Spanish Teacher',
    subject: 'World Languages — Spanish',
    location: 'United States (40+ Participating States)',
    description:
      'Teach Spanish language, literature, and cultural immersion classes in US elementary, middle, or high schools.',
    eligibility:
      'Native or near-native Spanish proficiency, strong English fluency, and valid active teaching credentials.',
    educationRequirements:
      'Bachelor’s degree or equivalent in Spanish, Modern Languages, or Education (verified via SPANTRAN evaluation).',
    experienceRequirements:
      'Minimum 2 years of recent full-time teaching experience in Spanish or bilingual instruction.',
    availabilityStatus: 'OPEN',
    isActive: true,
    createdAt: '2026-12-01T09:00:00.000Z',
    updatedAt: '2026-12-01T09:00:00.000Z',
  },
];

export const DEFAULT_RECRUITMENT_STAGES: RecruitmentStage[] = [
  {
    id: 'stage-01',
    stepNumber: 1,
    title: 'CV SUBMISSION',
    shortCode: 'CV',
    description: 'Submit your updated professional CV.',
    instructions:
      'Upload an up-to-date CV clearly detailing your academic degrees, teaching certifications, subject specialization, and chronological classroom teaching experience. Accepted formats: PDF, DOC, DOCX, JPG, PNG.',
    stageType: 'DOCUMENT_UPLOAD',
    requiresUpload: true,
    requiredDocumentLabel: 'Updated Professional CV',
    acceptedFormats: '.pdf,.doc,.docx,.jpg,.jpeg,.png',
    requiresConsent: false,
    paymentRequired: false,
    driveSubfolderKey: '01_CV',
    isActive: true,
  },
  {
    id: 'stage-02',
    stepNumber: 2,
    title: 'INTRODUCTION VIDEO',
    shortCode: 'INTRO_VIDEO',
    description: 'Submit a professional self-introduction video.',
    instructions:
      'Record a clear 2–3 minute self-introduction video outlining your teaching philosophy, classroom strengths, and motivation to teach in the United States. Your introduction video may be shared with relevant recruitment sponsors for assessment and selection, subject to your explicit consent.',
    stageType: 'DOCUMENT_UPLOAD',
    requiresUpload: true,
    requiredDocumentLabel: 'Self-Introduction Video',
    acceptedFormats: '.mp4,.mov,.webm,.avi',
    requiresConsent: true,
    consentText:
      'I explicitly consent to Smart Teach Consultancy sharing my introduction video with relevant recruitment sponsors and partner schools for assessment and selection.',
    paymentRequired: false,
    driveSubfolderKey: '02_INTRODUCTION_VIDEO',
    isActive: true,
  },
  {
    id: 'stage-03',
    stepNumber: 3,
    title: 'SPANTRAN EVALUATION',
    shortCode: 'SPANTRAN',
    description: 'Proceed with the required SPANTRAN evaluation.',
    instructions:
      'Foreign academic credentials must be evaluated by SPANTRAN before school referral. Contact Smart Teach Consultancy via WhatsApp to receive guided coordination. The website does not collect payments or submit evaluations directly.',
    stageType: 'EXTERNAL_WHATSAPP',
    requiresUpload: false,
    whatsappActionLabel: 'CONTACT ADMIN TO PROCEED',
    paymentRequired: true,
    indicativeFeeAmount: '410 / 1,500',
    indicativeFeeCurrency: 'USD / AED',
    paymentRecipient: 'SPANTRAN / Designated Evaluation Agency (Coordinated via Consultancy)',
    refundCategory: 'Non-refundable',
    refundConditions:
      'Indicative evaluation fee supplied by the consultancy: USD 410 / AED 1,500. Third-party evaluation fees are governed by SPANTRAN terms and are generally non-refundable once initiated.',
    driveSubfolderKey: '03_EVALUATION',
    isActive: true,
  },
  {
    id: 'stage-04',
    stepNumber: 4,
    title: 'SCHOOL REFERRAL',
    shortCode: 'REFERRAL',
    description:
      'Smart Teach Consultancy will facilitate referrals to suitable schools across more than 40 US states, subject to available opportunities and sponsor arrangements.',
    instructions:
      'YOUR PROFILE IS IN THE SCHOOL REFERRAL PROCESS. Estimated waiting period: 6–10 months. Please note that school placement and specific waiting periods are not guaranteed and depend on district openings and sponsor matching.',
    stageType: 'ADMIN_MANAGED',
    requiresUpload: false,
    whatsappActionLabel: 'GET ASSISTANCE',
    paymentRequired: false,
    estimatedWaitingPeriod: '6–10 months',
    driveSubfolderKey: '04_SCHOOL_REFERRAL',
    isActive: true,
  },
  {
    id: 'stage-05',
    stepNumber: 5,
    title: 'SCHOOL INTERVIEW TRAINING',
    shortCode: 'INTERVIEW_TRAINING',
    description: 'Professional interview preparation conducted by Smart Teach Consultancy.',
    instructions:
      'Prepare yourself for your American teaching career. Your scheduled training date, session link, and preparation materials will be updated here by administration.',
    stageType: 'TRAINING',
    requiresUpload: false,
    whatsappActionLabel: 'GET ASSISTANCE',
    paymentRequired: false,
    driveSubfolderKey: '05_INTERVIEW',
    isActive: true,
  },
  {
    id: 'stage-06',
    stepNumber: 6,
    title: 'SCHOOL INTERVIEW',
    shortCode: 'SCHOOL_INTERVIEW',
    description: 'Attend an interview with the prospective American school.',
    instructions:
      'Attend your scheduled school interview using the details supplied by administration. Upon selection and school offer confirmation, indicative sponsor fee information and individually disclosed payment terms apply.',
    stageType: 'INTERVIEW',
    requiresUpload: false,
    whatsappActionLabel: 'CONTACT ADMIN TO PROCEED',
    paymentRequired: true,
    indicativeFeeAmount: '3,000',
    indicativeFeeCurrency: 'USD (Approximate)',
    paymentRecipient: 'Designated US Exchange Visitor Sponsor / Consultancy Arrangement',
    refundCategory: 'Partially refundable',
    refundConditions:
      'Indicative sponsor fee supplied by the consultancy: Approximately USD 3,000. Partially refundable, subject to the applicable written agreement and disclosed conditions. Specific terms and schedules are explained individually by administration.',
    driveSubfolderKey: '05_INTERVIEW',
    isActive: true,
  },
  {
    id: 'stage-07',
    stepNumber: 7,
    title: 'DS-2019 PROCESSING',
    shortCode: 'DS_2019',
    description:
      'Guidance and coordination for DS-2019 documentation through the designated exchange visitor sponsor.',
    instructions:
      'Administration coordinates all external sponsor documentation for your DS-2019 certificate. Click below to contact administration on WhatsApp to proceed.',
    stageType: 'EXTERNAL_WHATSAPP',
    requiresUpload: false,
    whatsappActionLabel: 'CONTACT ADMIN TO PROCEED',
    paymentRequired: false,
    driveSubfolderKey: '07_VISA_DOCUMENTS',
    isActive: true,
  },
  {
    id: 'stage-08',
    stepNumber: 8,
    title: 'DS-160 FORM ASSISTANCE',
    shortCode: 'DS_160',
    description: 'Assistance and guidance with the US nonimmigrant visa application form.',
    instructions:
      'All DS-160 form filling and submission are handled outside this website by the applicant and authorized personnel as applicable. This portal tracks your completion status only.',
    stageType: 'EXTERNAL_WHATSAPP',
    requiresUpload: false,
    whatsappActionLabel: 'CONTACT ADMIN TO PROCEED',
    paymentRequired: false,
    driveSubfolderKey: '07_VISA_DOCUMENTS',
    isActive: true,
  },
  {
    id: 'stage-09',
    stepNumber: 9,
    title: 'VISA APPOINTMENT BOOKING',
    shortCode: 'VISA_BOOKING',
    description: 'Guidance for visa appointment scheduling.',
    instructions:
      'Official fees, exemptions, and applicable payment requirements must be verified before proceeding. Contact administration via WhatsApp for scheduling guidance. The website does not collect fees or book appointments directly.',
    stageType: 'EXTERNAL_WHATSAPP',
    requiresUpload: false,
    whatsappActionLabel: 'CONTACT ADMIN TO PROCEED',
    paymentRequired: true,
    indicativeFeeAmount: 'Visa Fee: USD 185 | SEVIS Fee: USD 220',
    indicativeFeeCurrency: 'USD',
    paymentRecipient: 'US Department of State / DHS SEVIS (Third-Party Government Authority)',
    refundCategory: 'Third-party government fee',
    refundConditions:
      'Indicative official government fees: Visa Application Fee USD 185, SEVIS Fee USD 220. Verify current official rates, exemptions, and non-refundable government policies before payment.',
    driveSubfolderKey: '07_VISA_DOCUMENTS',
    isActive: true,
  },
  {
    id: 'stage-10',
    stepNumber: 10,
    title: 'VISA INTERVIEW TRAINING',
    shortCode: 'VISA_TRAINING',
    description: 'Professional visa interview preparation by Smart Teach Consultancy.',
    instructions:
      'Review your scheduled consular interview coaching session, documentation checklist, and training status supplied by administration.',
    stageType: 'TRAINING',
    requiresUpload: false,
    whatsappActionLabel: 'GET ASSISTANCE',
    paymentRequired: false,
    driveSubfolderKey: '07_VISA_DOCUMENTS',
    isActive: true,
  },
  {
    id: 'stage-11',
    stepNumber: 11,
    title: 'BIOMETRICS',
    shortCode: 'BIOMETRICS',
    description: 'Attend the required biometrics appointment according to the applicable consular process.',
    instructions:
      'Follow the appointment date, VAC location, and document checklist instructions supplied by administration. Completion status is updated manually by administration.',
    stageType: 'ADMIN_MANAGED',
    requiresUpload: false,
    whatsappActionLabel: 'GET ASSISTANCE',
    paymentRequired: false,
    driveSubfolderKey: '07_VISA_DOCUMENTS',
    isActive: true,
  },
  {
    id: 'stage-12',
    stepNumber: 12,
    title: 'VISA INTERVIEW',
    shortCode: 'VISA_INTERVIEW',
    description: 'Attend the US consular visa interview.',
    instructions:
      'Visa decisions are made exclusively by the relevant US consular authorities. Visa issuance is not guaranteed. Where applicable, additional administrative processing or screening may occur.',
    stageType: 'INTERVIEW',
    requiresUpload: false,
    whatsappActionLabel: 'CONTACT ADMIN TO PROCEED',
    paymentRequired: false,
    driveSubfolderKey: '07_VISA_DOCUMENTS',
    isActive: true,
  },
  {
    id: 'stage-13',
    stepNumber: 13,
    title: 'FLIGHT BOOKING',
    shortCode: 'FLIGHT_BOOKING',
    description: 'Flight booking guidance after the necessary visa and travel authorizations are obtained.',
    instructions:
      'Contact Smart Teach Consultancy administration on WhatsApp to coordinate travel timing and school arrival logistics. The website does not book tickets or collect flight payments.',
    stageType: 'EXTERNAL_WHATSAPP',
    requiresUpload: false,
    whatsappActionLabel: 'CONTACT ADMIN TO PROCEED',
    paymentRequired: false,
    driveSubfolderKey: '08_OTHER_DOCUMENTS',
    isActive: true,
  },
];

export const DEFAULT_AGREEMENT_FEE_ITEMS: AgreementFeeItem[] = [
  {
    label: 'SPANTRAN Foreign Credential Evaluation (Indicative)',
    amount: '410 / 1,500',
    currency: 'USD / AED',
    recipient: 'SPANTRAN (Third-Party Evaluation Provider)',
    refundPolicy: 'Non-refundable once evaluation application is submitted to SPANTRAN.',
  },
  {
    label: 'US Exchange Visitor Sponsor Program Fee (Indicative upon School Offer)',
    amount: '3,000',
    currency: 'USD (Approx.)',
    recipient: 'Designated US Exchange Visitor Sponsor / Consultancy Coordination',
    refundPolicy:
      'Partially refundable, subject to the written sponsor terms and disclosed milestone deductions.',
  },
  {
    label: 'US Visa Application (MRV) Fee (Indicative)',
    amount: '185',
    currency: 'USD',
    recipient: 'US Department of State (Third-Party Government Authority)',
    refundPolicy: 'Non-refundable government fee governed by US consular policy.',
  },
  {
    label: 'SEVIS I-901 Fee (Indicative)',
    amount: '220',
    currency: 'USD',
    recipient: 'US Department of Homeland Security (Third-Party Government Authority)',
    refundPolicy: 'Non-refundable government fee governed by DHS SEVIS rules.',
  },
];

export const DEFAULT_AGREEMENT_CLAUSES = `1. SCOPE & LIMITATIONS OF CONSULTANCY SERVICES
Smart Teach Consultancy ("Company") provides international teacher recruitment preparation, CV advisory, profile coordination, school referral facilitation across participating US school districts, interview coaching, and guidance for external documentation milestones. The Company is not a US school district, exchange visitor sponsor, or government agency.

2. INDEPENDENT EMPLOYMENT & VISA DECISIONS
Employment offers are issued solely by independent US schools and school districts. Exchange visitor sponsorship (DS-2019) is administered by designated US sponsors, and visa issuance decisions are made exclusively by US consular authorities. Smart Teach Consultancy makes no guarantee of job placement, specific referral timelines, or visa approval.

3. PAYMENT RECIPIENTS & INDIVIDUAL REFUND DISCLOSURES
Each fee listed in Section 2 specifies its exact payment recipient—distinguishing amounts paid directly to Smart Teach Consultancy from third-party payments made to evaluation agencies (SPANTRAN), designated sponsors, or government authorities (US Dept. of State / DHS SEVIS). Refund eligibility is governed individually per fee category and not all fees share the same refund policy.

4. RECRUITMENT TIMELINES & POSSIBLE DELAYS
Estimated waiting periods (such as 6–10 months during School Referral) are indicative only. Delays may occur due to school hiring calendars, credential evaluation processing, sponsor quota availability, or additional consular administrative screening.

5. APPLICANT RESPONSIBILITIES & DOCUMENT ACCURACY
The Applicant declares that all academic transcripts, licenses, CVs, identification records, and video submissions provided are authentic, complete, and accurate. Falsification or misrepresentation results in immediate termination of services.

6. CONSENT FOR SHARING & DATA PRIVACY
The Applicant expressly consents to Smart Teach Consultancy sharing approved recruitment documents and introduction videos with prospective US schools and authorized exchange visitor sponsors for recruitment assessment, subject to strict confidentiality and document retention standards.

7. TERMINATION, DISPUTE RESOLUTION & GOVERNING LAW
Either party may terminate this Agreement in writing subject to earned milestone disclosures. Any disputes shall first be addressed through good-faith mediation and governed by applicable commercial advisory law.

NOTE: Please have this template reviewed by qualified legal counsel before activating in production.`;

export function buildWhatsAppLink(
  whatsappNumber: string,
  applicantName: string,
  applicantId: string,
  stepNumber: number,
  stepName: string,
  customNote?: string
): string {
  const digits = whatsappNumber.replace(/[^\d]/g, '');
  const formattedStep = `STEP ${String(stepNumber).padStart(2, '0')} – ${stepName}`;
  const message =
    `Hello Smart Teach Consultancy,\n` +
    `My name is ${applicantName}.\n` +
    `My Applicant ID is ${applicantId}.\n` +
    `I would like to proceed with:\n` +
    `${formattedStep}\n` +
    (customNote ? `Details: ${customNote}\n` : '') +
    `Kindly guide me through the next process.\n` +
    `Thank you.`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}
