import { useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  Download,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AcademicPeriod,
  OpdAdmissionPath,
  OpdApplicantItem,
  OpdDecisionStatus,
  OpdOriginCategory,
} from '../types/portal';
import { formatTanggal, triggerFileDownload } from '../utils/formatters';
import { triggerSafeA4Print } from '../utils/printCoordinator';
import { buildConfidentialCsv, maskPhoneNumber } from '../utils/security';
import { ConfirmDialog } from './ConfirmDialog';
import { PrintConfidentialityFooter } from './SecurityIndicators';

interface DataOpdViewProps {
  schoolName?: string;
  selectedPeriod: AcademicPeriod;
  applicants: OpdApplicantItem[];
  canManage: boolean;
  onAddApplicant: (payload: Omit<OpdApplicantItem, 'id' | 'createdAt'>) => Promise<void>;
  onUpdateApplicant: (id: string, patch: Partial<OpdApplicantItem>) => Promise<void>;
  onDeleteApplicant: (id: string) => Promise<void>;
}

const ORIGIN_FILTERS: ('Semua Asal' | OpdOriginCategory)[] = [
  'Semua Asal',
  'SMP Al-Jannah',
  'SMP Negeri Sekitar',
  'SMP Swasta / IT Sekitar',
];

const ADMISSION_PATHS: OpdAdmissionPath[] = [
  'Internal Al-Jannah',
  'Reguler',
  'Prestasi',
  'Tahfiz',
];

const ORIGIN_CATEGORIES: OpdOriginCategory[] = [
  'SMP Al-Jannah',
  'SMP Negeri Sekitar',
  'SMP Swasta / IT Sekitar',
];

const SMP_SUGGESTIONS = [
  'SMP Islam Alam dan Sains Al-Jannah',
  'SMPN 9 Depok',
  'SMPN 7 Depok',
  'SMPN 14 Depok',
  'SMPN 15 Depok',
  'MTsN Kota Depok',
  'SMPN 147 Jakarta Timur',
  'SMPN 103 Jakarta Timur',
  'SMPN 2 Gunung Putri',
  'SMPIT Nurul Fikri Depok',
  'SMP LabSchool Cibubur',
  'SMP Islam Al-Azhar 19 Cibubur',
  'SMP Islam Al-Azhar Syifa Budi Cibubur',
  'SMP Global Mandiri Cibubur',
  'SMP Strada Nawar Bekasi',
  'SMP Quantum Indonesia Cibubur',
  'SMPIT Ummul Quro Depok',
];

const HASIL_OPD_SUGGESTIONS = [
  'Sangat Direkomendasikan',
  'Direkomendasikan',
  'Direkomendasikan (Tahfiz)',
  'Observasi Lanjutan',
  'Perlu Pendampingan',
  'Belum Memenuhi',
];



function getNextOpdCode(applicants: OpdApplicantItem[]): string {
  let maxNum = 2600;
  for (const item of applicants) {
    const match = item.kode.match(/(\d+)$/);
    if (match) {
      const n = Number(match[1]);
      if (n > maxNum) maxNum = n;
    }
  }
  return `OPD-${maxNum + 1}`;
}

