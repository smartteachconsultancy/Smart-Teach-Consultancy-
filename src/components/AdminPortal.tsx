import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BarChart3,
  Bell,
  Briefcase,
  Check,
  CheckCircle2,
  CreditCard,
  Download,
  Edit3,
  Eye,
  FileSignature,
  FileText,
  HardDrive,
  Layers,
  LogOut,
  Menu,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Trash2,
  UserPlus,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import type {
  ActivityLog,
  AdminNote,
  AdministratorAccount,
  AdminRoleType,
  AgreementRecord,
  ApplicantProfile,
  ApplicantStageProgress,
  ApplicationSubmission,
  DocumentRecord,
  DriveFileRecord,
  NotificationItem,
  Opportunity,
  PaymentCategory,
  PaymentRecord,
  PaymentStatus,
  RecruitmentStage,
  ReminderItem,
  SessionInfo,
  SystemSettings,
} from '../types.ts';
import { apiRequest, buildAuthenticatedFileUrl } from '../lib/api.ts';
import {
  getGoogleAccessToken,
  signInWithGoogleWorkspace,
  writeFirestoreDoc,
} from '../lib/firebase.ts';
import {
  buildAgreementPdf,
  downloadApplicantSummaryPdf,
  downloadCsv,
  downloadPaymentReportPdf,
} from '../lib/pdfGenerator.ts';
import { BrandLogo } from './BrandLogo.tsx';
import { GoogleSignInButton } from './GoogleSignInButton.tsx';
import { AdminAgreementModal } from './admin/AdminAgreementModal.tsx';
import { AdminApplicantDetailModal } from './admin/AdminApplicantDetailModal.tsx';

interface AdminPortalProps {
  session: SessionInfo;
  onLogout: () => void;
  onSettingsUpdated: () => void;
}

type AdminTab =
  | 'overview'
  | 'applicants'
  | 'opportunities'
  | 'stages'
  | 'documents'
  | 'payments'
  | 'agreements'
  | 'notifications'
  | 'drive'
  | 'reports'
  | 'settings';

interface AdminStatePayload {
  administrators: AdministratorAccount[];
  opportunities: Opportunity[];
  recruitmentStages: RecruitmentStage[];
  systemSettings: SystemSettings;
  applications: ApplicationSubmission[];
  applicants: ApplicantProfile[];
  applicantStageProgress: ApplicantStageProgress[];
  documents: DocumentRecord[];
  payments: PaymentRecord[];
  agreements: AgreementRecord[];
  notifications: NotificationItem[];
  activityLogs: ActivityLog[];
  adminNotes: AdminNote[];
  reminders: ReminderItem[];
  driveFiles: DriveFileRecord[];
}

