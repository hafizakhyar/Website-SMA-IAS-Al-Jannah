import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Award,
  Bell,
  BookMarked,
  BookOpen,
  BookOpenCheck,
  BookText,
  Briefcase,
  Building2,
  CalendarCheck2,
  CalendarDays,
  CalendarRange,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Compass,
  ContactRound,
  FileCheck2,
  FolderDown,
  GraduationCap,
  GripVertical,
  Handshake,
  Hash,
  HeartHandshake,
  Images,
  Landmark,
  Layers,
  LayoutGrid,
  Lock,
  Medal,
  MessageSquareText,
  Network,
  Newspaper,
  Presentation,
  RotateCcw,
  School,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Table2,
  Trophy,
  University,
  UserCheck,
  UserCog,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { AcademicPeriod, PageId, PortalSettings, UserRole } from '../types/portal';

interface NotionSidebarProps {
  settings: PortalSettings;
  academicPeriods: AcademicPeriod[];
  selectedPeriodId: string;
  onSelectPeriod: (periodId: string) => void;
  activePage: PageId;
  onSelectPage: (page: PageId) => void;
  role: UserRole;
  onRequestRoleChange: (role: UserRole) => void;
  unreadCount: number;
  onOpenNotifications: () => void;
  wsConnected: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  menuOrder?: PageId[];
  onUpdateMenuOrder?: (nextOrder: PageId[]) => Promise<void> | void;
  studentMenuOrder?: PageId[];
  onUpdateStudentMenuOrder?: (nextOrder: PageId[]) => Promise<void> | void;
}

type NavCategoryId =
  | 'utama'
  | 'kurikulum'
  | 'kesiswaan'
  | 'ptk'
  | 'humas'
  | 'sarana'
  | 'sistem';

interface NavCategoryMeta {
  id: Exclude<NavCategoryId, 'utama'>;
  label: string;
}

const NAV_CATEGORIES: NavCategoryMeta[] = [
  { id: 'kurikulum', label: 'KURIKULUM' },
  { id: 'kesiswaan', label: 'KESISWAAN' },
  { id: 'ptk', label: 'PTK & KEDINASAN' },
  { id: 'humas', label: 'HUMAS & KEMITRAAN' },
  { id: 'sarana', label: 'PROFIL, SARANA & ARSIP' },
  { id: 'sistem', label: 'ADMINISTRASI SISTEM' },
];

export const CATEGORY_LABEL_MAP: Record<NavCategoryId, string> = {
  utama: 'Utama',
  kurikulum: 'Kurikulum',
  kesiswaan: 'Kesiswaan',
  ptk: 'PTK & Kedinasan',
  humas: 'Humas & Kemitraan',
  sarana: 'Sarana Prasarana',
  sistem: 'Sistem',
};

export function sortNavItemsByOrder<T extends { id: PageId }>(
  items: T[],
  order?: PageId[]
): T[] {
  if (!order || order.length === 0) return items;
  const byId = new Map(items.map((item) => [item.id, item]));
  const result: T[] = [];
  for (const id of order) {
    const found = byId.get(id);
    if (found) {
      result.push(found);
      byId.delete(id);
    }
  }
  for (const rest of byId.values()) {
    result.push(rest);
  }
  return result;
}

