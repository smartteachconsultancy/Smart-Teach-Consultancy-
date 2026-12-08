import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  Bell,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  ExternalLink,
  FileSignature,
  FileText,
  History,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  MessageCircle,
  PenTool,
  ShieldCheck,
  Sparkles,
  Upload,
  User,
  X,
} from 'lucide-react';
import type {
  ActivityLog,
  AgreementRecord,
  ApplicantProfile,
  ApplicantStageProgress,
  DocumentRecord,
  NotificationItem,
  PaymentRecord,
  RecruitmentStage,
  SessionInfo,
  SystemSettings,
} from '../types.ts';
import {
  CONSULAR_LOCATIONS,
  DEFAULT_SYSTEM_SETTINGS,
  buildWhatsAppLink,
} from '../data/defaults.ts';
import { apiRequest, buildAuthenticatedFileUrl } from '../lib/api.ts';
import { buildAgreementPdf } from '../lib/pdfGenerator.ts';
import { BrandLogo } from './BrandLogo.tsx';

interface ApplicantPortalProps {
  session: SessionInfo;
  onLogout: () => void;
}

type ApplicantTab =
  | 'overview'
  | 'application'
  | 'progress'
  | 'documents'
  | 'payments'
  | 'agreements'
  | 'notifications'
  | 'contact'
  | 'profile';

interface DashboardPayload {
  profile: ApplicantProfile;
  stages: RecruitmentStage[];
  stageProgress: ApplicantStageProgress[];
  documents: DocumentRecord[];
  payments: PaymentRecord[];
  agreements: AgreementRecord[];
  notifications: NotificationItem[];
  activityLogs: ActivityLog[];
  settings: SystemSettings;
}

const STATUS_STYLE: Record<string, string> = {
  Locked: 'text-slate-400',
  'Not Started': 'text-slate-600',
  'Action Required': 'text-[#5B1987] font-semibold',
  'Upload Required': 'text-[#5B1987] font-semibold',
  'Awaiting Admin Approval': 'text-amber-700 font-semibold',
  Approved: 'text-emerald-700 font-semibold',
  'Rejected – Correction Required': 'text-red-700 font-semibold',
  Processing: 'text-sky-700 font-semibold',
  'Awaiting External Confirmation': 'text-amber-700 font-semibold',
  Completed: 'text-emerald-700 font-semibold',
  'On Hold': 'text-red-700 font-semibold',
};

