import { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Download,
  Mail,
  MessageCircle,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { ConfirmDialog } from './ConfirmDialog';
import { PrintConfidentialityFooter } from './SecurityIndicators';
import { triggerFileDownload } from '../utils/formatters';
import { triggerSafeA4Print } from '../utils/printCoordinator';
import { buildConfidentialCsv, getSafeExternalUrl, maskPhoneNumber } from '../utils/security';
import type {
  MgmpItem,
  MgmpRegistrationItem,
  TeacherStaffItem,
} from '../types/portal';

interface MgmpViewProps {
  schoolName?: string;
  mgmpGroups: MgmpItem[];
  registrations: MgmpRegistrationItem[];
  teachers: TeacherStaffItem[];
  canManage: boolean;
  onAddMgmp: (payload: Omit<MgmpItem, 'id'>) => Promise<void>;
  onUpdateMgmp: (id: string, patch: Partial<MgmpItem>) => Promise<void>;
  onDeleteMgmp: (id: string) => Promise<void>;
  onRegisterMgmp: (payload: Omit<MgmpRegistrationItem, 'id' | 'createdAt'>) => Promise<void>;
  onUpdateRegistrationStatus: (id: string, status: 'Terdaftar' | 'Dikonfirmasi') => Promise<void>;
  onDeleteRegistration: (id: string) => Promise<void>;
}

function formatWhatsAppHref(
  rawPhone: string,
  ketuaNama: string,
  namaMgmp: string,
  schoolName: string
): string {
  const digits = rawPhone.replace(/\D/g, '');
  const normalized = digits.startsWith('0')
    ? `62${digits.slice(1)}`
    : digits.startsWith('62')
      ? digits
      : `62${digits}`;
  const text = `Assalamu'alaikum / Selamat pagi Bapak/Ibu ${ketuaNama}. Kami guru dari ${schoolName} ingin menanyakan informasi dan pendaftaran keanggotaan ${namaMgmp}. Terima kasih.`;
  return getSafeExternalUrl(`https://wa.me/${normalized}?text=${encodeURIComponent(text)}`);
}

export function MgmpView({
  schoolName = 'SMA ISLAM ALAM DAN SAINS AL-JANNAH',
  mgmpGroups,
  registrations,
  teachers,
  canManage,
  onAddMgmp,
  onUpdateMgmp,
  onDeleteMgmp,
  onRegisterMgmp,
  onUpdateRegistrationStatus,
  onDeleteRegistration,
}: MgmpViewProps) {
  const [activeTab, setActiveTab] = useState<'tabel' | 'pendaftaran'>('tabel');
  const [search, setSearch] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [successNotice, setSuccessNotice] = useState('');

  // Add Form
  const [showAddForm, setShowAddForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formState, setFormState] = useState({
    kode: '',
    namaMgmp: '',
    ketuaNama: '',
    ketuaAsalSekolah: '',
    alamat: '',
    ketuaNoHp: '',
    ketuaEmail: '',
  });

  // Inline Row Edit
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editState, setEditState] = useState({
    kode: '',
    namaMgmp: '',
    ketuaNama: '',
    ketuaAsalSekolah: '',
    alamat: '',
    ketuaNoHp: '',
    ketuaEmail: '',
  });

  // Registration Modal & Delete Confirmations
  const [regTargetMgmp, setRegTargetMgmp] = useState<MgmpItem | null>(null);
  const [confirmDeleteGroup, setConfirmDeleteGroup] = useState<MgmpItem | null>(null);
  const [confirmDeleteReg, setConfirmDeleteReg] = useState<MgmpRegistrationItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [regForm, setRegForm] = useState({
    selectedTeacherId: '',
    namaGuru: '',
    nip: '',
    mataPelajaran: '',
    noWa: '',
    email: '',
    catatan: '',
  });

  const filteredGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    return mgmpGroups
      .filter((item) => {
        if (!q) return true;
        return (
          item.kode.toLowerCase().includes(q) ||
          item.namaMgmp.toLowerCase().includes(q) ||
          item.ketuaNama.toLowerCase().includes(q) ||
          item.ketuaAsalSekolah.toLowerCase().includes(q) ||
          (item.alamat || item.lokasiPertemuan || '').toLowerCase().includes(q) ||
          item.ketuaNoHp.toLowerCase().includes(q) ||
          (item.ketuaEmail || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.kode.localeCompare(b.kode, 'id', { numeric: true }));
  }, [mgmpGroups, search]);

  const filteredRegistrations = useMemo(() => {
    const q = search.trim().toLowerCase();
    return registrations.filter((reg) => {
      if (!q) return true;
      return (
        reg.namaMgmp.toLowerCase().includes(q) ||
        reg.namaGuru.toLowerCase().includes(q) ||
        reg.mataPelajaran.toLowerCase().includes(q) ||
        reg.noWa.toLowerCase().includes(q)
      );
    });
  }, [registrations, search]);

  async function handleAddSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage || !formState.namaMgmp.trim() || !formState.ketuaNama.trim() || !formState.ketuaNoHp.trim()) {
      return;
    }
    setSubmitting(true);
    setErrorMsg('');
    try {
      const nextKode = formState.kode.trim() || `MGMP-${String(mgmpGroups.length + 1).padStart(2, '0')}`;
      await onAddMgmp({
        kode: nextKode,
        namaMgmp: formState.namaMgmp.trim(),
        mataPelajaran: formState.namaMgmp.trim(),
        kelompokBidang: 'MIPA & Riset',
        tingkatWilayah: 'Kota / Kabupaten',
        ketuaNama: formState.ketuaNama.trim(),
        ketuaAsalSekolah: formState.ketuaAsalSekolah.trim() || '-',
        alamat: formState.alamat.trim() || '-',
        ketuaNoHp: formState.ketuaNoHp.trim(),
        ketuaEmail: formState.ketuaEmail.trim(),
        jadwalPertemuan: '-',
        lokasiPertemuan: formState.alamat.trim() || '-',
        agendaTerdekat: '-',
        tanggalAgendaTerdekat: new Date().toISOString().slice(0, 10),
        anggotaTerdaftar: [],
        status: 'Aktif',
        keterangan: '',
      });
      setFormState({
        kode: '',
        namaMgmp: '',
        ketuaNama: '',
        ketuaAsalSekolah: '',
        alamat: '',
        ketuaNoHp: '',
        ketuaEmail: '',
      });
      setShowAddForm(false);
      setSuccessNotice('Data MGMP berhasil ditambahkan.');
      window.setTimeout(() => setSuccessNotice(''), 3500);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menambah data MGMP.');
    } finally {
      setSubmitting(false);
    }
  }

  function startInlineEdit(item: MgmpItem) {
    setEditingId(item.id);
    setEditState({
      kode: item.kode,
      namaMgmp: item.namaMgmp,
      ketuaNama: item.ketuaNama,
      ketuaAsalSekolah: item.ketuaAsalSekolah,
      alamat: item.alamat || item.lokasiPertemuan || '',
      ketuaNoHp: item.ketuaNoHp,
      ketuaEmail: item.ketuaEmail || '',
    });
  }

  async function handleSaveInlineEdit(id: string) {
    if (!canManage || !editState.namaMgmp.trim() || !editState.ketuaNama.trim() || !editState.ketuaNoHp.trim()) {
      return;
    }
    setSubmitting(true);
    setErrorMsg('');
    try {
      await onUpdateMgmp(id, {
        kode: editState.kode.trim(),
        namaMgmp: editState.namaMgmp.trim(),
        ketuaNama: editState.ketuaNama.trim(),
        ketuaAsalSekolah: editState.ketuaAsalSekolah.trim() || '-',
        alamat: editState.alamat.trim() || '-',
        lokasiPertemuan: editState.alamat.trim() || '-',
        ketuaNoHp: editState.ketuaNoHp.trim(),
        ketuaEmail: editState.ketuaEmail.trim(),
      });
      setEditingId(null);
      setSuccessNotice('Data MGMP berhasil diperbarui.');
      window.setTimeout(() => setSuccessNotice(''), 3500);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memperbarui data MGMP.');
    } finally {
      setSubmitting(false);
    }
  }

  function openRegisterModal(item: MgmpItem) {
    setRegTargetMgmp(item);
    setRegForm({
      selectedTeacherId: '',
      namaGuru: '',
      nip: '',
      mataPelajaran: item.mataPelajaran || item.namaMgmp,
      noWa: '',
      email: '',
      catatan: '',
    });
    setErrorMsg('');
  }

  function handlePickTeacher(teacherId: string) {
    const found = teachers.find((t) => t.id === teacherId);
    if (!found) {
      setRegForm((prev) => ({ ...prev, selectedTeacherId: '' }));
      return;
    }
    setRegForm((prev) => ({
      ...prev,
      selectedTeacherId: found.id,
      namaGuru: found.nama,
      nip: found.nip,
      mataPelajaran: found.bidang || prev.mataPelajaran,
      noWa: found.noHp || prev.noWa,
    }));
  }

  async function handleSubmitRegistration(e: React.FormEvent) {
    e.preventDefault();
    if (!regTargetMgmp || !regForm.namaGuru.trim() || !regForm.noWa.trim()) return;
    setSubmitting(true);
    setErrorMsg('');
    try {
      await onRegisterMgmp({
        mgmpId: regTargetMgmp.id,
        namaMgmp: regTargetMgmp.namaMgmp,
        namaGuru: regForm.namaGuru.trim(),
        nip: regForm.nip.trim(),
        mataPelajaran: regForm.mataPelajaran.trim() || regTargetMgmp.namaMgmp,
        noWa: regForm.noWa.trim(),
        email: regForm.email.trim(),
        catatan: regForm.catatan.trim(),
        status: 'Terdaftar',
      });
      setSuccessNotice(`Pendaftaran ${regForm.namaGuru.trim()} ke ${regTargetMgmp.namaMgmp} tersimpan.`);
      setRegTargetMgmp(null);
      window.setTimeout(() => setSuccessNotice(''), 4000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mendaftar MGMP.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleExportCsv() {
    if (!canManage) return;
    const headers = ['Kode', 'MGMP', 'Nama Ketua', 'Sekolah', 'Alamat', 'Nomor WA', 'Email'];
    const rows = filteredGroups.map((item) => [
      item.kode,
      item.namaMgmp,
      item.ketuaNama,
      item.ketuaAsalSekolah,
      item.alamat || item.lokasiPertemuan || '-',
      item.ketuaNoHp,
      item.ketuaEmail || '-',
    ]);
    const csv = buildConfidentialCsv(headers, rows, {
      moduleName: 'Data MGMP & Kontak Ketua',
    });
    triggerFileDownload(
      csv,
      `data-mgmp-${new Date().toISOString().slice(0, 10)}.csv`,
      'text/csv;charset=utf-8;'
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5 pb-16">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-4 sm:flex-row sm:items-end print:hidden">
        <div>
          <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
            PTK &amp; Kedinasan · Akses Guru &amp; Admin Sekolah
          </p>
          <h1 className="mt-1 font-serif text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] sm:text-3xl">
            Data MGMP
          </h1>
          <p className="mt-1 text-sm text-[#4A4740] dark:text-[#D5D2CA]">
            Daftar ringkas forum MGMP, nama ketua, sekolah, alamat, nomor WhatsApp, dan email untuk pendaftaran maupun koordinasi guru.
          </p>
        </div>

        {canManage && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              Unduh CSV
            </button>
            <button
              type="button"
              onClick={() => triggerSafeA4Print({ orientation: 'landscape' })}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
            >
              <Printer className="h-3.5 w-3.5" />
              Cetak
            </button>
            <button
              type="button"
              onClick={() => {
                setFormState({
                  kode: `MGMP-${String(mgmpGroups.length + 1).padStart(2, '0')}`,
                  namaMgmp: '',
                  ketuaNama: '',
                  ketuaAsalSekolah: '',
                  alamat: '',
                  ketuaNoHp: '',
                  ketuaEmail: '',
                });
                setShowAddForm((v) => !v);
              }}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-3.5 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah MGMP
            </button>
          </div>
        )}
      </div>

      {/* Print Header */}
      <div className="hidden print:block border-b-2 border-[#1C1B18] dark:border-[#E8E6DF] pb-3 text-center">
        <p className="text-xs font-semibold uppercase text-[#4A4740] dark:text-[#D5D2CA]">{schoolName}</p>
        <h1 className="mt-1 text-lg font-bold uppercase text-[#1C1B18] dark:text-[#F3F2EE]">
          Data MGMP &amp; Kontak Ketua MGMP
        </h1>
      </div>

      {successNotice && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50 dark:bg-emerald-950/45 px-4 py-3 text-xs font-medium text-emerald-800 dark:text-emerald-300 print:hidden">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
          <span>{successNotice}</span>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-lg border border-rose-200 dark:border-rose-800/80 bg-rose-50 dark:bg-rose-950/45 px-4 py-3 text-xs font-medium text-rose-700 dark:text-rose-400 print:hidden">
          {errorMsg}
        </div>
      )}

      {/* Simple Add Form */}
      {canManage && showAddForm && (
        <form
          onSubmit={(e) => void handleAddSubmit(e)}
          className="rounded-xl border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] p-5 space-y-4 print:hidden"
        >
          <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
            <h2 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">Tambah Data MGMP</h2>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="rounded p-1 text-[#6B675F] dark:text-[#A09C92] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
              aria-label="Tutup form"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Kode MGMP</label>
              <input
                type="text"
                value={formState.kode}
                onChange={(e) => setFormState({ ...formState, kode: e.target.value })}
                placeholder="MGMP-07"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                MGMP <span className="text-rose-600 dark:text-rose-400">*</span>
              </label>
              <input
                type="text"
                required
                value={formState.namaMgmp}
                onChange={(e) => setFormState({ ...formState, namaMgmp: e.target.value })}
                placeholder="Contoh: MGMP Kimia SMA Kota Depok"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Nama Ketua <span className="text-rose-600 dark:text-rose-400">*</span>
              </label>
              <input
                type="text"
                required
                value={formState.ketuaNama}
                onChange={(e) => setFormState({ ...formState, ketuaNama: e.target.value })}
                placeholder="Nama lengkap & gelar"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Sekolah</label>
              <input
                type="text"
                value={formState.ketuaAsalSekolah}
                onChange={(e) => setFormState({ ...formState, ketuaAsalSekolah: e.target.value })}
                placeholder="Asal sekolah Ketua MGMP"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Nomor WA <span className="text-rose-600 dark:text-rose-400">*</span>
              </label>
              <input
                type="text"
                required
                value={formState.ketuaNoHp}
                onChange={(e) => setFormState({ ...formState, ketuaNoHp: e.target.value })}
                placeholder="08xx-xxxx-xxxx"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Alamat</label>
              <input
                type="text"
                value={formState.alamat}
                onChange={(e) => setFormState({ ...formState, alamat: e.target.value })}
                placeholder="Alamat sekolah / sekretariat MGMP"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Email</label>
              <input
                type="email"
                value={formState.ketuaEmail}
                onChange={(e) => setFormState({ ...formState, ketuaEmail: e.target.value })}
                placeholder="email@sekolah.sch.id"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-4 py-2 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] disabled:opacity-60"
            >
              {submitting ? 'Menyimpan...' : 'Simpan Data MGMP'}
            </button>
          </div>
        </form>
      )}

      {/* Search & Simple View Tabs */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between print:hidden">
        <div className="inline-flex rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] p-1 self-start">
          <button
            type="button"
            onClick={() => setActiveTab('tabel')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'tabel'
                ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-xs'
                : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
            }`}
          >
            Tabel Data MGMP ({filteredGroups.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('pendaftaran')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'pendaftaran'
                ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-xs'
                : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
            }`}
          >
            Guru Terdaftar ({registrations.length})
          </button>
        </div>

        <div className="relative flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B675F] dark:text-[#A09C92]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari MGMP, ketua, sekolah, alamat, WA, atau email..."
            className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] py-2 pl-9 pr-3 text-xs text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
          />
        </div>
      </div>

      {/* Simple MGMP Table */}
      {activeTab === 'tabel' ? (
        <div className="overflow-x-auto rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18]">
          <table className="w-full min-w-[920px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] text-[11px] font-semibold text-[#6B675F] dark:text-[#A09C92]">
                <th className="px-4 py-3 whitespace-nowrap">No</th>
                <th className="px-4 py-3">MGMP</th>
                <th className="px-4 py-3">Nama Ketua</th>
                <th className="px-4 py-3">Sekolah</th>
                <th className="px-4 py-3">Alamat</th>
                <th className="px-4 py-3 whitespace-nowrap">Nomor WA</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3 text-right whitespace-nowrap print:hidden">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27]">
              {filteredGroups.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-sm text-[#6B675F] dark:text-[#A09C92]">
                    Belum ada data MGMP yang sesuai dengan pencarian.
                  </td>
                </tr>
              ) : (
                filteredGroups.map((item, idx) => {
                  const isEditing = editingId === item.id;
                  const alamatDisplay = item.alamat || item.lokasiPertemuan || '-';

                  if (isEditing && canManage) {
                    return (
                      <tr key={item.id} className="bg-[#FAF9F7] dark:bg-[#171714]">
                        <td className="px-4 py-3 align-top font-mono text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                          {idx + 1}.
                        </td>
                        <td className="px-3 py-2 align-top space-y-1">
                          <input
                            type="text"
                            value={editState.namaMgmp}
                            onChange={(e) => setEditState({ ...editState, namaMgmp: e.target.value })}
                            className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs font-medium"
                          />
                          <input
                            type="text"
                            value={editState.kode}
                            onChange={(e) => setEditState({ ...editState, kode: e.target.value })}
                            placeholder="Kode"
                            className="w-28 rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-0.5 font-mono text-[11px]"
                          />
                        </td>
                        <td className="px-3 py-2 align-top">
                          <input
                            type="text"
                            value={editState.ketuaNama}
                            onChange={(e) => setEditState({ ...editState, ketuaNama: e.target.value })}
                            className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs"
                          />
                        </td>
                        <td className="px-3 py-2 align-top">
                          <input
                            type="text"
                            value={editState.ketuaAsalSekolah}
                            onChange={(e) =>
                              setEditState({ ...editState, ketuaAsalSekolah: e.target.value })
                            }
                            className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs"
                          />
                        </td>
                        <td className="px-3 py-2 align-top">
                          <input
                            type="text"
                            value={editState.alamat}
                            onChange={(e) => setEditState({ ...editState, alamat: e.target.value })}
                            className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs"
                          />
                        </td>
                        <td className="px-3 py-2 align-top">
                          <input
                            type="text"
                            value={editState.ketuaNoHp}
                            onChange={(e) => setEditState({ ...editState, ketuaNoHp: e.target.value })}
                            className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 font-mono text-xs"
                          />
                        </td>
                        <td className="px-3 py-2 align-top">
                          <input
                            type="email"
                            value={editState.ketuaEmail}
                            onChange={(e) => setEditState({ ...editState, ketuaEmail: e.target.value })}
                            className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs"
                          />
                        </td>
                        <td className="px-4 py-2 align-top text-right whitespace-nowrap print:hidden">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => void handleSaveInlineEdit(item.id)}
                              className="rounded bg-[#1C1B18] dark:bg-[#F3F2EE] p-1.5 text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7]"
                              title="Simpan"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] p-1.5 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                              title="Batal"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  }

                  return (
                    <tr key={item.id} className="hover:bg-[#FAF9F7] dark:hover:bg-[#22211E]">
                      <td className="px-4 py-3 align-top font-mono text-[#6B675F] dark:text-[#A09C92] tabular-nums whitespace-nowrap">
                        {idx + 1}.
                      </td>
                      <td className="px-4 py-3 align-top min-w-[200px]">
                        <p className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">{item.namaMgmp}</p>
                        <p className="mt-0.5 font-mono text-[11px] text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                          {item.kode}
                        </p>
                      </td>
                      <td className="px-4 py-3 align-top font-medium text-[#1C1B18] dark:text-[#F3F2EE] min-w-[160px]">
                        {item.ketuaNama}
                      </td>
                      <td className="px-4 py-3 align-top text-[#4A4740] dark:text-[#D5D2CA] min-w-[160px]">
                        {item.ketuaAsalSekolah}
                      </td>
                      <td className="px-4 py-3 align-top text-[#4A4740] dark:text-[#D5D2CA] min-w-[200px]">
                        {alamatDisplay}
                      </td>
                      <td className="px-4 py-3 align-top whitespace-nowrap">
                        {canManage ? (
                          <a
                            href={formatWhatsAppHref(
                              item.ketuaNoHp,
                              item.ketuaNama,
                              item.namaMgmp,
                              schoolName
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 font-mono font-semibold text-emerald-700 dark:text-emerald-400 hover:underline tabular-nums"
                            title="Hubungi Ketua MGMP via WhatsApp"
                          >
                            <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                            {item.ketuaNoHp}
                          </a>
                        ) : (
                          <span className="font-mono text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                            {maskPhoneNumber(item.ketuaNoHp)}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 align-top whitespace-nowrap">
                        {item.ketuaEmail ? (
                          <a
                            href={`mailto:${item.ketuaEmail}`}
                            className="inline-flex items-center gap-1 text-[#1C1B18] dark:text-[#F3F2EE] hover:underline"
                          >
                            <Mail className="h-3.5 w-3.5 shrink-0 text-[#6B675F] dark:text-[#A09C92]" />
                            {item.ketuaEmail}
                          </a>
                        ) : (
                          <span className="text-[#9E9A90] dark:text-[#A09C92]">-</span>
                        )}
                      </td>
                      <td className="px-4 py-3 align-top text-right whitespace-nowrap print:hidden">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openRegisterModal(item)}
                            className="inline-flex items-center gap-1 rounded bg-[#1C1B18] dark:bg-[#F3F2EE] px-2.5 py-1 text-[11px] font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] whitespace-nowrap"
                          >
                            <UserPlus className="h-3 w-3" />
                            Daftar
                          </button>
                          {canManage && (
                            <>
                              <button
                                type="button"
                                onClick={() => startInlineEdit(item)}
                                className="rounded p-1 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
                                title="Sunting"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteGroup(item)}
                                className="rounded p-1 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/65"
                                title="Hapus"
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
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18]">
          <table className="w-full min-w-[760px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] text-[11px] font-semibold text-[#6B675F] dark:text-[#A09C92]">
                <th className="px-4 py-3">Guru Pendaftar</th>
                <th className="px-4 py-3">MGMP</th>
                <th className="px-4 py-3 whitespace-nowrap">Nomor WA</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3 whitespace-nowrap">Status</th>
                {canManage && <th className="px-4 py-3 text-right print:hidden">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27]">
              {filteredRegistrations.length === 0 ? (
                <tr>
                  <td
                    colSpan={canManage ? 6 : 5}
                    className="px-4 py-10 text-center text-sm text-[#6B675F] dark:text-[#A09C92]"
                  >
                    Belum ada guru yang mendaftar MGMP.
                  </td>
                </tr>
              ) : (
                filteredRegistrations.map((reg) => (
                  <tr key={reg.id} className="hover:bg-[#FAF9F7] dark:hover:bg-[#22211E]">
                    <td className="px-4 py-3 align-top">
                      <p className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">{reg.namaGuru}</p>
                      {reg.nip && (
                        <p className="mt-0.5 font-mono text-[11px] text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                          NIP/NIY: {reg.nip}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 align-top">
                      <p className="font-medium text-[#1C1B18] dark:text-[#F3F2EE]">{reg.namaMgmp}</p>
                      {reg.catatan && (
                        <p className="mt-0.5 text-[11px] text-[#6B675F] dark:text-[#A09C92]">{reg.catatan}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 align-top font-mono text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums whitespace-nowrap">
                      {canManage ? reg.noWa : maskPhoneNumber(reg.noWa)}
                    </td>
                    <td className="px-4 py-3 align-top text-[#4A4740] dark:text-[#D5D2CA]">
                      {reg.email || '-'}
                    </td>
                    <td className="px-4 py-3 align-top whitespace-nowrap">
                      <span
                        className={`font-semibold ${
                          reg.status === 'Dikonfirmasi' ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {reg.status}
                      </span>
                    </td>
                    {canManage && (
                      <td className="px-4 py-3 align-top text-right whitespace-nowrap print:hidden">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              void onUpdateRegistrationStatus(
                                reg.id,
                                reg.status === 'Dikonfirmasi' ? 'Terdaftar' : 'Dikonfirmasi'
                              )
                            }
                            className="rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1 text-[11px] font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                          >
                            {reg.status === 'Dikonfirmasi' ? 'Set Terdaftar' : 'Konfirmasi'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteReg(reg)}
                            className="rounded p-1.5 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/65"
                            title="Hapus"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal: Daftar MGMP */}
      {regTargetMgmp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 print:hidden">
          <div
            className="fixed inset-0 bg-black/35"
            onClick={() => setRegTargetMgmp(null)}
            aria-hidden="true"
          />
          <form
            onSubmit={(e) => void handleSubmitRegistration(e)}
            className="relative z-10 w-full max-w-lg rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-6 shadow-xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
              <div>
                <p className="text-[11px] font-medium text-teal-700 dark:text-teal-400">Pendaftaran Anggota MGMP</p>
                <h3 className="mt-0.5 text-base font-bold text-[#1C1B18] dark:text-[#F3F2EE]">
                  {regTargetMgmp.namaMgmp}
                </h3>
                <p className="mt-0.5 text-xs text-[#6B675F] dark:text-[#A09C92]">
                  Ketua: {regTargetMgmp.ketuaNama} ({canManage ? regTargetMgmp.ketuaNoHp : maskPhoneNumber(regTargetMgmp.ketuaNoHp)})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRegTargetMgmp(null)}
                className="rounded p-1 text-[#6B675F] dark:text-[#A09C92] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                aria-label="Tutup modal pendaftaran"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {teachers.length > 0 && (
              <div>
                <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                  Pilih dari Data Guru (Opsional)
                </label>
                <select
                  value={regForm.selectedTeacherId}
                  onChange={(e) => handlePickTeacher(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] px-3 py-2 text-xs text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  <option value="">-- Isi manual atau pilih guru terdaftar --</option>
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nama} · {t.bidang}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                  Nama Guru <span className="text-rose-600 dark:text-rose-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={regForm.namaGuru}
                  onChange={(e) => setRegForm({ ...regForm, namaGuru: e.target.value })}
                  placeholder="Nama lengkap guru pendaftar"
                  className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                  Nomor WA <span className="text-rose-600 dark:text-rose-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={regForm.noWa}
                  onChange={(e) => setRegForm({ ...regForm, noWa: e.target.value })}
                  placeholder="08xx-xxxx-xxxx"
                  className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Email</label>
                <input
                  type="email"
                  value={regForm.email}
                  onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                  placeholder="nama@sekolah.sch.id"
                  className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Catatan (Opsional)</label>
                <input
                  type="text"
                  value={regForm.catatan}
                  onChange={(e) => setRegForm({ ...regForm, catatan: e.target.value })}
                  placeholder="Keterangan tambahan pendaftaran"
                  className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-3">
              {canManage ? (
                <a
                  href={formatWhatsAppHref(
                    regTargetMgmp.ketuaNoHp,
                    regTargetMgmp.ketuaNama,
                    regTargetMgmp.namaMgmp,
                    schoolName
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  Hubungi WA Ketua MGMP
                </a>
              ) : (
                <span className="text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                  Kontak ketua hanya untuk akun guru &amp; staf.
                </span>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setRegTargetMgmp(null)}
                  className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3.5 py-2 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-semibold text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] disabled:opacity-60"
                >
                  {submitting ? 'Menyimpan...' : 'Kirim Pendaftaran'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
      <ConfirmDialog
        open={Boolean(confirmDeleteGroup || confirmDeleteReg)}
        title={confirmDeleteGroup ? 'Hapus Forum MGMP' : 'Hapus Pendaftaran MGMP'}
        description={
          confirmDeleteGroup
            ? `Apakah Anda yakin ingin menghapus data MGMP "${confirmDeleteGroup.namaMgmp}"?`
            : `Apakah Anda yakin ingin menghapus pendaftaran guru "${confirmDeleteReg?.namaGuru || ''}" pada ${confirmDeleteReg?.namaMgmp || ''}?`
        }
        details={
          confirmDeleteGroup
            ? [
                `Kode: ${confirmDeleteGroup.kode}`,
                `Ketua: ${confirmDeleteGroup.ketuaNama}`,
                'Data forum MGMP akan dihapus dari daftar.',
              ]
            : ['Data pendaftaran keanggotaan MGMP akan dihapus permanen.']
        }
        confirmLabel="Ya, Hapus Data"
        tone="danger"
        busy={deleting}
        onCancel={() => {
          if (!deleting) {
            setConfirmDeleteGroup(null);
            setConfirmDeleteReg(null);
          }
        }}
        onConfirm={async () => {
          setDeleting(true);
          try {
            if (confirmDeleteGroup) {
              await onDeleteMgmp(confirmDeleteGroup.id);
              setConfirmDeleteGroup(null);
            } else if (confirmDeleteReg) {
              await onDeleteRegistration(confirmDeleteReg.id);
              setConfirmDeleteReg(null);
            }
          } finally {
            setDeleting(false);
          }
        }}
      />

      <PrintConfidentialityFooter schoolName={schoolName} moduleLabel="Data MGMP" />
    </div>
  );
}
