import { prisma } from '@/lib/prisma';
import { Prisma } from '@prisma/client';
import { computeActionItemStatus } from '@/lib/validations/action-item';
import { normalizeProgressStatus, mapStatusToProgress } from '@/lib/meeting-status';
import { syncAutoStartedMeetings, syncAutoCompletedMeetings } from '@/lib/db-service';
import {
  ReportQueryInput,
  ReportPeriod,
  OFFICIAL_REPORT_BIROS,
  OfficialBiroCode,
} from '@/lib/validations/report';

export interface PeriodResolution {
  period: ReportPeriod;
  year: number;
  month?: number;
  quarter?: number;
  semester?: number;
  startDate: Date;
  endDate: Date;
  startDateIso: string; // YYYY-MM-DD in WIB
  endDateIso: string; // YYYY-MM-DD in WIB
  label: string;
}

export interface KpiSummary {
  totalMeetings: number;
  meetingsSelesai: number;
  meetingsDalamProses: number;
  meetingsBelumDimulai: number;
  totalActionItems: number;
  completedActionItems: number;
  inProgressActionItems: number;
  pendingActionItems: number;
  overdueActionItems: number;
  completionRate: number; // 0 - 100
  meetingsWithMinutes: number;
  meetingsWithoutMinutes: number;
  minutesCompletionRate: number; // 0 - 100
  deadlineInPeriodCount: number;
  deadlineOverdueCount: number;
}

export interface BiroStatItem {
  code: OfficialBiroCode;
  name: string;
  shortName: string;
  totalMeetings: number;
  totalActionItems: number;
  completed: number;
  inProgress: number;
  pending: number;
  overdue: number;
  completionRate: number;
}

export interface TeamStatItem {
  id: string;
  code: string;
  name: string;
  totalMeetings: number;
  meetingsSelesai: number;
  meetingsDalamProses: number;
  meetingsBelumDimulai: number;
  totalActionItems: number;
  completed: number;
  inProgress: number;
  pending: number;
  overdue: number;
  completionRate: number;
}

export interface YearStatItem {
  year: number;
  label: string;
  totalMeetings: number;
  meetingsSelesai: number;
  meetingsDalamProses: number;
  meetingsBelumDimulai: number;
  totalActionItems: number;
  completed: number;
  inProgress: number;
  pending: number;
  overdue: number;
  completionRate: number;
}

export interface TrendPoint {
  key: string;
  label: string;
  subLabel?: string;
  totalMeetings: number;
  totalActionItems: number;
  completed: number;
  overdue: number;
}

export interface MeetingReportItem {
  id: string;
  meetingNumber: string;
  title: string;
  date: string;
  formattedDate: string;
  biroCode: string;
  biroName: string;
  teamCode: string;
  teamName: string;
  progressStatus: string;
  picName: string;
  location: string;
  hasMinutes: boolean;
  statusNotulen: 'Tersedia' | 'Belum tersedia';
  totalActionItems: number;
  completedActionItems: number;
}

export interface AvailableReportTeam {
  id: string;
  code: string;
  name: string;
}

export interface ReportSummaryResult {
  period: PeriodResolution;
  biro: string; // ALL or specific
  team: string; // ALL or specific team code
  teamName: string;
  selectedYear: number;
  availableYears: number[];
  availableTeams: AvailableReportTeam[];
  kpi: KpiSummary;
  teamSummary: TeamStatItem[];
  teamTotalRow: TeamStatItem;
  yearlySummary: YearStatItem[];
  yearlyTotalRow: YearStatItem;
  biroSummary: BiroStatItem[];
  biroTotalRow: BiroStatItem;
  trend: TrendPoint[];
  meetings: MeetingReportItem[];
}

const CANONICAL_TEAM_ORDER = ['INV', 'KS', 'KOM', 'SI', 'HKM'];

const INDO_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const INDO_MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

const INDO_DAYS = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
];

/**
 * Format a Date to WIB YYYY-MM-DD
 */
