import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Image as ImageIcon,
  Layers,
  Link2,
  Loader2,
  Maximize2,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import { compressDocumentScan, isSafeGalleryUrl } from '../lib/firebase';
import type {
  AcademicPeriod,
  StudentItem,
  StudentWorkCategory,
  StudentWorkItem,
  TeacherStaffItem,
  UserRole,
} from '../types/portal';
import { formatTanggal } from '../utils/formatters';
import { getSafeExternalUrl } from '../utils/security';
import { ExternalLinkSecurityIndicator } from './SecurityIndicators';
import {
  TeacherDriveLinkSection,
  isSafeGoogleDriveUrl,
  validateGoogleDriveUrlInput,
} from './TeacherDriveLinkSection';

interface LearningGalleryViewProps {
  schoolName: string;
  selectedPeriod: AcademicPeriod;
  works: StudentWorkItem[];
  students: StudentItem[];
  teachers: TeacherStaffItem[];
  role: UserRole;
  canManage: boolean;
  onAddWork: (payload: Omit<StudentWorkItem, 'id'>) => Promise<void>;
  onUpdateWork: (id: string, patch: Partial<StudentWorkItem>) => Promise<void>;
  onDeleteWork: (id: string) => Promise<void>;
}

const WORK_CATEGORIES: StudentWorkCategory[] = [
  'Sains & Teknologi',
  'Seni & Kaligrafi',
  'Arsitektur & Lingkungan',
  'Literasi & Bahasa',
  'Riset & Alam',
  'Karya Digital & Desain',
];

const SAMPLE_WORK_COVERS: { label: string; url: string }[] = [
  { label: 'Robotika & Sains', url: '/src/assets/images/karya_robotika_eco_1795958836225.jpg' },
  { label: 'Kaligrafi & Seni', url: '/src/assets/images/karya_kaligrafi_seni_1795958835670.jpg' },
  { label: 'Maket Arsitektur', url: '/src/assets/images/karya_maket_arsitektur_1795958836561.jpg' },
  { label: 'Antologi & Literasi', url: '/src/assets/images/karya_antologi_literasi_1795958837838.jpg' },
  { label: 'Infografis & Desain', url: '/src/assets/images/karya_poster_infografis_1795958837614.jpg' },
  { label: 'Riset Biologi & Alam', url: '/src/assets/images/karya_riset_biologi_1795958837968.jpg' },
];

