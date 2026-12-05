import { useMemo, useState } from 'react';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  CalendarPlus,
  Check,
  Copy,
  Database,
  Download,
  Eye,
  EyeOff,
  GripVertical,
  Plus,
  RotateCcw,
  Send,
  ShieldCheck,
  Trash2,
  UserCheck,
} from 'lucide-react';
import type {
  AcademicPeriod,
  ActivityItem,
  BlockType,
  NotificationType,
  NotionModuleBlock,
  PageId,
  PeriodStatus,
  PortalSettings,
  TeacherStaffItem,
} from '../types/portal';
import { formatRentangTanggal, shiftDateByMonths } from '../utils/formatters';
import { ConfirmDialog } from './ConfirmDialog';
import { CATEGORY_LABEL_MAP, NAV_ITEMS, sortNavItemsByOrder } from './NotionSidebar';

interface AdminModuleManagerProps {
  settings: PortalSettings;
  academicPeriods: AcademicPeriod[];
  selectedPeriodId: string;
  onSelectPeriod: (periodId: string) => void;
  activities: ActivityItem[];
  teachers: TeacherStaffItem[];
  blocks: NotionModuleBlock[];
  onSaveSettings: (patch: Partial<PortalSettings>) => Promise<void>;
  onCreatePeriod: (payload: {
    tahunAjaran: string;
    semester: 'Ganjil' | 'Genap';
    tanggalMulai: string;
    tanggalSelesai: string;
    isDefault: boolean;
    archivePrevious: boolean;
  }) => Promise<void>;
  onUpdatePeriod: (
    id: string,
    patch: Partial<AcademicPeriod>
  ) => Promise<void>;
  onDeletePeriod: (id: string) => Promise<void>;
  onDuplicateActivities: (payload: {
    sourceActivityIds: string[];
    targetTahunAjaran: string;
    targetSemester: 'Ganjil' | 'Genap';
    monthOffset: number;
    resetQuota: boolean;
    notifyStudents: boolean;
  }) => Promise<{ count: number }>;
  onUpdateBlock: (id: string, patch: Partial<NotionModuleBlock>) => Promise<void>;
  onAddBlock: (payload: Partial<NotionModuleBlock>) => Promise<void>;
  onReorderBlocks: (orderedIds: string[]) => Promise<void>;
  onDeleteBlock: (id: string) => Promise<void>;
  onBroadcastNotification: (payload: {
    judul: string;
    pesan: string;
    tipe: NotificationType;
    targetAudience: string;
    penting: boolean;
  }) => Promise<void>;
  onDownloadBackup?: (params: {
    module: string;
    tahunAjaran: string;
    semester: string;
    format: 'json' | 'csv';
  }) => Promise<void>;
}

const BACKUP_MODULE_OPTIONS: { value: string; label: string }[] = [
  { value: 'all', label: 'Semua Modul Portal (Cadangan Penuh)' },
  { value: 'students', label: 'Data Siswa' },
  { value: 'studentTransfers', label: 'Data Pindahan Siswa' },
  { value: 'opdApplicants', label: 'Data OPD (Calon Siswa)' },
  { value: 'disciplineRecords', label: 'Catatan Kedisiplinan' },
  { value: 'counselingRequests', label: 'Pengajuan Konsultasi BK' },
  { value: 'counselingNotes', label: 'Catatan Konsultasi BK (Rahasia)' },
  { value: 'studentForms', label: 'Data Formulir Pengajuan Siswa' },
  { value: 'campusPresentations', label: 'Data Presentasi Kampus (Kelas 11)' },
  { value: 'campusDirectory', label: 'Direktori Data Kampus' },
  { value: 'attendance', label: 'Data Kehadiran Siswa' },
  { value: 'achievements', label: 'Data Prestasi Siswa' },
  { value: 'tahsinTahfiz', label: 'Data Tahsin & Tahfiz' },
  { value: 'activities', label: 'Jadwal Kegiatan' },
  { value: 'programActivities', label: 'Data Program Kegiatan (Harian–Tahunan)' },
  { value: 'schoolInfoItems', label: 'Info Sekolah Al-Jannah (Lintas Unit)' },
  { value: 'kaldik', label: 'Kalender Pendidikan' },
  { value: 'schedules', label: 'Jadwal Pelajaran' },
  { value: 'exams', label: 'Data Ujian' },
  { value: 'pmPrograms', label: 'Program PM / Pendalaman Materi' },
  { value: 'teachers', label: 'Data Guru & Staf' },
  { value: 'teacherPiketDuties', label: 'Data Piket Guru (Jadwal Harian)' },
  { value: 'teacherPiketJobdesks', label: 'Daftar Jobdesk Piket Guru' },
  { value: 'classes', label: 'Data Kelas' },
  { value: 'subjects', label: 'Data Pelajaran' },
  { value: 'alumni', label: 'Data Alumni' },
  { value: 'archives', label: 'Arsip Dokumen Resmi' },
];

