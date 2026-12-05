import { useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  Download,
  ExternalLink,
  GraduationCap,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { CampusInfoItem, CampusType, PageId, PtnGovernanceType } from '../types/portal';
import { triggerFileDownload } from '../utils/formatters';
import { buildConfidentialCsv, getSafeExternalUrl } from '../utils/security';
import { ExternalLinkSecurityIndicator, PrintConfidentialityFooter } from './SecurityIndicators';

interface DataKampusViewProps {
  schoolName?: string;
  campuses: CampusInfoItem[];
  canManage: boolean;
  onAddCampus: (payload: Omit<CampusInfoItem, 'id' | 'createdAt'>) => Promise<void>;
  onUpdateCampus: (id: string, patch: Partial<CampusInfoItem>) => Promise<void>;
  onDeleteCampus: (id: string) => Promise<void>;
  onNavigate: (page: PageId) => void;
}

const CAMPUS_FILTERS: ('Semua' | CampusType)[] = [
  'Semua',
  'PTN',
  'PTS',
  'Luar Negeri',
  'PTKIN / UIN',
  'Kedinasan',
];

const CAMPUS_TYPE_OPTIONS: CampusType[] = [
  'PTN',
  'PTS',
  'Luar Negeri',
  'PTKIN / UIN',
  'Kedinasan',
];

const PTN_GOVERNANCE_OPTIONS: PtnGovernanceType[] = [
  'PTN Badan Hukum',
  'PTN BLU',
  'PTN Satker',
];

const PTN_GOVERNANCE_FILTERS: ('Semua' | PtnGovernanceType)[] = [
  'Semua',
  ...PTN_GOVERNANCE_OPTIONS,
];

function getJenisAccentClass(jenis: CampusType): string {
  switch (jenis) {
    case 'PTN':
      return 'text-teal-800 dark:text-teal-300';
    case 'PTS':
      return 'text-amber-800 dark:text-amber-300';
    case 'Luar Negeri':
      return 'text-indigo-800 dark:text-indigo-300';
    case 'PTKIN / UIN':
      return 'text-emerald-800 dark:text-emerald-300';
    case 'Kedinasan':
      return 'text-sky-800 dark:text-sky-300';
  }
}

function getPtnGovernanceAccentClass(statusPtn?: PtnGovernanceType): string {
  switch (statusPtn) {
    case 'PTN Badan Hukum':
      return 'text-teal-800 dark:text-teal-300';
    case 'PTN BLU':
      return 'text-sky-800 dark:text-sky-300';
    case 'PTN Satker':
      return 'text-amber-800 dark:text-amber-300';
    default:
      return 'text-[#9A958B] dark:text-[#A09C92]';
  }
}

interface CampusFormState {
  kode: string;
  namaKampus: string;
  singkatan: string;
  jenis: CampusType;
  statusPtn: '' | PtnGovernanceType;
  kotaProvinsi: string;
  akreditasi: string;
  websiteUrl: string;
  jalurMasuk: string;
  infoBeasiswa: string;
  prodiUnggulan: string;
  kuotaPassingInfo: string;
  kontakPmb: string;
  catatanBk: string;
}

export function DataKampusView({
  schoolName = 'SMA ISLAM ALAM DAN SAINS AL-JANNAH',
  campuses,
  canManage,
  onAddCampus,
  onUpdateCampus,
  onDeleteCampus,
  onNavigate,
}: DataKampusViewProps) {
  const [activeJenis, setActiveJenis] = useState<'Semua' | CampusType>('Semua');
  const [statusPtnFilter, setStatusPtnFilter] = useState<'Semua' | PtnGovernanceType>('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [detailCampusId, setDetailCampusId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const nextCodeSuggestion = useMemo(() => {
    const nums = campuses
      .map((c) => {
        const m = c.kode.match(/(\d+)$/);
        return m ? Number(m[1]) : 0;
      })
      .filter((n) => Number.isFinite(n));
    const maxNum = nums.length > 0 ? Math.max(...nums) : 0;
    return `PT-${String(maxNum + 1).padStart(2, '0')}`;
  }, [campuses]);

  const buildEmptyForm = (): CampusFormState => ({
    kode: nextCodeSuggestion,
    namaKampus: '',
    singkatan: '',
    jenis: 'PTN',
    statusPtn: 'PTN Satker',
    kotaProvinsi: '',
    akreditasi: 'Unggul (BAN-PT)',
    websiteUrl: 'https://',
    jalurMasuk: 'SNBP, SNBT, Mandiri',
    infoBeasiswa: 'KIP-Kuliah & Beasiswa Prestasi',
    prodiUnggulan: '',
    kuotaPassingInfo: 'Sesuai ketentuan PMB tahun berjalan',
    kontakPmb: '',
    catatanBk: '',
  });

  const [form, setForm] = useState<CampusFormState>(buildEmptyForm);

  const jenisCounts = useMemo(() => {
    const counts = new Map<'Semua' | CampusType, number>();
    counts.set('Semua', campuses.length);
    for (const j of CAMPUS_TYPE_OPTIONS) {
      counts.set(j, 0);
    }
    for (const cmp of campuses) {
      counts.set(cmp.jenis, (counts.get(cmp.jenis) || 0) + 1);
    }
    return counts;
  }, [campuses]);

  const ptnGovernanceCounts = useMemo(() => {
    const counts = new Map<'Semua' | PtnGovernanceType, number>();
    const ptnList = campuses.filter((c) => c.jenis === 'PTN');
    counts.set('Semua', ptnList.length);
    for (const g of PTN_GOVERNANCE_OPTIONS) {
      counts.set(g, 0);
    }
    for (const cmp of ptnList) {
      if (cmp.statusPtn) {
        counts.set(cmp.statusPtn, (counts.get(cmp.statusPtn) || 0) + 1);
      }
    }
    return counts;
  }, [campuses]);

  const showPtnGovernanceFilter = activeJenis === 'Semua' || activeJenis === 'PTN';

  const filteredCampuses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return campuses.filter((cmp) => {
      if (activeJenis !== 'Semua' && cmp.jenis !== activeJenis) return false;
      if (showPtnGovernanceFilter && statusPtnFilter !== 'Semua') {
        if (cmp.jenis !== 'PTN' || cmp.statusPtn !== statusPtnFilter) return false;
      }
      if (!q) return true;
      return (
        cmp.kode.toLowerCase().includes(q) ||
        cmp.namaKampus.toLowerCase().includes(q) ||
        cmp.singkatan.toLowerCase().includes(q) ||
        cmp.jenis.toLowerCase().includes(q) ||
        (cmp.statusPtn || '').toLowerCase().includes(q) ||
        cmp.kotaProvinsi.toLowerCase().includes(q) ||
        cmp.jalurMasuk.toLowerCase().includes(q) ||
        cmp.infoBeasiswa.toLowerCase().includes(q) ||
        cmp.prodiUnggulan.toLowerCase().includes(q)
      );
    });
  }, [campuses, activeJenis, showPtnGovernanceFilter, statusPtnFilter, searchQuery]);

  const detailCampus = useMemo(
    () => (detailCampusId ? campuses.find((c) => c.id === detailCampusId) ?? null : null),
    [detailCampusId, campuses]
  );

  function openAddForm() {
    setEditingId(null);
    setForm(buildEmptyForm());
    setFormError(null);
    setShowForm(true);
  }

  function openEditForm(cmp: CampusInfoItem) {
    setEditingId(cmp.id);
    setForm({
      kode: cmp.kode || '',
      namaKampus: cmp.namaKampus,
      singkatan: cmp.singkatan,
      jenis: cmp.jenis,
      statusPtn: cmp.jenis === 'PTN' ? cmp.statusPtn || '' : '',
      kotaProvinsi: cmp.kotaProvinsi,
      akreditasi: cmp.akreditasi,
      websiteUrl: cmp.websiteUrl || 'https://',
      jalurMasuk: cmp.jalurMasuk,
      infoBeasiswa: cmp.infoBeasiswa,
      prodiUnggulan: cmp.prodiUnggulan,
      kuotaPassingInfo: cmp.kuotaPassingInfo,
      kontakPmb: cmp.kontakPmb || '',
      catatanBk: cmp.catatanBk || '',
    });
    setFormError(null);
    setShowForm(true);
  }

  function closeForm() {
    setShowForm(false);
    setEditingId(null);
    setFormError(null);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form.namaKampus.trim() || !form.prodiUnggulan.trim()) {
      setFormError('Nama kampus dan program studi unggulan wajib diisi.');
      return;
    }
    const trimmedUrl = form.websiteUrl.trim();
    if (trimmedUrl && !/^https?:\/\//i.test(trimmedUrl)) {
      setFormError('Link pendaftaran wajib diawali http:// atau https://.');
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      const payload: Omit<CampusInfoItem, 'id' | 'createdAt'> = {
        kode: form.kode.trim() || nextCodeSuggestion,
        namaKampus: form.namaKampus.trim(),
        singkatan: form.singkatan.trim() || form.namaKampus.trim().slice(0, 12),
        jenis: form.jenis,
        statusPtn: form.jenis === 'PTN' ? form.statusPtn || undefined : undefined,
        kotaProvinsi: form.kotaProvinsi.trim() || 'Indonesia',
        akreditasi: form.akreditasi.trim() || 'Unggul',
        websiteUrl: trimmedUrl || undefined,
        jalurMasuk: form.jalurMasuk.trim() || 'Reguler',
        infoBeasiswa: form.infoBeasiswa.trim() || 'Beasiswa Kampus',
        prodiUnggulan: form.prodiUnggulan.trim(),
        kuotaPassingInfo: form.kuotaPassingInfo.trim() || 'Sesuai ketentuan PMB tahun berjalan',
        kontakPmb: form.kontakPmb.trim() || undefined,
        catatanBk: form.catatanBk.trim() || undefined,
      };
      if (editingId) {
        await onUpdateCampus(editingId, payload);
        setFeedback({ type: 'ok', text: `Data ${payload.namaKampus} berhasil diperbarui.` });
      } else {
        await onAddCampus(payload);
        setFeedback({ type: 'ok', text: `${payload.namaKampus} ditambahkan ke direktori.` });
      }
      closeForm();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan data kampus.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmDelete(cmp: CampusInfoItem) {
    setDeletingId(cmp.id);
    try {
      await onDeleteCampus(cmp.id);
      if (detailCampusId === cmp.id) setDetailCampusId(null);
      setConfirmDeleteId(null);
      setFeedback({ type: 'ok', text: `${cmp.namaKampus} dihapus dari direktori.` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menghapus data kampus.',
      });
    } finally {
      setDeletingId(null);
    }
  }

  function handleExportCsv() {
    if (!canManage) return;
    const header = [
      'Kode',
      'Nama Kampus',
      'Singkatan',
      'Jenis Kampus',
      'Jenis PTN',
      'Kota / Negara',
      'Akreditasi',
      'Jalur Masuk',
      'Jenis Beasiswa',
      'Prodi Unggulan',
      'Link Pendaftaran Resmi',
    ];
    const rows = filteredCampuses.map((c) => [
      c.kode,
      c.namaKampus,
      c.singkatan,
      c.jenis,
      c.jenis === 'PTN' ? c.statusPtn || '' : '-',
      c.kotaProvinsi,
      c.akreditasi,
      c.jalurMasuk,
      c.infoBeasiswa,
      c.prodiUnggulan,
      c.websiteUrl || '',
    ]);
    const csvContent = buildConfidentialCsv(header, rows, {
      moduleName: 'Data Kampus & Perguruan Tinggi',
    });
    triggerFileDownload(
      csvContent,
      `data-kampus-kurikulum-${new Date().toISOString().slice(0, 10)}.csv`,
      'text/csv;charset=utf-8;'
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1280px] space-y-5 px-4 py-6 sm:px-6">
      {/* Header */}
      <header className="flex flex-col gap-3 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#7D7970] dark:text-[#A09C92]">
            Kurikulum · {schoolName}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#1F1E1B] dark:text-[#F3F2EE]">Data Kampus</h1>
          <p className="mt-1 text-[13px] text-[#6B675E] dark:text-[#A09C92]">
            Direktori 127 PTN Kemdiktisaintek (PTN Badan Hukum, BLU, Satker), PTS favorit
            Jabodetabek &amp; nasional, PTKIN/UIN, Kedinasan, dan Kampus Luar Negeri.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canManage && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-3 text-[13px] font-medium text-[#3F3D37] dark:text-[#D5D2CA] transition hover:bg-[#F7F6F3] dark:hover:bg-[#2C2B26]"
            >
              <Download className="h-3.5 w-3.5 text-[#6B675E] dark:text-[#A09C92]" />
              <span>Ekspor CSV</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onNavigate('bimbingan-konseling')}
            className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-3 text-[13px] font-medium text-[#3F3D37] dark:text-[#D5D2CA] transition hover:bg-[#F7F6F3] dark:hover:bg-[#2C2B26]"
          >
            <MessageSquare className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
            <span>Konsultasi BK</span>
          </button>

          {canManage && (
            <button
              type="button"
              onClick={showForm ? closeForm : openAddForm}
              className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md bg-teal-700 px-3.5 text-[13px] font-medium text-white transition hover:bg-teal-800"
            >
              {showForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              <span>{showForm ? 'Tutup Form' : 'Tambah Kampus'}</span>
            </button>
          )}
        </div>
      </header>

      {feedback && (
        <div
          className={`flex items-center justify-between gap-3 rounded-md border px-3.5 py-2 text-[13px] ${
            feedback.type === 'ok'
              ? 'border-teal-200 dark:border-teal-800/80 bg-teal-50/70 dark:bg-teal-950/45 text-teal-900 dark:text-teal-200'
              : 'border-rose-200 dark:border-rose-800/80 bg-rose-50/70 dark:bg-rose-950/45 text-rose-900 dark:text-rose-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-current/70 hover:text-current"
            aria-label="Tutup notifikasi"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Form Tambah / Edit Kampus (Admin / Staff) */}
      {canManage && showForm && (
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4 sm:p-5"
        >
          <div className="flex items-center justify-between border-b border-[#EFECE6] dark:border-[#2C2B27] pb-3">
            <h2 className="text-[14px] font-semibold text-[#1F1E1B] dark:text-[#F3F2EE]">
              {editingId ? 'Edit Data Kampus' : 'Tambah Data Kampus Baru'}
            </h2>
            <button
              type="button"
              onClick={closeForm}
              className="text-[#7D7970] dark:text-[#A09C92] hover:text-[#1F1E1B] dark:hover:text-[#F3F2EE]"
              aria-label="Tutup formulir"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {formError && (
            <div className="rounded-md border border-rose-200 dark:border-rose-800/80 bg-rose-50 dark:bg-rose-950/45 px-3 py-2 text-[12.5px] text-rose-800 dark:text-rose-300">
              {formError}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#4A4740] dark:text-[#D5D2CA]">Kode</label>
              <input
                type="text"
                value={form.kode}
                onChange={(e) => setForm((f) => ({ ...f, kode: e.target.value }))}
                placeholder="PTN-10"
                className="h-9 w-full rounded-md border border-[#DCD8CF] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 font-mono text-[13px] text-[#1F1E1B] dark:text-[#F3F2EE] outline-none focus:border-teal-600"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-[12px] font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                Nama Kampus *
              </label>
              <input
                type="text"
                required
                value={form.namaKampus}
                onChange={(e) => setForm((f) => ({ ...f, namaKampus: e.target.value }))}
                placeholder="Contoh: Universitas Indonesia"
                className="h-9 w-full rounded-md border border-[#DCD8CF] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 text-[13px] text-[#1F1E1B] dark:text-[#F3F2EE] outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#4A4740] dark:text-[#D5D2CA]">Singkatan</label>
              <input
                type="text"
                value={form.singkatan}
                onChange={(e) => setForm((f) => ({ ...f, singkatan: e.target.value }))}
                placeholder="UI / BINUS / NUS"
                className="h-9 w-full rounded-md border border-[#DCD8CF] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 text-[13px] text-[#1F1E1B] dark:text-[#F3F2EE] outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                Jenis Kampus *
              </label>
              <select
                value={form.jenis}
                onChange={(e) => {
                  const nextJenis = e.target.value as CampusType;
                  setForm((f) => ({
                    ...f,
                    jenis: nextJenis,
                    statusPtn: nextJenis === 'PTN' ? f.statusPtn || 'PTN Satker' : '',
                  }));
                }}
                className="h-9 w-full rounded-md border border-[#DCD8CF] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 text-[13px] text-[#1F1E1B] dark:text-[#F3F2EE] outline-none focus:border-teal-600"
              >
                {CAMPUS_TYPE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            {form.jenis === 'PTN' && (
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                  Jenis PTN (Pengelolaan)
                </label>
                <select
                  value={form.statusPtn}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, statusPtn: e.target.value as '' | PtnGovernanceType }))
                  }
                  className="h-9 w-full rounded-md border border-[#DCD8CF] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 text-[13px] text-[#1F1E1B] dark:text-[#F3F2EE] outline-none focus:border-teal-600"
                >
                  <option value="">- Pilih Jenis PTN -</option>
                  {PTN_GOVERNANCE_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                Kota / Negara *
              </label>
              <input
                type="text"
                required
                value={form.kotaProvinsi}
                onChange={(e) => setForm((f) => ({ ...f, kotaProvinsi: e.target.value }))}
                placeholder="Depok, Jawa Barat / Singapura"
                className="h-9 w-full rounded-md border border-[#DCD8CF] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 text-[13px] text-[#1F1E1B] dark:text-[#F3F2EE] outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#4A4740] dark:text-[#D5D2CA]">Akreditasi</label>
              <input
                type="text"
                value={form.akreditasi}
                onChange={(e) => setForm((f) => ({ ...f, akreditasi: e.target.value }))}
                placeholder="Unggul / Top Global"
                className="h-9 w-full rounded-md border border-[#DCD8CF] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 text-[13px] text-[#1F1E1B] dark:text-[#F3F2EE] outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                Link Pendaftaran Resmi
              </label>
              <input
                type="url"
                value={form.websiteUrl}
                onChange={(e) => setForm((f) => ({ ...f, websiteUrl: e.target.value }))}
                placeholder="https://penerimaan.ui.ac.id/"
                className="h-9 w-full rounded-md border border-[#DCD8CF] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 text-[13px] text-[#1F1E1B] dark:text-[#F3F2EE] outline-none focus:border-teal-600"
              />
              {form.websiteUrl.trim() && form.websiteUrl.trim() !== 'https://' && (
                <div className="mt-1">
                  <ExternalLinkSecurityIndicator url={form.websiteUrl} compact />
                </div>
              )}
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-[12px] font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                Jalur Masuk *
              </label>
              <input
                type="text"
                required
                value={form.jalurMasuk}
                onChange={(e) => setForm((f) => ({ ...f, jalurMasuk: e.target.value }))}
                placeholder="SNBP, SNBT, SIMAK UI, PPKB"
                className="h-9 w-full rounded-md border border-[#DCD8CF] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 text-[13px] text-[#1F1E1B] dark:text-[#F3F2EE] outline-none focus:border-teal-600"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-[12px] font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                Jenis Beasiswa *
              </label>
              <input
                type="text"
                required
                value={form.infoBeasiswa}
                onChange={(e) => setForm((f) => ({ ...f, infoBeasiswa: e.target.value }))}
                placeholder="KIP-Kuliah, Beasiswa Indonesia Maju (BIM), LPDP"
                className="h-9 w-full rounded-md border border-[#DCD8CF] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 text-[13px] text-[#1F1E1B] dark:text-[#F3F2EE] outline-none focus:border-teal-600"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-[12px] font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                Program Studi Unggulan *
              </label>
              <input
                type="text"
                required
                value={form.prodiUnggulan}
                onChange={(e) => setForm((f) => ({ ...f, prodiUnggulan: e.target.value }))}
                placeholder="Kedokteran, Ilmu Komputer, Teknik Sipil, Manajemen"
                className="h-9 w-full rounded-md border border-[#DCD8CF] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 text-[13px] text-[#1F1E1B] dark:text-[#F3F2EE] outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                Kuota / Persyaratan Singkat
              </label>
              <input
                type="text"
                value={form.kuotaPassingInfo}
                onChange={(e) => setForm((f) => ({ ...f, kuotaPassingInfo: e.target.value }))}
                placeholder="Rekomendasi rapor top 10% / IELTS 6.5"
                className="h-9 w-full rounded-md border border-[#DCD8CF] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 text-[13px] text-[#1F1E1B] dark:text-[#F3F2EE] outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                Kontak PMB / Catatan BK
              </label>
              <input
                type="text"
                value={form.catatanBk}
                onChange={(e) => setForm((f) => ({ ...f, catatanBk: e.target.value }))}
                placeholder="Catatan khusus dari Guru BK"
                className="h-9 w-full rounded-md border border-[#DCD8CF] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 text-[13px] text-[#1F1E1B] dark:text-[#F3F2EE] outline-none focus:border-teal-600"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={closeForm}
              className="h-9 rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-3.5 text-[13px] font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F7F6F3] dark:hover:bg-[#2C2B26]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-9 rounded-md bg-teal-700 px-4 text-[13px] font-medium text-white transition hover:bg-teal-800 disabled:opacity-60"
            >
              {submitting ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Tambahkan Kampus'}
            </button>
          </div>
        </form>
      )}

      {/* Filter Segmented Bar & Search */}
      <section className="space-y-3">
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {CAMPUS_FILTERS.map((filterJenis) => {
              const active = activeJenis === filterJenis;
              const count = jenisCounts.get(filterJenis) ?? 0;
              return (
                <button
                  key={filterJenis}
                  type="button"
                  onClick={() => {
                    setActiveJenis(filterJenis);
                    if (filterJenis !== 'Semua' && filterJenis !== 'PTN') {
                      setStatusPtnFilter('Semua');
                    }
                  }}
                  className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md px-2.5 text-[12.5px] font-medium transition ${
                    active
                      ? 'bg-[#1F1E1B] dark:bg-[#F3F2EE] text-white dark:text-[#181715]'
                      : 'bg-[#F4F3EF] dark:bg-[#252420] text-[#55524B] dark:text-[#D5D2CA] hover:bg-[#EAE8E1] dark:hover:bg-[#2C2B26] hover:text-[#1F1E1B] dark:hover:text-[#F3F2EE]'
                  }`}
                >
                  <span>{filterJenis}</span>
                  <span
                    className={`tabular-nums text-[11.5px] ${
                      active ? 'text-white/75' : 'text-[#8C887E] dark:text-[#A09C92]'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-80 shrink-0">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8C887E] dark:text-[#A09C92]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama kampus, PTN-BH/BLU, kota, beasiswa..."
              className="h-9 w-full rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] pl-9 pr-8 text-[13px] text-[#1F1E1B] dark:text-[#F3F2EE] placeholder:text-[#9A958B] dark:placeholder:text-[#78746C] outline-none focus:border-teal-600"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8C887E] dark:text-[#A09C92] hover:text-[#1F1E1B] dark:hover:text-[#F3F2EE]"
                aria-label="Hapus pencarian"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {showPtnGovernanceFilter && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[11.5px] font-medium text-[#6B675E] dark:text-[#A09C92] whitespace-nowrap">
              Jenis PTN Kemdiktisaintek:
            </span>
            {PTN_GOVERNANCE_FILTERS.map((gov) => {
              const active = statusPtnFilter === gov;
              const count = ptnGovernanceCounts.get(gov) ?? 0;
              return (
                <button
                  key={gov}
                  type="button"
                  onClick={() => setStatusPtnFilter(gov)}
                  className={`inline-flex h-7 items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border px-2.5 text-[12px] font-medium transition ${
                    active
                      ? 'border-teal-700 bg-teal-700 text-white'
                      : 'border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] text-[#55524B] dark:text-[#D5D2CA] hover:bg-[#F7F6F3] dark:hover:bg-[#2C2B26] hover:text-[#1F1E1B] dark:hover:text-[#F3F2EE]'
                  }`}
                >
                  <span>{gov === 'Semua' ? 'Semua PTN' : gov}</span>
                  <span
                    className={`tabular-nums text-[11px] ${
                      active ? 'text-white/80' : 'text-[#8C887E] dark:text-[#A09C92]'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Compact Uniform Table */}
        <div className="overflow-x-auto rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18]">
          <table className="w-full min-w-[1020px] border-collapse text-left text-[12.5px]">
            <thead>
              <tr className="border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F6] dark:bg-[#171714] text-[11.5px] font-semibold text-[#5C5952] dark:text-[#D5D2CA]">
                <th className="whitespace-nowrap px-3 py-2">Kode</th>
                <th className="whitespace-nowrap px-3 py-2">Nama Kampus</th>
                <th className="whitespace-nowrap px-3 py-2">Jenis Kampus</th>
                <th className="whitespace-nowrap px-3 py-2">Jenis PTN</th>
                <th className="whitespace-nowrap px-3 py-2">Kota / Negara</th>
                <th className="whitespace-nowrap px-3 py-2">Jalur Masuk</th>
                <th className="whitespace-nowrap px-3 py-2">Jenis Beasiswa</th>
                <th className="whitespace-nowrap px-3 py-2 text-right">Pendaftaran</th>
                {canManage && <th className="whitespace-nowrap px-3 py-2 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE6] dark:divide-[#2C2B27]">
              {filteredCampuses.length === 0 ? (
                <tr>
                  <td colSpan={canManage ? 9 : 8} className="px-4 py-8 text-center text-[#7D7970] dark:text-[#A09C92]">
                    <div className="flex flex-col items-center gap-2">
                      <GraduationCap className="h-5 w-5 text-[#B4AFA5] dark:text-[#8E8A80]" />
                      <span>Tidak ada data kampus yang sesuai dengan filter atau pencarian.</span>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredCampuses.map((cmp) => (
                  <tr
                    key={cmp.id}
                    onClick={() => setDetailCampusId(cmp.id)}
                    className="h-[40px] cursor-pointer transition-colors hover:bg-[#FAF9F6] dark:hover:bg-[#22211E]"
                  >
                    <td className="whitespace-nowrap px-3 py-1.5 align-middle font-mono text-[11.5px] text-[#6B675E] dark:text-[#A09C92] tabular-nums">
                      {cmp.kode || '-'}
                    </td>
                    <td className="max-w-[230px] px-3 py-1.5 align-middle">
                      <p
                        className="truncate font-medium text-[#1F1E1B] dark:text-[#F3F2EE]"
                        title={`${cmp.namaKampus} (${cmp.singkatan})`}
                      >
                        {cmp.namaKampus}{' '}
                        <span className="font-normal text-[#7D7970] dark:text-[#A09C92]">({cmp.singkatan})</span>
                      </p>
                    </td>
                    <td
                      className={`whitespace-nowrap px-3 py-1.5 align-middle text-[12px] font-semibold ${getJenisAccentClass(
                        cmp.jenis
                      )}`}
                    >
                      {cmp.jenis}
                    </td>
                    <td
                      className={`whitespace-nowrap px-3 py-1.5 align-middle text-[12px] font-medium ${
                        cmp.jenis === 'PTN'
                          ? getPtnGovernanceAccentClass(cmp.statusPtn)
                          : 'text-[#9A958B] dark:text-[#A09C92]'
                      }`}
                    >
                      {cmp.jenis === 'PTN' ? cmp.statusPtn || '-' : '-'}
                    </td>
                    <td className="max-w-[155px] px-3 py-1.5 align-middle">
                      <p className="truncate text-[#3F3D37] dark:text-[#D5D2CA]" title={cmp.kotaProvinsi}>
                        {cmp.kotaProvinsi}
                      </p>
                    </td>
                    <td className="max-w-[205px] px-3 py-1.5 align-middle">
                      <p className="truncate text-[#4A4740] dark:text-[#D5D2CA]" title={cmp.jalurMasuk}>
                        {cmp.jalurMasuk}
                      </p>
                    </td>
                    <td className="max-w-[215px] px-3 py-1.5 align-middle">
                      <p className="truncate text-[#4A4740] dark:text-[#D5D2CA]" title={cmp.infoBeasiswa}>
                        {cmp.infoBeasiswa}
                      </p>
                    </td>
                    <td
                      className="whitespace-nowrap px-3 py-1.5 align-middle text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {(() => {
                        const safeHref = getSafeExternalUrl(cmp.websiteUrl);
                        if (safeHref) {
                          return (
                            <a
                              href={safeHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={`Buka portal pendaftaran resmi ${cmp.namaKampus}`}
                              className="inline-flex h-7 items-center gap-1 whitespace-nowrap shrink-0 rounded-md border border-teal-200 dark:border-teal-800/80 bg-teal-50/70 dark:bg-teal-950/45 px-2.5 text-[12px] font-medium text-teal-800 dark:text-teal-300 transition hover:bg-teal-100 dark:hover:bg-teal-950/75"
                            >
                              <span>Daftar PMB</span>
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          );
                        }
                        if (cmp.websiteUrl) {
                          return <ExternalLinkSecurityIndicator url={cmp.websiteUrl} compact />;
                        }
                        return <span className="text-[12px] text-[#9A958B] dark:text-[#A09C92]">-</span>;
                      })()}
                    </td>
                    {canManage && (
                      <td
                        className="whitespace-nowrap px-3 py-1.5 align-middle text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEditForm(cmp)}
                            title={`Edit ${cmp.namaKampus}`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] text-[#5C5952] dark:text-[#D5D2CA] hover:bg-[#F7F6F3] dark:hover:bg-[#2C2B26] hover:text-[#1F1E1B] dark:hover:text-[#F3F2EE]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>

                          {confirmDeleteId === cmp.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={deletingId === cmp.id}
                                onClick={() => handleConfirmDelete(cmp)}
                                title="Konfirmasi hapus"
                                className="inline-flex h-7 items-center gap-1 rounded-md bg-rose-700 px-2 text-[11px] font-medium text-white hover:bg-rose-800 disabled:opacity-50"
                              >
                                <Check className="h-3 w-3" />
                                <span>Hapus</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                title="Batal hapus"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] text-[#5C5952] dark:text-[#D5D2CA] hover:bg-[#F7F6F3] dark:hover:bg-[#2C2B26]"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(cmp.id)}
                              title={`Hapus ${cmp.namaKampus}`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] text-[#5C5952] dark:text-[#D5D2CA] hover:border-rose-200 hover:bg-rose-50 dark:hover:bg-rose-950/65 hover:text-rose-700 dark:hover:text-rose-300"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <p className="text-[12px] text-[#7D7970] dark:text-[#A09C92]">
          Menampilkan{' '}
          <span className="font-semibold text-[#1F1E1B] dark:text-[#F3F2EE] tabular-nums">
            {filteredCampuses.length}
          </span>{' '}
          dari <span className="tabular-nums">{campuses.length}</span> kampus. Klik baris untuk
          melihat rincian prodi unggulan, passing info, dan catatan BK.
        </p>
      </section>

      {/* Detail Kampus Modal */}
      {detailCampus && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setDetailCampusId(null)}
        >
          <div
            className="w-full max-w-lg rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-5 shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#EFECE6] dark:border-[#2C2B27] pb-3">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-[12px]">
                  <span className="font-mono text-[#6B675E] dark:text-[#A09C92] tabular-nums">
                    {detailCampus.kode}
                  </span>
                  <span className="text-[#C7C2B8]">·</span>
                  <span className={`font-semibold ${getJenisAccentClass(detailCampus.jenis)}`}>
                    {detailCampus.jenis}
                  </span>
                  {detailCampus.jenis === 'PTN' && detailCampus.statusPtn && (
                    <>
                      <span className="text-[#C7C2B8]">·</span>
                      <span
                        className={`font-semibold ${getPtnGovernanceAccentClass(
                          detailCampus.statusPtn
                        )}`}
                      >
                        {detailCampus.statusPtn}
                      </span>
                    </>
                  )}
                  <span className="text-[#C7C2B8]">·</span>
                  <span className="text-[#5C5952] dark:text-[#D5D2CA]">{detailCampus.kotaProvinsi}</span>
                </div>
                <h2 className="mt-1 text-[17px] font-bold text-[#1F1E1B] dark:text-[#F3F2EE]">
                  {detailCampus.namaKampus} ({detailCampus.singkatan})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDetailCampusId(null)}
                className="rounded-md p-1 text-[#7D7970] dark:text-[#A09C92] hover:bg-[#F7F6F3] dark:hover:bg-[#2C2B26] hover:text-[#1F1E1B] dark:hover:text-[#F3F2EE]"
                aria-label="Tutup detail kampus"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <dl className="mt-3.5 space-y-2.5 text-[13px]">
              {detailCampus.jenis === 'PTN' && detailCampus.statusPtn && (
                <div className="grid grid-cols-3 gap-2">
                  <dt className="font-medium text-[#6B675E] dark:text-[#A09C92]">Jenis PTN</dt>
                  <dd
                    className={`col-span-2 font-medium ${getPtnGovernanceAccentClass(
                      detailCampus.statusPtn
                    )}`}
                  >
                    {detailCampus.statusPtn}
                  </dd>
                </div>
              )}
              <div className="grid grid-cols-3 gap-2">
                <dt className="font-medium text-[#6B675E] dark:text-[#A09C92]">Akreditasi</dt>
                <dd className="col-span-2 text-[#1F1E1B] dark:text-[#F3F2EE]">{detailCampus.akreditasi}</dd>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <dt className="font-medium text-[#6B675E] dark:text-[#A09C92]">Jalur Masuk</dt>
                <dd className="col-span-2 text-[#1F1E1B] dark:text-[#F3F2EE]">{detailCampus.jalurMasuk}</dd>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <dt className="font-medium text-[#6B675E] dark:text-[#A09C92]">Jenis Beasiswa</dt>
                <dd className="col-span-2 text-[#1F1E1B] dark:text-[#F3F2EE]">{detailCampus.infoBeasiswa}</dd>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <dt className="font-medium text-[#6B675E] dark:text-[#A09C92]">Prodi Unggulan</dt>
                <dd className="col-span-2 text-[#1F1E1B] dark:text-[#F3F2EE]">{detailCampus.prodiUnggulan}</dd>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <dt className="font-medium text-[#6B675E] dark:text-[#A09C92]">Info Kuota &amp; Syarat</dt>
                <dd className="col-span-2 text-[#1F1E1B] dark:text-[#F3F2EE]">{detailCampus.kuotaPassingInfo}</dd>
              </div>
              {detailCampus.kontakPmb && (
                <div className="grid grid-cols-3 gap-2">
                  <dt className="font-medium text-[#6B675E] dark:text-[#A09C92]">Kontak PMB</dt>
                  <dd className="col-span-2 text-[#1F1E1B] dark:text-[#F3F2EE]">{detailCampus.kontakPmb}</dd>
                </div>
              )}
              {detailCampus.catatanBk && (
                <div className="grid grid-cols-3 gap-2">
                  <dt className="font-medium text-[#6B675E] dark:text-[#A09C92]">Catatan BK</dt>
                  <dd className="col-span-2 text-[#4A4740] dark:text-[#D5D2CA]">{detailCampus.catatanBk}</dd>
                </div>
              )}
            </dl>

            <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-[#EFECE6] dark:border-[#2C2B27] pt-3.5">
              <button
                type="button"
                onClick={() => {
                  setDetailCampusId(null);
                  onNavigate('bimbingan-konseling');
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-3 text-[13px] font-medium text-[#3F3D37] dark:text-[#D5D2CA] hover:bg-[#F7F6F3] dark:hover:bg-[#2C2B26]"
              >
                <MessageSquare className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
                <span>Konsultasi BK</span>
              </button>

              {(() => {
                const safeDetailHref = getSafeExternalUrl(detailCampus.websiteUrl);
                if (!safeDetailHref) {
                  return detailCampus.websiteUrl ? (
                    <ExternalLinkSecurityIndicator url={detailCampus.websiteUrl} />
                  ) : null;
                }
                return (
                  <div className="flex flex-wrap items-center gap-2">
                    <ExternalLinkSecurityIndicator url={detailCampus.websiteUrl} compact />
                    <a
                      href={safeDetailHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-9 items-center gap-1.5 rounded-md bg-teal-700 px-3.5 text-[13px] font-medium text-white hover:bg-teal-800"
                    >
                      <span>Buka Link Pendaftaran</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      <PrintConfidentialityFooter schoolName={schoolName} moduleLabel="Direktori Data Kampus" />
    </div>
  );
}
