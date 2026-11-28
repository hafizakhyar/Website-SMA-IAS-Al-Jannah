import { useState } from 'react';
import { Bell, Send, X } from 'lucide-react';
import type { NotificationItem, NotificationType } from '../types/portal';
import { formatWaktuRelatif, getNotificationTypeLabel } from '../utils/formatters';

interface NotificationDrawerProps {
  open: boolean;
  onClose: () => void;
  notifications: NotificationItem[];
  isAdmin: boolean;
  wsConnected: boolean;
  onBroadcastNotification: (payload: {
    judul: string;
    pesan: string;
    tipe: NotificationType;
    targetAudience: string;
    penting: boolean;
  }) => Promise<void>;
  onNavigateToActivity?: (activityId?: string) => void;
}

export function NotificationDrawer({
  open,
  onClose,
  notifications,
  isAdmin,
  wsConnected,
  onBroadcastNotification,
  onNavigateToActivity,
}: NotificationDrawerProps) {
  const [judul, setJudul] = useState('');
  const [pesan, setPesan] = useState('');
  const [tipe, setTipe] = useState<NotificationType>('pengumuman');
  const [targetAudience, setTargetAudience] = useState('Semua Siswa');
  const [penting, setPenting] = useState(false);
  const [sending, setSending] = useState(false);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!judul.trim() || !pesan.trim()) return;
    setSending(true);
    try {
      await onBroadcastNotification({
        judul: judul.trim(),
        pesan: pesan.trim(),
        tipe,
        targetAudience,
        penting,
      });
      setJudul('');
      setPesan('');
      setPenting(false);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/25"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-[#E7E5E0] bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E7E5E0] px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-[#1C1B18]">
              Notifikasi Jadwal Real-Time
            </h2>
            <p className="mt-0.5 text-xs text-[#6B675F]">
              {wsConnected
                ? 'Saluran langsung aktif untuk seluruh siswa & warga sekolah'
                : 'Menghubungkan ulang saluran notifikasi...'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-2 text-[#6B675F] hover:bg-[#F4F3F0] hover:text-[#1C1B18]"
            aria-label="Tutup panel notifikasi"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Admin Real-Time Broadcast Box */}
        {isAdmin && (
          <form
            onSubmit={handleSubmit}
            className="border-b border-[#E7E5E0] bg-[#FAF9F7] p-4 space-y-3"
          >
            <p className="text-xs font-semibold text-[#1C1B18]">
              Kirim Notifikasi Jadwal Seketika
            </p>
            <input
              type="text"
              value={judul}
              onChange={(e) => setJudul(e.target.value)}
              placeholder="Judul pengumuman atau pembaruan jadwal..."
              className="w-full rounded-md border border-[#D6D3CB] bg-white px-3 py-2 text-sm text-[#1C1B18] focus:border-[#1C1B18] focus:outline-none"
              required
            />
            <textarea
              value={pesan}
              onChange={(e) => setPesan(e.target.value)}
              rows={2}
              placeholder="Isi rincian waktu, ruangan, atau instruksi untuk siswa..."
              className="w-full rounded-md border border-[#D6D3CB] bg-white px-3 py-2 text-sm text-[#1C1B18] focus:border-[#1C1B18] focus:outline-none"
              required
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={tipe}
                onChange={(e) => setTipe(e.target.value as NotificationType)}
                className="rounded-md border border-[#D6D3CB] bg-white px-2.5 py-2 text-xs text-[#1C1B18]"
              >
                <option value="pengumuman">Pengumuman</option>
                <option value="jadwal_baru">Jadwal Baru</option>
                <option value="perubahan_jadwal">Perubahan Jadwal</option>
                <option value="pengingat">Pengingat</option>
                <option value="pendaftaran">Pendaftaran Daring</option>
              </select>
              <select
                value={targetAudience}
                onChange={(e) => setTargetAudience(e.target.value)}
                className="rounded-md border border-[#D6D3CB] bg-white px-2.5 py-2 text-xs text-[#1C1B18]"
              >
                <option value="Semua Siswa">Semua Siswa</option>
                <option value="Orang Tua & Staf">Orang Tua & Staf</option>
                <option value="Kelas XII">Kelas XII</option>
                <option value="Pengurus OSIS/MPK">Pengurus OSIS/MPK</option>
              </select>
            </div>
            <div className="flex items-center justify-between pt-1">
              <label className="flex items-center gap-2 text-xs text-[#4A4740]">
                <input
                  type="checkbox"
                  checked={penting}
                  onChange={(e) => setPenting(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-[#D6D3CB]"
                />
                Tandai prioritas penting
              </label>
              <button
                type="submit"
                disabled={sending}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#33312C] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Send className="h-3.5 w-3.5" />
                {sending ? 'Mengirim...' : 'Siarkan Sekarang'}
              </button>
            </div>
          </form>
        )}

        {/* Notification Feed */}
        <div className="flex-1 divide-y divide-[#E7E5E0] overflow-y-auto">
          {notifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
              <Bell className="h-8 w-8 text-[#9E9A90]" />
              <p className="mt-3 text-sm font-medium text-[#1C1B18]">
                Belum ada notifikasi terbaru
              </p>
              <p className="mt-1 text-xs text-[#6B675F]">
                Pembaruan jadwal dari admin sekolah akan muncul otomatis di sini.
              </p>
            </div>
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                className={`px-5 py-4 transition-colors hover:bg-[#FAF9F7] ${
                  n.penting ? 'bg-amber-50/40' : ''
                }`}
              >
                <div className="flex items-center gap-2 text-xs text-[#6B675F]">
                  <span className={n.penting ? 'font-semibold text-amber-800' : 'font-medium text-[#4A4740]'}>
                    {getNotificationTypeLabel(n.tipe)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{n.targetAudience}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{formatWaktuRelatif(n.createdAt)}</span>
                </div>
                <p className="mt-1.5 text-sm font-semibold text-[#1C1B18]">{n.judul}</p>
                <p className="mt-1 text-xs leading-relaxed text-[#4A4740]">{n.pesan}</p>
                {n.activityId && onNavigateToActivity && (
                  <button
                    type="button"
                    onClick={() => {
                      onNavigateToActivity(n.activityId);
                      onClose();
                    }}
                    className="mt-2 text-xs font-medium text-teal-700 hover:underline"
                  >
                    Lihat rincian kegiatan →
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
