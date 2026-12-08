import React, { useState } from 'react';
import { Download, HardDrive, Plus, Trash2, X } from 'lucide-react';
import type {
  AgreementFeeItem,
  AgreementRecord,
  AgreementStatus,
  ApplicantProfile,
  SystemSettings,
} from '../../types.ts';
import {
  DEFAULT_AGREEMENT_CLAUSES,
  DEFAULT_AGREEMENT_FEE_ITEMS,
} from '../../data/defaults.ts';
import { apiRequest } from '../../lib/api.ts';
import { buildAgreementPdf } from '../../lib/pdfGenerator.ts';

interface AdminAgreementModalProps {
  applicant: ApplicantProfile;
  existingAgreement?: AgreementRecord | null;
  settings: SystemSettings;
  adminName: string;
  onClose: () => void;
  onSaved: (agreement: AgreementRecord) => void;
}

export function AdminAgreementModal({
  applicant,
  existingAgreement,
  settings,
  adminName,
  onClose,
  onSaved,
}: AdminAgreementModalProps) {
  const [companyLegalName, setCompanyLegalName] = useState(
    existingAgreement?.companyLegalName || settings.agreementCompanyLegalDetails
  );
  const [feeItems, setFeeItems] = useState<AgreementFeeItem[]>(
    existingAgreement?.feeItems?.length
      ? existingAgreement.feeItems
      : DEFAULT_AGREEMENT_FEE_ITEMS
  );
  const [customClauses, setCustomClauses] = useState(
    existingAgreement?.customClauses || DEFAULT_AGREEMENT_CLAUSES
  );
  const [status, setStatus] = useState<AgreementStatus>(
    existingAgreement?.status || 'Awaiting Applicant Signature'
  );
  const [companyRepSignature, setCompanyRepSignature] = useState(
    existingAgreement?.companyRepSignature || adminName
  );
  const [saving, setSaving] = useState(false);
  const [driveUploading, setDriveUploading] = useState(false);
  const [message, setMessage] = useState('');
  const [savedAgreement, setSavedAgreement] = useState<AgreementRecord | null>(
    existingAgreement || null
  );

  const handleSave = async (): Promise<AgreementRecord | null> => {
    setSaving(true);
    setMessage('');
    try {
      const res = await apiRequest<{ agreement: AgreementRecord }>('/api/admin/agreements', {
        method: 'POST',
        body: JSON.stringify({
          id: existingAgreement?.id || savedAgreement?.id,
          referenceNumber: existingAgreement?.referenceNumber || savedAgreement?.referenceNumber,
          applicantId: applicant.applicantId,
          companyLegalName,
          feeItems,
          customClauses,
          status,
          companyRepName: adminName,
          companyRepSignature,
        }),
      });
      setSavedAgreement(res.agreement);
      onSaved(res.agreement);
      setMessage(`Agreement ${res.agreement.referenceNumber} saved.`);
      return res.agreement;
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Unable to save agreement.');
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadPdf = async () => {
    const agr = savedAgreement || (await handleSave());
    if (!agr) return;
    const { pdf, fileName } = buildAgreementPdf(agr, settings);
    pdf.save(fileName);
  };

  const handleUploadDrive = async () => {
    const agr = savedAgreement || (await handleSave());
    if (!agr) return;
    setDriveUploading(true);
    setMessage('');
    try {
      const { base64, fileName } = buildAgreementPdf(agr, settings);
      const res = await apiRequest<{ agreement: AgreementRecord }>('/api/drive/upload', {
        method: 'POST',
        body: JSON.stringify({
          applicantId: applicant.applicantId,
          agreementId: agr.id,
          subfolderKey: '06_AGREEMENTS',
          fileName,
          mimeType: 'application/pdf',
          base64Content: base64,
        }),
      });
      if (res.agreement) {
        setSavedAgreement(res.agreement);
        onSaved(res.agreement);
      }
      setMessage('Agreement PDF saved to Google Drive (06_AGREEMENTS).');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Google Drive upload failed.');
    } finally {
      setDriveUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-slate-200 max-w-3xl w-full my-8 overflow-hidden shadow-2xl">
        <div className="bg-[#0B1B3F] text-white px-6 py-4 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold">Generate & Manage Consultancy Agreement</h3>
            <p className="text-xs text-slate-300">
              {applicant.fullName} ({applicant.applicantId}) · {applicant.appliedPosition}
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/10">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[82vh] overflow-y-auto text-xs">
          {message && (
            <div className="p-3 rounded-lg bg-purple-50 border border-purple-200 text-[#5B1987] font-medium">
              {message}
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Agreement Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as AgreementStatus)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              >
                <option value="Draft Agreement">Draft Agreement</option>
                <option value="Awaiting Applicant Signature">Awaiting Applicant Signature</option>
                <option value="Signed">Signed</option>
                <option value="Completed">Completed</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Company Representative Signature
              </label>
              <input
                value={companyRepSignature}
                onChange={(e) => setCompanyRepSignature(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Company Legal Name & Business Details
            </label>
            <input
              value={companyLegalName}
              onChange={(e) => setCompanyLegalName(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300"
            />
          </div>

          {/* Fee Items Editor */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="font-bold text-[#0B1B3F]">
                Itemized Fee Breakdown, Payment Recipients & Individual Refund Policies
              </label>
              <button
                type="button"
                onClick={() =>
                  setFeeItems([
                    ...feeItems,
                    {
                      label: 'Additional Fee Item',
                      amount: '0',
                      currency: 'USD',
                      recipient: 'Smart Teach Consultancy',
                      refundPolicy: 'Subject to written terms.',
                    },
                  ])
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-100 text-[#0B1B3F] font-semibold hover:bg-slate-200"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Fee Row
              </button>
            </div>

            {feeItems.map((item, idx) => (
              <div
                key={idx}
                className="p-3 rounded-xl border border-slate-200 bg-slate-50 grid sm:grid-cols-12 gap-2 items-start"
              >
                <input
                  value={item.label}
                  onChange={(e) => {
                    const copy = [...feeItems];
                    copy[idx] = { ...item, label: e.target.value };
                    setFeeItems(copy);
                  }}
                  placeholder="Fee Label"
                  className="sm:col-span-5 px-2.5 py-1.5 rounded border border-slate-300 bg-white"
                />
                <input
                  value={item.currency}
                  onChange={(e) => {
                    const copy = [...feeItems];
                    copy[idx] = { ...item, currency: e.target.value };
                    setFeeItems(copy);
                  }}
                  placeholder="Currency"
                  className="sm:col-span-2 px-2.5 py-1.5 rounded border border-slate-300 bg-white"
                />
                <input
                  value={item.amount}
                  onChange={(e) => {
                    const copy = [...feeItems];
                    copy[idx] = { ...item, amount: e.target.value };
                    setFeeItems(copy);
                  }}
                  placeholder="Amount"
                  className="sm:col-span-4 px-2.5 py-1.5 rounded border border-slate-300 bg-white"
                />
                <button
                  type="button"
                  onClick={() => setFeeItems(feeItems.filter((_, i) => i !== idx))}
                  className="sm:col-span-1 p-1.5 text-red-600 hover:bg-red-50 rounded"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                <input
                  value={item.recipient}
                  onChange={(e) => {
                    const copy = [...feeItems];
                    copy[idx] = { ...item, recipient: e.target.value };
                    setFeeItems(copy);
                  }}
                  placeholder="Payment Recipient (e.g., Smart Teach Consultancy vs Third-Party)"
                  className="sm:col-span-6 px-2.5 py-1.5 rounded border border-slate-300 bg-white"
                />
                <input
                  value={item.refundPolicy}
                  onChange={(e) => {
                    const copy = [...feeItems];
                    copy[idx] = { ...item, refundPolicy: e.target.value };
                    setFeeItems(copy);
                  }}
                  placeholder="Individual Refund Policy"
                  className="sm:col-span-6 px-2.5 py-1.5 rounded border border-slate-300 bg-white"
                />
              </div>
            ))}
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Agreement Clauses & Disclosures (Legally Reviewable Template)
            </label>
            <textarea
              rows={9}
              value={customClauses}
              onChange={(e) => setCustomClauses(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono text-[11px] leading-relaxed"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleDownloadPdf}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 text-slate-800 font-semibold hover:bg-slate-100"
              >
                <Download className="w-4 h-4" />
                DOWNLOAD AGREEMENT
              </button>
              <button
                type="button"
                disabled={driveUploading}
                onClick={handleUploadDrive}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 font-semibold hover:bg-emerald-100 disabled:opacity-60"
              >
                <HardDrive className="w-4 h-4" />
                {driveUploading ? 'Saving to Drive...' : 'Save PDF to Google Drive'}
              </button>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold"
              >
                Close
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="px-5 py-2 rounded-lg bg-[#0B1B3F] hover:bg-[#5B1987] text-white font-semibold disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Save & Send to Applicant'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
