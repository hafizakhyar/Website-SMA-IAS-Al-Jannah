import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  ContactRound,
  Download,
  Eye,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  AcademicPeriod,
  StudentItem,
  StudentTransferItem,
  TransferDirection,
  TransferStatus,
} from '../types/portal';
import { formatTanggal, triggerFileDownload } from '../utils/formatters';
import { triggerSafeA4Print } from '../utils/printCoordinator';
import { buildConfidentialCsv } from '../utils/security';
import { ConfirmDialog } from './ConfirmDialog';
import { PrintConfidentialityFooter } from './SecurityIndicators';

interface DataPindahanViewProps {
  schoolName?: string;
  selectedPeriod: AcademicPeriod;
  transfers: StudentTransferItem[];
  students: StudentItem[];
  canManage: boolean;
  preselectedTransferId?: string | null;
  onClearPreselectedTransfer?: () => void;
  onAddTransfer: (
    payload: Omit<StudentTransferItem, 'id' | 'createdAt'>
  ) => Promise<StudentTransferItem | void>;
  onUpdateTransfer: (
    id: string,
    patch: Partial<StudentTransferItem>
  ) => Promise<void>;
  onDeleteTransfer: (id: string) => Promise<void>;
  onOpenStudentInDataSiswa?: (studentIdOrName: string) => void;
  onOpenStudentProfile?: (studentIdOrName: string) => void;
}

const DEFAULT_CLASSES = [
  '10 X',
  '10 Y',
  '10 Z',
  '11 IPA 1',
  '11 IPA 2',
  '11 IPS',
  '12 IPA 1',
  '12 IPA 2',
  '12 IPS',
];

const TRANSFER_STATUSES: TransferStatus[] = [
  'Terverifikasi',
  'Proses Administrasi',
  'Dibatalkan',
];



function getNextTransferCode(transfers: StudentTransferItem[]): string {
  let maxNum = 2600;
  for (const item of transfers) {
    const match = item.kode.match(/(\d+)$/);
    if (match) {
      const n = Number(match[1]);
      if (n > maxNum) maxNum = n;
    }
  }
  return `PDH-${maxNum + 1}`;
}

