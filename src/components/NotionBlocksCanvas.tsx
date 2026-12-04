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
        return 'border-[#E9D8B4] dark:border-amber-800/80 bg-[#FCF8EE] dark:bg-amber-950/40';
      case 'teal':
        return 'border-[#BFE0DA] dark:border-teal-800/80 bg-[#F2F9F7] dark:bg-teal-950/45';
      case 'slate':
        return 'border-[#D6D9DF] dark:border-[#3A3833] bg-[#F5F6F8] dark:bg-[#252420]';
      case 'neutral':
      default:
        return 'border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F6F5F2] dark:bg-[#252420]';
    }
  }

  return (
    <div className="mx-auto max-w-5xl pb-16">
      {/* Notion Page Cover Banner */}
      <div className="relative h-48 w-full overflow-hidden rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#EAE7DF] dark:bg-[#252420] sm:h-60">
        {!coverFailed ? (
          <img
            src={settings.coverImage}
            alt={`Lingkungan Kampus ${settings.schoolName}`}
            referrerPolicy="no-referrer"
            onError={() => setCoverFailed(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#EDEAE2] to-[#DCD7CC] text-[#4A4740] dark:text-[#D5D2CA]">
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
        <div className="mt-4 flex items-start gap-3 rounded-xl border border-amber-300 dark:border-amber-700/80 bg-amber-50/70 dark:bg-amber-950/45 p-4 text-amber-950 dark:text-amber-200">
          <Archive className="mt-0.5 h-4 w-4 shrink-0 text-amber-800 dark:text-amber-300" />
          <div className="text-xs leading-relaxed">
            <p className="font-semibold">
              Mode Arsip: Tahun Ajaran {selectedPeriod.tahunAjaran} - Semester{' '}
              {selectedPeriod.semester}
            </p>
            <p className="mt-0.5 text-amber-900 dark:text-amber-200">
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
            <div className="rounded-lg border border-[#1C1B18] dark:border-[#E8E6DF] bg-white dark:bg-[#1B1B18] p-4 space-y-3">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                    Judul Pengumuman Utama
                  </label>
                  <input
                    type="text"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                    Nuansa Latar
                  </label>
                  <select
                    value={editTone}
                    onChange={(e) =>
                      setEditTone(e.target.value as NotionModuleBlock['tone'])
                    }
                    className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
                  >
                    <option value="amber">Hangat (Sorotan)</option>
                    <option value="teal">Hijau Akademik</option>
                    <option value="neutral">Netral Kertas</option>
                    <option value="slate">Abu Profesional</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                  Isi Pengumuman
                </label>
                <textarea
                  rows={3}
                  value={editContent}
                  onChange={(e) => setEditContent(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingBlockId(null)}
                  className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3.5 py-1.5 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => saveEdit(heroAnnouncement.id)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-3.5 py-1.5 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7]"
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
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#4A4740] dark:text-[#D5D2CA]">
                      <Megaphone className="h-4 w-4 shrink-0 text-[#1C1B18] dark:text-[#F3F2EE]" />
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
                          className="rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white/80 dark:bg-[#1B1B18]/80 px-2 py-1 text-[11px] font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:bg-white dark:hover:bg-[#1B1B18]"
                        >
                          {heroAnnouncement.visible ? 'Sembunyikan' : 'Tampilkan'}
                        </button>
                        <button
                          type="button"
                          onClick={() => startEdit(heroAnnouncement)}
                          className="inline-flex items-center gap-1 rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white/80 dark:bg-[#1B1B18]/80 px-2.5 py-1 text-[11px] font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-white dark:hover:bg-[#1B1B18]"
                        >
                          <Edit3 className="h-3 w-3" />
                          Sunting
                        </button>
                      </div>
                    )}
                  </div>

                  <h2 className="mt-2.5 font-serif text-xl font-bold tracking-tight text-[#1C1B18] dark:text-[#F3F2EE] sm:text-2xl">
                    {heroAnnouncement.title}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-[#3F3C36] dark:text-[#D5D2CA]">
                    {heroAnnouncement.content}
                  </p>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-black/10 dark:border-white/10 pt-3">
                  <button
                    type="button"
                    onClick={onOpenNotifications}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE] hover:underline whitespace-nowrap"
                  >
                    Buka Semua Pengumuman
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('tabel-kegiatan')}
                    className="text-xs font-semibold text-teal-800 dark:text-teal-300 hover:underline whitespace-nowrap"
                  >
                    Lihat Jadwal Kegiatan →
                  </button>
                </div>
              </div>

              {/* Latest Real-Time Notice Feed */}
              <div className="rounded-lg border border-black/10 dark:border-white/10 bg-white/80 dark:bg-[#1B1B18]/80 p-4 lg:col-span-5">
                <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-2">
                  <p className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    Siaran &amp; Info Terkini
                  </p>
                  <span className="font-mono text-[11px] text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                    {latestNotices.length} terbaru
                  </span>
                </div>
                {latestNotices.length === 0 ? (
                  <p className="py-4 text-xs text-[#6B675F] dark:text-[#A09C92]">
                    Belum ada pengumuman terbaru pada periode ini.
                  </p>
                ) : (
                  <div className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27]">
                    {latestNotices.map((notice) => (
                      <button
                        key={notice.id}
                        type="button"
                        onClick={onOpenNotifications}
                        className="block w-full py-2.5 text-left transition-colors hover:bg-[#FAF9F7]/80"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                          <span className="truncate font-medium text-teal-800 dark:text-teal-300">
                            {notice.targetAudience}
                          </span>
                          <span className="font-mono tabular-nums shrink-0">
                            {formatWaktuRelatif(notice.createdAt)}
                          </span>
                        </div>
                        <p className="mt-0.5 line-clamp-1 text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                          {notice.judul}
                        </p>
                        <p className="mt-0.5 line-clamp-1 text-[11px] text-[#4A4740] dark:text-[#D5D2CA]">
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
          className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4 text-left transition-colors hover:border-[#C9C5BA] dark:hover:border-[#4A4740]"
        >
          <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">Program Periode Ini</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
            {activities.length}
          </p>
          <p className="mt-1 text-xs font-medium text-teal-700 dark:text-teal-400">Buka Tabel Kegiatan →</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('pendaftaran')}
          className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4 text-left transition-colors hover:border-[#C9C5BA] dark:hover:border-[#4A4740]"
        >
          <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">
            {isArchived ? 'Pendaftaran Ditutup' : 'Pendaftaran Dibuka'}
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
            {isArchived
              ? 0
              : activities.filter((a) => a.status === 'Pendaftaran Dibuka').length}
          </p>
          <p className="mt-1 text-xs font-medium text-teal-700 dark:text-teal-400">
            {isArchived ? 'Lihat Rekap Arsip →' : 'Daftar Daring →'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('kaldik')}
          className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4 text-left transition-colors hover:border-[#C9C5BA] dark:hover:border-[#4A4740]"
        >
          <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">Agenda Kaldik</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
            {kaldik.length}
          </p>
          <p className="mt-1 text-xs font-medium text-teal-700 dark:text-teal-400">Lihat Kalender →</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('galeri')}
          className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4 text-left transition-colors hover:border-[#C9C5BA] dark:hover:border-[#4A4740]"
        >
          <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">Album Galeri Kegiatan</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
            {gallery.length}
          </p>
          <p className="mt-1 text-xs font-medium text-teal-700 dark:text-teal-400">Akses Orang Tua & Staf →</p>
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
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-[#D6D3CB] dark:border-[#3A3833] bg-[#F4F3F0] dark:bg-[#252420] px-3 py-1.5 text-xs">
                  <span className="font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                    Modul: {block.title || block.type}
                    {!block.visible && ' (Disembunyikan dari siswa)'}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => moveBlock(globalIndex, -1)}
                      disabled={globalIndex === 0}
                      className="rounded p-1.5 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-white dark:hover:bg-[#1B1B18] disabled:opacity-30"
                      title="Geser ke atas"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveBlock(globalIndex, 1)}
                      disabled={globalIndex === sortedBlocks.length - 1}
                      className="rounded p-1.5 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-white dark:hover:bg-[#1B1B18] disabled:opacity-30"
                      title="Geser ke bawah"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateBlock(block.id, { visible: !block.visible })}
                      className="rounded p-1.5 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-white dark:hover:bg-[#1B1B18]"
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
                        className="rounded p-1.5 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-white dark:hover:bg-[#1B1B18]"
                        title="Sunting teks modul"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteBlock(block.id)}
                      className="rounded p-1.5 text-rose-700 dark:text-rose-400 hover:bg-white dark:hover:bg-[#1B1B18]"
                      title="Hapus blok modul"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {isEditing ? (
                <div className="rounded-xl border border-[#1C1B18] dark:border-[#E8E6DF] bg-white dark:bg-[#1B1B18] p-5 space-y-3">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                        Judul Blok Modul
                      </label>
                      <input
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                        Nuansa Latar
                      </label>
                      <select
                        value={editTone}
                        onChange={(e) =>
                          setEditTone(e.target.value as NotionModuleBlock['tone'])
                        }
                        className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
                      >
                        <option value="neutral">Netral Kertas</option>
                        <option value="amber">Hangat (Sorotan)</option>
                        <option value="teal">Hijau Akademik</option>
                        <option value="slate">Abu Profesional</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                      Isi Konten / Deskripsi
                    </label>
                    <textarea
                      rows={3}
                      value={editContent}
                      onChange={(e) => setEditContent(e.target.value)}
                      className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingBlockId(null)}
                      className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3.5 py-1.5 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      onClick={() => saveEdit(block.id)}
                      className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-3.5 py-1.5 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7]"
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
                        <Megaphone className="mt-0.5 h-5 w-5 shrink-0 text-[#4A4740] dark:text-[#D5D2CA]" />
                        <div>
                          <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                            {block.title}
                          </h2>
                          <p className="mt-1.5 text-sm leading-relaxed text-[#3F3C36] dark:text-[#D5D2CA]">
                            {block.content}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {block.type === 'heading' && (
                    <div className="pt-2">
                      <h2 className="font-serif text-xl font-bold text-[#1C1B18] dark:text-[#F3F2EE]">
                        {block.title}
                      </h2>
                      {block.content && (
                        <p className="mt-1 text-sm text-[#6B675F] dark:text-[#A09C92]">{block.content}</p>
                      )}
                    </div>
                  )}

                  {block.type === 'text' && (
                    <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-5">
                      <div className="flex items-start gap-3">
                        <FileText className="mt-0.5 h-4 w-4 shrink-0 text-[#6B675F] dark:text-[#A09C92]" />
                        <div>
                          <h3 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                            {block.title}
                          </h3>
                          <p className="mt-1.5 text-sm leading-relaxed text-[#4A4740] dark:text-[#D5D2CA]">
                            {block.content}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {block.type === 'divider' && (
                    <div className="py-2">
                      <hr className="border-[#E7E5E0] dark:border-[#2C2B27]" />
                    </div>
                  )}

                  {block.type === 'registration_cta' && (
                    <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-6 sm:flex-row sm:items-center">
                      <div>
                        <h3 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                          {block.title}
                        </h3>
                        <p className="mt-1 text-sm text-[#4A4740] dark:text-[#D5D2CA]">{block.content}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onNavigate('pendaftaran')}
                        className="inline-flex items-center gap-2 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2.5 text-sm font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] whitespace-nowrap shrink-0"
                      >
                        {isArchived ? 'Lihat Rekap Pendaftaran' : 'Buka Formulir Pendaftaran'}
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </div>
                  )}

                  {block.type === 'kaldik_summary' && (
                    <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-5 sm:p-6">
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-4">
                        <div>
                          <h2 className="text-lg font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                            {block.title}
                          </h2>
                          <p className="mt-0.5 text-xs text-[#6B675F] dark:text-[#A09C92]">
                            {selectedPeriod.tahunAjaran} · Semester {selectedPeriod.semester}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onNavigate('kaldik')}
                          className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap shrink-0"
                        >
                          Buka Kalender Lengkap →
                        </button>
                      </div>
                      {upcomingKaldik.length === 0 ? (
                        <p className="py-6 text-center text-xs text-[#6B675F] dark:text-[#A09C92]">
                          Belum ada agenda Kaldik yang dicatat untuk periode{' '}
                          {selectedPeriod.tahunAjaran} - {selectedPeriod.semester}.
                        </p>
                      ) : (
                        <div className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27]">
                          {upcomingKaldik.map((item) => (
                            <div
                              key={item.id}
                              className="flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-center"
                            >
                              <div className="min-w-0">
                                <p className="text-sm font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                                  {item.judul}
                                </p>
                                <p className="mt-0.5 text-xs text-[#6B675F] dark:text-[#A09C92]">
                                  {item.kategori}
                                  <span className="mx-1.5" aria-hidden="true">·</span>
                                  {item.untukSiapa}
                                </p>
                              </div>
                              <span className="font-mono text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA] tabular-nums whitespace-nowrap shrink-0">
                                {formatRentangTanggal(item.tanggalMulai, item.tanggalSelesai)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {block.type === 'schedule_highlight' && (
                    <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-5 sm:p-6">
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-4">
                        <div>
                          <h2 className="text-lg font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                            {block.title}
                          </h2>
                          <p className="mt-0.5 text-xs text-[#6B675F] dark:text-[#A09C92]">
                            {selectedPeriod.tahunAjaran} · Semester {selectedPeriod.semester} (
                            {selectedPeriod.status})
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onNavigate('tabel-kegiatan')}
                          className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap shrink-0"
                        >
                          Lihat Semua Tabel Kegiatan →
                        </button>
                      </div>
                      {highlightedActivities.length === 0 ? (
                        <p className="py-8 text-center text-xs text-[#6B675F] dark:text-[#A09C92]">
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
                                className="flex flex-col justify-between rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] p-4"
                              >
                                <div>
                                  <div className="flex items-center justify-between gap-2 text-xs text-[#6B675F] dark:text-[#A09C92]">
                                    <span>{act.kategori}</span>
                                    <span className="font-mono tabular-nums">
                                      {formatRentangTanggal(
                                        act.tanggalMulai,
                                        act.tanggalSelesai
                                      )}
                                    </span>
                                  </div>
                                  <h3 className="mt-1.5 text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                                    {act.nama}
                                  </h3>
                                  <p className="mt-1 text-xs text-[#4A4740] dark:text-[#D5D2CA]">
                                    {act.lokasi} · {act.waktu}
                                  </p>
                                </div>
                                <div className="mt-4">
                                  <div className="flex items-center justify-between text-xs text-[#6B675F] dark:text-[#A09C92]">
                                    <span>Kuota Peserta</span>
                                    <span className="font-mono tabular-nums text-[#1C1B18] dark:text-[#F3F2EE]">
                                      {act.terdaftar}/{act.kuota} terisi
                                    </span>
                                  </div>
                                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E7E5E0] dark:bg-[#2C2B27]">
                                    <div
                                      className="h-full bg-teal-700 transition-all"
                                      style={{ width: `${pct}%` }}
                                    />
                                  </div>
                                  <div className="mt-3 flex items-center justify-between gap-2">
                                    <span
                                      className={`text-xs font-medium ${
                                        isArchived ? 'text-stone-500 dark:text-[#A09C92]' : 'text-emerald-700 dark:text-emerald-400'
                                      }`}
                                    >
                                      {isArchived ? 'Arsip (Selesai)' : act.status}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => onQuickRegister(act.id)}
                                      disabled={!canRegister}
                                      className="rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-3 py-1.5 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] disabled:opacity-40 whitespace-nowrap shrink-0"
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
                    <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-5 sm:p-6">
                      <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                        {block.title}
                      </h2>
                      {block.content && (
                        <p className="mt-0.5 text-xs text-[#6B675F] dark:text-[#A09C92]">{block.content}</p>
                      )}
                      <div className="mt-3 space-y-2">
                        {(block.items || []).map((item) => (
                          <label
                            key={item.id}
                            className="flex cursor-pointer items-start gap-2.5 rounded-md px-2 py-1.5 hover:bg-[#FAF9F7] dark:hover:bg-[#22211E]"
                          >
                            <input
                              type="checkbox"
                              checked={item.checked}
                              onChange={() => toggleChecklistItem(block, item.id)}
                              className="mt-0.5 h-4 w-4 rounded border-[#C9C5BA] dark:border-[#3A3833] text-teal-700 dark:text-teal-400 focus:ring-teal-700"
                            />
                            <span
                              className={`text-sm ${
                                item.checked
                                  ? 'text-[#8C877D] dark:text-[#A09C92] line-through'
                                  : 'text-[#1C1B18] dark:text-[#F3F2EE]'
                              }`}
                            >
                              {item.text}
                            </span>
                          </label>
                        ))}
                      </div>
                      {isAdmin && (
                        <div className="mt-3 flex gap-2 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-3">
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
                            className="flex-1 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-1.5 text-xs text-[#1C1B18] dark:text-[#F3F2EE]"
                          />
                          <button
                            type="button"
                            onClick={() => addChecklistItem(block)}
                            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] px-3 py-1.5 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#E7E5E0] dark:hover:bg-[#32302B]"
                          >
                            Tambah
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {block.type === 'gallery_preview' && (
                    <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-5 sm:p-6">
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-4">
                        <div>
                          <h2 className="text-lg font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                            {block.title}
                          </h2>
                          <p className="mt-0.5 text-xs text-[#6B675F] dark:text-[#A09C92]">
                            Dokumentasi periode {selectedPeriod.tahunAjaran} · Semester{' '}
                            {selectedPeriod.semester}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onNavigate('galeri')}
                          className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap shrink-0"
                        >
                          Buka Semua Galeri →
                        </button>
                      </div>
                      {previewGallery.length === 0 ? (
                        <p className="py-6 text-center text-xs text-[#6B675F] dark:text-[#A09C92]">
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
                              className="group/card overflow-hidden rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] text-left transition-colors hover:border-[#C9C5BA] dark:hover:border-[#4A4740]"
                            >
                              <div className="aspect-[4/3] w-full overflow-hidden bg-[#EAE7DF] dark:bg-[#252420]">
                                <img
                                  src={gal.imageUrl}
                                  alt={gal.judul}
                                  referrerPolicy="no-referrer"
                                  className="h-full w-full object-cover transition-transform duration-300 group-hover/card:scale-[1.03]"
                                />
                              </div>
                              <div className="p-3.5">
                                <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">
                                  {formatTanggal(gal.tanggal, true)}
                                  <span className="mx-1.5" aria-hidden="true">·</span>
                                  {gal.akses}
                                </p>
                                <p className="mt-1 line-clamp-2 text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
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
        <div className="mt-8 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-6">
          {!showSlashMenu ? (
            <button
              type="button"
              onClick={() => setShowSlashMenu(true)}
              className="inline-flex items-center gap-2 rounded-lg border border-dashed border-[#C9C5BA] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-4 py-2.5 text-sm font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:border-[#1C1B18] dark:hover:border-[#E8E6DF] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
            >
              <Plus className="h-4 w-4" />
              Tambah Blok Modul Baru (Gaya Notion)
            </button>
          ) : (
            <div className="rounded-xl border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] p-4 shadow-sm">
              <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
                <p className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Pilih Jenis Blok Modul
                </p>
                <button
                  type="button"
                  onClick={() => setShowSlashMenu(false)}
                  className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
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
                    className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] p-3 text-left transition-colors hover:border-[#1C1B18] dark:hover:border-[#E8E6DF] hover:bg-white dark:hover:bg-[#1B1B18]"
                  >
                    <p className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">{opt.label}</p>
                    <p className="mt-0.5 text-[11px] text-[#6B675F] dark:text-[#A09C92]">{opt.desc}</p>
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