export const NAV_ITEMS: {
  id: PageId;
  label: string;
  icon: typeof LayoutGrid;
  category: NavCategoryId;
  adminOnly?: boolean;
  guruOrAdminOnly?: boolean;
}[] = [
  // Utama
  { id: 'beranda', label: 'Beranda Modul', icon: LayoutGrid, category: 'utama' },

  // 1. Kurikulum
  { id: 'kaldik', label: 'Kalender Pendidikan', icon: CalendarDays, category: 'kurikulum' },
  { id: 'jadwal-pelajaran', label: 'Jadwal Pelajaran', icon: BookOpen, category: 'kurikulum' },
  { id: 'data-ujian', label: 'Data Ujian', icon: FileCheck2, category: 'kurikulum' },
  { id: 'data-pm', label: 'Data PM', icon: BookOpenCheck, category: 'kurikulum' },
  { id: 'data-kampus', label: 'Data Kampus', icon: University, category: 'kurikulum' },
  {
    id: 'presentasi-kampus',
    label: 'Data Presentasi Kampus',
    icon: Presentation,
    category: 'kurikulum',
  },
  {
    id: 'data-pelajaran',
    label: 'Data Pelajaran',
    icon: BookText,
    category: 'kurikulum',
    guruOrAdminOnly: true,
  },
  {
    id: 'data-kelas',
    label: 'Data Kelas',
    icon: School,
    category: 'kurikulum',
    guruOrAdminOnly: true,
  },
  { id: 'tahsin-tahfiz', label: 'Data Tahfiz', icon: BookMarked, category: 'kurikulum' },
  {
    id: 'galeri-pembelajaran',
    label: 'Galeri Pembelajaran',
    icon: Layers,
    category: 'kurikulum',
  },

  // 2. Kesiswaan
  {
    id: 'data-opd',
    label: 'Data OPD',
    icon: UserPlus,
    category: 'kesiswaan',
    guruOrAdminOnly: true,
  },
  {
    id: 'data-siswa',
    label: 'Data Siswa',
    icon: UserCheck,
    category: 'kesiswaan',
    guruOrAdminOnly: true,
  },
  {
    id: 'data-pindahan',
    label: 'Data Pindahan',
    icon: ArrowLeftRight,
    category: 'kesiswaan',
    guruOrAdminOnly: true,
  },
  {
    id: 'profil-siswa',
    label: 'Profil Siswa',
    icon: ContactRound,
    category: 'kesiswaan',
    guruOrAdminOnly: true,
  },
  { id: 'data-alumni', label: 'Data Alumni', icon: Users, category: 'kesiswaan' },
  {
    id: 'kehadiran-siswa',
    label: 'Data Kehadiran',
    icon: CalendarCheck2,
    category: 'kesiswaan',
    guruOrAdminOnly: true,
  },
  {
    id: 'catatan-kedisiplinan',
    label: 'Catatan Kedisiplinan',
    icon: ShieldAlert,
    category: 'kesiswaan',
    guruOrAdminOnly: true,
  },
  {
    id: 'bimbingan-konseling',
    label: 'Bimbingan Konseling',
    icon: HeartHandshake,
    category: 'kesiswaan',
  },
  { id: 'data-osis', label: 'Data OSIS', icon: ShieldCheck, category: 'kesiswaan' },
  {
    id: 'data-ekskul',
    label: 'Data Ekskul',
    icon: Compass,
    category: 'kesiswaan',
    guruOrAdminOnly: true,
  },
  { id: 'data-kompetisi', label: 'Data Kompetisi', icon: Medal, category: 'kesiswaan' },
  {
    id: 'prestasi-siswa',
    label: 'Data Prestasi',
    icon: Trophy,
    category: 'kesiswaan',
    guruOrAdminOnly: true,
  },
  { id: 'tabel-kegiatan', label: 'Jadwal Kegiatan', icon: Table2, category: 'kesiswaan' },
  { id: 'pendaftaran', label: 'Pendaftaran Daring', icon: ClipboardCheck, category: 'kesiswaan' },

  // 3. PTK & Kedinasan
  {
    id: 'kalender-diknas',
    label: 'Kalender Diknas',
    icon: CalendarRange,
    category: 'ptk',
    guruOrAdminOnly: true,
  },
  {
    id: 'info-dinas',
    label: 'Info Dinas Pendidikan',
    icon: Newspaper,
    category: 'ptk',
  },
  {
    id: 'data-guru',
    label: 'Data Guru & Staf',
    icon: UserCog,
    category: 'ptk',
    guruOrAdminOnly: true,
  },
  {
    id: 'data-pelatihan-guru',
    label: 'Data Pelatihan Guru',
    icon: Award,
    category: 'ptk',
    guruOrAdminOnly: true,
  },
  {
    id: 'data-rapat-guru',
    label: 'Data Rapat Guru',
    icon: MessageSquareText,
    category: 'ptk',
    guruOrAdminOnly: true,
  },
  {
    id: 'data-mgmp',
    label: 'Data MGMP',
    icon: Network,
    category: 'ptk',
    guruOrAdminOnly: true,
  },

  // 4. Humas & Kemitraan
  {
    id: 'data-magang',
    label: 'Data Magang',
    icon: Briefcase,
    category: 'humas',
    guruOrAdminOnly: true,
  },
  {
    id: 'data-kerja-sama',
    label: 'Data Kerja Sama',
    icon: Handshake,
    category: 'humas',
    guruOrAdminOnly: true,
  },

  // 5. Profil, Sarana Prasarana & Arsip
  { id: 'profil-sekolah', label: 'Profil Sekolah', icon: Landmark, category: 'sarana' },
  { id: 'fasilitas-sekolah', label: 'Fasilitas Sekolah', icon: Building2, category: 'sarana' },
  { id: 'galeri', label: 'Galeri Kegiatan', icon: Images, category: 'sarana' },
  { id: 'unduh-arsip', label: 'Unduh Arsip', icon: FolderDown, category: 'sarana' },

  // 6. Administrasi Sistem
  {
    id: 'menu-kode',
    label: 'Menu Kode',
    icon: Hash,
    category: 'sistem',
    adminOnly: true,
  },
  {
    id: 'admin-modul',
    label: 'Kelola Modul & TA',
    icon: SlidersHorizontal,
    category: 'sistem',
    adminOnly: true,
  },
];