export function DataOpdView({
  schoolName = 'SMA ISLAM ALAM DAN SAINS AL-JANNAH',
  selectedPeriod,
  applicants,
  canManage,
  onAddApplicant,
  onUpdateApplicant,
  onDeleteApplicant,
}: DataOpdViewProps) {
  const [periodScope, setPeriodScope] = useState<'aktif' | 'semua'>('aktif');
  const [decisionFilter, setDecisionFilter] = useState<'Semua' | OpdDecisionStatus>('Semua');
  const [originFilter, setOriginFilter] = useState<'Semua Asal' | OpdOriginCategory>('Semua Asal');
  const [search, setSearch] = useState('');
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [savingHasilId, setSavingHasilId] = useState<string | null>(null);
  const [hasilDrafts, setHasilDrafts] = useState<Record<string, string>>({});
  const [detailId, setDetailId] = useState<string | null>(null);
  const [pendingDeleteApplicant, setPendingDeleteApplicant] =
    useState<OpdApplicantItem | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Form states
  const [kode, setKode] = useState('');
  const [tahunAjaran, setTahunAjaran] = useState(selectedPeriod.tahunAjaran);
  const [namaCalonSiswa, setNamaCalonSiswa] = useState('');
  const [jenisKelamin, setJenisKelamin] = useState<'Laki-laki' | 'Perempuan'>('Laki-laki');
  const [asalSmp, setAsalSmp] = useState('SMP Islam Alam dan Sains Al-Jannah');
  const [kategoriAsal, setKategoriAsal] = useState<OpdOriginCategory>('SMP Al-Jannah');
  const [jalurPendaftaran, setJalurPendaftaran] =
    useState<OpdAdmissionPath>('Internal Al-Jannah');
  const [tanggalOpd, setTanggalOpd] = useState(() => new Date().toISOString().slice(0, 10));
  const [sesiGelombang, setSesiGelombang] = useState('Gelombang 1');
  const [hasilOpd, setHasilOpd] = useState('Sangat Direkomendasikan');
  const [minatJurusan, setMinatJurusan] = useState('MIPA / Sains');
  const [namaOrangTua, setNamaOrangTua] = useState('');
  const [noWaOrangTua, setNoWaOrangTua] = useState('');
  const [statusKeputusan, setStatusKeputusan] = useState<OpdDecisionStatus>('Menunggu');
  const [catatan, setCatatan] = useState('');

  const scopedApplicants = useMemo(() => {
    if (periodScope === 'semua') return applicants;
    return applicants.filter(
      (item) => !item.tahunAjaran || item.tahunAjaran === selectedPeriod.tahunAjaran
    );
  }, [applicants, periodScope, selectedPeriod.tahunAjaran]);

  const summary = useMemo(() => {
    let masuk = 0;
    let cancel = 0;
    let menunggu = 0;
    let alJannah = 0;
    let sekitar = 0;

    for (const item of scopedApplicants) {
      if (item.statusKeputusan === 'Masuk') masuk += 1;
      else if (item.statusKeputusan === 'Cancel') cancel += 1;
      else menunggu += 1;

      if (item.kategoriAsal === 'SMP Al-Jannah') alJannah += 1;
      else sekitar += 1;
    }

    return {
      total: scopedApplicants.length,
      masuk,
      cancel,
      menunggu,
      alJannah,
      sekitar,
    };
  }, [scopedApplicants]);

  const filteredApplicants = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...scopedApplicants]
      .sort((a, b) => a.kode.localeCompare(b.kode, 'id', { numeric: true }))
      .filter((item) => {
        if (decisionFilter !== 'Semua' && item.statusKeputusan !== decisionFilter) return false;
        if (originFilter !== 'Semua Asal' && item.kategoriAsal !== originFilter) return false;
        if (!q) return true;
        return (
          item.kode.toLowerCase().includes(q) ||
          item.namaCalonSiswa.toLowerCase().includes(q) ||
          item.asalSmp.toLowerCase().includes(q) ||
          item.jalurPendaftaran.toLowerCase().includes(q) ||
          item.sesiGelombang.toLowerCase().includes(q) ||
          item.hasilOpd.toLowerCase().includes(q) ||
          item.minatJurusan.toLowerCase().includes(q) ||
          item.namaOrangTua.toLowerCase().includes(q) ||
          (item.catatan || '').toLowerCase().includes(q)
        );
      });
  }, [scopedApplicants, decisionFilter, originFilter, search]);

  const detailApplicant = useMemo(
    () => (detailId ? applicants.find((a) => a.id === detailId) || null : null),
    [detailId, applicants]
  );

  function showNotice(type: 'ok' | 'err', text: string) {
    setFeedback({ type, text });
    window.setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 3200);
  }

  function resetFormForNew() {
    setEditingId(null);
    setKode(getNextOpdCode(applicants));
    setTahunAjaran(selectedPeriod.tahunAjaran);
    setNamaCalonSiswa('');
    setJenisKelamin('Laki-laki');
    setAsalSmp('SMP Islam Alam dan Sains Al-Jannah');
    setKategoriAsal('SMP Al-Jannah');
    setJalurPendaftaran('Internal Al-Jannah');
    setTanggalOpd(new Date().toISOString().slice(0, 10));
    setSesiGelombang('Gelombang 1');
    setHasilOpd('Sangat Direkomendasikan');
    setMinatJurusan('MIPA / Sains');
    setNamaOrangTua('');
    setNoWaOrangTua('');
    setStatusKeputusan('Menunggu');
    setCatatan('');
    setShowForm(true);
  }

  function startEditApplicant(item: OpdApplicantItem) {
    setEditingId(item.id);
    setKode(item.kode);
    setTahunAjaran(item.tahunAjaran);
    setNamaCalonSiswa(item.namaCalonSiswa);
    setJenisKelamin(item.jenisKelamin);
    setAsalSmp(item.asalSmp);
    setKategoriAsal(item.kategoriAsal);
    setJalurPendaftaran(item.jalurPendaftaran);
    setTanggalOpd(item.tanggalOpd);
    setSesiGelombang(item.sesiGelombang);
    setHasilOpd(item.hasilOpd);
    setMinatJurusan(item.minatJurusan);
    setNamaOrangTua(item.namaOrangTua);
    setNoWaOrangTua(item.noWaOrangTua);
    setStatusKeputusan(item.statusKeputusan);
    setCatatan(item.catatan || '');
    setDetailId(null);
    setShowForm(true);
  }

  function handleAsalSmpInput(value: string) {
    setAsalSmp(value);
    const low = value.toLowerCase();
    if (low.includes('al-jannah') || low.includes('aljannah')) {
      setKategoriAsal('SMP Al-Jannah');
    } else if (low.includes('smpn') || low.includes('mtsn') || low.includes('negeri')) {
      setKategoriAsal('SMP Negeri Sekitar');
    } else if (value.trim().length > 0) {
      setKategoriAsal('SMP Swasta / IT Sekitar');
    }
  }

  async function handleChecklistClick(
    item: OpdApplicantItem,
    target: 'Masuk' | 'Cancel'
  ) {
    if (!canManage || updatingId) return;
    const nextStatus: OpdDecisionStatus =
      item.statusKeputusan === target ? 'Menunggu' : target;
    setUpdatingId(item.id);
    try {
      await onUpdateApplicant(item.id, { statusKeputusan: nextStatus });
      showNotice(
        'ok',
        `${item.namaCalonSiswa} ditandai "${nextStatus}".`
      );
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Gagal memperbarui checklist.');
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleCommitHasilOpd(item: OpdApplicantItem) {
    if (!canManage) return;
    const rawDraft = hasilDrafts[item.id];
    if (rawDraft === undefined) return;
    const trimmed = rawDraft.trim();

    if (!trimmed || trimmed === item.hasilOpd) {
      setHasilDrafts((prev) => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
      return;
    }

    setSavingHasilId(item.id);
    try {
      await onUpdateApplicant(item.id, { hasilOpd: trimmed });
      setHasilDrafts((prev) => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
      showNotice('ok', `Hasil OPD ${item.namaCalonSiswa} disimpan.`);
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Gagal menyimpan hasil OPD.');
    } finally {
      setSavingHasilId(null);
    }
  }

  async function handleSetDetailStatus(item: OpdApplicantItem, nextStatus: OpdDecisionStatus) {
    if (!canManage || updatingId) return;
    setUpdatingId(item.id);
    try {
      await onUpdateApplicant(item.id, { statusKeputusan: nextStatus });
      showNotice('ok', `Status ${item.namaCalonSiswa} diperbarui menjadi "${nextStatus}".`);
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Gagal memperbarui status.');
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleSubmitForm(e: FormEvent) {
    e.preventDefault();
    if (!canManage || submitting) return;
    setSubmitting(true);
    try {
      const payload: Omit<OpdApplicantItem, 'id' | 'createdAt'> = {
        kode: kode.trim() || getNextOpdCode(applicants),
        tahunAjaran: tahunAjaran.trim() || selectedPeriod.tahunAjaran,
        namaCalonSiswa: namaCalonSiswa.trim(),
        jenisKelamin,
        asalSmp: asalSmp.trim(),
        kategoriAsal,
        jalurPendaftaran,
        tanggalOpd: tanggalOpd || new Date().toISOString().slice(0, 10),
        sesiGelombang: sesiGelombang.trim() || 'Gelombang 1',
        hasilOpd: hasilOpd.trim() || 'Direkomendasikan',
        minatJurusan: minatJurusan.trim() || 'MIPA / Sains',
        namaOrangTua: namaOrangTua.trim(),
        noWaOrangTua: noWaOrangTua.trim(),
        statusKeputusan,
        catatan: catatan.trim(),
      };
      if (editingId) {
        await onUpdateApplicant(editingId, payload);
        showNotice('ok', `Data pendaftar ${payload.namaCalonSiswa} diperbarui.`);
      } else {
        await onAddApplicant(payload);
        showNotice('ok', `Pendaftar ${payload.namaCalonSiswa} ditambahkan.`);
      }
      setShowForm(false);
      setEditingId(null);
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Gagal menyimpan data OPD.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteConfirmed() {
    if (!canManage || !pendingDeleteApplicant || updatingId) return;
    setUpdatingId(pendingDeleteApplicant.id);
    try {
      await onDeleteApplicant(pendingDeleteApplicant.id);
      if (detailId === pendingDeleteApplicant.id) setDetailId(null);
      showNotice('ok', `Data ${pendingDeleteApplicant.namaCalonSiswa} dihapus.`);
      setPendingDeleteApplicant(null);
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Gagal menghapus data.');
    } finally {
      setUpdatingId(null);
    }
  }

  function handleExportCsv() {
    if (!canManage) return;
    const headers = [
      'Kode',
      'Tahun Ajaran',
      'Nama Calon Siswa',
      'L/P',
      'Asal SMP',
      'Kategori Asal',
      'Jalur Pendaftaran',
      'Gelombang',
      'Tanggal OPD',
      'Hasil OPD',
      'Minat Jurusan',
      'Nama Orang Tua',
      'No WA Orang Tua',
      'Keputusan (Masuk / Cancel)',
      'Catatan',
    ];
    const rows = filteredApplicants.map((row) => [
      row.kode,
      row.tahunAjaran,
      row.namaCalonSiswa,
      row.jenisKelamin === 'Laki-laki' ? 'L' : 'P',
      row.asalSmp,
      row.kategoriAsal,
      row.jalurPendaftaran,
      row.sesiGelombang,
      row.tanggalOpd,
      row.hasilOpd,
      row.minatJurusan,
      row.namaOrangTua,
      row.noWaOrangTua,
      row.statusKeputusan,
      row.catatan || '',
    ]);
    const csv = buildConfidentialCsv(headers, rows, {
      moduleName: 'Data OPD (Observasi Potensi Diri)',
      periodLabel:
        periodScope === 'aktif'
          ? `TA ${selectedPeriod.tahunAjaran}`
          : 'Semua Tahun Ajaran',
    });
    triggerFileDownload(
      csv,
      `data-opd-sma-al-jannah-${selectedPeriod.tahunAjaran.replace('/', '-')}.csv`,
      'text/csv;charset=utf-8;'
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-4 sm:flex-row sm:items-end sm:justify-between print:hidden">
        <div>
          <p className="text-[11px] font-medium tracking-wide text-[#78746C] dark:text-[#A09C92] uppercase">
            Kesiswaan · {schoolName}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#1F1E1B] dark:text-[#F3F2EE]">
            Data OPD (Observasi Potensi Diri)
          </h1>
          <p className="mt-1 text-sm text-[#57544D] dark:text-[#D5D2CA]">
            Daftar calon siswa pendaftar SMA IAS Al-Jannah dari SMP Al-Jannah dan SMP sekitar beserta
            checklist konfirmasi Masuk atau Cancel.
          </p>
        </div>
        {canManage && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-3 py-1.5 text-xs font-medium text-[#3B3934] dark:text-[#D5D2CA] hover:bg-[#F7F6F3] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              Ekspor CSV
            </button>
            <button
              type="button"
              onClick={() => triggerSafeA4Print({ orientation: 'landscape' })}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-3 py-1.5 text-xs font-medium text-[#3B3934] dark:text-[#D5D2CA] hover:bg-[#F7F6F3] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
            >
              <Printer className="h-3.5 w-3.5" />
              Cetak
            </button>
            <button
              type="button"
              onClick={() => {
                if (showForm && !editingId) {
                  setShowForm(false);
                } else {
                  resetFormForNew();
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#1F1E1B] dark:bg-[#F3F2EE] px-3 py-1.5 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#35332E] dark:hover:bg-[#E2DFD7] whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah Pendaftar
            </button>
          </div>
        )}
      </div>

      {/* Print Header */}
      <div className="hidden print:block border-b border-[#1F1E1B] dark:border-[#E8E6DF] pb-3">
        <p className="text-xs font-semibold uppercase tracking-wide">{schoolName}</p>
        <h2 className="text-lg font-bold">
          Daftar Calon Siswa OPD (Observasi Potensi Diri) · TA {selectedPeriod.tahunAjaran}
        </h2>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`flex items-center justify-between rounded-md border px-3.5 py-2 text-xs font-medium print:hidden ${
            feedback.type === 'ok'
              ? 'border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/70 dark:bg-emerald-950/45 text-emerald-800 dark:text-emerald-300'
              : 'border-rose-200 dark:border-rose-800/80 bg-rose-50/70 dark:bg-rose-950/45 text-rose-800 dark:text-rose-300'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-current/70 hover:text-current"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Summary Strip */}
      <div className="grid grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-[#E7E5E0] dark:divide-[#2C2B27] rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] sm:grid-cols-6">
        <div className="px-4 py-2.5">
          <p className="text-[11px] font-medium text-[#78746C] dark:text-[#A09C92]">Total Pendaftar</p>
          <p className="mt-0.5 text-lg font-semibold text-[#1F1E1B] dark:text-[#F3F2EE] tabular-nums">
            {summary.total}
          </p>
        </div>
        <div className="px-4 py-2.5">
          <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">Masuk</p>
          <p className="mt-0.5 text-lg font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
            {summary.masuk}
          </p>
        </div>
        <div className="px-4 py-2.5">
          <p className="text-[11px] font-medium text-rose-700 dark:text-rose-400">Cancel</p>
          <p className="mt-0.5 text-lg font-semibold text-rose-700 dark:text-rose-400 tabular-nums">
            {summary.cancel}
          </p>
        </div>
        <div className="px-4 py-2.5">
          <p className="text-[11px] font-medium text-amber-700 dark:text-amber-400">Menunggu</p>
          <p className="mt-0.5 text-lg font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
            {summary.menunggu}
          </p>
        </div>
        <div className="px-4 py-2.5">
          <p className="text-[11px] font-medium text-[#78746C] dark:text-[#A09C92]">SMP Al-Jannah</p>
          <p className="mt-0.5 text-lg font-semibold text-[#1F1E1B] dark:text-[#F3F2EE] tabular-nums">
            {summary.alJannah}
          </p>
        </div>
        <div className="px-4 py-2.5">
          <p className="text-[11px] font-medium text-[#78746C] dark:text-[#A09C92]">SMP Sekitar</p>
          <p className="mt-0.5 text-lg font-semibold text-[#1F1E1B] dark:text-[#F3F2EE] tabular-nums">
            {summary.sekitar}
          </p>
        </div>
      </div>

      {/* Add/Edit Form */}
      {showForm && canManage && (
        <form
          onSubmit={handleSubmitForm}
          className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4 space-y-4 print:hidden"
        >
          <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-2.5">
            <h2 className="text-sm font-semibold text-[#1F1E1B] dark:text-[#F3F2EE]">
              {editingId ? 'Edit Data Calon Siswa OPD' : 'Tambah Calon Siswa OPD'}
            </h2>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
              }}
              className="rounded-md p-1 text-[#78746C] dark:text-[#A09C92] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2B26] hover:text-[#1F1E1B] dark:hover:text-[#F3F2EE]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-[11px] font-medium text-[#57544D] dark:text-[#D5D2CA] mb-1">
                Kode Pendaftaran
              </label>
              <input
                type="text"
                required
                value={kode}
                onChange={(e) => setKode(e.target.value)}
                placeholder="OPD-2623"
                className="w-full rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FBFBFA] dark:bg-[#171714] px-2.5 py-1.5 text-xs font-mono text-[#1F1E1B] dark:text-[#F3F2EE] focus:border-[#1F1E1B] dark:focus:border-[#E8E6DF] focus:bg-white dark:focus:bg-[#1B1B18] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-[#57544D] dark:text-[#D5D2CA] mb-1">
                Nama Calon Siswa
              </label>
              <input
                type="text"
                required
                value={namaCalonSiswa}
                onChange={(e) => setNamaCalonSiswa(e.target.value)}
                placeholder="Nama lengkap calon siswa"
                className="w-full rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FBFBFA] dark:bg-[#171714] px-2.5 py-1.5 text-xs text-[#1F1E1B] dark:text-[#F3F2EE] focus:border-[#1F1E1B] dark:focus:border-[#E8E6DF] focus:bg-white dark:focus:bg-[#1B1B18] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#57544D] dark:text-[#D5D2CA] mb-1">
                Jenis Kelamin
              </label>
              <select
                value={jenisKelamin}
                onChange={(e) =>
                  setJenisKelamin(e.target.value as 'Laki-laki' | 'Perempuan')
                }
                className="w-full rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FBFBFA] dark:bg-[#171714] px-2.5 py-1.5 text-xs text-[#1F1E1B] dark:text-[#F3F2EE] focus:border-[#1F1E1B] dark:focus:border-[#E8E6DF] focus:bg-white dark:focus:bg-[#1B1B18] focus:outline-none"
              >
                <option value="Laki-laki">Laki-laki</option>
                <option value="Perempuan">Perempuan</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-[#57544D] dark:text-[#D5D2CA] mb-1">
                Asal SMP / MTs
              </label>
              <input
                type="text"
                required
                list="opd-smp-list"
                value={asalSmp}
                onChange={(e) => handleAsalSmpInput(e.target.value)}
                placeholder="Ketik atau pilih asal SMP"
                className="w-full rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FBFBFA] dark:bg-[#171714] px-2.5 py-1.5 text-xs text-[#1F1E1B] dark:text-[#F3F2EE] focus:border-[#1F1E1B] dark:focus:border-[#E8E6DF] focus:bg-white dark:focus:bg-[#1B1B18] focus:outline-none"
              />
              <datalist id="opd-smp-list">
                {SMP_SUGGESTIONS.map((smp) => (
                  <option key={smp} value={smp} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#57544D] dark:text-[#D5D2CA] mb-1">
                Kategori Asal
              </label>
              <select
                value={kategoriAsal}
                onChange={(e) => setKategoriAsal(e.target.value as OpdOriginCategory)}
                className="w-full rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FBFBFA] dark:bg-[#171714] px-2.5 py-1.5 text-xs text-[#1F1E1B] dark:text-[#F3F2EE] focus:border-[#1F1E1B] dark:focus:border-[#E8E6DF] focus:bg-white dark:focus:bg-[#1B1B18] focus:outline-none"
              >
                {ORIGIN_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#57544D] dark:text-[#D5D2CA] mb-1">
                Jalur Pendaftaran
              </label>
              <select
                value={jalurPendaftaran}
                onChange={(e) => setJalurPendaftaran(e.target.value as OpdAdmissionPath)}
                className="w-full rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FBFBFA] dark:bg-[#171714] px-2.5 py-1.5 text-xs text-[#1F1E1B] dark:text-[#F3F2EE] focus:border-[#1F1E1B] dark:focus:border-[#E8E6DF] focus:bg-white dark:focus:bg-[#1B1B18] focus:outline-none"
              >
                {ADMISSION_PATHS.map((path) => (
                  <option key={path} value={path}>
                    {path}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#57544D] dark:text-[#D5D2CA] mb-1">
                Tanggal OPD
              </label>
              <input
                type="date"
                required
                value={tanggalOpd}
                onChange={(e) => setTanggalOpd(e.target.value)}
                className="w-full rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FBFBFA] dark:bg-[#171714] px-2.5 py-1.5 text-xs tabular-nums text-[#1F1E1B] dark:text-[#F3F2EE] focus:border-[#1F1E1B] dark:focus:border-[#E8E6DF] focus:bg-white dark:focus:bg-[#1B1B18] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#57544D] dark:text-[#D5D2CA] mb-1">
                Gelombang
              </label>
              <input
                type="text"
                value={sesiGelombang}
                onChange={(e) => setSesiGelombang(e.target.value)}
                placeholder="Gelombang 1"
                className="w-full rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FBFBFA] dark:bg-[#171714] px-2.5 py-1.5 text-xs text-[#1F1E1B] dark:text-[#F3F2EE] focus:border-[#1F1E1B] dark:focus:border-[#E8E6DF] focus:bg-white dark:focus:bg-[#1B1B18] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#57544D] dark:text-[#D5D2CA] mb-1">
                Hasil / Rekomendasi OPD
              </label>
              <input
                type="text"
                required
                value={hasilOpd}
                onChange={(e) => setHasilOpd(e.target.value)}
                placeholder="Sangat Direkomendasikan"
                className="w-full rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FBFBFA] dark:bg-[#171714] px-2.5 py-1.5 text-xs text-[#1F1E1B] dark:text-[#F3F2EE] focus:border-[#1F1E1B] dark:focus:border-[#E8E6DF] focus:bg-white dark:focus:bg-[#1B1B18] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#57544D] dark:text-[#D5D2CA] mb-1">
                Minat Jurusan
              </label>
              <input
                type="text"
                value={minatJurusan}
                onChange={(e) => setMinatJurusan(e.target.value)}
                placeholder="MIPA / IPS / Bahasa"
                className="w-full rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FBFBFA] dark:bg-[#171714] px-2.5 py-1.5 text-xs text-[#1F1E1B] dark:text-[#F3F2EE] focus:border-[#1F1E1B] dark:focus:border-[#E8E6DF] focus:bg-white dark:focus:bg-[#1B1B18] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#57544D] dark:text-[#D5D2CA] mb-1">
                Nama Orang Tua / Wali
              </label>
              <input
                type="text"
                required
                value={namaOrangTua}
                onChange={(e) => setNamaOrangTua(e.target.value)}
                placeholder="Nama ayah/ibu/wali"
                className="w-full rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FBFBFA] dark:bg-[#171714] px-2.5 py-1.5 text-xs text-[#1F1E1B] dark:text-[#F3F2EE] focus:border-[#1F1E1B] dark:focus:border-[#E8E6DF] focus:bg-white dark:focus:bg-[#1B1B18] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#57544D] dark:text-[#D5D2CA] mb-1">
                No. WhatsApp Orang Tua
              </label>
              <input
                type="text"
                value={noWaOrangTua}
                onChange={(e) => setNoWaOrangTua(e.target.value)}
                placeholder="0812-xxxx-xxxx"
                className="w-full rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FBFBFA] dark:bg-[#171714] px-2.5 py-1.5 text-xs tabular-nums text-[#1F1E1B] dark:text-[#F3F2EE] focus:border-[#1F1E1B] dark:focus:border-[#E8E6DF] focus:bg-white dark:focus:bg-[#1B1B18] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#57544D] dark:text-[#D5D2CA] mb-1">
                Status Checklist
              </label>
              <select
                value={statusKeputusan}
                onChange={(e) => setStatusKeputusan(e.target.value as OpdDecisionStatus)}
                className="w-full rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FBFBFA] dark:bg-[#171714] px-2.5 py-1.5 text-xs text-[#1F1E1B] dark:text-[#F3F2EE] focus:border-[#1F1E1B] dark:focus:border-[#E8E6DF] focus:bg-white dark:focus:bg-[#1B1B18] focus:outline-none"
              >
                <option value="Masuk">Masuk</option>
                <option value="Cancel">Cancel</option>
                <option value="Menunggu">Menunggu</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#57544D] dark:text-[#D5D2CA] mb-1">
                Tahun Ajaran
              </label>
              <input
                type="text"
                value={tahunAjaran}
                onChange={(e) => setTahunAjaran(e.target.value)}
                className="w-full rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FBFBFA] dark:bg-[#171714] px-2.5 py-1.5 text-xs tabular-nums text-[#1F1E1B] dark:text-[#F3F2EE] focus:border-[#1F1E1B] dark:focus:border-[#E8E6DF] focus:bg-white dark:focus:bg-[#1B1B18] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-4">
              <label className="block text-[11px] font-medium text-[#57544D] dark:text-[#D5D2CA] mb-1">
                Catatan Observasi / Alasan Keputusan
              </label>
              <input
                type="text"
                value={catatan}
                onChange={(e) => setCatatan(e.target.value)}
                placeholder="Opsional: catatan hasil wawancara OPD, daftar ulang, atau alasan cancel"
                className="w-full rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FBFBFA] dark:bg-[#171714] px-2.5 py-1.5 text-xs text-[#1F1E1B] dark:text-[#F3F2EE] focus:border-[#1F1E1B] dark:focus:border-[#E8E6DF] focus:bg-white dark:focus:bg-[#1B1B18] focus:outline-none"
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
              className="rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-3 py-1.5 text-xs font-medium text-[#57544D] dark:text-[#D5D2CA] hover:bg-[#F7F6F3] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-md bg-[#1F1E1B] dark:bg-[#F3F2EE] px-3.5 py-1.5 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#35332E] dark:hover:bg-[#E2DFD7] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {submitting ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Simpan Pendaftar'}
            </button>
          </div>
        </form>
      )}

      {/* Simple Filter & Search Bar */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-3 print:hidden">
        <div className="flex items-center gap-1.5">
          <label htmlFor="opd-period-filter" className="text-[11px] font-medium text-[#78746C] dark:text-[#A09C92] whitespace-nowrap">
            TA:
          </label>
          <select
            id="opd-period-filter"
            value={periodScope}
            onChange={(e) => setPeriodScope(e.target.value as 'aktif' | 'semua')}
            className="h-8 rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FBFBFA] dark:bg-[#171714] px-2.5 text-xs font-medium text-[#1F1E1B] dark:text-[#F3F2EE] focus:border-[#1F1E1B] dark:focus:border-[#E8E6DF] focus:bg-white dark:focus:bg-[#1B1B18] focus:outline-none"
          >
            <option value="aktif">TA {selectedPeriod.tahunAjaran}</option>
            <option value="semua">Semua TA</option>
          </select>
        </div>

        <div className="flex items-center gap-1.5">
          <label htmlFor="opd-status-filter" className="text-[11px] font-medium text-[#78746C] dark:text-[#A09C92] whitespace-nowrap">
            Status:
          </label>
          <select
            id="opd-status-filter"
            value={decisionFilter}
            onChange={(e) => setDecisionFilter(e.target.value as 'Semua' | OpdDecisionStatus)}
            className="h-8 rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FBFBFA] dark:bg-[#171714] px-2.5 text-xs font-medium text-[#1F1E1B] dark:text-[#F3F2EE] focus:border-[#1F1E1B] dark:focus:border-[#E8E6DF] focus:bg-white dark:focus:bg-[#1B1B18] focus:outline-none"
          >
            <option value="Semua">Semua ({summary.total})</option>
            <option value="Masuk">Masuk ({summary.masuk})</option>
            <option value="Cancel">Cancel ({summary.cancel})</option>
            <option value="Menunggu">Menunggu ({summary.menunggu})</option>
          </select>
        </div>

        <div className="flex items-center gap-1.5">
          <label htmlFor="opd-origin-filter" className="text-[11px] font-medium text-[#78746C] dark:text-[#A09C92] whitespace-nowrap">
            Asal Sekolah:
          </label>
          <select
            id="opd-origin-filter"
            value={originFilter}
            onChange={(e) => setOriginFilter(e.target.value as 'Semua Asal' | OpdOriginCategory)}
            className="h-8 rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FBFBFA] dark:bg-[#171714] px-2.5 text-xs font-medium text-[#1F1E1B] dark:text-[#F3F2EE] focus:border-[#1F1E1B] dark:focus:border-[#E8E6DF] focus:bg-white dark:focus:bg-[#1B1B18] focus:outline-none"
          >
            {ORIGIN_FILTERS.map((origin) => (
              <option key={origin} value={origin}>
                {origin}
              </option>
            ))}
          </select>
        </div>

        <div className="relative flex-1 min-w-[200px] sm:max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8E8A80] dark:text-[#A09C92]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama, asal SMP, kode..."
            className="h-8 w-full rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FBFBFA] dark:bg-[#171714] pl-8 pr-3 text-xs text-[#1F1E1B] dark:text-[#F3F2EE] placeholder:text-[#9A968C] dark:placeholder:text-[#78746C] focus:border-[#1F1E1B] dark:focus:border-[#E8E6DF] focus:bg-white dark:focus:bg-[#1B1B18] focus:outline-none"
          />
        </div>

        {(decisionFilter !== 'Semua' || originFilter !== 'Semua Asal' || search.trim() !== '') && (
          <button
            type="button"
            onClick={() => {
              setDecisionFilter('Semua');
              setOriginFilter('Semua Asal');
              setSearch('');
            }}
            className="h-8 rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FBFBFA] dark:bg-[#171714] px-2.5 text-[11px] font-medium text-[#57544D] dark:text-[#D5D2CA] hover:bg-[#F0EEE9] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
          >
            Reset Filter
          </button>
        )}

        <span className="ml-auto text-[11px] text-[#78746C] dark:text-[#A09C92] tabular-nums whitespace-nowrap">
          {filteredApplicants.length} dari {scopedApplicants.length} pendaftar
        </span>
      </div>

      {/* Compact Uniform OPD Table */}
      <div className="overflow-hidden rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18]">
        <datalist id="opd-hasil-options">
          {HASIL_OPD_SUGGESTIONS.map((opt) => (
            <option key={opt} value={opt} />
          ))}
        </datalist>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F6] dark:bg-[#171714] text-[11px] font-semibold text-[#57544D] dark:text-[#D5D2CA]">
                <th className="px-3 py-2.5 whitespace-nowrap shrink-0">Nama Calon Siswa</th>
                <th className="px-3 py-2.5 whitespace-nowrap shrink-0">Jenis Kelamin</th>
                <th className="px-3 py-2.5 whitespace-nowrap shrink-0">Asal SMP</th>
                <th className="px-3 py-2.5 whitespace-nowrap shrink-0">Jalur</th>
                <th className="px-3 py-2.5 whitespace-nowrap shrink-0">Tanggal OPD</th>
                <th className="px-3 py-2.5 whitespace-nowrap shrink-0">Hasil OPD</th>
                <th className="px-3 py-2.5 text-right whitespace-nowrap shrink-0">
                  Checklist (Masuk / Cancel)
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EEE9] dark:divide-[#2C2B27]">
              {filteredApplicants.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-10 text-center text-xs text-[#78746C] dark:text-[#A09C92]"
                  >
                    Belum ada data calon siswa OPD yang cocok dengan filter pencarian.
                  </td>
                </tr>
              ) : (
                filteredApplicants.map((row) => {
                  const isMasuk = row.statusKeputusan === 'Masuk';
                  const isCancel = row.statusKeputusan === 'Cancel';
                  const isUpdating = updatingId === row.id;
                  const isSavingHasil = savingHasilId === row.id;
                  const hasilValue =
                    hasilDrafts[row.id] !== undefined ? hasilDrafts[row.id] : row.hasilOpd;

                  return (
                    <tr
                      key={row.id}
                      onClick={() => setDetailId(row.id)}
                      className="h-[40px] cursor-pointer transition-colors hover:bg-[#FAF9F6] dark:hover:bg-[#22211E]"
                    >
                      <td className="px-3 py-1.5 whitespace-nowrap font-medium text-[#1F1E1B] dark:text-[#F3F2EE]">
                        {row.namaCalonSiswa}
                      </td>
                      <td className="px-3 py-1.5 whitespace-nowrap text-[#4A4740] dark:text-[#D5D2CA]">
                        {row.jenisKelamin}
                      </td>
                      <td className="px-3 py-1.5 whitespace-nowrap">
                        <span className="text-[#1F1E1B] dark:text-[#F3F2EE]">{row.asalSmp}</span>{' '}
                        <span className="text-[11px] text-[#8E8A80] dark:text-[#A09C92]">
                          · {row.kategoriAsal === 'SMP Al-Jannah' ? 'Internal' : row.kategoriAsal === 'SMP Negeri Sekitar' ? 'Negeri' : 'Swasta/IT'}
                        </span>
                      </td>
                      <td className="px-3 py-1.5 whitespace-nowrap text-[#4A4740] dark:text-[#D5D2CA]">
                        {row.jalurPendaftaran}
                      </td>
                      <td className="px-3 py-1.5 whitespace-nowrap text-[#4A4740] dark:text-[#D5D2CA] tabular-nums">
                        {formatTanggal(row.tanggalOpd, true)}
                      </td>
                      <td
                        className="px-3 py-1 whitespace-nowrap min-w-[210px]"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {canManage ? (
                          <input
                            type="text"
                            list="opd-hasil-options"
                            value={hasilValue}
                            disabled={isSavingHasil}
                            aria-label={`Hasil OPD ${row.namaCalonSiswa}`}
                            placeholder="Input hasil OPD..."
                            onChange={(e) =>
                              setHasilDrafts((prev) => ({
                                ...prev,
                                [row.id]: e.target.value,
                              }))
                            }
                            onBlur={() => handleCommitHasilOpd(row)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                e.currentTarget.blur();
                              } else if (e.key === 'Escape') {
                                setHasilDrafts((prev) => {
                                  const next = { ...prev };
                                  delete next[row.id];
                                  return next;
                                });
                                e.currentTarget.blur();
                              }
                            }}
                            className="h-7 w-full rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FBFBFA] dark:bg-[#171714] px-2 text-xs text-[#1F1E1B] dark:text-[#F3F2EE] placeholder:text-[#9A968C] dark:placeholder:text-[#78746C] transition-colors focus:border-[#1F1E1B] dark:focus:border-[#E8E6DF] focus:bg-white dark:focus:bg-[#1B1B18] focus:outline-none disabled:opacity-60"
                          />
                        ) : (
                          <span className="text-[#4A4740] dark:text-[#D5D2CA]">{row.hasilOpd}</span>
                        )}
                      </td>
                      <td
                        className="px-3 py-1.5 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {canManage ? (
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              disabled={isUpdating}
                              onClick={() => handleChecklistClick(row, 'Masuk')}
                              aria-pressed={isMasuk}
                              title={
                                isMasuk
                                  ? 'Klik untuk ubah ke Menunggu'
                                  : 'Centang Masuk'
                              }
                              className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 ${
                                isMasuk
                                  ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/45 text-emerald-800 dark:text-emerald-300'
                                  : 'border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] text-[#57544D] dark:text-[#D5D2CA] hover:border-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300'
                              }`}
                            >
                              <span
                                className={`inline-flex h-3.5 w-3.5 items-center justify-center rounded-[3px] border ${
                                  isMasuk
                                    ? 'border-emerald-600 bg-emerald-600 text-white'
                                    : 'border-[#C9C5BC] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18]'
                                }`}
                              >
                                {isMasuk && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                              </span>
                              <span>Masuk</span>
                            </button>

                            <button
                              type="button"
                              disabled={isUpdating}
                              onClick={() => handleChecklistClick(row, 'Cancel')}
                              aria-pressed={isCancel}
                              title={
                                isCancel
                                  ? 'Klik untuk ubah ke Menunggu'
                                  : 'Centang Cancel'
                              }
                              className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 ${
                                isCancel
                                  ? 'border-rose-600 bg-rose-50 dark:bg-rose-950/45 text-rose-800 dark:text-rose-300'
                                  : 'border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] text-[#57544D] dark:text-[#D5D2CA] hover:border-rose-400 hover:text-rose-700 dark:hover:text-rose-300'
                              }`}
                            >
                              <span
                                className={`inline-flex h-3.5 w-3.5 items-center justify-center rounded-[3px] border ${
                                  isCancel
                                    ? 'border-rose-600 bg-rose-600 text-white'
                                    : 'border-[#C9C5BC] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18]'
                                }`}
                              >
                                {isCancel && <X className="h-2.5 w-2.5 stroke-[3]" />}
                              </span>
                              <span>Cancel</span>
                            </button>
                          </div>
                        ) : (
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                              isMasuk
                                ? 'border-emerald-200 dark:border-emerald-800/80 bg-emerald-50 dark:bg-emerald-950/45 text-emerald-700 dark:text-emerald-400'
                                : isCancel
                                  ? 'border-rose-200 dark:border-rose-800/80 bg-rose-50 dark:bg-rose-950/45 text-rose-700 dark:text-rose-400'
                                  : 'border-amber-200 dark:border-amber-800/80 bg-amber-50 dark:bg-amber-950/45 text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            {isMasuk ? (
                              <Check className="h-3 w-3" />
                            ) : isCancel ? (
                              <X className="h-3 w-3" />
                            ) : null}
                            <span>{row.statusKeputusan}</span>
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Detail Modal */}
      {detailApplicant && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 print:hidden"
          onClick={() => setDetailId(null)}
        >
          <div
            className="w-full max-w-xl rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-5 shadow-lg space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
              <div>
                <p className="font-mono text-[11px] font-medium text-[#78746C] dark:text-[#A09C92]">
                  {detailApplicant.kode} · TA {detailApplicant.tahunAjaran}
                </p>
                <h3 className="mt-0.5 text-base font-bold text-[#1F1E1B] dark:text-[#F3F2EE]">
                  {detailApplicant.namaCalonSiswa}
                </h3>
                <p className="text-xs text-[#57544D] dark:text-[#D5D2CA]">
                  {detailApplicant.asalSmp} ({detailApplicant.kategoriAsal})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailId(null)}
                className="rounded-md p-1 text-[#78746C] dark:text-[#A09C92] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2B26] hover:text-[#1F1E1B] dark:hover:text-[#F3F2EE]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
              <div>
                <p className="text-[11px] text-[#78746C] dark:text-[#A09C92]">Jenis Kelamin</p>
                <p className="font-medium text-[#1F1E1B] dark:text-[#F3F2EE]">{detailApplicant.jenisKelamin}</p>
              </div>
              <div>
                <p className="text-[11px] text-[#78746C] dark:text-[#A09C92]">Jalur &amp; Gelombang</p>
                <p className="font-medium text-[#1F1E1B] dark:text-[#F3F2EE]">
                  {detailApplicant.jalurPendaftaran} · {detailApplicant.sesiGelombang}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#78746C] dark:text-[#A09C92]">Tanggal Observasi OPD</p>
                <p className="font-medium text-[#1F1E1B] dark:text-[#F3F2EE] tabular-nums">
                  {formatTanggal(detailApplicant.tanggalOpd)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#78746C] dark:text-[#A09C92]">Minat Jurusan</p>
                <p className="font-medium text-[#1F1E1B] dark:text-[#F3F2EE]">{detailApplicant.minatJurusan}</p>
              </div>
              <div className="col-span-2">
                <p className="text-[11px] text-[#78746C] dark:text-[#A09C92]">Hasil / Rekomendasi OPD</p>
                <p className="font-medium text-[#1F1E1B] dark:text-[#F3F2EE]">{detailApplicant.hasilOpd}</p>
              </div>
              <div>
                <p className="text-[11px] text-[#78746C] dark:text-[#A09C92]">Nama Orang Tua / Wali</p>
                <p className="font-medium text-[#1F1E1B] dark:text-[#F3F2EE]">{detailApplicant.namaOrangTua}</p>
              </div>
              <div>
                <p className="text-[11px] text-[#78746C] dark:text-[#A09C92]">No. WhatsApp</p>
                <p className="font-medium text-[#1F1E1B] dark:text-[#F3F2EE] tabular-nums">
                  {canManage
                    ? detailApplicant.noWaOrangTua || '-'
                    : maskPhoneNumber(detailApplicant.noWaOrangTua)}
                </p>
              </div>
              {detailApplicant.catatan && (
                <div className="col-span-2 rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F6] dark:bg-[#171714] px-3 py-2">
                  <p className="text-[11px] text-[#78746C] dark:text-[#A09C92]">Catatan</p>
                  <p className="mt-0.5 text-xs text-[#1F1E1B] dark:text-[#F3F2EE]">{detailApplicant.catatan}</p>
                </div>
              )}
            </div>

            {canManage && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-3">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-medium text-[#78746C] dark:text-[#A09C92] mr-1">Checklist:</span>
                  {(['Masuk', 'Cancel', 'Menunggu'] as OpdDecisionStatus[]).map((st) => {
                    const active = detailApplicant.statusKeputusan === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        disabled={updatingId === detailApplicant.id}
                        onClick={() => handleSetDetailStatus(detailApplicant, st)}
                        className={`rounded-md border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 ${
                          active
                            ? st === 'Masuk'
                              ? 'border-emerald-600 bg-emerald-600 text-white'
                              : st === 'Cancel'
                                ? 'border-rose-600 bg-rose-600 text-white'
                                : 'border-amber-600 bg-amber-600 text-white'
                            : 'border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F7F6F3] dark:hover:bg-[#2C2B26]'
                        }`}
                      >
                        {st}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => startEditApplicant(detailApplicant)}
                    className="inline-flex items-center gap-1 rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-2.5 py-1 text-xs font-medium text-[#3B3934] dark:text-[#D5D2CA] hover:bg-[#F7F6F3] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingDeleteApplicant(detailApplicant)}
                    className="inline-flex items-center gap-1 rounded-md border border-rose-200 dark:border-rose-800/80 bg-white dark:bg-[#1B1B18] px-2.5 py-1 text-xs font-medium text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/65 whitespace-nowrap shrink-0"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Hapus
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <PrintConfidentialityFooter
        schoolName={schoolName}
        moduleLabel="Data OPD (Observasi Potensi Diri)"
        periodLabel={`TA ${selectedPeriod.tahunAjaran}`}
      />

      <ConfirmDialog
        open={Boolean(pendingDeleteApplicant)}
        tone="danger"
        busy={Boolean(pendingDeleteApplicant && updatingId === pendingDeleteApplicant.id)}
        title="Hapus Data Calon Siswa OPD"
        description={
          pendingDeleteApplicant
            ? `Data pendaftar ${pendingDeleteApplicant.namaCalonSiswa} (${pendingDeleteApplicant.asalSmp}) akan dihapus permanen.`
            : ''
        }
        confirmLabel="Ya, Hapus Data"
        onCancel={() => {
          if (!updatingId) setPendingDeleteApplicant(null);
        }}
        onConfirm={handleDeleteConfirmed}
      />
    </div>
  );
}