export function LearningGalleryView({
  schoolName,
  selectedPeriod,
  works,
  students,
  teachers,
  role,
  canManage,
  onAddWork,
  onUpdateWork,
  onDeleteWork,
}: LearningGalleryViewProps) {
  const [categoryFilter, setCategoryFilter] = useState<'Semua' | StudentWorkCategory>('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  // Guru & Admin Form States
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [formError, setFormError] = useState('');
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const [formState, setFormState] = useState({
    judulKarya: '',
    namaSiswa: '',
    kelas: '',
    mataPelajaran: '',
    kategori: 'Sains & Teknologi' as StudentWorkCategory,
    guruPembimbing: '',
    tanggalKarya: new Date().toISOString().slice(0, 10),
    deskripsi: '',
    imageUrl: SAMPLE_WORK_COVERS[0].url,
    fotoFileName: '',
    driveLink: '',
    driveLabel: '',
  });

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...works]
      .sort((a, b) => b.tanggalKarya.localeCompare(a.tanggalKarya))
      .filter((item) => {
        if (categoryFilter !== 'Semua' && item.kategori !== categoryFilter) return false;
        if (!q) return true;
        return (
          item.judulKarya.toLowerCase().includes(q) ||
          item.namaSiswa.toLowerCase().includes(q) ||
          item.kelas.toLowerCase().includes(q) ||
          item.mataPelajaran.toLowerCase().includes(q) ||
          item.guruPembimbing.toLowerCase().includes(q) ||
          item.deskripsi.toLowerCase().includes(q)
        );
      });
  }, [works, categoryFilter, searchQuery]);

  const activeItem =
    activeIndex !== null && activeIndex >= 0 && activeIndex < filtered.length
      ? filtered[activeIndex]
      : null;

  useEffect(() => {
    if (activeIndex === null) return;
    function handleKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        if (e.key === 'Escape') setActiveIndex(null);
        return;
      }
      if (e.key === 'Escape') {
        setActiveIndex(null);
      } else if (e.key === 'ArrowRight') {
        setActiveIndex((prev) =>
          prev === null ? null : (prev + 1) % Math.max(1, filtered.length)
        );
      } else if (e.key === 'ArrowLeft') {
        setActiveIndex((prev) =>
          prev === null
            ? null
            : (prev - 1 + Math.max(1, filtered.length)) % Math.max(1, filtered.length)
        );
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeIndex, filtered.length]);

  function openNewForm() {
    if (!canManage) return;
    setEditingId(null);
    setFormError('');
    setFormState({
      judulKarya: '',
      namaSiswa: '',
      kelas: '',
      mataPelajaran: '',
      kategori: 'Sains & Teknologi',
      guruPembimbing: teachers[0]?.nama || '',
      tanggalKarya: new Date().toISOString().slice(0, 10),
      deskripsi: '',
      imageUrl: SAMPLE_WORK_COVERS[0].url,
      fotoFileName: '',
      driveLink: '',
      driveLabel: '',
    });
    setShowForm(true);
  }

  function openEditForm(item: StudentWorkItem) {
    if (!canManage) return;
    setEditingId(item.id);
    setFormError('');
    setFormState({
      judulKarya: item.judulKarya,
      namaSiswa: item.namaSiswa,
      kelas: item.kelas,
      mataPelajaran: item.mataPelajaran,
      kategori: item.kategori,
      guruPembimbing: item.guruPembimbing,
      tanggalKarya: item.tanggalKarya,
      deskripsi: item.deskripsi,
      imageUrl: item.imageUrl,
      fotoFileName: item.fotoFileName || '',
      driveLink: item.driveLink || '',
      driveLabel: item.driveLabel || '',
    });
    setActiveIndex(null);
    setShowForm(true);
  }

  function handleStudentNameChange(value: string) {
    const matched = students.find(
      (s) => s.nama.trim().toLowerCase() === value.trim().toLowerCase()
    );
    setFormState((prev) => ({
      ...prev,
      namaSiswa: value,
      kelas: matched ? matched.kelas : prev.kelas,
    }));
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    setFormError('');
    try {
      const compressed = await compressDocumentScan(file);
      setFormState((prev) => ({
        ...prev,
        imageUrl: compressed.dataUrl,
        fotoFileName: compressed.fileName,
      }));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal memproses foto karya siswa.');
    } finally {
      setUploadingPhoto(false);
      if (photoInputRef.current) photoInputRef.current.value = '';
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage) return;
    if (!formState.judulKarya.trim() || !formState.namaSiswa.trim()) {
      setFormError('Judul karya dan nama siswa wajib diisi.');
      return;
    }
    const driveValidationError = validateGoogleDriveUrlInput(formState.driveLink);
    if (driveValidationError) {
      setFormError(driveValidationError);
      return;
    }

    setSaving(true);
    setFormError('');
    try {
      const payload: Omit<StudentWorkItem, 'id'> = {
        judulKarya: formState.judulKarya.trim(),
        namaSiswa: formState.namaSiswa.trim(),
        kelas: formState.kelas.trim() || 'XI MIPA 1',
        mataPelajaran: formState.mataPelajaran.trim() || 'Proyek Pembelajaran',
        kategori: formState.kategori,
        guruPembimbing: formState.guruPembimbing.trim() || 'Guru Pembimbing',
        tanggalKarya: formState.tanggalKarya || new Date().toISOString().slice(0, 10),
        tahunAjaran: selectedPeriod.tahunAjaran,
        semester: selectedPeriod.semester,
        deskripsi:
          formState.deskripsi.trim() ||
          `Karya siswa ${formState.namaSiswa.trim()} dalam pembelajaran ${
            formState.mataPelajaran.trim() || formState.kategori
          }.`,
        imageUrl: formState.imageUrl,
        ...(formState.fotoFileName ? { fotoFileName: formState.fotoFileName } : {}),
        driveLink: formState.driveLink.trim(),
        driveLabel: formState.driveLabel.trim(),
      };
      if (editingId) {
        await onUpdateWork(editingId, payload);
      } else {
        await onAddWork(payload);
      }
      setShowForm(false);
      setEditingId(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan karya siswa.');
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete(id: string) {
    if (!canManage) return;
    await onDeleteWork(id);
    setDeleteConfirmId(null);
    setActiveIndex(null);
  }

  const roleSummaryText =
    role === 'admin' || role === 'guru'
      ? 'Akses Penuh (Unggah Foto & Link Google Drive)'
      : 'Akses Lihat Karya & Buka Google Drive';

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-16">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
            {schoolName} · Etalase Karya Siswa · {roleSummaryText}
          </p>
          <h1 className="mt-1 font-serif text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] sm:text-3xl">
            Galeri Pembelajaran &mdash; Karya Siswa
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[#4A4740] dark:text-[#D5D2CA]">
            Pameran hasil proyek belajar, riset alam, seni kaligrafi, literasi, dan inovasi digital
            siswa yang dikurasi langsung oleh guru dan admin sekolah.
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={openNewForm}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-3.5 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Tambah Karya Siswa
          </button>
        )}
      </div>

      {/* Category Filter + Search Bar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="inline-flex flex-wrap gap-1 rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] p-1">
          {(['Semua', ...WORK_CATEGORIES] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                setCategoryFilter(cat);
                setActiveIndex(null);
              }}
              className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                categoryFilter === cat
                  ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-sm'
                  : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <div className="relative flex-1 sm:w-64">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B675F] dark:text-[#A09C92]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setActiveIndex(null);
              }}
              placeholder="Cari judul karya, siswa, mapel..."
              className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] py-1.5 pl-8 pr-3 text-xs text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
            />
          </div>
          <span className="font-mono text-xs text-[#6B675F] dark:text-[#A09C92] tabular-nums whitespace-nowrap shrink-0">
            {filtered.length} karya
          </span>
        </div>
      </div>

      {/* Guru & Admin Create / Edit Form */}
      {canManage && showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
            <div>
              <h2 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                {editingId ? 'Sunting Karya Siswa' : 'Unggah Karya Siswa ke Galeri Pembelajaran'}
              </h2>
              <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">
                Unggah foto karya untuk penampil foto (lightbox) dan sertakan link Google Drive
                untuk berkas atau dokumentasi lengkapnya.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
              }}
              className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
            >
              Tutup
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Judul Karya Siswa</label>
              <input
                type="text"
                required
                value={formState.judulKarya}
                onChange={(e) => setFormState({ ...formState, judulKarya: e.target.value })}
                placeholder="Contoh: Prototipe Filter Air Bertenaga Surya"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Kategori Karya</label>
              <select
                value={formState.kategori}
                onChange={(e) =>
                  setFormState({ ...formState, kategori: e.target.value as StudentWorkCategory })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                {WORK_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Nama Siswa Pembuat</label>
              <input
                type="text"
                required
                list="learning-gallery-students"
                value={formState.namaSiswa}
                onChange={(e) => handleStudentNameChange(e.target.value)}
                placeholder="Pilih atau ketik nama siswa"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
              <datalist id="learning-gallery-students">
                {students.map((s) => (
                  <option key={s.id} value={s.nama} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Kelas</label>
              <input
                type="text"
                value={formState.kelas}
                onChange={(e) => setFormState({ ...formState, kelas: e.target.value })}
                placeholder="Contoh: XI MIPA 1"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Mata Pelajaran / Proyek</label>
              <input
                type="text"
                value={formState.mataPelajaran}
                onChange={(e) => setFormState({ ...formState, mataPelajaran: e.target.value })}
                placeholder="Contoh: Biologi & Riset Alam"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Guru Pembimbing</label>
              <input
                type="text"
                list="learning-gallery-teachers"
                value={formState.guruPembimbing}
                onChange={(e) => setFormState({ ...formState, guruPembimbing: e.target.value })}
                placeholder="Nama guru pembimbing"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
              <datalist id="learning-gallery-teachers">
                {teachers.map((t) => (
                  <option key={t.id} value={t.nama} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Tanggal Karya</label>
              <input
                type="date"
                value={formState.tanggalKarya}
                onChange={(e) => setFormState({ ...formState, tanggalKarya: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Sampul Bawaan (Opsional jika belum unggah)
              </label>
              <select
                value={
                  SAMPLE_WORK_COVERS.some((c) => c.url === formState.imageUrl)
                    ? formState.imageUrl
                    : ''
                }
                onChange={(e) => {
                  if (e.target.value) {
                    setFormState({
                      ...formState,
                      imageUrl: e.target.value,
                      fotoFileName: '',
                    });
                  }
                }}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                <option value="">-- Gunakan Foto Unggahan Sendiri --</option>
                {SAMPLE_WORK_COVERS.map((c) => (
                  <option key={c.url} value={c.url}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Upload Foto Karya untuk Penampil Foto */}
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Upload Foto Karya Siswa (Ditampilkan pada Penampil Foto)
              </label>
              <div className="mt-1 flex flex-col gap-3 rounded-lg border border-dashed border-[#C7C2B6] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-14 w-20 shrink-0 overflow-hidden rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18]">
                    {isSafeGalleryUrl(formState.imageUrl) ? (
                      <img
                        src={formState.imageUrl}
                        alt="Pratinjau foto karya"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-[#6B675F] dark:text-[#A09C92]">
                        <ImageIcon className="h-5 w-5" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                      {formState.imageUrl.startsWith('data:image/')
                        ? `Foto unggahan: ${formState.fotoFileName || 'siap disimpan'}`
                        : 'Menggunakan sampul bawaan (atau pilih foto dari komputer Anda)'}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                      Format PNG, JPG, atau WEBP. Otomatis dioptimalkan untuk penampil foto beresolusi jernih.
                    </p>
                  </div>
                </div>
                <div className="shrink-0">
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingPhoto}
                    onClick={() => photoInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
                  >
                    {uploadingPhoto ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" />
                    )}
                    Unggah Foto Karya
                  </button>
                </div>
              </div>
            </div>

            {/* Link Google Drive */}
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Link Google Drive Karya / Laporan / Video (Opsional)
              </label>
              <div className="relative mt-1">
                <Link2 className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B675F] dark:text-[#A09C92]" />
                <input
                  type="url"
                  value={formState.driveLink}
                  onChange={(e) => setFormState({ ...formState, driveLink: e.target.value })}
                  placeholder="https://drive.google.com/drive/folders/... atau .../file/d/..."
                  className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] py-2 pl-8 pr-3 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
                />
              </div>
              {formState.driveLink.trim() && (
                <div className="mt-1.5">
                  <ExternalLinkSecurityIndicator url={formState.driveLink} />
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Label Tautan Drive (Opsional)
              </label>
              <input
                type="text"
                value={formState.driveLabel}
                onChange={(e) => setFormState({ ...formState, driveLabel: e.target.value })}
                placeholder="Contoh: Laporan Lengkap & Video Demo"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Deskripsi Singkat Karya
              </label>
              <textarea
                rows={2}
                value={formState.deskripsi}
                onChange={(e) => setFormState({ ...formState, deskripsi: e.target.value })}
                placeholder="Ceritakan konsep karya, proses pembuatan, atau pencapaian pembelajaran siswa..."
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>
          </div>

          {formError && <p className="text-xs font-medium text-rose-700 dark:text-rose-400">{formError}</p>}

          <div className="flex justify-end gap-2 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-3">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
              }}
              className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-4 py-2 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving || uploadingPhoto}
              className="rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {saving ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Simpan Karya Siswa'}
            </button>
          </div>
        </form>
      )}

      {/* Student Works Photo Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-12 text-center">
          <Layers className="mx-auto h-7 w-7 text-[#6B675F] dark:text-[#A09C92]" />
          <p className="mt-2 text-sm font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
            Belum ada karya siswa yang sesuai dengan filter atau pencarian ini.
          </p>
          {canManage && (
            <button
              type="button"
              onClick={openNewForm}
              className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-3.5 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7]"
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah Karya Pertama
            </button>
          )}
        </div>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item, idx) => {
            const safeImg = isSafeGalleryUrl(item.imageUrl) ? item.imageUrl : '';
            const hasFailed = failedImages[item.id] || !safeImg;
            const hasDrive = isSafeGoogleDriveUrl(item.driveLink);

            return (
              <article
                key={item.id}
                className="group flex flex-col overflow-hidden rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] transition-colors hover:border-[#C9C5BA] dark:hover:border-[#4A4740]"
              >
                <button
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  className="relative aspect-[4/3] w-full overflow-hidden border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1C1B18]"
                  aria-label={`Buka penampil foto: ${item.judulKarya}`}
                >
                  {!hasFailed ? (
                    <img
                      src={safeImg}
                      alt={item.judulKarya}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedImages((prev) => ({ ...prev, [item.id]: true }))
                      }
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#F4F3F0] to-[#E7E5E0] p-4 text-center text-[#6B675F] dark:text-[#A09C92]">
                      <ImageIcon className="h-8 w-8 opacity-60" />
                      <span className="mt-2 text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                        {item.judulKarya}
                      </span>
                    </div>
                  )}
                  <span className="pointer-events-none absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-md bg-black/65 px-2 py-1 text-[11px] font-medium text-white opacity-0 transition-opacity group-hover:opacity-100">
                    <Maximize2 className="h-3 w-3" />
                    Penampil Foto
                  </span>
                </button>

                <div className="flex flex-1 flex-col p-4">
                  <div className="text-xs text-[#6B675F] dark:text-[#A09C92]">
                    <span className="font-mono tabular-nums">
                      {formatTanggal(item.tanggalKarya, true)}
                    </span>
                    <span className="mx-1.5" aria-hidden="true">
                      ·
                    </span>
                    <span>{item.kategori}</span>
                    <span className="mx-1.5" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-medium text-teal-700 dark:text-teal-400">{item.kelas}</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    className="mt-1.5 text-left font-serif text-lg font-semibold leading-snug text-[#1C1B18] dark:text-[#F3F2EE] hover:underline"
                  >
                    {item.judulKarya}
                  </button>

                  <p className="mt-1 flex items-center gap-1.5 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                    <UserCheck className="h-3.5 w-3.5 shrink-0 text-[#6B675F] dark:text-[#A09C92]" />
                    <span className="truncate">
                      {item.namaSiswa} · {item.mataPelajaran}
                    </span>
                  </p>

                  <p className="mt-2 line-clamp-2 flex-1 text-xs leading-relaxed text-[#4A4740] dark:text-[#D5D2CA]">
                    {item.deskripsi}
                  </p>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-3 text-xs">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setActiveIndex(idx)}
                        className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE] hover:underline whitespace-nowrap shrink-0"
                      >
                        Lihat Foto
                      </button>
                      {hasDrive && getSafeExternalUrl(item.driveLink) && (
                        <>
                          <a
                            href={getSafeExternalUrl(item.driveLink)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap shrink-0"
                          >
                            Buka Drive
                            <ExternalLink className="h-3 w-3" />
                          </a>
                          <ExternalLinkSecurityIndicator url={item.driveLink} compact />
                        </>
                      )}
                    </div>

                    {canManage && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditForm(item)}
                          className="rounded p-1 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
                          title="Sunting karya siswa"
                          aria-label={`Sunting ${item.judulKarya}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteConfirmId(item.id)}
                          className="rounded p-1 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/65"
                          title="Hapus karya siswa"
                          aria-label={`Hapus ${item.judulKarya}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {canManage && deleteConfirmId === item.id && (
                    <div className="mt-3 rounded-lg border border-amber-300 dark:border-amber-700/80 bg-amber-50 dark:bg-amber-950/45 p-2.5 text-xs text-amber-950 dark:text-amber-200 space-y-2">
                      <p className="font-medium">Hapus karya siswa ini dari galeri?</p>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setDeleteConfirmId(null)}
                          className="rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1 text-[11px]"
                        >
                          Batal
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleConfirmDelete(item.id)}
                          className="rounded bg-rose-700 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-rose-800"
                        >
                          Ya, Hapus
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* High-Resolution Lightbox Modal (Penampil Foto Karya Siswa) */}
      {activeItem && activeIndex !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label={activeItem.judulKarya}
        >
          <div
            className="fixed inset-0 bg-black/80 backdrop-blur-xs"
            onClick={() => setActiveIndex(null)}
            aria-hidden="true"
          />

          <div className="relative z-10 flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] shadow-2xl">
            {/* Photo Viewer Stage */}
            <div className="relative flex h-[44vh] min-h-[260px] max-h-[480px] w-full items-center justify-center bg-[#1C1B18] dark:bg-[#252420]">
              {isSafeGalleryUrl(activeItem.imageUrl) && !failedImages[activeItem.id] ? (
                <img
                  src={activeItem.imageUrl}
                  alt={activeItem.judulKarya}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-contain"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center text-[#FAF9F7]">
                  <ImageIcon className="h-10 w-10 opacity-70" />
                  <p className="mt-2 text-sm font-medium">{activeItem.judulKarya}</p>
                </div>
              )}

              <div className="absolute left-3 top-3 rounded-md bg-black/65 px-2.5 py-1 font-mono text-[11px] font-medium text-white tabular-nums">
                {String(activeIndex + 1).padStart(2, '0')} /{' '}
                {String(filtered.length).padStart(2, '0')}
              </div>

              <button
                type="button"
                onClick={() => setActiveIndex(null)}
                className="absolute right-3 top-3 rounded-lg bg-black/65 p-2 text-white hover:bg-black"
                aria-label="Tutup penampil foto"
              >
                <X className="h-4 w-4" />
              </button>

              {filtered.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setActiveIndex((activeIndex - 1 + filtered.length) % filtered.length)
                    }
                    className="absolute left-3 top-1/2 -translate-y-1/2 rounded-lg bg-black/60 p-2 text-white hover:bg-black"
                    aria-label="Karya sebelumnya"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveIndex((activeIndex + 1) % filtered.length)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg bg-black/60 p-2 text-white hover:bg-black"
                    aria-label="Karya berikutnya"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </>
              )}
            </div>

            {/* Metadata + Public Drive CTA + Guru/Admin Management */}
            <div className="overflow-y-auto p-5 sm:p-6 space-y-4">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                <div className="space-y-1.5">
                  <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">
                    <span className="font-mono tabular-nums">
                      {formatTanggal(activeItem.tanggalKarya, false)}
                    </span>
                    <span className="mx-1.5" aria-hidden="true">
                      ·
                    </span>
                    <span>{activeItem.kategori}</span>
                    <span className="mx-1.5" aria-hidden="true">
                      ·
                    </span>
                    <span>TA {activeItem.tahunAjaran} ({activeItem.semester})</span>
                  </p>
                  <h2 className="font-serif text-xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] sm:text-2xl">
                    {activeItem.judulKarya}
                  </h2>
                  <p className="text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                    Karya: <span className="text-[#1C1B18] dark:text-[#F3F2EE] font-semibold">{activeItem.namaSiswa}</span>{' '}
                    ({activeItem.kelas}) · Mapel: {activeItem.mataPelajaran} · Pembimbing:{' '}
                    {activeItem.guruPembimbing}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {isSafeGoogleDriveUrl(activeItem.driveLink) && getSafeExternalUrl(activeItem.driveLink) && (
                    <>
                      <ExternalLinkSecurityIndicator url={activeItem.driveLink} />
                      <a
                        href={getSafeExternalUrl(activeItem.driveLink)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-md bg-teal-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
                      >
                        {activeItem.driveLabel ? activeItem.driveLabel : 'Lihat Karya di Google Drive'}
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </>
                  )}
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => openEditForm(activeItem)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Sunting Karya
                    </button>
                  )}
                </div>
              </div>

              <p className="text-sm leading-relaxed text-[#4A4740] dark:text-[#D5D2CA]">{activeItem.deskripsi}</p>

              {/* Inline Google Drive Link & Uploader for Guru & Admin */}
              {canManage && (
                <TeacherDriveLinkSection
                  mode="karya"
                  itemTitle={activeItem.judulKarya}
                  driveLink={activeItem.driveLink}
                  driveLabel={activeItem.driveLabel}
                  driveFileName={activeItem.driveFileName}
                  canManage={canManage}
                  onSaveDriveLink={(patch) => onUpdateWork(activeItem.id, patch)}
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
