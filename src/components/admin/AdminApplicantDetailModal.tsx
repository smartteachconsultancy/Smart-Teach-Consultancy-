import React, { useState } from 'react';
import {
  Archive,
  Check,
  Download,
  ExternalLink,
  FileSignature,
  HardDrive,
  KeyRound,
  PauseCircle,
  Plus,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import type {
  ActivityLog,
  AdminNote,
  AgreementRecord,
  ApplicantProfile,
  ApplicantStageProgress,
  DocumentRecord,
  PaymentRecord,
  RecruitmentStage,
  ReminderItem,
  StageStatus,
  SystemSettings,
} from '../../types.ts';
import {
  CONSULAR_LOCATIONS,
  SCHOOL_REFERRAL_STATUSES,
} from '../../data/defaults.ts';
import { apiRequest, buildAuthenticatedFileUrl } from '../../lib/api.ts';
import { downloadApplicantSummaryPdf } from '../../lib/pdfGenerator.ts';

interface AdminApplicantDetailModalProps {
  applicant: ApplicantProfile;
  stages: RecruitmentStage[];
  progress: ApplicantStageProgress[];
  documents: DocumentRecord[];
  payments: PaymentRecord[];
  agreements: AgreementRecord[];
  notes: AdminNote[];
  reminders: ReminderItem[];
  activityLogs: ActivityLog[];
  settings: SystemSettings;
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onOpenAgreementModal: (applicant: ApplicantProfile, existing?: AgreementRecord) => void;
}

const STAGE_STATUSES: StageStatus[] = [
  'Locked',
  'Not Started',
  'Action Required',
  'Upload Required',
  'Awaiting Admin Approval',
  'Approved',
  'Rejected – Correction Required',
  'Processing',
  'Awaiting External Confirmation',
  'Completed',
  'On Hold',
];

export function AdminApplicantDetailModal({
  applicant,
  stages,
  progress,
  documents,
  payments,
  agreements,
  notes,
  reminders,
  activityLogs,
  settings,
  onClose,
  onRefresh,
  onOpenAgreementModal,
}: AdminApplicantDetailModalProps) {
  const [subTab, setSubTab] = useState<'stages' | 'docs' | 'payments' | 'notes' | 'history'>(
    'stages'
  );
  const [busyMsg, setBusyMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const [publicInstr, setPublicInstr] = useState(applicant.publicInstructions || '');
  const [noteInput, setNoteInput] = useState('');
  const [remDate, setRemDate] = useState('');
  const [remDesc, setRemDesc] = useState('');
  const [remStaff, setRemStaff] = useState('Principal Administrator');
  const [resetPwdMsg, setResetPwdMsg] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [selectedStageId, setSelectedStageId] = useState(
    progress.find((p) => p.stepNumber === applicant.currentStageNumber)?.stageId ||
      progress[0]?.stageId ||
      ''
  );
  const activeProg = progress.find((p) => p.stageId === selectedStageId);
  const [stageStatusInput, setStageStatusInput] = useState<StageStatus>(
    activeProg?.status || 'Action Required'
  );
  const [subStatusInput, setSubStatusInput] = useState(activeProg?.subStatus || '');
  const [stageInstrInput, setStageInstrInput] = useState(activeProg?.adminInstructions || '');
  const [schedDateInput, setSchedDateInput] = useState(activeProg?.scheduledDate || '');
  const [locInput, setLocInput] = useState(activeProg?.interviewLocation || '');
  const [offerInput, setOfferInput] = useState(Boolean(activeProg?.schoolOfferReceived));
  const [sponsorSummaryInput, setSponsorSummaryInput] = useState(
    activeProg?.sponsorFeeSummary || ''
  );

  const selectStage = (stageId: string) => {
    setSelectedStageId(stageId);
    const p = progress.find((item) => item.stageId === stageId);
    if (p) {
      setStageStatusInput(p.status);
      setSubStatusInput(p.subStatus || '');
      setStageInstrInput(p.adminInstructions || '');
      setSchedDateInput(p.scheduledDate || '');
      setLocInput(p.interviewLocation || '');
      setOfferInput(Boolean(p.schoolOfferReceived));
      setSponsorSummaryInput(p.sponsorFeeSummary || '');
    }
  };

  const handleStageUpdate = async (unlockNext = false) => {
    if (!selectedStageId) return;
    setBusyMsg('Updating recruitment stage...');
    setErrorMsg('');
    try {
      await apiRequest(`/api/admin/stage-progress/${applicant.applicantId}`, {
        method: 'POST',
        body: JSON.stringify({
          stageId: selectedStageId,
          status: stageStatusInput,
          subStatus: subStatusInput,
          adminInstructions: stageInstrInput,
          scheduledDate: schedDateInput,
          interviewLocation: locInput,
          schoolOfferReceived: offerInput,
          sponsorFeeSummary: sponsorSummaryInput,
          unlockNextStage: unlockNext,
        }),
      });
      await onRefresh();
      setBusyMsg('Stage updated.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update stage.');
      setBusyMsg('');
    }
  };

  const handleCreateDriveFolder = async () => {
    setBusyMsg('Creating Google Drive folder tree...');
    setErrorMsg('');
    try {
      await apiRequest('/api/drive/applicant-folder', {
        method: 'POST',
        body: JSON.stringify({ applicantId: applicant.applicantId }),
      });
      await onRefresh();
      setBusyMsg('Applicant Google Drive folder structure is ready.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google Drive folder setup failed.');
      setBusyMsg('');
    }
  };

  const handleSaveDocToDrive = async (docItem: DocumentRecord) => {
    const stageMeta = stages.find((s) => s.id === docItem.stageId);
    setBusyMsg(`Uploading ${docItem.standardizedFileName} to Google Drive...`);
    setErrorMsg('');
    try {
      await apiRequest('/api/drive/upload', {
        method: 'POST',
        body: JSON.stringify({
          applicantId: applicant.applicantId,
          documentId: docItem.id,
          subfolderKey: stageMeta?.driveSubfolderKey || '08_OTHER_DOCUMENTS',
        }),
      });
      await onRefresh();
      setBusyMsg('Document saved to Google Drive.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Drive upload failed.');
      setBusyMsg('');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-slate-200 max-w-5xl w-full my-6 overflow-hidden shadow-2xl">
        {/* Top Banner */}
        <div className="bg-[#0B1B3F] text-white px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="font-mono-tabular text-xs font-bold px-2 py-0.5 rounded bg-[#5B1987]">
                {applicant.applicantId}
              </span>
              <h2 className="text-lg font-bold">{applicant.fullName}</h2>
              <span className="text-xs text-purple-200">· {applicant.accountStatus}</span>
            </div>
            <p className="text-xs text-slate-300 mt-0.5">
              {applicant.appliedPosition} · {applicant.email} · {applicant.whatsappNumber} · Progress:{' '}
              <strong className="tabular-nums">{applicant.overallProgress}%</strong>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                downloadApplicantSummaryPdf(applicant, payments, activityLogs, settings)
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold"
            >
              <Download className="w-3.5 h-3.5" />
              Summary PDF
            </button>
            <button
              type="button"
              onClick={() => onOpenAgreementModal(applicant, agreements[0])}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#5B1987] hover:bg-[#6d22a1] text-xs font-semibold"
            >
              <FileSignature className="w-3.5 h-3.5" />
              Generate Agreement
            </button>
            <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/10">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Account & Google Drive Action Strip */}
        <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            {applicant.driveFolderUrl ? (
              <a
                href={applicant.driveFolderUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-700"
              >
                <HardDrive className="w-3.5 h-3.5" />
                OPEN GOOGLE DRIVE FOLDER
                <ExternalLink className="w-3 h-3" />
              </a>
            ) : (
              <button
                type="button"
                onClick={handleCreateDriveFolder}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B1B3F] text-white font-semibold hover:bg-[#5B1987]"
              >
                <HardDrive className="w-3.5 h-3.5" />
                Create Google Drive Folder
              </button>
            )}

            <button
              type="button"
              onClick={async () => {
                const nextStatus =
                  applicant.accountStatus === 'SUSPENDED' ? 'ACTIVE' : 'SUSPENDED';
                await apiRequest(`/api/admin/applicants/${applicant.applicantId}`, {
                  method: 'PATCH',
                  body: JSON.stringify({ accountStatus: nextStatus }),
                });
                await onRefresh();
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 font-semibold hover:bg-slate-100"
            >
              <PauseCircle className="w-3.5 h-3.5" />
              {applicant.accountStatus === 'SUSPENDED' ? 'Activate Account' : 'Suspend Account'}
            </button>

            <button
              type="button"
              onClick={async () => {
                const newTemp = `STC@${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
                await apiRequest(`/api/admin/applicants/${applicant.applicantId}`, {
                  method: 'PATCH',
                  body: JSON.stringify({ resetTempPassword: newTemp }),
                });
                setResetPwdMsg(`New temporary password issued: ${newTemp}`);
                await onRefresh();
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 font-semibold hover:bg-slate-100"
            >
              <KeyRound className="w-3.5 h-3.5" />
              Reset Password
            </button>

            <button
              type="button"
              onClick={async () => {
                const nextStatus =
                  applicant.accountStatus === 'ARCHIVED' ? 'ACTIVE' : 'ARCHIVED';
                await apiRequest(`/api/admin/applicants/${applicant.applicantId}`, {
                  method: 'PATCH',
                  body: JSON.stringify({ accountStatus: nextStatus }),
                });
                await onRefresh();
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 font-semibold hover:bg-slate-100"
            >
              <Archive className="w-3.5 h-3.5" />
              {applicant.accountStatus === 'ARCHIVED' ? 'Restore Applicant' : 'Archive'}
            </button>

            {confirmDelete ? (
              <div className="inline-flex items-center gap-1.5 bg-red-50 border border-red-200 rounded-lg px-2 py-1">
                <span className="text-red-700 font-semibold">Delete?</span>
                <button
                  type="button"
                  onClick={async () => {
                    await apiRequest(`/api/admin/applicants/${applicant.applicantId}`, {
                      method: 'DELETE',
                    });
                    await onRefresh();
                    onClose();
                  }}
                  className="px-2 py-0.5 rounded bg-red-600 text-white font-semibold"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-2 py-0.5 rounded bg-white border border-slate-300 text-slate-700"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-200 bg-white text-red-700 font-semibold hover:bg-red-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>
            )}
          </div>

          <div className="flex gap-1">
            {(
              [
                ['stages', '13 Stages'],
                ['docs', `Documents (${documents.length})`],
                ['payments', `Payments (${payments.length})`],
                ['notes', 'Notes & Reminders'],
                ['history', 'Activity History'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setSubTab(id)}
                className={`px-3 py-1.5 rounded-lg font-semibold transition-colors ${
                  subTab === id
                    ? 'bg-[#5B1987] text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="p-6 max-h-[72vh] overflow-y-auto space-y-4 text-xs">
          {busyMsg && (
            <div className="p-2.5 rounded-lg bg-sky-50 border border-sky-200 text-sky-800 font-medium">
              {busyMsg}
            </div>
          )}
          {errorMsg && (
            <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 font-medium">
              {errorMsg}
            </div>
          )}
          {resetPwdMsg && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 font-mono-tabular font-semibold">
              {resetPwdMsg}
            </div>
          )}

          {/* STAGES CONTROL */}
          {subTab === 'stages' && (
            <div className="grid lg:grid-cols-12 gap-5">
              <div className="lg:col-span-5 space-y-1.5 max-h-[52vh] overflow-y-auto pr-1">
                {progress.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => selectStage(p.stageId)}
                    className={`w-full text-left p-3 rounded-xl border transition-colors flex items-center justify-between ${
                      selectedStageId === p.stageId
                        ? 'border-[#5B1987] bg-purple-50/70'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div>
                      <span className="font-mono-tabular font-bold text-[#5B1987] mr-1.5">
                        {String(p.stepNumber).padStart(2, '0')}
                      </span>
                      <span className="font-semibold text-[#0B1B3F]">{p.stageTitle}</span>
                    </div>
                    <span className="text-[11px] font-semibold text-slate-600">{p.status}</span>
                  </button>
                ))}
              </div>

              {activeProg && (
                <div className="lg:col-span-7 bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-3.5">
                  <h3 className="text-sm font-bold text-[#0B1B3F]">
                    Step {String(activeProg.stepNumber).padStart(2, '0')} – {activeProg.stageTitle}
                  </h3>

                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Stage Status
                      </label>
                      <select
                        value={stageStatusInput}
                        onChange={(e) => setStageStatusInput(e.target.value as StageStatus)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                      >
                        {STAGE_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>

                    {activeProg.stepNumber === 4 && (
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          School Referral Status
                        </label>
                        <select
                          value={subStatusInput}
                          onChange={(e) => setSubStatusInput(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                        >
                          {SCHOOL_REFERRAL_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {(activeProg.stepNumber === 5 ||
                      activeProg.stepNumber === 6 ||
                      activeProg.stepNumber === 10 ||
                      activeProg.stepNumber === 11 ||
                      activeProg.stepNumber === 12) && (
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Scheduled Date / Time
                        </label>
                        <input
                          value={schedDateInput}
                          onChange={(e) => setSchedDateInput(e.target.value)}
                          placeholder="e.g., 2027-01-15 10:00 AM EST"
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                        />
                      </div>
                    )}

                    {(activeProg.stepNumber === 6 || activeProg.stepNumber === 12) && (
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          {activeProg.stepNumber === 12
                            ? 'Consular Post Location'
                            : 'School / Interview Location'}
                        </label>
                        {activeProg.stepNumber === 12 ? (
                          <select
                            value={locInput}
                            onChange={(e) => setLocInput(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                          >
                            <option value="">Select Consular Post...</option>
                            {CONSULAR_LOCATIONS.INDIA.map((c) => (
                              <option key={c} value={`India — ${c}`}>
                                India — {c}
                              </option>
                            ))}
                            {CONSULAR_LOCATIONS['UNITED ARAB EMIRATES'].map((c) => (
                              <option key={c} value={`UAE — ${c}`}>
                                UAE — {c}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            value={locInput}
                            onChange={(e) => setLocInput(e.target.value)}
                            placeholder="School name / Zoom link"
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                          />
                        )}
                      </div>
                    )}
                  </div>

                  {activeProg.stepNumber === 6 && (
                    <div className="p-3 rounded-lg bg-white border border-slate-200 space-y-2">
                      <label className="flex items-center gap-2 font-semibold text-emerald-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={offerInput}
                          onChange={(e) => setOfferInput(e.target.checked)}
                        />
                        School Offer Received (Displays Congratulations & Sponsor Fee Notice)
                      </label>
                      <textarea
                        rows={2}
                        value={sponsorSummaryInput}
                        onChange={(e) => setSponsorSummaryInput(e.target.value)}
                        placeholder="Individual sponsor fee terms, conditions, and payment instructions..."
                        className="w-full px-3 py-2 rounded-lg border border-slate-300"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Applicant-Visible Stage Instructions
                    </label>
                    <textarea
                      rows={3}
                      value={stageInstrInput}
                      onChange={(e) => setStageInstrInput(e.target.value)}
                      placeholder="Specific guidance or feedback visible to the applicant on this stage..."
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                    />
                  </div>

                  <div className="flex flex-wrap gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => handleStageUpdate(false)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1B3F] text-white font-semibold hover:bg-[#172e66]"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Save Stage Update
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStageUpdate(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#5B1987] text-white font-semibold hover:bg-[#49126e]"
                    >
                      <Unlock className="w-3.5 h-3.5" />
                      Save & Unlock Next Stage
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* DOCUMENTS */}
          {subTab === 'docs' && (
            <div className="space-y-3">
              {documents.length === 0 ? (
                <p className="text-slate-500">No documents uploaded by this applicant yet.</p>
              ) : (
                documents.map((d) => (
                  <div
                    key={d.id}
                    className="p-4 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <p className="font-bold text-[#0B1B3F]">
                        {d.documentType} — {d.standardizedFileName}
                      </p>
                      <p className="text-slate-500">
                        Uploaded {new Date(d.uploadedAt).toLocaleString()} · Status:{' '}
                        <strong>{d.status}</strong> · Drive: <strong>{d.driveSyncStatus}</strong>
                      </p>
                      {d.driveError && <p className="text-red-600 mt-0.5">{d.driveError}</p>}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <a
                        href={buildAuthenticatedFileUrl(d.storageUrl, true)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 font-semibold"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download
                      </a>
                      <button
                        type="button"
                        onClick={() => handleSaveDocToDrive(d)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-700"
                      >
                        <HardDrive className="w-3.5 h-3.5" />
                        SAVE TO GOOGLE DRIVE
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* PAYMENTS */}
          {subTab === 'payments' && (
            <div className="space-y-3">
              {payments.length === 0 ? (
                <p className="text-slate-500">No payment records recorded for this applicant.</p>
              ) : (
                payments.map((p) => (
                  <div
                    key={p.id}
                    className="p-4 rounded-xl border border-slate-200 flex items-center justify-between"
                  >
                    <div>
                      <p className="font-bold text-[#0B1B3F]">
                        {p.paymentName} ({p.currency} {p.amount})
                      </p>
                      <p className="text-slate-500">
                        Recipient: {p.recipient} · Category: {p.category}
                      </p>
                    </div>
                    <span className="font-bold text-[#5B1987]">{p.status}</span>
                  </div>
                ))
              )}
            </div>
          )}

          {/* NOTES & REMINDERS */}
          {subTab === 'notes' && (
            <div className="grid md:grid-cols-2 gap-5">
              <div className="space-y-3">
                <h4 className="font-bold text-[#0B1B3F]">
                  Published Applicant Instructions (Visible to Applicant)
                </h4>
                <textarea
                  rows={3}
                  value={publicInstr}
                  onChange={(e) => setPublicInstr(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  placeholder="Instructions displayed on applicant overview..."
                />
                <button
                  type="button"
                  onClick={async () => {
                    await apiRequest(`/api/admin/applicants/${applicant.applicantId}`, {
                      method: 'PATCH',
                      body: JSON.stringify({ publicInstructions: publicInstr }),
                    });
                    await onRefresh();
                    setBusyMsg('Published instructions updated.');
                  }}
                  className="px-4 py-2 rounded-lg bg-[#0B1B3F] text-white font-semibold"
                >
                  Publish Instructions
                </button>

                <hr className="border-slate-200 my-3" />

                <h4 className="font-bold text-[#0B1B3F]">
                  Private Administrator Notes (Admin-Only)
                </h4>
                <div className="flex gap-2">
                  <input
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    placeholder="Add internal consultancy note..."
                    className="flex-1 px-3 py-2 rounded-lg border border-slate-300"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      if (!noteInput.trim()) return;
                      await apiRequest('/api/admin/notes', {
                        method: 'POST',
                        body: JSON.stringify({
                          applicantId: applicant.applicantId,
                          content: noteInput,
                        }),
                      });
                      setNoteInput('');
                      await onRefresh();
                    }}
                    className="px-3 py-2 rounded-lg bg-[#5B1987] text-white font-semibold"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
                <div className="space-y-2">
                  {notes.map((n) => (
                    <div key={n.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                      <p className="text-slate-800">{n.content}</p>
                      <p className="text-[11px] text-slate-400 mt-1">
                        {n.authorName} · {new Date(n.createdAt).toLocaleString()}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                <h4 className="font-bold text-[#0B1B3F]">Follow-Up Reminders</h4>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <input
                    type="date"
                    value={remDate}
                    onChange={(e) => setRemDate(e.target.value)}
                    className="w-full px-3 py-1.5 rounded border border-slate-300 bg-white"
                  />
                  <input
                    value={remStaff}
                    onChange={(e) => setRemStaff(e.target.value)}
                    placeholder="Assigned Staff Member"
                    className="w-full px-3 py-1.5 rounded border border-slate-300 bg-white"
                  />
                  <input
                    value={remDesc}
                    onChange={(e) => setRemDesc(e.target.value)}
                    placeholder="Reminder description..."
                    className="w-full px-3 py-1.5 rounded border border-slate-300 bg-white"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      if (!remDate || !remDesc.trim()) return;
                      await apiRequest('/api/admin/reminders', {
                        method: 'POST',
                        body: JSON.stringify({
                          applicantId: applicant.applicantId,
                          applicantName: applicant.fullName,
                          followUpDate: remDate,
                          description: remDesc,
                          assignedStaff: remStaff,
                        }),
                      });
                      setRemDesc('');
                      await onRefresh();
                    }}
                    className="px-4 py-1.5 rounded-lg bg-[#0B1B3F] text-white font-semibold"
                  >
                    Add Reminder
                  </button>
                </div>
                <div className="space-y-2">
                  {reminders.map((r) => (
                    <div key={r.id} className="p-3 rounded-lg border border-slate-200 flex justify-between items-center">
                      <div>
                        <p className="font-semibold text-slate-900">{r.description}</p>
                        <p className="text-[11px] text-slate-500">
                          Due: {r.followUpDate} · {r.assignedStaff}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await apiRequest('/api/admin/reminders', {
                            method: 'POST',
                            body: JSON.stringify({
                              ...r,
                              status: r.status === 'COMPLETED' ? 'PENDING' : 'COMPLETED',
                            }),
                          });
                          await onRefresh();
                        }}
                        className="px-2.5 py-1 rounded border border-slate-300 font-semibold"
                      >
                        {r.status}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ACTIVITY HISTORY */}
          {subTab === 'history' && (
            <div className="space-y-2.5">
              {activityLogs.map((l) => (
                <div key={l.id} className="p-3 rounded-lg border border-slate-200 flex justify-between">
                  <div>
                    <p className="font-medium text-slate-900">{l.description}</p>
                    <p className="text-[11px] text-slate-500">By {l.responsibleUser}</p>
                  </div>
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    {new Date(l.timestamp).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
