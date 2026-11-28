import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bell, Lock, Menu, X } from 'lucide-react';
import { ActivityTableView } from './components/ActivityTableView';
import { AdminModuleManager } from './components/AdminModuleManager';
import { ArchiveDownloadView } from './components/ArchiveDownloadView';
import { GalleryView } from './components/GalleryView';
import { KaldikView } from './components/KaldikView';
import { LessonScheduleView } from './components/LessonScheduleView';
import { NotificationDrawer } from './components/NotificationDrawer';
import { NotionBlocksCanvas } from './components/NotionBlocksCanvas';
import { NotionSidebar } from './components/NotionSidebar';
import { RegistrationView } from './components/RegistrationView';
import { INITIAL_PORTAL_DATA } from './data/initialPortalData';
import type {
  AcademicPeriod,
  ActivityItem,
  ArchiveDocumentItem,
  GalleryItem,
  KaldikItem,
  LessonScheduleItem,
  NotificationItem,
  NotificationType,
  NotionModuleBlock,
  PageId,
  PortalSettings,
  PortalState,
  RegistrationItem,
  RegistrationStatus,
  UserRole,
} from './types/portal';

const PAGE_LABELS: Record<PageId, string> = {
  beranda: 'Beranda Modul',
  kaldik: 'Kalender Pendidikan',
  'jadwal-pelajaran': 'Jadwal Pelajaran',
  'tabel-kegiatan': 'Tabel Jadwal Kegiatan',
  pendaftaran: 'Pendaftaran Daring',
  galeri: 'Galeri Dokumentasi',
  'unduh-arsip': 'Unduh Arsip',
  'admin-modul': 'Kelola Modul & TA',
};

