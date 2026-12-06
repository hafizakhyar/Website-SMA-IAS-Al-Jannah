import crypto from 'crypto';
import ExcelJS from 'exceljs';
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
  AlumniItem,
  ArchiveDocumentItem,
  BkServiceProgramItem,
  CampusInfoItem,
  CampusPresentationItem,
  CampusPresentationStatus,
  CampusType,
  ClassRoomItem,
  CompetitionItem,
  CounselingNoteItem,
  CounselingRequestItem,
  DiknasCalendarItem,
  DinasDocCategory,
  DinasDocumentItem,
  DinasInfoCategory,
  DinasInfoFeedResponse,
  DinasInfoItem,
  DinasInfoType,
  ExamItem,
  ExtracurricularItem,
  GalleryItem,
  InternshipItem,
  KaldikItem,
  LessonScheduleItem,
  MgmpItem,
  MgmpRegistrationItem,
  NotificationItem,
  NotionModuleBlock,
  OpdAdmissionPath,
  OpdApplicantItem,
  OpdDecisionStatus,
  OpdOriginCategory,
  OsisMemberItem,
  PageId,
  PartnershipItem,
  PeriodStatus,
  PiketDay,
  PiketDutyStatus,
  PmProgramItem,
  PmSessionItem,
  PortalSettings,
  PortalState,
  ProgramActivityStatus,
  ProgramCadence,
  ProgramDivision,
  ProgramKegiatanItem,
  RegistrationItem,
  RegistrationStatus,
  SchoolFacilityItem,
  SchoolInfoCategory,
  SchoolInfoItem,
  SchoolInfoStatus,
  SchoolInfoUnit,
  StudentAchievementItem,
  StudentAttendanceItem,
  StudentDisciplineItem,
  StudentFormStatus,
  StudentFormSubmissionItem,
  StudentFormType,
  StudentItem,
  StudentTransferItem,
  StudentWorkItem,
  SubjectItem,
  TahsinTahfizItem,
  TeacherMeetingItem,
  TeacherPiketDutyItem,
  TeacherPiketJobdeskItem,
  TeacherStaffItem,
  TeacherTrainingItem,
  TransferDirection,
  TransferStatus,
  UserRole,
} from './src/types/portal.ts';

const PORT = 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const DB_FILE = path.join(DATA_DIR, 'portal-db.json');
const ADMIN_CRED_FILE = path.join(DATA_DIR, 'admin-cred.json');
const ENV_ADMIN_PIN = (process.env.PORTAL_ADMIN_PIN || '').trim();
const SESSION_SECRET =
  (process.env.PORTAL_SESSION_SECRET || '').trim() ||
  crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const VALID_PORTAL_ROLES = new Set<UserRole>(['siswa', 'orangtua', 'staf', 'guru', 'admin']);

interface StoredAdminCredential {
  salt: string;
  hash: string;
  updatedAt: string;
}

function readStoredAdminCred(): StoredAdminCredential | null {
  try {
    if (!fs.existsSync(ADMIN_CRED_FILE)) return null;
    const raw = fs.readFileSync(ADMIN_CRED_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<StoredAdminCredential>;
    if (typeof parsed.salt === 'string' && typeof parsed.hash === 'string') {
      return {
        salt: parsed.salt,
        hash: parsed.hash,
        updatedAt: String(parsed.updatedAt || new Date().toISOString()),
      };
    }
    return null;
  } catch {
    return null;
  }
}

function hashAdminPin(pin: string, saltHex: string): Buffer {
  return crypto.scryptSync(pin, saltHex, 64);
}

function writeStoredAdminCred(pin: string): void {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = hashAdminPin(pin, salt).toString('hex');
  fs.writeFileSync(
    ADMIN_CRED_FILE,
    JSON.stringify({ salt, hash, updatedAt: new Date().toISOString() }, null, 2),
    'utf-8'
  );
}

function isAdminConfigured(): boolean {
  return Boolean(ENV_ADMIN_PIN || readStoredAdminCred());
}

function verifyAdminPasscode(candidate: string): boolean {
  const clean = candidate.trim();
  if (!clean) return false;

  if (ENV_ADMIN_PIN) {
    const a = crypto.createHash('sha256').update(clean).digest();
    const b = crypto.createHash('sha256').update(ENV_ADMIN_PIN).digest();
    return crypto.timingSafeEqual(a, b);
  }

  const stored = readStoredAdminCred();
  if (!stored) return false;
  try {
    const derived = hashAdminPin(clean, stored.salt);
    const expected = Buffer.from(stored.hash, 'hex');
    return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function signPortalToken(
  role: UserRole,
  teacherId?: string | null
): { token: string; expiresIn: number } {
  const now = Date.now();
  const payloadObj: { role: UserRole; teacherId?: string; iat: number; exp: number } = {
    role,
    iat: now,
    exp: now + SESSION_TTL_MS,
  };
  if (role === 'guru' && teacherId) {
    payloadObj.teacherId = String(teacherId).trim().slice(0, 80);
  }
  const payload = Buffer.from(JSON.stringify(payloadObj), 'utf-8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return {
    token: `${payload}.${sig}`,
    expiresIn: Math.floor(SESSION_TTL_MS / 1000),
  };
}

function verifyPortalTokenFromRequest(
  req: express.Request
): { role: UserRole; teacherId?: string; exp: number } | null {
  const authHeader = String(req.headers.authorization || '').trim();
  if (!authHeader.startsWith('Bearer ')) return null;
  const rawToken = authHeader.slice(7).trim();
  const parts = rawToken.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  try {
    const expectedSig = crypto
      .createHmac('sha256', SESSION_SECRET)
      .update(payloadB64)
      .digest('base64url');
    const a = Buffer.from(sigB64, 'utf-8');
    const b = Buffer.from(expectedSig, 'utf-8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

    const decoded = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf-8')
    ) as { role?: UserRole; teacherId?: string; exp?: number };
    if (
      !decoded.role ||
      !VALID_PORTAL_ROLES.has(decoded.role) ||
      typeof decoded.exp !== 'number' ||
      decoded.exp <= Date.now()
    ) {
      return null;
    }
    return {
      role: decoded.role,
      ...(typeof decoded.teacherId === 'string' && decoded.teacherId.trim()
        ? { teacherId: decoded.teacherId.trim() }
        : {}),
      exp: decoded.exp,
    };
  } catch {
    return null;
  }
}

function sanitizeSafeWebUrl(raw?: string, allowRelativeApi = false): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  if (allowRelativeApi && trimmed.startsWith('/api/')) {
    return trimmed.slice(0, 500);
  }
  let candidate = trimmed;
  if (/^(drive|docs|sheets|slides)\.google\.com\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString().slice(0, 600);
    }
    return '';
  } catch {
    return '';
  }
}

function maskPhone(raw?: string): string {
  const clean = String(raw || '').trim();
  if (!clean) return '';
  if (clean.length <= 6) return '••••••';
  return `${clean.slice(0, 4)}••••${clean.slice(-3)}`;
}

function sanitizePortalForViewer(
  fullState: PortalState,
  viewerRole: UserRole | null
): PortalState {
  const isStaff = viewerRole === 'admin' || viewerRole === 'guru';
  const canViewOperations = isStaff || viewerRole === 'staf';

  if (isStaff) {
    return fullState;
  }

  return {
    ...fullState,
    settings: {
      ...fullState.settings,
      programEditorTeacherIds: undefined,
    },
    // Private student/staff PII & sensitive records are protected for non-staff viewers
    counselingNotes: [],
    disciplineRecords: [],
    opdApplicants: [],
    studentTransfers: [],
    programActivities: [],
    teacherPiketDuties: [],
    teacherPiketJobdesks: [],
    schoolInfoItems: [],
    students: (fullState.students || []).map((s) => ({
      id: s.id,
      nis: s.nis,
      nama: s.nama,
      kelas: s.kelas,
      jenisKelamin: s.jenisKelamin,
      tahunMasuk: s.tahunMasuk,
      status: s.status,
      fotoUrl: s.fotoUrl,
      isPindahan: s.isPindahan,
      jenisPindahan: s.jenisPindahan,
    })),
    teachers: (fullState.teachers || []).map((t) => ({
      ...t,
      noHp: canViewOperations ? t.noHp : maskPhone(t.noHp),
    })),
    counselingRequests: (fullState.counselingRequests || []).map((r) => ({
      ...r,
      noWaSiswa: '',
      uraianSingkat: '[Isi pengajuan dilindungi — khusus Guru BK & Admin]',
      catatanKonselor: r.status === 'Dijadwalkan' ? r.catatanKonselor : '',
      lokasiAtauLink: r.status === 'Dijadwalkan' ? r.lokasiAtauLink : '',
    })),
    studentForms: (fullState.studentForms || []).map((f) => ({
      ...f,
      nis: '',
      noWaKontak: '',
      namaPendampingAtauPenjemput: '',
      tautanLampiran: '',
      tujuanAtauNamaKegiatan: f.jenisFormulir,
      uraianKeperluan: '[Detail pengajuan formulir dilindungi — hanya dilihat Guru & Admin]',
      catatanVerifikator:
        f.status === 'Disetujui' || f.status === 'Ditolak' || f.status === 'Selesai'
          ? f.catatanVerifikator
          : '',
    })),
    campusPresentations: (fullState.campusPresentations || []).map((p) => ({
      ...p,
      catatanPembimbing: '',
    })),
    registrations: canViewOperations
      ? fullState.registrations
      : (fullState.registrations || []).map((r) => ({
          ...r,
          email: '***',
          noHp: maskPhone(r.noHp),
        })),
  };
}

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
    const initial = structuredClone(INITIAL_PORTAL_DATA);
    syncAllExamsInState(initial);
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), 'utf-8');
    return initial;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<PortalState>;
    const hasSchoolProfile = Boolean(parsed.settings?.schoolProfile);
    const settings: PortalSettings = parsed.settings
      ? {
          ...parsed.settings,
          programEditorTeacherIds: Array.isArray(parsed.settings.programEditorTeacherIds)
            ? parsed.settings.programEditorTeacherIds
            : structuredClone(INITIAL_PORTAL_DATA.settings.programEditorTeacherIds),
          schoolProfile: parsed.settings.schoolProfile
            ? {
                ...INITIAL_PORTAL_DATA.settings.schoolProfile!,
                ...parsed.settings.schoolProfile,
              }
            : structuredClone(INITIAL_PORTAL_DATA.settings.schoolProfile),
        }
      : structuredClone(INITIAL_PORTAL_DATA.settings);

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
    const hasAlumni = Array.isArray(parsed.alumni) && parsed.alumni.length > 0;
    const hasStudents = Array.isArray(parsed.students) && parsed.students.length > 0;
    const hasTeachers = Array.isArray(parsed.teachers) && parsed.teachers.length > 0;
    const hasClasses = Array.isArray(parsed.classes) && parsed.classes.length > 0;
    const hasSubjects = Array.isArray(parsed.subjects) && parsed.subjects.length > 0;
    const hasExtracurriculars = Array.isArray(parsed.extracurriculars) && parsed.extracurriculars.length > 0;
    const hasInternships = Array.isArray(parsed.internships) && parsed.internships.length > 0;
    const hasPartnerships = Array.isArray(parsed.partnerships) && parsed.partnerships.length > 0;
    const hasCompetitions = Array.isArray(parsed.competitions) && parsed.competitions.length > 0;
    const hasTahsin = Array.isArray(parsed.tahsinTahfiz) && parsed.tahsinTahfiz.length > 0;
    const hasAchievements = Array.isArray(parsed.achievements) && parsed.achievements.length > 0;
    const hasAttendance = Array.isArray(parsed.attendance) && parsed.attendance.length > 0;
    const hasDiscipline = Array.isArray(parsed.disciplineRecords) && parsed.disciplineRecords.length > 0;
    const hasArchives = Array.isArray(parsed.archives) && parsed.archives.length > 0;
    const hasFacilities = Array.isArray(parsed.facilities) && parsed.facilities.length > 0;
    const hasOsisMembers = Array.isArray(parsed.osisMembers) && parsed.osisMembers.length > 0;
    const hasTeacherTrainings =
      Array.isArray(parsed.teacherTrainings) && parsed.teacherTrainings.length > 0;
    const hasTeacherMeetings =
      Array.isArray(parsed.teacherMeetings) && parsed.teacherMeetings.length > 0;
    const hasLearningGallery =
      Array.isArray(parsed.learningGallery) && parsed.learningGallery.length > 0;
    const hasDiknasCalendar =
      Array.isArray(parsed.diknasCalendar) && parsed.diknasCalendar.length > 0;
    const hasMgmpGroups = Array.isArray(parsed.mgmpGroups) && parsed.mgmpGroups.length > 0;
    const hasMgmpRegistrations =
      Array.isArray(parsed.mgmpRegistrations) && parsed.mgmpRegistrations.length > 0;
    const hasCounselingRequests =
      Array.isArray(parsed.counselingRequests) && parsed.counselingRequests.length > 0;
    const hasCounselingNotes =
      Array.isArray(parsed.counselingNotes) && parsed.counselingNotes.length > 0;
    const hasCampusDirectory =
      Array.isArray(parsed.campusDirectory) && parsed.campusDirectory.length > 0;
    const hasBkPrograms = Array.isArray(parsed.bkPrograms) && parsed.bkPrograms.length > 0;
    const hasExams = Array.isArray(parsed.exams) && parsed.exams.length > 0;
    const hasPmPrograms = Array.isArray(parsed.pmPrograms) && parsed.pmPrograms.length > 0;
    const hasPmSessions = Array.isArray(parsed.pmSessions) && parsed.pmSessions.length > 0;
    const hasDinasDocuments =
      Array.isArray(parsed.dinasDocuments) && parsed.dinasDocuments.length > 0;
    const hasOpdApplicants =
      Array.isArray(parsed.opdApplicants) && parsed.opdApplicants.length > 0;
    const hasStudentTransfers =
      Array.isArray(parsed.studentTransfers) && parsed.studentTransfers.length > 0;
    const hasCampusPresentations =
      Array.isArray(parsed.campusPresentations) && parsed.campusPresentations.length > 0;
    const hasProgramActivities =
      Array.isArray(parsed.programActivities) && parsed.programActivities.length > 0;
    const hasTeacherPiketDuties =
      Array.isArray(parsed.teacherPiketDuties) && parsed.teacherPiketDuties.length > 0;
    const hasTeacherPiketJobdesks =
      Array.isArray(parsed.teacherPiketJobdesks) && parsed.teacherPiketJobdesks.length > 0;
    const hasStudentForms =
      Array.isArray(parsed.studentForms) && parsed.studentForms.length > 0;
    const hasSchoolInfoItems =
      Array.isArray(parsed.schoolInfoItems) && parsed.schoolInfoItems.length > 0;
    const hasProgramEditorConfig = Array.isArray(parsed.settings?.programEditorTeacherIds);

    let teachersBackfilled = false;
    const migratedTeachers: TeacherStaffItem[] = hasTeachers
      ? [...parsed.teachers!]
      : structuredClone(INITIAL_PORTAL_DATA.teachers);
    if (hasTeachers) {
      for (const seedTeacher of INITIAL_PORTAL_DATA.teachers) {
        if (
          !migratedTeachers.some(
            (t) =>
              t.id === seedTeacher.id ||
              t.nama.trim().toLowerCase() === seedTeacher.nama.trim().toLowerCase()
          )
        ) {
          migratedTeachers.push(structuredClone(seedTeacher));
          teachersBackfilled = true;
        }
      }
    }

    let studentsEnriched = false;
    const seedStudentMap = new Map(INITIAL_PORTAL_DATA.students.map((s) => [s.id, s]));
    const migratedStudents: StudentItem[] = hasStudents
      ? parsed.students!.map((st) => {
          const seed = seedStudentMap.get(st.id);
          if (!seed) return st;
          const needsBackfill =
            (st.fotoUrl === undefined && seed.fotoUrl !== undefined) ||
            (st.nisn === undefined && seed.nisn !== undefined) ||
            (st.namaOrangTua === undefined && seed.namaOrangTua !== undefined) ||
            (st.isPindahan === undefined && seed.isPindahan !== undefined) ||
            (st.pindahanId === undefined && seed.pindahanId !== undefined);
          if (!needsBackfill) return st;
          studentsEnriched = true;
          return {
            ...st,
            fotoUrl: st.fotoUrl ?? seed.fotoUrl,
            nisn: st.nisn ?? seed.nisn,
            tempatLahir: st.tempatLahir ?? seed.tempatLahir,
            tanggalLahir: st.tanggalLahir ?? seed.tanggalLahir,
            alamat: st.alamat ?? seed.alamat,
            namaOrangTua: st.namaOrangTua ?? seed.namaOrangTua,
            noHpOrangTua: st.noHpOrangTua ?? seed.noHpOrangTua,
            emailSiswa: st.emailSiswa ?? seed.emailSiswa,
            catatanWaliKelas: st.catatanWaliKelas ?? seed.catatanWaliKelas,
            keterangan: st.keterangan ?? seed.keterangan,
            isPindahan: st.isPindahan ?? seed.isPindahan,
            pindahanId: st.pindahanId ?? seed.pindahanId,
            jenisPindahan: st.jenisPindahan ?? seed.jenisPindahan,
            asalAtauTujuanSekolah: st.asalAtauTujuanSekolah ?? seed.asalAtauTujuanSekolah,
          };
        })
      : structuredClone(INITIAL_PORTAL_DATA.students);

    if (hasStudents && !hasStudentTransfers) {
      for (const seedStudent of INITIAL_PORTAL_DATA.students) {
        if (
          seedStudent.isPindahan &&
          seedStudent.jenisPindahan === 'Masuk' &&
          !migratedStudents.some((s) => s.id === seedStudent.id)
        ) {
          migratedStudents.push(structuredClone(seedStudent));
          studentsEnriched = true;
        }
      }
    }

    let attendanceEnriched = false;
    let baseAttendance: StudentAttendanceItem[] = hasAttendance
      ? [...parsed.attendance!]
      : structuredClone(INITIAL_PORTAL_DATA.attendance);
    if (hasAttendance && !baseAttendance.some((a) => a.id.startsWith('att-m-'))) {
      // Preserve any user-created Izin/Sakit/Alpa items (non-seed IDs) and normalize to monthly fields
      const customUserAbsences: StudentAttendanceItem[] = baseAttendance
        .filter(
          (a) =>
            !a.id.startsWith('att-sem-') &&
            !a.id.startsWith('att-gen-') &&
            !a.id.startsWith('att-arch-') &&
            !/^att-\d+$/.test(a.id) &&
            (a.status === 'Izin' || a.status === 'Sakit' || a.status === 'Alpa')
        )
        .map((a) => {
          const monthKey = (a.bulan || a.tanggal || '').slice(0, 7) || '2026-11';
          return {
            ...a,
            bulan: monthKey,
            tanggal: a.tanggal || `${monthKey}-01`,
            jumlahHari: Math.max(1, Math.min(31, Number(a.jumlahHari) || 1)),
          };
        });
      baseAttendance = [...customUserAbsences, ...structuredClone(INITIAL_PORTAL_DATA.attendance)];
      attendanceEnriched = true;
    } else if (hasAttendance) {
      baseAttendance = baseAttendance.map((a) => {
        const rawStatus = String(a.status);
        const normalizedStatus =
          rawStatus === 'Izin' || rawStatus === 'Sakit' || rawStatus === 'Alpa'
            ? rawStatus
            : 'Izin';
        const monthKey = (a.bulan || a.tanggal || '').slice(0, 7) || '2026-11';
        const days = Math.max(1, Math.min(31, Number(a.jumlahHari) || 1));
        if (a.bulan !== monthKey || a.jumlahHari !== days || a.status !== normalizedStatus) {
          attendanceEnriched = true;
        }
        return {
          ...a,
          bulan: monthKey,
          tanggal: a.tanggal || `${monthKey}-01`,
          status: normalizedStatus,
          jumlahHari: days,
        };
      });
    }

    const migrated: PortalState = {
      settings,
      academicPeriods,
      activities: existingActivities,
      kaldik: existingKaldik,
      schedules: hasSchedules
        ? parsed.schedules!
        : structuredClone(INITIAL_PORTAL_DATA.schedules),
      alumni: hasAlumni
        ? parsed.alumni!
        : structuredClone(INITIAL_PORTAL_DATA.alumni),
      students: migratedStudents,
      teachers: migratedTeachers,
      classes: hasClasses
        ? parsed.classes!
        : structuredClone(INITIAL_PORTAL_DATA.classes),
      subjects: hasSubjects
        ? parsed.subjects!
        : structuredClone(INITIAL_PORTAL_DATA.subjects),
      extracurriculars: hasExtracurriculars
        ? parsed.extracurriculars!
        : structuredClone(INITIAL_PORTAL_DATA.extracurriculars),
      internships: hasInternships
        ? parsed.internships!
        : structuredClone(INITIAL_PORTAL_DATA.internships),
      partnerships: hasPartnerships
        ? parsed.partnerships!
        : structuredClone(INITIAL_PORTAL_DATA.partnerships),
      competitions: hasCompetitions
        ? parsed.competitions!
        : structuredClone(INITIAL_PORTAL_DATA.competitions),
      tahsinTahfiz: hasTahsin
        ? parsed.tahsinTahfiz!
        : structuredClone(INITIAL_PORTAL_DATA.tahsinTahfiz),
      achievements: hasAchievements
        ? parsed.achievements!
        : structuredClone(INITIAL_PORTAL_DATA.achievements),
      attendance: baseAttendance,
      disciplineRecords: hasDiscipline
        ? parsed.disciplineRecords!
        : structuredClone(INITIAL_PORTAL_DATA.disciplineRecords),
      archives: hasArchives
        ? parsed.archives!
        : structuredClone(INITIAL_PORTAL_DATA.archives),
      registrations: existingRegistrations,
      gallery: existingGallery,
      facilities: hasFacilities
        ? parsed.facilities!
        : structuredClone(INITIAL_PORTAL_DATA.facilities),
      osisMembers: hasOsisMembers
        ? parsed.osisMembers!
        : structuredClone(INITIAL_PORTAL_DATA.osisMembers),
      teacherTrainings: hasTeacherTrainings
        ? parsed.teacherTrainings!
        : structuredClone(INITIAL_PORTAL_DATA.teacherTrainings),
      teacherMeetings: hasTeacherMeetings
        ? parsed.teacherMeetings!
        : structuredClone(INITIAL_PORTAL_DATA.teacherMeetings),
      learningGallery: hasLearningGallery
        ? parsed.learningGallery!
        : structuredClone(INITIAL_PORTAL_DATA.learningGallery),
      diknasCalendar: hasDiknasCalendar
        ? parsed.diknasCalendar!
        : structuredClone(INITIAL_PORTAL_DATA.diknasCalendar),
      mgmpGroups: hasMgmpGroups
        ? parsed.mgmpGroups!.map((g) => {
            const seed = INITIAL_PORTAL_DATA.mgmpGroups?.find((sg) => sg.id === g.id);
            return {
              ...g,
              alamat: g.alamat || seed?.alamat || g.lokasiPertemuan || '',
            };
          })
        : structuredClone(INITIAL_PORTAL_DATA.mgmpGroups),
      mgmpRegistrations: hasMgmpRegistrations
        ? parsed.mgmpRegistrations!
        : structuredClone(INITIAL_PORTAL_DATA.mgmpRegistrations),
      counselingRequests: hasCounselingRequests
        ? parsed.counselingRequests!
        : structuredClone(INITIAL_PORTAL_DATA.counselingRequests),
      counselingNotes: hasCounselingNotes
        ? parsed.counselingNotes!
        : structuredClone(INITIAL_PORTAL_DATA.counselingNotes),
      campusDirectory: hasCampusDirectory
        ? parsed.campusDirectory!
        : structuredClone(INITIAL_PORTAL_DATA.campusDirectory),
      bkPrograms: hasBkPrograms
        ? parsed.bkPrograms!
        : structuredClone(INITIAL_PORTAL_DATA.bkPrograms),
      exams: hasExams
        ? parsed.exams!
        : structuredClone(INITIAL_PORTAL_DATA.exams),
      pmPrograms: hasPmPrograms
        ? parsed.pmPrograms!
        : structuredClone(INITIAL_PORTAL_DATA.pmPrograms),
      pmSessions: hasPmSessions
        ? parsed.pmSessions!
        : structuredClone(INITIAL_PORTAL_DATA.pmSessions),
      dinasDocuments: hasDinasDocuments
        ? parsed.dinasDocuments!
        : structuredClone(INITIAL_PORTAL_DATA.dinasDocuments),
      opdApplicants: hasOpdApplicants
        ? parsed.opdApplicants!
        : structuredClone(INITIAL_PORTAL_DATA.opdApplicants),
      studentTransfers: hasStudentTransfers
        ? parsed.studentTransfers!
        : structuredClone(INITIAL_PORTAL_DATA.studentTransfers),
      campusPresentations: hasCampusPresentations
        ? parsed.campusPresentations!
        : structuredClone(INITIAL_PORTAL_DATA.campusPresentations),
      programActivities: hasProgramActivities
        ? parsed.programActivities!
        : structuredClone(INITIAL_PORTAL_DATA.programActivities),
      teacherPiketDuties: hasTeacherPiketDuties
        ? parsed.teacherPiketDuties!
        : structuredClone(INITIAL_PORTAL_DATA.teacherPiketDuties),
      teacherPiketJobdesks: hasTeacherPiketJobdesks
        ? parsed.teacherPiketJobdesks!
        : structuredClone(INITIAL_PORTAL_DATA.teacherPiketJobdesks),
      studentForms: hasStudentForms
        ? parsed.studentForms!
        : structuredClone(INITIAL_PORTAL_DATA.studentForms),
      schoolInfoItems: hasSchoolInfoItems
        ? parsed.schoolInfoItems!
        : structuredClone(INITIAL_PORTAL_DATA.schoolInfoItems),
      notifications: Array.isArray(parsed.notifications)
        ? parsed.notifications
        : structuredClone(INITIAL_PORTAL_DATA.notifications),
      blocks: Array.isArray(parsed.blocks)
        ? parsed.blocks.map((blk) =>
            blk.id === 'blk-5' &&
            blk.title === 'Sorotan Galeri Dokumentasi Orang Tua & Staf'
              ? { ...blk, title: 'Sorotan Galeri Kegiatan Orang Tua & Staf' }
              : blk
          )
        : structuredClone(INITIAL_PORTAL_DATA.blocks),
    };

    // Backfill AKM Kelas 11 & TKA Kelas 12 exams + Bimbel Ruangguru / NF partnerships into existing DB
    let examsBackfilled = false;
    if (hasExams) {
      const existingExamList = migrated.exams || [];
      migrated.exams = existingExamList.map((ex) => {
        if (ex.id === 'exm-1' && ex.namaUjian === 'Asesmen Nasional Berbasis Komputer (ANBK) Jenjang SMA/MA') {
          examsBackfilled = true;
          return {
            ...ex,
            namaUjian: 'AKM Kelas XI (Asesmen Nasional Berbasis Komputer / ANBK)',
            jenisUjian: 'AKM (Asesmen Kompetensi Minimum)',
            sasaranPeserta: 'Siswa Kelas XI (45 Utama + 5 Cadangan)',
            cakupanMapel: 'AKM Literasi Membaca, AKM Numerasi, Survei Karakter & Sulingjar',
          };
        }
        if (ex.id === 'exm-6' && ex.namaUjian === 'Tes Kemampuan Akademik (TKA) & Pemetaan Mutu Dinas Kelas XII') {
          examsBackfilled = true;
          return {
            ...ex,
            namaUjian: 'TKA Kelas XII (Tes Kemampuan Akademik Dinas)',
          };
        }
        return ex;
      });
      for (const seedId of ['exm-10', 'exm-11', 'exm-12']) {
        if (!migrated.exams.some((e) => e.id === seedId)) {
          const seedEx = INITIAL_PORTAL_DATA.exams?.find((e) => e.id === seedId);
          if (seedEx) {
            migrated.exams.push(structuredClone(seedEx));
            examsBackfilled = true;
          }
        }
      }
    }

    let partnershipsBackfilled = false;
    if (hasPartnerships) {
      let currentPartners = migrated.partnerships || [];
      if (currentPartners.some((p) => p.id === 'kjs-8')) {
        currentPartners = currentPartners.filter((p) => p.id !== 'kjs-8');
        partnershipsBackfilled = true;
      }
      if (!currentPartners.some((p) => p.id === 'kjs-7')) {
        const seedPartner = INITIAL_PORTAL_DATA.partnerships.find((p) => p.id === 'kjs-7');
        if (seedPartner) {
          currentPartners.push(structuredClone(seedPartner));
          partnershipsBackfilled = true;
        }
      }
      migrated.partnerships = currentPartners;
    }

    let pmMigrated = false;
    if (hasPmPrograms) {
      const currentProgs = migrated.pmPrograms || [];
      if (currentProgs.some((p) => p.id === 'pm-3' || p.id === 'pm-5' || !/ruangguru/i.test(p.mitraLuar))) {
        migrated.pmPrograms = structuredClone(INITIAL_PORTAL_DATA.pmPrograms);
        pmMigrated = true;
      }
    }
    if (hasPmSessions) {
      const currentSess = migrated.pmSessions || [];
      const hasLegacyOrMissingMapel =
        currentSess.some((s) => !/ruangguru/i.test(s.mitraLuar)) ||
        currentSess.some((s) => !s.mataPelajaran && s.id.startsWith('pms-'));
      if (hasLegacyOrMissingMapel) {
        const customRuangguru = currentSess.filter(
          (s) => !s.id.startsWith('pms-') && /ruangguru/i.test(s.mitraLuar)
        );
        migrated.pmSessions = [
          ...customRuangguru,
          ...structuredClone(INITIAL_PORTAL_DATA.pmSessions || []),
        ];
        pmMigrated = true;
      }
    }

    let dinasDocsMigrated = false;
    if (hasDinasDocuments) {
      const currentDocs = migrated.dinasDocuments || [];
      const needsDocUrlUpgrade =
        currentDocs.some(
          (d) =>
            d.id === 'ddoc-1' &&
            d.urlPdf.includes('/Details/312015/')
        ) ||
        currentDocs.some(
          (d) =>
            d.id === 'ddoc-2' &&
            d.urlPdf === 'https://kurikulum.kemendikdasmen.go.id/'
        ) ||
        !currentDocs.some((d) => d.id === 'ddoc-11');
      if (needsDocUrlUpgrade) {
        const customDocs = currentDocs.filter((d) => !/^ddoc-\d+$/.test(d.id));
        migrated.dinasDocuments = [
          ...customDocs,
          ...structuredClone(INITIAL_PORTAL_DATA.dinasDocuments || []),
        ];
        dinasDocsMigrated = true;
      }
    }

    let campusesMigrated = false;
    if (hasCampusDirectory) {
      const currentCampuses = migrated.campusDirectory || [];
      if (
        !currentCampuses.some((c) => c.kode === 'PTN-127') ||
        !currentCampuses.some((c) => Boolean(c.statusPtn))
      ) {
        const customCampuses = currentCampuses.filter((c) => !/^cmp-(\d+|ptn-\d+)$/.test(c.id));
        migrated.campusDirectory = [
          ...customCampuses,
          ...structuredClone(INITIAL_PORTAL_DATA.campusDirectory || []),
        ];
        campusesMigrated = true;
      }
    }

    let subjectsMigrated = false;
    if (hasSubjects) {
      const currentSubjects = migrated.subjects || [];
      if (
        !currentSubjects.some((s) => s.id === 'sub-10-pai') ||
        !currentSubjects.some((s) => s.id === 'sub-12-pkwu')
      ) {
        const customSubjects = currentSubjects.filter(
          (s) => !/^sub-\d+$/.test(s.id) && !/^sub-(10|11|12)-/.test(s.id)
        );
        migrated.subjects = [
          ...structuredClone(INITIAL_PORTAL_DATA.subjects || []),
          ...customSubjects,
        ];
        subjectsMigrated = true;
      }
    }

    let diknasNationalDaysBackfilled = false;
    if (hasDiknasCalendar) {
      const existingCal = migrated.diknasCalendar || [];
      const existingIds = new Set(existingCal.map((item) => item.id));
      const existingKeys = new Set(
        existingCal.map(
          (item) => `${item.tanggalMulai}::${item.judul.trim().toLowerCase()}`
        )
      );
      const additions: DiknasCalendarItem[] = [];
      for (const seedItem of INITIAL_PORTAL_DATA.diknasCalendar || []) {
        if (!seedItem.id.startsWith('dkn-nat-') && seedItem.id !== 'dkn-2026-02') {
          continue;
        }
        const key = `${seedItem.tanggalMulai}::${seedItem.judul.trim().toLowerCase()}`;
        if (!existingIds.has(seedItem.id) && !existingKeys.has(key)) {
          additions.push(structuredClone(seedItem));
          existingIds.add(seedItem.id);
          existingKeys.add(key);
        }
      }
      if (additions.length > 0) {
        migrated.diknasCalendar = [...existingCal, ...additions].sort((a, b) =>
          a.tanggalMulai.localeCompare(b.tanggalMulai)
        );
        diknasNationalDaysBackfilled = true;
      }
    }

    const blk5Migrated = Array.isArray(parsed.blocks)
      ? parsed.blocks.some(
          (blk) =>
            blk.id === 'blk-5' && blk.title === 'Sorotan Galeri Dokumentasi Orang Tua & Staf'
        )
      : false;

    let transfersReconciled = false;
    const transferList = migrated.studentTransfers || [];
    const keluarTransferIds = new Set(
      transferList.filter((t) => t.jenis === 'Keluar').map((t) => t.id)
    );
    const filteredOutKeluarStudents = migrated.students.filter((s) => {
      if (s.jenisPindahan === 'Keluar') return false;
      if (s.pindahanId && keluarTransferIds.has(s.pindahanId)) return false;
      return true;
    });
    if (filteredOutKeluarStudents.length !== migrated.students.length) {
      migrated.students = filteredOutKeluarStudents;
      transfersReconciled = true;
    }

    for (const tr of transferList) {
      if (tr.jenis === 'Keluar') {
        if (tr.studentId) {
          tr.studentId = undefined;
          transfersReconciled = true;
        }
        continue;
      }
      if (tr.status === 'Dibatalkan') continue;
      const targetKey = tr.namaSiswa.trim().toLowerCase();
      const targetNis = tr.nis.trim();
      const studentIdx = migrated.students.findIndex(
        (s) =>
          (tr.studentId && s.id === tr.studentId) ||
          (targetNis && s.nis.trim() === targetNis) ||
          s.nama.trim().toLowerCase() === targetKey
      );
      if (studentIdx >= 0) {
        const existing = migrated.students[studentIdx];
        if (
          tr.studentId !== existing.id ||
          !existing.isPindahan ||
          existing.pindahanId !== tr.id ||
          existing.jenisPindahan !== 'Masuk' ||
          existing.keterangan !== 'Pindahan' ||
          existing.status !== 'Aktif'
        ) {
          migrated.students[studentIdx] = {
            ...existing,
            status: 'Aktif',
            keterangan: 'Pindahan',
            isPindahan: true,
            pindahanId: tr.id,
            jenisPindahan: 'Masuk',
            asalAtauTujuanSekolah: tr.asalSekolah,
          };
          tr.studentId = existing.id;
          transfersReconciled = true;
        }
      } else {
        const newStudentId = tr.studentId || makeId('std');
        migrated.students.push({
          id: newStudentId,
          nis: tr.nis,
          ...(tr.nisn ? { nisn: tr.nisn } : {}),
          nama: tr.namaSiswa,
          kelas: tr.masukKeKelas,
          jenisKelamin: tr.jenisKelamin,
          tahunMasuk: tr.tahunMasuk || String(new Date().getFullYear()),
          status: 'Aktif',
          keterangan: 'Pindahan',
          isPindahan: true,
          pindahanId: tr.id,
          jenisPindahan: 'Masuk',
          asalAtauTujuanSekolah: tr.asalSekolah,
          catatanWaliKelas: tr.catatan || `Siswa pindahan masuk dari ${tr.asalSekolah}.`,
          createdAt: tr.createdAt || new Date().toISOString(),
        });
        tr.studentId = newStudentId;
        transfersReconciled = true;
      }
    }

    if (
      !hasSchoolProfile ||
      !hasPeriods ||
      !hasSchedules ||
      !hasAlumni ||
      !hasStudents ||
      studentsEnriched ||
      !hasTeachers ||
      !hasClasses ||
      !hasSubjects ||
      !hasExtracurriculars ||
      !hasInternships ||
      !hasPartnerships ||
      partnershipsBackfilled ||
      !hasCompetitions ||
      !hasTahsin ||
      !hasAchievements ||
      !hasAttendance ||
      attendanceEnriched ||
      !hasDiscipline ||
      !hasArchives ||
      !hasFacilities ||
      !hasOsisMembers ||
      !hasTeacherTrainings ||
      !hasTeacherMeetings ||
      !hasLearningGallery ||
      !hasDiknasCalendar ||
      !hasMgmpGroups ||
      !hasMgmpRegistrations ||
      !hasCounselingRequests ||
      !hasCounselingNotes ||
      !hasCampusDirectory ||
      !hasBkPrograms ||
      !hasExams ||
      examsBackfilled ||
      !hasPmPrograms ||
      !hasPmSessions ||
      !hasDinasDocuments ||
      !hasOpdApplicants ||
      !hasStudentTransfers ||
      !hasCampusPresentations ||
      !hasProgramActivities ||
      !hasTeacherPiketDuties ||
      !hasTeacherPiketJobdesks ||
      !hasStudentForms ||
      !hasSchoolInfoItems ||
      !hasProgramEditorConfig ||
      teachersBackfilled ||
      transfersReconciled ||
      dinasDocsMigrated ||
      campusesMigrated ||
      subjectsMigrated ||
      diknasNationalDaysBackfilled ||
      pmMigrated ||
      blk5Migrated
    ) {
      if (!hasExams || examsBackfilled) {
        syncAllExamsInState(migrated);
      }
      fs.writeFileSync(DB_FILE, JSON.stringify(migrated, null, 2), 'utf-8');
    }
    return migrated;
  } catch {
    const fallback = structuredClone(INITIAL_PORTAL_DATA);
    syncAllExamsInState(fallback);
    fs.writeFileSync(DB_FILE, JSON.stringify(fallback, null, 2), 'utf-8');
    return fallback;
  }
}

