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
import { formatTanggal } from '../utils/formatters';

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

function escapeCsvCell(value: string): string {
  const clean = String(value ?? '').replace(/\r?\n/g, ' ');
  if (clean.includes('"') || clean.includes(',') || clean.includes(';')) {
    return `"${clean.replace(/"/g, '""')}"`;
  }
  return clean;
}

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
  const [decisionFilter, setDecisionFilter] = useState<'Semua' | OpdDecisionStatus>('Semua');
  const [originFilter, setOriginFilter] = useState<'Semua Asal' | OpdOriginCategory>('Semua Asal');
  const [search, setSearch] = useState('');
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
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

  const summary = useMemo(() => {
    let masuk = 0;
    let cancel = 0;
    let menunggu = 0;
    let alJannah = 0;
    let sekitar = 0;

    for (const item of applicants) {
      if (item.statusKeputusan === 'Masuk') masuk += 1;
      else if (item.statusKeputusan === 'Cancel') cancel += 1;
      else menunggu += 1;

      if (item.kategoriAsal === 'SMP Al-Jannah') alJannah += 1;
      else sekitar += 1;
    }

    return {
      total: applicants.length,
      masuk,
      cancel,
      menunggu,
      alJannah,
      sekitar,
    };
  }, [applicants]);

  const filteredApplicants = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...applicants]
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
  }, [applicants, decisionFilter, originFilter, search]);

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

  async function handleDeleteConfirmed(item: OpdApplicantItem) {
    if (!canManage || updatingId) return;
    setUpdatingId(item.id);
    try {
      await onDeleteApplicant(item.id);
      setConfirmDeleteId(null);
      setDetailId(null);
      showNotice('ok', `Data ${item.namaCalonSiswa} dihapus.`);
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Gagal menghapus data.');
    } finally {
      setUpdatingId(null);
    }
  }

  function handleExportCsv() {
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
    const rows = filteredApplicants.map((row) =>
      [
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
      ]
        .map(escapeCsvCell)
        .join(',')
    );
    const csv = '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'data-opd-sma-al-jannah.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-[#E7E5E0] pb-4 sm:flex-row sm:items-end sm:justify-between print:hidden">
        <div>
          <p className="text-[11px] font-medium tracking-wide text-[#78746C] uppercase">
            Kesiswaan · {schoolName}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#1F1E1B]">
            Data OPD (Observasi Potensi Diri)
          </h1>
          <p className="mt-1 text-sm text-[#57544D]">
            Daftar calon siswa pendaftar SMA IAS Al-Jannah dari SMP Al-Jannah dan SMP sekitar beserta
            checklist konfirmasi Masuk atau Cancel.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#E7E5E0] bg-white px-3 py-1.5 text-xs font-medium text-[#3B3934] hover:bg-[#F7F6F3] whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Ekspor CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#E7E5E0] bg-white px-3 py-1.5 text-xs font-medium text-[#3B3934] hover:bg-[#F7F6F3] whitespace-nowrap shrink-0"
          >
            <Printer className="h-3.5 w-3.5" />
            Cetak
          </button>
          {canManage && (
            <button
              type="button"
              onClick={() => {
                if (showForm && !editingId) {
                  setShowForm(false);
                } else {
                  resetFormForNew();
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#1F1E1B] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#35332E] whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah Pendaftar
            </button>
          )}
        </div>
      </div>

      {/* Print Header */}
      <div className="hidden print:block border-b border-[#1F1E1B] pb-3">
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
              ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800'
              : 'border-rose-200 bg-rose-50/70 text-rose-800'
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
      <div className="grid grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-[#E7E5E0] rounded-lg border border-[#E7E5E0] bg-white sm:grid-cols-6">
        <div className="px-4 py-2.5">
          <p className="text-[11px] font-medium text-[#78746C]">Total Pendaftar</p>
          <p className="mt-0.5 text-lg font-semibold text-[#1F1E1B] tabular-nums">
            {summary.total}
          </p>
        </div>
        <div className="px-4 py-2.5">
          <p className="text-[11px] font-medium text-emerald-700">Masuk</p>
          <p className="mt-0.5 text-lg font-semibold text-emerald-700 tabular-nums">
            {summary.masuk}
          </p>
        </div>
        <div className="px-4 py-2.5">
          <p className="text-[11px] font-medium text-rose-700">Cancel</p>
          <p className="mt-0.5 text-lg font-semibold text-rose-700 tabular-nums">
            {summary.cancel}
          </p>
        </div>
        <div className="px-4 py-2.5">
          <p className="text-[11px] font-medium text-amber-700">Menunggu</p>
          <p className="mt-0.5 text-lg font-semibold text-amber-700 tabular-nums">
            {summary.menunggu}
          </p>
        </div>
        <div className="px-4 py-2.5">
          <p className="text-[11px] font-medium text-[#78746C]">SMP Al-Jannah</p>
          <p className="mt-0.5 text-lg font-semibold text-[#1F1E1B] tabular-nums">
            {summary.alJannah}
          </p>
        </div>
        <div className="px-4 py-2.5">
          <p className="text-[11px] font-medium text-[#78746C]">SMP Sekitar</p>
          <p className="mt-0.5 text-lg font-semibold text-[#1F1E1B] tabular-nums">
            {summary.sekitar}
          </p>
        </div>
      </div>

      {/* Add/Edit Form */}
      {showForm && canManage && (
        <form
          onSubmit={handleSubmitForm}
          className="rounded-lg border border-[#E7E5E0] bg-white p-4 space-y-4 print:hidden"
        >
          <div className="flex items-center justify-between border-b border-[#E7E5E0] pb-2.5">
            <h2 className="text-sm font-semibold text-[#1F1E1B]">
              {editingId ? 'Edit Data Calon Siswa OPD' : 'Tambah Calon Siswa OPD'}
            </h2>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
              }}
              className="rounded-md p-1 text-[#78746C] hover:bg-[#F5F4F0] hover:text-[#1F1E1B]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-[11px] font-medium text-[#57544D] mb-1">
                Kode Pendaftaran
              </label>
              <input
                type="text"
                required
                value={kode}
                onChange={(e) => setKode(e.target.value)}
                placeholder="OPD-2623"
                className="w-full rounded-md border border-[#E7E5E0] bg-[#FBFBFA] px-2.5 py-1.5 text-xs font-mono text-[#1F1E1B] focus:border-[#1F1E1B] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-[#57544D] mb-1">
                Nama Calon Siswa
              </label>
              <input
                type="text"
                required
                value={namaCalonSiswa}
                onChange={(e) => setNamaCalonSiswa(e.target.value)}
                placeholder="Nama lengkap calon siswa"
                className="w-full rounded-md border border-[#E7E5E0] bg-[#FBFBFA] px-2.5 py-1.5 text-xs text-[#1F1E1B] focus:border-[#1F1E1B] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#57544D] mb-1">
                Jenis Kelamin
              </label>
              <select
                value={jenisKelamin}
                onChange={(e) =>
                  setJenisKelamin(e.target.value as 'Laki-laki' | 'Perempuan')
                }
                className="w-full rounded-md border border-[#E7E5E0] bg-[#FBFBFA] px-2.5 py-1.5 text-xs text-[#1F1E1B] focus:border-[#1F1E1B] focus:bg-white focus:outline-none"
              >
                <option value="Laki-laki">Laki-laki</option>
                <option value="Perempuan">Perempuan</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-[#57544D] mb-1">
                Asal SMP / MTs
              </label>
              <input
                type="text"
                required
                list="opd-smp-list"
                value={asalSmp}
                onChange={(e) => handleAsalSmpInput(e.target.value)}
                placeholder="Ketik atau pilih asal SMP"
                className="w-full rounded-md border border-[#E7E5E0] bg-[#FBFBFA] px-2.5 py-1.5 text-xs text-[#1F1E1B] focus:border-[#1F1E1B] focus:bg-white focus:outline-none"
              />
              <datalist id="opd-smp-list">
                {SMP_SUGGESTIONS.map((smp) => (
                  <option key={smp} value={smp} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#57544D] mb-1">
                Kategori Asal
              </label>
              <select
                value={kategoriAsal}
                onChange={(e) => setKategoriAsal(e.target.value as OpdOriginCategory)}
                className="w-full rounded-md border border-[#E7E5E0] bg-[#FBFBFA] px-2.5 py-1.5 text-xs text-[#1F1E1B] focus:border-[#1F1E1B] focus:bg-white focus:outline-none"
              >
                {ORIGIN_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#57544D] mb-1">
                Jalur Pendaftaran
              </label>
              <select
                value={jalurPendaftaran}
                onChange={(e) => setJalurPendaftaran(e.target.value as OpdAdmissionPath)}
                className="w-full rounded-md border border-[#E7E5E0] bg-[#FBFBFA] px-2.5 py-1.5 text-xs text-[#1F1E1B] focus:border-[#1F1E1B] focus:bg-white focus:outline-none"
              >
                {ADMISSION_PATHS.map((path) => (
                  <option key={path} value={path}>
                    {path}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#57544D] mb-1">
                Tanggal OPD
              </label>
              <input
                type="date"
                required
                value={tanggalOpd}
                onChange={(e) => setTanggalOpd(e.target.value)}
                className="w-full rounded-md border border-[#E7E5E0] bg-[#FBFBFA] px-2.5 py-1.5 text-xs tabular-nums text-[#1F1E1B] focus:border-[#1F1E1B] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#57544D] mb-1">
                Gelombang
              </label>
              <input
                type="text"
                value={sesiGelombang}
                onChange={(e) => setSesiGelombang(e.target.value)}
                placeholder="Gelombang 1"
                className="w-full rounded-md border border-[#E7E5E0] bg-[#FBFBFA] px-2.5 py-1.5 text-xs text-[#1F1E1B] focus:border-[#1F1E1B] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#57544D] mb-1">
                Hasil / Rekomendasi OPD
              </label>
              <input
                type="text"
                required
                value={hasilOpd}
                onChange={(e) => setHasilOpd(e.target.value)}
                placeholder="Sangat Direkomendasikan"
                className="w-full rounded-md border border-[#E7E5E0] bg-[#FBFBFA] px-2.5 py-1.5 text-xs text-[#1F1E1B] focus:border-[#1F1E1B] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#57544D] mb-1">
                Minat Jurusan
              </label>
              <input
                type="text"
                value={minatJurusan}
                onChange={(e) => setMinatJurusan(e.target.value)}
                placeholder="MIPA / IPS / Bahasa"
                className="w-full rounded-md border border-[#E7E5E0] bg-[#FBFBFA] px-2.5 py-1.5 text-xs text-[#1F1E1B] focus:border-[#1F1E1B] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#57544D] mb-1">
                Nama Orang Tua / Wali
              </label>
              <input
                type="text"
                required
                value={namaOrangTua}
                onChange={(e) => setNamaOrangTua(e.target.value)}
                placeholder="Nama ayah/ibu/wali"
                className="w-full rounded-md border border-[#E7E5E0] bg-[#FBFBFA] px-2.5 py-1.5 text-xs text-[#1F1E1B] focus:border-[#1F1E1B] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#57544D] mb-1">
                No. WhatsApp Orang Tua
              </label>
              <input
                type="text"
                value={noWaOrangTua}
                onChange={(e) => setNoWaOrangTua(e.target.value)}
                placeholder="0812-xxxx-xxxx"
                className="w-full rounded-md border border-[#E7E5E0] bg-[#FBFBFA] px-2.5 py-1.5 text-xs tabular-nums text-[#1F1E1B] focus:border-[#1F1E1B] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#57544D] mb-1">
                Status Checklist
              </label>
              <select
                value={statusKeputusan}
                onChange={(e) => setStatusKeputusan(e.target.value as OpdDecisionStatus)}
                className="w-full rounded-md border border-[#E7E5E0] bg-[#FBFBFA] px-2.5 py-1.5 text-xs text-[#1F1E1B] focus:border-[#1F1E1B] focus:bg-white focus:outline-none"
              >
                <option value="Masuk">Masuk</option>
                <option value="Cancel">Cancel</option>
                <option value="Menunggu">Menunggu</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#57544D] mb-1">
                Tahun Ajaran
              </label>
              <input
                type="text"
                value={tahunAjaran}
                onChange={(e) => setTahunAjaran(e.target.value)}
                className="w-full rounded-md border border-[#E7E5E0] bg-[#FBFBFA] px-2.5 py-1.5 text-xs tabular-nums text-[#1F1E1B] focus:border-[#1F1E1B] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-4">
              <label className="block text-[11px] font-medium text-[#57544D] mb-1">
                Catatan Observasi / Alasan Keputusan
              </label>
              <input
                type="text"
                value={catatan}
                onChange={(e) => setCatatan(e.target.value)}
                placeholder="Opsional: catatan hasil wawancara OPD, daftar ulang, atau alasan cancel"
                className="w-full rounded-md border border-[#E7E5E0] bg-[#FBFBFA] px-2.5 py-1.5 text-xs text-[#1F1E1B] focus:border-[#1F1E1B] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[#E7E5E0] pt-3">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
              }}
              className="rounded-md border border-[#E7E5E0] bg-white px-3 py-1.5 text-xs font-medium text-[#57544D] hover:bg-[#F7F6F3] whitespace-nowrap shrink-0"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-md bg-[#1F1E1B] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#35332E] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {submitting ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Simpan Pendaftar'}
            </button>
          </div>
        </form>
      )}

      {/* Simple Filter & Search Bar */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-lg border border-[#E7E5E0] bg-white p-3 print:hidden">
        <div className="flex items-center gap-1.5">
          <label htmlFor="opd-status-filter" className="text-[11px] font-medium text-[#78746C] whitespace-nowrap">
            Status:
          </label>
          <select
            id="opd-status-filter"
            value={decisionFilter}
            onChange={(e) => setDecisionFilter(e.target.value as 'Semua' | OpdDecisionStatus)}
            className="h-8 rounded-md border border-[#E7E5E0] bg-[#FBFBFA] px-2.5 text-xs font-medium text-[#1F1E1B] focus:border-[#1F1E1B] focus:bg-white focus:outline-none"
          >
            <option value="Semua">Semua ({summary.total})</option>
            <option value="Masuk">Masuk ({summary.masuk})</option>
            <option value="Cancel">Cancel ({summary.cancel})</option>
            <option value="Menunggu">Menunggu ({summary.menunggu})</option>
          </select>
        </div>

        <div className="flex items-center gap-1.5">
          <label htmlFor="opd-origin-filter" className="text-[11px] font-medium text-[#78746C] whitespace-nowrap">
            Asal Sekolah:
          </label>
          <select
            id="opd-origin-filter"
            value={originFilter}
            onChange={(e) => setOriginFilter(e.target.value as 'Semua Asal' | OpdOriginCategory)}
            className="h-8 rounded-md border border-[#E7E5E0] bg-[#FBFBFA] px-2.5 text-xs font-medium text-[#1F1E1B] focus:border-[#1F1E1B] focus:bg-white focus:outline-none"
          >
            {ORIGIN_FILTERS.map((origin) => (
              <option key={origin} value={origin}>
                {origin}
              </option>
            ))}
          </select>
        </div>

        <div className="relative flex-1 min-w-[200px] sm:max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8E8A80]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama, asal SMP, kode..."
            className="h-8 w-full rounded-md border border-[#E7E5E0] bg-[#FBFBFA] pl-8 pr-3 text-xs text-[#1F1E1B] placeholder:text-[#9A968C] focus:border-[#1F1E1B] focus:bg-white focus:outline-none"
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
            className="h-8 rounded-md border border-[#E7E5E0] bg-[#FBFBFA] px-2.5 text-[11px] font-medium text-[#57544D] hover:bg-[#F0EEE9] whitespace-nowrap shrink-0"
          >
            Reset Filter
          </button>
        )}

        <span className="ml-auto text-[11px] text-[#78746C] tabular-nums whitespace-nowrap">
          {filteredApplicants.length} dari {applicants.length} pendaftar
        </span>
      </div>

      {/* Compact Uniform OPD Table */}
      <div className="overflow-hidden rounded-lg border border-[#E7E5E0] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#E7E5E0] bg-[#FAF9F6] text-[11px] font-semibold text-[#57544D]">
                <th className="px-3 py-2.5 whitespace-nowrap shrink-0">Kode</th>
                <th className="px-3 py-2.5 whitespace-nowrap shrink-0">Nama Calon Siswa</th>
                <th className="px-3 py-2.5 whitespace-nowrap shrink-0">Asal SMP</th>
                <th className="px-3 py-2.5 whitespace-nowrap shrink-0">Jalur</th>
                <th className="px-3 py-2.5 whitespace-nowrap shrink-0">Tanggal OPD</th>
                <th className="px-3 py-2.5 whitespace-nowrap shrink-0">Hasil OPD &amp; Minat</th>
                <th className="px-3 py-2.5 text-right whitespace-nowrap shrink-0">
                  Checklist (Masuk / Cancel)
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EEE9]">
              {filteredApplicants.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-10 text-center text-xs text-[#78746C]"
                  >
                    Belum ada data calon siswa OPD yang cocok dengan filter pencarian.
                  </td>
                </tr>
              ) : (
                filteredApplicants.map((row) => {
                  const isMasuk = row.statusKeputusan === 'Masuk';
                  const isCancel = row.statusKeputusan === 'Cancel';
                  const isUpdating = updatingId === row.id;

                  return (
                    <tr
                      key={row.id}
                      onClick={() => setDetailId(row.id)}
                      className="h-[40px] cursor-pointer transition-colors hover:bg-[#FAF9F6]"
                    >
                      <td className="px-3 py-1.5 font-mono text-[11px] font-medium text-[#4A4740] whitespace-nowrap">
                        {row.kode}
                      </td>
                      <td className="px-3 py-1.5 whitespace-nowrap">
                        <span className="font-medium text-[#1F1E1B]">
                          {row.namaCalonSiswa}
                        </span>{' '}
                        <span className="text-[11px] text-[#8E8A80]">
                          · {row.jenisKelamin === 'Laki-laki' ? 'L' : 'P'}
                        </span>
                      </td>
                      <td className="px-3 py-1.5 whitespace-nowrap">
                        <span className="text-[#1F1E1B]">{row.asalSmp}</span>{' '}
                        <span className="text-[11px] text-[#8E8A80]">
                          · {row.kategoriAsal === 'SMP Al-Jannah' ? 'Internal' : row.kategoriAsal === 'SMP Negeri Sekitar' ? 'Negeri' : 'Swasta/IT'}
                        </span>
                      </td>
                      <td className="px-3 py-1.5 whitespace-nowrap text-[#4A4740]">
                        {row.jalurPendaftaran}
                      </td>
                      <td className="px-3 py-1.5 whitespace-nowrap text-[#4A4740] tabular-nums">
                        {formatTanggal(row.tanggalOpd, true)}
                      </td>
                      <td className="px-3 py-1.5 whitespace-nowrap text-[#4A4740]">
                        <span>{row.hasilOpd}</span>
                        <span className="text-[#9A968C]"> · </span>
                        <span className="text-[#78746C]">{row.minatJurusan}</span>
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
                                  ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                                  : 'border-[#E7E5E0] bg-white text-[#57544D] hover:border-emerald-400 hover:text-emerald-700'
                              }`}
                            >
                              <span
                                className={`inline-flex h-3.5 w-3.5 items-center justify-center rounded-[3px] border ${
                                  isMasuk
                                    ? 'border-emerald-600 bg-emerald-600 text-white'
                                    : 'border-[#C9C5BC] bg-white'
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
                                  ? 'border-rose-600 bg-rose-50 text-rose-800'
                                  : 'border-[#E7E5E0] bg-white text-[#57544D] hover:border-rose-400 hover:text-rose-700'
                              }`}
                            >
                              <span
                                className={`inline-flex h-3.5 w-3.5 items-center justify-center rounded-[3px] border ${
                                  isCancel
                                    ? 'border-rose-600 bg-rose-600 text-white'
                                    : 'border-[#C9C5BC] bg-white'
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
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                : isCancel
                                  ? 'border-rose-200 bg-rose-50 text-rose-700'
                                  : 'border-amber-200 bg-amber-50 text-amber-700'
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
          onClick={() => {
            setDetailId(null);
            setConfirmDeleteId(null);
          }}
        >
          <div
            className="w-full max-w-xl rounded-lg border border-[#E7E5E0] bg-white p-5 shadow-lg space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#E7E5E0] pb-3">
              <div>
                <p className="font-mono text-[11px] font-medium text-[#78746C]">
                  {detailApplicant.kode} · TA {detailApplicant.tahunAjaran}
                </p>
                <h3 className="mt-0.5 text-base font-bold text-[#1F1E1B]">
                  {detailApplicant.namaCalonSiswa}
                </h3>
                <p className="text-xs text-[#57544D]">
                  {detailApplicant.asalSmp} ({detailApplicant.kategoriAsal})
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDetailId(null);
                  setConfirmDeleteId(null);
                }}
                className="rounded-md p-1 text-[#78746C] hover:bg-[#F5F4F0] hover:text-[#1F1E1B]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
              <div>
                <p className="text-[11px] text-[#78746C]">Jenis Kelamin</p>
                <p className="font-medium text-[#1F1E1B]">{detailApplicant.jenisKelamin}</p>
              </div>
              <div>
                <p className="text-[11px] text-[#78746C]">Jalur &amp; Gelombang</p>
                <p className="font-medium text-[#1F1E1B]">
                  {detailApplicant.jalurPendaftaran} · {detailApplicant.sesiGelombang}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#78746C]">Tanggal Observasi OPD</p>
                <p className="font-medium text-[#1F1E1B] tabular-nums">
                  {formatTanggal(detailApplicant.tanggalOpd)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#78746C]">Minat Jurusan</p>
                <p className="font-medium text-[#1F1E1B]">{detailApplicant.minatJurusan}</p>
              </div>
              <div className="col-span-2">
                <p className="text-[11px] text-[#78746C]">Hasil / Rekomendasi OPD</p>
                <p className="font-medium text-[#1F1E1B]">{detailApplicant.hasilOpd}</p>
              </div>
              <div>
                <p className="text-[11px] text-[#78746C]">Nama Orang Tua / Wali</p>
                <p className="font-medium text-[#1F1E1B]">{detailApplicant.namaOrangTua}</p>
              </div>
              <div>
                <p className="text-[11px] text-[#78746C]">No. WhatsApp</p>
                <p className="font-medium text-[#1F1E1B] tabular-nums">
                  {detailApplicant.noWaOrangTua || '-'}
                </p>
              </div>
              {detailApplicant.catatan && (
                <div className="col-span-2 rounded-md border border-[#E7E5E0] bg-[#FAF9F6] px-3 py-2">
                  <p className="text-[11px] text-[#78746C]">Catatan</p>
                  <p className="mt-0.5 text-xs text-[#1F1E1B]">{detailApplicant.catatan}</p>
                </div>
              )}
            </div>

            {canManage && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E7E5E0] pt-3">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-medium text-[#78746C] mr-1">Checklist:</span>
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
                            : 'border-[#E7E5E0] bg-white text-[#4A4740] hover:bg-[#F7F6F3]'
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
                    className="inline-flex items-center gap-1 rounded-md border border-[#E7E5E0] bg-white px-2.5 py-1 text-xs font-medium text-[#3B3934] hover:bg-[#F7F6F3] whitespace-nowrap shrink-0"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </button>

                  {confirmDeleteId === detailApplicant.id ? (
                    <>
                      <button
                        type="button"
                        disabled={updatingId === detailApplicant.id}
                        onClick={() => handleDeleteConfirmed(detailApplicant)}
                        className="rounded-md bg-rose-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-rose-700 whitespace-nowrap shrink-0"
                      >
                        Konfirmasi Hapus
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="rounded-md border border-[#E7E5E0] bg-white px-2.5 py-1 text-xs font-medium text-[#57544D] hover:bg-[#F7F6F3] whitespace-nowrap shrink-0"
                      >
                        Batal
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(detailApplicant.id)}
                      className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-white px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50 whitespace-nowrap shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Hapus
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