export function AdminPortal({
  session,
  onLogout,
  onSettingsUpdated,
}: AdminPortalProps) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [state, setState] = useState<AdminStatePayload | null>(null);
  const [googleConnected, setGoogleConnected] = useState(Boolean(getGoogleAccessToken()));

  // Applicant search/filter & creation
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [posFilter, setPosFilter] = useState('ALL');
  const [createApplicantOpen, setCreateApplicantOpen] = useState(false);
  const [newAppForm, setNewAppForm] = useState({
    fullName: '',
    email: '',
    whatsappNumber: '',
    country: '',
    educationalQualification: '',
    subjectSpecialization: '',
    yearsExperience: '2',
    appliedPosition: 'Special Education Teacher',
    tempPassword: '',
    applicationId: '',
  });
  const [issuedCreds, setIssuedCreds] = useState<{
    applicantId: string;
    email: string;
    temporaryPassword: string;
  } | null>(null);
  const [applicantFormError, setApplicantFormError] = useState('');

  const [activeApplicant, setActiveApplicant] = useState<ApplicantProfile | null>(null);
  const [agreementModalTarget, setAgreementModalTarget] = useState<{
    applicant: ApplicantProfile;
    existing?: AgreementRecord;
  } | null>(null);

  // Document Review modal
  const [reviewDoc, setReviewDoc] = useState<DocumentRecord | null>(null);
  const [reviewFeedback, setReviewFeedback] = useState('');
  const [reviewError, setReviewError] = useState('');
  const [reviewBusy, setReviewBusy] = useState(false);

  // Opportunity modal/form
  const [oppFormOpen, setOppFormOpen] = useState(false);
  const [oppForm, setOppForm] = useState<Partial<Opportunity>>({
    title: '',
    subject: '',
    location: 'United States',
    description: '',
    eligibility: '',
    educationRequirements: '',
    experienceRequirements: '',
    availabilityStatus: 'OPEN',
    isActive: true,
  });

  // Payment creation modal
  const [payFormOpen, setPayFormOpen] = useState(false);
  const [payForm, setPayForm] = useState<{
    applicantId: string;
    paymentName: string;
    amount: string;
    currency: string;
    recipient: string;
    stageNumber: string;
    category: PaymentCategory;
    status: PaymentStatus;
    refundConditions: string;
    remarks: string;
  }>({
    applicantId: '',
    paymentName: 'SPANTRAN Evaluation Fee',
    amount: '410',
    currency: 'USD',
    recipient: 'SPANTRAN',
    stageNumber: '3',
    category: 'Third-party government fee',
    status: 'Awaiting Payment',
    refundConditions: 'Non-refundable once evaluation is initiated.',
    remarks: '',
  });

  // Stages editable copy
  const [editableStages, setEditableStages] = useState<RecruitmentStage[]>([]);
  const [stagesMsg, setStagesMsg] = useState('');

  // Drive messages
  const [driveStatusMsg, setDriveStatusMsg] = useState('');
  const [driveErrorMsg, setDriveErrorMsg] = useState('');

  // Settings form
  const [settingsForm, setSettingsForm] = useState<SystemSettings | null>(null);
  const [settingsMsg, setSettingsMsg] = useState('');
  const [newAdminPwd, setNewAdminPwd] = useState('');
  const [staffForm, setStaffForm] = useState({
    fullName: '',
    email: '',
    role: 'RECRUITMENT_ADMIN' as AdminRoleType,
  });

  const loadState = useCallback(async () => {
    try {
      const res = await apiRequest<AdminStatePayload>('/api/admin/state');
      setState(res);
      setEditableStages(
        [...res.recruitmentStages].sort((a, b) => a.stepNumber - b.stepNumber)
      );
      setSettingsForm(res.systemSettings);
      if (activeApplicant) {
        const refreshed = res.applicants.find(
          (a) => a.applicantId === activeApplicant.applicantId
        );
        if (refreshed) setActiveApplicant(refreshed);
      }
      // Best-effort Firestore cloud mirror when signed in with Google
      if (getGoogleAccessToken()) {
        writeFirestoreDoc('systemSettings', 'public', {
          ...res.systemSettings,
        }).catch(() => undefined);
      }
    } finally {
      setLoading(false);
    }
  }, [activeApplicant]);

  useEffect(() => {
    loadState();
  }, [loadState]);

  const handleConnectGoogleDrive = async () => {
    setDriveErrorMsg('');
    try {
      await signInWithGoogleWorkspace();
      setGoogleConnected(Boolean(getGoogleAccessToken()));
      const res = await apiRequest<{ rootFolderId: string }>('/api/drive/init-structure', {
        method: 'POST',
      });
      setDriveStatusMsg(
        `Google Drive connected and folder tree initialized (Root ID: ${res.rootFolderId}).`
      );
      await loadState();
    } catch (err) {
      setDriveErrorMsg(err instanceof Error ? err.message : 'Unable to connect Google Drive.');
    }
  };

  if (loading || !state) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <BrandLogo size="lg" animateOnMount className="mx-auto" />
          <p className="text-sm text-slate-600">Loading Smart Teach Consultancy Control Center...</p>
        </div>
      </div>
    );
  }

  const unreadAdminNotifs = state.notifications.filter(
    (n) => n.recipientRole === 'ADMIN' && !n.isRead
  ).length;
  const pendingDocs = state.documents.filter((d) => d.status === 'AWAITING ADMIN APPROVAL');
  const newApps = state.applications.filter((a) => a.status === 'NEW APPLICATION');
  const pendingPayments = state.payments.filter(
    (p) => p.status !== 'Verified' && p.status !== 'Paid' && p.status !== 'Cancelled' && p.status !== 'Refunded'
  );
  const completedApplicants = state.applicants.filter(
    (a) => a.accountStatus === 'COMPLETED' || a.overallProgress === 100
  );
  const onHoldApplicants = state.applicants.filter((a) =>
    state.applicantStageProgress.some(
      (p) => p.applicantId === a.applicantId && p.status === 'On Hold'
    )
  );
  const awaitingApprovalApplicants = state.applicants.filter((a) =>
    state.applicantStageProgress.some(
      (p) => p.applicantId === a.applicantId && p.status === 'Awaiting Admin Approval'
    )
  );

  const filteredApplicants = state.applicants.filter((a) => {
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      !q ||
      a.fullName.toLowerCase().includes(q) ||
      a.applicantId.toLowerCase().includes(q) ||
      a.email.toLowerCase().includes(q);
    const matchesStatus = statusFilter === 'ALL' || a.accountStatus === statusFilter;
    const matchesPos = posFilter === 'ALL' || a.appliedPosition === posFilter;
    return matchesSearch && matchesStatus && matchesPos;
  });

  const navItems: Array<{ id: AdminTab; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'overview', label: 'Overview', icon: <BarChart3 className="w-4 h-4" /> },
    {
      id: 'applicants',
      label: 'Applicants',
      icon: <Users className="w-4 h-4" />,
      badge: newApps.length > 0 ? newApps.length : undefined,
    },
    { id: 'opportunities', label: 'Opportunities', icon: <Briefcase className="w-4 h-4" /> },
    { id: 'stages', label: 'Recruitment Stages', icon: <Layers className="w-4 h-4" /> },
    {
      id: 'documents',
      label: 'Document Management',
      icon: <FileText className="w-4 h-4" />,
      badge: pendingDocs.length > 0 ? pendingDocs.length : undefined,
    },
    { id: 'payments', label: 'Payment Management', icon: <CreditCard className="w-4 h-4" /> },
    { id: 'agreements', label: 'Agreement Management', icon: <FileSignature className="w-4 h-4" /> },
    {
      id: 'notifications',
      label: 'Notifications',
      icon: <Bell className="w-4 h-4" />,
      badge: unreadAdminNotifs > 0 ? unreadAdminNotifs : undefined,
    },
    { id: 'drive', label: 'Google Drive', icon: <HardDrive className="w-4 h-4" /> },
    { id: 'reports', label: 'Reports', icon: <Download className="w-4 h-4" /> },
    { id: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4" /> },
  ];

  const handleDocumentReview = async (
    decision: 'APPROVED' | 'REJECTED – CORRECTION REQUIRED'
  ) => {
    if (!reviewDoc) return;
    setReviewError('');
    if (decision === 'REJECTED – CORRECTION REQUIRED' && !reviewFeedback.trim()) {
      setReviewError('Please enter a rejection explanation for the applicant.');
      return;
    }
    setReviewBusy(true);
    try {
      const res = await apiRequest<{ document: DocumentRecord }>(
        `/api/admin/documents/${reviewDoc.id}/review`,
        {
          method: 'POST',
          body: JSON.stringify({ decision, feedback: reviewFeedback }),
        }
      );
      if (getGoogleAccessToken()) {
        writeFirestoreDoc('documents', res.document.id, { ...res.document }).catch(() => undefined);
      }
      setReviewDoc(null);
      setReviewFeedback('');
      await loadState();
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'Unable to save review.');
    } finally {
      setReviewBusy(false);
    }
  };

  const handleSaveApplicantAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setApplicantFormError('');
    try {
      const res = await apiRequest<{
        applicant: ApplicantProfile;
        issuedCredentials: { applicantId: string; email: string; temporaryPassword: string };
      }>('/api/admin/applicants', {
        method: 'POST',
        body: JSON.stringify({
          ...newAppForm,
          yearsExperience: Number(newAppForm.yearsExperience || 0),
        }),
      });
      setIssuedCreds(res.issuedCredentials);
      writeFirestoreDoc('applicants', res.applicant.applicantId, {
        ...res.applicant,
      }).catch(() => undefined);
      await loadState();
    } catch (err) {
      setApplicantFormError(err instanceof Error ? err.message : 'Unable to create applicant.');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 bg-[#0B1B3F] text-white shrink-0 border-r border-slate-800">
        <div className="p-5 border-b border-white/10 flex items-center gap-3">
          <BrandLogo size="sm" />
          <div className="min-w-0">
            <p className="text-xs font-extrabold truncate">Admin Control</p>
            <p className="text-[11px] text-purple-200 truncate">{session.email}</p>
          </div>
        </div>
        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => (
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
          <span className="text-xs font-bold">Admin Control Panel</span>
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
        <div className="lg:hidden bg-[#0B1B3F] text-white px-4 pb-4 space-y-1">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                setMobileNavOpen(false);
              }}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium ${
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
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-red-200"
          >
            <LogOut className="w-4 h-4" />
            Logout
          </button>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
        {/* OVERVIEW */}
        {tab === 'overview' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-extrabold text-[#0B1B3F]">
                  Recruitment Operations Overview
                </h1>
                <p className="text-xs text-slate-500">
                  Live consultancy statistics across applications, stages, documents, and payments.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIssuedCreds(null);
                  setNewAppForm({
                    fullName: '',
                    email: '',
                    whatsappNumber: '',
                    country: '',
                    educationalQualification: '',
                    subjectSpecialization: '',
                    yearsExperience: '2',
                    appliedPosition: state.opportunities[0]?.title || 'Special Education Teacher',
                    tempPassword: '',
                    applicationId: '',
                  });
                  setCreateApplicantOpen(true);
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#5B1987] hover:bg-[#49126e] text-white text-xs font-semibold"
              >
                <UserPlus className="w-4 h-4" />
                Create Applicant Account
              </button>
            </div>

            {!googleConnected && (
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold text-amber-900">
                      Google Drive Integration Not Connected
                    </p>
                    <p className="text-amber-800">
                      Sign in with Google as Administrator to enable automatic folder creation and document archiving in Google Drive.
                    </p>
                  </div>
                </div>
                <div className="w-full sm:w-56 shrink-0">
                  <GoogleSignInButton
                    onClick={handleConnectGoogleDrive}
                    label="Connect Google Drive"
                  />
                </div>
              </div>
            )}

            {/* KPI Grid */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                ['Total Applicants', state.applicants.length, 'text-[#0B1B3F]'],
                ['New Applications', newApps.length, 'text-[#5B1987]'],
                ['Active Applicants', state.applicants.filter((a) => a.accountStatus === 'ACTIVE').length, 'text-emerald-700'],
                ['Awaiting Approval', awaitingApprovalApplicants.length, 'text-amber-700'],
                ['Documents to Review', pendingDocs.length, 'text-red-700'],
                ['Applicants On Hold', onHoldApplicants.length, 'text-slate-700'],
                ['Completed Journeys', completedApplicants.length, 'text-emerald-700'],
                ['Pending Payments', pendingPayments.length, 'text-amber-700'],
              ].map(([label, val, color]) => (
                <div key={String(label)} className="bg-white border border-slate-200 rounded-xl p-4">
                  <p className="text-xs text-slate-500">{label}</p>
                  <p className={`text-2xl font-extrabold tabular-nums mt-1 ${color}`}>{val}</p>
                </div>
              ))}
            </div>

            {/* Stage Distribution & Recent Activity */}
            <div className="grid lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6">
                <h2 className="text-base font-bold text-[#0B1B3F] mb-4">
                  Applicants by Recruitment Stage
                </h2>
                <div className="space-y-2.5 text-xs">
                  {state.recruitmentStages.map((st) => {
                    const count = state.applicants.filter(
                      (a) => a.currentStageNumber === st.stepNumber
                    ).length;
                    const max = Math.max(1, state.applicants.length);
                    const pct = Math.round((count / max) * 100);
                    return (
                      <div key={st.id} className="space-y-1">
                        <div className="flex justify-between">
                          <span className="font-medium text-slate-700">
                            <span className="font-mono-tabular text-[#5B1987] mr-1.5">
                              {String(st.stepNumber).padStart(2, '0')}
                            </span>
                            {st.title}
                          </span>
                          <span className="font-bold tabular-nums text-[#0B1B3F]">{count}</span>
                        </div>
                        <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#0B1B3F] rounded-full"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6">
                <h2 className="text-base font-bold text-[#0B1B3F] mb-4">Recent Activities</h2>
                {state.activityLogs.length === 0 ? (
                  <p className="text-xs text-slate-500">No activity recorded yet.</p>
                ) : (
                  <div className="space-y-3 text-xs max-h-[420px] overflow-y-auto pr-1">
                    {state.activityLogs.slice(0, 15).map((log) => (
                      <div key={log.id} className="border-b border-slate-100 pb-2.5">
                        <div className="flex justify-between text-[11px] text-slate-400">
                          <span className="font-mono-tabular font-semibold text-[#5B1987]">
                            {log.applicantId}
                          </span>
                          <span className="tabular-nums">
                            {new Date(log.timestamp).toLocaleString()}
                          </span>
                        </div>
                        <p className="font-medium text-slate-800 mt-0.5">{log.description}</p>
                        <p className="text-[11px] text-slate-500">By {log.responsibleUser}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* APPLICANTS */}
        {tab === 'applicants' && (
          <div className="space-y-6">
            {/* Incoming Public Applications Queue */}
            {newApps.length > 0 && (
              <div className="bg-purple-50/70 border border-purple-200 rounded-2xl p-5 space-y-3">
                <h2 className="text-sm font-bold text-[#5B1987]">
                  Incoming Public Applications ({newApps.length}) — Pending Account Activation
                </h2>
                <div className="grid md:grid-cols-2 gap-3">
                  {newApps.map((app) => (
                    <div
                      key={app.id}
                      className="bg-white border border-purple-200 rounded-xl p-4 flex flex-col justify-between gap-3 text-xs"
                    >
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-mono-tabular font-bold text-[#0B1B3F]">
                            {app.applicantId}
                          </span>
                          <span className="font-semibold text-[#5B1987]">{app.status}</span>
                        </div>
                        <p className="font-bold text-sm text-[#0B1B3F]">{app.fullName}</p>
                        <p className="text-slate-600">
                          {app.positionApplyingFor} · {app.email} · {app.whatsappNumber}
                        </p>
                        <p className="text-slate-500 mt-1">
                          {app.educationalQualification} · {app.yearsExperience} yrs exp ·{' '}
                          {app.country}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setIssuedCreds(null);
                          setNewAppForm({
                            fullName: app.fullName,
                            email: app.email,
                            whatsappNumber: app.whatsappNumber,
                            country: app.country,
                            educationalQualification: app.educationalQualification,
                            subjectSpecialization: app.subjectSpecialization,
                            yearsExperience: String(app.yearsExperience),
                            appliedPosition: app.positionApplyingFor,
                            tempPassword: '',
                            applicationId: app.id,
                          });
                          setCreateApplicantOpen(true);
                        }}
                        className="w-full py-2 rounded-lg bg-[#0B1B3F] hover:bg-[#5B1987] text-white font-semibold"
                      >
                        Review & Create Login Account
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Applicant Directory */}
            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-[#0B1B3F]">Applicant Directory</h2>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      downloadCsv(
                        `SmartTeach_Applicants_${new Date().toISOString().slice(0, 10)}.csv`,
                        [
                          'Applicant ID',
                          'Full Name',
                          'Email',
                          'WhatsApp',
                          'Country',
                          'Applied Position',
                          'Current Stage',
                          'Progress %',
                          'Status',
                        ],
                        filteredApplicants.map((a) => [
                          a.applicantId,
                          a.fullName,
                          a.email,
                          a.whatsappNumber,
                          a.country,
                          a.appliedPosition,
                          a.currentStageNumber,
                          a.overallProgress,
                          a.accountStatus,
                        ])
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold hover:bg-slate-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIssuedCreds(null);
                      setCreateApplicantOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1B3F] text-white text-xs font-semibold hover:bg-[#5B1987]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    New Applicant
                  </button>
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-3 text-xs">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search by Name, Applicant ID, or Email..."
                    className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-slate-300 bg-white"
                >
                  <option value="ALL">All Account Statuses</option>
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="SUSPENDED">SUSPENDED</option>
                  <option value="COMPLETED">COMPLETED</option>
                  <option value="ARCHIVED">ARCHIVED</option>
                </select>
                <select
                  value={posFilter}
                  onChange={(e) => setPosFilter(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-slate-300 bg-white"
                >
                  <option value="ALL">All Applied Positions</option>
                  {Array.from(new Set(state.applicants.map((a) => a.appliedPosition))).map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              {filteredApplicants.length === 0 ? (
                <div className="p-8 bg-slate-50 rounded-xl border border-slate-200 text-center text-xs text-slate-500">
                  No applicants match your current filter. Create an applicant account or wait for public submissions.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 text-slate-500">
                      <tr>
                        <th className="py-2.5 pr-3 font-semibold">Applicant ID</th>
                        <th className="py-2.5 pr-3 font-semibold">Name</th>
                        <th className="py-2.5 pr-3 font-semibold">Position</th>
                        <th className="py-2.5 pr-3 font-semibold">Current Stage</th>
                        <th className="py-2.5 pr-3 font-semibold">Progress</th>
                        <th className="py-2.5 pr-3 font-semibold">Status</th>
                        <th className="py-2.5 font-semibold text-right">Manage</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredApplicants.map((a) => (
                        <tr key={a.applicantId} className="hover:bg-slate-50">
                          <td className="py-3 pr-3 font-mono-tabular font-bold text-[#0B1B3F]">
                            {a.applicantId}
                          </td>
                          <td className="py-3 pr-3">
                            <p className="font-semibold text-slate-900">{a.fullName}</p>
                            <p className="text-[11px] text-slate-500">{a.email}</p>
                          </td>
                          <td className="py-3 pr-3 text-slate-700">{a.appliedPosition}</td>
                          <td className="py-3 pr-3 font-mono-tabular">
                            Step {String(a.currentStageNumber).padStart(2, '0')}
                          </td>
                          <td className="py-3 pr-3 tabular-nums font-semibold text-[#5B1987]">
                            {a.overallProgress}%
                          </td>
                          <td className="py-3 pr-3 font-semibold">{a.accountStatus}</td>
                          <td className="py-3 text-right">
                            <button
                              type="button"
                              onClick={() => setActiveApplicant(a)}
                              className="px-3 py-1.5 rounded-lg bg-[#0B1B3F] text-white font-semibold hover:bg-[#5B1987]"
                            >
                              Open Profile
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* OPPORTUNITIES */}
        {tab === 'opportunities' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-[#0B1B3F]">Teaching Opportunities</h2>
                <p className="text-xs text-slate-500">
                  Add, edit, activate/deactivate, or delete public teaching vacancies.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setOppForm({
                    title: '',
                    subject: '',
                    location: 'United States (40+ Participating States)',
                    description: '',
                    eligibility: '',
                    educationRequirements: '',
                    experienceRequirements: '',
                    availabilityStatus: 'OPEN',
                    isActive: true,
                  });
                  setOppFormOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#5B1987] text-white text-xs font-semibold"
              >
                <Plus className="w-4 h-4" />
                Add Vacancy
              </button>
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              {state.opportunities.map((opp) => (
                <div
                  key={opp.id}
                  className="p-5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-semibold text-[#5B1987]">{opp.subject}</p>
                      <h3 className="text-base font-bold text-[#0B1B3F]">{opp.title}</h3>
                      <p className="text-slate-500">{opp.location}</p>
                    </div>
                    <span
                      className={`font-bold ${
                        opp.isActive ? 'text-emerald-700' : 'text-slate-400'
                      }`}
                    >
                      {opp.isActive ? 'ACTIVE' : 'INACTIVE'}
                    </span>
                  </div>
                  <p className="text-slate-600">{opp.description}</p>
                  <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={() => {
                        setOppForm(opp);
                        setOppFormOpen(true);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-slate-300 bg-white font-semibold"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest('/api/admin/opportunities', {
                          method: 'POST',
                          body: JSON.stringify({ ...opp, isActive: !opp.isActive }),
                        });
                        await loadState();
                        onSettingsUpdated();
                      }}
                      className="px-3 py-1.5 rounded border border-slate-300 bg-white font-semibold"
                    >
                      {opp.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/api/admin/opportunities/${opp.id}`, {
                          method: 'DELETE',
                        });
                        await loadState();
                        onSettingsUpdated();
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-red-200 text-red-700 bg-white font-semibold"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* RECRUITMENT STAGES EDITOR */}
        {tab === 'stages' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-[#0B1B3F]">
                  Recruitment Stages Configuration
                </h2>
                <p className="text-xs text-slate-500">
                  Add, edit, reorder, or customize fees, instructions, upload requirements, and WhatsApp labels.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setEditableStages([
                      ...editableStages,
                      {
                        id: `stage-${Date.now()}`,
                        stepNumber: editableStages.length + 1,
                        title: 'NEW CUSTOM STAGE',
                        shortCode: 'CUSTOM',
                        description: 'Custom recruitment milestone.',
                        instructions: 'Follow administrator instructions.',
                        stageType: 'ADMIN_MANAGED',
                        requiresUpload: false,
                        paymentRequired: false,
                        driveSubfolderKey: '08_OTHER_DOCUMENTS',
                        isActive: true,
                      },
                    ])
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Stage
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const normalized = editableStages.map((s, i) => ({
                      ...s,
                      stepNumber: i + 1,
                    }));
                    await apiRequest('/api/admin/stages', {
                      method: 'POST',
                      body: JSON.stringify({ stages: normalized }),
                    });
                    setStagesMsg('All recruitment stage updates saved permanently.');
                    await loadState();
                    onSettingsUpdated();
                  }}
                  className="px-5 py-2 rounded-lg bg-[#5B1987] text-white text-xs font-semibold hover:bg-[#49126e]"
                >
                  Save Stage Configuration
                </button>
              </div>
            </div>

            {stagesMsg && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-semibold">
                {stagesMsg}
              </div>
            )}

            <div className="space-y-3">
              {editableStages.map((st, idx) => (
                <div
                  key={st.id}
                  className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono-tabular font-bold text-[#5B1987]">
                      STEP {String(idx + 1).padStart(2, '0')}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => {
                          const arr = [...editableStages];
                          [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]];
                          setEditableStages(arr);
                        }}
                        className="p-1.5 rounded border border-slate-300 bg-white disabled:opacity-40"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === editableStages.length - 1}
                        onClick={() => {
                          const arr = [...editableStages];
                          [arr[idx + 1], arr[idx]] = [arr[idx], arr[idx + 1]];
                          setEditableStages(arr);
                        }}
                        className="p-1.5 rounded border border-slate-300 bg-white disabled:opacity-40"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setEditableStages(editableStages.filter((item) => item.id !== st.id))
                        }
                        className="p-1.5 rounded border border-red-200 text-red-600 bg-white"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-3 gap-3">
                    <input
                      value={st.title}
                      onChange={(e) => {
                        const arr = [...editableStages];
                        arr[idx] = { ...st, title: e.target.value };
                        setEditableStages(arr);
                      }}
                      placeholder="Stage Title"
                      className="px-3 py-1.5 rounded border border-slate-300 bg-white font-semibold"
                    />
                    <input
                      value={st.whatsappActionLabel || ''}
                      onChange={(e) => {
                        const arr = [...editableStages];
                        arr[idx] = { ...st, whatsappActionLabel: e.target.value };
                        setEditableStages(arr);
                      }}
                      placeholder="WhatsApp Button Label"
                      className="px-3 py-1.5 rounded border border-slate-300 bg-white"
                    />
                    <input
                      value={st.indicativeFeeAmount || ''}
                      onChange={(e) => {
                        const arr = [...editableStages];
                        arr[idx] = {
                          ...st,
                          indicativeFeeAmount: e.target.value,
                          paymentRequired: Boolean(e.target.value),
                        };
                        setEditableStages(arr);
                      }}
                      placeholder="Indicative Fee (optional)"
                      className="px-3 py-1.5 rounded border border-slate-300 bg-white"
                    />
                  </div>
                  <div className="grid sm:grid-cols-2 gap-3">
                    <textarea
                      rows={2}
                      value={st.description}
                      onChange={(e) => {
                        const arr = [...editableStages];
                        arr[idx] = { ...st, description: e.target.value };
                        setEditableStages(arr);
                      }}
                      placeholder="Stage Description"
                      className="px-3 py-1.5 rounded border border-slate-300 bg-white"
                    />
                    <textarea
                      rows={2}
                      value={st.instructions}
                      onChange={(e) => {
                        const arr = [...editableStages];
                        arr[idx] = { ...st, instructions: e.target.value };
                        setEditableStages(arr);
                      }}
                      placeholder="Detailed Instructions"
                      className="px-3 py-1.5 rounded border border-slate-300 bg-white"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-4">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={st.requiresUpload}
                        onChange={(e) => {
                          const arr = [...editableStages];
                          arr[idx] = { ...st, requiresUpload: e.target.checked };
                          setEditableStages(arr);
                        }}
                      />
                      Requires Document Upload
                    </label>
                    <input
                      value={st.indicativeFeeCurrency || ''}
                      onChange={(e) => {
                        const arr = [...editableStages];
                        arr[idx] = { ...st, indicativeFeeCurrency: e.target.value };
                        setEditableStages(arr);
                      }}
                      placeholder="Currency (e.g., USD)"
                      className="px-2.5 py-1 rounded border border-slate-300 bg-white w-36"
                    />
                    <input
                      value={st.estimatedWaitingPeriod || ''}
                      onChange={(e) => {
                        const arr = [...editableStages];
                        arr[idx] = { ...st, estimatedWaitingPeriod: e.target.value };
                        setEditableStages(arr);
                      }}
                      placeholder="Waiting Period (e.g., 6-10 months)"
                      className="px-2.5 py-1 rounded border border-slate-300 bg-white w-48"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* DOCUMENT MANAGEMENT */}
        {tab === 'documents' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
            <div>
              <h2 className="text-lg font-bold text-[#0B1B3F]">Document Review Center</h2>
              <p className="text-xs text-slate-500">
                Preview, download, approve (unlocking next stage), reject with explanation, or archive to Google Drive.
              </p>
            </div>

            {state.documents.length === 0 ? (
              <div className="p-8 bg-slate-50 rounded-xl border border-slate-200 text-center text-xs text-slate-500">
                No documents uploaded by applicants yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2.5 pr-3 font-semibold">Applicant Name</th>
                      <th className="py-2.5 pr-3 font-semibold">Applicant ID</th>
                      <th className="py-2.5 pr-3 font-semibold">Document Type</th>
                      <th className="py-2.5 pr-3 font-semibold">Upload Date</th>
                      <th className="py-2.5 pr-3 font-semibold">Current Status</th>
                      <th className="py-2.5 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {state.documents.map((docItem) => (
                      <tr key={docItem.id}>
                        <td className="py-3 pr-3 font-semibold text-slate-900">
                          {docItem.applicantName}
                        </td>
                        <td className="py-3 pr-3 font-mono-tabular font-semibold text-[#0B1B3F]">
                          {docItem.applicantId}
                        </td>
                        <td className="py-3 pr-3">{docItem.documentType}</td>
                        <td className="py-3 pr-3 tabular-nums text-slate-500">
                          {new Date(docItem.uploadedAt).toLocaleDateString()}
                        </td>
                        <td className="py-3 pr-3 font-semibold">
                          <span
                            className={
                              docItem.status === 'APPROVED'
                                ? 'text-emerald-700'
                                : docItem.status === 'REJECTED – CORRECTION REQUIRED'
                                ? 'text-red-700'
                                : 'text-amber-700'
                            }
                          >
                            {docItem.status}
                          </span>
                        </td>
                        <td className="py-3 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setReviewDoc(docItem);
                              setReviewFeedback(docItem.adminFeedback || '');
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0B1B3F] text-white font-semibold hover:bg-[#5B1987]"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Review
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* PAYMENT MANAGEMENT */}
        {tab === 'payments' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-[#0B1B3F]">
                  Manual Payment Tracking & Verification
                </h2>
                <p className="text-xs text-slate-500">
                  Track external consultancy, sponsor, evaluation, and third-party government fees. No payment gateway is active.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => downloadPaymentReportPdf(state.payments, state.systemSettings)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold"
                >
                  <Download className="w-3.5 h-3.5" />
                  Payment PDF Report
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPayForm((p) => ({
                      ...p,
                      applicantId: state.applicants[0]?.applicantId || '',
                    }));
                    setPayFormOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#5B1987] text-white text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Record Payment
                </button>
              </div>
            </div>

            {state.payments.length === 0 ? (
              <div className="p-8 bg-slate-50 rounded-xl border border-slate-200 text-center text-xs text-slate-500">
                No payment tracking records yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2.5 pr-3 font-semibold">Applicant</th>
                      <th className="py-2.5 pr-3 font-semibold">Payment</th>
                      <th className="py-2.5 pr-3 font-semibold">Amount</th>
                      <th className="py-2.5 pr-3 font-semibold">Recipient & Category</th>
                      <th className="py-2.5 pr-3 font-semibold">Status</th>
                      <th className="py-2.5 font-semibold text-right">Verify</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {state.payments.map((p) => (
                      <tr key={p.id}>
                        <td className="py-3 pr-3">
                          <span className="font-mono-tabular font-bold text-[#0B1B3F]">
                            {p.applicantId}
                          </span>
                          <p className="text-[11px] text-slate-500">{p.applicantName}</p>
                        </td>
                        <td className="py-3 pr-3 font-semibold">{p.paymentName}</td>
                        <td className="py-3 pr-3 tabular-nums font-bold text-[#5B1987]">
                          {p.currency} {p.amount.toLocaleString()}
                        </td>
                        <td className="py-3 pr-3">
                          <p>{p.recipient}</p>
                          <p className="text-[11px] text-slate-500">{p.category}</p>
                        </td>
                        <td className="py-3 pr-3 font-bold">{p.status}</td>
                        <td className="py-3 text-right">
                          {p.status !== 'Verified' ? (
                            <button
                              type="button"
                              onClick={async () => {
                                await apiRequest('/api/admin/payments', {
                                  method: 'POST',
                                  body: JSON.stringify({
                                    ...p,
                                    status: 'Verified',
                                    paymentDate: new Date().toISOString().slice(0, 10),
                                  }),
                                });
                                await loadState();
                              }}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-700"
                            >
                              Verify Payment
                            </button>
                          ) : (
                            <span className="text-emerald-700 font-semibold">Verified</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* AGREEMENT MANAGEMENT */}
        {tab === 'agreements' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-[#0B1B3F]">Agreement Management</h2>
                <p className="text-xs text-slate-500">
                  Generate individualized applicant agreements with fee disclosures, collect e-signatures, download PDFs, and store in Google Drive.
                </p>
              </div>
              {state.applicants.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setAgreementModalTarget({ applicant: state.applicants[0] })
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#5B1987] text-white text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Generate New Agreement
                </button>
              )}
            </div>

            {state.agreements.length === 0 ? (
              <div className="p-8 bg-slate-50 rounded-xl border border-slate-200 text-center text-xs text-slate-500">
                No agreements generated yet. Open an applicant profile or click Generate New Agreement above.
              </div>
            ) : (
              <div className="space-y-3">
                {state.agreements.map((agr) => {
                  const applicantObj = state.applicants.find(
                    (a) => a.applicantId === agr.applicantId
                  );
                  return (
                    <div
                      key={agr.id}
                      className="p-4 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <p className="font-mono-tabular font-bold text-[#0B1B3F]">
                          {agr.referenceNumber} — {agr.applicantName} ({agr.applicantId})
                        </p>
                        <p className="text-slate-500">
                          Status: <strong className="text-[#5B1987]">{agr.status}</strong> · Date:{' '}
                          {agr.agreementDate}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const { pdf, fileName } = buildAgreementPdf(agr, state.systemSettings);
                            pdf.save(fileName);
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-slate-300 font-semibold"
                        >
                          <Download className="w-3.5 h-3.5" />
                          DOWNLOAD AGREEMENT
                        </button>
                        {applicantObj && (
                          <button
                            type="button"
                            onClick={() =>
                              setAgreementModalTarget({ applicant: applicantObj, existing: agr })
                            }
                            className="px-3 py-1.5 rounded bg-[#0B1B3F] text-white font-semibold"
                          >
                            Edit / Drive Sync
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* NOTIFICATIONS */}
        {tab === 'notifications' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#0B1B3F]">Administrator Notifications</h2>
              <button
                type="button"
                onClick={async () => {
                  await apiRequest('/api/admin/notifications/read', {
                    method: 'POST',
                    body: JSON.stringify({}),
                  });
                  await loadState();
                }}
                className="text-xs font-semibold text-[#5B1987] hover:underline"
              >
                Mark all read
              </button>
            </div>
            <div className="divide-y divide-slate-100 text-xs">
              {state.notifications
                .filter((n) => n.recipientRole === 'ADMIN')
                .map((n) => (
                  <div key={n.id} className="py-3 flex justify-between gap-4">
                    <div>
                      <p className="font-bold text-[#0B1B3F]">{n.title}</p>
                      <p className="text-slate-600 mt-0.5">{n.message}</p>
                    </div>
                    <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                      {new Date(n.createdAt).toLocaleString()}
                    </span>
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* GOOGLE DRIVE */}
        {tab === 'drive' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-[#0B1B3F]">
                  Google Drive Storage & Synchronization
                </h2>
                <p className="text-slate-500">
                  Root Folder: <strong>SMART TEACH CONSULTANCY</strong> (01_APPLICANTS, 02_AGREEMENTS, 03_PAYMENT_RECORDS, 04_ADMINISTRATION, 05_ARCHIVED_APPLICANTS).
                </p>
              </div>
              {googleConnected ? (
                <button
                  type="button"
                  onClick={async () => {
                    setDriveErrorMsg('');
                    try {
                      const res = await apiRequest<{ rootFolderId: string }>(
                        '/api/drive/init-structure',
                        { method: 'POST' }
                      );
                      setDriveStatusMsg(`Root structure verified (ID: ${res.rootFolderId}).`);
                      await loadState();
                    } catch (err) {
                      setDriveErrorMsg(err instanceof Error ? err.message : 'Drive error.');
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white font-semibold"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Verify / Sync Root Folders
                </button>
              ) : (
                <div className="w-60">
                  <GoogleSignInButton
                    onClick={handleConnectGoogleDrive}
                    label="Connect Google Drive"
                  />
                </div>
              )}
            </div>

            {!googleConnected && (
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900">
                <strong>Integration Warning:</strong> Google Drive OAuth access token is not currently active in this session. Connect via Google Sign-In above before creating Drive folders or uploading files. Failed uploads are logged below for safe retry.
              </div>
            )}

            {driveStatusMsg && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold">
                {driveStatusMsg}
              </div>
            )}
            {driveErrorMsg && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 font-semibold">
                {driveErrorMsg}
              </div>
            )}

            <div>
              <h3 className="font-bold text-[#0B1B3F] mb-2">
                Drive Upload & Sync Audit Log ({state.driveFiles.length})
              </h3>
              {state.driveFiles.length === 0 ? (
                <p className="text-slate-500">No files synced to Google Drive yet.</p>
              ) : (
                <div className="space-y-2">
                  {state.driveFiles.map((df) => (
                    <div
                      key={df.id}
                      className="p-3 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div>
                        <p className="font-semibold text-slate-900">
                          {df.fileName} ({df.applicantId} / {df.subfolderName})
                        </p>
                        {df.errorMessage && (
                          <p className="text-red-600 mt-0.5">{df.errorMessage}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-bold ${
                            df.status === 'SYNCED' ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {df.status}
                        </span>
                        {df.status === 'FAILED' && df.documentId && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await apiRequest('/api/drive/upload', {
                                  method: 'POST',
                                  body: JSON.stringify({
                                    applicantId: df.applicantId,
                                    documentId: df.documentId,
                                    subfolderKey: df.subfolderName,
                                  }),
                                });
                                await loadState();
                              } catch (err) {
                                setDriveErrorMsg(
                                  err instanceof Error ? err.message : 'Retry failed.'
                                );
                              }
                            }}
                            className="px-2.5 py-1 rounded bg-[#0B1B3F] text-white font-semibold"
                          >
                            Retry Upload
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* REPORTS */}
        {tab === 'reports' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5 text-xs">
            <h2 className="text-lg font-bold text-[#0B1B3F]">Reports & Exports</h2>
            <div className="grid sm:grid-cols-3 gap-4">
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
                <h3 className="font-bold text-sm text-[#0B1B3F]">Applicant Directory CSV</h3>
                <p className="text-slate-600">
                  Export all {state.applicants.length} applicants with stage progress, positions, and statuses.
                </p>
                <button
                  type="button"
                  onClick={() =>
                    downloadCsv(
                      'SmartTeach_Applicants_Report.csv',
                      ['Applicant ID', 'Name', 'Email', 'Position', 'Stage', 'Progress %', 'Status'],
                      state.applicants.map((a) => [
                        a.applicantId,
                        a.fullName,
                        a.email,
                        a.appliedPosition,
                        a.currentStageNumber,
                        a.overallProgress,
                        a.accountStatus,
                      ])
                    )
                  }
                  className="px-4 py-2 rounded-lg bg-[#0B1B3F] text-white font-semibold"
                >
                  Download CSV
                </button>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
                <h3 className="font-bold text-sm text-[#0B1B3F]">Payment Tracking PDF</h3>
                <p className="text-slate-600">
                  Export all {state.payments.length} consultancy, sponsor, and government fee records.
                </p>
                <button
                  type="button"
                  onClick={() => downloadPaymentReportPdf(state.payments, state.systemSettings)}
                  className="px-4 py-2 rounded-lg bg-[#5B1987] text-white font-semibold"
                >
                  Download Payment PDF
                </button>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
                <h3 className="font-bold text-sm text-[#0B1B3F]">Individual Applicant PDFs</h3>
                <p className="text-slate-600">
                  Generate summary PDF reports with complete activity history per applicant.
                </p>
                {state.applicants[0] && (
                  <button
                    type="button"
                    onClick={() =>
                      downloadApplicantSummaryPdf(
                        state.applicants[0],
                        state.payments.filter(
                          (p) => p.applicantId === state.applicants[0].applicantId
                        ),
                        state.activityLogs.filter(
                          (l) => l.applicantId === state.applicants[0].applicantId
                        ),
                        state.systemSettings
                      )
                    }
                    className="px-4 py-2 rounded-lg border border-slate-300 bg-white font-semibold"
                  >
                    Export Latest Applicant PDF
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* SETTINGS */}
        {tab === 'settings' && settingsForm && (
          <div className="grid lg:grid-cols-12 gap-6 text-xs">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await apiRequest('/api/admin/settings', {
                  method: 'POST',
                  body: JSON.stringify(settingsForm),
                });
                setSettingsMsg('System settings saved.');
                await loadState();
                onSettingsUpdated();
              }}
              className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
            >
              <h2 className="text-lg font-bold text-[#0B1B3F]">Company & Portal Settings</h2>
              {settingsMsg && <p className="text-emerald-700 font-semibold">{settingsMsg}</p>}
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Company Name</label>
                  <input
                    value={settingsForm.companyName}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, companyName: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Applicant ID Prefix</label>
                  <input
                    value={settingsForm.applicantIdPrefix}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, applicantIdPrefix: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">WhatsApp Number</label>
                  <input
                    value={settingsForm.whatsappNumber}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, whatsappNumber: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Official Email</label>
                  <input
                    value={settingsForm.email}
                    onChange={(e) => setSettingsForm({ ...settingsForm, email: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Company Tagline</label>
                <input
                  value={settingsForm.tagline}
                  onChange={(e) => setSettingsForm({ ...settingsForm, tagline: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Agreement Legal Details</label>
                <textarea
                  rows={2}
                  value={settingsForm.agreementCompanyLegalDetails}
                  onChange={(e) =>
                    setSettingsForm({
                      ...settingsForm,
                      agreementCompanyLegalDetails: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-lg bg-[#0B1B3F] text-white font-semibold"
              >
                Save Company Settings
              </button>
            </form>

            <div className="lg:col-span-5 space-y-5">
              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
                <h3 className="text-base font-bold text-[#0B1B3F]">
                  Change Administrator Password
                </h3>
                <input
                  type="password"
                  value={newAdminPwd}
                  onChange={(e) => setNewAdminPwd(e.target.value)}
                  placeholder="New Admin Password (min 8 chars)"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
                <button
                  type="button"
                  onClick={async () => {
                    await apiRequest('/api/auth/change-password', {
                      method: 'POST',
                      body: JSON.stringify({ newPassword: newAdminPwd }),
                    });
                    setNewAdminPwd('');
                    setSettingsMsg('Administrator password updated.');
                  }}
                  className="px-4 py-2 rounded-lg bg-[#5B1987] text-white font-semibold"
                >
                  Update Password
                </button>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
                <h3 className="text-base font-bold text-[#0B1B3F]">
                  Administrator Staff & Roles
                </h3>
                <div className="space-y-2">
                  {state.administrators.map((adm) => (
                    <div
                      key={adm.uid}
                      className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex justify-between"
                    >
                      <div>
                        <p className="font-semibold">{adm.fullName}</p>
                        <p className="text-slate-500">{adm.email}</p>
                      </div>
                      <span className="font-bold text-[#5B1987]">{adm.role}</span>
                    </div>
                  ))}
                </div>
                <div className="pt-2 border-t border-slate-200 space-y-2">
                  <input
                    value={staffForm.fullName}
                    onChange={(e) => setStaffForm({ ...staffForm, fullName: e.target.value })}
                    placeholder="Staff Full Name"
                    className="w-full px-3 py-1.5 rounded border border-slate-300"
                  />
                  <input
                    value={staffForm.email}
                    onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })}
                    placeholder="Google Email Address"
                    className="w-full px-3 py-1.5 rounded border border-slate-300"
                  />
                  <select
                    value={staffForm.role}
                    onChange={(e) =>
                      setStaffForm({ ...staffForm, role: e.target.value as AdminRoleType })
                    }
                    className="w-full px-3 py-1.5 rounded border border-slate-300"
                  >
                    <option value="RECRUITMENT_ADMIN">RECRUITMENT_ADMIN</option>
                    <option value="DOCUMENT_REVIEWER">DOCUMENT_REVIEWER</option>
                    <option value="FINANCE_ADMIN">FINANCE_ADMIN</option>
                    <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                  </select>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest('/api/admin/administrators', {
                        method: 'POST',
                        body: JSON.stringify({
                          ...staffForm,
                          adminCode: `ADM_${Date.now()}`,
                          permissions: [staffForm.role],
                          active: true,
                          mustChangePassword: false,
                        }),
                      });
                      setStaffForm({ fullName: '', email: '', role: 'RECRUITMENT_ADMIN' });
                      await loadState();
                    }}
                    className="px-4 py-2 rounded-lg bg-[#0B1B3F] text-white font-semibold"
                  >
                    Add Staff Administrator
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* CREATE APPLICANT ACCOUNT MODAL */}
      {createApplicantOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full my-8 overflow-hidden shadow-2xl">
            <div className="bg-[#0B1B3F] text-white px-6 py-4 flex items-center justify-between">
              <h3 className="text-base font-bold">Create Applicant Account & Credentials</h3>
              <button
                type="button"
                onClick={() => setCreateApplicantOpen(false)}
                className="p-1.5 rounded hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {issuedCreds ? (
              <div className="p-6 space-y-4 text-xs">
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 space-y-1.5">
                  <p className="font-bold text-sm flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    Applicant Portal Account Created
                  </p>
                  <p>
                    Applicant ID:{' '}
                    <strong className="font-mono-tabular">{issuedCreds.applicantId}</strong>
                  </p>
                  <p>
                    Registered Email: <strong>{issuedCreds.email}</strong>
                  </p>
                  <p>
                    Temporary Password:{' '}
                    <strong className="font-mono-tabular">{issuedCreds.temporaryPassword}</strong>
                  </p>
                </div>
                <p className="text-slate-600">
                  Share these credentials with the applicant. They will be required to change their temporary password upon first login.
                </p>
                <button
                  type="button"
                  onClick={() => setCreateApplicantOpen(false)}
                  className="w-full py-2.5 rounded-lg bg-[#0B1B3F] text-white font-semibold"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleSaveApplicantAccount} className="p-6 space-y-3 text-xs">
                {applicantFormError && (
                  <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 font-medium">
                    {applicantFormError}
                  </div>
                )}
                <div className="grid sm:grid-cols-2 gap-3">
                  <input
                    required
                    value={newAppForm.fullName}
                    onChange={(e) => setNewAppForm({ ...newAppForm, fullName: e.target.value })}
                    placeholder="Full Name *"
                    className="px-3 py-2 rounded-lg border border-slate-300"
                  />
                  <input
                    required
                    type="email"
                    value={newAppForm.email}
                    onChange={(e) => setNewAppForm({ ...newAppForm, email: e.target.value })}
                    placeholder="Email Address *"
                    className="px-3 py-2 rounded-lg border border-slate-300"
                  />
                  <input
                    value={newAppForm.whatsappNumber}
                    onChange={(e) =>
                      setNewAppForm({ ...newAppForm, whatsappNumber: e.target.value })
                    }
                    placeholder="WhatsApp Number"
                    className="px-3 py-2 rounded-lg border border-slate-300"
                  />
                  <input
                    value={newAppForm.country}
                    onChange={(e) => setNewAppForm({ ...newAppForm, country: e.target.value })}
                    placeholder="Country"
                    className="px-3 py-2 rounded-lg border border-slate-300"
                  />
                  <input
                    value={newAppForm.educationalQualification}
                    onChange={(e) =>
                      setNewAppForm({
                        ...newAppForm,
                        educationalQualification: e.target.value,
                      })
                    }
                    placeholder="Educational Qualification"
                    className="px-3 py-2 rounded-lg border border-slate-300"
                  />
                  <input
                    value={newAppForm.appliedPosition}
                    onChange={(e) =>
                      setNewAppForm({ ...newAppForm, appliedPosition: e.target.value })
                    }
                    placeholder="Applied Position *"
                    className="px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
                <input
                  value={newAppForm.tempPassword}
                  onChange={(e) => setNewAppForm({ ...newAppForm, tempPassword: e.target.value })}
                  placeholder="Optional Custom Temporary Password (auto-generated if blank)"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setCreateApplicantOpen(false)}
                    className="px-4 py-2 rounded-lg border border-slate-300 font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-lg bg-[#5B1987] text-white font-semibold"
                  >
                    Generate Unique ID & Create Account
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* DOCUMENT REVIEW MODAL */}
      {reviewDoc && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-3xl w-full my-6 overflow-hidden shadow-2xl">
            <div className="bg-[#0B1B3F] text-white px-6 py-4 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold">
                  Review Document — {reviewDoc.documentType}
                </h3>
                <p className="text-xs text-slate-300">
                  {reviewDoc.applicantName} ({reviewDoc.applicantId}) · {reviewDoc.standardizedFileName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReviewDoc(null)}
                className="p-1.5 rounded hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4 text-xs">
              <div className="rounded-xl border border-slate-200 bg-slate-100 p-3 max-h-80 overflow-hidden flex items-center justify-center">
                {reviewDoc.mimeType.startsWith('image/') ? (
                  <img
                    src={buildAuthenticatedFileUrl(reviewDoc.storageUrl)}
                    alt={reviewDoc.fileName}
                    className="max-h-72 object-contain"
                  />
                ) : reviewDoc.mimeType.startsWith('video/') ? (
                  <video
                    controls
                    src={buildAuthenticatedFileUrl(reviewDoc.storageUrl)}
                    className="max-h-72 w-full"
                  />
                ) : (
                  <iframe
                    title={reviewDoc.fileName}
                    src={buildAuthenticatedFileUrl(reviewDoc.storageUrl)}
                    className="w-full h-72 bg-white rounded"
                  />
                )}
              </div>

              {reviewError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 font-medium">
                  {reviewError}
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Administrator Feedback / Rejection Explanation
                </label>
                <textarea
                  rows={2}
                  value={reviewFeedback}
                  onChange={(e) => setReviewFeedback(e.target.value)}
                  placeholder="Required when rejecting or requesting correction..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200">
                <a
                  href={buildAuthenticatedFileUrl(reviewDoc.storageUrl, true)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 font-semibold"
                >
                  <Download className="w-4 h-4" />
                  DOWNLOAD
                </a>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={reviewBusy}
                    onClick={() => handleDocumentReview('REJECTED – CORRECTION REQUIRED')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-red-600 text-white font-semibold hover:bg-red-700"
                  >
                    <XCircle className="w-4 h-4" />
                    REJECT / REQUEST CORRECTION
                  </button>
                  <button
                    type="button"
                    disabled={reviewBusy}
                    onClick={() => handleDocumentReview('APPROVED')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-700"
                  >
                    <Check className="w-4 h-4" />
                    APPROVE & UNLOCK NEXT
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* OPPORTUNITY EDITOR MODAL */}
      {oppFormOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full p-6 space-y-3 text-xs">
            <div className="flex justify-between items-center">
              <h3 className="text-base font-bold text-[#0B1B3F]">Save Teaching Opportunity</h3>
              <button type="button" onClick={() => setOppFormOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              value={oppForm.title || ''}
              onChange={(e) => setOppForm({ ...oppForm, title: e.target.value })}
              placeholder="Position Title *"
              className="w-full px-3 py-2 rounded-lg border border-slate-300"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                value={oppForm.subject || ''}
                onChange={(e) => setOppForm({ ...oppForm, subject: e.target.value })}
                placeholder="Subject *"
                className="px-3 py-2 rounded-lg border border-slate-300"
              />
              <input
                value={oppForm.location || ''}
                onChange={(e) => setOppForm({ ...oppForm, location: e.target.value })}
                placeholder="Location *"
                className="px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <textarea
              rows={2}
              value={oppForm.description || ''}
              onChange={(e) => setOppForm({ ...oppForm, description: e.target.value })}
              placeholder="Job Description *"
              className="w-full px-3 py-2 rounded-lg border border-slate-300"
            />
            <input
              value={oppForm.eligibility || ''}
              onChange={(e) => setOppForm({ ...oppForm, eligibility: e.target.value })}
              placeholder="Eligibility Requirements"
              className="w-full px-3 py-2 rounded-lg border border-slate-300"
            />
            <input
              value={oppForm.educationRequirements || ''}
              onChange={(e) => setOppForm({ ...oppForm, educationRequirements: e.target.value })}
              placeholder="Educational Requirements"
              className="w-full px-3 py-2 rounded-lg border border-slate-300"
            />
            <input
              value={oppForm.experienceRequirements || ''}
              onChange={(e) =>
                setOppForm({ ...oppForm, experienceRequirements: e.target.value })
              }
              placeholder="Experience Requirements"
              className="w-full px-3 py-2 rounded-lg border border-slate-300"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setOppFormOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await apiRequest('/api/admin/opportunities', {
                    method: 'POST',
                    body: JSON.stringify(oppForm),
                  });
                  setOppFormOpen(false);
                  await loadState();
                  onSettingsUpdated();
                }}
                className="px-5 py-2 rounded-lg bg-[#5B1987] text-white font-semibold"
              >
                Save Opportunity
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PAYMENT RECORD MODAL */}
      {payFormOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full p-6 space-y-3 text-xs">
            <div className="flex justify-between items-center">
              <h3 className="text-base font-bold text-[#0B1B3F]">Record Manual Payment</h3>
              <button type="button" onClick={() => setPayFormOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <select
              value={payForm.applicantId}
              onChange={(e) => setPayForm({ ...payForm, applicantId: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300"
            >
              <option value="">Select Applicant...</option>
              {state.applicants.map((a) => (
                <option key={a.applicantId} value={a.applicantId}>
                  {a.applicantId} — {a.fullName}
                </option>
              ))}
            </select>
            <input
              value={payForm.paymentName}
              onChange={(e) => setPayForm({ ...payForm, paymentName: e.target.value })}
              placeholder="Payment Name"
              className="w-full px-3 py-2 rounded-lg border border-slate-300"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                value={payForm.amount}
                onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
                placeholder="Amount"
                className="px-3 py-2 rounded-lg border border-slate-300"
              />
              <input
                value={payForm.currency}
                onChange={(e) => setPayForm({ ...payForm, currency: e.target.value })}
                placeholder="Currency"
                className="px-3 py-2 rounded-lg border border-slate-300"
              />
              <input
                type="number"
                value={payForm.stageNumber}
                onChange={(e) => setPayForm({ ...payForm, stageNumber: e.target.value })}
                placeholder="Stage #"
                className="px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <input
              value={payForm.recipient}
              onChange={(e) => setPayForm({ ...payForm, recipient: e.target.value })}
              placeholder="Payment Recipient"
              className="w-full px-3 py-2 rounded-lg border border-slate-300"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={payForm.category}
                onChange={(e) =>
                  setPayForm({ ...payForm, category: e.target.value as PaymentCategory })
                }
                className="px-3 py-2 rounded-lg border border-slate-300"
              >
                <option value="Non-refundable">Non-refundable</option>
                <option value="Partially refundable">Partially refundable</option>
                <option value="Refundable">Refundable</option>
                <option value="Third-party government fee">Third-party government fee</option>
                <option value="Sponsor fee">Sponsor fee</option>
                <option value="Consultancy fee">Consultancy fee</option>
              </select>
              <select
                value={payForm.status}
                onChange={(e) =>
                  setPayForm({ ...payForm, status: e.target.value as PaymentStatus })
                }
                className="px-3 py-2 rounded-lg border border-slate-300"
              >
                <option value="Not Due">Not Due</option>
                <option value="Pending">Pending</option>
                <option value="Contact Admin">Contact Admin</option>
                <option value="Awaiting Payment">Awaiting Payment</option>
                <option value="Payment Under Verification">Payment Under Verification</option>
                <option value="Paid">Paid</option>
                <option value="Verified">Verified</option>
                <option value="Refunded">Refunded</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>
            <textarea
              rows={2}
              value={payForm.refundConditions}
              onChange={(e) => setPayForm({ ...payForm, refundConditions: e.target.value })}
              placeholder="Refund Conditions"
              className="w-full px-3 py-2 rounded-lg border border-slate-300"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPayFormOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await apiRequest('/api/admin/payments', {
                    method: 'POST',
                    body: JSON.stringify({
                      ...payForm,
                      amount: Number(payForm.amount || 0),
                      stageNumber: Number(payForm.stageNumber || 1),
                    }),
                  });
                  setPayFormOpen(false);
                  await loadState();
                }}
                className="px-5 py-2 rounded-lg bg-[#5B1987] text-white font-semibold"
              >
                Save Payment Record
              </button>
            </div>
          </div>
        </div>
      )}

      {/* INDIVIDUAL APPLICANT PROFILE MODAL */}
      {activeApplicant && (
        <AdminApplicantDetailModal
          applicant={activeApplicant}
          stages={state.recruitmentStages}
          progress={state.applicantStageProgress
            .filter((p) => p.applicantId === activeApplicant.applicantId)
            .sort((a, b) => a.stepNumber - b.stepNumber)}
          documents={state.documents.filter(
            (d) => d.applicantId === activeApplicant.applicantId
          )}
          payments={state.payments.filter(
            (p) => p.applicantId === activeApplicant.applicantId
          )}
          agreements={state.agreements.filter(
            (a) => a.applicantId === activeApplicant.applicantId
          )}
          notes={state.adminNotes.filter(
            (n) => n.applicantId === activeApplicant.applicantId
          )}
          reminders={state.reminders.filter(
            (r) => r.applicantId === activeApplicant.applicantId
          )}
          activityLogs={state.activityLogs.filter(
            (l) => l.applicantId === activeApplicant.applicantId
          )}
          settings={state.systemSettings}
          onClose={() => setActiveApplicant(null)}
          onRefresh={loadState}
          onOpenAgreementModal={(app, existing) =>
            setAgreementModalTarget({ applicant: app, existing })
          }
        />
      )}

      {/* AGREEMENT GENERATOR MODAL */}
      {agreementModalTarget && (
        <AdminAgreementModal
          applicant={agreementModalTarget.applicant}
          existingAgreement={agreementModalTarget.existing}
          settings={state.systemSettings}
          adminName={session.fullName}
          onClose={() => setAgreementModalTarget(null)}
          onSaved={async () => {
            await loadState();
          }}
        />
      )}
    </div>
  );
}
