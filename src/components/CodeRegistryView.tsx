import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  Copy,
  Download,
  Hash,
  Printer,
  Search,
  Sparkles,
} from 'lucide-react';
import { PrintConfidentialityFooter } from './SecurityIndicators';
import { triggerFileDownload } from '../utils/formatters';
import { triggerSafeA4Print } from '../utils/printCoordinator';
import { buildConfidentialCsv } from '../utils/security';
import type { AcademicPeriod, PageId, PortalState } from '../types/portal';

interface CodeRegistryViewProps {
  portal: PortalState;
  selectedPeriod: AcademicPeriod;
  onNavigate: (page: PageId) => void;
}

type CodeModuleKey =
  | 'Semua'
  | 'MoU / Kerja Sama'
  | 'Jadwal Kegiatan'
  | 'Program Kegiatan'
  | 'Data Pelajaran'
  | 'Data Ekskul'
  | 'Data Kompetisi'
  | 'Data OSIS'
  | 'Pelatihan Guru'
  | 'Rapat Guru'
  | 'Data MGMP'
  | 'Bimbingan Konseling'
  | 'Data Ujian'
  | 'Data PM'
  | 'Data Kampus'
  | 'Presentasi Kampus'
  | 'Data OPD'
  | 'Data Pindahan'
  | 'Unduh Arsip'
  | 'Legalitas Profil';

interface UnifiedCodeEntry {
  id: string;
  kode: string;
  jenisKode: string;
  modulSumber: Exclude<CodeModuleKey, 'Semua'>;
  sourcePage: PageId;
  namaItem: string;
  detail: string;
  periodeLabel: string;
  tahunAjaran?: string;
  semester?: 'Ganjil' | 'Genap';
  status: string;
  tanggalUrut: string;
}

interface NextCodeSuggestion {
  modul: Exclude<CodeModuleKey, 'Semua'>;
  sourcePage: PageId;
  prefixLabel: string;
  totalCount: number;
  lastCode: string;
  nextCode: string;
}

const MODULE_OPTIONS: CodeModuleKey[] = [
  'Semua',
  'MoU / Kerja Sama',
  'Jadwal Kegiatan',
  'Program Kegiatan',
  'Data Pelajaran',
  'Data Ekskul',
  'Data Kompetisi',
  'Data OSIS',
  'Pelatihan Guru',
  'Rapat Guru',
  'Data MGMP',
  'Bimbingan Konseling',
  'Data Ujian',
  'Data PM',
  'Data Kampus',
  'Presentasi Kampus',
  'Data OPD',
  'Data Pindahan',
  'Unduh Arsip',
  'Legalitas Profil',
];

function computeNextSequentialCode(codes: string[], fallback: string): { last: string; next: string } {
  const valid = codes.map((c) => c.trim()).filter(Boolean);
  if (valid.length === 0) {
    return { last: '-', next: fallback };
  }
  const sorted = [...valid].sort((a, b) => a.localeCompare(b, 'id', { numeric: true }));
  const last = sorted[sorted.length - 1];
  const match = last.match(/^(.*?)(\d+)([^\d]*)$/);
  if (!match) {
    return { last, next: fallback };
  }
  const [, prefix, numStr, suffix] = match;
  const nextNum = String(Number(numStr) + 1).padStart(numStr.length, '0');
  return { last, next: `${prefix}${nextNum}${suffix}` };
}

