import { jsPDF } from 'jspdf';
import type {
  ActivityLog,
  AgreementRecord,
  ApplicantProfile,
  PaymentRecord,
  SystemSettings,
} from '../types.ts';
import { DEFAULT_AGREEMENT_CLAUSES } from '../data/defaults.ts';

function addWrappedText(
  doc: jsPDF,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
): number {
  const lines = doc.splitTextToSize(text, maxWidth) as string[];
  let cursorY = y;
  for (const line of lines) {
    if (cursorY > 275) {
      doc.addPage();
      cursorY = 20;
    }
    doc.text(line, x, cursorY);
    cursorY += lineHeight;
  }
  return cursorY;
}

export function buildAgreementPdf(
  agreement: AgreementRecord,
  settings: SystemSettings
): { pdf: jsPDF; base64: string; fileName: string } {
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const margin = 16;
  const maxWidth = pageWidth - margin * 2;

  // Header band
  pdf.setFillColor(11, 27, 63);
  pdf.rect(0, 0, pageWidth, 28, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(16);
  pdf.text(settings.companyName || 'SMART TEACH CONSULTANCY', margin, 13);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9.5);
  pdf.text(settings.tagline || 'Your Gateway to International Teaching Opportunities.', margin, 19);
  pdf.text(`Ref: ${agreement.referenceNumber}`, pageWidth - margin, 13, { align: 'right' });
  pdf.text(`Date: ${agreement.agreementDate}`, pageWidth - margin, 19, { align: 'right' });

  let y = 37;
  pdf.setTextColor(11, 27, 63);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(13);
  pdf.text('INTERNATIONAL TEACHER RECRUITMENT CONSULTANCY AGREEMENT', margin, y);
  y += 8;

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9.5);
  pdf.setTextColor(51, 65, 85);
  y = addWrappedText(
    pdf,
    `Company Legal Details: ${agreement.companyLegalName || settings.agreementCompanyLegalDetails}`,
    margin,
    y,
    maxWidth,
    5
  );
  y += 3;

  // Applicant details box
  pdf.setDrawColor(203, 213, 225);
  pdf.setFillColor(248, 250, 252);
  pdf.rect(margin, y, maxWidth, 28, 'FD');
  pdf.setTextColor(15, 23, 42);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10);
  pdf.text('APPLICANT PARTICULARS', margin + 4, y + 6);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9.5);
  pdf.text(`Full Name: ${agreement.applicantName}`, margin + 4, y + 12);
  pdf.text(`Applicant ID: ${agreement.applicantId}`, margin + maxWidth / 2, y + 12);
  pdf.text(`Email: ${agreement.applicantEmail}`, margin + 4, y + 18);
  pdf.text(`WhatsApp / Phone: ${agreement.applicantPhone || 'On file'}`, margin + maxWidth / 2, y + 18);
  pdf.text(`Applied Position: ${agreement.appliedPosition}`, margin + 4, y + 24);
  pdf.text(`Agreement Status: ${agreement.status}`, margin + maxWidth / 2, y + 24);
  y += 35;

  // Fee Breakdown Table
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10.5);
  pdf.setTextColor(91, 25, 135);
  pdf.text('SECTION 2: FEE BREAKDOWN, RECIPIENTS & REFUND CONDITIONS', margin, y);
  y += 5;

  const fees = agreement.feeItems || [];
  if (fees.length === 0) {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9.5);
    pdf.setTextColor(71, 85, 105);
    y = addWrappedText(
      pdf,
      'Fee items and payment recipients are disclosed individually in writing prior to payment initiation.',
      margin,
      y,
      maxWidth,
      5
    );
  } else {
    for (const item of fees) {
      if (y > 260) {
        pdf.addPage();
        y = 20;
      }
      pdf.setDrawColor(226, 232, 240);
      pdf.line(margin, y, margin + maxWidth, y);
      y += 5;
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(9.5);
      pdf.setTextColor(15, 23, 42);
      pdf.text(`${item.label} — ${item.currency} ${item.amount}`, margin, y);
      y += 4.5;
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9);
      pdf.setTextColor(71, 85, 105);
      y = addWrappedText(pdf, `Payment Recipient: ${item.recipient}`, margin, y, maxWidth, 4.5);
      y = addWrappedText(pdf, `Refund Policy: ${item.refundPolicy}`, margin, y, maxWidth, 4.5);
      y += 2;
    }
  }
  y += 4;

  // Terms & Clauses
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10.5);
  pdf.setTextColor(91, 25, 135);
  if (y > 250) {
    pdf.addPage();
    y = 20;
  }
  pdf.text('SECTION 3: TERMS, DISCLOSURES & RESPONSIBILITIES', margin, y);
  y += 6;
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9);
  pdf.setTextColor(30, 41, 59);
  const clausesText = agreement.customClauses?.trim() || DEFAULT_AGREEMENT_CLAUSES;
  y = addWrappedText(pdf, clausesText, margin, y, maxWidth, 4.6);

  // Signatures
  if (y > 235) {
    pdf.addPage();
    y = 20;
  }
  y += 8;
  pdf.setDrawColor(148, 163, 184);
  pdf.line(margin, y, margin + maxWidth, y);
  y += 6;
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10);
  pdf.setTextColor(11, 27, 63);
  pdf.text('EXECUTION & SIGNATURES', margin, y);
  y += 6;

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9.5);
  pdf.text(
    `Applicant Acknowledgement: ${agreement.applicantAcknowledged ? 'Acknowledged & Accepted' : 'Pending'}`,
    margin,
    y
  );
  y += 6;
  pdf.text(
    `Applicant Electronic Signature: ${agreement.applicantSignatureName || '_______________________'}`,
    margin,
    y
  );
  pdf.text(
    `Company Representative: ${agreement.companyRepSignature || agreement.companyRepName}`,
    margin + maxWidth / 2,
    y
  );
  y += 6;
  pdf.text(
    `Signed Timestamp: ${agreement.applicantSignedAt ? new Date(agreement.applicantSignedAt).toLocaleString() : 'Pending signature'}`,
    margin,
    y
  );
  pdf.text(`Agreement Date: ${agreement.agreementDate}`, margin + maxWidth / 2, y);

  if (agreement.applicantSignatureData && agreement.applicantSignatureData.startsWith('data:image/')) {
    try {
      y += 6;
      pdf.addImage(agreement.applicantSignatureData, 'PNG', margin, y, 48, 18);
    } catch {
      // ignore if signature image format unsupported
    }
  }

  const safeName = agreement.applicantName.replace(/[^a-zA-Z0-9]/g, '_');
  const fileName = `${agreement.applicantId}_${safeName}_Agreement_${agreement.referenceNumber}.pdf`;
  const dataUri = pdf.output('datauristring');
  const base64 = dataUri.split(',')[1] || '';
  return { pdf, base64, fileName };
}