const ROLE_OPTIONS: { id: UserRole; label: string; desc: string }[] = [
  { id: 'siswa', label: 'Siswa', desc: 'Lihat jadwal, kompetisi & tahsin' },
  { id: 'guru', label: 'Guru', desc: 'Kelola siswa, profil & cetak' },
  { id: 'orangtua', label: 'Orang Tua & Staf', desc: 'Pantau kaldik, tahsin & galeri' },
  { id: 'admin', label: 'Admin Sekolah', desc: 'Sunting modul, menu & TA' },
];

export function NotionSidebar({
  settings,
  academicPeriods,
  selectedPeriodId,
  onSelectPeriod,
  activePage,
  onSelectPage,
  role,
  onRequestRoleChange,
  unreadCount,
  onOpenNotifications,
  wsConnected,
  mobileOpen,
  onCloseMobile,
  menuOrder,
  onUpdateMenuOrder,
  studentMenuOrder,
  onUpdateStudentMenuOrder,
}: NotionSidebarProps) {
  const isAdmin = role === 'admin';
  const isGuruOrAdmin = role === 'admin' || role === 'guru';
  const [reorderMode, setReorderMode] = useState(false);
  const [reorderTarget, setReorderTarget] = useState<'portal' | 'siswa'>('siswa');
  const [draggedPageId, setDraggedPageId] = useState<PageId | null>(null);
  const [collapsedCategories, setCollapsedCategories] = useState<
    Partial<Record<Exclude<NavCategoryId, 'utama'>, boolean>>
  >({});

  const currentPeriod =
    academicPeriods.find((p) => p.id === selectedPeriodId) || academicPeriods[0];

  const effectivePortalOrder =
    menuOrder && menuOrder.length > 0 ? menuOrder : settings.menuOrder;
  const effectiveStudentOrder =
    studentMenuOrder && studentMenuOrder.length > 0
      ? studentMenuOrder
      : settings.studentMenuOrder;

  const orderedNavItems = useMemo(() => {
    const activeOrder =
      role === 'siswa'
        ? effectiveStudentOrder && effectiveStudentOrder.length > 0
          ? effectiveStudentOrder
          : effectivePortalOrder
        : effectivePortalOrder;
    return sortNavItemsByOrder(NAV_ITEMS, activeOrder);
  }, [role, effectivePortalOrder, effectiveStudentOrder]);

  const visibleNavItems = useMemo(
    () =>
      orderedNavItems.filter(
        (item) => (!item.adminOnly || isAdmin) && (!item.guruOrAdminOnly || isGuruOrAdmin)
      ),
    [orderedNavItems, isAdmin, isGuruOrAdmin]
  );

  const studentNavItems = useMemo(() => {
    const baseStudentItems = NAV_ITEMS.filter(
      (item) => !item.adminOnly && !item.guruOrAdminOnly
    );
    const activeStudentListOrder =
      effectiveStudentOrder && effectiveStudentOrder.length > 0
        ? effectiveStudentOrder
        : effectivePortalOrder;
    return sortNavItemsByOrder(baseStudentItems, activeStudentListOrder);
  }, [effectiveStudentOrder, effectivePortalOrder]);

  const reorderListItems =
    reorderTarget === 'siswa' ? studentNavItems : visibleNavItems;

  const groupedCategories = useMemo(() => {
    const overviewItems = visibleNavItems.filter((item) => item.category === 'utama');
    const sections = NAV_CATEGORIES.map((cat) => ({
      ...cat,
      items: visibleNavItems.filter((item) => item.category === cat.id),
    })).filter((section) => section.items.length > 0);
    return { overviewItems, sections };
  }, [visibleNavItems]);

  function toggleCategory(catId: Exclude<NavCategoryId, 'utama'>) {
    setCollapsedCategories((prev) => ({
      ...prev,
      [catId]: !prev[catId],
    }));
  }

  function commitOrder(nextIds: PageId[]) {
    if (reorderTarget === 'siswa') {
      if (!onUpdateStudentMenuOrder) return;
      void onUpdateStudentMenuOrder(nextIds);
      return;
    }
    if (!onUpdateMenuOrder) return;
    void onUpdateMenuOrder(nextIds);
  }

  function handleMoveItem(index: number, delta: -1 | 1) {
    if (!isAdmin) return;
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= reorderListItems.length) return;
    const copy = reorderListItems.map((item) => item.id);
    const [moved] = copy.splice(index, 1);
    copy.splice(targetIdx, 0, moved);
    commitOrder(copy);
  }

  function handleDropItem(targetId: PageId) {
    if (!isAdmin || !draggedPageId || draggedPageId === targetId) {
      setDraggedPageId(null);
      return;
    }
    const copy = reorderListItems.map((item) => item.id);
    const fromIdx = copy.indexOf(draggedPageId);
    const toIdx = copy.indexOf(targetId);
    if (fromIdx === -1 || toIdx === -1) {
      setDraggedPageId(null);
      return;
    }
    const [moved] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, moved);
    setDraggedPageId(null);
    commitOrder(copy);
  }

  const hasCustomPortalOrder = Boolean(effectivePortalOrder && effectivePortalOrder.length > 0);
  const hasCustomStudentOrder = Boolean(
    effectiveStudentOrder && effectiveStudentOrder.length > 0
  );
  const hasCustomOrder =
    reorderTarget === 'siswa' ? hasCustomStudentOrder : hasCustomPortalOrder;

  const sidebarContent = (
    <aside className="flex h-full w-[272px] flex-col border-r border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] text-[#1C1B18] dark:text-[#F3F2EE]">
      {/* Workspace Header */}
      <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] px-4 py-3.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] text-white dark:text-[#181715]">
            <GraduationCap className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold tracking-tight text-[#1C1B18] dark:text-[#F3F2EE]">
              {settings.schoolName}
            </p>
            <p className="truncate font-mono text-[11px] text-[#6B675F] dark:text-[#A09C92] tabular-nums">
              {currentPeriod
                ? `TA ${currentPeriod.tahunAjaran} · ${currentPeriod.semester}`
                : `TA ${settings.academicYear} · ${settings.activeSemester}`}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          className="rounded-md p-1.5 text-[#6B675F] dark:text-[#A09C92] hover:bg-[#E7E5E0] dark:hover:bg-[#32302B] lg:hidden"
          aria-label="Tutup navigasi"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Global Academic Year & Semester Switcher */}
      <div className="border-b border-[#E7E5E0] dark:border-[#2C2B27] px-3 py-3">
        <div className="flex items-center justify-between px-1">
          <label
            htmlFor="sidebar-period-select"
            className="text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]"
          >
            Tahun Ajaran & Semester
          </label>
          {currentPeriod && (
            <span
              className={`text-[11px] font-semibold ${
                currentPeriod.status === 'Aktif' ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'
              }`}
            >
              {currentPeriod.status}
            </span>
          )}
        </div>
        <select
          id="sidebar-period-select"
          value={selectedPeriodId}
          onChange={(e) => onSelectPeriod(e.target.value)}
          className="mt-1.5 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-2 text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
        >
          {academicPeriods.map((p) => (
            <option key={p.id} value={p.id}>
              {p.tahunAjaran} - {p.semester} ({p.status})
            </option>
          ))}
        </select>
      </div>

      {/* Quick Notification Center Entry */}
      <div className="px-3 pt-3">
        <button
          type="button"
          onClick={() => {
            onOpenNotifications();
            onCloseMobile();
          }}
          className="flex w-full items-center justify-between rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-3 py-2 text-left text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] transition-colors hover:bg-[#FAF9F7] dark:hover:bg-[#22211E]"
        >
          <span className="flex items-center gap-2 truncate">
            <Bell className="h-3.5 w-3.5 shrink-0 text-[#4A4740] dark:text-[#D5D2CA]" />
            <span className="truncate">Notifikasi Real-Time</span>
          </span>
          <span className="font-mono text-[11px] font-semibold text-teal-700 dark:text-teal-400 tabular-nums">
            {unreadCount > 0 ? `${unreadCount} baru` : wsConnected ? 'Aktif' : 'Siaga'}
          </span>
        </button>
      </div>

      {/* Pages Navigation (Notion Workspace Style) */}
      <div className="flex-1 overflow-y-auto px-3 py-4">
        <div className="mb-1.5 flex items-center justify-between gap-2 px-2">
          <p className="text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">Halaman Portal</p>
          {isAdmin && onUpdateMenuOrder && (
            <div className="flex items-center gap-1.5 shrink-0">
              {reorderMode && hasCustomOrder && (
                <button
                  type="button"
                  onClick={() => commitOrder([])}
                  className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE] whitespace-nowrap"
                  title="Kembalikan urutan menu bawaan"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset
                </button>
              )}
              <button
                type="button"
                onClick={() => setReorderMode((v) => !v)}
                className={`text-[11px] font-semibold whitespace-nowrap ${
                  reorderMode ? 'text-teal-700 dark:text-teal-400 hover:text-teal-900 dark:hover:text-teal-200' : 'text-[#4A4740] dark:text-[#D5D2CA] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
                }`}
              >
                {reorderMode ? 'Selesai' : 'Atur Urutan'}
              </button>
            </div>
          )}
        </div>

        {isAdmin && reorderMode && (
          <div className="mb-2.5 space-y-2 px-1">
            {onUpdateStudentMenuOrder && (
              <div className="grid grid-cols-2 gap-1 rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-0.5">
                <button
                  type="button"
                  onClick={() => setReorderTarget('siswa')}
                  className={`rounded px-2 py-1 text-[11px] font-semibold transition-colors ${
                    reorderTarget === 'siswa'
                      ? 'bg-[#1C1B18] dark:bg-[#F3F2EE] text-white dark:text-[#181715]'
                      : 'text-[#4A4740] dark:text-[#D5D2CA] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
                  }`}
                >
                  Akun Siswa
                </button>
                <button
                  type="button"
                  onClick={() => setReorderTarget('portal')}
                  className={`rounded px-2 py-1 text-[11px] font-semibold transition-colors ${
                    reorderTarget === 'portal'
                      ? 'bg-[#1C1B18] dark:bg-[#F3F2EE] text-white dark:text-[#181715]'
                      : 'text-[#4A4740] dark:text-[#D5D2CA] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
                  }`}
                >
                  Semua Menu
                </button>
              </div>
            )}
            <p className="px-1 text-[11px] text-[#6B675F] dark:text-[#A09C92]">
              {reorderTarget === 'siswa'
                ? 'Seret atau tekan panah untuk mengatur urutan menu di akun Siswa.'
                : 'Seret atau tekan panah untuk mengatur urutan menu portal.'}
            </p>
          </div>
        )}

        {isAdmin && reorderMode ? (
          <nav className="space-y-0.5" aria-label="Pengaturan Urutan Navigasi">
            {reorderListItems.map((item, idx) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.id}
                  draggable
                  onDragStart={() => setDraggedPageId(item.id)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => handleDropItem(item.id)}
                  onDragEnd={() => setDraggedPageId(null)}
                  className={`flex items-center justify-between gap-1 rounded-md border px-2 py-1.5 text-sm transition-colors ${
                    draggedPageId === item.id
                      ? 'border-[#1C1B18] dark:border-[#E8E6DF] bg-white dark:bg-[#1B1B18] opacity-70'
                      : 'border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] hover:bg-[#FAF9F7] dark:hover:bg-[#22211E]'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2 cursor-grab">
                    <GripVertical className="h-3.5 w-3.5 shrink-0 text-[#9E9A90] dark:text-[#A09C92]" />
                    <span className="w-4 shrink-0 font-mono text-[10px] font-semibold text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                      {idx + 1}.
                    </span>
                    <Icon className="h-3.5 w-3.5 shrink-0 text-[#4A4740] dark:text-[#D5D2CA]" />
                    <div className="min-w-0">
                      <span className="block truncate text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                        {item.label}
                      </span>
                      <span className="block truncate text-[10px] text-[#6B675F] dark:text-[#A09C92]">
                        {CATEGORY_LABEL_MAP[item.category]}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMoveItem(idx, -1)}
                      className="rounded p-1 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] disabled:opacity-30"
                      title="Naikkan posisi"
                      aria-label={`Naikkan ${item.label}`}
                    >
                      <ArrowUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === reorderListItems.length - 1}
                      onClick={() => handleMoveItem(idx, 1)}
                      className="rounded p-1 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] disabled:opacity-30"
                      title="Turunkan posisi"
                      aria-label={`Turunkan ${item.label}`}
                    >
                      <ArrowDown className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </nav>
        ) : isGuruOrAdmin ? (
          <nav className="space-y-3" aria-label="Navigasi Utama Berbasis Sub Kategori">
            {/* Pinned Utama / Beranda */}
            {groupedCategories.overviewItems.length > 0 && (
              <div className="space-y-0.5">
                {groupedCategories.overviewItems.map((item) => {
                  const Icon = item.icon;
                  const active = activePage === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onSelectPage(item.id);
                        onCloseMobile();
                      }}
                      className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm transition-colors ${
                        active
                          ? 'bg-[#E7E5E0]/90 font-semibold text-[#1C1B18] dark:text-[#F3F2EE]'
                          : 'font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#E7E5E0]/50 hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          active ? 'text-[#1C1B18] dark:text-[#F3F2EE]' : 'text-[#6B675F] dark:text-[#A09C92]'
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Grouped Sub-Categories with Numbered Items */}
            {groupedCategories.sections.map((section) => {
              const isCollapsed = Boolean(collapsedCategories[section.id]);
              const hasActiveChild = section.items.some((it) => it.id === activePage);
              return (
                <div key={section.id} className="border-t border-[#E7E5E0]/80 pt-2.5">
                  <button
                    type="button"
                    onClick={() => toggleCategory(section.id)}
                    aria-expanded={!isCollapsed}
                    className={`flex w-full items-center justify-between gap-2 rounded-md px-2 py-1 text-left transition-colors hover:bg-[#E7E5E0]/50 ${
                      hasActiveChild ? 'text-[#1C1B18] dark:text-[#F3F2EE]' : 'text-[#4A4740] dark:text-[#D5D2CA]'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-1.5 text-[11px] font-bold tracking-wider uppercase">
                      <span className="truncate">{section.label}</span>
                      {isCollapsed ? (
                        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#6B675F] dark:text-[#A09C92]" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#6B675F] dark:text-[#A09C92]" />
                      )}
                    </span>
                    <span className="font-mono text-[10px] font-medium text-[#6B675F] dark:text-[#A09C92] tabular-nums shrink-0">
                      {section.items.length}
                    </span>
                  </button>

                  {!isCollapsed && (
                    <ol className="mt-1 space-y-0.5 pl-1">
                      {section.items.map((item, itemIdx) => {
                        const Icon = item.icon;
                        const active = activePage === item.id;
                        return (
                          <li key={item.id}>
                            <button
                              type="button"
                              onClick={() => {
                                onSelectPage(item.id);
                                onCloseMobile();
                              }}
                              className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] transition-colors ${
                                active
                                  ? 'bg-[#E7E5E0]/90 font-semibold text-[#1C1B18] dark:text-[#F3F2EE]'
                                  : 'font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#E7E5E0]/50 hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
                              }`}
                            >
                              <span
                                className={`w-5 shrink-0 font-mono text-[11px] tabular-nums ${
                                  active ? 'font-bold text-[#1C1B18] dark:text-[#F3F2EE]' : 'text-[#6B675F] dark:text-[#A09C92]'
                                }`}
                              >
                                {itemIdx + 1}.
                              </span>
                              <Icon
                                className={`h-3.5 w-3.5 shrink-0 ${
                                  active ? 'text-[#1C1B18] dark:text-[#F3F2EE]' : 'text-[#6B675F] dark:text-[#A09C92]'
                                }`}
                              />
                              <span className="truncate">{item.label}</span>
                            </button>
                          </li>
                        );
                      })}
                    </ol>
                  )}
                </div>
              );
            })}
          </nav>
        ) : (
          <nav className="space-y-0.5" aria-label="Navigasi Utama">
            {visibleNavItems.map((item) => {
              const Icon = item.icon;
              const active = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectPage(item.id);
                    onCloseMobile();
                  }}
                  className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm transition-colors ${
                    active
                      ? 'bg-[#E7E5E0]/90 font-semibold text-[#1C1B18] dark:text-[#F3F2EE]'
                      : 'font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#E7E5E0]/50 hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active ? 'text-[#1C1B18] dark:text-[#F3F2EE]' : 'text-[#6B675F] dark:text-[#A09C92]'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        )}

        {/* Role Switcher */}
        <div className="mt-7 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-4">
          <div className="mb-2 flex items-center justify-between px-2">
            <p className="text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">Mode Akses Pengguna</p>
            {isAdmin && (
              <span className="font-mono text-[11px] font-medium text-teal-700 dark:text-teal-400">Admin</span>
            )}
          </div>
          <div className="space-y-1">
            {ROLE_OPTIONS.map((opt) => {
              const selected =
                role === opt.id || (opt.id === 'orangtua' && role === 'staf');
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onRequestRoleChange(opt.id)}
                  className={`flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left transition-colors ${
                    selected
                      ? 'border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE]'
                      : 'text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#E7E5E0]/50'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold">{opt.label}</p>
                    <p className="truncate text-[11px] text-[#6B675F] dark:text-[#A09C92]">{opt.desc}</p>
                  </div>
                  {opt.id === 'admin' && !isAdmin && (
                    <Lock className="h-3.5 w-3.5 shrink-0 text-[#6B675F] dark:text-[#A09C92]" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Clean Footer Info */}
      <div className="border-t border-[#E7E5E0] dark:border-[#2C2B27] px-4 py-3 text-[11px] text-[#6B675F] dark:text-[#A09C92]">
        <p className="truncate font-medium text-[#4A4740] dark:text-[#D5D2CA]">Portal Akademik & Kesiswaan</p>
        <p className="mt-0.5 truncate">Sinkronisasi langsung via WebSocket</p>
      </div>
    </aside>
  );

  return (
    <>
      <div className="hidden lg:block lg:shrink-0 print:hidden">{sidebarContent}</div>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden print:hidden">
          <div
            className="fixed inset-0 bg-black/30 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}
