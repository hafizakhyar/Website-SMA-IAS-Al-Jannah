import { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Flag,
  Landmark,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { AcademicPeriod, DiknasCalendarItem, DiknasCategory } from '../types/portal';
import { formatRentangTanggal, triggerFileDownload } from '../utils/formatters';
import { triggerSafeA4Print } from '../utils/printCoordinator';
import { buildConfidentialCsv } from '../utils/security';
import { ConfirmDialog } from './ConfirmDialog';
import { PrintConfidentialityFooter } from './SecurityIndicators';

interface DiknasCalendarViewProps {
  schoolName?: string;
  selectedPeriod: AcademicPeriod;
  items: DiknasCalendarItem[];
  canManage: boolean;
  onAddItem: (payload: Omit<DiknasCalendarItem, 'id'>) => Promise<void>;
  onUpdateItem: (id: string, patch: Partial<DiknasCalendarItem>) => Promise<void>;
  onDeleteItem: (id: string) => Promise<void>;
}

const DIKNAS_CATEGORIES: ('Semua' | DiknasCategory)[] = [
  'Semua',
  'Kegiatan Diknas',
  'Hari Libur Nasional',
  'Cuti Bersama',
  'Hari Peringatan Nasional',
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

function getLocalTodayInfo() {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const day = now.getDate();
  const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return { year, month, day, iso };
}

function getCategoryStyle(kategori: DiknasCategory): string {
  switch (kategori) {
    case 'Hari Libur Nasional':
      return 'border-rose-200 dark:border-rose-800/80 bg-rose-50 dark:bg-rose-950/45 text-rose-800 dark:text-rose-300';
    case 'Cuti Bersama':
      return 'border-amber-200 dark:border-amber-800/80 bg-amber-50 dark:bg-amber-950/45 text-amber-800 dark:text-amber-300';
    case 'Kegiatan Diknas':
      return 'border-teal-200 dark:border-teal-800/80 bg-teal-50 dark:bg-teal-950/45 text-teal-800 dark:text-teal-300';
    case 'Hari Peringatan Nasional':
    default:
      return 'border-sky-200 dark:border-sky-800/80 bg-sky-50 dark:bg-sky-950/45 text-sky-800 dark:text-sky-300';
  }
}

function getCategoryTextAccent(kategori: DiknasCategory): string {
  switch (kategori) {
    case 'Hari Libur Nasional':
      return 'text-rose-700 dark:text-rose-400';
    case 'Cuti Bersama':
      return 'text-amber-700 dark:text-amber-400';
    case 'Kegiatan Diknas':
      return 'text-teal-700 dark:text-teal-400';
    case 'Hari Peringatan Nasional':
    default:
      return 'text-sky-700 dark:text-sky-400';
  }
}

export function DiknasCalendarView({
  schoolName = 'SMA ISLAM ALAM DAN SAINS AL-JANNAH',
  selectedPeriod,
  items,
  canManage,
  onAddItem,
  onUpdateItem,
  onDeleteItem,
}: DiknasCalendarViewProps) {
  const [today, setToday] = useState(() => getLocalTodayInfo());
  const [viewMode, setViewMode] = useState<'kalender' | 'tabel'>('kalender');
  const [kategoriFilter, setKategoriFilter] = useState<'Semua' | DiknasCategory>('Semua');
  const [yearFilter, setYearFilter] = useState<string>('Semua');
  const [search, setSearch] = useState('');

  // Otomatis memposisikan kalender ke bulan & tanggal yang sedang berlangsung hari ini
  const [currentMonth, setCurrentMonth] = useState(() => {
    const initial = getLocalTodayInfo();
    return { year: initial.year, month: initial.month };
  });
  const [selectedDay, setSelectedDay] = useState<string>(() => getLocalTodayInfo().iso);

  useEffect(() => {
    const syncToday = () => {
      const latest = getLocalTodayInfo();
      setToday((prev) => {
        if (prev.iso !== latest.iso) {
          setCurrentMonth({ year: latest.year, month: latest.month });
          setSelectedDay(latest.iso);
          return latest;
        }
        return prev;
      });
    };
    const timer = window.setInterval(syncToday, 60_000);
    window.addEventListener('focus', syncToday);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', syncToday);
    };
  }, []);

  const [showAddForm, setShowAddForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [formState, setFormState] = useState(() => ({
    judul: '',
    kategori: 'Kegiatan Diknas' as DiknasCategory,
    tanggalMulai: getLocalTodayInfo().iso,
    tanggalSelesai: getLocalTodayInfo().iso,
    penyelenggara: 'Kemendikdasmen RI',
    dasarHukum: '',
    isHariLibur: false,
    status: 'Terjadwal' as 'Terjadwal' | 'Berlangsung' | 'Selesai',
    keterangan: '',
  }));

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editState, setEditState] = useState({
    judul: '',
    kategori: 'Kegiatan Diknas' as DiknasCategory,
    tanggalMulai: '',
    tanggalSelesai: '',
    penyelenggara: '',
    dasarHukum: '',
    isHariLibur: false,
    status: 'Terjadwal' as 'Terjadwal' | 'Berlangsung' | 'Selesai',
    keterangan: '',
  });
  const [confirmDeleteItem, setConfirmDeleteItem] = useState<DiknasCalendarItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const availableYears = useMemo(() => {
    const set = new Set<string>();
    for (const item of items) {
      const yr = item.tahun || item.tanggalMulai.slice(0, 4);
      if (yr) set.add(yr);
    }
    return ['Semua', ...Array.from(set).sort((a, b) => a.localeCompare(b))];
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items
      .filter((item) => {
        if (kategoriFilter !== 'Semua' && item.kategori !== kategoriFilter) return false;
        const yr = item.tahun || item.tanggalMulai.slice(0, 4);
        if (yearFilter !== 'Semua' && yr !== yearFilter) return false;
        if (!q) return true;
        return (
          item.judul.toLowerCase().includes(q) ||
          item.kategori.toLowerCase().includes(q) ||
          item.penyelenggara.toLowerCase().includes(q) ||
          (item.dasarHukum || '').toLowerCase().includes(q) ||
          item.keterangan.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.tanggalMulai.localeCompare(b.tanggalMulai));
  }, [items, kategoriFilter, yearFilter, search]);

  const stats = useMemo(() => {
    const base =
      yearFilter === 'Semua'
        ? items
        : items.filter((i) => (i.tahun || i.tanggalMulai.slice(0, 4)) === yearFilter);
    return {
      total: base.length,
      kegiatanDiknas: base.filter((i) => i.kategori === 'Kegiatan Diknas').length,
      liburDanCuti: base.filter(
        (i) => i.kategori === 'Hari Libur Nasional' || i.kategori === 'Cuti Bersama'
      ).length,
      peringatanNasional: base.filter((i) => i.kategori === 'Hari Peringatan Nasional').length,
    };
  }, [items, yearFilter]);

  const calendarDays = useMemo(() => {
    const firstDay = new Date(currentMonth.year, currentMonth.month, 1);
    const daysInMonth = new Date(currentMonth.year, currentMonth.month + 1, 0).getDate();
    const startOffset = (firstDay.getDay() + 6) % 7;

    const cells: { dateStr: string | null; dayNum: number | null; isSunday: boolean }[] = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push({ dateStr: null, dayNum: null, isSunday: false });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const m = String(currentMonth.month + 1).padStart(2, '0');
      const day = String(d).padStart(2, '0');
      const dateStr = `${currentMonth.year}-${m}-${day}`;
      const dow = new Date(currentMonth.year, currentMonth.month, d).getDay();
      cells.push({
        dateStr,
        dayNum: d,
        isSunday: dow === 0,
      });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ dateStr: null, dayNum: null, isSunday: false });
    }
    return cells;
  }, [currentMonth]);

  function eventsOnDate(dateStr: string): DiknasCalendarItem[] {
    return filteredItems.filter(
      (item) => dateStr >= item.tanggalMulai && dateStr <= item.tanggalSelesai
    );
  }

  const eventsInCurrentMonth = useMemo(() => {
    const monthPrefix = `${currentMonth.year}-${String(currentMonth.month + 1).padStart(2, '0')}`;
    const monthStart = `${monthPrefix}-01`;
    const monthEnd = `${monthPrefix}-31`;
    return filteredItems.filter(
      (item) => item.tanggalSelesai >= monthStart && item.tanggalMulai <= monthEnd
    );
  }, [filteredItems, currentMonth]);

  const selectedDateEvents = selectedDay ? eventsOnDate(selectedDay) : [];

  const selectableYears = useMemo(() => {
    const yearSet = new Set<number>([2026, 2027, today.year]);
    for (const item of items) {
      const y = Number((item.tahun || item.tanggalMulai).slice(0, 4));
      if (!isNaN(y) && y > 2000) yearSet.add(y);
    }
    return Array.from(yearSet).sort((a, b) => a - b);
  }, [items, today.year]);

  const upcomingAgendaFeed = useMemo(() => {
    const ongoing = filteredItems.filter(
      (item) => item.tanggalMulai <= today.iso && item.tanggalSelesai >= today.iso
    );
    const upcoming = filteredItems
      .filter((item) => item.tanggalMulai > today.iso)
      .slice(0, Math.max(3, 5 - ongoing.length));
    return [...ongoing, ...upcoming];
  }, [filteredItems, today.iso]);

  function jumpToToday() {
    const latest = getLocalTodayInfo();
    setToday(latest);
    setCurrentMonth({ year: latest.year, month: latest.month });
    setSelectedDay(latest.iso);
  }

  function jumpToEvent(ev: DiknasCalendarItem) {
    const [y, m] = ev.tanggalMulai.split('-').map(Number);
    if (!isNaN(y) && !isNaN(m)) {
      setCurrentMonth({ year: y, month: m - 1 });
    }
    setSelectedDay(ev.tanggalMulai);
  }

  function shiftMonth(delta: number) {
    setCurrentMonth((prev) => {
      const next = new Date(prev.year, prev.month + delta, 1);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  }

  async function handleAddSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage || !formState.judul.trim() || !formState.tanggalMulai) return;
    setSubmitting(true);
    setErrorMsg('');
    try {
      await onAddItem({
        judul: formState.judul.trim(),
        kategori: formState.kategori,
        tanggalMulai: formState.tanggalMulai,
        tanggalSelesai: formState.tanggalSelesai || formState.tanggalMulai,
        penyelenggara: formState.penyelenggara.trim() || 'Kemendikdasmen RI',
        dasarHukum: formState.dasarHukum.trim(),
        isHariLibur: formState.isHariLibur,
        status: formState.status,
        tahun: formState.tanggalMulai.slice(0, 4),
        keterangan: formState.keterangan.trim(),
      });
      setSelectedDay(formState.tanggalMulai);
      setCurrentMonth({
        year: Number(formState.tanggalMulai.slice(0, 4)) || today.year,
        month: (Number(formState.tanggalMulai.slice(5, 7)) || 1) - 1,
      });
      setFormState((prev) => ({
        ...prev,
        judul: '',
        dasarHukum: '',
        keterangan: '',
      }));
      setShowAddForm(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menambahkan agenda Kalender Nasional.');
    } finally {
      setSubmitting(false);
    }
  }

  function startEdit(item: DiknasCalendarItem) {
    setEditingId(item.id);
    setEditState({
      judul: item.judul,
      kategori: item.kategori,
      tanggalMulai: item.tanggalMulai,
      tanggalSelesai: item.tanggalSelesai,
      penyelenggara: item.penyelenggara,
      dasarHukum: item.dasarHukum || '',
      isHariLibur: item.isHariLibur,
      status: item.status,
      keterangan: item.keterangan,
    });
  }

  async function handleSaveEdit(id: string) {
    if (!canManage || !editState.judul.trim() || !editState.tanggalMulai) return;
    setSubmitting(true);
    setErrorMsg('');
    try {
      await onUpdateItem(id, {
        judul: editState.judul.trim(),
        kategori: editState.kategori,
        tanggalMulai: editState.tanggalMulai,
        tanggalSelesai: editState.tanggalSelesai || editState.tanggalMulai,
        penyelenggara: editState.penyelenggara.trim() || 'Kemendikdasmen RI',
        dasarHukum: editState.dasarHukum.trim(),
        isHariLibur: editState.isHariLibur,
        status: editState.status,
        tahun: editState.tanggalMulai.slice(0, 4),
        keterangan: editState.keterangan.trim(),
      });
      setEditingId(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memperbarui agenda Kalender Nasional.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleExportCsv() {
    if (!canManage) return;
    const headers = [
      'Tanggal Mulai',
      'Tanggal Selesai',
      'Judul Kegiatan / Hari Besar',
      'Kategori',
      'Status Hari Libur',
      'Penyelenggara',
      'Dasar Hukum / SK',
      'Status',
      'Keterangan',
    ];
    const rows = filteredItems.map((item) => [
      item.tanggalMulai,
      item.tanggalSelesai,
      item.judul,
      item.kategori,
      item.isHariLibur ? 'Hari Libur Resmi' : 'Hari Kerja / Peringatan',
      item.penyelenggara,
      item.dasarHukum || '-',
      item.status,
      item.keterangan,
    ]);
    const csv = buildConfidentialCsv(headers, rows, {
      moduleName: 'Kalender Nasional & Agenda Kedinasan',
      periodLabel: `TA ${selectedPeriod.tahunAjaran} (${selectedPeriod.semester})`,
    });
    triggerFileDownload(
      csv,
      `kalender-nasional-${today.iso}.csv`,
      'text/csv;charset=utf-8;'
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-16">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-5 sm:flex-row sm:items-end print:hidden">
        <div>
          <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
            PTK &amp; Kedinasan · Akses Guru &amp; Admin Sekolah · TA {selectedPeriod.tahunAjaran}
          </p>
          <h1 className="mt-1 font-serif text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] sm:text-3xl">
            Kalender Nasional
          </h1>
          <p className="mt-1 text-sm text-[#4A4740] dark:text-[#D5D2CA]">
            Rujukan hari libur nasional, cuti bersama, peringatan hari nasional Indonesia, serta kegiatan resmi Kemendikdasmen &amp; Dinas Pendidikan.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] p-1">
            <button
              type="button"
              onClick={() => setViewMode('kalender')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'kalender'
                  ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-xs'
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
                  ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-xs'
                  : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
              }`}
            >
              Daftar &amp; Lini Masa
            </button>
          </div>

          {canManage && (
            <>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                CSV
              </button>

              <button
                type="button"
                onClick={() => triggerSafeA4Print({ orientation: 'landscape' })}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
              >
                <Printer className="h-3.5 w-3.5" />
                Cetak
              </button>

              <button
                type="button"
                onClick={() => setShowAddForm((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-3.5 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah Agenda
              </button>
            </>
          )}
        </div>
      </div>

      {/* Print Header */}
      <div className="hidden print:block border-b-2 border-[#1C1B18] dark:border-[#E8E6DF] pb-3 text-center">
        <p className="text-xs font-semibold uppercase text-[#4A4740] dark:text-[#D5D2CA]">{schoolName}</p>
        <h1 className="mt-1 text-lg font-bold uppercase text-[#1C1B18] dark:text-[#F3F2EE]">
          Kalender Nasional, Hari Libur &amp; Peringatan Nasional
        </h1>
        <p className="mt-0.5 text-xs text-[#6B675F] dark:text-[#A09C92]">
          Tahun {yearFilter === 'Semua' ? '2026–2027' : yearFilter} · Periode TA {selectedPeriod.tahunAjaran} ({selectedPeriod.semester})
        </p>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 print:hidden">
        <div className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4">
          <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Total Agenda Terdaftar</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
            {stats.total}
          </p>
          <p className="mt-1 text-[11px] text-[#6B675F] dark:text-[#A09C92]">
            {yearFilter === 'Semua' ? 'Tahun 2026 & 2027' : `Tahun ${yearFilter}`}
          </p>
        </div>

        <div className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4">
          <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Kegiatan Diknas</p>
          <p className="mt-1 font-mono text-2xl font-bold text-teal-700 dark:text-teal-400 tabular-nums">
            {stats.kegiatanDiknas}
          </p>
          <p className="mt-1 text-[11px] text-[#6B675F] dark:text-[#A09C92]">ANBK, Dapodik, OSN, SPMB</p>
        </div>

        <div className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4">
          <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Libur Nasional &amp; Cuti</p>
          <p className="mt-1 font-mono text-2xl font-bold text-rose-700 dark:text-rose-400 tabular-nums">
            {stats.liburDanCuti}
          </p>
          <p className="mt-1 text-[11px] text-[#6B675F] dark:text-[#A09C92]">Sesuai SKB 3 Menteri RI</p>
        </div>

        <div className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4">
          <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Hari Peringatan Nasional</p>
          <p className="mt-1 font-mono text-2xl font-bold text-sky-700 dark:text-sky-400 tabular-nums">
            {stats.peringatanNasional}
          </p>
          <p className="mt-1 text-[11px] text-[#6B675F] dark:text-[#A09C92]">Hardiknas, HGN, Sumpah Pemuda</p>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-lg border border-rose-200 dark:border-rose-800/80 bg-rose-50 dark:bg-rose-950/45 px-4 py-3 text-xs font-medium text-rose-700 dark:text-rose-400 print:hidden">
          {errorMsg}
        </div>
      )}

      {/* Add Form (Guru & Admin) */}
      {canManage && showAddForm && (
        <form
          onSubmit={(e) => void handleAddSubmit(e)}
          className="rounded-xl border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] p-5 space-y-4 print:hidden"
        >
          <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
            <h2 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              Tambah Agenda Kalender Nasional
            </h2>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="rounded p-1 text-[#6B675F] dark:text-[#A09C92] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
              aria-label="Tutup form"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Nama Kegiatan / Hari Besar <span className="text-rose-600 dark:text-rose-400">*</span>
              </label>
              <input
                type="text"
                required
                value={formState.judul}
                onChange={(e) => setFormState({ ...formState, judul: e.target.value })}
                placeholder="Contoh: Bimtek Kurikulum Disdik atau Hari Lahir Pancasila"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Kategori</label>
              <select
                value={formState.kategori}
                onChange={(e) => {
                  const nextKat = e.target.value as DiknasCategory;
                  setFormState({
                    ...formState,
                    kategori: nextKat,
                    isHariLibur:
                      nextKat === 'Hari Libur Nasional' || nextKat === 'Cuti Bersama',
                  });
                }}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
              >
                <option value="Kegiatan Diknas">Kegiatan Diknas</option>
                <option value="Hari Libur Nasional">Hari Libur Nasional</option>
                <option value="Cuti Bersama">Cuti Bersama</option>
                <option value="Hari Peringatan Nasional">Hari Peringatan Nasional</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Status</label>
              <select
                value={formState.status}
                onChange={(e) =>
                  setFormState({
                    ...formState,
                    status: e.target.value as 'Terjadwal' | 'Berlangsung' | 'Selesai',
                  })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
              >
                <option value="Terjadwal">Terjadwal</option>
                <option value="Berlangsung">Berlangsung</option>
                <option value="Selesai">Selesai</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Tanggal Mulai <span className="text-rose-600 dark:text-rose-400">*</span>
              </label>
              <input
                type="date"
                required
                value={formState.tanggalMulai}
                onChange={(e) =>
                  setFormState({
                    ...formState,
                    tanggalMulai: e.target.value,
                    tanggalSelesai:
                      formState.tanggalSelesai < e.target.value
                        ? e.target.value
                        : formState.tanggalSelesai,
                  })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-sm focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Tanggal Selesai</label>
              <input
                type="date"
                value={formState.tanggalSelesai}
                onChange={(e) => setFormState({ ...formState, tanggalSelesai: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-sm focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Instansi / Penyelenggara</label>
              <input
                type="text"
                value={formState.penyelenggara}
                onChange={(e) => setFormState({ ...formState, penyelenggara: e.target.value })}
                placeholder="Kemendikdasmen / Disdik / Pemerintah RI"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Dasar Hukum / Surat Edaran</label>
              <input
                type="text"
                value={formState.dasarHukum}
                onChange={(e) => setFormState({ ...formState, dasarHukum: e.target.value })}
                placeholder="SKB 3 Menteri / Keppres / Surat Disdik"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Keterangan</label>
              <input
                type="text"
                value={formState.keterangan}
                onChange={(e) => setFormState({ ...formState, keterangan: e.target.value })}
                placeholder="Catatan teknis pelaksanaan di sekolah..."
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
              />
            </div>

            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] cursor-pointer">
                <input
                  type="checkbox"
                  checked={formState.isHariLibur}
                  onChange={(e) => setFormState({ ...formState, isHariLibur: e.target.checked })}
                  className="h-4 w-4 rounded border-[#D6D3CB] dark:border-[#3A3833]"
                />
                Tandai sebagai Hari Libur Sekolah
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-4 py-2 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] disabled:opacity-60"
            >
              {submitting ? 'Menyimpan...' : 'Simpan ke Kalender Nasional'}
            </button>
          </div>
        </form>
      )}

      {/* Search & Filter Toolbar */}
      <div className="space-y-3 rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4 print:hidden">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B675F] dark:text-[#A09C92]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari kegiatan Diknas, hari libur nasional, peringatan nasional, atau dasar hukum..."
              className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] py-2 pl-9 pr-3 text-xs text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="inline-flex rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] p-1">
              {availableYears.map((yr) => (
                <button
                  key={yr}
                  type="button"
                  onClick={() => setYearFilter(yr)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    yearFilter === yr
                      ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-xs'
                      : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
                  }`}
                >
                  {yr === 'Semua' ? 'Semua Tahun' : yr}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-3">
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#F4F3F0] dark:bg-[#252420] p-1">
            {DIKNAS_CATEGORIES.map((kat) => (
              <button
                key={kat}
                type="button"
                onClick={() => setKategoriFilter(kat)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  kategoriFilter === kat
                    ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-xs'
                    : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
                }`}
              >
                {kat}
              </button>
            ))}
          </div>
          <span className="font-mono text-xs text-[#6B675F] dark:text-[#A09C92] tabular-nums">
            {filteredItems.length} agenda ditemukan
          </span>
        </div>
      </div>

      {/* View 1: Monthly Calendar Grid + Selected Day Panel */}
      {viewMode === 'kalender' ? (
        <div className="grid gap-6 lg:grid-cols-3 print:hidden">
          <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4 sm:p-5 lg:col-span-2">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  {NAMA_BULAN[currentMonth.month]} {currentMonth.year}
                </h2>
                <p className="text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                  {eventsInCurrentMonth.length} agenda kedinasan &amp; hari besar di bulan ini
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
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
                  onClick={jumpToToday}
                  className="rounded-md border border-teal-300 dark:border-teal-800/80 bg-teal-50 dark:bg-teal-950/45 px-2.5 py-1.5 text-xs font-semibold text-teal-800 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/50"
                >
                  Hari Ini
                </button>
                <select
                  aria-label="Pilih bulan dan tahun"
                  value={`${currentMonth.year}-${String(currentMonth.month + 1).padStart(2, '0')}`}
                  onChange={(e) => {
                    const [y, m] = e.target.value.split('-').map(Number);
                    if (!isNaN(y) && !isNaN(m)) {
                      setCurrentMonth({ year: y, month: m - 1 });
                      const prefix = `${y}-${String(m).padStart(2, '0')}`;
                      setSelectedDay(today.iso.startsWith(prefix) ? today.iso : `${prefix}-01`);
                    }
                  }}
                  className="rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-2.5 py-1.5 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                >
                  {selectableYears.map((yr) =>
                    NAMA_BULAN.map((nama, mIdx) => {
                      const val = `${yr}-${String(mIdx + 1).padStart(2, '0')}`;
                      return (
                        <option key={val} value={val}>
                          {nama} {yr}
                        </option>
                      );
                    })
                  )}
                </select>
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
                <div key={h} className={h === 'Min' ? 'text-rose-700 dark:text-rose-400' : ''}>
                  {h}
                </div>
              ))}
            </div>

            <div className="mt-2 grid grid-cols-7 gap-1">
              {calendarDays.map((cell, idx) => {
                if (!cell.dateStr || !cell.dayNum) {
                  return (
                    <div
                      key={`empty-${idx}`}
                      className="min-h-[82px] rounded-md bg-[#FAF9F7]/50 dark:bg-[#171714]/50"
                    />
                  );
                }
                const dayEvents = eventsOnDate(cell.dateStr);
                const hasHoliday = dayEvents.some((ev) => ev.isHariLibur);
                const isSelected = selectedDay === cell.dateStr;
                const isToday = cell.dateStr === today.iso;

                return (
                  <button
                    key={cell.dateStr}
                    type="button"
                    onClick={() => setSelectedDay(cell.dateStr!)}
                    className={`flex min-h-[82px] flex-col items-start rounded-md border p-1.5 text-left transition-colors ${
                      isToday
                        ? isSelected
                          ? 'border-teal-600 dark:border-teal-400 bg-teal-50/70 dark:bg-teal-950/45 ring-1 ring-teal-500/40'
                          : 'border-teal-400 dark:border-teal-700 bg-teal-50/40 dark:bg-teal-950/25 hover:bg-teal-50/70 dark:hover:bg-teal-950/45'
                        : isSelected
                          ? 'border-[#1C1B18] dark:border-[#E8E6DF] bg-[#FAF9F7] dark:bg-[#171714]'
                          : hasHoliday
                            ? 'border-rose-200/80 dark:border-rose-800/80 bg-rose-50/35 dark:bg-rose-950/35 hover:bg-rose-50/60 dark:hover:bg-rose-950/60'
                            : 'border-[#E7E5E0]/70 bg-white dark:bg-[#1B1B18] hover:bg-[#FAF9F7] dark:hover:bg-[#22211E]'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-1">
                      <span
                        className={`inline-flex items-center justify-center font-mono text-xs font-semibold tabular-nums ${
                          isToday
                            ? 'rounded-full bg-teal-700 dark:bg-teal-500 px-1.5 py-0.5 text-white dark:text-[#111]'
                            : hasHoliday || cell.isSunday
                              ? 'text-rose-700 dark:text-rose-400'
                              : 'text-[#1C1B18] dark:text-[#F3F2EE]'
                        }`}
                      >
                        {cell.dayNum}
                      </span>
                      {isToday ? (
                        <span className="text-[9px] font-bold uppercase text-teal-700 dark:text-teal-300">
                          Hari Ini
                        </span>
                      ) : hasHoliday ? (
                        <span className="text-[9px] font-semibold uppercase text-rose-700 dark:text-rose-400">
                          Libur
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-1 w-full space-y-1">
                      {dayEvents.slice(0, 2).map((ev) => (
                        <div
                          key={ev.id}
                          className={`truncate rounded border px-1 py-0.5 text-[10px] font-medium ${getCategoryStyle(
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

            {/* Monthly Agenda Digest below calendar */}
            {eventsInCurrentMonth.length > 0 && (
              <div className="mt-5 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-4 space-y-2">
                <p className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Ringkasan Agenda Bulan {NAMA_BULAN[currentMonth.month]} {currentMonth.year}
                </p>
                <div className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27] rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27]">
                  {eventsInCurrentMonth.map((ev) => (
                    <button
                      key={`sum-${ev.id}`}
                      type="button"
                      onClick={() => setSelectedDay(ev.tanggalMulai)}
                      className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-xs hover:bg-[#FAF9F7] dark:hover:bg-[#22211E]"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-[#1C1B18] dark:text-[#F3F2EE]">{ev.judul}</p>
                        <p className="mt-0.5 truncate text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                          <span className={`font-semibold ${getCategoryTextAccent(ev.kategori)}`}>
                            {ev.kategori}
                          </span>
                          {' · '}
                          {ev.penyelenggara}
                        </p>
                      </div>
                      <span className="font-mono text-[11px] text-[#4A4740] dark:text-[#D5D2CA] tabular-nums whitespace-nowrap shrink-0">
                        {formatRentangTanggal(ev.tanggalMulai, ev.tanggalSelesai, false)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right Panel: Selected Day Details & Upcoming Live Feed */}
          <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-5 space-y-4 h-fit">
            <div className="flex items-center justify-between gap-2 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
              <div className="flex items-center gap-2">
                <CalendarDays className="h-4 w-4 text-[#4A4740] dark:text-[#D5D2CA]" />
                <h3 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Rincian Tanggal <span className="font-mono tabular-nums">{selectedDay}</span>
                </h3>
              </div>
              {selectedDay === today.iso && (
                <span className="rounded bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 px-2 py-0.5 text-[10px] font-semibold text-teal-800 dark:text-teal-300">
                  Hari Ini
                </span>
              )}
            </div>

            {selectedDateEvents.length === 0 ? (
              <div className="space-y-2 py-1">
                <p className="text-xs leading-relaxed text-[#6B675F] dark:text-[#A09C92]">
                  Tidak ada agenda nasional atau kegiatan Diknas pada tanggal ini.
                </p>
                <p className="text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                  Lihat jadwal berlangsung dan agenda terdekat di bawah atau beralih ke tab <strong>Daftar &amp; Lini Masa</strong>.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {selectedDateEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className={`font-semibold ${getCategoryTextAccent(ev.kategori)}`}>
                        {ev.kategori}
                      </span>
                      <span
                        className={`font-medium ${
                          ev.isHariLibur ? 'text-rose-700 dark:text-rose-400' : 'text-[#4A4740] dark:text-[#D5D2CA]'
                        }`}
                      >
                        {ev.isHariLibur ? 'Hari Libur Resmi' : 'Hari Efektif / Peringatan'}
                      </span>
                    </div>

                    <p className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">{ev.judul}</p>

                    <p className="font-mono text-[11px] text-[#4A4740] dark:text-[#D5D2CA] tabular-nums">
                      {formatRentangTanggal(ev.tanggalMulai, ev.tanggalSelesai, false)}
                    </p>

                    <div className="space-y-1 text-[11px] text-[#4A4740] dark:text-[#D5D2CA]">
                      <p className="flex items-center gap-1.5">
                        <Landmark className="h-3.5 w-3.5 shrink-0 text-[#6B675F] dark:text-[#A09C92]" />
                        <span>{ev.penyelenggara}</span>
                      </p>
                      {ev.dasarHukum && (
                        <p className="flex items-center gap-1.5">
                          <Flag className="h-3.5 w-3.5 shrink-0 text-[#6B675F] dark:text-[#A09C92]" />
                          <span>{ev.dasarHukum}</span>
                        </p>
                      )}
                    </div>

                    {ev.keterangan && (
                      <p className="text-xs leading-relaxed text-[#4A4740] dark:text-[#D5D2CA]">{ev.keterangan}</p>
                    )}

                    {canManage && (
                      <div className="flex items-center justify-end gap-2 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-2">
                        <button
                          type="button"
                          onClick={() => {
                            startEdit(ev);
                            setViewMode('tabel');
                          }}
                          className="inline-flex items-center gap-1 rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1 text-[11px] font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                        >
                          <Pencil className="h-3 w-3" />
                          Ubah
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteItem(ev)}
                          className="inline-flex items-center gap-1 rounded border border-rose-200 dark:border-rose-800/80 bg-white dark:bg-[#1B1B18] px-2.5 py-1 text-[11px] font-medium text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/65"
                        >
                          <Trash2 className="h-3 w-3" />
                          Hapus
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {upcomingAgendaFeed.length > 0 && (
              <div className="border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    Jadwal Berlangsung &amp; Terdekat
                  </p>
                  <span className="font-mono text-[10px] text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                    Update {today.iso}
                  </span>
                </div>
                <div className="space-y-2">
                  {upcomingAgendaFeed.map((ev) => {
                    const isOngoingNow =
                      ev.tanggalMulai <= today.iso && ev.tanggalSelesai >= today.iso;
                    return (
                      <button
                        key={`up-${ev.id}`}
                        type="button"
                        onClick={() => jumpToEvent(ev)}
                        className="w-full rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] px-3 py-2 text-left transition-colors hover:border-[#C8C3B8] dark:hover:border-[#4A4842]"
                      >
                        <div className="flex items-center justify-between gap-2 text-[10px]">
                          <span className={`font-semibold ${getCategoryTextAccent(ev.kategori)}`}>
                            {ev.kategori}
                          </span>
                          <span
                            className={`font-mono tabular-nums ${
                              isOngoingNow
                                ? 'font-bold text-teal-700 dark:text-teal-400'
                                : 'text-[#6B675F] dark:text-[#A09C92]'
                            }`}
                          >
                            {isOngoingNow
                              ? 'Sedang Berlangsung'
                              : formatRentangTanggal(ev.tanggalMulai, ev.tanggalSelesai, false)}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] line-clamp-2">
                          {ev.judul}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* View 2: Table / Print Master List */}
      <div
        className={`${
          viewMode === 'tabel' ? 'block' : 'hidden print:block'
        } overflow-x-auto rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18]`}
      >
        <table className="w-full min-w-[780px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] text-[11px] font-semibold text-[#6B675F] dark:text-[#A09C92]">
              <th className="px-4 py-3 whitespace-nowrap">Tanggal</th>
              <th className="px-4 py-3">Kegiatan Diknas / Hari Besar</th>
              <th className="px-4 py-3 whitespace-nowrap">Kategori</th>
              <th className="px-4 py-3 whitespace-nowrap">Ketetapan Hari</th>
              <th className="px-4 py-3">Penyelenggara &amp; Dasar Hukum</th>
              {canManage && <th className="px-4 py-3 text-right print:hidden">Aksi</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27]">
            {filteredItems.length === 0 ? (
              <tr>
                <td
                  colSpan={canManage ? 6 : 5}
                  className="px-4 py-10 text-center text-sm text-[#6B675F] dark:text-[#A09C92]"
                >
                  Belum ada agenda Kalender Nasional yang sesuai dengan filter.
                </td>
              </tr>
            ) : (
              filteredItems.map((item) => {
                const isEditing = editingId === item.id;
                if (isEditing && canManage) {
                  return (
                    <tr key={item.id} className="bg-[#FAF9F7] dark:bg-[#171714]">
                      <td className="px-4 py-3 align-top space-y-1">
                        <input
                          type="date"
                          value={editState.tanggalMulai}
                          onChange={(e) =>
                            setEditState({ ...editState, tanggalMulai: e.target.value })
                          }
                          className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 font-mono text-xs"
                        />
                        <input
                          type="date"
                          value={editState.tanggalSelesai}
                          onChange={(e) =>
                            setEditState({ ...editState, tanggalSelesai: e.target.value })
                          }
                          className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 font-mono text-xs"
                        />
                      </td>
                      <td className="px-4 py-3 align-top space-y-1.5">
                        <input
                          type="text"
                          value={editState.judul}
                          onChange={(e) => setEditState({ ...editState, judul: e.target.value })}
                          className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1 text-xs font-medium"
                        />
                        <input
                          type="text"
                          value={editState.keterangan}
                          onChange={(e) =>
                            setEditState({ ...editState, keterangan: e.target.value })
                          }
                          placeholder="Keterangan"
                          className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1 text-xs"
                        />
                      </td>
                      <td className="px-4 py-3 align-top">
                        <select
                          value={editState.kategori}
                          onChange={(e) => {
                            const nextKat = e.target.value as DiknasCategory;
                            setEditState({
                              ...editState,
                              kategori: nextKat,
                              isHariLibur:
                                nextKat === 'Hari Libur Nasional' || nextKat === 'Cuti Bersama',
                            });
                          }}
                          className="rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs"
                        >
                          <option value="Kegiatan Diknas">Kegiatan Diknas</option>
                          <option value="Hari Libur Nasional">Hari Libur Nasional</option>
                          <option value="Cuti Bersama">Cuti Bersama</option>
                          <option value="Hari Peringatan Nasional">Hari Peringatan Nasional</option>
                        </select>
                      </td>
                      <td className="px-4 py-3 align-top">
                        <label className="inline-flex items-center gap-1.5 text-xs text-[#1C1B18] dark:text-[#F3F2EE]">
                          <input
                            type="checkbox"
                            checked={editState.isHariLibur}
                            onChange={(e) =>
                              setEditState({ ...editState, isHariLibur: e.target.checked })
                            }
                          />
                          Libur Resmi
                        </label>
                      </td>
                      <td className="px-4 py-3 align-top space-y-1">
                        <input
                          type="text"
                          value={editState.penyelenggara}
                          onChange={(e) =>
                            setEditState({ ...editState, penyelenggara: e.target.value })
                          }
                          className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs"
                        />
                        <input
                          type="text"
                          value={editState.dasarHukum}
                          onChange={(e) =>
                            setEditState({ ...editState, dasarHukum: e.target.value })
                          }
                          placeholder="Dasar Hukum"
                          className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="px-4 py-3 align-top text-right whitespace-nowrap print:hidden">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => void handleSaveEdit(item.id)}
                            className="rounded bg-[#1C1B18] dark:bg-[#F3F2EE] p-1.5 text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7]"
                            title="Simpan perubahan"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] p-1.5 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                            title="Batal"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                }

                const isOngoingRow =
                  item.tanggalMulai <= today.iso && item.tanggalSelesai >= today.iso;
                return (
                  <tr
                    key={item.id}
                    className={
                      isOngoingRow
                        ? 'bg-teal-50/40 dark:bg-teal-950/25 hover:bg-teal-50/70 dark:hover:bg-teal-950/40'
                        : 'hover:bg-[#FAF9F7] dark:hover:bg-[#22211E]'
                    }
                  >
                    <td className="px-4 py-3 align-top font-mono text-xs text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums whitespace-nowrap">
                      <p>{formatRentangTanggal(item.tanggalMulai, item.tanggalSelesai)}</p>
                      {isOngoingRow && (
                        <span className="mt-1 inline-block rounded bg-teal-100 dark:bg-teal-900/60 px-1.5 py-0.5 text-[10px] font-semibold text-teal-800 dark:text-teal-300">
                          Berlangsung
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 align-top min-w-[240px]">
                      <p className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">{item.judul}</p>
                      {item.keterangan && (
                        <p className="mt-0.5 text-[11px] leading-relaxed text-[#6B675F] dark:text-[#A09C92]">
                          {item.keterangan}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 align-top whitespace-nowrap">
                      <span className={`font-semibold ${getCategoryTextAccent(item.kategori)}`}>
                        {item.kategori}
                      </span>
                    </td>
                    <td className="px-4 py-3 align-top whitespace-nowrap">
                      <span
                        className={`font-medium ${
                          item.isHariLibur ? 'text-rose-700 dark:text-rose-400' : 'text-[#4A4740] dark:text-[#D5D2CA]'
                        }`}
                      >
                        {item.isHariLibur ? 'Hari Libur Resmi' : 'Masuk / Peringatan'}
                      </span>
                    </td>
                    <td className="px-4 py-3 align-top">
                      <p className="font-medium text-[#1C1B18] dark:text-[#F3F2EE]">{item.penyelenggara}</p>
                      {item.dasarHukum && (
                        <p className="mt-0.5 text-[11px] text-[#6B675F] dark:text-[#A09C92]">{item.dasarHukum}</p>
                      )}
                    </td>
                    {canManage && (
                      <td className="px-4 py-3 align-top text-right whitespace-nowrap print:hidden">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => startEdit(item)}
                            className="rounded p-1.5 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
                            title="Sunting agenda"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteItem(item)}
                            className="rounded p-1.5 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/65"
                            title="Hapus agenda"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <ConfirmDialog
        open={Boolean(confirmDeleteItem)}
        title="Hapus Agenda Kalender Nasional?"
        description="Agenda resmi atau hari besar nasional ini akan dihapus dari Kalender Nasional."
        details={
          confirmDeleteItem
            ? [
                confirmDeleteItem.judul,
                `${confirmDeleteItem.kategori} · ${formatRentangTanggal(
                  confirmDeleteItem.tanggalMulai,
                  confirmDeleteItem.tanggalSelesai,
                  false
                )}`,
              ]
            : undefined
        }
        confirmLabel="Ya, Hapus Agenda"
        tone="danger"
        busy={deleting}
        onCancel={() => {
          if (!deleting) setConfirmDeleteItem(null);
        }}
        onConfirm={async () => {
          if (!confirmDeleteItem) return;
          setDeleting(true);
          try {
            await onDeleteItem(confirmDeleteItem.id);
            setConfirmDeleteItem(null);
          } catch (err) {
            setErrorMsg(
              err instanceof Error ? err.message : 'Gagal menghapus agenda Kalender Nasional.'
            );
          } finally {
            setDeleting(false);
          }
        }}
      />

      <PrintConfidentialityFooter
        schoolName={schoolName}
        moduleLabel="Kalender Nasional"
        periodLabel={`TA ${selectedPeriod.tahunAjaran} (${selectedPeriod.semester})`}
      />
    </div>
  );
}
