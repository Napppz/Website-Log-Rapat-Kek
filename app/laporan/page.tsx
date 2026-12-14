import React, { Suspense } from 'react';
import { Metadata } from 'next';
import { Loader2 } from 'lucide-react';
import { getReportSummary } from '@/lib/report/report-service';
import { LaporanClient } from './laporan-client';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const metadata: Metadata = {
  title: 'Laporan Kegiatan & Tindak Lanjut — Biro 3 Dewan Nasional KEK',
  description:
    'Pusat laporan rekapitulasi aktivitas kegiatan dan tindak lanjut per periode, per tahun, dan per tim kerja Biro 3 Sekretariat Dewan Nasional KEK RI dengan ekspor Excel.',
};

export default async function LaporanPage() {
  const initialReport = await getReportSummary({
    period: 'YEAR',
    biro: 'ALL',
    team: 'ALL',
  }).catch(() => null);

  return (
    <Suspense
      fallback={
        <div className="flex h-64 items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-[#31889C]" />
        </div>
      }
    >
      <LaporanClient initialReport={initialReport} />
    </Suspense>
  );
}
