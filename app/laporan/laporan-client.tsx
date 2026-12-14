'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import {
  FileSpreadsheet,
  Calendar,
  CalendarRange,
  Layers,
  ListTodo,
  CheckCircle2,
  AlertTriangle,
  FileText,
  FileX,
  Loader2,
  RotateCcw,
  BarChart3,
  Clock,
  ExternalLink,
  Filter,
} from 'lucide-react';
import { ReportSummaryResult } from '@/lib/report/report-service';
import { ReportPeriod } from '@/lib/validations/report';
import { toast } from '@/components/providers/toast-provider';
import { cn } from '@/lib/utils';

interface LaporanClientProps {
  initialReport?: ReportSummaryResult | null;
}

type ReportTab = 'team' | 'period' | 'year' | 'meetings';

const PERIOD_TABS: Array<{ value: ReportPeriod; label: string }> = [
  { value: 'YEAR', label: 'Per Tahun' },
  { value: 'SEMESTER', label: 'Semester' },
  { value: 'QUARTER', label: 'Triwulan' },
  { value: 'MONTH', label: 'Bulanan' },
  { value: 'WEEK', label: 'Mingguan' },
  { value: 'ALL', label: 'Semua Waktu' },
  { value: 'CUSTOM', label: 'Kustom' },
];

const INDO_MONTH_OPTIONS = [
  { value: 1, label: 'Januari' },
  { value: 2, label: 'Februari' },
  { value: 3, label: 'Maret' },
  { value: 4, label: 'April' },
  { value: 5, label: 'Mei' },
  { value: 6, label: 'Juni' },
  { value: 7, label: 'Juli' },
  { value: 8, label: 'Agustus' },
  { value: 9, label: 'September' },
  { value: 10, label: 'Oktober' },
  { value: 11, label: 'November' },
  { value: 12, label: 'Desember' },
];

const QUARTER_OPTIONS = [
  { value: 1, label: 'Triwulan I (Jan – Mar)' },
  { value: 2, label: 'Triwulan II (Apr – Jun)' },
  { value: 3, label: 'Triwulan III (Jul – Sep)' },
  { value: 4, label: 'Triwulan IV (Okt – Des)' },
];

const SEMESTER_OPTIONS = [
  { value: 1, label: 'Semester I (Jan – Jun)' },
  { value: 2, label: 'Semester II (Jul – Des)' },
];

function getDefaultWibDateParts() {
  const nowWib = new Date(Date.now() + 7 * 60 * 60 * 1000);
  const year = nowWib.getUTCFullYear();
  const month = nowWib.getUTCMonth() + 1;
  const quarter = Math.floor((month - 1) / 3) + 1;
  const semester = month <= 6 ? 1 : 2;
  return { year, month, quarter, semester };
}

