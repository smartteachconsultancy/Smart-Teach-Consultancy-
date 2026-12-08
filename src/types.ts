export type UserRole = 'ADMIN' | 'APPLICANT';

export type AdminRoleType =
  | 'SUPER_ADMIN'
  | 'RECRUITMENT_ADMIN'
  | 'DOCUMENT_REVIEWER'
  | 'FINANCE_ADMIN';

export type StageStatus =
  | 'Locked'
  | 'Not Started'
  | 'Action Required'
  | 'Upload Required'
  | 'Awaiting Admin Approval'
  | 'Approved'
  | 'Rejected – Correction Required'
  | 'Processing'
  | 'Awaiting External Confirmation'
  | 'Completed'
  | 'On Hold';

export type StageType =
  | 'DOCUMENT_UPLOAD'
  | 'EXTERNAL_WHATSAPP'
  | 'ADMIN_MANAGED'
  | 'TRAINING'
  | 'INTERVIEW'
  | 'COMPLETION';

export type DocumentStatus =
  | 'AWAITING ADMIN APPROVAL'
  | 'APPROVED'
  | 'REJECTED – CORRECTION REQUIRED'
  | 'ARCHIVED';

export type PaymentCategory =
  | 'Non-refundable'
  | 'Partially refundable'
  | 'Refundable'
  | 'Third-party government fee'
  | 'Sponsor fee'
  | 'Consultancy fee';

export type PaymentStatus =
  | 'Not Due'
  | 'Pending'
  | 'Contact Admin'
  | 'Awaiting Payment'
  | 'Payment Under Verification'
  | 'Paid'
  | 'Verified'
  | 'Refunded'
  | 'Cancelled';

export type AgreementStatus =
  | 'Draft Agreement'
  | 'Awaiting Applicant Signature'
  | 'Signed'
  | 'Completed'
  | 'Cancelled';