export function ApplicantPortal({ session, onLogout }: ApplicantPortalProps) {
  const reduceMotion = useReducedMotion();
  const [tab, setTab] = useState<ApplicantTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [data, setData] = useState<DashboardPayload | null>(null);

  // Upload state
  const [uploadStageId, setUploadStageId] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [videoConsent, setVideoConsent] = useState(false);

  // Agreement signing state
  const [signingAgreement, setSigningAgreement] = useState<AgreementRecord | null>(null);
  const [signatureName, setSignatureName] = useState('');
  const [acknowledged, setAcknowledged] = useState(false);
  const [signatureImageData, setSignatureImageData] = useState<string>('');
  const [signingBusy, setSigningBusy] = useState(false);
  const [signError, setSignError] = useState('');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);

  // Profile & password state
  const [profileForm, setProfileForm] = useState({
    whatsappNumber: '',
    country: '',
    educationalQualification: '',
    employmentStatus: '',
  });
  const [profileSavedMsg, setProfileSavedMsg] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [pwdMsg, setPwdMsg] = useState('');

  const loadDashboard = useCallback(async () => {
    try {
      setError('');
      const res = await apiRequest<DashboardPayload>('/api/applicant/dashboard');
      setData(res);
      setProfileForm({
        whatsappNumber: res.profile.whatsappNumber || '',
        country: res.profile.country || '',
        educationalQualification: res.profile.educationalQualification || '',
        employmentStatus: res.profile.employmentStatus || '',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleFileUpload = async (
    file: File,
    stage: RecruitmentStage
  ) => {
    if (!data) return;
    setUploadError('');
    if (stage.requiresConsent && !videoConsent) {
      setUploadError('Please confirm your explicit video sharing consent before uploading.');
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setUploadError('File exceeds the 25MB limit.');
      return;
    }
    setUploading(true);
    setUploadStageId(stage.id);
    setUploadProgress(20);

    try {
      const base64Content = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onprogress = (ev) => {
          if (ev.lengthComputable) {
            setUploadProgress(Math.min(70, Math.round((ev.loaded / ev.total) * 70)));
          }
        };
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read selected file.'));
        reader.readAsDataURL(file);
      });

      setUploadProgress(85);
      await apiRequest('/api/files/upload', {
        method: 'POST',
        body: JSON.stringify({
          applicantId: data.profile.applicantId,
          stageId: stage.id,
          stepNumber: stage.stepNumber,
          documentType: stage.requiredDocumentLabel || stage.shortCode || stage.title,
          fileName: file.name,
          mimeType: file.type,
          base64Content,
          consentGiven: stage.requiresConsent ? videoConsent : true,
        }),
      });
      setUploadProgress(100);
      await loadDashboard();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
      setTimeout(() => {
        setUploadProgress(0);
        setUploadStageId(null);
      }, 600);
    }
  };

  const logWhatsAppOutreach = (stage: RecruitmentStage, customLabel?: string) => {
    if (!data) return;
    // Log outreach to admin (NEVER advances stage or marks payment!)
    apiRequest('/api/applicant/whatsapp-log', {
      method: 'POST',
      body: JSON.stringify({
        stepNumber: stage.stepNumber,
        stageTitle: stage.title,
        actionLabel: customLabel || stage.whatsappActionLabel || 'CONTACT ADMIN TO PROCEED',
      }),
    }).catch(() => undefined);
  };

  const handleSignaturePadUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => setSignatureImageData(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  const handleSignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signingAgreement) return;
    setSignError('');
    setSigningBusy(true);
    try {
      let sigData = signatureImageData;
      if (!sigData && canvasRef.current) {
        sigData = canvasRef.current.toDataURL('image/png');
      }
      await apiRequest(`/api/applicant/agreements/${signingAgreement.id}/sign`, {
        method: 'POST',
        body: JSON.stringify({
          signatureName,
          signatureData: sigData,
          acknowledged,
        }),
      });
      setSigningAgreement(null);
      setSignatureName('');
      setAcknowledged(false);
      setSignatureImageData('');
      await loadDashboard();
    } catch (err) {
      setSignError(err instanceof Error ? err.message : 'Unable to sign agreement.');
    } finally {
      setSigningBusy(false);
    }
  };

  const startDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    ctx.beginPath();
    ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
    setIsDrawing(true);
  };

  const drawMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;
    const rect = canvasRef.current.getBoundingClientRect();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#0B1B3F';
    ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
    ctx.stroke();
  };

  const stopDraw = () => setIsDrawing(false);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <BrandLogo size="lg" animateOnMount className="mx-auto" />
          <p className="text-sm text-slate-600">Loading your recruitment dashboard...</p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-8 text-center">
          <AlertCircle className="w-10 h-10 text-red-600 mx-auto mb-3" />
          <h2 className="text-lg font-bold text-slate-900 mb-2">Portal Unavailable</h2>
          <p className="text-sm text-slate-600 mb-5">{error || 'Unable to load applicant profile.'}</p>
          <button
            type="button"
            onClick={onLogout}
            className="px-5 py-2.5 rounded-lg bg-[#0B1B3F] text-white text-sm font-semibold"
          >
            Return to Home
          </button>
        </div>
      </div>
    );
  }

  const { profile, stages, stageProgress, documents, payments, agreements, notifications, activityLogs, settings } =
    data;

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const completedCount = stageProgress.filter(
    (s) => s.status === 'Completed' || s.status === 'Approved'
  ).length;
  const pendingCount = Math.max(0, stageProgress.length - completedCount);
  const currentProgressItem =
    stageProgress.find((s) => s.stepNumber === profile.currentStageNumber) || stageProgress[0];
  const currentStageMeta =
    stages.find((s) => s.id === currentProgressItem?.stageId) || stages[0];
  const isJourneyCompleted =
    profile.overallProgress === 100 ||
    profile.accountStatus === 'COMPLETED' ||
    stageProgress.every((s) => s.status === 'Completed' || s.status === 'Approved');

  const menuItems: Array<{ id: ApplicantTab; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'application', label: 'My Application', icon: <FileText className="w-4 h-4" /> },
    { id: 'progress', label: 'Recruitment Progress', icon: <Clock className="w-4 h-4" /> },
    { id: 'documents', label: 'Documents', icon: <Upload className="w-4 h-4" /> },
    { id: 'payments', label: 'Payments', icon: <CreditCard className="w-4 h-4" /> },
    { id: 'agreements', label: 'Agreements', icon: <FileSignature className="w-4 h-4" /> },
    {
      id: 'notifications',
      label: 'Notifications',
      icon: <Bell className="w-4 h-4" />,
      badge: unreadCount > 0 ? unreadCount : undefined,
    },
    { id: 'contact', label: 'Contact Administration', icon: <MessageCircle className="w-4 h-4" /> },
    { id: 'profile', label: 'My Profile', icon: <User className="w-4 h-4" /> },
  ];

  const renderStageCardActions = (stage: RecruitmentStage, prog?: ApplicantStageProgress) => {
    const status = prog?.status || 'Locked';
    const stageDocs = documents.filter((d) => d.stageId === stage.id);

    if (status === 'Locked') {
      return (
        <div className="mt-3 p-3 rounded-lg bg-slate-100 text-xs text-slate-500 flex items-center gap-2">
          <Lock className="w-3.5 h-3.5 shrink-0" />
          <span>Locked until prior stage approval or administrative confirmation.</span>
        </div>
      );
    }

    return (
      <div className="mt-4 space-y-3 border-t border-slate-100 pt-3">
        {/* Stage 4 Referral Details */}
        {stage.stepNumber === 4 && (
          <div className="p-3.5 rounded-xl bg-purple-50 border border-purple-200 text-xs space-y-1.5">
            <p className="font-bold text-[#5B1987]">
              YOUR PROFILE IS IN THE SCHOOL REFERRAL PROCESS.
            </p>
            <p className="text-slate-700">
              Referral Sub-Status:{' '}
              <span className="font-semibold">{prog?.subStatus || 'Waiting for Referral'}</span>
            </p>
            <p className="text-slate-600">
              Estimated waiting period: {stage.estimatedWaitingPeriod || '6–10 months'}. School placement and specific timelines are not guaranteed.
            </p>
          </div>
        )}

        {/* Stage 5 & 10 Training Details */}
        {(stage.stepNumber === 5 || stage.stepNumber === 10) && (
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
            {stage.stepNumber === 5 && (
              <p className="font-semibold text-[#0B1B3F]">
                Prepare yourself for your American teaching career.
              </p>
            )}
            <p className="text-slate-600">
              Scheduled Training Date:{' '}
              <span className="font-semibold text-slate-900">
                {prog?.scheduledDate || 'To be scheduled by administration'}
              </span>
            </p>
          </div>
        )}

        {/* Stage 6 School Interview & Offer */}
        {stage.stepNumber === 6 && (
          <div className="space-y-2">
            {prog?.scheduledDate && (
              <div className="p-3 rounded-lg bg-sky-50 border border-sky-200 text-xs text-slate-800">
                <strong>Interview Schedule:</strong> {prog.scheduledDate}{' '}
                {prog.interviewLocation ? `· ${prog.interviewLocation}` : ''}
              </div>
            )}
            {prog?.schoolOfferReceived && (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs space-y-1.5">
                <p className="font-extrabold text-emerald-800 text-sm">
                  CONGRATULATIONS! You have received a school offer.
                </p>
                <p className="text-emerald-900">
                  <strong>Sponsor Fee Information:</strong> Indicative sponsor fee supplied by the consultancy: Approximately USD 3,000. Partially refundable, subject to the applicable written agreement and disclosed conditions.
                </p>
                {prog.sponsorFeeSummary && (
                  <p className="text-emerald-900">
                    <strong>Individual Terms:</strong> {prog.sponsorFeeSummary}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {/* Stage 12 Consular Locations & Disclaimers */}
        {stage.stepNumber === 12 && (
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-2">
            <div className="grid sm:grid-cols-2 gap-2">
              <div>
                <p className="font-semibold text-[#0B1B3F]">India Consular Posts:</p>
                <p className="text-slate-600">{CONSULAR_LOCATIONS.INDIA.join(', ')}</p>
              </div>
              <div>
                <p className="font-semibold text-[#0B1B3F]">UAE Consular Posts:</p>
                <p className="text-slate-600">
                  {CONSULAR_LOCATIONS['UNITED ARAB EMIRATES'].join(', ')}
                </p>
              </div>
            </div>
            <p className="text-slate-600 border-t border-slate-200 pt-2">
              Visa decisions are made exclusively by the relevant US consular authorities. Visa issuance is not guaranteed. Where applicable, additional administrative processing or screening may occur.
            </p>
          </div>
        )}

        {/* Indicative Fee Information */}
        {stage.paymentRequired && stage.indicativeFeeAmount && (
          <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 text-xs space-y-1">
            <p className="font-semibold text-amber-900 tabular-nums">
              Indicative Fee: {stage.indicativeFeeCurrency} {stage.indicativeFeeAmount}
            </p>
            {stage.paymentRecipient && (
              <p className="text-slate-700">Recipient: {stage.paymentRecipient}</p>
            )}
            {stage.refundConditions && (
              <p className="text-slate-600">{stage.refundConditions}</p>
            )}
            {stage.stepNumber === 9 && (
              <p className="font-semibold text-amber-900">
                Official fees, exemptions, and applicable payment requirements must be verified before proceeding.
              </p>
            )}
          </div>
        )}

        {/* Admin Specific Instructions */}
        {prog?.adminInstructions && (
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
            <strong className="text-[#0B1B3F]">Administration Instructions: </strong>
            {prog.adminInstructions}
          </div>
        )}

        {/* Document Upload Controls */}
        {stage.requiresUpload && status !== 'Completed' && status !== 'Approved' && (
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            {stage.requiresConsent && (
              <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={videoConsent}
                  onChange={(e) => setVideoConsent(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-[#5B1987]"
                />
                <span>{stage.consentText}</span>
              </label>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0B1B3F] hover:bg-[#5B1987] text-white text-xs font-semibold cursor-pointer transition-colors">
                <Upload className="w-4 h-4" />
                {status === 'Rejected – Correction Required'
                  ? 'Upload Replacement File'
                  : `Upload ${stage.requiredDocumentLabel || 'Document'}`}
                <input
                  type="file"
                  accept={stage.acceptedFormats || '.pdf,.doc,.docx,.jpg,.jpeg,.png,.mp4'}
                  disabled={uploading}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleFileUpload(f, stage);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </label>
              <span className="text-[11px] text-slate-500">
                Accepted: {stage.acceptedFormats || 'PDF, DOC, DOCX, JPG, PNG, MP4'} (Max 25MB)
              </span>
            </div>

            {uploading && uploadStageId === stage.id && (
              <div className="space-y-1">
                <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#5B1987] transition-all"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
                <p className="text-[11px] text-slate-600 tabular-nums">
                  Uploading... {uploadProgress}%
                </p>
              </div>
            )}

            {uploadError && (
              <p className="text-xs text-red-700">{uploadError}</p>
            )}
          </div>
        )}

        {/* Uploaded Documents for this stage */}
        {stageDocs.length > 0 && (
          <div className="space-y-2">
            {stageDocs.map((d) => (
              <div
                key={d.id}
                className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-white border border-slate-200 text-xs"
              >
                <div>
                  <p className="font-semibold text-slate-900">{d.fileName}</p>
                  <p className="text-[11px] text-slate-500">
                    {new Date(d.uploadedAt).toLocaleDateString()} · Status:{' '}
                    <span
                      className={
                        d.status === 'APPROVED'
                          ? 'text-emerald-700 font-semibold'
                          : d.status === 'REJECTED – CORRECTION REQUIRED'
                          ? 'text-red-700 font-semibold'
                          : 'text-amber-700 font-semibold'
                      }
                    >
                      {d.status}
                    </span>
                  </p>
                  {d.adminFeedback && (
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      Admin Feedback: {d.adminFeedback}
                    </p>
                  )}
                </div>
                <a
                  href={buildAuthenticatedFileUrl(d.storageUrl, true)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 text-slate-700 hover:bg-slate-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </a>
              </div>
            ))}
          </div>
        )}

        {/* WhatsApp Action Button */}
        {(stage.stageType === 'EXTERNAL_WHATSAPP' || stage.whatsappActionLabel) && (
          <div className="flex flex-wrap items-center gap-3">
            <a
              href={buildWhatsAppLink(
                settings.whatsappNumber || DEFAULT_SYSTEM_SETTINGS.whatsappNumber,
                profile.fullName,
                profile.applicantId,
                stage.stepNumber,
                stage.title
              )}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => logWhatsAppOutreach(stage)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              {stage.whatsappActionLabel || 'CONTACT ADMIN TO PROCEED'}
            </a>
            <span className="text-[11px] text-slate-500">
              Opens WhatsApp with your Applicant ID and stage details. Administration updates status after coordination.
            </span>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 bg-[#0B1B3F] text-white shrink-0 border-r border-slate-800">
        <div className="p-5 border-b border-white/10 flex items-center gap-3">
          <BrandLogo size="sm" />
          <div className="min-w-0">
            <p className="text-xs font-bold truncate">Applicant Portal</p>
            <p className="text-[11px] text-purple-200 font-mono-tabular">{profile.applicantId}</p>
          </div>
        </div>
        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {menuItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-medium transition-colors ${
                tab === item.id
                  ? 'bg-[#5B1987] text-white font-semibold'
                  : 'text-slate-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5">
                {item.icon}
                {item.label}
              </span>
              {item.badge && (
                <span className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[10px] font-bold tabular-nums">
                  {item.badge}
                </span>
              )}
            </button>
          ))}
        </nav>
        <div className="p-3 border-t border-white/10">
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-medium text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <LogOut className="w-4 h-4" />
            Logout
          </button>
        </div>
      </aside>

      {/* Mobile Header */}
      <div className="lg:hidden sticky top-0 z-30 bg-[#0B1B3F] text-white px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <BrandLogo size="sm" />
          <div>
            <p className="text-xs font-bold leading-tight">{profile.fullName}</p>
            <p className="text-[11px] text-purple-200 font-mono-tabular">{profile.applicantId}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileNavOpen((v) => !v)}
          className="p-2 rounded-lg bg-white/10"
        >
          {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {mobileNavOpen && (
        <div className="lg:hidden bg-[#0B1B3F] text-white px-4 pb-4 space-y-1 border-b border-white/10">
          {menuItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                setMobileNavOpen(false);
              }}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-medium ${
                tab === item.id ? 'bg-[#5B1987] text-white' : 'text-slate-300'
              }`}
            >
              <span className="flex items-center gap-2.5">
                {item.icon}
                {item.label}
              </span>
              {item.badge && (
                <span className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[10px]">
                  {item.badge}
                </span>
              )}
            </button>
          ))}
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-medium text-red-200"
          >
            <LogOut className="w-4 h-4" />
            Logout
          </button>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto space-y-6">
        {/* Dashboard Top Summary Header */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#5B1987] uppercase tracking-wider">
              Smart Teach Consultancy Portal
            </p>
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#0B1B3F] mt-0.5">
              Welcome, {profile.fullName}.
            </h1>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 mt-1.5">
              <span>
                Applicant ID:{' '}
                <strong className="font-mono-tabular text-[#0B1B3F]">
                  {profile.applicantId}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Applied Position: <strong className="text-slate-900">{profile.appliedPosition}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Application Status:{' '}
                <strong className="text-[#5B1987]">{profile.accountStatus}</strong>
              </span>
            </div>
          </div>

          <a
            href={buildWhatsAppLink(
              settings.whatsappNumber || DEFAULT_SYSTEM_SETTINGS.whatsappNumber,
              profile.fullName,
              profile.applicantId,
              currentStageMeta?.stepNumber || 1,
              currentStageMeta?.title || 'General Inquiry'
            )}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => currentStageMeta && logWhatsAppOutreach(currentStageMeta, 'WhatsApp Support')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 self-start md:self-auto"
          >
            <MessageCircle className="w-4 h-4" />
            WhatsApp Support
          </a>
        </div>

        {/* Final Completion Celebration Banner */}
        {isJourneyCompleted && (
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-gradient-to-r from-[#0B1B3F] via-[#5B1987] to-[#0B1B3F] text-white rounded-2xl p-8 text-center shadow-lg"
          >
            <div className="inline-block mb-4">
              <BrandLogo size="lg" animateOnMount />
            </div>
            <div className="flex items-center justify-center gap-2 text-amber-300 mb-2">
              <Sparkles className="w-5 h-5" />
              <span className="text-xs font-bold uppercase tracking-widest">
                Milestone 13 Complete
              </span>
              <Sparkles className="w-5 h-5" />
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight mb-2">
              CONGRATULATIONS! YOUR AMERICAN TEACHING JOURNEY BEGINS!
            </h2>
            <p className="text-sm text-purple-100 max-w-xl mx-auto">
              All recruitment stages have been verified and completed. Safe travels and best wishes for your teaching career in the United States.
            </p>
          </motion.div>
        )}

        {/* OVERVIEW TAB */}
        {tab === 'overview' && (
          <div className="space-y-6">
            {/* Large Animated Progress Indicator */}
            <div className="bg-white border border-slate-200 rounded-2xl p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
                <div>
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Current Recruitment Progress
                  </p>
                  <h2 className="text-lg font-bold text-[#0B1B3F] mt-0.5">
                    Step {String(profile.currentStageNumber).padStart(2, '0')} –{' '}
                    {currentStageMeta?.title || 'In Progress'}
                  </h2>
                </div>
                <div className="text-right">
                  <span className="text-3xl font-extrabold text-[#5B1987] tabular-nums">
                    {profile.overallProgress}%
                  </span>
                  <p className="text-xs text-slate-500">Overall Completion</p>
                </div>
              </div>

              <div className="w-full h-3.5 bg-slate-100 rounded-full overflow-hidden mb-5">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${profile.overallProgress}%` }}
                  transition={{ duration: reduceMotion ? 0 : 0.7, ease: [0.16, 1, 0.3, 1] }}
                  className="h-full bg-gradient-to-r from-[#0B1B3F] to-[#5B1987] rounded-full"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs border-t border-slate-100 pt-4">
                <div>
                  <p className="text-slate-500">Completed Stages</p>
                  <p className="text-lg font-bold text-emerald-700 tabular-nums mt-0.5">
                    {completedCount}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Pending Stages</p>
                  <p className="text-lg font-bold text-[#0B1B3F] tabular-nums mt-0.5">
                    {pendingCount}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Current Stage Status</p>
                  <p className={`text-sm mt-1 ${STATUS_STYLE[currentProgressItem?.status || 'Locked']}`}>
                    {currentProgressItem?.status || 'Active'}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Next Required Action</p>
                  <p className="text-sm font-semibold text-slate-900 mt-1">
                    {currentStageMeta?.requiresUpload
                      ? `Upload ${currentStageMeta.requiredDocumentLabel}`
                      : currentStageMeta?.whatsappActionLabel || 'Follow Admin Instructions'}
                  </p>
                </div>
              </div>
            </div>

            {profile.publicInstructions && (
              <div className="bg-purple-50 border border-purple-200 rounded-xl p-4 text-xs text-slate-800">
                <strong className="text-[#5B1987] block mb-1">
                  Latest Message from Administration:
                </strong>
                {profile.publicInstructions}
              </div>
            )}

            {/* Quick Active Stage Card */}
            {currentStageMeta && (
              <div className="bg-white border border-slate-200 rounded-2xl p-6">
                <div className="flex items-center justify-between gap-4 mb-2">
                  <h3 className="text-base font-bold text-[#0B1B3F]">
                    Active Milestone: Step {String(currentStageMeta.stepNumber).padStart(2, '0')} –{' '}
                    {currentStageMeta.title}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setTab('progress')}
                    className="text-xs font-semibold text-[#5B1987] hover:underline whitespace-nowrap"
                  >
                    View All 13 Steps
                  </button>
                </div>
                <p className="text-sm text-slate-600">{currentStageMeta.description}</p>
                <p className="text-xs text-slate-500 mt-1">{currentStageMeta.instructions}</p>
                {renderStageCardActions(currentStageMeta, currentProgressItem)}
              </div>
            )}

            {/* Recent Activity Timeline Preview */}
            <div className="bg-white border border-slate-200 rounded-2xl p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-bold text-[#0B1B3F] flex items-center gap-2">
                  <History className="w-4 h-4 text-[#5B1987]" />
                  Recent Activity History
                </h3>
                <button
                  type="button"
                  onClick={() => setTab('application')}
                  className="text-xs font-semibold text-[#5B1987] hover:underline"
                >
                  Full Timeline
                </button>
              </div>
              {activityLogs.length === 0 ? (
                <p className="text-xs text-slate-500">No activity recorded yet.</p>
              ) : (
                <ul className="space-y-3 text-xs">
                  {activityLogs.slice(0, 6).map((log) => (
                    <li key={log.id} className="flex items-start justify-between gap-4 border-b border-slate-100 pb-2.5 last:border-none">
                      <div>
                        <p className="font-medium text-slate-800">{log.description}</p>
                        <p className="text-[11px] text-slate-500">By {log.responsibleUser}</p>
                      </div>
                      <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                        {new Date(log.timestamp).toLocaleDateString()}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {/* RECRUITMENT PROGRESS (13-STEP TIMELINE) */}
        {tab === 'progress' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
            <div>
              <h2 className="text-lg font-bold text-[#0B1B3F]">
                13-Step Recruitment Journey
              </h2>
              <p className="text-xs text-slate-500">
                Each stage updates upon administrative verification or external process confirmation.
              </p>
            </div>
            <div className="space-y-4">
              {stages.map((stage) => {
                const prog = stageProgress.find((p) => p.stageId === stage.id);
                const status = prog?.status || 'Locked';
                const isDone = status === 'Completed' || status === 'Approved';
                return (
                  <div
                    key={stage.id}
                    className={`rounded-xl border p-5 transition-colors ${
                      status === 'Locked'
                        ? 'bg-slate-50/70 border-slate-200'
                        : isDone
                        ? 'bg-emerald-50/30 border-emerald-200'
                        : 'bg-white border-[#5B1987]/35 shadow-sm'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold font-mono-tabular ${
                            isDone
                              ? 'bg-emerald-600 text-white'
                              : status === 'Locked'
                              ? 'bg-slate-200 text-slate-500'
                              : 'bg-[#0B1B3F] text-white'
                          }`}
                        >
                          {isDone ? (
                            <CheckCircle2 className="w-4 h-4" />
                          ) : (
                            String(stage.stepNumber).padStart(2, '0')
                          )}
                        </div>
                        <div>
                          <h3 className="text-sm font-bold text-[#0B1B3F]">{stage.title}</h3>
                          <p className="text-xs text-slate-500">{stage.description}</p>
                        </div>
                      </div>
                      <span className={`text-xs ${STATUS_STYLE[status] || 'text-slate-600'}`}>
                        {status}
                      </span>
                    </div>
                    {status !== 'Locked' && (
                      <p className="text-xs text-slate-600 mt-3">{stage.instructions}</p>
                    )}
                    {renderStageCardActions(stage, prog)}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* MY APPLICATION & FULL ACTIVITY TIMELINE */}
        {tab === 'application' && (
          <div className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <h2 className="text-lg font-bold text-[#0B1B3F]">Application Record</h2>
              <dl className="divide-y divide-slate-100 text-xs">
                {[
                  ['Applicant ID', profile.applicantId],
                  ['Full Name', profile.fullName],
                  ['Email Address', profile.email],
                  ['WhatsApp Number', profile.whatsappNumber],
                  ['Country', profile.country || '—'],
                  ['Date of Birth', profile.dateOfBirth || '—'],
                  ['Educational Qualification', profile.educationalQualification || '—'],
                  ['Subject Specialization', profile.subjectSpecialization || '—'],
                  ['Teaching Experience', `${profile.yearsExperience} years`],
                  ['Employment Status', profile.employmentStatus || '—'],
                  ['Currently Teaching', profile.currentlyTeaching ? 'Yes' : 'No'],
                  ['Applied Position', profile.appliedPosition],
                ].map(([k, v]) => (
                  <div key={k} className="py-2.5 flex justify-between gap-4">
                    <dt className="text-slate-500">{k}</dt>
                    <dd className="font-semibold text-slate-900 text-right">{v}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-6">
              <h2 className="text-lg font-bold text-[#0B1B3F] mb-4">
                Permanent Activity Timeline
              </h2>
              {activityLogs.length === 0 ? (
                <p className="text-xs text-slate-500">No activity recorded yet.</p>
              ) : (
                <div className="space-y-4 max-h-[520px] overflow-y-auto pr-1">
                  {activityLogs.map((log) => (
                    <div key={log.id} className="border-b border-slate-100 pb-3 text-xs">
                      <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                        <span className="tabular-nums">
                          {new Date(log.timestamp).toLocaleString()}
                        </span>
                        <span>{log.responsibleUser}</span>
                      </div>
                      <p className="font-medium text-slate-800">{log.description}</p>
                      {log.statusChange && (
                        <p className="text-[11px] text-[#5B1987] mt-0.5">
                          Status: {log.statusChange}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* DOCUMENTS TAB */}
        {tab === 'documents' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
            <div>
              <h2 className="text-lg font-bold text-[#0B1B3F]">My Documents & Submissions</h2>
              <p className="text-xs text-slate-500">
                All document uploads are preserved in audit history. Upload required documents in your unlocked recruitment stage.
              </p>
            </div>

            {documents.length === 0 ? (
              <div className="p-8 bg-slate-50 rounded-xl border border-slate-200 text-center text-xs text-slate-600">
                No documents uploaded yet. Go to <strong>Recruitment Progress</strong> to upload your CV for Step 01.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2.5 pr-4 font-semibold">Document Type</th>
                      <th className="py-2.5 pr-4 font-semibold">File Name</th>
                      <th className="py-2.5 pr-4 font-semibold">Uploaded</th>
                      <th className="py-2.5 pr-4 font-semibold">Status</th>
                      <th className="py-2.5 pr-4 font-semibold">Admin Feedback</th>
                      <th className="py-2.5 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {documents.map((d) => (
                      <tr key={d.id}>
                        <td className="py-3 pr-4 font-semibold text-[#0B1B3F]">{d.documentType}</td>
                        <td className="py-3 pr-4 text-slate-700">{d.fileName}</td>
                        <td className="py-3 pr-4 text-slate-500 tabular-nums">
                          {new Date(d.uploadedAt).toLocaleDateString()}
                        </td>
                        <td className="py-3 pr-4 font-semibold">
                          <span
                            className={
                              d.status === 'APPROVED'
                                ? 'text-emerald-700'
                                : d.status === 'REJECTED – CORRECTION REQUIRED'
                                ? 'text-red-700'
                                : 'text-amber-700'
                            }
                          >
                            {d.status}
                          </span>
                        </td>
                        <td className="py-3 pr-4 text-slate-600">{d.adminFeedback || '—'}</td>
                        <td className="py-3 text-right">
                          <a
                            href={buildAuthenticatedFileUrl(d.storageUrl, true)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[#5B1987] font-semibold hover:underline"
                          >
                            <Download className="w-3.5 h-3.5" />
                            Download
                          </a>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* PAYMENTS TAB (READ-ONLY) */}
        {tab === 'payments' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-[#0B1B3F]">
                  Payment Requirements & Tracking History
                </h2>
                <p className="text-xs text-slate-500">
                  Payments are coordinated externally via WhatsApp and verified manually by Smart Teach Consultancy administration.
                </p>
              </div>
              <a
                href={buildWhatsAppLink(
                  settings.whatsappNumber || DEFAULT_SYSTEM_SETTINGS.whatsappNumber,
                  profile.fullName,
                  profile.applicantId,
                  currentStageMeta?.stepNumber || 3,
                  'Payment Coordination'
                )}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() =>
                  currentStageMeta && logWhatsAppOutreach(currentStageMeta, 'CONTACT ADMIN TO PAY')
                }
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shrink-0"
              >
                <MessageCircle className="w-4 h-4" />
                CONTACT ADMIN TO PAY
              </a>
            </div>

            {payments.length === 0 ? (
              <div className="p-8 bg-slate-50 rounded-xl border border-slate-200 text-center text-xs text-slate-600">
                No payment records have been logged for your profile yet.
              </div>
            ) : (
              <div className="space-y-3">
                {payments.map((p) => (
                  <div
                    key={p.id}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs"
                  >
                    <div className="space-y-1">
                      <p className="text-sm font-bold text-[#0B1B3F]">
                        {p.paymentName} —{' '}
                        <span className="tabular-nums text-[#5B1987]">
                          {p.currency} {p.amount.toLocaleString()}
                        </span>
                      </p>
                      <p className="text-slate-600">
                        Recipient: <strong>{p.recipient}</strong> · Category: {p.category}
                      </p>
                      <p className="text-slate-500">Refund Policy: {p.refundConditions}</p>
                      {p.remarks && <p className="text-slate-600">Remarks: {p.remarks}</p>}
                    </div>
                    <div className="text-left sm:text-right shrink-0">
                      <span
                        className={`text-xs font-bold ${
                          p.status === 'Verified' || p.status === 'Paid'
                            ? 'text-emerald-700'
                            : 'text-amber-700'
                        }`}
                      >
                        {p.status}
                      </span>
                      {p.verifiedAt && (
                        <p className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                          Confirmed {new Date(p.verifiedAt).toLocaleDateString()}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* AGREEMENTS TAB */}
        {tab === 'agreements' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
            <div>
              <h2 className="text-lg font-bold text-[#0B1B3F]">Consultancy Agreements</h2>
              <p className="text-xs text-slate-500">
                Review your written consultancy agreement, inspect fee disclosures, sign electronically, and download PDF copies.
              </p>
            </div>

            {agreements.length === 0 ? (
              <div className="p-8 bg-slate-50 rounded-xl border border-slate-200 text-center text-xs text-slate-600">
                No agreements have been generated for your account yet.
              </div>
            ) : (
              <div className="space-y-4">
                {agreements.map((agr) => (
                  <div
                    key={agr.id}
                    className="p-5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-bold text-[#0B1B3F] font-mono-tabular">
                          {agr.referenceNumber}
                        </p>
                        <p className="text-xs text-slate-500">
                          Date: {agr.agreementDate} · Status:{' '}
                          <strong className="text-[#5B1987]">{agr.status}</strong>
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const { pdf, fileName } = buildAgreementPdf(agr, settings);
                            pdf.save(fileName);
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-100"
                        >
                          <Download className="w-3.5 h-3.5" />
                          DOWNLOAD AGREEMENT
                        </button>
                        {agr.status === 'Awaiting Applicant Signature' && (
                          <button
                            type="button"
                            onClick={() => {
                              setSigningAgreement(agr);
                              setSignatureName(profile.fullName);
                            }}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#5B1987] hover:bg-[#49126e] text-white text-xs font-semibold"
                          >
                            <PenTool className="w-3.5 h-3.5" />
                            VIEW & SIGN AGREEMENT
                          </button>
                        )}
                      </div>
                    </div>

                    {agr.applicantSignedAt && (
                      <p className="text-xs text-emerald-700 font-medium">
                        Signed electronically by {agr.applicantSignatureName} on{' '}
                        {new Date(agr.applicantSignedAt).toLocaleString()}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* NOTIFICATIONS TAB */}
        {tab === 'notifications' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#0B1B3F]">Notifications</h2>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={async () => {
                    await apiRequest('/api/applicant/notifications/read', {
                      method: 'POST',
                      body: JSON.stringify({}),
                    });
                    loadDashboard();
                  }}
                  className="text-xs font-semibold text-[#5B1987] hover:underline"
                >
                  Mark all as read
                </button>
              )}
            </div>
            {notifications.length === 0 ? (
              <p className="text-xs text-slate-500">No notifications yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`py-3.5 flex items-start justify-between gap-4 ${
                      n.isRead ? 'opacity-75' : ''
                    }`}
                  >
                    <div>
                      <p className="text-xs font-bold text-[#0B1B3F]">{n.title}</p>
                      <p className="text-xs text-slate-600 mt-0.5">{n.message}</p>
                    </div>
                    <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                      {new Date(n.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* CONTACT ADMINISTRATION */}
        {tab === 'contact' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <h2 className="text-lg font-bold text-[#0B1B3F]">Contact Administration</h2>
            <p className="text-sm text-slate-600">
              For stage assistance, SPANTRAN evaluation instructions, DS-2019/DS-160 guidance, or payment verification, message Smart Teach Consultancy directly on WhatsApp.
            </p>
            <div className="grid sm:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <p className="font-bold text-[#0B1B3F]">Official WhatsApp Desk</p>
                <p className="text-slate-600">{settings.whatsappNumber}</p>
                <a
                  href={buildWhatsAppLink(
                    settings.whatsappNumber || DEFAULT_SYSTEM_SETTINGS.whatsappNumber,
                    profile.fullName,
                    profile.applicantId,
                    currentStageMeta?.stepNumber || 1,
                    currentStageMeta?.title || 'Consultation'
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() =>
                    currentStageMeta && logWhatsAppOutreach(currentStageMeta, 'Open WhatsApp Chat')
                  }
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white font-semibold"
                >
                  <MessageCircle className="w-4 h-4" />
                  Open WhatsApp Chat
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <p className="font-bold text-[#0B1B3F]">Official Email</p>
                <p className="text-slate-600">{settings.email}</p>
                <a
                  href={`mailto:${settings.email}`}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0B1B3F] text-white font-semibold"
                >
                  Email Administration
                </a>
              </div>
            </div>
          </div>
        )}

        {/* MY PROFILE TAB */}
        {tab === 'profile' && (
          <div className="grid md:grid-cols-2 gap-6">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setProfileSavedMsg('');
                await apiRequest('/api/applicant/profile', {
                  method: 'POST',
                  body: JSON.stringify(profileForm),
                });
                setProfileSavedMsg('Profile contact details updated.');
                loadDashboard();
              }}
              className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
            >
              <h2 className="text-lg font-bold text-[#0B1B3F]">My Profile Details</h2>
              {profileSavedMsg && (
                <p className="text-xs text-emerald-700 font-semibold">{profileSavedMsg}</p>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  WhatsApp Number
                </label>
                <input
                  value={profileForm.whatsappNumber}
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, whatsappNumber: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Country</label>
                <input
                  value={profileForm.country}
                  onChange={(e) => setProfileForm({ ...profileForm, country: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Educational Qualification
                </label>
                <input
                  value={profileForm.educationalQualification}
                  onChange={(e) =>
                    setProfileForm({
                      ...profileForm,
                      educationalQualification: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Employment Status
                </label>
                <input
                  value={profileForm.employmentStatus}
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, employmentStatus: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-lg bg-[#0B1B3F] text-white text-xs font-semibold"
              >
                Save Contact Info
              </button>
            </form>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setPwdMsg('');
                try {
                  await apiRequest('/api/auth/change-password', {
                    method: 'POST',
                    body: JSON.stringify({ newPassword: newPwd }),
                  });
                  setNewPwd('');
                  setPwdMsg('Password changed successfully.');
                } catch (err) {
                  setPwdMsg(err instanceof Error ? err.message : 'Unable to change password.');
                }
              }}
              className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 self-start"
            >
              <h2 className="text-lg font-bold text-[#0B1B3F]">Security & Password</h2>
              {pwdMsg && <p className="text-xs font-semibold text-[#5B1987]">{pwdMsg}</p>}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  New Portal Password (min 8 chars)
                </label>
                <input
                  required
                  type="password"
                  value={newPwd}
                  onChange={(e) => setNewPwd(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-lg bg-[#5B1987] text-white text-xs font-semibold"
              >
                Update Password
              </button>
            </form>
          </div>
        )}
      </main>

      {/* Agreement Review & Electronic Signature Modal */}
      {signingAgreement && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-2xl w-full my-8 overflow-hidden shadow-2xl">
            <div className="bg-[#0B1B3F] text-white px-6 py-4 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold">
                  Review & Sign Agreement ({signingAgreement.referenceNumber})
                </h3>
                <p className="text-xs text-slate-300">
                  {signingAgreement.applicantName} · {signingAgreement.applicantId}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSigningAgreement(null)}
                className="p-1.5 rounded-lg hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSignSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              {signError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {signError}
                </div>
              )}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs space-y-2">
                <p className="font-bold text-[#0B1B3F]">Fee & Recipient Summary</p>
                {signingAgreement.feeItems.map((f, i) => (
                  <div key={i} className="border-t border-slate-200 pt-2">
                    <p className="font-semibold">
                      {f.label}: {f.currency} {f.amount}
                    </p>
                    <p className="text-slate-600">Recipient: {f.recipient}</p>
                    <p className="text-slate-500">Refund Policy: {f.refundPolicy}</p>
                  </div>
                ))}
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 max-h-48 overflow-y-auto text-[11px] text-slate-700 whitespace-pre-wrap">
                {signingAgreement.customClauses}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Draw Electronic Signature (or upload image below)
                </label>
                <canvas
                  ref={canvasRef}
                  width={460}
                  height={110}
                  onPointerDown={startDraw}
                  onPointerMove={drawMove}
                  onPointerUp={stopDraw}
                  onPointerLeave={stopDraw}
                  className="w-full h-28 border border-slate-300 rounded-lg bg-white touch-none cursor-crosshair"
                />
                <div className="flex items-center justify-between mt-2 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      const c = canvasRef.current;
                      c?.getContext('2d')?.clearRect(0, 0, c.width, c.height);
                      setSignatureImageData('');
                    }}
                    className="text-slate-500 hover:text-slate-800 underline"
                  >
                    Clear Canvas
                  </button>
                  <label className="text-[#5B1987] font-semibold cursor-pointer hover:underline">
                    Upload Signature Image
                    <input
                      type="file"
                      accept="image/png,image/jpeg"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleSignaturePadUpload(f);
                      }}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Full Legal Name (Electronic Signature Confirmation) *
                </label>
                <input
                  required
                  value={signatureName}
                  onChange={(e) => setSignatureName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              <label className="flex items-start gap-2.5 text-xs text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={acknowledged}
                  onChange={(e) => setAcknowledged(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-[#5B1987]"
                />
                <span>
                  I acknowledge that I have read all consultancy terms, fee recipients, refund disclosures, and independent school/consular authority clauses, and agree to execute this Agreement electronically.
                </span>
              </label>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setSigningAgreement(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={signingBusy}
                  className="px-5 py-2 rounded-lg bg-[#5B1987] text-white text-xs font-semibold disabled:opacity-60"
                >
                  {signingBusy ? 'Signing...' : 'Execute & Sign Agreement'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