export function AdminModuleManager({
  settings,
  academicPeriods,
  selectedPeriodId,
  onSelectPeriod,
  activities,
  teachers,
  blocks,
  onSaveSettings,
  onCreatePeriod,
  onUpdatePeriod,
  onDeletePeriod,
  onDuplicateActivities,
  onUpdateBlock,
  onAddBlock,
  onReorderBlocks,
  onDeleteBlock,
  onBroadcastNotification,
  onDownloadBackup,
}: AdminModuleManagerProps) {
  // School Settings
  const [schoolName, setSchoolName] = useState(settings.schoolName);
  const [motto, setMotto] = useState(settings.motto);
  const [savedFlag, setSavedFlag] = useState(false);

  // Create Academic Period state
  const [newTahunAjaran, setNewTahunAjaran] = useState('2027/2028');
  const [newSemester, setNewSemester] = useState<'Ganjil' | 'Genap'>('Ganjil');
  const [newStart, setNewStart] = useState('2027-07-12');
  const [newEnd, setNewEnd] = useState('2027-12-18');
  const [setAsDefault, setSetAsDefault] = useState(true);
  const [archivePrev, setArchivePrev] = useState(false);
  const [periodFeedback, setPeriodFeedback] = useState('');

  // Agenda Duplication state
  const [sourcePeriodId, setSourcePeriodId] = useState(
    academicPeriods.find((p) => p.tahunAjaran === '2025/2026')?.id ||
      academicPeriods[0]?.id ||
      ''
  );
  const [targetPeriodId, setTargetPeriodId] = useState(
    academicPeriods.find((p) => p.isDefault)?.id || academicPeriods[0]?.id || ''
  );
  const [selectedSourceIds, setSelectedSourceIds] = useState<string[]>([]);
  const [monthOffset, setMonthOffset] = useState<number>(12);
  const [resetQuota, setResetQuota] = useState(true);
  const [dupResult, setDupResult] = useState('');
  const [duplicating, setDuplicating] = useState(false);

  // Block Management
  const [newBlockType, setNewBlockType] = useState<BlockType>('callout');
  const [newBlockTitle, setNewBlockTitle] = useState('');
  const [newBlockContent, setNewBlockContent] = useState('');

  // Notification Broadcast
  const [notifTitle, setNotifTitle] = useState('');
  const [notifMsg, setNotifMsg] = useState('');
  const [notifTarget, setNotifTarget] = useState('Semua Siswa');
  const [notifSent, setNotifSent] = useState(false);

  // Student Menu Ordering
  const [draggedStudentMenuId, setDraggedStudentMenuId] = useState<PageId | null>(null);
  const [studentOrderSavedFlag, setStudentOrderSavedFlag] = useState(false);

  // Data Mode & Safe Backup states
  const [dataModeNote, setDataModeNote] = useState(settings.dataModeNote || '');
  const [dataModeSavedFlag, setDataModeSavedFlag] = useState(false);
  const [backupModule, setBackupModule] = useState<string>('all');
  const [backupTahunAjaran, setBackupTahunAjaran] = useState<string>('');
  const [backupSemester, setBackupSemester] = useState<string>('');
  const [backupBusy, setBackupBusy] = useState<null | 'json' | 'csv'>(null);
  const [backupMsg, setBackupMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [programEditorIds, setProgramEditorIds] = useState<string[]>(
    settings.programEditorTeacherIds || []
  );
  const [programAccessSaving, setProgramAccessSaving] = useState(false);
  const [programAccessSaved, setProgramAccessSaved] = useState(false);

  // Explicit ConfirmDialog state for high-risk Admin operations
  const [confirmState, setConfirmState] = useState<{
    title: string;
    description: string;
    details?: string[];
    confirmLabel: string;
    tone: 'danger' | 'warning' | 'primary';
    run: () => Promise<void>;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const distinctTahunAjaran = useMemo(
    () =>
      Array.from(new Set(academicPeriods.map((p) => p.tahunAjaran))).sort((a, b) =>
        b.localeCompare(a, 'id')
      ),
    [academicPeriods]
  );

  const isSchoolMode = settings.dataMode === 'sekolah';

  const sortedBlocks = [...blocks].sort((a, b) => a.order - b.order);

  const orderedStudentMenus = useMemo(() => {
    const baseStudentMenus = NAV_ITEMS.filter(
      (item) => !item.adminOnly && !item.guruOrAdminOnly
    );
    const activeOrder =
      settings.studentMenuOrder && settings.studentMenuOrder.length > 0
        ? settings.studentMenuOrder
        : settings.menuOrder;
    return sortNavItemsByOrder(baseStudentMenus, activeOrder);
  }, [settings.studentMenuOrder, settings.menuOrder]);

  const hasCustomStudentOrder = Boolean(
    settings.studentMenuOrder && settings.studentMenuOrder.length > 0
  );

  const sourcePeriod = academicPeriods.find((p) => p.id === sourcePeriodId);
  const targetPeriod = academicPeriods.find((p) => p.id === targetPeriodId);

  const sourceActivities = useMemo(() => {
    if (!sourcePeriod) return [];
    return activities.filter(
      (a) =>
        a.tahunAjaran === sourcePeriod.tahunAjaran &&
        a.semester === sourcePeriod.semester
    );
  }, [activities, sourcePeriod]);

  function toggleSourceActivity(id: string) {
    setSelectedSourceIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  async function handleCreatePeriod(e: React.FormEvent) {
    e.preventDefault();
    setPeriodFeedback('');
    try {
      await onCreatePeriod({
        tahunAjaran: newTahunAjaran.trim(),
        semester: newSemester,
        tanggalMulai: newStart,
        tanggalSelesai: newEnd,
        isDefault: setAsDefault,
        archivePrevious: archivePrev,
      });
      setPeriodFeedback(
        `Periode ${newTahunAjaran.trim()} - ${newSemester} berhasil dibuat.`
      );
      setTimeout(() => setPeriodFeedback(''), 3500);
    } catch (err) {
      setPeriodFeedback(
        err instanceof Error ? err.message : 'Gagal membuat periode tahun ajaran.'
      );
    }
  }

  async function handleDuplicateSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!targetPeriod || selectedSourceIds.length === 0) return;
    setDuplicating(true);
    setDupResult('');
    try {
      const res = await onDuplicateActivities({
        sourceActivityIds: selectedSourceIds,
        targetTahunAjaran: targetPeriod.tahunAjaran,
        targetSemester: targetPeriod.semester,
        monthOffset,
        resetQuota,
        notifyStudents: true,
      });
      setDupResult(
        `${res.count} agenda rutin berhasil disalin ke ${targetPeriod.tahunAjaran} - ${targetPeriod.semester}.`
      );
      setSelectedSourceIds([]);
    } finally {
      setDuplicating(false);
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    await onSaveSettings({ schoolName, motto });
    setSavedFlag(true);
    setTimeout(() => setSavedFlag(false), 2500);
  }

  async function handleAddBlock(e: React.FormEvent) {
    e.preventDefault();
    await onAddBlock({
      type: newBlockType,
      title: newBlockTitle.trim() || 'Blok Informasi Baru',
      content: newBlockContent.trim() || 'Konten modul portal sekolah.',
      tone: newBlockType === 'callout' ? 'teal' : 'neutral',
    });
    setNewBlockTitle('');
    setNewBlockContent('');
  }

  async function moveBlock(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= sortedBlocks.length) return;
    const copy = [...sortedBlocks];
    const [removed] = copy.splice(index, 1);
    copy.splice(target, 0, removed);
    await onReorderBlocks(copy.map((b) => b.id));
  }

  async function handleSendNotif(e: React.FormEvent) {
    e.preventDefault();
    if (!notifTitle.trim() || !notifMsg.trim()) return;
    await onBroadcastNotification({
      judul: notifTitle.trim(),
      pesan: notifMsg.trim(),
      tipe: 'pengumuman',
      targetAudience: notifTarget,
      penting: true,
    });
    setNotifTitle('');
    setNotifMsg('');
    setNotifSent(true);
    setTimeout(() => setNotifSent(false), 2500);
  }

  async function commitStudentMenuOrder(nextIds: PageId[]) {
    await onSaveSettings({ studentMenuOrder: nextIds });
    setStudentOrderSavedFlag(true);
    setTimeout(() => setStudentOrderSavedFlag(false), 2500);
  }

  async function moveStudentMenu(index: number, delta: -1 | 1) {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= orderedStudentMenus.length) return;
    const copy = orderedStudentMenus.map((item) => item.id);
    const [moved] = copy.splice(index, 1);
    copy.splice(targetIdx, 0, moved);
    await commitStudentMenuOrder(copy);
  }

  async function dropStudentMenu(targetId: PageId) {
    if (!draggedStudentMenuId || draggedStudentMenuId === targetId) {
      setDraggedStudentMenuId(null);
      return;
    }
    const copy = orderedStudentMenus.map((item) => item.id);
    const fromIdx = copy.indexOf(draggedStudentMenuId);
    const toIdx = copy.indexOf(targetId);
    if (fromIdx === -1 || toIdx === -1) {
      setDraggedStudentMenuId(null);
      return;
    }
    const [moved] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, moved);
    setDraggedStudentMenuId(null);
    await commitStudentMenuOrder(copy);
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-16">
      <div className="border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-5">
        <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
          Studio Tata Kelola Admin Sekolah
        </p>
        <h1 className="mt-1 font-serif text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] sm:text-3xl">
          Manajemen Tahun Ajaran, Duplikasi Agenda & Modul Portal
        </h1>
        <p className="mt-1 text-sm text-[#4A4740] dark:text-[#D5D2CA]">
          Kelola siklus Tahun Ajaran (Aktif/Arsip), salin kegiatan rutin antar periode,
          atur blok Notion beranda, dan siarkan notifikasi real-time.
        </p>
      </div>

      {/* Section 1: Manajemen Periode Tahun Ajaran */}
      <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
          <div>
            <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              1. Manajemen Periode Tahun Ajaran
            </h2>
            <p className="mt-0.5 text-xs text-[#6B675F] dark:text-[#A09C92]">
              Buat tahun ajaran baru, tentukan periode aktif utama, atau ubah periode lama
              menjadi Arsip (pendaftaran terkunci).
            </p>
          </div>
          {periodFeedback && (
            <span className="text-xs font-medium text-teal-700 dark:text-teal-400">{periodFeedback}</span>
          )}
        </div>

        {/* Periods Table */}
        <div className="overflow-x-auto rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27]">
          <table className="w-full min-w-[680px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] font-semibold text-[#4A4740] dark:text-[#D5D2CA]">
                <th className="px-3.5 py-2.5">Periode Tahun Ajaran</th>
                <th className="px-3.5 py-2.5">Rentang Tanggal</th>
                <th className="px-3.5 py-2.5 text-right">Kegiatan</th>
                <th className="px-3.5 py-2.5">Status</th>
                <th className="px-3.5 py-2.5 text-right">Aksi Admin</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27]">
              {academicPeriods.map((p) => {
                const actCount = activities.filter(
                  (a) => a.tahunAjaran === p.tahunAjaran && a.semester === p.semester
                ).length;
                const isSelected = p.id === selectedPeriodId;
                return (
                  <tr key={p.id} className={isSelected ? 'bg-[#FAF9F7] dark:bg-[#171714]' : ''}>
                    <td className="px-3.5 py-3">
                      <p className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                        {p.tahunAjaran} - {p.semester}
                        {p.isDefault && (
                          <span className="ml-2 font-normal text-teal-700 dark:text-teal-400">
                            (Utama)
                          </span>
                        )}
                      </p>
                      {p.catatan && (
                        <p className="mt-0.5 text-[11px] text-[#6B675F] dark:text-[#A09C92]">{p.catatan}</p>
                      )}
                    </td>
                    <td className="px-3.5 py-3 font-mono text-[#4A4740] dark:text-[#D5D2CA] tabular-nums whitespace-nowrap">
                      {formatRentangTanggal(p.tanggalMulai, p.tanggalSelesai)}
                    </td>
                    <td className="px-3.5 py-3 text-right font-mono font-semibold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
                      {actCount}
                    </td>
                    <td className="px-3.5 py-3 whitespace-nowrap">
                      <span
                        className={`font-semibold ${
                          p.status === 'Aktif' ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {p.status}
                      </span>
                    </td>
                    <td className="px-3.5 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onSelectPeriod(p.id)}
                          className="rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2.5 py-1 font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                        >
                          {isSelected ? 'Sedang Dibuka' : 'Buka'}
                        </button>
                        {!p.isDefault && (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdatePeriod(p.id, { isDefault: true, status: 'Aktif' })
                            }
                            className="rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2.5 py-1 font-medium text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/65"
                          >
                            Jadikan Utama
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            const nextStatus = (p.status === 'Aktif' ? 'Arsip' : 'Aktif') as PeriodStatus;
                            setConfirmState({
                              title:
                                nextStatus === 'Arsip'
                                  ? 'Arsipkan Periode Tahun Ajaran?'
                                  : 'Aktifkan Kembali Periode?',
                              description:
                                nextStatus === 'Arsip'
                                  ? `Periode ${p.tahunAjaran} (${p.semester}) akan ditandai Arsip sehingga pendaftaran kegiatan pada periode ini terkunci.`
                                  : `Periode ${p.tahunAjaran} (${p.semester}) akan diaktifkan kembali.`,
                              confirmLabel: nextStatus === 'Arsip' ? 'Arsipkan' : 'Aktifkan',
                              tone: 'warning',
                              run: async () => {
                                await onUpdatePeriod(p.id, { status: nextStatus });
                              },
                            });
                          }}
                          disabled={p.isDefault && p.status === 'Aktif'}
                          className="inline-flex items-center gap-1 rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2.5 py-1 font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] disabled:opacity-35"
                          title={
                            p.isDefault
                              ? 'Jadikan periode lain sebagai utama sebelum mengarsipkan'
                              : 'Ubah status Aktif / Arsip'
                          }
                        >
                          <Archive className="h-3 w-3" />
                          {p.status === 'Aktif' ? 'Arsipkan' : 'Aktifkan'}
                        </button>
                        {!p.isDefault && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmState({
                                title: 'Hapus Periode Tahun Ajaran?',
                                description: `Periode ${p.tahunAjaran} - ${p.semester} akan dihapus dari daftar periode portal.`,
                                details: [
                                  `Terdapat ${actCount} kegiatan pada periode ini.`,
                                  'Disarankan mengunduh cadangan JSON terlebih dahulu sebelum menghapus periode.',
                                ],
                                confirmLabel: 'Hapus Periode',
                                tone: 'danger',
                                run: async () => {
                                  await onDeletePeriod(p.id);
                                },
                              })
                            }
                            className="rounded p-1 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/65"
                            title="Hapus periode"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Add New Academic Period Form */}
        <form
          onSubmit={handleCreatePeriod}
          className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] p-4 space-y-3"
        >
          <p className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            Buat & Aktifkan Tahun Ajaran / Semester Baru
          </p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">
                Tahun Ajaran
              </label>
              <input
                type="text"
                required
                value={newTahunAjaran}
                onChange={(e) => setNewTahunAjaran(e.target.value)}
                placeholder="2027/2028"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-1.5 font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">
                Semester
              </label>
              <select
                value={newSemester}
                onChange={(e) => setNewSemester(e.target.value as 'Ganjil' | 'Genap')}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-1.5 text-xs"
              >
                <option value="Ganjil">Ganjil</option>
                <option value="Genap">Genap</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">
                Tanggal Mulai
              </label>
              <input
                type="date"
                value={newStart}
                onChange={(e) => setNewStart(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-1.5 font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">
                Tanggal Selesai
              </label>
              <input
                type="date"
                value={newEnd}
                onChange={(e) => setNewEnd(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-1.5 font-mono text-xs"
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-4 text-xs text-[#4A4740] dark:text-[#D5D2CA]">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={setAsDefault}
                  onChange={(e) => setSetAsDefault(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-[#D6D3CB] dark:border-[#3A3833]"
                />
                Aktifkan sebagai periode utama
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={archivePrev}
                  onChange={(e) => setArchivePrev(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-[#D6D3CB] dark:border-[#3A3833]"
                />
                Arsipkan periode sebelumnya
              </label>
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-3.5 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7]"
            >
              <CalendarPlus className="h-3.5 w-3.5" />
              Buat Tahun Ajaran Baru
            </button>
          </div>
        </form>
      </div>

      {/* Section 2: Duplikasi Agenda Rutin ke Tahun Ajaran Baru */}
      <form
        onSubmit={handleDuplicateSubmit}
        className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
          <div>
            <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              2. Duplikasi Agenda Rutin ke Tahun Ajaran Baru
            </h2>
            <p className="mt-0.5 text-xs text-[#6B675F] dark:text-[#A09C92]">
              Salin kegiatan rutin (seperti MPLS, ASAS, PORAK, Festival Seni) ke periode
              tujuan dengan penyesuaian tanggal otomatis dan reset kuota pendaftar menjadi 0.
            </p>
          </div>
          {dupResult && (
            <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">{dupResult}</span>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
              Dari Periode Sumber
            </label>
            <select
              value={sourcePeriodId}
              onChange={(e) => {
                setSourcePeriodId(e.target.value);
                setSelectedSourceIds([]);
              }}
              className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium"
            >
              {academicPeriods.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.tahunAjaran} - {p.semester} ({p.status})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
              Ke Periode Tujuan
            </label>
            <select
              value={targetPeriodId}
              onChange={(e) => setTargetPeriodId(e.target.value)}
              className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium"
            >
              {academicPeriods.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.tahunAjaran} - {p.semester} ({p.status})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
              Penyesuaian Tanggal
            </label>
            <select
              value={monthOffset}
              onChange={(e) => setMonthOffset(Number(e.target.value))}
              className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium"
            >
              <option value={12}>+12 Bulan (Tahun Ajaran Berikutnya)</option>
              <option value={6}>+6 Bulan (Semester Berikutnya)</option>
              <option value={24}>+24 Bulan (2 Tahun Berikutnya)</option>
              <option value={0}>Tetap (0 Bulan)</option>
            </select>
          </div>
        </div>

        {/* Selectable Source Activities with Live Date Shift Preview */}
        <div className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] p-3.5">
          <div className="mb-2.5 flex items-center justify-between">
            <p className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              Pilih Kegiatan Rutin Sumber ({sourceActivities.length} tersedia)
            </p>
            <div className="flex items-center gap-3 text-xs">
              <button
                type="button"
                onClick={() => setSelectedSourceIds(sourceActivities.map((a) => a.id))}
                className="font-medium text-teal-700 dark:text-teal-400 hover:underline"
              >
                Pilih Semua
              </button>
              <button
                type="button"
                onClick={() => setSelectedSourceIds([])}
                className="font-medium text-[#6B675F] dark:text-[#A09C92] hover:underline"
              >
                Bersihkan
              </button>
            </div>
          </div>

          {sourceActivities.length === 0 ? (
            <p className="py-4 text-center text-xs text-[#6B675F] dark:text-[#A09C92]">
              Tidak ada kegiatan di periode sumber ini.
            </p>
          ) : (
            <div className="max-h-60 divide-y divide-[#E7E5E0] dark:divide-[#2C2B27] overflow-y-auto rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18]">
              {sourceActivities.map((act) => {
                const checked = selectedSourceIds.includes(act.id);
                const shiftedStart = shiftDateByMonths(act.tanggalMulai, monthOffset);
                const shiftedEnd = shiftDateByMonths(act.tanggalSelesai, monthOffset);
                return (
                  <label
                    key={act.id}
                    className="flex cursor-pointer items-center justify-between gap-3 px-3 py-2.5 hover:bg-[#FAF9F7] dark:hover:bg-[#22211E]"
                  >
                    <div className="flex min-w-0 items-start gap-2.5">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSourceActivity(act.id)}
                        className="mt-0.5 h-4 w-4 rounded border-[#D6D3CB] dark:border-[#3A3833]"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                          {act.nama}
                        </p>
                        <p className="text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                          {act.kategori} · Kuota {act.kuota} kursi
                        </p>
                      </div>
                    </div>
                    <div className="text-right font-mono text-[11px] tabular-nums shrink-0">
                      <p className="text-[#8C877D] dark:text-[#A09C92]">
                        {formatRentangTanggal(act.tanggalMulai, act.tanggalSelesai)}
                      </p>
                      <p className="font-medium text-teal-700 dark:text-teal-400">
                        → {formatRentangTanggal(shiftedStart, shiftedEnd)}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-xs text-[#4A4740] dark:text-[#D5D2CA]">
            <input
              type="checkbox"
              checked={resetQuota}
              onChange={(e) => setResetQuota(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-[#D6D3CB] dark:border-[#3A3833]"
            />
            Reset jumlah pendaftar menjadi 0 & buka pendaftaran ulang
          </label>
          <button
            type="submit"
            disabled={duplicating || selectedSourceIds.length === 0 || !targetPeriod}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] disabled:opacity-45"
          >
            <Copy className="h-3.5 w-3.5" />
            {duplicating
              ? 'Menyalin Agenda...'
              : `Duplikasi ${selectedSourceIds.length} Agenda ke ${
                  targetPeriod
                    ? `${targetPeriod.tahunAjaran} - ${targetPeriod.semester}`
                    : 'Tujuan'
                }`}
          </button>
        </div>
      </form>

      {/* Section 3: School Workspace Identity Settings */}
      <form
        onSubmit={handleSaveSettings}
        className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-5 space-y-4"
      >
        <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
          <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            3. Identitas Portal Sekolah
          </h2>
          {savedFlag && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              <Check className="h-3.5 w-3.5" />
              Perubahan tersimpan
            </span>
          )}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Nama Sekolah</label>
            <input
              type="text"
              value={schoolName}
              onChange={(e) => setSchoolName(e.target.value)}
              className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
              Deskripsi / Motto Portal
            </label>
            <input
              type="text"
              value={motto}
              onChange={(e) => setMotto(e.target.value)}
              className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
            />
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            className="rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7]"
          >
            Simpan Identitas Portal
          </button>
        </div>
      </form>

      {/* Section 4: Student Sidebar Menu Ordering */}
      <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
          <div>
            <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              4. Pengaturan Urutan Menu Akun Siswa
            </h2>
            <p className="mt-0.5 text-xs text-[#6B675F] dark:text-[#A09C92]">
              Seret baris atau gunakan panah naik/turun untuk menentukan urutan daftar menu yang
              tampil saat siswa membuka portal.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {studentOrderSavedFlag && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                <Check className="h-3.5 w-3.5" />
                Urutan siswa tersimpan
              </span>
            )}
            {hasCustomStudentOrder && (
              <button
                type="button"
                onClick={() => void commitStudentMenuOrder([])}
                className="inline-flex items-center gap-1 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-1.5 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#FAF9F7] dark:hover:bg-[#22211E] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE] whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Urutan Bawaan
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {orderedStudentMenus.map((item, index) => {
            const Icon = item.icon;
            return (
              <div
                key={item.id}
                draggable
                onDragStart={() => setDraggedStudentMenuId(item.id)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => void dropStudentMenu(item.id)}
                onDragEnd={() => setDraggedStudentMenuId(null)}
                className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 transition-colors ${
                  draggedStudentMenuId === item.id
                    ? 'border-[#1C1B18] dark:border-[#E8E6DF] bg-[#FAF9F7] dark:bg-[#171714] opacity-70'
                    : 'border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] hover:bg-[#FAF9F7] dark:hover:bg-[#22211E]'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5 cursor-grab">
                  <GripVertical className="h-4 w-4 shrink-0 text-[#9E9A90] dark:text-[#A09C92]" />
                  <span className="w-6 shrink-0 font-mono text-xs font-semibold text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                    {String(index + 1).padStart(2, '0')}.
                  </span>
                  <Icon className="h-4 w-4 shrink-0 text-[#4A4740] dark:text-[#D5D2CA]" />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">{item.label}</p>
                    <p className="truncate text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                      {CATEGORY_LABEL_MAP[item.category]}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => void moveStudentMenu(index, -1)}
                    className="rounded border border-[#E7E5E0] dark:border-[#2C2B27] p-1 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] disabled:opacity-30"
                    title="Naikkan posisi di akun siswa"
                    aria-label={`Naikkan ${item.label}`}
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={index === orderedStudentMenus.length - 1}
                    onClick={() => void moveStudentMenu(index, 1)}
                    className="rounded border border-[#E7E5E0] dark:border-[#2C2B27] p-1 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] disabled:opacity-30"
                    title="Turunkan posisi di akun siswa"
                    aria-label={`Turunkan ${item.label}`}
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Section 5: Modular Blocks Structure */}
      <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-5 space-y-4">
        <div className="border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
          <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            5. Susunan Blok Modul Halaman Beranda
          </h2>
          <p className="mt-0.5 text-xs text-[#6B675F] dark:text-[#A09C92]">
            Atur urutan tampil, sembunyikan sementara, atau tambahkan blok informasi baru.
          </p>
        </div>

        <div className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27]">
          {sortedBlocks.map((block, index) => (
            <div
              key={block.id}
              className="flex flex-col justify-between gap-3 py-3 sm:flex-row sm:items-center"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  <span className="mr-2 font-mono text-xs text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                    0{index + 1}.
                  </span>
                  {block.title || block.type}
                </p>
                <p className="mt-0.5 truncate text-xs text-[#6B675F] dark:text-[#A09C92]">
                  Jenis: {block.type} · Status:{' '}
                  {block.visible ? 'Ditampilkan' : 'Disembunyikan'}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => moveBlock(index, -1)}
                  disabled={index === 0}
                  className="rounded border border-[#E7E5E0] dark:border-[#2C2B27] p-1.5 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] disabled:opacity-30"
                  title="Naikkan"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => moveBlock(index, 1)}
                  disabled={index === sortedBlocks.length - 1}
                  className="rounded border border-[#E7E5E0] dark:border-[#2C2B27] p-1.5 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] disabled:opacity-30"
                  title="Turunkan"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateBlock(block.id, { visible: !block.visible })}
                  className="inline-flex items-center gap-1 rounded border border-[#E7E5E0] dark:border-[#2C2B27] px-2.5 py-1.5 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                >
                  {block.visible ? (
                    <>
                      <Eye className="h-3.5 w-3.5" />
                      Tampil
                    </>
                  ) : (
                    <>
                      <EyeOff className="h-3.5 w-3.5" />
                      Tersembunyi
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setConfirmState({
                      title: 'Hapus Blok Modul Beranda?',
                      description: `Blok "${block.title || block.type}" akan dihapus dari halaman beranda portal.`,
                      confirmLabel: 'Hapus Blok',
                      tone: 'danger',
                      run: async () => {
                        await onDeleteBlock(block.id);
                      },
                    })
                  }
                  className="rounded border border-[#E7E5E0] dark:border-[#2C2B27] p-1.5 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/65"
                  title="Hapus blok"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <form
          onSubmit={handleAddBlock}
          className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] p-4 space-y-3"
        >
          <p className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">Tambah Blok Modul Baru</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <select
              value={newBlockType}
              onChange={(e) => setNewBlockType(e.target.value as BlockType)}
              className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs"
            >
              <option value="callout">Callout Pengumuman</option>
              <option value="heading">Sub-Judul Bagian</option>
              <option value="text">Paragraf Informasi</option>
              <option value="checklist">Checklist Siswa</option>
              <option value="registration_cta">Kartu CTA Pendaftaran</option>
              <option value="kaldik_summary">Ringkasan Kaldik</option>
              <option value="schedule_highlight">Sorotan Kegiatan</option>
              <option value="gallery_preview">Pratinjau Galeri</option>
              <option value="divider">Garis Pemisah</option>
            </select>
            <input
              type="text"
              value={newBlockTitle}
              onChange={(e) => setNewBlockTitle(e.target.value)}
              placeholder="Judul blok modul..."
              className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs sm:col-span-2"
            />
          </div>
          <textarea
            rows={2}
            value={newBlockContent}
            onChange={(e) => setNewBlockContent(e.target.value)}
            placeholder="Isi teks pengantar modul..."
            className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs"
          />
          <div className="flex justify-end">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-3.5 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7]"
            >
              <Plus className="h-3.5 w-3.5" />
              Tambahkan Blok ke Beranda
            </button>
          </div>
        </form>
      </div>

      {/* Section 6: Direct Real-Time Schedule Broadcast */}
      <form
        onSubmit={handleSendNotif}
        className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-5 space-y-3"
      >
        <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
          <div>
            <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              6. Siaran Notifikasi Jadwal Real-Time
            </h2>
            <p className="mt-0.5 text-xs text-[#6B675F] dark:text-[#A09C92]">
              Notifikasi langsung muncul di layar seluruh siswa yang sedang membuka portal.
            </p>
          </div>
          {notifSent && (
            <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
              Siaran terkirim ke seluruh klien!
            </span>
          )}
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <input
            type="text"
            required
            value={notifTitle}
            onChange={(e) => setNotifTitle(e.target.value)}
            placeholder="Contoh: Perubahan Ruang Pembinaan Olimpiade"
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm sm:col-span-2"
          />
          <select
            value={notifTarget}
            onChange={(e) => setNotifTarget(e.target.value)}
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
          >
            <option value="Semua Siswa">Semua Siswa</option>
            <option value="Orang Tua & Staf">Orang Tua & Staf</option>
            <option value="Kelas XII">Kelas XII</option>
          </select>
        </div>
        <textarea
          rows={2}
          required
          value={notifMsg}
          onChange={(e) => setNotifMsg(e.target.value)}
          placeholder="Tulis pengumuman jadwal lengkap beserta waktu dan tempat..."
          className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
        />
        <div className="flex justify-end">
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-md bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800"
          >
            <Send className="h-3.5 w-3.5" />
            Kirim Notifikasi Real-Time
          </button>
        </div>
      </form>

      {/* Section 7: Status Data Sekolah & Cadangan Aman */}
      <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              <Database className="h-4 w-4 text-teal-700 dark:text-teal-400" />
              7. Status Data Sekolah &amp; Ekspor Cadangan Aman
            </h2>
            <p className="mt-0.5 text-xs text-[#6B675F] dark:text-[#A09C92]">
              Tandai apakah portal sedang menggunakan data simulasi atau data operasional sekolah,
              serta unduh cadangan data resmi per modul maupun per Tahun Ajaran.
            </p>
          </div>
          {dataModeSavedFlag && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              <Check className="h-3.5 w-3.5" />
              Status data diperbarui
            </span>
          )}
        </div>

        {/* Status Data Sekolah vs Contoh */}
        <div className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck
                className={`h-4 w-4 ${
                  isSchoolMode
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-400'
                }`}
              />
              <span className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                Status Aktif:{' '}
                <span
                  className={
                    isSchoolMode
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-amber-700 dark:text-amber-400'
                  }
                >
                  {isSchoolMode ? 'Data Sekolah Asli' : 'Data Contoh / Simulasi'}
                </span>
              </span>
            </div>
            {settings.dataModeUpdatedAt && (
              <span className="font-mono text-[11px] text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                Diperbarui: {settings.dataModeUpdatedAt.slice(0, 10)}
              </span>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-12 sm:items-end">
            <div className="sm:col-span-6">
              <label className="block text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">
                Catatan Status Data Portal
              </label>
              <input
                type="text"
                value={dataModeNote}
                onChange={(e) => setDataModeNote(e.target.value)}
                placeholder="Contoh: Data resmi siswa & BK TA 2026/2027 terverifikasi"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-1.5 text-xs text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2 sm:col-span-6">
              <button
                type="button"
                onClick={() =>
                  setConfirmState({
                    title: 'Tandai sebagai Data Contoh / Simulasi?',
                    description:
                      'Banner status portal akan menampilkan penanda Data Contoh / Simulasi agar pengelola mengetahui data masih bersifat uji coba.',
                    confirmLabel: 'Tandai Data Simulasi',
                    tone: 'warning',
                    run: async () => {
                      await onSaveSettings({
                        dataMode: 'simulasi',
                        dataModeNote: dataModeNote.trim(),
                        dataModeUpdatedAt: new Date().toISOString(),
                      });
                      setDataModeSavedFlag(true);
                      window.setTimeout(() => setDataModeSavedFlag(false), 3000);
                    },
                  })
                }
                className={`rounded-md border px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                  !isSchoolMode
                    ? 'border-amber-600 bg-amber-50 dark:bg-amber-950/45 text-amber-800 dark:text-amber-300'
                    : 'border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]'
                }`}
              >
                Tandai Data Contoh / Simulasi
              </button>
              <button
                type="button"
                onClick={() =>
                  setConfirmState({
                    title: 'Aktifkan Penanda Data Sekolah Asli?',
                    description:
                      'Portal akan ditandai sedang beroperasi dengan data sekolah asli. Pastikan kode akses Admin aktif dan cadangan rutin sudah disiapkan.',
                    details: [
                      'Data pribadi siswa & catatan konseling otomatis dibatasi untuk peran Siswa/Orang Tua.',
                    ],
                    confirmLabel: 'Tandai Data Sekolah Asli',
                    tone: 'primary',
                    run: async () => {
                      await onSaveSettings({
                        dataMode: 'sekolah',
                        dataModeNote: dataModeNote.trim(),
                        dataModeUpdatedAt: new Date().toISOString(),
                      });
                      setDataModeSavedFlag(true);
                      window.setTimeout(() => setDataModeSavedFlag(false), 3000);
                    },
                  })
                }
                className={`rounded-md border px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                  isSchoolMode
                    ? 'border-emerald-700 bg-emerald-50 dark:bg-emerald-950/45 text-emerald-800 dark:text-emerald-300'
                    : 'border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]'
                }`}
              >
                Tandai Data Sekolah Asli
              </button>
            </div>
          </div>
        </div>

        {/* Backup Export Controls */}
        {onDownloadBackup && (
          <div className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Unduh Cadangan Data Resmi (Admin)
                </p>
                <p className="text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                  Berkas cadangan memuat waktu ekspor serta catatan kerahasiaan internal sekolah.
                </p>
              </div>
              {backupMsg && (
                <span
                  className={`text-xs font-medium ${
                    backupMsg.type === 'ok'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-rose-700 dark:text-rose-400'
                  }`}
                >
                  {backupMsg.text}
                </span>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">
                  Cakupan Modul
                </label>
                <select
                  value={backupModule}
                  onChange={(e) => setBackupModule(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-1.5 text-xs text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  {BACKUP_MODULE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">
                  Filter Tahun Ajaran
                </label>
                <select
                  value={backupTahunAjaran}
                  onChange={(e) => setBackupTahunAjaran(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-1.5 text-xs text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  <option value="">Semua Tahun Ajaran</option>
                  {distinctTahunAjaran.map((ta) => (
                    <option key={ta} value={ta}>
                      TA {ta}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">
                  Filter Semester
                </label>
                <select
                  value={backupSemester}
                  onChange={(e) => setBackupSemester(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-1.5 text-xs text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  <option value="">Semua Semester</option>
                  <option value="Ganjil">Ganjil</option>
                  <option value="Genap">Genap</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={backupBusy !== null}
                onClick={async () => {
                  setBackupBusy('csv');
                  setBackupMsg(null);
                  try {
                    await onDownloadBackup({
                      module: backupModule,
                      tahunAjaran: backupTahunAjaran,
                      semester: backupSemester,
                      format: 'csv',
                    });
                    setBackupMsg({ type: 'ok', text: 'Cadangan CSV berhasil diunduh.' });
                  } catch (err) {
                    setBackupMsg({
                      type: 'err',
                      text: err instanceof Error ? err.message : 'Gagal mengunduh cadangan CSV.',
                    });
                  } finally {
                    setBackupBusy(null);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3.5 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                {backupBusy === 'csv' ? 'Menyiapkan CSV...' : 'Unduh Cadangan CSV'}
              </button>
              <button
                type="button"
                disabled={backupBusy !== null}
                onClick={async () => {
                  setBackupBusy('json');
                  setBackupMsg(null);
                  try {
                    await onDownloadBackup({
                      module: backupModule,
                      tahunAjaran: backupTahunAjaran,
                      semester: backupSemester,
                      format: 'json',
                    });
                    setBackupMsg({ type: 'ok', text: 'Cadangan lengkap JSON berhasil diunduh.' });
                  } catch (err) {
                    setBackupMsg({
                      type: 'err',
                      text: err instanceof Error ? err.message : 'Gagal mengunduh cadangan JSON.',
                    });
                  } finally {
                    setBackupBusy(null);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                {backupBusy === 'json' ? 'Menyiapkan JSON...' : 'Unduh Cadangan JSON'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Section 8: Delegasi Hak Edit Guru untuk Data Program Kegiatan */}
      <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              <UserCheck className="h-4 w-4 text-teal-700 dark:text-teal-400" />
              8. Hak Akses Edit Guru — Data Program Kegiatan
            </h2>
            <p className="mt-0.5 text-xs text-[#6B675F] dark:text-[#A09C92]">
              Data Program Kegiatan (Harian–Tahunan · Divisi Islam, Alam, Sains) dapat dilihat oleh
              seluruh guru, namun hanya Admin dan akun guru tercentang di bawah ini yang dapat
              menambah atau menyunting isinya.
            </p>
          </div>
          {programAccessSaved && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              <Check className="h-3.5 w-3.5" />
              Izin guru tersimpan
            </span>
          )}
        </div>

        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {teachers.map((t) => {
            const checked = programEditorIds.includes(t.id);
            return (
              <label
                key={t.id}
                className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-xs transition-colors ${
                  checked
                    ? 'border-teal-300 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/35'
                    : 'border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714]'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setProgramEditorIds((prev) => Array.from(new Set([...prev, t.id])));
                      } else {
                        setProgramEditorIds((prev) => prev.filter((id) => id !== t.id));
                      }
                    }}
                    className="h-4 w-4 accent-teal-700"
                  />
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                      {t.nama}
                    </p>
                    <p className="truncate text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                      {t.bidang}
                    </p>
                  </div>
                </div>
                <span
                  className={`shrink-0 text-[10px] font-medium ${
                    checked
                      ? 'text-teal-700 dark:text-teal-300'
                      : 'text-[#6B675F] dark:text-[#A09C92]'
                  }`}
                >
                  {checked ? 'Edit Aktif' : 'Lihat'}
                </span>
              </label>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <span className="font-mono text-xs text-[#6B675F] dark:text-[#A09C92] tabular-nums">
            {programEditorIds.length} dari {teachers.length} akun guru diberi izin edit
          </span>
          <button
            type="button"
            disabled={programAccessSaving}
            onClick={async () => {
              setProgramAccessSaving(true);
              try {
                await onSaveSettings({ programEditorTeacherIds: programEditorIds });
                setProgramAccessSaved(true);
                window.setTimeout(() => setProgramAccessSaved(false), 3000);
              } finally {
                setProgramAccessSaving(false);
              }
            }}
            className="rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] disabled:opacity-50"
          >
            {programAccessSaving ? 'Menyimpan...' : 'Simpan Hak Akses Guru'}
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title || ''}
        description={confirmState?.description || ''}
        details={confirmState?.details}
        confirmLabel={confirmState?.confirmLabel}
        tone={confirmState?.tone || 'danger'}
        busy={confirmBusy}
        onCancel={() => {
          if (!confirmBusy) setConfirmState(null);
        }}
        onConfirm={async () => {
          if (!confirmState) return;
          setConfirmBusy(true);
          try {
            await confirmState.run();
            setConfirmState(null);
          } finally {
            setConfirmBusy(false);
          }
        }}
      />
    </div>
  );
}
