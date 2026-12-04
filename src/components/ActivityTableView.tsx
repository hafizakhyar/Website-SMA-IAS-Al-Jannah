import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  ArrowUpRight,
  Download,
  HardDrive,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AcademicPeriod,
  ActivityCategory,
  ActivityItem,
  ActivityStatus,
  ExamItem,
  KaldikItem,
} from '../types/portal';
import { ActivityDriveFolderPanel } from './ActivityDriveFolderPanel';
import { FormatToolbar } from './FormatToolbar';
import {
  exportActivitiesToCsv,
  findKaldikConflicts,
  formatRentangTanggal,
  getActivityStatusColor,
} from '../utils/formatters';
import { downloadActivityFormat, parseActivityCsv } from '../utils/formatTemplates';

interface ActivityTableViewProps {
  selectedPeriod: AcademicPeriod;
  activities: ActivityItem[];
  allKaldik: KaldikItem[];
  exams?: ExamItem[];
  isAdmin: boolean;
  canUseFormats?: boolean;
  onQuickRegister: (activityId: string) => void;
  onAddActivity: (payload: Partial<ActivityItem>) => Promise<void>;
  onUpdateActivity: (id: string, patch: Partial<ActivityItem>) => Promise<void>;
  onDeleteActivity: (id: string) => Promise<void>;
  onNavigateToExams?: () => void;
  initialSelectedId?: string | null;
  onClearInitialSelected?: () => void;
}

const CATEGORIES: ('Semua' | ActivityCategory)[] = [
  'Semua',
  'Akademik',
  'Olimpiade & Riset',
  'Seni & Budaya',
  'Olahraga',
  'Ekstrakurikuler',
  'Sosial & Lingkungan',
];

const STATUSES: ('Semua' | ActivityStatus)[] = [
  'Semua',
  'Pendaftaran Dibuka',
  'Akan Datang',
  'Berlangsung',
  'Kuota Penuh',
  'Selesai',
];

