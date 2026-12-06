import { useMemo, useState } from 'react';
import {
  Check,
  ClipboardCheck,
  Clock,
  Download,
  ListChecks,
  MapPin,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { ConfirmDialog } from './ConfirmDialog';
import { PrintConfidentialityFooter } from './SecurityIndicators';
import { triggerFileDownload } from '../utils/formatters';
import { triggerSafeA4Print } from '../utils/printCoordinator';
import { buildConfidentialCsv } from '../utils/security';
import type {
  AcademicPeriod,
  PiketDay,
  PiketDutyStatus,
  TeacherPiketDutyItem,
  TeacherPiketJobdeskItem,
  TeacherStaffItem,
} from '../types/portal';

interface TeacherPiketViewProps {
  schoolName?: string;
  selectedPeriod: AcademicPeriod;
  duties: TeacherPiketDutyItem[];
  jobdesks: TeacherPiketJobdeskItem[];
  teachers: TeacherStaffItem[];
  canManage: boolean;
  onAddDuty: (payload: Omit<TeacherPiketDutyItem, 'id' | 'createdAt'>) => Promise<void>;
  onUpdateDuty: (id: string, patch: Partial<TeacherPiketDutyItem>) => Promise<void>;
  onDeleteDuty: (id: string) => Promise<void>;
  onAddJobdesk: (payload: Omit<TeacherPiketJobdeskItem, 'id'>) => Promise<void>;
  onUpdateJobdesk: (id: string, patch: Partial<TeacherPiketJobdeskItem>) => Promise<void>;
  onDeleteJobdesk: (id: string) => Promise<void>;
}

const PIKET_DAYS: PiketDay[] = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat'];
const PIKET_STATUSES: PiketDutyStatus[] = ['Aktif', 'Pengganti', 'Cuti'];

const PERAN_PIKET_PRESETS = [
  'Koordinator Piket Harian',
  'Penyambut Pagi & Budaya 5S',
  'Pendataan Keterlambatan & Izin',
  'Kontrol KBM & Kelas Kosong',
  'Layanan Tamu, Izin Keluar & UKS',
  'Pendamping Ibadah & Kepulangan',
];

function getTodayPiketDay(): PiketDay | null {
  const dow = new Date().getDay();
  switch (dow) {
    case 1:
      return 'Senin';
    case 2:
      return 'Selasa';
    case 3:
      return 'Rabu';
    case 4:
      return 'Kamis';
    case 5:
      return 'Jumat';
    default:
      return null;
  }
}

function getStatusTextClass(status: PiketDutyStatus): string {
  if (status === 'Aktif') return 'text-emerald-700 dark:text-emerald-400';
  if (status === 'Pengganti') return 'text-amber-700 dark:text-amber-400';
  return 'text-rose-700 dark:text-rose-400';
}

export function TeacherPiketView({
  schoolName = 'SMA ISLAM ALAM DAN SAINS AL-JANNAH',
  selectedPeriod,
  duties,
  jobdesks,
  teachers,
  canManage,
  onAddDuty,
  onUpdateDuty,
  onDeleteDuty,
  onAddJobdesk,
  onUpdateJobdesk,
  onDeleteJobdesk,
}: TeacherPiketViewProps) {
  const todayDay = getTodayPiketDay();
  const [activeTab, setActiveTab] = useState<'jadwal' | 'matriks' | 'jobdesk'>('jadwal');
  const [search, setSearch] = useState('');
  const [dayFilter, setDayFilter] = useState<'Semua' | PiketDay>('Semua');
  const [teacherFilter, setTeacherFilter] = useState<string>('Semua');
  const [statusFilter, setStatusFilter] = useState<'Semua' | PiketDutyStatus>('Semua');

  const [showAddDutyForm, setShowAddDutyForm] = useState(false);
  const [submittingDuty, setSubmittingDuty] = useState(false);
  const [dutyError, setDutyError] = useState('');

  const [dutyForm, setDutyForm] = useState(() => ({
    hari: (todayDay || 'Senin') as PiketDay,
    teacherId: teachers[0]?.id || '',
    namaGuru: teachers[0]?.nama || '',
    jabatanAtauMapel: teachers[0]?.bidang || teachers[0]?.jabatan || '',
    peranPiket: PERAN_PIKET_PRESETS[0],
    shiftWaktu: '06:30 – 15:30 WIB',
    lokasiPos: 'Gerbang Utama & Meja Piket',
    fokusJobdesk: 'JOB-01, JOB-02, JOB-03 · Penyambutan pagi & monitoring KBM',
    status: 'Aktif' as PiketDutyStatus,
    catatan: '',
  }));

  const [editingDutyId, setEditingDutyId] = useState<string | null>(null);
  const [editDutyState, setEditDutyState] = useState({
    hari: 'Senin' as PiketDay,
    teacherId: '',
    namaGuru: '',
    jabatanAtauMapel: '',
    peranPiket: '',
    shiftWaktu: '',
    lokasiPos: '',
    fokusJobdesk: '',
    status: 'Aktif' as PiketDutyStatus,
    catatan: '',
  });
  const [confirmDeleteDuty, setConfirmDeleteDuty] = useState<TeacherPiketDutyItem | null>(null);
  const [deletingDuty, setDeletingDuty] = useState(false);

  // Jobdesk state
  const [showAddJobdeskForm, setShowAddJobdeskForm] = useState(false);
  const [submittingJobdesk, setSubmittingJobdesk] = useState(false);
  const [jobdeskError, setJobdeskError] = useState('');
  const [jobdeskForm, setJobdeskForm] = useState({
    kode: '',
    waktuTugas: '07:00 – 15:00 WIB',
    namaTugas: '',
    areaTugas: 'Lingkungan Sekolah',
    uraianJobdesk: '',
    isWajib: true,
  });
  const [editingJobdeskId, setEditingJobdeskId] = useState<string | null>(null);
  const [editJobdeskState, setEditJobdeskState] = useState({
    urutan: 1,
    kode: '',
    waktuTugas: '',
    namaTugas: '',
    areaTugas: '',
    uraianJobdesk: '',
    isWajib: true,
  });
  const [confirmDeleteJobdesk, setConfirmDeleteJobdesk] = useState<TeacherPiketJobdeskItem | null>(
    null
  );
  const [deletingJobdesk, setDeletingJobdesk] = useState(false);

  // Scope duties cleanly to active Tahun Ajaran (and active Semester if available, falling back to same TA)
  const periodDuties = useMemo(() => {
    const byTa = duties.filter((d) => d.tahunAjaran === selectedPeriod.tahunAjaran);
    const taList = byTa.length > 0 ? byTa : duties;
    const bySem = taList.filter((d) => d.semester === selectedPeriod.semester);
    return bySem.length > 0 ? bySem : taList;
  }, [duties, selectedPeriod.tahunAjaran, selectedPeriod.semester]);

  const sortedJobdesks = useMemo(
    () => [...jobdesks].sort((a, b) => a.urutan - b.urutan),
    [jobdesks]
  );

  const dayCounts = useMemo(() => {
    const counts: Record<PiketDay, number> = {
      Senin: 0,
      Selasa: 0,
      Rabu: 0,
      Kamis: 0,
      Jumat: 0,
    };
    for (const d of periodDuties) {
      if (d.status !== 'Cuti') {
        counts[d.hari] = (counts[d.hari] || 0) + 1;
      }
    }
    return counts;
  }, [periodDuties]);

  const teacherMatrix = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        namaGuru: string;
        jabatanAtauMapel: string;
        entries: TeacherPiketDutyItem[];
        activeDays: PiketDay[];
      }
    >();

    for (const t of teachers) {
      const k = t.nama.trim().toLowerCase();
      map.set(k, {
        key: k,
        namaGuru: t.nama,
        jabatanAtauMapel: t.bidang || t.jabatan,
        entries: [],
        activeDays: [],
      });
    }

    for (const d of periodDuties) {
      const k = d.namaGuru.trim().toLowerCase();
      const existing = map.get(k) || {
        key: k,
        namaGuru: d.namaGuru,
        jabatanAtauMapel: d.jabatanAtauMapel,
        entries: [],
        activeDays: [],
      };
      existing.entries.push(d);
      if (d.status === 'Aktif' && !existing.activeDays.includes(d.hari)) {
        existing.activeDays.push(d.hari);
      }
      map.set(k, existing);
    }

    return Array.from(map.values())
      .filter((row) => row.entries.length > 0 || teachers.some((t) => t.nama.trim().toLowerCase() === row.key))
      .map((row) => ({
        ...row,
        entries: [...row.entries].sort(
          (a, b) => PIKET_DAYS.indexOf(a.hari) - PIKET_DAYS.indexOf(b.hari)
        ),
        activeDays: [...row.activeDays].sort(
          (a, b) => PIKET_DAYS.indexOf(a) - PIKET_DAYS.indexOf(b)
        ),
      }))
      .sort((a, b) => b.activeDays.length - a.activeDays.length || a.namaGuru.localeCompare(b.namaGuru));
  }, [periodDuties, teachers]);

  const teacherOptions = useMemo(() => {
    const names = new Set<string>();
    for (const d of periodDuties) names.add(d.namaGuru);
    for (const t of teachers) names.add(t.nama);
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [periodDuties, teachers]);

  const filteredDuties = useMemo(() => {
    const q = search.trim().toLowerCase();
    return periodDuties
      .filter((d) => {
        if (dayFilter !== 'Semua' && d.hari !== dayFilter) return false;
        if (teacherFilter !== 'Semua' && d.namaGuru !== teacherFilter) return false;
        if (statusFilter !== 'Semua' && d.status !== statusFilter) return false;
        if (!q) return true;
        return (
          d.kode.toLowerCase().includes(q) ||
          d.namaGuru.toLowerCase().includes(q) ||
          d.jabatanAtauMapel.toLowerCase().includes(q) ||
          d.peranPiket.toLowerCase().includes(q) ||
          d.lokasiPos.toLowerCase().includes(q) ||
          d.fokusJobdesk.toLowerCase().includes(q)
        );
      })
      .sort(
        (a, b) =>
          PIKET_DAYS.indexOf(a.hari) - PIKET_DAYS.indexOf(b.hari) ||
          a.kode.localeCompare(b.kode)
      );
  }, [periodDuties, dayFilter, teacherFilter, statusFilter, search]);

  const stats = useMemo(() => {
    const activeDayValues = PIKET_DAYS.map((day) => dayCounts[day]);
    const minDay = Math.min(...activeDayValues);
    const maxDay = Math.max(...activeDayValues);
    const twoDayTeachers = teacherMatrix.filter((t) => t.activeDays.length === 2).length;
    const todayDutiesCount = todayDay ? dayCounts[todayDay] : 0;
    return {
      totalSlots: periodDuties.filter((d) => d.status !== 'Cuti').length,
      twoDayTeachers,
      totalScheduledTeachers: teacherMatrix.filter((t) => t.entries.length > 0).length,
      minDay,
      maxDay,
      todayDutiesCount,
    };
  }, [dayCounts, periodDuties, teacherMatrix, todayDay]);

  // Live form quota indicators
  const selectedFormTeacherWeeklyCount = useMemo(() => {
    const target = dutyForm.namaGuru.trim().toLowerCase();
    if (!target) return 0;
    return periodDuties.filter(
      (d) => d.status === 'Aktif' && d.namaGuru.trim().toLowerCase() === target
    ).length;
  }, [dutyForm.namaGuru, periodDuties]);

  const selectedFormDayCount = dayCounts[dutyForm.hari] || 0;

  function handleSelectFormTeacher(teacherId: string) {
    const matched = teachers.find((t) => t.id === teacherId);
    if (matched) {
      setDutyForm((prev) => ({
        ...prev,
        teacherId: matched.id,
        namaGuru: matched.nama,
        jabatanAtauMapel: matched.bidang || matched.jabatan,
      }));
    } else {
      setDutyForm((prev) => ({ ...prev, teacherId: '', namaGuru: '' }));
    }
  }

  async function handleAddDutySubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage || !dutyForm.namaGuru.trim()) return;
    setSubmittingDuty(true);
    setDutyError('');
    try {
      await onAddDuty({
        kode: '',
        tahunAjaran: selectedPeriod.tahunAjaran,
        semester: selectedPeriod.semester,
        hari: dutyForm.hari,
        teacherId: dutyForm.teacherId || undefined,
        namaGuru: dutyForm.namaGuru.trim(),
        jabatanAtauMapel: dutyForm.jabatanAtauMapel.trim() || 'Guru Mata Pelajaran',
        peranPiket: dutyForm.peranPiket.trim() || 'Anggota Piket Harian',
        shiftWaktu: dutyForm.shiftWaktu.trim() || '06:30 – 15:30 WIB',
        lokasiPos: dutyForm.lokasiPos.trim() || 'Meja Piket Utama',
        fokusJobdesk:
          dutyForm.fokusJobdesk.trim() ||
          'JOB-01 s.d. JOB-06 · Penyambutan pagi & monitoring KBM',
        status: dutyForm.status,
        catatan: dutyForm.catatan.trim() || undefined,
      });
      setShowAddDutyForm(false);
      setDutyForm((prev) => ({ ...prev, catatan: '' }));
    } catch (err) {
      setDutyError(err instanceof Error ? err.message : 'Gagal menyimpan jadwal piket guru.');
    } finally {
      setSubmittingDuty(false);
    }
  }

  function startEditDuty(item: TeacherPiketDutyItem) {
    setDutyError('');
    setEditingDutyId(item.id);
    setEditDutyState({
      hari: item.hari,
      teacherId: item.teacherId || '',
      namaGuru: item.namaGuru,
      jabatanAtauMapel: item.jabatanAtauMapel,
      peranPiket: item.peranPiket,
      shiftWaktu: item.shiftWaktu,
      lokasiPos: item.lokasiPos,
      fokusJobdesk: item.fokusJobdesk,
      status: item.status,
      catatan: item.catatan || '',
    });
  }

  async function handleSaveEditDuty(id: string) {
    if (!canManage || !editDutyState.namaGuru.trim()) return;
    setSubmittingDuty(true);
    setDutyError('');
    try {
      await onUpdateDuty(id, {
        hari: editDutyState.hari,
        teacherId: editDutyState.teacherId || undefined,
        namaGuru: editDutyState.namaGuru.trim(),
        jabatanAtauMapel: editDutyState.jabatanAtauMapel.trim(),
        peranPiket: editDutyState.peranPiket.trim(),
        shiftWaktu: editDutyState.shiftWaktu.trim(),
        lokasiPos: editDutyState.lokasiPos.trim(),
        fokusJobdesk: editDutyState.fokusJobdesk.trim(),
        status: editDutyState.status,
        catatan: editDutyState.catatan.trim() || undefined,
      });
      setEditingDutyId(null);
    } catch (err) {
      setDutyError(err instanceof Error ? err.message : 'Gagal memperbarui jadwal piket guru.');
    } finally {
      setSubmittingDuty(false);
    }
  }

  async function handleAddJobdeskSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage || !jobdeskForm.namaTugas.trim() || !jobdeskForm.uraianJobdesk.trim()) return;
    setSubmittingJobdesk(true);
    setJobdeskError('');
    try {
      const nextOrder = sortedJobdesks.reduce((acc, j) => Math.max(acc, j.urutan), 0) + 1;
      await onAddJobdesk({
        urutan: nextOrder,
        kode: jobdeskForm.kode.trim() || `JOB-${String(nextOrder).padStart(2, '0')}`,
        waktuTugas: jobdeskForm.waktuTugas.trim() || '06:30 – 15:30 WIB',
        namaTugas: jobdeskForm.namaTugas.trim(),
        areaTugas: jobdeskForm.areaTugas.trim() || 'Lingkungan Sekolah',
        uraianJobdesk: jobdeskForm.uraianJobdesk.trim(),
        isWajib: jobdeskForm.isWajib,
      });
      setJobdeskForm({
        kode: '',
        waktuTugas: '07:00 – 15:00 WIB',
        namaTugas: '',
        areaTugas: 'Lingkungan Sekolah',
        uraianJobdesk: '',
        isWajib: true,
      });
      setShowAddJobdeskForm(false);
    } catch (err) {
      setJobdeskError(err instanceof Error ? err.message : 'Gagal menambahkan jobdesk piket.');
    } finally {
      setSubmittingJobdesk(false);
    }
  }

  function startEditJobdesk(item: TeacherPiketJobdeskItem) {
    setJobdeskError('');
    setEditingJobdeskId(item.id);
    setEditJobdeskState({
      urutan: item.urutan,
      kode: item.kode,
      waktuTugas: item.waktuTugas,
      namaTugas: item.namaTugas,
      areaTugas: item.areaTugas,
      uraianJobdesk: item.uraianJobdesk,
      isWajib: item.isWajib,
    });
  }

  async function handleSaveEditJobdesk(id: string) {
    if (!canManage || !editJobdeskState.namaTugas.trim() || !editJobdeskState.uraianJobdesk.trim()) {
      return;
    }
    setSubmittingJobdesk(true);
    setJobdeskError('');
    try {
      await onUpdateJobdesk(id, {
        urutan: Number(editJobdeskState.urutan) || 1,
        kode: editJobdeskState.kode.trim(),
        waktuTugas: editJobdeskState.waktuTugas.trim(),
        namaTugas: editJobdeskState.namaTugas.trim(),
        areaTugas: editJobdeskState.areaTugas.trim(),
        uraianJobdesk: editJobdeskState.uraianJobdesk.trim(),
        isWajib: editJobdeskState.isWajib,
      });
      setEditingJobdeskId(null);
    } catch (err) {
      setJobdeskError(err instanceof Error ? err.message : 'Gagal memperbarui jobdesk piket.');
    } finally {
      setSubmittingJobdesk(false);
    }
  }

  function handleExportCsv() {
    if (!canManage) return;
    const headers = [
      'Kode',
      'Hari',
      'Nama Guru',
      'Jabatan / Mapel',
      'Peran Piket',
      'Shift Waktu',
      'Lokasi Pos',
      'Fokus Jobdesk',
      'Status',
      'Catatan',
    ];
    const rows = filteredDuties.map((d) => [
      d.kode,
      d.hari,
      d.namaGuru,
      d.jabatanAtauMapel,
      d.peranPiket,
      d.shiftWaktu,
      d.lokasiPos,
      d.fokusJobdesk,
      d.status,
      d.catatan || '-',
    ]);
    const csv = buildConfidentialCsv(headers, rows, {
      moduleName: 'Data Piket Guru',
      periodLabel: `TA ${selectedPeriod.tahunAjaran} (${selectedPeriod.semester})`,
    });
    triggerFileDownload(
      csv,
      `data-piket-guru-${new Date().toISOString().slice(0, 10)}.csv`,
      'text/csv;charset=utf-8;'
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-16">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-5 sm:flex-row sm:items-end print:hidden">
        <div>
          <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
            PTK &amp; Kedinasan · TA {selectedPeriod.tahunAjaran} · Semester{' '}
            {selectedPeriod.semester}
          </p>
          <h1 className="mt-1 font-serif text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] sm:text-3xl">
            Data Piket Guru
          </h1>
          <p className="mt-1 text-sm text-[#4A4740] dark:text-[#D5D2CA]">
            Jadwal piket harian dewan guru (5–6 guru per hari, 2 hari tugas piket per pekan) beserta daftar jobdesk piket sekolah.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] p-1">
            <button
              type="button"
              onClick={() => setActiveTab('jadwal')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'jadwal'
                  ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-xs'
                  : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
              }`}
            >
              Tabel &amp; Jobdesk
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('matriks')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'matriks'
                  ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-xs'
                  : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
              }`}
            >
              Rekap Per Guru (2 Hari/Pekan)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('jobdesk')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'jobdesk'
                  ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-xs'
                  : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
              }`}
            >
              Daftar Jobdesk ({sortedJobdesks.length})
            </button>
          </div>

          {canManage && (
            <>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                CSV
              </button>
              <button
                type="button"
                onClick={() => triggerSafeA4Print({ orientation: 'landscape' })}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
              >
                <Printer className="h-3.5 w-3.5" />
                Cetak
              </button>
              {activeTab === 'jobdesk' ? (
                <button
                  type="button"
                  onClick={() => setShowAddJobdeskForm((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-3.5 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] whitespace-nowrap shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Tambah Jobdesk
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowAddDutyForm((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-3.5 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] whitespace-nowrap shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Tambah Jadwal Piket
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Print Header */}
      <div className="hidden print:block border-b-2 border-[#1C1B18] pb-3 text-center">
        <p className="text-xs font-semibold uppercase text-[#4A4740]">{schoolName}</p>
        <h1 className="mt-1 text-lg font-bold uppercase text-[#1C1B18]">
          Jadwal Piket Guru &amp; Uraian Jobdesk Piket
        </h1>
        <p className="mt-0.5 text-xs text-[#6B675F]">
          TA {selectedPeriod.tahunAjaran} · Semester {selectedPeriod.semester} · Ketentuan: 5–6 Guru/Hari, Maksimal 2 Hari/Pekan per Guru
        </p>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 print:hidden">
        <div className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4">
          <div className="flex items-center justify-between text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
            <span>Piket Hari Ini</span>
            <Clock className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
          </div>
          <p className="mt-1 font-mono text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
            {todayDay ? `${stats.todayDutiesCount} Guru` : 'Akhir Pekan'}
          </p>
          <p className="mt-1 text-[11px] text-[#6B675F] dark:text-[#A09C92]">
            {todayDay ? `Hari ${todayDay} (Berlangsung)` : 'Piket aktif Senin – Jumat'}
          </p>
        </div>

        <div className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4">
          <div className="flex items-center justify-between text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
            <span>Kuota Per Hari</span>
            <Users className="h-3.5 w-3.5 text-[#6B675F] dark:text-[#A09C92]" />
          </div>
          <p className="mt-1 font-mono text-2xl font-bold text-teal-700 dark:text-teal-400 tabular-nums">
            {stats.minDay === stats.maxDay
              ? `${stats.maxDay} Guru`
              : `${stats.minDay}–${stats.maxDay} Guru`}
          </p>
          <p className="mt-1 text-[11px] text-[#6B675F] dark:text-[#A09C92]">
            Target 5–6 guru per hari sekolah
          </p>
        </div>

        <div className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4">
          <div className="flex items-center justify-between text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
            <span>Guru Bertugas 2 Hari/Pekan</span>
            <UserCheck className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
          </div>
          <p className="mt-1 font-mono text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
            {stats.twoDayTeachers} / {stats.totalScheduledTeachers}
          </p>
          <p className="mt-1 text-[11px] text-[#6B675F] dark:text-[#A09C92]">
            Total {stats.totalSlots} penugasan dalam sepekan
          </p>
        </div>

        <div className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4">
          <div className="flex items-center justify-between text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
            <span>Butir Jobdesk Piket</span>
            <ListChecks className="h-3.5 w-3.5 text-sky-700 dark:text-sky-400" />
          </div>
          <p className="mt-1 font-mono text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
            {sortedJobdesks.length}
          </p>
          <p className="mt-1 text-[11px] text-[#6B675F] dark:text-[#A09C92]">
            Alur tugas 06:30 – 15:30 WIB
          </p>
        </div>
      </div>

      {/* Quick Day Strip (Senin - Jumat with 5-6 guru counts) */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5 print:hidden">
        {PIKET_DAYS.map((day) => {
          const count = dayCounts[day];
          const isSelectedDay = dayFilter === day;
          const isToday = todayDay === day;
          return (
            <button
              key={day}
              type="button"
              onClick={() => {
                setActiveTab('jadwal');
                setDayFilter((prev) => (prev === day ? 'Semua' : day));
              }}
              className={`rounded-lg border px-3.5 py-2.5 text-left transition-colors ${
                isSelectedDay
                  ? 'border-[#1C1B18] dark:border-[#E8E6DF] bg-[#1C1B18] dark:bg-[#F3F2EE] text-white dark:text-[#181715]'
                  : isToday
                    ? 'border-teal-400 dark:border-teal-700 bg-teal-50/50 dark:bg-teal-950/35 text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-teal-50 dark:hover:bg-teal-950/50'
                    : 'border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#FAF9F7] dark:hover:bg-[#22211E]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold">{day}</span>
                {isToday && (
                  <span
                    className={`text-[10px] font-bold uppercase ${
                      isSelectedDay
                        ? 'text-teal-300 dark:text-teal-700'
                        : 'text-teal-700 dark:text-teal-400'
                    }`}
                  >
                    Hari Ini
                  </span>
                )}
              </div>
              <p
                className={`mt-1 font-mono text-xs tabular-nums ${
                  isSelectedDay
                    ? 'text-white/85 dark:text-[#181715]/80'
                    : 'text-[#6B675F] dark:text-[#A09C92]'
                }`}
              >
                {count} guru bertugas
              </p>
            </button>
          );
        })}
      </div>

      {(dutyError || jobdeskError) && (
        <div className="rounded-lg border border-rose-200 dark:border-rose-800/80 bg-rose-50 dark:bg-rose-950/45 px-4 py-3 text-xs font-medium text-rose-700 dark:text-rose-400 print:hidden">
          {dutyError || jobdeskError}
        </div>
      )}

      {/* Add Duty Form */}
      {canManage && showAddDutyForm && activeTab !== 'jobdesk' && (
        <form
          onSubmit={(e) => void handleAddDutySubmit(e)}
          className="rounded-xl border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] p-5 space-y-4 print:hidden"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
            <div>
              <h2 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                Tambah Penugasan Piket Guru
              </h2>
              <p className="mt-0.5 text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                Kuota hari <strong>{dutyForm.hari}</strong>: {selectedFormDayCount}/6 guru · Tugas pekan{' '}
                <strong>{dutyForm.namaGuru || 'Guru terpilih'}</strong>: {selectedFormTeacherWeeklyCount}/2 hari
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddDutyForm(false)}
              className="rounded p-1 text-[#6B675F] dark:text-[#A09C92] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
              aria-label="Tutup form"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Hari Piket <span className="text-rose-600">*</span>
              </label>
              <select
                value={dutyForm.hari}
                onChange={(e) => setDutyForm({ ...dutyForm, hari: e.target.value as PiketDay })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                {PIKET_DAYS.map((day) => (
                  <option key={day} value={day}>
                    {day} ({dayCounts[day]}/6 guru)
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Pilih Guru / PTK <span className="text-rose-600">*</span>
              </label>
              <select
                value={dutyForm.teacherId}
                onChange={(e) => handleSelectFormTeacher(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                <option value="">-- Pilih dari Daftar Guru --</option>
                {teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nama} ({t.bidang || t.jabatan})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Status Tugas</label>
              <select
                value={dutyForm.status}
                onChange={(e) =>
                  setDutyForm({ ...dutyForm, status: e.target.value as PiketDutyStatus })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                {PIKET_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Atau Ketik Nama Guru
              </label>
              <input
                type="text"
                required
                value={dutyForm.namaGuru}
                onChange={(e) =>
                  setDutyForm({ ...dutyForm, teacherId: '', namaGuru: e.target.value })
                }
                placeholder="Nama lengkap & gelar guru"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Jabatan / Mapel
              </label>
              <input
                type="text"
                value={dutyForm.jabatanAtauMapel}
                onChange={(e) => setDutyForm({ ...dutyForm, jabatanAtauMapel: e.target.value })}
                placeholder="Contoh: Biologi / Wali Kelas"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Peran Piket
              </label>
              <select
                value={dutyForm.peranPiket}
                onChange={(e) => setDutyForm({ ...dutyForm, peranPiket: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                {PERAN_PIKET_PRESETS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Jam Shift Piket
              </label>
              <input
                type="text"
                value={dutyForm.shiftWaktu}
                onChange={(e) => setDutyForm({ ...dutyForm, shiftWaktu: e.target.value })}
                placeholder="06:30 – 15:30 WIB"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 font-mono text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Lokasi / Pos Piket
              </label>
              <input
                type="text"
                value={dutyForm.lokasiPos}
                onChange={(e) => setDutyForm({ ...dutyForm, lokasiPos: e.target.value })}
                placeholder="Gerbang Utama & Meja Piket"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Fokus Jobdesk Piket
              </label>
              <input
                type="text"
                value={dutyForm.fokusJobdesk}
                onChange={(e) => setDutyForm({ ...dutyForm, fokusJobdesk: e.target.value })}
                placeholder="Contoh: JOB-01, JOB-03 · Penyambutan pagi & monitoring KBM"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Catatan
              </label>
              <input
                type="text"
                value={dutyForm.catatan}
                onChange={(e) => setDutyForm({ ...dutyForm, catatan: e.target.value })}
                placeholder="Opsional (mis. Hari piket ke-2)"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddDutyForm(false)}
              className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-4 py-2 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submittingDuty}
              className="rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] disabled:opacity-60"
            >
              {submittingDuty ? 'Menyimpan...' : 'Simpan Jadwal Piket'}
            </button>
          </div>
        </form>
      )}

      {/* Add Jobdesk Form */}
      {canManage && showAddJobdeskForm && activeTab === 'jobdesk' && (
        <form
          onSubmit={(e) => void handleAddJobdeskSubmit(e)}
          className="rounded-xl border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] p-5 space-y-4 print:hidden"
        >
          <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
            <h2 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              Tambah Butir Jobdesk Piket Guru
            </h2>
            <button
              type="button"
              onClick={() => setShowAddJobdeskForm(false)}
              className="rounded p-1 text-[#6B675F] dark:text-[#A09C92] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Kode Jobdesk
              </label>
              <input
                type="text"
                value={jobdeskForm.kode}
                onChange={(e) => setJobdeskForm({ ...jobdeskForm, kode: e.target.value })}
                placeholder={`JOB-${String(sortedJobdesks.length + 1).padStart(2, '0')}`}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Waktu Pelaksanaan
              </label>
              <input
                type="text"
                value={jobdeskForm.waktuTugas}
                onChange={(e) => setJobdeskForm({ ...jobdeskForm, waktuTugas: e.target.value })}
                placeholder="06:30 – 07:15 WIB"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Nama Tugas <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                required
                value={jobdeskForm.namaTugas}
                onChange={(e) => setJobdeskForm({ ...jobdeskForm, namaTugas: e.target.value })}
                placeholder="Contoh: Pengawasan Ekstrakurikuler Sore"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Area Tugas
              </label>
              <input
                type="text"
                value={jobdeskForm.areaTugas}
                onChange={(e) => setJobdeskForm({ ...jobdeskForm, areaTugas: e.target.value })}
                placeholder="Gerbang / Masjid / Selasar"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Uraian Jobdesk <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                required
                value={jobdeskForm.uraianJobdesk}
                onChange={(e) => setJobdeskForm({ ...jobdeskForm, uraianJobdesk: e.target.value })}
                placeholder="Jelaskan rincian tugas yang dilakukan guru piket..."
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm"
              />
            </div>
            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] cursor-pointer">
                <input
                  type="checkbox"
                  checked={jobdeskForm.isWajib}
                  onChange={(e) => setJobdeskForm({ ...jobdeskForm, isWajib: e.target.checked })}
                  className="h-4 w-4 rounded border-[#D6D3CB]"
                />
                Jobdesk Wajib Harian
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddJobdeskForm(false)}
              className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-4 py-2 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submittingJobdesk}
              className="rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-medium text-white dark:text-[#181715]"
            >
              {submittingJobdesk ? 'Menyimpan...' : 'Simpan Jobdesk'}
            </button>
          </div>
        </form>
      )}

      {/* TAB 1: Main Schedule Table + Inline Jobdesk List */}
      {activeTab === 'jadwal' && (
        <div className="space-y-5">
          {/* Jobdesk Piket Ringkas Panel (List Jobdesk Piket selalu terlihat di menu ini) */}
          <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4 sm:p-5 print:mb-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
              <div className="flex items-center gap-2">
                <ClipboardCheck className="h-4 w-4 text-teal-700 dark:text-teal-400" />
                <div>
                  <h2 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    List Jobdesk Piket Guru Harian
                  </h2>
                  <p className="text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                    Panduan tugas pokok guru piket dari penyambutan pagi hingga penertiban kepulangan.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('jobdesk')}
                className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline print:hidden"
              >
                Kelola Jobdesk Lengkap
              </button>
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {sortedJobdesks.map((job) => (
                <div
                  key={job.id}
                  className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] p-3"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-mono font-semibold text-teal-700 dark:text-teal-400">
                      {job.kode}
                    </span>
                    <span className="font-mono text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                      {job.waktuTugas}
                    </span>
                  </div>
                  <p className="mt-1 text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    {job.namaTugas}
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-[#4A4740] dark:text-[#D5D2CA]">
                    {job.uraianJobdesk}
                  </p>
                  <p className="mt-1.5 flex items-center gap-1 text-[10px] font-medium text-[#6B675F] dark:text-[#A09C92]">
                    <MapPin className="h-3 w-3 shrink-0" />
                    <span>{job.areaTugas}</span>
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Search & Filters */}
          <div className="space-y-3 rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4 print:hidden">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B675F] dark:text-[#A09C92]" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nama guru, peran piket, lokasi pos, atau fokus jobdesk..."
                  className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] py-2 pl-9 pr-3 text-xs text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <select
                  aria-label="Filter guru"
                  value={teacherFilter}
                  onChange={(e) => setTeacherFilter(e.target.value)}
                  className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-2 text-xs text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  <option value="Semua">Semua Guru ({teacherOptions.length})</option>
                  {teacherOptions.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter status piket"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'Semua' | PiketDutyStatus)}
                  className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-2 text-xs text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  <option value="Semua">Semua Status</option>
                  {PIKET_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-3">
              <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#F4F3F0] dark:bg-[#252420] p-1">
                <button
                  type="button"
                  onClick={() => setDayFilter('Semua')}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    dayFilter === 'Semua'
                      ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-xs'
                      : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
                  }`}
                >
                  Semua Hari
                </button>
                {PIKET_DAYS.map((day) => (
                  <button
                    key={day}
                    type="button"
                    onClick={() => setDayFilter(day)}
                    className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      dayFilter === day
                        ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-xs'
                        : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
                    }`}
                  >
                    {day} ({dayCounts[day]})
                  </button>
                ))}
              </div>

              <span className="font-mono text-xs text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                {filteredDuties.length} penugasan piket
              </span>
            </div>
          </div>

          {/* Schedule Table */}
          <div className="overflow-x-auto rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18]">
            <table className="w-full min-w-[880px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] text-[11px] font-semibold text-[#6B675F] dark:text-[#A09C92]">
                  <th className="px-4 py-3 whitespace-nowrap">Kode &amp; Hari</th>
                  <th className="px-4 py-3">Guru Piket</th>
                  <th className="px-4 py-3">Peran &amp; Pos Tugas</th>
                  <th className="px-4 py-3">Fokus Jobdesk</th>
                  <th className="px-4 py-3 whitespace-nowrap">Shift &amp; Status</th>
                  {canManage && <th className="px-4 py-3 text-right print:hidden">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27]">
                {filteredDuties.length === 0 ? (
                  <tr>
                    <td
                      colSpan={canManage ? 6 : 5}
                      className="px-4 py-10 text-center text-sm text-[#6B675F] dark:text-[#A09C92]"
                    >
                      Belum ada jadwal piket guru yang sesuai dengan filter.
                    </td>
                  </tr>
                ) : (
                  filteredDuties.map((item) => {
                    const isEditing = editingDutyId === item.id;
                    if (isEditing && canManage) {
                      return (
                        <tr key={item.id} className="bg-[#FAF9F7] dark:bg-[#171714]">
                          <td className="px-4 py-3 align-top space-y-1">
                            <p className="font-mono text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                              {item.kode}
                            </p>
                            <select
                              value={editDutyState.hari}
                              onChange={(e) =>
                                setEditDutyState({
                                  ...editDutyState,
                                  hari: e.target.value as PiketDay,
                                })
                              }
                              className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs"
                            >
                              {PIKET_DAYS.map((day) => (
                                <option key={day} value={day}>
                                  {day}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-4 py-3 align-top space-y-1">
                            <input
                              type="text"
                              value={editDutyState.namaGuru}
                              onChange={(e) =>
                                setEditDutyState({ ...editDutyState, namaGuru: e.target.value })
                              }
                              className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs font-medium"
                            />
                            <input
                              type="text"
                              value={editDutyState.jabatanAtauMapel}
                              onChange={(e) =>
                                setEditDutyState({
                                  ...editDutyState,
                                  jabatanAtauMapel: e.target.value,
                                })
                              }
                              placeholder="Mapel / Jabatan"
                              className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs"
                            />
                          </td>
                          <td className="px-4 py-3 align-top space-y-1">
                            <input
                              type="text"
                              value={editDutyState.peranPiket}
                              onChange={(e) =>
                                setEditDutyState({ ...editDutyState, peranPiket: e.target.value })
                              }
                              placeholder="Peran Piket"
                              className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs"
                            />
                            <input
                              type="text"
                              value={editDutyState.lokasiPos}
                              onChange={(e) =>
                                setEditDutyState({ ...editDutyState, lokasiPos: e.target.value })
                              }
                              placeholder="Lokasi Pos"
                              className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs"
                            />
                          </td>
                          <td className="px-4 py-3 align-top space-y-1">
                            <input
                              type="text"
                              value={editDutyState.fokusJobdesk}
                              onChange={(e) =>
                                setEditDutyState({ ...editDutyState, fokusJobdesk: e.target.value })
                              }
                              placeholder="Fokus Jobdesk"
                              className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs"
                            />
                            <input
                              type="text"
                              value={editDutyState.catatan}
                              onChange={(e) =>
                                setEditDutyState({ ...editDutyState, catatan: e.target.value })
                              }
                              placeholder="Catatan"
                              className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs"
                            />
                          </td>
                          <td className="px-4 py-3 align-top space-y-1">
                            <input
                              type="text"
                              value={editDutyState.shiftWaktu}
                              onChange={(e) =>
                                setEditDutyState({ ...editDutyState, shiftWaktu: e.target.value })
                              }
                              className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 font-mono text-xs"
                            />
                            <select
                              value={editDutyState.status}
                              onChange={(e) =>
                                setEditDutyState({
                                  ...editDutyState,
                                  status: e.target.value as PiketDutyStatus,
                                })
                              }
                              className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs"
                            >
                              {PIKET_STATUSES.map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-4 py-3 align-top text-right whitespace-nowrap print:hidden">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={submittingDuty}
                                onClick={() => void handleSaveEditDuty(item.id)}
                                className="rounded bg-[#1C1B18] dark:bg-[#F3F2EE] p-1.5 text-white dark:text-[#181715]"
                                title="Simpan perubahan"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingDutyId(null)}
                                className="rounded border border-[#D6D3CB] dark:border-[#3A3833] p-1.5 text-[#4A4740] dark:text-[#D5D2CA]"
                                title="Batal"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    }

                    const isTodayRow = todayDay === item.hari;
                    return (
                      <tr
                        key={item.id}
                        className={
                          isTodayRow
                            ? 'bg-teal-50/35 dark:bg-teal-950/20 hover:bg-teal-50/60 dark:hover:bg-teal-950/35'
                            : 'hover:bg-[#FAF9F7] dark:hover:bg-[#22211E]'
                        }
                      >
                        <td className="px-4 py-3 align-top whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                              {item.hari}
                            </span>
                            {isTodayRow && (
                              <span className="rounded bg-teal-100 dark:bg-teal-900/60 px-1.5 py-0.5 text-[10px] font-semibold text-teal-800 dark:text-teal-300">
                                Hari Ini
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 font-mono text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                            {item.kode}
                          </p>
                        </td>
                        <td className="px-4 py-3 align-top min-w-[190px]">
                          <p className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                            {item.namaGuru}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                            {item.jabatanAtauMapel}
                          </p>
                        </td>
                        <td className="px-4 py-3 align-top min-w-[180px]">
                          <p className="font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                            {item.peranPiket}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                            Pos: {item.lokasiPos}
                          </p>
                        </td>
                        <td className="px-4 py-3 align-top min-w-[230px]">
                          <p className="leading-relaxed text-[#4A4740] dark:text-[#D5D2CA]">
                            {item.fokusJobdesk}
                          </p>
                          {item.catatan && (
                            <p className="mt-0.5 text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                              {item.catatan}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 align-top whitespace-nowrap">
                          <p className="font-mono text-[11px] text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
                            {item.shiftWaktu}
                          </p>
                          <p className={`mt-0.5 font-semibold ${getStatusTextClass(item.status)}`}>
                            {item.status}
                          </p>
                        </td>
                        {canManage && (
                          <td className="px-4 py-3 align-top text-right whitespace-nowrap print:hidden">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => startEditDuty(item)}
                                className="rounded p-1.5 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                                title="Sunting jadwal piket"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteDuty(item)}
                                className="rounded p-1.5 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/65"
                                title="Hapus jadwal piket"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: Rekap Per Guru (2 Hari / Pekan) */}
      {activeTab === 'matriks' && (
        <div className="overflow-x-auto rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18]">
          <div className="border-b border-[#E7E5E0] dark:border-[#2C2B27] px-5 py-3.5">
            <h2 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              Distribusi Tugas Piket Per Guru (Maksimal 2 Hari / Pekan)
            </h2>
            <p className="mt-0.5 text-xs text-[#6B675F] dark:text-[#A09C92]">
              Memastikan pemerataan tugas piket harian (5–6 guru setiap hari, 2 hari dalam sepekan per guru).
            </p>
          </div>
          <table className="w-full min-w-[780px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] text-[11px] font-semibold text-[#6B675F] dark:text-[#A09C92]">
                <th className="px-4 py-3">No</th>
                <th className="px-4 py-3">Nama Guru &amp; Bidang</th>
                <th className="px-4 py-3">Hari Piket Ke-1</th>
                <th className="px-4 py-3">Hari Piket Ke-2</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">Total / Pekan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27]">
              {teacherMatrix.map((row, idx) => {
                const first = row.entries[0];
                const second = row.entries[1];
                const count = row.activeDays.length;
                return (
                  <tr key={row.key} className="hover:bg-[#FAF9F7] dark:hover:bg-[#22211E]">
                    <td className="px-4 py-3 font-mono text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                        {row.namaGuru}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                        {row.jabatanAtauMapel}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      {first ? (
                        <div>
                          <p className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                            {first.hari}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                            {first.peranPiket} · {first.lokasiPos}
                          </p>
                        </div>
                      ) : (
                        <span className="text-[#9E998E]">Belum dijadwalkan</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {second ? (
                        <div>
                          <p className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                            {second.hari}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                            {second.peranPiket} · {second.lokasiPos}
                          </p>
                        </div>
                      ) : (
                        <span className="text-[#9E998E]">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <span
                        className={`font-mono font-semibold tabular-nums ${
                          count === 2
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : count === 1
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-[#6B675F] dark:text-[#A09C92]'
                        }`}
                      >
                        {count} / 2 Hari
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 3: Daftar Jobdesk Piket Lengkap */}
      {activeTab === 'jobdesk' && (
        <div className="overflow-x-auto rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18]">
          <div className="border-b border-[#E7E5E0] dark:border-[#2C2B27] px-5 py-3.5">
            <h2 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              Daftar Lengkap Jobdesk Piket Guru
            </h2>
            <p className="mt-0.5 text-xs text-[#6B675F] dark:text-[#A09C92]">
              Rincian standar operasional tugas guru piket harian di {schoolName}.
            </p>
          </div>
          <table className="w-full min-w-[780px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] text-[11px] font-semibold text-[#6B675F] dark:text-[#A09C92]">
                <th className="px-4 py-3 whitespace-nowrap">Urutan &amp; Kode</th>
                <th className="px-4 py-3 whitespace-nowrap">Waktu Tugas</th>
                <th className="px-4 py-3">Nama Tugas &amp; Uraian Jobdesk</th>
                <th className="px-4 py-3">Area Tugas</th>
                <th className="px-4 py-3 whitespace-nowrap">Sifat</th>
                {canManage && <th className="px-4 py-3 text-right print:hidden">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27]">
              {sortedJobdesks.map((job) => {
                const isEditing = editingJobdeskId === job.id;
                if (isEditing && canManage) {
                  return (
                    <tr key={job.id} className="bg-[#FAF9F7] dark:bg-[#171714]">
                      <td className="px-4 py-3 align-top space-y-1">
                        <input
                          type="number"
                          min={1}
                          value={editJobdeskState.urutan}
                          onChange={(e) =>
                            setEditJobdeskState({
                              ...editJobdeskState,
                              urutan: Number(e.target.value) || 1,
                            })
                          }
                          className="w-16 rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 font-mono text-xs"
                        />
                        <input
                          type="text"
                          value={editJobdeskState.kode}
                          onChange={(e) =>
                            setEditJobdeskState({ ...editJobdeskState, kode: e.target.value })
                          }
                          className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 font-mono text-xs"
                        />
                      </td>
                      <td className="px-4 py-3 align-top">
                        <input
                          type="text"
                          value={editJobdeskState.waktuTugas}
                          onChange={(e) =>
                            setEditJobdeskState({ ...editJobdeskState, waktuTugas: e.target.value })
                          }
                          className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 font-mono text-xs"
                        />
                      </td>
                      <td className="px-4 py-3 align-top space-y-1.5">
                        <input
                          type="text"
                          value={editJobdeskState.namaTugas}
                          onChange={(e) =>
                            setEditJobdeskState({ ...editJobdeskState, namaTugas: e.target.value })
                          }
                          className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs font-medium"
                        />
                        <textarea
                          rows={2}
                          value={editJobdeskState.uraianJobdesk}
                          onChange={(e) =>
                            setEditJobdeskState({
                              ...editJobdeskState,
                              uraianJobdesk: e.target.value,
                            })
                          }
                          className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="px-4 py-3 align-top">
                        <input
                          type="text"
                          value={editJobdeskState.areaTugas}
                          onChange={(e) =>
                            setEditJobdeskState({ ...editJobdeskState, areaTugas: e.target.value })
                          }
                          className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="px-4 py-3 align-top">
                        <label className="inline-flex items-center gap-1.5 text-xs">
                          <input
                            type="checkbox"
                            checked={editJobdeskState.isWajib}
                            onChange={(e) =>
                              setEditJobdeskState({
                                ...editJobdeskState,
                                isWajib: e.target.checked,
                              })
                            }
                          />
                          Wajib
                        </label>
                      </td>
                      <td className="px-4 py-3 align-top text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={submittingJobdesk}
                            onClick={() => void handleSaveEditJobdesk(job.id)}
                            className="rounded bg-[#1C1B18] dark:bg-[#F3F2EE] p-1.5 text-white dark:text-[#181715]"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingJobdeskId(null)}
                            className="rounded border border-[#D6D3CB] dark:border-[#3A3833] p-1.5"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                }

                return (
                  <tr key={job.id} className="hover:bg-[#FAF9F7] dark:hover:bg-[#22211E]">
                    <td className="px-4 py-3 align-top whitespace-nowrap">
                      <span className="font-mono font-semibold text-teal-700 dark:text-teal-400">
                        #{job.urutan} · {job.kode}
                      </span>
                    </td>
                    <td className="px-4 py-3 align-top font-mono text-[11px] text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums whitespace-nowrap">
                      {job.waktuTugas}
                    </td>
                    <td className="px-4 py-3 align-top min-w-[280px]">
                      <p className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                        {job.namaTugas}
                      </p>
                      <p className="mt-1 text-[11px] leading-relaxed text-[#4A4740] dark:text-[#D5D2CA]">
                        {job.uraianJobdesk}
                      </p>
                    </td>
                    <td className="px-4 py-3 align-top text-[#4A4740] dark:text-[#D5D2CA]">
                      {job.areaTugas}
                    </td>
                    <td className="px-4 py-3 align-top whitespace-nowrap">
                      <span
                        className={`font-semibold ${
                          job.isWajib
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-[#6B675F] dark:text-[#A09C92]'
                        }`}
                      >
                        {job.isWajib ? 'Wajib Harian' : 'Penunjang'}
                      </span>
                    </td>
                    {canManage && (
                      <td className="px-4 py-3 align-top text-right whitespace-nowrap print:hidden">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => startEditJobdesk(job)}
                            className="rounded p-1.5 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                            title="Sunting jobdesk"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteJobdesk(job)}
                            className="rounded p-1.5 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/65"
                            title="Hapus jobdesk"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmDeleteDuty)}
        title="Hapus Jadwal Piket Guru?"
        description="Penugasan piket guru pada hari tersebut akan dihapus dari tabel Data Piket Guru."
        details={
          confirmDeleteDuty
            ? [
                `${confirmDeleteDuty.hari} · ${confirmDeleteDuty.namaGuru}`,
                confirmDeleteDuty.peranPiket,
              ]
            : undefined
        }
        confirmLabel="Ya, Hapus"
        tone="danger"
        busy={deletingDuty}
        onCancel={() => {
          if (!deletingDuty) setConfirmDeleteDuty(null);
        }}
        onConfirm={async () => {
          if (!confirmDeleteDuty) return;
          setDeletingDuty(true);
          try {
            await onDeleteDuty(confirmDeleteDuty.id);
            setConfirmDeleteDuty(null);
          } catch (err) {
            setDutyError(err instanceof Error ? err.message : 'Gagal menghapus jadwal piket guru.');
          } finally {
            setDeletingDuty(false);
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(confirmDeleteJobdesk)}
        title="Hapus Butir Jobdesk Piket?"
        description="Butir jobdesk ini akan dihapus dari daftar jobdesk piket guru."
        details={
          confirmDeleteJobdesk
            ? [`${confirmDeleteJobdesk.kode} · ${confirmDeleteJobdesk.namaTugas}`]
            : undefined
        }
        confirmLabel="Ya, Hapus Jobdesk"
        tone="danger"
        busy={deletingJobdesk}
        onCancel={() => {
          if (!deletingJobdesk) setConfirmDeleteJobdesk(null);
        }}
        onConfirm={async () => {
          if (!confirmDeleteJobdesk) return;
          setDeletingJobdesk(true);
          try {
            await onDeleteJobdesk(confirmDeleteJobdesk.id);
            setConfirmDeleteJobdesk(null);
          } catch (err) {
            setJobdeskError(err instanceof Error ? err.message : 'Gagal menghapus jobdesk piket.');
          } finally {
            setDeletingJobdesk(false);
          }
        }}
      />

      <PrintConfidentialityFooter
        schoolName={schoolName}
        moduleLabel="Data Piket Guru & Jobdesk Piket"
        periodLabel={`TA ${selectedPeriod.tahunAjaran} (${selectedPeriod.semester})`}
      />
    </div>
  );
}