export function DataPindahanView({
  schoolName = 'SMA ISLAM ALAM DAN SAINS AL-JANNAH',
  selectedPeriod,
  transfers,
  students,
  canManage,
  preselectedTransferId,
  onClearPreselectedTransfer,
  onAddTransfer,
  onUpdateTransfer,
  onDeleteTransfer,
  onOpenStudentInDataSiswa,
  onOpenStudentProfile,
}: DataPindahanViewProps) {
  const [periodScope, setPeriodScope] = useState<'aktif' | 'semua'>('aktif');
  const [search, setSearch] = useState('');
  const [jenisFilter, setJenisFilter] = useState<'Semua' | TransferDirection>('Semua');
  const [classFilter, setClassFilter] = useState<string>('Semua');
  const [statusFilter, setStatusFilter] = useState<'Semua' | TransferStatus>('Semua');

  const [detailId, setDetailId] = useState<string | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<
    | { kind: 'delete'; item: StudentTransferItem }
    | { kind: 'cancel_status'; item: StudentTransferItem }
    | null
  >(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const rowRefs = useRef<Record<string, HTMLTableRowElement | null>>({});

  // Form states
  const [kode, setKode] = useState('');
  const [tahunAjaran, setTahunAjaran] = useState(selectedPeriod.tahunAjaran);
  const [jenis, setJenis] = useState<TransferDirection>('Masuk');
  const [selectedExistingStudentId, setSelectedExistingStudentId] = useState('');
  const [nis, setNis] = useState('');
  const [nisn, setNisn] = useState('');
  const [namaSiswa, setNamaSiswa] = useState('');
  const [jenisKelamin, setJenisKelamin] = useState<'Laki-laki' | 'Perempuan'>('Laki-laki');
  const [masukKeKelas, setMasukKeKelas] = useState('10 X');
  const [tahunMasuk, setTahunMasuk] = useState(() => String(new Date().getFullYear()));
  const [asalSekolah, setAsalSekolah] = useState('');
  const [tujuanSekolah, setTujuanSekolah] = useState('SMA IAS Al-Jannah');
  const [tanggalPindah, setTanggalPindah] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [nomorSuratMutasi, setNomorSuratMutasi] = useState('');
  const [alasanPindah, setAlasanPindah] = useState(
    'Kepindahan domisili / penugasan orang tua'
  );
  const [status, setStatus] = useState<TransferStatus>('Terverifikasi');
  const [catatan, setCatatan] = useState('');

  // Auto-focus & open detail when navigated from Data Siswa ("Pindahan" link)
  useEffect(() => {
    if (!preselectedTransferId) return;
    const key = preselectedTransferId.trim().toLowerCase();
    const match = transfers.find(
      (t) =>
        t.id === preselectedTransferId ||
        t.studentId === preselectedTransferId ||
        t.kode.toLowerCase() === key ||
        t.namaSiswa.trim().toLowerCase() === key
    );
    if (match) {
      setSearch('');
      setJenisFilter('Semua');
      setClassFilter('Semua');
      setStatusFilter('Semua');
      setHighlightedId(match.id);
      setDetailId(match.id);
      window.setTimeout(() => {
        rowRefs.current[match.id]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 80);
    }
    onClearPreselectedTransfer?.();
  }, [preselectedTransferId, transfers, onClearPreselectedTransfer]);

  const classOptions = useMemo(() => {
    const extras = Array.from(
      new Set(transfers.map((t) => t.masukKeKelas).filter((c) => c && !DEFAULT_CLASSES.includes(c)))
    ).sort((a, b) => a.localeCompare(b, 'id'));
    return ['Semua', ...DEFAULT_CLASSES, ...extras];
  }, [transfers]);

  const scopedTransfers = useMemo(() => {
    if (periodScope === 'semua') return transfers;
    return transfers.filter(
      (item) => !item.tahunAjaran || item.tahunAjaran === selectedPeriod.tahunAjaran
    );
  }, [transfers, periodScope, selectedPeriod.tahunAjaran]);

  const summary = useMemo(() => {
    let masuk = 0;
    let keluar = 0;
    let terverifikasi = 0;
    let proses = 0;
    for (const item of scopedTransfers) {
      if (item.jenis === 'Masuk') masuk += 1;
      else keluar += 1;
      if (item.status === 'Terverifikasi') terverifikasi += 1;
      else if (item.status === 'Proses Administrasi') proses += 1;
    }
    return {
      total: scopedTransfers.length,
      masuk,
      keluar,
      terverifikasi,
      proses,
    };
  }, [scopedTransfers]);

  const filteredTransfers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...scopedTransfers]
      .sort((a, b) => {
        const dateCmp = (b.tanggalPindah || '').localeCompare(a.tanggalPindah || '');
        if (dateCmp !== 0) return dateCmp;
        return a.kode.localeCompare(b.kode, 'id', { numeric: true });
      })
      .filter((item) => {
        if (jenisFilter !== 'Semua' && item.jenis !== jenisFilter) return false;
        if (classFilter !== 'Semua' && item.masukKeKelas !== classFilter) return false;
        if (statusFilter !== 'Semua' && item.status !== statusFilter) return false;
        if (!q) return true;
        return (
          item.namaSiswa.toLowerCase().includes(q) ||
          item.nis.toLowerCase().includes(q) ||
          (item.nisn || '').toLowerCase().includes(q) ||
          item.masukKeKelas.toLowerCase().includes(q) ||
          item.asalSekolah.toLowerCase().includes(q) ||
          item.tujuanSekolah.toLowerCase().includes(q) ||
          (item.nomorSuratMutasi || '').toLowerCase().includes(q) ||
          item.alasanPindah.toLowerCase().includes(q)
        );
      });
  }, [scopedTransfers, search, jenisFilter, classFilter, statusFilter]);

  const detailItem = useMemo(
    () => (detailId ? transfers.find((t) => t.id === detailId) || null : null),
    [detailId, transfers]
  );

  const hasActiveFilters =
    Boolean(search.trim()) ||
    jenisFilter !== 'Semua' ||
    classFilter !== 'Semua' ||
    statusFilter !== 'Semua';

  function resetFilters() {
    setSearch('');
    setJenisFilter('Semua');
    setClassFilter('Semua');
    setStatusFilter('Semua');
  }

  function showNotice(type: 'ok' | 'err', text: string) {
    setFeedback({ type, text });
    window.setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 3600);
  }

  function resolveLinkedStudent(item: StudentTransferItem): StudentItem | undefined {
    if (item.jenis === 'Keluar') return undefined;
    const normName = item.namaSiswa.trim().toLowerCase();
    const normNis = item.nis.trim();
    return students.find(
      (s) =>
        (item.studentId && s.id === item.studentId) ||
        s.pindahanId === item.id ||
        (normNis && s.nis.trim() === normNis) ||
        s.nama.trim().toLowerCase() === normName
    );
  }

  function resetFormForNew(defaultJenis: TransferDirection = 'Masuk') {
    setEditingId(null);
    setKode(getNextTransferCode(transfers));
    setTahunAjaran(selectedPeriod.tahunAjaran);
    setJenis(defaultJenis);
    setSelectedExistingStudentId('');
    setNis('');
    setNisn('');
    setNamaSiswa('');
    setJenisKelamin('Laki-laki');
    setMasukKeKelas('10 X');
    setTahunMasuk(String(new Date().getFullYear()));
    setAsalSekolah(defaultJenis === 'Keluar' ? 'SMA IAS Al-Jannah' : '');
    setTujuanSekolah(defaultJenis === 'Masuk' ? 'SMA IAS Al-Jannah' : '');
    setTanggalPindah(new Date().toISOString().slice(0, 10));
    setNomorSuratMutasi('');
    setAlasanPindah('Kepindahan domisili / penugasan orang tua');
    setStatus('Terverifikasi');
    setCatatan('');
    setDetailId(null);
    setShowForm(true);
  }

  function startEditTransfer(item: StudentTransferItem) {
    setEditingId(item.id);
    setKode(item.kode);
    setTahunAjaran(item.tahunAjaran);
    setJenis(item.jenis);
    setSelectedExistingStudentId(item.studentId || '');
    setNis(item.nis);
    setNisn(item.nisn || '');
    setNamaSiswa(item.namaSiswa);
    setJenisKelamin(item.jenisKelamin);
    setMasukKeKelas(item.masukKeKelas);
    setTahunMasuk(item.tahunMasuk || String(new Date().getFullYear()));
    setAsalSekolah(item.asalSekolah);
    setTujuanSekolah(item.tujuanSekolah);
    setTanggalPindah(item.tanggalPindah);
    setNomorSuratMutasi(item.nomorSuratMutasi || '');
    setAlasanPindah(item.alasanPindah);
    setStatus(item.status);
    setCatatan(item.catatan || '');
    setDetailId(null);
    setShowForm(true);
  }

  function handleJenisChange(nextJenis: TransferDirection) {
    setJenis(nextJenis);
    if (nextJenis === 'Masuk') {
      setSelectedExistingStudentId('');
      if (!asalSekolah || asalSekolah === 'SMA IAS Al-Jannah') setAsalSekolah('');
      setTujuanSekolah('SMA IAS Al-Jannah');
    } else {
      setAsalSekolah('SMA IAS Al-Jannah');
      if (!tujuanSekolah || tujuanSekolah === 'SMA IAS Al-Jannah') setTujuanSekolah('');
    }
  }

  function handlePickExistingStudent(studentId: string) {
    setSelectedExistingStudentId(studentId);
    const chosen = students.find((s) => s.id === studentId);
    if (!chosen) return;
    setNamaSiswa(chosen.nama);
    setNis(chosen.nis);
    setNisn(chosen.nisn || '');
    setJenisKelamin(chosen.jenisKelamin);
    setMasukKeKelas(chosen.kelas);
    setTahunMasuk(chosen.tahunMasuk);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!canManage || submitting) return;
    if (!namaSiswa.trim() || !masukKeKelas.trim()) {
      showNotice('err', 'Nama siswa dan kelas wajib diisi.');
      return;
    }

    setSubmitting(true);
    try {
      const payload: Omit<StudentTransferItem, 'id' | 'createdAt'> = {
        kode: kode.trim() || getNextTransferCode(transfers),
        tahunAjaran: tahunAjaran.trim() || selectedPeriod.tahunAjaran,
        jenis,
        ...(selectedExistingStudentId ? { studentId: selectedExistingStudentId } : {}),
        nis: nis.trim() || `2627${Math.floor(1000 + Math.random() * 8999)}`,
        ...(nisn.trim() ? { nisn: nisn.trim() } : {}),
        namaSiswa: namaSiswa.trim(),
        jenisKelamin,
        asalSekolah:
          asalSekolah.trim() || (jenis === 'Keluar' ? 'SMA IAS Al-Jannah' : '-'),
        tujuanSekolah:
          tujuanSekolah.trim() || (jenis === 'Masuk' ? 'SMA IAS Al-Jannah' : '-'),
        masukKeKelas: masukKeKelas.trim(),
        tahunMasuk: tahunMasuk.trim() || String(new Date().getFullYear()),
        tanggalPindah: tanggalPindah || new Date().toISOString().slice(0, 10),
        nomorSuratMutasi: nomorSuratMutasi.trim(),
        alasanPindah:
          alasanPindah.trim() || 'Kepindahan domisili / penugasan orang tua',
        status,
        catatan: catatan.trim(),
      };

      if (editingId) {
        await onUpdateTransfer(editingId, payload);
        showNotice(
          'ok',
          `Data pindahan ${payload.namaSiswa} diperbarui & tersinkron ke Data Siswa.`
        );
      } else {
        await onAddTransfer(payload);
        showNotice(
          'ok',
          payload.jenis === 'Masuk'
            ? `${payload.namaSiswa} ditambahkan & otomatis masuk ke Data Siswa (keterangan: Pindahan).`
            : `Data pindahan keluar ${payload.namaSiswa} berhasil disimpan di Data Pindahan.`
        );
      }
      setShowForm(false);
      setEditingId(null);
    } catch (err) {
      showNotice(
        'err',
        err instanceof Error ? err.message : 'Gagal menyimpan data pindahan siswa.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleQuickStatusChange(
    item: StudentTransferItem,
    nextStatus: TransferStatus
  ) {
    if (!canManage || updatingId || item.status === nextStatus) return;
    if (nextStatus === 'Dibatalkan') {
      setPendingConfirm({ kind: 'cancel_status', item });
      return;
    }
    setUpdatingId(item.id);
    try {
      await onUpdateTransfer(item.id, { status: nextStatus });
      showNotice(
        'ok',
        `Status pindahan ${item.namaSiswa} diperbarui menjadi ${nextStatus}.`
      );
    } catch (err) {
      showNotice(
        'err',
        err instanceof Error ? err.message : 'Gagal memperbarui status pindahan.'
      );
    } finally {
      setUpdatingId(null);
    }
  }

  async function executePendingConfirm() {
    if (!canManage || !pendingConfirm) return;
    setConfirmBusy(true);
    try {
      if (pendingConfirm.kind === 'delete') {
        await onDeleteTransfer(pendingConfirm.item.id);
        if (detailId === pendingConfirm.item.id) setDetailId(null);
        showNotice('ok', `Catatan pindahan ${pendingConfirm.item.namaSiswa} berhasil dihapus.`);
      } else {
        await onUpdateTransfer(pendingConfirm.item.id, { status: 'Dibatalkan' });
        showNotice(
          'ok',
          `Status pindahan ${pendingConfirm.item.namaSiswa} diperbarui menjadi Dibatalkan.`
        );
      }
      setPendingConfirm(null);
    } catch (err) {
      showNotice(
        'err',
        err instanceof Error ? err.message : 'Gagal memproses perubahan data pindahan.'
      );
    } finally {
      setConfirmBusy(false);
    }
  }

  function handleExportCsv() {
    if (!canManage) return;
    const headers = [
      'Kode',
      'Tahun Ajaran',
      'Nama Siswa',
      'NIS',
      'NISN',
      'Jenis Kelamin',
      'Jenis Pindahan',
      'Masuk ke Kelas',
      'Sekolah Asal',
      'Sekolah Tujuan',
      'Tanggal Pindah',
      'Nomor Surat Mutasi',
      'Alasan Pindah',
      'Status',
      'Catatan',
    ];
    const rows = filteredTransfers.map((item) => [
      item.kode,
      item.tahunAjaran || selectedPeriod.tahunAjaran,
      item.namaSiswa,
      item.nis,
      item.nisn || '',
      item.jenisKelamin,
      item.jenis,
      item.masukKeKelas,
      item.asalSekolah,
      item.tujuanSekolah,
      item.tanggalPindah,
      item.nomorSuratMutasi || '',
      item.alasanPindah,
      item.status,
      item.catatan || '',
    ]);
    const csv = buildConfidentialCsv(headers, rows, {
      moduleName: 'Data Pindahan Siswa',
      periodLabel:
        periodScope === 'aktif'
          ? `TA ${selectedPeriod.tahunAjaran}`
          : 'Semua Tahun Ajaran',
    });
    triggerFileDownload(
      csv,
      `data-pindahan-siswa-${selectedPeriod.tahunAjaran.replace('/', '-')}.csv`,
      'text/csv;charset=utf-8;'
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5 pb-16 print:max-w-none print:space-y-4 print:pb-0">
      {/* Print Header */}
      <div className="hidden border-b-2 border-[#1C1B18] pb-3 print:block">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#4A4740]">
          {schoolName}
        </p>
        <div className="mt-1 flex items-end justify-between gap-4">
          <h1 className="font-serif text-xl font-bold text-[#1C1B18]">
            DATA SISWA PINDAHAN (MASUK &amp; KELUAR)
          </h1>
          <p className="font-mono text-xs text-[#4A4740] tabular-nums">
            TA {selectedPeriod.tahunAjaran} · {filteredTransfers.length} siswa ditampilkan
          </p>
        </div>
      </div>

      {/* Screen Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-5 sm:flex-row sm:items-end print:hidden">
        <div>
          <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92] tabular-nums">
            Kesiswaan · {schoolName}
          </p>
          <h1 className="mt-1 font-serif text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] sm:text-3xl">
            Data Pindahan Siswa
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[#4A4740] dark:text-[#D5D2CA]">
            Rekapitulasi mutasi siswa masuk dan keluar sekolah yang terintegrasi otomatis
            dengan Data Siswa beserta penanda keterangan Pindahan.
          </p>
        </div>

        {canManage && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => triggerSafeA4Print({ orientation: 'landscape' })}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3.5 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
            >
              <Printer className="h-3.5 w-3.5" />
              Cetak
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3.5 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              Unduh CSV
            </button>

            <button
              type="button"
              onClick={() =>
                showForm ? setShowForm(false) : resetFormForNew('Masuk')
              }
              className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-3.5 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah Data Pindahan
            </button>
          </div>
        )}
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-xs font-medium print:hidden ${
            feedback.type === 'ok'
              ? 'border-emerald-200 dark:border-emerald-800/80 bg-emerald-50 dark:bg-emerald-950/45 text-emerald-800 dark:text-emerald-300'
              : 'border-rose-200 dark:border-rose-800/80 bg-rose-50 dark:bg-rose-950/45 text-rose-800 dark:text-rose-300'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="rounded p-0.5 hover:bg-black/5 dark:hover:bg-white/10"
            aria-label="Tutup pesan"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 print:grid-cols-5">
        <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-4 py-3">
          <p className="text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">
            Total Data Pindahan
          </p>
          <p className="mt-1 font-serif text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
            {summary.total}
          </p>
        </div>
        <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-4 py-3">
          <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
            Pindahan Masuk
          </p>
          <p className="mt-1 font-serif text-2xl font-bold text-emerald-800 dark:text-emerald-300 tabular-nums">
            {summary.masuk}
          </p>
        </div>
        <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-4 py-3">
          <p className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
            Pindahan Keluar
          </p>
          <p className="mt-1 font-serif text-2xl font-bold text-amber-800 dark:text-amber-300 tabular-nums">
            {summary.keluar}
          </p>
        </div>
        <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-4 py-3">
          <p className="text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">
            Terverifikasi
          </p>
          <p className="mt-1 font-serif text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
            {summary.terverifikasi}
          </p>
        </div>
        <div className="col-span-2 rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-4 py-3 sm:col-span-1">
          <p className="text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">
            Proses Administrasi
          </p>
          <p className="mt-1 font-serif text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
            {summary.proses}
          </p>
        </div>
      </div>

      {/* Add / Edit Form */}
      {canManage && showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] p-5 space-y-4 print:hidden"
        >
          <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
            <div>
              <h2 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                {editingId ? 'Sunting Data Pindahan Siswa' : 'Tambah Data Pindahan Siswa'}
              </h2>
              <p className="mt-0.5 text-xs text-[#6B675F] dark:text-[#A09C92]">
                {jenis === 'Masuk'
                  ? 'Siswa pindahan masuk otomatis ditambahkan ke Data Siswa (Status Aktif · Keterangan: Pindahan).'
                  : 'Siswa pindahan keluar cukup dicatat di Data Pindahan dan tidak ditampilkan di daftar Data Siswa.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
              }}
              className="rounded p-1 text-[#6B675F] dark:text-[#A09C92] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
              aria-label="Tutup form"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Jenis Pindahan
              </label>
              <select
                value={jenis}
                onChange={(e) => handleJenisChange(e.target.value as TransferDirection)}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                <option value="Masuk">Masuk (Dari Sekolah Lain)</option>
                <option value="Keluar">Keluar (Mutasi ke Sekolah Lain)</option>
              </select>
            </div>

            {jenis === 'Keluar' && !editingId && (
              <div className="lg:col-span-2">
                <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                  Ambil dari Data Siswa Aktif (Opsional)
                </label>
                <select
                  value={selectedExistingStudentId}
                  onChange={(e) => handlePickExistingStudent(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  <option value="">— Pilih siswa atau ketik manual —</option>
                  {students
                    .filter((s) => s.status === 'Aktif')
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.nama} ({s.kelas} · NIS {s.nis})
                      </option>
                    ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                {jenis === 'Masuk' ? 'Masuk ke Kelas' : 'Kelas Asal di Al-Jannah'}
              </label>
              <select
                value={masukKeKelas}
                onChange={(e) => setMasukKeKelas(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                {DEFAULT_CLASSES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Status Administrasi
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as TransferStatus)}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                {TRANSFER_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Nama Lengkap Siswa
              </label>
              <input
                type="text"
                required
                value={namaSiswa}
                onChange={(e) => setNamaSiswa(e.target.value)}
                placeholder="Contoh: Rayhan Malik Abdillah"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                NIS
              </label>
              <input
                type="text"
                value={nis}
                onChange={(e) => setNis(e.target.value)}
                placeholder="Otomatis jika kosong"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 font-mono text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Jenis Kelamin
              </label>
              <select
                value={jenisKelamin}
                onChange={(e) =>
                  setJenisKelamin(e.target.value as 'Laki-laki' | 'Perempuan')
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                <option value="Laki-laki">Laki-laki</option>
                <option value="Perempuan">Perempuan</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Sekolah Asal
              </label>
              <input
                type="text"
                required={jenis === 'Masuk'}
                value={asalSekolah}
                onChange={(e) => setAsalSekolah(e.target.value)}
                placeholder={
                  jenis === 'Masuk' ? 'Nama SMA/MA asal' : 'SMA IAS Al-Jannah'
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Sekolah Tujuan
              </label>
              <input
                type="text"
                required={jenis === 'Keluar'}
                value={tujuanSekolah}
                onChange={(e) => setTujuanSekolah(e.target.value)}
                placeholder={
                  jenis === 'Keluar' ? 'Nama SMA/MA tujuan' : 'SMA IAS Al-Jannah'
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Tanggal Pindah
              </label>
              <input
                type="date"
                value={tanggalPindah}
                onChange={(e) => setTanggalPindah(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 font-mono text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Nomor Surat Mutasi
              </label>
              <input
                type="text"
                value={nomorSuratMutasi}
                onChange={(e) => setNomorSuratMutasi(e.target.value)}
                placeholder="Contoh: 421.3/118/SKM/2026"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 font-mono text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Alasan Pindah
              </label>
              <input
                type="text"
                value={alasanPindah}
                onChange={(e) => setAlasanPindah(e.target.value)}
                placeholder="Alasan kepindahan"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Catatan Berkas / Dapodik
              </label>
              <input
                type="text"
                value={catatan}
                onChange={(e) => setCatatan(e.target.value)}
                placeholder="Kelengkapan rapor, surat mutasi, atau status tarik Dapodik"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-3">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
              }}
              className="rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] px-3.5 py-2 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] disabled:opacity-50"
            >
              {submitting
                ? 'Menyimpan...'
                : editingId
                  ? 'Simpan Perubahan'
                  : 'Simpan & Sinkronkan'}
            </button>
          </div>
        </form>
      )}

      {/* Simple Filter Bar */}
      <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4 print:hidden">
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-12">
          <div className="relative lg:col-span-4">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B675F] dark:text-[#A09C92]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama siswa, NIS, kelas, atau sekolah asal/tujuan..."
              className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] py-2 pl-9 pr-3 text-sm text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:bg-white dark:focus:bg-[#1B1B18] focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter Tahun Ajaran Pindahan"
            value={periodScope}
            onChange={(e) => setPeriodScope(e.target.value as 'aktif' | 'semua')}
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] lg:col-span-2"
          >
            <option value="aktif">TA {selectedPeriod.tahunAjaran}</option>
            <option value="semua">Semua Tahun Ajaran</option>
          </select>

          <select
            aria-label="Filter Jenis Pindahan"
            value={jenisFilter}
            onChange={(e) =>
              setJenisFilter(e.target.value as 'Semua' | TransferDirection)
            }
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] lg:col-span-2"
          >
            <option value="Semua">Jenis: Semua</option>
            <option value="Masuk">Masuk</option>
            <option value="Keluar">Keluar</option>
          </select>

          <select
            aria-label="Filter Masuk ke Kelas"
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] lg:col-span-2"
          >
            {classOptions.map((cls) => (
              <option key={cls} value={cls}>
                {cls === 'Semua' ? 'Kelas: Semua' : `Kelas ${cls}`}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Status Pindahan"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'Semua' | TransferStatus)
            }
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] lg:col-span-1"
          >
            <option value="Semua">Status</option>
            {TRANSFER_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <div className="flex items-center justify-end lg:col-span-1">
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={resetFilters}
                className="w-full rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] px-2.5 py-2 text-xs font-medium text-[#6B675F] dark:text-[#A09C92] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE] whitespace-nowrap"
              >
                Reset
              </button>
            ) : (
              <span className="text-[11px] font-mono text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                {filteredTransfers.length}/{scopedTransfers.length}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Main Transfer Table */}
      <div className="overflow-x-auto rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] print:overflow-visible print:rounded-none print:border-[#D6D3CB]">
        <table className="w-full min-w-[1120px] border-collapse text-left text-xs print:min-w-0">
          <thead>
            <tr className="h-10 border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] text-[11px] font-semibold text-[#4A4740] dark:text-[#D5D2CA]">
              <th className="px-3.5 py-2 whitespace-nowrap">NIS</th>
              <th className="px-3.5 py-2 whitespace-nowrap">Nama Siswa</th>
              <th className="px-3 py-2 whitespace-nowrap">Jenis Kelamin</th>
              <th className="px-3 py-2 whitespace-nowrap">Jenis</th>
              <th className="px-3 py-2 whitespace-nowrap">Masuk ke Kelas</th>
              <th className="px-3.5 py-2 whitespace-nowrap">Sekolah Asal / Tujuan</th>
              <th className="px-3 py-2 whitespace-nowrap">Tanggal Pindah</th>
              <th className="px-3 py-2 whitespace-nowrap">Status</th>
              <th className="px-3.5 py-2 text-right whitespace-nowrap print:hidden">
                Aksi
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27]">
            {filteredTransfers.length === 0 ? (
              <tr>
                <td
                  colSpan={9}
                  className="px-4 py-12 text-center text-sm text-[#6B675F] dark:text-[#A09C92]"
                >
                  Tidak ada data siswa pindahan yang sesuai dengan filter saat ini.
                </td>
              </tr>
            ) : (
              filteredTransfers.map((item) => {
                const linkedStudent = resolveLinkedStudent(item);
                const isHighlighted = highlightedId === item.id;
                const partnerSchool =
                  item.jenis === 'Masuk' ? item.asalSekolah : item.tujuanSekolah;

                return (
                  <tr
                    key={item.id}
                    ref={(el) => {
                      rowRefs.current[item.id] = el;
                    }}
                    className={`h-[44px] transition-colors break-inside-avoid ${
                      isHighlighted
                        ? 'bg-teal-50/70 dark:bg-teal-950/35'
                        : 'hover:bg-[#FAF9F7] dark:hover:bg-[#22211E]'
                    }`}
                  >
                    <td className="px-3.5 py-2 font-mono text-[11px] text-[#6B675F] dark:text-[#A09C92] whitespace-nowrap tabular-nums">
                      {item.nis}
                    </td>

                    <td className="max-w-[210px] px-3.5 py-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setDetailId(item.id)}
                        title={item.namaSiswa}
                        className="block max-w-full truncate text-left font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:underline"
                      >
                        {item.namaSiswa}
                      </button>
                    </td>

                    <td className="px-3 py-2 text-[#4A4740] dark:text-[#D5D2CA] whitespace-nowrap">
                      {item.jenisKelamin}
                    </td>

                    <td className="px-3 py-2 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
                          item.jenis === 'Masuk'
                            ? 'border-emerald-200 dark:border-emerald-800/80 bg-emerald-50 dark:bg-emerald-950/45 text-emerald-800 dark:text-emerald-300'
                            : 'border-amber-200 dark:border-amber-800/80 bg-amber-50 dark:bg-amber-950/45 text-amber-800 dark:text-amber-300'
                        }`}
                      >
                        {item.jenis === 'Masuk' ? (
                          <ArrowDownLeft className="h-3 w-3 shrink-0" />
                        ) : (
                          <ArrowUpRight className="h-3 w-3 shrink-0" />
                        )}
                        {item.jenis}
                      </span>
                    </td>

                    <td className="px-3 py-2 font-mono text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE] whitespace-nowrap">
                      {item.masukKeKelas}
                    </td>

                    <td
                      className="max-w-[260px] truncate px-3.5 py-2 text-[#4A4740] dark:text-[#D5D2CA] whitespace-nowrap"
                      title={`${item.jenis === 'Masuk' ? 'Dari' : 'Ke'}: ${partnerSchool}`}
                    >
                      <span className="mr-1 text-[10px] font-medium text-[#6B675F] dark:text-[#A09C92]">
                        {item.jenis === 'Masuk' ? 'Dari:' : 'Ke:'}
                      </span>
                      {partnerSchool}
                    </td>

                    <td className="px-3 py-2 font-mono text-[11px] text-[#4A4740] dark:text-[#D5D2CA] whitespace-nowrap tabular-nums">
                      {formatTanggal(item.tanggalPindah)}
                    </td>

                    <td className="px-3 py-2 whitespace-nowrap">
                      {canManage ? (
                        <select
                          aria-label={`Status ${item.namaSiswa}`}
                          value={item.status}
                          disabled={updatingId === item.id}
                          onChange={(e) =>
                            handleQuickStatusChange(
                              item,
                              e.target.value as TransferStatus
                            )
                          }
                          className={`rounded border px-2 py-1 text-[11px] font-semibold focus:outline-none ${
                            item.status === 'Terverifikasi'
                              ? 'border-emerald-200 dark:border-emerald-800/80 bg-emerald-50 dark:bg-emerald-950/45 text-emerald-800 dark:text-emerald-300'
                              : item.status === 'Proses Administrasi'
                                ? 'border-amber-200 dark:border-amber-800/80 bg-amber-50 dark:bg-amber-950/45 text-amber-800 dark:text-amber-300'
                                : 'border-rose-200 dark:border-rose-800/80 bg-rose-50 dark:bg-rose-950/45 text-rose-800 dark:text-rose-300'
                          }`}
                        >
                          {TRANSFER_STATUSES.map((st) => (
                            <option
                              key={st}
                              value={st}
                              className="bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE]"
                            >
                              {st}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span
                          className={`inline-block rounded border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
                            item.status === 'Terverifikasi'
                              ? 'border-emerald-200 dark:border-emerald-800/80 bg-emerald-50 dark:bg-emerald-950/45 text-emerald-800 dark:text-emerald-300'
                              : item.status === 'Proses Administrasi'
                                ? 'border-amber-200 dark:border-amber-800/80 bg-amber-50 dark:bg-amber-950/45 text-amber-800 dark:text-amber-300'
                                : 'border-rose-200 dark:border-rose-800/80 bg-rose-50 dark:bg-rose-950/45 text-rose-800 dark:text-rose-300'
                          }`}
                        >
                          {item.status}
                        </span>
                      )}
                    </td>

                    <td className="px-3.5 py-2 text-right whitespace-nowrap print:hidden">
                      <div className="inline-flex items-center justify-end gap-1">
                        {linkedStudent && onOpenStudentInDataSiswa && (
                          <button
                            type="button"
                            onClick={() => onOpenStudentInDataSiswa(linkedStudent.id)}
                            className="inline-flex items-center gap-1 rounded border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-2 py-1 text-[11px] font-medium text-teal-800 dark:text-teal-300 hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
                            title="Lihat siswa ini di menu Data Siswa"
                          >
                            <UserCheck className="h-3 w-3" />
                            Data Siswa
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setDetailId(item.id)}
                          className="rounded p-1.5 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                          title="Detail mutasi pindahan"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        {canManage && (
                          <>
                            <button
                              type="button"
                              onClick={() => startEditTransfer(item)}
                              className="rounded p-1.5 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                              title="Sunting data pindahan"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingConfirm({ kind: 'delete', item })}
                              className="rounded p-1.5 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/65"
                              title="Hapus data pindahan"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Detail Modal */}
      {detailItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print:hidden"
          onClick={() => setDetailId(null)}
        >
          <div
            className="w-full max-w-lg overflow-hidden rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] px-5 py-3.5">
              <div>
                <p className="font-mono text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                  {detailItem.kode} · TA {detailItem.tahunAjaran}
                </p>
                <h3 className="mt-0.5 font-serif text-lg font-bold text-[#1C1B18] dark:text-[#F3F2EE]">
                  {detailItem.namaSiswa}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDetailId(null)}
                className="rounded p-1 text-[#6B675F] dark:text-[#A09C92] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                aria-label="Tutup detail"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 p-5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-semibold ${
                    detailItem.jenis === 'Masuk'
                      ? 'border-emerald-200 dark:border-emerald-800/80 bg-emerald-50 dark:bg-emerald-950/45 text-emerald-800 dark:text-emerald-300'
                      : 'border-amber-200 dark:border-amber-800/80 bg-amber-50 dark:bg-amber-950/45 text-amber-800 dark:text-amber-300'
                  }`}
                >
                  Pindahan {detailItem.jenis}
                </span>
                <span className="rounded border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] px-2 py-0.5 font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                  Status: {detailItem.status}
                </span>
                {resolveLinkedStudent(detailItem) && (
                  <span className="inline-flex items-center gap-1 rounded border border-teal-200 dark:border-teal-800/80 bg-teal-50 dark:bg-teal-950/45 px-2 py-0.5 font-medium text-teal-800 dark:text-teal-300">
                    <Check className="h-3 w-3" />
                    Tersinkron di Data Siswa (Pindahan)
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] p-3.5">
                <div>
                  <p className="text-[11px] text-[#6B675F] dark:text-[#A09C92]">NIS / NISN</p>
                  <p className="mt-0.5 font-mono font-semibold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
                    {detailItem.nis}
                    {detailItem.nisn ? ` / ${detailItem.nisn}` : ''}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[#6B675F] dark:text-[#A09C92]">Jenis Kelamin</p>
                  <p className="mt-0.5 font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    {detailItem.jenisKelamin}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                    {detailItem.jenis === 'Masuk' ? 'Masuk ke Kelas' : 'Kelas Asal'}
                  </p>
                  <p className="mt-0.5 font-mono font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    {detailItem.masukKeKelas}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[#6B675F] dark:text-[#A09C92]">Tanggal Pindah</p>
                  <p className="mt-0.5 font-mono font-semibold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
                    {formatTanggal(detailItem.tanggalPindah)}
                  </p>
                </div>
                <div className="col-span-2">
                  <p className="text-[11px] text-[#6B675F] dark:text-[#A09C92]">Sekolah Asal</p>
                  <p className="mt-0.5 font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                    {detailItem.asalSekolah}
                  </p>
                </div>
                <div className="col-span-2">
                  <p className="text-[11px] text-[#6B675F] dark:text-[#A09C92]">Sekolah Tujuan</p>
                  <p className="mt-0.5 font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                    {detailItem.tujuanSekolah}
                  </p>
                </div>
                {detailItem.nomorSuratMutasi && (
                  <div className="col-span-2">
                    <p className="text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                      Nomor Surat Mutasi
                    </p>
                    <p className="mt-0.5 font-mono text-[#1C1B18] dark:text-[#F3F2EE]">
                      {detailItem.nomorSuratMutasi}
                    </p>
                  </div>
                )}
                <div className="col-span-2">
                  <p className="text-[11px] text-[#6B675F] dark:text-[#A09C92]">Alasan Pindah</p>
                  <p className="mt-0.5 text-[#1C1B18] dark:text-[#F3F2EE]">
                    {detailItem.alasanPindah}
                  </p>
                </div>
                {detailItem.catatan && (
                  <div className="col-span-2">
                    <p className="text-[11px] text-[#6B675F] dark:text-[#A09C92]">Catatan</p>
                    <p className="mt-0.5 text-[#4A4740] dark:text-[#D5D2CA]">
                      {detailItem.catatan}
                    </p>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <div className="flex flex-wrap items-center gap-2">
                  {resolveLinkedStudent(detailItem) && onOpenStudentInDataSiswa && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = resolveLinkedStudent(detailItem)!;
                        setDetailId(null);
                        onOpenStudentInDataSiswa(target.id);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-1.5 text-xs font-medium text-teal-800 dark:text-teal-300 hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      Buka di Data Siswa
                    </button>
                  )}
                  {resolveLinkedStudent(detailItem) && onOpenStudentProfile && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = resolveLinkedStudent(detailItem)!;
                        setDetailId(null);
                        onOpenStudentProfile(target.id);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-1.5 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                    >
                      <ContactRound className="h-3.5 w-3.5" />
                      Profil Siswa
                    </button>
                  )}
                </div>

                {canManage && (
                  <button
                    type="button"
                    onClick={() => startEditTransfer(detailItem)}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-3 py-1.5 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7]"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Sunting Data
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
      <PrintConfidentialityFooter
        schoolName={schoolName}
        moduleLabel="Data Pindahan Siswa"
        periodLabel={`TA ${selectedPeriod.tahunAjaran}`}
      />

      <ConfirmDialog
        open={Boolean(pendingConfirm)}
        tone={pendingConfirm?.kind === 'delete' ? 'danger' : 'warning'}
        busy={confirmBusy}
        title={
          pendingConfirm?.kind === 'delete'
            ? 'Hapus Catatan Data Pindahan'
            : 'Konfirmasi Pembatalan Status Pindahan'
        }
        description={
          pendingConfirm?.kind === 'delete'
            ? `Catatan mutasi milik ${pendingConfirm.item.namaSiswa} (${pendingConfirm.item.jenis}) akan dihapus permanen.`
            : pendingConfirm?.kind === 'cancel_status'
              ? `Ubah status pindahan ${pendingConfirm.item.namaSiswa} menjadi Dibatalkan?`
              : ''
        }
        confirmLabel={
          pendingConfirm?.kind === 'delete' ? 'Ya, Hapus Data' : 'Ya, Batalkan Status'
        }
        onCancel={() => {
          if (!confirmBusy) setPendingConfirm(null);
        }}
        onConfirm={executePendingConfirm}
      />
    </div>
  );
}