export function ActivityTableView({
  selectedPeriod,
  activities,
  allKaldik,
  exams = [],
  isAdmin,
  canUseFormats,
  onQuickRegister,
  onAddActivity,
  onUpdateActivity,
  onDeleteActivity,
  onNavigateToExams,
  initialSelectedId,
  onClearInitialSelected,
}: ActivityTableViewProps) {
  const isArchived = selectedPeriod.status === 'Arsip';
  const canInput = isAdmin || Boolean(canUseFormats);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'Semua' | ActivityCategory>('Semua');
  const [statusFilter, setStatusFilter] = useState<'Semua' | ActivityStatus>('Semua');
  const [sortBy, setSortBy] = useState<'tanggal' | 'nama' | 'kuota'>('tanggal');
  const [sortAsc, setSortAsc] = useState(true);
  const [selectedActivityId, setSelectedActivityId] = useState<string | null>(
    initialSelectedId || null
  );
  const [showAddForm, setShowAddForm] = useState(false);

  const [newAct, setNewAct] = useState({
    nama: '',
    kategori: 'Akademik' as ActivityCategory,
    tanggalMulai: selectedPeriod.tanggalMulai,
    tanggalSelesai: selectedPeriod.tanggalMulai,
    waktu: '08:00 - 12:00 WIB',
    lokasi: 'Aula Utama Sekolah',
    pembina: '',
    pesertaTarget: 'Seluruh Siswa',
    kuota: 60,
    status: 'Pendaftaran Dibuka' as ActivityStatus,
    deskripsi: '',
    persyaratan: 'Siswa aktif SMA ISLAM ALAM DAN SAINS AL-JANNAH',
    wajib: false,
  });

  useEffect(() => {
    setNewAct((prev) => ({
      ...prev,
      tanggalMulai: selectedPeriod.tanggalMulai,
      tanggalSelesai: selectedPeriod.tanggalMulai,
    }));
  }, [selectedPeriod.id]);

  // Edit date & description state inside Side-Peek so Kaldik overlap alert reacts live
  const activePeekId = initialSelectedId || selectedActivityId;
  const peekActivity = activities.find((a) => a.id === activePeekId) || null;
  const [editStartDate, setEditStartDate] = useState('');
  const [editEndDate, setEditEndDate] = useState('');
  const [editingDesc, setEditingDesc] = useState(false);
  const [editDescText, setEditDescText] = useState('');
  const [editReqText, setEditReqText] = useState('');

  useEffect(() => {
    if (peekActivity) {
      setEditStartDate(peekActivity.tanggalMulai);
      setEditEndDate(peekActivity.tanggalSelesai);
      setEditDescText(peekActivity.deskripsi || '');
      setEditReqText(peekActivity.persyaratan || '');
      setEditingDesc(false);
    }
  }, [
    peekActivity?.id,
    peekActivity?.tanggalMulai,
    peekActivity?.tanggalSelesai,
    peekActivity?.deskripsi,
    peekActivity?.persyaratan,
  ]);

  // Kaldik overlap detection for Add Form and Side-Peek Edit
  const createConflicts = useMemo(
    () =>
      findKaldikConflicts(
        newAct.tanggalMulai,
        newAct.tanggalSelesai,
        selectedPeriod.tahunAjaran,
        allKaldik
      ),
    [newAct.tanggalMulai, newAct.tanggalSelesai, selectedPeriod.tahunAjaran, allKaldik]
  );

  const editConflicts = useMemo(() => {
    if (!peekActivity) return [];
    return findKaldikConflicts(
      editStartDate || peekActivity.tanggalMulai,
      editEndDate || peekActivity.tanggalSelesai,
      peekActivity.tahunAjaran,
      allKaldik
    );
  }, [peekActivity, editStartDate, editEndDate, allKaldik]);

  const linkedExamByActivityId = useMemo(() => {
    const map = new Map<string, ExamItem>();
    for (const ex of exams) {
      if (ex.syncToActivities && ex.linkedActivityId) {
        map.set(ex.linkedActivityId, ex);
      }
    }
    return map;
  }, [exams]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activities
      .filter((a) => (categoryFilter === 'Semua' ? true : a.kategori === categoryFilter))
      .filter((a) => (statusFilter === 'Semua' ? true : a.status === statusFilter))
      .filter((a) => {
        if (!q) return true;
        return (
          a.nama.toLowerCase().includes(q) ||
          a.kode.toLowerCase().includes(q) ||
          a.lokasi.toLowerCase().includes(q) ||
          a.pembina.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        let cmp = 0;
        if (sortBy === 'tanggal') cmp = a.tanggalMulai.localeCompare(b.tanggalMulai);
        else if (sortBy === 'nama') cmp = a.nama.localeCompare(b.nama);
        else cmp = a.kuota - b.kuota;
        return sortAsc ? cmp : -cmp;
      });
  }, [activities, search, categoryFilter, statusFilter, sortBy, sortAsc]);

  function toggleSort(col: 'tanggal' | 'nama' | 'kuota') {
    if (sortBy === col) setSortAsc((v) => !v);
    else {
      setSortBy(col);
      setSortAsc(true);
    }
  }

  async function handleCreateActivity(e: React.FormEvent) {
    e.preventDefault();
    if (!newAct.nama.trim()) return;
    await onAddActivity({
      ...newAct,
      tahunAjaran: selectedPeriod.tahunAjaran,
      semester: selectedPeriod.semester,
    });
    setNewAct((prev) => ({ ...prev, nama: '', deskripsi: '', pembina: '' }));
    setShowAddForm(false);
  }

  function closePeek() {
    setSelectedActivityId(null);
    onClearInitialSelected?.();
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5 pb-16">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
            Tahun Ajaran {selectedPeriod.tahunAjaran} · Semester {selectedPeriod.semester} ·{' '}
            {selectedPeriod.status} · {activities.length} Kegiatan
          </p>
          <h1 className="mt-1 font-serif text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] sm:text-3xl">
            Jadwal Kegiatan
          </h1>
          <p className="mt-1 text-sm text-[#4A4740] dark:text-[#D5D2CA]">
            {canInput
              ? 'Klik baris kegiatan untuk membuka deskripsi lengkap, persyaratan, penyimpanan folder Google Drive, serta pembaruan jadwal.'
              : 'Klik baris kegiatan untuk membuka rincian persyaratan, kuota peserta, atau melakukan pendaftaran.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canInput && filtered.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedActivityId(peekActivity?.id || filtered[0].id)}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] px-3.5 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
            >
              <HardDrive className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
              Folder Google Drive
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              exportActivitiesToCsv(
                filtered,
                `jadwal-${selectedPeriod.tahunAjaran.replace('/', '-')}-${selectedPeriod.semester.toLowerCase()}`
              )
            }
            className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3.5 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Unduh CSV
          </button>
          {canInput && (
            <>
              <FormatToolbar
                onDownloadFormat={() => downloadActivityFormat(selectedPeriod)}
                onImportFile={async (file) => {
                  const items = await parseActivityCsv(file, selectedPeriod);
                  for (const item of items) {
                    await onAddActivity(item);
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
                Tambah Kegiatan
              </button>
            </>
          )}
        </div>
      </div>

      {/* Admin / Guru Add Activity Form */}
      {canInput && showAddForm && (
        <form
          onSubmit={handleCreateActivity}
          className="rounded-xl border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
            <h2 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              Tambah Jadwal Kegiatan ({selectedPeriod.tahunAjaran} - {selectedPeriod.semester})
            </h2>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="text-xs text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
            >
              Tutup
            </button>
          </div>

          {/* Kaldik Conflict Visual Reminder */}
          {createConflicts.length > 0 && (
            <div className="flex items-start gap-3 rounded-lg border border-amber-300 dark:border-amber-700/80 bg-amber-50/75 dark:bg-amber-950/45 p-3.5 text-amber-950 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
              <div className="text-xs leading-relaxed">
                <p className="font-semibold">
                  Pengingat Kaldik: Tanggal kegiatan beririsan dengan jadwal penting sekolah
                </p>
                <ul className="mt-1 space-y-0.5 text-amber-900 dark:text-amber-200">
                  {createConflicts.map((c) => (
                    <li key={c.id}>
                      {c.kategori}: <span className="font-semibold">{c.judul}</span> (
                      <span className="font-mono tabular-nums">
                        {formatRentangTanggal(c.tanggalMulai, c.tanggalSelesai)}
                      </span>
                      )
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Nama Kegiatan / Program
              </label>
              <input
                type="text"
                required
                value={newAct.nama}
                onChange={(e) => setNewAct({ ...newAct, nama: e.target.value })}
                placeholder="Contoh: Lomba Debat Bahasa Inggris Tingkat SMA"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Kategori</label>
              <select
                value={newAct.kategori}
                onChange={(e) =>
                  setNewAct({ ...newAct, kategori: e.target.value as ActivityCategory })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              >
                {CATEGORIES.filter((c) => c !== 'Semua').map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Status</label>
              <select
                value={newAct.status}
                onChange={(e) =>
                  setNewAct({ ...newAct, status: e.target.value as ActivityStatus })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              >
                {STATUSES.filter((s) => s !== 'Semua').map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Tanggal Mulai</label>
              <input
                type="date"
                required
                value={newAct.tanggalMulai}
                onChange={(e) => setNewAct({ ...newAct, tanggalMulai: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Tanggal Selesai</label>
              <input
                type="date"
                value={newAct.tanggalSelesai}
                onChange={(e) => setNewAct({ ...newAct, tanggalSelesai: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Waktu</label>
              <input
                type="text"
                value={newAct.waktu}
                onChange={(e) => setNewAct({ ...newAct, waktu: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Lokasi</label>
              <input
                type="text"
                value={newAct.lokasi}
                onChange={(e) => setNewAct({ ...newAct, lokasi: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Penanggung Jawab</label>
              <input
                type="text"
                value={newAct.pembina}
                onChange={(e) => setNewAct({ ...newAct, pembina: e.target.value })}
                placeholder="Nama penanggung jawab"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Target Peserta</label>
              <input
                type="text"
                value={newAct.pesertaTarget}
                onChange={(e) => setNewAct({ ...newAct, pesertaTarget: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Kuota</label>
              <input
                type="number"
                min={1}
                value={newAct.kuota}
                onChange={(e) => setNewAct({ ...newAct, kuota: Number(e.target.value) })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm font-mono"
              />
            </div>
            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2 text-xs text-[#4A4740] dark:text-[#D5D2CA]">
                <input
                  type="checkbox"
                  checked={newAct.wajib}
                  onChange={(e) => setNewAct({ ...newAct, wajib: e.target.checked })}
                  className="h-3.5 w-3.5 rounded border-[#D6D3CB] dark:border-[#3A3833]"
                />
                Kegiatan Wajib Sekolah
              </label>
            </div>
            <div className="sm:col-span-2 lg:col-span-4">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Deskripsi & Persyaratan
              </label>
              <textarea
                rows={2}
                value={newAct.deskripsi}
                onChange={(e) => setNewAct({ ...newAct, deskripsi: e.target.value })}
                placeholder="Penjelasan kegiatan dan ketentuan pendaftaran siswa..."
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7]"
            >
              Simpan Kegiatan
            </button>
          </div>
        </form>
      )}

      {/* Search & Filters */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B675F] dark:text-[#A09C92]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari kegiatan, kode, lokasi, atau penanggung jawab..."
            className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] py-2 pl-9 pr-3 text-sm text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={categoryFilter}
            onChange={(e) =>
              setCategoryFilter(e.target.value as 'Semua' | ActivityCategory)
            }
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE]"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                Kategori: {c}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'Semua' | ActivityStatus)
            }
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE]"
          >
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                Status: {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Notion Database Table */}
      <div className="overflow-x-auto rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18]">
        <table className="w-full min-w-[920px] table-fixed border-collapse text-left text-sm">
          <colgroup>
            <col className="w-[7%]" />
            <col className={canInput ? 'w-[18%]' : 'w-[21%]'} />
            <col className={canInput ? 'w-[13%]' : 'w-[15%]'} />
            <col className="w-[9%]" />
            <col className="w-[13%]" />
            <col className="w-[9%]" />
            <col className="w-[7%]" />
            <col className="w-[11%]" />
            <col className={canInput ? 'w-[13%]' : 'w-[8%]'} />
          </colgroup>
          <thead>
            <tr className="h-[44px] border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] text-xs font-semibold text-[#4A4740] dark:text-[#D5D2CA]">
              <th className="px-2.5 py-2 whitespace-nowrap">Kode</th>
              <th className="px-2.5 py-2 whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => toggleSort('nama')}
                  className="inline-flex max-w-full items-center gap-1 hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
                >
                  <span className="truncate">Nama Kegiatan</span>
                  <ArrowUpDown className="h-3 w-3 shrink-0" />
                </button>
              </th>
              <th className="px-2.5 py-2 whitespace-nowrap truncate" title="Penanggung Jawab">
                Penanggung Jawab
              </th>
              <th className="px-2.5 py-2 whitespace-nowrap">Kategori</th>
              <th className="px-2.5 py-2 whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => toggleSort('tanggal')}
                  className="inline-flex max-w-full items-center gap-1 hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
                >
                  <span className="truncate">Tanggal &amp; Waktu</span>
                  <ArrowUpDown className="h-3 w-3 shrink-0" />
                </button>
              </th>
              <th className="px-2.5 py-2 whitespace-nowrap">Lokasi</th>
              <th className="px-2.5 py-2 text-right whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => toggleSort('kuota')}
                  className="inline-flex items-center gap-1 hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
                >
                  <span>Kuota</span>
                  <ArrowUpDown className="h-3 w-3 shrink-0" />
                </button>
              </th>
              <th className="px-2.5 py-2 whitespace-nowrap">Status</th>
              <th className="px-2.5 py-2 text-right whitespace-nowrap">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-4 py-12 text-center text-sm text-[#6B675F] dark:text-[#A09C92]">
                  Tidak ada kegiatan pada periode {selectedPeriod.tahunAjaran} -{' '}
                  {selectedPeriod.semester} yang cocok dengan filter saat ini.
                </td>
              </tr>
            ) : (
              filtered.map((act) => {
                const canRegister =
                  !isArchived && act.status !== 'Kuota Penuh' && act.status !== 'Selesai';
                return (
                  <tr
                    key={act.id}
                    onClick={() => setSelectedActivityId(act.id)}
                    className="h-[52px] cursor-pointer transition-colors hover:bg-[#FAF9F7] dark:hover:bg-[#22211E]"
                  >
                    <td
                      className="px-2.5 py-2 font-mono text-xs text-[#6B675F] dark:text-[#A09C92] tabular-nums truncate"
                      title={act.kode}
                    >
                      {act.kode}
                    </td>
                    <td className="px-2.5 py-2">
                      <p className="truncate text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]" title={act.nama}>
                        {act.nama}
                      </p>
                    </td>
                    <td className="px-2.5 py-2">
                      <p
                        className="truncate text-xs text-[#4A4740] dark:text-[#D5D2CA]"
                        title={act.pembina || '-'}
                      >
                        {act.pembina || '-'}
                      </p>
                    </td>
                    <td className="px-2.5 py-2">
                      <p className="truncate text-xs text-[#4A4740] dark:text-[#D5D2CA]" title={act.kategori}>
                        {act.kategori}
                      </p>
                    </td>
                    <td className="px-2.5 py-2">
                      <p
                        className="truncate font-mono text-[11px] font-medium leading-tight text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums"
                        title={`${formatRentangTanggal(act.tanggalMulai, act.tanggalSelesai)} · ${act.waktu}`}
                      >
                        {formatRentangTanggal(act.tanggalMulai, act.tanggalSelesai)}
                      </p>
                      <p
                        className="mt-0.5 truncate text-[11px] leading-tight text-[#6B675F] dark:text-[#A09C92]"
                        title={act.waktu}
                      >
                        {act.waktu}
                      </p>
                    </td>
                    <td className="px-2.5 py-2">
                      <p className="truncate text-xs text-[#4A4740] dark:text-[#D5D2CA]" title={act.lokasi}>
                        {act.lokasi}
                      </p>
                    </td>
                    <td className="px-2.5 py-2 text-right font-mono text-xs text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums whitespace-nowrap">
                      {act.terdaftar}/{act.kuota}
                    </td>
                    <td className="px-2.5 py-2">
                      <p
                        className={`truncate text-xs font-semibold ${getActivityStatusColor(
                          act.status
                        )}`}
                        title={act.status}
                      >
                        {act.status}
                      </p>
                    </td>
                    <td
                      className="px-2.5 py-2 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center justify-end gap-1">
                        {canInput && (
                          <button
                            type="button"
                            onClick={() => setSelectedActivityId(act.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-[#BFE0DA] dark:border-teal-800/80 bg-[#F2F9F7] dark:bg-teal-950/45 px-2 py-1 text-[11px] font-medium text-teal-900 dark:text-teal-200 hover:bg-[#E4F4EF] dark:hover:bg-teal-950/75 whitespace-nowrap shrink-0"
                            title="Buka deskripsi lengkap & folder Google Drive"
                          >
                            <HardDrive className="h-3 w-3 shrink-0" />
                            Drive
                          </button>
                        )}
                        {canRegister ? (
                          <button
                            type="button"
                            onClick={() => onQuickRegister(act.id)}
                            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-[11px] font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#1C1B18] dark:hover:bg-[#F3F2EE] hover:text-white dark:hover:text-[#181715] whitespace-nowrap shrink-0"
                          >
                            Daftar
                          </button>
                        ) : (
                          <span className="text-[11px] text-[#8C877D] dark:text-[#A09C92]">
                            {isArchived ? 'Arsip' : 'Tutup'}
                          </span>
                        )}
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => onDeleteActivity(act.id)}
                            className="rounded p-1 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/65 shrink-0"
                            title="Hapus kegiatan"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Notion Side-Peek Detail & Inline Edit Drawer */}
      {peekActivity && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-black/25"
            onClick={closePeek}
            aria-hidden="true"
          />
          <div className="relative z-10 flex h-full w-full max-w-xl flex-col border-l border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] px-6 py-4">
              <span className="font-mono text-xs text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                {peekActivity.kode} · TA {peekActivity.tahunAjaran} ({peekActivity.semester})
              </span>
              <button
                type="button"
                onClick={closePeek}
                className="rounded-md p-1.5 text-[#6B675F] dark:text-[#A09C92] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                aria-label="Tutup rincian"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              <div>
                <p
                  className={`text-xs font-semibold ${getActivityStatusColor(
                    peekActivity.status
                  )}`}
                >
                  {peekActivity.status}
                  <span className="mx-1.5 text-[#9E9A90] dark:text-[#A09C92]" aria-hidden="true">·</span>
                  <span className="text-[#4A4740] dark:text-[#D5D2CA]">{peekActivity.kategori}</span>
                </p>
                <h2 className="mt-1.5 font-serif text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE]">
                  {peekActivity.nama}
                </h2>
                {linkedExamByActivityId.get(peekActivity.id) && onNavigateToExams && (
                  <button
                    type="button"
                    onClick={() => {
                      closePeek();
                      onNavigateToExams();
                    }}
                    className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline"
                  >
                    Buka di Data Ujian ({linkedExamByActivityId.get(peekActivity.id)?.kelompok})
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27] rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] px-4 text-sm">
                <div className="flex justify-between gap-4 py-2.5">
                  <span className="text-xs text-[#6B675F] dark:text-[#A09C92]">Tanggal</span>
                  <span className="font-mono text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
                    {formatRentangTanggal(
                      peekActivity.tanggalMulai,
                      peekActivity.tanggalSelesai,
                      false
                    )}
                  </span>
                </div>
                <div className="flex justify-between gap-4 py-2.5">
                  <span className="text-xs text-[#6B675F] dark:text-[#A09C92]">Waktu</span>
                  <span className="text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                    {peekActivity.waktu}
                  </span>
                </div>
                <div className="flex justify-between gap-4 py-2.5">
                  <span className="text-xs text-[#6B675F] dark:text-[#A09C92]">Lokasi</span>
                  <span className="text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                    {peekActivity.lokasi}
                  </span>
                </div>
                <div className="flex justify-between gap-4 py-2.5">
                  <span className="text-xs text-[#6B675F] dark:text-[#A09C92]">Penanggung Jawab</span>
                  <span className="text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                    {peekActivity.pembina}
                  </span>
                </div>
                <div className="flex justify-between gap-4 py-2.5">
                  <span className="text-xs text-[#6B675F] dark:text-[#A09C92]">Target Peserta</span>
                  <span className="text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                    {peekActivity.pesertaTarget}
                  </span>
                </div>
                <div className="flex justify-between gap-4 py-2.5">
                  <span className="text-xs text-[#6B675F] dark:text-[#A09C92]">Kuota Terisi</span>
                  <span className="font-mono text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
                    {peekActivity.terdaftar} / {peekActivity.kuota} peserta
                  </span>
                </div>
              </div>

              <div className="space-y-3 rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    Deskripsi Lengkap Program &amp; Persyaratan
                  </h3>
                  {canInput && (
                    <button
                      type="button"
                      onClick={() => setEditingDesc((v) => !v)}
                      className="text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:underline"
                    >
                      {editingDesc ? 'Batal Sunting' : 'Sunting Deskripsi'}
                    </button>
                  )}
                </div>

                {canInput && editingDesc ? (
                  <div className="space-y-2.5">
                    <div>
                      <label className="block text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">
                        Deskripsi Lengkap Kegiatan
                      </label>
                      <textarea
                        rows={4}
                        value={editDescText}
                        onChange={(e) => setEditDescText(e.target.value)}
                        className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-xs leading-relaxed text-[#1C1B18] dark:text-[#F3F2EE]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">
                        Persyaratan Peserta
                      </label>
                      <textarea
                        rows={2}
                        value={editReqText}
                        onChange={(e) => setEditReqText(e.target.value)}
                        className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-xs leading-relaxed text-[#1C1B18] dark:text-[#F3F2EE]"
                      />
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={async () => {
                          await onUpdateActivity(peekActivity.id, {
                            deskripsi: editDescText.trim(),
                            persyaratan: editReqText.trim(),
                          });
                          setEditingDesc(false);
                        }}
                        className="rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-3 py-1.5 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7]"
                      >
                        Simpan Deskripsi
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div>
                      <p className="text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">Deskripsi Program</p>
                      <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-[#1C1B18] dark:text-[#F3F2EE]">
                        {peekActivity.deskripsi || 'Belum ada deskripsi lengkap tercatat.'}
                      </p>
                    </div>
                    <div className="border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-2.5">
                      <p className="text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">
                        Persyaratan Peserta
                      </p>
                      <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-[#4A4740] dark:text-[#D5D2CA]">
                        {peekActivity.persyaratan}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Google Drive Folder Storage Panel (Admin & Guru) */}
              {canInput && (
                <ActivityDriveFolderPanel
                  activity={peekActivity}
                  onUpdateActivity={onUpdateActivity}
                />
              )}

              {/* Admin Inline Quick Schedule Edit + Kaldik Overlap Warning */}
              {isAdmin && (
                <div className="rounded-lg border border-[#D6D3CB] dark:border-[#3A3833] bg-[#F4F3F0] dark:bg-[#252420] p-4 space-y-3">
                  <p className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    Sunting Cepat Admin (Perubahan menyiarkan notifikasi real-time)
                  </p>

                  {editConflicts.length > 0 && (
                    <div className="flex items-start gap-2 rounded-md border border-amber-300 dark:border-amber-700/80 bg-amber-50 dark:bg-amber-950/45 p-2.5 text-[11px] text-amber-950 dark:text-amber-200">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-400" />
                      <div>
                        <p className="font-semibold">
                          Irisan Kaldik ({peekActivity.tahunAjaran}):
                        </p>
                        {editConflicts.map((c) => (
                          <p key={c.id}>
                            {c.kategori}: {c.judul} (
                            {formatRentangTanggal(c.tanggalMulai, c.tanggalSelesai)})
                          </p>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] text-[#6B675F] dark:text-[#A09C92]">Tanggal Mulai</label>
                      <input
                        type="date"
                        value={editStartDate}
                        onChange={(e) => {
                          setEditStartDate(e.target.value);
                          onUpdateActivity(peekActivity.id, { tanggalMulai: e.target.value });
                        }}
                        className="mt-1 w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1.5 font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#6B675F] dark:text-[#A09C92]">Tanggal Selesai</label>
                      <input
                        type="date"
                        value={editEndDate}
                        onChange={(e) => {
                          setEditEndDate(e.target.value);
                          onUpdateActivity(peekActivity.id, { tanggalSelesai: e.target.value });
                        }}
                        className="mt-1 w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1.5 font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#6B675F] dark:text-[#A09C92]">Status</label>
                      <select
                        value={peekActivity.status}
                        onChange={(e) =>
                          onUpdateActivity(peekActivity.id, {
                            status: e.target.value as ActivityStatus,
                          })
                        }
                        className="mt-1 w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1.5 text-xs"
                      >
                        {STATUSES.filter((s) => s !== 'Semua').map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#6B675F] dark:text-[#A09C92]">Waktu</label>
                      <input
                        type="text"
                        defaultValue={peekActivity.waktu}
                        onBlur={(e) => {
                          if (e.target.value !== peekActivity.waktu) {
                            onUpdateActivity(peekActivity.id, { waktu: e.target.value });
                          }
                        }}
                        className="mt-1 w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1.5 text-xs"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-[11px] text-[#6B675F] dark:text-[#A09C92]">Lokasi</label>
                      <input
                        type="text"
                        defaultValue={peekActivity.lokasi}
                        onBlur={(e) => {
                          if (e.target.value !== peekActivity.lokasi) {
                            onUpdateActivity(peekActivity.id, { lokasi: e.target.value });
                          }
                        }}
                        className="mt-1 w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1.5 text-xs"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="border-t border-[#E7E5E0] dark:border-[#2C2B27] px-6 py-4 flex items-center justify-between">
              <button
                type="button"
                onClick={closePeek}
                className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-4 py-2 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
              >
                Tutup
              </button>
              <button
                type="button"
                disabled={
                  isArchived ||
                  peekActivity.status === 'Kuota Penuh' ||
                  peekActivity.status === 'Selesai'
                }
                onClick={() => {
                  onQuickRegister(peekActivity.id);
                  closePeek();
                }}
                className="rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] disabled:opacity-40"
              >
                {isArchived ? 'Periode Arsip (Terkunci)' : 'Daftar ke Kegiatan Ini'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
