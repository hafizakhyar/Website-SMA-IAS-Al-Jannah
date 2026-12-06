import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Building2,
  Calendar,
  Check,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Layers,
  Megaphone,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Printer,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { triggerSafeA4Print } from '../utils/printCoordinator';
import { ConfirmDialog } from './ConfirmDialog';
import {
  ExternalLinkSecurityIndicator,
  PrintConfidentialityFooter,
} from './SecurityIndicators';
import { triggerFileDownload } from '../utils/formatters';
import {
  analyzeExternalLink,
  buildConfidentialCsv,
  getSafeExternalUrl,
} from '../utils/security';
import type {
  AcademicPeriod,
  SchoolInfoCategory,
  SchoolInfoItem,
  SchoolInfoStatus,
  SchoolInfoUnit,
  UserRole,
} from '../types/portal';

interface InfoSekolahAlJannahViewProps {
  schoolName?: string;
  selectedPeriod: AcademicPeriod;
  role: UserRole;
  activeTeacherName?: string | null;
  items: SchoolInfoItem[];
  onAddItem: (payload: Omit<SchoolInfoItem, 'id' | 'kode' | 'createdAt'>) => Promise<void>;
  onUpdateItem: (id: string, patch: Partial<SchoolInfoItem>) => Promise<void>;
  onDeleteItem: (id: string) => Promise<void>;
  onSaveFeaturedOrder: (orderedIds: string[]) => Promise<void>;
}

const UNIT_OPTIONS: SchoolInfoUnit[] = [
  'Semua Unit (Yayasan)',
  'Pra Dasar',
  'SD',
  'SMP',
  'SMA',
];

const UNIT_TABS: ('Semua' | SchoolInfoUnit)[] = [
  'Semua',
  'Pra Dasar',
  'SD',
  'SMP',
  'SMA',
  'Semua Unit (Yayasan)',
];

const CATEGORY_OPTIONS: SchoolInfoCategory[] = [
  'Kegiatan',
  'Peraturan',
  'Sosialisasi',
  'Pengumuman',
  'Edaran & SOP',
  'Lainnya',
];

const STATUS_OPTIONS: SchoolInfoStatus[] = ['Aktif', 'Terjadwal', 'Arsip'];

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getUnitBadgeClass(unit: SchoolInfoUnit): string {
  switch (unit) {
    case 'Pra Dasar':
      return 'border-amber-200 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300';
    case 'SD':
      return 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300';
    case 'SMP':
      return 'border-sky-200 dark:border-sky-800/70 bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300';
    case 'SMA':
      return 'border-teal-200 dark:border-teal-800/70 bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300';
    default:
      return 'border-[#D6D3CB] dark:border-[#3A3833] bg-[#F4F3F0] dark:bg-[#252420] text-[#1C1B18] dark:text-[#F3F2EE]';
  }
}

function getStatusBadgeClass(status: SchoolInfoStatus): string {
  if (status === 'Aktif') {
    return 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300';
  }
  if (status === 'Terjadwal') {
    return 'border-sky-200 dark:border-sky-800/70 bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300';
  }
  return 'border-[#D6D3CB] dark:border-[#3A3833] bg-[#F4F3F0] dark:bg-[#252420] text-[#6B675F] dark:text-[#A09C92]';
}