export default function App() {
  const [portal, setPortal] = useState<PortalState>(INITIAL_PORTAL_DATA);
  const [loading, setLoading] = useState(true);
  const [activePage, setActivePage] = useState<PageId>('beranda');
  const [role, setRole] = useState<UserRole>('siswa');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // Global selected academic period ID
  const [selectedPeriodId, setSelectedPeriodId] = useState<string>(
    INITIAL_PORTAL_DATA.academicPeriods.find((p) => p.isDefault)?.id ||
      INITIAL_PORTAL_DATA.academicPeriods[0].id
  );

  // Real-time WebSocket & Notifications
  const [wsConnected, setWsConnected] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [liveToast, setLiveToast] = useState<NotificationItem | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Contextual navigation states
  const [preselectedRegActivityId, setPreselectedRegActivityId] = useState<string | null>(
    null
  );
  const [peekActivityId, setPeekActivityId] = useState<string | null>(null);
  const [selectedGalleryItem, setSelectedGalleryItem] = useState<GalleryItem | null>(null);

  // Admin PIN modal
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [adminPin, setAdminPin] = useState('');
  const [adminPinError, setAdminPinError] = useState('');

  const isAdmin = role === 'admin';
  const canManageGallery = role === 'admin' || role === 'staf';

  const selectedPeriod: AcademicPeriod = useMemo(() => {
    const periods = portal.academicPeriods || INITIAL_PORTAL_DATA.academicPeriods;
    return (
      periods.find((p) => p.id === selectedPeriodId) ||
      periods.find((p) => p.isDefault) ||
      periods[0]
    );
  }, [portal.academicPeriods, selectedPeriodId]);

  // Scoped datasets for the currently selected Academic Year & Semester
  const scopedActivities = useMemo(
    () =>
      portal.activities.filter(
        (a) =>
          a.tahunAjaran === selectedPeriod.tahunAjaran &&
          a.semester === selectedPeriod.semester
      ),
    [portal.activities, selectedPeriod]
  );

  const scopedKaldik = useMemo(
    () =>
      portal.kaldik.filter(
        (k) =>
          k.tahunAjaran === selectedPeriod.tahunAjaran &&
          k.semester === selectedPeriod.semester
      ),
    [portal.kaldik, selectedPeriod]
  );

  const scopedRegistrations = useMemo(
    () =>
      portal.registrations.filter(
        (r) =>
          r.tahunAjaran === selectedPeriod.tahunAjaran &&
          r.semester === selectedPeriod.semester
      ),
    [portal.registrations, selectedPeriod]
  );

  const scopedGallery = useMemo(
    () =>
      portal.gallery.filter(
        (g) =>
          g.tahunAjaran === selectedPeriod.tahunAjaran &&
          g.semester === selectedPeriod.semester
      ),
    [portal.gallery, selectedPeriod]
  );

  const scopedSchedules = useMemo(
    () =>
      (portal.schedules || []).filter(
        (s) =>
          s.tahunAjaran === selectedPeriod.tahunAjaran &&
          s.semester === selectedPeriod.semester
      ),
    [portal.schedules, selectedPeriod]
  );

  const fetchPortal = useCallback(async () => {
    try {
      const res = await fetch('/api/portal');
      if (res.ok) {
        const data = (await res.json()) as PortalState;
        setPortal(data);
      }
    } catch {
      // Fallback retains INITIAL_PORTAL_DATA
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPortal();
  }, [fetchPortal]);

  // WebSocket Real-Time Subscription with Auto-Reconnect
  useEffect(() => {
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let unmounted = false;

    function connect() {
      if (unmounted) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;
      ws = new WebSocket(wsUrl);

      ws.onopen = () => {
        if (!unmounted) setWsConnected(true);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as {
            event: string;
            payload: unknown;
          };
          if (msg.event === 'sync:state' || msg.event === 'state:updated') {
            setPortal(msg.payload as PortalState);
          } else if (msg.event === 'notification:live') {
            const notif = msg.payload as NotificationItem;
            setPortal((prev) => {
              if (prev.notifications.some((n) => n.id === notif.id)) return prev;
              return {
                ...prev,
                notifications: [notif, ...prev.notifications].slice(0, 50),
              };
            });
            setUnreadCount((c) => c + 1);
            setLiveToast(notif);
            if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
            toastTimerRef.current = window.setTimeout(() => {
              setLiveToast(null);
            }, 7000);
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onclose = () => {
        if (!unmounted) {
          setWsConnected(false);
          reconnectTimer = window.setTimeout(connect, 2500);
        }
      };
    }

    connect();

    return () => {
      unmounted = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      ws?.close();
    };
  }, []);

  function handleRequestRoleChange(nextRole: UserRole) {
    if (nextRole === 'admin' && role !== 'admin') {
      setAdminPin('');
      setAdminPinError('');
      setAdminModalOpen(true);
      return;
    }
    setRole(nextRole);
    if (nextRole !== 'admin' && activePage === 'admin-modul') {
      setActivePage('beranda');
    }
  }

  async function verifyAdminPin(pinToCheck: string) {
    setAdminPinError('');
    try {
      const res = await fetch('/api/admin/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: pinToCheck }),
      });
      if (!res.ok) {
        const data = (await res.json()) as { message?: string };
        setAdminPinError(data.message || 'Kode akses admin salah.');
        return;
      }
      setRole('admin');
      setAdminModalOpen(false);
    } catch {
      setAdminPinError('Gagal memverifikasi kode admin.');
    }
  }

  // --- API Mutations ---

  async function saveSettings(patch: Partial<PortalSettings>) {
    const res = await fetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) await fetchPortal();
  }

  async function createPeriod(payload: {
    tahunAjaran: string;
    semester: 'Ganjil' | 'Genap';
    tanggalMulai: string;
    tanggalSelesai: string;
    isDefault: boolean;
    archivePrevious: boolean;
  }) {
    const res = await fetch('/api/periods', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Gagal membuat periode.');
    await fetchPortal();
    if (data?.id && payload.isDefault) {
      setSelectedPeriodId(data.id);
    }
  }

  async function updatePeriod(id: string, patch: Partial<AcademicPeriod>) {
    const res = await fetch(`/api/periods/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) await fetchPortal();
  }

  async function deletePeriod(id: string) {
    const res = await fetch(`/api/periods/${id}`, { method: 'DELETE' });
    if (res.ok) {
      if (selectedPeriodId === id) {
        const fallback = portal.academicPeriods.find((p) => p.id !== id);
        if (fallback) setSelectedPeriodId(fallback.id);
      }
      await fetchPortal();
    }
  }

  async function duplicateActivities(payload: {
    sourceActivityIds: string[];
    targetTahunAjaran: string;
    targetSemester: 'Ganjil' | 'Genap';
    monthOffset: number;
    resetQuota: boolean;
    notifyStudents: boolean;
  }): Promise<{ count: number }> {
    const res = await fetch('/api/activities/duplicate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Gagal menduplikasi agenda.');
    await fetchPortal();
    return { count: Number(data.count) || 0 };
  }

  async function addActivity(payload: Partial<ActivityItem>) {
    const res = await fetch('/api/activities', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) await fetchPortal();
  }

  async function updateActivity(id: string, patch: Partial<ActivityItem>) {
    const res = await fetch(`/api/activities/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) await fetchPortal();
  }

  async function deleteActivity(id: string) {
    const res = await fetch(`/api/activities/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addKaldik(payload: Omit<KaldikItem, 'id'>) {
    const res = await fetch('/api/kaldik', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) await fetchPortal();
  }

  async function deleteKaldik(id: string) {
    const res = await fetch(`/api/kaldik/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addSchedule(payload: Omit<LessonScheduleItem, 'id'>) {
    const res = await fetch('/api/schedules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) await fetchPortal();
  }

  async function deleteSchedule(id: string) {
    const res = await fetch(`/api/schedules/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addArchive(
    payload: Omit<ArchiveDocumentItem, 'id'>
  ): Promise<ArchiveDocumentItem | void> {
    const res = await fetch('/api/archives', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const created = (await res.json()) as ArchiveDocumentItem;
      await fetchPortal();
      return created;
    }
  }

  async function updateArchive(
    id: string,
    payload: Partial<ArchiveDocumentItem>
  ): Promise<ArchiveDocumentItem | void> {
    const res = await fetch(`/api/archives/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const updated = (await res.json()) as ArchiveDocumentItem;
      await fetchPortal();
      return updated;
    }
  }

  async function deleteArchive(id: string) {
    const res = await fetch(`/api/archives/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function submitRegistration(payload: {
    activityId: string;
    namaSiswa: string;
    nisn: string;
    kelas: string;
    email: string;
    noHp: string;
    alasan: string;
  }): Promise<RegistrationItem> {
    const res = await fetch('/api/registrations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || 'Gagal mendaftar.');
    }
    await fetchPortal();
    return data as RegistrationItem;
  }

  async function updateRegistrationStatus(id: string, status: RegistrationStatus) {
    const res = await fetch(`/api/registrations/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (res.ok) await fetchPortal();
  }

  async function addGalleryItem(payload: Omit<GalleryItem, 'id'>) {
    const res = await fetch('/api/gallery', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) await fetchPortal();
  }

  async function deleteGalleryItem(id: string) {
    const res = await fetch(`/api/gallery/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addBlock(payload: Partial<NotionModuleBlock>) {
    const res = await fetch('/api/blocks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) await fetchPortal();
  }

  async function updateBlock(id: string, patch: Partial<NotionModuleBlock>) {
    const res = await fetch(`/api/blocks/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) await fetchPortal();
  }

  async function reorderBlocks(orderedIds: string[]) {
    const res = await fetch('/api/blocks/reorder', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderedIds }),
    });
    if (res.ok) await fetchPortal();
  }

  async function deleteBlock(id: string) {
    const res = await fetch(`/api/blocks/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function broadcastNotification(payload: {
    judul: string;
    pesan: string;
    tipe: NotificationType;
    targetAudience: string;
    penting: boolean;
  }) {
    const res = await fetch('/api/notifications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) await fetchPortal();
  }

  function handleQuickRegister(activityId: string) {
    setPreselectedRegActivityId(activityId);
    setActivePage('pendaftaran');
  }

  function handleSelectGalleryFromHome(item: GalleryItem) {
    setSelectedGalleryItem(item);
    setActivePage('galeri');
  }

  function handleOpenNotifDrawer() {
    setNotifOpen(true);
    setUnreadCount(0);
  }

  function handleNavigateToActivityFromNotif(actId?: string) {
    if (!actId) return;
    const targetAct = portal.activities.find((a) => a.id === actId);
    if (targetAct) {
      const matchingPeriod = portal.academicPeriods.find(
        (p) =>
          p.tahunAjaran === targetAct.tahunAjaran && p.semester === targetAct.semester
      );
      if (matchingPeriod) setSelectedPeriodId(matchingPeriod.id);
    }
    setPeekActivityId(actId);
    setActivePage('tabel-kegiatan');
  }

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#FAF9F7] text-[#1C1B18] print:h-auto print:overflow-visible print:bg-white">
      <NotionSidebar
        settings={portal.settings}
        academicPeriods={portal.academicPeriods}
        selectedPeriodId={selectedPeriod.id}
        onSelectPeriod={setSelectedPeriodId}
        activePage={activePage}
        onSelectPage={setActivePage}
        role={role}
        onRequestRoleChange={handleRequestRoleChange}
        unreadCount={unreadCount}
        onOpenNotifications={handleOpenNotifDrawer}
        wsConnected={wsConnected}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden print:overflow-visible">
        {/* Top Bar Contract: Breadcrumb + Global Period Selector (Zone 1) — Nav Links (Zone 2) — 1 Primary Action (Zone 3) */}
        <header className="flex items-center justify-between gap-8 border-b border-[#E7E5E0] bg-white px-4 py-3 sm:px-6 print:hidden">
          <div className="flex min-w-0 items-center gap-2.5 text-sm">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              className="rounded-md p-1.5 text-[#4A4740] hover:bg-[#F4F3F0] lg:hidden"
              aria-label="Buka menu navigasi"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="hidden truncate font-medium text-[#6B675F] sm:inline whitespace-nowrap">
              {portal.settings.schoolName}
            </span>
            <span className="hidden text-[#9E9A90] sm:inline" aria-hidden="true">
              /
            </span>
            <select
              aria-label="Pilih Tahun Ajaran dan Semester"
              value={selectedPeriod.id}
              onChange={(e) => setSelectedPeriodId(e.target.value)}
              className="max-w-[230px] truncate rounded-md border border-[#E7E5E0] bg-[#FAF9F7] px-2.5 py-1 text-xs font-semibold text-[#1C1B18] focus:border-[#1C1B18] focus:outline-none whitespace-nowrap shrink-0"
            >
              {portal.academicPeriods.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.tahunAjaran} - {p.semester} ({p.status})
                </option>
              ))}
            </select>
            <span className="text-[#9E9A90]" aria-hidden="true">
              /
            </span>
            <span className="truncate font-semibold text-[#1C1B18] whitespace-nowrap">
              {PAGE_LABELS[activePage]}
            </span>
          </div>

          <nav className="hidden xl:flex items-center gap-5 text-sm font-medium text-[#4A4740]">
            <button
              type="button"
              onClick={() => setActivePage('kaldik')}
              className="hover:text-[#1C1B18] hover:underline whitespace-nowrap shrink-0"
            >
              Kaldik
            </button>
            <button
              type="button"
              onClick={() => setActivePage('jadwal-pelajaran')}
              className="hover:text-[#1C1B18] hover:underline whitespace-nowrap shrink-0"
            >
              Pelajaran
            </button>
            <button
              type="button"
              onClick={() => setActivePage('tabel-kegiatan')}
              className="hover:text-[#1C1B18] hover:underline whitespace-nowrap shrink-0"
            >
              Kegiatan
            </button>
            <button
              type="button"
              onClick={() => setActivePage('unduh-arsip')}
              className="hover:text-[#1C1B18] hover:underline whitespace-nowrap shrink-0"
            >
              Unduh Arsip
            </button>
            <button
              type="button"
              onClick={handleOpenNotifDrawer}
              className="inline-flex items-center gap-1.5 hover:text-[#1C1B18] hover:underline whitespace-nowrap shrink-0"
            >
              <Bell className="h-3.5 w-3.5" />
              Notifikasi{unreadCount > 0 ? ` (${unreadCount})` : ''}
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleOpenNotifDrawer}
              className="rounded-md border border-[#E7E5E0] p-2 text-[#4A4740] hover:bg-[#F4F3F0] xl:hidden"
              aria-label="Buka notifikasi real-time"
            >
              <Bell className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() =>
                isAdmin ? setActivePage('admin-modul') : setActivePage('pendaftaran')
              }
              className="rounded-md bg-[#1C1B18] px-4 py-2 text-xs font-medium text-white hover:bg-[#33312C] whitespace-nowrap shrink-0"
            >
              {isAdmin ? 'Kelola Modul & TA' : 'Daftar Kegiatan'}
            </button>
          </div>
        </header>

        {/* Main Scrollable Workspace Viewport */}
        <main className="flex-1 overflow-y-auto px-4 py-6 sm:px-8 print:overflow-visible print:p-0">
          {loading ? (
            <div className="mx-auto max-w-5xl space-y-4">
              <div className="h-52 animate-pulse rounded-xl bg-[#EAE7DF]" />
              <div className="grid grid-cols-4 gap-3">
                <div className="h-24 animate-pulse rounded-lg bg-[#EAE7DF]" />
                <div className="h-24 animate-pulse rounded-lg bg-[#EAE7DF]" />
                <div className="h-24 animate-pulse rounded-lg bg-[#EAE7DF]" />
                <div className="h-24 animate-pulse rounded-lg bg-[#EAE7DF]" />
              </div>
              <div className="h-64 animate-pulse rounded-xl bg-[#EAE7DF]" />
            </div>
          ) : (
            <>
              {activePage === 'beranda' && (
                <NotionBlocksCanvas
                  settings={portal.settings}
                  selectedPeriod={selectedPeriod}
                  blocks={portal.blocks}
                  activities={scopedActivities}
                  kaldik={scopedKaldik}
                  gallery={scopedGallery}
                  notifications={portal.notifications}
                  isAdmin={isAdmin}
                  onNavigate={setActivePage}
                  onOpenNotifications={handleOpenNotifDrawer}
                  onQuickRegister={handleQuickRegister}
                  onSelectGalleryItem={handleSelectGalleryFromHome}
                  onUpdateBlock={updateBlock}
                  onAddBlock={addBlock}
                  onReorderBlocks={reorderBlocks}
                  onDeleteBlock={deleteBlock}
                />
              )}

              {activePage === 'kaldik' && (
                <KaldikView
                  selectedPeriod={selectedPeriod}
                  kaldik={scopedKaldik}
                  isAdmin={isAdmin}
                  onAddKaldik={addKaldik}
                  onDeleteKaldik={deleteKaldik}
                />
              )}

              {activePage === 'jadwal-pelajaran' && (
                <LessonScheduleView
                  schoolName={portal.settings.schoolName}
                  selectedPeriod={selectedPeriod}
                  schedules={scopedSchedules}
                  isAdmin={isAdmin}
                  onAddSchedule={addSchedule}
                  onDeleteSchedule={deleteSchedule}
                />
              )}

              {activePage === 'tabel-kegiatan' && (
                <ActivityTableView
                  selectedPeriod={selectedPeriod}
                  activities={scopedActivities}
                  allKaldik={portal.kaldik}
                  isAdmin={isAdmin}
                  onQuickRegister={handleQuickRegister}
                  onAddActivity={addActivity}
                  onUpdateActivity={updateActivity}
                  onDeleteActivity={deleteActivity}
                  initialSelectedId={peekActivityId}
                  onClearInitialSelected={() => setPeekActivityId(null)}
                />
              )}

              {activePage === 'pendaftaran' && (
                <RegistrationView
                  selectedPeriod={selectedPeriod}
                  activities={scopedActivities}
                  registrations={scopedRegistrations}
                  preselectedActivityId={preselectedRegActivityId}
                  isAdmin={isAdmin}
                  onSubmitRegistration={submitRegistration}
                  onUpdateRegistrationStatus={updateRegistrationStatus}
                />
              )}

              {activePage === 'galeri' && (
                <GalleryView
                  selectedPeriod={selectedPeriod}
                  gallery={scopedGallery}
                  canManage={canManageGallery}
                  onAddGalleryItem={addGalleryItem}
                  onDeleteGalleryItem={deleteGalleryItem}
                  selectedItem={selectedGalleryItem}
                  onSelectItem={setSelectedGalleryItem}
                />
              )}

              {activePage === 'unduh-arsip' && (
                <ArchiveDownloadView
                  portal={portal}
                  selectedPeriod={selectedPeriod}
                  isAdmin={isAdmin}
                  onAddArchive={addArchive}
                  onUpdateArchive={updateArchive}
                  onDeleteArchive={deleteArchive}
                />
              )}

              {activePage === 'admin-modul' && isAdmin && (
                <AdminModuleManager
                  settings={portal.settings}
                  academicPeriods={portal.academicPeriods}
                  selectedPeriodId={selectedPeriod.id}
                  onSelectPeriod={setSelectedPeriodId}
                  activities={portal.activities}
                  blocks={portal.blocks}
                  onSaveSettings={saveSettings}
                  onCreatePeriod={createPeriod}
                  onUpdatePeriod={updatePeriod}
                  onDeletePeriod={deletePeriod}
                  onDuplicateActivities={duplicateActivities}
                  onUpdateBlock={updateBlock}
                  onAddBlock={addBlock}
                  onReorderBlocks={reorderBlocks}
                  onDeleteBlock={deleteBlock}
                  onBroadcastNotification={broadcastNotification}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Real-Time Notification Drawer */}
      <NotificationDrawer
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        notifications={portal.notifications}
        isAdmin={isAdmin}
        wsConnected={wsConnected}
        onBroadcastNotification={broadcastNotification}
        onNavigateToActivity={handleNavigateToActivityFromNotif}
      />

      {/* Live WebSocket Toast Banner */}
      {liveToast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 w-full max-w-sm rounded-xl border border-[#D6D3CB] bg-white p-4 shadow-lg"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-teal-700">
                Notifikasi Jadwal Real-Time · {liveToast.targetAudience}
              </p>
              <p className="mt-1 text-sm font-semibold text-[#1C1B18]">
                {liveToast.judul}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#4A4740]">
                {liveToast.pesan}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setLiveToast(null)}
              className="rounded p-1 text-[#6B675F] hover:bg-[#F4F3F0]"
              aria-label="Tutup notifikasi"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setLiveToast(null);
                handleOpenNotifDrawer();
              }}
              className="text-xs font-semibold text-teal-700 hover:underline"
            >
              Buka Semua Notifikasi
            </button>
          </div>
        </div>
      )}

      {/* Admin Access PIN Verification Modal */}
      {adminModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/35"
            onClick={() => setAdminModalOpen(false)}
            aria-hidden="true"
          />
          <form
            onSubmit={(e) => {
              e.preventDefault();
              verifyAdminPin(adminPin);
            }}
            className="relative z-10 w-full max-w-sm rounded-xl border border-[#E7E5E0] bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 text-[#1C1B18]" />
                <h2 className="text-base font-semibold text-[#1C1B18]">
                  Masuk Mode Admin Sekolah
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setAdminModalOpen(false)}
                className="rounded p-1 text-[#6B675F] hover:bg-[#F4F3F0]"
                aria-label="Tutup modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs leading-relaxed text-[#4A4740]">
              Masukkan kode akses admin untuk menyunting modul Notion, mengelola tahun
              ajaran, menduplikasi agenda, dan menyiarkan notifikasi jadwal real-time.
            </p>
            {adminPinError && (
              <p className="rounded bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                {adminPinError}
              </p>
            )}
            <div>
              <label className="block text-xs font-medium text-[#6B675F]">
                Kode Akses Admin
              </label>
              <input
                type="password"
                autoFocus
                value={adminPin}
                onChange={(e) => setAdminPin(e.target.value)}
                placeholder="Masukkan PIN (default: 2026)"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 font-mono text-sm focus:border-[#1C1B18] focus:outline-none"
              />
            </div>
            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => verifyAdminPin('2026')}
                className="text-xs font-medium text-teal-700 hover:underline"
              >
                Gunakan PIN Demo (2026)
              </button>
              <button
                type="submit"
                className="rounded-md bg-[#1C1B18] px-4 py-2 text-xs font-medium text-white hover:bg-[#33312C]"
              >
                Aktifkan Mode Admin
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
