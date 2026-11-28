import { useMemo, useState } from 'react';
import { Camera, Image as ImageIcon, Plus, Trash2, X } from 'lucide-react';
import type { AcademicPeriod, ActivityCategory, GalleryItem } from '../types/portal';
import { FormatToolbar } from './FormatToolbar';
import { formatTanggal } from '../utils/formatters';
import { downloadGalleryFormat, parseGalleryCsv } from '../utils/formatTemplates';

interface GalleryViewProps {
  selectedPeriod: AcademicPeriod;
  gallery: GalleryItem[];
  canManage: boolean;
  onAddGalleryItem: (payload: Omit<GalleryItem, 'id'>) => Promise<void>;
  onDeleteGalleryItem: (id: string) => Promise<void>;
  selectedItem: GalleryItem | null;
  onSelectItem: (item: GalleryItem | null) => void;
}

const PRESET_CAMPUS_IMAGES = [
  {
    label: 'Halaman Kampus Utama',
    url: '/src/assets/images/school_cover_banner_1795827230798.jpg',
  },
  {
    label: 'Laboratorium Sains & Robotika',
    url: '/src/assets/images/gallery_science_olympiad_1795827230307.jpg',
  },
  {
    label: 'Auditorium Festival Seni',
    url: '/src/assets/images/gallery_arts_festival_1795827230617.jpg',
  },
  {
    label: 'Lapangan Olahraga Basket',
    url: '/src/assets/images/gallery_sports_week_1795827231236.jpg',
  },
  {
    label: 'Perpustakaan & Taman Eco',
    url: '/src/assets/images/gallery_eco_literacy_1795827232081.jpg',
  },
  {
    label: 'Aula Penganugerahan Prestasi',
    url: '/src/assets/images/gallery_academic_awards_1795827231490.jpg',
  },
];

