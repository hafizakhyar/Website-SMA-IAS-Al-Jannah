import { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, CalendarDays, ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import type { AcademicPeriod, ExamItem, KaldikCategory, KaldikItem } from '../types/portal';
import { FormatToolbar } from './FormatToolbar';
import { formatRentangTanggal, getKaldikCategoryAccent } from '../utils/formatters';
import { downloadKaldikFormat, parseKaldikCsv } from '../utils/formatTemplates';

interface KaldikViewProps {
  selectedPeriod: AcademicPeriod;
  kaldik: KaldikItem[];
  exams?: ExamItem[];
  isAdmin: boolean;
  canUseFormats?: boolean;
  onAddKaldik: (payload: Omit<KaldikItem, 'id'>) => Promise<void>;
  onDeleteKaldik: (id: string) => Promise<void>;
  onNavigateToExams?: () => void;
}

const KATEGORI_KALDIK: ('Semua' | KaldikCategory)[] = [
  'Semua',
  'Hari Efektif',
  'Asesmen & Ujian',
  'Kegiatan Kesiswaan',
  'Pembagian Rapor',
  'Libur Nasional',
];

const NAMA_BULAN = [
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

const HARI_SINGKAT = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

function getDefaultMonthForPeriod(
  period: AcademicPeriod,
  kaldikItems: KaldikItem[]
): { year: number; month: number; defaultDay: string } {
  const firstEvent = kaldikItems[0];
  if (firstEvent && firstEvent.tanggalMulai) {
    const [y, m] = firstEvent.tanggalMulai.split('-').map(Number);
    if (!isNaN(y) && !isNaN(m)) {
      return { year: y, month: m - 1, defaultDay: firstEvent.tanggalMulai };
    }
  }
  const [y, m] = period.tanggalMulai.split('-').map(Number);
  if (!isNaN(y) && !isNaN(m)) {
    return { year: y, month: m - 1, defaultDay: period.tanggalMulai };
  }
  return { year: 2026, month: 11, defaultDay: '2026-12-01' };
}

export function KaldikView({
  selectedPeriod,
  kaldik,
  exams = [],
  isAdmin,
  canUseFormats,
  onAddKaldik,
  onDeleteKaldik,
  onNavigateToExams,
}: KaldikViewProps) {
  const canInput = isAdmin || Boolean(canUseFormats);
  const [viewMode, setViewMode] = useState<'kalender' | 'tabel'>('kalender');
  const [kategoriFilter, setKategoriFilter] = useState<'Semua' | KaldikCategory>('Semua');
  const [currentMonth, setCurrentMonth] = useState({ year: 2026, month: 11 });
  const [selectedDay, setSelectedDay] = useState<string>('2026-12-01');
  const [showAddForm, setShowAddForm] = useState(false);

  const [formState, setFormState] = useState({
    judul: '',
    tanggalMulai: selectedPeriod.tanggalMulai,
    tanggalSelesai: selectedPeriod.tanggalMulai,
    kategori: 'Kegiatan Kesiswaan' as KaldikCategory,
    keterangan: '',
    untukSiapa: 'Seluruh Siswa',
  });

  useEffect(() => {
    const target = getDefaultMonthForPeriod(selectedPeriod, kaldik);
    setCurrentMonth({ year: target.year, month: target.month });
    setSelectedDay(target.defaultDay);
    setFormState((prev) => ({
      ...prev,
      tanggalMulai: selectedPeriod.tanggalMulai,
      tanggalSelesai: selectedPeriod.tanggalMulai,
    }));
  }, [selectedPeriod.id]);

  const linkedExamByKaldikId = useMemo(() => {
    const map = new Map<string, ExamItem>();
    for (const ex of exams) {
      if (ex.syncToKaldik && ex.linkedKaldikId) {
        map.set(ex.linkedKaldikId, ex);
      }
    }
    return map;
  }, [exams]);

  const filteredKaldik = useMemo(() => {
    return kaldik
      .filter((k) => (kategoriFilter === 'Semua' ? true : k.kategori === kategoriFilter))
      .sort((a, b) => a.tanggalMulai.localeCompare(b.tanggalMulai));
  }, [kaldik, kategoriFilter]);

  const calendarDays = useMemo(() => {
    const firstDay = new Date(currentMonth.year, currentMonth.month, 1);
    const daysInMonth = new Date(currentMonth.year, currentMonth.month + 1, 0).getDate();
    const startOffset = (firstDay.getDay() + 6) % 7;

    const cells: { dateStr: string | null; dayNum: number | null }[] = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push({ dateStr: null, dayNum: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const m = String(currentMonth.month + 1).padStart(2, '0');
      const day = String(d).padStart(2, '0');
      cells.push({
        dateStr: `${currentMonth.year}-${m}-${day}`,
        dayNum: d,
      });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ dateStr: null, dayNum: null });
    }
    return cells;
  }, [currentMonth]);

  function eventsOnDate(dateStr: string): KaldikItem[] {
    return filteredKaldik.filter(
      (k) => dateStr >= k.tanggalMulai && dateStr <= k.tanggalSelesai
    );
  }

  function shiftMonth(delta: number) {
    setCurrentMonth((prev) => {
      const next = new Date(prev.year, prev.month + delta, 1);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  }

  async function handleAddSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!formState.judul.trim() || !formState.tanggalMulai) return;
    await onAddKaldik({
      ...formState,
      judul: formState.judul.trim(),
      tanggalSelesai: formState.tanggalSelesai || formState.tanggalMulai,
      semester: selectedPeriod.semester,
      tahunAjaran: selectedPeriod.tahunAjaran,
    });
    setFormState((prev) => ({ ...prev, judul: '', keterangan: '' }));
    setShowAddForm(false);
  }

  const selectedDateEvents = selectedDay ? eventsOnDate(selectedDay) : [];

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-16">
      <div className="flex flex-col justify-between gap-4 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
            Tahun Ajaran {selectedPeriod.tahunAjaran} · Semester {selectedPeriod.semester} ·{' '}
            {selectedPeriod.status}
          </p>
          <h1 className="mt-1 font-serif text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] sm:text-3xl">
            Kalender Pendidikan (Kaldik)
          </h1>
          <p className="mt-1 text-sm text-[#4A4740] dark:text-[#D5D2CA]">
            Jadwal hari efektif, asesmen semester, pembagian rapor, dan hari libur sekolah.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] p-1">
            <button
              type="button"
              onClick={() => setViewMode('kalender')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'kalender'
                  ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-sm'
                  : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
              }`}
            >
              Tampilan Kalender
            </button>
            <button
              type="button"
              onClick={() => setViewMode('tabel')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'tabel'
                  ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-sm'
                  : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
              }`}
            >
              Tabel Lini Masa
            </button>
          </div>
          {canInput && (
            <>
              <FormatToolbar
                onDownloadFormat={() => downloadKaldikFormat(selectedPeriod)}
                onImportFile={async (file) => {
                  const items = await parseKaldikCsv(file, selectedPeriod);
                  for (const item of items) {
                    await onAddKaldik(item);
                  }
                  return { imported: items.length };
                }}
              />
              <button
                type="button"
                onClick={() => setShowAddForm((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-3.5 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah Agenda Kaldik
              </button>
            </>
          )}
        </div>
      </div>

      {/* Admin / Guru Add Kaldik Form */}
      {canInput && showAddForm && (
        <form
          onSubmit={handleAddSubmit}
          className="rounded-xl border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
            <h2 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              Tambah Agenda Kaldik ({selectedPeriod.tahunAjaran} - {selectedPeriod.semester})
            </h2>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="text-xs text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
            >
              Tutup
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Nama Agenda</label>
              <input
                type="text"
                required
                value={formState.judul}
                onChange={(e) => setFormState({ ...formState, judul: e.target.value })}
                placeholder="Contoh: Penilaian Tengah Semester Genap"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Kategori</label>
              <select
                value={formState.kategori}
                onChange={(e) =>
                  setFormState({ ...formState, kategori: e.target.value as KaldikCategory })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              >
                <option value="Hari Efektif">Hari Efektif</option>
                <option value="Asesmen & Ujian">Asesmen & Ujian</option>
                <option value="Kegiatan Kesiswaan">Kegiatan Kesiswaan</option>
                <option value="Pembagian Rapor">Pembagian Rapor</option>
                <option value="Libur Nasional">Libur Nasional</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Sasaran</label>
              <input
                type="text"
                value={formState.untukSiapa}
                onChange={(e) => setFormState({ ...formState, untukSiapa: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Tanggal Mulai</label>
              <input
                type="date"
                required
                value={formState.tanggalMulai}
                onChange={(e) =>
                  setFormState({ ...formState, tanggalMulai: e.target.value })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Tanggal Selesai</label>
              <input
                type="date"
                value={formState.tanggalSelesai}
                onChange={(e) =>
                  setFormState({ ...formState, tanggalSelesai: e.target.value })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm font-mono"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Keterangan</label>
              <input
                type="text"
                value={formState.keterangan}
                onChange={(e) => setFormState({ ...formState, keterangan: e.target.value })}
                placeholder="Catatan singkat pelaksanaan"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7]"
            >
              Simpan & Siarkan ke Kaldik
            </button>
          </div>
        </form>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] p-1">
          {KATEGORI_KALDIK.map((kat) => (
            <button
              key={kat}
              type="button"
              onClick={() => setKategoriFilter(kat)}
              className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                kategoriFilter === kat
                  ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-sm'
                  : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
              }`}
            >
              {kat}
            </button>
          ))}
        </div>
        <span className="font-mono text-xs text-[#6B675F] dark:text-[#A09C92] tabular-nums">
          {filteredKaldik.length} agenda kaldik
        </span>
      </div>

      {/* View 1: Monthly Calendar Grid + Selected Day Panel */}
      {viewMode === 'kalender' ? (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4 sm:p-5 lg:col-span-2">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                {NAMA_BULAN[currentMonth.month]} {currentMonth.year}
              </h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => shiftMonth(-1)}
                  className="rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] p-1.5 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                  aria-label="Bulan sebelumnya"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = getDefaultMonthForPeriod(selectedPeriod, kaldik);
                    setCurrentMonth({ year: target.year, month: target.month });
                    setSelectedDay(target.defaultDay);
                  }}
                  className="rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] px-2.5 py-1.5 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                >
                  Awal Periode
                </button>
                <button
                  type="button"
                  onClick={() => shiftMonth(1)}
                  className="rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] p-1.5 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                  aria-label="Bulan berikutnya"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-2 text-center text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
              {HARI_SINGKAT.map((h) => (
                <div key={h}>{h}</div>
              ))}
            </div>

            <div className="mt-2 grid grid-cols-7 gap-1">
              {calendarDays.map((cell, idx) => {
                if (!cell.dateStr || !cell.dayNum) {
                  return (
                    <div
                      key={`empty-${idx}`}
                      className="min-h-[76px] rounded-md bg-[#FAF9F7]/50"
                    />
                  );
                }
                const dayEvents = eventsOnDate(cell.dateStr);
                const isSelected = selectedDay === cell.dateStr;
                return (
                  <button
                    key={cell.dateStr}
                    type="button"
                    onClick={() => setSelectedDay(cell.dateStr!)}
                    className={`flex min-h-[76px] flex-col items-start rounded-md border p-1.5 text-left transition-colors ${
                      isSelected
                        ? 'border-[#1C1B18] dark:border-[#E8E6DF] bg-[#FAF9F7] dark:bg-[#171714]'
                        : 'border-[#E7E5E0]/70 bg-white dark:bg-[#1B1B18] hover:bg-[#FAF9F7] dark:hover:bg-[#22211E]'
                    }`}
                  >
                    <span className="font-mono text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
                      {cell.dayNum}
                    </span>
                    <div className="mt-1 w-full space-y-1">
                      {dayEvents.slice(0, 2).map((ev) => (
                        <div
                          key={ev.id}
                          className={`truncate rounded border px-1 py-0.5 text-[10px] font-medium ${getKaldikCategoryAccent(
                            ev.kategori
                          )}`}
                        >
                          {ev.judul}
                        </div>
                      ))}
                      {dayEvents.length > 2 && (
                        <p className="text-[10px] font-medium text-[#6B675F] dark:text-[#A09C92]">
                          +{dayEvents.length - 2} agenda
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-5">
            <div className="flex items-center gap-2 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
              <CalendarDays className="h-4 w-4 text-[#4A4740] dark:text-[#D5D2CA]" />
              <h3 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                Agenda Tanggal{' '}
                <span className="font-mono tabular-nums">{selectedDay}</span>
              </h3>
            </div>
            <div className="mt-4 space-y-3">
              {selectedDateEvents.length === 0 ? (
                <p className="text-xs leading-relaxed text-[#6B675F] dark:text-[#A09C92]">
                  Tidak ada agenda khusus Kaldik pada tanggal ini. Klik tanggal lain yang
                  memiliki label agenda untuk melihat rinciannya.
                </p>
              ) : (
                selectedDateEvents.map((ev) => {
                  const linkedExam = linkedExamByKaldikId.get(ev.id);
                  return (
                    <div
                      key={ev.id}
                      className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                        <span className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">{ev.kategori}</span>
                        <span>Semester {ev.semester}</span>
                      </div>
                      <p className="mt-1 text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">{ev.judul}</p>
                      <p className="mt-1 font-mono text-[11px] text-[#4A4740] dark:text-[#D5D2CA] tabular-nums">
                        {formatRentangTanggal(ev.tanggalMulai, ev.tanggalSelesai, false)}
                      </p>
                      <p className="mt-2 text-xs leading-relaxed text-[#4A4740] dark:text-[#D5D2CA]">
                        {ev.keterangan}
                      </p>
                      <p className="mt-2 text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                        Sasaran: {ev.untukSiapa}
                      </p>
                      {linkedExam && onNavigateToExams && (
                        <button
                          type="button"
                          onClick={onNavigateToExams}
                          className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700 dark:text-teal-400 hover:underline"
                        >
                          Terhubung Data Ujian ({linkedExam.kelompok} · {linkedExam.kode})
                          <ArrowUpRight className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18]">
          <table className="w-full min-w-[760px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] text-xs font-semibold text-[#4A4740] dark:text-[#D5D2CA]">
                <th className="px-4 py-3">Tanggal Pelaksanaan</th>
                <th className="px-4 py-3">Agenda Kalender Pendidikan</th>
                <th className="px-4 py-3">Kategori</th>
                <th className="px-4 py-3">Periode</th>
                <th className="px-4 py-3">Sasaran</th>
                {isAdmin && <th className="px-4 py-3 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27]">
              {filteredKaldik.length === 0 ? (
                <tr>
                  <td
                    colSpan={isAdmin ? 6 : 5}
                    className="px-4 py-10 text-center text-sm text-[#6B675F] dark:text-[#A09C92]"
                  >
                    Belum ada agenda Kaldik pada periode ini.
                  </td>
                </tr>
              ) : (
                filteredKaldik.map((item) => {
                  const linkedExam = linkedExamByKaldikId.get(item.id);
                  return (
                    <tr key={item.id} className="hover:bg-[#FAF9F7] dark:hover:bg-[#22211E]">
                      <td className="px-4 py-3 font-mono text-xs text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums whitespace-nowrap">
                        {formatRentangTanggal(item.tanggalMulai, item.tanggalSelesai)}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-[#1C1B18] dark:text-[#F3F2EE]">{item.judul}</p>
                        {item.keterangan && (
                          <p className="mt-0.5 text-xs text-[#6B675F] dark:text-[#A09C92]">{item.keterangan}</p>
                        )}
                        {linkedExam && onNavigateToExams && (
                          <button
                            type="button"
                            onClick={onNavigateToExams}
                            className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700 dark:text-teal-400 hover:underline"
                          >
                            Terhubung Data Ujian ({linkedExam.kelompok} · {linkedExam.kode})
                            <ArrowUpRight className="h-3 w-3" />
                          </button>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA] whitespace-nowrap">
                        {item.kategori}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#4A4740] dark:text-[#D5D2CA] whitespace-nowrap">
                        {item.tahunAjaran} · {item.semester}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#4A4740] dark:text-[#D5D2CA]">{item.untukSiapa}</td>
                    {isAdmin && (
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteKaldik(item.id)}
                          className="rounded p-1.5 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/65"
                          title="Hapus agenda kaldik"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
