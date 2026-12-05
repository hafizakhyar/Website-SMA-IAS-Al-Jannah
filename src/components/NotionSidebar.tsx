import { useEffect, useMemo, useState } from 'react';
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
  ClipboardList,
  Compass,
  ContactRound,
  FileCheck2,
  Folder,
  FolderDown,
  FolderOpen,
  GraduationCap,
  GripVertical,
  Handshake,
  Hash,
  HeartHandshake,
  Images,
  Landmark,
  Layers,
  LayoutGrid,
  ListChecks,
  Lock,
  Medal,
  Megaphone,
  MessageSquareText,
  Network,
  Newspaper,
  Presentation,
  RotateCcw,
  School,
  Search,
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
  activeTeacherName?: string | null;
  onOpenTeacherPicker?: () => void;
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

export interface NavItemMeta {
  id: PageId;
  label: string;
  icon: typeof LayoutGrid;
  category: NavCategoryId;
  subCategory?: string;
  adminOnly?: boolean;
  guruOrAdminOnly?: boolean;
}

export const NAV_ITEMS: NavItemMeta[] = [
  // Utama
  { id: 'beranda', label: 'Beranda Modul', icon: LayoutGrid, category: 'utama' },

  // 1. Kurikulum
  {
    id: 'kaldik',
    label: 'Kalender Pendidikan',
    icon: CalendarDays,
    category: 'kurikulum',
    subCategory: 'Jadwal & Akademik',
  },
  {
    id: 'jadwal-pelajaran',
    label: 'Jadwal Pelajaran',
    icon: BookOpen,
    category: 'kurikulum',
    subCategory: 'Jadwal & Akademik',
  },
  {
    id: 'data-pelajaran',
    label: 'Data Pelajaran',
    icon: BookText,
    category: 'kurikulum',
    subCategory: 'Jadwal & Akademik',
    guruOrAdminOnly: true,
  },
  {
    id: 'data-kelas',
    label: 'Data Kelas',
    icon: School,
    category: 'kurikulum',
    subCategory: 'Jadwal & Akademik',
    guruOrAdminOnly: true,
  },
  {
    id: 'data-ujian',
    label: 'Data Ujian',
    icon: FileCheck2,
    category: 'kurikulum',
    subCategory: 'Ujian & Pendalaman',
  },
  {
    id: 'data-pm',
    label: 'Data PM',
    icon: BookOpenCheck,
    category: 'kurikulum',
    subCategory: 'Ujian & Pendalaman',
  },
  {
    id: 'data-kampus',
    label: 'Data Kampus',
    icon: University,
    category: 'kurikulum',
    subCategory: 'Kampus & Studi Lanjut',
  },
  {
    id: 'presentasi-kampus',
    label: 'Data Presentasi Kampus',
    icon: Presentation,
    category: 'kurikulum',
    subCategory: 'Kampus & Studi Lanjut',
  },
  {
    id: 'tahsin-tahfiz',
    label: 'Data Tahfiz',
    icon: BookMarked,
    category: 'kurikulum',
    subCategory: 'Tahfiz & Pembelajaran',
  },
  {
    id: 'galeri-pembelajaran',
    label: 'Galeri Pembelajaran',
    icon: Layers,
    category: 'kurikulum',
    subCategory: 'Tahfiz & Pembelajaran',
  },

  // 2. Kesiswaan
  {
    id: 'data-opd',
    label: 'Data OPD',
    icon: UserPlus,
    category: 'kesiswaan',
    subCategory: 'Data Pokok Siswa',
    guruOrAdminOnly: true,
  },
  {
    id: 'data-siswa',
    label: 'Data Siswa',
    icon: UserCheck,
    category: 'kesiswaan',
    subCategory: 'Data Pokok Siswa',
    guruOrAdminOnly: true,
  },
  {
    id: 'data-pindahan',
    label: 'Data Pindahan',
    icon: ArrowLeftRight,
    category: 'kesiswaan',
    subCategory: 'Data Pokok Siswa',
    guruOrAdminOnly: true,
  },
  {
    id: 'profil-siswa',
    label: 'Profil Siswa',
    icon: ContactRound,
    category: 'kesiswaan',
    subCategory: 'Data Pokok Siswa',
    guruOrAdminOnly: true,
  },
  {
    id: 'data-alumni',
    label: 'Data Alumni',
    icon: Users,
    category: 'kesiswaan',
    subCategory: 'Data Pokok Siswa',
  },
  {
    id: 'kehadiran-siswa',
    label: 'Data Kehadiran',
    icon: CalendarCheck2,
    category: 'kesiswaan',
    subCategory: 'Kehadiran, Disiplin & BK',
    guruOrAdminOnly: true,
  },
  {
    id: 'catatan-kedisiplinan',
    label: 'Catatan Kedisiplinan',
    icon: ShieldAlert,
    category: 'kesiswaan',
    subCategory: 'Kehadiran, Disiplin & BK',
    guruOrAdminOnly: true,
  },
  {
    id: 'bimbingan-konseling',
    label: 'Bimbingan Konseling',
    icon: HeartHandshake,
    category: 'kesiswaan',
    subCategory: 'Kehadiran, Disiplin & BK',
  },
  {
    id: 'data-formulir',
    label: 'Data Formulir',
    icon: ClipboardList,
    category: 'kesiswaan',
    subCategory: 'Formulir & Pendaftaran',
  },
  {
    id: 'pendaftaran',
    label: 'Pendaftaran Daring',
    icon: ClipboardCheck,
    category: 'kesiswaan',
    subCategory: 'Formulir & Pendaftaran',
  },
  {
    id: 'data-osis',
    label: 'Data OSIS',
    icon: ShieldCheck,
    category: 'kesiswaan',
    subCategory: 'OSIS, Ekskul & Prestasi',
  },
  {
    id: 'data-ekskul',
    label: 'Data Ekskul',
    icon: Compass,
    category: 'kesiswaan',
    subCategory: 'OSIS, Ekskul & Prestasi',
    guruOrAdminOnly: true,
  },
  {
    id: 'data-kompetisi',
    label: 'Data Kompetisi',
    icon: Medal,
    category: 'kesiswaan',
    subCategory: 'OSIS, Ekskul & Prestasi',
  },
  {
    id: 'prestasi-siswa',
    label: 'Data Prestasi',
    icon: Trophy,
    category: 'kesiswaan',
    subCategory: 'OSIS, Ekskul & Prestasi',
    guruOrAdminOnly: true,
  },
  {
    id: 'tabel-kegiatan',
    label: 'Jadwal Kegiatan',
    icon: Table2,
    category: 'kesiswaan',
    subCategory: 'Agenda & Program',
  },
  {
    id: 'program-kegiatan',
    label: 'Data Program Kegiatan',
    icon: ListChecks,
    category: 'kesiswaan',
    subCategory: 'Agenda & Program',
    guruOrAdminOnly: true,
  },

  // 3. PTK & Kedinasan
  {
    id: 'kalender-diknas',
    label: 'Kalender Nasional',
    icon: CalendarRange,
    category: 'ptk',
    subCategory: 'Kedinasan & Kalender',
    guruOrAdminOnly: true,
  },
  {
    id: 'info-dinas',
    label: 'Info Dinas Pendidikan',
    icon: Newspaper,
    category: 'ptk',
    subCategory: 'Kedinasan & Kalender',
  },
  {
    id: 'data-guru',
    label: 'Data Guru & Staf',
    icon: UserCog,
    category: 'ptk',
    subCategory: 'Kepegawaian & Piket',
    guruOrAdminOnly: true,
  },
  {
    id: 'data-piket-guru',
    label: 'Data Piket Guru',
    icon: UserCheck,
    category: 'ptk',
    subCategory: 'Kepegawaian & Piket',
    guruOrAdminOnly: true,
  },
  {
    id: 'data-pelatihan-guru',
    label: 'Data Pelatihan Guru',
    icon: Award,
    category: 'ptk',
    subCategory: 'Pengembangan, Rapat & MGMP',
    guruOrAdminOnly: true,
  },
  {
    id: 'data-rapat-guru',
    label: 'Data Rapat Guru',
    icon: MessageSquareText,
    category: 'ptk',
    subCategory: 'Pengembangan, Rapat & MGMP',
    guruOrAdminOnly: true,
  },
  {
    id: 'data-mgmp',
    label: 'Data MGMP',
    icon: Network,
    category: 'ptk',
    subCategory: 'Pengembangan, Rapat & MGMP',
    guruOrAdminOnly: true,
  },

  // 4. Humas & Kemitraan
  {
    id: 'data-magang',
    label: 'Data Magang',
    icon: Briefcase,
    category: 'humas',
    subCategory: 'Kemitraan & Magang',
    guruOrAdminOnly: true,
  },
  {
    id: 'data-kerja-sama',
    label: 'Data Kerja Sama',
    icon: Handshake,
    category: 'humas',
    subCategory: 'Kemitraan & Magang',
    guruOrAdminOnly: true,
  },

  // 5. Profil, Sarana Prasarana & Arsip
  {
    id: 'info-sekolah-al-jannah',
    label: 'Info Sekolah Al-Jannah',
    icon: Megaphone,
    category: 'sarana',
    subCategory: 'Info & Profil Lembaga',
    guruOrAdminOnly: true,
  },
  {
    id: 'profil-sekolah',
    label: 'Profil Sekolah',
    icon: Landmark,
    category: 'sarana',
    subCategory: 'Info & Profil Lembaga',
  },
  {
    id: 'fasilitas-sekolah',
    label: 'Fasilitas Sekolah',
    icon: Building2,
    category: 'sarana',
    subCategory: 'Info & Profil Lembaga',
  },
  {
    id: 'galeri',
    label: 'Galeri Kegiatan',
    icon: Images,
    category: 'sarana',
    subCategory: 'Galeri & Arsip',
  },
  {
    id: 'unduh-arsip',
    label: 'Unduh Arsip',
    icon: FolderDown,
    category: 'sarana',
    subCategory: 'Galeri & Arsip',
  },

  // 6. Administrasi Sistem
  {
    id: 'menu-kode',
    label: 'Menu Kode',
    icon: Hash,
    category: 'sistem',
    subCategory: 'Pengaturan Portal',
    adminOnly: true,
  },
  {
    id: 'admin-modul',
    label: 'Kelola Modul & TA',
    icon: SlidersHorizontal,
    category: 'sistem',
    subCategory: 'Pengaturan Portal',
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
  activeTeacherName,
  onOpenTeacherPicker,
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
  const [menuSearch, setMenuSearch] = useState('');
  const [collapsedCategories, setCollapsedCategories] = useState<
    Partial<Record<Exclude<NavCategoryId, 'utama'>, boolean>>
  >({});
  const [collapsedSubCategories, setCollapsedSubCategories] = useState<
    Record<string, boolean>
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

  const trimmedMenuSearch = menuSearch.trim().toLowerCase();

  const filteredNavItems = useMemo(() => {
    if (!trimmedMenuSearch) return visibleNavItems;
    return visibleNavItems.filter((item) => {
      const catLabel = CATEGORY_LABEL_MAP[item.category].toLowerCase();
      const subLabel = (item.subCategory || '').toLowerCase();
      return (
        item.label.toLowerCase().includes(trimmedMenuSearch) ||
        subLabel.includes(trimmedMenuSearch) ||
        catLabel.includes(trimmedMenuSearch)
      );
    });
  }, [visibleNavItems, trimmedMenuSearch]);

  const groupedCategories = useMemo(() => {
    const overviewItems = filteredNavItems.filter((item) => item.category === 'utama');
    const sections = NAV_CATEGORIES.map((cat) => {
      const catItems = filteredNavItems.filter((item) => item.category === cat.id);
      const subGroupMap = new Map<string, NavItemMeta[]>();
      for (const item of catItems) {
        const key = item.subCategory || 'Lainnya';
        const existing = subGroupMap.get(key);
        if (existing) {
          existing.push(item);
        } else {
          subGroupMap.set(key, [item]);
        }
      }
      const subGroups = Array.from(subGroupMap.entries()).map(([name, items]) => ({
        key: `${cat.id}::${name}`,
        name,
        items,
      }));
      return {
        ...cat,
        items: catItems,
        subGroups,
      };
    }).filter((section) => section.items.length > 0);
    return { overviewItems, sections };
  }, [filteredNavItems]);

  // Auto-expand category and sub-sub menu containing activePage when navigating
  useEffect(() => {
    const activeItem = NAV_ITEMS.find((item) => item.id === activePage);
    if (!activeItem || activeItem.category === 'utama') return;
    const catId = activeItem.category;
    setCollapsedCategories((prev) => (prev[catId] ? { ...prev, [catId]: false } : prev));
    if (activeItem.subCategory) {
      const subKey = `${catId}::${activeItem.subCategory}`;
      setCollapsedSubCategories((prev) =>
        prev[subKey] ? { ...prev, [subKey]: false } : prev
      );
    }
  }, [activePage]);

  const allCollapsibleSubKeys = useMemo(() => {
    const keys: string[] = [];
    for (const section of groupedCategories.sections) {
      if (section.subGroups.length <= 1) continue;
      for (const sg of section.subGroups) {
        if (sg.items.length >= 2) keys.push(sg.key);
      }
    }
    return keys;
  }, [groupedCategories.sections]);

  const anySectionOrSubCollapsed = useMemo(() => {
    const anyCatCollapsed = groupedCategories.sections.some((s) => collapsedCategories[s.id]);
    const anySubCollapsed = allCollapsibleSubKeys.some((k) => collapsedSubCategories[k]);
    return anyCatCollapsed || anySubCollapsed;
  }, [groupedCategories.sections, collapsedCategories, allCollapsibleSubKeys, collapsedSubCategories]);

  function toggleAllTree() {
    if (anySectionOrSubCollapsed) {
      setCollapsedCategories({});
      setCollapsedSubCategories({});
    } else {
      const nextSub: Record<string, boolean> = {};
      for (const key of allCollapsibleSubKeys) {
        nextSub[key] = true;
      }
      setCollapsedSubCategories(nextSub);
    }
  }

  function toggleCategory(catId: Exclude<NavCategoryId, 'utama'>) {
    setCollapsedCategories((prev) => ({
      ...prev,
      [catId]: !prev[catId],
    }));
  }

  function toggleSubCategory(subKey: string) {
    setCollapsedSubCategories((prev) => ({
      ...prev,
      [subKey]: !prev[subKey],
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
        <div className="mb-2 flex items-center justify-between gap-2 px-2">
          <p className="text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">Halaman Portal</p>
          <div className="flex items-center gap-2 shrink-0">
            {!reorderMode && !trimmedMenuSearch && allCollapsibleSubKeys.length > 0 && (
              <button
                type="button"
                onClick={toggleAllTree}
                className="text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE] whitespace-nowrap"
                title={
                  anySectionOrSubCollapsed
                    ? 'Buka semua kategori dan sub menu'
                    : 'Tutup semua sub menu'
                }
              >
                {anySectionOrSubCollapsed ? 'Buka Semua' : 'Ringkas'}
              </button>
            )}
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
                    reorderMode
                      ? 'text-teal-700 dark:text-teal-400 hover:text-teal-900 dark:hover:text-teal-200'
                      : 'text-[#4A4740] dark:text-[#D5D2CA] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
                  }`}
                >
                  {reorderMode ? 'Selesai' : 'Atur Urutan'}
                </button>
              </div>
            )}
          </div>
        </div>

        {!reorderMode && (
          <div className="relative mb-3 px-0.5">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8C887F] dark:text-[#A09C92]" />
            <input
              type="text"
              value={menuSearch}
              onChange={(e) => setMenuSearch(e.target.value)}
              placeholder="Cari menu atau sub kategori..."
              aria-label="Cari menu portal"
              className="w-full rounded-md border border-[#E7E5E0] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] py-1.5 pl-8 pr-7 text-xs text-[#1C1B18] dark:text-[#F3F2EE] placeholder:text-[#8C887F] dark:placeholder:text-[#7E7A72] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
            />
            {menuSearch && (
              <button
                type="button"
                onClick={() => setMenuSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
                aria-label="Hapus pencarian menu"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        )}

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
                        {item.subCategory ? ` · ${item.subCategory}` : ''}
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
        ) : (
          <nav className="space-y-3" aria-label="Navigasi Utama Berbasis Kategori dan Sub Menu">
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
                          ? 'bg-[#E7E5E0]/90 dark:bg-[#32302B] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]'
                          : 'font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#E7E5E0]/50 dark:hover:bg-[#2C2B27]/60 hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          active
                            ? 'text-[#1C1B18] dark:text-[#F3F2EE]'
                            : 'text-[#6B675F] dark:text-[#A09C92]'
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {groupedCategories.overviewItems.length === 0 &&
              groupedCategories.sections.length === 0 && (
                <div className="rounded-md border border-dashed border-[#D6D3CB] dark:border-[#3A3833] px-3 py-4 text-center">
                  <p className="text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                    Menu tidak ditemukan
                  </p>
                  <button
                    type="button"
                    onClick={() => setMenuSearch('')}
                    className="mt-1.5 text-[11px] font-semibold text-teal-700 dark:text-teal-400 hover:underline"
                  >
                    Tampilkan semua menu
                  </button>
                </div>
              )}

            {/* Grouped Categories -> Collapsible Sub-Sub Menus */}
            {groupedCategories.sections.map((section) => {
              const isSearching = Boolean(trimmedMenuSearch);
              const isCollapsed = !isSearching && Boolean(collapsedCategories[section.id]);
              const hasActiveChild = section.items.some((it) => it.id === activePage);
              const canGroupIntoSubMenus = section.subGroups.length > 1;
              let runningNumber = 0;

              return (
                <div
                  key={section.id}
                  className="border-t border-[#E7E5E0]/80 dark:border-[#2C2B27] pt-2.5"
                >
                  <button
                    type="button"
                    onClick={() => toggleCategory(section.id)}
                    aria-expanded={!isCollapsed}
                    className={`flex w-full items-center justify-between gap-2 rounded-md px-2 py-1 text-left transition-colors hover:bg-[#E7E5E0]/50 dark:hover:bg-[#2C2B27]/60 ${
                      hasActiveChild
                        ? 'text-[#1C1B18] dark:text-[#F3F2EE]'
                        : 'text-[#4A4740] dark:text-[#D5D2CA]'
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
                    <div className="mt-1 space-y-1 pl-1">
                      {section.subGroups.map((subGroup) => {
                        const renderAsSubSubMenu =
                          canGroupIntoSubMenus && subGroup.items.length >= 2;
                        const isSubCollapsed =
                          !isSearching && Boolean(collapsedSubCategories[subGroup.key]);
                        const hasActiveSubChild = subGroup.items.some(
                          (it) => it.id === activePage
                        );

                        if (!renderAsSubSubMenu) {
                          return (
                            <ol key={subGroup.key} className="space-y-0.5">
                              {subGroup.items.map((item) => {
                                runningNumber += 1;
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
                                          ? 'bg-[#E7E5E0]/90 dark:bg-[#32302B] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]'
                                          : 'font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#E7E5E0]/50 dark:hover:bg-[#2C2B27]/60 hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
                                      }`}
                                    >
                                      <span
                                        className={`w-5 shrink-0 font-mono text-[11px] tabular-nums ${
                                          active
                                            ? 'font-bold text-[#1C1B18] dark:text-[#F3F2EE]'
                                            : 'text-[#6B675F] dark:text-[#A09C92]'
                                        }`}
                                      >
                                        {runningNumber}.
                                      </span>
                                      <Icon
                                        className={`h-3.5 w-3.5 shrink-0 ${
                                          active
                                            ? 'text-[#1C1B18] dark:text-[#F3F2EE]'
                                            : 'text-[#6B675F] dark:text-[#A09C92]'
                                        }`}
                                      />
                                      <span className="truncate">{item.label}</span>
                                    </button>
                                  </li>
                                );
                              })}
                            </ol>
                          );
                        }

                        return (
                          <div key={subGroup.key} className="space-y-0.5">
                            <button
                              type="button"
                              onClick={() => toggleSubCategory(subGroup.key)}
                              aria-expanded={!isSubCollapsed}
                              className={`flex w-full items-center justify-between gap-1.5 rounded-md px-2 py-1.5 text-left text-[12px] transition-colors hover:bg-[#E7E5E0]/50 dark:hover:bg-[#2C2B27]/60 ${
                                hasActiveSubChild
                                  ? 'font-semibold text-[#1C1B18] dark:text-[#F3F2EE]'
                                  : 'font-medium text-[#4A4740] dark:text-[#D5D2CA]'
                              }`}
                            >
                              <span className="flex min-w-0 items-center gap-1.5">
                                {isSubCollapsed ? (
                                  <ChevronRight className="h-3 w-3 shrink-0 text-[#6B675F] dark:text-[#A09C92]" />
                                ) : (
                                  <ChevronDown className="h-3 w-3 shrink-0 text-[#6B675F] dark:text-[#A09C92]" />
                                )}
                                {isSubCollapsed ? (
                                  <Folder
                                    className={`h-3.5 w-3.5 shrink-0 ${
                                      hasActiveSubChild
                                        ? 'text-[#1C1B18] dark:text-[#F3F2EE]'
                                        : 'text-[#6B675F] dark:text-[#A09C92]'
                                    }`}
                                  />
                                ) : (
                                  <FolderOpen
                                    className={`h-3.5 w-3.5 shrink-0 ${
                                      hasActiveSubChild
                                        ? 'text-[#1C1B18] dark:text-[#F3F2EE]'
                                        : 'text-[#6B675F] dark:text-[#A09C92]'
                                    }`}
                                  />
                                )}
                                <span className="truncate">{subGroup.name}</span>
                              </span>
                              <span className="font-mono text-[10px] font-medium text-[#6B675F] dark:text-[#A09C92] tabular-nums shrink-0">
                                {subGroup.items.length}
                              </span>
                            </button>

                            {!isSubCollapsed && (
                              <ol className="ml-3.5 space-y-0.5 border-l border-[#D6D3CB] dark:border-[#3A3833] pl-2">
                                {subGroup.items.map((item) => {
                                  runningNumber += 1;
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
                                        className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[12.5px] transition-colors ${
                                          active
                                            ? 'bg-[#E7E5E0]/90 dark:bg-[#32302B] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]'
                                            : 'font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#E7E5E0]/50 dark:hover:bg-[#2C2B27]/60 hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
                                        }`}
                                      >
                                        <span
                                          className={`w-4 shrink-0 font-mono text-[10.5px] tabular-nums ${
                                            active
                                              ? 'font-bold text-[#1C1B18] dark:text-[#F3F2EE]'
                                              : 'text-[#6B675F] dark:text-[#A09C92]'
                                          }`}
                                        >
                                          {runningNumber}.
                                        </span>
                                        <Icon
                                          className={`h-3.5 w-3.5 shrink-0 ${
                                            active
                                              ? 'text-[#1C1B18] dark:text-[#F3F2EE]'
                                              : 'text-[#6B675F] dark:text-[#A09C92]'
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
                    </div>
                  )}
                </div>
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
                <div key={opt.id} className="space-y-1">
                  <button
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
                  {opt.id === 'guru' && role === 'guru' && (
                    <div className="flex items-center justify-between gap-2 rounded border border-[#E7E5E0] dark:border-[#2C2B27] bg-white/80 dark:bg-[#1B1B18]/80 px-2.5 py-1.5 text-[11px]">
                      <span className="truncate font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                        {activeTeacherName || 'Akun Guru Aktif'}
                      </span>
                      {onOpenTeacherPicker && (
                        <button
                          type="button"
                          onClick={onOpenTeacherPicker}
                          className="shrink-0 font-semibold text-teal-700 dark:text-teal-400 hover:underline"
                        >
                          Ganti
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Clean Footer Info */}
      <div className="border-t border-[#E7E5E0] dark:border-[#2C2B27] px-4 py-3 text-[11px] text-[#6B675F] dark:text-[#A09C92]">
        <p className="truncate font-medium text-[#4A4740] dark:text-[#D5D2CA]">Portal Akademik & Kesiswaan</p>
        <p
          className={`mt-0.5 truncate font-medium ${
            settings.dataMode === 'sekolah'
              ? 'text-emerald-700 dark:text-emerald-400'
              : 'text-amber-700 dark:text-amber-400'
          }`}
        >
          {settings.dataMode === 'sekolah' ? 'Mode: Data Sekolah Asli' : 'Mode: Data Contoh / Simulasi'}
        </p>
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