export function GalleryView({
  selectedPeriod,
  gallery,
  canManage,
  onAddGalleryItem,
  onDeleteGalleryItem,
  selectedItem,
  onSelectItem,
}: GalleryViewProps) {
  const [accessFilter, setAccessFilter] = useState<'Semua' | 'Orang Tua & Staf' | 'Publik'>(
    'Semua'
  );
  const [showAddForm, setShowAddForm] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const [formState, setFormState] = useState({
    judul: '',
    acara: '',
    tanggal: '2026-11-27',
    kategori: 'Akademik' as ActivityCategory,
    fotografer: 'Tim Humas & Staf Sekolah',
    akses: 'Orang Tua & Staf' as 'Orang Tua & Staf' | 'Publik',
    imageUrl: PRESET_CAMPUS_IMAGES[0].url,
    deskripsi: '',
    jumlahFoto: 16,
  });

  const filtered = useMemo(() => {
    return gallery.filter((g) =>
      accessFilter === 'Semua' ? true : g.akses === accessFilter
    );
  }, [gallery, accessFilter]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!formState.judul.trim() || !formState.acara.trim()) return;
    await onAddGalleryItem({
      ...formState,
      judul: formState.judul.trim(),
      acara: formState.acara.trim(),
      tahunAjaran: selectedPeriod.tahunAjaran,
      semester: selectedPeriod.semester,
    });
    setFormState((prev) => ({ ...prev, judul: '', acara: '', deskripsi: '' }));
    setShowAddForm(false);
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-16">
      <div className="flex flex-col justify-between gap-4 border-b border-[#E7E5E0] pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-medium text-[#6B675F]">
            Tahun Ajaran {selectedPeriod.tahunAjaran} · Semester {selectedPeriod.semester} ·
            Akses Orang Tua & Staf
          </p>
          <h1 className="mt-1 font-serif text-2xl font-bold text-[#1C1B18] sm:text-3xl">
            Galeri Dokumentasi Acara
          </h1>
          <p className="mt-1 text-sm text-[#4A4740]">
            Kumpulan dokumentasi kegiatan akademik, prestasi siswa, dan acara sekolah yang
            dikurasi oleh staf humas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-[#E7E5E0] bg-[#F4F3F0] p-1">
            {(['Semua', 'Orang Tua & Staf', 'Publik'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setAccessFilter(tab)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  accessFilter === tab
                    ? 'bg-white text-[#1C1B18] shadow-sm'
                    : 'text-[#6B675F] hover:text-[#1C1B18]'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          {canManage && (
            <>
              <FormatToolbar
                onDownloadFormat={() => downloadGalleryFormat(selectedPeriod)}
                onImportFile={async (file) => {
                  const items = await parseGalleryCsv(file, selectedPeriod);
                  for (const item of items) {
                    await onAddGalleryItem(item);
                  }
                  return { imported: items.length };
                }}
              />
              <button
                type="button"
                onClick={() => setShowAddForm((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#33312C] whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                Unggah Dokumentasi
              </button>
            </>
          )}
        </div>
      </div>

      {/* Add Album Form (Admin / Staf) */}
      {canManage && showAddForm && (
        <form
          onSubmit={handleAdd}
          className="rounded-xl border border-[#D6D3CB] bg-white p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-[#E7E5E0] pb-3">
            <h2 className="text-sm font-semibold text-[#1C1B18]">
              Tambah Album Dokumentasi ({selectedPeriod.tahunAjaran} - {selectedPeriod.semester})
            </h2>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="text-xs text-[#6B675F] hover:text-[#1C1B18]"
            >
              Tutup
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-[#6B675F]">Judul Album</label>
              <input
                type="text"
                required
                value={formState.judul}
                onChange={(e) => setFormState({ ...formState, judul: e.target.value })}
                placeholder="Contoh: Seminar Orang Tua & Wali Kelas"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F]">Nama Acara</label>
              <input
                type="text"
                required
                value={formState.acara}
                onChange={(e) => setFormState({ ...formState, acara: e.target.value })}
                placeholder="Contoh: Rapat Komite Semester Ganjil"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F]">Tanggal Acara</label>
              <input
                type="date"
                value={formState.tanggal}
                onChange={(e) => setFormState({ ...formState, tanggal: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F]">Akses Galeri</label>
              <select
                value={formState.akses}
                onChange={(e) =>
                  setFormState({
                    ...formState,
                    akses: e.target.value as 'Orang Tua & Staf' | 'Publik',
                  })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 text-sm"
              >
                <option value="Orang Tua & Staf">Orang Tua & Staf</option>
                <option value="Publik">Publik</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F]">
                Foto Sampul Dokumentasi
              </label>
              <select
                value={formState.imageUrl}
                onChange={(e) => setFormState({ ...formState, imageUrl: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 text-sm"
              >
                {PRESET_CAMPUS_IMAGES.map((img) => (
                  <option key={img.url} value={img.url}>
                    {img.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F]">Fotografer</label>
              <input
                type="text"
                value={formState.fotografer}
                onChange={(e) => setFormState({ ...formState, fotografer: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs font-medium text-[#6B675F]">Deskripsi</label>
              <textarea
                rows={2}
                value={formState.deskripsi}
                onChange={(e) => setFormState({ ...formState, deskripsi: e.target.value })}
                placeholder="Ringkasan momen acara untuk orang tua dan staf..."
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="rounded-md bg-[#1C1B18] px-4 py-2 text-xs font-medium text-white hover:bg-[#33312C]"
            >
              Terbitkan ke Galeri
            </button>
          </div>
        </form>
      )}

      {/* Editorial Grid or Empty State */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-[#E7E5E0] bg-white px-6 py-16 text-center">
          <ImageIcon className="mx-auto h-8 w-8 text-[#9E9A90]" />
          <p className="mt-3 text-sm font-semibold text-[#1C1B18]">
            Belum ada album dokumentasi untuk periode {selectedPeriod.tahunAjaran} -{' '}
            {selectedPeriod.semester}
          </p>
          <p className="mt-1 text-xs text-[#6B675F]">
            Pilih periode tahun ajaran lain pada sidebar untuk melihat arsip dokumentasi
            acara sebelumnya.
          </p>
        </div>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => {
            const isFailed = failedImages[item.id];
            return (
              <article
                key={item.id}
                className="group flex flex-col overflow-hidden rounded-xl border border-[#E7E5E0] bg-white transition-colors hover:border-[#C9C5BA]"
              >
                <button
                  type="button"
                  onClick={() => onSelectItem(item)}
                  className="relative aspect-[4/3] w-full overflow-hidden bg-[#EAE7DF] text-left"
                >
                  {!isFailed ? (
                    <img
                      src={item.imageUrl}
                      alt={item.judul}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedImages((prev) => ({ ...prev, [item.id]: true }))
                      }
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#F4F3F0] to-[#E7E5E0] p-4 text-center text-[#6B675F]">
                      <ImageIcon className="h-8 w-8 opacity-60" />
                      <p className="mt-2 text-xs font-medium">{item.acara}</p>
                    </div>
                  )}
                </button>

                <div className="flex flex-1 flex-col justify-between p-4">
                  <div>
                    <p className="text-xs text-[#6B675F]">
                      <span className="font-mono tabular-nums">
                        {formatTanggal(item.tanggal, true)}
                      </span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>{item.kategori}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span className="font-medium text-teal-700">{item.akses}</span>
                    </p>
                    <button
                      type="button"
                      onClick={() => onSelectItem(item)}
                      className="mt-1.5 text-left text-base font-semibold text-[#1C1B18] hover:underline"
                    >
                      {item.judul}
                    </button>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#4A4740]">
                      {item.deskripsi}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-[#E7E5E0] pt-3 text-xs text-[#6B675F]">
                    <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                      <Camera className="h-3.5 w-3.5" />
                      {item.jumlahFoto} foto
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectItem(item)}
                        className="font-medium text-[#1C1B18] hover:underline"
                      >
                        Lihat Rincian
                      </button>
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => onDeleteGalleryItem(item.id)}
                          className="rounded p-1 text-rose-700 hover:bg-rose-50"
                          title="Hapus album"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Lightbox Modal */}
      {selectedItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => onSelectItem(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-3xl overflow-hidden rounded-xl border border-[#E7E5E0] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E7E5E0] px-5 py-3.5">
              <p className="text-xs font-medium text-[#6B675F]">
                {selectedItem.acara} · TA {selectedItem.tahunAjaran} ({selectedItem.semester}) ·{' '}
                {selectedItem.akses}
              </p>
              <button
                type="button"
                onClick={() => onSelectItem(null)}
                className="rounded-md p-1.5 text-[#6B675F] hover:bg-[#F4F3F0]"
                aria-label="Tutup lightbox"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="aspect-[16/10] w-full bg-[#1C1B18]">
              <img
                src={selectedItem.imageUrl}
                alt={selectedItem.judul}
                referrerPolicy="no-referrer"
                className="h-full w-full object-contain"
              />
            </div>
            <div className="p-5">
              <h2 className="font-serif text-xl font-bold text-[#1C1B18]">
                {selectedItem.judul}
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[#4A4740]">
                {selectedItem.deskripsi}
              </p>
              <p className="mt-3 text-xs text-[#6B675F]">
                Tanggal: {formatTanggal(selectedItem.tanggal, false)}
                <span className="mx-2" aria-hidden="true">·</span>
                Dokumentasi oleh {selectedItem.fotografer}
                <span className="mx-2" aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {selectedItem.jumlahFoto} arsip foto
                </span>
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