export function formatWibDateIso(date: Date): string {
  const wibTime = date.getTime() + 7 * 60 * 60 * 1000;
  const wibDate = new Date(wibTime);
  const y = wibDate.getUTCFullYear();
  const m = String(wibDate.getUTCMonth() + 1).padStart(2, '0');
  const d = String(wibDate.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Format a Date to Indonesian full text (e.g., "24 September 2026")
 */
export function formatWibDateIndo(date: Date, withDay = false): string {
  const wibTime = date.getTime() + 7 * 60 * 60 * 1000;
  const wibDate = new Date(wibTime);
  const d = wibDate.getUTCDate();
  const m = INDO_MONTHS[wibDate.getUTCMonth()];
  const y = wibDate.getUTCFullYear();
  const dayName = INDO_DAYS[wibDate.getUTCDay()];
  return withDay ? `${dayName}, ${d} ${m} ${y}` : `${d} ${m} ${y}`;
}

/**
 * Resolves period boundaries according to Asia/Jakarta (WIB = UTC+7)
 */
export function resolvePeriodDates(
  params: {
    period: ReportPeriod;
    year?: number;
    month?: number;
    quarter?: number;
    semester?: number;
    startDate?: string;
    endDate?: string;
  },
  referenceDate: Date = new Date()
): PeriodResolution {
  const { period, year, month, quarter, semester, startDate, endDate } = params;

  // Work in WIB components
  const refWib = new Date(referenceDate.getTime() + 7 * 60 * 60 * 1000);
  const refYear = refWib.getUTCFullYear();
  const refMonth = refWib.getUTCMonth(); // 0-11
  const refDate = refWib.getUTCDate();
  const refDay = refWib.getUTCDay(); // 0 = Sun, 1 = Mon, ..., 6 = Sat

  const targetYear = year ?? refYear;

  if (period === 'WEEK') {
    // Senin = 1, Minggu = 7. If Sunday (0), it is day 7
    const diffToMonday = refDay === 0 ? -6 : 1 - refDay;
    const mondayWibUtc = Date.UTC(refYear, refMonth, refDate + diffToMonday, 0, 0, 0, 0);
    const sundayWibUtc = Date.UTC(refYear, refMonth, refDate + diffToMonday + 6, 23, 59, 59, 999);

    const startUtc = new Date(mondayWibUtc - 7 * 60 * 60 * 1000);
    const endUtc = new Date(sundayWibUtc - 7 * 60 * 60 * 1000);

    const startIso = formatWibDateIso(startUtc);
    const endIso = formatWibDateIso(endUtc);
    const label = `Minggu Ini (${formatWibDateIndo(startUtc)} – ${formatWibDateIndo(endUtc)})`;

    return {
      period: 'WEEK',
      year: refYear,
      startDate: startUtc,
      endDate: endUtc,
      startDateIso: startIso,
      endDateIso: endIso,
      label,
    };
  }

  if (period === 'MONTH') {
    const targetMonthIdx = month ? month - 1 : refMonth;
    const startWibUtc = Date.UTC(targetYear, targetMonthIdx, 1, 0, 0, 0, 0);
    // Day 0 of next month is the last day of this month
    const endWibUtc = Date.UTC(targetYear, targetMonthIdx + 1, 0, 23, 59, 59, 999);

    const startUtc = new Date(startWibUtc - 7 * 60 * 60 * 1000);
    const endUtc = new Date(endWibUtc - 7 * 60 * 60 * 1000);

    const startIso = formatWibDateIso(startUtc);
    const endIso = formatWibDateIso(endUtc);
    const label = `${INDO_MONTHS[targetMonthIdx]} ${targetYear}`;

    return {
      period: 'MONTH',
      year: targetYear,
      month: targetMonthIdx + 1,
      startDate: startUtc,
      endDate: endUtc,
      startDateIso: startIso,
      endDateIso: endIso,
      label,
    };
  }

  if (period === 'QUARTER') {
    const quarterIndex = quarter ? quarter - 1 : Math.floor(refMonth / 3); // 0, 1, 2, 3
    const qRoman = ['I', 'II', 'III', 'IV'][quarterIndex];
    const startMonth = quarterIndex * 3;
    const endMonth = quarterIndex * 3 + 2;

    const startWibUtc = Date.UTC(targetYear, startMonth, 1, 0, 0, 0, 0);
    const endWibUtc = Date.UTC(targetYear, endMonth + 1, 0, 23, 59, 59, 999);

    const startUtc = new Date(startWibUtc - 7 * 60 * 60 * 1000);
    const endUtc = new Date(endWibUtc - 7 * 60 * 60 * 1000);

    const startIso = formatWibDateIso(startUtc);
    const endIso = formatWibDateIso(endUtc);
    const label = `Triwulan ${qRoman} ${targetYear} (${INDO_MONTHS[startMonth]} – ${INDO_MONTHS[endMonth]} ${targetYear})`;

    return {
      period: 'QUARTER',
      year: targetYear,
      quarter: quarterIndex + 1,
      startDate: startUtc,
      endDate: endUtc,
      startDateIso: startIso,
      endDateIso: endIso,
      label,
    };
  }

  if (period === 'SEMESTER') {
    const semIndex = semester ? semester - 1 : refMonth < 6 ? 0 : 1; // 0 or 1
    const semRoman = semIndex === 0 ? 'I' : 'II';
    const startMonth = semIndex * 6;
    const endMonth = startMonth + 5;

    const startWibUtc = Date.UTC(targetYear, startMonth, 1, 0, 0, 0, 0);
    const endWibUtc = Date.UTC(targetYear, endMonth + 1, 0, 23, 59, 59, 999);

    const startUtc = new Date(startWibUtc - 7 * 60 * 60 * 1000);
    const endUtc = new Date(endWibUtc - 7 * 60 * 60 * 1000);

    const startIso = formatWibDateIso(startUtc);
    const endIso = formatWibDateIso(endUtc);
    const label = `Semester ${semRoman} ${targetYear} (${INDO_MONTHS[startMonth]} – ${INDO_MONTHS[endMonth]} ${targetYear})`;

    return {
      period: 'SEMESTER',
      year: targetYear,
      semester: semIndex + 1,
      startDate: startUtc,
      endDate: endUtc,
      startDateIso: startIso,
      endDateIso: endIso,
      label,
    };
  }

  if (period === 'YEAR') {
    const startWibUtc = Date.UTC(targetYear, 0, 1, 0, 0, 0, 0);
    const endWibUtc = Date.UTC(targetYear, 11, 31, 23, 59, 59, 999);

    const startUtc = new Date(startWibUtc - 7 * 60 * 60 * 1000);
    const endUtc = new Date(endWibUtc - 7 * 60 * 60 * 1000);

    const startIso = formatWibDateIso(startUtc);
    const endIso = formatWibDateIso(endUtc);
    const label = `Tahun ${targetYear} (1 Jan – 31 Des ${targetYear})`;

    return {
      period: 'YEAR',
      year: targetYear,
      startDate: startUtc,
      endDate: endUtc,
      startDateIso: startIso,
      endDateIso: endIso,
      label,
    };
  }

  if (period === 'ALL') {
    const startUtc = new Date(Date.UTC(2020, 0, 1, 0, 0, 0, 0));
    const endUtc = new Date(Date.UTC(2099, 11, 31, 23, 59, 59, 999));

    return {
      period: 'ALL',
      year: targetYear,
      startDate: startUtc,
      endDate: endUtc,
      startDateIso: '2020-01-01',
      endDateIso: '2099-12-31',
      label: 'Seluruh Periode Database (Kumulatif)',
    };
  }

  // CUSTOM
  if (!startDate || !endDate) {
    throw new Error('startDate dan endDate wajib diisi untuk periode CUSTOM');
  }

  const [sYear, sMonth, sDay] = startDate.split('-').map(Number);
  const [eYear, eMonth, eDay] = endDate.split('-').map(Number);

  const startWibUtc = Date.UTC(sYear, sMonth - 1, sDay, 0, 0, 0, 0);
  const endWibUtc = Date.UTC(eYear, eMonth - 1, eDay, 23, 59, 59, 999);

  const startUtc = new Date(startWibUtc - 7 * 60 * 60 * 1000);
  const endUtc = new Date(endWibUtc - 7 * 60 * 60 * 1000);

  const label = `${formatWibDateIndo(startUtc)} – ${formatWibDateIndo(endUtc)}`;

  return {
    period: 'CUSTOM',
    year: sYear || targetYear,
    startDate: startUtc,
    endDate: endUtc,
    startDateIso: startDate,
    endDateIso: endDate,
    label,
  };
}

/**
 * Builds trend grouping based on period and range
 */
export function buildTrendPoints(
  periodRes: PeriodResolution,
  meetings: Array<{
    date: Date;
    actionItems: Array<{ computedStatus: string }>;
  }>
): TrendPoint[] {
  const { period, startDate, endDate } = periodRes;

  // Convert meeting dates to WIB Date objects
  const meetingsWithWib = meetings.map((m) => {
    const wib = new Date(m.date.getTime() + 7 * 60 * 60 * 1000);
    return {
      meetingDateWib: wib,
      actionItems: m.actionItems,
    };
  });

  if (period === 'WEEK') {
    // 7 days from Monday to Sunday
    const points: TrendPoint[] = [];
    const startWib = new Date(startDate.getTime() + 7 * 60 * 60 * 1000);

    for (let i = 0; i < 7; i++) {
      const cur = new Date(
        Date.UTC(
          startWib.getUTCFullYear(),
          startWib.getUTCMonth(),
          startWib.getUTCDate() + i
        )
      );
      const dayName = INDO_DAYS[cur.getUTCDay()];
      const d = cur.getUTCDate();
      const m = INDO_MONTHS_SHORT[cur.getUTCMonth()];
      const key = `${cur.getUTCFullYear()}-${String(cur.getUTCMonth() + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

      const matched = meetingsWithWib.filter(
        (m) =>
          m.meetingDateWib.getUTCFullYear() === cur.getUTCFullYear() &&
          m.meetingDateWib.getUTCMonth() === cur.getUTCMonth() &&
          m.meetingDateWib.getUTCDate() === cur.getUTCDate()
      );

      const items = matched.flatMap((m) => m.actionItems);
      const completed = items.filter((a) => a.computedStatus === 'COMPLETED').length;
      const overdue = items.filter((a) => a.computedStatus === 'OVERDUE').length;

      points.push({
        key,
        label: dayName,
        subLabel: `${d} ${m}`,
        totalMeetings: matched.length,
        totalActionItems: items.length,
        completed,
        overdue,
      });
    }

    return points;
  }

  if (period === 'MONTH') {
    // Weekly grouping for the month (Minggu 1: 1-7, Minggu 2: 8-14, etc.)
    const startWib = new Date(startDate.getTime() + 7 * 60 * 60 * 1000);
    const endWib = new Date(endDate.getTime() + 7 * 60 * 60 * 1000);
    const lastDayOfMonth = endWib.getUTCDate();
    const monthShort = INDO_MONTHS_SHORT[startWib.getUTCMonth()];

    const points: TrendPoint[] = [];
    const ranges = [
      { start: 1, end: 7, label: 'Minggu 1' },
      { start: 8, end: 14, label: 'Minggu 2' },
      { start: 15, end: 21, label: 'Minggu 3' },
      { start: 22, end: 28, label: 'Minggu 4' },
      ...(lastDayOfMonth > 28
        ? [{ start: 29, end: lastDayOfMonth, label: 'Minggu 5' }]
        : []),
    ];

    for (const r of ranges) {
      const matched = meetingsWithWib.filter((m) => {
        const d = m.meetingDateWib.getUTCDate();
        return (
          m.meetingDateWib.getUTCMonth() === startWib.getUTCMonth() &&
          d >= r.start &&
          d <= r.end
        );
      });

      const items = matched.flatMap((m) => m.actionItems);
      const completed = items.filter((a) => a.computedStatus === 'COMPLETED').length;
      const overdue = items.filter((a) => a.computedStatus === 'OVERDUE').length;

      points.push({
        key: `M${r.start}`,
        label: r.label,
        subLabel: `${String(r.start).padStart(2, '0')}-${String(r.end).padStart(2, '0')} ${monthShort}`,
        totalMeetings: matched.length,
        totalActionItems: items.length,
        completed,
        overdue,
      });
    }

    return points;
  }

  if (period === 'QUARTER') {
    // 3 months in the quarter
    const startWib = new Date(startDate.getTime() + 7 * 60 * 60 * 1000);
    const year = startWib.getUTCFullYear();
    const startMonth = startWib.getUTCMonth();

    const points: TrendPoint[] = [];
    for (let offset = 0; offset < 3; offset++) {
      const mIdx = startMonth + offset;
      const mName = INDO_MONTHS[mIdx];

      const matched = meetingsWithWib.filter(
        (m) =>
          m.meetingDateWib.getUTCFullYear() === year &&
          m.meetingDateWib.getUTCMonth() === mIdx
      );

      const items = matched.flatMap((m) => m.actionItems);
      const completed = items.filter((a) => a.computedStatus === 'COMPLETED').length;
      const overdue = items.filter((a) => a.computedStatus === 'OVERDUE').length;

      points.push({
        key: `Q-M${mIdx + 1}`,
        label: mName,
        subLabel: `${year}`,
        totalMeetings: matched.length,
        totalActionItems: items.length,
        completed,
        overdue,
      });
    }

    return points;
  }

  if (period === 'SEMESTER') {
    // 6 months in the semester
    const startWib = new Date(startDate.getTime() + 7 * 60 * 60 * 1000);
    const year = startWib.getUTCFullYear();
    const startMonth = startWib.getUTCMonth();

    const points: TrendPoint[] = [];
    for (let offset = 0; offset < 6; offset++) {
      const mIdx = startMonth + offset;
      const mName = INDO_MONTHS[mIdx];

      const matched = meetingsWithWib.filter(
        (m) =>
          m.meetingDateWib.getUTCFullYear() === year &&
          m.meetingDateWib.getUTCMonth() === mIdx
      );

      const items = matched.flatMap((m) => m.actionItems);
      const completed = items.filter((a) => a.computedStatus === 'COMPLETED').length;
      const overdue = items.filter((a) => a.computedStatus === 'OVERDUE').length;

      points.push({
        key: `S-M${mIdx + 1}`,
        label: mName,
        subLabel: `${year}`,
        totalMeetings: matched.length,
        totalActionItems: items.length,
        completed,
        overdue,
      });
    }

    return points;
  }

  if (period === 'YEAR') {
    const startWib = new Date(startDate.getTime() + 7 * 60 * 60 * 1000);
    const year = startWib.getUTCFullYear();
    const points: TrendPoint[] = [];

    for (let mIdx = 0; mIdx < 12; mIdx++) {
      const matched = meetingsWithWib.filter(
        (m) =>
          m.meetingDateWib.getUTCFullYear() === year &&
          m.meetingDateWib.getUTCMonth() === mIdx
      );

      const items = matched.flatMap((m) => m.actionItems);
      const completed = items.filter((a) => a.computedStatus === 'COMPLETED').length;
      const overdue = items.filter((a) => a.computedStatus === 'OVERDUE').length;

      points.push({
        key: `Y-M${mIdx + 1}`,
        label: INDO_MONTHS_SHORT[mIdx],
        subLabel: `${year}`,
        totalMeetings: matched.length,
        totalActionItems: items.length,
        completed,
        overdue,
      });
    }

    return points;
  }

  if (period === 'ALL') {
    const distinctYears = Array.from(
      new Set(meetingsWithWib.map((m) => m.meetingDateWib.getUTCFullYear()))
    ).sort((a, b) => a - b);

    if (distinctYears.length > 1) {
      return distinctYears.map((yr) => {
        const matched = meetingsWithWib.filter(
          (m) => m.meetingDateWib.getUTCFullYear() === yr
        );
        const items = matched.flatMap((m) => m.actionItems);
        const completed = items.filter((a) => a.computedStatus === 'COMPLETED').length;
        const overdue = items.filter((a) => a.computedStatus === 'OVERDUE').length;
        return {
          key: `ALL-Y${yr}`,
          label: `Tahun ${yr}`,
          subLabel: 'Tahunan',
          totalMeetings: matched.length,
          totalActionItems: items.length,
          completed,
          overdue,
        };
      });
    }

    const activeYear = distinctYears[0] || periodRes.year;
    const points: TrendPoint[] = [];
    for (let mIdx = 0; mIdx < 12; mIdx++) {
      const matched = meetingsWithWib.filter(
        (m) =>
          m.meetingDateWib.getUTCFullYear() === activeYear &&
          m.meetingDateWib.getUTCMonth() === mIdx
      );

      const items = matched.flatMap((m) => m.actionItems);
      const completed = items.filter((a) => a.computedStatus === 'COMPLETED').length;
      const overdue = items.filter((a) => a.computedStatus === 'OVERDUE').length;

      points.push({
        key: `ALL-M${mIdx + 1}`,
        label: INDO_MONTHS_SHORT[mIdx],
        subLabel: `${activeYear}`,
        totalMeetings: matched.length,
        totalActionItems: items.length,
        completed,
        overdue,
      });
    }

    return points;
  }

  // CUSTOM grouping based on length
  const diffDays = Math.ceil(
    (endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)
  );

  if (diffDays <= 14) {
    // Group daily
    const points: TrendPoint[] = [];
    const startWib = new Date(startDate.getTime() + 7 * 60 * 60 * 1000);

    for (let i = 0; i < diffDays; i++) {
      const cur = new Date(
        Date.UTC(
          startWib.getUTCFullYear(),
          startWib.getUTCMonth(),
          startWib.getUTCDate() + i
        )
      );
      const d = cur.getUTCDate();
      const m = INDO_MONTHS_SHORT[cur.getUTCMonth()];
      const dayName = INDO_DAYS[cur.getUTCDay()];
      const key = `${cur.getUTCFullYear()}-${String(cur.getUTCMonth() + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

      const matched = meetingsWithWib.filter(
        (m) =>
          m.meetingDateWib.getUTCFullYear() === cur.getUTCFullYear() &&
          m.meetingDateWib.getUTCMonth() === cur.getUTCMonth() &&
          m.meetingDateWib.getUTCDate() === cur.getUTCDate()
      );

      const items = matched.flatMap((m) => m.actionItems);
      const completed = items.filter((a) => a.computedStatus === 'COMPLETED').length;
      const overdue = items.filter((a) => a.computedStatus === 'OVERDUE').length;

      points.push({
        key,
        label: `${d} ${m}`,
        subLabel: dayName,
        totalMeetings: matched.length,
        totalActionItems: items.length,
        completed,
        overdue,
      });
    }

    return points;
  }

  if (diffDays <= 90) {
    // Group weekly
    const points: TrendPoint[] = [];
    const startWib = new Date(startDate.getTime() + 7 * 60 * 60 * 1000);
    const numWeeks = Math.ceil(diffDays / 7);

    for (let w = 0; w < numWeeks; w++) {
      const wStart = new Date(
        Date.UTC(
          startWib.getUTCFullYear(),
          startWib.getUTCMonth(),
          startWib.getUTCDate() + w * 7,
          0,
          0,
          0,
          0
        )
      );
      const wEnd = new Date(
        Date.UTC(
          startWib.getUTCFullYear(),
          startWib.getUTCMonth(),
          startWib.getUTCDate() + w * 7 + 6,
          23,
          59,
          59,
          999
        )
      );

      const matched = meetingsWithWib.filter((m) => {
        const time = m.meetingDateWib.getTime();
        return time >= wStart.getTime() && time <= wEnd.getTime();
      });

      const items = matched.flatMap((m) => m.actionItems);
      const completed = items.filter((a) => a.computedStatus === 'COMPLETED').length;
      const overdue = items.filter((a) => a.computedStatus === 'OVERDUE').length;

      points.push({
        key: `W${w + 1}`,
        label: `Mgg ${w + 1}`,
        subLabel: `${wStart.getUTCDate()}/${wStart.getUTCMonth() + 1}`,
        totalMeetings: matched.length,
        totalActionItems: items.length,
        completed,
        overdue,
      });
    }

    return points;
  }

  // Monthly grouping (> 90 days)
  const points: TrendPoint[] = [];
  const startWib = new Date(startDate.getTime() + 7 * 60 * 60 * 1000);
  const endWib = new Date(endDate.getTime() + 7 * 60 * 60 * 1000);

  let curYear = startWib.getUTCFullYear();
  let curMonth = startWib.getUTCMonth();
  const endYear = endWib.getUTCFullYear();
  const endMonth = endWib.getUTCMonth();

  while (
    curYear < endYear ||
    (curYear === endYear && curMonth <= endMonth)
  ) {
    const y = curYear;
    const m = curMonth;

    const matched = meetingsWithWib.filter(
      (item) =>
        item.meetingDateWib.getUTCFullYear() === y &&
        item.meetingDateWib.getUTCMonth() === m
    );

    const items = matched.flatMap((item) => item.actionItems);
    const completed = items.filter((a) => a.computedStatus === 'COMPLETED').length;
    const overdue = items.filter((a) => a.computedStatus === 'OVERDUE').length;

    points.push({
      key: `${y}-${m + 1}`,
      label: INDO_MONTHS_SHORT[m],
      subLabel: `${y}`,
      totalMeetings: matched.length,
      totalActionItems: items.length,
      completed,
      overdue,
    });

    curMonth++;
    if (curMonth > 11) {
      curMonth = 0;
      curYear++;
    }
  }

  return points;
}

/**
 * Main service to fetch periodic report data from Neon PostgreSQL.
 * Optimized with single query and zero N+1.
 */
export async function getReportSummary(
  params: ReportQueryInput,
  referenceDate: Date = new Date()
): Promise<ReportSummaryResult> {
  // Pastikan status kegiatan di database sinkron sebelum menghitung ringkasan laporan
  await syncAutoStartedMeetings().catch(() => {});
  await syncAutoCompletedMeetings().catch(() => {});

  const period = resolvePeriodDates(params, referenceDate);
  const biroFilter = params.biro;
  const rawTeamFilter = (params.team || 'ALL').trim().toUpperCase();
  const teamFilter = rawTeamFilter === 'HUKUM' ? 'HKM' : rawTeamFilter;

  // Build Prisma WHERE clause for scoped meetings (without date filter, for yearly comparison)
  const baseScopeWhere: Prisma.MeetingWhereInput = {};
  if (biroFilter && biroFilter !== 'ALL') {
    baseScopeWhere.primaryBiro = { code: biroFilter };
  }
  if (teamFilter && teamFilter !== 'ALL') {
    if (teamFilter === 'UMUM') {
      baseScopeWhere.primaryTeamId = null;
    } else {
      baseScopeWhere.primaryTeam = {
        code: { equals: teamFilter, mode: 'insensitive' },
      };
    }
  }

  const meetingWhere: Prisma.MeetingWhereInput = {
    ...baseScopeWhere,
    date: {
      gte: period.startDate,
      lte: period.endDate,
    },
  };

  // Batched queries: active teams, period-filtered meetings, all scoped meetings for yearly recap, and all meeting dates for availableYears
  const [rawDbTeams, rawMeetings, scopedAllMeetingsForYear, allMeetingDates] = await Promise.all([
    prisma.biroTeam.findMany({
      where: { isActive: true },
      select: { id: true, code: true, name: true },
      orderBy: [{ code: 'asc' }],
    }),
    prisma.meeting.findMany({
      where: meetingWhere,
      include: {
        primaryBiro: true,
        primaryTeam: true,
        actionItems: {
          include: {
            picBiro: true,
            picTeam: true,
            picUser: true,
          },
        },
      },
      orderBy: [{ date: 'asc' }, { createdAt: 'asc' }],
    }),
    prisma.meeting.findMany({
      where: baseScopeWhere,
      select: {
        id: true,
        date: true,
        status: true,
        progressStatus: true,
        actionItems: {
          select: {
            status: true,
            dueDate: true,
          },
        },
      },
      orderBy: { date: 'asc' },
    }),
    prisma.meeting.findMany({
      select: { date: true },
    }),
  ]);

  // Sort active teams canonically first, then alphabetically (all active DB teams included)
  const availableTeams: AvailableReportTeam[] = [...rawDbTeams]
    .map((t) => ({
      id: t.id,
      code: t.code.toUpperCase(),
      name: t.name.startsWith('Tim ') ? t.name : `Tim ${t.name}`,
    }))
    .sort((a, b) => {
      const idxA = CANONICAL_TEAM_ORDER.indexOf(a.code);
      const idxB = CANONICAL_TEAM_ORDER.indexOf(b.code);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return a.name.localeCompare(b.name);
    });

  // Resolve available years (all years present in DB + current WIB year & next year)
  const refWib = new Date(referenceDate.getTime() + 7 * 60 * 60 * 1000);
  const currentWibYear = refWib.getUTCFullYear();
  const yearsSet = new Set<number>([currentWibYear, currentWibYear + 1]);
  for (const row of allMeetingDates) {
    const wibD = new Date(row.date.getTime() + 7 * 60 * 60 * 1000);
    const y = wibD.getUTCFullYear();
    if (!isNaN(y) && y >= 2020 && y <= 2100) yearsSet.add(y);
  }
  yearsSet.add(period.year);
  const availableYears = Array.from(yearsSet).sort((a, b) => a - b);

  // Resolve human-readable team label
  const matchedSelectedTeam = availableTeams.find((t) => t.code === teamFilter);
  const teamName =
    teamFilter === 'ALL'
      ? 'Semua Tim Kerja'
      : teamFilter === 'UMUM'
      ? 'Lintas / Umum'
      : matchedSelectedTeam
      ? `${matchedSelectedTeam.name} (${matchedSelectedTeam.code})`
      : teamFilter;

  // Augment meetings & action items with normalized status and computeActionItemStatus
  const augmentedMeetings = rawMeetings.map((m) => {
    const normalizedProgress = normalizeProgressStatus(
      m.progressStatus || mapStatusToProgress(m.status)
    );
    const augmentedActionItems = m.actionItems.map((a: any) => {
      const computed = computeActionItemStatus(a);
      return {
        ...a,
        meetingBiroCode: m.primaryBiro.code,
        meetingTeamId: m.primaryTeamId,
        meetingTeamCode: m.primaryTeam?.code?.toUpperCase() || null,
        computedStatus: computed.computedStatus,
        isOverdue: computed.isOverdue,
      };
    });

    return {
      ...m,
      normalizedProgress,
      actionItems: augmentedActionItems,
    };
  });

  // Flatten all action items in the period
  const allActionItems = augmentedMeetings.flatMap((m) => m.actionItems);

  // ── Calculate KPIs ──────────────────────────────────────────────────────────
  const totalMeetings = augmentedMeetings.length;
  const meetingsSelesai = augmentedMeetings.filter(
    (m) => m.normalizedProgress === 'Selesai'
  ).length;
  const meetingsDalamProses = augmentedMeetings.filter(
    (m) => m.normalizedProgress === 'Dalam Proses'
  ).length;
  const meetingsBelumDimulai = augmentedMeetings.filter(
    (m) => m.normalizedProgress === 'Belum Dimulai'
  ).length;

  const totalActionItems = allActionItems.length;
  const completedActionItems = allActionItems.filter(
    (a) => a.computedStatus === 'COMPLETED'
  ).length;
  const inProgressActionItems = allActionItems.filter(
    (a) => a.computedStatus === 'IN_PROGRESS'
  ).length;
  const pendingActionItems = allActionItems.filter(
    (a) => a.computedStatus === 'PENDING'
  ).length;
  const overdueActionItems = allActionItems.filter(
    (a) => a.computedStatus === 'OVERDUE'
  ).length;

  const completionRate =
    totalActionItems > 0
      ? Number(((completedActionItems / totalActionItems) * 100).toFixed(1))
      : 0;

  const meetingsWithMinutes = augmentedMeetings.filter(
    (m) => Boolean(m.notes)
  ).length;
  const meetingsWithoutMinutes = augmentedMeetings.filter(
    (m) => !m.notes
  ).length;

  const minutesCompletionRate =
    totalMeetings > 0
      ? Number(((meetingsWithMinutes / totalMeetings) * 100).toFixed(1))
      : 0;

  // Deadline in period stats
  const deadlineInPeriodItems = allActionItems.filter((a) => {
    const dueTime = new Date(a.dueDate).getTime();
    return (
      dueTime >= period.startDate.getTime() &&
      dueTime <= period.endDate.getTime()
    );
  });
  const deadlineInPeriodCount = deadlineInPeriodItems.length;
  const deadlineOverdueCount = deadlineInPeriodItems.filter(
    (a) => a.computedStatus === 'OVERDUE'
  ).length;

  const kpi: KpiSummary = {
    totalMeetings,
    meetingsSelesai,
    meetingsDalamProses,
    meetingsBelumDimulai,
    totalActionItems,
    completedActionItems,
    inProgressActionItems,
    pendingActionItems,
    overdueActionItems,
    completionRate,
    meetingsWithMinutes,
    meetingsWithoutMinutes,
    minutesCompletionRate,
    deadlineInPeriodCount,
    deadlineOverdueCount,
  };

  // ── Per-Team Summary (Dynamic Active Teams from DB) ─────────────────────────
  const buildTeamStat = (
    id: string,
    code: string,
    name: string,
    teamMeetings: typeof augmentedMeetings,
    teamItems: typeof allActionItems
  ): TeamStatItem => {
    const mSelesai = teamMeetings.filter((m) => m.normalizedProgress === 'Selesai').length;
    const mProses = teamMeetings.filter((m) => m.normalizedProgress === 'Dalam Proses').length;
    const mBelum = teamMeetings.filter((m) => m.normalizedProgress === 'Belum Dimulai').length;

    const tCompleted = teamItems.filter((a) => a.computedStatus === 'COMPLETED').length;
    const tInProgress = teamItems.filter((a) => a.computedStatus === 'IN_PROGRESS').length;
    const tPending = teamItems.filter((a) => a.computedStatus === 'PENDING').length;
    const tOverdue = teamItems.filter((a) => a.computedStatus === 'OVERDUE').length;
    const tRate =
      teamItems.length > 0
        ? Number(((tCompleted / teamItems.length) * 100).toFixed(1))
        : 0;

    return {
      id,
      code,
      name,
      totalMeetings: teamMeetings.length,
      meetingsSelesai: mSelesai,
      meetingsDalamProses: mProses,
      meetingsBelumDimulai: mBelum,
      totalActionItems: teamItems.length,
      completed: tCompleted,
      inProgress: tInProgress,
      pending: tPending,
      overdue: tOverdue,
      completionRate: tRate,
    };
  };

  let teamSummary: TeamStatItem[] = [];
  if (teamFilter === 'ALL') {
    const activeTeamIdSet = new Set(availableTeams.map((t) => t.id));
    teamSummary = availableTeams.map((team) => {
      const tMeetings = augmentedMeetings.filter((m) => m.primaryTeamId === team.id);
      const tItems = allActionItems.filter((a) =>
        a.picTeamId ? a.picTeamId === team.id : a.meetingTeamId === team.id
      );
      return buildTeamStat(team.id, team.code, team.name, tMeetings, tItems);
    });

    // Include unassigned or inactive-team meetings/action items under Lintas / Umum so totals stay 100% consistent
    const unassignedMeetings = augmentedMeetings.filter(
      (m) => !m.primaryTeamId || !activeTeamIdSet.has(m.primaryTeamId)
    );
    const unassignedItems = allActionItems.filter((a) => {
      const effectiveTeamId = a.picTeamId || a.meetingTeamId;
      return !effectiveTeamId || !activeTeamIdSet.has(effectiveTeamId);
    });
    if (unassignedMeetings.length > 0 || unassignedItems.length > 0) {
      teamSummary.push(
        buildTeamStat('UMUM', 'UMUM', 'Lintas / Umum', unassignedMeetings, unassignedItems)
      );
    }
  } else if (teamFilter === 'UMUM') {
    teamSummary = [
      buildTeamStat('UMUM', 'UMUM', 'Lintas / Umum', augmentedMeetings, allActionItems),
    ];
  } else {
    const targetTeam = matchedSelectedTeam || {
      id: teamFilter,
      code: teamFilter,
      name: teamName,
    };
    teamSummary = [
      buildTeamStat(
        targetTeam.id,
        targetTeam.code,
        targetTeam.name,
        augmentedMeetings,
        allActionItems
      ),
    ];
  }

  const teamTotalRow: TeamStatItem = {
    id: 'TOTAL',
    code: 'TOTAL',
    name: teamFilter === 'ALL' ? 'Total Seluruh Tim Kerja' : `Total ${teamName}`,
    totalMeetings,
    meetingsSelesai,
    meetingsDalamProses,
    meetingsBelumDimulai,
    totalActionItems,
    completed: completedActionItems,
    inProgress: inProgressActionItems,
    pending: pendingActionItems,
    overdue: overdueActionItems,
    completionRate,
  };

  // ── Per-Year Summary (Across All Years for Selected Scope) ──────────────────
  const yearlyBuckets = new Map<
    number,
    {
      meetings: Array<{ normalizedProgress: string }>;
      items: Array<{ computedStatus: string }>;
    }
  >();

  // Ensure availableYears always exist in comparison (or at least years with data + selectedYear)
  const yearsForTable = new Set<number>([period.year]);
  for (const m of scopedAllMeetingsForYear) {
    const wibDate = new Date(m.date.getTime() + 7 * 60 * 60 * 1000);
    const yr = wibDate.getUTCFullYear();
    yearsForTable.add(yr);

    let bucket = yearlyBuckets.get(yr);
    if (!bucket) {
      bucket = { meetings: [], items: [] };
      yearlyBuckets.set(yr, bucket);
    }
    bucket.meetings.push({
      normalizedProgress: normalizeProgressStatus(
        m.progressStatus || mapStatusToProgress(m.status)
      ),
    });
    for (const a of m.actionItems) {
      const computed = computeActionItemStatus(a);
      bucket.items.push({ computedStatus: computed.computedStatus });
    }
  }

  const sortedYearsForTable = Array.from(yearsForTable).sort((a, b) => a - b);
  const yearlySummary: YearStatItem[] = sortedYearsForTable.map((yr) => {
    const bucket = yearlyBuckets.get(yr) || { meetings: [], items: [] };
    const mTotal = bucket.meetings.length;
    const mSelesai = bucket.meetings.filter((m) => m.normalizedProgress === 'Selesai').length;
    const mProses = bucket.meetings.filter((m) => m.normalizedProgress === 'Dalam Proses').length;
    const mBelum = bucket.meetings.filter((m) => m.normalizedProgress === 'Belum Dimulai').length;

    const aTotal = bucket.items.length;
    const aComp = bucket.items.filter((a) => a.computedStatus === 'COMPLETED').length;
    const aProg = bucket.items.filter((a) => a.computedStatus === 'IN_PROGRESS').length;
    const aPend = bucket.items.filter((a) => a.computedStatus === 'PENDING').length;
    const aOver = bucket.items.filter((a) => a.computedStatus === 'OVERDUE').length;
    const rate = aTotal > 0 ? Number(((aComp / aTotal) * 100).toFixed(1)) : 0;

    return {
      year: yr,
      label: `Tahun ${yr}`,
      totalMeetings: mTotal,
      meetingsSelesai: mSelesai,
      meetingsDalamProses: mProses,
      meetingsBelumDimulai: mBelum,
      totalActionItems: aTotal,
      completed: aComp,
      inProgress: aProg,
      pending: aPend,
      overdue: aOver,
      completionRate: rate,
    };
  });

  const yTotalMeetings = yearlySummary.reduce((s, r) => s + r.totalMeetings, 0);
  const yTotalSelesai = yearlySummary.reduce((s, r) => s + r.meetingsSelesai, 0);
  const yTotalProses = yearlySummary.reduce((s, r) => s + r.meetingsDalamProses, 0);
  const yTotalBelum = yearlySummary.reduce((s, r) => s + r.meetingsBelumDimulai, 0);
  const yTotalItems = yearlySummary.reduce((s, r) => s + r.totalActionItems, 0);
  const yTotalComp = yearlySummary.reduce((s, r) => s + r.completed, 0);
  const yTotalInProg = yearlySummary.reduce((s, r) => s + r.inProgress, 0);
  const yTotalPend = yearlySummary.reduce((s, r) => s + r.pending, 0);
  const yTotalOver = yearlySummary.reduce((s, r) => s + r.overdue, 0);

  const yearlyTotalRow: YearStatItem = {
    year: 0,
    label: 'TOTAL KUMULATIF',
    totalMeetings: yTotalMeetings,
    meetingsSelesai: yTotalSelesai,
    meetingsDalamProses: yTotalProses,
    meetingsBelumDimulai: yTotalBelum,
    totalActionItems: yTotalItems,
    completed: yTotalComp,
    inProgress: yTotalInProg,
    pending: yTotalPend,
    overdue: yTotalOver,
    completionRate:
      yTotalItems > 0 ? Number(((yTotalComp / yTotalItems) * 100).toFixed(1)) : 0,
  };

  // ── Per-Biro Summary (5 Official Biros — backward compatibility for /laporan) ─
  const biroSummary: BiroStatItem[] = OFFICIAL_REPORT_BIROS.map((biro) => {
    const biroMeetings = augmentedMeetings.filter(
      (m) => m.primaryBiro.code === biro.code
    );
    const biroItems = allActionItems.filter((a) =>
      a.picBiro ? a.picBiro.code === biro.code : (a as any).meetingBiroCode === biro.code
    );

    const bCompleted = biroItems.filter(
      (a) => a.computedStatus === 'COMPLETED'
    ).length;
    const bInProgress = biroItems.filter(
      (a) => a.computedStatus === 'IN_PROGRESS'
    ).length;
    const bPending = biroItems.filter(
      (a) => a.computedStatus === 'PENDING'
    ).length;
    const bOverdue = biroItems.filter(
      (a) => a.computedStatus === 'OVERDUE'
    ).length;

    const bRate =
      biroItems.length > 0
        ? Number(((bCompleted / biroItems.length) * 100).toFixed(1))
        : 0;

    return {
      code: biro.code,
      name: biro.name,
      shortName: biro.shortName,
      totalMeetings: biroMeetings.length,
      totalActionItems: biroItems.length,
      completed: bCompleted,
      inProgress: bInProgress,
      pending: bPending,
      overdue: bOverdue,
      completionRate: bRate,
    };
  });

  const biroTotalRow: BiroStatItem = {
    code: 'BPPK', // placeholder code
    name: 'Total Seluruh Biro',
    shortName: 'Total',
    totalMeetings,
    totalActionItems,
    completed: completedActionItems,
    inProgress: inProgressActionItems,
    pending: pendingActionItems,
    overdue: overdueActionItems,
    completionRate,
  };

  // ── Trend Grouping ──────────────────────────────────────────────────────────
  const trend = buildTrendPoints(period, augmentedMeetings);

  // ── Meeting Table Items ─────────────────────────────────────────────────────
  const meetingItems: MeetingReportItem[] = augmentedMeetings.map((m) => {
    const completedCount = m.actionItems.filter(
      (a) => a.computedStatus === 'COMPLETED'
    ).length;
    const rawTeamName = m.primaryTeam?.name;
    const formattedTeamName = rawTeamName
      ? rawTeamName.startsWith('Tim ')
        ? rawTeamName
        : `Tim ${rawTeamName}`
      : 'Lintas / Umum';

    return {
      id: m.id,
      meetingNumber: m.meetingNumber,
      title: m.title,
      date: formatWibDateIso(m.date),
      formattedDate: formatWibDateIndo(m.date),
      biroCode: m.primaryBiro.code,
      biroName: m.primaryBiro.shortName,
      teamCode: m.primaryTeam?.code?.toUpperCase() || 'UMUM',
      teamName: formattedTeamName,
      progressStatus: m.normalizedProgress,
      picName: m.picName || '-',
      location: m.location || '-',
      hasMinutes: Boolean(m.notes),
      statusNotulen: m.notes ? 'Tersedia' : 'Belum tersedia',
      totalActionItems: m.actionItems.length,
      completedActionItems: completedCount,
    };
  });

  return {
    period,
    biro: biroFilter,
    team: teamFilter,
    teamName,
    selectedYear: period.year,
    availableYears,
    availableTeams,
    kpi,
    teamSummary,
    teamTotalRow,
    yearlySummary,
    yearlyTotalRow,
    biroSummary,
    biroTotalRow,
    trend,
    meetings: meetingItems,
  };
}
