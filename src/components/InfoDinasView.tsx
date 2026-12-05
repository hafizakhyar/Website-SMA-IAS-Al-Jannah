import { type FormEvent, type ReactNode, useMemo, useState } from 'react';
import {
  CalendarRange,
  Check,
  Download,
  ExternalLink,
  FileText,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { ConfirmDialog } from './ConfirmDialog';
import { ExternalLinkSecurityIndicator } from './SecurityIndicators';
import { analyzeExternalLink, getSafeExternalUrl } from '../utils/security';
import type {
  DinasDocCategory,
  DinasDocumentItem,
  PageId,
} from '../types/portal';

interface InfoDinasViewProps {
  schoolName?: string;
  documents: DinasDocumentItem[];
  canManage: boolean;
  onAddDocument: (payload: Omit<DinasDocumentItem, 'id' | 'createdAt'>) => Promise<void>;
  onUpdateDocument: (id: string, patch: Partial<DinasDocumentItem>) => Promise<void>;
  onDeleteDocument: (id: string) => Promise<void>;
  onNavigate: (page: PageId) => void;
}

interface OfficialPortalCard {
  id: string;
  nama: string;
  website: string;
  keterangan: string;
  logo: ReactNode;
}

const DOC_CATEGORIES: ('Semua' | DinasDocCategory)[] = [
  'Semua',
  'Kurikulum SMA',
  'Regulasi & Permen',
  'ANBK & Asesmen',
  'Buku & Panduan',
  'Dinas Pendidikan',
];

const DOC_CATEGORY_OPTIONS: DinasDocCategory[] = [
  'Kurikulum SMA',
  'Regulasi & Permen',
  'ANBK & Asesmen',
  'Buku & Panduan',
  'Dinas Pendidikan',
];

const OFFICIAL_PORTALS: OfficialPortalCard[] = [
  {
    id: 'kemendikdasmen',
    nama: 'Kemendikdasmen RI',
    website: 'https://kemendikdasmen.go.id/',
    keterangan:
      'Laman utama Kementerian Pendidikan Dasar dan Menengah RI untuk kebijakan nasional, siaran pers, dan layanan pendidikan.',
    logo: (
      <svg viewBox="0 0 44 44" className="h-11 w-11 shrink-0" aria-hidden="true">
        <rect width="44" height="44" rx="10" fill="#173A5E" />
        <path
          d="M22 8C16.5 11.2 13 15.8 13 21.3C13 27.2 16.9 32.1 22 35.5C27.1 32.1 31 27.2 31 21.3C31 15.8 27.5 11.2 22 8Z"
          fill="#265A8F"
          stroke="#F3C64F"
          strokeWidth="1.6"
        />
        <path
          d="M22 13.5C20 16 19 18.2 19 20.5C19 22.8 20.4 24.4 22 25.5C23.6 24.4 25 22.8 25 20.5C25 18.2 24 16 22 13.5Z"
          fill="#F3C64F"
        />
        <path
          d="M15.5 26.5C17.6 28.2 19.7 29 22 29C24.3 29 26.4 28.2 28.5 26.5"
          stroke="#FFFFFF"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  {
    id: 'anbk',
    nama: 'ANBK Kemendikdasmen',
    website: 'https://anbk.kemdikbud.go.id/',
    keterangan:
      'Portal resmi Asesmen Nasional Berbasis Komputer untuk jadwal pelaksanaan AKM, Survei Karakter, sinkronisasi, dan Sulingjar.',
    logo: (
      <svg viewBox="0 0 44 44" className="h-11 w-11 shrink-0" aria-hidden="true">
        <rect width="44" height="44" rx="10" fill="#0F5C54" />
        <rect
          x="10"
          y="11.5"
          width="24"
          height="16.5"
          rx="2.5"
          fill="#16796E"
          stroke="#A7F3D0"
          strokeWidth="1.6"
        />
        <path
          d="M15 23V19.5M20 23V16.5M25 23V18M29 23V15"
          stroke="#FFFFFF"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <path
          d="M17 32H27M22 28V32"
          stroke="#A7F3D0"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  {
    id: 'kurikulum',
    nama: 'Kurikulum Kemendikdasmen',
    website: 'https://kurikulum.kemendikdasmen.go.id/',
    keterangan:
      'Sistem Informasi Kurikulum Nasional berisi Capaian Pembelajaran (CP), struktur mata pelajaran SMA, dan panduan asesmen resmi.',
    logo: (
      <svg viewBox="0 0 44 44" className="h-11 w-11 shrink-0" aria-hidden="true">
        <rect width="44" height="44" rx="10" fill="#1E4B85" />
        <path
          d="M11.5 14.5C11.5 13.4 12.4 12.5 13.5 12.5H20.5V30.5H13.5C12.4 30.5 11.5 29.6 11.5 28.5V14.5Z"
          fill="#2B67B2"
          stroke="#DBEAFE"
          strokeWidth="1.5"
        />
        <path
          d="M32.5 14.5C32.5 13.4 31.6 12.5 30.5 12.5H23.5V30.5H30.5C31.6 30.5 32.5 29.6 32.5 28.5V14.5Z"
          fill="#2B67B2"
          stroke="#DBEAFE"
          strokeWidth="1.5"
        />
        <path
          d="M22 13V31M14.5 17.5H18M14.5 21.5H18M26 17.5H29.5M26 21.5H29.5"
          stroke="#FDE68A"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  {
    id: 'rumah-pendidikan',
    nama: 'Rumah Pendidikan',
    website: 'https://rumah.pendidikan.go.id/',
    keterangan:
      'Super-aplikasi layanan terpadu Kemendikdasmen yang menghimpun Ruang GTK, Ruang Murid, dan sumber belajar digital sekolah.',
    logo: (
      <svg viewBox="0 0 44 44" className="h-11 w-11 shrink-0" aria-hidden="true">
        <rect width="44" height="44" rx="10" fill="#3B3A7A" />
        <path
          d="M11 21L22 11.5L33 21V31.5C33 32.3 32.3 33 31.5 33H12.5C11.7 33 11 32.3 11 31.5V21Z"
          fill="#4E4CA0"
          stroke="#E0E7FF"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <rect x="18.5" y="23.5" width="7" height="9.5" rx="1.2" fill="#FCD34D" />
        <circle cx="22" cy="18.2" r="2.1" fill="#E0E7FF" />
      </svg>
    ),
  },
  {
    id: 'disdik-depok',
    nama: 'Dinas Pendidikan Kota Depok',
    website: 'https://disdik.depok.go.id/',
    keterangan:
      'Portal resmi Dinas Pendidikan Kota Depok untuk pengumuman daerah, surat edaran satuan pendidikan, dan layanan SPMB Depok.',
    logo: (
      <svg viewBox="0 0 44 44" className="h-11 w-11 shrink-0" aria-hidden="true">
        <rect width="44" height="44" rx="10" fill="#8A4B08" />
        <path
          d="M13 13H31V22.5C31 28.4 26.8 32.4 22 34C17.2 32.4 13 28.4 13 22.5V13Z"
          fill="#B4620D"
          stroke="#FDE68A"
          strokeWidth="1.6"
        />
        <path
          d="M18 23.5L22 17.5L26 23.5H18Z"
          fill="#FDE68A"
        />
        <path d="M17.5 27H26.5" stroke="#FFFFFF" strokeWidth="1.7" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    id: 'buku-sibi',
    nama: 'Buku Sekolah (SIBI)',
    website: 'https://buku.kemendikdasmen.go.id/',
    keterangan:
      'Sistem Informasi Perbukuan Indonesia untuk mengunduh PDF buku teks pelajaran dan buku panduan guru SMA Kurikulum Nasional.',
    logo: (
      <svg viewBox="0 0 44 44" className="h-11 w-11 shrink-0" aria-hidden="true">
        <rect width="44" height="44" rx="10" fill="#7D2E28" />
        <rect
          x="13"
          y="11"
          width="18"
          height="22"
          rx="2.2"
          fill="#A13D35"
          stroke="#FECACA"
          strokeWidth="1.5"
        />
        <path
          d="M17 17H27M17 21.5H27M17 26H23"
          stroke="#FFFFFF"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <circle cx="28" cy="27.5" r="3" fill="#FDE68A" />
      </svg>
    ),
  },
];

function formatWebsiteHost(url: string): string {
  return url.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
}

function resolveSafeDocHref(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  return getSafeExternalUrl(trimmed);
}

function formatTanggal(isoDate: string): string {
  if (!isoDate) return '-';
  const dt = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return isoDate;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(dt);
}

function getCategoryAccentClass(kategori: DinasDocCategory): string {
  switch (kategori) {
    case 'Kurikulum SMA':
      return 'text-sky-800 dark:text-sky-300';
    case 'Regulasi & Permen':
      return 'text-indigo-800 dark:text-indigo-300';
    case 'ANBK & Asesmen':
      return 'text-teal-800 dark:text-teal-300';
    case 'Buku & Panduan':
      return 'text-rose-800 dark:text-rose-300';
    case 'Dinas Pendidikan':
      return 'text-amber-800 dark:text-amber-300';
  }
}

interface DocFormState {
  kode: string;
  judul: string;
  kategori: DinasDocCategory;
  penerbit: string;
  jenjang: string;
  tahunAtauPembaruan: string;
  tanggalUpdate: string;
  urlPdf: string;
  keterangan: string;
}

const EMPTY_FORM: DocFormState = {
  kode: '',
  judul: '',
  kategori: 'Kurikulum SMA',
  penerbit: 'BSKAP Kemendikdasmen',
  jenjang: 'SMA / MA',
  tahunAtauPembaruan: 'Revisi 2025',
  tanggalUpdate: new Date().toISOString().slice(0, 10),
  urlPdf: 'https://',
  keterangan: '',
};

export function InfoDinasView({
  schoolName,
  documents,
  canManage,
  onAddDocument,
  onUpdateDocument,
  onDeleteDocument,
  onNavigate,
}: InfoDinasViewProps) {
  const [activeCategory, setActiveCategory] = useState<'Semua' | DinasDocCategory>('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<DocFormState>(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [confirmDeleteDoc, setConfirmDeleteDoc] = useState<DinasDocumentItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filteredDocuments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return documents.filter((doc) => {
      if (activeCategory !== 'Semua' && doc.kategori !== activeCategory) return false;
      if (!q) return true;
      return (
        doc.judul.toLowerCase().includes(q) ||
        doc.kode.toLowerCase().includes(q) ||
        doc.penerbit.toLowerCase().includes(q) ||
        doc.jenjang.toLowerCase().includes(q) ||
        doc.kategori.toLowerCase().includes(q) ||
        (doc.keterangan || '').toLowerCase().includes(q)
      );
    });
  }, [documents, activeCategory, searchQuery]);

  const categoryCounts = useMemo(() => {
    const counts = new Map<'Semua' | DinasDocCategory, number>();
    counts.set('Semua', documents.length);
    for (const cat of DOC_CATEGORY_OPTIONS) {
      counts.set(cat, 0);
    }
    for (const doc of documents) {
      counts.set(doc.kategori, (counts.get(doc.kategori) || 0) + 1);
    }
    return counts;
  }, [documents]);

  function openAddForm() {
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      tanggalUpdate: new Date().toISOString().slice(0, 10),
    });
    setFormError(null);
    setShowForm(true);
  }

  function openEditForm(doc: DinasDocumentItem) {
    setEditingId(doc.id);
    setForm({
      kode: doc.kode,
      judul: doc.judul,
      kategori: doc.kategori,
      penerbit: doc.penerbit,
      jenjang: doc.jenjang,
      tahunAtauPembaruan: doc.tahunAtauPembaruan,
      tanggalUpdate: doc.tanggalUpdate || new Date().toISOString().slice(0, 10),
      urlPdf: doc.urlPdf,
      keterangan: doc.keterangan || '',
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
    setFormError(null);

    if (!form.judul.trim()) {
      setFormError('Judul dokumen wajib diisi.');
      return;
    }
    const safeUrl = resolveSafeDocHref(form.urlPdf);
    if (!safeUrl || form.urlPdf.trim() === 'https://') {
      setFormError('Tautan PDF/halaman resmi harus diawali https:// atau /.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        kode: form.kode.trim(),
        judul: form.judul.trim(),
        kategori: form.kategori,
        penerbit: form.penerbit.trim() || 'Kemendikdasmen RI',
        jenjang: form.jenjang.trim() || 'SMA / MA',
        tahunAtauPembaruan: form.tahunAtauPembaruan.trim() || 'Terbaru',
        tanggalUpdate: form.tanggalUpdate || new Date().toISOString().slice(0, 10),
        urlPdf: safeUrl,
        keterangan: form.keterangan.trim(),
      };

      if (editingId) {
        await onUpdateDocument(editingId, payload);
        setFeedback('Dokumen resmi berhasil diperbarui.');
      } else {
        await onAddDocument(payload);
        setFeedback('Dokumen resmi baru berhasil ditambahkan ke tabel unduhan.');
      }
      closeForm();
      window.setTimeout(() => setFeedback(null), 4000);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan dokumen.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmDelete() {
    if (!confirmDeleteDoc) return;
    setDeleting(true);
    try {
      await onDeleteDocument(confirmDeleteDoc.id);
      setFeedback(`Dokumen "${confirmDeleteDoc.judul}" dihapus dari daftar.`);
      setConfirmDeleteDoc(null);
      window.setTimeout(() => setFeedback(null), 3500);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header Halaman */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-[26px] font-semibold tracking-tight text-[#1F1E1B] dark:text-[#F3F2EE]">
            Info Dinas Pendidikan
          </h1>
          <p className="mt-1 text-[13.5px] text-[#6B675E] dark:text-[#A09C92]">
            Portal resmi pendidikan nasional dan daerah serta daftar unduhan dokumen PDF SMA,
            Kurikulum, dan ANBK
            {schoolName ? ` untuk ${schoolName}` : ''}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canManage && (
            <button
              type="button"
              onClick={() => onNavigate('kalender-diknas')}
              className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-3 text-[13px] font-medium text-[#2F2E2A] dark:text-[#F3F2EE] transition hover:bg-[#F7F6F3] dark:hover:bg-[#2C2B26]"
            >
              <CalendarRange className="h-4 w-4 text-[#6B675E] dark:text-[#A09C92]" />
              Kalender Nasional
            </button>
          )}
          {canManage && (
            <button
              type="button"
              onClick={openAddForm}
              className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md bg-teal-700 px-3.5 text-[13px] font-medium text-white transition hover:bg-teal-800"
            >
              <Plus className="h-4 w-4" />
              Tambah Dokumen
            </button>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div className="flex items-center justify-between rounded-lg border border-teal-200 dark:border-teal-800/80 bg-teal-50/70 dark:bg-teal-950/45 px-4 py-2.5 text-[13px] text-teal-900 dark:text-teal-200">
          <div className="flex items-center gap-2">
            <Check className="h-4 w-4 shrink-0 text-teal-700 dark:text-teal-400" />
            <span>{feedback}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-teal-700 dark:text-teal-400 hover:text-teal-900 dark:hover:text-teal-200"
            aria-label="Tutup pemberitahuan"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Bagian 1: Tautan Portal Resmi (Hanya Logo, Nama, Website, dan Keterangan Singkat) */}
      <section aria-labelledby="heading-portal-resmi" className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 id="heading-portal-resmi" className="text-[15px] font-semibold text-[#1F1E1B] dark:text-[#F3F2EE]">
            Portal Resmi Pendidikan
          </h2>
          <span className="text-[12px] text-[#7D7970] dark:text-[#A09C92] tabular-nums">
            {OFFICIAL_PORTALS.length} portal utama
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {OFFICIAL_PORTALS.map((portal) => (
            <div
              key={portal.id}
              className="flex items-start gap-3.5 rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4 transition hover:border-[#CFCAC0] dark:hover:border-[#4A4740]"
            >
              {portal.logo}
              <div className="min-w-0 flex-1">
                <h3 className="text-[14.5px] font-semibold leading-snug text-[#1F1E1B] dark:text-[#F3F2EE]">
                  {portal.nama}
                </h3>
                <a
                  href={getSafeExternalUrl(portal.website)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-0.5 inline-flex max-w-full items-center gap-1 text-[12.5px] font-medium text-teal-700 dark:text-teal-400 hover:text-teal-900 dark:hover:text-teal-200 hover:underline"
                >
                  <span className="truncate">{formatWebsiteHost(portal.website)}</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                </a>
                <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#6B675E] dark:text-[#A09C92]">
                  {portal.keterangan}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Form Tambah / Sunting Dokumen (Guru & Admin) */}
      {canManage && showForm && (
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-lg border border-[#D8D4CC] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] p-5"
        >
          <div className="flex items-center justify-between border-b border-[#EFECE6] dark:border-[#2C2B27] pb-3">
            <div>
              <h3 className="text-[15px] font-semibold text-[#1F1E1B] dark:text-[#F3F2EE]">
                {editingId ? 'Perbarui Dokumen Unduhan Resmi' : 'Tambah Dokumen Unduhan Resmi'}
              </h3>
              <p className="text-[12.5px] text-[#6B675E] dark:text-[#A09C92]">
                Lampirkan tautan resmi PDF SMA, regulasi kurikulum, panduan ANBK, atau edaran dinas.
              </p>
            </div>
            <button
              type="button"
              onClick={closeForm}
              className="rounded-md p-1.5 text-[#7D7970] dark:text-[#A09C92] hover:bg-[#F4F3EF] dark:hover:bg-[#2C2B26] hover:text-[#1F1E1B] dark:hover:text-[#F3F2EE]"
              aria-label="Tutup formulir"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {formError && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-[12.5px] text-red-700">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[12px] font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                Judul Dokumen Resmi / PDF *
              </label>
              <input
                type="text"
                required
                value={form.judul}
                onChange={(e) => setForm((f) => ({ ...f, judul: e.target.value }))}
                placeholder="Contoh: Panduan Kurikulum SMA Revisi 2025"
                className="h-9 w-full rounded-md border border-[#DCD8CF] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 text-[13px] text-[#1F1E1B] dark:text-[#F3F2EE] outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                Nomor / Kode Dokumen
              </label>
              <input
                type="text"
                value={form.kode}
                onChange={(e) => setForm((f) => ({ ...f, kode: e.target.value }))}
                placeholder="PERM-13/2025"
                className="h-9 w-full rounded-md border border-[#DCD8CF] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 text-[13px] text-[#1F1E1B] dark:text-[#F3F2EE] outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#4A4740] dark:text-[#D5D2CA]">Kategori *</label>
              <select
                value={form.kategori}
                onChange={(e) =>
                  setForm((f) => ({ ...f, kategori: e.target.value as DinasDocCategory }))
                }
                className="h-9 w-full rounded-md border border-[#DCD8CF] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 text-[13px] text-[#1F1E1B] dark:text-[#F3F2EE] outline-none focus:border-teal-600"
              >
                {DOC_CATEGORY_OPTIONS.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#4A4740] dark:text-[#D5D2CA]">Penerbit</label>
              <input
                type="text"
                value={form.penerbit}
                onChange={(e) => setForm((f) => ({ ...f, penerbit: e.target.value }))}
                placeholder="BSKAP Kemendikdasmen"
                className="h-9 w-full rounded-md border border-[#DCD8CF] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 text-[13px] text-[#1F1E1B] dark:text-[#F3F2EE] outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                Jenjang / Sasaran
              </label>
              <input
                type="text"
                value={form.jenjang}
                onChange={(e) => setForm((f) => ({ ...f, jenjang: e.target.value }))}
                placeholder="SMA / MA"
                className="h-9 w-full rounded-md border border-[#DCD8CF] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 text-[13px] text-[#1F1E1B] dark:text-[#F3F2EE] outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                Edisi / Tahun Pembaruan
              </label>
              <input
                type="text"
                value={form.tahunAtauPembaruan}
                onChange={(e) => setForm((f) => ({ ...f, tahunAtauPembaruan: e.target.value }))}
                placeholder="Revisi 2025 / TA 2026/2027"
                className="h-9 w-full rounded-md border border-[#DCD8CF] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 text-[13px] text-[#1F1E1B] dark:text-[#F3F2EE] outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                Tanggal Update
              </label>
              <input
                type="date"
                value={form.tanggalUpdate}
                onChange={(e) => setForm((f) => ({ ...f, tanggalUpdate: e.target.value }))}
                className="h-9 w-full rounded-md border border-[#DCD8CF] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 text-[13px] text-[#1F1E1B] dark:text-[#F3F2EE] outline-none focus:border-teal-600"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-[12px] font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                Tautan Unduhan PDF / Laman Resmi *
              </label>
              <input
                type="url"
                required
                value={form.urlPdf}
                onChange={(e) => setForm((f) => ({ ...f, urlPdf: e.target.value }))}
                placeholder="https://kurikulum.kemendikdasmen.go.id/..."
                className="h-9 w-full rounded-md border border-[#DCD8CF] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 text-[13px] text-[#1F1E1B] dark:text-[#F3F2EE] outline-none focus:border-teal-600"
              />
              {form.urlPdf.trim() && form.urlPdf.trim() !== 'https://' && !form.urlPdf.trim().startsWith('/') && (
                <div className="mt-1.5">
                  <ExternalLinkSecurityIndicator url={form.urlPdf} />
                </div>
              )}
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-[12px] font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                Keterangan Singkat
              </label>
              <input
                type="text"
                value={form.keterangan}
                onChange={(e) => setForm((f) => ({ ...f, keterangan: e.target.value }))}
                placeholder="Ringkasan isi atau peruntukan dokumen PDF..."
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
              {submitting ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Tambahkan Dokumen'}
            </button>
          </div>
        </form>
      )}

      {/* Bagian 2: Tabel Unduhan Resmi (PDF SMA, Kurikulum, ANBK & Terkait) */}
      <section aria-labelledby="heading-unduhan-resmi" className="space-y-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 id="heading-unduhan-resmi" className="text-[15px] font-semibold text-[#1F1E1B] dark:text-[#F3F2EE]">
              Tabel Unduhan Dokumen Resmi (PDF SMA &amp; Kurikulum)
            </h2>
            <p className="mt-0.5 text-[12.5px] text-[#6B675E] dark:text-[#A09C92]">
              Kumpulan dokumen resmi terkait Kurikulum SMA, Capaian Pembelajaran, regulasi
              Kemendikdasmen, ANBK, buku teks SIBI, dan edaran Dinas Pendidikan.
            </p>
          </div>

          <div className="relative w-full lg:w-72 shrink-0">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8C887E] dark:text-[#A09C92]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari dokumen PDF, kurikulum, ANBK..."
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

        {/* Filter Segmented Bar */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-2.5">
          {DOC_CATEGORIES.map((cat) => {
            const active = activeCategory === cat;
            const count = categoryCounts.get(cat) ?? 0;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md px-2.5 text-[12.5px] font-medium transition ${
                  active
                    ? 'bg-[#1F1E1B] dark:bg-[#F3F2EE] text-white dark:text-[#181715]'
                    : 'bg-[#F4F3EF] dark:bg-[#252420] text-[#55524B] dark:text-[#D5D2CA] hover:bg-[#EAE8E1] dark:hover:bg-[#2C2B26] hover:text-[#1F1E1B] dark:hover:text-[#F3F2EE]'
                }`}
              >
                <span>{cat}</span>
                <span
                  className={`tabular-nums text-[11.5px] ${
                    active ? 'text-white/75 dark:text-[#181715]/75' : 'text-[#8C887E] dark:text-[#A09C92]'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Tabel Unduhan */}
        <div className="overflow-x-auto rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18]">
          <table className="w-full min-w-[780px] border-collapse text-left text-[12.5px]">
            <thead>
              <tr className="border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F6] dark:bg-[#171714] text-[11.5px] font-semibold text-[#5C5952] dark:text-[#D5D2CA]">
                <th className="whitespace-nowrap px-3 py-2">Kode</th>
                <th className="whitespace-nowrap px-3 py-2">Dokumen Resmi</th>
                <th className="whitespace-nowrap px-3 py-2">Kategori</th>
                <th className="whitespace-nowrap px-3 py-2">Jenjang</th>
                <th className="whitespace-nowrap px-3 py-2">Penerbit</th>
                <th className="whitespace-nowrap px-3 py-2">Pembaruan</th>
                <th className="whitespace-nowrap px-3 py-2 text-right">Unduh</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE6] dark:divide-[#2C2B27]">
              {filteredDocuments.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-[#7D7970] dark:text-[#A09C92]">
                    <div className="flex flex-col items-center gap-2">
                      <FileText className="h-5 w-5 text-[#B4AFA5] dark:text-[#8E8A80]" />
                      <span>Tidak ada dokumen resmi yang sesuai dengan filter atau pencarian.</span>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredDocuments.map((doc) => (
                  <tr
                    key={doc.id}
                    className="h-[40px] transition-colors hover:bg-[#FAF9F6] dark:hover:bg-[#22211E]"
                  >
                    <td className="whitespace-nowrap px-3 py-1.5 align-middle font-mono text-[11.5px] text-[#6B675E] dark:text-[#A09C92] tabular-nums">
                      {doc.kode || '-'}
                    </td>
                    <td className="max-w-[340px] px-3 py-1.5 align-middle">
                      <p
                        className="truncate font-medium text-[#1F1E1B] dark:text-[#F3F2EE]"
                        title={doc.keterangan ? `${doc.judul} — ${doc.keterangan}` : doc.judul}
                      >
                        {doc.judul}
                      </p>
                    </td>
                    <td
                      className={`whitespace-nowrap px-3 py-1.5 align-middle text-[12px] font-medium ${getCategoryAccentClass(
                        doc.kategori
                      )}`}
                    >
                      {doc.kategori}
                    </td>
                    <td className="whitespace-nowrap px-3 py-1.5 align-middle text-[#3F3D37] dark:text-[#D5D2CA]">
                      {doc.jenjang}
                    </td>
                    <td className="max-w-[175px] px-3 py-1.5 align-middle">
                      <p className="truncate text-[#4A4740] dark:text-[#D5D2CA]" title={doc.penerbit}>
                        {doc.penerbit}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-3 py-1.5 align-middle text-[12px] text-[#5C5952] dark:text-[#D5D2CA] tabular-nums">
                      <span>{doc.tahunAtauPembaruan}</span>
                      <span className="mx-1 text-[#B4AFA5] dark:text-[#8E8A80]">·</span>
                      <span>{formatTanggal(doc.tanggalUpdate)}</span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-1.5 align-middle text-right">
                      <div className="inline-flex items-center justify-end gap-1">
                        {(() => {
                          const safeHref = resolveSafeDocHref(doc.urlPdf);
                          const isExternal = Boolean(safeHref && /^https?:\/\//i.test(safeHref));
                          const linkInfo = isExternal ? analyzeExternalLink(safeHref) : null;
                          return (
                            <>
                              {linkInfo && linkInfo.level !== 'verified' && (
                                <ExternalLinkSecurityIndicator url={safeHref} compact />
                              )}
                              {safeHref ? (
                                <a
                                  href={safeHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title={`Buka ${safeHref}`}
                                  className="inline-flex h-7 items-center gap-1 whitespace-nowrap shrink-0 rounded-md border border-teal-200 dark:border-teal-800/80 bg-teal-50/70 dark:bg-teal-950/45 px-2.5 text-[12px] font-medium text-teal-800 dark:text-teal-300 transition hover:bg-teal-100 dark:hover:bg-teal-950/75"
                                >
                                  <Download className="h-3 w-3" />
                                  <span>Unduh</span>
                                </a>
                              ) : (
                                <span className="text-[11px] text-rose-700 dark:text-rose-400">
                                  Tautan tidak aman
                                </span>
                              )}
                            </>
                          );
                        })()}
                        {canManage && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditForm(doc)}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] text-[#5C5952] dark:text-[#D5D2CA] transition hover:bg-[#F4F3EF] dark:hover:bg-[#2C2B26] hover:text-[#1F1E1B] dark:hover:text-[#F3F2EE]"
                              title="Sunting dokumen"
                              aria-label={`Sunting ${doc.judul}`}
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              disabled={deleting}
                              onClick={() => setConfirmDeleteDoc(doc)}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] text-[#7D7970] dark:text-[#A09C92] transition hover:border-red-200 hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
                              title="Hapus dokumen"
                              aria-label={`Hapus ${doc.judul}`}
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <ConfirmDialog
        open={Boolean(confirmDeleteDoc)}
        title="Hapus Dokumen Dinas"
        description={`Apakah Anda yakin ingin menghapus dokumen "${confirmDeleteDoc?.judul || ''}" dari daftar unduhan?`}
        details={[
          `Kode: ${confirmDeleteDoc?.kode || '-'}`,
          `Penerbit: ${confirmDeleteDoc?.penerbit || '-'}`,
          'Tautan dokumen hanya dihapus dari portal sekolah dan tidak memengaruhi situs resmi penerbit.',
        ]}
        confirmLabel="Ya, Hapus Dokumen"
        tone="danger"
        busy={deleting}
        onCancel={() => {
          if (!deleting) setConfirmDeleteDoc(null);
        }}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