export function CodeRegistryView({
  portal,
  selectedPeriod,
  onNavigate,
}: CodeRegistryViewProps) {
  const [search, setSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState<CodeModuleKey>('Semua');
  const [periodScope, setPeriodScope] = useState<'semua' | 'aktif'>('semua');
  const [auditFilter, setAuditFilter] = useState<'semua' | 'duplikat' | 'kosong'>('semua');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const allEntries = useMemo<UnifiedCodeEntry[]>(() => {
    const items: UnifiedCodeEntry[] = [];

    // 1. Kerja Sama / MoU
    for (const p of portal.partnerships || []) {
      items.push({
        id: `mou-${p.id}`,
        kode: p.kodeMoU?.trim() || '',
        jenisKode: 'Nomor MoU',
        modulSumber: 'MoU / Kerja Sama',
        sourcePage: 'data-kerja-sama',
        namaItem: p.namaMitra,
        detail: `${p.jenisKerjaSama} · ${p.kategoriInstansi} · Berlaku ${p.periodeBerlaku}`,
        periodeLabel: p.periodeBerlaku || 'Lintas Periode',
        status: p.status,
        tanggalUrut: p.createdAt || '',
      });
    }

    // 2. Jadwal Kegiatan
    for (const a of portal.activities || []) {
      items.push({
        id: `act-${a.id}`,
        kode: a.kode?.trim() || '',
        jenisKode: 'Kode Kegiatan',
        modulSumber: 'Jadwal Kegiatan',
        sourcePage: 'tabel-kegiatan',
        namaItem: a.nama,
        detail: `${a.kategori} · Pembina: ${a.pembina}`,
        periodeLabel: `TA ${a.tahunAjaran} · ${a.semester}`,
        tahunAjaran: a.tahunAjaran,
        semester: a.semester,
        status: a.status,
        tanggalUrut: a.tanggalMulai || '',
      });
    }

    // 2b. Data Program Kegiatan
    for (const prg of portal.programActivities || []) {
      items.push({
        id: `prg-${prg.id}`,
        kode: prg.kode?.trim() || '',
        jenisKode: 'Kode Program Kegiatan',
        modulSumber: 'Program Kegiatan',
        sourcePage: 'program-kegiatan',
        namaItem: prg.namaProgram,
        detail: `${prg.siklusProgram} · Divisi ${prg.divisi} · ${prg.penanggungJawab}`,
        periodeLabel: `TA ${prg.tahunAjaran} · ${prg.semester}`,
        tahunAjaran: prg.tahunAjaran,
        semester: prg.semester,
        status: prg.status,
        tanggalUrut: prg.createdAt || '',
      });
    }

    // 3. Data Pelajaran
    for (const s of portal.subjects || []) {
      items.push({
        id: `subj-${s.id}`,
        kode: s.kode?.trim() || '',
        jenisKode: 'Kode Mapel',
        modulSumber: 'Data Pelajaran',
        sourcePage: 'data-pelajaran',
        namaItem: s.namaPelajaran,
        detail: `${s.kelompok} · ${s.tingkat} · ${s.guruPengampu}`,
        periodeLabel: 'Kurikulum Tetap',
        status: `${s.jpPerMinggu} JP`,
        tanggalUrut: s.createdAt || '',
      });
    }

    // 4. Data Ekstrakurikuler
    for (const e of portal.extracurriculars || []) {
      items.push({
        id: `eks-${e.id}`,
        kode: e.kode?.trim() || '',
        jenisKode: 'Kode Ekskul',
        modulSumber: 'Data Ekskul',
        sourcePage: 'data-ekskul',
        namaItem: e.namaEkskul,
        detail: `${e.bidang} · Pembina: ${e.pembina}`,
        periodeLabel: `${e.jadwalHari} · ${e.waktu}`,
        status: e.status,
        tanggalUrut: e.createdAt || '',
      });
    }

    // 5. Data Kompetisi
    for (const c of portal.competitions || []) {
      items.push({
        id: `kmp-${c.id}`,
        kode: c.kode?.trim() || '',
        jenisKode: 'Kode Kompetisi',
        modulSumber: 'Data Kompetisi',
        sourcePage: 'data-kompetisi',
        namaItem: c.namaKompetisi,
        detail: `${c.lingkup} · ${c.tingkat} · ${c.penyelenggara}`,
        periodeLabel: c.tanggalPelaksanaan || 'Terjadwal',
        status: c.status,
        tanggalUrut: c.tanggalPelaksanaan || '',
      });
    }

    // 6. Data OSIS
    for (const o of portal.osisMembers || []) {
      items.push({
        id: `osis-${o.id}`,
        kode: o.kode?.trim() || '',
        jenisKode: 'Kode Pengurus OSIS',
        modulSumber: 'Data OSIS',
        sourcePage: 'data-osis',
        namaItem: `${o.namaSiswa} (${o.jabatan})`,
        detail: `${o.sekbid} · ${o.kelas}`,
        periodeLabel: `Periode ${o.periode}`,
        status: o.status,
        tanggalUrut: o.createdAt || '',
      });
    }

    // 7. Data Pelatihan Guru
    for (const t of portal.teacherTrainings || []) {
      items.push({
        id: `plt-${t.id}`,
        kode: t.kode?.trim() || '',
        jenisKode: 'Kode Pelatihan',
        modulSumber: 'Pelatihan Guru',
        sourcePage: 'data-pelatihan-guru',
        namaItem: t.namaPelatihan,
        detail: `${t.kategori} · ${t.penyelenggara}`,
        periodeLabel: `TA ${t.tahunAjaran} · ${t.semester}`,
        tahunAjaran: t.tahunAjaran,
        semester: t.semester,
        status: t.status,
        tanggalUrut: t.tanggalMulai || '',
      });
    }

    // 8. Data Rapat Guru
    for (const m of portal.teacherMeetings || []) {
      items.push({
        id: `rpt-${m.id}`,
        kode: m.kode?.trim() || '',
        jenisKode: 'Kode Rapat',
        modulSumber: 'Rapat Guru',
        sourcePage: 'data-rapat-guru',
        namaItem: m.judulRapat,
        detail: `${m.jenisRapat} · Pimpinan: ${m.pimpinanRapat}`,
        periodeLabel: `TA ${m.tahunAjaran} · ${m.semester}`,
        tahunAjaran: m.tahunAjaran,
        semester: m.semester,
        status: m.status,
        tanggalUrut: m.tanggal || '',
      });
    }

    // 8b. Data MGMP
    for (const mg of portal.mgmpGroups || []) {
      items.push({
        id: `mgmp-${mg.id}`,
        kode: mg.kode?.trim() || '',
        jenisKode: 'Kode Forum MGMP',
        modulSumber: 'Data MGMP',
        sourcePage: 'data-mgmp',
        namaItem: mg.namaMgmp,
        detail: `${mg.mataPelajaran} · Ketua: ${mg.ketuaNama}`,
        periodeLabel: mg.tingkatWilayah,
        status: mg.status,
        tanggalUrut: mg.tanggalAgendaTerdekat || '',
      });
    }

    // 8c. Bimbingan Konseling (Pengajuan, Catatan Konsultasi, Data Kampus, Program BK)
    for (const req of portal.counselingRequests || []) {
      items.push({
        id: `bkreq-${req.id}`,
        kode: req.kode?.trim() || '',
        jenisKode: 'Pengajuan Konseling',
        modulSumber: 'Bimbingan Konseling',
        sourcePage: 'bimbingan-konseling',
        namaItem: `${req.namaSiswa} · ${req.judulKeluhan}`,
        detail: `${req.topik} · ${req.kelas} · ${req.konselorTujuan}`,
        periodeLabel: `TA ${req.tahunAjaran} · ${req.semester}`,
        tahunAjaran: req.tahunAjaran,
        semester: req.semester,
        status: req.status,
        tanggalUrut: req.tanggalPilihan || '',
      });
    }

    for (const note of portal.counselingNotes || []) {
      items.push({
        id: `bknote-${note.id}`,
        kode: note.kode?.trim() || '',
        jenisKode: 'Catatan Konsultasi BK',
        modulSumber: 'Bimbingan Konseling',
        sourcePage: 'bimbingan-konseling',
        namaItem: `${note.namaSiswa} · ${note.keluhanUtama}`,
        detail: `${note.jenisLayanan} · ${note.kelas} · ${note.konselor}`,
        periodeLabel: `TA ${note.tahunAjaran} · ${note.semester}`,
        tahunAjaran: note.tahunAjaran,
        semester: note.semester,
        status: note.status,
        tanggalUrut: note.tanggal || '',
      });
    }

    for (const camp of portal.campusDirectory || []) {
      items.push({
        id: `bkcamp-${camp.id}`,
        kode: camp.kode?.trim() || '',
        jenisKode: 'Kode Direktori Kampus',
        modulSumber: 'Data Kampus',
        sourcePage: 'data-kampus',
        namaItem: `${camp.singkatan} · ${camp.namaKampus}`,
        detail: `${camp.jenis} · ${camp.kotaProvinsi} · Akreditasi ${camp.akreditasi}`,
        periodeLabel: camp.jalurMasuk || 'PMB Kampus',
        status: 'Aktif',
        tanggalUrut: camp.createdAt || '',
      });
    }

    for (const prk of portal.campusPresentations || []) {
      items.push({
        id: `prk-${prk.id}`,
        kode: prk.kode?.trim() || '',
        jenisKode: 'Kode Presentasi Kampus',
        modulSumber: 'Presentasi Kampus',
        sourcePage: 'presentasi-kampus',
        namaItem: `${prk.namaSiswa} · ${prk.kampusTujuan}`,
        detail: `${prk.kelas} · ${prk.programStudiTujuan} · ${prk.jalurTarget}`,
        periodeLabel: `TA ${prk.tahunAjaran}`,
        tahunAjaran: prk.tahunAjaran,
        status: prk.statusPresentasi,
        tanggalUrut: prk.tanggalPresentasi || '',
      });
    }

    for (const prg of portal.bkPrograms || []) {
      items.push({
        id: `bkprg-${prg.id}`,
        kode: prg.kode?.trim() || '',
        jenisKode: 'Kode Program Layanan BK',
        modulSumber: 'Bimbingan Konseling',
        sourcePage: 'bimbingan-konseling',
        namaItem: prg.judul,
        detail: `${prg.jenis} · ${prg.sasaran} · ${prg.penanggungJawab}`,
        periodeLabel: prg.tanggalAtauJadwal,
        status: prg.status,
        tanggalUrut: prg.createdAt || '',
      });
    }

    // 8d. Data Ujian (Ujian Sekolah & Ujian Dinas)
    for (const ex of portal.exams || []) {
      items.push({
        id: `exm-${ex.id}`,
        kode: ex.kode?.trim() || '',
        jenisKode: `Kode ${ex.kelompok}`,
        modulSumber: 'Data Ujian',
        sourcePage: 'data-ujian',
        namaItem: ex.namaUjian,
        detail: `${ex.jenisUjian} · ${ex.sasaranPeserta} · ${ex.penyelenggara}`,
        periodeLabel: `TA ${ex.tahunAjaran} · ${ex.semester}`,
        tahunAjaran: ex.tahunAjaran,
        semester: ex.semester,
        status: ex.status,
        tanggalUrut: ex.tanggalMulai || '',
      });
    }

    // 8e. Data PM (Jadwal Pemantapan Materi — Bimbel Ruangguru)
    for (const pms of portal.pmSessions || []) {
      items.push({
        id: `pms-${pms.id}`,
        kode: pms.kode?.trim() || '',
        jenisKode: 'Kode Jadwal PM',
        modulSumber: 'Data PM',
        sourcePage: 'data-pm',
        namaItem: pms.mataPelajaran || pms.judulSesi,
        detail: `${pms.mitraLuar} · ${pms.fasilitatorMitra} · ${pms.sasaranKelas}`,
        periodeLabel: `TA ${pms.tahunAjaran} · ${pms.semester}`,
        tahunAjaran: pms.tahunAjaran,
        semester: pms.semester,
        status: pms.status,
        tanggalUrut: pms.tanggal || '',
      });
    }

    // 8f. Data OPD (Calon Siswa SMA IAS Al-Jannah)
    for (const opd of portal.opdApplicants || []) {
      items.push({
        id: `opd-${opd.id}`,
        kode: opd.kode?.trim() || '',
        jenisKode: 'Kode Pendaftar OPD',
        modulSumber: 'Data OPD',
        sourcePage: 'data-opd',
        namaItem: opd.namaCalonSiswa,
        detail: `${opd.asalSmp} · ${opd.jalurPendaftaran}`,
        periodeLabel: `TA ${opd.tahunAjaran}`,
        tahunAjaran: opd.tahunAjaran,
        status: opd.statusKeputusan,
        tanggalUrut: opd.tanggalOpd || '',
      });
    }

    // 8g. Data Pindahan (Mutasi Siswa Masuk & Keluar)
    for (const tr of portal.studentTransfers || []) {
      items.push({
        id: `pdh-${tr.id}`,
        kode: tr.kode?.trim() || '',
        jenisKode: 'Kode Pindahan Siswa',
        modulSumber: 'Data Pindahan',
        sourcePage: 'data-pindahan',
        namaItem: tr.namaSiswa,
        detail: `${tr.jenis} · Kelas ${tr.masukKeKelas} · ${tr.jenis === 'Masuk' ? tr.asalSekolah : tr.tujuanSekolah}`,
        periodeLabel: `TA ${tr.tahunAjaran}`,
        tahunAjaran: tr.tahunAjaran,
        status: tr.status,
        tanggalUrut: tr.tanggalPindah || '',
      });
    }

    // 9. Unduh Arsip & Surat Resmi
    for (const ar of portal.archives || []) {
      items.push({
        id: `ars-${ar.id}`,
        kode: ar.kode?.trim() || '',
        jenisKode: 'Kode Arsip / Surat',
        modulSumber: 'Unduh Arsip',
        sourcePage: 'unduh-arsip',
        namaItem: ar.judul,
        detail: `${ar.kategori} · Penerbit: ${ar.penerbit}`,
        periodeLabel: `TA ${ar.tahunAjaran} · ${ar.semester}`,
        tahunAjaran: ar.tahunAjaran,
        semester: ar.semester,
        status: ar.tanggalTerbit,
        tanggalUrut: ar.tanggalTerbit || '',
      });
    }

    // 10. Nomor SK & Legalitas Profil Sekolah
    const sp = portal.settings.schoolProfile;
    if (sp) {
      const legalRows: {
        key: string;
        kode: string;
        jenisKode: string;
        namaItem: string;
        detail: string;
        status: string;
      }[] = [
        {
          key: 'npsn',
          kode: sp.npsn?.trim() || '',
          jenisKode: 'NPSN Lembaga',
          namaItem: sp.namaSekolah || portal.settings.schoolName,
          detail: `${sp.jenjangPendidikan} · ${sp.namaYayasan}`,
          status: `Akreditasi ${sp.akreditasi || '-'}`,
        },
        {
          key: 'sk-pendirian',
          kode: sp.noSkPendirian?.trim() || '',
          jenisKode: 'SK Pendirian',
          namaItem: 'SK Pendirian Sekolah',
          detail: `${sp.statusSekolah} · ${sp.namaYayasan}`,
          status: sp.tanggalSkPendirian || 'Tercatat',
        },
        {
          key: 'sk-izin',
          kode: sp.noSkIzinOperasional?.trim() || '',
          jenisKode: 'SK Izin Operasional',
          namaItem: 'SK Izin Operasional Dinas Pendidikan',
          detail: sp.namaSekolah || portal.settings.schoolName,
          status: sp.tanggalSkIzinOperasional || 'Tercatat',
        },
        {
          key: 'sertifikat-akreditasi',
          kode: sp.noSertifikatAkreditasi?.trim() || '',
          jenisKode: 'Sertifikat Akreditasi',
          namaItem: 'Sertifikat Akreditasi BAN-SM / BAN-PDM',
          detail: `Peringkat Akreditasi ${sp.akreditasi || '-'}`,
          status: 'Berlaku',
        },
        {
          key: 'sk-kepsek',
          kode: sp.noSkKepalaSekolah?.trim() || '',
          jenisKode: 'SK Kepala Sekolah',
          namaItem: sp.namaKepalaSekolah || 'Kepala Sekolah',
          detail: `NIP/NIY: ${sp.nipKepalaSekolah || '-'}`,
          status: sp.tanggalMulaiMenjabat ? `Mulai ${sp.tanggalMulaiMenjabat}` : 'Aktif',
        },
        {
          key: 'npwp',
          kode: sp.npwpLembaga?.trim() || '',
          jenisKode: 'NPWP Lembaga',
          namaItem: sp.namaYayasan || 'NPWP Lembaga',
          detail: 'Nomor Pokok Wajib Pajak Sekolah / Yayasan',
          status: 'Terdaftar',
        },
      ];

      for (const row of legalRows) {
        items.push({
          id: `prof-${row.key}`,
          kode: row.kode,
          jenisKode: row.jenisKode,
          modulSumber: 'Legalitas Profil',
          sourcePage: 'profil-sekolah',
          namaItem: row.namaItem,
          detail: row.detail,
          periodeLabel: 'Identitas Lembaga',
          status: row.status,
          tanggalUrut: '',
        });
      }
    }

    return items;
  }, [portal]);

  // Period-filtered view before module/search/audit filters
  const periodFilteredEntries = useMemo(() => {
    if (periodScope === 'semua') return allEntries;
    return allEntries.filter((entry) => {
      if (!entry.tahunAjaran) return true;
      return (
        entry.tahunAjaran === selectedPeriod.tahunAjaran &&
        entry.semester === selectedPeriod.semester
      );
    });
  }, [allEntries, periodScope, selectedPeriod]);

  // Duplicate detection across active scope
  const duplicateCodeSet = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of periodFilteredEntries) {
      const norm = item.kode.trim().toUpperCase();
      if (!norm) continue;
      counts.set(norm, (counts.get(norm) || 0) + 1);
    }
    const dups = new Set<string>();
    for (const [code, count] of counts.entries()) {
      if (count > 1) dups.add(code);
    }
    return dups;
  }, [periodFilteredEntries]);

  const moduleCounts = useMemo(() => {
    const map = new Map<CodeModuleKey, number>();
    for (const m of MODULE_OPTIONS) map.set(m, 0);
    map.set('Semua', periodFilteredEntries.length);
    for (const entry of periodFilteredEntries) {
      map.set(entry.modulSumber, (map.get(entry.modulSumber) || 0) + 1);
    }
    return map;
  }, [periodFilteredEntries]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return periodFilteredEntries.filter((entry) => {
      if (moduleFilter !== 'Semua' && entry.modulSumber !== moduleFilter) return false;
      if (auditFilter === 'kosong' && entry.kode !== '') return false;
      if (auditFilter === 'duplikat') {
        const norm = entry.kode.trim().toUpperCase();
        if (!norm || !duplicateCodeSet.has(norm)) return false;
      }
      if (!q) return true;
      return (
        entry.kode.toLowerCase().includes(q) ||
        entry.namaItem.toLowerCase().includes(q) ||
        entry.modulSumber.toLowerCase().includes(q) ||
        entry.jenisKode.toLowerCase().includes(q) ||
        entry.detail.toLowerCase().includes(q) ||
        entry.periodeLabel.toLowerCase().includes(q)
      );
    });
  }, [periodFilteredEntries, moduleFilter, auditFilter, search, duplicateCodeSet]);

  const summaryStats = useMemo(() => {
    const emptyCount = periodFilteredEntries.filter((e) => !e.kode).length;
    const mouCount = periodFilteredEntries.filter((e) => e.modulSumber === 'MoU / Kerja Sama').length;
    return {
      total: periodFilteredEntries.length,
      mouCount,
      duplicateCount: duplicateCodeSet.size,
      emptyCount,
    };
  }, [periodFilteredEntries, duplicateCodeSet]);

  const nextSuggestions = useMemo<NextCodeSuggestion[]>(() => {
    const byMod = (mod: Exclude<CodeModuleKey, 'Semua'>) =>
      allEntries.filter((e) => e.modulSumber === mod).map((e) => e.kode);

    const defs: {
      modul: Exclude<CodeModuleKey, 'Semua'>;
      sourcePage: PageId;
      prefixLabel: string;
      fallback: string;
    }[] = [
      {
        modul: 'MoU / Kerja Sama',
        sourcePage: 'data-kerja-sama',
        prefixLabel: 'Nomor MoU',
        fallback: `MoU-AJ/${new Date().getFullYear()}/001`,
      },
      {
        modul: 'Jadwal Kegiatan',
        sourcePage: 'tabel-kegiatan',
        prefixLabel: 'Kode Kegiatan',
        fallback: 'KGT-2601',
      },
      {
        modul: 'Program Kegiatan',
        sourcePage: 'program-kegiatan',
        prefixLabel: 'Kode Program Kegiatan',
        fallback: 'PRG-HR-01',
      },
      {
        modul: 'Pelatihan Guru',
        sourcePage: 'data-pelatihan-guru',
        prefixLabel: 'Kode Pelatihan',
        fallback: `PLT-${new Date().getFullYear()}-01`,
      },
      {
        modul: 'Rapat Guru',
        sourcePage: 'data-rapat-guru',
        prefixLabel: 'Kode Rapat',
        fallback: `RPT-${new Date().getFullYear()}-01`,
      },
      {
        modul: 'Data MGMP',
        sourcePage: 'data-mgmp',
        prefixLabel: 'Kode MGMP',
        fallback: 'MGMP-01',
      },
      {
        modul: 'Bimbingan Konseling',
        sourcePage: 'bimbingan-konseling',
        prefixLabel: 'Catatan Konsultasi BK',
        fallback: `BK-${new Date().getFullYear()}-01`,
      },
      {
        modul: 'Data Ujian',
        sourcePage: 'data-ujian',
        prefixLabel: 'Kode Ujian',
        fallback: `UJN-${new Date().getFullYear().toString().slice(-2)}01`,
      },
      {
        modul: 'Data PM',
        sourcePage: 'data-pm',
        prefixLabel: 'Kode Jadwal PM',
        fallback: `PM-${new Date().getFullYear().toString().slice(-2)}01`,
      },
      {
        modul: 'Data Kampus',
        sourcePage: 'data-kampus',
        prefixLabel: 'Kode Kampus',
        fallback: 'PT-01',
      },
      {
        modul: 'Presentasi Kampus',
        sourcePage: 'presentasi-kampus',
        prefixLabel: 'Kode Presentasi Kampus',
        fallback: 'PRK-2601',
      },
      {
        modul: 'Data OPD',
        sourcePage: 'data-opd',
        prefixLabel: 'Kode Pendaftar OPD',
        fallback: 'OPD-2601',
      },
      {
        modul: 'Data Pindahan',
        sourcePage: 'data-pindahan',
        prefixLabel: 'Kode Pindahan Siswa',
        fallback: 'PDH-2601',
      },
      {
        modul: 'Data Ekskul',
        sourcePage: 'data-ekskul',
        prefixLabel: 'Kode Ekskul',
        fallback: 'EKS-01',
      },
      {
        modul: 'Data OSIS',
        sourcePage: 'data-osis',
        prefixLabel: 'Kode OSIS',
        fallback: 'OSIS-01',
      },
    ];

    return defs.map((def) => {
      const rawCodes = byMod(def.modul);
      const codes =
        def.modul === 'Bimbingan Konseling'
          ? rawCodes.filter((c) => /^BK-/i.test(c))
          : def.modul === 'Data PM'
            ? rawCodes.filter((c) => /^PM-/i.test(c))
            : rawCodes;
      const { last, next } = computeNextSequentialCode(codes, def.fallback);
      return {
        modul: def.modul,
        sourcePage: def.sourcePage,
        prefixLabel: def.prefixLabel,
        totalCount: rawCodes.length,
        lastCode: last,
        nextCode: next,
      };
    });
  }, [allEntries]);

  async function handleCopyCode(id: string, text: string) {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 1800);
    } catch {
      // Ignore clipboard failures in restricted frames
    }
  }

  function handleExportCsv() {
    const headers = [
      'Kode / Nomor',
      'Jenis Kode',
      'Menu Sumber',
      'Nama Data / Judul',
      'Rincian',
      'Periode',
      'Status',
    ];
    const rows = filteredEntries.map((row) => [
      row.kode || '(Kosong)',
      row.jenisKode,
      row.modulSumber,
      row.namaItem,
      row.detail,
      row.periodeLabel,
      row.status,
    ]);
    const csv = buildConfidentialCsv(headers, rows, {
      moduleName: 'Rekap Kode & Registrasi MoU',
      periodLabel:
        periodScope === 'aktif'
          ? `TA ${selectedPeriod.tahunAjaran} (${selectedPeriod.semester})`
          : 'Seluruh Periode',
    });
    triggerFileDownload(
      csv,
      `rekap-kode-mou-portal-${new Date().toISOString().slice(0, 10)}.csv`,
      'text/csv;charset=utf-8;'
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between print:hidden">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold tracking-tight text-[#1C1B18] dark:text-[#F3F2EE]">
            Menu Kode &amp; Registrasi MoU
          </h1>
          <p className="mt-1 text-sm text-[#6B675F] dark:text-[#A09C92]">
            Rekap otomatis seluruh kode modul, nomor MoU, nomor surat arsip, dan SK legalitas sekolah.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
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
            onClick={() => triggerSafeA4Print({ orientation: 'portrait' })}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] whitespace-nowrap shrink-0"
          >
            <Printer className="h-3.5 w-3.5" />
            Cetak Rekap Kode
          </button>
        </div>
      </div>

      {/* Print Header */}
      <div className="hidden print:block border-b-2 border-[#1C1B18] dark:border-[#E8E6DF] pb-3 text-center">
        <p className="text-xs font-semibold uppercase tracking-wider text-[#4A4740] dark:text-[#D5D2CA]">
          {portal.settings.schoolProfile?.namaYayasan || 'Lembaga Pendidikan'}
        </p>
        <h1 className="mt-0.5 text-lg font-bold uppercase text-[#1C1B18] dark:text-[#F3F2EE]">
          {portal.settings.schoolName}
        </h1>
        <p className="mt-1 text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
          Rekapitulasi Registrasi Kode Modul &amp; Nomor MoU ({periodScope === 'aktif' ? `TA ${selectedPeriod.tahunAjaran} ${selectedPeriod.semester}` : 'Seluruh Periode'})
        </p>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 print:hidden">
        <div className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4">
          <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Total Kode Terekap</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
            {summaryStats.total}
          </p>
          <p className="mt-1 text-[11px] text-[#6B675F] dark:text-[#A09C92]">Dari 13 sumber modul &amp; SK</p>
        </div>

        <div className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4">
          <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Nomor MoU Kemitraan</p>
          <p className="mt-1 font-mono text-2xl font-bold text-teal-700 dark:text-teal-400 tabular-nums">
            {summaryStats.mouCount}
          </p>
          <p className="mt-1 text-[11px] text-[#6B675F] dark:text-[#A09C92]">Terhubung ke Data Kerja Sama</p>
        </div>

        <div className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4">
          <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Indikasi Duplikat</p>
          <p
            className={`mt-1 font-mono text-2xl font-bold tabular-nums ${
              summaryStats.duplicateCount > 0 ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {summaryStats.duplicateCount}
          </p>
          <p className="mt-1 text-[11px] text-[#6B675F] dark:text-[#A09C92]">
            {summaryStats.duplicateCount > 0 ? 'Perlu pengecekan nomor ganda' : 'Semua kode unik'}
          </p>
        </div>

        <div className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4">
          <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Belum Bernomor / Kosong</p>
          <p
            className={`mt-1 font-mono text-2xl font-bold tabular-nums ${
              summaryStats.emptyCount > 0 ? 'text-rose-700 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {summaryStats.emptyCount}
          </p>
          <p className="mt-1 text-[11px] text-[#6B675F] dark:text-[#A09C92]">
            {summaryStats.emptyCount > 0 ? 'Klik Buka Menu untuk melengkapi' : 'Semua entri memiliki kode'}
          </p>
        </div>
      </div>

      {/* Saran Penomoran Berikutnya (Auto-Next Helper) */}
      <section className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4 sm:p-5 space-y-3 print:hidden">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-teal-700 dark:text-teal-400" />
            <h2 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              Rekomendasi Kode Berikutnya per Modul
            </h2>
          </div>
          <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">
            Dihitung otomatis dari nomor urut terakhir pada masing-masing menu
          </p>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {nextSuggestions.map((item) => {
            const copyKey = `next-${item.modul}`;
            const copied = copiedId === copyKey;
            return (
              <div
                key={item.modul}
                className="flex items-center justify-between gap-3 rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    {item.modul}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                    Terakhir: <span className="font-mono">{item.lastCode}</span> · {item.totalCount} entri
                  </p>
                  <p className="mt-1 font-mono text-xs font-bold text-teal-700 dark:text-teal-400 tabular-nums">
                    Saran: {item.nextCode}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleCopyCode(copyKey, item.nextCode)}
                    className="inline-flex items-center gap-1 rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1.5 text-[11px] font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap"
                    title={`Salin ${item.nextCode}`}
                  >
                    {copied ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-700 dark:text-emerald-400" />
                        Disalin
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        Salin
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate(item.sourcePage)}
                    className="rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] p-1.5 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
                    title={`Buka ${item.modul}`}
                    aria-label={`Buka ${item.modul}`}
                  >
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Toolbar: Search, Scope & Module Filters */}
      <section className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4 space-y-3 print:hidden">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B675F] dark:text-[#A09C92]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari kode, nomor MoU, nomor SK, nama kegiatan, mitra, mapel, atau surat..."
              className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] py-2 pl-9 pr-3 text-xs text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="flex items-center gap-1 rounded-lg bg-[#F4F3F0] dark:bg-[#252420] p-1">
              <button
                type="button"
                onClick={() => setPeriodScope('semua')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  periodScope === 'semua'
                    ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-xs'
                    : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
                }`}
              >
                Semua Periode
              </button>
              <button
                type="button"
                onClick={() => setPeriodScope('aktif')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  periodScope === 'aktif'
                    ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-xs'
                    : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
                }`}
              >
                TA {selectedPeriod.tahunAjaran} · {selectedPeriod.semester}
              </button>
            </div>

            <div className="flex items-center gap-1 rounded-lg bg-[#F4F3F0] dark:bg-[#252420] p-1">
              <button
                type="button"
                onClick={() => setAuditFilter('semua')}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  auditFilter === 'semua'
                    ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-xs'
                    : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
                }`}
              >
                Semua
              </button>
              <button
                type="button"
                onClick={() => setAuditFilter('duplikat')}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  auditFilter === 'duplikat'
                    ? 'bg-white dark:bg-[#1B1B18] text-amber-800 dark:text-amber-300 shadow-xs'
                    : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
                }`}
              >
                Duplikat ({summaryStats.duplicateCount})
              </button>
              <button
                type="button"
                onClick={() => setAuditFilter('kosong')}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  auditFilter === 'kosong'
                    ? 'bg-white dark:bg-[#1B1B18] text-rose-800 dark:text-rose-300 shadow-xs'
                    : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
                }`}
              >
                Kosong ({summaryStats.emptyCount})
              </button>
            </div>
          </div>
        </div>

        {/* Module Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-3">
          {MODULE_OPTIONS.map((mod) => {
            const count = moduleCounts.get(mod) || 0;
            const active = moduleFilter === mod;
            return (
              <button
                key={mod}
                type="button"
                onClick={() => setModuleFilter(mod)}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-[#1C1B18] dark:border-[#E8E6DF] bg-[#1C1B18] dark:bg-[#F3F2EE] text-white dark:text-[#181715]'
                    : 'border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] text-[#4A4740] dark:text-[#D5D2CA] hover:border-[#D6D3CB] dark:hover:border-[#4A4740] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
                }`}
              >
                <span>{mod}</span>
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    active ? 'text-white/80 dark:text-[#181715]/75' : 'text-[#6B675F] dark:text-[#A09C92]'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Code Registry Table */}
      <section className="overflow-hidden rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18]">
        <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] px-4 py-3 print:hidden">
          <div className="flex items-center gap-2 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
            <Hash className="h-3.5 w-3.5 text-[#6B675F] dark:text-[#A09C92]" />
            <span>
              Menampilkan <strong className="font-mono text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">{filteredEntries.length}</strong>{' '}
              dari {periodFilteredEntries.length} kode terdaftar
            </span>
          </div>
          {moduleFilter !== 'Semua' && (
            <button
              type="button"
              onClick={() => setModuleFilter('Semua')}
              className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline"
            >
              Tampilkan Semua Modul
            </button>
          )}
        </div>

        {filteredEntries.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-2">
            <p className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              Tidak ada kode atau nomor MoU yang cocok dengan filter saat ini
            </p>
            <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">
              Ubah kata kunci pencarian, periode, atau pilih filter modul lain untuk melihat seluruh rekap kode.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] text-[11px] font-semibold text-[#6B675F] dark:text-[#A09C92]">
                  <th className="px-4 py-3 whitespace-nowrap">Kode / Nomor MoU</th>
                  <th className="px-4 py-3 whitespace-nowrap">Menu Sumber &amp; Jenis</th>
                  <th className="px-4 py-3">Nama Data / Judul</th>
                  <th className="px-4 py-3 whitespace-nowrap">Periode &amp; Status</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap print:hidden">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27]">
                {filteredEntries.map((entry) => {
                  const norm = entry.kode.trim().toUpperCase();
                  const isDuplicate = Boolean(norm && duplicateCodeSet.has(norm));
                  const isEmpty = !entry.kode;
                  const copied = copiedId === entry.id;

                  return (
                    <tr
                      key={entry.id}
                      className="transition-colors hover:bg-[#FAF9F7]/80"
                    >
                      <td className="px-4 py-3 align-top whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span
                            className={`font-mono text-xs font-semibold tabular-nums ${
                              isEmpty
                                ? 'text-rose-700 dark:text-rose-400 italic'
                                : isDuplicate
                                  ? 'text-amber-800 dark:text-amber-300'
                                  : 'text-[#1C1B18] dark:text-[#F3F2EE]'
                            }`}
                          >
                            {entry.kode || '(Belum diisi)'}
                          </span>
                          {isDuplicate && (
                            <span
                              title="Kode terdeteksi ganda di lebih dari satu entri"
                              className="inline-flex items-center gap-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-400"
                            >
                              <AlertTriangle className="h-3 w-3" />
                              Ganda
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3 align-top whitespace-nowrap">
                        <p className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">{entry.modulSumber}</p>
                        <p className="mt-0.5 text-[11px] text-[#6B675F] dark:text-[#A09C92]">{entry.jenisKode}</p>
                      </td>

                      <td className="px-4 py-3 align-top min-w-[240px]">
                        <p className="font-medium text-[#1C1B18] dark:text-[#F3F2EE]">{entry.namaItem}</p>
                        <p className="mt-0.5 text-[11px] text-[#6B675F] dark:text-[#A09C92]">{entry.detail}</p>
                      </td>

                      <td className="px-4 py-3 align-top whitespace-nowrap">
                        <p className="text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">{entry.periodeLabel}</p>
                        <p className="mt-0.5 text-[11px] font-medium text-teal-700 dark:text-teal-400 tabular-nums">
                          {entry.status}
                        </p>
                      </td>

                      <td className="px-4 py-3 align-top text-right whitespace-nowrap print:hidden">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {entry.kode && (
                            <button
                              type="button"
                              onClick={() => void handleCopyCode(entry.id, entry.kode)}
                              className="inline-flex items-center gap-1 rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-[11px] font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
                              title={`Salin ${entry.kode}`}
                            >
                              {copied ? (
                                <>
                                  <Check className="h-3 w-3 text-emerald-700 dark:text-emerald-400" />
                                  Disalin
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" />
                                  Salin
                                </>
                              )}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onNavigate(entry.sourcePage)}
                            className="inline-flex items-center gap-1 rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1 text-[11px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                          >
                            Buka Menu
                            <ArrowUpRight className="h-3 w-3" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <PrintConfidentialityFooter
        schoolName={portal.settings.schoolName}
        moduleLabel="Rekap Kode & Registrasi MoU"
        periodLabel={
          periodScope === 'aktif'
            ? `TA ${selectedPeriod.tahunAjaran} (${selectedPeriod.semester})`
            : 'Semua Periode'
        }
      />
    </div>
  );
}