export function downloadApplicantSummaryPdf(
  applicant: ApplicantProfile,
  payments: PaymentRecord[],
  logs: ActivityLog[],
  settings: SystemSettings
) {
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  const margin = 16;
  const maxWidth = pdf.internal.pageSize.getWidth() - margin * 2;

  pdf.setFillColor(11, 27, 63);
  pdf.rect(0, 0, pdf.internal.pageSize.getWidth(), 24, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(14);
  pdf.text(`${settings.companyName} — Applicant Summary Report`, margin, 14);

  let y = 34;
  pdf.setTextColor(15, 23, 42);
  pdf.setFontSize(11);
  pdf.text(`${applicant.fullName} (${applicant.applicantId})`, margin, y);
  y += 6;
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9.5);
  y = addWrappedText(
    pdf,
    `Email: ${applicant.email} | WhatsApp: ${applicant.whatsappNumber} | Country: ${applicant.country || 'N/A'}\n` +
      `Position: ${applicant.appliedPosition} | Qualification: ${applicant.educationalQualification || 'N/A'} | Experience: ${applicant.yearsExperience} yrs\n` +
      `Current Stage: Step ${String(applicant.currentStageNumber).padStart(2, '0')} | Progress: ${applicant.overallProgress}% | Status: ${applicant.accountStatus}`,
    margin,
    y,
    maxWidth,
    5
  );

  y += 6;
  pdf.setFont('helvetica', 'bold');
  pdf.text(`Payment Records (${payments.length})`, margin, y);
  y += 5;
  pdf.setFont('helvetica', 'normal');
  for (const p of payments) {
    y = addWrappedText(
      pdf,
      `• ${p.paymentName}: ${p.currency} ${p.amount} — ${p.status} (${p.category}, Recipient: ${p.recipient})`,
      margin,
      y,
      maxWidth,
      4.5
    );
  }

  y += 6;
  pdf.setFont('helvetica', 'bold');
  pdf.text(`Activity Timeline (${logs.length})`, margin, y);
  y += 5;
  pdf.setFont('helvetica', 'normal');
  for (const l of logs.slice(0, 40)) {
    y = addWrappedText(
      pdf,
      `• ${new Date(l.timestamp).toLocaleString()} — ${l.description} (${l.responsibleUser})`,
      margin,
      y,
      maxWidth,
      4.5
    );
  }

  pdf.save(`${applicant.applicantId}_${applicant.fullName.replace(/[^a-zA-Z0-9]/g, '_')}_Summary.pdf`);
}

export function downloadPaymentReportPdf(payments: PaymentRecord[], settings: SystemSettings) {
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  const margin = 16;
  const maxWidth = pdf.internal.pageSize.getWidth() - margin * 2;
  pdf.setFillColor(11, 27, 63);
  pdf.rect(0, 0, pdf.internal.pageSize.getWidth(), 22, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(13);
  pdf.text(`${settings.companyName} — Payment Tracking Report`, margin, 14);
  let y = 32;
  pdf.setTextColor(15, 23, 42);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9);
  for (const p of payments) {
    y = addWrappedText(
      pdf,
      `${p.applicantId} (${p.applicantName}) | ${p.paymentName} | ${p.currency} ${p.amount} | ${p.status} | ${p.category} | Recipient: ${p.recipient}`,
      margin,
      y,
      maxWidth,
      4.8
    );
  }
  pdf.save(`SmartTeach_Payments_Report_${new Date().toISOString().slice(0, 10)}.pdf`);
}

export function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number | boolean | undefined>>) {
  const escapeCell = (val: string | number | boolean | undefined) => {
    const str = String(val ?? '');
    if (/[",\n]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
    return str;
  };
  const csvContent = [
    headers.map(escapeCell).join(','),
    ...rows.map((r) => r.map(escapeCell).join(',')),
  ].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