export interface Opportunity {
  id: string;
  title: string;
  subject: string;
  location: string;
  description: string;
  eligibility: string;
  educationRequirements: string;
  experienceRequirements: string;
  availabilityStatus: 'OPEN' | 'LIMITED' | 'CLOSED';
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ApplicationSubmission {
  id: string;
  applicantId: string;
  fullName: string;
  email: string;
  whatsappNumber: string;
  country: string;
  dateOfBirth: string;
  educationalQualification: string;
  subjectSpecialization: string;
  yearsExperience: number;
  employmentStatus: string;
  currentlyTeaching: boolean;
  positionApplyingFor: string;
  opportunityId: string;
  additionalInfo: string;
  privacyConsent: boolean;
  status: 'NEW APPLICATION' | 'UNDER REVIEW' | 'ACCOUNT CREATED' | 'ARCHIVED' | 'REJECTED';
  submittedAt: string;
}

export interface ApplicantProfile {
  applicantId: string;
  authUid?: string;
  fullName: string;
  email: string;
  whatsappNumber: string;
  country: string;
  dateOfBirth: string;
  educationalQualification: string;
  subjectSpecialization: string;
  yearsExperience: number;
  employmentStatus: string;
  currentlyTeaching: boolean;
  appliedPosition: string;
  opportunityId: string;
  applicationStatus: string;
  currentStageNumber: number;
  overallProgress: number;
  accountStatus: 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED' | 'COMPLETED';
  mustChangePassword: boolean;
  publicInstructions?: string;
  driveFolderId?: string;
  driveFolderUrl?: string;
  driveSubfolders?: Record<string, string>;
  createdAt: string;
  updatedAt: string;
}

export interface RecruitmentStage {
  id: string;
  stepNumber: number;
  title: string;
  shortCode: string;
  description: string;
  instructions: string;
  stageType: StageType;
  requiresUpload: boolean;
  requiredDocumentLabel?: string;
  acceptedFormats?: string;
  requiresConsent?: boolean;
  consentText?: string;
  whatsappActionLabel?: string;
  whatsappTemplate?: string;
  paymentRequired: boolean;
  indicativeFeeAmount?: string;
  indicativeFeeCurrency?: string;
  paymentRecipient?: string;
  refundCategory?: string;
  refundConditions?: string;
  estimatedWaitingPeriod?: string;
  deadline?: string;
  driveSubfolderKey: string;
  isActive: boolean;
}

export interface ApplicantStageProgress {
  id: string;
  applicantId: string;
  applicantEmail: string;
  stageId: string;
  stepNumber: number;
  stageTitle: string;
  status: StageStatus;
  subStatus?: string;
  adminInstructions?: string;
  scheduledDate?: string;
  interviewLocation?: string;
  consularCountry?: string;
  schoolOfferReceived?: boolean;
  sponsorFeeSummary?: string;
  updatedBy: string;
  updatedAt: string;
}

export interface DocumentRecord {
  id: string;
  applicantId: string;
  applicantName: string;
  applicantEmail: string;
  stageId: string;
  stepNumber: number;
  documentType: string;
  fileName: string;
  standardizedFileName: string;
  mimeType: string;
  fileSize: number;
  storageUrl: string;
  status: DocumentStatus;
  adminFeedback?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  consentGiven?: boolean;
  driveFileId?: string;
  driveWebViewLink?: string;
  driveSyncStatus: 'NOT_UPLOADED' | 'SYNCED' | 'FAILED';
  driveError?: string;
  uploadedAt: string;
}

export interface PaymentRecord {
  id: string;
  applicantId: string;
  applicantName: string;
  applicantEmail: string;
  paymentName: string;
  amount: number;
  currency: string;
  recipient: string;
  stageNumber: number;
  stageTitle: string;
  category: PaymentCategory;
  refundConditions: string;
  paymentDate?: string;
  proofUrl?: string;
  proofFileName?: string;
  driveFileId?: string;
  status: PaymentStatus;
  remarks?: string;
  verifiedBy?: string;
  verifiedAt?: string;
  createdAt: string;
}

export interface AgreementFeeItem {
  label: string;
  amount: string;
  currency: string;
  recipient: string;
  refundPolicy: string;
  notes?: string;
}

export interface AgreementRecord {
  id: string;
  referenceNumber: string;
  applicantId: string;
  applicantName: string;
  applicantEmail: string;
  applicantPhone: string;
  appliedPosition: string;
  companyLegalName: string;
  feeItems: AgreementFeeItem[];
  customClauses: string;
  status: AgreementStatus;
  applicantAcknowledged: boolean;
  applicantSignatureName?: string;
  applicantSignatureData?: string;
  applicantSignedAt?: string;
  companyRepName: string;
  companyRepSignature: string;
  agreementDate: string;
  driveFileId?: string;
  driveWebViewLink?: string;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationItem {
  id: string;
  recipientRole: 'ADMIN' | 'APPLICANT';
  applicantId?: string;
  applicantEmail?: string;
  title: string;
  message: string;
  category: string;
  isRead: boolean;
  createdAt: string;
}

export interface ActivityLog {
  id: string;
  applicantId: string;
  applicantEmail?: string;
  description: string;
  responsibleUser: string;
  responsibleRole: 'ADMIN' | 'APPLICANT' | 'SYSTEM';
  stageNumber?: number;
  stageTitle?: string;
  statusChange?: string;
  timestamp: string;
}

export interface AdminNote {
  id: string;
  applicantId: string;
  authorEmail: string;
  authorName: string;
  content: string;
  createdAt: string;
}

export interface ReminderItem {
  id: string;
  applicantId: string;
  applicantName: string;
  followUpDate: string;
  description: string;
  assignedStaff: string;
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED';
  createdAt: string;
}

export interface DriveFileRecord {
  id: string;
  applicantId: string;
  documentId?: string;
  driveFileId?: string;
  driveFolderId?: string;
  fileName: string;
  subfolderName: string;
  webViewLink?: string;
  status: 'SYNCED' | 'FAILED';
  errorMessage?: string;
  syncedAt: string;
}

export interface SystemSettings {
  id: string;
  companyName: string;
  tagline: string;
  whatsappNumber: string;
  email: string;
  contactPhone: string;
  applicantIdPrefix: string;
  primaryColorNavy: string;
  primaryColorPurple: string;
  driveRootFolderId?: string;
  driveFolderMap?: Record<string, string>;
  agreementCompanyLegalDetails: string;
  updatedAt: string;
}

export interface AdministratorAccount {
  uid: string;
  adminCode: string;
  fullName: string;
  email: string;
  role: AdminRoleType;
  permissions: string[];
  active: boolean;
  mustChangePassword: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SessionInfo {
  token: string;
  role: UserRole;
  userId: string;
  email: string;
  fullName: string;
  applicantId?: string;
  mustChangePassword: boolean;
  authMode: 'GOOGLE' | 'PORTAL_CREDENTIALS';
}
