/**
 * Pure JavaScript zero-dependency PDF 1.4 generator for single-entry records.
 * Downloads a crisp, formatted A4 PDF directly in the browser.
 */

const sanitizePDFText = (str) =>
  String(str ?? '')
    .replace(/\r?\n/g, ' ')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');

const wrapText = (text, maxChars = 62) => {
  const clean = String(text ?? 'N/A').replace(/\s+/g, ' ').trim() || 'N/A';
  const words = clean.split(' ');
  const lines = [];
  let current = '';

  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : ['N/A'];
};

export function downloadRecordPDF({ title, subtitle, row, columns, filename }) {
  const pageWidth = 595.28; // A4 width in pt
  const pageHeight = 841.89; // A4 height in pt
  const marginX = 40;
  const contentWidth = pageWidth - marginX * 2;
  const labelColWidth = 155;
  const valueColWidth = contentWidth - labelColWidth;

  const ops = [];

  // Top dark navy header banner
  ops.push('0.06 0.09 0.16 rg');
  ops.push(`0 ${pageHeight - 92} ${pageWidth} 92 re f`);

  // Accent cobalt bar under header
  ops.push('0.11 0.31 0.85 rg');
  ops.push(`0 ${pageHeight - 96} ${pageWidth} 4 re f`);

  // Title text (white, bold)
  ops.push('1 1 1 rg');
  ops.push('BT');
  ops.push('/F2 18 Tf');
  ops.push(`${marginX} ${pageHeight - 44} Td`);
  ops.push(`(${sanitizePDFText(title || 'Official Record')}) Tj`);
  ops.push('ET');

  // Subtitle + timestamp
  ops.push('0.80 0.86 0.96 rg');
  ops.push('BT');
  ops.push('/F1 10 Tf');
  ops.push(`${marginX} ${pageHeight - 66} Td`);
  ops.push(`(${sanitizePDFText(subtitle || 'Crime Management System — Record Summary')}) Tj`);
  ops.push('ET');

  ops.push('0.70 0.78 0.90 rg');
  ops.push('BT');
  ops.push('/F1 9 Tf');
  ops.push(`${marginX} ${pageHeight - 82} Td`);
  ops.push(`(${sanitizePDFText(`Generated on: ${new Date().toLocaleString()}`)}) Tj`);
  ops.push('ET');

  // Key-value table
  let y = pageHeight - 122;
  const lineHeight = 14;
  const padY = 8;

  columns.forEach((col, index) => {
    const rawValue = typeof col.value === 'function' ? col.value(row) : row[col.key];
    const displayValue = rawValue === null || rawValue === undefined || String(rawValue).trim() === ''
      ? '—'
      : String(rawValue);
    const wrapped = wrapText(displayValue, 60);
    const rowHeight = Math.max(28, wrapped.length * lineHeight + padY * 2);

    // Stop before overlapping footer
    if (y - rowHeight < 60) return;

    // Alternating row background
    if (index % 2 === 0) {
      ops.push('0.97 0.98 0.99 rg');
    } else {
      ops.push('1 1 1 rg');
    }
    ops.push(`${marginX} ${y - rowHeight} ${contentWidth} ${rowHeight} re f`);

    // Cell borders
    ops.push('0.82 0.86 0.90 RG');
    ops.push('0.6 w');
    ops.push(`${marginX} ${y - rowHeight} ${contentWidth} ${rowHeight} re S`);
    ops.push(`${marginX + labelColWidth} ${y - rowHeight} m ${marginX + labelColWidth} ${y} l S`);

    // Label text (bold slate)
    ops.push('0.28 0.34 0.42 rg');
    ops.push('BT');
    ops.push('/F2 9.5 Tf');
    ops.push(`${marginX + 10} ${y - padY - 9} Td`);
    ops.push(`(${sanitizePDFText(col.label.toUpperCase())}) Tj`);
    ops.push('ET');

    // Value text (regular dark navy)
    ops.push('0.06 0.09 0.16 rg');
    wrapped.forEach((line, li) => {
      ops.push('BT');
      ops.push('/F1 10 Tf');
      ops.push(`${marginX + labelColWidth + 10} ${y - padY - 9 - li * lineHeight} Td`);
      ops.push(`(${sanitizePDFText(line)}) Tj`);
      ops.push('ET');
    });

    y -= rowHeight;
  });

  // Footer rule and text
  ops.push('0.82 0.86 0.90 RG');
  ops.push('0.6 w');
  ops.push(`${marginX} 44 m ${pageWidth - marginX} 44 l S`);

  ops.push('0.39 0.45 0.55 rg');
  ops.push('BT');
  ops.push('/F1 8.5 Tf');
  ops.push(`${marginX} 30 Td`);
  ops.push('(@2026 Crime Management System — Made by Pritam Rangari) Tj');
  ops.push('ET');

  const streamContent = ops.join('\n');
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj',
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>\nendobj`,
    `4 0 obj\n<< /Length ${streamContent.length} >>\nstream\n${streamContent}\nendstream\nendobj`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj',
    '6 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += `${obj}\n`;
  }

  const xrefStart = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;

  const blob = new Blob([pdf], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