function mapExamStatusToActivityStatus(status: ExamItem['status']): ActivityItem['status'] {
  if (status === 'Selesai') return 'Selesai';
  if (status === 'Berlangsung') return 'Berlangsung';
  return 'Akan Datang';
}

function syncSingleExamInState(targetState: PortalState, exam: ExamItem): ExamItem {
  const nextExam: ExamItem = { ...exam };
  const kaldikTitle =
    nextExam.kelompok === 'Ujian Dinas' && !nextExam.namaUjian.toLowerCase().includes('dinas')
      ? `${nextExam.namaUjian}`
      : nextExam.namaUjian;
  const kaldikNote = [
    `[${nextExam.kelompok} · ${nextExam.kode}]`,
    nextExam.penyelenggara,
    nextExam.keterangan,
  ]
    .filter(Boolean)
    .join(' — ')
    .slice(0, 500);

  // 1. Sync to Kaldik
  if (nextExam.syncToKaldik) {
    const kaldikList = [...(targetState.kaldik || [])];
    let kIdx = nextExam.linkedKaldikId
      ? kaldikList.findIndex((k) => k.id === nextExam.linkedKaldikId)
      : -1;
    if (kIdx === -1) {
      kIdx = kaldikList.findIndex(
        (k) =>
          k.tahunAjaran === nextExam.tahunAjaran &&
          k.semester === nextExam.semester &&
          k.judul.trim().toLowerCase() === nextExam.namaUjian.trim().toLowerCase()
      );
    }
    if (kIdx !== -1) {
      const existingK = kaldikList[kIdx];
      kaldikList[kIdx] = {
        ...existingK,
        judul: kaldikTitle,
        tanggalMulai: nextExam.tanggalMulai,
        tanggalSelesai: nextExam.tanggalSelesai || nextExam.tanggalMulai,
        kategori: 'Asesmen & Ujian',
        semester: nextExam.semester,
        tahunAjaran: nextExam.tahunAjaran,
        keterangan: kaldikNote,
        untukSiapa: nextExam.sasaranPeserta || 'Seluruh Siswa',
      };
      nextExam.linkedKaldikId = existingK.id;
    } else {
      const newKalId = nextExam.linkedKaldikId || `kal-${nextExam.id}`;
      kaldikList.push({
        id: newKalId,
        judul: kaldikTitle,
        tanggalMulai: nextExam.tanggalMulai,
        tanggalSelesai: nextExam.tanggalSelesai || nextExam.tanggalMulai,
        kategori: 'Asesmen & Ujian',
        semester: nextExam.semester,
        tahunAjaran: nextExam.tahunAjaran,
        keterangan: kaldikNote,
        untukSiapa: nextExam.sasaranPeserta || 'Seluruh Siswa',
      });
      nextExam.linkedKaldikId = newKalId;
    }
    targetState.kaldik = kaldikList.sort((a, b) => a.tanggalMulai.localeCompare(b.tanggalMulai));
  } else if (nextExam.linkedKaldikId) {
    targetState.kaldik = (targetState.kaldik || []).filter(
      (k) => k.id !== nextExam.linkedKaldikId
    );
    nextExam.linkedKaldikId = undefined;
  }

  // 2. Sync to Activities (Jadwal Kegiatan)
  if (nextExam.syncToActivities) {
    const actList = [...(targetState.activities || [])];
    let aIdx = nextExam.linkedActivityId
      ? actList.findIndex((a) => a.id === nextExam.linkedActivityId)
      : -1;
    if (aIdx === -1) {
      aIdx = actList.findIndex(
        (a) =>
          a.tahunAjaran === nextExam.tahunAjaran &&
          a.semester === nextExam.semester &&
          a.nama.trim().toLowerCase() === nextExam.namaUjian.trim().toLowerCase()
      );
    }
    const actDesc = [
      `[${nextExam.kelompok} · ${nextExam.jenisUjian}] ${nextExam.cakupanMapel}.`,
      nextExam.keterangan,
    ]
      .filter(Boolean)
      .join(' ')
      .slice(0, 600);
    const actStatus = mapExamStatusToActivityStatus(nextExam.status);

    if (aIdx !== -1) {
      const existingA = actList[aIdx];
      actList[aIdx] = {
        ...existingA,
        nama: nextExam.namaUjian,
        kategori: 'Akademik',
        tanggalMulai: nextExam.tanggalMulai,
        tanggalSelesai: nextExam.tanggalSelesai || nextExam.tanggalMulai,
        waktu: nextExam.waktu || existingA.waktu,
        lokasi: nextExam.lokasi || existingA.lokasi,
        pembina: nextExam.penanggungJawab || nextExam.penyelenggara,
        pesertaTarget: nextExam.sasaranPeserta || existingA.pesertaTarget,
        status: actStatus,
        tahunAjaran: nextExam.tahunAjaran,
        semester: nextExam.semester,
        deskripsi: actDesc,
        wajib: true,
      };
      nextExam.linkedActivityId = existingA.id;
    } else {
      const newActId = nextExam.linkedActivityId || `act-${nextExam.id}`;
      actList.unshift({
        id: newActId,
        kode: nextExam.kode,
        nama: nextExam.namaUjian,
        kategori: 'Akademik',
        tanggalMulai: nextExam.tanggalMulai,
        tanggalSelesai: nextExam.tanggalSelesai || nextExam.tanggalMulai,
        waktu: nextExam.waktu || '07:15 - 12:30 WIB',
        lokasi: nextExam.lokasi || 'Ruang Ujian Sekolah',
        pembina: nextExam.penanggungJawab || nextExam.penyelenggara || 'Panitia Ujian',
        pesertaTarget: nextExam.sasaranPeserta || 'Seluruh Siswa',
        kuota: 720,
        terdaftar: nextExam.status === 'Selesai' ? 720 : 0,
        status: actStatus,
        tahunAjaran: nextExam.tahunAjaran,
        semester: nextExam.semester,
        deskripsi: actDesc,
        wajib: true,
        persyaratan: nextExam.dasarSurat
          ? `Sesuai ${nextExam.dasarSurat} dan membawa kartu peserta ujian.`
          : 'Membawa kartu peserta ujian resmi dan hadir 15 menit sebelum sesi dimulai.',
      });
      nextExam.linkedActivityId = newActId;
    }
    targetState.activities = actList;
  } else if (nextExam.linkedActivityId) {
    targetState.activities = (targetState.activities || []).filter(
      (a) => a.id !== nextExam.linkedActivityId
    );
    nextExam.linkedActivityId = undefined;
  }

  return nextExam;
}

