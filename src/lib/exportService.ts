import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { formatDhakaDateTime } from './formatters';

export interface ReportExportOptions {
  title: string;
  fileName: string;
  dateRange?: string;
  columns: string[];
  rows: (string | number)[][];
  totalsRow?: (string | number)[];
}

export function exportToExcel(opts: ReportExportOptions): void {
  const headerBlock: (string | number)[][] = [
    ['Friends Forever Association (FFA-17)'],
    ['SSC Batch 2017 · Together in Friendship, United for Humanity'],
    [opts.title],
    [`Date Range: ${opts.dateRange || 'All Time'} | Generated (Asia/Dhaka): ${formatDhakaDateTime(new Date())}`],
    [],
    opts.columns,
  ];

  const body = [...opts.rows];
  if (opts.totalsRow) {
    body.push(opts.totalsRow);
  }

  const ws = XLSX.utils.aoa_to_sheet([...headerBlock, ...body]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Report');
  XLSX.writeFile(wb, `${opts.fileName}.xlsx`);
}

export function exportToCSV(opts: ReportExportOptions): void {
  const lines: string[] = [];
  const escape = (v: string | number) => {
    const s = String(v ?? '');
    return `"${s.replace(/"/g, '""')}"`;
  };
  lines.push([escape('Friends Forever Association (FFA-17) - SSC Batch 2017')].join(','));
  lines.push([escape(opts.title)].join(','));
  lines.push([escape(`Date Range: ${opts.dateRange || 'All Time'} | Generated: ${formatDhakaDateTime(new Date())}`)].join(','));
  lines.push(opts.columns.map(escape).join(','));
  for (const row of opts.rows) {
    lines.push(row.map(escape).join(','));
  }
  if (opts.totalsRow) {
    lines.push(opts.totalsRow.map(escape).join(','));
  }
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${opts.fileName}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportToPDF(opts: ReportExportOptions): void {
  const doc = new jsPDF({ orientation: opts.columns.length > 6 ? 'landscape' : 'portrait', unit: 'pt', format: 'a4' });

  doc.setFillColor(7, 91, 67);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 72, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.text('Friends Forever Association (FFA-17)', 40, 30);

  doc.setFontSize(10);
  doc.setTextColor(217, 182, 91);
  doc.text('SSC Batch 2017 · Together in Friendship, United for Humanity', 40, 48);

  doc.setTextColor(23, 45, 37);
  doc.setFontSize(13);
  doc.text(opts.title, 40, 96);

  doc.setFontSize(9);
  doc.setTextColor(90, 110, 102);
  doc.text(
    `Date Range: ${opts.dateRange || 'All Time'}   |   Generated (Asia/Dhaka): ${formatDhakaDateTime(new Date())}`,
    40,
    112
  );

  const tableBody = [...opts.rows];
  if (opts.totalsRow) {
    tableBody.push(opts.totalsRow);
  }

  autoTable(doc, {
    startY: 126,
    head: [opts.columns],
    body: tableBody,
    styles: {
      fontSize: 8.5,
      cellPadding: 6,
      textColor: [23, 45, 37],
    },
    headStyles: {
      fillColor: [7, 91, 67],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [243, 247, 244],
    },
    didParseCell: (data) => {
      if (opts.totalsRow && data.row.index === tableBody.length - 1) {
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.fillColor = [230, 242, 236];
      }
    },
  });

  doc.save(`${opts.fileName}.pdf`);
}

export function buildReportBlob(
  opts: ReportExportOptions,
  format: 'pdf' | 'xlsx' | 'csv'
): { blob: Blob; fileName: string; mimeType: string } {
  if (format === 'csv') {
    const lines: string[] = [];
    const escape = (v: string | number) => {
      const s = String(v ?? '');
      return `"${s.replace(/"/g, '""')}"`;
    };
    lines.push([escape('Friends Forever Association (FFA-17) - SSC Batch 2017')].join(','));
    lines.push([escape(opts.title)].join(','));
    lines.push([escape(`Date Range: ${opts.dateRange || 'All Time'} | Generated: ${formatDhakaDateTime(new Date())}`)].join(','));
    lines.push(opts.columns.map(escape).join(','));
    for (const row of opts.rows) {
      lines.push(row.map(escape).join(','));
    }
    if (opts.totalsRow) {
      lines.push(opts.totalsRow.map(escape).join(','));
    }
    return {
      blob: new Blob([lines.join('\n')], { type: 'text/csv' }),
      fileName: `${opts.fileName}.csv`,
      mimeType: 'text/csv',
    };
  }

  if (format === 'xlsx') {
    const headerBlock: (string | number)[][] = [
      ['Friends Forever Association (FFA-17)'],
      ['SSC Batch 2017 · Together in Friendship, United for Humanity'],
      [opts.title],
      [`Date Range: ${opts.dateRange || 'All Time'} | Generated (Asia/Dhaka): ${formatDhakaDateTime(new Date())}`],
      [],
      opts.columns,
    ];
    const body = [...opts.rows];
    if (opts.totalsRow) body.push(opts.totalsRow);
    const ws = XLSX.utils.aoa_to_sheet([...headerBlock, ...body]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Report');
    const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
    const mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    return {
      blob: new Blob([out], { type: mimeType }),
      fileName: `${opts.fileName}.xlsx`,
      mimeType,
    };
  }

  const doc = new jsPDF({
    orientation: opts.columns.length > 6 ? 'landscape' : 'portrait',
    unit: 'pt',
    format: 'a4',
  });
  doc.setFillColor(7, 91, 67);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 72, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.text('Friends Forever Association (FFA-17)', 40, 30);
  doc.setFontSize(10);
  doc.setTextColor(217, 182, 91);
  doc.text('SSC Batch 2017 · Together in Friendship, United for Humanity', 40, 48);
  doc.setTextColor(23, 45, 37);
  doc.setFontSize(13);
  doc.text(opts.title, 40, 96);
  doc.setFontSize(9);
  doc.setTextColor(90, 110, 102);
  doc.text(
    `Date Range: ${opts.dateRange || 'All Time'}   |   Generated (Asia/Dhaka): ${formatDhakaDateTime(new Date())}`,
    40,
    112
  );
  const tableBody = [...opts.rows];
  if (opts.totalsRow) tableBody.push(opts.totalsRow);
  autoTable(doc, {
    startY: 126,
    head: [opts.columns],
    body: tableBody,
    styles: { fontSize: 8.5, cellPadding: 6, textColor: [23, 45, 37] },
    headStyles: { fillColor: [7, 91, 67], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [243, 247, 244] },
    didParseCell: (data) => {
      if (opts.totalsRow && data.row.index === tableBody.length - 1) {
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.fillColor = [230, 242, 236];
      }
    },
  });
  return {
    blob: doc.output('blob'),
    fileName: `${opts.fileName}.pdf`,
    mimeType: 'application/pdf',
  };
}

