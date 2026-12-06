import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bell, Database, Lock, Menu, Moon, ShieldCheck, Sun, X } from 'lucide-react';
import { A4PrintPreviewModal } from './components/A4PrintPreviewModal';
import { ActivityTableView } from './components/ActivityTableView';
import { AdminModuleManager } from './components/AdminModuleManager';
import { AlumniView } from './components/AlumniView';
import { ArchiveDownloadView } from './components/ArchiveDownloadView';
import { BimbinganKonselingView } from './components/BimbinganKonselingView';
import { ClassesView } from './components/ClassesView';
import { CodeRegistryView } from './components/CodeRegistryView';
import { CompetitionsView } from './components/CompetitionsView';
import { DataFormulirView } from './components/DataFormulirView';
import { DataKampusView } from './components/DataKampusView';
import { DataOpdView } from './components/DataOpdView';
import { DataPindahanView } from './components/DataPindahanView';
import { DataPmView } from './components/DataPmView';
import { DataPresentasiKampusView } from './components/DataPresentasiKampusView';
import { DataUjianView } from './components/DataUjianView';
import { DiknasCalendarView } from './components/DiknasCalendarView';
import { ExtracurricularsView } from './components/ExtracurricularsView';
import { FacilitiesView } from './components/FacilitiesView';
import { GalleryView } from './components/GalleryView';
import { GuruAdminA4PrintMenu } from './components/GuruAdminA4PrintMenu';
import { InfoDinasView } from './components/InfoDinasView';
import { InfoSekolahAlJannahView } from './components/InfoSekolahAlJannahView';
import { InternshipsView } from './components/InternshipsView';
import { KaldikView } from './components/KaldikView';
import { LearningGalleryView } from './components/LearningGalleryView';
import { LessonScheduleView } from './components/LessonScheduleView';
import { MgmpView } from './components/MgmpView';
import { NotificationDrawer } from './components/NotificationDrawer';
import { NotionBlocksCanvas } from './components/NotionBlocksCanvas';
import { NotionSidebar } from './components/NotionSidebar';
import { OsisView } from './components/OsisView';
import { PartnershipsView } from './components/PartnershipsView';
import { ProgramKegiatanView } from './components/ProgramKegiatanView';
import { RegistrationView } from './components/RegistrationView';
import { SchoolProfileView } from './components/SchoolProfileView';
import { PrintConfidentialityFooter } from './components/SecurityIndicators';
import { StudentsView } from './components/StudentsView';
import { StudentAchievementsView } from './components/StudentAchievementsView';
import { StudentAttendanceView } from './components/StudentAttendanceView';
import { StudentDisciplineView } from './components/StudentDisciplineView';
import { StudentProfileView } from './components/StudentProfileView';
import { SubjectsView } from './components/SubjectsView';
import { TahsinTahfizView } from './components/TahsinTahfizView';
import { TeacherMeetingsView } from './components/TeacherMeetingsView';
import { TeacherPiketView } from './components/TeacherPiketView';
import { TeachersStaffView } from './components/TeachersStaffView';
import { TeacherTrainingsView } from './components/TeacherTrainingsView';
import { INITIAL_PORTAL_DATA } from './data/initialPortalData';
import { clearPortalAuthSession, portalFetch, setPortalAuthSession } from './utils/authClient';
import {
  extractPortalDocumentFromMain,
  inspectMainPrintCapabilities,
  type ExtractedPortalDocument,
} from './utils/a4DomExtractor';
import { triggerFileDownload } from './utils/formatters';
import { registerPrintCoordinator, type A4Orientation } from './utils/printCoordinator';
import { buildConfidentialCsv, detectDataModeStatus } from './utils/security';
import type {
  AcademicPeriod,
  ActivityItem,
  AlumniItem,
  ArchiveDocumentItem,
  BkServiceProgramItem,
  CampusInfoItem,
  CampusPresentationItem,
  ClassRoomItem,
  CompetitionItem,
  CounselingNoteItem,
  CounselingRequestItem,
  DiknasCalendarItem,
  DinasDocumentItem,
  ExamItem,
  ExtracurricularItem,
  GalleryItem,
  InternshipItem,
  KaldikItem,
  LessonScheduleItem,
  MgmpItem,
  MgmpRegistrationItem,
  NotificationItem,
  NotificationType,
  NotionModuleBlock,
  OpdApplicantItem,
  OsisMemberItem,
  PageId,
  PartnershipItem,
  PmSessionItem,
  PortalSettings,
  PortalState,
  ProgramKegiatanItem,
  RegistrationItem,
  RegistrationStatus,
  SchoolFacilityItem,
  SchoolInfoItem,
  StudentAchievementItem,
  StudentAttendanceItem,
  StudentDisciplineItem,
  StudentFormSubmissionItem,
  StudentItem,
  StudentTransferItem,
  StudentWorkItem,
  SubjectItem,
  TahsinTahfizItem,
  TeacherMeetingItem,
  TeacherPiketDutyItem,
  TeacherPiketJobdeskItem,
  TeacherStaffItem,
  TeacherTrainingItem,
  UserRole,
} from './types/portal';

const PAGE_LABELS: Record<PageId, string> = {
  beranda: 'Beranda Modul',
  kaldik: 'Kalender Pendidikan',
  'jadwal-pelajaran': 'Jadwal Pelajaran',
  'data-ujian': 'Data Ujian',
  'data-pm': 'Data PM',
  'data-kampus': 'Data Kampus',
  'presentasi-kampus': 'Data Presentasi Kampus',
  'tahsin-tahfiz': 'Data Tahfiz',
  'data-alumni': 'Data Alumni',
  'data-opd': 'Data OPD',
  'data-siswa': 'Data Siswa',
  'data-pindahan': 'Data Pindahan',
  'profil-siswa': 'Profil Siswa',
  'data-guru': 'Data Guru & Staf',
  'data-kelas': 'Data Kelas',
  'data-pelajaran': 'Data Pelajaran',
  'data-ekskul': 'Data Ekskul',
  'data-magang': 'Data Magang',
  'data-kerja-sama': 'Data Kerja Sama',
  'data-kompetisi': 'Data Kompetisi',
  'data-osis': 'Data OSIS',
  'data-pelatihan-guru': 'Data Pelatihan Guru',
  'data-rapat-guru': 'Data Rapat Guru',
  'data-piket-guru': 'Data Piket Guru',
  'data-mgmp': 'Data MGMP',
  'kalender-diknas': 'Kalender Nasional',
  'info-dinas': 'Info Dinas Pendidikan',
  'info-sekolah-al-jannah': 'Info Sekolah Al-Jannah',
  'prestasi-siswa': 'Data Prestasi',
  'kehadiran-siswa': 'Data Kehadiran',
  'catatan-kedisiplinan': 'Catatan Kedisiplinan',
  'bimbingan-konseling': 'Bimbingan Konseling',
  'data-formulir': 'Data Formulir',
  'tabel-kegiatan': 'Jadwal Kegiatan',
  'program-kegiatan': 'Data Program Kegiatan',
  pendaftaran: 'Pendaftaran Daring',
  galeri: 'Galeri Kegiatan',
  'galeri-pembelajaran': 'Galeri Pembelajaran',
  'fasilitas-sekolah': 'Fasilitas Sekolah',
  'profil-sekolah': 'Profil Sekolah',
  'unduh-arsip': 'Unduh Arsip',
  'menu-kode': 'Menu Kode',
  'admin-modul': 'Kelola Modul & TA',
};