export function LaporanClient({ initialReport }: LaporanClientProps) {
  const defaults = getDefaultWibDateParts();

  const [period, setPeriod] = useState<ReportPeriod>(
    initialReport?.period?.period || 'YEAR'
  );
  const [selectedYear, setSelectedYear] = useState<number>(
    initialReport?.selectedYear || defaults.year
  );
  const [selectedMonth, setSelectedMonth] = useState<number>(
    initialReport?.period?.month || defaults.month
  );
  const [selectedQuarter, setSelectedQuarter] = useState<number>(
    initialReport?.period?.quarter || defaults.quarter
  );
  const [selectedSemester, setSelectedSemester] = useState<number>(
    initialReport?.period?.semester || defaults.semester
  );
  const [selectedTeam, setSelectedTeam] = useState<string>(
    initialReport?.team || 'ALL'
  );
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [appliedCustomRange, setAppliedCustomRange] = useState<{
    start: string;
    end: string;
  } | null>(null);

  const [activeTab, setActiveTab] = useState<ReportTab>('team');
  const [summary, setSummary] = useState<ReportSummaryResult | null>(
    initialReport || null
  );
  const [loading, setLoading] = useState<boolean>(!initialReport);
  const [error, setError] = useState<string | null>(null);
  const [excelLoading, setExcelLoading] = useState<boolean>(false);

  const isFirstRender = useRef(true);

  const buildQueryParams = useCallback(
    (override?: { customStart?: string; customEnd?: string }) => {
      const params = new URLSearchParams();
      params.set('period', period);
      params.set('team', selectedTeam);

      if (
        period === 'YEAR' ||
        period === 'SEMESTER' ||
        period === 'QUARTER' ||
        period === 'MONTH'
      ) {
        params.set('year', String(selectedYear));
      }
      if (period === 'MONTH') {
        params.set('month', String(selectedMonth));
      }
      if (period === 'QUARTER') {
        params.set('quarter', String(selectedQuarter));
      }
      if (period === 'SEMESTER') {
        params.set('semester', String(selectedSemester));
      }
      if (period === 'CUSTOM') {
        const s = override?.customStart ?? appliedCustomRange?.start ?? startDate;
        const e = override?.customEnd ?? appliedCustomRange?.end ?? endDate;
        if (s) params.set('startDate', s);
        if (e) params.set('endDate', e);
      }
      return params;
    },
    [
      period,
      selectedTeam,
      selectedYear,
      selectedMonth,
      selectedQuarter,
      selectedSemester,
      appliedCustomRange,
      startDate,
      endDate,
    ]
  );

  const fetchReport = useCallback(
    async (customOverride?: { customStart?: string; customEnd?: string }) => {
      if (period === 'CUSTOM') {
        const s = customOverride?.customStart ?? appliedCustomRange?.start;
        const e = customOverride?.customEnd ?? appliedCustomRange?.end;
        if (!s || !e) return;
      }

      setLoading(true);
      setError(null);
      try {
        const params = buildQueryParams(customOverride);
        const res = await fetch(`/api/reports/summary?${params.toString()}`, {
          cache: 'no-store',
        });
        if (!res.ok) {
          const errJson = await res.json().catch(() => ({}));
          throw new Error(errJson.error || `Gagal memuat laporan (HTTP ${res.status})`);
        }
        const data: ReportSummaryResult = await res.json();
        setSummary(data);
      } catch (err: any) {
        console.error('Error loading report:', err);
        setError(err?.message || 'Gagal memuat ringkasan laporan');
      } finally {
        setLoading(false);
      }
    },
    [period, appliedCustomRange, buildQueryParams]
  );

  // Initialize default 30-day range when switching to CUSTOM
  useEffect(() => {
    if (period === 'CUSTOM' && (!startDate || !endDate)) {
      const nowWib = new Date(Date.now() + 7 * 60 * 60 * 1000);
      const past30Wib = new Date(nowWib.getTime() - 30 * 24 * 60 * 60 * 1000);
      const sIso = past30Wib.toISOString().slice(0, 10);
      const eIso = nowWib.toISOString().slice(0, 10);
      setStartDate(sIso);
      setEndDate(eIso);
      setAppliedCustomRange({ start: sIso, end: eIso });
    }
  }, [period, startDate, endDate]);

  // Refetch whenever filters change (skip initial fetch when SSR data exists)
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      if (initialReport) return;
    }
    fetchReport();
  }, [fetchReport, initialReport]);

  const handleApplyCustomDates = () => {
    if (!startDate || !endDate) {
      toast.warning('Silakan isi tanggal mulai dan tanggal akhir terlebih dahulu.');
      return;
    }
    if (startDate > endDate) {
      toast.error('Tanggal mulai tidak boleh melebihi tanggal akhir.');
      return;
    }
    setAppliedCustomRange({ start: startDate, end: endDate });
  };

  const handleResetFilters = () => {
    const fresh = getDefaultWibDateParts();
    setPeriod('YEAR');
    setSelectedYear(fresh.year);
    setSelectedMonth(fresh.month);
    setSelectedQuarter(fresh.quarter);
    setSelectedSemester(fresh.semester);
    setSelectedTeam('ALL');
    setStartDate('');
    setEndDate('');
    setAppliedCustomRange(null);
  };

  const handleExportExcel = async () => {
    if (period === 'CUSTOM' && (!startDate || !endDate)) {
      toast.warning('Isi rentang tanggal mulai dan akhir terlebih dahulu sebelum ekspor.');
      return;
    }

    try {
      setExcelLoading(true);
      const params = buildQueryParams(
        period === 'CUSTOM' ? { customStart: startDate, customEnd: endDate } : undefined
      );
      const res = await fetch(`/api/reports/summary/excel?${params.toString()}`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Gagal mengunduh dokumen Excel');
      }

      const blob = await res.blob();
      const disposition = res.headers.get('Content-Disposition') || '';
      const match = disposition.match(/filename="?([^"]+)"?/);
      const filename = match ? match[1] : `Laporan-Biro3-${period}-${selectedYear}.xlsx`;

      const downloadUrl = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(downloadUrl);
      toast.success(`Laporan Excel "${filename}" berhasil diunduh.`);
    } catch (err: any) {
      toast.error(err?.message || 'Gagal mengekspor laporan ke Excel.');
    } finally {
      setExcelLoading(false);
    }
  };

  const availableYears =
    summary?.availableYears && summary.availableYears.length > 0
      ? summary.availableYears
      : [defaults.year, defaults.year + 1];

  const availableTeams = summary?.availableTeams || [];
  const maxTrendMeetings = Math.max(
    ...(summary?.trend?.map((t) => t.totalMeetings) || [0]),
    1
  );

  const isNonDefaultFilter =
    period !== 'YEAR' ||
    selectedYear !== defaults.year ||
    selectedTeam !== 'ALL';

  const trendTotals = (summary?.trend || []).reduce(
    (acc, item) => ({
      meetings: acc.meetings + item.totalMeetings,
      items: acc.items + item.totalActionItems,
      completed: acc.completed + item.completed,
      overdue: acc.overdue + item.overdue,
    }),
    { meetings: 0, items: 0, completed: 0, overdue: 0 }
  );

  return (
    <div className="flex flex-col gap-6">
      {/* ── HEADER BANNER ────────────────────────────────────────────────── */}
      <div className="p-5 sm:p-6 bg-white rounded-xl border border-slate-200 border-l-4 border-l-[#31889C] shadow-2xs flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#1E6B7B] bg-[#E8F5F7] border border-[#BCE3EB] px-2.5 py-0.5 rounded-md">
              <BarChart3 className="w-3.5 h-3.5" />
              Pusat Laporan Biro 3
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
              <FileSpreadsheet className="w-3 h-3" />
              Format Excel (.xlsx)
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Laporan Per Periode, Per Tahun &amp; Per Tim Kerja
          </h1>
          <p className="text-[13px] text-slate-500">
            Rekapitulasi aktivitas kegiatan, kelengkapan catatan hasil, dan penyelesaian tindak lanjut Biro 3.
          </p>
        </div>

        {/* Primary Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {isNonDefaultFilter && (
            <button
              type="button"
              onClick={handleResetFilters}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 text-xs font-semibold shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Filter</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleExportExcel}
            disabled={excelLoading || loading}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold text-xs shadow-xs disabled:opacity-50 transition-colors cursor-pointer"
          >
            {excelLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FileSpreadsheet className="w-4 h-4" />
            )}
            <span>{excelLoading ? 'Menyiapkan Excel...' : 'Unduh Laporan Excel (.xlsx)'}</span>
          </button>
        </div>
      </div>

      {/* ── FILTER TOOLBAR ───────────────────────────────────────────────── */}
      <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-2xs space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          {/* Period Pills */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1 mr-1">
              <CalendarRange className="w-3.5 h-3.5 text-[#31889C]" />
              Periode:
            </span>
            <div className="inline-flex flex-wrap p-1 bg-slate-100 rounded-lg border border-slate-200 gap-0.5">
              {PERIOD_TABS.map((tab) => (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => setPeriod(tab.value)}
                  className={cn(
                    'px-2.5 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer',
                    period === tab.value
                      ? 'bg-[#31889C] text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Contextual Selectors: Year, Sub-Period, Team */}
          <div className="flex flex-wrap items-center gap-2.5">
            {(period === 'YEAR' ||
              period === 'SEMESTER' ||
              period === 'QUARTER' ||
              period === 'MONTH') && (
              <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#31889C] shrink-0" />
                <label htmlFor="laporan-year-select" className="text-[11px] font-semibold text-slate-500">
                  Tahun:
                </label>
                <select
                  id="laporan-year-select"
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(Number(e.target.value))}
                  className="text-xs font-bold text-slate-800 bg-transparent focus:outline-none cursor-pointer pr-1"
                >
                  {availableYears.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {period === 'SEMESTER' && (
              <select
                aria-label="Pilih Semester"
                value={selectedSemester}
                onChange={(e) => setSelectedSemester(Number(e.target.value))}
                className="text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#31889C]/20 focus:border-[#31889C] cursor-pointer"
              >
                {SEMESTER_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            )}

            {period === 'QUARTER' && (
              <select
                aria-label="Pilih Triwulan"
                value={selectedQuarter}
                onChange={(e) => setSelectedQuarter(Number(e.target.value))}
                className="text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#31889C]/20 focus:border-[#31889C] cursor-pointer"
              >
                {QUARTER_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            )}

            {period === 'MONTH' && (
              <select
                aria-label="Pilih Bulan"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(Number(e.target.value))}
                className="text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#31889C]/20 focus:border-[#31889C] cursor-pointer"
              >
                {INDO_MONTH_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            )}

            {period === 'CUSTOM' && (
              <div className="flex flex-wrap items-center gap-1.5 bg-slate-50 p-1 rounded-lg border border-slate-200">
                <input
                  type="date"
                  aria-label="Tanggal mulai"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="text-xs bg-white border border-slate-200 rounded px-2 py-1 text-slate-700 focus:outline-none focus:border-[#31889C]"
                />
                <span className="text-[11px] font-semibold text-slate-400 px-0.5">s/d</span>
                <input
                  type="date"
                  aria-label="Tanggal akhir"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="text-xs bg-white border border-slate-200 rounded px-2 py-1 text-slate-700 focus:outline-none focus:border-[#31889C]"
                />
                <button
                  type="button"
                  onClick={handleApplyCustomDates}
                  className="px-2.5 py-1 text-xs font-semibold bg-[#31889C] hover:bg-[#266F80] text-white rounded transition-colors cursor-pointer"
                >
                  Terapkan
                </button>
              </div>
            )}

            {/* Team Selector */}
            <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
              <Layers className="w-3.5 h-3.5 text-[#31889C] shrink-0" />
              <label htmlFor="laporan-team-select" className="text-[11px] font-semibold text-slate-500">
                Tim Kerja:
              </label>
              <select
                id="laporan-team-select"
                value={selectedTeam}
                onChange={(e) => setSelectedTeam(e.target.value)}
                className="text-xs font-bold text-slate-800 bg-transparent focus:outline-none cursor-pointer pr-1 max-w-[220px]"
              >
                <option value="ALL">Semua Tim Kerja</option>
                {availableTeams.map((team) => (
                  <option key={team.id} value={team.code}>
                    {team.name} ({team.code})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Active Filter Metadata Banner */}
        {summary && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3.5 py-2 bg-[#F0F8FA] border border-[#BCE3EB] rounded-lg text-xs text-[#215865]">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <Filter className="w-3.5 h-3.5 text-[#31889C] shrink-0" />
              <span>
                <strong className="font-bold">Periode Aktif:</strong> {summary.period.label}
              </span>
              <span className="text-[#31889C]">•</span>
              <span>
                <strong className="font-bold">Cakupan Tim:</strong> {summary.teamName}
              </span>
            </div>
            <div className="flex items-center gap-2 text-[11px] text-[#215865]/80 font-medium">
              {loading ? (
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#1E6B7B]">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Memperbarui laporan...
                </span>
              ) : (
                <span>
                  Excel berisi 5 sheet: Ringkasan, Per Tim, Per Tahun, Per Periode &amp; Daftar Kegiatan
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ── ERROR ALERT ──────────────────────────────────────────────────── */}
      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* ── LOADING SKELETON (initial without SSR data) ──────────────────── */}
      {!summary && loading && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {Array.from({ length: 2 }).map((_, i) => (
            <div
              key={i}
              className="h-28 bg-white rounded-xl border border-slate-200 animate-pulse"
            />
          ))}
        </div>
      )}

      {/* ── MAIN REPORT BODY ─────────────────────────────────────────────── */}
      {summary && (
        <div
          className={cn(
            'space-y-6 transition-opacity',
            loading ? 'opacity-60' : 'opacity-100'
          )}
        >
          {/* 2 Executive KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between gap-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    Total Kegiatan
                  </span>
                  <div className="text-2xl font-extrabold text-slate-900 tabular-nums mt-0.5">
                    {summary.kpi.totalMeetings}
                  </div>
                </div>
                <div className="w-9 h-9 rounded-lg bg-[#F0F8FA] border border-[#BCE3EB] flex items-center justify-center text-[#1E6B7B] shrink-0">
                  <Calendar className="w-4 h-4" />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] pt-1.5 border-t border-slate-100">
                <span className="font-semibold text-emerald-700">
                  {summary.kpi.meetingsSelesai} Selesai
                </span>
                <span className="text-slate-300">•</span>
                <span className="font-semibold text-blue-700">
                  {summary.kpi.meetingsDalamProses} Proses
                </span>
                <span className="text-slate-300">•</span>
                <span className="text-slate-500">
                  {summary.kpi.meetingsBelumDimulai} Belum
                </span>
              </div>
            </div>

            <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between gap-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    Total Tindak Lanjut
                  </span>
                  <div className="text-2xl font-extrabold text-slate-900 tabular-nums mt-0.5">
                    {summary.kpi.totalActionItems}
                  </div>
                </div>
                <div className="w-9 h-9 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-700 shrink-0">
                  <ListTodo className="w-4 h-4" />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] pt-1.5 border-t border-slate-100">
                <span className="font-semibold text-emerald-700">
                  {summary.kpi.completedActionItems} Selesai
                </span>
                <span className="text-slate-300">•</span>
                <span className="font-semibold text-[#31889C]">
                  {summary.kpi.inProgressActionItems} Jalan
                </span>
                <span className="text-slate-300">•</span>
                <span className="text-amber-700 font-medium">
                  {summary.kpi.pendingActionItems} Menunggu
                </span>
              </div>
            </div>
          </div>

          {/* ── TABBED REKAP TABLES (PER TIM | PER PERIODE | PER TAHUN | DAFTAR KEGIATAN) ── */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="px-4 sm:px-5 pt-3 border-b border-slate-200 flex items-center gap-1 overflow-x-auto bg-slate-50/60">
              {[
                {
                  key: 'team' as ReportTab,
                  label: 'Rekap Per Tim',
                  count: summary.teamSummary.length,
                  Icon: Layers,
                },
                {
                  key: 'period' as ReportTab,
                  label: 'Rekap Per Periode',
                  count: summary.trend.length,
                  Icon: Clock,
                },
                {
                  key: 'year' as ReportTab,
                  label: 'Rekap Per Tahun',
                  count: summary.yearlySummary.length,
                  Icon: Calendar,
                },
                {
                  key: 'meetings' as ReportTab,
                  label: 'Daftar Kegiatan',
                  count: summary.meetings.length,
                  Icon: FileText,
                },
              ].map((t) => {
                const isActive = activeTab === t.key;
                const Icon = t.Icon;
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setActiveTab(t.key)}
                    className={cn(
                      'inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-bold border-b-2 transition-colors whitespace-nowrap cursor-pointer rounded-t-lg',
                      isActive
                        ? 'border-[#31889C] text-[#1E6B7B] bg-white'
                        : 'border-transparent text-slate-500 hover:text-slate-800 hover:bg-white/60'
                    )}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{t.label}</span>
                    <span
                      className={cn(
                        'px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums',
                        isActive
                          ? 'bg-[#31889C] text-white'
                          : 'bg-slate-200/80 text-slate-600'
                      )}
                    >
                      {t.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* TAB 1: REKAP PER TIM */}
            {activeTab === 'team' && (
              <div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 font-semibold">
                      <tr>
                        <th className="py-3.5 px-4">Tim Kerja</th>
                        <th className="py-3.5 px-3 text-center">Kegiatan</th>
                        <th className="py-3.5 px-3 text-center">Status Kegiatan</th>
                        <th className="py-3.5 px-3 text-center">Tindak Lanjut</th>
                        <th className="py-3.5 px-3 text-center">Selesai</th>
                        <th className="py-3.5 px-3 text-center">Berjalan</th>
                        <th className="py-3.5 px-3 text-center">Menunggu</th>
                        <th className="py-3.5 px-3 text-center">Terlambat</th>
                        <th className="py-3.5 px-4 text-center">Penyelesaian</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-700">
                      {summary.teamSummary.map((team) => {
                        const isClickable = selectedTeam === 'ALL';
                        return (
                          <tr
                            key={team.id}
                            onClick={() => {
                              if (isClickable) setSelectedTeam(team.code);
                            }}
                            title={
                              isClickable
                                ? `Klik untuk memfilter laporan khusus ${team.name}`
                                : undefined
                            }
                            className={cn(
                              'transition-colors',
                              isClickable
                                ? 'hover:bg-[#F0F8FA] cursor-pointer'
                                : 'hover:bg-slate-50/70'
                            )}
                          >
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-2">
                                <span className="px-1.5 py-0.5 rounded bg-[#E8F5F7] border border-[#BCE3EB] text-[#1E6B7B] font-mono text-[10.5px] font-bold">
                                  {team.code}
                                </span>
                                <span className="font-bold text-slate-900">{team.name}</span>
                              </div>
                            </td>
                            <td className="py-3 px-3 text-center font-bold text-slate-900 tabular-nums">
                              {team.totalMeetings}
                            </td>
                            <td className="py-3 px-3 text-center whitespace-nowrap tabular-nums">
                              <span className="text-emerald-700 font-semibold">
                                {team.meetingsSelesai} Sls
                              </span>
                              <span className="text-slate-300 mx-1">/</span>
                              <span className="text-blue-700 font-semibold">
                                {team.meetingsDalamProses} Prs
                              </span>
                              <span className="text-slate-300 mx-1">/</span>
                              <span className="text-slate-500">
                                {team.meetingsBelumDimulai} Blm
                              </span>
                            </td>
                            <td className="py-3 px-3 text-center font-semibold tabular-nums">
                              {team.totalActionItems}
                            </td>
                            <td className="py-3 px-3 text-center text-emerald-700 font-semibold tabular-nums">
                              {team.completed}
                            </td>
                            <td className="py-3 px-3 text-center text-[#31889C] font-semibold tabular-nums">
                              {team.inProgress}
                            </td>
                            <td className="py-3 px-3 text-center text-slate-500 tabular-nums">
                              {team.pending}
                            </td>
                            <td className="py-3 px-3 text-center tabular-nums">
                              {team.overdue > 0 ? (
                                <span className="px-2 py-0.5 rounded-full bg-red-50 text-red-600 font-bold border border-red-200">
                                  {team.overdue}
                                </span>
                              ) : (
                                <span className="text-slate-400">0</span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-center">
                              <div className="flex items-center justify-center gap-2">
                                <div className="w-16 h-2 bg-slate-100 rounded-full overflow-hidden">
                                  <div
                                    className={cn(
                                      'h-full rounded-full transition-all duration-500',
                                      team.completionRate >= 75
                                        ? 'bg-emerald-600'
                                        : team.completionRate >= 40
                                        ? 'bg-[#31889C]'
                                        : 'bg-slate-400'
                                    )}
                                    style={{ width: `${Math.min(100, team.completionRate)}%` }}
                                  />
                                </div>
                                <span className="min-w-[38px] text-right font-bold text-slate-800 tabular-nums">
                                  {team.completionRate}%
                                </span>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot className="bg-amber-50/70 border-t-2 border-amber-200 text-amber-950 font-bold tabular-nums">
                      <tr>
                        <td className="py-3 px-4">{summary.teamTotalRow.name}</td>
                        <td className="py-3 px-3 text-center">
                          {summary.teamTotalRow.totalMeetings}
                        </td>
                        <td className="py-3 px-3 text-center whitespace-nowrap text-[11px]">
                          {summary.teamTotalRow.meetingsSelesai} Sls /{' '}
                          {summary.teamTotalRow.meetingsDalamProses} Prs /{' '}
                          {summary.teamTotalRow.meetingsBelumDimulai} Blm
                        </td>
                        <td className="py-3 px-3 text-center">
                          {summary.teamTotalRow.totalActionItems}
                        </td>
                        <td className="py-3 px-3 text-center text-emerald-800">
                          {summary.teamTotalRow.completed}
                        </td>
                        <td className="py-3 px-3 text-center text-[#1E6B7B]">
                          {summary.teamTotalRow.inProgress}
                        </td>
                        <td className="py-3 px-3 text-center">
                          {summary.teamTotalRow.pending}
                        </td>
                        <td className="py-3 px-3 text-center text-red-700">
                          {summary.teamTotalRow.overdue}
                        </td>
                        <td className="py-3 px-4 text-center text-emerald-800">
                          {summary.teamTotalRow.completionRate}%
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
                {selectedTeam === 'ALL' && (
                  <div className="px-4 py-2.5 bg-slate-50/60 border-t border-slate-100 text-[11px] text-slate-500">
                    Tips: Klik salah satu baris tim kerja di atas untuk memfilter laporan dan mengunduh Excel khusus tim tersebut.
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: REKAP PER PERIODE */}
            {activeTab === 'period' && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 font-semibold">
                    <tr>
                      <th className="py-3.5 px-4">Bagian Periode</th>
                      <th className="py-3.5 px-4 w-60">Distribusi Kegiatan</th>
                      <th className="py-3.5 px-3 text-center">Kegiatan</th>
                      <th className="py-3.5 px-3 text-center">Tindak Lanjut</th>
                      <th className="py-3.5 px-3 text-center">Selesai</th>
                      <th className="py-3.5 px-3 text-center">Terlambat</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700 tabular-nums">
                    {summary.trend.map((pt) => {
                      const pctWidth = Math.round(
                        (pt.totalMeetings / maxTrendMeetings) * 100
                      );
                      return (
                        <tr
                          key={pt.key}
                          className="hover:bg-[#F0F8FA]/60 transition-colors"
                        >
                          <td className="py-2.5 px-4 font-semibold text-slate-900">
                            <span>{pt.label}</span>
                            {pt.subLabel && (
                              <span className="ml-1.5 text-[11px] font-normal text-slate-400">
                                ({pt.subLabel})
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-[#31889C] rounded-full transition-all duration-500"
                                style={{ width: `${pctWidth}%` }}
                              />
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-center font-bold text-slate-900">
                            {pt.totalMeetings}
                          </td>
                          <td className="py-2.5 px-3 text-center font-medium">
                            {pt.totalActionItems}
                          </td>
                          <td className="py-2.5 px-3 text-center font-semibold text-emerald-700">
                            {pt.completed}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            {pt.overdue > 0 ? (
                              <span className="px-2 py-0.5 rounded-full bg-red-50 text-red-600 font-bold border border-red-200">
                                {pt.overdue}
                              </span>
                            ) : (
                              <span className="text-slate-400">0</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="bg-amber-50/70 border-t-2 border-amber-200 text-amber-950 font-bold tabular-nums">
                    <tr>
                      <td className="py-3 px-4" colSpan={2}>
                        TOTAL PERIODE ({summary.period.label})
                      </td>
                      <td className="py-3 px-3 text-center">{trendTotals.meetings}</td>
                      <td className="py-3 px-3 text-center">{trendTotals.items}</td>
                      <td className="py-3 px-3 text-center text-emerald-800">
                        {trendTotals.completed}
                      </td>
                      <td className="py-3 px-3 text-center text-red-700">
                        {trendTotals.overdue}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}

            {/* TAB 3: REKAP PER TAHUN */}
            {activeTab === 'year' && (
              <div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 font-semibold">
                      <tr>
                        <th className="py-3.5 px-4">Tahun</th>
                        <th className="py-3.5 px-3 text-center">Total Kegiatan</th>
                        <th className="py-3.5 px-3 text-center">Status Kegiatan</th>
                        <th className="py-3.5 px-3 text-center">Tindak Lanjut</th>
                        <th className="py-3.5 px-3 text-center">Selesai</th>
                        <th className="py-3.5 px-3 text-center">Berjalan</th>
                        <th className="py-3.5 px-3 text-center">Menunggu</th>
                        <th className="py-3.5 px-3 text-center">Terlambat</th>
                        <th className="py-3.5 px-4 text-center">Penyelesaian</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-700 tabular-nums">
                      {summary.yearlySummary.map((row) => {
                        const isSelected = row.year === selectedYear && period === 'YEAR';
                        return (
                          <tr
                            key={row.year}
                            onClick={() => {
                              setPeriod('YEAR');
                              setSelectedYear(row.year);
                            }}
                            title={`Klik untuk memfilter laporan Tahun ${row.year}`}
                            className={cn(
                              'cursor-pointer transition-colors',
                              isSelected
                                ? 'bg-[#F0F8FA] font-semibold'
                                : 'hover:bg-slate-50'
                            )}
                          >
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-slate-900">{row.label}</span>
                                {isSelected && (
                                  <span className="px-1.5 py-0.5 rounded bg-[#31889C] text-white text-[10px] font-bold">
                                    Aktif
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-3 text-center font-bold text-slate-900">
                              {row.totalMeetings}
                            </td>
                            <td className="py-3 px-3 text-center whitespace-nowrap">
                              <span className="text-emerald-700 font-semibold">
                                {row.meetingsSelesai} Sls
                              </span>
                              <span className="text-slate-300 mx-1">/</span>
                              <span className="text-blue-700 font-semibold">
                                {row.meetingsDalamProses} Prs
                              </span>
                              <span className="text-slate-300 mx-1">/</span>
                              <span className="text-slate-500">
                                {row.meetingsBelumDimulai} Blm
                              </span>
                            </td>
                            <td className="py-3 px-3 text-center font-semibold">
                              {row.totalActionItems}
                            </td>
                            <td className="py-3 px-3 text-center text-emerald-700 font-semibold">
                              {row.completed}
                            </td>
                            <td className="py-3 px-3 text-center text-[#31889C] font-semibold">
                              {row.inProgress}
                            </td>
                            <td className="py-3 px-3 text-center text-slate-500">
                              {row.pending}
                            </td>
                            <td className="py-3 px-3 text-center">
                              {row.overdue > 0 ? (
                                <span className="px-2 py-0.5 rounded-full bg-red-50 text-red-600 font-bold border border-red-200">
                                  {row.overdue}
                                </span>
                              ) : (
                                <span className="text-slate-400">0</span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-center">
                              <div className="flex items-center justify-center gap-2">
                                <div className="w-16 h-2 bg-slate-100 rounded-full overflow-hidden">
                                  <div
                                    className="h-full rounded-full bg-emerald-600 transition-all duration-500"
                                    style={{ width: `${Math.min(100, row.completionRate)}%` }}
                                  />
                                </div>
                                <span className="min-w-[38px] text-right font-bold text-slate-800">
                                  {row.completionRate}%
                                </span>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot className="bg-amber-50/70 border-t-2 border-amber-200 text-amber-950 font-bold tabular-nums">
                      <tr>
                        <td className="py-3 px-4">{summary.yearlyTotalRow.label}</td>
                        <td className="py-3 px-3 text-center">
                          {summary.yearlyTotalRow.totalMeetings}
                        </td>
                        <td className="py-3 px-3 text-center whitespace-nowrap text-[11px]">
                          {summary.yearlyTotalRow.meetingsSelesai} Sls /{' '}
                          {summary.yearlyTotalRow.meetingsDalamProses} Prs /{' '}
                          {summary.yearlyTotalRow.meetingsBelumDimulai} Blm
                        </td>
                        <td className="py-3 px-3 text-center">
                          {summary.yearlyTotalRow.totalActionItems}
                        </td>
                        <td className="py-3 px-3 text-center text-emerald-800">
                          {summary.yearlyTotalRow.completed}
                        </td>
                        <td className="py-3 px-3 text-center text-[#1E6B7B]">
                          {summary.yearlyTotalRow.inProgress}
                        </td>
                        <td className="py-3 px-3 text-center">
                          {summary.yearlyTotalRow.pending}
                        </td>
                        <td className="py-3 px-3 text-center text-red-700">
                          {summary.yearlyTotalRow.overdue}
                        </td>
                        <td className="py-3 px-4 text-center text-emerald-800">
                          {summary.yearlyTotalRow.completionRate}%
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
                <div className="px-4 py-2.5 bg-slate-50/60 border-t border-slate-100 text-[11px] text-slate-500">
                  Menampilkan rekap lintas tahun untuk cakupan tim terpilih ({summary.teamName}). Klik baris tahun untuk membuka rincian tahun tersebut.
                </div>
              </div>
            )}

            {/* TAB 4: DAFTAR KEGIATAN */}
            {activeTab === 'meetings' && (
              <div>
                {summary.meetings.length === 0 ? (
                  <div className="p-8 text-center text-slate-400 text-xs">
                    Tidak ada kegiatan tercatat untuk filter periode &amp; tim yang dipilih.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 font-semibold">
                        <tr>
                          <th className="py-3.5 px-3 w-12 text-center">No</th>
                          <th className="py-3.5 px-3">No. Kegiatan</th>
                          <th className="py-3.5 px-3">Judul Kegiatan</th>
                          <th className="py-3.5 px-3 whitespace-nowrap">Tanggal</th>
                          <th className="py-3.5 px-3">Tim Kerja</th>
                          <th className="py-3.5 px-3 text-center">Status</th>
                          <th className="py-3.5 px-3 text-center">Catatan</th>
                          <th className="py-3.5 px-3 text-center">Tindak Lanjut</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-slate-700">
                        {summary.meetings.map((m, idx) => (
                          <tr
                            key={m.id}
                            className="hover:bg-[#F0F8FA]/70 transition-colors"
                          >
                            <td className="py-3 px-3 text-center text-slate-400 tabular-nums">
                              {idx + 1}
                            </td>
                            <td className="py-3 px-3 font-mono font-bold text-[#1E6B7B] whitespace-nowrap">
                              <Link
                                href={`/arsip-kegiatan/${m.id}`}
                                className="hover:underline inline-flex items-center gap-1"
                              >
                                <span>{m.meetingNumber}</span>
                                <ExternalLink className="w-3 h-3 opacity-60" />
                              </Link>
                            </td>
                            <td
                              className="py-3 px-3 font-medium text-slate-900 max-w-sm truncate"
                              title={m.title}
                            >
                              {m.title}
                            </td>
                            <td className="py-3 px-3 text-slate-600 whitespace-nowrap">
                              {m.formattedDate}
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap">
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700 font-semibold text-[11px]">
                                {m.teamCode}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-center whitespace-nowrap">
                              <span
                                className={cn(
                                  'inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-semibold border',
                                  m.progressStatus === 'Selesai'
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : m.progressStatus === 'Dalam Proses'
                                    ? 'bg-blue-50 text-blue-700 border-blue-200'
                                    : 'bg-slate-100 text-slate-600 border-slate-200'
                                )}
                              >
                                {m.progressStatus}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-center whitespace-nowrap">
                              {m.hasMinutes ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  <CheckCircle2 className="w-3 h-3" />
                                  Tersedia
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-red-50 text-red-700 border border-red-200">
                                  <FileX className="w-3 h-3" />
                                  Belum ada
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-3 text-center whitespace-nowrap tabular-nums">
                              {m.totalActionItems > 0 ? (
                                <span className="font-semibold text-slate-700">
                                  {m.completedActionItems}/{m.totalActionItems} Selesai
                                </span>
                              ) : (
                                <span className="text-slate-400 italic">0 item</span>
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
          </div>
        </div>
      )}
    </div>
  );
}
