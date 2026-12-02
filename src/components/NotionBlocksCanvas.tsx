import { useState } from 'react';
import {
  Archive,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  Image as ImageIcon,
  Megaphone,
  Plus,
  Trash2,
} from 'lucide-react';
import type {
  AcademicPeriod,
  ActivityItem,
  BlockType,
  ClassRoomItem,
  GalleryItem,
  KaldikItem,
  NotificationItem,
  NotionModuleBlock,
  PageId,
  PortalSettings,
  StudentAttendanceItem,
  StudentDisciplineItem,
} from '../types/portal';
import { formatRentangTanggal, formatTanggal, formatWaktuRelatif } from '../utils/formatters';
import { HomeAnalyticsDashboard } from './HomeAnalyticsDashboard';

interface NotionBlocksCanvasProps {
  settings: PortalSettings;
  selectedPeriod: AcademicPeriod;
  blocks: NotionModuleBlock[];
  activities: ActivityItem[];
  kaldik: KaldikItem[];
  gallery: GalleryItem[];
  notifications: NotificationItem[];
  attendance: StudentAttendanceItem[];
  disciplineRecords: StudentDisciplineItem[];
  classes: ClassRoomItem[];
  canAccessStaffMenus: boolean;
  isAdmin: boolean;
  onNavigate: (page: PageId) => void;
  onOpenNotifications: () => void;
  onQuickRegister: (activityId: string) => void;
  onSelectGalleryItem: (item: GalleryItem) => void;
  onUpdateBlock: (id: string, patch: Partial<NotionModuleBlock>) => Promise<void>;
  onAddBlock: (payload: Partial<NotionModuleBlock>) => Promise<void>;
  onReorderBlocks: (orderedIds: string[]) => Promise<void>;
  onDeleteBlock: (id: string) => Promise<void>;
}

const SLASH_OPTIONS: { type: BlockType; label: string; desc: string }[] = [
  {
    type: 'callout',
    label: 'Blok Pengumuman (Callout)',
    desc: 'Kotak sorotan informasi penting untuk warga sekolah',
  },
  {
    type: 'heading',
    label: 'Sub-Judul Bagian',
    desc: 'Pemisah judul baru di halaman beranda',
  },
  {
    type: 'text',
    label: 'Paragraf Teks',
    desc: 'Catatan atau panduan kegiatan sekolah',
  },
  {
    type: 'checklist',
    label: 'Daftar Periksa (To-Do)',
    desc: 'Daftar tugas interaktif bagi siswa & orang tua',
  },
  {
    type: 'registration_cta',
    label: 'Kartu Ajak Pendaftaran',
    desc: 'Tautan cepat menuju formulir pendaftaran daring',
  },
  {
    type: 'divider',
    label: 'Garis Pemisah',
    desc: 'Pembatas tipis antar bagian halaman',
  },
];