function syncAllExamsInState(targetState: PortalState) {
  const exams = targetState.exams || [];
  targetState.exams = exams.map((exm) => syncSingleExamInState(targetState, exm));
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
  app.use('/api', (_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  function broadcast(event: string, payload: unknown) {
    const safePayload =
      event === 'state:updated' || event === 'sync:state'
        ? sanitizePortalForViewer(payload as PortalState, null)
        : payload;
    const message = JSON.stringify({
      event,
      payload: safePayload,
      timestamp: new Date().toISOString(),
    });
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
        payload: sanitizePortalForViewer(state, null),
        timestamp: new Date().toISOString(),
      })
    );
  });

  function requireRoles(allowed: UserRole[]): express.RequestHandler {
    return (req, res, next) => {
      const session = verifyPortalTokenFromRequest(req);
      if (!session) {
        return res.status(401).json({
          ok: false,
          message: 'Sesi otorisasi diperlukan. Silakan aktifkan peran pengguna terlebih dahulu.',
        });
      }
      if (!allowed.includes(session.role)) {
        return res.status(403).json({
          ok: false,
          message: 'Akses ditolak: peran aktif Anda tidak berwenang melakukan perubahan ini.',
        });
      }
      next();
    };
  }

  // Centralized Route-Level Authorization Guard across all /api routes
  app.use('/api', (req, res, next) => {
    const p = req.path;
    const method = req.method.toUpperCase();

    // Public / auth bootstrap & read routes
    if (
      p === '/portal' ||
      p === '/auth/status' ||
      p === '/auth/admin-setup' ||
      p === '/auth/role-session' ||
      p === '/admin/verify' ||
      p === '/dinas-info' ||
      p === '/dinas-info/article' ||
      p.startsWith('/archives/files/')
    ) {
      return next();
    }

    // Student/User self-service form submissions (strictly validated in route handlers)
    if (
      method === 'POST' &&
      (p === '/registrations' ||
        p === '/bk/requests' ||
        p === '/mgmp-registrations' ||
        p === '/student-forms')
    ) {
      return next();
    }

    // Admin-only routes
    if (
      p === '/backup' ||
      p === '/settings' ||
      p.startsWith('/periods') ||
      p.startsWith('/blocks') ||
      p === '/activities/duplicate' ||
      p === '/exams/sync-all' ||
      p === '/notifications' ||
      p === '/school-info/featured' ||
      p.startsWith('/osis')
    ) {
      return requireRoles(['admin'])(req, res, next);
    }

    // Admin, Guru, or Staf operational routes
    if (
      p.startsWith('/activities') ||
      p.startsWith('/kaldik') ||
      p.startsWith('/schedules') ||
      p.startsWith('/alumni') ||
      p.startsWith('/archives') ||
      p.startsWith('/gallery') ||
      p.startsWith('/registrations')
    ) {
      return requireRoles(['admin', 'guru', 'staf'])(req, res, next);
    }

    // All remaining academic, student, BK, discipline, transfer, OPD & campus routes: Guru & Admin
    return requireRoles(['admin', 'guru'])(req, res, next);
  });

  // --- API Routes ---

  app.get('/api/auth/status', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      adminConfigured: isAdminConfigured(),
      envManaged: Boolean(ENV_ADMIN_PIN),
    });
  });

  app.post('/api/auth/admin-setup', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (isAdminConfigured()) {
      return res.status(403).json({
        ok: false,
        message: 'PIN Admin sudah dikonfigurasi. Gunakan formulir verifikasi Admin.',
      });
    }
    const pin = String(req.body?.pin ?? '').trim();
    if (pin.length < 4 || pin.length > 64) {
      return res.status(400).json({
        ok: false,
        message: 'PIN Admin minimal 4 karakter dan maksimal 64 karakter.',
      });
    }
    writeStoredAdminCred(pin);
    const { token, expiresIn } = signPortalToken('admin');
    return res.status(201).json({ ok: true, role: 'admin', token, expiresIn });
  });

  app.post('/api/auth/role-session', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const requested = String(req.body?.role ?? 'siswa') as UserRole;
    if (requested === 'admin') {
      return res.status(403).json({
        ok: false,
        message: 'Mode Admin Sekolah hanya dapat diaktifkan melalui verifikasi PIN.',
      });
    }
    if (!VALID_PORTAL_ROLES.has(requested)) {
      return res.status(400).json({ ok: false, message: 'Peran pengguna tidak valid.' });
    }
    let resolvedTeacherId: string | null = null;
    let resolvedTeacherName: string | null = null;
    if (requested === 'guru') {
      const requestedTeacherId = String(req.body?.teacherId ?? '').trim();
      const teachers = state.teachers || [];
      if (requestedTeacherId) {
        const matched = teachers.find((t) => t.id === requestedTeacherId);
        if (!matched) {
          return res.status(400).json({
            ok: false,
            message: 'Akun guru yang dipilih tidak ditemukan dalam data PTK.',
          });
        }
        resolvedTeacherId = matched.id;
        resolvedTeacherName = matched.nama;
      } else if (teachers.length > 0) {
        resolvedTeacherId = teachers[0].id;
        resolvedTeacherName = teachers[0].nama;
      }
    }
    const { token, expiresIn } = signPortalToken(requested, resolvedTeacherId);
    return res.json({
      ok: true,
      role: requested,
      teacherId: resolvedTeacherId,
      teacherName: resolvedTeacherName,
      token,
      expiresIn,
    });
  });

  app.get('/api/portal', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const session = verifyPortalTokenFromRequest(req);
    res.json(sanitizePortalForViewer(state, session?.role || null));
  });

  app.post('/api/admin/verify', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isAdminConfigured()) {
      return res.status(409).json({
        ok: false,
        needsSetup: true,
        message: 'PIN Admin awal belum diatur. Silakan buat PIN Admin terlebih dahulu.',
      });
    }
    const pin = String(req.body?.pin ?? '').trim();
    if (verifyAdminPasscode(pin)) {
      const { token, expiresIn } = signPortalToken('admin');
      return res.json({ ok: true, role: 'admin', token, expiresIn });
    }
    return res.status(401).json({ ok: false, message: 'Kode akses admin tidak sesuai.' });
  });

  app.get('/api/backup', requireRoles(['admin']), (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    const moduleParam = String(req.query.module || 'all').trim();
    const tahunAjaran = String(req.query.tahunAjaran || '').trim();
    const semester = String(req.query.semester || '').trim();

    const matchesPeriod = (item: { tahunAjaran?: string; semester?: string }) => {
      if (tahunAjaran && item.tahunAjaran && item.tahunAjaran !== tahunAjaran) return false;
      if (semester && item.semester && item.semester !== semester) return false;
      return true;
    };

    const backupModules: Record<string, unknown> = {
      settings: state.settings,
      academicPeriods: state.academicPeriods,
      activities: (state.activities || []).filter(matchesPeriod),
      kaldik: (state.kaldik || []).filter(matchesPeriod),
      schedules: (state.schedules || []).filter(matchesPeriod),
      students: state.students || [],
      studentTransfers: (state.studentTransfers || []).filter((t) =>
        !tahunAjaran || !t.tahunAjaran ? true : t.tahunAjaran === tahunAjaran
      ),
      opdApplicants: (state.opdApplicants || []).filter((o) =>
        !tahunAjaran || !o.tahunAjaran ? true : o.tahunAjaran === tahunAjaran
      ),
      disciplineRecords: (state.disciplineRecords || []).filter(matchesPeriod),
      attendance: (state.attendance || []).filter(matchesPeriod),
      achievements: (state.achievements || []).filter(matchesPeriod),
      tahsinTahfiz: (state.tahsinTahfiz || []).filter(matchesPeriod),
      counselingRequests: (state.counselingRequests || []).filter(matchesPeriod),
      counselingNotes: (state.counselingNotes || []).filter(matchesPeriod),
      studentForms: (state.studentForms || []).filter(matchesPeriod),
      campusPresentations: (state.campusPresentations || []).filter((p) =>
        !tahunAjaran || !p.tahunAjaran ? true : p.tahunAjaran === tahunAjaran
      ),
      programActivities: (state.programActivities || []).filter(matchesPeriod),
      schoolInfoItems: (state.schoolInfoItems || []).filter(matchesPeriod),
      teacherPiketDuties: (state.teacherPiketDuties || []).filter(matchesPeriod),
      teacherPiketJobdesks: state.teacherPiketJobdesks || [],
      campusDirectory: state.campusDirectory || [],
      bkPrograms: state.bkPrograms || [],
      teachers: state.teachers || [],
      classes: state.classes || [],
      subjects: state.subjects || [],
      alumni: state.alumni || [],
      archives: (state.archives || []).filter(matchesPeriod),
      exams: (state.exams || []).filter(matchesPeriod),
      pmPrograms: (state.pmPrograms || []).filter(matchesPeriod),
      pmSessions: (state.pmSessions || []).filter(matchesPeriod),
    };

    const selectedData =
      moduleParam && moduleParam !== 'all' && moduleParam in backupModules
        ? { [moduleParam]: backupModules[moduleParam] }
        : backupModules;

    res.json({
      confidentialityNotice:
        'DOKUMEN CADANGAN RAHASIA INTERNAL SEKOLAH — Simpan di media terenkripsi milik pengelola resmi.',
      exportedAt: new Date().toISOString(),
      schoolName: state.settings.schoolName,
      dataMode: state.settings.dataMode || 'simulasi',
      filters: {
        module: moduleParam || 'all',
        tahunAjaran: tahunAjaran || 'Semua',
        semester: semester || 'Semua',
      },
      data: selectedData,
    });
  });

  app.patch('/api/settings', requireRoles(['admin']), (req, res) => {
    const body = req.body as Partial<PortalSettings> & {
      menuOrder?: PageId[] | null;
      studentMenuOrder?: PageId[] | null;
    };
    const nextSettings: PortalSettings = {
      ...state.settings,
      ...(body.schoolName ? { schoolName: String(body.schoolName).slice(0, 120) } : {}),
      ...(body.academicYear ? { academicYear: String(body.academicYear).slice(0, 30) } : {}),
      ...(body.activeSemester === 'Ganjil' || body.activeSemester === 'Genap'
        ? { activeSemester: body.activeSemester }
        : {}),
      ...(body.motto !== undefined ? { motto: String(body.motto).slice(0, 260) } : {}),
      ...(body.coverImage && sanitizeSafeWebUrl(body.coverImage, true)
        ? { coverImage: sanitizeSafeWebUrl(body.coverImage, true) }
        : {}),
      ...(body.tahsinReminderQuote !== undefined
        ? { tahsinReminderQuote: String(body.tahsinReminderQuote).slice(0, 320) }
        : {}),
      ...(body.tahsinTargetNote !== undefined
        ? { tahsinTargetNote: String(body.tahsinTargetNote).slice(0, 320) }
        : {}),
      ...(body.achievementTargetNote !== undefined
        ? { achievementTargetNote: String(body.achievementTargetNote).slice(0, 320) }
        : {}),
      ...(body.attendanceMinPct !== undefined
        ? { attendanceMinPct: Math.max(50, Math.min(100, Number(body.attendanceMinPct) || 90)) }
        : {}),
      ...(body.disciplineTargetNote !== undefined
        ? { disciplineTargetNote: String(body.disciplineTargetNote).slice(0, 320) }
        : {}),
      ...(body.dataMode === 'simulasi' || body.dataMode === 'sekolah'
        ? {
            dataMode: body.dataMode,
            dataModeUpdatedAt: new Date().toISOString(),
          }
        : {}),
      ...(body.dataModeNote !== undefined
        ? { dataModeNote: String(body.dataModeNote).slice(0, 260) }
        : {}),
      ...(body.schoolProfile
        ? {
            schoolProfile: {
              ...(state.settings.schoolProfile || INITIAL_PORTAL_DATA.settings.schoolProfile!),
              ...Object.fromEntries(
                Object.entries(body.schoolProfile).map(([k, v]) => [
                  k,
                  typeof v === 'string' ? v.slice(0, 320) : '',
                ])
              ),
            },
          }
        : {}),
    };
    if (body.schoolProfile?.namaSekolah && !body.schoolName) {
      nextSettings.schoolName = String(body.schoolProfile.namaSekolah).trim().slice(0, 120) || nextSettings.schoolName;
    }
    if (body.menuOrder === null || (Array.isArray(body.menuOrder) && body.menuOrder.length === 0)) {
      delete nextSettings.menuOrder;
    } else if (Array.isArray(body.menuOrder)) {
      const cleaned = Array.from(
        new Set(body.menuOrder.map((id) => String(id).trim().slice(0, 40)).filter(Boolean))
      ) as PageId[];
      if (cleaned.length > 0) {
        nextSettings.menuOrder = cleaned;
      }
    }
    if (
      body.studentMenuOrder === null ||
      (Array.isArray(body.studentMenuOrder) && body.studentMenuOrder.length === 0)
    ) {
      delete nextSettings.studentMenuOrder;
    } else if (Array.isArray(body.studentMenuOrder)) {
      const cleanedStudentOrder = Array.from(
        new Set(body.studentMenuOrder.map((id) => String(id).trim().slice(0, 40)).filter(Boolean))
      ) as PageId[];
      if (cleanedStudentOrder.length > 0) {
        nextSettings.studentMenuOrder = cleanedStudentOrder;
      }
    }
    if (Array.isArray(body.programEditorTeacherIds)) {
      const validTeacherIds = new Set((state.teachers || []).map((t) => t.id));
      nextSettings.programEditorTeacherIds = Array.from(
        new Set(
          body.programEditorTeacherIds
            .map((id) => String(id).trim())
            .filter((id) => Boolean(id) && validTeacherIds.has(id))
        )
      );
    }
    state.settings = nextSettings;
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
      ...(body.driveFolderId ? { driveFolderId: String(body.driveFolderId).slice(0, 160) } : {}),
      ...(body.driveFolderName ? { driveFolderName: String(body.driveFolderName).slice(0, 160) } : {}),
      ...(sanitizeSafeWebUrl(body.driveFolderUrl)
        ? { driveFolderUrl: sanitizeSafeWebUrl(body.driveFolderUrl) }
        : {}),
      ...(Array.isArray(body.driveFiles)
        ? {
            driveFiles: body.driveFiles.slice(0, 50).map((f) => ({
              ...f,
              webViewLink: sanitizeSafeWebUrl(f?.webViewLink) || undefined,
            })),
          }
        : {}),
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
      driveFolderUrl:
        body.driveFolderUrl !== undefined
          ? sanitizeSafeWebUrl(body.driveFolderUrl)
          : prev.driveFolderUrl,
      driveFiles: Array.isArray(body.driveFiles)
        ? body.driveFiles.slice(0, 50).map((f) => ({
            ...f,
            webViewLink: sanitizeSafeWebUrl(f?.webViewLink) || undefined,
          }))
        : prev.driveFiles,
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
    state.exams = (state.exams || []).map((ex) =>
      ex.linkedActivityId === id ? { ...ex, syncToActivities: false, linkedActivityId: undefined } : ex
    );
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
    const { id } = req.params;
    state.kaldik = state.kaldik.filter((k) => k.id !== id);
    state.exams = (state.exams || []).map((ex) =>
      ex.linkedKaldikId === id ? { ...ex, syncToKaldik: false, linkedKaldikId: undefined } : ex
    );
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

  // Alumni Data CRUD
  app.post('/api/alumni', (req, res) => {
    const body = req.body as Partial<AlumniItem>;
    if (!body.tahunLulusan || !body.nama || !body.jurusan || !body.kampus) {
      return res
        .status(400)
        .json({ message: 'Tahun lulusan, nama, jurusan, dan kampus wajib diisi.' });
    }
    const item: AlumniItem = {
      id: makeId('alm'),
      tahunLulusan: String(body.tahunLulusan).trim().slice(0, 12),
      nama: String(body.nama).trim().slice(0, 120),
      jurusan: String(body.jurusan).trim().slice(0, 120),
      kampus: String(body.kampus).trim().slice(0, 160),
      jalur: String(body.jalur || 'Lainnya').trim().slice(0, 60),
      createdAt: new Date().toISOString(),
    };
    state.alumni = [item, ...(state.alumni || [])];
    saveDb();
    pushNotification({
      judul: `Data Alumni Baru (${item.tahunLulusan}): ${item.nama}`,
      pesan: `Diterima di ${item.kampus} · ${item.jurusan} (Jalur ${item.jalur}).`,
      tipe: 'pengumuman',
      targetAudience: 'Semua Warga Sekolah',
      penting: false,
    });
    broadcast('state:updated', state);
    res.status(201).json(item);
  });

  app.patch('/api/alumni/:id', (req, res) => {
    const list = state.alumni || [];
    const idx = list.findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ message: 'Data alumni tidak ditemukan.' });
    }
    const prev = list[idx];
    const body = req.body as Partial<AlumniItem>;
    const updated: AlumniItem = {
      ...prev,
      tahunLulusan:
        body.tahunLulusan !== undefined
          ? String(body.tahunLulusan).trim().slice(0, 12) || prev.tahunLulusan
          : prev.tahunLulusan,
      nama:
        body.nama !== undefined
          ? String(body.nama).trim().slice(0, 120) || prev.nama
          : prev.nama,
      jurusan:
        body.jurusan !== undefined
          ? String(body.jurusan).trim().slice(0, 120) || prev.jurusan
          : prev.jurusan,
      kampus:
        body.kampus !== undefined
          ? String(body.kampus).trim().slice(0, 160) || prev.kampus
          : prev.kampus,
      jalur:
        body.jalur !== undefined
          ? String(body.jalur).trim().slice(0, 60) || prev.jalur
          : prev.jalur,
    };
    list[idx] = updated;
    state.alumni = list;
    saveDb();
    broadcast('state:updated', state);
    res.json(updated);
  });

  app.delete('/api/alumni/:id', (req, res) => {
    state.alumni = (state.alumni || []).filter((a) => a.id !== req.params.id);
    saveDb();
    broadcast('state:updated', state);
    res.json({ ok: true });
  });

  // Students CRUD & Photo Upload
  app.post('/api/students/upload-photo', (req, res) => {
    const { fileName, mimeType, base64Data } = req.body as {
      fileName?: string;
      mimeType?: string;
      base64Data?: string;
    };
    if (!fileName || !base64Data) {
      return res.status(400).json({ message: 'Nama berkas dan data foto wajib disertakan.' });
    }
    const cleanMime = String(mimeType || '').split(';')[0].trim().toLowerCase();
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(cleanMime)) {
      return res
        .status(400)
        .json({ message: 'Format foto harus berupa PNG, JPG/JPEG, atau WEBP.' });
    }
    const rawBase64 = String(base64Data).includes(',')
      ? String(base64Data).split(',')[1]
      : String(base64Data);
    const buffer = Buffer.from(rawBase64, 'base64');
    if (buffer.length === 0 || buffer.length > 5 * 1024 * 1024) {
      return res.status(400).json({ message: 'Ukuran foto harus antara 1 byte dan 5 MB.' });
    }
    const safeOriginal = sanitizeFilename(fileName);
    const storageKey = `stdphoto-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .slice(2, 7)}-${safeOriginal}`;
    const targetPath = resolveUploadPath(storageKey);
    if (!targetPath) {
      return res.status(400).json({ message: 'Nama berkas foto tidak valid.' });
    }
    fs.writeFileSync(targetPath, buffer);
    res.status(201).json({
      fotoUrl: `/api/archives/files/${encodeURIComponent(storageKey)}`,
    });
  });

  function sanitizePortalFotoUrl(raw: unknown): string | undefined {
    if (typeof raw !== 'string') return undefined;
    const trimmed = raw.trim();
    if (!trimmed) return '';
    if (
      /^(\/src\/assets\/images\/|\/api\/archives\/files\/|https:\/\/|data:image\/(png|jpeg|webp);base64,)/.test(
        trimmed
      )
    ) {
      return trimmed.slice(0, 260000);
    }
    return undefined;
  }

  app.post('/api/students', (req, res) => {
    const body = req.body as Partial<StudentItem>;
    if (!body.nama || !body.kelas) {
      return res.status(400).json({ message: 'Nama siswa dan kelas wajib diisi.' });
    }
    const safeFoto = sanitizePortalFotoUrl(body.fotoUrl);
    const item: StudentItem = {
      id: makeId('std'),
      nis: String(body.nis || `NIS-${Math.floor(100000 + Math.random() * 899999)}`).trim().slice(0, 30),
      nama: String(body.nama).trim().slice(0, 120),
      kelas: String(body.kelas).trim().slice(0, 30),
      jenisKelamin: body.jenisKelamin === 'Perempuan' ? 'Perempuan' : 'Laki-laki',
      tahunMasuk: String(body.tahunMasuk || new Date().getFullYear()).trim().slice(0, 10),
      status: body.status || 'Aktif',
      ...(safeFoto ? { fotoUrl: safeFoto } : {}),
      ...(body.fotoFirebaseSyncedAt
        ? { fotoFirebaseSyncedAt: String(body.fotoFirebaseSyncedAt).trim().slice(0, 60) }
        : {}),
      ...(body.fotoFileName
        ? { fotoFileName: String(body.fotoFileName).trim().slice(0, 200) }
        : {}),
      ...(body.nisn ? { nisn: String(body.nisn).trim().slice(0, 24) } : {}),
      ...(body.tempatLahir ? { tempatLahir: String(body.tempatLahir).trim().slice(0, 60) } : {}),
      ...(body.tanggalLahir ? { tanggalLahir: String(body.tanggalLahir).trim().slice(0, 20) } : {}),
      ...(body.alamat ? { alamat: String(body.alamat).trim().slice(0, 220) } : {}),
      ...(body.namaOrangTua ? { namaOrangTua: String(body.namaOrangTua).trim().slice(0, 120) } : {}),
      ...(body.noHpOrangTua ? { noHpOrangTua: String(body.noHpOrangTua).trim().slice(0, 40) } : {}),
      ...(body.emailSiswa ? { emailSiswa: String(body.emailSiswa).trim().slice(0, 120) } : {}),
      ...(body.catatanWaliKelas
        ? { catatanWaliKelas: String(body.catatanWaliKelas).trim().slice(0, 280) }
        : {}),
      ...(body.keterangan ? { keterangan: String(body.keterangan).trim().slice(0, 80) } : {}),
      ...(typeof body.isPindahan === 'boolean' ? { isPindahan: body.isPindahan } : {}),
      ...(body.pindahanId ? { pindahanId: String(body.pindahanId).trim().slice(0, 80) } : {}),
      ...(body.jenisPindahan === 'Masuk' || body.jenisPindahan === 'Keluar'
        ? { jenisPindahan: body.jenisPindahan }
        : {}),
      ...(body.asalAtauTujuanSekolah
        ? { asalAtauTujuanSekolah: String(body.asalAtauTujuanSekolah).trim().slice(0, 160) }
        : {}),
      createdAt: new Date().toISOString(),
    };
    state.students = [item, ...(state.students || [])];
    saveDb();
    broadcast('state:updated', state);
    res.status(201).json(item);
  });

  function resolveCanonicalStudent(
    rawName: string | undefined,
    rawClass: string | undefined,
    fallbackClass = '10 X'
  ): { namaSiswa: string; kelas: string } {
    const cleanName = String(rawName || '').trim().slice(0, 140);
    const cleanClass = String(rawClass || '').trim().slice(0, 30);
    const matched = (state.students || []).find(
      (s) => s.nama.trim().toLowerCase() === cleanName.toLowerCase()
    );
    if (matched) {
      return {
        namaSiswa: matched.nama,
        kelas: cleanClass || matched.kelas,
      };
    }
    return {
      namaSiswa: cleanName,
      kelas: cleanClass || fallbackClass,
    };
  }

  app.patch('/api/students/:id', (req, res) => {
    const list = state.students || [];
    const idx = list.findIndex((s) => s.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ message: 'Data siswa tidak ditemukan.' });
    }
    const prev = list[idx];
    const body = req.body as Partial<StudentItem>;
    const nextFoto =
      body.fotoUrl !== undefined
        ? sanitizePortalFotoUrl(body.fotoUrl)
        : prev.fotoUrl;
    const updated: StudentItem = {
      ...prev,
      nis: body.nis !== undefined ? String(body.nis).trim().slice(0, 30) || prev.nis : prev.nis,
      nama: body.nama !== undefined ? String(body.nama).trim().slice(0, 120) || prev.nama : prev.nama,
      kelas: body.kelas !== undefined ? String(body.kelas).trim().slice(0, 30) || prev.kelas : prev.kelas,
      jenisKelamin: body.jenisKelamin === 'Perempuan' || body.jenisKelamin === 'Laki-laki' ? body.jenisKelamin : prev.jenisKelamin,
      tahunMasuk: body.tahunMasuk !== undefined ? String(body.tahunMasuk).trim().slice(0, 10) || prev.tahunMasuk : prev.tahunMasuk,
      status: body.status || prev.status,
      fotoUrl: nextFoto === '' ? undefined : nextFoto,
      fotoFirebaseSyncedAt:
        body.fotoFirebaseSyncedAt !== undefined
          ? String(body.fotoFirebaseSyncedAt).trim().slice(0, 60) || undefined
          : prev.fotoFirebaseSyncedAt,
      fotoFileName:
        body.fotoFileName !== undefined
          ? String(body.fotoFileName).trim().slice(0, 200) || undefined
          : prev.fotoFileName,
      nisn: body.nisn !== undefined ? String(body.nisn).trim().slice(0, 24) : prev.nisn,
      tempatLahir:
        body.tempatLahir !== undefined ? String(body.tempatLahir).trim().slice(0, 60) : prev.tempatLahir,
      tanggalLahir:
        body.tanggalLahir !== undefined
          ? String(body.tanggalLahir).trim().slice(0, 20)
          : prev.tanggalLahir,
      alamat: body.alamat !== undefined ? String(body.alamat).trim().slice(0, 220) : prev.alamat,
      namaOrangTua:
        body.namaOrangTua !== undefined
          ? String(body.namaOrangTua).trim().slice(0, 120)
          : prev.namaOrangTua,
      noHpOrangTua:
        body.noHpOrangTua !== undefined
          ? String(body.noHpOrangTua).trim().slice(0, 40)
          : prev.noHpOrangTua,
      emailSiswa:
        body.emailSiswa !== undefined ? String(body.emailSiswa).trim().slice(0, 120) : prev.emailSiswa,
      catatanWaliKelas:
        body.catatanWaliKelas !== undefined
          ? String(body.catatanWaliKelas).trim().slice(0, 280)
          : prev.catatanWaliKelas,
      keterangan:
        body.keterangan !== undefined
          ? String(body.keterangan).trim().slice(0, 80) || undefined
          : prev.keterangan,
      isPindahan:
        typeof body.isPindahan === 'boolean' ? body.isPindahan : prev.isPindahan,
      pindahanId:
        body.pindahanId !== undefined
          ? String(body.pindahanId).trim().slice(0, 80) || undefined
          : prev.pindahanId,
      jenisPindahan:
        body.jenisPindahan === 'Masuk' || body.jenisPindahan === 'Keluar'
          ? body.jenisPindahan
          : prev.jenisPindahan,
      asalAtauTujuanSekolah:
        body.asalAtauTujuanSekolah !== undefined
          ? String(body.asalAtauTujuanSekolah).trim().slice(0, 160) || undefined
          : prev.asalAtauTujuanSekolah,
    };
    list[idx] = updated;
    state.students = list;

    // Cascade student name or class changes to all linked menus so Profil Siswa stays in sync
    if (prev.nama !== updated.nama || prev.kelas !== updated.kelas) {
      const prevKey = prev.nama.trim().toLowerCase();
      state.tahsinTahfiz = (state.tahsinTahfiz || []).map((t) =>
        t.namaSiswa.trim().toLowerCase() === prevKey
          ? { ...t, namaSiswa: updated.nama, kelas: updated.kelas }
          : t
      );
      state.attendance = (state.attendance || []).map((a) =>
        a.namaSiswa.trim().toLowerCase() === prevKey
          ? { ...a, namaSiswa: updated.nama, kelas: updated.kelas }
          : a
      );
      state.achievements = (state.achievements || []).map((a) =>
        a.namaSiswa.trim().toLowerCase() === prevKey
          ? { ...a, namaSiswa: updated.nama, kelas: updated.kelas }
          : a
      );
      state.disciplineRecords = (state.disciplineRecords || []).map((d) =>
        d.namaSiswa.trim().toLowerCase() === prevKey
          ? { ...d, namaSiswa: updated.nama, kelas: updated.kelas }
          : d
      );
      state.internships = (state.internships || []).map((i) =>
        i.namaSiswa.trim().toLowerCase() === prevKey
          ? { ...i, namaSiswa: updated.nama, kelas: updated.kelas }
          : i
      );
      state.registrations = (state.registrations || []).map((r) =>
        r.namaSiswa.trim().toLowerCase() === prevKey
          ? { ...r, namaSiswa: updated.nama, kelas: updated.kelas }
          : r
      );
    }

    saveDb();
    broadcast('state:updated', state);
    res.json(updated);
  });

  app.delete('/api/students/:id', (req, res) => {
    state.students = (state.students || []).filter((s) => s.id !== req.params.id);
    saveDb();
    broadcast('state:updated', state);
    res.json({ ok: true });
  });

  function sanitizeTeacherFotoUrl(raw: unknown): string | undefined {
    if (typeof raw !== 'string') return undefined;
    const trimmed = raw.trim();
    if (!trimmed) return '';
    if (
      /^(\/src\/assets\/images\/|\/api\/archives\/files\/|https:\/\/|data:image\/(png|jpeg|webp);base64,)/.test(
        trimmed
      )
    ) {
      return trimmed.slice(0, 260000);
    }
    return undefined;
  }

  // Teachers & Staff CRUD
  app.post('/api/teachers', (req, res) => {
    const body = req.body as Partial<TeacherStaffItem>;
    if (!body.nama || !body.jabatan) {
      return res.status(400).json({ message: 'Nama dan jabatan guru/staf wajib diisi.' });
    }
    const safeFoto = sanitizeTeacherFotoUrl(body.fotoUrl);
    const item: TeacherStaffItem = {
      id: makeId('tch'),
      nip: String(body.nip || `NUPTK-${Math.floor(10000 + Math.random() * 89999)}`).trim().slice(0, 40),
      nama: String(body.nama).trim().slice(0, 140),
      jabatan: String(body.jabatan).trim().slice(0, 120),
      bidang: String(body.bidang || 'Umum').trim().slice(0, 120),
      statusKepegawaian: body.statusKepegawaian || 'Guru Tetap Yayasan',
      noHp: String(body.noHp || '-').trim().slice(0, 40),
      ...(safeFoto ? { fotoUrl: safeFoto } : {}),
      ...(body.fotoFirebaseSyncedAt
        ? { fotoFirebaseSyncedAt: String(body.fotoFirebaseSyncedAt).trim().slice(0, 60) }
        : {}),
      ...(body.fotoFileName
        ? { fotoFileName: String(body.fotoFileName).trim().slice(0, 200) }
        : {}),
      createdAt: new Date().toISOString(),
    };
    state.teachers = [item, ...(state.teachers || [])];
    saveDb();
    broadcast('state:updated', state);
    res.status(201).json(item);
  });

  app.patch('/api/teachers/:id', (req, res) => {
    const list = state.teachers || [];
    const idx = list.findIndex((t) => t.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ message: 'Data guru/staf tidak ditemukan.' });
    }
    const prev = list[idx];
    const body = req.body as Partial<TeacherStaffItem>;
    const nextFoto =
      body.fotoUrl !== undefined
        ? sanitizeTeacherFotoUrl(body.fotoUrl)
        : prev.fotoUrl;
    const updated: TeacherStaffItem = {
      ...prev,
      nip: body.nip !== undefined ? String(body.nip).trim().slice(0, 40) || prev.nip : prev.nip,
      nama: body.nama !== undefined ? String(body.nama).trim().slice(0, 140) || prev.nama : prev.nama,
      jabatan: body.jabatan !== undefined ? String(body.jabatan).trim().slice(0, 120) || prev.jabatan : prev.jabatan,
      bidang: body.bidang !== undefined ? String(body.bidang).trim().slice(0, 120) || prev.bidang : prev.bidang,
      statusKepegawaian: body.statusKepegawaian || prev.statusKepegawaian,
      noHp: body.noHp !== undefined ? String(body.noHp).trim().slice(0, 40) || prev.noHp : prev.noHp,
      fotoUrl: nextFoto === '' ? undefined : nextFoto,
      fotoFirebaseSyncedAt:
        body.fotoFirebaseSyncedAt !== undefined
          ? String(body.fotoFirebaseSyncedAt).trim().slice(0, 60) || undefined
          : prev.fotoFirebaseSyncedAt,
      fotoFileName:
        body.fotoFileName !== undefined
          ? String(body.fotoFileName).trim().slice(0, 200) || undefined
          : prev.fotoFileName,
    };
    list[idx] = updated;
    state.teachers = list;
    saveDb();
    broadcast('state:updated', state);
    res.json(updated);
  });

  app.delete('/api/teachers/:id', (req, res) => {
    state.teachers = (state.teachers || []).filter((t) => t.id !== req.params.id);
    saveDb();
    broadcast('state:updated', state);
    res.json({ ok: true });
  });

  // Classes CRUD
  app.post('/api/classes', (req, res) => {
    const body = req.body as Partial<ClassRoomItem>;
    if (!body.namaKelas || !body.waliKelas) {
      return res.status(400).json({ message: 'Nama kelas dan wali kelas wajib diisi.' });
    }
    const item: ClassRoomItem = {
      id: makeId('cls'),
      tingkat: body.tingkat || 'Kelas 10',
      namaKelas: String(body.namaKelas).trim().slice(0, 40),
      program: String(body.program || 'Fase E (Umum)').trim().slice(0, 60),
      waliKelas: String(body.waliKelas).trim().slice(0, 140),
      ruang: String(body.ruang || `R. ${body.namaKelas}`).trim().slice(0, 60),
      jumlahSiswa: Math.max(0, Number(body.jumlahSiswa) || 0),
      kapasitas: Math.max(1, Number(body.kapasitas) || 32),
      createdAt: new Date().toISOString(),
    };
    state.classes = [item, ...(state.classes || [])];
    saveDb();
    broadcast('state:updated', state);
    res.status(201).json(item);
  });

  app.patch('/api/classes/:id', (req, res) => {
    const list = state.classes || [];
    const idx = list.findIndex((c) => c.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ message: 'Data kelas tidak ditemukan.' });
    }
    const prev = list[idx];
    const body = req.body as Partial<ClassRoomItem>;
    const updated: ClassRoomItem = {
      ...prev,
      tingkat: body.tingkat || prev.tingkat,
      namaKelas: body.namaKelas !== undefined ? String(body.namaKelas).trim().slice(0, 40) || prev.namaKelas : prev.namaKelas,
      program: body.program !== undefined ? String(body.program).trim().slice(0, 60) || prev.program : prev.program,
      waliKelas: body.waliKelas !== undefined ? String(body.waliKelas).trim().slice(0, 140) || prev.waliKelas : prev.waliKelas,
      ruang: body.ruang !== undefined ? String(body.ruang).trim().slice(0, 60) || prev.ruang : prev.ruang,
      jumlahSiswa: body.jumlahSiswa !== undefined ? Math.max(0, Number(body.jumlahSiswa) || 0) : prev.jumlahSiswa,
      kapasitas: body.kapasitas !== undefined ? Math.max(1, Number(body.kapasitas) || 32) : prev.kapasitas,
    };
    list[idx] = updated;
    state.classes = list;
    saveDb();
    broadcast('state:updated', state);
    res.json(updated);
  });

  app.delete('/api/classes/:id', (req, res) => {
    state.classes = (state.classes || []).filter((c) => c.id !== req.params.id);
    saveDb();
    broadcast('state:updated', state);
    res.json({ ok: true });
  });

  // Subjects CRUD (Data Pelajaran)
  app.post('/api/subjects', (req, res) => {
    const body = req.body as Partial<SubjectItem>;
    if (!body.namaPelajaran) {
      return res.status(400).json({ message: 'Nama mata pelajaran wajib diisi.' });
    }
    const item: SubjectItem = {
      id: makeId('sub'),
      kode: String(body.kode || `MP-${Math.floor(100 + Math.random() * 899)}`).trim().slice(0, 24),
      namaPelajaran: String(body.namaPelajaran).trim().slice(0, 140),
      kelompok: body.kelompok || 'Wajib',
      tingkat: String(body.tingkat || 'Semua Tingkat').trim().slice(0, 40),
      jpPerMinggu: Math.max(1, Number(body.jpPerMinggu) || 3),
      guruPengampu: String(body.guruPengampu || 'Guru Mata Pelajaran').trim().slice(0, 140),
      kkm: Math.max(50, Math.min(100, Number(body.kkm) || 78)),
      createdAt: new Date().toISOString(),
    };
    state.subjects = [item, ...(state.subjects || [])];
    saveDb();
    broadcast('state:updated', state);
    res.status(201).json(item);
  });

  app.patch('/api/subjects/:id', (req, res) => {
    const list = state.subjects || [];
    const idx = list.findIndex((s) => s.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ message: 'Data pelajaran tidak ditemukan.' });
    }
    const prev = list[idx];
    const body = req.body as Partial<SubjectItem>;
    const updated: SubjectItem = {
      ...prev,
      kode: body.kode !== undefined ? String(body.kode).trim().slice(0, 24) || prev.kode : prev.kode,
      namaPelajaran:
        body.namaPelajaran !== undefined
          ? String(body.namaPelajaran).trim().slice(0, 140) || prev.namaPelajaran
          : prev.namaPelajaran,
      kelompok: body.kelompok || prev.kelompok,
      tingkat: body.tingkat !== undefined ? String(body.tingkat).trim().slice(0, 40) || prev.tingkat : prev.tingkat,
      jpPerMinggu: body.jpPerMinggu !== undefined ? Math.max(1, Number(body.jpPerMinggu) || 3) : prev.jpPerMinggu,
      guruPengampu:
        body.guruPengampu !== undefined
          ? String(body.guruPengampu).trim().slice(0, 140) || prev.guruPengampu
          : prev.guruPengampu,
      kkm: body.kkm !== undefined ? Math.max(50, Math.min(100, Number(body.kkm) || 78)) : prev.kkm,
    };
    list[idx] = updated;
    state.subjects = list;
    saveDb();
    broadcast('state:updated', state);
    res.json(updated);
  });

  app.delete('/api/subjects/:id', (req, res) => {
    state.subjects = (state.subjects || []).filter((s) => s.id !== req.params.id);
    saveDb();
    broadcast('state:updated', state);
    res.json({ ok: true });
  });

  // Extracurriculars CRUD (Data Ekskul)
  app.post('/api/extracurriculars', (req, res) => {
    const body = req.body as Partial<ExtracurricularItem>;
    if (!body.namaEkskul) {
      return res.status(400).json({ message: 'Nama ekstrakurikuler wajib diisi.' });
    }
    const item: ExtracurricularItem = {
      id: makeId('eks'),
      kode: String(body.kode || `EKS-${Math.floor(10 + Math.random() * 89)}`).trim().slice(0, 24),
      namaEkskul: String(body.namaEkskul).trim().slice(0, 140),
      bidang: body.bidang || 'Sains & Riset',
      jadwalHari: String(body.jadwalHari || 'Sabtu').trim().slice(0, 40),
      waktu: String(body.waktu || '15:30 - 17:00 WIB').trim().slice(0, 50),
      tempat: String(body.tempat || 'Area Sekolah').trim().slice(0, 100),
      pembina: String(body.pembina || 'Pembina Ekstrakurikuler').trim().slice(0, 140),
      jumlahAnggota: Math.max(0, Number(body.jumlahAnggota) || 0),
      status: body.status || 'Aktif',
      createdAt: new Date().toISOString(),
    };
    state.extracurriculars = [item, ...(state.extracurriculars || [])];
    saveDb();
    broadcast('state:updated', state);
    res.status(201).json(item);
  });

  app.patch('/api/extracurriculars/:id', (req, res) => {
    const list = state.extracurriculars || [];
    const idx = list.findIndex((e) => e.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ message: 'Data ekskul tidak ditemukan.' });
    }
    const prev = list[idx];
    const body = req.body as Partial<ExtracurricularItem>;
    const updated: ExtracurricularItem = {
      ...prev,
      kode: body.kode !== undefined ? String(body.kode).trim().slice(0, 24) || prev.kode : prev.kode,
      namaEkskul:
        body.namaEkskul !== undefined
          ? String(body.namaEkskul).trim().slice(0, 140) || prev.namaEkskul
          : prev.namaEkskul,
      bidang: body.bidang || prev.bidang,
      jadwalHari: body.jadwalHari !== undefined ? String(body.jadwalHari).trim().slice(0, 40) || prev.jadwalHari : prev.jadwalHari,
      waktu: body.waktu !== undefined ? String(body.waktu).trim().slice(0, 50) || prev.waktu : prev.waktu,
      tempat: body.tempat !== undefined ? String(body.tempat).trim().slice(0, 100) || prev.tempat : prev.tempat,
      pembina: body.pembina !== undefined ? String(body.pembina).trim().slice(0, 140) || prev.pembina : prev.pembina,
      jumlahAnggota: body.jumlahAnggota !== undefined ? Math.max(0, Number(body.jumlahAnggota) || 0) : prev.jumlahAnggota,
      status: body.status || prev.status,
    };
    list[idx] = updated;
    state.extracurriculars = list;
    saveDb();
    broadcast('state:updated', state);
    res.json(updated);
  });

  app.delete('/api/extracurriculars/:id', (req, res) => {
    state.extracurriculars = (state.extracurriculars || []).filter((e) => e.id !== req.params.id);
    saveDb();
    broadcast('state:updated', state);
    res.json({ ok: true });
  });

  // Internships CRUD (Data Magang)
  app.post('/api/internships', (req, res) => {
    const body = req.body as Partial<InternshipItem>;
    if (!body.namaSiswa || !body.instansi) {
      return res.status(400).json({ message: 'Nama siswa dan instansi magang wajib diisi.' });
    }
    const resolved = resolveCanonicalStudent(body.namaSiswa, body.kelas, '11 IPA 1');
    const item: InternshipItem = {
      id: makeId('int'),
      namaSiswa: resolved.namaSiswa,
      kelas: resolved.kelas,
      instansi: String(body.instansi).trim().slice(0, 160),
      bidang: body.bidang || 'Teknologi & Riset',
      periode: String(body.periode || 'Semester Ganjil 2026/2027').trim().slice(0, 80),
      pembimbingSekolah: String(body.pembimbingSekolah || 'Guru Pembimbing').trim().slice(0, 140),
      status: body.status || 'Berlangsung',
      createdAt: new Date().toISOString(),
    };
    state.internships = [item, ...(state.internships || [])];
    saveDb();
    broadcast('state:updated', state);
    res.status(201).json(item);
  });

  app.patch('/api/internships/:id', (req, res) => {
    const list = state.internships || [];
    const idx = list.findIndex((i) => i.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ message: 'Data magang tidak ditemukan.' });
    }
    const prev = list[idx];
    const body = req.body as Partial<InternshipItem>;
    const resolved = resolveCanonicalStudent(
      body.namaSiswa !== undefined ? body.namaSiswa : prev.namaSiswa,
      body.kelas !== undefined ? body.kelas : prev.kelas,
      prev.kelas
    );
    const updated: InternshipItem = {
      ...prev,
      namaSiswa: resolved.namaSiswa || prev.namaSiswa,
      kelas: resolved.kelas || prev.kelas,
      instansi:
        body.instansi !== undefined
          ? String(body.instansi).trim().slice(0, 160) || prev.instansi
          : prev.instansi,
      bidang: body.bidang || prev.bidang,
      periode: body.periode !== undefined ? String(body.periode).trim().slice(0, 80) || prev.periode : prev.periode,
      pembimbingSekolah:
        body.pembimbingSekolah !== undefined
          ? String(body.pembimbingSekolah).trim().slice(0, 140) || prev.pembimbingSekolah
          : prev.pembimbingSekolah,
      status: body.status || prev.status,
    };
    list[idx] = updated;
    state.internships = list;
    saveDb();
    broadcast('state:updated', state);
    res.json(updated);
  });

  app.delete('/api/internships/:id', (req, res) => {
    state.internships = (state.internships || []).filter((i) => i.id !== req.params.id);
    saveDb();
    broadcast('state:updated', state);
    res.json({ ok: true });
  });

  // Partnerships CRUD (Data Kerja Sama)
  app.post('/api/partnerships', (req, res) => {
    const body = req.body as Partial<PartnershipItem>;
    if (!body.namaMitra) {
      return res.status(400).json({ message: 'Nama instansi/mitra kerja sama wajib diisi.' });
    }
    const jenisKerjaSama = body.jenisKerjaSama || 'Magang';
    const item: PartnershipItem = {
      id: makeId('kjs'),
      kodeMoU: String(body.kodeMoU || `MoU-AJ/${Math.floor(100 + Math.random() * 899)}`)
        .trim()
        .slice(0, 60),
      namaMitra: String(body.namaMitra).trim().slice(0, 180),
      kategoriInstansi: String(body.kategoriInstansi || 'Mitra Eksternal').trim().slice(0, 120),
      jenisKerjaSama,
      periodeBerlaku: String(body.periodeBerlaku || '2026–2027').trim().slice(0, 80),
      picSekolah: String(body.picSekolah || 'Wakasek Humas & Kemitraan').trim().slice(0, 140),
      narahubungMitra: String(body.narahubungMitra || '-').trim().slice(0, 140),
      kontakMitra: String(body.kontakMitra || '-').trim().slice(0, 80),
      status: body.status || 'Aktif',
      keterangan: String(body.keterangan || `Jenis Kerja Sama: ${jenisKerjaSama}`)
        .trim()
        .slice(0, 600),
      createdAt: new Date().toISOString(),
    };
    state.partnerships = [item, ...(state.partnerships || [])];
    saveDb();
    broadcast('state:updated', state);
    res.status(201).json(item);
  });

  app.patch('/api/partnerships/:id', (req, res) => {
    const list = state.partnerships || [];
    const idx = list.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ message: 'Data kerja sama tidak ditemukan.' });
    }
    const prev = list[idx];
    const body = req.body as Partial<PartnershipItem>;
    const updated: PartnershipItem = {
      ...prev,
      kodeMoU:
        body.kodeMoU !== undefined ? String(body.kodeMoU).trim().slice(0, 60) || prev.kodeMoU : prev.kodeMoU,
      namaMitra:
        body.namaMitra !== undefined
          ? String(body.namaMitra).trim().slice(0, 180) || prev.namaMitra
          : prev.namaMitra,
      kategoriInstansi:
        body.kategoriInstansi !== undefined
          ? String(body.kategoriInstansi).trim().slice(0, 120) || prev.kategoriInstansi
          : prev.kategoriInstansi,
      jenisKerjaSama: body.jenisKerjaSama || prev.jenisKerjaSama,
      periodeBerlaku:
        body.periodeBerlaku !== undefined
          ? String(body.periodeBerlaku).trim().slice(0, 80) || prev.periodeBerlaku
          : prev.periodeBerlaku,
      picSekolah:
        body.picSekolah !== undefined
          ? String(body.picSekolah).trim().slice(0, 140) || prev.picSekolah
          : prev.picSekolah,
      narahubungMitra:
        body.narahubungMitra !== undefined
          ? String(body.narahubungMitra).trim().slice(0, 140) || '-'
          : prev.narahubungMitra,
      kontakMitra:
        body.kontakMitra !== undefined
          ? String(body.kontakMitra).trim().slice(0, 80) || '-'
          : prev.kontakMitra,
      status: body.status || prev.status,
      keterangan:
        body.keterangan !== undefined ? String(body.keterangan).trim().slice(0, 600) : prev.keterangan,
    };
    list[idx] = updated;
    state.partnerships = list;
    saveDb();
    broadcast('state:updated', state);
    res.json(updated);
  });

  app.delete('/api/partnerships/:id', (req, res) => {
    state.partnerships = (state.partnerships || []).filter((p) => p.id !== req.params.id);
    saveDb();
    broadcast('state:updated', state);
    res.json({ ok: true });
  });

  // Competitions CRUD (Data Kompetisi)
  app.post('/api/competitions', (req, res) => {
    const body = req.body as Partial<CompetitionItem>;
    if (!body.namaKompetisi) {
      return res.status(400).json({ message: 'Nama kompetisi wajib diisi.' });
    }
    const lingkup = body.lingkup === 'Internal' ? 'Internal' : 'Eksternal';
    const kategoriPenyelenggara =
      body.kategoriPenyelenggara ||
      (lingkup === 'Internal' ? 'Internal Sekolah' : 'Dinas Pendidikan');
    const today = new Date().toISOString().slice(0, 10);
    const item: CompetitionItem = {
      id: makeId('kmp'),
      kode: String(body.kode || `KMP-${Math.floor(100 + Math.random() * 899)}`)
        .trim()
        .slice(0, 60),
      namaKompetisi: String(body.namaKompetisi).trim().slice(0, 180),
      lingkup,
      kategoriPenyelenggara,
      penyelenggara: String(
        body.penyelenggara ||
          (lingkup === 'Internal' ? state.settings.schoolName : kategoriPenyelenggara)
      )
        .trim()
        .slice(0, 180),
      bidang: String(body.bidang || 'Sains & Akademik').trim().slice(0, 140),
      tingkat: body.tingkat || (lingkup === 'Internal' ? 'Sekolah' : 'Provinsi'),
      tanggalPelaksanaan: String(body.tanggalPelaksanaan || today).trim().slice(0, 40),
      batasPendaftaran: String(body.batasPendaftaran || today).trim().slice(0, 40),
      sasaranPeserta: String(body.sasaranPeserta || 'Seluruh Siswa').trim().slice(0, 140),
      lokasi: String(body.lokasi || 'Menyesuaikan Penyelenggara').trim().slice(0, 160),
      pembina: String(body.pembina || 'Guru Pembina Kompetisi').trim().slice(0, 140),
      status: body.status || 'Pendaftaran Dibuka',
      keterangan: String(body.keterangan || '').trim().slice(0, 700),
      createdAt: new Date().toISOString(),
    };
    state.competitions = [item, ...(state.competitions || [])];
    saveDb();
    broadcast('state:updated', state);
    res.status(201).json(item);
  });

  app.patch('/api/competitions/:id', (req, res) => {
    const list = state.competitions || [];
    const idx = list.findIndex((c) => c.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ message: 'Data kompetisi tidak ditemukan.' });
    }
    const prev = list[idx];
    const body = req.body as Partial<CompetitionItem>;
    const updated: CompetitionItem = {
      ...prev,
      kode: body.kode !== undefined ? String(body.kode).trim().slice(0, 60) || prev.kode : prev.kode,
      namaKompetisi:
        body.namaKompetisi !== undefined
          ? String(body.namaKompetisi).trim().slice(0, 180) || prev.namaKompetisi
          : prev.namaKompetisi,
      lingkup: body.lingkup || prev.lingkup,
      kategoriPenyelenggara: body.kategoriPenyelenggara || prev.kategoriPenyelenggara,
      penyelenggara:
        body.penyelenggara !== undefined
          ? String(body.penyelenggara).trim().slice(0, 180) || prev.penyelenggara
          : prev.penyelenggara,
      bidang:
        body.bidang !== undefined ? String(body.bidang).trim().slice(0, 140) || prev.bidang : prev.bidang,
      tingkat: body.tingkat || prev.tingkat,
      tanggalPelaksanaan:
        body.tanggalPelaksanaan !== undefined
          ? String(body.tanggalPelaksanaan).trim().slice(0, 40) || prev.tanggalPelaksanaan
          : prev.tanggalPelaksanaan,
      batasPendaftaran:
        body.batasPendaftaran !== undefined
          ? String(body.batasPendaftaran).trim().slice(0, 40) || prev.batasPendaftaran
          : prev.batasPendaftaran,
      sasaranPeserta:
        body.sasaranPeserta !== undefined
          ? String(body.sasaranPeserta).trim().slice(0, 140) || prev.sasaranPeserta
          : prev.sasaranPeserta,
      lokasi:
        body.lokasi !== undefined ? String(body.lokasi).trim().slice(0, 160) || prev.lokasi : prev.lokasi,
      pembina:
        body.pembina !== undefined
          ? String(body.pembina).trim().slice(0, 140) || prev.pembina
          : prev.pembina,
      status: body.status || prev.status,
      keterangan:
        body.keterangan !== undefined ? String(body.keterangan).trim().slice(0, 700) : prev.keterangan,
    };
    list[idx] = updated;
    state.competitions = list;
    saveDb();
    broadcast('state:updated', state);
    res.json(updated);
  });

  app.delete('/api/competitions/:id', (req, res) => {
    state.competitions = (state.competitions || []).filter((c) => c.id !== req.params.id);
    saveDb();
    broadcast('state:updated', state);
    res.json({ ok: true });
  });

  // Tahsin & Tahfiz Progress CRUD
  app.post('/api/tahsin', (req, res) => {
    const body = req.body as Partial<TahsinTahfizItem>;
    if (!body.namaSiswa || !body.surahAtauJilid) {
      return res
        .status(400)
        .json({ message: 'Nama siswa dan surah/jilid wajib diisi.' });
    }
    const resolved = resolveCanonicalStudent(body.namaSiswa, body.kelas);
    if (!resolved.kelas) {
      return res.status(400).json({ message: 'Kelas siswa wajib diisi.' });
    }
    const item: TahsinTahfizItem = {
      id: makeId('ths'),
      tahunAjaran: body.tahunAjaran || state.settings.academicYear,
      semester: body.semester === 'Genap' ? 'Genap' : 'Ganjil',
      namaSiswa: resolved.namaSiswa.slice(0, 120),
      kelas: resolved.kelas,
      program: body.program || 'Tahsin & Tahfiz',
      surahAtauJilid: String(body.surahAtauJilid).trim().slice(0, 140),
      juzTercapai: Math.max(0, Math.min(30, Number(body.juzTercapai) || 0)),
      predikat: body.predikat || 'Jayyid Jiddan',
      statusTarget: body.statusTarget || 'Sesuai Target',
      pembina: String(body.pembina || 'Ustadz/Ustadzah Pembina').trim().slice(0, 100),
      tanggalSetoran: body.tanggalSetoran || new Date().toISOString().slice(0, 10),
      catatan: String(body.catatan || '').trim().slice(0, 260),
    };
    state.tahsinTahfiz = [item, ...(state.tahsinTahfiz || [])];
    saveDb();
    pushNotification({
      judul: `Setoran Tahsin/Tahfiz: ${item.namaSiswa} (${item.kelas})`,
      pesan: `${item.surahAtauJilid} · ${item.juzTercapai} Juz · Predikat ${item.predikat}.`,
      tipe: 'pengumuman',
      targetAudience: `Kelas ${item.kelas}`,
      penting: false,
    });
    broadcast('state:updated', state);
    res.status(201).json(item);
  });

  app.patch('/api/tahsin/:id', (req, res) => {
    const list = state.tahsinTahfiz || [];
    const idx = list.findIndex((t) => t.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ message: 'Catatan Tahsin/Tahfiz tidak ditemukan.' });
    }
    const prev = list[idx];
    const body = req.body as Partial<TahsinTahfizItem>;
    const resolved = resolveCanonicalStudent(
      body.namaSiswa !== undefined ? body.namaSiswa : prev.namaSiswa,
      body.kelas !== undefined ? body.kelas : prev.kelas,
      prev.kelas
    );
    const updated: TahsinTahfizItem = {
      ...prev,
      namaSiswa: (resolved.namaSiswa || prev.namaSiswa).slice(0, 120),
      kelas: resolved.kelas || prev.kelas,
      program: body.program || prev.program,
      surahAtauJilid:
        body.surahAtauJilid !== undefined
          ? String(body.surahAtauJilid).trim().slice(0, 140) || prev.surahAtauJilid
          : prev.surahAtauJilid,
      juzTercapai:
        body.juzTercapai !== undefined
          ? Math.max(0, Math.min(30, Number(body.juzTercapai) || 0))
          : prev.juzTercapai,
      predikat: body.predikat || prev.predikat,
      statusTarget: body.statusTarget || prev.statusTarget,
      pembina:
        body.pembina !== undefined
          ? String(body.pembina).trim().slice(0, 100) || prev.pembina
          : prev.pembina,
      tanggalSetoran: body.tanggalSetoran || prev.tanggalSetoran,
      catatan:
        body.catatan !== undefined
          ? String(body.catatan).trim().slice(0, 260)
          : prev.catatan,
    };
    list[idx] = updated;
    state.tahsinTahfiz = list;
    saveDb();
    broadcast('state:updated', state);
    res.json(updated);
  });

  app.delete('/api/tahsin/:id', (req, res) => {
    state.tahsinTahfiz = (state.tahsinTahfiz || []).filter((t) => t.id !== req.params.id);
    saveDb();
    broadcast('state:updated', state);
    res.json({ ok: true });
  });

  // Student Achievements CRUD (Prestasi Siswa)
  app.post('/api/achievements', (req, res) => {
    const body = req.body as Partial<StudentAchievementItem>;
    if (!body.namaSiswa || !body.namaPrestasi) {
      return res
        .status(400)
        .json({ message: 'Nama siswa dan nama prestasi wajib diisi.' });
    }
    const resolved = resolveCanonicalStudent(body.namaSiswa, body.kelas);
    const item: StudentAchievementItem = {
      id: makeId('ach'),
      tahunAjaran: body.tahunAjaran || state.settings.academicYear,
      semester: body.semester === 'Genap' ? 'Genap' : 'Ganjil',
      namaSiswa: resolved.namaSiswa.slice(0, 120),
      kelas: resolved.kelas,
      namaPrestasi: String(body.namaPrestasi).trim().slice(0, 180),
      kategori: body.kategori || 'Akademik & Sains',
      tingkat: body.tingkat || 'Kabupaten/Kota',
      peringkat: body.peringkat || 'Juara 1 / Emas',
      penyelenggara: String(body.penyelenggara || 'Instansi Pendidikan').trim().slice(0, 140),
      pembimbing: String(body.pembimbing || 'Guru Pembimbing').trim().slice(0, 120),
      tanggalRaih: body.tanggalRaih || new Date().toISOString().slice(0, 10),
      catatan: String(body.catatan || '').trim().slice(0, 260),
    };
    state.achievements = [item, ...(state.achievements || [])];
    saveDb();
    pushNotification({
      judul: `Prestasi Baru: ${item.namaSiswa} (${item.kelas})`,
      pesan: `${item.peringkat} · ${item.namaPrestasi} (Tingkat ${item.tingkat}).`,
      tipe: 'pengumuman',
      targetAudience: 'Guru & Admin Sekolah',
      penting: item.tingkat === 'Nasional' || item.tingkat === 'Internasional',
    });
    broadcast('state:updated', state);
    res.status(201).json(item);
  });

  app.patch('/api/achievements/:id', (req, res) => {
    const list = state.achievements || [];
    const idx = list.findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ message: 'Data prestasi siswa tidak ditemukan.' });
    }
    const prev = list[idx];
    const body = req.body as Partial<StudentAchievementItem>;
    const resolved = resolveCanonicalStudent(
      body.namaSiswa !== undefined ? body.namaSiswa : prev.namaSiswa,
      body.kelas !== undefined ? body.kelas : prev.kelas,
      prev.kelas
    );
    const updated: StudentAchievementItem = {
      ...prev,
      namaSiswa: (resolved.namaSiswa || prev.namaSiswa).slice(0, 120),
      kelas: resolved.kelas || prev.kelas,
      namaPrestasi:
        body.namaPrestasi !== undefined
          ? String(body.namaPrestasi).trim().slice(0, 180) || prev.namaPrestasi
          : prev.namaPrestasi,
      kategori: body.kategori || prev.kategori,
      tingkat: body.tingkat || prev.tingkat,
      peringkat: body.peringkat || prev.peringkat,
      penyelenggara:
        body.penyelenggara !== undefined
          ? String(body.penyelenggara).trim().slice(0, 140) || prev.penyelenggara
          : prev.penyelenggara,
      pembimbing:
        body.pembimbing !== undefined
          ? String(body.pembimbing).trim().slice(0, 120) || prev.pembimbing
          : prev.pembimbing,
      tanggalRaih: body.tanggalRaih || prev.tanggalRaih,
      catatan:
        body.catatan !== undefined
          ? String(body.catatan).trim().slice(0, 260)
          : prev.catatan,
    };
    list[idx] = updated;
    state.achievements = list;
    saveDb();
    broadcast('state:updated', state);
    res.json(updated);
  });

  app.delete('/api/achievements/:id', (req, res) => {
    state.achievements = (state.achievements || []).filter((a) => a.id !== req.params.id);
    saveDb();
    broadcast('state:updated', state);
    res.json({ ok: true });
  });

  // Student Attendance CRUD (Ketidakhadiran Bulanan: Izin, Sakit, Alpa)
  app.post('/api/attendance', (req, res) => {
    const body = req.body as Partial<StudentAttendanceItem>;
    if (!body.namaSiswa || !body.status) {
      return res
        .status(400)
        .json({ message: 'Nama siswa dan jenis ketidakhadiran wajib diisi.' });
    }
    const validStatus =
      body.status === 'Izin' || body.status === 'Sakit' || body.status === 'Alpa'
        ? body.status
        : null;
    if (!validStatus) {
      return res
        .status(400)
        .json({ message: 'Jenis ketidakhadiran hanya boleh Izin, Sakit, atau Alpa.' });
    }
    const rawMonth = String(body.bulan || body.tanggal || '').trim();
    const monthKey = /^\d{4}-\d{2}/.test(rawMonth)
      ? rawMonth.slice(0, 7)
      : new Date().toISOString().slice(0, 7);
    const jumlahHari = Math.max(1, Math.min(31, Number(body.jumlahHari) || 1));
    const resolved = resolveCanonicalStudent(body.namaSiswa, body.kelas);
    const item: StudentAttendanceItem = {
      id: makeId('att'),
      tahunAjaran: body.tahunAjaran || state.settings.academicYear,
      semester: body.semester === 'Genap' ? 'Genap' : 'Ganjil',
      bulan: monthKey,
      tanggal: `${monthKey}-01`,
      namaSiswa: resolved.namaSiswa.slice(0, 120),
      kelas: resolved.kelas,
      status: validStatus,
      jumlahHari,
      dicatatOleh: String(body.dicatatOleh || 'Wali Kelas / Guru Piket').trim().slice(0, 120),
      keterangan: String(body.keterangan || '').trim().slice(0, 260),
      tindakLanjut: String(body.tindakLanjut || '').trim().slice(0, 260),
    };
    state.attendance = [item, ...(state.attendance || [])];
    saveDb();
    if (item.status === 'Alpa') {
      pushNotification({
        judul: `Perhatian Ketidakhadiran (Alpa): ${item.namaSiswa} (${item.kelas})`,
        pesan: `Bulan ${item.bulan} · ${item.jumlahHari} hari Alpa. ${
          item.tindakLanjut || 'Perlu konfirmasi wali kelas/orang tua.'
        }`,
        tipe: 'pengingat',
        targetAudience: 'Guru & Admin Sekolah',
        penting: true,
      });
    }
    broadcast('state:updated', state);
    res.status(201).json(item);
  });

  app.patch('/api/attendance/:id', (req, res) => {
    const list = state.attendance || [];
    const idx = list.findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ message: 'Data ketidakhadiran siswa tidak ditemukan.' });
    }
    const prev = list[idx];
    const body = req.body as Partial<StudentAttendanceItem>;
    const resolved = resolveCanonicalStudent(
      body.namaSiswa !== undefined ? body.namaSiswa : prev.namaSiswa,
      body.kelas !== undefined ? body.kelas : prev.kelas,
      prev.kelas
    );
    const nextStatus =
      body.status === 'Izin' || body.status === 'Sakit' || body.status === 'Alpa'
        ? body.status
        : prev.status;
    const rawMonth = String(body.bulan || body.tanggal || prev.bulan || prev.tanggal || '').trim();
    const monthKey = /^\d{4}-\d{2}/.test(rawMonth) ? rawMonth.slice(0, 7) : prev.bulan;
    const updated: StudentAttendanceItem = {
      ...prev,
      bulan: monthKey,
      tanggal: `${monthKey}-01`,
      namaSiswa: (resolved.namaSiswa || prev.namaSiswa).slice(0, 120),
      kelas: resolved.kelas || prev.kelas,
      status: nextStatus,
      jumlahHari:
        body.jumlahHari !== undefined
          ? Math.max(1, Math.min(31, Number(body.jumlahHari) || 1))
          : prev.jumlahHari || 1,
      dicatatOleh:
        body.dicatatOleh !== undefined
          ? String(body.dicatatOleh).trim().slice(0, 120) || prev.dicatatOleh
          : prev.dicatatOleh,
      keterangan:
        body.keterangan !== undefined
          ? String(body.keterangan).trim().slice(0, 260)
          : prev.keterangan,
      tindakLanjut:
        body.tindakLanjut !== undefined
          ? String(body.tindakLanjut).trim().slice(0, 260)
          : prev.tindakLanjut,
    };
    list[idx] = updated;
    state.attendance = list;
    saveDb();
    broadcast('state:updated', state);
    res.json(updated);
  });

  app.delete('/api/attendance/:id', (req, res) => {
    state.attendance = (state.attendance || []).filter((a) => a.id !== req.params.id);
    saveDb();
    broadcast('state:updated', state);
    res.json({ ok: true });
  });

  // Student Discipline Records CRUD (Kedisiplinan Siswa)
  app.post('/api/discipline', (req, res) => {
    const body = req.body as Partial<StudentDisciplineItem>;
    if (!body.namaSiswa || !body.kategori) {
      return res
        .status(400)
        .json({ message: 'Nama siswa dan kategori kedisiplinan wajib diisi.' });
    }
    const resolved = resolveCanonicalStudent(body.namaSiswa, body.kelas);
    const item: StudentDisciplineItem = {
      id: makeId('dsc'),
      tahunAjaran: body.tahunAjaran || state.settings.academicYear,
      semester: body.semester === 'Genap' ? 'Genap' : 'Ganjil',
      tanggal: body.tanggal || new Date().toISOString().slice(0, 10),
      namaSiswa: resolved.namaSiswa.slice(0, 120),
      kelas: resolved.kelas,
      kategori: String(body.kategori).trim().slice(0, 100),
      jenis: body.jenis || 'Apresiasi / Poin Positif',
      poin: Number.isFinite(Number(body.poin)) ? Math.max(-100, Math.min(100, Number(body.poin))) : 0,
      pelapor: String(body.pelapor || 'Wali Kelas / Guru Piket').trim().slice(0, 120),
      deskripsi: String(body.deskripsi || '').trim().slice(0, 320),
      tindakLanjut: String(body.tindakLanjut || '').trim().slice(0, 260),
      status: body.status || 'Tercatat',
    };
    state.disciplineRecords = [item, ...(state.disciplineRecords || [])];
    saveDb();
    if (item.jenis === 'Pembinaan Sedang' || item.jenis === 'Pembinaan Khusus') {
      pushNotification({
        judul: `Tindak Lanjut Kedisiplinan: ${item.namaSiswa} (${item.kelas})`,
        pesan: `${item.jenis} · ${item.kategori}. ${item.tindakLanjut || item.deskripsi}`,
        tipe: 'pengingat',
        targetAudience: 'Guru & Admin Sekolah',
        penting: true,
      });
    }
    broadcast('state:updated', state);
    res.status(201).json(item);
  });

  app.patch('/api/discipline/:id', (req, res) => {
    const list = state.disciplineRecords || [];
    const idx = list.findIndex((d) => d.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ message: 'Catatan kedisiplinan tidak ditemukan.' });
    }
    const prev = list[idx];
    const body = req.body as Partial<StudentDisciplineItem>;
    const resolved = resolveCanonicalStudent(
      body.namaSiswa !== undefined ? body.namaSiswa : prev.namaSiswa,
      body.kelas !== undefined ? body.kelas : prev.kelas,
      prev.kelas
    );
    const updated: StudentDisciplineItem = {
      ...prev,
      tanggal: body.tanggal || prev.tanggal,
      namaSiswa: (resolved.namaSiswa || prev.namaSiswa).slice(0, 120),
      kelas: resolved.kelas || prev.kelas,
      kategori:
        body.kategori !== undefined
          ? String(body.kategori).trim().slice(0, 100) || prev.kategori
          : prev.kategori,
      jenis: body.jenis || prev.jenis,
      poin:
        body.poin !== undefined && Number.isFinite(Number(body.poin))
          ? Math.max(-100, Math.min(100, Number(body.poin)))
          : prev.poin,
      pelapor:
        body.pelapor !== undefined
          ? String(body.pelapor).trim().slice(0, 120) || prev.pelapor
          : prev.pelapor,
      deskripsi:
        body.deskripsi !== undefined
          ? String(body.deskripsi).trim().slice(0, 320)
          : prev.deskripsi,
      tindakLanjut:
        body.tindakLanjut !== undefined
          ? String(body.tindakLanjut).trim().slice(0, 260)
          : prev.tindakLanjut,
      status: body.status || prev.status,
    };
    list[idx] = updated;
    state.disciplineRecords = list;
    saveDb();
    broadcast('state:updated', state);
    res.json(updated);
  });

  app.delete('/api/discipline/:id', (req, res) => {
    state.disciplineRecords = (state.disciplineRecords || []).filter(
      (d) => d.id !== req.params.id
    );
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
    const displayName = path.basename(filePath);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${displayName}"`);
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

    const safePreviewImage = sanitizePortalFotoUrl(body.previewImageUrl);
    const requestedId =
      typeof body.id === 'string' && /^[a-zA-Z0-9_-]{3,80}$/.test(body.id.trim())
        ? body.id.trim()
        : '';
    const finalId =
      requestedId && !state.archives.some((a) => a.id === requestedId)
        ? requestedId
        : makeId('arc');

    const item: ArchiveDocumentItem = {
      id: finalId,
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
      ...(safePreviewImage ? { previewImageUrl: safePreviewImage } : {}),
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

    const safePreviewImage =
      body.previewImageUrl !== undefined
        ? sanitizePortalFotoUrl(body.previewImageUrl) || undefined
        : prev.previewImageUrl;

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
      previewImageUrl: safePreviewImage,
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

    const resolvedReg = resolveCanonicalStudent(body.namaSiswa, body.kelas);
    const newReg: RegistrationItem = {
      id: makeId('reg'),
      activityId: act.id,
      activityName: act.nama,
      tahunAjaran: act.tahunAjaran,
      semester: act.semester,
      namaSiswa: resolvedReg.namaSiswa,
      nisn: cleanNisn,
      kelas: resolvedReg.kelas,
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
    const safeImageUrl =
      sanitizePortalFotoUrl(body.imageUrl) ||
      '/src/assets/images/school_cover_banner_1795827230798.jpg';
    const safeDownloadUrl =
      body.fileDownloadUrl && /^(\/api\/|https:\/\/)/.test(String(body.fileDownloadUrl))
        ? String(body.fileDownloadUrl).slice(0, 500)
        : undefined;
    const requestedId =
      typeof body.id === 'string' && /^[a-zA-Z0-9_-]{3,80}$/.test(body.id.trim())
        ? body.id.trim()
        : '';
    const finalId =
      requestedId && !state.gallery.some((g) => g.id === requestedId)
        ? requestedId
        : makeId('gal');

    const item: GalleryItem = {
      id: finalId,
      judul: String(body.judul).trim().slice(0, 180),
      acara: String(body.acara).trim().slice(0, 180),
      tanggal: body.tanggal || new Date().toISOString().slice(0, 10),
      kategori: body.kategori || 'Akademik',
      tahunAjaran: body.tahunAjaran || state.settings.academicYear,
      semester: body.semester === 'Genap' ? 'Genap' : 'Ganjil',
      fotografer: String(body.fotografer || 'Tim Humas Sekolah').trim().slice(0, 120),
      akses: body.akses === 'Publik' ? 'Publik' : 'Orang Tua & Staf',
      jenisItem:
        body.jenisItem === 'Dokumen & Berkas' ? 'Dokumen & Berkas' : 'Foto Dokumentasi',
      imageUrl: safeImageUrl,
      deskripsi: String(body.deskripsi || '').trim().slice(0, 1000),
      jumlahFoto: Math.max(1, Math.min(500, Number(body.jumlahFoto) || 1)),
      ...(body.fileName ? { fileName: sanitizeFilename(body.fileName) } : {}),
      ...(body.mimeType ? { mimeType: String(body.mimeType).slice(0, 120) } : {}),
      ...(body.ukuranLabel ? { ukuranLabel: String(body.ukuranLabel).slice(0, 32) } : {}),
      ...(safeDownloadUrl ? { fileDownloadUrl: safeDownloadUrl } : {}),
      ...(body.firebaseSyncedAt ? { firebaseSyncedAt: String(body.firebaseSyncedAt) } : {}),
      sourceStorage: body.sourceStorage || 'portal',
    };
    state.gallery = [item, ...state.gallery];
    saveDb();
    pushNotification({
      judul: `Dokumentasi Baru (${item.tahunAjaran}): ${item.judul}`,
      pesan: `${item.jenisItem === 'Dokumen & Berkas' ? 'Dokumen' : 'Album'} ${item.acara} telah diunggah ke Galeri (${item.akses}).`,
      tipe: 'pengumuman',
      targetAudience: item.akses,
      penting: false,
    });
    broadcast('state:updated', state);
    res.status(201).json(item);
  });

  app.patch('/api/gallery/:id', (req, res) => {
    const idx = state.gallery.findIndex((g) => g.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ message: 'Item galeri tidak ditemukan.' });
    }
    const prev = state.gallery[idx];
    const body = req.body as Partial<GalleryItem>;
    const safeImageUrl =
      body.imageUrl !== undefined
        ? sanitizePortalFotoUrl(body.imageUrl) || prev.imageUrl
        : prev.imageUrl;
    const safeDownloadUrl =
      body.fileDownloadUrl !== undefined
        ? body.fileDownloadUrl && /^(\/api\/|https:\/\/)/.test(String(body.fileDownloadUrl))
          ? String(body.fileDownloadUrl).slice(0, 500)
          : undefined
        : prev.fileDownloadUrl;

    const updated: GalleryItem = {
      ...prev,
      judul:
        body.judul !== undefined ? String(body.judul).trim().slice(0, 180) || prev.judul : prev.judul,
      acara:
        body.acara !== undefined ? String(body.acara).trim().slice(0, 180) || prev.acara : prev.acara,
      tanggal: body.tanggal || prev.tanggal,
      kategori: body.kategori || prev.kategori,
      tahunAjaran: body.tahunAjaran || prev.tahunAjaran,
      semester:
        body.semester === 'Genap' || body.semester === 'Ganjil' ? body.semester : prev.semester,
      fotografer:
        body.fotografer !== undefined
          ? String(body.fotografer).trim().slice(0, 120) || prev.fotografer
          : prev.fotografer,
      akses:
        body.akses === 'Publik' || body.akses === 'Orang Tua & Staf' ? body.akses : prev.akses,
      jenisItem:
        body.jenisItem === 'Dokumen & Berkas' || body.jenisItem === 'Foto Dokumentasi'
          ? body.jenisItem
          : prev.jenisItem,
      imageUrl: safeImageUrl,
      deskripsi:
        body.deskripsi !== undefined ? String(body.deskripsi).trim().slice(0, 1000) : prev.deskripsi,
      jumlahFoto:
        body.jumlahFoto !== undefined
          ? Math.max(1, Math.min(500, Number(body.jumlahFoto) || 1))
          : prev.jumlahFoto,
      fileName:
        body.fileName !== undefined
          ? body.fileName
            ? sanitizeFilename(body.fileName)
            : undefined
          : prev.fileName,
      mimeType:
        body.mimeType !== undefined
          ? body.mimeType
            ? String(body.mimeType).slice(0, 120)
            : undefined
          : prev.mimeType,
      ukuranLabel:
        body.ukuranLabel !== undefined
          ? body.ukuranLabel
            ? String(body.ukuranLabel).slice(0, 32)
            : undefined
          : prev.ukuranLabel,
      fileDownloadUrl: safeDownloadUrl,
      firebaseSyncedAt:
        body.firebaseSyncedAt !== undefined ? body.firebaseSyncedAt : prev.firebaseSyncedAt,
      sourceStorage: body.sourceStorage || prev.sourceStorage || 'portal',
    };

    state.gallery[idx] = updated;
    saveDb();
    broadcast('state:updated', state);
    res.json(updated);
  });

  app.delete('/api/gallery/:id', (req, res) => {
    const target = state.gallery.find((g) => g.id === req.params.id);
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
    state.gallery = state.gallery.filter((g) => g.id !== req.params.id);
    saveDb();
    broadcast('state:updated', state);
    res.json({ ok: true });
  });

  // School Facilities CRUD (Fasilitas Sekolah)
  app.post('/api/facilities', (req, res) => {
    const body = req.body as Partial<SchoolFacilityItem>;
    if (!body.nama) {
      return res.status(400).json({ message: 'Nama tempat fasilitas wajib diisi.' });
    }
    const safeImageUrl =
      sanitizePortalFotoUrl(body.imageUrl) ||
      '/src/assets/images/facility_masjid_aljannah_1795947589529.jpg';
    const item: SchoolFacilityItem = {
      id: makeId('fac'),
      nama: String(body.nama).trim().slice(0, 140),
      zona: body.zona || 'Ruang Belajar & Penunjang',
      lokasi: String(body.lokasi || 'Area Kampus Al-Jannah').trim().slice(0, 140),
      ...(body.kapasitas ? { kapasitas: String(body.kapasitas).trim().slice(0, 60) } : {}),
      deskripsi: String(body.deskripsi || '').trim().slice(0, 600),
      imageUrl: safeImageUrl,
      createdAt: new Date().toISOString(),
    };
    state.facilities = [...(state.facilities || []), item];
    saveDb();
    broadcast('state:updated', state);
    res.status(201).json(item);
  });

  app.patch('/api/facilities/:id', (req, res) => {
    const list = state.facilities || [];
    const idx = list.findIndex((f) => f.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ message: 'Data fasilitas tidak ditemukan.' });
    }
    const prev = list[idx];
    const body = req.body as Partial<SchoolFacilityItem>;
    const safeImageUrl =
      body.imageUrl !== undefined
        ? sanitizePortalFotoUrl(body.imageUrl) || prev.imageUrl
        : prev.imageUrl;
    const updated: SchoolFacilityItem = {
      ...prev,
      nama: body.nama !== undefined ? String(body.nama).trim().slice(0, 140) || prev.nama : prev.nama,
      zona: body.zona || prev.zona,
      lokasi:
        body.lokasi !== undefined ? String(body.lokasi).trim().slice(0, 140) || prev.lokasi : prev.lokasi,
      kapasitas:
        body.kapasitas !== undefined
          ? body.kapasitas
            ? String(body.kapasitas).trim().slice(0, 60)
            : undefined
          : prev.kapasitas,
      deskripsi:
        body.deskripsi !== undefined ? String(body.deskripsi).trim().slice(0, 600) : prev.deskripsi,
      imageUrl: safeImageUrl,
    };
    list[idx] = updated;
    state.facilities = list;
    saveDb();
    broadcast('state:updated', state);
    res.json(updated);
  });

  app.delete('/api/facilities/:id', (req, res) => {
    state.facilities = (state.facilities || []).filter((f) => f.id !== req.params.id);
    saveDb();
    broadcast('state:updated', state);
    res.json({ ok: true });
  });

  // OSIS Board & Divisions CRUD (Data OSIS)
  app.post('/api/osis', (req, res) => {
    const body = req.body as Partial<OsisMemberItem>;
    if (!body.namaSiswa || !body.jabatan) {
      return res.status(400).json({ message: 'Nama siswa dan jabatan OSIS wajib diisi.' });
    }
    const resolved = resolveCanonicalStudent(body.namaSiswa, body.kelas, '11 IPA 1');
    const item: OsisMemberItem = {
      id: makeId('osi'),
      kode: String(
        body.kode || `OSIS-${String((state.osisMembers || []).length + 1).padStart(2, '0')}`
      )
        .trim()
        .slice(0, 32),
      namaSiswa: resolved.namaSiswa,
      kelas: resolved.kelas,
      jabatan: String(body.jabatan).trim().slice(0, 120),
      sekbid: body.sekbid || 'Pengurus Harian Inti',
      periode: String(body.periode || state.settings.academicYear || '2026/2027')
        .trim()
        .slice(0, 30),
      programKerja: String(body.programKerja || '').trim().slice(0, 600),
      pembina: String(body.pembina || 'Pembina OSIS Sekolah').trim().slice(0, 140),
      status: body.status === 'Demisioner' ? 'Demisioner' : 'Aktif',
      keterangan: String(body.keterangan || '').trim().slice(0, 400),
      createdAt: new Date().toISOString(),
    };
    state.osisMembers = [...(state.osisMembers || []), item];
    saveDb();
    broadcast('state:updated', state);
    res.status(201).json(item);
  });

  app.patch('/api/osis/:id', (req, res) => {
    const list = state.osisMembers || [];
    const idx = list.findIndex((o) => o.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ message: 'Data pengurus OSIS tidak ditemukan.' });
    }
    const prev = list[idx];
    const body = req.body as Partial<OsisMemberItem>;
    const resolved = resolveCanonicalStudent(
      body.namaSiswa !== undefined ? body.namaSiswa : prev.namaSiswa,
      body.kelas !== undefined ? body.kelas : prev.kelas,
      prev.kelas
    );
    const updated: OsisMemberItem = {
      ...prev,
      kode: body.kode !== undefined ? String(body.kode).trim().slice(0, 32) || prev.kode : prev.kode,
      namaSiswa: resolved.namaSiswa || prev.namaSiswa,
      kelas: resolved.kelas || prev.kelas,
      jabatan:
        body.jabatan !== undefined ? String(body.jabatan).trim().slice(0, 120) || prev.jabatan : prev.jabatan,
      sekbid: body.sekbid || prev.sekbid,
      periode:
        body.periode !== undefined ? String(body.periode).trim().slice(0, 30) || prev.periode : prev.periode,
      programKerja:
        body.programKerja !== undefined
          ? String(body.programKerja).trim().slice(0, 600)
          : prev.programKerja,
      pembina:
        body.pembina !== undefined ? String(body.pembina).trim().slice(0, 140) || prev.pembina : prev.pembina,
      status: body.status === 'Demisioner' || body.status === 'Aktif' ? body.status : prev.status,
      keterangan:
        body.keterangan !== undefined ? String(body.keterangan).trim().slice(0, 400) : prev.keterangan,
    };
    list[idx] = updated;
    state.osisMembers = list;
    saveDb();
    broadcast('state:updated', state);
    res.json(updated);
  });

  app.delete('/api/osis/:id', (req, res) => {
    state.osisMembers = (state.osisMembers || []).filter((o) => o.id !== req.params.id);
    saveDb();
    broadcast('state:updated', state);
    res.json({ ok: true });
  });

  const ALLOWED_DRIVE_HOSTS = new Set([
    'drive.google.com',
    'docs.google.com',
    'sheets.google.com',
    'slides.google.com',
    'forms.google.com',
    'sites.google.com',
  ]);

  function sanitizeGoogleDriveUrl(
    raw: unknown
  ): { ok: true; value: string } | { ok: false; error: string } {
    if (raw === undefined || raw === null) {
      return { ok: true, value: '' };
    }
    const trimmed = String(raw).trim().slice(0, 600);
    if (!trimmed) {
      return { ok: true, value: '' };
    }
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:' || !ALLOWED_DRIVE_HOSTS.has(parsed.hostname.toLowerCase())) {
        return {
          ok: false,
          error:
            'Tautan Google Drive harus menggunakan https:// dan berasal dari domain drive.google.com atau docs.google.com.',
        };
      }
      return { ok: true, value: parsed.toString() };
    } catch {
      return {
        ok: false,
        error: 'Format tautan Google Drive tidak valid. Pastikan diawali https://drive.google.com/...',
      };
    }
  }

  // Teacher Trainings CRUD (Data Pelatihan Guru)
  app.post('/api/teacher-trainings', (req, res) => {
    const body = req.body as Partial<TeacherTrainingItem>;
    if (!body.namaPelatihan || !body.penyelenggara) {
      return res
        .status(400)
        .json({ message: 'Nama pelatihan dan penyelenggara wajib diisi.' });
    }
    const driveCheck = sanitizeGoogleDriveUrl(body.driveLink);
    if (driveCheck.ok === false) {
      return res.status(400).json({ message: driveCheck.error });
    }
    const today = new Date().toISOString().slice(0, 10);
    const startDate = String(body.tanggalMulai || today).trim().slice(0, 20);
    const item: TeacherTrainingItem = {
      id: makeId('plt'),
      kode: String(
        body.kode ||
          `PLT-${new Date().getFullYear()}-${String((state.teacherTrainings || []).length + 1).padStart(2, '0')}`
      )
        .trim()
        .slice(0, 32),
      tahunAjaran: String(body.tahunAjaran || state.settings.academicYear || '2026/2027')
        .trim()
        .slice(0, 20),
      semester: body.semester === 'Genap' ? 'Genap' : 'Ganjil',
      namaPelatihan: String(body.namaPelatihan).trim().slice(0, 200),
      kategori: body.kategori || 'Kurikulum & Pembelajaran',
      penyelenggara: String(body.penyelenggara).trim().slice(0, 180),
      pesertaGuru: String(body.pesertaGuru || 'Dewan Guru SMA').trim().slice(0, 300),
      tanggalMulai: startDate,
      tanggalSelesai: String(body.tanggalSelesai || startDate).trim().slice(0, 20),
      durasiJp: Math.max(1, Math.min(500, Number(body.durasiJp) || 8)),
      lokasi: String(body.lokasi || 'Aula Utama Sekolah').trim().slice(0, 160),
      status:
        body.status === 'Berlangsung' || body.status === 'Selesai'
          ? body.status
          : 'Terjadwal',
      sertifikat: String(body.sertifikat || 'Menunggu Penerbitan').trim().slice(0, 140),
      catatan: String(body.catatan || '').trim().slice(0, 600),
      ...(driveCheck.value ? { driveLink: driveCheck.value } : {}),
      ...(body.driveLabel ? { driveLabel: String(body.driveLabel).trim().slice(0, 140) } : {}),
      ...(body.driveFileId ? { driveFileId: String(body.driveFileId).trim().slice(0, 160) } : {}),
      ...(body.driveFileName
        ? { driveFileName: String(body.driveFileName).trim().slice(0, 200) }
        : {}),
      createdAt: new Date().toISOString(),
    };
    state.teacherTrainings = [item, ...(state.teacherTrainings || [])];
    saveDb();
    broadcast('state:updated', state);
    res.status(201).json(item);
  });

  app.patch('/api/teacher-trainings/:id', (req, res) => {
    const list = state.teacherTrainings || [];
    const idx = list.findIndex((t) => t.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ message: 'Data pelatihan guru tidak ditemukan.' });
    }
    const prev = list[idx];
    const body = req.body as Partial<TeacherTrainingItem>;
    let nextDriveLink = prev.driveLink || '';
    if (body.driveLink !== undefined) {
      const driveCheck = sanitizeGoogleDriveUrl(body.driveLink);
      if (driveCheck.ok === false) {
        return res.status(400).json({ message: driveCheck.error });
      }
      nextDriveLink = driveCheck.value;
    }
    const updated: TeacherTrainingItem = {
      ...prev,
      kode: body.kode !== undefined ? String(body.kode).trim().slice(0, 32) || prev.kode : prev.kode,
      tahunAjaran:
        body.tahunAjaran !== undefined
          ? String(body.tahunAjaran).trim().slice(0, 20) || prev.tahunAjaran
          : prev.tahunAjaran,
      semester:
        body.semester === 'Genap' || body.semester === 'Ganjil' ? body.semester : prev.semester,
      namaPelatihan:
        body.namaPelatihan !== undefined
          ? String(body.namaPelatihan).trim().slice(0, 200) || prev.namaPelatihan
          : prev.namaPelatihan,
      kategori: body.kategori || prev.kategori,
      penyelenggara:
        body.penyelenggara !== undefined
          ? String(body.penyelenggara).trim().slice(0, 180) || prev.penyelenggara
          : prev.penyelenggara,
      pesertaGuru:
        body.pesertaGuru !== undefined
          ? String(body.pesertaGuru).trim().slice(0, 300) || prev.pesertaGuru
          : prev.pesertaGuru,
      tanggalMulai:
        body.tanggalMulai !== undefined
          ? String(body.tanggalMulai).trim().slice(0, 20) || prev.tanggalMulai
          : prev.tanggalMulai,
      tanggalSelesai:
        body.tanggalSelesai !== undefined
          ? String(body.tanggalSelesai).trim().slice(0, 20) || prev.tanggalSelesai
          : prev.tanggalSelesai,
      durasiJp:
        body.durasiJp !== undefined
          ? Math.max(1, Math.min(500, Number(body.durasiJp) || prev.durasiJp))
          : prev.durasiJp,
      lokasi:
        body.lokasi !== undefined ? String(body.lokasi).trim().slice(0, 160) || prev.lokasi : prev.lokasi,
      status:
        body.status === 'Terjadwal' || body.status === 'Berlangsung' || body.status === 'Selesai'
          ? body.status
          : prev.status,
      sertifikat:
        body.sertifikat !== undefined
          ? String(body.sertifikat).trim().slice(0, 140) || prev.sertifikat
          : prev.sertifikat,
      catatan: body.catatan !== undefined ? String(body.catatan).trim().slice(0, 600) : prev.catatan,
      driveLink: nextDriveLink,
      driveLabel:
        body.driveLabel !== undefined
          ? String(body.driveLabel).trim().slice(0, 140)
          : prev.driveLabel || '',
      driveFileId:
        body.driveFileId !== undefined
          ? String(body.driveFileId).trim().slice(0, 160)
          : prev.driveFileId || '',
      driveFileName:
        body.driveFileName !== undefined
          ? String(body.driveFileName).trim().slice(0, 200)
          : prev.driveFileName || '',
    };
    list[idx] = updated;
    state.teacherTrainings = list;
    saveDb();
    broadcast('state:updated', state);
    res.json(updated);
  });

  app.delete('/api/teacher-trainings/:id', (req, res) => {
    state.teacherTrainings = (state.teacherTrainings || []).filter((t) => t.id !== req.params.id);
    saveDb();
    broadcast('state:updated', state);
    res.json({ ok: true });
  });

  // Teacher Meetings CRUD (Data Rapat Guru)
  app.post('/api/teacher-meetings', (req, res) => {
    const body = req.body as Partial<TeacherMeetingItem>;
    if (!body.judulRapat || !body.pimpinanRapat) {
      return res
        .status(400)
        .json({ message: 'Judul rapat dan pimpinan rapat wajib diisi.' });
    }
    const driveCheck = sanitizeGoogleDriveUrl(body.driveLink);
    if (driveCheck.ok === false) {
      return res.status(400).json({ message: driveCheck.error });
    }
    const today = new Date().toISOString().slice(0, 10);
    const item: TeacherMeetingItem = {
      id: makeId('rpt'),
      kode: String(
        body.kode ||
          `RPT-${new Date().getFullYear()}-${String((state.teacherMeetings || []).length + 1).padStart(2, '0')}`
      )
        .trim()
        .slice(0, 32),
      tahunAjaran: String(body.tahunAjaran || state.settings.academicYear || '2026/2027')
        .trim()
        .slice(0, 20),
      semester: body.semester === 'Genap' ? 'Genap' : 'Ganjil',
      judulRapat: String(body.judulRapat).trim().slice(0, 200),
      jenisRapat: body.jenisRapat || 'Rapat Pleno Guru',
      tanggal: String(body.tanggal || today).trim().slice(0, 20),
      waktu: String(body.waktu || '13:00 - 15:00 WIB').trim().slice(0, 60),
      lokasi: String(body.lokasi || 'Ruang Rapat Guru').trim().slice(0, 160),
      pimpinanRapat: String(body.pimpinanRapat).trim().slice(0, 140),
      notulis: String(body.notulis || 'Sekretariat Guru').trim().slice(0, 140),
      pesertaTarget: String(body.pesertaTarget || 'Seluruh Dewan Guru').trim().slice(0, 180),
      jumlahHadir: Math.max(0, Math.min(500, Number(body.jumlahHadir) || 0)),
      agendaUtama: String(body.agendaUtama || '').trim().slice(0, 700),
      hasilKeputusan: String(body.hasilKeputusan || '').trim().slice(0, 800),
      status:
        body.status === 'Berlangsung' || body.status === 'Selesai'
          ? body.status
          : 'Terjadwal',
      ...(driveCheck.value ? { driveLink: driveCheck.value } : {}),
      ...(body.driveLabel ? { driveLabel: String(body.driveLabel).trim().slice(0, 140) } : {}),
      ...(body.driveFileId ? { driveFileId: String(body.driveFileId).trim().slice(0, 160) } : {}),
      ...(body.driveFileName
        ? { driveFileName: String(body.driveFileName).trim().slice(0, 200) }
        : {}),
      createdAt: new Date().toISOString(),
    };
    state.teacherMeetings = [item, ...(state.teacherMeetings || [])];
    saveDb();
    broadcast('state:updated', state);
    res.status(201).json(item);
  });

  app.patch('/api/teacher-meetings/:id', (req, res) => {
    const list = state.teacherMeetings || [];
    const idx = list.findIndex((m) => m.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ message: 'Data rapat guru tidak ditemukan.' });
    }
    const prev = list[idx];
    const body = req.body as Partial<TeacherMeetingItem>;
    let nextDriveLink = prev.driveLink || '';
    if (body.driveLink !== undefined) {
      const driveCheck = sanitizeGoogleDriveUrl(body.driveLink);
      if (driveCheck.ok === false) {
        return res.status(400).json({ message: driveCheck.error });
      }
      nextDriveLink = driveCheck.value;
    }
    const updated: TeacherMeetingItem = {
      ...prev,
      kode: body.kode !== undefined ? String(body.kode).trim().slice(0, 32) || prev.kode : prev.kode,
      tahunAjaran:
        body.tahunAjaran !== undefined
          ? String(body.tahunAjaran).trim().slice(0, 20) || prev.tahunAjaran
          : prev.tahunAjaran,
      semester:
        body.semester === 'Genap' || body.semester === 'Ganjil' ? body.semester : prev.semester,
      judulRapat:
        body.judulRapat !== undefined
          ? String(body.judulRapat).trim().slice(0, 200) || prev.judulRapat
          : prev.judulRapat,
      jenisRapat: body.jenisRapat || prev.jenisRapat,
      tanggal:
        body.tanggal !== undefined
          ? String(body.tanggal).trim().slice(0, 20) || prev.tanggal
          : prev.tanggal,
      waktu: body.waktu !== undefined ? String(body.waktu).trim().slice(0, 60) || prev.waktu : prev.waktu,
      lokasi:
        body.lokasi !== undefined ? String(body.lokasi).trim().slice(0, 160) || prev.lokasi : prev.lokasi,
      pimpinanRapat:
        body.pimpinanRapat !== undefined
          ? String(body.pimpinanRapat).trim().slice(0, 140) || prev.pimpinanRapat
          : prev.pimpinanRapat,
      notulis:
        body.notulis !== undefined ? String(body.notulis).trim().slice(0, 140) || prev.notulis : prev.notulis,
      pesertaTarget:
        body.pesertaTarget !== undefined
          ? String(body.pesertaTarget).trim().slice(0, 180) || prev.pesertaTarget
          : prev.pesertaTarget,
      jumlahHadir:
        body.jumlahHadir !== undefined
          ? Math.max(0, Math.min(500, Number(body.jumlahHadir) || 0))
          : prev.jumlahHadir,
      agendaUtama:
        body.agendaUtama !== undefined
          ? String(body.agendaUtama).trim().slice(0, 700)
          : prev.agendaUtama,
      hasilKeputusan:
        body.hasilKeputusan !== undefined
          ? String(body.hasilKeputusan).trim().slice(0, 800)
          : prev.hasilKeputusan,
      status:
        body.status === 'Terjadwal' || body.status === 'Berlangsung' || body.status === 'Selesai'
          ? body.status
          : prev.status,
      driveLink: nextDriveLink,
      driveLabel:
        body.driveLabel !== undefined
          ? String(body.driveLabel).trim().slice(0, 140)
          : prev.driveLabel || '',
      driveFileId:
        body.driveFileId !== undefined
          ? String(body.driveFileId).trim().slice(0, 160)
          : prev.driveFileId || '',
      driveFileName:
        body.driveFileName !== undefined
          ? String(body.driveFileName).trim().slice(0, 200)
          : prev.driveFileName || '',
    };
    list[idx] = updated;
    state.teacherMeetings = list;
    saveDb();
    broadcast('state:updated', state);
    res.json(updated);
  });

  app.delete('/api/teacher-meetings/:id', (req, res) => {
    state.teacherMeetings = (state.teacherMeetings || []).filter((m) => m.id !== req.params.id);
    saveDb();
    broadcast('state:updated', state);
    res.json({ ok: true });
  });

  // Learning Gallery / Student Works CRUD (Galeri Pembelajaran - Karya Siswa)
  app.post('/api/learning-gallery', (req, res) => {
    const body = req.body as Partial<StudentWorkItem>;
    if (!body.judulKarya || !body.namaSiswa) {
      return res
        .status(400)
        .json({ message: 'Judul karya dan nama siswa wajib diisi.' });
    }
    const driveCheck = sanitizeGoogleDriveUrl(body.driveLink);
    if (driveCheck.ok === false) {
      return res.status(400).json({ message: driveCheck.error });
    }
    const safeImageUrl =
      sanitizePortalFotoUrl(body.imageUrl) ||
      '/src/assets/images/karya_robotika_eco_1795958836225.jpg';
    const resolvedStudent = resolveCanonicalStudent(body.namaSiswa, body.kelas, 'XI MIPA 1');
    const today = new Date().toISOString().slice(0, 10);

    const item: StudentWorkItem = {
      id: makeId('karya'),
      judulKarya: String(body.judulKarya).trim().slice(0, 200),
      namaSiswa: resolvedStudent.namaSiswa,
      kelas: resolvedStudent.kelas,
      mataPelajaran: String(body.mataPelajaran || 'Proyek Pembelajaran').trim().slice(0, 120),
      kategori: body.kategori || 'Sains & Teknologi',
      guruPembimbing: String(body.guruPembimbing || 'Guru Pembimbing').trim().slice(0, 120),
      tanggalKarya: String(body.tanggalKarya || today).trim().slice(0, 20),
      tahunAjaran: String(body.tahunAjaran || state.settings.academicYear || '2026/2027')
        .trim()
        .slice(0, 20),
      semester: body.semester === 'Genap' ? 'Genap' : 'Ganjil',
      deskripsi: String(body.deskripsi || '').trim().slice(0, 1000),
      imageUrl: safeImageUrl,
      ...(body.fotoFileName
        ? { fotoFileName: sanitizeFilename(String(body.fotoFileName)) }
        : {}),
      ...(driveCheck.value ? { driveLink: driveCheck.value } : {}),
      ...(body.driveLabel ? { driveLabel: String(body.driveLabel).trim().slice(0, 140) } : {}),
      ...(body.driveFileId ? { driveFileId: String(body.driveFileId).trim().slice(0, 160) } : {}),
      ...(body.driveFileName
        ? { driveFileName: String(body.driveFileName).trim().slice(0, 200) }
        : {}),
      createdAt: new Date().toISOString(),
    };

    state.learningGallery = [item, ...(state.learningGallery || [])];
    saveDb();
    pushNotification({
      judul: `Karya Siswa Baru: ${item.judulKarya}`,
      pesan: `Karya ${item.namaSiswa} (${item.kelas}) · ${item.kategori} kini tampil di Galeri Pembelajaran.`,
      tipe: 'pengumuman',
      targetAudience: 'Semua Warga Sekolah',
      penting: false,
    });
    broadcast('state:updated', state);
    res.status(201).json(item);
  });

  app.patch('/api/learning-gallery/:id', (req, res) => {
    const list = state.learningGallery || [];
    const idx = list.findIndex((k) => k.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ message: 'Data karya siswa tidak ditemukan.' });
    }
    const prev = list[idx];
    const body = req.body as Partial<StudentWorkItem>;

    let nextDriveLink = prev.driveLink || '';
    if (body.driveLink !== undefined) {
      const driveCheck = sanitizeGoogleDriveUrl(body.driveLink);
      if (driveCheck.ok === false) {
        return res.status(400).json({ message: driveCheck.error });
      }
      nextDriveLink = driveCheck.value;
    }

    const nextImageUrl =
      body.imageUrl !== undefined
        ? sanitizePortalFotoUrl(body.imageUrl) || prev.imageUrl
        : prev.imageUrl;

    const resolvedStudent =
      body.namaSiswa !== undefined || body.kelas !== undefined
        ? resolveCanonicalStudent(
            body.namaSiswa ?? prev.namaSiswa,
            body.kelas ?? prev.kelas,
            prev.kelas
          )
        : { namaSiswa: prev.namaSiswa, kelas: prev.kelas };

    const updated: StudentWorkItem = {
      ...prev,
      judulKarya:
        body.judulKarya !== undefined
          ? String(body.judulKarya).trim().slice(0, 200) || prev.judulKarya
          : prev.judulKarya,
      namaSiswa: resolvedStudent.namaSiswa || prev.namaSiswa,
      kelas: resolvedStudent.kelas || prev.kelas,
      mataPelajaran:
        body.mataPelajaran !== undefined
          ? String(body.mataPelajaran).trim().slice(0, 120) || prev.mataPelajaran
          : prev.mataPelajaran,
      kategori: body.kategori || prev.kategori,
      guruPembimbing:
        body.guruPembimbing !== undefined
          ? String(body.guruPembimbing).trim().slice(0, 120) || prev.guruPembimbing
          : prev.guruPembimbing,
      tanggalKarya:
        body.tanggalKarya !== undefined
          ? String(body.tanggalKarya).trim().slice(0, 20) || prev.tanggalKarya
          : prev.tanggalKarya,
      tahunAjaran:
        body.tahunAjaran !== undefined
          ? String(body.tahunAjaran).trim().slice(0, 20) || prev.tahunAjaran
          : prev.tahunAjaran,
      semester:
        body.semester === 'Genap' || body.semester === 'Ganjil' ? body.semester : prev.semester,
      deskripsi:
        body.deskripsi !== undefined ? String(body.deskripsi).trim().slice(0, 1000) : prev.deskripsi,
      imageUrl: nextImageUrl,
      fotoFileName:
        body.fotoFileName !== undefined
          ? body.fotoFileName
            ? sanitizeFilename(String(body.fotoFileName))
            : undefined
          : prev.fotoFileName,
      driveLink: nextDriveLink,
      driveLabel:
        body.driveLabel !== undefined
          ? String(body.driveLabel).trim().slice(0, 140)
          : prev.driveLabel || '',
      driveFileId:
        body.driveFileId !== undefined
          ? String(body.driveFileId).trim().slice(0, 160)
          : prev.driveFileId || '',
      driveFileName:
        body.driveFileName !== undefined
          ? String(body.driveFileName).trim().slice(0, 200)
          : prev.driveFileName || '',
    };

    list[idx] = updated;
    state.learningGallery = list;
    saveDb();
    broadcast('state:updated', state);
    res.json(updated);
  });

  app.delete('/api/learning-gallery/:id', (req, res) => {
    state.learningGallery = (state.learningGallery || []).filter((k) => k.id !== req.params.id);
    saveDb();
    broadcast('state:updated', state);
    res.json({ ok: true });
  });

  // Diknas & National Holidays Calendar CRUD (Kalender Diknas - Guru & Admin)
  app.post('/api/diknas-calendar', (req, res) => {
    const body = req.body as Partial<DiknasCalendarItem>;
    if (!body.judul || !body.tanggalMulai) {
      return res
        .status(400)
        .json({ message: 'Judul kegiatan/hari besar dan tanggal mulai wajib diisi.' });
    }
    const kategori =
      body.kategori === 'Hari Libur Nasional' ||
      body.kategori === 'Cuti Bersama' ||
      body.kategori === 'Hari Peringatan Nasional'
        ? body.kategori
        : 'Kegiatan Diknas';
    const tanggalMulai = String(body.tanggalMulai).trim().slice(0, 20);
    const tanggalSelesai = String(body.tanggalSelesai || tanggalMulai).trim().slice(0, 20);
    const tahun = String(body.tahun || tanggalMulai.slice(0, 4) || '2026').trim().slice(0, 10);
    const item: DiknasCalendarItem = {
      id: makeId('dkn'),
      judul: String(body.judul).trim().slice(0, 220),
      kategori,
      tanggalMulai,
      tanggalSelesai: tanggalSelesai >= tanggalMulai ? tanggalSelesai : tanggalMulai,
      penyelenggara: String(body.penyelenggara || 'Kemendikdasmen RI').trim().slice(0, 180),
      dasarHukum: String(body.dasarHukum || '').trim().slice(0, 200),
      isHariLibur:
        body.isHariLibur !== undefined
          ? Boolean(body.isHariLibur)
          : kategori === 'Hari Libur Nasional' || kategori === 'Cuti Bersama',
      status:
        body.status === 'Berlangsung' || body.status === 'Selesai'
          ? body.status
          : 'Terjadwal',
      tahun,
      keterangan: String(body.keterangan || '').trim().slice(0, 800),
      createdAt: new Date().toISOString(),
    };
    state.diknasCalendar = [item, ...(state.diknasCalendar || [])];
    saveDb();
    broadcast('state:updated', state);
    res.status(201).json(item);
  });

  app.patch('/api/diknas-calendar/:id', (req, res) => {
    const list = state.diknasCalendar || [];
    const idx = list.findIndex((item) => item.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ message: 'Agenda Kalender Nasional tidak ditemukan.' });
    }
    const prev = list[idx];
    const body = req.body as Partial<DiknasCalendarItem>;
    const kategori =
      body.kategori === 'Kegiatan Diknas' ||
      body.kategori === 'Hari Libur Nasional' ||
      body.kategori === 'Cuti Bersama' ||
      body.kategori === 'Hari Peringatan Nasional'
        ? body.kategori
        : prev.kategori;
    const tanggalMulai =
      body.tanggalMulai !== undefined
        ? String(body.tanggalMulai).trim().slice(0, 20) || prev.tanggalMulai
        : prev.tanggalMulai;
    const rawEnd =
      body.tanggalSelesai !== undefined
        ? String(body.tanggalSelesai).trim().slice(0, 20) || tanggalMulai
        : prev.tanggalSelesai;

    const updated: DiknasCalendarItem = {
      ...prev,
      judul:
        body.judul !== undefined ? String(body.judul).trim().slice(0, 220) || prev.judul : prev.judul,
      kategori,
      tanggalMulai,
      tanggalSelesai: rawEnd >= tanggalMulai ? rawEnd : tanggalMulai,
      penyelenggara:
        body.penyelenggara !== undefined
          ? String(body.penyelenggara).trim().slice(0, 180) || prev.penyelenggara
          : prev.penyelenggara,
      dasarHukum:
        body.dasarHukum !== undefined ? String(body.dasarHukum).trim().slice(0, 200) : prev.dasarHukum,
      isHariLibur: body.isHariLibur !== undefined ? Boolean(body.isHariLibur) : prev.isHariLibur,
      status:
        body.status === 'Terjadwal' || body.status === 'Berlangsung' || body.status === 'Selesai'
          ? body.status
          : prev.status,
      tahun:
        body.tahun !== undefined
          ? String(body.tahun).trim().slice(0, 10) || tanggalMulai.slice(0, 4)
          : tanggalMulai.slice(0, 4) || prev.tahun,
      keterangan:
        body.keterangan !== undefined ? String(body.keterangan).trim().slice(0, 800) : prev.keterangan,
    };
    list[idx] = updated;
    state.diknasCalendar = list;
    saveDb();
    broadcast('state:updated', state);
    res.json(updated);
  });

  app.delete('/api/diknas-calendar/:id', (req, res) => {
    state.diknasCalendar = (state.diknasCalendar || []).filter((item) => item.id !== req.params.id);
    saveDb();
    broadcast('state:updated', state);
    res.json({ ok: true });
  });

  // MGMP Groups & Teacher Registrations CRUD (Data MGMP - Guru & Admin)
  app.post('/api/mgmp', (req, res) => {
    const body = req.body as Partial<MgmpItem>;
    if (!body.namaMgmp || !body.ketuaNama || !body.ketuaNoHp) {
      return res
        .status(400)
        .json({ message: 'Nama MGMP, nama ketua MGMP, dan nomor kontak ketua wajib diisi.' });
    }
    let safeLink = '';
    if (body.linkInfo && String(body.linkInfo).trim()) {
      const raw = String(body.linkInfo).trim();
      if (!/^https?:\/\//i.test(raw)) {
        return res.status(400).json({ message: 'Tautan informasi/materi harus diawali http:// atau https://.' });
      }
      safeLink = raw.slice(0, 500);
    }
    const nextNum = String((state.mgmpGroups || []).length + 1).padStart(2, '0');
    const item: MgmpItem = {
      id: makeId('mgmp'),
      kode: String(body.kode || `MGMP-${nextNum}`).trim().slice(0, 32),
      namaMgmp: String(body.namaMgmp).trim().slice(0, 200),
      mataPelajaran: String(body.mataPelajaran || 'Umum').trim().slice(0, 140),
      kelompokBidang: body.kelompokBidang || 'MIPA & Riset',
      tingkatWilayah: body.tingkatWilayah || 'Kota / Kabupaten',
      ketuaNama: String(body.ketuaNama).trim().slice(0, 140),
      ketuaAsalSekolah: String(body.ketuaAsalSekolah || 'Sekolah Mitra').trim().slice(0, 180),
      alamat: String(body.alamat || body.lokasiPertemuan || '').trim().slice(0, 240),
      ketuaNoHp: String(body.ketuaNoHp).trim().slice(0, 40),
      ketuaEmail: body.ketuaEmail ? String(body.ketuaEmail).trim().slice(0, 140) : '',
      jadwalPertemuan: String(body.jadwalPertemuan || 'Menyesuaikan agenda bulanan').trim().slice(0, 180),
      lokasiPertemuan: String(body.lokasiPertemuan || 'Aula / Hybrid').trim().slice(0, 180),
      agendaTerdekat: String(body.agendaTerdekat || 'Koordinasi perangkat ajar').trim().slice(0, 240),
      tanggalAgendaTerdekat: String(body.tanggalAgendaTerdekat || new Date().toISOString().slice(0, 10)).trim().slice(0, 20),
      ...(safeLink ? { linkInfo: safeLink } : {}),
      anggotaTerdaftar: Array.isArray(body.anggotaTerdaftar) ? body.anggotaTerdaftar.slice(0, 100) : [],
      status:
        body.status === 'Pendaftaran Dibuka' || body.status === 'Rapat Terjadwal'
          ? body.status
          : 'Aktif',
      keterangan: String(body.keterangan || '').trim().slice(0, 800),
      createdAt: new Date().toISOString(),
    };
    state.mgmpGroups = [item, ...(state.mgmpGroups || [])];
    saveDb();
    broadcast('state:updated', state);
    res.status(201).json(item);
  });

  app.patch('/api/mgmp/:id', (req, res) => {
    const list = state.mgmpGroups || [];
    const idx = list.findIndex((m) => m.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ message: 'Data MGMP tidak ditemukan.' });
    }
    const prev = list[idx];
    const body = req.body as Partial<MgmpItem>;
    let nextLink = prev.linkInfo || '';
    if (body.linkInfo !== undefined) {
      const raw = String(body.linkInfo).trim();
      if (raw && !/^https?:\/\//i.test(raw)) {
        return res.status(400).json({ message: 'Tautan informasi/materi harus diawali http:// atau https://.' });
      }
      nextLink = raw.slice(0, 500);
    }

    const updated: MgmpItem = {
      ...prev,
      kode: body.kode !== undefined ? String(body.kode).trim().slice(0, 32) || prev.kode : prev.kode,
      namaMgmp:
        body.namaMgmp !== undefined ? String(body.namaMgmp).trim().slice(0, 200) || prev.namaMgmp : prev.namaMgmp,
      mataPelajaran:
        body.mataPelajaran !== undefined
          ? String(body.mataPelajaran).trim().slice(0, 140) || prev.mataPelajaran
          : prev.mataPelajaran,
      kelompokBidang: body.kelompokBidang || prev.kelompokBidang,
      tingkatWilayah: body.tingkatWilayah || prev.tingkatWilayah,
      ketuaNama:
        body.ketuaNama !== undefined ? String(body.ketuaNama).trim().slice(0, 140) || prev.ketuaNama : prev.ketuaNama,
      ketuaAsalSekolah:
        body.ketuaAsalSekolah !== undefined
          ? String(body.ketuaAsalSekolah).trim().slice(0, 180) || prev.ketuaAsalSekolah
          : prev.ketuaAsalSekolah,
      alamat:
        body.alamat !== undefined
          ? String(body.alamat).trim().slice(0, 240)
          : prev.alamat || prev.lokasiPertemuan || '',
      ketuaNoHp:
        body.ketuaNoHp !== undefined ? String(body.ketuaNoHp).trim().slice(0, 40) || prev.ketuaNoHp : prev.ketuaNoHp,
      ketuaEmail: body.ketuaEmail !== undefined ? String(body.ketuaEmail).trim().slice(0, 140) : prev.ketuaEmail,
      jadwalPertemuan:
        body.jadwalPertemuan !== undefined
          ? String(body.jadwalPertemuan).trim().slice(0, 180)
          : prev.jadwalPertemuan,
      lokasiPertemuan:
        body.lokasiPertemuan !== undefined
          ? String(body.lokasiPertemuan).trim().slice(0, 180)
          : prev.lokasiPertemuan,
      agendaTerdekat:
        body.agendaTerdekat !== undefined ? String(body.agendaTerdekat).trim().slice(0, 240) : prev.agendaTerdekat,
      tanggalAgendaTerdekat:
        body.tanggalAgendaTerdekat !== undefined
          ? String(body.tanggalAgendaTerdekat).trim().slice(0, 20)
          : prev.tanggalAgendaTerdekat,
      linkInfo: nextLink,
      anggotaTerdaftar: Array.isArray(body.anggotaTerdaftar)
        ? body.anggotaTerdaftar
        : prev.anggotaTerdaftar,
      status:
        body.status === 'Aktif' || body.status === 'Pendaftaran Dibuka' || body.status === 'Rapat Terjadwal'
          ? body.status
          : prev.status,
      keterangan: body.keterangan !== undefined ? String(body.keterangan).trim().slice(0, 800) : prev.keterangan,
    };
    list[idx] = updated;
    state.mgmpGroups = list;
    saveDb();
    broadcast('state:updated', state);
    res.json(updated);
  });

  app.delete('/api/mgmp/:id', (req, res) => {
    state.mgmpGroups = (state.mgmpGroups || []).filter((m) => m.id !== req.params.id);
    saveDb();
    broadcast('state:updated', state);
    res.json({ ok: true });
  });

  app.post('/api/mgmp-registrations', (req, res) => {
    const body = req.body as Partial<MgmpRegistrationItem>;
    if (!body.mgmpId || !body.namaGuru || !body.noWa) {
      return res
        .status(400)
        .json({ message: 'Forum MGMP, nama guru, dan nomor WhatsApp wajib diisi.' });
    }
    const mgmp = (state.mgmpGroups || []).find((m) => m.id === body.mgmpId);
    const namaMgmp = mgmp?.namaMgmp || String(body.namaMgmp || 'Forum MGMP').trim();
    const namaGuru = String(body.namaGuru).trim().slice(0, 140);

    const reg: MgmpRegistrationItem = {
      id: makeId('mgmpreg'),
      mgmpId: String(body.mgmpId),
      namaMgmp,
      namaGuru,
      nip: body.nip ? String(body.nip).trim().slice(0, 60) : '',
      mataPelajaran: String(body.mataPelajaran || mgmp?.mataPelajaran || '').trim().slice(0, 140),
      noWa: String(body.noWa).trim().slice(0, 40),
      email: body.email ? String(body.email).trim().slice(0, 140) : '',
      catatan: body.catatan ? String(body.catatan).trim().slice(0, 400) : '',
      status: body.status === 'Dikonfirmasi' ? 'Dikonfirmasi' : 'Terdaftar',
      createdAt: new Date().toISOString(),
    };

    state.mgmpRegistrations = [reg, ...(state.mgmpRegistrations || [])];
    if (mgmp && !mgmp.anggotaTerdaftar.includes(namaGuru)) {
      mgmp.anggotaTerdaftar = [...mgmp.anggotaTerdaftar, namaGuru];
    }
    saveDb();
    pushNotification({
      judul: `Pendaftaran MGMP Baru: ${namaGuru}`,
      pesan: `${namaGuru} mendaftar bergabung ke ${namaMgmp}.`,
      tipe: 'pendaftaran',
      targetAudience: 'Guru & Admin Sekolah',
      penting: false,
    });
    broadcast('state:updated', state);
    res.status(201).json(reg);
  });

  app.patch('/api/mgmp-registrations/:id', (req, res) => {
    const list = state.mgmpRegistrations || [];
    const idx = list.findIndex((r) => r.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ message: 'Data pendaftaran MGMP tidak ditemukan.' });
    }
    const body = req.body as Partial<MgmpRegistrationItem>;
    list[idx] = {
      ...list[idx],
      status: body.status === 'Dikonfirmasi' ? 'Dikonfirmasi' : 'Terdaftar',
    };
    state.mgmpRegistrations = list;
    saveDb();
    broadcast('state:updated', state);
    res.json(list[idx]);
  });

  app.delete('/api/mgmp-registrations/:id', (req, res) => {
    state.mgmpRegistrations = (state.mgmpRegistrations || []).filter((r) => r.id !== req.params.id);
    saveDb();
    broadcast('state:updated', state);
    res.json({ ok: true });
  });

  // Bimbingan Konseling (BK): Pengajuan Konsultasi, Catatan Konsultasi, Data Kampus & Program BK
  app.post('/api/bk/requests', (req, res) => {
    const body = req.body as Partial<CounselingRequestItem>;
    if (!body.namaSiswa || !body.judulKeluhan) {
      return res
        .status(400)
        .json({ message: 'Nama siswa dan topik/judul konsultasi wajib diisi.' });
    }
    const resolved = resolveCanonicalStudent(body.namaSiswa, body.kelas, '10 X');
    const nextNum = String((state.counselingRequests || []).length + 1).padStart(2, '0');
    const item: CounselingRequestItem = {
      id: makeId('bkreq'),
      kode: String(body.kode || `AJU-BK-${nextNum}`).trim().slice(0, 32),
      tahunAjaran: String(body.tahunAjaran || state.settings.academicYear).trim().slice(0, 20),
      semester: body.semester === 'Genap' ? 'Genap' : 'Ganjil',
      namaSiswa: resolved.namaSiswa.slice(0, 140),
      kelas: resolved.kelas,
      noWaSiswa: body.noWaSiswa ? String(body.noWaSiswa).trim().slice(0, 40) : '',
      topik: body.topik || 'Akademik & Belajar',
      judulKeluhan: String(body.judulKeluhan).trim().slice(0, 220),
      uraianSingkat: String(body.uraianSingkat || '').trim().slice(0, 1000),
      konselorTujuan: String(body.konselorTujuan || 'Ibu Nadia Rahmawati, S.Psi., M.Pd.')
        .trim()
        .slice(0, 140),
      tanggalPilihan: String(body.tanggalPilihan || new Date().toISOString().slice(0, 10))
        .trim()
        .slice(0, 20),
      jamPilihan: String(body.jamPilihan || '09:30 - 10:15 WIB').trim().slice(0, 40),
      modeLayanan:
        body.modeLayanan === 'Daring (Video / WA)'
          ? 'Daring (Video / WA)'
          : 'Tatap Muka (Ruang BK)',
      urgensi:
        body.urgensi === 'Prioritas' || body.urgensi === 'Mendesak'
          ? body.urgensi
          : 'Normal',
      status: 'Menunggu Konfirmasi',
      catatanKonselor: '',
      lokasiAtauLink:
        body.modeLayanan === 'Daring (Video / WA)'
          ? 'Tautan daring disiapkan Guru BK'
          : 'Menunggu konfirmasi ruang BK',
      createdAt: new Date().toISOString(),
    };
    state.counselingRequests = [item, ...(state.counselingRequests || [])];
    saveDb();
    pushNotification({
      judul: `Pengajuan Konsultasi BK: ${item.namaSiswa} (${item.kelas})`,
      pesan: `${item.topik} · ${item.judulKeluhan} (${item.urgensi}).`,
      tipe: 'pendaftaran',
      targetAudience: 'Guru & Admin Sekolah',
      penting: item.urgensi === 'Mendesak',
    });
    broadcast('state:updated', state);
    res.status(201).json(item);
  });

  app.patch('/api/bk/requests/:id', (req, res) => {
    const list = state.counselingRequests || [];
    const idx = list.findIndex((r) => r.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ message: 'Pengajuan konsultasi BK tidak ditemukan.' });
    }
    const prev = list[idx];
    const body = req.body as Partial<CounselingRequestItem>;
    const updated: CounselingRequestItem = {
      ...prev,
      topik: body.topik || prev.topik,
      judulKeluhan:
        body.judulKeluhan !== undefined
          ? String(body.judulKeluhan).trim().slice(0, 220) || prev.judulKeluhan
          : prev.judulKeluhan,
      uraianSingkat:
        body.uraianSingkat !== undefined
          ? String(body.uraianSingkat).trim().slice(0, 1000)
          : prev.uraianSingkat,
      konselorTujuan:
        body.konselorTujuan !== undefined
          ? String(body.konselorTujuan).trim().slice(0, 140) || prev.konselorTujuan
          : prev.konselorTujuan,
      tanggalPilihan:
        body.tanggalPilihan !== undefined
          ? String(body.tanggalPilihan).trim().slice(0, 20) || prev.tanggalPilihan
          : prev.tanggalPilihan,
      jamPilihan:
        body.jamPilihan !== undefined
          ? String(body.jamPilihan).trim().slice(0, 40) || prev.jamPilihan
          : prev.jamPilihan,
      modeLayanan:
        body.modeLayanan === 'Daring (Video / WA)' || body.modeLayanan === 'Tatap Muka (Ruang BK)'
          ? body.modeLayanan
          : prev.modeLayanan,
      urgensi:
        body.urgensi === 'Normal' || body.urgensi === 'Prioritas' || body.urgensi === 'Mendesak'
          ? body.urgensi
          : prev.urgensi,
      status:
        body.status === 'Menunggu Konfirmasi' ||
        body.status === 'Dijadwalkan' ||
        body.status === 'Selesai' ||
        body.status === 'Dibatalkan'
          ? body.status
          : prev.status,
      catatanKonselor:
        body.catatanKonselor !== undefined
          ? String(body.catatanKonselor).trim().slice(0, 600)
          : prev.catatanKonselor,
      lokasiAtauLink:
        body.lokasiAtauLink !== undefined
          ? /^(javascript|data|vbscript|file):/i.test(String(body.lokasiAtauLink).trim())
            ? prev.lokasiAtauLink
            : String(body.lokasiAtauLink).trim().slice(0, 240)
          : prev.lokasiAtauLink,
    };
    list[idx] = updated;
    state.counselingRequests = list;
    saveDb();
    broadcast('state:updated', state);
    res.json(updated);
  });

  app.delete('/api/bk/requests/:id', (req, res) => {
    state.counselingRequests = (state.counselingRequests || []).filter(
      (r) => r.id !== req.params.id
    );
    saveDb();
    broadcast('state:updated', state);
    res.json({ ok: true });
  });

  app.post('/api/bk/notes', (req, res) => {
    const body = req.body as Partial<CounselingNoteItem>;
    if (!body.namaSiswa || !body.keluhanUtama) {
      return res
        .status(400)
        .json({ message: 'Nama siswa dan ringkasan/topik konseling wajib diisi.' });
    }
    const resolved = resolveCanonicalStudent(body.namaSiswa, body.kelas, '10 X');
    const year = new Date().getFullYear();
    const nextNum = String((state.counselingNotes || []).length + 1).padStart(2, '0');
    const item: CounselingNoteItem = {
      id: makeId('bknote'),
      kode: String(body.kode || `BK-${year}-${nextNum}`).trim().slice(0, 32),
      tahunAjaran: String(body.tahunAjaran || state.settings.academicYear).trim().slice(0, 20),
      semester: body.semester === 'Genap' ? 'Genap' : 'Ganjil',
      tanggal: String(body.tanggal || new Date().toISOString().slice(0, 10)).trim().slice(0, 20),
      namaSiswa: resolved.namaSiswa.slice(0, 140),
      kelas: resolved.kelas,
      kategori: body.kategori || 'Akademik & Belajar',
      jenisLayanan: body.jenisLayanan || 'Konseling Individual',
      konselor: String(body.konselor || 'Ibu Nadia Rahmawati, S.Psi., M.Pd.')
        .trim()
        .slice(0, 140),
      keluhanUtama: String(body.keluhanUtama).trim().slice(0, 240),
      ringkasanSesi: String(body.ringkasanSesi || '').trim().slice(0, 1500),
      tindakLanjut: String(body.tindakLanjut || '').trim().slice(0, 600),
      rekomendasiKampus: body.rekomendasiKampus
        ? String(body.rekomendasiKampus).trim().slice(0, 240)
        : '',
      status:
        body.status === 'Tindak Lanjut' || body.status === 'Tuntas'
          ? body.status
          : 'Pemantauan',
      ...(body.terkaitPengajuanId ? { terkaitPengajuanId: String(body.terkaitPengajuanId) } : {}),
      createdAt: new Date().toISOString(),
    };
    state.counselingNotes = [item, ...(state.counselingNotes || [])];
    saveDb();
    broadcast('state:updated', state);
    res.status(201).json(item);
  });

  app.patch('/api/bk/notes/:id', (req, res) => {
    const list = state.counselingNotes || [];
    const idx = list.findIndex((n) => n.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ message: 'Catatan konsultasi BK tidak ditemukan.' });
    }
    const prev = list[idx];
    const body = req.body as Partial<CounselingNoteItem>;
    const resolved = resolveCanonicalStudent(
      body.namaSiswa !== undefined ? body.namaSiswa : prev.namaSiswa,
      body.kelas !== undefined ? body.kelas : prev.kelas,
      prev.kelas
    );
    const updated: CounselingNoteItem = {
      ...prev,
      kode: body.kode !== undefined ? String(body.kode).trim().slice(0, 32) || prev.kode : prev.kode,
      tanggal: body.tanggal !== undefined ? String(body.tanggal).trim().slice(0, 20) || prev.tanggal : prev.tanggal,
      namaSiswa: resolved.namaSiswa || prev.namaSiswa,
      kelas: resolved.kelas || prev.kelas,
      kategori: body.kategori || prev.kategori,
      jenisLayanan: body.jenisLayanan || prev.jenisLayanan,
      konselor:
        body.konselor !== undefined ? String(body.konselor).trim().slice(0, 140) || prev.konselor : prev.konselor,
      keluhanUtama:
        body.keluhanUtama !== undefined
          ? String(body.keluhanUtama).trim().slice(0, 240) || prev.keluhanUtama
          : prev.keluhanUtama,
      ringkasanSesi:
        body.ringkasanSesi !== undefined ? String(body.ringkasanSesi).trim().slice(0, 1500) : prev.ringkasanSesi,
      tindakLanjut:
        body.tindakLanjut !== undefined ? String(body.tindakLanjut).trim().slice(0, 600) : prev.tindakLanjut,
      rekomendasiKampus:
        body.rekomendasiKampus !== undefined
          ? String(body.rekomendasiKampus).trim().slice(0, 240)
          : prev.rekomendasiKampus,
      status:
        body.status === 'Pemantauan' || body.status === 'Tindak Lanjut' || body.status === 'Tuntas'
          ? body.status
          : prev.status,
    };
    list[idx] = updated;
    state.counselingNotes = list;
    saveDb();
    broadcast('state:updated', state);
    res.json(updated);
  });

  app.delete('/api/bk/notes/:id', (req, res) => {
    state.counselingNotes = (state.counselingNotes || []).filter((n) => n.id !== req.params.id);
    saveDb();
    broadcast('state:updated', state);
    res.json({ ok: true });
  });

  app.post('/api/bk/campuses', (req, res) => {
    const body = req.body as Partial<CampusInfoItem>;
    if (!body.namaKampus || !body.prodiUnggulan) {
      return res
        .status(400)
        .json({ message: 'Nama perguruan tinggi dan program studi unggulan wajib diisi.' });
    }
    let safeWebsite = '';
    if (body.websiteUrl && String(body.websiteUrl).trim()) {
      const raw = String(body.websiteUrl).trim();
      if (!/^https?:\/\//i.test(raw)) {
        return res.status(400).json({ message: 'URL situs kampus harus diawali http:// atau https://.' });
      }
      safeWebsite = raw.slice(0, 300);
    }
    const nextNum = String((state.campusDirectory || []).length + 1).padStart(2, '0');
    const resolvedJenis = body.jenis || 'PTN';
    const validStatusPtn =
      body.statusPtn === 'PTN Badan Hukum' ||
      body.statusPtn === 'PTN BLU' ||
      body.statusPtn === 'PTN Satker'
        ? body.statusPtn
        : undefined;
    const item: CampusInfoItem = {
      id: makeId('cmp'),
      kode: String(body.kode || `PT-${nextNum}`).trim().slice(0, 32),
      namaKampus: String(body.namaKampus).trim().slice(0, 180),
      singkatan: String(body.singkatan || body.namaKampus.slice(0, 12)).trim().slice(0, 30),
      jenis: resolvedJenis,
      ...(resolvedJenis === 'PTN' && validStatusPtn ? { statusPtn: validStatusPtn } : {}),
      kotaProvinsi: String(body.kotaProvinsi || 'Indonesia').trim().slice(0, 120),
      akreditasi: String(body.akreditasi || 'Unggul').trim().slice(0, 60),
      jalurMasuk: String(body.jalurMasuk || 'SNBP, SNBT, Mandiri').trim().slice(0, 200),
      prodiUnggulan: String(body.prodiUnggulan).trim().slice(0, 400),
      infoBeasiswa: String(body.infoBeasiswa || 'KIP-Kuliah & Beasiswa Prestasi').trim().slice(0, 300),
      kuotaPassingInfo: String(body.kuotaPassingInfo || 'Sesuai ketentuan PMB tahun berjalan')
        .trim()
        .slice(0, 200),
      kontakPmb: body.kontakPmb ? String(body.kontakPmb).trim().slice(0, 160) : '',
      ...(safeWebsite ? { websiteUrl: safeWebsite } : {}),
      catatanBk: body.catatanBk ? String(body.catatanBk).trim().slice(0, 500) : '',
      createdAt: new Date().toISOString(),
    };
    state.campusDirectory = [item, ...(state.campusDirectory || [])];
    saveDb();
    broadcast('state:updated', state);
    res.status(201).json(item);
  });

  app.patch('/api/bk/campuses/:id', (req, res) => {
    const list = state.campusDirectory || [];
    const idx = list.findIndex((c) => c.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ message: 'Data kampus tidak ditemukan.' });
    }
    const prev = list[idx];
    const body = req.body as Partial<CampusInfoItem>;
    let nextWebsite = prev.websiteUrl || '';
    if (body.websiteUrl !== undefined) {
      const raw = String(body.websiteUrl).trim();
      if (raw && !/^https?:\/\//i.test(raw)) {
        return res.status(400).json({ message: 'URL situs kampus harus diawali http:// atau https://.' });
      }
      nextWebsite = raw.slice(0, 300);
    }
    const resolvedJenis = body.jenis || prev.jenis;
    const resolvedStatusPtn =
      resolvedJenis !== 'PTN'
        ? undefined
        : body.statusPtn !== undefined
          ? body.statusPtn === 'PTN Badan Hukum' ||
            body.statusPtn === 'PTN BLU' ||
            body.statusPtn === 'PTN Satker'
            ? body.statusPtn
            : undefined
          : prev.statusPtn;
    const updated: CampusInfoItem = {
      ...prev,
      kode: body.kode !== undefined ? String(body.kode).trim().slice(0, 32) || prev.kode : prev.kode,
      namaKampus:
        body.namaKampus !== undefined
          ? String(body.namaKampus).trim().slice(0, 180) || prev.namaKampus
          : prev.namaKampus,
      singkatan:
        body.singkatan !== undefined
          ? String(body.singkatan).trim().slice(0, 30) || prev.singkatan
          : prev.singkatan,
      jenis: resolvedJenis,
      kotaProvinsi:
        body.kotaProvinsi !== undefined
          ? String(body.kotaProvinsi).trim().slice(0, 120) || prev.kotaProvinsi
          : prev.kotaProvinsi,
      akreditasi:
        body.akreditasi !== undefined
          ? String(body.akreditasi).trim().slice(0, 60) || prev.akreditasi
          : prev.akreditasi,
      jalurMasuk:
        body.jalurMasuk !== undefined ? String(body.jalurMasuk).trim().slice(0, 200) : prev.jalurMasuk,
      prodiUnggulan:
        body.prodiUnggulan !== undefined
          ? String(body.prodiUnggulan).trim().slice(0, 400) || prev.prodiUnggulan
          : prev.prodiUnggulan,
      infoBeasiswa:
        body.infoBeasiswa !== undefined ? String(body.infoBeasiswa).trim().slice(0, 300) : prev.infoBeasiswa,
      kuotaPassingInfo:
        body.kuotaPassingInfo !== undefined
          ? String(body.kuotaPassingInfo).trim().slice(0, 200)
          : prev.kuotaPassingInfo,
      kontakPmb: body.kontakPmb !== undefined ? String(body.kontakPmb).trim().slice(0, 160) : prev.kontakPmb,
      websiteUrl: nextWebsite,
      catatanBk: body.catatanBk !== undefined ? String(body.catatanBk).trim().slice(0, 500) : prev.catatanBk,
    };
    if (resolvedStatusPtn) {
      updated.statusPtn = resolvedStatusPtn;
    } else {
      delete updated.statusPtn;
    }
    list[idx] = updated;
    state.campusDirectory = list;
    saveDb();
    broadcast('state:updated', state);
    res.json(updated);
  });

  app.delete('/api/bk/campuses/:id', (req, res) => {
    state.campusDirectory = (state.campusDirectory || []).filter((c) => c.id !== req.params.id);
    saveDb();
    broadcast('state:updated', state);
    res.json({ ok: true });
  });

  app.post('/api/bk/programs', (req, res) => {
    const body = req.body as Partial<BkServiceProgramItem>;
    if (!body.judul) {
      return res.status(400).json({ message: 'Judul program/layanan BK wajib diisi.' });
    }
    const nextNum = String((state.bkPrograms || []).length + 1).padStart(2, '0');
    const item: BkServiceProgramItem = {
      id: makeId('bkprg'),
      kode: String(body.kode || `PRG-BK-${nextNum}`).trim().slice(0, 32),
      judul: String(body.judul).trim().slice(0, 200),
      jenis: body.jenis || 'Layanan Karier & SNBP',
      sasaran: String(body.sasaran || 'Seluruh Siswa').trim().slice(0, 140),
      tanggalAtauJadwal: String(body.tanggalAtauJadwal || 'Terjadwal').trim().slice(0, 140),
      penanggungJawab: String(body.penanggungJawab || 'Tim Guru BK').trim().slice(0, 140),
      lokasi: String(body.lokasi || 'Ruang BK / Aula Sekolah').trim().slice(0, 160),
      deskripsi: String(body.deskripsi || '').trim().slice(0, 600),
      status:
        body.status === 'Aktif' || body.status === 'Selesai' ? body.status : 'Terjadwal',
      createdAt: new Date().toISOString(),
    };
    state.bkPrograms = [item, ...(state.bkPrograms || [])];
    saveDb();
    broadcast('state:updated', state);
    res.status(201).json(item);
  });

  app.patch('/api/bk/programs/:id', (req, res) => {
    const list = state.bkPrograms || [];
    const idx = list.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ message: 'Program layanan BK tidak ditemukan.' });
    }
    const prev = list[idx];
    const body = req.body as Partial<BkServiceProgramItem>;
    const updated: BkServiceProgramItem = {
      ...prev,
      judul: body.judul !== undefined ? String(body.judul).trim().slice(0, 200) || prev.judul : prev.judul,
      jenis: body.jenis || prev.jenis,
      sasaran: body.sasaran !== undefined ? String(body.sasaran).trim().slice(0, 140) : prev.sasaran,
      tanggalAtauJadwal:
        body.tanggalAtauJadwal !== undefined
          ? String(body.tanggalAtauJadwal).trim().slice(0, 140)
          : prev.tanggalAtauJadwal,
      penanggungJawab:
        body.penanggungJawab !== undefined
          ? String(body.penanggungJawab).trim().slice(0, 140)
          : prev.penanggungJawab,
      lokasi: body.lokasi !== undefined ? String(body.lokasi).trim().slice(0, 160) : prev.lokasi,
      deskripsi: body.deskripsi !== undefined ? String(body.deskripsi).trim().slice(0, 600) : prev.deskripsi,
      status:
        body.status === 'Aktif' || body.status === 'Terjadwal' || body.status === 'Selesai'
          ? body.status
          : prev.status,
    };
    list[idx] = updated;
    state.bkPrograms = list;
    saveDb();
    broadcast('state:updated', state);
    res.json(updated);
  });

  app.delete('/api/bk/programs/:id', (req, res) => {
    state.bkPrograms = (state.bkPrograms || []).filter((p) => p.id !== req.params.id);
    saveDb();
    broadcast('state:updated', state);
    res.json({ ok: true });
  });

  // Data Ujian (Ujian Sekolah & Ujian Dinas) with Automatic Kaldik & Jadwal Kegiatan Sync
  app.post('/api/exams', (req, res) => {
    const body = req.body as Partial<ExamItem>;
    if (!body.namaUjian || !body.tanggalMulai) {
      return res.status(400).json({ message: 'Nama ujian dan tanggal mulai wajib diisi.' });
    }
    const existingCount = (state.exams || []).length + 1;
    const rawItem: ExamItem = {
      id: makeId('exm'),
      kode: String(body.kode || `UJN-${new Date().getFullYear().toString().slice(-2)}${String(existingCount).padStart(2, '0')}`)
        .trim()
        .slice(0, 30),
      tahunAjaran: String(body.tahunAjaran || state.settings.academicYear).trim().slice(0, 20),
      semester: body.semester === 'Genap' ? 'Genap' : 'Ganjil',
      namaUjian: String(body.namaUjian).trim().slice(0, 200),
      kelompok: body.kelompok === 'Ujian Dinas' ? 'Ujian Dinas' : 'Ujian Sekolah',
      jenisUjian: body.jenisUjian || (body.kelompok === 'Ujian Dinas' ? 'ANBK (Asesmen Nasional)' : 'ASAS / PAS'),
      sasaranPeserta: String(body.sasaranPeserta || 'Seluruh Siswa').trim().slice(0, 140),
      cakupanMapel: String(body.cakupanMapel || 'Mata Pelajaran Terkait').trim().slice(0, 220),
      tanggalMulai: String(body.tanggalMulai).slice(0, 10),
      tanggalSelesai: String(body.tanggalSelesai || body.tanggalMulai).slice(0, 10),
      waktu: String(body.waktu || '07:15 - 12:30 WIB').trim().slice(0, 80),
      lokasi: String(body.lokasi || 'Ruang Ujian Sekolah').trim().slice(0, 140),
      penyelenggara: String(
        body.penyelenggara ||
          (body.kelompok === 'Ujian Dinas'
            ? 'Kemendikdasmen RI / Dinas Pendidikan'
            : 'Panitia Kurikulum SMA Al-Jannah')
      )
        .trim()
        .slice(0, 160),
      penanggungJawab: String(body.penanggungJawab || 'Wakil Kepala Bidang Kurikulum')
        .trim()
        .slice(0, 140),
      moda: body.moda || 'CBT / Komputer Sekolah',
      dasarSurat: body.dasarSurat ? String(body.dasarSurat).trim().slice(0, 160) : undefined,
      status:
        body.status === 'Persiapan' ||
        body.status === 'Berlangsung' ||
        body.status === 'Selesai'
          ? body.status
          : 'Terjadwal',
      keterangan: String(body.keterangan || '').trim().slice(0, 600),
      syncToKaldik: body.syncToKaldik ?? true,
      syncToActivities: body.syncToActivities ?? true,
      createdAt: new Date().toISOString(),
    };

    const syncedExam = syncSingleExamInState(state, rawItem);
    state.exams = [syncedExam, ...(state.exams || [])];
    saveDb();

    pushNotification({
      judul: `Jadwal ${syncedExam.kelompok}: ${syncedExam.namaUjian}`,
      pesan: `${syncedExam.tanggalMulai}${
        syncedExam.tanggalSelesai !== syncedExam.tanggalMulai ? ` s.d. ${syncedExam.tanggalSelesai}` : ''
      } · ${syncedExam.sasaranPeserta} (${syncedExam.syncToKaldik || syncedExam.syncToActivities ? 'Tersinkron ke Kaldik/Kegiatan' : 'Terjadwal'}).`,
      tipe: 'jadwal_baru',
      targetAudience: syncedExam.sasaranPeserta || 'Semua Siswa',
      activityId: syncedExam.linkedActivityId,
      penting: true,
    });

    broadcast('state:updated', state);
    res.status(201).json(syncedExam);
  });

  app.patch('/api/exams/:id', (req, res) => {
    const list = state.exams || [];
    const idx = list.findIndex((e) => e.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ message: 'Data ujian tidak ditemukan.' });
    }
    const prev = list[idx];
    const body = req.body as Partial<ExamItem>;
    const merged: ExamItem = {
      ...prev,
      kode: body.kode !== undefined ? String(body.kode).trim().slice(0, 30) || prev.kode : prev.kode,
      tahunAjaran:
        body.tahunAjaran !== undefined
          ? String(body.tahunAjaran).trim().slice(0, 20) || prev.tahunAjaran
          : prev.tahunAjaran,
      semester: body.semester === 'Genap' || body.semester === 'Ganjil' ? body.semester : prev.semester,
      namaUjian:
        body.namaUjian !== undefined
          ? String(body.namaUjian).trim().slice(0, 200) || prev.namaUjian
          : prev.namaUjian,
      kelompok:
        body.kelompok === 'Ujian Dinas' || body.kelompok === 'Ujian Sekolah'
          ? body.kelompok
          : prev.kelompok,
      jenisUjian: body.jenisUjian || prev.jenisUjian,
      sasaranPeserta:
        body.sasaranPeserta !== undefined
          ? String(body.sasaranPeserta).trim().slice(0, 140)
          : prev.sasaranPeserta,
      cakupanMapel:
        body.cakupanMapel !== undefined
          ? String(body.cakupanMapel).trim().slice(0, 220)
          : prev.cakupanMapel,
      tanggalMulai:
        body.tanggalMulai !== undefined ? String(body.tanggalMulai).slice(0, 10) : prev.tanggalMulai,
      tanggalSelesai:
        body.tanggalSelesai !== undefined
          ? String(body.tanggalSelesai).slice(0, 10)
          : prev.tanggalSelesai,
      waktu: body.waktu !== undefined ? String(body.waktu).trim().slice(0, 80) : prev.waktu,
      lokasi: body.lokasi !== undefined ? String(body.lokasi).trim().slice(0, 140) : prev.lokasi,
      penyelenggara:
        body.penyelenggara !== undefined
          ? String(body.penyelenggara).trim().slice(0, 160)
          : prev.penyelenggara,
      penanggungJawab:
        body.penanggungJawab !== undefined
          ? String(body.penanggungJawab).trim().slice(0, 140)
          : prev.penanggungJawab,
      moda: body.moda || prev.moda,
      dasarSurat:
        body.dasarSurat !== undefined
          ? String(body.dasarSurat).trim().slice(0, 160) || undefined
          : prev.dasarSurat,
      status: body.status || prev.status,
      keterangan:
        body.keterangan !== undefined ? String(body.keterangan).trim().slice(0, 600) : prev.keterangan,
      syncToKaldik: body.syncToKaldik !== undefined ? Boolean(body.syncToKaldik) : prev.syncToKaldik,
      syncToActivities:
        body.syncToActivities !== undefined ? Boolean(body.syncToActivities) : prev.syncToActivities,
    };

    const synced = syncSingleExamInState(state, merged);
    list[idx] = synced;
    state.exams = list;
    saveDb();

    if (
      prev.tanggalMulai !== synced.tanggalMulai ||
      prev.tanggalSelesai !== synced.tanggalSelesai ||
      prev.status !== synced.status ||
      prev.namaUjian !== synced.namaUjian
    ) {
      pushNotification({
        judul: `Pembaruan ${synced.kelompok}: ${synced.namaUjian}`,
        pesan: `Jadwal ${synced.tanggalMulai}${
          synced.tanggalSelesai !== synced.tanggalMulai ? ` s.d. ${synced.tanggalSelesai}` : ''
        } · Status: ${synced.status}.`,
        tipe: 'perubahan_jadwal',
        targetAudience: synced.sasaranPeserta || 'Semua Siswa',
        activityId: synced.linkedActivityId,
        penting: true,
      });
    }

    broadcast('state:updated', state);
    res.json(synced);
  });

  app.post('/api/exams/sync-all', (_req, res) => {
    syncAllExamsInState(state);
    saveDb();
    broadcast('state:updated', state);
    res.json({
      ok: true,
      count: (state.exams || []).length,
      syncedKaldik: (state.exams || []).filter((e) => e.syncToKaldik && e.linkedKaldikId).length,
      syncedActivities: (state.exams || []).filter((e) => e.syncToActivities && e.linkedActivityId)
        .length,
    });
  });

  app.delete('/api/exams/:id', (req, res) => {
    const list = state.exams || [];
    const target = list.find((e) => e.id === req.params.id);
    if (!target) {
      return res.status(404).json({ message: 'Data ujian tidak ditemukan.' });
    }
    state.exams = list.filter((e) => e.id !== req.params.id);
    if (target.linkedKaldikId) {
      state.kaldik = (state.kaldik || []).filter((k) => k.id !== target.linkedKaldikId);
    }
    if (target.linkedActivityId) {
      state.activities = (state.activities || []).filter((a) => a.id !== target.linkedActivityId);
    }
    saveDb();
    broadcast('state:updated', state);
    res.json({ ok: true });
  });

  // Data PM (Pemantapan Materi bersama Mitra Bimbel Eksternal) CRUD
  app.post('/api/pm/programs', (req, res) => {
    const body = req.body as Partial<PmProgramItem> & { registerToPartnerships?: boolean };
    if (!body.namaProgram || !body.mitraLuar) {
      return res
        .status(400)
        .json({ message: 'Nama program PM dan nama mitra eksternal wajib diisi.' });
    }
    const existingCount = (state.pmPrograms || []).length + 1;
    const kodeMoU = String(
      body.kodeMoU || `MoU-AJ/${new Date().getFullYear()}/${String(existingCount + 6).padStart(3, '0')}`
    )
      .trim()
      .slice(0, 60);

    const item: PmProgramItem = {
      id: makeId('pm'),
      kode: String(
        body.kode || `PM-${new Date().getFullYear().toString().slice(-2)}${String(existingCount).padStart(2, '0')}`
      )
        .trim()
        .slice(0, 30),
      tahunAjaran: String(body.tahunAjaran || state.settings.academicYear).trim().slice(0, 20),
      semester: body.semester === 'Genap' ? 'Genap' : 'Ganjil',
      namaProgram: String(body.namaProgram).trim().slice(0, 200),
      kategori: body.kategori || 'Persiapan UTBK-SNBT',
      mitraLuar: String(body.mitraLuar).trim().slice(0, 180),
      jenisMitra: body.jenisMitra || 'Bimbingan Belajar',
      kodeMoU,
      sasaranKelas: String(body.sasaranKelas || 'Siswa Kelas XII').trim().slice(0, 120),
      mataPelajaranFokus: String(body.mataPelajaranFokus || 'Materi Pemantapan Terpadu')
        .trim()
        .slice(0, 240),
      jadwalRutin: String(body.jadwalRutin || 'Sesuai Jadwal Sekolah').trim().slice(0, 140),
      tanggalMulai: String(body.tanggalMulai || new Date().toISOString().slice(0, 10)).slice(0, 10),
      tanggalSelesai: String(body.tanggalSelesai || body.tanggalMulai || new Date().toISOString().slice(0, 10)).slice(0, 10),
      moda: body.moda || 'Hybrid (Tutor Mitra + Aplikasi)',
      lokasi: String(body.lokasi || 'SMA Al-Jannah & Platform Mitra').trim().slice(0, 160),
      picSekolah: String(body.picSekolah || 'Wakil Kepala Bidang Kurikulum').trim().slice(0, 140),
      picMitra: String(body.picMitra || 'Koordinator Mitra Bimbel').trim().slice(0, 140),
      kontakMitra: String(body.kontakMitra || '-').trim().slice(0, 80),
      jumlahPeserta: Math.max(0, Number(body.jumlahPeserta) || 0),
      targetCapaian: String(body.targetCapaian || '').trim().slice(0, 240),
      status:
        body.status === 'Aktif' ||
        body.status === 'Persiapan' ||
        body.status === 'Selesai'
          ? body.status
          : 'Terjadwal',
      keterangan: String(body.keterangan || '').trim().slice(0, 600),
      createdAt: new Date().toISOString(),
    };

    state.pmPrograms = [item, ...(state.pmPrograms || [])];

    if (
      body.registerToPartnerships &&
      kodeMoU &&
      !(state.partnerships || []).some(
        (p) => p.kodeMoU.trim().toLowerCase() === kodeMoU.toLowerCase()
      )
    ) {
      state.partnerships = [
        {
          id: makeId('kjs'),
          kodeMoU,
          namaMitra: item.mitraLuar,
          kategoriInstansi: item.jenisMitra,
          jenisKerjaSama: 'Pemantapan Materi',
          periodeBerlaku: `${item.tahunAjaran}`,
          picSekolah: item.picSekolah,
          narahubungMitra: item.picMitra,
          kontakMitra: item.kontakMitra,
          status: 'Aktif',
          keterangan: `Jenis Kerja Sama: Pemantapan Materi — ${item.namaProgram}`,
          createdAt: new Date().toISOString(),
        },
        ...(state.partnerships || []),
      ];
    }

    saveDb();
    pushNotification({
      judul: `Program PM Baru: ${item.namaProgram}`,
      pesan: `Mitra ${item.mitraLuar} · ${item.sasaranKelas} (${item.jadwalRutin}).`,
      tipe: 'jadwal_baru',
      targetAudience: item.sasaranKelas || 'Siswa & Guru',
      penting: false,
    });
    broadcast('state:updated', state);
    res.status(201).json(item);
  });

  app.patch('/api/pm/programs/:id', (req, res) => {
    const list = state.pmPrograms || [];
    const idx = list.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ message: 'Program PM tidak ditemukan.' });
    }
    const prev = list[idx];
    const body = req.body as Partial<PmProgramItem>;
    const updated: PmProgramItem = {
      ...prev,
      kode: body.kode !== undefined ? String(body.kode).trim().slice(0, 30) || prev.kode : prev.kode,
      tahunAjaran:
        body.tahunAjaran !== undefined
          ? String(body.tahunAjaran).trim().slice(0, 20) || prev.tahunAjaran
          : prev.tahunAjaran,
      semester: body.semester === 'Genap' || body.semester === 'Ganjil' ? body.semester : prev.semester,
      namaProgram:
        body.namaProgram !== undefined
          ? String(body.namaProgram).trim().slice(0, 200) || prev.namaProgram
          : prev.namaProgram,
      kategori: body.kategori || prev.kategori,
      mitraLuar:
        body.mitraLuar !== undefined
          ? String(body.mitraLuar).trim().slice(0, 180) || prev.mitraLuar
          : prev.mitraLuar,
      jenisMitra: body.jenisMitra || prev.jenisMitra,
      kodeMoU:
        body.kodeMoU !== undefined
          ? String(body.kodeMoU).trim().slice(0, 60) || prev.kodeMoU
          : prev.kodeMoU,
      sasaranKelas:
        body.sasaranKelas !== undefined
          ? String(body.sasaranKelas).trim().slice(0, 120)
          : prev.sasaranKelas,
      mataPelajaranFokus:
        body.mataPelajaranFokus !== undefined
          ? String(body.mataPelajaranFokus).trim().slice(0, 240)
          : prev.mataPelajaranFokus,
      jadwalRutin:
        body.jadwalRutin !== undefined
          ? String(body.jadwalRutin).trim().slice(0, 140)
          : prev.jadwalRutin,
      tanggalMulai:
        body.tanggalMulai !== undefined ? String(body.tanggalMulai).slice(0, 10) : prev.tanggalMulai,
      tanggalSelesai:
        body.tanggalSelesai !== undefined
          ? String(body.tanggalSelesai).slice(0, 10)
          : prev.tanggalSelesai,
      moda: body.moda || prev.moda,
      lokasi: body.lokasi !== undefined ? String(body.lokasi).trim().slice(0, 160) : prev.lokasi,
      picSekolah:
        body.picSekolah !== undefined ? String(body.picSekolah).trim().slice(0, 140) : prev.picSekolah,
      picMitra:
        body.picMitra !== undefined ? String(body.picMitra).trim().slice(0, 140) : prev.picMitra,
      kontakMitra:
        body.kontakMitra !== undefined ? String(body.kontakMitra).trim().slice(0, 80) : prev.kontakMitra,
      jumlahPeserta:
        body.jumlahPeserta !== undefined
          ? Math.max(0, Number(body.jumlahPeserta) || 0)
          : prev.jumlahPeserta,
      targetCapaian:
        body.targetCapaian !== undefined
          ? String(body.targetCapaian).trim().slice(0, 240)
          : prev.targetCapaian,
      status: body.status || prev.status,
      keterangan:
        body.keterangan !== undefined ? String(body.keterangan).trim().slice(0, 600) : prev.keterangan,
    };
    list[idx] = updated;
    state.pmPrograms = list;
    saveDb();
    broadcast('state:updated', state);
    res.json(updated);
  });

  app.delete('/api/pm/programs/:id', (req, res) => {
    state.pmPrograms = (state.pmPrograms || []).filter((p) => p.id !== req.params.id);
    state.pmSessions = (state.pmSessions || []).filter((s) => s.programId !== req.params.id);
    saveDb();
    broadcast('state:updated', state);
    res.json({ ok: true });
  });

  app.post('/api/pm/sessions', (req, res) => {
    const body = req.body as Partial<PmSessionItem>;
    if ((!body.judulSesi && !body.mataPelajaran) || !body.tanggal) {
      return res.status(400).json({ message: 'Mata pelajaran / materi PM dan tanggal wajib diisi.' });
    }
    const parentProgram = (state.pmPrograms || []).find((p) => p.id === body.programId);
    const nextNum = (state.pmSessions || []).length + 1;
    const defaultMitra = 'Bimbel Ruangguru (PT Ruang Raya Indonesia)';
    const item: PmSessionItem = {
      id: makeId('pms'),
      kode: String(
        body.kode || `PM-${new Date().getFullYear().toString().slice(-2)}${String(nextNum).padStart(2, '0')}`
      )
        .trim()
        .slice(0, 30),
      programId: parentProgram?.id || String(body.programId || 'pm-1'),
      namaProgram: String(
        body.namaProgram || parentProgram?.namaProgram || 'Pemantapan Materi — Bimbel Ruangguru'
      )
        .trim()
        .slice(0, 200),
      mitraLuar: String(body.mitraLuar || parentProgram?.mitraLuar || defaultMitra)
        .trim()
        .slice(0, 180),
      tahunAjaran: String(
        body.tahunAjaran || parentProgram?.tahunAjaran || state.settings.academicYear
      )
        .trim()
        .slice(0, 20),
      semester:
        body.semester === 'Genap' || body.semester === 'Ganjil'
          ? body.semester
          : parentProgram?.semester || 'Ganjil',
      hari: body.hari ? String(body.hari).trim().slice(0, 30) : undefined,
      mataPelajaran: String(body.mataPelajaran || body.judulSesi || 'Pemantapan Materi')
        .trim()
        .slice(0, 180),
      judulSesi: String(body.judulSesi || body.mataPelajaran || 'Sesi Pemantapan Materi')
        .trim()
        .slice(0, 200),
      tanggal: String(body.tanggal).slice(0, 10),
      waktu: String(body.waktu || '14:30 - 16:30 WIB').trim().slice(0, 80),
      sasaranKelas: String(body.sasaranKelas || parentProgram?.sasaranKelas || 'Kelas XII')
        .trim()
        .slice(0, 120),
      fasilitatorMitra: String(
        body.fasilitatorMitra || parentProgram?.picMitra || 'Tutor Bimbel Ruangguru'
      )
        .trim()
        .slice(0, 160),
      lokasiAtauPlatform: String(
        body.lokasiAtauPlatform || parentProgram?.lokasi || 'Ruang Kelas & Aplikasi Ruangguru'
      )
        .trim()
        .slice(0, 160),
      materiUtama: String(body.materiUtama || '').trim().slice(0, 240),
      jumlahPeserta: Math.max(0, Number(body.jumlahPeserta) || parentProgram?.jumlahPeserta || 0),
      rataRataSkor: body.rataRataSkor ? String(body.rataRataSkor).trim().slice(0, 60) : 'Belum Terlaksana',
      status:
        body.status === 'Berlangsung' || body.status === 'Selesai' ? body.status : 'Terjadwal',
      createdAt: new Date().toISOString(),
    };
    state.pmSessions = [item, ...(state.pmSessions || [])];
    saveDb();
    broadcast('state:updated', state);
    res.status(201).json(item);
  });

  app.patch('/api/pm/sessions/:id', (req, res) => {
    const list = state.pmSessions || [];
    const idx = list.findIndex((s) => s.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ message: 'Jadwal PM tidak ditemukan.' });
    }
    const prev = list[idx];
    const body = req.body as Partial<PmSessionItem>;
    const updated: PmSessionItem = {
      ...prev,
      kode: body.kode !== undefined ? String(body.kode).trim().slice(0, 30) || prev.kode : prev.kode,
      programId: body.programId !== undefined ? String(body.programId) : prev.programId,
      tahunAjaran:
        body.tahunAjaran !== undefined
          ? String(body.tahunAjaran).trim().slice(0, 20) || prev.tahunAjaran
          : prev.tahunAjaran,
      semester:
        body.semester === 'Genap' || body.semester === 'Ganjil' ? body.semester : prev.semester,
      namaProgram:
        body.namaProgram !== undefined ? String(body.namaProgram).trim().slice(0, 200) : prev.namaProgram,
      mitraLuar:
        body.mitraLuar !== undefined ? String(body.mitraLuar).trim().slice(0, 180) : prev.mitraLuar,
      hari: body.hari !== undefined ? String(body.hari).trim().slice(0, 30) : prev.hari,
      mataPelajaran:
        body.mataPelajaran !== undefined
          ? String(body.mataPelajaran).trim().slice(0, 180)
          : prev.mataPelajaran,
      judulSesi:
        body.judulSesi !== undefined
          ? String(body.judulSesi).trim().slice(0, 200) || prev.judulSesi
          : prev.judulSesi,
      tanggal: body.tanggal !== undefined ? String(body.tanggal).slice(0, 10) : prev.tanggal,
      waktu: body.waktu !== undefined ? String(body.waktu).trim().slice(0, 80) : prev.waktu,
      sasaranKelas:
        body.sasaranKelas !== undefined
          ? String(body.sasaranKelas).trim().slice(0, 120)
          : prev.sasaranKelas,
      fasilitatorMitra:
        body.fasilitatorMitra !== undefined
          ? String(body.fasilitatorMitra).trim().slice(0, 160)
          : prev.fasilitatorMitra,
      lokasiAtauPlatform:
        body.lokasiAtauPlatform !== undefined
          ? String(body.lokasiAtauPlatform).trim().slice(0, 160)
          : prev.lokasiAtauPlatform,
      materiUtama:
        body.materiUtama !== undefined
          ? String(body.materiUtama).trim().slice(0, 240)
          : prev.materiUtama,
      jumlahPeserta:
        body.jumlahPeserta !== undefined
          ? Math.max(0, Number(body.jumlahPeserta) || 0)
          : prev.jumlahPeserta,
      rataRataSkor:
        body.rataRataSkor !== undefined
          ? String(body.rataRataSkor).trim().slice(0, 60)
          : prev.rataRataSkor,
      status: body.status || prev.status,
    };
    list[idx] = updated;
    state.pmSessions = list;
    saveDb();
    broadcast('state:updated', state);
    res.json(updated);
  });

  app.delete('/api/pm/sessions/:id', (req, res) => {
    state.pmSessions = (state.pmSessions || []).filter((s) => s.id !== req.params.id);
    saveDb();
    broadcast('state:updated', state);
    res.json({ ok: true });
  });

  // Official Dinas Documents Download Table CRUD
  const VALID_DINAS_DOC_CATEGORIES = new Set<DinasDocCategory>([
    'Kurikulum SMA',
    'Regulasi & Permen',
    'ANBK & Asesmen',
    'Buku & Panduan',
    'Dinas Pendidikan',
  ]);

  function normalizeDinasDocUrl(rawUrl: unknown): string | null {
    const val = String(rawUrl || '').trim();
    if (!val) return null;
    if (val.startsWith('/')) return val.slice(0, 500);
    if (/^https?:\/\//i.test(val)) return val.slice(0, 500);
    return null;
  }

  app.post('/api/dinas-documents', (req, res) => {
    const body = req.body as Partial<DinasDocumentItem>;
    const judul = String(body.judul || '').trim().slice(0, 220);
    const urlPdf = normalizeDinasDocUrl(body.urlPdf);
    if (!judul) {
      return res.status(400).json({ message: 'Judul dokumen PDF wajib diisi.' });
    }
    if (!urlPdf) {
      return res.status(400).json({ message: 'Tautan dokumen resmi harus diawali https:// atau /.' });
    }
    const current = state.dinasDocuments || [];
    const kategori: DinasDocCategory = VALID_DINAS_DOC_CATEGORIES.has(
      body.kategori as DinasDocCategory
    )
      ? (body.kategori as DinasDocCategory)
      : 'Kurikulum SMA';

    const created: DinasDocumentItem = {
      id: makeId('ddoc'),
      kode:
        String(body.kode || '').trim().slice(0, 40) ||
        `DOC-${String(current.length + 1).padStart(2, '0')}`,
      judul,
      kategori,
      penerbit: String(body.penerbit || 'Kemendikdasmen RI').trim().slice(0, 120),
      jenjang: String(body.jenjang || 'SMA / MA').trim().slice(0, 80),
      tahunAtauPembaruan: String(body.tahunAtauPembaruan || 'Terbaru').trim().slice(0, 60),
      tanggalUpdate:
        String(body.tanggalUpdate || '').slice(0, 10) ||
        new Date().toISOString().slice(0, 10),
      urlPdf,
      keterangan: body.keterangan ? String(body.keterangan).trim().slice(0, 320) : '',
      createdAt: new Date().toISOString(),
    };

    state.dinasDocuments = [created, ...current];
    saveDb();
    broadcast('state:updated', state);
    res.status(201).json(created);
  });

  app.patch('/api/dinas-documents/:id', (req, res) => {
    const list = state.dinasDocuments || [];
    const idx = list.findIndex((d) => d.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ message: 'Dokumen dinas tidak ditemukan.' });
    }
    const prev = list[idx];
    const body = req.body as Partial<DinasDocumentItem>;
    let nextUrl = prev.urlPdf;
    if (body.urlPdf !== undefined) {
      const normalized = normalizeDinasDocUrl(body.urlPdf);
      if (!normalized) {
        return res
          .status(400)
          .json({ message: 'Tautan dokumen resmi harus diawali https:// atau /.' });
      }
      nextUrl = normalized;
    }

    const updated: DinasDocumentItem = {
      ...prev,
      kode:
        body.kode !== undefined ? String(body.kode).trim().slice(0, 40) || prev.kode : prev.kode,
      judul:
        body.judul !== undefined ? String(body.judul).trim().slice(0, 220) || prev.judul : prev.judul,
      kategori:
        body.kategori && VALID_DINAS_DOC_CATEGORIES.has(body.kategori)
          ? body.kategori
          : prev.kategori,
      penerbit:
        body.penerbit !== undefined
          ? String(body.penerbit).trim().slice(0, 120) || prev.penerbit
          : prev.penerbit,
      jenjang:
        body.jenjang !== undefined
          ? String(body.jenjang).trim().slice(0, 80) || prev.jenjang
          : prev.jenjang,
      tahunAtauPembaruan:
        body.tahunAtauPembaruan !== undefined
          ? String(body.tahunAtauPembaruan).trim().slice(0, 60) || prev.tahunAtauPembaruan
          : prev.tahunAtauPembaruan,
      tanggalUpdate:
        body.tanggalUpdate !== undefined
          ? String(body.tanggalUpdate).slice(0, 10) || prev.tanggalUpdate
          : prev.tanggalUpdate,
      urlPdf: nextUrl,
      keterangan:
        body.keterangan !== undefined
          ? String(body.keterangan).trim().slice(0, 320)
          : prev.keterangan,
    };

    list[idx] = updated;
    state.dinasDocuments = list;
    saveDb();
    broadcast('state:updated', state);
    res.json(updated);
  });

  app.delete('/api/dinas-documents/:id', (req, res) => {
    state.dinasDocuments = (state.dinasDocuments || []).filter((d) => d.id !== req.params.id);
    saveDb();
    broadcast('state:updated', state);
    res.json({ ok: true });
  });

  // Data OPD (Observasi Potensi Diri) Calon Siswa Baru CRUD
  const VALID_OPD_ORIGINS = new Set<OpdOriginCategory>([
    'SMP Al-Jannah',
    'SMP Negeri Sekitar',
    'SMP Swasta / IT Sekitar',
  ]);
  const VALID_OPD_PATHS = new Set<OpdAdmissionPath>([
    'Internal Al-Jannah',
    'Reguler',
    'Prestasi',
    'Tahfiz',
  ]);
  const VALID_OPD_DECISIONS = new Set<OpdDecisionStatus>(['Masuk', 'Cancel', 'Menunggu']);

  app.post('/api/opd', (req, res) => {
    const body = req.body as Partial<OpdApplicantItem>;
    const namaCalonSiswa = String(body.namaCalonSiswa || '').trim().slice(0, 140);
    const asalSmp = String(body.asalSmp || '').trim().slice(0, 160);
    if (!namaCalonSiswa || !asalSmp) {
      return res
        .status(400)
        .json({ message: 'Nama calon siswa dan asal SMP wajib diisi.' });
    }
    const list = state.opdApplicants || [];
    const kategoriAsal: OpdOriginCategory = VALID_OPD_ORIGINS.has(
      body.kategoriAsal as OpdOriginCategory
    )
      ? (body.kategoriAsal as OpdOriginCategory)
      : /al[-\s]?jannah/i.test(asalSmp)
        ? 'SMP Al-Jannah'
        : /^smp\s*n\b|^smpn\b|^mtsn\b|negeri/i.test(asalSmp)
          ? 'SMP Negeri Sekitar'
          : 'SMP Swasta / IT Sekitar';
    const jalurPendaftaran: OpdAdmissionPath = VALID_OPD_PATHS.has(
      body.jalurPendaftaran as OpdAdmissionPath
    )
      ? (body.jalurPendaftaran as OpdAdmissionPath)
      : kategoriAsal === 'SMP Al-Jannah'
        ? 'Internal Al-Jannah'
        : 'Reguler';
    const statusKeputusan: OpdDecisionStatus = VALID_OPD_DECISIONS.has(
      body.statusKeputusan as OpdDecisionStatus
    )
      ? (body.statusKeputusan as OpdDecisionStatus)
      : 'Menunggu';

    const item: OpdApplicantItem = {
      id: makeId('opd'),
      kode:
        String(body.kode || '').trim().slice(0, 32) ||
        `OPD-26${String(list.length + 1).padStart(2, '0')}`,
      tahunAjaran:
        String(body.tahunAjaran || state.settings.academicYear).trim().slice(0, 20) ||
        state.settings.academicYear,
      namaCalonSiswa,
      jenisKelamin: body.jenisKelamin === 'Perempuan' ? 'Perempuan' : 'Laki-laki',
      asalSmp,
      kategoriAsal,
      jalurPendaftaran,
      tanggalOpd:
        String(body.tanggalOpd || '').slice(0, 10) ||
        new Date().toISOString().slice(0, 10),
      sesiGelombang: String(body.sesiGelombang || 'Gelombang 1').trim().slice(0, 40),
      hasilOpd: String(body.hasilOpd || 'Direkomendasikan').trim().slice(0, 180),
      minatJurusan: String(body.minatJurusan || 'IPA / Sains Terapan').trim().slice(0, 80),
      namaOrangTua: String(body.namaOrangTua || '-').trim().slice(0, 120),
      noWaOrangTua: String(body.noWaOrangTua || '-').trim().slice(0, 40),
      statusKeputusan,
      catatan: body.catatan ? String(body.catatan).trim().slice(0, 400) : '',
      createdAt: new Date().toISOString(),
    };
    state.opdApplicants = [item, ...list];
    saveDb();
    broadcast('state:updated', state);
    res.status(201).json(item);
  });

  app.patch('/api/opd/:id', (req, res) => {
    const list = state.opdApplicants || [];
    const idx = list.findIndex((item) => item.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ message: 'Data calon siswa OPD tidak ditemukan.' });
    }
    const prev = list[idx];
    const body = req.body as Partial<OpdApplicantItem>;
    const updated: OpdApplicantItem = {
      ...prev,
      kode:
        body.kode !== undefined
          ? String(body.kode).trim().slice(0, 32) || prev.kode
          : prev.kode,
      tahunAjaran:
        body.tahunAjaran !== undefined
          ? String(body.tahunAjaran).trim().slice(0, 20) || prev.tahunAjaran
          : prev.tahunAjaran,
      namaCalonSiswa:
        body.namaCalonSiswa !== undefined
          ? String(body.namaCalonSiswa).trim().slice(0, 140) || prev.namaCalonSiswa
          : prev.namaCalonSiswa,
      jenisKelamin:
        body.jenisKelamin === 'Perempuan' || body.jenisKelamin === 'Laki-laki'
          ? body.jenisKelamin
          : prev.jenisKelamin,
      asalSmp:
        body.asalSmp !== undefined
          ? String(body.asalSmp).trim().slice(0, 160) || prev.asalSmp
          : prev.asalSmp,
      kategoriAsal:
        body.kategoriAsal && VALID_OPD_ORIGINS.has(body.kategoriAsal)
          ? body.kategoriAsal
          : prev.kategoriAsal,
      jalurPendaftaran:
        body.jalurPendaftaran && VALID_OPD_PATHS.has(body.jalurPendaftaran)
          ? body.jalurPendaftaran
          : prev.jalurPendaftaran,
      tanggalOpd:
        body.tanggalOpd !== undefined
          ? String(body.tanggalOpd).slice(0, 10) || prev.tanggalOpd
          : prev.tanggalOpd,
      sesiGelombang:
        body.sesiGelombang !== undefined
          ? String(body.sesiGelombang).trim().slice(0, 40) || prev.sesiGelombang
          : prev.sesiGelombang,
      hasilOpd:
        body.hasilOpd !== undefined
          ? String(body.hasilOpd).trim().slice(0, 180) || prev.hasilOpd
          : prev.hasilOpd,
      minatJurusan:
        body.minatJurusan !== undefined
          ? String(body.minatJurusan).trim().slice(0, 80) || prev.minatJurusan
          : prev.minatJurusan,
      namaOrangTua:
        body.namaOrangTua !== undefined
          ? String(body.namaOrangTua).trim().slice(0, 120) || prev.namaOrangTua
          : prev.namaOrangTua,
      noWaOrangTua:
        body.noWaOrangTua !== undefined
          ? String(body.noWaOrangTua).trim().slice(0, 40) || prev.noWaOrangTua
          : prev.noWaOrangTua,
      statusKeputusan:
        body.statusKeputusan && VALID_OPD_DECISIONS.has(body.statusKeputusan)
          ? body.statusKeputusan
          : prev.statusKeputusan,
      catatan:
        body.catatan !== undefined
          ? String(body.catatan).trim().slice(0, 400)
          : prev.catatan,
    };
    list[idx] = updated;
    state.opdApplicants = list;
    saveDb();
    broadcast('state:updated', state);
    res.json(updated);
  });

  app.delete('/api/opd/:id', (req, res) => {
    state.opdApplicants = (state.opdApplicants || []).filter(
      (item) => item.id !== req.params.id
    );
    saveDb();
    broadcast('state:updated', state);
    res.json({ ok: true });
  });

  // Data Pindahan Siswa (Masuk / Keluar) CRUD with bidirectional Data Siswa sync
  const VALID_TRANSFER_TYPES = new Set<TransferDirection>(['Masuk', 'Keluar']);
  const VALID_TRANSFER_STATUSES = new Set<TransferStatus>([
    'Terverifikasi',
    'Proses Administrasi',
    'Dibatalkan',
  ]);

  function syncTransferToStudents(transfer: StudentTransferItem): string | undefined {
    const studentsList = [...(state.students || [])];
    const normName = transfer.namaSiswa.trim().toLowerCase();
    const normNis = transfer.nis.trim();
    const idx = studentsList.findIndex(
      (s) =>
        (transfer.studentId && s.id === transfer.studentId) ||
        s.pindahanId === transfer.id ||
        (normNis && s.nis.trim() === normNis) ||
        s.nama.trim().toLowerCase() === normName
    );

    // Siswa pindahan keluar cukup tercatat di Data Pindahan, tidak ditampilkan di Data Siswa
    if (transfer.jenis === 'Keluar') {
      if (idx >= 0) {
        const removedId = studentsList[idx].id;
        state.students = studentsList.filter((s) => s.id !== removedId);
      }
      return undefined;
    }

    const isCancelled = transfer.status === 'Dibatalkan';
    if (idx >= 0) {
      const prev = studentsList[idx];
      studentsList[idx] = {
        ...prev,
        nis: transfer.nis || prev.nis,
        nisn: transfer.nisn || prev.nisn,
        nama: transfer.namaSiswa,
        kelas: transfer.masukKeKelas || prev.kelas,
        jenisKelamin: transfer.jenisKelamin,
        tahunMasuk: transfer.tahunMasuk || prev.tahunMasuk,
        status: isCancelled ? prev.status : 'Aktif',
        keterangan: isCancelled ? 'Pindahan (Dibatalkan)' : 'Pindahan',
        isPindahan: !isCancelled,
        pindahanId: transfer.id,
        jenisPindahan: 'Masuk',
        asalAtauTujuanSekolah: transfer.asalSekolah,
      };
      state.students = studentsList;
      return studentsList[idx].id;
    }

    if (!isCancelled) {
      const createdStudent: StudentItem = {
        id: transfer.studentId || makeId('std'),
        nis: transfer.nis,
        ...(transfer.nisn ? { nisn: transfer.nisn } : {}),
        nama: transfer.namaSiswa,
        kelas: transfer.masukKeKelas || '10 X',
        jenisKelamin: transfer.jenisKelamin,
        tahunMasuk: transfer.tahunMasuk || String(new Date().getFullYear()),
        status: 'Aktif',
        keterangan: 'Pindahan',
        isPindahan: true,
        pindahanId: transfer.id,
        jenisPindahan: 'Masuk',
        asalAtauTujuanSekolah: transfer.asalSekolah,
        catatanWaliKelas:
          transfer.catatan ||
          `Siswa pindahan masuk dari ${transfer.asalSekolah}.`,
        createdAt: new Date().toISOString(),
      };
      state.students = [createdStudent, ...studentsList];
      return createdStudent.id;
    }
    return transfer.studentId;
  }

  app.post('/api/transfers', (req, res) => {
    const body = req.body as Partial<StudentTransferItem>;
    const namaSiswa = String(body.namaSiswa || '').trim().slice(0, 140);
    const masukKeKelas = String(body.masukKeKelas || '').trim().slice(0, 32);
    if (!namaSiswa || !masukKeKelas) {
      return res
        .status(400)
        .json({ message: 'Nama siswa dan kelas tujuan/asal wajib diisi.' });
    }
    const jenis: TransferDirection = VALID_TRANSFER_TYPES.has(
      body.jenis as TransferDirection
    )
      ? (body.jenis as TransferDirection)
      : 'Masuk';
    const status: TransferStatus = VALID_TRANSFER_STATUSES.has(
      body.status as TransferStatus
    )
      ? (body.status as TransferStatus)
      : 'Terverifikasi';
    const list = state.studentTransfers || [];
    const schoolNameShort = 'SMA IAS Al-Jannah';
    const asalSekolah =
      String(body.asalSekolah || '').trim().slice(0, 160) ||
      (jenis === 'Keluar' ? schoolNameShort : '-');
    const tujuanSekolah =
      String(body.tujuanSekolah || '').trim().slice(0, 160) ||
      (jenis === 'Masuk' ? schoolNameShort : '-');

    const item: StudentTransferItem = {
      id: makeId('pdh'),
      kode:
        String(body.kode || '').trim().slice(0, 32) ||
        `PDH-26${String(list.length + 1).padStart(2, '0')}`,
      tahunAjaran:
        String(body.tahunAjaran || state.settings.academicYear).trim().slice(0, 20) ||
        state.settings.academicYear,
      jenis,
      ...(body.studentId ? { studentId: String(body.studentId).trim().slice(0, 60) } : {}),
      nis:
        String(body.nis || '').trim().slice(0, 30) ||
        `2627${Math.floor(1000 + Math.random() * 8999)}`,
      ...(body.nisn ? { nisn: String(body.nisn).trim().slice(0, 24) } : {}),
      namaSiswa,
      jenisKelamin: body.jenisKelamin === 'Perempuan' ? 'Perempuan' : 'Laki-laki',
      asalSekolah,
      tujuanSekolah,
      masukKeKelas,
      tahunMasuk:
        String(body.tahunMasuk || new Date().getFullYear()).trim().slice(0, 10) ||
        String(new Date().getFullYear()),
      tanggalPindah:
        String(body.tanggalPindah || '').slice(0, 10) ||
        new Date().toISOString().slice(0, 10),
      nomorSuratMutasi: body.nomorSuratMutasi
        ? String(body.nomorSuratMutasi).trim().slice(0, 100)
        : '',
      alasanPindah:
        String(body.alasanPindah || 'Kepindahan domisili / penugasan orang tua')
          .trim()
          .slice(0, 200),
      status,
      catatan: body.catatan ? String(body.catatan).trim().slice(0, 400) : '',
      createdAt: new Date().toISOString(),
    };

    const syncedStudentId = syncTransferToStudents(item);
    if (syncedStudentId) item.studentId = syncedStudentId;

    state.studentTransfers = [item, ...list];
    saveDb();
    broadcast('state:updated', state);
    res.status(201).json(item);
  });

  app.patch('/api/transfers/:id', (req, res) => {
    const list = state.studentTransfers || [];
    const idx = list.findIndex((item) => item.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ message: 'Data pindahan siswa tidak ditemukan.' });
    }
    const prev = list[idx];
    const body = req.body as Partial<StudentTransferItem>;
    const updated: StudentTransferItem = {
      ...prev,
      kode:
        body.kode !== undefined
          ? String(body.kode).trim().slice(0, 32) || prev.kode
          : prev.kode,
      tahunAjaran:
        body.tahunAjaran !== undefined
          ? String(body.tahunAjaran).trim().slice(0, 20) || prev.tahunAjaran
          : prev.tahunAjaran,
      jenis:
        body.jenis && VALID_TRANSFER_TYPES.has(body.jenis)
          ? body.jenis
          : prev.jenis,
      studentId:
        body.studentId !== undefined
          ? String(body.studentId).trim().slice(0, 60) || prev.studentId
          : prev.studentId,
      nis:
        body.nis !== undefined
          ? String(body.nis).trim().slice(0, 30) || prev.nis
          : prev.nis,
      nisn:
        body.nisn !== undefined
          ? String(body.nisn).trim().slice(0, 24)
          : prev.nisn,
      namaSiswa:
        body.namaSiswa !== undefined
          ? String(body.namaSiswa).trim().slice(0, 140) || prev.namaSiswa
          : prev.namaSiswa,
      jenisKelamin:
        body.jenisKelamin === 'Perempuan' || body.jenisKelamin === 'Laki-laki'
          ? body.jenisKelamin
          : prev.jenisKelamin,
      asalSekolah:
        body.asalSekolah !== undefined
          ? String(body.asalSekolah).trim().slice(0, 160) || prev.asalSekolah
          : prev.asalSekolah,
      tujuanSekolah:
        body.tujuanSekolah !== undefined
          ? String(body.tujuanSekolah).trim().slice(0, 160) || prev.tujuanSekolah
          : prev.tujuanSekolah,
      masukKeKelas:
        body.masukKeKelas !== undefined
          ? String(body.masukKeKelas).trim().slice(0, 32) || prev.masukKeKelas
          : prev.masukKeKelas,
      tahunMasuk:
        body.tahunMasuk !== undefined
          ? String(body.tahunMasuk).trim().slice(0, 10) || prev.tahunMasuk
          : prev.tahunMasuk,
      tanggalPindah:
        body.tanggalPindah !== undefined
          ? String(body.tanggalPindah).slice(0, 10) || prev.tanggalPindah
          : prev.tanggalPindah,
      nomorSuratMutasi:
        body.nomorSuratMutasi !== undefined
          ? String(body.nomorSuratMutasi).trim().slice(0, 100)
          : prev.nomorSuratMutasi,
      alasanPindah:
        body.alasanPindah !== undefined
          ? String(body.alasanPindah).trim().slice(0, 200) || prev.alasanPindah
          : prev.alasanPindah,
      status:
        body.status && VALID_TRANSFER_STATUSES.has(body.status)
          ? body.status
          : prev.status,
      catatan:
        body.catatan !== undefined
          ? String(body.catatan).trim().slice(0, 400)
          : prev.catatan,
    };

    const syncedStudentId = syncTransferToStudents(updated);
    if (syncedStudentId) updated.studentId = syncedStudentId;

    list[idx] = updated;
    state.studentTransfers = list;
    saveDb();
    broadcast('state:updated', state);
    res.json(updated);
  });

  app.delete('/api/transfers/:id', (req, res) => {
    const targetId = req.params.id;
    state.studentTransfers = (state.studentTransfers || []).filter(
      (item) => item.id !== targetId
    );
    state.students = (state.students || []).map((st) => {
      if (st.pindahanId !== targetId) return st;
      return {
        ...st,
        isPindahan: false,
        pindahanId: undefined,
        jenisPindahan: undefined,
        keterangan: undefined,
        asalAtauTujuanSekolah: undefined,
      };
    });
    saveDb();
    broadcast('state:updated', state);
    res.json({ ok: true });
  });

  // Data Presentasi Kampus Kelas 11 CRUD
  const VALID_CAMPUS_CATEGORIES = new Set<CampusType>([
    'PTN',
    'PTS',
    'Kedinasan',
    'PTKIN / UIN',
    'Luar Negeri',
  ]);
  const VALID_PRESENTATION_STATUSES = new Set<CampusPresentationStatus>([
    'Terjadwal',
    'Materi Siap',
    'Sudah Presentasi',
    'Perlu Revisi',
  ]);

  function sanitizeExternalDriveUrl(raw?: string): string {
    const trimmed = String(raw || '').trim().slice(0, 500);
    if (!trimmed) return '';
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    if (/^(drive\.google\.com|docs\.google\.com)/i.test(trimmed)) {
      return `https://${trimmed}`;
    }
    return '';
  }

  app.post('/api/campus-presentations', (req, res) => {
    const body = req.body as Partial<CampusPresentationItem>;
    const namaSiswa = String(body.namaSiswa || '').trim().slice(0, 140);
    const kelas = String(body.kelas || '').trim().slice(0, 32);
    const kampusTujuan = String(body.kampusTujuan || '').trim().slice(0, 160);
    if (!namaSiswa || !kelas || !kampusTujuan) {
      return res
        .status(400)
        .json({ message: 'Nama siswa, kelas, dan kampus tujuan wajib diisi.' });
    }

    const list = state.campusPresentations || [];
    const kategoriKampus: CampusType = VALID_CAMPUS_CATEGORIES.has(
      body.kategoriKampus as CampusType
    )
      ? (body.kategoriKampus as CampusType)
      : 'PTN';
    const statusPresentasi: CampusPresentationStatus = VALID_PRESENTATION_STATUSES.has(
      body.statusPresentasi as CampusPresentationStatus
    )
      ? (body.statusPresentasi as CampusPresentationStatus)
      : 'Terjadwal';

    const item: CampusPresentationItem = {
      id: makeId('prk'),
      kode:
        String(body.kode || '').trim().slice(0, 32) ||
        `PRK-26${String(list.length + 1).padStart(2, '0')}`,
      tahunAjaran:
        String(body.tahunAjaran || state.settings.academicYear).trim().slice(0, 20) ||
        state.settings.academicYear,
      ...(body.studentId ? { studentId: String(body.studentId).trim().slice(0, 60) } : {}),
      namaSiswa,
      kelas,
      jenisKelamin: body.jenisKelamin === 'Perempuan' ? 'Perempuan' : 'Laki-laki',
      ...(body.kampusId ? { kampusId: String(body.kampusId).trim().slice(0, 60) } : {}),
      kampusTujuan,
      ...(body.singkatanKampus
        ? { singkatanKampus: String(body.singkatanKampus).trim().slice(0, 40) }
        : {}),
      kategoriKampus,
      programStudiTujuan:
        String(body.programStudiTujuan || '').trim().slice(0, 160) || '-',
      jalurTarget: String(body.jalurTarget || 'SNBP / SNBT').trim().slice(0, 100),
      tanggalPresentasi:
        String(body.tanggalPresentasi || '').slice(0, 10) ||
        new Date().toISOString().slice(0, 10),
      waktuPresentasi:
        String(body.waktuPresentasi || '08:00 - 08:25 WIB').trim().slice(0, 60),
      ruangAtauTempat:
        String(body.ruangAtauTempat || 'Ruang Multimedia Lt. 2').trim().slice(0, 120),
      guruPembimbing:
        String(body.guruPembimbing || 'Ibu Dewi Sartika, M.Pd.').trim().slice(0, 140),
      ...(body.judulMateri
        ? { judulMateri: String(body.judulMateri).trim().slice(0, 200) }
        : {}),
      linkGoogleDrive: sanitizeExternalDriveUrl(body.linkGoogleDrive),
      statusPresentasi,
      catatanPembimbing: body.catatanPembimbing
        ? String(body.catatanPembimbing).trim().slice(0, 500)
        : '',
      createdAt: new Date().toISOString(),
    };

    state.campusPresentations = [item, ...list];
    saveDb();
    broadcast('state:updated', state);
    res.status(201).json(item);
  });

  app.patch('/api/campus-presentations/:id', (req, res) => {
    const list = state.campusPresentations || [];
    const idx = list.findIndex((item) => item.id === req.params.id);
    if (idx === -1) {
      return res
        .status(404)
        .json({ message: 'Data presentasi kampus tidak ditemukan.' });
    }
    const prev = list[idx];
    const body = req.body as Partial<CampusPresentationItem>;
    const updated: CampusPresentationItem = {
      ...prev,
      kode:
        body.kode !== undefined
          ? String(body.kode).trim().slice(0, 32) || prev.kode
          : prev.kode,
      tahunAjaran:
        body.tahunAjaran !== undefined
          ? String(body.tahunAjaran).trim().slice(0, 20) || prev.tahunAjaran
          : prev.tahunAjaran,
      studentId:
        body.studentId !== undefined
          ? String(body.studentId).trim().slice(0, 60) || undefined
          : prev.studentId,
      namaSiswa:
        body.namaSiswa !== undefined
          ? String(body.namaSiswa).trim().slice(0, 140) || prev.namaSiswa
          : prev.namaSiswa,
      kelas:
        body.kelas !== undefined
          ? String(body.kelas).trim().slice(0, 32) || prev.kelas
          : prev.kelas,
      jenisKelamin:
        body.jenisKelamin === 'Perempuan' || body.jenisKelamin === 'Laki-laki'
          ? body.jenisKelamin
          : prev.jenisKelamin,
      kampusId:
        body.kampusId !== undefined
          ? String(body.kampusId).trim().slice(0, 60) || undefined
          : prev.kampusId,
      kampusTujuan:
        body.kampusTujuan !== undefined
          ? String(body.kampusTujuan).trim().slice(0, 160) || prev.kampusTujuan
          : prev.kampusTujuan,
      singkatanKampus:
        body.singkatanKampus !== undefined
          ? String(body.singkatanKampus).trim().slice(0, 40)
          : prev.singkatanKampus,
      kategoriKampus:
        body.kategoriKampus && VALID_CAMPUS_CATEGORIES.has(body.kategoriKampus)
          ? body.kategoriKampus
          : prev.kategoriKampus,
      programStudiTujuan:
        body.programStudiTujuan !== undefined
          ? String(body.programStudiTujuan).trim().slice(0, 160) || '-'
          : prev.programStudiTujuan,
      jalurTarget:
        body.jalurTarget !== undefined
          ? String(body.jalurTarget).trim().slice(0, 100) || prev.jalurTarget
          : prev.jalurTarget,
      tanggalPresentasi:
        body.tanggalPresentasi !== undefined
          ? String(body.tanggalPresentasi).slice(0, 10) || prev.tanggalPresentasi
          : prev.tanggalPresentasi,
      waktuPresentasi:
        body.waktuPresentasi !== undefined
          ? String(body.waktuPresentasi).trim().slice(0, 60) || prev.waktuPresentasi
          : prev.waktuPresentasi,
      ruangAtauTempat:
        body.ruangAtauTempat !== undefined
          ? String(body.ruangAtauTempat).trim().slice(0, 120) || prev.ruangAtauTempat
          : prev.ruangAtauTempat,
      guruPembimbing:
        body.guruPembimbing !== undefined
          ? String(body.guruPembimbing).trim().slice(0, 140) || prev.guruPembimbing
          : prev.guruPembimbing,
      judulMateri:
        body.judulMateri !== undefined
          ? String(body.judulMateri).trim().slice(0, 200)
          : prev.judulMateri,
      linkGoogleDrive:
        body.linkGoogleDrive !== undefined
          ? sanitizeExternalDriveUrl(body.linkGoogleDrive)
          : prev.linkGoogleDrive,
      statusPresentasi:
        body.statusPresentasi &&
        VALID_PRESENTATION_STATUSES.has(body.statusPresentasi)
          ? body.statusPresentasi
          : prev.statusPresentasi,
      catatanPembimbing:
        body.catatanPembimbing !== undefined
          ? String(body.catatanPembimbing).trim().slice(0, 500)
          : prev.catatanPembimbing,
    };

    list[idx] = updated;
    state.campusPresentations = list;
    saveDb();
    broadcast('state:updated', state);
    res.json(updated);
  });

  app.delete('/api/campus-presentations/:id', (req, res) => {
    state.campusPresentations = (state.campusPresentations || []).filter(
      (item) => item.id !== req.params.id
    );
    saveDb();
    broadcast('state:updated', state);
    res.json({ ok: true });
  });

  // Data Program Kegiatan CRUD (visible to Guru & Admin; edits restricted to Admin or Admin-authorized Guru accounts)
  const VALID_PROGRAM_CADENCES = new Set<ProgramCadence>([
    'Program Harian',
    'Program Pekanan',
    'Program Bulanan',
    'Program Semester',
    'Program Tahunan',
  ]);
  const VALID_PROGRAM_DIVISIONS = new Set<ProgramDivision>(['Islam', 'Alam', 'Sains']);
  const VALID_PROGRAM_STATUSES = new Set<ProgramActivityStatus>([
    'Aktif',
    'Terjadwal',
    'Evaluasi',
    'Selesai',
  ]);

  function canModifyProgramKegiatan(req: express.Request): boolean {
    const session = verifyPortalTokenFromRequest(req);
    if (!session) return false;
    if (session.role === 'admin') return true;
    if (session.role === 'guru' && session.teacherId) {
      const allowed = state.settings.programEditorTeacherIds || [];
      return allowed.includes(session.teacherId);
    }
    return false;
  }

  app.post('/api/program-kegiatan', (req, res) => {
    if (!canModifyProgramKegiatan(req)) {
      return res.status(403).json({
        ok: false,
        message:
          'Akses edit ditolak: hanya Admin Sekolah atau akun Guru yang diberi izin oleh Admin yang dapat menambah Data Program Kegiatan.',
      });
    }
    const body = req.body as Partial<ProgramKegiatanItem>;
    const namaProgram = String(body.namaProgram || '').trim().slice(0, 180);
    const penjelasanSingkat = String(body.penjelasanSingkat || '').trim().slice(0, 1000);
    if (!namaProgram) {
      return res.status(400).json({ message: 'Nama program kegiatan wajib diisi.' });
    }
    const list = state.programActivities || [];
    const siklusProgram: ProgramCadence = VALID_PROGRAM_CADENCES.has(
      body.siklusProgram as ProgramCadence
    )
      ? (body.siklusProgram as ProgramCadence)
      : 'Program Harian';
    const divisi: ProgramDivision = VALID_PROGRAM_DIVISIONS.has(body.divisi as ProgramDivision)
      ? (body.divisi as ProgramDivision)
      : 'Islam';
    const status: ProgramActivityStatus = VALID_PROGRAM_STATUSES.has(
      body.status as ProgramActivityStatus
    )
      ? (body.status as ProgramActivityStatus)
      : 'Aktif';

    const prefixMap: Record<ProgramCadence, string> = {
      'Program Harian': 'HR',
      'Program Pekanan': 'PK',
      'Program Bulanan': 'BL',
      'Program Semester': 'SM',
      'Program Tahunan': 'TH',
    };
    const defaultCode = `PRG-${prefixMap[siklusProgram]}-${String(list.length + 1).padStart(2, '0')}`;

    const item: ProgramKegiatanItem = {
      id: makeId('prg'),
      kode: String(body.kode || '').trim().slice(0, 32) || defaultCode,
      tahunAjaran:
        String(body.tahunAjaran || state.settings.academicYear).trim().slice(0, 20) ||
        state.settings.academicYear,
      semester: body.semester === 'Genap' ? 'Genap' : 'Ganjil',
      siklusProgram,
      divisi,
      namaProgram,
      waktuPelaksanaan:
        String(body.waktuPelaksanaan || 'Terjadwal').trim().slice(0, 120) || 'Terjadwal',
      penanggungJawab:
        String(body.penanggungJawab || 'Koordinator Divisi').trim().slice(0, 140) ||
        'Koordinator Divisi',
      sasaranPeserta:
        String(body.sasaranPeserta || 'Seluruh Siswa').trim().slice(0, 140) || 'Seluruh Siswa',
      penjelasanSingkat:
        penjelasanSingkat || `Pelaksanaan ${siklusProgram} Divisi ${divisi}: ${namaProgram}.`,
      ...(body.targetMenuId
        ? {
            targetMenuId: String(body.targetMenuId).trim().slice(0, 40) as PageId,
            targetMenuLabel: String(body.targetMenuLabel || '').trim().slice(0, 80) || undefined,
          }
        : {}),
      ...(body.linkDokumen
        ? {
            linkDokumen: sanitizeSafeWebUrl(body.linkDokumen),
            labelDokumen: String(body.labelDokumen || '').trim().slice(0, 140) || undefined,
          }
        : {}),
      status,
      createdAt: new Date().toISOString(),
    };

    state.programActivities = [item, ...list];
    saveDb();
    broadcast('state:updated', state);
    res.status(201).json(item);
  });

  app.patch('/api/program-kegiatan/:id', (req, res) => {
    if (!canModifyProgramKegiatan(req)) {
      return res.status(403).json({
        ok: false,
        message:
          'Akses edit ditolak: hanya Admin Sekolah atau akun Guru yang diberi izin oleh Admin yang dapat mengubah Data Program Kegiatan.',
      });
    }
    const list = state.programActivities || [];
    const idx = list.findIndex((item) => item.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ message: 'Data program kegiatan tidak ditemukan.' });
    }
    const prev = list[idx];
    const body = req.body as Partial<ProgramKegiatanItem>;
    const updated: ProgramKegiatanItem = {
      ...prev,
      kode:
        body.kode !== undefined
          ? String(body.kode).trim().slice(0, 32) || prev.kode
          : prev.kode,
      tahunAjaran:
        body.tahunAjaran !== undefined
          ? String(body.tahunAjaran).trim().slice(0, 20) || prev.tahunAjaran
          : prev.tahunAjaran,
      semester:
        body.semester === 'Ganjil' || body.semester === 'Genap'
          ? body.semester
          : prev.semester,
      siklusProgram:
        body.siklusProgram && VALID_PROGRAM_CADENCES.has(body.siklusProgram)
          ? body.siklusProgram
          : prev.siklusProgram,
      divisi:
        body.divisi && VALID_PROGRAM_DIVISIONS.has(body.divisi)
          ? body.divisi
          : prev.divisi,
      namaProgram:
        body.namaProgram !== undefined
          ? String(body.namaProgram).trim().slice(0, 180) || prev.namaProgram
          : prev.namaProgram,
      waktuPelaksanaan:
        body.waktuPelaksanaan !== undefined
          ? String(body.waktuPelaksanaan).trim().slice(0, 120) || prev.waktuPelaksanaan
          : prev.waktuPelaksanaan,
      penanggungJawab:
        body.penanggungJawab !== undefined
          ? String(body.penanggungJawab).trim().slice(0, 140) || prev.penanggungJawab
          : prev.penanggungJawab,
      sasaranPeserta:
        body.sasaranPeserta !== undefined
          ? String(body.sasaranPeserta).trim().slice(0, 140) || prev.sasaranPeserta
          : prev.sasaranPeserta,
      penjelasanSingkat:
        body.penjelasanSingkat !== undefined
          ? String(body.penjelasanSingkat).trim().slice(0, 1000) || prev.penjelasanSingkat
          : prev.penjelasanSingkat,
      targetMenuId:
        body.targetMenuId !== undefined
          ? (String(body.targetMenuId || '').trim().slice(0, 40) as PageId) || undefined
          : prev.targetMenuId,
      targetMenuLabel:
        body.targetMenuLabel !== undefined
          ? String(body.targetMenuLabel || '').trim().slice(0, 80) || undefined
          : prev.targetMenuLabel,
      linkDokumen:
        body.linkDokumen !== undefined
          ? sanitizeSafeWebUrl(body.linkDokumen) || undefined
          : prev.linkDokumen,
      labelDokumen:
        body.labelDokumen !== undefined
          ? String(body.labelDokumen || '').trim().slice(0, 140) || undefined
          : prev.labelDokumen,
      status:
        body.status && VALID_PROGRAM_STATUSES.has(body.status)
          ? body.status
          : prev.status,
    };

    list[idx] = updated;
    state.programActivities = list;
    saveDb();
    broadcast('state:updated', state);
    res.json(updated);
  });

  app.delete('/api/program-kegiatan/:id', (req, res) => {
    if (!canModifyProgramKegiatan(req)) {
      return res.status(403).json({
        ok: false,
        message:
          'Akses hapus ditolak: hanya Admin Sekolah atau akun Guru yang diberi izin oleh Admin yang dapat menghapus Data Program Kegiatan.',
      });
    }
    state.programActivities = (state.programActivities || []).filter(
      (item) => item.id !== req.params.id
    );
    saveDb();
    broadcast('state:updated', state);
    res.json({ ok: true });
  });

  // Data Piket Guru & Jobdesk Piket CRUD (Guru & Admin)
  const VALID_PIKET_DAYS = new Set<PiketDay>(['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat']);
  const VALID_PIKET_STATUSES = new Set<PiketDutyStatus>(['Aktif', 'Pengganti', 'Cuti']);
  const PIKET_DAY_CODE: Record<PiketDay, string> = {
    Senin: 'SEN',
    Selasa: 'SEL',
    Rabu: 'RAB',
    Kamis: 'KAM',
    Jumat: 'JUM',
  };

  app.post('/api/teacher-piket/duties', (req, res) => {
    const body = req.body as Partial<TeacherPiketDutyItem>;
    const namaGuru = String(body.namaGuru || '').trim().slice(0, 140);
    if (!namaGuru) {
      return res.status(400).json({ message: 'Nama guru piket wajib dipilih atau diisi.' });
    }
    const hari: PiketDay = VALID_PIKET_DAYS.has(body.hari as PiketDay)
      ? (body.hari as PiketDay)
      : 'Senin';
    const status: PiketDutyStatus = VALID_PIKET_STATUSES.has(body.status as PiketDutyStatus)
      ? (body.status as PiketDutyStatus)
      : 'Aktif';
    const tahunAjaran =
      String(body.tahunAjaran || state.settings.academicYear).trim().slice(0, 20) ||
      state.settings.academicYear;
    const semester = body.semester === 'Genap' ? 'Genap' : 'Ganjil';
    const teacherId = String(body.teacherId || '').trim() || undefined;
    const normalizedName = namaGuru.toLowerCase();

    const periodList = (state.teacherPiketDuties || []).filter(
      (d) => d.tahunAjaran === tahunAjaran && d.semester === semester
    );

    const sameDayDuplicate = periodList.some(
      (d) =>
        d.hari === hari &&
        ((teacherId && d.teacherId === teacherId) ||
          d.namaGuru.trim().toLowerCase() === normalizedName)
    );
    if (sameDayDuplicate) {
      return res.status(409).json({
        message: `${namaGuru} sudah terjadwal piket pada hari ${hari} periode ini.`,
      });
    }

    if (status !== 'Cuti') {
      const dayActiveCount = periodList.filter(
        (d) => d.hari === hari && d.status !== 'Cuti'
      ).length;
      if (dayActiveCount >= 6) {
        return res.status(400).json({
          message: `Kuota piket hari ${hari} sudah penuh (maksimal 6 guru per hari).`,
        });
      }
    }

    if (status === 'Aktif') {
      const teacherWeeklyCount = periodList.filter(
        (d) =>
          d.status === 'Aktif' &&
          ((teacherId && d.teacherId === teacherId) ||
            d.namaGuru.trim().toLowerCase() === normalizedName)
      ).length;
      if (teacherWeeklyCount >= 2) {
        return res.status(400).json({
          message: `${namaGuru} sudah memiliki 2 hari tugas piket dalam sepekan. Pilih status "Pengganti" bila untuk tugas pengganti sementara.`,
        });
      }
    }

    const dayCountAll = periodList.filter((d) => d.hari === hari).length;
    const defaultCode = `PKT-${PIKET_DAY_CODE[hari]}-${String(dayCountAll + 1).padStart(2, '0')}`;
    const matchedTeacher = (state.teachers || []).find(
      (t) =>
        (teacherId && t.id === teacherId) ||
        t.nama.trim().toLowerCase() === normalizedName
    );

    const item: TeacherPiketDutyItem = {
      id: makeId('pkt'),
      kode: String(body.kode || '').trim().slice(0, 32) || defaultCode,
      tahunAjaran,
      semester,
      hari,
      ...(matchedTeacher?.id || teacherId ? { teacherId: matchedTeacher?.id || teacherId } : {}),
      namaGuru: matchedTeacher?.nama || namaGuru,
      jabatanAtauMapel:
        String(body.jabatanAtauMapel || '').trim().slice(0, 140) ||
        matchedTeacher?.bidang ||
        matchedTeacher?.jabatan ||
        'Guru Mata Pelajaran',
      peranPiket:
        String(body.peranPiket || '').trim().slice(0, 120) || 'Anggota Piket Harian',
      shiftWaktu:
        String(body.shiftWaktu || '').trim().slice(0, 80) || '06:30 – 15:30 WIB',
      lokasiPos:
        String(body.lokasiPos || '').trim().slice(0, 120) || 'Meja Piket Utama & Selasar',
      fokusJobdesk:
        String(body.fokusJobdesk || '').trim().slice(0, 300) ||
        'JOB-01 s.d. JOB-06 · Pendampingan KBM & kedisiplinan harian',
      status,
      catatan: String(body.catatan || '').trim().slice(0, 400) || undefined,
      createdAt: new Date().toISOString(),
    };

    state.teacherPiketDuties = [item, ...(state.teacherPiketDuties || [])];
    saveDb();
    broadcast('state:updated', state);
    res.status(201).json(item);
  });

  app.patch('/api/teacher-piket/duties/:id', (req, res) => {
    const list = state.teacherPiketDuties || [];
    const idx = list.findIndex((item) => item.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ message: 'Data jadwal piket guru tidak ditemukan.' });
    }
    const prev = list[idx];
    const body = req.body as Partial<TeacherPiketDutyItem>;
    const nextHari: PiketDay =
      body.hari && VALID_PIKET_DAYS.has(body.hari) ? body.hari : prev.hari;
    const nextStatus: PiketDutyStatus =
      body.status && VALID_PIKET_STATUSES.has(body.status) ? body.status : prev.status;
    const nextNama =
      body.namaGuru !== undefined
        ? String(body.namaGuru).trim().slice(0, 140) || prev.namaGuru
        : prev.namaGuru;
    const nextTeacherId =
      body.teacherId !== undefined ? String(body.teacherId || '').trim() || undefined : prev.teacherId;
    const normalizedName = nextNama.toLowerCase();
    const tahunAjaran = prev.tahunAjaran;
    const semester = prev.semester;

    const othersInPeriod = list.filter(
      (d) => d.id !== prev.id && d.tahunAjaran === tahunAjaran && d.semester === semester
    );

    const sameDayDuplicate = othersInPeriod.some(
      (d) =>
        d.hari === nextHari &&
        ((nextTeacherId && d.teacherId === nextTeacherId) ||
          d.namaGuru.trim().toLowerCase() === normalizedName)
    );
    if (sameDayDuplicate) {
      return res.status(409).json({
        message: `${nextNama} sudah terjadwal piket pada hari ${nextHari}.`,
      });
    }

    if (nextStatus !== 'Cuti') {
      const dayActiveCount = othersInPeriod.filter(
        (d) => d.hari === nextHari && d.status !== 'Cuti'
      ).length;
      if (dayActiveCount >= 6) {
        return res.status(400).json({
          message: `Kuota piket hari ${nextHari} sudah penuh (maksimal 6 guru per hari).`,
        });
      }
    }

    if (nextStatus === 'Aktif') {
      const teacherWeeklyCount = othersInPeriod.filter(
        (d) =>
          d.status === 'Aktif' &&
          ((nextTeacherId && d.teacherId === nextTeacherId) ||
            d.namaGuru.trim().toLowerCase() === normalizedName)
      ).length;
      if (teacherWeeklyCount >= 2) {
        return res.status(400).json({
          message: `${nextNama} sudah memiliki 2 hari tugas piket aktif dalam sepekan.`,
        });
      }
    }

    const updated: TeacherPiketDutyItem = {
      ...prev,
      kode:
        body.kode !== undefined
          ? String(body.kode).trim().slice(0, 32) || prev.kode
          : prev.kode,
      hari: nextHari,
      teacherId: nextTeacherId,
      namaGuru: nextNama,
      jabatanAtauMapel:
        body.jabatanAtauMapel !== undefined
          ? String(body.jabatanAtauMapel).trim().slice(0, 140) || prev.jabatanAtauMapel
          : prev.jabatanAtauMapel,
      peranPiket:
        body.peranPiket !== undefined
          ? String(body.peranPiket).trim().slice(0, 120) || prev.peranPiket
          : prev.peranPiket,
      shiftWaktu:
        body.shiftWaktu !== undefined
          ? String(body.shiftWaktu).trim().slice(0, 80) || prev.shiftWaktu
          : prev.shiftWaktu,
      lokasiPos:
        body.lokasiPos !== undefined
          ? String(body.lokasiPos).trim().slice(0, 120) || prev.lokasiPos
          : prev.lokasiPos,
      fokusJobdesk:
        body.fokusJobdesk !== undefined
          ? String(body.fokusJobdesk).trim().slice(0, 300) || prev.fokusJobdesk
          : prev.fokusJobdesk,
      status: nextStatus,
      catatan:
        body.catatan !== undefined ? String(body.catatan || '').trim().slice(0, 400) || undefined : prev.catatan,
    };

    list[idx] = updated;
    state.teacherPiketDuties = list;
    saveDb();
    broadcast('state:updated', state);
    res.json(updated);
  });

  app.delete('/api/teacher-piket/duties/:id', (req, res) => {
    state.teacherPiketDuties = (state.teacherPiketDuties || []).filter(
      (item) => item.id !== req.params.id
    );
    saveDb();
    broadcast('state:updated', state);
    res.json({ ok: true });
  });

  app.post('/api/teacher-piket/jobdesks', (req, res) => {
    const body = req.body as Partial<TeacherPiketJobdeskItem>;
    const namaTugas = String(body.namaTugas || '').trim().slice(0, 160);
    const uraianJobdesk = String(body.uraianJobdesk || '').trim().slice(0, 800);
    if (!namaTugas || !uraianJobdesk) {
      return res.status(400).json({ message: 'Nama tugas dan uraian jobdesk piket wajib diisi.' });
    }
    const list = state.teacherPiketJobdesks || [];
    const nextUrutan = list.reduce((acc, j) => Math.max(acc, j.urutan), 0) + 1;
    const item: TeacherPiketJobdeskItem = {
      id: makeId('pjd'),
      urutan: Number(body.urutan) > 0 ? Number(body.urutan) : nextUrutan,
      kode:
        String(body.kode || '').trim().slice(0, 20) ||
        `JOB-${String(nextUrutan).padStart(2, '0')}`,
      waktuTugas: String(body.waktuTugas || '').trim().slice(0, 80) || '06:30 – 15:30 WIB',
      namaTugas,
      areaTugas: String(body.areaTugas || '').trim().slice(0, 120) || 'Lingkungan Sekolah',
      uraianJobdesk,
      isWajib: body.isWajib ?? true,
    };
    state.teacherPiketJobdesks = [...list, item].sort((a, b) => a.urutan - b.urutan);
    saveDb();
    broadcast('state:updated', state);
    res.status(201).json(item);
  });

  app.patch('/api/teacher-piket/jobdesks/:id', (req, res) => {
    const list = state.teacherPiketJobdesks || [];
    const idx = list.findIndex((item) => item.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ message: 'Item jobdesk piket tidak ditemukan.' });
    }
    const prev = list[idx];
    const body = req.body as Partial<TeacherPiketJobdeskItem>;
    const updated: TeacherPiketJobdeskItem = {
      ...prev,
      urutan: Number(body.urutan) > 0 ? Number(body.urutan) : prev.urutan,
      kode:
        body.kode !== undefined ? String(body.kode).trim().slice(0, 20) || prev.kode : prev.kode,
      waktuTugas:
        body.waktuTugas !== undefined
          ? String(body.waktuTugas).trim().slice(0, 80) || prev.waktuTugas
          : prev.waktuTugas,
      namaTugas:
        body.namaTugas !== undefined
          ? String(body.namaTugas).trim().slice(0, 160) || prev.namaTugas
          : prev.namaTugas,
      areaTugas:
        body.areaTugas !== undefined
          ? String(body.areaTugas).trim().slice(0, 120) || prev.areaTugas
          : prev.areaTugas,
      uraianJobdesk:
        body.uraianJobdesk !== undefined
          ? String(body.uraianJobdesk).trim().slice(0, 800) || prev.uraianJobdesk
          : prev.uraianJobdesk,
      isWajib: body.isWajib !== undefined ? Boolean(body.isWajib) : prev.isWajib,
    };
    list[idx] = updated;
    state.teacherPiketJobdesks = list.sort((a, b) => a.urutan - b.urutan);
    saveDb();
    broadcast('state:updated', state);
    res.json(updated);
  });

  app.delete('/api/teacher-piket/jobdesks/:id', (req, res) => {
    state.teacherPiketJobdesks = (state.teacherPiketJobdesks || []).filter(
      (item) => item.id !== req.params.id
    );
    saveDb();
    broadcast('state:updated', state);
    res.json({ ok: true });
  });

  // Data Formulir Pengajuan Siswa
  const VALID_STUDENT_FORM_TYPES = new Set<StudentFormType>([
    'Form Izin Pulang Cepat',
    'Form Meninggalkan Sekolah',
    'Form Lomba',
    'Form BK',
    'Form Lainnya',
  ]);
  const VALID_STUDENT_FORM_STATUSES = new Set<StudentFormStatus>([
    'Menunggu',
    'Diproses',
    'Disetujui',
    'Ditolak',
    'Selesai',
  ]);
  const STUDENT_FORM_CODE_PREFIX: Record<StudentFormType, string> = {
    'Form Izin Pulang Cepat': 'IPC',
    'Form Meninggalkan Sekolah': 'MS',
    'Form Lomba': 'LMB',
    'Form BK': 'BK',
    'Form Lainnya': 'LN',
  };

  function validateSafeAttachmentUrl(rawUrl?: string): { ok: true; url?: string } | { ok: false; message: string } {
    const trimmed = String(rawUrl || '').trim();
    if (!trimmed) return { ok: true, url: undefined };
    let candidate = trimmed;
    if (/^(drive|docs|sheets|slides)\.google\.com\//i.test(candidate)) {
      candidate = `https://${candidate}`;
    }
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        return {
          ok: false,
          message: 'Tautan lampiran harus menggunakan protokol https:// atau http:// yang aman.',
        };
      }
      return { ok: true, url: parsed.toString().slice(0, 400) };
    } catch {
      return {
        ok: false,
        message: 'Format tautan lampiran tidak valid. Contoh: https://drive.google.com/...',
      };
    }
  }

  app.post('/api/student-forms', (req, res) => {
    const body = req.body as Partial<StudentFormSubmissionItem>;
    const namaSiswaRaw = String(body.namaSiswa || '').trim();
    if (!namaSiswaRaw) {
      return res.status(400).json({ message: 'Nama siswa wajib diisi.' });
    }
    const jenisFormulir: StudentFormType = VALID_STUDENT_FORM_TYPES.has(
      body.jenisFormulir as StudentFormType
    )
      ? (body.jenisFormulir as StudentFormType)
      : 'Form Lainnya';

    const tujuanRaw = String(body.tujuanAtauNamaKegiatan || '').trim();
    const uraianRaw = String(body.uraianKeperluan || '').trim();
    if (!tujuanRaw && !uraianRaw) {
      return res.status(400).json({
        message: 'Perihal/tujuan atau uraian keperluan formulir wajib diisi.',
      });
    }

    const attachmentCheck = validateSafeAttachmentUrl(body.tautanLampiran);
    if (!attachmentCheck.ok) {
      return res.status(400).json({ message: attachmentCheck.message });
    }

    const resolved = resolveCanonicalStudent(namaSiswaRaw, body.kelas, '10 X');
    const matchedStudent = (state.students || []).find(
      (s) => s.nama.trim().toLowerCase() === resolved.namaSiswa.trim().toLowerCase()
    );
    const prefix = STUDENT_FORM_CODE_PREFIX[jenisFormulir];
    const typeCount =
      (state.studentForms || []).filter((f) => f.jenisFormulir === jenisFormulir).length + 1;
    const defaultCode = `FRM-${prefix}-${String(typeCount).padStart(2, '0')}`;

    const callerSession = verifyPortalTokenFromRequest(req);
    const isCallerStaff =
      callerSession?.role === 'admin' || callerSession?.role === 'guru';

    const item: StudentFormSubmissionItem = {
      id: makeId('sform'),
      kode: String(body.kode || defaultCode).trim().slice(0, 32) || defaultCode,
      tahunAjaran: String(body.tahunAjaran || state.settings.academicYear)
        .trim()
        .slice(0, 20),
      semester: body.semester === 'Genap' ? 'Genap' : 'Ganjil',
      jenisFormulir,
      namaSiswa: resolved.namaSiswa.slice(0, 140),
      nis:
        String(body.nis || matchedStudent?.nis || '')
          .trim()
          .slice(0, 32) || undefined,
      kelas: resolved.kelas,
      tanggalPengajuan:
        String(body.tanggalPengajuan || new Date().toISOString().slice(0, 10))
          .trim()
          .slice(0, 20) || new Date().toISOString().slice(0, 10),
      waktuAtauRentang:
        String(body.waktuAtauRentang || 'Sesuai jadwal pengajuan')
          .trim()
          .slice(0, 120) || 'Sesuai jadwal pengajuan',
      tujuanAtauNamaKegiatan: (tujuanRaw || uraianRaw).slice(0, 240),
      uraianKeperluan: (uraianRaw || tujuanRaw).slice(0, 1200),
      noWaKontak: String(body.noWaKontak || '').trim().slice(0, 40) || undefined,
      namaPendampingAtauPenjemput:
        String(body.namaPendampingAtauPenjemput || '').trim().slice(0, 140) || undefined,
      tautanLampiran: attachmentCheck.url,
      status:
        isCallerStaff &&
        body.status &&
        VALID_STUDENT_FORM_STATUSES.has(body.status as StudentFormStatus)
          ? (body.status as StudentFormStatus)
          : 'Menunggu',
      verifikator: isCallerStaff
        ? String(body.verifikator || '').trim().slice(0, 140) || undefined
        : undefined,
      catatanVerifikator: isCallerStaff
        ? String(body.catatanVerifikator || '').trim().slice(0, 600) || undefined
        : undefined,
      createdAt: new Date().toISOString(),
    };

    state.studentForms = [item, ...(state.studentForms || [])];
    saveDb();
    pushNotification({
      judul: `${item.jenisFormulir}: ${item.namaSiswa} (${item.kelas})`,
      pesan: `${item.tujuanAtauNamaKegiatan} · Kode ${item.kode}.`,
      tipe: 'pendaftaran',
      targetAudience: 'Guru & Admin Sekolah',
      penting: item.jenisFormulir === 'Form Izin Pulang Cepat' || item.jenisFormulir === 'Form Meninggalkan Sekolah',
    });
    broadcast('state:updated', state);
    res.status(201).json(item);
  });

  app.patch('/api/student-forms/:id', (req, res) => {
    const list = state.studentForms || [];
    const idx = list.findIndex((item) => item.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ message: 'Data formulir siswa tidak ditemukan.' });
    }
    const prev = list[idx];
    const body = req.body as Partial<StudentFormSubmissionItem>;
    const attachmentCheck =
      body.tautanLampiran !== undefined
        ? validateSafeAttachmentUrl(body.tautanLampiran)
        : ({ ok: true, url: prev.tautanLampiran } as const);
    if (!attachmentCheck.ok) {
      return res.status(400).json({ message: attachmentCheck.message });
    }

    const updated: StudentFormSubmissionItem = {
      ...prev,
      jenisFormulir:
        body.jenisFormulir && VALID_STUDENT_FORM_TYPES.has(body.jenisFormulir)
          ? body.jenisFormulir
          : prev.jenisFormulir,
      status:
        body.status && VALID_STUDENT_FORM_STATUSES.has(body.status)
          ? body.status
          : prev.status,
      verifikator:
        body.verifikator !== undefined
          ? String(body.verifikator).trim().slice(0, 140) || undefined
          : prev.verifikator,
      catatanVerifikator:
        body.catatanVerifikator !== undefined
          ? String(body.catatanVerifikator).trim().slice(0, 600) || undefined
          : prev.catatanVerifikator,
      tautanLampiran: attachmentCheck.url,
    };

    list[idx] = updated;
    state.studentForms = list;
    saveDb();
    broadcast('state:updated', state);
    res.json(updated);
  });

  app.delete('/api/student-forms/:id', (req, res) => {
    state.studentForms = (state.studentForms || []).filter(
      (item) => item.id !== req.params.id
    );
    saveDb();
    broadcast('state:updated', state);
    res.json({ ok: true });
  });

  // Info Sekolah Al-Jannah (Khusus Guru & Admin; Admin mengatur Tampilan Awal)
  const VALID_SCHOOL_INFO_UNITS = new Set<SchoolInfoUnit>([
    'Pra Dasar',
    'SD',
    'SMP',
    'SMA',
    'Semua Unit (Yayasan)',
  ]);
  const VALID_SCHOOL_INFO_CATEGORIES = new Set<SchoolInfoCategory>([
    'Kegiatan',
    'Peraturan',
    'Sosialisasi',
    'Pengumuman',
    'Edaran & SOP',
    'Lainnya',
  ]);
  const VALID_SCHOOL_INFO_STATUSES = new Set<SchoolInfoStatus>([
    'Aktif',
    'Terjadwal',
    'Arsip',
  ]);
  const SCHOOL_INFO_UNIT_CODE: Record<SchoolInfoUnit, string> = {
    'Pra Dasar': 'PD',
    SD: 'SD',
    SMP: 'SMP',
    SMA: 'SMA',
    'Semua Unit (Yayasan)': 'YYS',
  };

  app.put('/api/school-info/featured', (req, res) => {
    const orderedIds = Array.isArray(req.body?.orderedIds)
      ? (req.body.orderedIds as unknown[])
          .map((id) => String(id || '').trim())
          .filter(Boolean)
      : [];
    const orderMap = new Map<string, number>();
    orderedIds.forEach((id, idx) => {
      if (!orderMap.has(id)) orderMap.set(id, idx + 1);
    });
    state.schoolInfoItems = (state.schoolInfoItems || []).map((item) => {
      const rank = orderMap.get(item.id);
      if (rank !== undefined) {
        return { ...item, tampilDiAwal: true, urutanTampilAwal: rank };
      }
      return { ...item, tampilDiAwal: false, urutanTampilAwal: 99 };
    });
    saveDb();
    broadcast('state:updated', state);
    res.json({ ok: true, featuredCount: orderMap.size });
  });

  app.post('/api/school-info', (req, res) => {
    const session = verifyPortalTokenFromRequest(req);
    const isCallerAdmin = session?.role === 'admin';
    const body = req.body as Partial<SchoolInfoItem>;
    const judul = String(body.judul || '').trim().slice(0, 220);
    if (!judul) {
      return res.status(400).json({ message: 'Judul informasi wajib diisi.' });
    }
    const unit: SchoolInfoUnit = VALID_SCHOOL_INFO_UNITS.has(body.unit as SchoolInfoUnit)
      ? (body.unit as SchoolInfoUnit)
      : 'Semua Unit (Yayasan)';
    const kategori: SchoolInfoCategory = VALID_SCHOOL_INFO_CATEGORIES.has(
      body.kategori as SchoolInfoCategory
    )
      ? (body.kategori as SchoolInfoCategory)
      : 'Pengumuman';
    const status: SchoolInfoStatus = VALID_SCHOOL_INFO_STATUSES.has(
      body.status as SchoolInfoStatus
    )
      ? (body.status as SchoolInfoStatus)
      : 'Aktif';

    if ((body.tampilDiAwal === true || body.urutanTampilAwal !== undefined) && !isCallerAdmin) {
      return res.status(403).json({
        ok: false,
        message: 'Hanya Admin Sekolah yang dapat mengatur informasi yang muncul di tampilan awal.',
      });
    }

    const list = state.schoolInfoItems || [];
    const unitCount = list.filter((i) => i.unit === unit).length + 1;
    const defaultCode = `INF-${SCHOOL_INFO_UNIT_CODE[unit]}-${String(unitCount).padStart(2, '0')}`;
    const currentFeaturedMax = list
      .filter((i) => i.tampilDiAwal)
      .reduce((acc, i) => Math.max(acc, Number(i.urutanTampilAwal) || 0), 0);

    const tampilDiAwal = isCallerAdmin ? Boolean(body.tampilDiAwal) : false;
    const urutanTampilAwal = tampilDiAwal
      ? Math.max(1, Number(body.urutanTampilAwal) || currentFeaturedMax + 1)
      : 99;

    const ringkasan = String(body.ringkasan || '').trim().slice(0, 360);
    const isiLengkap = String(body.isiLengkap || '').trim().slice(0, 2500);
    const safeDocUrl = body.tautanDokumen ? sanitizeSafeWebUrl(body.tautanDokumen) : '';

    const item: SchoolInfoItem = {
      id: makeId('sinfo'),
      kode: String(body.kode || defaultCode).trim().slice(0, 32) || defaultCode,
      tahunAjaran:
        String(body.tahunAjaran || state.settings.academicYear).trim().slice(0, 20) ||
        state.settings.academicYear,
      semester: body.semester === 'Genap' ? 'Genap' : 'Ganjil',
      unit,
      kategori,
      judul,
      ringkasan: ringkasan || isiLengkap.slice(0, 220) || judul,
      isiLengkap: isiLengkap || ringkasan || judul,
      tanggalTerbit:
        String(body.tanggalTerbit || new Date().toISOString().slice(0, 10))
          .trim()
          .slice(0, 20) || new Date().toISOString().slice(0, 10),
      tanggalBerlaku: String(body.tanggalBerlaku || '').trim().slice(0, 20) || undefined,
      penerbit:
        String(body.penerbit || 'Admin & Humas IAS Al-Jannah').trim().slice(0, 140) ||
        'Admin & Humas IAS Al-Jannah',
      tautanDokumen: safeDocUrl || undefined,
      labelDokumen: String(body.labelDokumen || '').trim().slice(0, 140) || undefined,
      tampilDiAwal,
      urutanTampilAwal,
      status,
      createdAt: new Date().toISOString(),
    };

    state.schoolInfoItems = [item, ...list];
    saveDb();
    pushNotification({
      judul: `Info ${item.unit}: ${item.judul}`,
      pesan: `${item.kategori} · ${item.ringkasan.slice(0, 140)}`,
      tipe: 'pengumuman',
      targetAudience: 'Guru & Admin Sekolah',
      penting: item.tampilDiAwal,
    });
    broadcast('state:updated', state);
    res.status(201).json(item);
  });

  app.patch('/api/school-info/:id', (req, res) => {
    const session = verifyPortalTokenFromRequest(req);
    const isCallerAdmin = session?.role === 'admin';
    const list = state.schoolInfoItems || [];
    const idx = list.findIndex((item) => item.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ message: 'Info sekolah tidak ditemukan.' });
    }
    const prev = list[idx];
    const body = req.body as Partial<SchoolInfoItem>;

    if (
      !isCallerAdmin &&
      ((body.tampilDiAwal !== undefined && body.tampilDiAwal !== prev.tampilDiAwal) ||
        (body.urutanTampilAwal !== undefined &&
          Number(body.urutanTampilAwal) !== prev.urutanTampilAwal))
    ) {
      return res.status(403).json({
        ok: false,
        message: 'Hanya Admin Sekolah yang dapat mengatur informasi yang muncul di tampilan awal.',
      });
    }

    const nextTampil =
      isCallerAdmin && body.tampilDiAwal !== undefined
        ? Boolean(body.tampilDiAwal)
        : prev.tampilDiAwal;
    const maxFeatured = list
      .filter((i) => i.tampilDiAwal && i.id !== prev.id)
      .reduce((acc, i) => Math.max(acc, Number(i.urutanTampilAwal) || 0), 0);
    const nextUrutan = nextTampil
      ? isCallerAdmin && body.urutanTampilAwal !== undefined
        ? Math.max(1, Number(body.urutanTampilAwal) || 1)
        : prev.tampilDiAwal
          ? prev.urutanTampilAwal
          : maxFeatured + 1
      : 99;

    const updated: SchoolInfoItem = {
      ...prev,
      kode:
        body.kode !== undefined
          ? String(body.kode).trim().slice(0, 32) || prev.kode
          : prev.kode,
      unit:
        body.unit && VALID_SCHOOL_INFO_UNITS.has(body.unit)
          ? body.unit
          : prev.unit,
      kategori:
        body.kategori && VALID_SCHOOL_INFO_CATEGORIES.has(body.kategori)
          ? body.kategori
          : prev.kategori,
      judul:
        body.judul !== undefined
          ? String(body.judul).trim().slice(0, 220) || prev.judul
          : prev.judul,
      ringkasan:
        body.ringkasan !== undefined
          ? String(body.ringkasan).trim().slice(0, 360) || prev.ringkasan
          : prev.ringkasan,
      isiLengkap:
        body.isiLengkap !== undefined
          ? String(body.isiLengkap).trim().slice(0, 2500) || prev.isiLengkap
          : prev.isiLengkap,
      tanggalTerbit:
        body.tanggalTerbit !== undefined
          ? String(body.tanggalTerbit).trim().slice(0, 20) || prev.tanggalTerbit
          : prev.tanggalTerbit,
      tanggalBerlaku:
        body.tanggalBerlaku !== undefined
          ? String(body.tanggalBerlaku).trim().slice(0, 20) || undefined
          : prev.tanggalBerlaku,
      penerbit:
        body.penerbit !== undefined
          ? String(body.penerbit).trim().slice(0, 140) || prev.penerbit
          : prev.penerbit,
      tautanDokumen:
        body.tautanDokumen !== undefined
          ? sanitizeSafeWebUrl(body.tautanDokumen) || undefined
          : prev.tautanDokumen,
      labelDokumen:
        body.labelDokumen !== undefined
          ? String(body.labelDokumen).trim().slice(0, 140) || undefined
          : prev.labelDokumen,
      tampilDiAwal: nextTampil,
      urutanTampilAwal: nextUrutan,
      status:
        body.status && VALID_SCHOOL_INFO_STATUSES.has(body.status)
          ? body.status
          : prev.status,
    };

    list[idx] = updated;
    state.schoolInfoItems = list;
    saveDb();
    broadcast('state:updated', state);
    res.json(updated);
  });

  app.delete('/api/school-info/:id', (req, res) => {
    const session = verifyPortalTokenFromRequest(req);
    if (session?.role !== 'admin') {
      return res.status(403).json({
        ok: false,
        message: 'Hanya Admin Sekolah yang dapat menghapus data Info Sekolah Al-Jannah.',
      });
    }
    state.schoolInfoItems = (state.schoolInfoItems || []).filter(
      (item) => item.id !== req.params.id
    );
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

  // Real-Time Info Dinas Pendidikan (Kemendikdasmen & Disdik Kota Depok)
  const DINAS_CACHE_TTL_MS = 5 * 60 * 1000;
  let dinasFeedCache: { expiresAt: number; payload: DinasInfoFeedResponse } | null = null;

  function decodeHtmlEntities(input: string): string {
    if (!input) return '';
    const named: Record<string, string> = {
      amp: '&',
      lt: '<',
      gt: '>',
      quot: '"',
      apos: "'",
      nbsp: ' ',
      rsquo: '’',
      lsquo: '‘',
      rdquo: '”',
      ldquo: '“',
      ndash: '–',
      mdash: '—',
      hellip: '…',
    };
    return input
      .replace(/&#(\d+);/g, (_m, dec) => String.fromCodePoint(Number(dec)))
      .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCodePoint(parseInt(hex, 16)))
      .replace(/&([a-zA-Z]+);/g, (full, key) => named[key] ?? full);
  }

  function stripHtmlTags(input: string): string {
    return decodeHtmlEntities(input.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1'))
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function inferDinasType(title: string, defaultType: DinasInfoType): DinasInfoType {
    const lower = title.toLowerCase();
    if (lower.startsWith('press release:') || lower.includes('siaran pers')) {
      return 'Siaran Pers';
    }
    if (
      /(materi|kurikulum|pembelajaran|asesmen|tka|anbk|akm|modul|buku|ruang guru|ruang murid|ruang gtk|praktik baik|studio guru|pedoman)/.test(
        lower
      )
    ) {
      return 'Materi & Kebijakan';
    }
    return defaultType;
  }

  function parseIndoDateToIso(text: string): string | null {
    const months: Record<string, string> = {
      januari: '01',
      februari: '02',
      maret: '03',
      april: '04',
      mei: '05',
      juni: '06',
      juli: '07',
      agustus: '08',
      september: '09',
      oktober: '10',
      november: '11',
      desember: '12',
    };
    const m = text.match(/(\d{1,2})\s+([A-Za-z]+)\s+(20\d{2})/);
    if (!m) return null;
    const monthNum = months[m[2].toLowerCase()];
    if (!monthNum) return null;
    const day = m[1].padStart(2, '0');
    return new Date(`${m[3]}-${monthNum}-${day}T07:00:00Z`).toISOString();
  }

  async function fetchKemendikdasmenOfficialReleases(): Promise<DinasInfoItem[]> {
    const homeRes = await fetch('https://kemendikdasmen.go.id/', {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; PortalSekolah/1.0)' },
      signal: AbortSignal.timeout(7000),
    });
    if (!homeRes.ok) {
      throw new Error(`Kemendikdasmen HTTP ${homeRes.status}`);
    }
    const homeHtml = await homeRes.text();
    const relPaths = Array.from(
      new Set(
        [...homeHtml.matchAll(/href="(\/siaran-pers\/[^"#?]+)"/gi)].map((m) => m[1])
      )
    ).slice(0, 6);

    const pages = await Promise.allSettled(
      relPaths.map(async (relPath, idx) => {
        const fullUrl = `https://kemendikdasmen.go.id${relPath}`;
        const pageRes = await fetch(fullUrl, {
          headers: { 'User-Agent': 'Mozilla/5.0 (compatible; PortalSekolah/1.0)' },
          signal: AbortSignal.timeout(6000),
        });
        if (!pageRes.ok) throw new Error(`Status ${pageRes.status}`);
        const html = await pageRes.text();
        const ogTitleMatch = html.match(
          /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i
        );
        const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
        const titleTagMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
        const rawTitle = ogTitleMatch?.[1] || h1Match?.[1] || titleTagMatch?.[1] || relPath;
        const judul = stripHtmlTags(rawTitle)
          .replace(/\s*\|\s*Kemendikdasmen.*$/i, '')
          .replace(/\s*-\s*Kementerian Pendidikan.*$/i, '')
          .trim();

        const descMatch = html.match(
          /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i
        );
        const ogDescMatch = html.match(
          /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i
        );
        const pMatches = [...html.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)]
          .map((pm) => stripHtmlTags(pm[1]))
          .filter((txt) => txt.length > 70 && !/cookie|hak cipta|kemendikdasmen\.go\.id/i.test(txt));

        const ringkasan =
          stripHtmlTags(descMatch?.[1] || ogDescMatch?.[1] || '') ||
          pMatches[0] ||
          `Siaran pers resmi Kemendikdasmen RI: ${judul}.`;

        const timeMatch = html.match(/datetime=["']([^"']+)["']/i);
        const publishedIso =
          (timeMatch?.[1] && !Number.isNaN(Date.parse(timeMatch[1]))
            ? new Date(timeMatch[1]).toISOString()
            : null) ||
          parseIndoDateToIso(stripHtmlTags(html.slice(0, 25000))) ||
          new Date(Date.now() - idx * 3600 * 1000).toISOString();

        const item: DinasInfoItem = {
          id: `kmd-off-${Buffer.from(relPath).toString('base64url').slice(0, 14)}`,
          judul,
          ringkasan: ringkasan.slice(0, 320),
          sumber: 'Portal Resmi Kemendikdasmen',
          sourceUrl: 'https://kemendikdasmen.go.id',
          kategori: 'Kemendikdasmen',
          tipe: inferDinasType(judul, 'Siaran Pers'),
          tanggalTerbit: publishedIso,
          url: fullUrl,
        };
        return item;
      })
    );

    return pages
      .filter((p): p is PromiseFulfilledResult<DinasInfoItem> => p.status === 'fulfilled')
      .map((p) => p.value)
      .filter((item) => item.judul.length > 10);
  }

  async function fetchGoogleNewsRss(
    rssUrl: string,
    kategori: DinasInfoCategory,
    defaultTipe: DinasInfoType,
    maxItems = 15
  ): Promise<DinasInfoItem[]> {
    const res = await fetch(rssUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; PortalSekolah/1.0)' },
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) {
      throw new Error(`RSS HTTP ${res.status}`);
    }
    const xml = await res.text();
    const rawItems = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, maxItems);
    const results: DinasInfoItem[] = [];

    for (const match of rawItems) {
      const block = match[1];
      const pick = (tag: string) => {
        const m = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'));
        return m ? m[1] : '';
      };
      const sourceMatch = block.match(/<source(?:\s+url=["']([^"']+)["'])?[^>]*>([\s\S]*?)<\/source>/i);
      const sumber = stripHtmlTags(sourceMatch?.[2] || 'Portal Pendidikan') || 'Portal Pendidikan';
      const sourceUrl = sourceMatch?.[1] || undefined;

      let judul = stripHtmlTags(pick('title'));
      if (sumber && judul.endsWith(` - ${sumber}`)) {
        judul = judul.slice(0, -(` - ${sumber}`.length)).trim();
      } else {
        judul = judul.replace(/\s+-\s+[^-]+$/, (tail) => (tail.length < 48 ? '' : tail)).trim();
      }
      judul = judul.replace(/^(Press Release|News):\s*/i, '').trim();

      const link = stripHtmlTags(pick('link'));
      const pubDateRaw = stripHtmlTags(pick('pubDate'));
      const parsedTime = Date.parse(pubDateRaw);
      const tanggalTerbit = !Number.isNaN(parsedTime)
        ? new Date(parsedTime).toISOString()
        : new Date().toISOString();

      const rawDesc = stripHtmlTags(pick('description'));
      const cleanDesc =
        rawDesc && rawDesc.length > judul.length + 35
          ? rawDesc
          : `${sumber} menerbitkan pembaruan terkait ${judul}. Klik untuk membaca naskah lengkap dari sumber resmi.`;

      if (!judul || !link) continue;

      results.push({
        id: `rss-${Buffer.from(`${kategori}-${link}`).toString('base64url').slice(0, 16)}`,
        judul,
        ringkasan: cleanDesc.slice(0, 320),
        sumber,
        sourceUrl,
        kategori,
        tipe: inferDinasType(judul, defaultTipe),
        tanggalTerbit,
        url: link,
      });
    }

    return results;
  }

  app.get('/api/dinas-info', async (req, res) => {
    const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
    const now = Date.now();
    if (!forceRefresh && dinasFeedCache && dinasFeedCache.expiresAt > now) {
      return res.json({
        ...dinasFeedCache.payload,
        cached: true,
      });
    }

    const warnings: string[] = [];
    const results = await Promise.allSettled([
      fetchKemendikdasmenOfficialReleases(),
      fetchGoogleNewsRss(
        'https://news.google.com/rss/search?q=site:kemendikdasmen.go.id&hl=id&gl=ID&ceid=ID:id',
        'Kemendikdasmen',
        'Siaran Pers',
        14
      ),
      fetchGoogleNewsRss(
        'https://news.google.com/rss/search?q=Kemendikdasmen+(materi+OR+kurikulum+OR+pembelajaran+OR+asesmen+OR+TKA+OR+ANBK+OR+guru+OR+modul)&hl=id&gl=ID&ceid=ID:id',
        'Materi & Kurikulum',
        'Materi & Kebijakan',
        14
      ),
      fetchGoogleNewsRss(
        'https://news.google.com/rss/search?q=%22Dinas+Pendidikan+Kota+Depok%22+OR+%22Disdik+Depok%22&hl=id&gl=ID&ceid=ID:id',
        'Disdik Kota Depok',
        'Berita',
        12
      ),
      fetchGoogleNewsRss(
        'https://news.google.com/rss/search?q=%22Cabang+Dinas+Pendidikan+Wilayah+II%22+Depok&hl=id&gl=ID&ceid=ID:id',
        'Disdik Kota Depok',
        'Berita',
        6
      ),
    ]);

    const collect = (idx: number, label: string): DinasInfoItem[] => {
      const r = results[idx];
      if (r.status === 'fulfilled') return r.value;
      warnings.push(`Sumber ${label} sementara tidak merespons.`);
      return [];
    };

    const rawAll = [
      ...collect(0, 'Portal Resmi Kemendikdasmen'),
      ...collect(1, 'Berita Kemendikdasmen'),
      ...collect(2, 'Materi & Kurikulum Kemendikdasmen'),
      ...collect(3, 'Disdik Kota Depok'),
      ...collect(4, 'KCD Wilayah II Depok'),
    ];

    // Deduplicate by normalized title, preserving highest-priority source first
    const seenKeys = new Set<string>();
    const deduped: DinasInfoItem[] = [];
    for (const item of rawAll) {
      const normKey = item.judul
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim()
        .slice(0, 64);
      if (!normKey || seenKeys.has(normKey)) continue;
      seenKeys.add(normKey);
      deduped.push(item);
    }

    const sorted = deduped.sort(
      (a, b) => new Date(b.tanggalTerbit).getTime() - new Date(a.tanggalTerbit).getTime()
    );

    if (sorted.length === 0 && dinasFeedCache) {
      return res.json({
        ...dinasFeedCache.payload,
        cached: true,
        warnings: [
          ...warnings,
          'Menampilkan salinan pembaruan terakhir karena koneksi sumber sedang padat.',
        ],
      });
    }

    if (sorted.length === 0) {
      return res.status(502).json({
        message: 'Gagal mengambil pembaruan langsung dari Kemendikdasmen dan Disdik Depok.',
        warnings,
      });
    }

    const payload: DinasInfoFeedResponse = {
      fetchedAt: new Date().toISOString(),
      cached: false,
      items: sorted.slice(0, 48),
      sourceHealth: {
        kemendikdasmen: sorted.filter((i) => i.kategori === 'Kemendikdasmen').length,
        materiKurikulum: sorted.filter((i) => i.kategori === 'Materi & Kurikulum').length,
        disdikDepok: sorted.filter((i) => i.kategori === 'Disdik Kota Depok').length,
      },
      ...(warnings.length > 0 ? { warnings } : {}),
    };

    dinasFeedCache = {
      expiresAt: now + DINAS_CACHE_TTL_MS,
      payload,
    };

    res.json(payload);
  });

  app.get('/api/dinas-info/article', async (req, res) => {
    const rawUrl = String(req.query.url || '').trim();
    try {
      const parsed = new URL(rawUrl);
      if (
        parsed.protocol !== 'https:' ||
        (parsed.hostname !== 'kemendikdasmen.go.id' &&
          parsed.hostname !== 'www.kemendikdasmen.go.id')
      ) {
        return res.status(400).json({ message: 'Hanya URL resmi kemendikdasmen.go.id yang dapat dibaca langsung.' });
      }
      const articleRes = await fetch(parsed.toString(), {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; PortalSekolah/1.0)' },
        signal: AbortSignal.timeout(7000),
      });
      if (!articleRes.ok) {
        return res.status(502).json({ message: `Gagal memuat artikel (${articleRes.status}).` });
      }
      const html = await articleRes.text();
      const paragraphs = [...html.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)]
        .map((m) => stripHtmlTags(m[1]))
        .filter(
          (p) =>
            p.length > 45 &&
            !/hak cipta|cookie|komentar|kebijakan privasi|iklan|bagikan/i.test(p)
        )
        .slice(0, 12);

      res.json({
        url: parsed.toString(),
        paragraphs,
      });
    } catch {
      res.status(400).json({ message: 'URL artikel tidak valid atau gagal dimuat.' });
    }
  });

  app.post('/api/export/excel', async (req, res) => {
    const auth = verifyPortalTokenFromRequest(req);
    if (!auth || (auth.role !== 'admin' && auth.role !== 'guru')) {
      return res.status(403).json({
        message: 'Ekspor Excel A4 hanya tersedia untuk akun Guru dan Admin Sekolah.',
      });
    }

    const body = (req.body || {}) as {
      pageTitle?: string;
      schoolName?: string;
      academicYear?: string;
      semester?: string;
      periodStatus?: string;
      roleLabel?: string;
      printedBy?: string;
      exportedAtLabel?: string;
      orientation?: 'portrait' | 'landscape';
      activeFilters?: { label: string; value: string }[];
      tables?: { title?: string; headers?: string[]; rows?: string[][] }[];
    };

    const rawTables = Array.isArray(body.tables) ? body.tables : [];
    const validTables = rawTables.filter(
      (t) => Array.isArray(t.headers) && t.headers.length > 0
    );
    if (validTables.length === 0) {
      return res.status(400).json({
        message: 'Tidak ada data tabel yang dikirim untuk diekspor ke Excel.',
      });
    }

    const safeCellValue = (raw: unknown): string => {
      const cleaned = String(raw ?? '')
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
        .trim();
      const trimmedStart = cleaned.replace(/^[\t ]+/, '');
      if (
        trimmedStart.startsWith('=') ||
        trimmedStart.startsWith('+') ||
        trimmedStart.startsWith('-') ||
        trimmedStart.startsWith('@')
      ) {
        return `'${cleaned}`;
      }
      return cleaned;
    };

    try {
      const schoolName = String(
        body.schoolName || 'SMA ISLAM ALAM DAN SAINS AL-JANNAH'
      ).trim();
      const pageTitle = String(body.pageTitle || 'Laporan Data Portal').trim();
      const academicYear = String(body.academicYear || '-').trim();
      const semester = String(body.semester || '-').trim();
      const periodStatus = String(body.periodStatus || 'Aktif').trim();
      const roleLabel = String(body.roleLabel || 'Guru').trim();
      const printedBy = String(body.printedBy || '').trim();
      const exportedAtLabel = String(
        body.exportedAtLabel || new Date().toLocaleString('id-ID')
      ).trim();
      const filtersText = Array.isArray(body.activeFilters) && body.activeFilters.length > 0
        ? body.activeFilters.map((f) => `${f.label}: ${f.value}`).join(' · ')
        : '';

      const workbook = new ExcelJS.Workbook();
      workbook.creator = schoolName;
      workbook.created = new Date();

      const usedSheetNames = new Set<string>();

      validTables.slice(0, 12).forEach((tbl, tblIdx) => {
        const headers = (tbl.headers || []).map((h) => safeCellValue(h) || 'Kolom');
        const rows = (Array.isArray(tbl.rows) ? tbl.rows : []).map((r) =>
          headers.map((_, idx) => safeCellValue(Array.isArray(r) ? r[idx] ?? '' : ''))
        );

        const baseSheetTitle = String(
          tbl.title || (validTables.length === 1 ? pageTitle : `Tabel ${tblIdx + 1}`)
        )
          .replace(/[\\/*?:[\]]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 27);

        let sheetName = baseSheetTitle || `Tabel ${tblIdx + 1}`;
        let suffix = 2;
        while (usedSheetNames.has(sheetName.toLowerCase())) {
          sheetName = `${baseSheetTitle.slice(0, 24)} (${suffix})`;
          suffix += 1;
        }
        usedSheetNames.add(sheetName.toLowerCase());

        const requestedOrientation =
          body.orientation === 'landscape' || body.orientation === 'portrait'
            ? body.orientation
            : headers.length >= 6
              ? 'landscape'
              : 'portrait';

        const ws = workbook.addWorksheet(sheetName, {
          pageSetup: {
            paperSize: 9, // A4
            orientation: requestedOrientation,
            fitToPage: true,
            fitToWidth: 1,
            fitToHeight: 0,
            horizontalCentered: true,
            showGridLines: true,
            margins: {
              left: 0.4,
              right: 0.4,
              top: 0.55,
              bottom: 0.55,
              header: 0.25,
              footer: 0.25,
            },
          },
          headerFooter: {
            oddHeader: `&L${schoolName}&R${pageTitle}`,
            oddFooter: `&LDokumen Internal Sekolah · TA ${academicYear} (${semester})&RHalaman &P dari &N`,
          },
        });

        const colCount = headers.length;
        const lastColLetter = ws.getColumn(colCount).letter;

        // Kop & Metadata Rows
        ws.addRow([schoolName.toUpperCase()]);
        ws.mergeCells(`A1:${lastColLetter}1`);
        const r1 = ws.getRow(1);
        r1.height = 22;
        r1.getCell(1).font = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FF1C1B18' } };
        r1.getCell(1).alignment = { vertical: 'middle', horizontal: 'left' };

        ws.addRow([tbl.title && tbl.title !== pageTitle ? `${pageTitle} — ${tbl.title}` : pageTitle]);
        ws.mergeCells(`A2:${lastColLetter}2`);
        const r2 = ws.getRow(2);
        r2.height = 20;
        r2.getCell(1).font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF1C1B18' } };
        r2.getCell(1).alignment = { vertical: 'middle', horizontal: 'left' };

        const metaLine = `TA ${academicYear} · Semester ${semester} (${periodStatus})  |  Dicetak oleh: ${
          printedBy ? `${roleLabel} (${printedBy})` : roleLabel
        }  |  Waktu: ${exportedAtLabel}`;
        ws.addRow([metaLine]);
        ws.mergeCells(`A3:${lastColLetter}3`);
        const r3 = ws.getRow(3);
        r3.height = 17;
        r3.getCell(1).font = { name: 'Calibri', size: 9, italic: true, color: { argb: 'FF4A4740' } };
        r3.getCell(1).alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };

        let nextRowIdx = 4;
        if (filtersText) {
          ws.addRow([`Filter Aktif: ${filtersText}`]);
          ws.mergeCells(`A4:${lastColLetter}4`);
          const r4 = ws.getRow(4);
          r4.height = 17;
          r4.getCell(1).font = { name: 'Calibri', size: 9, color: { argb: 'FF4A4740' } };
          r4.getCell(1).alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
          nextRowIdx = 5;
        }

        ws.addRow([]);
        ws.getRow(nextRowIdx).height = 8;
        const headerRowNumber = nextRowIdx + 1;

        // Styled Header Row
        const headerRow = ws.addRow(headers);
        headerRow.height = 26;
        headerRow.eachCell((cell) => {
          cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
          cell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FF1C1B18' },
          };
          cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
          cell.border = {
            top: { style: 'thin', color: { argb: 'FF1C1B18' } },
            bottom: { style: 'medium', color: { argb: 'FF1C1B18' } },
            left: { style: 'thin', color: { argb: 'FF4A4740' } },
            right: { style: 'thin', color: { argb: 'FF4A4740' } },
          };
        });

        ws.views = [{ state: 'frozen', ySplit: headerRowNumber }];
        ws.pageSetup.printTitlesRow = `${headerRowNumber}:${headerRowNumber}`;

        // Compute optimal column widths first
        const colWidths = headers.map((h, colIdx) => {
          let maxLineLen = h.length;
          for (const row of rows.slice(0, 120)) {
            const val = row[colIdx] || '';
            for (const line of val.split('\n')) {
              if (line.length > maxLineLen) maxLineLen = line.length;
            }
          }
          return Math.min(Math.max(maxLineLen + 4, 12), 40);
        });
        colWidths.forEach((w, idx) => {
          ws.getColumn(idx + 1).width = w;
        });

        // Styled Data Rows
        rows.forEach((rowVals, rIdx) => {
          const excelRow = ws.addRow(rowVals);
          const isZebra = rIdx % 2 === 1;
          let maxEstimatedLines = 1;

          excelRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
            const text = String(cell.value ?? '');
            const colWidth = colWidths[colNumber - 1] || 18;
            const lines = text.split('\n');
            let wrappedLineCount = 0;
            for (const line of lines) {
              wrappedLineCount += Math.max(1, Math.ceil(line.length / Math.max(8, colWidth - 3)));
            }
            if (wrappedLineCount > maxEstimatedLines) {
              maxEstimatedLines = wrappedLineCount;
            }

            cell.font = { name: 'Calibri', size: 9.5, color: { argb: 'FF1C1B18' } };
            if (isZebra) {
              cell.fill = {
                type: 'pattern',
                pattern: 'solid',
                fgColor: { argb: 'FFFAF9F7' },
              };
            }
            cell.alignment = { vertical: 'top', horizontal: 'left', wrapText: true };
            cell.border = {
              top: { style: 'thin', color: { argb: 'FFD6D3CB' } },
              bottom: { style: 'thin', color: { argb: 'FFD6D3CB' } },
              left: { style: 'thin', color: { argb: 'FFD6D3CB' } },
              right: { style: 'thin', color: { argb: 'FFD6D3CB' } },
            };
          });

          excelRow.height = Math.min(180, Math.max(20, maxEstimatedLines * 14 + 6));
        });

        // Footer notice row
        const blankAfter = ws.addRow([]);
        blankAfter.height = 8;
        const noticeRow = ws.addRow([
          'DOKUMEN RAHASIA INTERNAL SEKOLAH — Hanya untuk penggunaan resmi guru dan pengelola sekolah yang berwenang.',
        ]);
        ws.mergeCells(`A${noticeRow.number}:${lastColLetter}${noticeRow.number}`);
        noticeRow.height = 18;
        noticeRow.getCell(1).font = {
          name: 'Calibri',
          size: 8.5,
          italic: true,
          color: { argb: 'FF6B675F' },
        };
      });

      const buffer = await workbook.xlsx.writeBuffer();
      const safeName = pageTitle
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 40) || 'tabel-portal';

      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${safeName}-A4.xlsx"`
      );
      return res.send(Buffer.from(buffer));
    } catch (err) {
      console.error('Excel A4 export error:', err);
      return res.status(500).json({
        message: 'Terjadi kesalahan saat menyusun berkas Excel A4.',
      });
    }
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