export function InfoSekolahAlJannahView({
  schoolName = 'SMA ISLAM ALAM DAN SAINS AL-JANNAH',
  selectedPeriod,
  role,
  activeTeacherName,
  items,
  onAddItem,
  onUpdateItem,
  onDeleteItem,
  onSaveFeaturedOrder,
}: InfoSekolahAlJannahViewProps) {
  const isAdmin = role === 'admin';
  const canEditContent = role === 'admin' || role === 'guru';

  // Filters
  const [unitFilter, setUnitFilter] = useState<'Semua' | SchoolInfoUnit>('Semua');
  const [categoryFilter, setCategoryFilter] = useState<'Semua' | SchoolInfoCategory>('Semua');
  const [statusFilter, setStatusFilter] = useState<'Semua' | SchoolInfoStatus>('Semua');
  const [featuredFilter, setFeaturedFilter] = useState<'Semua' | 'Tampil di Awal' | 'Tabel Saja'>(
    'Semua'
  );
  const [search, setSearch] = useState('');

  // Admin Featured Configurator ("Atur Tampilan Awal")
  const [showFeaturedPanel, setShowFeaturedPanel] = useState(false);
  const [savingFeatured, setSavingFeatured] = useState(false);

  // Detail modal
  const [detailItem, setDetailItem] = useState<SchoolInfoItem | null>(null);

  // Create / Edit modal
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<SchoolInfoItem | null>(null);
  const [savingForm, setSavingForm] = useState(false);
  const [formError, setFormError] = useState('');

  const [formUnit, setFormUnit] = useState<SchoolInfoUnit>('Semua Unit (Yayasan)');
  const [formKategori, setFormKategori] = useState<SchoolInfoCategory>('Kegiatan');
  const [formJudul, setFormJudul] = useState('');
  const [formRingkasan, setFormRingkasan] = useState('');
  const [formIsiLengkap, setFormIsiLengkap] = useState('');
  const [formTanggalTerbit, setFormTanggalTerbit] = useState(getTodayIso);
  const [formTanggalBerlaku, setFormTanggalBerlaku] = useState('');
  const [formPenerbit, setFormPenerbit] = useState('');
  const [formTautanDokumen, setFormTautanDokumen] = useState('');
  const [formLabelDokumen, setFormLabelDokumen] = useState('');
  const [formTampilDiAwal, setFormTampilDiAwal] = useState(false);
  const [formStatus, setFormStatus] = useState<SchoolInfoStatus>('Aktif');

  // Delete confirmation (Admin)
  const [pendingDelete, setPendingDelete] = useState<SchoolInfoItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Featured items displayed at the top ("Tampilan Awal")
  const featuredItems = useMemo(() => {
    return items
      .filter((item) => item.tampilDiAwal && item.status !== 'Arsip')
      .filter((item) => unitFilter === 'Semua' || item.unit === unitFilter)
      .sort(
        (a, b) =>
          (Number(a.urutanTampilAwal) || 99) - (Number(b.urutanTampilAwal) || 99) ||
          b.tanggalTerbit.localeCompare(a.tanggalTerbit)
      );
  }, [items, unitFilter]);

  // All featured items (unfiltered by unitFilter, for Admin reorder panel)
  const allFeaturedOrdered = useMemo(() => {
    return items
      .filter((item) => item.tampilDiAwal)
      .sort(
        (a, b) =>
          (Number(a.urutanTampilAwal) || 99) - (Number(b.urutanTampilAwal) || 99) ||
          b.tanggalTerbit.localeCompare(a.tanggalTerbit)
      );
  }, [items]);

  const countByUnit = useMemo(() => {
    const map: Record<SchoolInfoUnit, number> = {
      'Pra Dasar': 0,
      SD: 0,
      SMP: 0,
      SMA: 0,
      'Semua Unit (Yayasan)': 0,
    };
    for (const item of items) {
      if (item.unit in map) map[item.unit] += 1;
    }
    return map;
  }, [items]);

  const filteredTableItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items
      .filter((item) => {
        if (unitFilter !== 'Semua' && item.unit !== unitFilter) return false;
        if (categoryFilter !== 'Semua' && item.kategori !== categoryFilter) return false;
        if (statusFilter !== 'Semua' && item.status !== statusFilter) return false;
        if (featuredFilter === 'Tampil di Awal' && !item.tampilDiAwal) return false;
        if (featuredFilter === 'Tabel Saja' && item.tampilDiAwal) return false;
        if (!q) return true;
        return (
          item.kode.toLowerCase().includes(q) ||
          item.judul.toLowerCase().includes(q) ||
          item.ringkasan.toLowerCase().includes(q) ||
          item.isiLengkap.toLowerCase().includes(q) ||
          item.penerbit.toLowerCase().includes(q) ||
          item.unit.toLowerCase().includes(q) ||
          item.kategori.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.tanggalTerbit.localeCompare(a.tanggalTerbit));
  }, [items, unitFilter, categoryFilter, statusFilter, featuredFilter, search]);

  function openCreateModal() {
    setEditingItem(null);
    setFormUnit(unitFilter === 'Semua' ? 'Semua Unit (Yayasan)' : unitFilter);
    setFormKategori('Kegiatan');
    setFormJudul('');
    setFormRingkasan('');
    setFormIsiLengkap('');
    setFormTanggalTerbit(getTodayIso());
    setFormTanggalBerlaku('');
    setFormPenerbit(
      activeTeacherName || (isAdmin ? 'Admin & Manajemen IAS Al-Jannah' : 'Tim Guru Al-Jannah')
    );
    setFormTautanDokumen('');
    setFormLabelDokumen('');
    setFormTampilDiAwal(false);
    setFormStatus('Aktif');
    setFormError('');
    setFormModalOpen(true);
  }

  function openEditModal(item: SchoolInfoItem) {
    setEditingItem(item);
    setFormUnit(item.unit);
    setFormKategori(item.kategori);
    setFormJudul(item.judul);
    setFormRingkasan(item.ringkasan);
    setFormIsiLengkap(item.isiLengkap);
    setFormTanggalTerbit(item.tanggalTerbit);
    setFormTanggalBerlaku(item.tanggalBerlaku || '');
    setFormPenerbit(item.penerbit);
    setFormTautanDokumen(item.tautanDokumen || '');
    setFormLabelDokumen(item.labelDokumen || '');
    setFormTampilDiAwal(item.tampilDiAwal);
    setFormStatus(item.status);
    setFormError('');
    setFormModalOpen(true);
  }

  async function handleSaveForm(e: FormEvent) {
    e.preventDefault();
    setFormError('');
    const judul = formJudul.trim();
    if (!judul) {
      setFormError('Judul info wajib diisi.');
      return;
    }

    const linkTrimmed = formTautanDokumen.trim();
    if (linkTrimmed) {
      const info = analyzeExternalLink(linkTrimmed);
      if (!info.valid || info.level === 'unsafe') {
        setFormError(
          info.warningText || 'Tautan dokumen harus menggunakan URL web yang aman (https://).'
        );
        return;
      }
    }

    setSavingForm(true);
    try {
      const payload = {
        tahunAjaran: selectedPeriod.tahunAjaran,
        semester: selectedPeriod.semester,
        unit: formUnit,
        kategori: formKategori,
        judul,
        ringkasan: formRingkasan.trim() || formIsiLengkap.trim().slice(0, 200) || judul,
        isiLengkap: formIsiLengkap.trim() || formRingkasan.trim() || judul,
        tanggalTerbit: formTanggalTerbit || getTodayIso(),
        tanggalBerlaku: formTanggalBerlaku.trim(),
        penerbit: formPenerbit.trim() || 'Manajemen IAS Al-Jannah',
        tautanDokumen: linkTrimmed ? getSafeExternalUrl(linkTrimmed) || linkTrimmed : '',
        labelDokumen: formLabelDokumen.trim(),
        status: formStatus,
        ...(isAdmin
          ? {
              tampilDiAwal: formTampilDiAwal,
              urutanTampilAwal: formTampilDiAwal
                ? editingItem?.tampilDiAwal
                  ? editingItem.urutanTampilAwal
                  : allFeaturedOrdered.length + 1
                : 99,
            }
          : {}),
      };

      if (editingItem) {
        await onUpdateItem(editingItem.id, payload);
      } else {
        await onAddItem({
          ...payload,
          tampilDiAwal: isAdmin ? formTampilDiAwal : false,
          urutanTampilAwal: isAdmin && formTampilDiAwal ? allFeaturedOrdered.length + 1 : 99,
        });
      }
      setFormModalOpen(false);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal menyimpan informasi sekolah.'
      );
    } finally {
      setSavingForm(false);
    }
  }

  async function handleToggleFeatured(item: SchoolInfoItem) {
    if (!isAdmin || savingFeatured) return;
    setSavingFeatured(true);
    try {
      const currentIds = allFeaturedOrdered.map((i) => i.id);
      const nextIds = item.tampilDiAwal
        ? currentIds.filter((id) => id !== item.id)
        : [...currentIds, item.id];
      await onSaveFeaturedOrder(nextIds);
    } finally {
      setSavingFeatured(false);
    }
  }

  async function handleMoveFeatured(idx: number, delta: -1 | 1) {
    if (!isAdmin || savingFeatured) return;
    const targetIdx = idx + delta;
    if (targetIdx < 0 || targetIdx >= allFeaturedOrdered.length) return;
    const copy = allFeaturedOrdered.map((i) => i.id);
    const [moved] = copy.splice(idx, 1);
    copy.splice(targetIdx, 0, moved);
    setSavingFeatured(true);
    try {
      await onSaveFeaturedOrder(copy);
    } finally {
      setSavingFeatured(false);
    }
  }

  async function handleConfirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await onDeleteItem(pendingDelete.id);
      if (detailItem?.id === pendingDelete.id) setDetailItem(null);
      setPendingDelete(null);
    } finally {
      setDeleting(false);
    }
  }

  function handleExportCsv() {
    const headers = [
      'Kode',
      'Unit',
      'Kategori',
      'Judul',
      'Ringkasan',
      'Isi Lengkap',
      'Tanggal Terbit',
      'Tanggal Berlaku',
      'Penerbit',
      'Tampil di Awal',
      'Urutan Awal',
      'Status',
      'Tautan Dokumen',
    ];
    const rows = filteredTableItems.map((item) => [
      item.kode,
      item.unit,
      item.kategori,
      item.judul,
      item.ringkasan,
      item.isiLengkap,
      item.tanggalTerbit,
      item.tanggalBerlaku || '-',
      item.penerbit,
      item.tampilDiAwal ? 'Ya' : 'Tidak',
      item.tampilDiAwal ? String(item.urutanTampilAwal) : '-',
      item.status,
      item.tautanDokumen || '-',
    ]);
    const csv = buildConfidentialCsv(headers, rows, {
      moduleName: 'Info Sekolah Al-Jannah (Lintas Unit)',
      periodLabel: `TA ${selectedPeriod.tahunAjaran} · Semester ${selectedPeriod.semester}`,
      extraNote: `${filteredTableItems.length} entri informasi`,
    });
    const stamp = new Date().toISOString().slice(0, 10);
    triggerFileDownload(
      csv,
      `info-sekolah-aljannah-${stamp}.csv`,
      'text/csv;charset=utf-8;'
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-4 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-5 md:flex-row md:items-end md:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
            <Megaphone className="h-3.5 w-3.5" />
            <span>Portal Internal Guru & Admin · {schoolName}</span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#1C1B18] dark:text-[#F3F2EE]">
            Info Sekolah Al-Jannah
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[#4A4740] dark:text-[#D5D2CA]">
            Pusat informasi kegiatan, peraturan, sosialisasi, dan edaran resmi lintas unit IAS
            Al-Jannah (Pra Dasar, SD, SMP, dan SMA) khusus untuk Guru dan Admin.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowFeaturedPanel((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-xs font-semibold transition-colors ${
                showFeaturedPanel
                  ? 'border-[#1C1B18] dark:border-[#F3F2EE] bg-[#1C1B18] dark:bg-[#F3F2EE] text-white dark:text-[#181715]'
                  : 'border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#252420]'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Atur Tampilan Awal ({allFeaturedOrdered.length})
            </button>
          )}
          {canEditContent && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-3.5 py-2 text-xs font-semibold text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7]"
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah Info
            </button>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#252420]"
          >
            <Download className="h-3.5 w-3.5" />
            Unduh CSV
          </button>
          <button
            type="button"
            onClick={() => triggerSafeA4Print({ orientation: 'landscape' })}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#252420]"
          >
            <Printer className="h-3.5 w-3.5" />
            Cetak
          </button>
        </div>
      </div>

      {/* Unit Overview Strip */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
        {(['Pra Dasar', 'SD', 'SMP', 'SMA', 'Semua Unit (Yayasan)'] as SchoolInfoUnit[]).map(
          (unit) => {
            const active = unitFilter === unit;
            return (
              <button
                key={unit}
                type="button"
                onClick={() => setUnitFilter((prev) => (prev === unit ? 'Semua' : unit))}
                className={`rounded-lg border p-3 text-left transition-colors ${
                  active
                    ? 'border-[#1C1B18] dark:border-[#F3F2EE] bg-[#FAF9F7] dark:bg-[#252420] ring-1 ring-[#1C1B18] dark:ring-[#F3F2EE]'
                    : 'border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] hover:bg-[#FAF9F7] dark:hover:bg-[#22211E]'
                }`}
              >
                <p className="text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92] truncate">
                  {unit === 'Semua Unit (Yayasan)' ? 'Lintas Unit / Yayasan' : `Unit ${unit}`}
                </p>
                <p className="mt-1 font-mono text-lg font-bold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
                  {countByUnit[unit]}
                </p>
              </button>
            );
          }
        )}
      </div>

      {/* Admin Configurator Drawer/Panel for Tampilan Awal */}
      {isAdmin && showFeaturedPanel && (
        <section className="rounded-xl border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#22211E] p-4 space-y-3 print:hidden">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                Pengaturan Info Tampilan Awal (Khusus Admin)
              </h2>
              <p className="mt-0.5 text-xs text-[#6B675F] dark:text-[#A09C92]">
                Atur urutan kartu informasi yang disorot pada bagian atas halaman (di atas tabel),
                atau sematkan/lepaskan item langsung dari daftar di bawah.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowFeaturedPanel(false)}
              className="rounded p-1 text-[#6B675F] hover:bg-[#E7E5E0] dark:hover:bg-[#2C2B27]"
              aria-label="Tutup panel pengaturan tampilan awal"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {allFeaturedOrdered.length === 0 ? (
            <p className="rounded-lg border border-dashed border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-4 py-4 text-xs text-[#6B675F] dark:text-[#A09C92]">
              Belum ada informasi yang disematkan ke tampilan awal. Klik tombol pin pada baris tabel
              di bawah untuk menampilkan info di bagian awal.
            </p>
          ) : (
            <div className="space-y-1.5">
              {allFeaturedOrdered.map((item, idx) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="font-mono text-[11px] font-bold text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                      #{idx + 1}
                    </span>
                    <span
                      className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${getUnitBadgeClass(
                        item.unit
                      )}`}
                    >
                      {item.unit}
                    </span>
                    <span className="truncate font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                      {item.judul}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0 || savingFeatured}
                      onClick={() => handleMoveFeatured(idx, -1)}
                      className="rounded border border-[#E7E5E0] dark:border-[#2C2B27] p-1 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#252420] disabled:opacity-30"
                      title="Naikkan urutan"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === allFeaturedOrdered.length - 1 || savingFeatured}
                      onClick={() => handleMoveFeatured(idx, 1)}
                      className="rounded border border-[#E7E5E0] dark:border-[#2C2B27] p-1 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#252420] disabled:opacity-30"
                      title="Turunkan urutan"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={savingFeatured}
                      onClick={() => handleToggleFeatured(item)}
                      className="inline-flex items-center gap-1 rounded border border-rose-200 dark:border-rose-800/70 px-2 py-1 text-[11px] font-medium text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    >
                      <PinOff className="h-3 w-3" />
                      Lepas
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* SECTION 1 (TOP): TAMPILAN AWAL / SOROTAN INFO PILIHAN ADMIN */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Pin className="h-4 w-4 text-[#1C1B18] dark:text-[#F3F2EE]" />
            <h2 className="text-sm font-bold tracking-tight text-[#1C1B18] dark:text-[#F3F2EE]">
              Sorotan Tampilan Awal · Info Pilihan Admin
            </h2>
          </div>
          <span className="font-mono text-[11px] text-[#6B675F] dark:text-[#A09C92]">
            {featuredItems.length} info disematkan{unitFilter !== 'Semua' ? ` (${unitFilter})` : ''}
          </span>
        </div>

        {featuredItems.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-5 py-8 text-center text-xs text-[#6B675F] dark:text-[#A09C92]">
            Belum ada informasi tampilan awal untuk filter unit ini.
            {isAdmin
              ? ' Admin dapat menyematkan info dari tabel di bawah agar muncul di sini.'
              : ' Admin Sekolah dapat menyematkan pengumuman penting pada bagian ini.'}
          </div>
        ) : (
          <div className="grid gap-3.5 md:grid-cols-2">
            {featuredItems.map((item, idx) => {
              const safeUrl = getSafeExternalUrl(item.tautanDokumen);
              return (
                <article
                  key={item.id}
                  onClick={() => setDetailItem(item)}
                  className="group cursor-pointer rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4 transition-colors hover:border-[#1C1B18] dark:hover:border-[#E8E6DF]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[11px] font-bold text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                        #{idx + 1}
                      </span>
                      <span
                        className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${getUnitBadgeClass(
                          item.unit
                        )}`}
                      >
                        {item.unit}
                      </span>
                      <span className="rounded border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#252420] px-2 py-0.5 text-[11px] font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                        {item.kategori}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                      {item.tanggalTerbit}
                    </span>
                  </div>

                  <h3 className="mt-2.5 text-sm font-semibold leading-snug text-[#1C1B18] dark:text-[#F3F2EE] group-hover:underline">
                    {item.judul}
                  </h3>
                  <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#4A4740] dark:text-[#D5D2CA]">
                    {item.ringkasan}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-2.5 text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                    <span className="truncate">{item.penerbit}</span>
                    <div
                      className="flex items-center gap-2 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {safeUrl && (
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-[#1C1B18] dark:text-[#F3F2EE] hover:underline"
                        >
                          <ExternalLink className="h-3 w-3" />
                          {item.labelDokumen || 'Dokumen'}
                        </a>
                      )}
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => handleToggleFeatured(item)}
                          className="rounded border border-[#D6D3CB] dark:border-[#3A3833] px-1.5 py-0.5 text-[10px] font-medium text-[#6B675F] dark:text-[#A09C92] hover:bg-[#F4F3F0] dark:hover:bg-[#252420]"
                          title="Lepaskan dari Tampilan Awal"
                        >
                          Lepas
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* SECTION 2 (BOTTOM): TABEL LENGKAP INFO SEKOLAH AL-JANNAH */}
      <section className="space-y-3 pt-2 border-t border-[#E7E5E0] dark:border-[#2C2B27]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-[#1C1B18] dark:text-[#F3F2EE]" />
            <h2 className="text-sm font-bold tracking-tight text-[#1C1B18] dark:text-[#F3F2EE]">
              Tabel Informasi Lintas Unit IAS Al-Jannah
            </h2>
          </div>
          <span className="font-mono text-[11px] text-[#6B675F] dark:text-[#A09C92] tabular-nums">
            Menampilkan {filteredTableItems.length} dari {items.length} entri
          </span>
        </div>

        {/* Unit Tabs + Filters */}
        <div className="flex flex-wrap items-center gap-1.5 print:hidden">
          {UNIT_TABS.map((unit) => (
            <button
              key={unit}
              type="button"
              onClick={() => setUnitFilter(unit)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                unitFilter === unit
                  ? 'bg-[#1C1B18] dark:bg-[#F3F2EE] text-white dark:text-[#181715]'
                  : 'border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#252420]'
              }`}
            >
              {unit}
              {unit !== 'Semua' ? ` (${countByUnit[unit]})` : ` (${items.length})`}
            </button>
          ))}
        </div>

        <div className="grid gap-3 rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-3.5 sm:grid-cols-4 print:hidden">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B675F] dark:text-[#A09C92]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari kode, judul peraturan, kegiatan, sosialisasi..."
              className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] py-2 pl-8 pr-3 text-xs text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter Kategori Info"
            value={categoryFilter}
            onChange={(e) =>
              setCategoryFilter(e.target.value as 'Semua' | SchoolInfoCategory)
            }
            className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] px-3 py-2 text-xs text-[#1C1B18] dark:text-[#F3F2EE]"
          >
            <option value="Semua">Semua Kategori</option>
            {CATEGORY_OPTIONS.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <div className="grid grid-cols-2 gap-2">
            <select
              aria-label="Filter Status Info"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'Semua' | SchoolInfoStatus)
              }
              className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] px-2.5 py-2 text-xs text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              <option value="Semua">Status</option>
              {STATUS_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter Penempatan Tampilan"
              value={featuredFilter}
              onChange={(e) =>
                setFeaturedFilter(
                  e.target.value as 'Semua' | 'Tampil di Awal' | 'Tabel Saja'
                )
              }
              className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] px-2.5 py-2 text-xs text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              <option value="Semua">Semua Posisi</option>
              <option value="Tampil di Awal">Tampil di Awal</option>
              <option value="Tabel Saja">Tabel Saja</option>
            </select>
          </div>
        </div>

        {/* Structured Table */}
        <div className="overflow-hidden rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18]">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#22211E] text-[11px] font-semibold uppercase tracking-wider text-[#6B675F] dark:text-[#A09C92]">
                  <th className="px-4 py-3">Kode & Tanggal</th>
                  <th className="px-4 py-3">Unit & Kategori</th>
                  <th className="px-4 py-3">Judul & Ringkasan Info</th>
                  <th className="px-4 py-3">Penerbit & Dokumen</th>
                  <th className="px-4 py-3">Tampilan Awal & Status</th>
                  <th className="px-4 py-3 text-right print:hidden">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27]">
                {filteredTableItems.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-10 text-center text-xs text-[#6B675F] dark:text-[#A09C92]"
                    >
                      Tidak ada data Info Sekolah Al-Jannah yang sesuai dengan filter.
                    </td>
                  </tr>
                ) : (
                  filteredTableItems.map((item) => {
                    const safeUrl = getSafeExternalUrl(item.tautanDokumen);
                    return (
                      <tr
                        key={item.id}
                        className="align-top transition-colors hover:bg-[#FAF9F7] dark:hover:bg-[#22211E]/60"
                      >
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <p className="font-mono font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                            {item.kode}
                          </p>
                          <p className="mt-1 font-mono text-[11px] text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                            {item.tanggalTerbit}
                          </p>
                        </td>

                        <td className="px-4 py-3.5 whitespace-nowrap space-y-1.5">
                          <div>
                            <span
                              className={`inline-block rounded border px-2 py-0.5 text-[11px] font-semibold ${getUnitBadgeClass(
                                item.unit
                              )}`}
                            >
                              {item.unit}
                            </span>
                          </div>
                          <div>
                            <span className="inline-block rounded border border-[#E7E5E0] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#252420] px-2 py-0.5 text-[11px] font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                              {item.kategori}
                            </span>
                          </div>
                        </td>

                        <td className="px-4 py-3.5 max-w-sm">
                          <button
                            type="button"
                            onClick={() => setDetailItem(item)}
                            className="text-left font-semibold leading-snug text-[#1C1B18] dark:text-[#F3F2EE] hover:underline"
                          >
                            {item.judul}
                          </button>
                          <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-[#4A4740] dark:text-[#D5D2CA]">
                            {item.ringkasan}
                          </p>
                        </td>

                        <td className="px-4 py-3.5 max-w-[220px]">
                          <p className="text-[11px] font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                            {item.penerbit}
                          </p>
                          {safeUrl && (
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                              <a
                                href={safeUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#252420] px-2 py-0.5 text-[11px] font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:underline"
                              >
                                <ExternalLink className="h-3 w-3" />
                                {item.labelDokumen || 'Buka Dokumen'}
                              </a>
                              <ExternalLinkSecurityIndicator url={safeUrl} compact />
                            </div>
                          )}
                        </td>

                        <td className="px-4 py-3.5 whitespace-nowrap space-y-1.5">
                          <div>
                            <span
                              className={`inline-block rounded border px-2 py-0.5 text-[11px] font-semibold ${getStatusBadgeClass(
                                item.status
                              )}`}
                            >
                              {item.status}
                            </span>
                          </div>
                          {isAdmin ? (
                            <button
                              type="button"
                              disabled={savingFeatured}
                              onClick={() => handleToggleFeatured(item)}
                              className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                                item.tampilDiAwal
                                  ? 'border-teal-300 dark:border-teal-700 bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300 hover:bg-teal-100/70'
                                  : 'border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] text-[#6B675F] dark:text-[#A09C92] hover:bg-[#F4F3F0] dark:hover:bg-[#252420]'
                              }`}
                              title={
                                item.tampilDiAwal
                                  ? 'Klik untuk melepas dari Tampilan Awal'
                                  : 'Klik untuk menampilkan di Tampilan Awal'
                              }
                            >
                              {item.tampilDiAwal ? (
                                <>
                                  <Pin className="h-3 w-3" />
                                  Tampil di Awal (#{item.urutanTampilAwal})
                                </>
                              ) : (
                                <>
                                  <PinOff className="h-3 w-3" />
                                  Tampilkan di Awal
                                </>
                              )}
                            </button>
                          ) : (
                            item.tampilDiAwal && (
                              <span className="inline-flex items-center gap-1 rounded border border-teal-200 dark:border-teal-800/70 bg-teal-50 dark:bg-teal-950/40 px-2 py-0.5 text-[10px] font-semibold text-teal-800 dark:text-teal-300">
                                <Pin className="h-3 w-3" />
                                Sorotan Awal (#{item.urutanTampilAwal})
                              </span>
                            )
                          )}
                        </td>

                        <td className="px-4 py-3.5 text-right whitespace-nowrap print:hidden">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setDetailItem(item)}
                              className="rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] p-1.5 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#252420]"
                              title="Baca rincian info"
                              aria-label={`Lihat ${item.judul}`}
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                            {canEditContent && (
                              <button
                                type="button"
                                onClick={() => openEditModal(item)}
                                className="rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] p-1.5 text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#252420]"
                                title="Sunting info"
                                aria-label={`Sunting ${item.judul}`}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => setPendingDelete(item)}
                                className="rounded border border-rose-200 dark:border-rose-800/70 p-1.5 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                                title="Hapus info"
                                aria-label={`Hapus ${item.judul}`}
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
        </div>
      </section>

      {/* Detail Reader Modal */}
      {detailItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 print:hidden"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-[1px]"
            onClick={() => setDetailItem(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3.5">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-xs font-semibold text-[#6B675F] dark:text-[#A09C92]">
                    {detailItem.kode}
                  </span>
                  <span
                    className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${getUnitBadgeClass(
                      detailItem.unit
                    )}`}
                  >
                    {detailItem.unit}
                  </span>
                  <span className="rounded border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#252420] px-2 py-0.5 text-[11px] font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                    {detailItem.kategori}
                  </span>
                  <span
                    className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${getStatusBadgeClass(
                      detailItem.status
                    )}`}
                  >
                    {detailItem.status}
                  </span>
                </div>
                <h3 className="text-lg font-bold leading-snug text-[#1C1B18] dark:text-[#F3F2EE]">
                  {detailItem.judul}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDetailItem(null)}
                className="rounded p-1 text-[#6B675F] hover:bg-[#F4F3F0] dark:hover:bg-[#252420]"
                aria-label="Tutup detail informasi"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs text-[#6B675F] dark:text-[#A09C92]">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5" />
                Terbit: {detailItem.tanggalTerbit}
                {detailItem.tanggalBerlaku ? ` · Berlaku: ${detailItem.tanggalBerlaku}` : ''}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Building2 className="h-3.5 w-3.5" />
                {detailItem.penerbit}
              </span>
            </div>

            <div className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] p-4 space-y-2.5 text-sm leading-relaxed text-[#1C1B18] dark:text-[#F3F2EE]">
              <p className="font-medium">{detailItem.ringkasan}</p>
              {detailItem.isiLengkap && detailItem.isiLengkap !== detailItem.ringkasan && (
                <p className="whitespace-pre-line text-xs leading-relaxed text-[#4A4740] dark:text-[#D5D2CA]">
                  {detailItem.isiLengkap}
                </p>
              )}
            </div>

            {getSafeExternalUrl(detailItem.tautanDokumen) && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] p-3">
                <div className="flex items-center gap-2 text-xs">
                  <FileText className="h-4 w-4 text-[#4A4740] dark:text-[#D5D2CA]" />
                  <span className="font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                    {detailItem.labelDokumen || 'Tautan Dokumen Pendukung'}
                  </span>
                  <ExternalLinkSecurityIndicator url={detailItem.tautanDokumen} />
                </div>
                <a
                  href={getSafeExternalUrl(detailItem.tautanDokumen)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-3 py-1.5 text-xs font-semibold text-white dark:text-[#181715]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Buka Tautan
                </a>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-3">
              {canEditContent && (
                <button
                  type="button"
                  onClick={() => {
                    const target = detailItem;
                    setDetailItem(null);
                    openEditModal(target);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3.5 py-2 text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#252420]"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Sunting Info
                </button>
              )}
              <button
                type="button"
                onClick={() => setDetailItem(null)}
                className="rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-semibold text-white dark:text-[#181715]"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Modal */}
      {formModalOpen && canEditContent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 print:hidden"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-[1px]"
            onClick={() => !savingForm && setFormModalOpen(false)}
            aria-hidden="true"
          />
          <form
            onSubmit={handleSaveForm}
            className="relative z-10 max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-5 shadow-xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#1C1B18] dark:text-[#F3F2EE]">
                  {editingItem ? `Sunting Info (${editingItem.kode})` : 'Tambah Info Sekolah Al-Jannah'}
                </h3>
                <p className="mt-0.5 text-xs text-[#6B675F] dark:text-[#A09C92]">
                  TA {selectedPeriod.tahunAjaran} · Semester {selectedPeriod.semester}
                </p>
              </div>
              <button
                type="button"
                disabled={savingForm}
                onClick={() => setFormModalOpen(false)}
                className="rounded p-1 text-[#6B675F] hover:bg-[#F4F3F0] dark:hover:bg-[#252420]"
                aria-label="Tutup formulir info"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {formError && (
              <div className="rounded-md border border-rose-200 dark:border-rose-800/80 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs text-rose-800 dark:text-rose-300">
                {formError}
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                  Unit Sekolah
                </label>
                <select
                  value={formUnit}
                  onChange={(e) => setFormUnit(e.target.value as SchoolInfoUnit)}
                  className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 text-xs text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  {UNIT_OPTIONS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                  Kategori Info
                </label>
                <select
                  value={formKategori}
                  onChange={(e) => setFormKategori(e.target.value as SchoolInfoCategory)}
                  className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 text-xs text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  {CATEGORY_OPTIONS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                  Status Publikasi
                </label>
                <select
                  value={formStatus}
                  onChange={(e) => setFormStatus(e.target.value as SchoolInfoStatus)}
                  className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 text-xs text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  {STATUS_OPTIONS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                Judul Info <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                required
                value={formJudul}
                onChange={(e) => setFormJudul(e.target.value)}
                placeholder="Contoh: Peraturan Penggunaan Lab Sains / Sosialisasi Kegiatan Unit..."
                className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 text-xs text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                Ringkasan Singkat (Ditampilkan di Tabel & Kartu Awal)
              </label>
              <textarea
                rows={2}
                value={formRingkasan}
                onChange={(e) => setFormRingkasan(e.target.value)}
                placeholder="Poin inti info atau peraturan agar mudah dibaca cepat..."
                className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 text-xs text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                Isi Lengkap / Penjelasan Detail
              </label>
              <textarea
                rows={4}
                value={formIsiLengkap}
                onChange={(e) => setFormIsiLengkap(e.target.value)}
                placeholder="Penjelasan detail tata tertib, teknis pelaksanaan kegiatan, atau sosialisasi..."
                className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 text-xs text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                  Tanggal Terbit
                </label>
                <input
                  type="date"
                  value={formTanggalTerbit}
                  onChange={(e) => setFormTanggalTerbit(e.target.value)}
                  className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 text-xs text-[#1C1B18] dark:text-[#F3F2EE]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                  Tanggal Berlaku / Acara (Opsional)
                </label>
                <input
                  type="date"
                  value={formTanggalBerlaku}
                  onChange={(e) => setFormTanggalBerlaku(e.target.value)}
                  className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 text-xs text-[#1C1B18] dark:text-[#F3F2EE]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                  Penerbit / Unit Pembuat
                </label>
                <input
                  type="text"
                  value={formPenerbit}
                  onChange={(e) => setFormPenerbit(e.target.value)}
                  placeholder="Contoh: Pimpinan Unit SMP / Humas"
                  className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 text-xs text-[#1C1B18] dark:text-[#F3F2EE]"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                    Tautan Dokumen / Edaran (Opsional)
                  </label>
                  {formTautanDokumen.trim() && (
                    <ExternalLinkSecurityIndicator url={formTautanDokumen} compact />
                  )}
                </div>
                <input
                  type="url"
                  value={formTautanDokumen}
                  onChange={(e) => setFormTautanDokumen(e.target.value)}
                  placeholder="https://drive.google.com/..."
                  className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 text-xs text-[#1C1B18] dark:text-[#F3F2EE]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                  Label Dokumen (Opsional)
                </label>
                <input
                  type="text"
                  value={formLabelDokumen}
                  onChange={(e) => setFormLabelDokumen(e.target.value)}
                  placeholder="Contoh: Juknis Kegiatan / SK Peraturan"
                  className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 text-xs text-[#1C1B18] dark:text-[#F3F2EE]"
                />
              </div>
            </div>

            {isAdmin && (
              <label className="flex items-start gap-2.5 rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formTampilDiAwal}
                  onChange={(e) => setFormTampilDiAwal(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-[#D6D3CB]"
                />
                <div className="text-xs">
                  <p className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    Tampilkan di Bagian Awal (Sorotan Utama di Atas Tabel)
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                    Hanya Admin Sekolah yang dapat menandai atau menyusun urutan informasi pada
                    tampilan awal.
                  </p>
                </div>
              </label>
            )}

            <div className="flex items-center justify-end gap-2 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-3">
              <button
                type="button"
                disabled={savingForm}
                onClick={() => setFormModalOpen(false)}
                className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3.5 py-2 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingForm}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-semibold text-white dark:text-[#181715]"
              >
                <Check className="h-3.5 w-3.5" />
                {savingForm ? 'Menyimpan...' : editingItem ? 'Simpan Perubahan' : 'Terbitkan Info'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Hapus Info Sekolah Al-Jannah"
        description={`Informasi "${pendingDelete?.judul || ''}" (${pendingDelete?.kode || ''}) akan dihapus secara permanen.`}
        confirmLabel="Ya, Hapus Info"
        tone="danger"
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => !deleting && setPendingDelete(null)}
      />

      <PrintConfidentialityFooter
        schoolName={schoolName}
        moduleLabel="Info Sekolah Al-Jannah (Pra Dasar, SD, SMP, SMA)"
        periodLabel={`TA ${selectedPeriod.tahunAjaran} · ${selectedPeriod.semester}`}
      />
    </div>
  );
}
