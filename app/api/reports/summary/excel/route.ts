import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/authorization';
import { reportQuerySchema } from '@/lib/validations/report';
import { getReportSummary, formatWibDateIso } from '@/lib/report/report-service';
import { generateReportExcel } from '@/lib/report/report-excel-generator';

export const dynamic = 'force-dynamic';

const MONTH_SLUGS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
];

function buildPeriodSlug(summary: Awaited<ReturnType<typeof getReportSummary>>): string {
  const p = summary.period;
  switch (p.period) {
    case 'WEEK':
      return 'Mingguan';
    case 'MONTH': {
      const mSlug = p.month ? MONTH_SLUGS[p.month - 1] || `Bulan-${p.month}` : 'Bulanan';
      return `Bulanan-${mSlug}-${p.year}`;
    }
    case 'QUARTER': {
      const qRoman = ['I', 'II', 'III', 'IV'][(p.quarter || 1) - 1] || 'I';
      return `Triwulan-${qRoman}-${p.year}`;
    }
    case 'SEMESTER': {
      const sRoman = p.semester === 2 ? 'II' : 'I';
      return `Semester-${sRoman}-${p.year}`;
    }
    case 'YEAR':
      return `Tahunan-${p.year}`;
    case 'ALL':
      return 'Semua-Periode';
    case 'CUSTOM':
      return `Kustom-${p.startDateIso}_sd_${p.endDateIso}`;
    default:
      return 'Laporan';
  }
}

export async function GET(request: NextRequest) {
  try {
    // 1. Authentication
    try {
      await requireAuth();
    } catch {
      return NextResponse.json(
        { error: 'Unauthorized: Anda harus masuk ke sistem terlebih dahulu.' },
        { status: 401 }
      );
    }

    // 2. Parse & validate query parameters
    const { searchParams } = new URL(request.url);
    const rawParams = {
      period: searchParams.get('period') || 'YEAR',
      biro: searchParams.get('biro') || 'ALL',
      team: searchParams.get('team') || 'ALL',
      year: searchParams.get('year') || undefined,
      month: searchParams.get('month') || undefined,
      quarter: searchParams.get('quarter') || undefined,
      semester: searchParams.get('semester') || undefined,
      startDate: searchParams.get('startDate') || undefined,
      endDate: searchParams.get('endDate') || undefined,
    };

    const parsed = reportQuerySchema.safeParse(rawParams);
    if (!parsed.success) {
      const errorMsg = parsed.error.issues.map((i) => i.message).join('; ');
      return NextResponse.json(
        { error: `Parameter tidak valid: ${errorMsg}` },
        { status: 400 }
      );
    }

    // 3. Fetch summary data
    const summary = await getReportSummary(parsed.data);

    // 4. Generate XLSX buffer
    const xlsxBuffer = await generateReportExcel(summary);

    // 5. Construct sanitized filename
    const todayWibIso = formatWibDateIso(new Date());
    const periodSlug = buildPeriodSlug(summary);
    const scopeSlug =
      summary.team && summary.team !== 'ALL'
        ? `-Tim-${summary.team}`
        : summary.biro !== 'ALL'
        ? `-${summary.biro}`
        : '-Semua-Tim';
    const rawFilename = `Laporan-Biro3-${periodSlug}${scopeSlug}-${todayWibIso}.xlsx`;
    const filename = rawFilename.replace(/[^a-zA-Z0-9_.-]/g, '_');

    // 6. Return XLSX response
    return new Response(new Uint8Array(xlsxBuffer), {
      status: 200,
      headers: {
        'Content-Type':
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Content-Length': String(xlsxBuffer.length),
        'Cache-Control': 'no-store, no-cache, must-revalidate',
      },
    });
  } catch (error: any) {
    console.error('Error generating report Excel:', error);
    return NextResponse.json(
      { error: error?.message || 'Gagal menghasilkan dokumen Excel laporan berkala.' },
      { status: 500 }
    );
  }
}