export function NotionBlocksCanvas({
  settings,
  selectedPeriod,
  blocks,
  activities,
  kaldik,
  gallery,
  notifications,
  attendance,
  disciplineRecords,
  classes,
  canAccessStaffMenus,
  isAdmin,
  onNavigate,
  onOpenNotifications,
  onQuickRegister,
  onSelectGalleryItem,
  onUpdateBlock,
  onAddBlock,
  onReorderBlocks,
  onDeleteBlock,
}: NotionBlocksCanvasProps) {
  const [editingBlockId, setEditingBlockId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [editTone, setEditTone] = useState<NotionModuleBlock['tone']>('neutral');
  const [showSlashMenu, setShowSlashMenu] = useState(false);
  const [newChecklistText, setNewChecklistText] = useState<Record<string, string>>({});
  const [coverFailed, setCoverFailed] = useState(false);

  const isArchived = selectedPeriod.status === 'Arsip';
  const sortedBlocks = [...blocks].sort((a, b) => a.order - b.order);
  const heroAnnouncement = sortedBlocks.find((b) => b.type === 'callout') || null;
  const visibleBlocks = (isAdmin ? sortedBlocks : sortedBlocks.filter((b) => b.visible)).filter(
    (b) => b.id !== heroAnnouncement?.id
  );

  const highlightedActivities = activities.slice(0, 4);
  const upcomingKaldik = kaldik.slice(0, 5);
  const previewGallery = gallery.slice(0, 3);
  const latestNotices = notifications.slice(0, 3);

  function startEdit(block: NotionModuleBlock) {
    setEditingBlockId(block.id);
    setEditTitle(block.title);
    setEditContent(block.content);
    setEditTone(block.tone);
  }

  async function saveEdit(blockId: string) {
    await onUpdateBlock(blockId, {
      title: editTitle,
      content: editContent,
      tone: editTone,
    });
    setEditingBlockId(null);
  }

  async function moveBlock(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= sortedBlocks.length) return;
    const copy = [...sortedBlocks];
    const [removed] = copy.splice(index, 1);
    copy.splice(target, 0, removed);
    await onReorderBlocks(copy.map((b) => b.id));
  }

  async function toggleChecklistItem(block: NotionModuleBlock, itemId: string) {
    const updatedItems = (block.items || []).map((it) =>
      it.id === itemId ? { ...it, checked: !it.checked } : it
    );
    await onUpdateBlock(block.id, { items: updatedItems });
  }

  async function addChecklistItem(block: NotionModuleBlock) {
    const text = (newChecklistText[block.id] || '').trim();
    if (!text) return;
    const updatedItems = [
      ...(block.items || []),
      { id: `chk-${Date.now().toString(36)}`, text, checked: false },
    ];
    await onUpdateBlock(block.id, { items: updatedItems });
    setNewChecklistText((prev) => ({ ...prev, [block.id]: '' }));
  }

  function getCalloutBg(tone: NotionModuleBlock['tone']): string {
    switch (tone) {
      case 'amber':
        return 'border-[#E9D8B4] bg-[#FCF8EE]';
      case 'teal':
        return 'border-[#BFE0DA] bg-[#F2F9F7]';
      case 'slate':
        return 'border-[#D6D9DF] bg-[#F5F6F8]';
      case 'neutral':
      default:
        return 'border-[#E7E5E0] bg-[#F6F5F2]';
    }
  }

  return (
    <div className="mx-auto max-w-5xl pb-16">
      {/* Notion Page Cover Banner */}
      <div className="relative h-48 w-full overflow-hidden rounded-xl border border-[#E7E5E0] bg-[#EAE7DF] sm:h-60">
        {!coverFailed ? (
          <img
            src={settings.coverImage}
            alt={`Lingkungan Kampus ${settings.schoolName}`}
            referrerPolicy="no-referrer"
            onError={() => setCoverFailed(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#EDEAE2] to-[#DCD7CC] text-[#4A4740]">
            <div className="text-center">
              <ImageIcon className="mx-auto h-8 w-8 opacity-60" />
              <p className="mt-2 text-sm font-medium">{settings.schoolName}</p>
            </div>
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-5 sm:p-7">
          <p className="text-xs font-medium text-white/90">
            Tahun Ajaran {selectedPeriod.tahunAjaran}
            <span className="mx-2" aria-hidden="true">·</span>
            Semester {selectedPeriod.semester}
            <span className="mx-2" aria-hidden="true">·</span>
            Status {selectedPeriod.status}
          </p>
          <h1 className="mt-1 font-serif text-2xl font-bold tracking-tight text-white sm:text-3xl">
            {settings.schoolName}
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-white/90">{settings.motto}</p>
        </div>
      </div>

      {/* Archive Read-Only Notice */}
      {isArchived && (
        <div className="mt-4 flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50/70 p-4 text-amber-950">
          <Archive className="mt-0.5 h-4 w-4 shrink-0 text-amber-800" />
          <div className="text-xs leading-relaxed">
            <p className="font-semibold">
              Mode Arsip: Tahun Ajaran {selectedPeriod.tahunAjaran} - Semester{' '}
              {selectedPeriod.semester}
            </p>
            <p className="mt-0.5 text-amber-900">
              Periode ini berstatus Arsip. Jadwal Kaldik, daftar kegiatan, rekap pendaftar,
              dan galeri kegiatan tetap dapat diakses oleh siswa, orang tua, dan staf,
              sedangkan formulir pendaftaran daring dikunci (hanya-baca).
            </p>
          </div>
        </div>
      )}

      {/* Featured Announcement Board Directly Below Main Poster */}
      {heroAnnouncement && (heroAnnouncement.visible || isAdmin) && (
        <section
          className={`mt-5 rounded-xl border p-5 sm:p-6 transition-opacity ${getCalloutBg(
            heroAnnouncement.tone
          )} ${!heroAnnouncement.visible ? 'opacity-60' : ''}`}
        >
          {editingBlockId === heroAnnouncement.id ? (
            <div className="rounded-lg border border-[#1C1B18] bg-white p-4 space-y-3">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#6B675F]">
                    Judul Pengumuman Utama
                  </label>
                  <input
                    type="text"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 text-sm text-[#1C1B18]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#6B675F]">
                    Nuansa Latar
                  </label>
                  <select
                    value={editTone}
                    onChange={(e) =>
                      setEditTone(e.target.value as NotionModuleBlock['tone'])
                    }
                    className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 text-sm text-[#1C1B18]"
                  >
                    <option value="amber">Hangat (Sorotan)</option>
                    <option value="teal">Hijau Akademik</option>
                    <option value="neutral">Netral Kertas</option>
                    <option value="slate">Abu Profesional</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#6B675F]">
                  Isi Pengumuman
                </label>
                <textarea
                  rows={3}
                  value={editContent}
                  onChange={(e) => setEditContent(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 text-sm text-[#1C1B18]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingBlockId(null)}
                  className="rounded-md border border-[#D6D3CB] px-3.5 py-1.5 text-xs font-medium text-[#4A4740] hover:bg-[#F4F3F0]"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => saveEdit(heroAnnouncement.id)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#33312C]"
                >
                  <Check className="h-3.5 w-3.5" />
                  Simpan Pengumuman
                </button>
              </div>
            </div>
          ) : (
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="flex flex-col justify-between lg:col-span-7">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#4A4740]">
                      <Megaphone className="h-4 w-4 shrink-0 text-[#1C1B18]" />
                      <span>
                        Pengumuman Resmi · {settings.schoolName}
                        {!heroAnnouncement.visible && ' (Tersembunyi)'}
                      </span>
                    </div>
                    {isAdmin && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateBlock(heroAnnouncement.id, {
                              visible: !heroAnnouncement.visible,
                            })
                          }
                          className="rounded border border-[#D6D3CB] bg-white/80 px-2 py-1 text-[11px] font-medium text-[#4A4740] hover:bg-white"
                        >
                          {heroAnnouncement.visible ? 'Sembunyikan' : 'Tampilkan'}
                        </button>
                        <button
                          type="button"
                          onClick={() => startEdit(heroAnnouncement)}
                          className="inline-flex items-center gap-1 rounded border border-[#D6D3CB] bg-white/80 px-2.5 py-1 text-[11px] font-medium text-[#1C1B18] hover:bg-white"
                        >
                          <Edit3 className="h-3 w-3" />
                          Sunting
                        </button>
                      </div>
                    )}
                  </div>

                  <h2 className="mt-2.5 font-serif text-xl font-bold tracking-tight text-[#1C1B18] sm:text-2xl">
                    {heroAnnouncement.title}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-[#3F3C36]">
                    {heroAnnouncement.content}
                  </p>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-black/10 pt-3">
                  <button
                    type="button"
                    onClick={onOpenNotifications}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1C1B18] hover:underline whitespace-nowrap"
                  >
                    Buka Semua Pengumuman
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('tabel-kegiatan')}
                    className="text-xs font-semibold text-teal-800 hover:underline whitespace-nowrap"
                  >
                    Lihat Jadwal Kegiatan →
                  </button>
                </div>
              </div>

              {/* Latest Real-Time Notice Feed */}
              <div className="rounded-lg border border-black/10 bg-white/80 p-4 lg:col-span-5">
                <div className="flex items-center justify-between border-b border-[#E7E5E0] pb-2">
                  <p className="text-xs font-semibold text-[#1C1B18]">
                    Siaran &amp; Info Terkini
                  </p>
                  <span className="font-mono text-[11px] text-[#6B675F] tabular-nums">
                    {latestNotices.length} terbaru
                  </span>
                </div>
                {latestNotices.length === 0 ? (
                  <p className="py-4 text-xs text-[#6B675F]">
                    Belum ada pengumuman terbaru pada periode ini.
                  </p>
                ) : (
                  <div className="divide-y divide-[#E7E5E0]">
                    {latestNotices.map((notice) => (
                      <button
                        key={notice.id}
                        type="button"
                        onClick={onOpenNotifications}
                        className="block w-full py-2.5 text-left transition-colors hover:bg-[#FAF9F7]/80"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] text-[#6B675F]">
                          <span className="truncate font-medium text-teal-800">
                            {notice.targetAudience}
                          </span>
                          <span className="font-mono tabular-nums shrink-0">
                            {formatWaktuRelatif(notice.createdAt)}
                          </span>
                        </div>
                        <p className="mt-0.5 line-clamp-1 text-xs font-semibold text-[#1C1B18]">
                          {notice.judul}
                        </p>
                        <p className="mt-0.5 line-clamp-1 text-[11px] text-[#4A4740]">
                          {notice.pesan}
                        </p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Quick Action Strip */}
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigate('tabel-kegiatan')}
          className="rounded-lg border border-[#E7E5E0] bg-white p-4 text-left transition-colors hover:border-[#C9C5BA]"
        >
          <p className="text-xs text-[#6B675F]">Program Periode Ini</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#1C1B18] tabular-nums">
            {activities.length}
          </p>
          <p className="mt-1 text-xs font-medium text-teal-700">Buka Tabel Kegiatan →</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('pendaftaran')}
          className="rounded-lg border border-[#E7E5E0] bg-white p-4 text-left transition-colors hover:border-[#C9C5BA]"
        >
          <p className="text-xs text-[#6B675F]">
            {isArchived ? 'Pendaftaran Ditutup' : 'Pendaftaran Dibuka'}
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#1C1B18] tabular-nums">
            {isArchived
              ? 0
              : activities.filter((a) => a.status === 'Pendaftaran Dibuka').length}
          </p>
          <p className="mt-1 text-xs font-medium text-teal-700">
            {isArchived ? 'Lihat Rekap Arsip →' : 'Daftar Daring →'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('kaldik')}
          className="rounded-lg border border-[#E7E5E0] bg-white p-4 text-left transition-colors hover:border-[#C9C5BA]"
        >
          <p className="text-xs text-[#6B675F]">Agenda Kaldik</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#1C1B18] tabular-nums">
            {kaldik.length}
          </p>
          <p className="mt-1 text-xs font-medium text-teal-700">Lihat Kalender →</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('galeri')}
          className="rounded-lg border border-[#E7E5E0] bg-white p-4 text-left transition-colors hover:border-[#C9C5BA]"
        >
          <p className="text-xs text-[#6B675F]">Album Galeri Kegiatan</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#1C1B18] tabular-nums">
            {gallery.length}
          </p>
          <p className="mt-1 text-xs font-medium text-teal-700">Akses Orang Tua & Staf →</p>
        </button>
      </div>

      {/* Interactive D3.js Data Visualization Dashboard (Attendance & Per-Class Discipline) */}
      <HomeAnalyticsDashboard
        selectedPeriod={selectedPeriod}
        attendance={attendance}
        disciplineRecords={disciplineRecords}
        classes={classes}
        canAccessStaffMenus={canAccessStaffMenus}
        onNavigate={onNavigate}
      />

      {/* Modular Notion Blocks List */}
      <div className="mt-8 space-y-6">
        {visibleBlocks.map((block) => {
          const globalIndex = sortedBlocks.findIndex((b) => b.id === block.id);
          const isEditing = editingBlockId === block.id;

          return (
            <section
              key={block.id}
              className={`group relative rounded-xl transition-opacity ${
                !block.visible ? 'opacity-55' : ''
              }`}
            >
              {isAdmin && (
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-[#D6D3CB] bg-[#F4F3F0] px-3 py-1.5 text-xs">
                  <span className="font-medium text-[#4A4740]">
                    Modul: {block.title || block.type}
                    {!block.visible && ' (Disembunyikan dari siswa)'}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => moveBlock(globalIndex, -1)}
                      disabled={globalIndex === 0}
                      className="rounded p-1.5 text-[#4A4740] hover:bg-white disabled:opacity-30"
                      title="Geser ke atas"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveBlock(globalIndex, 1)}
                      disabled={globalIndex === sortedBlocks.length - 1}
                      className="rounded p-1.5 text-[#4A4740] hover:bg-white disabled:opacity-30"
                      title="Geser ke bawah"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateBlock(block.id, { visible: !block.visible })}
                      className="rounded p-1.5 text-[#4A4740] hover:bg-white"
                      title={block.visible ? 'Sembunyikan modul' : 'Tampilkan modul'}
                    >
                      {block.visible ? (
                        <Eye className="h-3.5 w-3.5" />
                      ) : (
                        <EyeOff className="h-3.5 w-3.5" />
                      )}
                    </button>
                    {block.type !== 'divider' && (
                      <button
                        type="button"
                        onClick={() => (isEditing ? setEditingBlockId(null) : startEdit(block))}
                        className="rounded p-1.5 text-[#4A4740] hover:bg-white"
                        title="Sunting teks modul"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteBlock(block.id)}
                      className="rounded p-1.5 text-rose-700 hover:bg-white"
                      title="Hapus blok modul"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {isEditing ? (
                <div className="rounded-xl border border-[#1C1B18] bg-white p-5 space-y-3">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-[#6B675F]">
                        Judul Blok Modul
                      </label>
                      <input
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 text-sm text-[#1C1B18]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#6B675F]">
                        Nuansa Latar
                      </label>
                      <select
                        value={editTone}
                        onChange={(e) =>
                          setEditTone(e.target.value as NotionModuleBlock['tone'])
                        }
                        className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 text-sm text-[#1C1B18]"
                      >
                        <option value="neutral">Netral Kertas</option>
                        <option value="amber">Hangat (Sorotan)</option>
                        <option value="teal">Hijau Akademik</option>
                        <option value="slate">Abu Profesional</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#6B675F]">
                      Isi Konten / Deskripsi
                    </label>
                    <textarea
                      rows={3}
                      value={editContent}
                      onChange={(e) => setEditContent(e.target.value)}
                      className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 text-sm text-[#1C1B18]"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingBlockId(null)}
                      className="rounded-md border border-[#D6D3CB] px-3.5 py-1.5 text-xs font-medium text-[#4A4740] hover:bg-[#F4F3F0]"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      onClick={() => saveEdit(block.id)}
                      className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#33312C]"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Simpan Blok
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {block.type === 'callout' && (
                    <div className={`rounded-xl border p-5 ${getCalloutBg(block.tone)}`}>
                      <div className="flex items-start gap-3">
                        <Megaphone className="mt-0.5 h-5 w-5 shrink-0 text-[#4A4740]" />
                        <div>
                          <h2 className="text-base font-semibold text-[#1C1B18]">
                            {block.title}
                          </h2>
                          <p className="mt-1.5 text-sm leading-relaxed text-[#3F3C36]">
                            {block.content}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {block.type === 'heading' && (
                    <div className="pt-2">
                      <h2 className="font-serif text-xl font-bold text-[#1C1B18]">
                        {block.title}
                      </h2>
                      {block.content && (
                        <p className="mt-1 text-sm text-[#6B675F]">{block.content}</p>
                      )}
                    </div>
                  )}

                  {block.type === 'text' && (
                    <div className="rounded-xl border border-[#E7E5E0] bg-white p-5">
                      <div className="flex items-start gap-3">
                        <FileText className="mt-0.5 h-4 w-4 shrink-0 text-[#6B675F]" />
                        <div>
                          <h3 className="text-sm font-semibold text-[#1C1B18]">
                            {block.title}
                          </h3>
                          <p className="mt-1.5 text-sm leading-relaxed text-[#4A4740]">
                            {block.content}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {block.type === 'divider' && (
                    <div className="py-2">
                      <hr className="border-[#E7E5E0]" />
                    </div>
                  )}

                  {block.type === 'registration_cta' && (
                    <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#E7E5E0] bg-white p-6 sm:flex-row sm:items-center">
                      <div>
                        <h3 className="text-base font-semibold text-[#1C1B18]">
                          {block.title}
                        </h3>
                        <p className="mt-1 text-sm text-[#4A4740]">{block.content}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onNavigate('pendaftaran')}
                        className="inline-flex items-center gap-2 rounded-md bg-[#1C1B18] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#33312C] whitespace-nowrap shrink-0"
                      >
                        {isArchived ? 'Lihat Rekap Pendaftaran' : 'Buka Formulir Pendaftaran'}
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </div>
                  )}

                  {block.type === 'kaldik_summary' && (
                    <div className="rounded-xl border border-[#E7E5E0] bg-white p-5 sm:p-6">
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7E5E0] pb-4">
                        <div>
                          <h2 className="text-lg font-semibold text-[#1C1B18]">
                            {block.title}
                          </h2>
                          <p className="mt-0.5 text-xs text-[#6B675F]">
                            {selectedPeriod.tahunAjaran} · Semester {selectedPeriod.semester}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onNavigate('kaldik')}
                          className="text-xs font-semibold text-teal-700 hover:underline whitespace-nowrap shrink-0"
                        >
                          Buka Kalender Lengkap →
                        </button>
                      </div>
                      {upcomingKaldik.length === 0 ? (
                        <p className="py-6 text-center text-xs text-[#6B675F]">
                          Belum ada agenda Kaldik yang dicatat untuk periode{' '}
                          {selectedPeriod.tahunAjaran} - {selectedPeriod.semester}.
                        </p>
                      ) : (
                        <div className="divide-y divide-[#E7E5E0]">
                          {upcomingKaldik.map((item) => (
                            <div
                              key={item.id}
                              className="flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-center"
                            >
                              <div className="min-w-0">
                                <p className="text-sm font-medium text-[#1C1B18]">
                                  {item.judul}
                                </p>
                                <p className="mt-0.5 text-xs text-[#6B675F]">
                                  {item.kategori}
                                  <span className="mx-1.5" aria-hidden="true">·</span>
                                  {item.untukSiapa}
                                </p>
                              </div>
                              <span className="font-mono text-xs font-medium text-[#4A4740] tabular-nums whitespace-nowrap shrink-0">
                                {formatRentangTanggal(item.tanggalMulai, item.tanggalSelesai)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {block.type === 'schedule_highlight' && (
                    <div className="rounded-xl border border-[#E7E5E0] bg-white p-5 sm:p-6">
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7E5E0] pb-4">
                        <div>
                          <h2 className="text-lg font-semibold text-[#1C1B18]">
                            {block.title}
                          </h2>
                          <p className="mt-0.5 text-xs text-[#6B675F]">
                            {selectedPeriod.tahunAjaran} · Semester {selectedPeriod.semester} (
                            {selectedPeriod.status})
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onNavigate('tabel-kegiatan')}
                          className="text-xs font-semibold text-teal-700 hover:underline whitespace-nowrap shrink-0"
                        >
                          Lihat Semua Tabel Kegiatan →
                        </button>
                      </div>
                      {highlightedActivities.length === 0 ? (
                        <p className="py-8 text-center text-xs text-[#6B675F]">
                          Belum ada kegiatan terjadwal pada periode {selectedPeriod.tahunAjaran}{' '}
                          - {selectedPeriod.semester}. Admin dapat menyalin agenda rutin melalui
                          menu Kelola Modul & TA.
                        </p>
                      ) : (
                        <div className="mt-4 grid gap-4 md:grid-cols-2">
                          {highlightedActivities.map((act) => {
                            const pct = Math.min(
                              100,
                              Math.round((act.terdaftar / act.kuota) * 100)
                            );
                            const canRegister =
                              !isArchived &&
                              act.status !== 'Kuota Penuh' &&
                              act.status !== 'Selesai';
                            return (
                              <div
                                key={act.id}
                                className="flex flex-col justify-between rounded-lg border border-[#E7E5E0] bg-[#FAF9F7] p-4"
                              >
                                <div>
                                  <div className="flex items-center justify-between gap-2 text-xs text-[#6B675F]">
                                    <span>{act.kategori}</span>
                                    <span className="font-mono tabular-nums">
                                      {formatRentangTanggal(
                                        act.tanggalMulai,
                                        act.tanggalSelesai
                                      )}
                                    </span>
                                  </div>
                                  <h3 className="mt-1.5 text-sm font-semibold text-[#1C1B18]">
                                    {act.nama}
                                  </h3>
                                  <p className="mt-1 text-xs text-[#4A4740]">
                                    {act.lokasi} · {act.waktu}
                                  </p>
                                </div>
                                <div className="mt-4">
                                  <div className="flex items-center justify-between text-xs text-[#6B675F]">
                                    <span>Kuota Peserta</span>
                                    <span className="font-mono tabular-nums text-[#1C1B18]">
                                      {act.terdaftar}/{act.kuota} terisi
                                    </span>
                                  </div>
                                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E7E5E0]">
                                    <div
                                      className="h-full bg-teal-700 transition-all"
                                      style={{ width: `${pct}%` }}
                                    />
                                  </div>
                                  <div className="mt-3 flex items-center justify-between gap-2">
                                    <span
                                      className={`text-xs font-medium ${
                                        isArchived ? 'text-stone-500' : 'text-emerald-700'
                                      }`}
                                    >
                                      {isArchived ? 'Arsip (Selesai)' : act.status}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => onQuickRegister(act.id)}
                                      disabled={!canRegister}
                                      className="rounded-md bg-[#1C1B18] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#33312C] disabled:opacity-40 whitespace-nowrap shrink-0"
                                    >
                                      {isArchived ? 'Terkunci' : 'Daftar Daring'}
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {block.type === 'checklist' && (
                    <div className="rounded-xl border border-[#E7E5E0] bg-white p-5 sm:p-6">
                      <h2 className="text-base font-semibold text-[#1C1B18]">
                        {block.title}
                      </h2>
                      {block.content && (
                        <p className="mt-0.5 text-xs text-[#6B675F]">{block.content}</p>
                      )}
                      <div className="mt-3 space-y-2">
                        {(block.items || []).map((item) => (
                          <label
                            key={item.id}
                            className="flex cursor-pointer items-start gap-2.5 rounded-md px-2 py-1.5 hover:bg-[#FAF9F7]"
                          >
                            <input
                              type="checkbox"
                              checked={item.checked}
                              onChange={() => toggleChecklistItem(block, item.id)}
                              className="mt-0.5 h-4 w-4 rounded border-[#C9C5BA] text-teal-700 focus:ring-teal-700"
                            />
                            <span
                              className={`text-sm ${
                                item.checked
                                  ? 'text-[#8C877D] line-through'
                                  : 'text-[#1C1B18]'
                              }`}
                            >
                              {item.text}
                            </span>
                          </label>
                        ))}
                      </div>
                      {isAdmin && (
                        <div className="mt-3 flex gap-2 border-t border-[#E7E5E0] pt-3">
                          <input
                            type="text"
                            value={newChecklistText[block.id] || ''}
                            onChange={(e) =>
                              setNewChecklistText((prev) => ({
                                ...prev,
                                [block.id]: e.target.value,
                              }))
                            }
                            placeholder="Tambah poin daftar periksa..."
                            className="flex-1 rounded-md border border-[#D6D3CB] px-3 py-1.5 text-xs text-[#1C1B18]"
                          />
                          <button
                            type="button"
                            onClick={() => addChecklistItem(block)}
                            className="rounded-md border border-[#D6D3CB] bg-[#FAF9F7] px-3 py-1.5 text-xs font-medium text-[#1C1B18] hover:bg-[#E7E5E0]"
                          >
                            Tambah
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {block.type === 'gallery_preview' && (
                    <div className="rounded-xl border border-[#E7E5E0] bg-white p-5 sm:p-6">
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7E5E0] pb-4">
                        <div>
                          <h2 className="text-lg font-semibold text-[#1C1B18]">
                            {block.title}
                          </h2>
                          <p className="mt-0.5 text-xs text-[#6B675F]">
                            Dokumentasi periode {selectedPeriod.tahunAjaran} · Semester{' '}
                            {selectedPeriod.semester}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onNavigate('galeri')}
                          className="text-xs font-semibold text-teal-700 hover:underline whitespace-nowrap shrink-0"
                        >
                          Buka Semua Galeri →
                        </button>
                      </div>
                      {previewGallery.length === 0 ? (
                        <p className="py-6 text-center text-xs text-[#6B675F]">
                          Belum ada album foto untuk periode {selectedPeriod.tahunAjaran} -{' '}
                          {selectedPeriod.semester}.
                        </p>
                      ) : (
                        <div className="mt-4 grid gap-4 sm:grid-cols-3">
                          {previewGallery.map((gal) => (
                            <button
                              key={gal.id}
                              type="button"
                              onClick={() => onSelectGalleryItem(gal)}
                              className="group/card overflow-hidden rounded-lg border border-[#E7E5E0] bg-[#FAF9F7] text-left transition-colors hover:border-[#C9C5BA]"
                            >
                              <div className="aspect-[4/3] w-full overflow-hidden bg-[#EAE7DF]">
                                <img
                                  src={gal.imageUrl}
                                  alt={gal.judul}
                                  referrerPolicy="no-referrer"
                                  className="h-full w-full object-cover transition-transform duration-300 group-hover/card:scale-[1.03]"
                                />
                              </div>
                              <div className="p-3.5">
                                <p className="text-xs text-[#6B675F]">
                                  {formatTanggal(gal.tanggal, true)}
                                  <span className="mx-1.5" aria-hidden="true">·</span>
                                  {gal.akses}
                                </p>
                                <p className="mt-1 line-clamp-2 text-sm font-semibold text-[#1C1B18]">
                                  {gal.judul}
                                </p>
                              </div>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </section>
          );
        })}
      </div>

      {/* Notion Slash-Menu Block Adder for Admin */}
      {isAdmin && (
        <div className="mt-8 border-t border-[#E7E5E0] pt-6">
          {!showSlashMenu ? (
            <button
              type="button"
              onClick={() => setShowSlashMenu(true)}
              className="inline-flex items-center gap-2 rounded-lg border border-dashed border-[#C9C5BA] bg-white px-4 py-2.5 text-sm font-medium text-[#4A4740] hover:border-[#1C1B18] hover:text-[#1C1B18]"
            >
              <Plus className="h-4 w-4" />
              Tambah Blok Modul Baru (Gaya Notion)
            </button>
          ) : (
            <div className="rounded-xl border border-[#D6D3CB] bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between border-b border-[#E7E5E0] pb-3">
                <p className="text-sm font-semibold text-[#1C1B18]">
                  Pilih Jenis Blok Modul
                </p>
                <button
                  type="button"
                  onClick={() => setShowSlashMenu(false)}
                  className="text-xs font-medium text-[#6B675F] hover:text-[#1C1B18]"
                >
                  Tutup
                </button>
              </div>
              <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {SLASH_OPTIONS.map((opt) => (
                  <button
                    key={opt.type}
                    type="button"
                    onClick={async () => {
                      await onAddBlock({
                        type: opt.type,
                        title: opt.label,
                        content: opt.desc,
                        tone: opt.type === 'callout' ? 'teal' : 'neutral',
                      });
                      setShowSlashMenu(false);
                    }}
                    className="rounded-lg border border-[#E7E5E0] bg-[#FAF9F7] p-3 text-left transition-colors hover:border-[#1C1B18] hover:bg-white"
                  >
                    <p className="text-xs font-semibold text-[#1C1B18]">{opt.label}</p>
                    <p className="mt-0.5 text-[11px] text-[#6B675F]">{opt.desc}</p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
