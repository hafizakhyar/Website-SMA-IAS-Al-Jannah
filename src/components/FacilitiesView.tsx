import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  ChevronLeft,
  ChevronRight,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { compressDocumentScan, isSafeGalleryUrl } from '../lib/firebase';
import type { FacilityZone, SchoolFacilityItem } from '../types/portal';

interface FacilitiesViewProps {
  schoolName: string;
  facilities: SchoolFacilityItem[];
  canManage: boolean;
  onAddFacility: (payload: Omit<SchoolFacilityItem, 'id'>) => Promise<SchoolFacilityItem | void>;
  onUpdateFacility: (
    id: string,
    payload: Partial<SchoolFacilityItem>
  ) => Promise<SchoolFacilityItem | void>;
  onDeleteFacility: (id: string) => Promise<void>;
}

const FACILITY_ZONES: FacilityZone[] = [
  'Ibadah & Karakter',
  'Alam & Lingkungan',
  'Sains & Literasi',
  'Olahraga & Kolam',
  'Ruang Belajar & Penunjang',
];

export function FacilitiesView({
  schoolName,
  facilities,
  canManage,
  onAddFacility,
  onUpdateFacility,
  onDeleteFacility,
}: FacilitiesViewProps) {
  const [zoneFilter, setZoneFilter] = useState<'Semua' | FacilityZone>('Semua');
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  // Admin / Guru create & edit form states
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [formError, setFormError] = useState('');
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const [formState, setFormState] = useState({
    nama: '',
    zona: 'Alam & Lingkungan' as FacilityZone,
    lokasi: '',
    kapasitas: '',
    deskripsi: '',
    imageUrl: '/src/assets/images/facility_masjid_aljannah_1795947589529.jpg',
  });

  const filtered = useMemo(() => {
    if (zoneFilter === 'Semua') return facilities;
    return facilities.filter((item) => item.zona === zoneFilter);
  }, [facilities, zoneFilter]);

  const activeItem =
    activeIndex !== null && activeIndex >= 0 && activeIndex < filtered.length
      ? filtered[activeIndex]
      : null;

  useEffect(() => {
    if (activeIndex === null) return;
    function handleKeyDown(e: KeyboardEvent) {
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
    setEditingId(null);
    setFormError('');
    setFormState({
      nama: '',
      zona: 'Alam & Lingkungan',
      lokasi: 'Kompleks Kampus Al-Jannah Cibubur',
      kapasitas: '',
      deskripsi: '',
      imageUrl: '/src/assets/images/facility_masjid_aljannah_1795947589529.jpg',
    });
    setShowForm(true);
  }

  function openEditForm(item: SchoolFacilityItem) {
    setEditingId(item.id);
    setFormError('');
    setFormState({
      nama: item.nama,
      zona: item.zona,
      lokasi: item.lokasi,
      kapasitas: item.kapasitas || '',
      deskripsi: item.deskripsi,
      imageUrl: item.imageUrl,
    });
    setShowForm(true);
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    setFormError('');
    try {
      const compressed = await compressDocumentScan(file);
      setFormState((prev) => ({ ...prev, imageUrl: compressed.dataUrl }));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal memproses foto fasilitas.');
    } finally {
      setUploadingPhoto(false);
      if (photoInputRef.current) photoInputRef.current.value = '';
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!formState.nama.trim()) {
      setFormError('Nama tempat fasilitas wajib diisi.');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      const payload: Omit<SchoolFacilityItem, 'id'> = {
        nama: formState.nama.trim(),
        zona: formState.zona,
        lokasi: formState.lokasi.trim() || 'Area Kampus Al-Jannah',
        kapasitas: formState.kapasitas.trim() || undefined,
        deskripsi: formState.deskripsi.trim() || `Fasilitas ${formState.nama.trim()} di ${schoolName}.`,
        imageUrl: formState.imageUrl,
      };
      if (editingId) {
        await onUpdateFacility(editingId, payload);
      } else {
        await onAddFacility(payload);
      }
      setShowForm(false);
      setEditingId(null);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-16">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
            {schoolName} · Lingkungan Belajar Islam, Alam &amp; Sains
          </p>
          <h1 className="mt-1 font-serif text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] sm:text-3xl">
            Fasilitas Sekolah
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[#4A4740] dark:text-[#D5D2CA]">
            Galeri foto sarana prasarana dan zona pembelajaran di kawasan kampus hijau Sekolah Islam,
            Alam dan Sains Al-Jannah.
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={openNewForm}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-3.5 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Tambah Fasilitas
          </button>
        )}
      </div>

      {/* Interactive Zone Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap gap-1 rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] p-1">
          {(['Semua', ...FACILITY_ZONES] as const).map((zone) => (
            <button
              key={zone}
              type="button"
              onClick={() => {
                setZoneFilter(zone);
                setActiveIndex(null);
              }}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                zoneFilter === zone
                  ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-sm'
                  : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
              }`}
            >
              {zone}
            </button>
          ))}
        </div>
        <p className="font-mono text-xs text-[#6B675F] dark:text-[#A09C92] tabular-nums">
          Menampilkan {filtered.length} fasilitas
        </p>
      </div>

      {/* Add / Edit Facility Form (Admin & Guru) */}
      {canManage && showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
            <div>
              <h2 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                {editingId ? 'Sunting Data Fasilitas Sekolah' : 'Tambah Fasilitas Sekolah Baru'}
              </h2>
              <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">
                Lengkapi nama tempat, zona kampus, deskripsi singkat, dan unggah foto fasilitas.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
              }}
              className="text-xs text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
            >
              Tutup
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Nama Tempat / Fasilitas</label>
              <input
                type="text"
                required
                value={formState.nama}
                onChange={(e) => setFormState({ ...formState, nama: e.target.value })}
                placeholder="Contoh: Masjid Al-Jannah"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Zona Fasilitas</label>
              <select
                value={formState.zona}
                onChange={(e) =>
                  setFormState({ ...formState, zona: e.target.value as FacilityZone })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                {FACILITY_ZONES.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Lokasi di Kampus</label>
              <input
                type="text"
                value={formState.lokasi}
                onChange={(e) => setFormState({ ...formState, lokasi: e.target.value })}
                placeholder="Contoh: Kawasan Tengah Kampus"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Kapasitas (Opsional)</label>
              <input
                type="text"
                value={formState.kapasitas}
                onChange={(e) => setFormState({ ...formState, kapasitas: e.target.value })}
                placeholder="Contoh: 200 Siswa"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Unggah Foto Fasilitas</label>
              <div className="mt-1 flex flex-wrap items-center gap-3 rounded-md border border-dashed border-[#C7C2B6] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] px-3 py-2">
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
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-1.5 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
                >
                  {uploadingPhoto ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Upload className="h-3.5 w-3.5" />
                  )}
                  Pilih Foto (PNG/JPG/WEBP)
                </button>
                <span className="text-xs text-[#6B675F] dark:text-[#A09C92] truncate">
                  {formState.imageUrl.startsWith('data:image/')
                    ? 'Foto unggahan baru siap disimpan'
                    : 'Atau gunakan foto bawaan sekolah'}
                </span>
              </div>
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Deskripsi Fasilitas</label>
              <textarea
                rows={2}
                value={formState.deskripsi}
                onChange={(e) => setFormState({ ...formState, deskripsi: e.target.value })}
                placeholder="Jelaskan fungsi utama dan kegiatan siswa di fasilitas ini..."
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
              disabled={saving}
              className="rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] disabled:opacity-50"
            >
              {saving ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Simpan Fasilitas'}
            </button>
          </div>
        </form>
      )}

      {/* Gallery Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-12 text-center">
          <Building2 className="mx-auto h-7 w-7 text-[#6B675F] dark:text-[#A09C92]" />
          <p className="mt-2 text-sm font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
            Belum ada data fasilitas pada zona ini.
          </p>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item, idx) => {
            const safeImg = isSafeGalleryUrl(item.imageUrl) ? item.imageUrl : '';
            const hasFailed = failedImages[item.id] || !safeImg;
            const orderLabel = String(idx + 1).padStart(2, '0');

            return (
              <article
                key={item.id}
                className="group flex flex-col overflow-hidden rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] transition-colors hover:border-[#C9C5BA] dark:hover:border-[#4A4740]"
              >
                <button
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  className="relative aspect-[4/3] w-full overflow-hidden border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1C1B18]"
                >
                  {!hasFailed ? (
                    <img
                      src={safeImg}
                      alt={item.nama}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedImages((prev) => ({ ...prev, [item.id]: true }))
                      }
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#F4F3F0] to-[#E7E5E0] p-4 text-center text-[#6B675F] dark:text-[#A09C92]">
                      <Building2 className="h-8 w-8 opacity-60" />
                      <span className="mt-2 text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                        {item.nama}
                      </span>
                    </div>
                  )}
                </button>

                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-center justify-between gap-2 text-xs text-[#6B675F] dark:text-[#A09C92]">
                    <span className="truncate">
                      <span className="font-mono tabular-nums">{orderLabel}</span> · {item.zona}
                    </span>
                    {item.kapasitas && (
                      <span className="shrink-0 font-mono text-[11px] tabular-nums">
                        {item.kapasitas}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    className="mt-1.5 text-left font-serif text-lg font-semibold leading-snug text-[#1C1B18] dark:text-[#F3F2EE] hover:underline"
                  >
                    {item.nama}
                  </button>

                  <p className="mt-1 flex items-center gap-1.5 text-xs text-[#6B675F] dark:text-[#A09C92]">
                    <MapPin className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{item.lokasi}</span>
                  </p>

                  <p className="mt-2.5 line-clamp-2 flex-1 text-xs leading-relaxed text-[#4A4740] dark:text-[#D5D2CA]">
                    {item.deskripsi}
                  </p>

                  {canManage && (
                    <div className="mt-3 flex items-center justify-end gap-2 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-3">
                      <button
                        type="button"
                        onClick={() => openEditForm(item)}
                        className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
                      >
                        <Pencil className="h-3 w-3" />
                        Sunting
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteFacility(item.id)}
                        className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/65"
                      >
                        <Trash2 className="h-3 w-3" />
                        Hapus
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Fullscreen Lightbox Modal */}
      {activeItem && activeIndex !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={activeItem.nama}
        >
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-xs"
            onClick={() => setActiveIndex(null)}
            aria-hidden="true"
          />

          <div className="relative z-10 flex w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] shadow-2xl">
            <div className="relative aspect-[16/10] w-full bg-[#1C1B18] dark:bg-[#252420]">
              {isSafeGalleryUrl(activeItem.imageUrl) && !failedImages[activeItem.id] ? (
                <img
                  src={activeItem.imageUrl}
                  alt={activeItem.nama}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center text-[#FAF9F7]">
                  <Building2 className="h-10 w-10 opacity-70" />
                  <p className="mt-2 text-sm font-medium">{activeItem.nama}</p>
                </div>
              )}

              <button
                type="button"
                onClick={() => setActiveIndex(null)}
                className="absolute right-3 top-3 rounded-lg bg-black/65 p-2 text-white hover:bg-black"
                aria-label="Tutup pratinjau"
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
                    aria-label="Fasilitas sebelumnya"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveIndex((activeIndex + 1) % filtered.length)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg bg-black/60 p-2 text-white hover:bg-black"
                    aria-label="Fasilitas berikutnya"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </>
              )}
            </div>

            <div className="space-y-2 p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#6B675F] dark:text-[#A09C92]">
                <span>
                  <span className="font-mono tabular-nums">
                    {String(activeIndex + 1).padStart(2, '0')} /{' '}
                    {String(filtered.length).padStart(2, '0')}
                  </span>{' '}
                  · {activeItem.zona}
                </span>
                {activeItem.kapasitas && (
                  <span className="font-mono tabular-nums">
                    Kapasitas: {activeItem.kapasitas}
                  </span>
                )}
              </div>
              <h2 className="font-serif text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE]">
                {activeItem.nama}
              </h2>
              <p className="flex items-center gap-1.5 text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                <MapPin className="h-3.5 w-3.5 shrink-0" />
                {activeItem.lokasi}
              </p>
              <p className="pt-1 text-sm leading-relaxed text-[#4A4740] dark:text-[#D5D2CA]">
                {activeItem.deskripsi}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
