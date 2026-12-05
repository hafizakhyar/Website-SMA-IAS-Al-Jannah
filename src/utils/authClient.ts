import type { UserRole } from '../types/portal';

interface MemoryAuthSession {
  token: string | null;
  role: UserRole;
  teacherId: string | null;
  teacherName: string | null;
}

// Stored strictly in JS memory (never persisted in localStorage or sessionStorage)
let currentSession: MemoryAuthSession = {
  token: null,
  role: 'siswa',
  teacherId: null,
  teacherName: null,
};

export function setPortalAuthSession(
  token: string | null,
  role: UserRole,
  teacherId: string | null = null,
  teacherName: string | null = null
): void {
  currentSession = {
    token: token ? token.trim() : null,
    role,
    teacherId: teacherId ? teacherId.trim() : null,
    teacherName: teacherName ? teacherName.trim() : null,
  };
}

export function clearPortalAuthSession(): void {
  currentSession = {
    token: null,
    role: 'siswa',
    teacherId: null,
    teacherName: null,
  };
}

export function getPortalAuthToken(): string | null {
  return currentSession.token;
}

export function getPortalAuthRole(): UserRole {
  return currentSession.role;
}

export function getPortalAuthTeacherId(): string | null {
  return currentSession.teacherId;
}

export function getPortalAuthTeacherName(): string | null {
  return currentSession.teacherName;
}

export function getPortalAuthHeaders(extra?: HeadersInit): Headers {
  const headers = new Headers(extra);
  if (currentSession.token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${currentSession.token}`);
  }
  return headers;
}

export function portalFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const headers = getPortalAuthHeaders(init.headers);
  return fetch(input, {
    ...init,
    headers,
  });
}
