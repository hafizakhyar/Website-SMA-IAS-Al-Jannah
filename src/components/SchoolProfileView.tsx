import { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Check,
  CheckCircle2,
  FileText,
  Layers,
  Lock,
  MapPin,
  Printer,
  RotateCcw,
  Save,
  UserRound,
} from 'lucide-react';
import { INITIAL_PORTAL_DATA } from '../data/initialPortalData';
import { triggerSafeA4Print } from '../utils/printCoordinator';
import type { PortalSettings, SchoolProfileData, UserRole } from '../types/portal';

interface SchoolProfileViewProps {
  settings: PortalSettings;
  role: UserRole;
  onSaveSettings: (patch: Partial<PortalSettings>) => Promise<void>;
}

type ProfileTabId = 'identitas' | 'legal' | 'alamat' | 'kepsek' | 'fase';

const DEFAULT_SCHOOL_PROFILE: SchoolProfileData = INITIAL_PORTAL_DATA.settings.schoolProfile || {
  jenjangPendidikan: 'SMA',
  kurikulum: 'Kurikulum Nasional',
  namaYayasan: 'YAYASAN MASDALIFAH',
  namaSekolah: 'SMA ISLAM ALAM DAN SAINS AL-JANNAH',
  npsn: '69989332',
  akreditasi: 'A',
  mottoSekolah: 'School of Taqwa & Creative Leaders',
  statusSekolah: 'Swasta',
  noSkPendirian: '',
  tanggalSkPendirian: '',
  noSkIzinOperasional: '',
  tanggalSkIzinOperasional: '',
  noSertifikatAkreditasi: '',
  npwpLembaga: '',
  alamatJalan: '',
  rtRw: '',
  kelurahan: '',
  kecamatan: '',
  kotaKabupaten: '',
  provinsi: '',
  kodePos: '',
  telepon: '',
  emailSekolah: '',
  website: '',
  namaKepalaSekolah: '',
  nipKepalaSekolah: '',
  noSkKepalaSekolah: '',
  tanggalMulaiMenjabat: '',
  emailKepalaSekolah: '',
  teleponKepalaSekolah: '',
  faseKurikulumAktif: '',
  levelTingkatAktif: '',
  programPeminatan: '',
  sistemPenyelenggaraan: '',
  bahasaPengantar: '',
  catatanKonfigurasi: '',
};

function mergeProfile(settings: PortalSettings): SchoolProfileData {
  const incoming = settings.schoolProfile;
  return {
    ...DEFAULT_SCHOOL_PROFILE,
    ...(incoming || {}),
    namaSekolah: incoming?.namaSekolah || settings.schoolName || DEFAULT_SCHOOL_PROFILE.namaSekolah,
  };
}

