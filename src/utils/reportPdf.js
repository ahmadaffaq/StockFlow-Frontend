// Professional PDF reports (accounting and other tables), shared by every page
// that offers "Download PDF". Header with the business's own details, report
// title and period, optional summary figures, styled tables with totals, and
// page numbers on every page.
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { currencyPrefix, getBusinessDetails } from './businessProfile';
import { localDateKey } from './money';

const BRAND = [25, 118, 210];
const INK = [33, 37, 41];
const MUTED = [108, 117, 125];
const RULE = [222, 226, 230];
const SOFT = [245, 248, 252];
const MARGIN = 14;

// The PDF fonts have no non-breaking space glyph in every viewer; use a plain space.
const pdfText = (value) => String(value ?? '').replace(/\u00a0/g, ' ');

// "Rs. 1,234.50" in the business currency, always two decimals.
export const pdfMoney = (value) => {
  const number = Number(value) || 0;
  const text = Math.abs(number).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${number < 0 ? '-' : ''}${pdfText(currencyPrefix())}${text}`;
};

export const pdfDate = (value) => {
  if (!value) return '-';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '-' : date.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
};

const safeFileName = (name) => String(name || 'report').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'report';

/**
 * Build a report PDF (jsPDF document). downloadReportPdf() builds and saves it.
 * Also takes `fileName` when used through downloadReportPdf.
 *
 * @param {object} report
 * @param {string} report.title            e.g. "Chart of Accounts"
 * @param {string} [report.subtitle]       e.g. "1 Dec 2026 to 14 Dec 2026"
 * @param {Array<{label: string, value: string, tone?: 'good'|'bad'}>} [report.summary]  up to 4 headline figures
 * @param {Array<{heading?: string, head: string[], body: Array<Array<string>>, foot?: string[], money?: number[], widths?: object}>} report.sections
 *        `money` lists column indexes to right-align; `widths` maps column index to a width in mm.
 * @param {string} [report.note]           small print under the tables
 * @param {'portrait'|'landscape'} [report.orientation]
 * @param {string} [report.fileName]
 */
export function buildReportPdf({ title, subtitle = '', summary = [], sections = [], note = '', orientation = 'portrait' }) {
  const doc = new jsPDF({ orientation, unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const business = getBusinessDetails();
  const generated = new Date().toLocaleString(undefined, { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

  // ---- First-page header: business on the left, report on the right ----
  doc.setFillColor(...BRAND);
  doc.rect(0, 0, pageWidth, 4, 'F');
  doc.setTextColor(...INK);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(pdfText(business.name), MARGIN, 16);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED);
  const contact = [business.address, business.city, business.phone && `Phone: ${business.phone}`, business.email]
    .filter(Boolean).map(pdfText);
  doc.text(doc.splitTextToSize(contact.join('  |  '), pageWidth / 2 - MARGIN), MARGIN, 21.5);

  doc.setTextColor(...BRAND);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text(pdfText(title), pageWidth - MARGIN, 16, { align: 'right' });
  doc.setTextColor(...MUTED);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  if (subtitle) doc.text(pdfText(subtitle), pageWidth - MARGIN, 21.5, { align: 'right' });
  doc.text(`Generated ${pdfText(generated)}`, pageWidth - MARGIN, subtitle ? 26 : 21.5, { align: 'right' });

  doc.setDrawColor(...RULE);
  doc.setLineWidth(0.3);
  doc.line(MARGIN, 31, pageWidth - MARGIN, 31);
  let y = 37;

  // ---- Summary figures ----
  if (summary.length) {
    const count = Math.min(summary.length, 4);
    const gap = 4;
    const boxWidth = (pageWidth - MARGIN * 2 - gap * (count - 1)) / count;
    summary.slice(0, 4).forEach((item, index) => {
      const x = MARGIN + index * (boxWidth + gap);
      doc.setFillColor(...SOFT);
      doc.setDrawColor(...RULE);
      doc.roundedRect(x, y, boxWidth, 16, 1.5, 1.5, 'FD');
      doc.setFontSize(7.5);
      doc.setTextColor(...MUTED);
      doc.text(pdfText(item.label).toUpperCase(), x + 3.5, y + 5.5);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(...(item.tone === 'good' ? [46, 125, 50] : item.tone === 'bad' ? [198, 40, 40] : INK));
      doc.text(pdfText(item.value), x + 3.5, y + 12, { maxWidth: boxWidth - 7 });
      doc.setFont('helvetica', 'normal');
    });
    y += 23;
  }

  // ---- Tables ----
  sections.forEach((section, index) => {
    if (section.heading) {
      if (y > pageHeight - 40) { doc.addPage(); y = 22; }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(...INK);
      doc.text(pdfText(section.heading), MARGIN, y);
      doc.setFont('helvetica', 'normal');
      y += 3;
    }
    const money = section.money || [];
    const columnStyles = {};
    money.forEach((column) => { columnStyles[column] = { halign: 'right', cellWidth: 'wrap' }; });
    Object.entries(section.widths || {}).forEach(([column, width]) => { columnStyles[column] = { ...(columnStyles[column] || {}), cellWidth: width }; });
    autoTable(doc, {
      startY: y,
      head: [section.head.map(pdfText)],
      body: section.body.length ? section.body.map((row) => row.map(pdfText)) : [[{ content: 'No entries', colSpan: section.head.length, styles: { halign: 'center', textColor: MUTED, fontStyle: 'italic' } }]],
      foot: section.foot ? [section.foot.map(pdfText)] : undefined,
      showFoot: 'lastPage',
      theme: 'plain',
      margin: { left: MARGIN, right: MARGIN, top: 22, bottom: 16 },
      styles: { font: 'helvetica', fontSize: 8.5, textColor: INK, cellPadding: { top: 2.2, bottom: 2.2, left: 2.5, right: 2.5 }, lineColor: RULE, lineWidth: { bottom: 0.2 }, overflow: 'linebreak', valign: 'middle' },
      headStyles: { fillColor: BRAND, textColor: 255, fontStyle: 'bold', fontSize: 8.5, lineWidth: 0 },
      footStyles: { fillColor: [232, 240, 251], textColor: INK, fontStyle: 'bold', lineWidth: { top: 0.4 }, lineColor: BRAND },
      alternateRowStyles: { fillColor: [250, 251, 253] },
      columnStyles,
      didParseCell: (data) => {
        // Right-align money headers and totals to match their column.
        if ((data.section === 'head' || data.section === 'foot') && money.includes(data.column.index)) data.cell.styles.halign = 'right';
      },
    });
    y = doc.lastAutoTable.finalY + (index < sections.length - 1 ? 9 : 6);
  });

  if (note) {
    if (y > pageHeight - 24) { doc.addPage(); y = 22; }
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text(doc.splitTextToSize(pdfText(note), pageWidth - MARGIN * 2), MARGIN, y);
  }

  // ---- Running header (pages 2+) and footer with page numbers (all pages) ----
  const pages = doc.internal.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    if (page > 1) {
      doc.setFillColor(...BRAND);
      doc.rect(0, 0, pageWidth, 2.5, 'F');
      doc.setFontSize(8.5);
      doc.setTextColor(...MUTED);
      doc.text(pdfText(business.name), MARGIN, 11);
      doc.text(pdfText(`${title}${subtitle ? `  |  ${subtitle}` : ''}`), pageWidth - MARGIN, 11, { align: 'right' });
      doc.setDrawColor(...RULE);
      doc.line(MARGIN, 14, pageWidth - MARGIN, 14);
    }
    doc.setDrawColor(...RULE);
    doc.line(MARGIN, pageHeight - 11, pageWidth - MARGIN, pageHeight - 11);
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text('Generated with StockFlow', MARGIN, pageHeight - 6.5);
    doc.text(`Page ${page} of ${pages}`, pageWidth - MARGIN, pageHeight - 6.5, { align: 'right' });
  }

  return doc;
}

// Build the report and save it as e.g. "journal-entries-2026-12-14.pdf".
export function downloadReportPdf(report) {
  const doc = buildReportPdf(report);
  doc.save(`${safeFileName(report.fileName || report.title)}-${localDateKey(new Date())}.pdf`);
}
