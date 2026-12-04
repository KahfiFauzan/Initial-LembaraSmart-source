import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../../shared/api";
import "./NotificationBell.css";

type Notice = {
  id: number;
  loan_id: number | null;
  kind: string;
  title: string;
  body: string;
  created_at: number;
  read_at: number | null;
};
type NoticePayload = { success: boolean; data?: Notice[]; unread?: number };
const timestamp = (ms: number) => new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta",
}).format(new Date(ms));

export default function NotificationBell({ userId, onViewLoan }: { userId: number; onViewLoan: (loanId: number) => void }) {
  const root = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Notice[]>([]);
  const [unread, setUnread] = useState(0);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const reload = useCallback(async () => {
    try {
      const response = await api<Notice[]>("/api/notifications") as NoticePayload;
      setItems(response.data ?? []);
      setUnread(response.unread ?? 0);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    setOpen(false);
    setItems([]);
    setUnread(0);
    void reload();
    const refresh = () => void reload();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void reload();
    }, 15_000);
    window.addEventListener("ls-notifications-updated", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("ls-notifications-updated", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [userId, reload]);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (root.current && !root.current.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  const readAll = async () => {
    if (busy || unread === 0) return;
    setBusy(true);
    try {
      await api("/api/notifications/read-all", { method: "PATCH" });
      await reload();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const markRead = async (item: Notice) => {
    if (item.read_at) return;
    try {
      await api(`/api/notifications/${item.id}/read`, { method: "PATCH" });
      await reload();
    } catch {
      setFailed(true);
    }
  };

  const openNotice = async (item: Notice) => {
    if (!item.read_at) await markRead(item);
    if (item.loan_id !== null) {
      setOpen(false);
      onViewLoan(item.loan_id);
    }
  };

  return (
    <div ref={root} className="notice-root">
      <button type="button" className="notice-bell" aria-label={`Notifikasi${unread ? `, ${unread} belum dibaca` : ""}`} aria-haspopup="true" aria-expanded={open}
        onClick={() => { setOpen((value) => !value); void reload(); }}>
        <svg xmlns="http://www.w3.org/2000/svg" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>
        </svg>
        {unread > 0 && <span className="notice-count">{unread > 9 ? "9+" : unread}</span>}
      </button>
      {open && <section className="notice-popover" aria-label="Daftar notifikasi">
        <div className="notice-top">
          <img src="/lembarasmart-app-icon.png" alt="" className="notice-brand" />
          <div className="notice-heading"><strong>Notifikasi</strong><small>LembaraSmart</small></div>
          {unread > 0 && <button className="notice-read-all" type="button" disabled={busy} onClick={() => void readAll()}>Tandai dibaca</button>}
        </div>
        <div className="notice-list">
          {failed && <p className="notice-empty">Belum dapat memuat notifikasi. Pastikan migrasi database sudah dijalankan.</p>}
          {!failed && items.length === 0 && <p className="notice-empty">Belum ada notifikasi baru. Pengajuan dan aktivitas buku akan muncul di sini.</p>}
          {!failed && items.map((item) => <button type="button" key={item.id} onClick={() => void openNotice(item)} className={`notice-item ${!item.read_at ? "notice-unread" : ""}`}>
            <span className="notice-item-marker" aria-hidden="true" />
            <span className="notice-item-content"><strong>{item.title}</strong><span>{item.body}</span><small>{timestamp(item.created_at)}</small>{item.loan_id !== null && <small className="notice-link">Lihat pengajuan / transaksi →</small>}</span>
          </button>)}
        </div>
      </section>}
    </div>
  );
}