export function SchoolProfileView({
  settings,
  role,
  onSaveSettings,
}: SchoolProfileViewProps) {
  const isAdmin = role === 'admin';
  const [activeTab, setActiveTab] = useState<ProfileTabId>('identitas');
  const [form, setForm] = useState<SchoolProfileData>(() => mergeProfile(settings));
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!dirty) {
      setForm(mergeProfile(settings));
    }
  }, [settings, dirty]);

  const tabCompletion = useMemo(() => {
    return {
      identitas: Boolean(
        form.jenjangPendidikan.trim() &&
          form.kurikulum.trim() &&
          form.namaYayasan.trim() &&
          form.namaSekolah.trim()
      ),
      legal: Boolean(
        form.statusSekolah.trim() &&
          form.noSkPendirian.trim() &&
          form.noSkIzinOperasional.trim()
      ),
      alamat: Boolean(
        form.alamatJalan.trim() &&
          form.kelurahan.trim() &&
          form.kotaKabupaten.trim() &&
          form.provinsi.trim()
      ),
      kepsek: Boolean(form.namaKepalaSekolah.trim() && form.noSkKepalaSekolah.trim()),
      fase: Boolean(form.faseKurikulumAktif.trim() && form.levelTingkatAktif.trim()),
    };
  }, [form]);

  const tabs: {
    id: ProfileTabId;
    title: string;
    subtitle: string;
    icon: typeof Building2;
    complete: boolean;
  }[] = [
    {
      id: 'identitas',
      title: 'Identitas Sekolah',
      subtitle: 'Yayasan, nama, jenjang',
      icon: Building2,
      complete: tabCompletion.identitas,
    },
    {
      id: 'legal',
      title: 'Dokumen Legal',
      subtitle: 'SK pendirian & izin',
      icon: FileText,
      complete: tabCompletion.legal,
    },
    {
      id: 'alamat',
      title: 'Alamat',
      subtitle: 'Untuk kop surat rapor',
      icon: MapPin,
      complete: tabCompletion.alamat,
    },
    {
      id: 'kepsek',
      title: 'Kepala Sekolah',
      subtitle: 'Penandatangan rapor',
      icon: UserRound,
      complete: tabCompletion.kepsek,
    },
    {
      id: 'fase',
      title: 'Fase & Level',
      subtitle: 'Konfigurasi aktif',
      icon: Layers,
      complete: tabCompletion.fase,
    },
  ];

  function updateField<K extends keyof SchoolProfileData>(key: K, value: SchoolProfileData[K]) {
    if (!isAdmin) return;
    setDirty(true);
    setSavedNotice(false);
    setErrorMsg('');
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function handleResetDraft() {
    setForm(mergeProfile(settings));
    setDirty(false);
    setErrorMsg('');
    setSavedNotice(false);
  }

  async function handleSave(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (!isAdmin) return;
    if (
      !form.jenjangPendidikan.trim() ||
      !form.kurikulum.trim() ||
      !form.namaYayasan.trim() ||
      !form.namaSekolah.trim()
    ) {
      setActiveTab('identitas');
      setErrorMsg(
        'Mohon lengkapi kolom wajib: Jenjang Pendidikan, Kurikulum, Nama Yayasan, dan Nama Sekolah.'
      );
      return;
    }
    setSaving(true);
    setErrorMsg('');
    try {
      await onSaveSettings({
        schoolName: form.namaSekolah.trim(),
        schoolProfile: form,
      });
      setDirty(false);
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 3500);
    } catch {
      setErrorMsg('Gagal menyimpan profil sekolah. Silakan coba lagi.');
    } finally {
      setSaving(false);
    }
  }

  const inputBaseClass =
    'mt-1.5 w-full rounded-lg border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3.5 py-2.5 text-sm text-[#1C1B18] dark:text-[#F3F2EE] transition-colors focus:border-emerald-600 focus:outline-none disabled:cursor-default disabled:bg-[#FAF9F7] dark:disabled:bg-[#22211E] disabled:text-[#3A3832] dark:disabled:text-[#A09C92]';
  const labelBaseClass = 'block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]';

  const formattedAddressLine = [
    form.alamatJalan,
    form.rtRw ? `RT/RW ${form.rtRw}` : '',
    form.kelurahan ? `Kel. ${form.kelurahan}` : '',
    form.kecamatan ? `Kec. ${form.kecamatan}` : '',
    form.kotaKabupaten,
    form.provinsi,
    form.kodePos,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Screen Workspace */}
      <div className="space-y-6 print:hidden">
        {/* Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-serif text-2xl sm:text-3xl font-bold tracking-tight text-[#1C1B18] dark:text-[#F3F2EE]">
              Profil Sekolah
            </h1>
            <p className="mt-1 text-sm text-[#6B675F] dark:text-[#A09C92]">
              Kelola identitas dan profil lembaga
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!isAdmin && (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#6B675F] dark:text-[#A09C92] whitespace-nowrap">
                <Lock className="h-3.5 w-3.5 text-[#6B675F] dark:text-[#A09C92]" />
                Mode Baca · Dikelola Admin
              </span>
            )}
            <button
              type="button"
              onClick={() => triggerSafeA4Print({ orientation: 'portrait' })}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3.5 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
            >
              <Printer className="h-3.5 w-3.5" />
              Cetak Profil
            </button>
            {isAdmin && dirty && (
              <button
                type="button"
                onClick={handleResetDraft}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3.5 py-2 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
            )}
            {isAdmin && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave()}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-semibold text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {savedNotice ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    Tersimpan
                  </>
                ) : (
                  <>
                    <Save className="h-3.5 w-3.5" />
                    {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-lg border border-rose-200 dark:border-rose-800/80 bg-rose-50 dark:bg-rose-950/45 px-4 py-3 text-xs font-medium text-rose-700 dark:text-rose-400">
            {errorMsg}
          </div>
        )}

        {/* 5 Horizontal Step / Tab Cards */}
        <div
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5"
          role="tablist"
          aria-label="Bagian Profil Sekolah"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`relative flex items-center gap-3 rounded-xl border p-3.5 text-left transition-all ${
                  active
                    ? 'border-emerald-400 border-l-4 border-l-emerald-500 bg-emerald-50/35 dark:bg-emerald-950/35 shadow-xs'
                    : 'border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] hover:border-[#D6D3CB] dark:hover:border-[#4A4740] hover:bg-[#FAF9F7] dark:hover:bg-[#22211E]'
                }`}
              >
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                    active
                      ? 'bg-emerald-100/90 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400'
                      : 'bg-[#F4F3F0] dark:bg-[#252420] text-[#6B675F] dark:text-[#A09C92]'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0 pr-5">
                  <p className="truncate text-[13px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    {tab.title}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                    {tab.subtitle}
                  </p>
                </div>
                {tab.complete && (
                  <CheckCircle2
                    className="absolute right-2.5 top-2.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                    aria-label="Data terisi"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Active Tab Card Content */}
        <form
          onSubmit={(e) => void handleSave(e)}
          className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-5 sm:p-6 space-y-6"
        >
          {activeTab === 'identitas' && (
            <>
              <div className="border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-4">
                <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Identitas Yayasan &amp; Sekolah
                </h2>
                <p className="mt-0.5 text-xs text-[#6B675F] dark:text-[#A09C92]">
                  Nama, jenjang, dan dokumen legalitas
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div>
                  <label className={labelBaseClass}>
                    Jenjang Pendidikan <span className="text-rose-500 dark:text-rose-400">*</span>
                  </label>
                  <select
                    value={form.jenjangPendidikan}
                    disabled={!isAdmin}
                    onChange={(e) => updateField('jenjangPendidikan', e.target.value)}
                    className={inputBaseClass}
                  >
                    <option value="PAUD / TK">PAUD / TK</option>
                    <option value="SD / MI">SD / MI</option>
                    <option value="SMP / MTs">SMP / MTs</option>
                    <option value="SMA">SMA</option>
                    <option value="SMK">SMK</option>
                    <option value="MA">MA</option>
                  </select>
                </div>

                <div>
                  <label className={labelBaseClass}>
                    Kurikulum <span className="text-rose-500 dark:text-rose-400">*</span>
                  </label>
                  <input
                    type="text"
                    value={form.kurikulum}
                    disabled={!isAdmin}
                    onChange={(e) => updateField('kurikulum', e.target.value)}
                    placeholder="Contoh: Kurikulum Nasional"
                    className={inputBaseClass}
                  />
                </div>

                <div>
                  <label className={labelBaseClass}>
                    Nama Yayasan <span className="text-rose-500 dark:text-rose-400">*</span>
                  </label>
                  <input
                    type="text"
                    value={form.namaYayasan}
                    disabled={!isAdmin}
                    onChange={(e) => updateField('namaYayasan', e.target.value)}
                    placeholder="Nama yayasan penyelenggara"
                    className={inputBaseClass}
                  />
                </div>

                <div>
                  <label className={labelBaseClass}>
                    Nama Sekolah <span className="text-rose-500 dark:text-rose-400">*</span>
                  </label>
                  <input
                    type="text"
                    value={form.namaSekolah}
                    disabled={!isAdmin}
                    onChange={(e) => updateField('namaSekolah', e.target.value)}
                    placeholder="Nama resmi satuan pendidikan"
                    className={inputBaseClass}
                  />
                </div>

                <div>
                  <label className={labelBaseClass}>NPSN</label>
                  <input
                    type="text"
                    value={form.npsn}
                    disabled={!isAdmin}
                    onChange={(e) => updateField('npsn', e.target.value)}
                    placeholder="8 digit NPSN"
                    className={`${inputBaseClass} tabular-nums`}
                  />
                </div>

                <div>
                  <label className={labelBaseClass}>Akreditasi</label>
                  <select
                    value={form.akreditasi}
                    disabled={!isAdmin}
                    onChange={(e) => updateField('akreditasi', e.target.value)}
                    className={inputBaseClass}
                  >
                    <option value="A">A</option>
                    <option value="B">B</option>
                    <option value="C">C</option>
                    <option value="Belum Terakreditasi">Belum Terakreditasi</option>
                  </select>
                </div>

                <div className="md:col-span-2">
                  <label className={labelBaseClass}>Motto Sekolah</label>
                  <input
                    type="text"
                    value={form.mottoSekolah}
                    disabled={!isAdmin}
                    onChange={(e) => updateField('mottoSekolah', e.target.value)}
                    placeholder="Slogan atau motto lembaga"
                    className={inputBaseClass}
                  />
                </div>
              </div>
            </>
          )}

          {activeTab === 'legal' && (
            <>
              <div className="border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-4">
                <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Dokumen Legal &amp; Perizinan
                </h2>
                <p className="mt-0.5 text-xs text-[#6B675F] dark:text-[#A09C92]">
                  SK pendirian, izin operasional, sertifikat akreditasi, dan NPWP lembaga
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div>
                  <label className={labelBaseClass}>Status Sekolah</label>
                  <select
                    value={form.statusSekolah}
                    disabled={!isAdmin}
                    onChange={(e) => updateField('statusSekolah', e.target.value)}
                    className={inputBaseClass}
                  >
                    <option value="Swasta">Swasta</option>
                    <option value="Negeri">Negeri</option>
                  </select>
                </div>

                <div>
                  <label className={labelBaseClass}>No. SK Pendirian</label>
                  <input
                    type="text"
                    value={form.noSkPendirian}
                    disabled={!isAdmin}
                    onChange={(e) => updateField('noSkPendirian', e.target.value)}
                    placeholder="Nomor SK Pendirian"
                    className={`${inputBaseClass} tabular-nums`}
                  />
                </div>

                <div>
                  <label className={labelBaseClass}>Tanggal SK Pendirian</label>
                  <input
                    type="date"
                    value={form.tanggalSkPendirian}
                    disabled={!isAdmin}
                    onChange={(e) => updateField('tanggalSkPendirian', e.target.value)}
                    className={`${inputBaseClass} tabular-nums`}
                  />
                </div>

                <div>
                  <label className={labelBaseClass}>No. SK Izin Operasional</label>
                  <input
                    type="text"
                    value={form.noSkIzinOperasional}
                    disabled={!isAdmin}
                    onChange={(e) => updateField('noSkIzinOperasional', e.target.value)}
                    placeholder="Nomor SK Izin Operasional"
                    className={`${inputBaseClass} tabular-nums`}
                  />
                </div>

                <div>
                  <label className={labelBaseClass}>Tanggal SK Izin Operasional</label>
                  <input
                    type="date"
                    value={form.tanggalSkIzinOperasional}
                    disabled={!isAdmin}
                    onChange={(e) => updateField('tanggalSkIzinOperasional', e.target.value)}
                    className={`${inputBaseClass} tabular-nums`}
                  />
                </div>

                <div>
                  <label className={labelBaseClass}>No. Sertifikat Akreditasi</label>
                  <input
                    type="text"
                    value={form.noSertifikatAkreditasi}
                    disabled={!isAdmin}
                    onChange={(e) => updateField('noSertifikatAkreditasi', e.target.value)}
                    placeholder="Nomor sertifikat BAN-PDM / BAN-SM"
                    className={`${inputBaseClass} tabular-nums`}
                  />
                </div>

                <div>
                  <label className={labelBaseClass}>NPWP Lembaga</label>
                  <input
                    type="text"
                    value={form.npwpLembaga}
                    disabled={!isAdmin}
                    onChange={(e) => updateField('npwpLembaga', e.target.value)}
                    placeholder="Nomor Pokok Wajib Pajak yayasan/sekolah"
                    className={`${inputBaseClass} tabular-nums`}
                  />
                </div>
              </div>
            </>
          )}

          {activeTab === 'alamat' && (
            <>
              <div className="border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-4">
                <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Alamat &amp; Kontak Resmi
                </h2>
                <p className="mt-0.5 text-xs text-[#6B675F] dark:text-[#A09C92]">
                  Digunakan untuk kop surat resmi, dokumen administrasi, dan header rapor siswa
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className="md:col-span-2">
                  <label className={labelBaseClass}>Alamat Jalan</label>
                  <input
                    type="text"
                    value={form.alamatJalan}
                    disabled={!isAdmin}
                    onChange={(e) => updateField('alamatJalan', e.target.value)}
                    placeholder="Nama jalan dan nomor gedung"
                    className={inputBaseClass}
                  />
                </div>

                <div>
                  <label className={labelBaseClass}>RT / RW</label>
                  <input
                    type="text"
                    value={form.rtRw}
                    disabled={!isAdmin}
                    onChange={(e) => updateField('rtRw', e.target.value)}
                    placeholder="000 / 000"
                    className={`${inputBaseClass} tabular-nums`}
                  />
                </div>

                <div>
                  <label className={labelBaseClass}>Kelurahan / Desa</label>
                  <input
                    type="text"
                    value={form.kelurahan}
                    disabled={!isAdmin}
                    onChange={(e) => updateField('kelurahan', e.target.value)}
                    className={inputBaseClass}
                  />
                </div>

                <div>
                  <label className={labelBaseClass}>Kecamatan</label>
                  <input
                    type="text"
                    value={form.kecamatan}
                    disabled={!isAdmin}
                    onChange={(e) => updateField('kecamatan', e.target.value)}
                    className={inputBaseClass}
                  />
                </div>

                <div>
                  <label className={labelBaseClass}>Kota / Kabupaten</label>
                  <input
                    type="text"
                    value={form.kotaKabupaten}
                    disabled={!isAdmin}
                    onChange={(e) => updateField('kotaKabupaten', e.target.value)}
                    className={inputBaseClass}
                  />
                </div>

                <div>
                  <label className={labelBaseClass}>Provinsi</label>
                  <input
                    type="text"
                    value={form.provinsi}
                    disabled={!isAdmin}
                    onChange={(e) => updateField('provinsi', e.target.value)}
                    className={inputBaseClass}
                  />
                </div>

                <div>
                  <label className={labelBaseClass}>Kode Pos</label>
                  <input
                    type="text"
                    value={form.kodePos}
                    disabled={!isAdmin}
                    onChange={(e) => updateField('kodePos', e.target.value)}
                    className={`${inputBaseClass} tabular-nums`}
                  />
                </div>

                <div>
                  <label className={labelBaseClass}>Telepon</label>
                  <input
                    type="text"
                    value={form.telepon}
                    disabled={!isAdmin}
                    onChange={(e) => updateField('telepon', e.target.value)}
                    className={`${inputBaseClass} tabular-nums`}
                  />
                </div>

                <div>
                  <label className={labelBaseClass}>Email Sekolah</label>
                  <input
                    type="email"
                    value={form.emailSekolah}
                    disabled={!isAdmin}
                    onChange={(e) => updateField('emailSekolah', e.target.value)}
                    className={inputBaseClass}
                  />
                </div>

                <div className="md:col-span-2">
                  <label className={labelBaseClass}>Website</label>
                  <input
                    type="text"
                    value={form.website}
                    disabled={!isAdmin}
                    onChange={(e) => updateField('website', e.target.value)}
                    className={inputBaseClass}
                  />
                </div>
              </div>

              <div className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6B675F] dark:text-[#A09C92]">
                  Pratinjau Kop Surat Rapor
                </p>
                <div className="mt-2 border-b-2 border-[#1C1B18] dark:border-[#E8E6DF] pb-3 text-center">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#4A4740] dark:text-[#D5D2CA]">
                    {form.namaYayasan || 'NAMA YAYASAN'}
                  </p>
                  <p className="mt-0.5 text-base font-bold uppercase text-[#1C1B18] dark:text-[#F3F2EE]">
                    {form.namaSekolah || 'NAMA SEKOLAH'}
                  </p>
                  <p className="mt-1 text-xs text-[#4A4740] dark:text-[#D5D2CA]">
                    {formattedAddressLine || 'Alamat sekolah belum dilengkapi'}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                    {[
                      form.npsn ? `NPSN: ${form.npsn}` : '',
                      form.telepon ? `Telp: ${form.telepon}` : '',
                      form.emailSekolah ? `Email: ${form.emailSekolah}` : '',
                      form.website || '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
              </div>
            </>
          )}

          {activeTab === 'kepsek' && (
            <>
              <div className="border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-4">
                <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Identitas Kepala Sekolah
                </h2>
                <p className="mt-0.5 text-xs text-[#6B675F] dark:text-[#A09C92]">
                  Data penandatangan resmi rapor, surat keputusan, dan ijazah siswa
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className="md:col-span-2">
                  <label className={labelBaseClass}>Nama Lengkap Kepala Sekolah &amp; Gelar</label>
                  <input
                    type="text"
                    value={form.namaKepalaSekolah}
                    disabled={!isAdmin}
                    onChange={(e) => updateField('namaKepalaSekolah', e.target.value)}
                    placeholder="Nama lengkap beserta gelar akademik"
                    className={inputBaseClass}
                  />
                </div>

                <div>
                  <label className={labelBaseClass}>NIP / NUPTK / NIY</label>
                  <input
                    type="text"
                    value={form.nipKepalaSekolah}
                    disabled={!isAdmin}
                    onChange={(e) => updateField('nipKepalaSekolah', e.target.value)}
                    className={`${inputBaseClass} tabular-nums`}
                  />
                </div>

                <div>
                  <label className={labelBaseClass}>No. SK Pengangkatan</label>
                  <input
                    type="text"
                    value={form.noSkKepalaSekolah}
                    disabled={!isAdmin}
                    onChange={(e) => updateField('noSkKepalaSekolah', e.target.value)}
                    className={`${inputBaseClass} tabular-nums`}
                  />
                </div>

                <div>
                  <label className={labelBaseClass}>Tanggal Mulai Menjabat</label>
                  <input
                    type="date"
                    value={form.tanggalMulaiMenjabat}
                    disabled={!isAdmin}
                    onChange={(e) => updateField('tanggalMulaiMenjabat', e.target.value)}
                    className={`${inputBaseClass} tabular-nums`}
                  />
                </div>

                <div>
                  <label className={labelBaseClass}>Email Kepala Sekolah</label>
                  <input
                    type="email"
                    value={form.emailKepalaSekolah}
                    disabled={!isAdmin}
                    onChange={(e) => updateField('emailKepalaSekolah', e.target.value)}
                    className={inputBaseClass}
                  />
                </div>

                <div>
                  <label className={labelBaseClass}>No. Telepon / WhatsApp</label>
                  <input
                    type="text"
                    value={form.teleponKepalaSekolah}
                    disabled={!isAdmin}
                    onChange={(e) => updateField('teleponKepalaSekolah', e.target.value)}
                    className={`${inputBaseClass} tabular-nums`}
                  />
                </div>
              </div>

              <div className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6B675F] dark:text-[#A09C92]">
                    Pratinjau Pengesahan Rapor
                  </p>
                  <p className="mt-1 text-xs text-[#4A4740] dark:text-[#D5D2CA]">
                    {form.kotaKabupaten || 'Kota'}, sesuai tanggal pembagian rapor TA{' '}
                    {settings.academicYear} ({settings.activeSemester})
                  </p>
                </div>
                <div className="text-left sm:text-right">
                  <p className="text-xs text-[#4A4740] dark:text-[#D5D2CA]">Kepala {form.jenjangPendidikan || 'Sekolah'},</p>
                  <p className="mt-4 text-sm font-bold text-[#1C1B18] dark:text-[#F3F2EE] underline decoration-[#D6D3CB] underline-offset-4">
                    {form.namaKepalaSekolah || 'Belum diisi'}
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                    NIY/NIP: {form.nipKepalaSekolah || '-'}
                  </p>
                </div>
              </div>
            </>
          )}

          {activeTab === 'fase' && (
            <>
              <div className="border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-4">
                <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Fase &amp; Level Aktif
                </h2>
                <p className="mt-0.5 text-xs text-[#6B675F] dark:text-[#A09C92]">
                  Konfigurasi fase kurikulum nasional, tingkat kelas aktif, dan sistem pembelajaran
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div>
                  <label className={labelBaseClass}>Fase Kurikulum Aktif</label>
                  <input
                    type="text"
                    value={form.faseKurikulumAktif}
                    disabled={!isAdmin}
                    onChange={(e) => updateField('faseKurikulumAktif', e.target.value)}
                    placeholder="Contoh: Fase E (Kelas X) & Fase F (Kelas XI–XII)"
                    className={inputBaseClass}
                  />
                </div>

                <div>
                  <label className={labelBaseClass}>Level / Tingkat Aktif</label>
                  <input
                    type="text"
                    value={form.levelTingkatAktif}
                    disabled={!isAdmin}
                    onChange={(e) => updateField('levelTingkatAktif', e.target.value)}
                    placeholder="Contoh: Kelas 10, Kelas 11, Kelas 12"
                    className={inputBaseClass}
                  />
                </div>

                <div>
                  <label className={labelBaseClass}>Program / Peminatan</label>
                  <input
                    type="text"
                    value={form.programPeminatan}
                    disabled={!isAdmin}
                    onChange={(e) => updateField('programPeminatan', e.target.value)}
                    placeholder="Contoh: Sekolah Alam, IPA, IPS"
                    className={inputBaseClass}
                  />
                </div>

                <div>
                  <label className={labelBaseClass}>Sistem Penyelenggaraan</label>
                  <input
                    type="text"
                    value={form.sistemPenyelenggaraan}
                    disabled={!isAdmin}
                    onChange={(e) => updateField('sistemPenyelenggaraan', e.target.value)}
                    placeholder="Contoh: Full Day School (5 Hari Belajar)"
                    className={inputBaseClass}
                  />
                </div>

                <div className="md:col-span-2">
                  <label className={labelBaseClass}>Bahasa Pengantar</label>
                  <input
                    type="text"
                    value={form.bahasaPengantar}
                    disabled={!isAdmin}
                    onChange={(e) => updateField('bahasaPengantar', e.target.value)}
                    placeholder="Contoh: Bahasa Indonesia, Bahasa Inggris & Bahasa Arab"
                    className={inputBaseClass}
                  />
                </div>

                <div className="md:col-span-3">
                  <label className={labelBaseClass}>Catatan Konfigurasi Akademik</label>
                  <textarea
                    rows={3}
                    value={form.catatanKonfigurasi}
                    disabled={!isAdmin}
                    onChange={(e) => updateField('catatanKonfigurasi', e.target.value)}
                    placeholder="Ringkasan kekhasan program pembelajaran lembaga..."
                    className={inputBaseClass}
                  />
                </div>
              </div>
            </>
          )}
        </form>
      </div>

      {/* Print-only Full Institutional Profile Document */}
      <div className="hidden print:block space-y-6 p-6 text-[#1C1B18] dark:text-[#F3F2EE]">
        <div className="border-b-2 border-[#1C1B18] dark:border-[#E8E6DF] pb-4 text-center">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#4A4740] dark:text-[#D5D2CA]">
            {form.namaYayasan}
          </p>
          <h1 className="mt-1 text-xl font-bold uppercase">{form.namaSekolah}</h1>
          <p className="mt-1 text-xs">{formattedAddressLine}</p>
          <p className="mt-0.5 text-[11px] tabular-nums">
            NPSN: {form.npsn || '-'} · Akreditasi: {form.akreditasi || '-'} · Telp:{' '}
            {form.telepon || '-'} · Email: {form.emailSekolah || '-'}
          </p>
        </div>

        <h2 className="text-center text-sm font-bold uppercase tracking-wide">
          Lembar Profil Lembaga Pendidikan
        </h2>

        <div className="grid grid-cols-2 gap-4 text-xs">
          <div className="rounded border border-[#D6D3CB] dark:border-[#3A3833] p-3 space-y-1.5">
            <p className="font-bold uppercase text-[#4A4740] dark:text-[#D5D2CA]">1. Identitas Sekolah</p>
            <p>Jenjang: {form.jenjangPendidikan}</p>
            <p>Kurikulum: {form.kurikulum}</p>
            <p>Status: {form.statusSekolah}</p>
            <p>Motto: {form.mottoSekolah || '-'}</p>
          </div>
          <div className="rounded border border-[#D6D3CB] dark:border-[#3A3833] p-3 space-y-1.5">
            <p className="font-bold uppercase text-[#4A4740] dark:text-[#D5D2CA]">2. Dokumen Legal</p>
            <p className="tabular-nums">SK Pendirian: {form.noSkPendirian || '-'}</p>
            <p className="tabular-nums">SK Izin Operasional: {form.noSkIzinOperasional || '-'}</p>
            <p className="tabular-nums">Sertifikat Akreditasi: {form.noSertifikatAkreditasi || '-'}</p>
            <p className="tabular-nums">NPWP: {form.npwpLembaga || '-'}</p>
          </div>
          <div className="rounded border border-[#D6D3CB] dark:border-[#3A3833] p-3 space-y-1.5">
            <p className="font-bold uppercase text-[#4A4740] dark:text-[#D5D2CA]">3. Kepala Sekolah</p>
            <p>Nama: {form.namaKepalaSekolah || '-'}</p>
            <p className="tabular-nums">NIP / NIY: {form.nipKepalaSekolah || '-'}</p>
            <p className="tabular-nums">SK Pengangkatan: {form.noSkKepalaSekolah || '-'}</p>
            <p>Email / Telp: {form.emailKepalaSekolah || '-'} / {form.teleponKepalaSekolah || '-'}</p>
          </div>
          <div className="rounded border border-[#D6D3CB] dark:border-[#3A3833] p-3 space-y-1.5">
            <p className="font-bold uppercase text-[#4A4740] dark:text-[#D5D2CA]">4. Fase &amp; Level Aktif</p>
            <p>Fase Aktif: {form.faseKurikulumAktif || '-'}</p>
            <p>Level Aktif: {form.levelTingkatAktif || '-'}</p>
            <p>Program: {form.programPeminatan || '-'}</p>
            <p>Penyelenggaraan: {form.sistemPenyelenggaraan || '-'}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
