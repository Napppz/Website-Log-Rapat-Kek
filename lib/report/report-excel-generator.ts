import ExcelJS from 'exceljs';
import { ReportSummaryResult, formatWibDateIndo } from './report-service';

function toExcelDate(isoDateStr: string): Date | string {
  if (!isoDateStr) return '-';
  const parts = isoDateStr.split('-');
  if (parts.length < 3) return isoDateStr;
  const y = Number(parts[0]);
  const m = Number(parts[1]) - 1;
  const d = Number(parts[2]);
  if (isNaN(y) || isNaN(m) || isNaN(d)) return isoDateStr;
  return new Date(Date.UTC(y, m, d));
}

const PERIOD_TYPE_LABEL: Record<string, string> = {
  WEEK: 'Mingguan',
  MONTH: 'Bulanan',
  QUARTER: 'Triwulan / Kuartal',
  SEMESTER: 'Semester',
  YEAR: 'Tahunan',
  ALL: 'Semua Waktu (Kumulatif)',
  CUSTOM: 'Rentang Tanggal Kustom',
};

export async function generateReportExcel(
  data: ReportSummaryResult
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Aktivitas Biro 3 — Sekretariat Dewan Nasional KEK RI';
  workbook.lastModifiedBy = 'Aktivitas Biro 3 — Sekretariat Dewan Nasional KEK RI';
  workbook.created = new Date();
  workbook.modified = new Date();

  // Brand Palette (Teal KEK Biro 3 + Slate Executive)
  const HEADER_FILL: ExcelJS.Fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF1E6B7B' },
  };

  const SUBHEADER_FILL: ExcelJS.Fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFF0F8FA' },
  };

  const TOTAL_FILL: ExcelJS.Fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFFEF3C7' },
  };

  const ZEBRA_FILL: ExcelJS.Fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFF8FAFC' },
  };

  const THIN_BORDER: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  };

  const DOUBLE_BOTTOM_BORDER: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    bottom: { style: 'double', color: { argb: 'FF78350F' } },
    right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  };

  const printedDateIndo = formatWibDateIndo(new Date(), true);

  // ═══════════════════════════════════════════════════════════════════════════
  // SHEET 1: RINGKASAN
  // ═══════════════════════════════════════════════════════════════════════════
  const s1 = workbook.addWorksheet('Ringkasan', {
    views: [{ showGridLines: true }],
  });

  s1.mergeCells('B2:E2');
  const titleCell = s1.getCell('B2');
  titleCell.value = 'LAPORAN AKTIVITAS KEGIATAN & TINDAK LANJUT BIRO 3';
  titleCell.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FF0F172A' } };

  s1.mergeCells('B3:E3');
  const subCell = s1.getCell('B3');
  subCell.value =
    'BIRO INVESTASI, KERJA SAMA, DAN KOMUNIKASI — DEWAN NASIONAL KEK REPUBLIK INDONESIA';
  subCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF1E6B7B' } };

  // Metadata block
  s1.getCell('B5').value = 'Parameter Laporan';
  s1.getCell('B5').font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF1E293B' } };

  const metaRows: Array<[string, string]> = [
    ['Tipe Periode', PERIOD_TYPE_LABEL[data.period.period] || data.period.period],
    ['Periode / Rentang Tanggal', data.period.label],
    ['Tahun Terpilih', String(data.selectedYear)],
    ['Filter Tim Kerja', data.teamName || 'Semua Tim Kerja'],
    ['Tanggal Cetak (WIB)', printedDateIndo],
  ];

  metaRows.forEach((r, idx) => {
    const rowNum = 6 + idx;
    const labelCell = s1.getCell(`B${rowNum}`);
    const valCell = s1.getCell(`C${rowNum}`);
    s1.mergeCells(`C${rowNum}:D${rowNum}`);

    labelCell.value = r[0];
    labelCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF475569' } };
    labelCell.fill = SUBHEADER_FILL;
    labelCell.border = THIN_BORDER;
    labelCell.alignment = { vertical: 'middle', horizontal: 'left' };

    valCell.value = r[1];
    valCell.font = { name: 'Calibri', size: 10, bold: idx === 1 || idx === 3, color: { argb: 'FF0F172A' } };
    valCell.border = THIN_BORDER;
    s1.getCell(`D${rowNum}`).border = THIN_BORDER;
    valCell.alignment = { vertical: 'middle', horizontal: 'left' };
    s1.getRow(rowNum).height = 20;
  });

  // KPI Block
  const kpiStartRow = 12;
  s1.getCell(`B${kpiStartRow}`).value = 'Indikator Kinerja Utama (KPI)';
  s1.getCell(`B${kpiStartRow}`).font = {
    name: 'Calibri',
    size: 11,
    bold: true,
    color: { argb: 'FF1E293B' },
  };

  s1.getCell(`B${kpiStartRow + 1}`).value = 'Indikator';
  s1.getCell(`C${kpiStartRow + 1}`).value = 'Nilai';
  s1.getCell(`D${kpiStartRow + 1}`).value = 'Satuan / Keterangan';
  s1.getRow(kpiStartRow + 1).height = 24;

  ['B', 'C', 'D'].forEach((col) => {
    const c = s1.getCell(`${col}${kpiStartRow + 1}`);
    c.fill = HEADER_FILL;
    c.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    c.alignment = { vertical: 'middle', horizontal: col === 'B' ? 'left' : 'center' };
    c.border = THIN_BORDER;
  });

  const kpiData: Array<[string, number, string, 'pct' | 'danger' | 'success' | 'normal']> = [
    ['Total Kegiatan Diselenggarakan', data.kpi.totalMeetings, 'Kegiatan', 'normal'],
    ['Kegiatan Selesai', data.kpi.meetingsSelesai, 'Kegiatan Tuntas', 'success'],
    ['Kegiatan Dalam Proses', data.kpi.meetingsDalamProses, 'Kegiatan Berjalan', 'normal'],
    ['Kegiatan Belum Dimulai', data.kpi.meetingsBelumDimulai, 'Kegiatan Terjadwal', 'normal'],
    ['Total Butir Tindak Lanjut', data.kpi.totalActionItems, 'Butir Rekomendasi / Pekerjaan', 'normal'],
    ['Tindak Lanjut Selesai (Completed)', data.kpi.completedActionItems, 'Butir Terselesaikan', 'success'],
    ['Tindak Lanjut Berjalan (In Progress)', data.kpi.inProgressActionItems, 'Butir Dalam Pengerjaan', 'normal'],
    ['Tindak Lanjut Menunggu (Pending)', data.kpi.pendingActionItems, 'Butir Belum Dimulai', 'normal'],
    ['Tindak Lanjut Terlambat (Overdue)', data.kpi.overdueActionItems, 'Butir Melewati Tenggat', 'danger'],
    ['Tingkat Penyelesaian (Completion Rate)', data.kpi.completionRate / 100, 'Persentase Penyelesaian Tindak Lanjut', 'pct'],
    ['Kegiatan dengan Catatan Resmi', data.kpi.meetingsWithMinutes, `${data.kpi.minutesCompletionRate}% dari total kegiatan`, 'normal'],
    ['Kegiatan Belum Ada Catatan', data.kpi.meetingsWithoutMinutes, 'Menunggu Pengisian Catatan', 'normal'],
  ];

  kpiData.forEach((row, idx) => {
    const curR = kpiStartRow + 2 + idx;
    s1.getRow(curR).height = 20;
    s1.getCell(`B${curR}`).value = row[0];
    s1.getCell(`C${curR}`).value = row[1];
    s1.getCell(`D${curR}`).value = row[2];

    const bg = idx % 2 === 0 ? undefined : ZEBRA_FILL;
    ['B', 'C', 'D'].forEach((col) => {
      const cell = s1.getCell(`${col}${curR}`);
      cell.border = THIN_BORDER;
      cell.font = { name: 'Calibri', size: 10 };
      if (bg) cell.fill = bg;
    });

    s1.getCell(`B${curR}`).alignment = { vertical: 'middle', horizontal: 'left' };
    s1.getCell(`C${curR}`).alignment = { vertical: 'middle', horizontal: 'center' };
    s1.getCell(`D${curR}`).alignment = { vertical: 'middle', horizontal: 'left' };

    const style = row[3];
    if (style === 'pct') {
      s1.getCell(`C${curR}`).numFmt = '0.0%';
      s1.getCell(`C${curR}`).font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF059669' } };
    } else if (style === 'danger' && row[1] > 0) {
      s1.getCell(`C${curR}`).font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFDC2626' } };
    } else if (style === 'success' && row[1] > 0) {
      s1.getCell(`C${curR}`).font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF059669' } };
    }
  });

  s1.getColumn('A').width = 4;
  s1.getColumn('B').width = 38;
  s1.getColumn('C').width = 22;
  s1.getColumn('D').width = 38;

  // ═══════════════════════════════════════════════════════════════════════════
  // SHEET 2: REKAP PER TIM
  // ═══════════════════════════════════════════════════════════════════════════
  const sTeam = workbook.addWorksheet('Rekap Per Tim', {
    views: [{ state: 'frozen', ySplit: 3, showGridLines: true }],
  });

  sTeam.mergeCells('A1:L1');
  const sTeamTitle = sTeam.getCell('A1');
  sTeamTitle.value = `REKAPITULASI KINERJA PER TIM KERJA — ${data.period.label.toUpperCase()}`;
  sTeamTitle.font = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FF0F172A' } };
  sTeam.getRow(1).height = 24;

  const teamHeaders = [
    'Kode Tim',
    'Nama Tim Kerja',
    'Total Kegiatan',
    'Keg. Selesai',
    'Keg. Proses',
    'Keg. Belum Mulai',
    'Total Tindak Lanjut',
    'TL Selesai',
    'TL Berjalan',
    'TL Menunggu',
    'TL Terlambat',
    'Tingkat Penyelesaian',
  ];

  const teamHeaderRow = sTeam.getRow(3);
  teamHeaderRow.values = teamHeaders;
  teamHeaderRow.height = 26;

  teamHeaders.forEach((_, idx) => {
    const colNum = idx + 1;
    const c = teamHeaderRow.getCell(colNum);
    c.fill = HEADER_FILL;
    c.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    c.alignment = {
      vertical: 'middle',
      horizontal: colNum === 2 ? 'left' : 'center',
      wrapText: true,
    };
    c.border = THIN_BORDER;
  });

  const teamRows = data.teamSummary || [];
  sTeam.autoFilter = {
    from: { row: 3, column: 1 },
    to: { row: Math.max(4, 3 + teamRows.length), column: 12 },
  };

  teamRows.forEach((t, idx) => {
    const rowNum = 4 + idx;
    const row = sTeam.getRow(rowNum);
    row.height = 21;
    row.values = [
      t.code,
      t.name,
      t.totalMeetings,
      t.meetingsSelesai,
      t.meetingsDalamProses,
      t.meetingsBelumDimulai,
      t.totalActionItems,
      t.completed,
      t.inProgress,
      t.pending,
      t.overdue,
      t.completionRate / 100,
    ];

    const bg = idx % 2 === 0 ? undefined : ZEBRA_FILL;
    for (let c = 1; c <= 12; c++) {
      const cell = row.getCell(c);
      cell.border = THIN_BORDER;
      cell.font = { name: 'Calibri', size: 10, bold: c === 1 || c === 2 };
      cell.alignment = { vertical: 'middle', horizontal: c === 2 ? 'left' : 'center' };
      if (bg) cell.fill = bg;
    }

    row.getCell(12).numFmt = '0.0%';
    if (t.overdue > 0) {
      row.getCell(11).font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFDC2626' } };
    }
    if (t.completionRate > 0) {
      row.getCell(12).font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF059669' } };
    }
  });

  // Team Total Row
  const teamTotalRowNum = 4 + teamRows.length;
  const ttRow = sTeam.getRow(teamTotalRowNum);
  ttRow.height = 23;
  ttRow.values = [
    'TOTAL',
    data.teamTotalRow.name,
    data.teamTotalRow.totalMeetings,
    data.teamTotalRow.meetingsSelesai,
    data.teamTotalRow.meetingsDalamProses,
    data.teamTotalRow.meetingsBelumDimulai,
    data.teamTotalRow.totalActionItems,
    data.teamTotalRow.completed,
    data.teamTotalRow.inProgress,
    data.teamTotalRow.pending,
    data.teamTotalRow.overdue,
    data.teamTotalRow.completionRate / 100,
  ];

  for (let c = 1; c <= 12; c++) {
    const cell = ttRow.getCell(c);
    cell.fill = TOTAL_FILL;
    cell.border = DOUBLE_BOTTOM_BORDER;
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF78350F' } };
    cell.alignment = { vertical: 'middle', horizontal: c === 2 ? 'left' : 'center' };
  }
  ttRow.getCell(12).numFmt = '0.0%';

  const teamColWidths = [12, 28, 14, 13, 13, 15, 17, 12, 12, 13, 13, 18];
  teamColWidths.forEach((w, idx) => {
    sTeam.getColumn(idx + 1).width = w;
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // SHEET 3: REKAP PER TAHUN
  // ═══════════════════════════════════════════════════════════════════════════
  const sYear = workbook.addWorksheet('Rekap Per Tahun', {
    views: [{ state: 'frozen', ySplit: 3, showGridLines: true }],
  });

  sYear.mergeCells('A1:K1');
  const sYearTitle = sYear.getCell('A1');
  sYearTitle.value = `REKAPITULASI KINERJA PER TAHUN — ${data.teamName.toUpperCase()}`;
  sYearTitle.font = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FF0F172A' } };
  sYear.getRow(1).height = 24;

  const yearHeaders = [
    'Tahun',
    'Total Kegiatan',
    'Keg. Selesai',
    'Keg. Proses',
    'Keg. Belum Mulai',
    'Total Tindak Lanjut',
    'TL Selesai',
    'TL Berjalan',
    'TL Menunggu',
    'TL Terlambat',
    'Tingkat Penyelesaian',
  ];

  const yearHeaderRow = sYear.getRow(3);
  yearHeaderRow.values = yearHeaders;
  yearHeaderRow.height = 26;

  yearHeaders.forEach((_, idx) => {
    const colNum = idx + 1;
    const c = yearHeaderRow.getCell(colNum);
    c.fill = HEADER_FILL;
    c.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    c.alignment = {
      vertical: 'middle',
      horizontal: colNum === 1 ? 'left' : 'center',
      wrapText: true,
    };
    c.border = THIN_BORDER;
  });

  const yearRows = data.yearlySummary || [];
  sYear.autoFilter = {
    from: { row: 3, column: 1 },
    to: { row: Math.max(4, 3 + yearRows.length), column: 11 },
  };

  yearRows.forEach((y, idx) => {
    const rowNum = 4 + idx;
    const row = sYear.getRow(rowNum);
    row.height = 21;
    row.values = [
      y.label,
      y.totalMeetings,
      y.meetingsSelesai,
      y.meetingsDalamProses,
      y.meetingsBelumDimulai,
      y.totalActionItems,
      y.completed,
      y.inProgress,
      y.pending,
      y.overdue,
      y.completionRate / 100,
    ];

    const bg = idx % 2 === 0 ? undefined : ZEBRA_FILL;
    for (let c = 1; c <= 11; c++) {
      const cell = row.getCell(c);
      cell.border = THIN_BORDER;
      cell.font = { name: 'Calibri', size: 10, bold: c === 1 };
      cell.alignment = { vertical: 'middle', horizontal: c === 1 ? 'left' : 'center' };
      if (bg) cell.fill = bg;
    }

    row.getCell(11).numFmt = '0.0%';
    if (y.overdue > 0) {
      row.getCell(10).font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFDC2626' } };
    }
    if (y.completionRate > 0) {
      row.getCell(11).font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF059669' } };
    }
  });

  const yearTotalRowNum = 4 + yearRows.length;
  const ytRow = sYear.getRow(yearTotalRowNum);
  ytRow.height = 23;
  ytRow.values = [
    data.yearlyTotalRow.label,
    data.yearlyTotalRow.totalMeetings,
    data.yearlyTotalRow.meetingsSelesai,
    data.yearlyTotalRow.meetingsDalamProses,
    data.yearlyTotalRow.meetingsBelumDimulai,
    data.yearlyTotalRow.totalActionItems,
    data.yearlyTotalRow.completed,
    data.yearlyTotalRow.inProgress,
    data.yearlyTotalRow.pending,
    data.yearlyTotalRow.overdue,
    data.yearlyTotalRow.completionRate / 100,
  ];

  for (let c = 1; c <= 11; c++) {
    const cell = ytRow.getCell(c);
    cell.fill = TOTAL_FILL;
    cell.border = DOUBLE_BOTTOM_BORDER;
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF78350F' } };
    cell.alignment = { vertical: 'middle', horizontal: c === 1 ? 'left' : 'center' };
  }
  ytRow.getCell(11).numFmt = '0.0%';

  const yearColWidths = [20, 15, 13, 13, 15, 17, 12, 12, 13, 13, 18];
  yearColWidths.forEach((w, idx) => {
    sYear.getColumn(idx + 1).width = w;
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // SHEET 4: REKAP PER PERIODE (TREN)
  // ═══════════════════════════════════════════════════════════════════════════
  const s3 = workbook.addWorksheet('Rekap Per Periode', {
    views: [{ state: 'frozen', ySplit: 3, showGridLines: true }],
  });

  s3.mergeCells('A1:E1');
  const s3Title = s3.getCell('A1');
  s3Title.value = `RINCIAN AKTIVITAS PER PERIODE — ${data.period.label.toUpperCase()} (${data.teamName.toUpperCase()})`;
  s3Title.font = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FF0F172A' } };
  s3.getRow(1).height = 24;

  const s3Headers = [
    'Bagian Periode',
    'Total Kegiatan',
    'Total Tindak Lanjut',
    'Selesai',
    'Terlambat',
  ];

  const s3HeaderRow = s3.getRow(3);
  s3HeaderRow.values = s3Headers;
  s3HeaderRow.height = 24;

  s3Headers.forEach((_, idx) => {
    const colNum = idx + 1;
    const c = s3HeaderRow.getCell(colNum);
    c.fill = HEADER_FILL;
    c.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    c.alignment = { vertical: 'middle', horizontal: colNum === 1 ? 'left' : 'center' };
    c.border = THIN_BORDER;
  });

  s3.autoFilter = {
    from: { row: 3, column: 1 },
    to: { row: Math.max(4, 3 + data.trend.length), column: 5 },
  };

  let trendMeetingsSum = 0;
  let trendItemsSum = 0;
  let trendCompletedSum = 0;
  let trendOverdueSum = 0;

  data.trend.forEach((tr, idx) => {
    trendMeetingsSum += tr.totalMeetings;
    trendItemsSum += tr.totalActionItems;
    trendCompletedSum += tr.completed;
    trendOverdueSum += tr.overdue;

    const rowNum = 4 + idx;
    const row = s3.getRow(rowNum);
    row.height = 20;
    const labelFull = tr.subLabel ? `${tr.label} (${tr.subLabel})` : tr.label;
    row.values = [
      labelFull,
      tr.totalMeetings,
      tr.totalActionItems,
      tr.completed,
      tr.overdue,
    ];

    const bg = idx % 2 === 0 ? undefined : ZEBRA_FILL;
    for (let c = 1; c <= 5; c++) {
      const cell = row.getCell(c);
      cell.border = THIN_BORDER;
      cell.font = { name: 'Calibri', size: 10 };
      cell.alignment = { vertical: 'middle', horizontal: c === 1 ? 'left' : 'center' };
      if (bg) cell.fill = bg;
    }

    if (tr.overdue > 0) {
      row.getCell(5).font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFDC2626' } };
    }
  });

  const trendTotalRowNum = 4 + data.trend.length;
  const trTotalRow = s3.getRow(trendTotalRowNum);
  trTotalRow.height = 22;
  trTotalRow.values = [
    'TOTAL PERIODE',
    trendMeetingsSum,
    trendItemsSum,
    trendCompletedSum,
    trendOverdueSum,
  ];
  for (let c = 1; c <= 5; c++) {
    const cell = trTotalRow.getCell(c);
    cell.fill = TOTAL_FILL;
    cell.border = DOUBLE_BOTTOM_BORDER;
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF78350F' } };
    cell.alignment = { vertical: 'middle', horizontal: c === 1 ? 'left' : 'center' };
  }

  s3.getColumn(1).width = 30;
  s3.getColumn(2).width = 16;
  s3.getColumn(3).width = 20;
  s3.getColumn(4).width = 16;
  s3.getColumn(5).width = 16;

  // ═══════════════════════════════════════════════════════════════════════════
  // SHEET 5: DAFTAR KEGIATAN
  // ═══════════════════════════════════════════════════════════════════════════
  const s4 = workbook.addWorksheet('Daftar Kegiatan', {
    views: [{ state: 'frozen', ySplit: 3, showGridLines: true }],
  });

  s4.mergeCells('A1:I1');
  const s4Title = s4.getCell('A1');
  s4Title.value = `DAFTAR KEGIATAN — ${data.period.label.toUpperCase()} (${data.teamName.toUpperCase()})`;
  s4Title.font = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FF0F172A' } };
  s4.getRow(1).height = 24;

  const s4Headers = [
    'No',
    'Nomor Kegiatan',
    'Judul Kegiatan',
    'Tanggal',
    'Tim Kerja',
    'Status Kegiatan',
    'PIC',
    'Catatan',
    'Tindak Lanjut',
  ];

  const s4HeaderRow = s4.getRow(3);
  s4HeaderRow.values = s4Headers;
  s4HeaderRow.height = 24;

  s4Headers.forEach((_, idx) => {
    const colNum = idx + 1;
    const c = s4HeaderRow.getCell(colNum);
    c.fill = HEADER_FILL;
    c.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    c.alignment = {
      vertical: 'middle',
      horizontal: colNum === 2 || colNum === 3 || colNum === 7 ? 'left' : 'center',
    };
    c.border = THIN_BORDER;
  });

  s4.autoFilter = {
    from: { row: 3, column: 1 },
    to: { row: Math.max(4, 3 + data.meetings.length), column: 9 },
  };

  data.meetings.forEach((m, idx) => {
    const rowNum = 4 + idx;
    const row = s4.getRow(rowNum);
    row.height = 22;

    const excelDate = toExcelDate(m.date);
    const tlText =
      m.totalActionItems > 0
        ? `${m.completedActionItems}/${m.totalActionItems} Selesai`
        : '0 item';

    row.values = [
      idx + 1,
      m.meetingNumber,
      m.title,
      excelDate,
      `${m.teamName} (${m.teamCode})`,
      m.progressStatus,
      m.picName || '-',
      m.statusNotulen,
      tlText,
    ];

    const bg = idx % 2 === 0 ? undefined : ZEBRA_FILL;
    for (let c = 1; c <= 9; c++) {
      const cell = row.getCell(c);
      cell.border = THIN_BORDER;
      cell.font = { name: 'Calibri', size: 10 };
      cell.alignment = {
        vertical: 'middle',
        horizontal:
          c === 2 || c === 3 || c === 5 || c === 7 ? 'left' : 'center',
        wrapText: c === 3 || c === 7,
      };
      if (bg) cell.fill = bg;
    }

    if (excelDate instanceof Date) {
      row.getCell(4).numFmt = 'DD/MM/YYYY';
    }

    if (m.progressStatus === 'Selesai') {
      row.getCell(6).font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF059669' } };
    } else if (m.progressStatus === 'Dalam Proses') {
      row.getCell(6).font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF2563EB' } };
    } else {
      row.getCell(6).font = { name: 'Calibri', size: 10, color: { argb: 'FF64748B' } };
    }

    if (m.hasMinutes) {
      row.getCell(8).font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF059669' } };
    } else {
      row.getCell(8).font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFDC2626' } };
    }
  });

  s4.getColumn(1).width = 7;
  s4.getColumn(2).width = 22;
  s4.getColumn(3).width = 46;
  s4.getColumn(4).width = 14;
  s4.getColumn(5).width = 26;
  s4.getColumn(6).width = 16;
  s4.getColumn(7).width = 24;
  s4.getColumn(8).width = 16;
  s4.getColumn(9).width = 16;

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
