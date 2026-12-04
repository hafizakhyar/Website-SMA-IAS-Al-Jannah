import { useEffect, useMemo, useState } from 'react';
import { Archive, CheckCircle2, Lock, Search } from 'lucide-react';
import type {
  AcademicPeriod,
  ActivityItem,
  RegistrationItem,
  RegistrationStatus,
  StudentItem,
} from '../types/portal';
import { FormatToolbar } from './FormatToolbar';
import { formatRentangTanggal, formatWaktuRelatif } from '../utils/formatters';
import {
  downloadRegistrationFormat,
  parseRegistrationCsv,
} from '../utils/formatTemplates';

interface RegistrationViewProps {
  selectedPeriod: AcademicPeriod;
  activities: ActivityItem[];
  registrations: RegistrationItem[];
  students?: StudentItem[];
  preselectedActivityId?: string | null;
  isAdmin: boolean;
  canUseFormats?: boolean;
  onSubmitRegistration: (payload: {
    activityId: string;
    namaSiswa: string;
    nisn: string;
    kelas: string;
    email: string;
    noHp: string;
    alasan: string;
  }) => Promise<RegistrationItem>;
  onUpdateRegistrationStatus: (id: string, status: RegistrationStatus) => Promise<void>;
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

export function RegistrationView({
  selectedPeriod,
  activities,
  registrations,
  students = [],
  preselectedActivityId,
  isAdmin,
  canUseFormats,
  onSubmitRegistration,
  onUpdateRegistrationStatus,
}: RegistrationViewProps) {
  const isArchived = selectedPeriod.status === 'Arsip';
  const canInputFormats = isAdmin || Boolean(canUseFormats);

  const openActivities = useMemo(
    () =>
      activities.filter(
        (a) => a.status === 'Pendaftaran Dibuka' || a.status === 'Akan Datang'
      ),
    [activities]
  );

  const [activityId, setActivityId] = useState(
    preselectedActivityId || openActivities[0]?.id || activities[0]?.id || ''
  );
  const [namaSiswa, setNamaSiswa] = useState('');
  const [nisn, setNisn] = useState('');
  const [kelas, setKelas] = useState('10 X');
  const [email, setEmail] = useState('');
  const [noHp, setNoHp] = useState('');
  const [alasan, setAlasan] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [receipt, setReceipt] = useState<RegistrationItem | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const classOptions = useMemo(() => {
    const extras = Array.from(
      new Set(students.map((s) => s.kelas).filter((c) => !DEFAULT_CLASSES.includes(c)))
    ).sort();
    return [...DEFAULT_CLASSES, ...extras];
  }, [students]);

  const studentSuggestions = useMemo(() => {
    const seen = new Set<string>();
    const list: StudentItem[] = [];
    for (const s of students) {
      const key = s.nama.trim().toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        list.push(s);
      }
    }
    return list.sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
  }, [students]);

  function handleStudentNameInput(name: string) {
    setNamaSiswa(name);
    const matched = students.find(
      (s) => s.nama.trim().toLowerCase() === name.trim().toLowerCase()
    );
    if (matched) {
      setKelas(matched.kelas);
      if (matched.nisn || matched.nis) setNisn(matched.nisn || matched.nis);
      if (matched.emailSiswa) setEmail(matched.emailSiswa);
      if (matched.noHpOrangTua) setNoHp(matched.noHpOrangTua);
    }
  }

  useEffect(() => {
    if (preselectedActivityId && activities.some((a) => a.id === preselectedActivityId)) {
      setActivityId(preselectedActivityId);
    } else {
      setActivityId(openActivities[0]?.id || activities[0]?.id || '');
    }
    setErrorMsg('');
  }, [preselectedActivityId, selectedPeriod.id, activities.length]);

  const selectedActivity = activities.find((a) => a.id === activityId) || null;

