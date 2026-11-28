import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { WebSocket, WebSocketServer } from 'ws';
import { INITIAL_PORTAL_DATA } from './src/data/initialPortalData.ts';
import type {
  AcademicPeriod,
  ActivityItem,
  ArchiveDocumentItem,
  GalleryItem,
  KaldikItem,
  LessonScheduleItem,
  NotificationItem,
  NotionModuleBlock,
  PeriodStatus,
  PortalSettings,
  PortalState,
  RegistrationItem,
  RegistrationStatus,
} from './src/types/portal.ts';

const PORT = 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const DB_FILE = path.join(DATA_DIR, 'portal-db.json');
const ADMIN_PASSCODE = process.env.PORTAL_ADMIN_PIN || '2026';

const ALLOWED_UPLOAD_MIMES = new Set([
  'application/pdf',
  'text/plain',
  'text/csv',
  'text/markdown',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

function formatBytesLabel(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '1 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function sanitizeFilename(rawName: string): string {
  const base = path.basename(String(rawName || 'dokumen.txt'));
  return base.replace(/[^a-zA-Z0-9._-]+/g, '-').slice(0, 140) || 'dokumen.txt';
}

function resolveUploadPath(storageKey: string): string | null {
  const safeKey = path.basename(storageKey).replace(/[^a-zA-Z0-9._-]+/g, '');
  if (!safeKey) return null;
  const resolved = path.resolve(UPLOADS_DIR, safeKey);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

function shiftDateMonths(dateStr: string, monthsToAdd: number): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return dateStr;
  const [y, m, d] = parts;
  const target = new Date(Date.UTC(y, m - 1 + monthsToAdd, d));
  const yy = target.getUTCFullYear();
  const mm = String(target.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(target.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function ensureDb(): PortalState {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify(INITIAL_PORTAL_DATA, null, 2), 'utf-8');
    return structuredClone(INITIAL_PORTAL_DATA);
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<PortalState>;
    const settings = parsed.settings || INITIAL_PORTAL_DATA.settings;

    // Migrate older DBs smoothly so multi-period data is always present
    const hasPeriods = Array.isArray(parsed.academicPeriods) && parsed.academicPeriods.length > 0;
    const academicPeriods: AcademicPeriod[] = hasPeriods
      ? parsed.academicPeriods!
      : structuredClone(INITIAL_PORTAL_DATA.academicPeriods);

    const existingActivities = Array.isArray(parsed.activities)
      ? parsed.activities.map((a) => ({
          ...a,
          tahunAjaran: a.tahunAjaran || settings.academicYear || '2026/2027',
        }))
      : structuredClone(INITIAL_PORTAL_DATA.activities);

    // Ensure archive seed activities exist if migrating from v1
    if (!hasPeriods) {
      for (const seedAct of INITIAL_PORTAL_DATA.activities) {
        if (!existingActivities.some((a) => a.id === seedAct.id)) {
          existingActivities.push(seedAct);
        }
      }
    }

    const existingKaldik = Array.isArray(parsed.kaldik)
      ? parsed.kaldik
      : structuredClone(INITIAL_PORTAL_DATA.kaldik);
    if (!hasPeriods) {
      for (const seedKal of INITIAL_PORTAL_DATA.kaldik) {
        if (!existingKaldik.some((k) => k.id === seedKal.id)) {
          existingKaldik.push(seedKal);
        }
      }
    }

    const existingRegistrations = Array.isArray(parsed.registrations)
      ? parsed.registrations.map((r) => {
          const matchedAct = existingActivities.find((a) => a.id === r.activityId);
          return {
            ...r,
            tahunAjaran: r.tahunAjaran || matchedAct?.tahunAjaran || '2026/2027',
            semester: r.semester || matchedAct?.semester || 'Ganjil',
          };
        })
      : structuredClone(INITIAL_PORTAL_DATA.registrations);
    if (!hasPeriods) {
      for (const seedReg of INITIAL_PORTAL_DATA.registrations) {
        if (!existingRegistrations.some((r) => r.id === seedReg.id)) {
          existingRegistrations.push(seedReg);
        }
      }
    }

    const existingGallery = Array.isArray(parsed.gallery)
      ? parsed.gallery.map((g) => ({
          ...g,
          tahunAjaran: g.tahunAjaran || '2026/2027',
          semester: g.semester || 'Ganjil',
        }))
      : structuredClone(INITIAL_PORTAL_DATA.gallery);
    if (!hasPeriods) {
      for (const seedGal of INITIAL_PORTAL_DATA.gallery) {
        if (!existingGallery.some((g) => g.id === seedGal.id)) {
          existingGallery.push(seedGal);
        }
      }
    }

    const hasSchedules = Array.isArray(parsed.schedules) && parsed.schedules.length > 0;
    const hasArchives = Array.isArray(parsed.archives) && parsed.archives.length > 0;

    const migrated: PortalState = {
      settings,
      academicPeriods,
      activities: existingActivities,
      kaldik: existingKaldik,
      schedules: hasSchedules
        ? parsed.schedules!
        : structuredClone(INITIAL_PORTAL_DATA.schedules),
      archives: hasArchives
        ? parsed.archives!
        : structuredClone(INITIAL_PORTAL_DATA.archives),
      registrations: existingRegistrations,
      gallery: existingGallery,
      notifications: Array.isArray(parsed.notifications)
        ? parsed.notifications
        : structuredClone(INITIAL_PORTAL_DATA.notifications),
      blocks: Array.isArray(parsed.blocks)
        ? parsed.blocks
        : structuredClone(INITIAL_PORTAL_DATA.blocks),
    };

    if (!hasPeriods || !hasSchedules || !hasArchives) {
      fs.writeFileSync(DB_FILE, JSON.stringify(migrated, null, 2), 'utf-8');
    }
    return migrated;
  } catch {
    fs.writeFileSync(DB_FILE, JSON.stringify(INITIAL_PORTAL_DATA, null, 2), 'utf-8');
    return structuredClone(INITIAL_PORTAL_DATA);
  }
}

let state: PortalState = ensureDb();

function saveDb() {
  fs.writeFileSync(DB_FILE, JSON.stringify(state, null, 2), 'utf-8');
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function isPeriodArchived(tahunAjaran: string, semester: 'Ganjil' | 'Genap'): boolean {
  const period = state.academicPeriods.find(
    (p) => p.tahunAjaran === tahunAjaran && p.semester === semester
  );
  return period?.status === 'Arsip';
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '16mb' }));

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  function broadcast(event: string, payload: unknown) {
    const message = JSON.stringify({ event, payload, timestamp: new Date().toISOString() });
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(message);
      }
    }
  }

  function pushNotification(
    input: Omit<NotificationItem, 'id' | 'createdAt'>
  ): NotificationItem {
    const item: NotificationItem = {
      ...input,
      id: makeId('notif'),
      createdAt: new Date().toISOString(),
    };
    state.notifications = [item, ...state.notifications].slice(0, 50);
    saveDb();
    broadcast('notification:live', item);
    return item;
  }

  wss.on('connection', (ws) => {
    ws.send(
      JSON.stringify({
        event: 'sync:state',
        payload: state,
        timestamp: new Date().toISOString(),
      })
    );
  });

  // --- API Routes ---

  app.get('/api/portal', (_req, res) => {
    res.json(state);
  });

  app.post('/api/admin/verify', (req, res) => {
    const pin = String(req.body?.pin ?? '').trim();
    if (pin === ADMIN_PASSCODE) {
      return res.json({ ok: true });
    }
    return res.status(401).json({ ok: false, message: 'Kode akses admin tidak sesuai.' });
  });

  app.patch('/api/settings', (req, res) => {
    const body = req.body as Partial<PortalSettings>;
    state.settings = {
      ...state.settings,
      ...(body.schoolName ? { schoolName: String(body.schoolName).slice(0, 120) } : {}),
      ...(body.academicYear ? { academicYear: String(body.academicYear).slice(0, 30) } : {}),
      ...(body.activeSemester === 'Ganjil' || body.activeSemester === 'Genap'
        ? { activeSemester: body.activeSemester }
        : {}),
      ...(body.motto !== undefined ? { motto: String(body.motto).slice(0, 260) } : {}),
      ...(body.coverImage ? { coverImage: String(body.coverImage) } : {}),
    };
    saveDb();
    broadcast('state:updated', state);
    res.json(state.settings);
  });

  // Academic Periods Management
  app.post('/api/periods', (req, res) => {
    const body = req.body as Partial<AcademicPeriod> & { archivePrevious?: boolean };
    const tahunAjaran = String(body.tahunAjaran || '').trim();
    const semester = body.semester === 'Genap' ? 'Genap' : 'Ganjil';
    if (!tahunAjaran) {
      return res.status(400).json({ message: 'Tahun Ajaran wajib diisi (contoh: 2027/2028).' });
    }
    const exists = state.academicPeriods.some(
      (p) => p.tahunAjaran === tahunAjaran && p.semester === semester
    );
    if (exists) {
      return res
        .status(409)
        .json({ message: `Periode ${tahunAjaran} - ${semester} sudah terdaftar.` });
    }

    const setAsDefault = body.isDefault ?? true;
    const archivePrevious = body.archivePrevious ?? false;

    if (setAsDefault || archivePrevious) {
      state.academicPeriods = state.academicPeriods.map((p) => ({
        ...p,
        isDefault: setAsDefault ? false : p.isDefault,
        status: archivePrevious ? 'Arsip' : p.status,
      }));
    }

    const newPeriod: AcademicPeriod = {
      id: makeId('per'),
      tahunAjaran,
      semester,
      status: body.status === 'Arsip' ? 'Arsip' : 'Aktif',
      isDefault: setAsDefault,
      tanggalMulai: body.tanggalMulai || (semester === 'Ganjil' ? '2027-07-12' : '2028-01-03'),
      tanggalSelesai: body.tanggalSelesai || (semester === 'Ganjil' ? '2027-12-18' : '2028-06-17'),
      catatan: body.catatan || `Periode akademik ${tahunAjaran} Semester ${semester}.`,
    };

    state.academicPeriods = [newPeriod, ...state.academicPeriods];
    if (setAsDefault) {
      state.settings.academicYear = tahunAjaran;
      state.settings.activeSemester = semester;
    }

    saveDb();
    pushNotification({
      judul: `Periode Akademik Baru: ${tahunAjaran} - ${semester}`,
      pesan: setAsDefault
        ? `Tahun ajaran baru kini aktif sebagai periode utama portal sekolah.`
        : `Periode ${tahunAjaran} - ${semester} telah ditambahkan ke daftar tahun ajaran.`,
      tipe: 'pengumuman',
      targetAudience: 'Semua Siswa',
      penting: setAsDefault,
    });
    broadcast('state:updated', state);
    res.status(201).json(newPeriod);
  });

  app.patch('/api/periods/:id', (req, res) => {
    const idx = state.academicPeriods.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ message: 'Periode tahun ajaran tidak ditemukan.' });
    }
    const target = state.academicPeriods[idx];
    const body = req.body as Partial<AcademicPeriod>;
    const nextStatus: PeriodStatus =
      body.status === 'Aktif' || body.status === 'Arsip' ? body.status : target.status;
    const nextDefault = body.isDefault !== undefined ? Boolean(body.isDefault) : target.isDefault;

    if (nextDefault) {
      state.academicPeriods = state.academicPeriods.map((p) => ({
        ...p,
        isDefault: p.id === target.id,
        status: p.id === target.id ? 'Aktif' : p.status,
      }));
      state.settings.academicYear = target.tahunAjaran;
      state.settings.activeSemester = target.semester;
    } else {
      state.academicPeriods[idx] = {
        ...target,
        ...body,
        id: target.id,
        status: nextStatus,
        isDefault: nextDefault,
      };
    }

    saveDb();
    broadcast('state:updated', state);
    res.json(state.academicPeriods.find((p) => p.id === target.id));
  });

  app.delete('/api/periods/:id', (req, res) => {
    const target = state.academicPeriods.find((p) => p.id === req.params.id);
    if (!target) return res.status(404).json({ message: 'Periode tidak ditemukan.' });
    if (target.isDefault) {
      return res.status(400).json({ message: 'Periode aktif utama tidak dapat dihapus.' });
    }
    state.academicPeriods = state.academicPeriods.filter((p) => p.id !== req.params.id);
    saveDb();
    broadcast('state:updated', state);
    res.json({ ok: true });
  });

  // Activities CRUD + Duplication
  app.post('/api/activities', (req, res) => {
    const body = req.body as Partial<ActivityItem>;
    if (!body.nama || !body.tanggalMulai) {
      return res.status(400).json({ message: 'Nama kegiatan dan tanggal mulai wajib diisi.' });
    }
    const newActivity: ActivityItem = {
      id: makeId('act'),
      kode: body.kode || `KGT-${Math.floor(1000 + Math.random() * 9000)}`,
      nama: String(body.nama).trim(),
      kategori: body.kategori || 'Akademik',
      tanggalMulai: body.tanggalMulai,
      tanggalSelesai: body.tanggalSelesai || body.tanggalMulai,
      waktu: body.waktu || '08:00 - 12:00 WIB',
      lokasi: body.lokasi || 'Aula Utama Sekolah',
      pembina: body.pembina || 'Staf Kesiswaan',
      pesertaTarget: body.pesertaTarget || 'Seluruh Siswa',
      kuota: Math.max(1, Number(body.kuota) || 50),
      terdaftar: Math.max(0, Number(body.terdaftar) || 0),
      status: body.status || 'Pendaftaran Dibuka',
      tahunAjaran: body.tahunAjaran || state.settings.academicYear,
      semester: body.semester || state.settings.activeSemester,
      deskripsi: body.deskripsi || '',
      wajib: Boolean(body.wajib),
      persyaratan: body.persyaratan || 'Siswa aktif SMA ISLAM ALAM DAN SAINS AL-JANNAH',
    };
    state.activities = [newActivity, ...state.activities];
    saveDb();
    pushNotification({
      judul: `Kegiatan Baru (${newActivity.tahunAjaran}): ${newActivity.nama}`,
      pesan: `Jadwal ${newActivity.tanggalMulai} di ${newActivity.lokasi} (${newActivity.status}).`,
      tipe: 'jadwal_baru',
      targetAudience: newActivity.pesertaTarget,
      activityId: newActivity.id,
      penting: newActivity.wajib,
    });
    broadcast('state:updated', state);
    res.status(201).json(newActivity);
  });

  app.post('/api/activities/duplicate', (req, res) => {
    const {
      sourceActivityIds,
      targetTahunAjaran,
      targetSemester,
      monthOffset = 12,
      resetQuota = true,
      notifyStudents = true,
    } = req.body as {
      sourceActivityIds?: string[];
      targetTahunAjaran?: string;
      targetSemester?: 'Ganjil' | 'Genap';
      monthOffset?: number;
      resetQuota?: boolean;
      notifyStudents?: boolean;
    };

    if (!Array.isArray(sourceActivityIds) || sourceActivityIds.length === 0 || !targetTahunAjaran) {
      return res
        .status(400)
        .json({ message: 'Pilih minimal satu agenda sumber dan periode tujuan.' });
    }

    const semester: 'Ganjil' | 'Genap' = targetSemester === 'Genap' ? 'Genap' : 'Ganjil';
    const months = Number(monthOffset) || 0;
    const sources = state.activities.filter((a) => sourceActivityIds.includes(a.id));

    if (sources.length === 0) {
      return res.status(404).json({ message: 'Agenda sumber tidak ditemukan.' });
    }

    const created: ActivityItem[] = sources.map((src, i) => ({
      ...src,
      id: makeId('act'),
      kode: `KGT-${targetTahunAjaran.slice(2, 4)}${semester === 'Ganjil' ? '1' : '2'}-${String(
        Math.floor(10 + Math.random() * 89)
      )}${i}`,
      tanggalMulai: shiftDateMonths(src.tanggalMulai, months),
      tanggalSelesai: shiftDateMonths(src.tanggalSelesai, months),
      tahunAjaran: targetTahunAjaran,
      semester,
      terdaftar: resetQuota ? 0 : src.terdaftar,
      status: resetQuota ? 'Pendaftaran Dibuka' : src.status,
    }));

    state.activities = [...created, ...state.activities];
    saveDb();

    if (notifyStudents) {
      pushNotification({
        judul: `${created.length} Agenda Disalin ke ${targetTahunAjaran} - ${semester}`,
        pesan: `Agenda rutin (${created.map((c) => c.nama).slice(0, 2).join(', ')}${
          created.length > 2 ? ', dll.' : ''
        }) telah dijadwalkan dengan kuota baru.`,
        tipe: 'jadwal_baru',
        targetAudience: 'Semua Siswa',
        penting: false,
      });
    }

    broadcast('state:updated', state);
    res.status(201).json({ count: created.length, created });
  });

  app.patch('/api/activities/:id', (req, res) => {
    const { id } = req.params;
    const idx = state.activities.findIndex((a) => a.id === id);
    if (idx === -1) {
      return res.status(404).json({ message: 'Kegiatan tidak ditemukan.' });
    }
    const prev = state.activities[idx];
    const body = req.body as Partial<ActivityItem>;
    const updated: ActivityItem = {
      ...prev,
      ...body,
      id: prev.id,
      kuota: body.kuota !== undefined ? Math.max(1, Number(body.kuota)) : prev.kuota,
      terdaftar: body.terdaftar !== undefined ? Math.max(0, Number(body.terdaftar)) : prev.terdaftar,
    };
    state.activities[idx] = updated;
    saveDb();

    const scheduleChanged =
      prev.tanggalMulai !== updated.tanggalMulai ||
      prev.waktu !== updated.waktu ||
      prev.lokasi !== updated.lokasi ||
      prev.status !== updated.status;

    if (scheduleChanged) {
      pushNotification({
        judul: `Pembaruan Jadwal: ${updated.nama}`,
        pesan: `Jadwal kini ${updated.tanggalMulai} · ${updated.waktu} di ${updated.lokasi} (Status: ${updated.status}).`,
        tipe: 'perubahan_jadwal',
        targetAudience: updated.pesertaTarget,
        activityId: updated.id,
        penting: true,
      });
    }
    broadcast('state:updated', state);
    res.json(updated);
  });

  app.delete('/api/activities/:id', (req, res) => {
    const { id } = req.params;
    state.activities = state.activities.filter((a) => a.id !== id);
    saveDb();
    broadcast('state:updated', state);
    res.json({ ok: true });
  });

  // Kaldik CRUD
  app.post('/api/kaldik', (req, res) => {
    const body = req.body as Partial<KaldikItem>;
    if (!body.judul || !body.tanggalMulai) {
      return res.status(400).json({ message: 'Judul dan tanggal mulai Kaldik wajib diisi.' });
    }
    const item: KaldikItem = {
      id: makeId('kal'),
      judul: String(body.judul).trim(),
      tanggalMulai: body.tanggalMulai,
      tanggalSelesai: body.tanggalSelesai || body.tanggalMulai,
      kategori: body.kategori || 'Kegiatan Kesiswaan',
      semester: body.semester || state.settings.activeSemester,
      tahunAjaran: body.tahunAjaran || state.settings.academicYear,
      keterangan: body.keterangan || '',
      untukSiapa: body.untukSiapa || 'Seluruh Warga Sekolah',
    };
    state.kaldik = [...state.kaldik, item].sort((a, b) =>
      a.tanggalMulai.localeCompare(b.tanggalMulai)
    );
    saveDb();
    pushNotification({
      judul: `Agenda Kaldik (${item.tahunAjaran}): ${item.judul}`,
      pesan: `Berlangsung ${item.tanggalMulai}${
        item.tanggalSelesai !== item.tanggalMulai ? ` s.d. ${item.tanggalSelesai}` : ''
      } untuk ${item.untukSiapa}.`,
      tipe: 'jadwal_baru',
      targetAudience: item.untukSiapa,
      penting: item.kategori === 'Asesmen & Ujian' || item.kategori === 'Pembagian Rapor',
    });
    broadcast('state:updated', state);
    res.status(201).json(item);
  });

  app.delete('/api/kaldik/:id', (req, res) => {
    state.kaldik = state.kaldik.filter((k) => k.id !== req.params.id);
    saveDb();
    broadcast('state:updated', state);
    res.json({ ok: true });
  });

  // Lesson Schedules CRUD
  app.post('/api/schedules', (req, res) => {
    const body = req.body as Partial<LessonScheduleItem>;
    if (!body.mataPelajaran || !body.kelas || !body.hari) {
      return res.status(400).json({ message: 'Hari, kelas, dan mata pelajaran wajib diisi.' });
    }
    const item: LessonScheduleItem = {
      id: makeId('sch'),
      tahunAjaran: body.tahunAjaran || state.settings.academicYear,
      semester: body.semester === 'Genap' ? 'Genap' : 'Ganjil',
      hari: body.hari,
      jamKe: body.jamKe || '1–2',
      waktu: body.waktu || '07:15 - 08:45',
      kelas: String(body.kelas).trim(),
      mataPelajaran: String(body.mataPelajaran).trim(),
      kelompok: body.kelompok || 'Wajib',
      guru: String(body.guru || 'Guru Pengampu').trim(),
      ruang: String(body.ruang || 'Ruang Kelas').trim(),
    };
    state.schedules = [...state.schedules, item];
    saveDb();
    pushNotification({
      judul: `Pembaruan Jadwal Pelajaran ${item.kelas}`,
      pesan: `${item.hari} (${item.waktu}): ${item.mataPelajaran} bersama ${item.guru} di ${item.ruang}.`,
      tipe: 'perubahan_jadwal',
      targetAudience: `Kelas ${item.kelas}`,
      penting: false,
    });
    broadcast('state:updated', state);
    res.status(201).json(item);
  });

  app.delete('/api/schedules/:id', (req, res) => {
    state.schedules = state.schedules.filter((s) => s.id !== req.params.id);
    saveDb();
    broadcast('state:updated', state);
    res.json({ ok: true });
  });

  // Archive Documents CRUD + File Upload/Preview
  app.post('/api/archives/upload', (req, res) => {
    const { fileName, mimeType, base64Data } = req.body as {
      fileName?: string;
      mimeType?: string;
      base64Data?: string;
    };

    if (!fileName || !base64Data) {
      return res.status(400).json({ message: 'Nama berkas dan konten unggahan wajib disertakan.' });
    }

    const cleanMime = String(mimeType || 'application/octet-stream').split(';')[0].trim().toLowerCase();
    if (!ALLOWED_UPLOAD_MIMES.has(cleanMime)) {
      return res.status(400).json({
        message: 'Tipe berkas tidak didukung. Gunakan PDF, TXT, CSV, MD, DOC/DOCX, PNG, JPG, atau WEBP.',
      });
    }

    const rawBase64 = String(base64Data).includes(',')
      ? String(base64Data).split(',')[1]
      : String(base64Data);
    const buffer = Buffer.from(rawBase64, 'base64');

    if (buffer.length === 0 || buffer.length > 10 * 1024 * 1024) {
      return res.status(400).json({ message: 'Ukuran berkas harus antara 1 byte dan 10 MB.' });
    }

    const safeOriginal = sanitizeFilename(fileName);
    const storageKey = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}-${safeOriginal}`;
    const targetPath = resolveUploadPath(storageKey);
    if (!targetPath) {
      return res.status(400).json({ message: 'Nama berkas tidak valid.' });
    }

    fs.writeFileSync(targetPath, buffer);

    let extractedText = '';
    if (cleanMime.startsWith('text/')) {
      extractedText = buffer.toString('utf-8').slice(0, 20000);
    }

    res.status(201).json({
      storageKey,
      fileName: safeOriginal,
      mimeType: cleanMime,
      fileSizeBytes: buffer.length,
      ukuranLabel: formatBytesLabel(buffer.length),
      fileDownloadUrl: `/api/archives/files/${encodeURIComponent(storageKey)}`,
      extractedText,
    });
  });

  app.get('/api/archives/files/:storageKey', (req, res) => {
    const filePath = resolveUploadPath(req.params.storageKey);
    if (!filePath || !fs.existsSync(filePath)) {
      return res.status(404).json({ message: 'Berkas arsip tidak ditemukan.' });
    }
    const ext = path.extname(filePath).toLowerCase();
    const mimeByExt: Record<string, string> = {
      '.pdf': 'application/pdf',
      '.txt': 'text/plain; charset=utf-8',
      '.csv': 'text/csv; charset=utf-8',
      '.md': 'text/markdown; charset=utf-8',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.webp': 'image/webp',
      '.doc': 'application/msword',
      '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    };
    const contentType = mimeByExt[ext] || 'application/octet-stream';
    const inlineAllowed = ['.pdf', '.txt', '.csv', '.md', '.png', '.jpg', '.jpeg', '.webp'].includes(ext);
    const displayName = path.basename(filePath);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Type', contentType);
    res.setHeader(
      'Content-Disposition',
      `${inlineAllowed ? 'inline' : 'attachment'}; filename="${displayName}"`
    );
    res.sendFile(filePath);
  });

  app.post('/api/archives', (req, res) => {
    const body = req.body as Partial<ArchiveDocumentItem>;
    if (!body.judul || !body.ringkasan) {
      return res.status(400).json({ message: 'Judul dan ringkasan dokumen arsip wajib diisi.' });
    }
    const safeDownloadUrl =
      body.fileDownloadUrl && /^(\/api\/|https:\/\/)/.test(String(body.fileDownloadUrl))
        ? String(body.fileDownloadUrl).slice(0, 500)
        : undefined;
    const safeDriveLink =
      body.driveWebViewLink && /^https:\/\//.test(String(body.driveWebViewLink))
        ? String(body.driveWebViewLink).slice(0, 500)
        : undefined;

    const item: ArchiveDocumentItem = {
      id: makeId('arc'),
      kode: body.kode || `ARS-${Math.floor(100 + Math.random() * 900)}/${new Date().getFullYear()}`,
      judul: String(body.judul).trim(),
      kategori: body.kategori || 'Surat Edaran',
      tahunAjaran: body.tahunAjaran || state.settings.academicYear,
      semester: body.semester === 'Genap' ? 'Genap' : 'Ganjil',
      tanggalTerbit: body.tanggalTerbit || new Date().toISOString().slice(0, 10),
      penerbit: String(body.penerbit || 'Tata Usaha & Kesiswaan').trim(),
      ringkasan: String(body.ringkasan).trim(),
      kataKunci: Array.isArray(body.kataKunci)
        ? body.kataKunci.map((k) => String(k).trim()).filter(Boolean)
        : String(body.kataKunci || '')
            .split(',')
            .map((k) => k.trim())
            .filter(Boolean),
      isiDokumen: String(body.isiDokumen || body.ringkasan).trim(),
      ...(body.fileName ? { fileName: sanitizeFilename(body.fileName) } : {}),
      ...(body.mimeType ? { mimeType: String(body.mimeType).slice(0, 120) } : {}),
      ...(body.fileSizeBytes !== undefined ? { fileSizeBytes: Number(body.fileSizeBytes) } : {}),
      ...(body.ukuranLabel ? { ukuranLabel: String(body.ukuranLabel).slice(0, 32) } : {}),
      ...(safeDownloadUrl ? { fileDownloadUrl: safeDownloadUrl } : {}),
      ...(body.driveFileId ? { driveFileId: String(body.driveFileId).slice(0, 128) } : {}),
      ...(safeDriveLink ? { driveWebViewLink: safeDriveLink } : {}),
      sourceStorage: body.sourceStorage || 'portal',
      ...(body.firebaseSyncedAt ? { firebaseSyncedAt: String(body.firebaseSyncedAt) } : {}),
      updatedAt: new Date().toISOString(),
    };
    state.archives = [item, ...state.archives];
    saveDb();
    pushNotification({
      judul: `Dokumen Arsip Baru: ${item.judul}`,
      pesan: `Tersedia di Pusat Unduh Arsip (${item.kategori} · TA ${item.tahunAjaran}).`,
      tipe: 'pengumuman',
      targetAudience: 'Semua Warga Sekolah',
      penting: false,
    });
    broadcast('state:updated', state);
    res.status(201).json(item);
  });

  app.patch('/api/archives/:id', (req, res) => {
    const idx = state.archives.findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ message: 'Dokumen arsip tidak ditemukan.' });
    }
    const prev = state.archives[idx];
    const body = req.body as Partial<ArchiveDocumentItem>;

    const safeDownloadUrl =
      body.fileDownloadUrl !== undefined
        ? body.fileDownloadUrl && /^(\/api\/|https:\/\/)/.test(String(body.fileDownloadUrl))
          ? String(body.fileDownloadUrl).slice(0, 500)
          : undefined
        : prev.fileDownloadUrl;

    const safeDriveLink =
      body.driveWebViewLink !== undefined
        ? body.driveWebViewLink && /^https:\/\//.test(String(body.driveWebViewLink))
          ? String(body.driveWebViewLink).slice(0, 500)
          : undefined
        : prev.driveWebViewLink;

    const updated: ArchiveDocumentItem = {
      ...prev,
      kode: body.kode !== undefined ? String(body.kode).trim() || prev.kode : prev.kode,
      judul: body.judul !== undefined ? String(body.judul).trim() || prev.judul : prev.judul,
      kategori: body.kategori || prev.kategori,
      tahunAjaran: body.tahunAjaran || prev.tahunAjaran,
      semester: body.semester === 'Genap' || body.semester === 'Ganjil' ? body.semester : prev.semester,
      tanggalTerbit: body.tanggalTerbit || prev.tanggalTerbit,
      penerbit: body.penerbit !== undefined ? String(body.penerbit).trim() : prev.penerbit,
      ringkasan: body.ringkasan !== undefined ? String(body.ringkasan).trim() : prev.ringkasan,
      kataKunci: Array.isArray(body.kataKunci)
        ? body.kataKunci.map((k) => String(k).trim()).filter(Boolean)
        : prev.kataKunci,
      isiDokumen: body.isiDokumen !== undefined ? String(body.isiDokumen).trim() : prev.isiDokumen,
      fileName: body.fileName !== undefined ? (body.fileName ? sanitizeFilename(body.fileName) : undefined) : prev.fileName,
      mimeType: body.mimeType !== undefined ? (body.mimeType ? String(body.mimeType).slice(0, 120) : undefined) : prev.mimeType,
      fileSizeBytes: body.fileSizeBytes !== undefined ? Number(body.fileSizeBytes) : prev.fileSizeBytes,
      ukuranLabel: body.ukuranLabel !== undefined ? String(body.ukuranLabel).slice(0, 32) : prev.ukuranLabel,
      fileDownloadUrl: safeDownloadUrl,
      driveFileId: body.driveFileId !== undefined ? (body.driveFileId ? String(body.driveFileId).slice(0, 128) : undefined) : prev.driveFileId,
      driveWebViewLink: safeDriveLink,
      sourceStorage: body.sourceStorage || prev.sourceStorage || 'portal',
      firebaseSyncedAt: body.firebaseSyncedAt !== undefined ? body.firebaseSyncedAt : prev.firebaseSyncedAt,
      updatedAt: new Date().toISOString(),
    };

    state.archives[idx] = updated;
    saveDb();
    pushNotification({
      judul: `Pembaruan Arsip: ${updated.judul}`,
      pesan: `Dokumen ${updated.kode} telah diperbarui oleh Admin Sekolah.`,
      tipe: 'pengumuman',
      targetAudience: 'Semua Warga Sekolah',
      penting: false,
    });
    broadcast('state:updated', state);
    res.json(updated);
  });

  app.delete('/api/archives/:id', (req, res) => {
    const target = state.archives.find((a) => a.id === req.params.id);
    if (target?.fileDownloadUrl && target.fileDownloadUrl.startsWith('/api/archives/files/')) {
      const key = decodeURIComponent(target.fileDownloadUrl.replace('/api/archives/files/', ''));
      const filePath = resolveUploadPath(key);
      if (filePath && fs.existsSync(filePath)) {
        try {
          fs.unlinkSync(filePath);
        } catch {
          // Ignore file cleanup errors
        }
      }
    }
    state.archives = state.archives.filter((a) => a.id !== req.params.id);
    saveDb();
    broadcast('state:updated', state);
    res.json({ ok: true });
  });

  // Online Registration (with Archive Period Enforcement)
  app.post('/api/registrations', (req, res) => {
    const body = req.body as Partial<RegistrationItem>;
    if (!body.activityId || !body.namaSiswa || !body.nisn || !body.kelas) {
      return res.status(400).json({
        message: 'Data pendaftaran belum lengkap (Nama, NISN, Kelas, dan Kegiatan wajib diisi).',
      });
    }

    const actIdx = state.activities.findIndex((a) => a.id === body.activityId);
    if (actIdx === -1) {
      return res.status(404).json({ message: 'Kegiatan yang dipilih tidak ditemukan.' });
    }

    const act = state.activities[actIdx];
    if (isPeriodArchived(act.tahunAjaran, act.semester)) {
      return res.status(403).json({
        message: `Periode ${act.tahunAjaran} - ${act.semester} berstatus Arsip. Pendaftaran daring telah ditutup.`,
      });
    }
    if (act.status === 'Kuota Penuh' || act.terdaftar >= act.kuota) {
      return res.status(409).json({ message: 'Kuota peserta untuk kegiatan ini sudah penuh.' });
    }
    if (act.status === 'Selesai') {
      return res
        .status(400)
        .json({ message: 'Pendaftaran sudah ditutup karena kegiatan telah selesai.' });
    }

    const cleanNisn = String(body.nisn).trim();
    const duplicate = state.registrations.find(
      (r) => r.activityId === act.id && r.nisn === cleanNisn && r.status !== 'Dibatalkan'
    );
    if (duplicate) {
      return res
        .status(409)
        .json({ message: `NISN ${cleanNisn} sudah terdaftar pada kegiatan ini.` });
    }

    const newReg: RegistrationItem = {
      id: makeId('reg'),
      activityId: act.id,
      activityName: act.nama,
      tahunAjaran: act.tahunAjaran,
      semester: act.semester,
      namaSiswa: String(body.namaSiswa).trim(),
      nisn: cleanNisn,
      kelas: String(body.kelas).trim(),
      email: String(body.email || '').trim(),
      noHp: String(body.noHp || '').trim(),
      alasan: String(body.alasan || '').trim(),
      status: 'Terdaftar',
      createdAt: new Date().toISOString(),
    };

    const nextCount = act.terdaftar + 1;
    state.activities[actIdx] = {
      ...act,
      terdaftar: nextCount,
      status: nextCount >= act.kuota ? 'Kuota Penuh' : act.status,
    };
    state.registrations = [newReg, ...state.registrations];
    saveDb();

    pushNotification({
      judul: `Pendaftaran Baru: ${newReg.namaSiswa} (${newReg.kelas})`,
      pesan: `Mendaftar daring ke ${act.nama} (${act.tahunAjaran}). Sisa kuota: ${Math.max(
        0,
        act.kuota - nextCount
      )} kursi.`,
      tipe: 'pendaftaran',
      targetAudience: 'Staf & Pembina',
      activityId: act.id,
      penting: false,
    });
    broadcast('state:updated', state);
    res.status(201).json(newReg);
  });

  app.patch('/api/registrations/:id', (req, res) => {
    const idx = state.registrations.findIndex((r) => r.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ message: 'Data pendaftar tidak ditemukan.' });
    }
    const prev = state.registrations[idx];
    const nextStatus = req.body?.status as RegistrationStatus;
    if (!['Terdaftar', 'Dikonfirmasi', 'Menunggu', 'Dibatalkan'].includes(nextStatus)) {
      return res.status(400).json({ message: 'Status pendaftaran tidak valid.' });
    }

    state.registrations[idx] = { ...prev, status: nextStatus };

    const actIdx = state.activities.findIndex((a) => a.id === prev.activityId);
    if (actIdx !== -1) {
      const act = state.activities[actIdx];
      let nextTerdaftar = act.terdaftar;
      if (prev.status !== 'Dibatalkan' && nextStatus === 'Dibatalkan') {
        nextTerdaftar = Math.max(0, act.terdaftar - 1);
      } else if (prev.status === 'Dibatalkan' && nextStatus !== 'Dibatalkan') {
        nextTerdaftar = Math.min(act.kuota, act.terdaftar + 1);
      }
      state.activities[actIdx] = {
        ...act,
        terdaftar: nextTerdaftar,
        status:
          nextTerdaftar < act.kuota && act.status === 'Kuota Penuh'
            ? 'Pendaftaran Dibuka'
            : act.status,
      };
    }

    saveDb();
    broadcast('state:updated', state);
    res.json(state.registrations[idx]);
  });

  // Gallery CRUD
  app.post('/api/gallery', (req, res) => {
    const body = req.body as Partial<GalleryItem>;
    if (!body.judul || !body.acara) {
      return res.status(400).json({ message: 'Judul dan nama acara dokumentasi wajib diisi.' });
    }
    const item: GalleryItem = {
      id: makeId('gal'),
      judul: String(body.judul).trim(),
      acara: String(body.acara).trim(),
      tanggal: body.tanggal || new Date().toISOString().slice(0, 10),
      kategori: body.kategori || 'Akademik',
      tahunAjaran: body.tahunAjaran || state.settings.academicYear,
      semester: body.semester || state.settings.activeSemester,
      fotografer: body.fotografer || 'Tim Humas Sekolah',
      akses: body.akses === 'Publik' ? 'Publik' : 'Orang Tua & Staf',
      imageUrl: body.imageUrl || '/src/assets/images/school_cover_banner_1795827230798.jpg',
      deskripsi: body.deskripsi || '',
      jumlahFoto: Math.max(1, Number(body.jumlahFoto) || 12),
    };
    state.gallery = [item, ...state.gallery];
    saveDb();
    pushNotification({
      judul: `Dokumentasi Baru (${item.tahunAjaran}): ${item.judul}`,
      pesan: `Album ${item.acara} telah diunggah ke Galeri Dokumentasi (${item.akses}).`,
      tipe: 'pengumuman',
      targetAudience: item.akses,
      penting: false,
    });
    broadcast('state:updated', state);
    res.status(201).json(item);
  });

  app.delete('/api/gallery/:id', (req, res) => {
    state.gallery = state.gallery.filter((g) => g.id !== req.params.id);
    saveDb();
    broadcast('state:updated', state);
    res.json({ ok: true });
  });

  // Notion-style Modular Blocks CRUD
  app.post('/api/blocks', (req, res) => {
    const body = req.body as Partial<NotionModuleBlock>;
    const maxOrder = state.blocks.reduce((acc, b) => Math.max(acc, b.order), 0);
    const block: NotionModuleBlock = {
      id: makeId('blk'),
      type: body.type || 'callout',
      title: body.title || 'Blok Informasi Baru',
      content: body.content || 'Klik untuk menyunting isi modul ini pada halaman portal.',
      order: maxOrder + 1,
      visible: body.visible ?? true,
      tone: body.tone || 'neutral',
      items:
        body.type === 'checklist'
          ? body.items || [{ id: makeId('chk'), text: 'Item tugas baru', checked: false }]
          : undefined,
    };
    state.blocks = [...state.blocks, block];
    saveDb();
    broadcast('state:updated', state);
    res.status(201).json(block);
  });

  app.patch('/api/blocks/:id', (req, res) => {
    const idx = state.blocks.findIndex((b) => b.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ message: 'Blok modul tidak ditemukan.' });
    }
    state.blocks[idx] = {
      ...state.blocks[idx],
      ...(req.body as Partial<NotionModuleBlock>),
      id: state.blocks[idx].id,
    };
    saveDb();
    broadcast('state:updated', state);
    res.json(state.blocks[idx]);
  });

  app.put('/api/blocks/reorder', (req, res) => {
    const orderedIds = req.body?.orderedIds as string[];
    if (!Array.isArray(orderedIds)) {
      return res.status(400).json({ message: 'orderedIds wajib berupa array.' });
    }
    const map = new Map(state.blocks.map((b) => [b.id, b]));
    const reordered: NotionModuleBlock[] = [];
    orderedIds.forEach((id, index) => {
      const found = map.get(id);
      if (found) {
        reordered.push({ ...found, order: index + 1 });
        map.delete(id);
      }
    });
    let nextOrder = reordered.length + 1;
    for (const remaining of map.values()) {
      reordered.push({ ...remaining, order: nextOrder++ });
    }
    state.blocks = reordered;
    saveDb();
    broadcast('state:updated', state);
    res.json(state.blocks);
  });

  app.delete('/api/blocks/:id', (req, res) => {
    state.blocks = state.blocks.filter((b) => b.id !== req.params.id);
    saveDb();
    broadcast('state:updated', state);
    res.json({ ok: true });
  });

  // Real-Time Notification Broadcast
  app.post('/api/notifications', (req, res) => {
    const body = req.body as Partial<NotificationItem>;
    if (!body.judul || !body.pesan) {
      return res.status(400).json({ message: 'Judul dan pesan notifikasi wajib diisi.' });
    }
    const created = pushNotification({
      judul: String(body.judul).trim(),
      pesan: String(body.pesan).trim(),
      tipe: body.tipe || 'pengumuman',
      targetAudience: body.targetAudience || 'Semua Siswa',
      activityId: body.activityId,
      penting: Boolean(body.penting),
    });
    res.status(201).json(created);
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Portal Kegiatan Sekolah server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