export default function App() {
  const [portal, setPortal] = useState<PortalState>(INITIAL_PORTAL_DATA);
  const [loading, setLoading] = useState(true);
  const [activePage, setActivePage] = useState<PageId>('beranda');
  const [role, setRole] = useState<UserRole>('siswa');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      if (typeof document !== 'undefined' && document.documentElement.classList.contains('dark')) {
        return 'dark';
      }
      return typeof window !== 'undefined' && window.localStorage.getItem('portal_theme') === 'dark'
        ? 'dark'
        : 'light';
    } catch {
      return 'light';
    }
  });

  useEffect(() => {
    try {
      document.documentElement.classList.toggle('dark', theme === 'dark');
      window.localStorage.setItem('portal_theme', theme);
    } catch {
      // Ignore storage failures
    }
  }, [theme]);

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
  const [preselectedProfileStudentId, setPreselectedProfileStudentId] = useState<string | null>(
    null
  );
  const [preselectedTransferId, setPreselectedTransferId] = useState<string | null>(null);
  const [highlightedStudentId, setHighlightedStudentId] = useState<string | null>(null);
  const [peekActivityId, setPeekActivityId] = useState<string | null>(null);
  const [selectedGalleryItem, setSelectedGalleryItem] = useState<GalleryItem | null>(null);

  // Admin PIN modal & server-side auth status
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [adminPin, setAdminPin] = useState('');
  const [adminPinConfirm, setAdminPinConfirm] = useState('');
  const [adminPinError, setAdminPinError] = useState('');
  const [adminAuthStatus, setAdminAuthStatus] = useState<{
    adminConfigured: boolean;
    envManaged: boolean;
  }>({ adminConfigured: true, envManaged: false });
  const [activeTeacherId, setActiveTeacherId] = useState<string | null>(null);
  const [activeTeacherName, setActiveTeacherName] = useState<string | null>(null);
  const [teacherPickerOpen, setTeacherPickerOpen] = useState(false);
  const [showFallbackPrintKop, setShowFallbackPrintKop] = useState(false);
  const [printToast, setPrintToast] = useState<{
    text: string;
    tone: 'ok' | 'err' | 'info';
  } | null>(null);
  const printToastTimerRef = useRef<number | null>(null);
  const [a4PreviewState, setA4PreviewState] = useState<{
    open: boolean;
    docData: ExtractedPortalDocument | null;
    orientation: A4Orientation;
    blockedBySandbox: boolean;
    reasonMessage: string;
  }>({
    open: false,
    docData: null,
    orientation: 'portrait',
    blockedBySandbox: false,
    reasonMessage: '',
  });
  const mainContentRef = useRef<HTMLElement | null>(null);
  const roleRef = useRef<UserRole>(role);

  useEffect(() => {
    roleRef.current = role;
  }, [role]);

  const showPrintNotification = useCallback(
    (toast: { text: string; tone: 'ok' | 'err' | 'info' }) => {
      setPrintToast(toast);
      if (printToastTimerRef.current) {
        window.clearTimeout(printToastTimerRef.current);
      }
      printToastTimerRef.current = window.setTimeout(() => {
        setPrintToast(null);
      }, 5500);
    },
    []
  );

  const isAdmin = role === 'admin';
  const canAccessStaffMenus = role === 'admin' || role === 'guru';
  const canUseFormats = role === 'admin' || role === 'guru' || role === 'staf';
  const canManageGallery = canUseFormats;
  const canManageAlumni = canUseFormats;

  const selectedPeriod: AcademicPeriod = useMemo(() => {
    const periods = portal.academicPeriods || INITIAL_PORTAL_DATA.academicPeriods;
    return (
      periods.find((p) => p.id === selectedPeriodId) ||
      periods.find((p) => p.isDefault) ||
      periods[0]
    );
  }, [portal.academicPeriods, selectedPeriodId]);

  useEffect(() => {
    const unregister = registerPrintCoordinator({
      openPreviewModal: (req) => {
        try {
          const mainEl = mainContentRef.current;
          const caps = inspectMainPrintCapabilities(mainEl);
          const roleLabel =
            role === 'admin' ? 'Admin Sekolah' : role === 'guru' ? 'Guru' : 'Pengguna Portal';
          const printedBy =
            role === 'guru'
              ? activeTeacherName || 'Akun Guru Aktif'
              : role === 'admin'
                ? 'Administrator Portal'
                : 'Staf / Siswa';
          const docData = extractPortalDocumentFromMain(mainEl, {
            pageId: activePage,
            fallbackTitle: PAGE_LABELS[activePage],
            schoolName: portal.settings.schoolName,
            academicYear: selectedPeriod.tahunAjaran,
            semester: selectedPeriod.semester,
            periodStatus: selectedPeriod.status,
            roleLabel,
            printedBy,
          });
          setA4PreviewState({
            open: true,
            docData,
            orientation: req.orientation || caps.recommendedOrientation,
            blockedBySandbox: Boolean(req.blockedBySandbox),
            reasonMessage: req.reasonMessage || '',
          });
        } catch (err) {
          showPrintNotification({
            text:
              err instanceof Error
                ? `Gagal menyiapkan pratinjau cetak A4: ${err.message}`
                : 'Gagal menyiapkan pratinjau cetak A4 pada menu ini.',
            tone: 'err',
          });
        }
      },
      setFallbackKop: setShowFallbackPrintKop,
      notifyToast: showPrintNotification,
      getMainEl: () => mainContentRef.current,
    });
    return unregister;
  }, [
    activePage,
    portal.settings.schoolName,
    selectedPeriod,
    role,
    activeTeacherName,
    showPrintNotification,
  ]);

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

  const scopedTahsinTahfiz = useMemo(
    () =>
      (portal.tahsinTahfiz || []).filter(
        (t) =>
          t.tahunAjaran === selectedPeriod.tahunAjaran &&
          t.semester === selectedPeriod.semester
      ),
    [portal.tahsinTahfiz, selectedPeriod]
  );

  const scopedAchievements = useMemo(
    () =>
      (portal.achievements || []).filter(
        (a) =>
          a.tahunAjaran === selectedPeriod.tahunAjaran &&
          a.semester === selectedPeriod.semester
      ),
    [portal.achievements, selectedPeriod]
  );

  const scopedAttendance = useMemo(
    () =>
      (portal.attendance || []).filter(
        (a) =>
          a.tahunAjaran === selectedPeriod.tahunAjaran &&
          a.semester === selectedPeriod.semester
      ),
    [portal.attendance, selectedPeriod]
  );

  const scopedDiscipline = useMemo(
    () =>
      (portal.disciplineRecords || []).filter(
        (d) =>
          d.tahunAjaran === selectedPeriod.tahunAjaran &&
          d.semester === selectedPeriod.semester
      ),
    [portal.disciplineRecords, selectedPeriod]
  );

  const scopedStudentForms = useMemo(
    () =>
      (portal.studentForms || []).filter(
        (f) =>
          f.tahunAjaran === selectedPeriod.tahunAjaran &&
          f.semester === selectedPeriod.semester
      ),
    [portal.studentForms, selectedPeriod]
  );

  const scopedSchoolInfoItems = useMemo(
    () =>
      (portal.schoolInfoItems || []).filter(
        (item) =>
          item.tahunAjaran === selectedPeriod.tahunAjaran &&
          item.semester === selectedPeriod.semester
      ),
    [portal.schoolInfoItems, selectedPeriod]
  );

  const fetchPortal = useCallback(async () => {
    try {
      const res = await portalFetch('/api/portal');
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

  const refreshAdminAuthStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/status');
      if (res.ok) {
        const statusData = (await res.json()) as {
          adminConfigured?: boolean;
          envManaged?: boolean;
        };
        setAdminAuthStatus({
          adminConfigured: Boolean(statusData.adminConfigured),
          envManaged: Boolean(statusData.envManaged),
        });
      }
    } catch {
      // Non-fatal
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function bootstrapSession() {
      try {
        const [roleRes] = await Promise.all([
          fetch('/api/auth/role-session', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ role: 'siswa' }),
          }),
          refreshAdminAuthStatus(),
        ]);
        if (!cancelled && roleRes.ok) {
          const data = (await roleRes.json()) as { token?: string; role?: UserRole };
          if (data.token) {
            setPortalAuthSession(data.token, data.role || 'siswa');
          }
        }
      } catch {
        // Offline fallback
      }
      if (!cancelled) {
        await fetchPortal();
      }
    }
    void bootstrapSession();
    return () => {
      cancelled = true;
    };
  }, [fetchPortal, refreshAdminAuthStatus]);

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
            if (
              roleRef.current === 'admin' ||
              roleRef.current === 'guru' ||
              roleRef.current === 'staf'
            ) {
              void fetchPortal();
            } else {
              setPortal(msg.payload as PortalState);
            }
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
  }, [fetchPortal]);

  async function activateGuruSession(teacher: TeacherStaffItem) {
    try {
      const res = await fetch('/api/auth/role-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: 'guru', teacherId: teacher.id }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          token?: string;
          role?: UserRole;
          teacherId?: string;
          teacherName?: string;
        };
        setPortalAuthSession(
          data.token || null,
          data.role || 'guru',
          data.teacherId || teacher.id,
          data.teacherName || teacher.nama
        );
        setActiveTeacherId(data.teacherId || teacher.id);
        setActiveTeacherName(data.teacherName || teacher.nama);
      } else {
        clearPortalAuthSession();
        setActiveTeacherId(null);
        setActiveTeacherName(null);
      }
    } catch {
      clearPortalAuthSession();
      setActiveTeacherId(null);
      setActiveTeacherName(null);
    }

    roleRef.current = 'guru';
    setRole('guru');
    setTeacherPickerOpen(false);
    await fetchPortal();
  }

  async function handleRequestRoleChange(nextRole: UserRole) {
    if (nextRole === 'admin' && role !== 'admin') {
      setAdminPin('');
      setAdminPinConfirm('');
      setAdminPinError('');
      await refreshAdminAuthStatus();
      setAdminModalOpen(true);
      return;
    }

    if (nextRole === 'guru') {
      setTeacherPickerOpen(true);
      return;
    }

    try {
      const res = await fetch('/api/auth/role-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: nextRole }),
      });
      if (res.ok) {
        const data = (await res.json()) as { token?: string; role?: UserRole };
        setPortalAuthSession(data.token || null, data.role || nextRole);
      } else {
        clearPortalAuthSession();
      }
    } catch {
      clearPortalAuthSession();
    }

    setActiveTeacherId(null);
    setActiveTeacherName(null);
    roleRef.current = nextRole;
    setRole(nextRole);
    await fetchPortal();

    if (activePage === 'admin-modul' || activePage === 'menu-kode') {
      setActivePage('beranda');
    } else if (
      activePage === 'data-opd' ||
      activePage === 'data-siswa' ||
      activePage === 'data-pindahan' ||
      activePage === 'profil-siswa' ||
      activePage === 'data-guru' ||
      activePage === 'data-pelatihan-guru' ||
      activePage === 'data-rapat-guru' ||
      activePage === 'data-piket-guru' ||
      activePage === 'data-mgmp' ||
      activePage === 'kalender-diknas' ||
      activePage === 'info-sekolah-al-jannah' ||
      activePage === 'data-kelas' ||
      activePage === 'data-pelajaran' ||
      activePage === 'data-ekskul' ||
      activePage === 'data-magang' ||
      activePage === 'data-kerja-sama' ||
      activePage === 'program-kegiatan' ||
      activePage === 'prestasi-siswa' ||
      activePage === 'kehadiran-siswa' ||
      activePage === 'catatan-kedisiplinan'
    ) {
      setActivePage('beranda');
    }
  }

  async function verifyAdminPin(pinToCheck: string) {
    setAdminPinError('');
    const cleanPin = pinToCheck.trim();
    if (!cleanPin) {
      setAdminPinError('Masukkan PIN Admin terlebih dahulu.');
      return;
    }
    try {
      const res = await fetch('/api/admin/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: cleanPin }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        token?: string;
        needsSetup?: boolean;
        message?: string;
      };
      if (res.status === 409 && data.needsSetup) {
        setAdminAuthStatus({ adminConfigured: false, envManaged: false });
        setAdminPinError(
          data.message || 'PIN Admin awal belum diatur. Silakan buat PIN Admin terlebih dahulu.'
        );
        return;
      }
      if (!res.ok || !data.token) {
        setAdminPinError(data.message || 'Kode akses admin salah.');
        return;
      }
      setPortalAuthSession(data.token, 'admin');
      setActiveTeacherId(null);
      setActiveTeacherName(null);
      roleRef.current = 'admin';
      setRole('admin');
      setAdminModalOpen(false);
      await fetchPortal();
    } catch {
      setAdminPinError('Gagal memverifikasi kode admin.');
    }
  }

  async function setupInitialAdminPin() {
    setAdminPinError('');
    const cleanPin = adminPin.trim();
    const cleanConfirm = adminPinConfirm.trim();
    if (cleanPin.length < 4) {
      setAdminPinError('PIN Admin minimal 4 karakter.');
      return;
    }
    if (cleanPin !== cleanConfirm) {
      setAdminPinError('Konfirmasi PIN tidak cocok.');
      return;
    }
    try {
      const res = await fetch('/api/auth/admin-setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: cleanPin }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        token?: string;
        message?: string;
      };
      if (!res.ok || !data.token) {
        setAdminPinError(data.message || 'Gagal menetapkan PIN Admin awal.');
        return;
      }
      setAdminAuthStatus({ adminConfigured: true, envManaged: false });
      setPortalAuthSession(data.token, 'admin');
      setActiveTeacherId(null);
      setActiveTeacherName(null);
      roleRef.current = 'admin';
      setRole('admin');
      setAdminModalOpen(false);
      await fetchPortal();
    } catch {
      setAdminPinError('Gagal menyimpan konfigurasi PIN Admin.');
    }
  }

  async function downloadModuleBackup(params: {
    module: string;
    tahunAjaran: string;
    semester: string;
    format: 'json' | 'csv';
  }) {
    const query = new URLSearchParams();
    if (params.module) query.set('module', params.module);
    if (params.tahunAjaran) query.set('tahunAjaran', params.tahunAjaran);
    if (params.semester) query.set('semester', params.semester);

    const res = await portalFetch(`/api/backup?${query.toString()}`);
    const payload = (await res.json()) as {
      message?: string;
      confidentialityNotice?: string;
      exportedAt?: string;
      schoolName?: string;
      dataMode?: string;
      filters?: { module: string; tahunAjaran: string; semester: string };
      data?: Record<string, unknown>;
    };
    if (!res.ok) {
      throw new Error(payload.message || 'Gagal mengunduh cadangan data.');
    }

    const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
    const taSlug = (params.tahunAjaran || 'semua-ta').replace(/[^a-zA-Z0-9_-]+/g, '-');
    const modSlug = (params.module || 'all').replace(/[^a-zA-Z0-9_-]+/g, '-');

    if (params.format === 'json') {
      triggerFileDownload(
        JSON.stringify(payload, null, 2),
        `cadangan-portal-${modSlug}-${taSlug}-${stamp}.json`,
        'application/json;charset=utf-8;'
      );
      return;
    }

    const dataObj = payload.data || {};
    const targetItems =
      params.module !== 'all' && Array.isArray(dataObj[params.module])
        ? (dataObj[params.module] as Record<string, unknown>[])
        : null;

    if (targetItems && targetItems.length > 0) {
      const headers = Array.from(
        targetItems.reduce((set, row) => {
          Object.keys(row || {}).forEach((k) => set.add(k));
          return set;
        }, new Set<string>())
      );
      const rows = targetItems.map((row) =>
        headers.map((key) => {
          const val = row[key];
          if (val === null || val === undefined) return '';
          if (typeof val === 'object') return JSON.stringify(val);
          return String(val);
        })
      );
      const csv = buildConfidentialCsv(headers, rows, {
        moduleName: `Cadangan Modul ${params.module}`,
        periodLabel: `${params.tahunAjaran || 'Semua TA'} · ${params.semester || 'Semua Semester'}`,
        extraNote: `Mode data: ${payload.dataMode || 'simulasi'}`,
      });
      triggerFileDownload(
        csv,
        `cadangan-${modSlug}-${taSlug}-${stamp}.csv`,
        'text/csv;charset=utf-8;'
      );
      return;
    }

    const summaryRows = Object.entries(dataObj).map(([key, value]) => [
      key,
      Array.isArray(value) ? String(value.length) : typeof value === 'object' ? '1 objek' : String(value),
      params.tahunAjaran || 'Semua TA',
      params.semester || 'Semua Semester',
    ]);
    const csv = buildConfidentialCsv(
      ['Modul', 'Jumlah Entri', 'Filter Tahun Ajaran', 'Filter Semester'],
      summaryRows,
      {
        moduleName: 'Ringkasan Cadangan Seluruh Modul',
        periodLabel: `${params.tahunAjaran || 'Semua TA'} · ${params.semester || 'Semua Semester'}`,
        extraNote: 'Untuk memulihkan data penuh lintas modul, gunakan format Cadangan JSON.',
      }
    );
    triggerFileDownload(
      csv,
      `ringkasan-cadangan-${taSlug}-${stamp}.csv`,
      'text/csv;charset=utf-8;'
    );
  }

  // --- API Mutations ---

  async function saveSettings(patch: Partial<PortalSettings>) {
    const res = await portalFetch('/api/settings', {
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
    const res = await portalFetch('/api/periods', {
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
    const res = await portalFetch(`/api/periods/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) await fetchPortal();
  }

  async function deletePeriod(id: string) {
    const res = await portalFetch(`/api/periods/${id}`, { method: 'DELETE' });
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
    const res = await portalFetch('/api/activities/duplicate', {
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
    const res = await portalFetch('/api/activities', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) await fetchPortal();
  }

  async function updateActivity(id: string, patch: Partial<ActivityItem>) {
    const res = await portalFetch(`/api/activities/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) await fetchPortal();
  }

  async function deleteActivity(id: string) {
    const res = await portalFetch(`/api/activities/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addKaldik(payload: Omit<KaldikItem, 'id'>) {
    const res = await portalFetch('/api/kaldik', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) await fetchPortal();
  }

  async function deleteKaldik(id: string) {
    const res = await portalFetch(`/api/kaldik/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addSchedule(payload: Omit<LessonScheduleItem, 'id'>) {
    const res = await portalFetch('/api/schedules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) await fetchPortal();
  }

  async function deleteSchedule(id: string) {
    const res = await portalFetch(`/api/schedules/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addAlumni(payload: Omit<AlumniItem, 'id'>) {
    const res = await portalFetch('/api/alumni', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) await fetchPortal();
  }

  async function updateAlumni(id: string, patch: Partial<AlumniItem>) {
    const res = await portalFetch(`/api/alumni/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) await fetchPortal();
  }

  async function deleteAlumni(id: string) {
    const res = await portalFetch(`/api/alumni/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addStudent(payload: Omit<StudentItem, 'id'>): Promise<StudentItem | void> {
    const res = await portalFetch('/api/students', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const created = (await res.json()) as StudentItem;
      await fetchPortal();
      return created;
    }
  }

  async function updateStudent(id: string, patch: Partial<StudentItem>) {
    const res = await portalFetch(`/api/students/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) await fetchPortal();
  }

  async function deleteStudent(id: string) {
    const res = await portalFetch(`/api/students/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addTeacher(
    payload: Omit<TeacherStaffItem, 'id'>
  ): Promise<TeacherStaffItem | void> {
    const res = await portalFetch('/api/teachers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const created = (await res.json()) as TeacherStaffItem;
      await fetchPortal();
      return created;
    }
  }

  async function updateTeacher(id: string, patch: Partial<TeacherStaffItem>) {
    const res = await portalFetch(`/api/teachers/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) await fetchPortal();
  }

  async function deleteTeacher(id: string) {
    const res = await portalFetch(`/api/teachers/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addClassRoom(payload: Omit<ClassRoomItem, 'id'>) {
    const res = await portalFetch('/api/classes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) await fetchPortal();
  }

  async function updateClassRoom(id: string, patch: Partial<ClassRoomItem>) {
    const res = await portalFetch(`/api/classes/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) await fetchPortal();
  }

  async function deleteClassRoom(id: string) {
    const res = await portalFetch(`/api/classes/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addSubject(payload: Omit<SubjectItem, 'id'>) {
    const res = await portalFetch('/api/subjects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) await fetchPortal();
  }

  async function updateSubject(id: string, patch: Partial<SubjectItem>) {
    const res = await portalFetch(`/api/subjects/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) await fetchPortal();
  }

  async function deleteSubject(id: string) {
    const res = await portalFetch(`/api/subjects/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addExtracurricular(payload: Omit<ExtracurricularItem, 'id'>) {
    const res = await portalFetch('/api/extracurriculars', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) await fetchPortal();
  }

  async function updateExtracurricular(id: string, patch: Partial<ExtracurricularItem>) {
    const res = await portalFetch(`/api/extracurriculars/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) await fetchPortal();
  }

  async function deleteExtracurricular(id: string) {
    const res = await portalFetch(`/api/extracurriculars/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addInternship(payload: Omit<InternshipItem, 'id'>) {
    const res = await portalFetch('/api/internships', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) await fetchPortal();
  }

  async function updateInternship(id: string, patch: Partial<InternshipItem>) {
    const res = await portalFetch(`/api/internships/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) await fetchPortal();
  }

  async function deleteInternship(id: string) {
    const res = await portalFetch(`/api/internships/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addPartnership(payload: Omit<PartnershipItem, 'id'>) {
    const res = await portalFetch('/api/partnerships', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) await fetchPortal();
  }

  async function updatePartnership(id: string, patch: Partial<PartnershipItem>) {
    const res = await portalFetch(`/api/partnerships/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) await fetchPortal();
  }

  async function deletePartnership(id: string) {
    const res = await portalFetch(`/api/partnerships/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addCompetition(payload: Omit<CompetitionItem, 'id'>) {
    const res = await portalFetch('/api/competitions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) await fetchPortal();
  }

  async function updateCompetition(id: string, patch: Partial<CompetitionItem>) {
    const res = await portalFetch(`/api/competitions/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) await fetchPortal();
  }

  async function deleteCompetition(id: string) {
    const res = await portalFetch(`/api/competitions/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addTahsinRecord(payload: Omit<TahsinTahfizItem, 'id'>) {
    const res = await portalFetch('/api/tahsin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) await fetchPortal();
  }

  async function updateTahsinRecord(id: string, patch: Partial<TahsinTahfizItem>) {
    const res = await portalFetch(`/api/tahsin/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) await fetchPortal();
  }

  async function deleteTahsinRecord(id: string) {
    const res = await portalFetch(`/api/tahsin/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addAchievementRecord(payload: Omit<StudentAchievementItem, 'id'>) {
    const res = await portalFetch('/api/achievements', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) await fetchPortal();
  }

  async function updateAchievementRecord(id: string, patch: Partial<StudentAchievementItem>) {
    const res = await portalFetch(`/api/achievements/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) await fetchPortal();
  }

  async function deleteAchievementRecord(id: string) {
    const res = await portalFetch(`/api/achievements/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addAttendanceRecord(payload: Omit<StudentAttendanceItem, 'id'>) {
    const res = await portalFetch('/api/attendance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) await fetchPortal();
  }

  async function updateAttendanceRecord(id: string, patch: Partial<StudentAttendanceItem>) {
    const res = await portalFetch(`/api/attendance/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) await fetchPortal();
  }

  async function deleteAttendanceRecord(id: string) {
    const res = await portalFetch(`/api/attendance/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addDisciplineRecord(payload: Omit<StudentDisciplineItem, 'id'>) {
    const res = await portalFetch('/api/discipline', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) await fetchPortal();
  }

  async function updateDisciplineRecord(id: string, patch: Partial<StudentDisciplineItem>) {
    const res = await portalFetch(`/api/discipline/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) await fetchPortal();
  }

  async function deleteDisciplineRecord(id: string) {
    const res = await portalFetch(`/api/discipline/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addArchive(
    payload: Omit<ArchiveDocumentItem, 'id'>
  ): Promise<ArchiveDocumentItem | void> {
    const res = await portalFetch('/api/archives', {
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
    const res = await portalFetch(`/api/archives/${id}`, {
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
    const res = await portalFetch(`/api/archives/${id}`, { method: 'DELETE' });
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
    const res = await portalFetch('/api/registrations', {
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
    const res = await portalFetch(`/api/registrations/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (res.ok) await fetchPortal();
  }

  async function addGalleryItem(
    payload: Omit<GalleryItem, 'id'>
  ): Promise<GalleryItem | void> {
    const res = await portalFetch('/api/gallery', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const created = (await res.json()) as GalleryItem;
      await fetchPortal();
      return created;
    }
  }

  async function updateGalleryItem(
    id: string,
    payload: Partial<GalleryItem>
  ): Promise<GalleryItem | void> {
    const res = await portalFetch(`/api/gallery/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const updated = (await res.json()) as GalleryItem;
      await fetchPortal();
      return updated;
    }
  }

  async function deleteGalleryItem(id: string) {
    const res = await portalFetch(`/api/gallery/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addFacility(
    payload: Omit<SchoolFacilityItem, 'id'>
  ): Promise<SchoolFacilityItem | void> {
    const res = await portalFetch('/api/facilities', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const created = (await res.json()) as SchoolFacilityItem;
      await fetchPortal();
      return created;
    }
  }

  async function updateFacility(
    id: string,
    payload: Partial<SchoolFacilityItem>
  ): Promise<SchoolFacilityItem | void> {
    const res = await portalFetch(`/api/facilities/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const updated = (await res.json()) as SchoolFacilityItem;
      await fetchPortal();
      return updated;
    }
  }

  async function deleteFacility(id: string) {
    const res = await portalFetch(`/api/facilities/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addOsisMember(payload: Omit<OsisMemberItem, 'id'>) {
    const res = await portalFetch('/api/osis', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) await fetchPortal();
  }

  async function updateOsisMember(id: string, patch: Partial<OsisMemberItem>) {
    const res = await portalFetch(`/api/osis/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) await fetchPortal();
  }

  async function deleteOsisMember(id: string) {
    const res = await portalFetch(`/api/osis/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function extractErrorMessage(res: Response, fallback: string): Promise<string> {
    try {
      const data = (await res.json()) as { message?: string };
      return data.message || fallback;
    } catch {
      return fallback;
    }
  }

  async function addTeacherTraining(payload: Omit<TeacherTrainingItem, 'id'>) {
    const res = await portalFetch('/api/teacher-trainings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error(await extractErrorMessage(res, 'Gagal menyimpan data pelatihan guru.'));
    }
    await fetchPortal();
  }

  async function updateTeacherTraining(id: string, patch: Partial<TeacherTrainingItem>) {
    const res = await portalFetch(`/api/teacher-trainings/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      throw new Error(await extractErrorMessage(res, 'Gagal memperbarui data pelatihan guru.'));
    }
    await fetchPortal();
  }

  async function deleteTeacherTraining(id: string) {
    const res = await portalFetch(`/api/teacher-trainings/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addTeacherMeeting(payload: Omit<TeacherMeetingItem, 'id'>) {
    const res = await portalFetch('/api/teacher-meetings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error(await extractErrorMessage(res, 'Gagal menyimpan data rapat guru.'));
    }
    await fetchPortal();
  }

  async function updateTeacherMeeting(id: string, patch: Partial<TeacherMeetingItem>) {
    const res = await portalFetch(`/api/teacher-meetings/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      throw new Error(await extractErrorMessage(res, 'Gagal memperbarui data rapat guru.'));
    }
    await fetchPortal();
  }

  async function deleteTeacherMeeting(id: string) {
    const res = await portalFetch(`/api/teacher-meetings/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addLearningWork(payload: Omit<StudentWorkItem, 'id'>) {
    const res = await portalFetch('/api/learning-gallery', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error(await extractErrorMessage(res, 'Gagal menyimpan karya siswa.'));
    }
    await fetchPortal();
  }

  async function updateLearningWork(id: string, patch: Partial<StudentWorkItem>) {
    const res = await portalFetch(`/api/learning-gallery/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      throw new Error(await extractErrorMessage(res, 'Gagal memperbarui karya siswa.'));
    }
    await fetchPortal();
  }

  async function deleteLearningWork(id: string) {
    const res = await portalFetch(`/api/learning-gallery/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addDiknasItem(payload: Omit<DiknasCalendarItem, 'id'>) {
    const res = await portalFetch('/api/diknas-calendar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error(await extractErrorMessage(res, 'Gagal menyimpan agenda Kalender Nasional.'));
    }
    await fetchPortal();
  }

  async function updateDiknasItem(id: string, patch: Partial<DiknasCalendarItem>) {
    const res = await portalFetch(`/api/diknas-calendar/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      throw new Error(await extractErrorMessage(res, 'Gagal memperbarui agenda Kalender Nasional.'));
    }
    await fetchPortal();
  }

  async function deleteDiknasItem(id: string) {
    const res = await portalFetch(`/api/diknas-calendar/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addMgmp(payload: Omit<MgmpItem, 'id'>) {
    const res = await portalFetch('/api/mgmp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error(await extractErrorMessage(res, 'Gagal menambahkan data MGMP.'));
    }
    await fetchPortal();
  }

  async function updateMgmp(id: string, patch: Partial<MgmpItem>) {
    const res = await portalFetch(`/api/mgmp/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      throw new Error(await extractErrorMessage(res, 'Gagal memperbarui data MGMP.'));
    }
    await fetchPortal();
  }

  async function deleteMgmp(id: string) {
    const res = await portalFetch(`/api/mgmp/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function registerMgmp(payload: Omit<MgmpRegistrationItem, 'id' | 'createdAt'>) {
    const res = await portalFetch('/api/mgmp-registrations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error(await extractErrorMessage(res, 'Gagal mendaftar ke MGMP.'));
    }
    await fetchPortal();
  }

  async function updateMgmpRegistrationStatus(
    id: string,
    status: 'Terdaftar' | 'Dikonfirmasi'
  ) {
    const res = await portalFetch(`/api/mgmp-registrations/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (res.ok) await fetchPortal();
  }

  async function deleteMgmpRegistration(id: string) {
    const res = await portalFetch(`/api/mgmp-registrations/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addBkRequest(payload: Omit<CounselingRequestItem, 'id' | 'createdAt'>) {
    const res = await portalFetch('/api/bk/requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error(await extractErrorMessage(res, 'Gagal mengirim pengajuan konsultasi BK.'));
    }
    await fetchPortal();
  }

  async function updateBkRequest(id: string, patch: Partial<CounselingRequestItem>) {
    const res = await portalFetch(`/api/bk/requests/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      throw new Error(await extractErrorMessage(res, 'Gagal memperbarui pengajuan konsultasi BK.'));
    }
    await fetchPortal();
  }

  async function deleteBkRequest(id: string) {
    const res = await portalFetch(`/api/bk/requests/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addBkNote(payload: Omit<CounselingNoteItem, 'id' | 'createdAt'>) {
    const res = await portalFetch('/api/bk/notes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error(await extractErrorMessage(res, 'Gagal menyimpan catatan konsultasi BK.'));
    }
    await fetchPortal();
  }

  async function updateBkNote(id: string, patch: Partial<CounselingNoteItem>) {
    const res = await portalFetch(`/api/bk/notes/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      throw new Error(await extractErrorMessage(res, 'Gagal memperbarui catatan konsultasi BK.'));
    }
    await fetchPortal();
  }

  async function deleteBkNote(id: string) {
    const res = await portalFetch(`/api/bk/notes/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addBkCampus(payload: Omit<CampusInfoItem, 'id' | 'createdAt'>) {
    const res = await portalFetch('/api/bk/campuses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error(await extractErrorMessage(res, 'Gagal menyimpan data kampus.'));
    }
    await fetchPortal();
  }

  async function updateBkCampus(id: string, patch: Partial<CampusInfoItem>) {
    const res = await portalFetch(`/api/bk/campuses/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      throw new Error(await extractErrorMessage(res, 'Gagal memperbarui data kampus.'));
    }
    await fetchPortal();
  }

  async function deleteBkCampus(id: string) {
    const res = await portalFetch(`/api/bk/campuses/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addBkProgram(payload: Omit<BkServiceProgramItem, 'id' | 'createdAt'>) {
    const res = await portalFetch('/api/bk/programs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error(await extractErrorMessage(res, 'Gagal menyimpan program layanan BK.'));
    }
    await fetchPortal();
  }

  async function updateBkProgram(id: string, patch: Partial<BkServiceProgramItem>) {
    const res = await portalFetch(`/api/bk/programs/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      throw new Error(await extractErrorMessage(res, 'Gagal memperbarui program layanan BK.'));
    }
    await fetchPortal();
  }

  async function deleteBkProgram(id: string) {
    const res = await portalFetch(`/api/bk/programs/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addExam(payload: Omit<ExamItem, 'id' | 'createdAt'>) {
    const res = await portalFetch('/api/exams', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error(await extractErrorMessage(res, 'Gagal menyimpan data ujian.'));
    }
    await fetchPortal();
  }

  async function updateExam(id: string, patch: Partial<ExamItem>) {
    const res = await portalFetch(`/api/exams/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      throw new Error(await extractErrorMessage(res, 'Gagal memperbarui data ujian.'));
    }
    await fetchPortal();
  }

  async function deleteExam(id: string) {
    const res = await portalFetch(`/api/exams/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function syncAllExams() {
    const res = await portalFetch('/api/exams/sync-all', { method: 'POST' });
    if (!res.ok) {
      throw new Error(await extractErrorMessage(res, 'Gagal menyinkronkan jadwal ujian.'));
    }
    const data = (await res.json()) as {
      count: number;
      syncedKaldik: number;
      syncedActivities: number;
    };
    await fetchPortal();
    return data;
  }

  async function addPmSession(payload: Omit<PmSessionItem, 'id' | 'createdAt'>) {
    const res = await portalFetch('/api/pm/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error(await extractErrorMessage(res, 'Gagal menyimpan sesi PM.'));
    }
    await fetchPortal();
  }

  async function updatePmSession(id: string, patch: Partial<PmSessionItem>) {
    const res = await portalFetch(`/api/pm/sessions/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      throw new Error(await extractErrorMessage(res, 'Gagal memperbarui sesi PM.'));
    }
    await fetchPortal();
  }

  async function deletePmSession(id: string) {
    const res = await portalFetch(`/api/pm/sessions/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addDinasDocument(payload: Omit<DinasDocumentItem, 'id' | 'createdAt'>) {
    const res = await portalFetch('/api/dinas-documents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error(await extractErrorMessage(res, 'Gagal menambahkan dokumen resmi.'));
    }
    await fetchPortal();
  }

  async function updateDinasDocument(id: string, patch: Partial<DinasDocumentItem>) {
    const res = await portalFetch(`/api/dinas-documents/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      throw new Error(await extractErrorMessage(res, 'Gagal memperbarui dokumen resmi.'));
    }
    await fetchPortal();
  }

  async function deleteDinasDocument(id: string) {
    const res = await portalFetch(`/api/dinas-documents/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addOpdApplicant(payload: Omit<OpdApplicantItem, 'id' | 'createdAt'>) {
    const res = await portalFetch('/api/opd', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error(await extractErrorMessage(res, 'Gagal menambahkan data pendaftar OPD.'));
    }
    await fetchPortal();
  }

  async function updateOpdApplicant(id: string, patch: Partial<OpdApplicantItem>) {
    const res = await portalFetch(`/api/opd/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      throw new Error(await extractErrorMessage(res, 'Gagal memperbarui data OPD.'));
    }
    await fetchPortal();
  }

  async function deleteOpdApplicant(id: string) {
    const res = await portalFetch(`/api/opd/${id}`, { method: 'DELETE' });
    if (!res.ok) {
      throw new Error(await extractErrorMessage(res, 'Gagal menghapus data OPD.'));
    }
    await fetchPortal();
  }

  async function addStudentTransfer(
    payload: Omit<StudentTransferItem, 'id' | 'createdAt'>
  ): Promise<StudentTransferItem | void> {
    const res = await portalFetch('/api/transfers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error(
        await extractErrorMessage(res, 'Gagal menambahkan data pindahan siswa.')
      );
    }
    const created = (await res.json()) as StudentTransferItem;
    await fetchPortal();
    return created;
  }

  async function updateStudentTransfer(id: string, patch: Partial<StudentTransferItem>) {
    const res = await portalFetch(`/api/transfers/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      throw new Error(
        await extractErrorMessage(res, 'Gagal memperbarui data pindahan siswa.')
      );
    }
    await fetchPortal();
  }

  async function deleteStudentTransfer(id: string) {
    const res = await portalFetch(`/api/transfers/${id}`, { method: 'DELETE' });
    if (!res.ok) {
      throw new Error(
        await extractErrorMessage(res, 'Gagal menghapus data pindahan siswa.')
      );
    }
    await fetchPortal();
  }

  async function addCampusPresentation(
    payload: Omit<CampusPresentationItem, 'id' | 'createdAt'>
  ) {
    const res = await portalFetch('/api/campus-presentations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error(
        await extractErrorMessage(res, 'Gagal menambahkan data presentasi kampus.')
      );
    }
    await fetchPortal();
  }

  async function updateCampusPresentation(
    id: string,
    patch: Partial<CampusPresentationItem>
  ) {
    const res = await portalFetch(`/api/campus-presentations/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      throw new Error(
        await extractErrorMessage(res, 'Gagal memperbarui data presentasi kampus.')
      );
    }
    await fetchPortal();
  }

  async function deleteCampusPresentation(id: string) {
    const res = await portalFetch(`/api/campus-presentations/${id}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      throw new Error(
        await extractErrorMessage(res, 'Gagal menghapus data presentasi kampus.')
      );
    }
    await fetchPortal();
  }

  async function addProgramActivity(
    payload: Omit<ProgramKegiatanItem, 'id' | 'createdAt'>
  ) {
    const res = await portalFetch('/api/program-kegiatan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error(
        await extractErrorMessage(res, 'Gagal menambahkan program kegiatan.')
      );
    }
    await fetchPortal();
  }

  async function updateProgramActivity(
    id: string,
    patch: Partial<ProgramKegiatanItem>
  ) {
    const res = await portalFetch(`/api/program-kegiatan/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      throw new Error(
        await extractErrorMessage(res, 'Gagal memperbarui program kegiatan.')
      );
    }
    await fetchPortal();
  }

  async function deleteProgramActivity(id: string) {
    const res = await portalFetch(`/api/program-kegiatan/${id}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      throw new Error(
        await extractErrorMessage(res, 'Gagal menghapus program kegiatan.')
      );
    }
    await fetchPortal();
  }

  async function addTeacherPiketDuty(
    payload: Omit<TeacherPiketDutyItem, 'id' | 'createdAt'>
  ) {
    const res = await portalFetch('/api/teacher-piket/duties', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error(
        await extractErrorMessage(res, 'Gagal menambahkan jadwal piket guru.')
      );
    }
    await fetchPortal();
  }

  async function updateTeacherPiketDuty(
    id: string,
    patch: Partial<TeacherPiketDutyItem>
  ) {
    const res = await portalFetch(`/api/teacher-piket/duties/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      throw new Error(
        await extractErrorMessage(res, 'Gagal memperbarui jadwal piket guru.')
      );
    }
    await fetchPortal();
  }

  async function deleteTeacherPiketDuty(id: string) {
    const res = await portalFetch(`/api/teacher-piket/duties/${id}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      throw new Error(
        await extractErrorMessage(res, 'Gagal menghapus jadwal piket guru.')
      );
    }
    await fetchPortal();
  }

  async function addTeacherPiketJobdesk(payload: Omit<TeacherPiketJobdeskItem, 'id'>) {
    const res = await portalFetch('/api/teacher-piket/jobdesks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error(
        await extractErrorMessage(res, 'Gagal menambahkan jobdesk piket guru.')
      );
    }
    await fetchPortal();
  }

  async function updateTeacherPiketJobdesk(
    id: string,
    patch: Partial<TeacherPiketJobdeskItem>
  ) {
    const res = await portalFetch(`/api/teacher-piket/jobdesks/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      throw new Error(
        await extractErrorMessage(res, 'Gagal memperbarui jobdesk piket guru.')
      );
    }
    await fetchPortal();
  }

  async function deleteTeacherPiketJobdesk(id: string) {
    const res = await portalFetch(`/api/teacher-piket/jobdesks/${id}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      throw new Error(
        await extractErrorMessage(res, 'Gagal menghapus jobdesk piket guru.')
      );
    }
    await fetchPortal();
  }

  async function submitStudentForm(
    payload: Omit<StudentFormSubmissionItem, 'id' | 'kode' | 'status' | 'createdAt'>
  ): Promise<StudentFormSubmissionItem> {
    const res = await portalFetch('/api/student-forms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error(
        await extractErrorMessage(res, 'Gagal mengirim formulir pengajuan.')
      );
    }
    const created = (await res.json()) as StudentFormSubmissionItem;
    await fetchPortal();
    return created;
  }

  async function updateStudentForm(
    id: string,
    patch: Partial<StudentFormSubmissionItem>
  ) {
    const res = await portalFetch(`/api/student-forms/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      throw new Error(
        await extractErrorMessage(res, 'Gagal memperbarui status formulir.')
      );
    }
    await fetchPortal();
  }

  async function deleteStudentForm(id: string) {
    const res = await portalFetch(`/api/student-forms/${id}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      throw new Error(
        await extractErrorMessage(res, 'Gagal menghapus data formulir.')
      );
    }
    await fetchPortal();
  }

  async function addSchoolInfoItem(
    payload: Omit<SchoolInfoItem, 'id' | 'kode' | 'createdAt'>
  ) {
    const res = await portalFetch('/api/school-info', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error(
        await extractErrorMessage(res, 'Gagal menerbitkan Info Sekolah Al-Jannah.')
      );
    }
    await fetchPortal();
  }

  async function updateSchoolInfoItem(
    id: string,
    patch: Partial<SchoolInfoItem>
  ) {
    const res = await portalFetch(`/api/school-info/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      throw new Error(
        await extractErrorMessage(res, 'Gagal memperbarui Info Sekolah Al-Jannah.')
      );
    }
    await fetchPortal();
  }

  async function deleteSchoolInfoItem(id: string) {
    const res = await portalFetch(`/api/school-info/${id}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      throw new Error(
        await extractErrorMessage(res, 'Gagal menghapus Info Sekolah Al-Jannah.')
      );
    }
    await fetchPortal();
  }

  async function saveFeaturedSchoolInfoOrder(orderedIds: string[]) {
    const res = await portalFetch('/api/school-info/featured', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderedIds }),
    });
    if (!res.ok) {
      throw new Error(
        await extractErrorMessage(res, 'Gagal menyimpan urutan tampilan awal Info Sekolah.')
      );
    }
    await fetchPortal();
  }

  async function addBlock(payload: Partial<NotionModuleBlock>) {
    const res = await portalFetch('/api/blocks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) await fetchPortal();
  }

  async function updateBlock(id: string, patch: Partial<NotionModuleBlock>) {
    const res = await portalFetch(`/api/blocks/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) await fetchPortal();
  }

  async function reorderBlocks(orderedIds: string[]) {
    const res = await portalFetch('/api/blocks/reorder', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderedIds }),
    });
    if (res.ok) await fetchPortal();
  }

  async function deleteBlock(id: string) {
    const res = await portalFetch(`/api/blocks/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function broadcastNotification(payload: {
    judul: string;
    pesan: string;
    tipe: NotificationType;
    targetAudience: string;
    penting: boolean;
  }) {
    const res = await portalFetch('/api/notifications', {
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

  function handleOpenStudentProfile(studentIdOrName: string) {
    if (!canAccessStaffMenus) return;
    const key = studentIdOrName.trim().toLowerCase();
    const matched = (portal.students || []).find(
      (s) => s.id === studentIdOrName || s.nama.trim().toLowerCase() === key
    );
    setPreselectedProfileStudentId(matched ? matched.id : studentIdOrName);
    setActivePage('profil-siswa');
  }

  function handleOpenTransferRecord(transferIdOrStudent: string) {
    if (!canAccessStaffMenus) return;
    setPreselectedTransferId(transferIdOrStudent);
    setActivePage('data-pindahan');
  }

  function handleOpenStudentInDataSiswa(studentIdOrName: string) {
    if (!canAccessStaffMenus) return;
    setHighlightedStudentId(studentIdOrName);
    setActivePage('data-siswa');
  }

  function handleNavigateFromExam(page: PageId, activityId?: string) {
    if (activityId) {
      const targetAct = portal.activities.find((a) => a.id === activityId);
      if (targetAct) {
        const matchingPeriod = portal.academicPeriods.find(
          (p) =>
            p.tahunAjaran === targetAct.tahunAjaran && p.semester === targetAct.semester
        );
        if (matchingPeriod) setSelectedPeriodId(matchingPeriod.id);
      }
      setPeekActivityId(activityId);
    }
    setActivePage(page);
  }

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#FAF9F7] dark:bg-[#141412] text-[#1C1B18] dark:text-[#F3F2EE] print:block print:h-auto print:overflow-visible print:bg-white">
      <NotionSidebar
        settings={portal.settings}
        academicPeriods={portal.academicPeriods}
        selectedPeriodId={selectedPeriod.id}
        onSelectPeriod={setSelectedPeriodId}
        activePage={activePage}
        onSelectPage={setActivePage}
        role={role}
        onRequestRoleChange={handleRequestRoleChange}
        activeTeacherName={activeTeacherName}
        onOpenTeacherPicker={() => setTeacherPickerOpen(true)}
        unreadCount={unreadCount}
        onOpenNotifications={handleOpenNotifDrawer}
        wsConnected={wsConnected}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        menuOrder={portal.settings.menuOrder}
        onUpdateMenuOrder={(menuOrder) => saveSettings({ menuOrder })}
        studentMenuOrder={portal.settings.studentMenuOrder}
        onUpdateStudentMenuOrder={(studentMenuOrder) => saveSettings({ studentMenuOrder })}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden print:block print:overflow-visible">
        {/* Top Bar Contract: Breadcrumb + Global Period Selector (Zone 1) — Nav Links (Zone 2) — Actions (Zone 3) */}
        <header className="flex items-center justify-between gap-4 border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-4 py-3 sm:px-6 print:hidden">
          <div className="flex min-w-0 items-center gap-2.5 text-sm">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              className="rounded-md p-1.5 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#252420] lg:hidden"
              aria-label="Buka menu navigasi"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="hidden truncate font-medium text-[#6B675F] dark:text-[#A09C92] sm:inline whitespace-nowrap">
              {portal.settings.schoolName}
            </span>
            <span className="hidden text-[#9E9A90] dark:text-[#78746C] sm:inline" aria-hidden="true">
              /
            </span>
            <select
              aria-label="Pilih Tahun Ajaran dan Semester"
              value={selectedPeriod.id}
              onChange={(e) => setSelectedPeriodId(e.target.value)}
              className="max-w-[230px] truncate rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] px-2.5 py-1 text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none whitespace-nowrap shrink-0"
            >
              {portal.academicPeriods.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.tahunAjaran} - {p.semester} ({p.status})
                </option>
              ))}
            </select>
            <span className="text-[#9E9A90] dark:text-[#78746C]" aria-hidden="true">
              /
            </span>
            <span className="truncate font-semibold text-[#1C1B18] dark:text-[#F3F2EE] whitespace-nowrap">
              {PAGE_LABELS[activePage]}
            </span>
          </div>

          <nav className="hidden 2xl:flex items-center gap-5 text-sm font-medium text-[#4A4740] dark:text-[#D5D2CA]">
            <button
              type="button"
              onClick={() => setActivePage('kaldik')}
              className="hover:text-[#1C1B18] dark:hover:text-[#F3F2EE] hover:underline whitespace-nowrap shrink-0"
            >
              Kaldik
            </button>
            <button
              type="button"
              onClick={() => setActivePage('jadwal-pelajaran')}
              className="hover:text-[#1C1B18] dark:hover:text-[#F3F2EE] hover:underline whitespace-nowrap shrink-0"
            >
              Pelajaran
            </button>
            <button
              type="button"
              onClick={() => setActivePage('tahsin-tahfiz')}
              className="hover:text-[#1C1B18] dark:hover:text-[#F3F2EE] hover:underline whitespace-nowrap shrink-0"
            >
              Data Tahfiz
            </button>
            <button
              type="button"
              onClick={() => setActivePage('data-alumni')}
              className="hover:text-[#1C1B18] dark:hover:text-[#F3F2EE] hover:underline whitespace-nowrap shrink-0"
            >
              Alumni
            </button>
            <button
              type="button"
              onClick={() => setActivePage('tabel-kegiatan')}
              className="hover:text-[#1C1B18] dark:hover:text-[#F3F2EE] hover:underline whitespace-nowrap shrink-0"
            >
              Kegiatan
            </button>
            <button
              type="button"
              onClick={() => setActivePage('unduh-arsip')}
              className="hover:text-[#1C1B18] dark:hover:text-[#F3F2EE] hover:underline whitespace-nowrap shrink-0"
            >
              Unduh Arsip
            </button>
            <button
              type="button"
              onClick={handleOpenNotifDrawer}
              className="inline-flex items-center gap-1.5 hover:text-[#1C1B18] dark:hover:text-[#F3F2EE] hover:underline whitespace-nowrap shrink-0"
            >
              <Bell className="h-3.5 w-3.5" />
              Notifikasi{unreadCount > 0 ? ` (${unreadCount})` : ''}
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {(() => {
              const modeStatus = detectDataModeStatus(portal);
              return (
                <button
                  type="button"
                  onClick={() => {
                    if (isAdmin) setActivePage('admin-modul');
                  }}
                  title={modeStatus.description}
                  className={`hidden md:inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap shrink-0 ${
                    modeStatus.isSample
                      ? 'border-amber-200 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                      : 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
                  } ${isAdmin ? 'cursor-pointer hover:opacity-85' : 'cursor-default'}`}
                >
                  {modeStatus.isSample ? (
                    <Database className="h-3 w-3" />
                  ) : (
                    <ShieldCheck className="h-3 w-3" />
                  )}
                  <span>{modeStatus.isSample ? 'Data Simulasi' : 'Data Sekolah'}</span>
                </button>
              );
            })()}
            <GuruAdminA4PrintMenu
              activePage={activePage}
              pageLabel={PAGE_LABELS[activePage]}
              schoolName={portal.settings.schoolName}
              selectedPeriod={selectedPeriod}
              role={role}
              activeTeacherName={activeTeacherName}
              mainContainerRef={mainContentRef}
            />
            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              aria-label={theme === 'dark' ? 'Ubah ke tampilan terang' : 'Ubah ke tampilan gelap'}
              title={theme === 'dark' ? 'Tampilan Terang' : 'Tampilan Gelap'}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#22211E] px-2.5 py-2 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B27] transition-colors whitespace-nowrap shrink-0"
            >
              {theme === 'dark' ? (
                <Sun className="h-3.5 w-3.5 text-amber-400" />
              ) : (
                <Moon className="h-3.5 w-3.5 text-[#4A4740]" />
              )}
              <span className="hidden sm:inline">{theme === 'dark' ? 'Terang' : 'Gelap'}</span>
            </button>
            <button
              type="button"
              onClick={handleOpenNotifDrawer}
              className="rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] p-2 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#252420] 2xl:hidden"
              aria-label="Buka notifikasi real-time"
            >
              <Bell className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() =>
                isAdmin ? setActivePage('admin-modul') : setActivePage('pendaftaran')
              }
              className="rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] whitespace-nowrap shrink-0"
            >
              {isAdmin ? 'Kelola Modul & TA' : 'Daftar Kegiatan'}
            </button>
          </div>
        </header>

        {/* Main Scrollable Workspace Viewport */}
        <main
          ref={mainContentRef}
          className="flex-1 overflow-y-auto px-4 py-6 sm:px-8 print:overflow-visible print:p-0"
        >
          {showFallbackPrintKop && (
            <div data-print-kop="true" className="hidden border-b-2 border-[#1C1B18] pb-3 mb-4 print:block">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#4A4740]">
                    {portal.settings.schoolName}
                  </p>
                  <h1 className="mt-0.5 font-serif text-xl font-bold text-[#1C1B18]">
                    {PAGE_LABELS[activePage]}
                  </h1>
                </div>
                <div className="text-right text-[11px] text-[#4A4740]">
                  <p className="font-semibold text-[#1C1B18]">
                    Tahun Ajaran {selectedPeriod.tahunAjaran} · Semester {selectedPeriod.semester} (
                    {selectedPeriod.status})
                  </p>
                  <p className="mt-0.5">
                    Dicetak oleh: {role === 'admin' ? 'Admin Sekolah' : activeTeacherName || 'Guru'}
                  </p>
                </div>
              </div>
            </div>
          )}
          {loading ? (
            <div className="mx-auto max-w-5xl space-y-4">
              <div className="h-52 animate-pulse rounded-xl bg-[#EAE7DF] dark:bg-[#252420]" />
              <div className="grid grid-cols-4 gap-3">
                <div className="h-24 animate-pulse rounded-lg bg-[#EAE7DF] dark:bg-[#252420]" />
                <div className="h-24 animate-pulse rounded-lg bg-[#EAE7DF] dark:bg-[#252420]" />
                <div className="h-24 animate-pulse rounded-lg bg-[#EAE7DF] dark:bg-[#252420]" />
                <div className="h-24 animate-pulse rounded-lg bg-[#EAE7DF] dark:bg-[#252420]" />
              </div>
              <div className="h-64 animate-pulse rounded-xl bg-[#EAE7DF] dark:bg-[#252420]" />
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
                  attendance={portal.attendance || []}
                  disciplineRecords={portal.disciplineRecords || []}
                  classes={portal.classes || []}
                  canAccessStaffMenus={canAccessStaffMenus}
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
                  exams={portal.exams || []}
                  isAdmin={isAdmin}
                  canUseFormats={canUseFormats}
                  onAddKaldik={addKaldik}
                  onDeleteKaldik={deleteKaldik}
                  onNavigateToExams={() => setActivePage('data-ujian')}
                />
              )}

              {activePage === 'jadwal-pelajaran' && (
                <LessonScheduleView
                  schoolName={portal.settings.schoolName}
                  selectedPeriod={selectedPeriod}
                  schedules={scopedSchedules}
                  isAdmin={isAdmin}
                  canUseFormats={canUseFormats}
                  onAddSchedule={addSchedule}
                  onDeleteSchedule={deleteSchedule}
                />
              )}

              {activePage === 'data-ujian' && (
                <DataUjianView
                  schoolName={portal.settings.schoolName}
                  selectedPeriod={selectedPeriod}
                  academicPeriods={portal.academicPeriods}
                  exams={portal.exams || []}
                  canManage={canAccessStaffMenus}
                  onAddExam={addExam}
                  onUpdateExam={updateExam}
                  onDeleteExam={deleteExam}
                  onSyncAllExams={syncAllExams}
                  onNavigate={handleNavigateFromExam}
                />
              )}

              {activePage === 'data-pm' && (
                <DataPmView
                  schoolName={portal.settings.schoolName}
                  selectedPeriod={selectedPeriod}
                  academicPeriods={portal.academicPeriods}
                  programs={portal.pmPrograms || []}
                  sessions={portal.pmSessions || []}
                  partnerships={portal.partnerships || []}
                  canManage={canAccessStaffMenus}
                  onAddSession={addPmSession}
                  onUpdateSession={updatePmSession}
                  onDeleteSession={deletePmSession}
                  onNavigate={setActivePage}
                />
              )}

              {activePage === 'data-kampus' && (
                <DataKampusView
                  schoolName={portal.settings.schoolName}
                  campuses={portal.campusDirectory || []}
                  canManage={canAccessStaffMenus}
                  onAddCampus={addBkCampus}
                  onUpdateCampus={updateBkCampus}
                  onDeleteCampus={deleteBkCampus}
                  onNavigate={setActivePage}
                />
              )}

              {activePage === 'presentasi-kampus' && (
                <DataPresentasiKampusView
                  schoolName={portal.settings.schoolName}
                  selectedPeriod={selectedPeriod}
                  presentations={portal.campusPresentations || []}
                  students={portal.students || []}
                  campuses={portal.campusDirectory || []}
                  teachers={portal.teachers || []}
                  canManage={canAccessStaffMenus}
                  onAddPresentation={addCampusPresentation}
                  onUpdatePresentation={updateCampusPresentation}
                  onDeletePresentation={deleteCampusPresentation}
                  onOpenStudentProfile={canAccessStaffMenus ? handleOpenStudentProfile : undefined}
                  onNavigate={setActivePage}
                />
              )}

              {activePage === 'tahsin-tahfiz' && (
                <TahsinTahfizView
                  settings={portal.settings}
                  selectedPeriod={selectedPeriod}
                  records={scopedTahsinTahfiz}
                  students={portal.students || []}
                  role={role}
                  onAddRecord={addTahsinRecord}
                  onUpdateRecord={updateTahsinRecord}
                  onDeleteRecord={deleteTahsinRecord}
                  onSaveSettings={saveSettings}
                  onBroadcastNotification={broadcastNotification}
                  onOpenStudentProfile={canAccessStaffMenus ? handleOpenStudentProfile : undefined}
                />
              )}

              {activePage === 'data-alumni' && (
                <AlumniView
                  schoolName={portal.settings.schoolName}
                  alumni={portal.alumni || []}
                  role={role}
                  canManage={canManageAlumni}
                  onAddAlumni={addAlumni}
                  onUpdateAlumni={updateAlumni}
                  onDeleteAlumni={deleteAlumni}
                />
              )}

              {activePage === 'data-opd' && canAccessStaffMenus && (
                <DataOpdView
                  schoolName={portal.settings.schoolName}
                  selectedPeriod={selectedPeriod}
                  applicants={portal.opdApplicants || []}
                  canManage={canAccessStaffMenus}
                  onAddApplicant={addOpdApplicant}
                  onUpdateApplicant={updateOpdApplicant}
                  onDeleteApplicant={deleteOpdApplicant}
                />
              )}

              {activePage === 'data-siswa' && canAccessStaffMenus && (
                <StudentsView
                  schoolName={portal.settings.schoolName}
                  students={portal.students || []}
                  canManage={canAccessStaffMenus}
                  isAdmin={isAdmin}
                  onAddStudent={addStudent}
                  onUpdateStudent={updateStudent}
                  onDeleteStudent={deleteStudent}
                  onOpenStudentProfile={handleOpenStudentProfile}
                  onOpenTransferRecord={handleOpenTransferRecord}
                  highlightedStudentId={highlightedStudentId}
                  onClearHighlightedStudent={() => setHighlightedStudentId(null)}
                />
              )}

              {activePage === 'data-pindahan' && canAccessStaffMenus && (
                <DataPindahanView
                  schoolName={portal.settings.schoolName}
                  selectedPeriod={selectedPeriod}
                  transfers={portal.studentTransfers || []}
                  students={portal.students || []}
                  canManage={canAccessStaffMenus}
                  preselectedTransferId={preselectedTransferId}
                  onClearPreselectedTransfer={() => setPreselectedTransferId(null)}
                  onAddTransfer={addStudentTransfer}
                  onUpdateTransfer={updateStudentTransfer}
                  onDeleteTransfer={deleteStudentTransfer}
                  onOpenStudentInDataSiswa={handleOpenStudentInDataSiswa}
                  onOpenStudentProfile={handleOpenStudentProfile}
                />
              )}

              {activePage === 'profil-siswa' && canAccessStaffMenus && (
                <StudentProfileView
                  settings={portal.settings}
                  selectedPeriod={selectedPeriod}
                  students={portal.students || []}
                  classes={portal.classes || []}
                  tahsinRecords={portal.tahsinTahfiz || []}
                  attendanceRecords={portal.attendance || []}
                  achievementRecords={portal.achievements || []}
                  disciplineRecords={portal.disciplineRecords || []}
                  internships={portal.internships || []}
                  registrations={portal.registrations || []}
                  preselectedStudentId={preselectedProfileStudentId}
                  onClearPreselectedStudent={() => setPreselectedProfileStudentId(null)}
                  onNavigateMenu={setActivePage}
                  canManage={canAccessStaffMenus}
                  isAdmin={isAdmin}
                  onUpdateStudent={updateStudent}
                  onAddTahsin={addTahsinRecord}
                  onAddAttendance={addAttendanceRecord}
                  onAddAchievement={addAchievementRecord}
                  onAddDiscipline={addDisciplineRecord}
                  onUpdateDiscipline={updateDisciplineRecord}
                  onDeleteDiscipline={deleteDisciplineRecord}
                />
              )}

              {activePage === 'data-guru' && canAccessStaffMenus && (
                <TeachersStaffView
                  schoolName={portal.settings.schoolName}
                  teachers={portal.teachers || []}
                  canManage={canAccessStaffMenus}
                  isAdmin={isAdmin}
                  onAddTeacher={addTeacher}
                  onUpdateTeacher={updateTeacher}
                  onDeleteTeacher={deleteTeacher}
                />
              )}

              {activePage === 'data-pelatihan-guru' && canAccessStaffMenus && (
                <TeacherTrainingsView
                  schoolName={portal.settings.schoolName}
                  selectedPeriod={selectedPeriod}
                  trainings={portal.teacherTrainings || []}
                  teachers={portal.teachers || []}
                  role={role}
                  canManage={canAccessStaffMenus}
                  onAddTraining={addTeacherTraining}
                  onUpdateTraining={updateTeacherTraining}
                  onDeleteTraining={deleteTeacherTraining}
                />
              )}

              {activePage === 'data-rapat-guru' && canAccessStaffMenus && (
                <TeacherMeetingsView
                  schoolName={portal.settings.schoolName}
                  selectedPeriod={selectedPeriod}
                  meetings={portal.teacherMeetings || []}
                  teachers={portal.teachers || []}
                  role={role}
                  canManage={canAccessStaffMenus}
                  onAddMeeting={addTeacherMeeting}
                  onUpdateMeeting={updateTeacherMeeting}
                  onDeleteMeeting={deleteTeacherMeeting}
                />
              )}

              {activePage === 'data-piket-guru' && canAccessStaffMenus && (
                <TeacherPiketView
                  schoolName={portal.settings.schoolName}
                  selectedPeriod={selectedPeriod}
                  duties={portal.teacherPiketDuties || []}
                  jobdesks={portal.teacherPiketJobdesks || []}
                  teachers={portal.teachers || []}
                  canManage={canAccessStaffMenus}
                  onAddDuty={addTeacherPiketDuty}
                  onUpdateDuty={updateTeacherPiketDuty}
                  onDeleteDuty={deleteTeacherPiketDuty}
                  onAddJobdesk={addTeacherPiketJobdesk}
                  onUpdateJobdesk={updateTeacherPiketJobdesk}
                  onDeleteJobdesk={deleteTeacherPiketJobdesk}
                />
              )}

              {activePage === 'kalender-diknas' && canAccessStaffMenus && (
                <DiknasCalendarView
                  schoolName={portal.settings.schoolName}
                  selectedPeriod={selectedPeriod}
                  items={portal.diknasCalendar || []}
                  canManage={canAccessStaffMenus}
                  onAddItem={addDiknasItem}
                  onUpdateItem={updateDiknasItem}
                  onDeleteItem={deleteDiknasItem}
                />
              )}

              {activePage === 'info-dinas' && (
                <InfoDinasView
                  schoolName={portal.settings.schoolName}
                  documents={portal.dinasDocuments || []}
                  canManage={canAccessStaffMenus}
                  onAddDocument={addDinasDocument}
                  onUpdateDocument={updateDinasDocument}
                  onDeleteDocument={deleteDinasDocument}
                  onNavigate={setActivePage}
                />
              )}

              {activePage === 'info-sekolah-al-jannah' && canAccessStaffMenus && (
                <InfoSekolahAlJannahView
                  schoolName={portal.settings.schoolName}
                  selectedPeriod={selectedPeriod}
                  role={role}
                  activeTeacherName={activeTeacherName}
                  items={scopedSchoolInfoItems}
                  onAddItem={addSchoolInfoItem}
                  onUpdateItem={updateSchoolInfoItem}
                  onDeleteItem={deleteSchoolInfoItem}
                  onSaveFeaturedOrder={saveFeaturedSchoolInfoOrder}
                />
              )}

              {activePage === 'data-mgmp' && canAccessStaffMenus && (
                <MgmpView
                  schoolName={portal.settings.schoolName}
                  mgmpGroups={portal.mgmpGroups || []}
                  registrations={portal.mgmpRegistrations || []}
                  teachers={portal.teachers || []}
                  canManage={canAccessStaffMenus}
                  onAddMgmp={addMgmp}
                  onUpdateMgmp={updateMgmp}
                  onDeleteMgmp={deleteMgmp}
                  onRegisterMgmp={registerMgmp}
                  onUpdateRegistrationStatus={updateMgmpRegistrationStatus}
                  onDeleteRegistration={deleteMgmpRegistration}
                />
              )}

              {activePage === 'data-kelas' && canAccessStaffMenus && (
                <ClassesView
                  schoolName={portal.settings.schoolName}
                  classes={portal.classes || []}
                  canManage={canAccessStaffMenus}
                  onAddClass={addClassRoom}
                  onUpdateClass={updateClassRoom}
                  onDeleteClass={deleteClassRoom}
                />
              )}

              {activePage === 'data-pelajaran' && canAccessStaffMenus && (
                <SubjectsView
                  schoolName={portal.settings.schoolName}
                  subjects={portal.subjects || []}
                  canManage={canAccessStaffMenus}
                  onAddSubject={addSubject}
                  onUpdateSubject={updateSubject}
                  onDeleteSubject={deleteSubject}
                />
              )}

              {activePage === 'data-ekskul' && canAccessStaffMenus && (
                <ExtracurricularsView
                  schoolName={portal.settings.schoolName}
                  extracurriculars={portal.extracurriculars || []}
                  canManage={canAccessStaffMenus}
                  onAddExtracurricular={addExtracurricular}
                  onUpdateExtracurricular={updateExtracurricular}
                  onDeleteExtracurricular={deleteExtracurricular}
                />
              )}

              {activePage === 'data-magang' && canAccessStaffMenus && (
                <InternshipsView
                  schoolName={portal.settings.schoolName}
                  internships={portal.internships || []}
                  students={portal.students || []}
                  canManage={canAccessStaffMenus}
                  onAddInternship={addInternship}
                  onUpdateInternship={updateInternship}
                  onDeleteInternship={deleteInternship}
                  onOpenStudentProfile={handleOpenStudentProfile}
                />
              )}

              {activePage === 'data-kerja-sama' && canAccessStaffMenus && (
                <PartnershipsView
                  schoolName={portal.settings.schoolName}
                  partnerships={portal.partnerships || []}
                  canManage={canAccessStaffMenus}
                  onAddPartnership={addPartnership}
                  onUpdatePartnership={updatePartnership}
                  onDeletePartnership={deletePartnership}
                />
              )}

              {activePage === 'data-kompetisi' && (
                <CompetitionsView
                  schoolName={portal.settings.schoolName}
                  competitions={portal.competitions || []}
                  role={role}
                  canManage={canAccessStaffMenus}
                  onAddCompetition={addCompetition}
                  onUpdateCompetition={updateCompetition}
                  onDeleteCompetition={deleteCompetition}
                  onBroadcastNotification={broadcastNotification}
                />
              )}

              {activePage === 'data-osis' && (
                <OsisView
                  schoolName={portal.settings.schoolName}
                  osisMembers={portal.osisMembers || []}
                  students={portal.students || []}
                  role={role}
                  canManage={isAdmin}
                  onAddMember={addOsisMember}
                  onUpdateMember={updateOsisMember}
                  onDeleteMember={deleteOsisMember}
                />
              )}

              {activePage === 'prestasi-siswa' && canAccessStaffMenus && (
                <StudentAchievementsView
                  settings={portal.settings}
                  selectedPeriod={selectedPeriod}
                  records={scopedAchievements}
                  students={portal.students || []}
                  role={role}
                  onAddRecord={addAchievementRecord}
                  onUpdateRecord={updateAchievementRecord}
                  onDeleteRecord={deleteAchievementRecord}
                  onSaveSettings={saveSettings}
                  onBroadcastNotification={broadcastNotification}
                  onOpenStudentProfile={handleOpenStudentProfile}
                />
              )}

              {activePage === 'kehadiran-siswa' && canAccessStaffMenus && (
                <StudentAttendanceView
                  settings={portal.settings}
                  selectedPeriod={selectedPeriod}
                  records={scopedAttendance}
                  students={portal.students || []}
                  role={role}
                  onAddRecord={addAttendanceRecord}
                  onUpdateRecord={updateAttendanceRecord}
                  onDeleteRecord={deleteAttendanceRecord}
                  onSaveSettings={saveSettings}
                  onBroadcastNotification={broadcastNotification}
                  onOpenStudentProfile={handleOpenStudentProfile}
                />
              )}

              {activePage === 'catatan-kedisiplinan' && canAccessStaffMenus && (
                <StudentDisciplineView
                  settings={portal.settings}
                  selectedPeriod={selectedPeriod}
                  records={scopedDiscipline}
                  students={portal.students || []}
                  role={role}
                  onAddRecord={addDisciplineRecord}
                  onUpdateRecord={updateDisciplineRecord}
                  onDeleteRecord={deleteDisciplineRecord}
                  onSaveSettings={saveSettings}
                  onBroadcastNotification={broadcastNotification}
                  onOpenStudentProfile={handleOpenStudentProfile}
                />
              )}

              {activePage === 'bimbingan-konseling' && (
                <BimbinganKonselingView
                  schoolName={portal.settings.schoolName}
                  selectedPeriod={selectedPeriod}
                  role={role}
                  students={portal.students || []}
                  teachers={portal.teachers || []}
                  alumni={portal.alumni || []}
                  requests={portal.counselingRequests || []}
                  notes={portal.counselingNotes || []}
                  campuses={portal.campusDirectory || []}
                  programs={portal.bkPrograms || []}
                  onAddRequest={addBkRequest}
                  onUpdateRequest={updateBkRequest}
                  onDeleteRequest={deleteBkRequest}
                  onAddNote={addBkNote}
                  onUpdateNote={updateBkNote}
                  onDeleteNote={deleteBkNote}
                  onAddCampus={addBkCampus}
                  onUpdateCampus={updateBkCampus}
                  onDeleteCampus={deleteBkCampus}
                  onAddProgram={addBkProgram}
                  onUpdateProgram={updateBkProgram}
                  onDeleteProgram={deleteBkProgram}
                  onOpenStudentProfile={canAccessStaffMenus ? handleOpenStudentProfile : undefined}
                />
              )}

              {activePage === 'data-formulir' && (
                <DataFormulirView
                  schoolName={portal.settings.schoolName}
                  selectedPeriod={selectedPeriod}
                  role={role}
                  activeTeacherName={activeTeacherName}
                  forms={scopedStudentForms}
                  students={portal.students || []}
                  classes={portal.classes || []}
                  teachers={portal.teachers || []}
                  onSubmitForm={submitStudentForm}
                  onUpdateForm={updateStudentForm}
                  onDeleteForm={deleteStudentForm}
                />
              )}

              {activePage === 'tabel-kegiatan' && (
                <ActivityTableView
                  selectedPeriod={selectedPeriod}
                  activities={scopedActivities}
                  allKaldik={portal.kaldik}
                  exams={portal.exams || []}
                  isAdmin={isAdmin}
                  canUseFormats={canUseFormats}
                  onQuickRegister={handleQuickRegister}
                  onAddActivity={addActivity}
                  onUpdateActivity={updateActivity}
                  onDeleteActivity={deleteActivity}
                  onNavigateToExams={() => setActivePage('data-ujian')}
                  initialSelectedId={peekActivityId}
                  onClearInitialSelected={() => setPeekActivityId(null)}
                />
              )}

              {activePage === 'program-kegiatan' && canAccessStaffMenus && (
                <ProgramKegiatanView
                  schoolName={portal.settings.schoolName}
                  selectedPeriod={selectedPeriod}
                  programs={portal.programActivities || []}
                  teachers={portal.teachers || []}
                  role={role}
                  activeTeacherId={activeTeacherId}
                  activeTeacherName={activeTeacherName}
                  programEditorTeacherIds={portal.settings.programEditorTeacherIds || []}
                  onAddProgram={addProgramActivity}
                  onUpdateProgram={updateProgramActivity}
                  onDeleteProgram={deleteProgramActivity}
                  onSaveEditorTeachers={(teacherIds) =>
                    saveSettings({ programEditorTeacherIds: teacherIds })
                  }
                  onSwitchTeacherAccount={() => setTeacherPickerOpen(true)}
                  onNavigate={setActivePage}
                />
              )}

              {activePage === 'pendaftaran' && (
                <RegistrationView
                  selectedPeriod={selectedPeriod}
                  activities={scopedActivities}
                  registrations={scopedRegistrations}
                  students={portal.students || []}
                  preselectedActivityId={preselectedRegActivityId}
                  isAdmin={isAdmin}
                  canUseFormats={canUseFormats}
                  onSubmitRegistration={submitRegistration}
                  onUpdateRegistrationStatus={updateRegistrationStatus}
                />
              )}

              {activePage === 'galeri' && (
                <GalleryView
                  selectedPeriod={selectedPeriod}
                  gallery={scopedGallery}
                  allGallery={portal.gallery}
                  isAdmin={isAdmin}
                  canManage={canManageGallery}
                  onAddGalleryItem={addGalleryItem}
                  onUpdateGalleryItem={updateGalleryItem}
                  onDeleteGalleryItem={deleteGalleryItem}
                  selectedItem={selectedGalleryItem}
                  onSelectItem={setSelectedGalleryItem}
                />
              )}

              {activePage === 'galeri-pembelajaran' && (
                <LearningGalleryView
                  schoolName={portal.settings.schoolName}
                  selectedPeriod={selectedPeriod}
                  works={portal.learningGallery || []}
                  students={portal.students || []}
                  teachers={portal.teachers || []}
                  role={role}
                  canManage={canAccessStaffMenus}
                  onAddWork={addLearningWork}
                  onUpdateWork={updateLearningWork}
                  onDeleteWork={deleteLearningWork}
                />
              )}

              {activePage === 'fasilitas-sekolah' && (
                <FacilitiesView
                  schoolName={portal.settings.schoolName}
                  facilities={portal.facilities || []}
                  canManage={canAccessStaffMenus}
                  onAddFacility={addFacility}
                  onUpdateFacility={updateFacility}
                  onDeleteFacility={deleteFacility}
                />
              )}

              {activePage === 'profil-sekolah' && (
                <SchoolProfileView
                  settings={portal.settings}
                  role={role}
                  onSaveSettings={saveSettings}
                />
              )}

              {activePage === 'unduh-arsip' && (
                <ArchiveDownloadView
                  portal={portal}
                  selectedPeriod={selectedPeriod}
                  isAdmin={isAdmin}
                  canUseFormats={canUseFormats}
                  onAddArchive={addArchive}
                  onUpdateArchive={updateArchive}
                  onDeleteArchive={deleteArchive}
                />
              )}

              {activePage === 'menu-kode' && isAdmin && (
                <CodeRegistryView
                  portal={portal}
                  selectedPeriod={selectedPeriod}
                  onNavigate={setActivePage}
                />
              )}

              {activePage === 'admin-modul' && isAdmin && (
                <AdminModuleManager
                  settings={portal.settings}
                  academicPeriods={portal.academicPeriods}
                  selectedPeriodId={selectedPeriod.id}
                  onSelectPeriod={setSelectedPeriodId}
                  activities={portal.activities}
                  teachers={portal.teachers || []}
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
                  onDownloadBackup={downloadModuleBackup}
                />
              )}
            </>
          )}
          {showFallbackPrintKop && (
            <PrintConfidentialityFooter
              schoolName={portal.settings.schoolName}
              moduleLabel={PAGE_LABELS[activePage]}
            />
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
          className="fixed bottom-5 right-5 z-50 w-full max-w-sm rounded-xl border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] p-4 shadow-lg"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-teal-700 dark:text-teal-400">
                Notifikasi Jadwal Real-Time · {liveToast.targetAudience}
              </p>
              <p className="mt-1 text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                {liveToast.judul}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#4A4740] dark:text-[#D5D2CA]">
                {liveToast.pesan}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setLiveToast(null)}
              className="rounded p-1 text-[#6B675F] dark:text-[#A09C92] hover:bg-[#F4F3F0] dark:hover:bg-[#252420]"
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
              className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline"
            >
              Buka Semua Notifikasi
            </button>
          </div>
        </div>
      )}

      {/* Admin Access PIN Verification / First-Run Setup Modal */}
      {adminModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/35 dark:bg-black/60"
            onClick={() => setAdminModalOpen(false)}
            aria-hidden="true"
          />
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!adminAuthStatus.adminConfigured && !adminAuthStatus.envManaged) {
                void setupInitialAdminPin();
              } else {
                void verifyAdminPin(adminPin);
              }
            }}
            className="relative z-10 w-full max-w-sm rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 text-[#1C1B18] dark:text-[#F3F2EE]" />
                <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  {!adminAuthStatus.adminConfigured && !adminAuthStatus.envManaged
                    ? 'Buat PIN Admin Sekolah Awal'
                    : 'Masuk Mode Admin Sekolah'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setAdminModalOpen(false)}
                className="rounded p-1 text-[#6B675F] dark:text-[#A09C92] hover:bg-[#F4F3F0] dark:hover:bg-[#252420]"
                aria-label="Tutup modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs leading-relaxed text-[#4A4740] dark:text-[#D5D2CA]">
              {!adminAuthStatus.adminConfigured && !adminAuthStatus.envManaged
                ? 'PIN Admin belum dikonfigurasi pada server ini. Tetapkan PIN Admin awal minimal 4 karakter untuk melindungi modul pengaturan dan cadangan data.'
                : 'Masukkan PIN Admin sekolah untuk mengelola modul, tahun ajaran, pencadangan data, serta pengaturan keamanan portal.'}
            </p>
            {adminPinError && (
              <p className="rounded bg-rose-50 dark:bg-rose-950/50 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300">
                {adminPinError}
              </p>
            )}
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                {!adminAuthStatus.adminConfigured && !adminAuthStatus.envManaged
                  ? 'PIN Admin Baru (min. 4 karakter)'
                  : 'Kode Akses Admin'}
              </label>
              <input
                type="password"
                autoFocus
                value={adminPin}
                onChange={(e) => setAdminPin(e.target.value)}
                placeholder="Masukkan PIN rahasia sekolah"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 font-mono text-sm text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
              />
            </div>
            {!adminAuthStatus.adminConfigured && !adminAuthStatus.envManaged && (
              <div>
                <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                  Konfirmasi PIN Admin Baru
                </label>
                <input
                  type="password"
                  value={adminPinConfirm}
                  onChange={(e) => setAdminPinConfirm(e.target.value)}
                  placeholder="Ulangi PIN Admin baru"
                  className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 font-mono text-sm text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                />
              </div>
            )}
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setAdminModalOpen(false)}
                className="rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] px-3 py-2 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#252420]"
              >
                Batal
              </button>
              <button
                type="submit"
                className="rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7]"
              >
                {!adminAuthStatus.adminConfigured && !adminAuthStatus.envManaged
                  ? 'Simpan & Masuk Admin'
                  : 'Aktifkan Mode Admin'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Teacher Account Picker Modal (binds active Guru identity for delegated edit permissions) */}
      {teacherPickerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/35 dark:bg-black/60"
            onClick={() => setTeacherPickerOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-md rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-5 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
              <div>
                <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Pilih Akun Guru Aktif
                </h2>
                <p className="mt-0.5 text-xs text-[#6B675F] dark:text-[#A09C92]">
                  Masuk sebagai guru tertentu. Hak edit Data Program Kegiatan mengikuti akun guru
                  yang telah diberi izin oleh Admin.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTeacherPickerOpen(false)}
                className="rounded p-1 text-[#6B675F] dark:text-[#A09C92] hover:bg-[#F4F3F0] dark:hover:bg-[#252420]"
                aria-label="Tutup pilihan akun guru"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
              {(portal.teachers || []).map((teacher) => {
                const isSelected = role === 'guru' && activeTeacherId === teacher.id;
                const canEditProgram = (
                  portal.settings.programEditorTeacherIds || []
                ).includes(teacher.id);
                return (
                  <button
                    key={teacher.id}
                    type="button"
                    onClick={() => void activateGuruSession(teacher)}
                    className={`flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                      isSelected
                        ? 'border-[#1C1B18] dark:border-[#F3F2EE] bg-[#FAF9F7] dark:bg-[#252420]'
                        : 'border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] hover:bg-[#FAF9F7] dark:hover:bg-[#22211E]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                        {teacher.nama}
                      </p>
                      <p className="truncate text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                        {teacher.jabatan} · {teacher.bidang}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded border px-2 py-0.5 text-[10px] font-medium ${
                        canEditProgram
                          ? 'border-teal-200 dark:border-teal-800 bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300'
                          : 'border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] text-[#6B675F] dark:text-[#A09C92]'
                      }`}
                    >
                      {canEditProgram ? 'Edit Program Aktif' : 'Lihat Program'}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex justify-end border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-3">
              <button
                type="button"
                onClick={() => setTeacherPickerOpen(false)}
                className="rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] px-3 py-1.5 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#252420]"
              >
                Batal
              </button>
            </div>
          </div>
        </div>
      )}
      <A4PrintPreviewModal
        open={a4PreviewState.open}
        docData={a4PreviewState.docData}
        initialOrientation={a4PreviewState.orientation}
        blockedBySandbox={a4PreviewState.blockedBySandbox}
        reasonMessage={a4PreviewState.reasonMessage}
        onClose={() =>
          setA4PreviewState((prev) => ({
            ...prev,
            open: false,
          }))
        }
      />

      {printToast && (
        <div
          role="status"
          className={`fixed bottom-5 left-5 z-[75] flex max-w-md items-start gap-3 rounded-xl border px-4 py-3 text-xs shadow-lg print:hidden ${
            printToast.tone === 'err'
              ? 'border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/90 text-rose-800 dark:text-rose-200'
              : printToast.tone === 'ok'
                ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/90 text-emerald-800 dark:text-emerald-200'
                : 'border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE]'
          }`}
        >
          <p className="flex-1 leading-relaxed font-medium">{printToast.text}</p>
          <button
            type="button"
            onClick={() => setPrintToast(null)}
            className="rounded p-0.5 opacity-70 hover:opacity-100"
            aria-label="Tutup notifikasi cetak"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