  const filteredRegistrations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return registrations.filter((r) => {
      if (!q) return true;
      return (
        r.namaSiswa.toLowerCase().includes(q) ||
        r.nisn.toLowerCase().includes(q) ||
        r.kelas.toLowerCase().includes(q) ||
        r.activityName.toLowerCase().includes(q)
      );
    });
  }, [registrations, searchQuery]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isArchived) return;
    setErrorMsg('');
    if (!activityId || !namaSiswa.trim() || !nisn.trim() || !kelas.trim()) {
      setErrorMsg('Mohon lengkapi nama siswa, NISN, kelas, dan pilihan kegiatan.');
      return;
    }
    setSubmitting(true);
    try {
      const created = await onSubmitRegistration({
        activityId,
        namaSiswa: namaSiswa.trim(),
        nisn: nisn.trim(),
        kelas: kelas.trim(),
        email: email.trim(),
        noHp: noHp.trim(),
        alasan: alasan.trim(),
      });
      setReceipt(created);
      setNamaSiswa('');
      setNisn('');
      setEmail('');
      setNoHp('');
      setAlasan('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengirim pendaftaran.');
    } finally {
      setSubmitting(false);
    }
  }

  function getStatusTextClass(status: RegistrationStatus): string {
    switch (status) {
      case 'Dikonfirmasi':
        return 'text-emerald-700 dark:text-emerald-400';
      case 'Terdaftar':
        return 'text-teal-700 dark:text-teal-400';
      case 'Menunggu':
        return 'text-amber-700 dark:text-amber-400';
      case 'Dibatalkan':
        return 'text-rose-700 dark:text-rose-400';
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-16">
      <div className="flex flex-col justify-between gap-4 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
            Tahun Ajaran {selectedPeriod.tahunAjaran} · Semester {selectedPeriod.semester} ·{' '}
            {selectedPeriod.status}
          </p>
          <h1 className="mt-1 font-serif text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] sm:text-3xl">
            Sistem Pendaftaran Daring Siswa
          </h1>
          <p className="mt-1 text-sm text-[#4A4740] dark:text-[#D5D2CA]">
            Daftarkan diri atau perwakilan kelas secara daring. Status kuota dan notifikasi
            konfirmasi diperbarui secara langsung.
          </p>
        </div>

        {canInputFormats && (
          <FormatToolbar
            disabled={isArchived}
            onDownloadFormat={() => downloadRegistrationFormat(activities, selectedPeriod)}
            onImportFile={async (file) => {
              if (isArchived) {
                return { imported: 0, message: 'Periode arsip terkunci untuk impor pendaftaran.' };
              }
              const rows = await parseRegistrationCsv(file, activities, activityId);
              let imported = 0;
              let skipped = 0;
              for (const row of rows) {
                try {
                  await onSubmitRegistration(row);
                  imported++;
                } catch {
                  skipped++;
                }
              }
              return { imported, skipped };
            }}
          />
        )}
      </div>

      {/* Archive Read-Only Lock Notice */}
      {isArchived && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-300 dark:border-amber-700/80 bg-amber-50/75 dark:bg-amber-950/45 p-4 text-amber-950 dark:text-amber-200">
          <Archive className="mt-0.5 h-4 w-4 shrink-0 text-amber-800 dark:text-amber-300" />
          <div className="text-xs leading-relaxed">
            <p className="font-semibold">
              Pendaftaran Daring Terkunci — Periode {selectedPeriod.tahunAjaran} -{' '}
              {selectedPeriod.semester} Berstatus Arsip
            </p>
            <p className="mt-0.5 text-amber-900 dark:text-amber-200">
              Formulir pendaftaran dinonaktifkan untuk periode arsip. Siswa, orang tua,
              dan staf tetap dapat meninjau riwayat peserta terdaftar pada panel di sebelah
              kanan.
            </p>
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Registration Form */}
        <div className="space-y-4 lg:col-span-5">
          {receipt && !isArchived && (
            <div className="rounded-xl border border-emerald-300 dark:border-emerald-700/80 bg-emerald-50/60 dark:bg-emerald-950/45 p-4">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700 dark:text-emerald-400" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-emerald-950 dark:text-emerald-200">
                    Pendaftaran Daring Berhasil Tercatat
                  </p>
                  <p className="mt-1 text-xs text-emerald-900 dark:text-emerald-200">
                    {receipt.namaSiswa} ({receipt.kelas}) · NISN{' '}
                    <span className="font-mono tabular-nums">{receipt.nisn}</span>
                  </p>
                  <p className="mt-0.5 text-xs font-medium text-emerald-900 dark:text-emerald-200">
                    Kegiatan: {receipt.activityName}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-emerald-800 dark:text-emerald-300">
                    Nomor Referensi: {receipt.id.toUpperCase()}
                  </p>
                </div>
              </div>
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            className={`rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-5 space-y-4 ${
              isArchived ? 'opacity-75' : ''
            }`}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                Formulir Pendaftaran Kegiatan
              </h2>
              {isArchived && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-800 dark:text-amber-300">
                  <Lock className="h-3.5 w-3.5" />
                  Hanya-Baca
                </span>
              )}
            </div>

            {errorMsg && (
              <div className="rounded-md border border-rose-200 dark:border-rose-800/80 bg-rose-50 dark:bg-rose-950/45 px-3 py-2 text-xs font-medium text-rose-800 dark:text-rose-300">
                {errorMsg}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                Pilih Kegiatan / Program Sekolah
              </label>
              <select
                value={activityId}
                disabled={isArchived || activities.length === 0}
                onChange={(e) => setActivityId(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none disabled:bg-[#F4F3F0] dark:disabled:bg-[#22211E]"
                required
              >
                {activities.length === 0 ? (
                  <option value="">Tidak ada kegiatan pada periode ini</option>
                ) : (
                  activities.map((act) => (
                    <option
                      key={act.id}
                      value={act.id}
                      disabled={
                        isArchived ||
                        act.status === 'Kuota Penuh' ||
                        act.status === 'Selesai'
                      }
                    >
                      {act.nama} ({act.terdaftar}/{act.kuota} · {act.status})
                    </option>
                  ))
                )}
              </select>
            </div>

            {selectedActivity && (
              <div className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] p-3 text-xs text-[#4A4740] dark:text-[#D5D2CA] space-y-1">
                <p className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">{selectedActivity.lokasi}</p>
                <p className="font-mono tabular-nums">
                  {formatRentangTanggal(
                    selectedActivity.tanggalMulai,
                    selectedActivity.tanggalSelesai
                  )}{' '}
                  · {selectedActivity.waktu}
                </p>
                <p>Persyaratan: {selectedActivity.persyaratan}</p>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                  Nama Lengkap Siswa
                </label>
                <input
                  type="text"
                  required
                  list="registration-students-list"
                  disabled={isArchived}
                  value={namaSiswa}
                  onChange={(e) => handleStudentNameInput(e.target.value)}
                  placeholder="Contoh: Aisyah Humaira"
                  className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none disabled:bg-[#F4F3F0] dark:disabled:bg-[#22211E]"
                />
                <datalist id="registration-students-list">
                  {studentSuggestions.map((s) => (
                    <option key={s.id} value={s.nama}>
                      {s.kelas} · {s.nis}
                    </option>
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">NIS / NISN</label>
                <input
                  type="text"
                  required
                  disabled={isArchived}
                  value={nisn}
                  onChange={(e) => setNisn(e.target.value)}
                  placeholder="20261001"
                  className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm font-mono text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none disabled:bg-[#F4F3F0] dark:disabled:bg-[#22211E]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">Kelas</label>
                <select
                  value={kelas}
                  disabled={isArchived}
                  onChange={(e) => setKelas(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE] disabled:bg-[#F4F3F0] dark:disabled:bg-[#22211E]"
                >
                  {classOptions.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                  Email Siswa
                </label>
                <input
                  type="email"
                  disabled={isArchived}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@siswa.sch.id"
                  className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE] disabled:bg-[#F4F3F0] dark:disabled:bg-[#22211E]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                  No. WhatsApp
                </label>
                <input
                  type="tel"
                  disabled={isArchived}
                  value={noHp}
                  onChange={(e) => setNoHp(e.target.value)}
                  placeholder="0812xxxxxxxx"
                  className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm font-mono text-[#1C1B18] dark:text-[#F3F2EE] disabled:bg-[#F4F3F0] dark:disabled:bg-[#22211E]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                  Catatan / Keterangan Tambahan
                </label>
                <textarea
                  rows={2}
                  disabled={isArchived}
                  value={alasan}
                  onChange={(e) => setAlasan(e.target.value)}
                  placeholder="Cabang lomba, posisi tim, atau catatan khusus..."
                  className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE] disabled:bg-[#F4F3F0] dark:disabled:bg-[#22211E]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={
                isArchived ||
                submitting ||
                !selectedActivity ||
                selectedActivity.status === 'Kuota Penuh' ||
                selectedActivity.status === 'Selesai'
              }
              className="w-full rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2.5 text-sm font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] disabled:opacity-45"
            >
              {isArchived
                ? 'Pendaftaran Terkunci (Periode Arsip)'
                : submitting
                ? 'Memproses Pendaftaran...'
                : 'Kirim Pendaftaran Daring'}
            </button>
          </form>
        </div>

        {/* Right: Live Registration Roster */}
        <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-5 lg:col-span-7">
          <div className="flex flex-col justify-between gap-3 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                {isArchived ? 'Rekap Pendaftar Arsip' : 'Daftar Pendaftar Terkini'}
              </h2>
              <p className="mt-0.5 text-xs text-[#6B675F] dark:text-[#A09C92]">
                <span className="font-mono tabular-nums">{registrations.length}</span>{' '}
                pendaftaran pada periode {selectedPeriod.tahunAjaran} -{' '}
                {selectedPeriod.semester}
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B675F] dark:text-[#A09C92]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama, NISN, kelas..."
                className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] py-1.5 pl-8 pr-3 text-xs text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-2 divide-y divide-[#E7E5E0] dark:divide-[#2C2B27]">
            {filteredRegistrations.length === 0 ? (
              <p className="py-12 text-center text-sm text-[#6B675F] dark:text-[#A09C92]">
                Belum ada data pendaftaran pada periode ini.
              </p>
            ) : (
              filteredRegistrations.map((reg) => (
                <div
                  key={reg.id}
                  className="flex flex-col justify-between gap-3 py-3.5 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B675F] dark:text-[#A09C92]">
                      <span className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">{reg.namaSiswa}</span>
                      <span aria-hidden="true">·</span>
                      <span>{reg.kelas}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">NISN {reg.nisn}</span>
                    </div>
                    <p className="mt-1 truncate text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                      {reg.activityName}
                    </p>
                    {reg.alasan && (
                      <p className="mt-0.5 text-xs text-[#6B675F] dark:text-[#A09C92]">{reg.alasan}</p>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-3 sm:justify-end shrink-0">
                    <div className="text-right">
                      <p
                        className={`text-xs font-semibold ${getStatusTextClass(
                          reg.status
                        )}`}
                      >
                        {reg.status}
                      </p>
                      <p className="text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                        {formatWaktuRelatif(reg.createdAt)}
                      </p>
                    </div>

                    {isAdmin && !isArchived && (
                      <select
                        value={reg.status}
                        onChange={(e) =>
                          onUpdateRegistrationStatus(
                            reg.id,
                            e.target.value as RegistrationStatus
                          )
                        }
                        aria-label={`Ubah status ${reg.namaSiswa}`}
                        className="rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] px-2 py-1 text-xs text-[#1C1B18] dark:text-[#F3F2EE]"
                      >
                        <option value="Terdaftar">Terdaftar</option>
                        <option value="Dikonfirmasi">Dikonfirmasi</option>
                        <option value="Menunggu">Menunggu</option>
                        <option value="Dibatalkan">Dibatalkan</option>
                      </select>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
