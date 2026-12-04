import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bell, Lock, Menu, Moon, Sun, X } from 'lucide-react';
import { ActivityTableView } from './components/ActivityTableView';
import { AdminModuleManager } from './components/AdminModuleManager';
import { AlumniView } from './components/AlumniView';
import { ArchiveDownloadView } from './components/ArchiveDownloadView';
import { BimbinganKonselingView } from './components/BimbinganKonselingView';
import { ClassesView } from './components/ClassesView';
import { CodeRegistryView } from './components/CodeRegistryView';
import { CompetitionsView } from './components/CompetitionsView';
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
import { InfoDinasView } from './components/InfoDinasView';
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
import { RegistrationView } from './components/RegistrationView';
import { SchoolProfileView } from './components/SchoolProfileView';
import { StudentsView } from './components/StudentsView';
import { StudentAchievementsView } from './components/StudentAchievementsView';
import { StudentAttendanceView } from './components/StudentAttendanceView';
import { StudentDisciplineView } from './components/StudentDisciplineView';
import { StudentProfileView } from './components/StudentProfileView';
import { SubjectsView } from './components/SubjectsView';
import { TahsinTahfizView } from './components/TahsinTahfizView';
import { TeacherMeetingsView } from './components/TeacherMeetingsView';
import { TeachersStaffView } from './components/TeachersStaffView';
import { TeacherTrainingsView } from './components/TeacherTrainingsView';
import { INITIAL_PORTAL_DATA } from './data/initialPortalData';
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
  RegistrationItem,
  RegistrationStatus,
  SchoolFacilityItem,
  StudentAchievementItem,
  StudentAttendanceItem,
  StudentDisciplineItem,
  StudentItem,
  StudentTransferItem,
  StudentWorkItem,
  SubjectItem,
  TahsinTahfizItem,
  TeacherMeetingItem,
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
  'data-mgmp': 'Data MGMP',
  'kalender-diknas': 'Kalender Diknas',
  'info-dinas': 'Info Dinas Pendidikan',
  'prestasi-siswa': 'Data Prestasi',
  'kehadiran-siswa': 'Data Kehadiran',
  'catatan-kedisiplinan': 'Catatan Kedisiplinan',
  'bimbingan-konseling': 'Bimbingan Konseling',
  'tabel-kegiatan': 'Jadwal Kegiatan',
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

  // Admin PIN modal
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [adminPin, setAdminPin] = useState('');
  const [adminPinError, setAdminPinError] = useState('');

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
    if (nextRole !== 'admin' && (activePage === 'admin-modul' || activePage === 'menu-kode')) {
      setActivePage('beranda');
    } else if (
      nextRole !== 'admin' &&
      nextRole !== 'guru' &&
      (activePage === 'data-opd' ||
        activePage === 'data-siswa' ||
        activePage === 'data-pindahan' ||
        activePage === 'profil-siswa' ||
        activePage === 'data-guru' ||
        activePage === 'data-pelatihan-guru' ||
        activePage === 'data-rapat-guru' ||
        activePage === 'data-mgmp' ||
        activePage === 'kalender-diknas' ||
        activePage === 'data-kelas' ||
        activePage === 'data-pelajaran' ||
        activePage === 'data-ekskul' ||
        activePage === 'data-magang' ||
        activePage === 'data-kerja-sama' ||
        activePage === 'prestasi-siswa' ||
        activePage === 'kehadiran-siswa' ||
        activePage === 'catatan-kedisiplinan')
    ) {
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

  async function addAlumni(payload: Omit<AlumniItem, 'id'>) {
    const res = await fetch('/api/alumni', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) await fetchPortal();
  }

  async function updateAlumni(id: string, patch: Partial<AlumniItem>) {
    const res = await fetch(`/api/alumni/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) await fetchPortal();
  }

  async function deleteAlumni(id: string) {
    const res = await fetch(`/api/alumni/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addStudent(payload: Omit<StudentItem, 'id'>): Promise<StudentItem | void> {
    const res = await fetch('/api/students', {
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
    const res = await fetch(`/api/students/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) await fetchPortal();
  }

  async function deleteStudent(id: string) {
    const res = await fetch(`/api/students/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addTeacher(
    payload: Omit<TeacherStaffItem, 'id'>
  ): Promise<TeacherStaffItem | void> {
    const res = await fetch('/api/teachers', {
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
    const res = await fetch(`/api/teachers/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) await fetchPortal();
  }

  async function deleteTeacher(id: string) {
    const res = await fetch(`/api/teachers/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addClassRoom(payload: Omit<ClassRoomItem, 'id'>) {
    const res = await fetch('/api/classes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) await fetchPortal();
  }

  async function updateClassRoom(id: string, patch: Partial<ClassRoomItem>) {
    const res = await fetch(`/api/classes/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) await fetchPortal();
  }

  async function deleteClassRoom(id: string) {
    const res = await fetch(`/api/classes/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addSubject(payload: Omit<SubjectItem, 'id'>) {
    const res = await fetch('/api/subjects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) await fetchPortal();
  }

  async function updateSubject(id: string, patch: Partial<SubjectItem>) {
    const res = await fetch(`/api/subjects/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) await fetchPortal();
  }

  async function deleteSubject(id: string) {
    const res = await fetch(`/api/subjects/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addExtracurricular(payload: Omit<ExtracurricularItem, 'id'>) {
    const res = await fetch('/api/extracurriculars', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) await fetchPortal();
  }

  async function updateExtracurricular(id: string, patch: Partial<ExtracurricularItem>) {
    const res = await fetch(`/api/extracurriculars/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) await fetchPortal();
  }

  async function deleteExtracurricular(id: string) {
    const res = await fetch(`/api/extracurriculars/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addInternship(payload: Omit<InternshipItem, 'id'>) {
    const res = await fetch('/api/internships', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) await fetchPortal();
  }

  async function updateInternship(id: string, patch: Partial<InternshipItem>) {
    const res = await fetch(`/api/internships/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) await fetchPortal();
  }

  async function deleteInternship(id: string) {
    const res = await fetch(`/api/internships/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addPartnership(payload: Omit<PartnershipItem, 'id'>) {
    const res = await fetch('/api/partnerships', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) await fetchPortal();
  }

  async function updatePartnership(id: string, patch: Partial<PartnershipItem>) {
    const res = await fetch(`/api/partnerships/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) await fetchPortal();
  }

  async function deletePartnership(id: string) {
    const res = await fetch(`/api/partnerships/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addCompetition(payload: Omit<CompetitionItem, 'id'>) {
    const res = await fetch('/api/competitions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) await fetchPortal();
  }

  async function updateCompetition(id: string, patch: Partial<CompetitionItem>) {
    const res = await fetch(`/api/competitions/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) await fetchPortal();
  }

  async function deleteCompetition(id: string) {
    const res = await fetch(`/api/competitions/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addTahsinRecord(payload: Omit<TahsinTahfizItem, 'id'>) {
    const res = await fetch('/api/tahsin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) await fetchPortal();
  }

  async function updateTahsinRecord(id: string, patch: Partial<TahsinTahfizItem>) {
    const res = await fetch(`/api/tahsin/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) await fetchPortal();
  }

  async function deleteTahsinRecord(id: string) {
    const res = await fetch(`/api/tahsin/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addAchievementRecord(payload: Omit<StudentAchievementItem, 'id'>) {
    const res = await fetch('/api/achievements', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) await fetchPortal();
  }

  async function updateAchievementRecord(id: string, patch: Partial<StudentAchievementItem>) {
    const res = await fetch(`/api/achievements/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) await fetchPortal();
  }

  async function deleteAchievementRecord(id: string) {
    const res = await fetch(`/api/achievements/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addAttendanceRecord(payload: Omit<StudentAttendanceItem, 'id'>) {
    const res = await fetch('/api/attendance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) await fetchPortal();
  }

  async function updateAttendanceRecord(id: string, patch: Partial<StudentAttendanceItem>) {
    const res = await fetch(`/api/attendance/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) await fetchPortal();
  }

  async function deleteAttendanceRecord(id: string) {
    const res = await fetch(`/api/attendance/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addDisciplineRecord(payload: Omit<StudentDisciplineItem, 'id'>) {
    const res = await fetch('/api/discipline', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) await fetchPortal();
  }

  async function updateDisciplineRecord(id: string, patch: Partial<StudentDisciplineItem>) {
    const res = await fetch(`/api/discipline/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) await fetchPortal();
  }

  async function deleteDisciplineRecord(id: string) {
    const res = await fetch(`/api/discipline/${id}`, { method: 'DELETE' });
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

  async function addGalleryItem(
    payload: Omit<GalleryItem, 'id'>
  ): Promise<GalleryItem | void> {
    const res = await fetch('/api/gallery', {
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
    const res = await fetch(`/api/gallery/${id}`, {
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
    const res = await fetch(`/api/gallery/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addFacility(
    payload: Omit<SchoolFacilityItem, 'id'>
  ): Promise<SchoolFacilityItem | void> {
    const res = await fetch('/api/facilities', {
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
    const res = await fetch(`/api/facilities/${id}`, {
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
    const res = await fetch(`/api/facilities/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addOsisMember(payload: Omit<OsisMemberItem, 'id'>) {
    const res = await fetch('/api/osis', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) await fetchPortal();
  }

  async function updateOsisMember(id: string, patch: Partial<OsisMemberItem>) {
    const res = await fetch(`/api/osis/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) await fetchPortal();
  }

  async function deleteOsisMember(id: string) {
    const res = await fetch(`/api/osis/${id}`, { method: 'DELETE' });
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
    const res = await fetch('/api/teacher-trainings', {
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
    const res = await fetch(`/api/teacher-trainings/${id}`, {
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
    const res = await fetch(`/api/teacher-trainings/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addTeacherMeeting(payload: Omit<TeacherMeetingItem, 'id'>) {
    const res = await fetch('/api/teacher-meetings', {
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
    const res = await fetch(`/api/teacher-meetings/${id}`, {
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
    const res = await fetch(`/api/teacher-meetings/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addLearningWork(payload: Omit<StudentWorkItem, 'id'>) {
    const res = await fetch('/api/learning-gallery', {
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
    const res = await fetch(`/api/learning-gallery/${id}`, {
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
    const res = await fetch(`/api/learning-gallery/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addDiknasItem(payload: Omit<DiknasCalendarItem, 'id'>) {
    const res = await fetch('/api/diknas-calendar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error(await extractErrorMessage(res, 'Gagal menyimpan agenda Kalender Diknas.'));
    }
    await fetchPortal();
  }

  async function updateDiknasItem(id: string, patch: Partial<DiknasCalendarItem>) {
    const res = await fetch(`/api/diknas-calendar/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      throw new Error(await extractErrorMessage(res, 'Gagal memperbarui agenda Kalender Diknas.'));
    }
    await fetchPortal();
  }

  async function deleteDiknasItem(id: string) {
    const res = await fetch(`/api/diknas-calendar/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addMgmp(payload: Omit<MgmpItem, 'id'>) {
    const res = await fetch('/api/mgmp', {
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
    const res = await fetch(`/api/mgmp/${id}`, {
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
    const res = await fetch(`/api/mgmp/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function registerMgmp(payload: Omit<MgmpRegistrationItem, 'id' | 'createdAt'>) {
    const res = await fetch('/api/mgmp-registrations', {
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
    const res = await fetch(`/api/mgmp-registrations/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (res.ok) await fetchPortal();
  }

  async function deleteMgmpRegistration(id: string) {
    const res = await fetch(`/api/mgmp-registrations/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addBkRequest(payload: Omit<CounselingRequestItem, 'id' | 'createdAt'>) {
    const res = await fetch('/api/bk/requests', {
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
    const res = await fetch(`/api/bk/requests/${id}`, {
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
    const res = await fetch(`/api/bk/requests/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addBkNote(payload: Omit<CounselingNoteItem, 'id' | 'createdAt'>) {
    const res = await fetch('/api/bk/notes', {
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
    const res = await fetch(`/api/bk/notes/${id}`, {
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
    const res = await fetch(`/api/bk/notes/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addBkCampus(payload: Omit<CampusInfoItem, 'id' | 'createdAt'>) {
    const res = await fetch('/api/bk/campuses', {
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
    const res = await fetch(`/api/bk/campuses/${id}`, {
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
    const res = await fetch(`/api/bk/campuses/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addBkProgram(payload: Omit<BkServiceProgramItem, 'id' | 'createdAt'>) {
    const res = await fetch('/api/bk/programs', {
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
    const res = await fetch(`/api/bk/programs/${id}`, {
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
    const res = await fetch(`/api/bk/programs/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addExam(payload: Omit<ExamItem, 'id' | 'createdAt'>) {
    const res = await fetch('/api/exams', {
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
    const res = await fetch(`/api/exams/${id}`, {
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
    const res = await fetch(`/api/exams/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function syncAllExams() {
    const res = await fetch('/api/exams/sync-all', { method: 'POST' });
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
    const res = await fetch('/api/pm/sessions', {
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
    const res = await fetch(`/api/pm/sessions/${id}`, {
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
    const res = await fetch(`/api/pm/sessions/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addDinasDocument(payload: Omit<DinasDocumentItem, 'id' | 'createdAt'>) {
    const res = await fetch('/api/dinas-documents', {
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
    const res = await fetch(`/api/dinas-documents/${id}`, {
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
    const res = await fetch(`/api/dinas-documents/${id}`, { method: 'DELETE' });
    if (res.ok) await fetchPortal();
  }

  async function addOpdApplicant(payload: Omit<OpdApplicantItem, 'id' | 'createdAt'>) {
    const res = await fetch('/api/opd', {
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
    const res = await fetch(`/api/opd/${id}`, {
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
    const res = await fetch(`/api/opd/${id}`, { method: 'DELETE' });
    if (!res.ok) {
      throw new Error(await extractErrorMessage(res, 'Gagal menghapus data OPD.'));
    }
    await fetchPortal();
  }

  async function addStudentTransfer(
    payload: Omit<StudentTransferItem, 'id' | 'createdAt'>
  ): Promise<StudentTransferItem | void> {
    const res = await fetch('/api/transfers', {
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
    const res = await fetch(`/api/transfers/${id}`, {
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
    const res = await fetch(`/api/transfers/${id}`, { method: 'DELETE' });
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
    const res = await fetch('/api/campus-presentations', {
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
    const res = await fetch(`/api/campus-presentations/${id}`, {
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
    const res = await fetch(`/api/campus-presentations/${id}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      throw new Error(
        await extractErrorMessage(res, 'Gagal menghapus data presentasi kampus.')
      );
    }
    await fetchPortal();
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
    <div className="flex h-screen w-full overflow-hidden bg-[#FAF9F7] dark:bg-[#141412] text-[#1C1B18] dark:text-[#F3F2EE] print:h-auto print:overflow-visible print:bg-white">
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
        menuOrder={portal.settings.menuOrder}
        onUpdateMenuOrder={(menuOrder) => saveSettings({ menuOrder })}
        studentMenuOrder={portal.settings.studentMenuOrder}
        onUpdateStudentMenuOrder={(studentMenuOrder) => saveSettings({ studentMenuOrder })}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden print:overflow-visible">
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

          <nav className="hidden xl:flex items-center gap-5 text-sm font-medium text-[#4A4740] dark:text-[#D5D2CA]">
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
              className="rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] p-2 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#252420] xl:hidden"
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
        <main className="flex-1 overflow-y-auto px-4 py-6 sm:px-8 print:overflow-visible print:p-0">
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

      {/* Admin Access PIN Verification Modal */}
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
              verifyAdminPin(adminPin);
            }}
            className="relative z-10 w-full max-w-sm rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 text-[#1C1B18] dark:text-[#F3F2EE]" />
                <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Masuk Mode Admin Sekolah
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
              Masukkan kode akses admin untuk menyunting modul Notion, mengelola tahun
              ajaran, menduplikasi agenda, dan menyiarkan notifikasi jadwal real-time.
            </p>
            {adminPinError && (
              <p className="rounded bg-rose-50 dark:bg-rose-950/50 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300">
                {adminPinError}
              </p>
            )}
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Kode Akses Admin
              </label>
              <input
                type="password"
                autoFocus
                value={adminPin}
                onChange={(e) => setAdminPin(e.target.value)}
                placeholder="Masukkan PIN (default: 2026)"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 font-mono text-sm text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
              />
            </div>
            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => verifyAdminPin('2026')}
                className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline"
              >
                Gunakan PIN Demo (2026)
              </button>
              <button
                type="submit"
                className="rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7]"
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
