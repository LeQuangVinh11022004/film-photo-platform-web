"use client";

import { useEffect, useRef, useState } from "react";
import { Bell } from "lucide-react";
import {
  getNotifications,
  getUnreadNotificationCount,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationPage,
} from "@/features/notification/api";
import { formatVietnamDateTime } from "@/shared/utils/scheduleTimezone";

const labels = {
  en: {
    title: "Notifications", unread: "unread", markAll: "Mark all as read",
    markRead: "Mark as read", empty: "No notifications yet.", loading: "Loading notifications...",
    error: "Could not update notifications. Please try again.", retry: "Try again",
    previous: "Previous", next: "Next", page: "Page",
  },
  vi: {
    title: "Thông báo", unread: "chưa đọc", markAll: "Đánh dấu tất cả đã đọc",
    markRead: "Đánh dấu đã đọc", empty: "Chưa có thông báo.", loading: "Đang tải thông báo...",
    error: "Không thể cập nhật thông báo. Vui lòng thử lại.", retry: "Thử lại",
    previous: "Trước", next: "Tiếp", page: "Trang",
  },
} as const;

export function NotificationInbox({ locale }: { locale: "en" | "vi" }) {
  const text = labels[locale];
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<NotificationPage | null>(null);
  const [unread, setUnread] = useState<number | null>(null);
  const [error, setError] = useState(false);
  const [actionError, setActionError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const requestId = useRef(0);
  const mutationPending = useRef(false);

  useEffect(() => {
    if (busy) return;
    let active = true;
    async function refresh() {
      if (document.visibilityState !== "visible") return;
      if (!navigator.onLine) {
        setError(true);
        return;
      }
      const currentRequest = ++requestId.current;
      try {
        if (open) {
          const result = await getNotifications(page);
          if (!active || currentRequest !== requestId.current) return;
          setData(result);
          setUnread(result.unreadCount);
        } else {
          const count = await getUnreadNotificationCount();
          if (!active || currentRequest !== requestId.current) return;
          setUnread(count);
        }
        setError(false);
      } catch (reason) {
        if (!active || currentRequest !== requestId.current) return;
        console.error("Could not fetch notifications.", reason);
        setError(true);
      }
    }

    void refresh();
    const timer = window.setInterval(() => void refresh(), 45_000);
    const onVisible = () => { if (document.visibilityState === "visible") void refresh(); };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", refresh);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", refresh);
    };
  }, [open, page, busy, revision]);

  async function markRead(id?: string) {
    if (mutationPending.current) return;
    mutationPending.current = true;
    requestId.current += 1;
    setActionError(false);
    setBusy(true);
    try {
      if (id) await markNotificationRead(id);
      else await markAllNotificationsRead();
      setError(false);
      setRevision((value) => value + 1);
    } catch (reason) {
      console.error("Could not mark notifications as read.", reason);
      setActionError(true);
    } finally {
      mutationPending.current = false;
      setBusy(false);
    }
  }

  function changePage(nextPage: number) {
    setData(null);
    setPage(nextPage);
  }

  return (
    <div className="relative shrink-0" onKeyDown={(event) => { if (event.key === "Escape") setOpen(false); }} onBlur={(event) => { if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
      <button type="button" aria-label={`${text.title}${unread === null ? "" : ` (${unread} ${text.unread})`}`} aria-expanded={open} aria-controls="notification-inbox" title={text.title} onClick={() => { setOpen((value) => !value); }} className="relative flex h-9 w-9 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-500">
        <Bell size={19} aria-hidden="true" />
        {unread !== null && unread > 0 && <span aria-hidden="true" className="absolute -right-1 -top-1 min-w-4 rounded-full bg-rose-700 px-1 text-center text-[10px] font-semibold leading-4 text-white">{unread > 99 ? "99+" : unread}</span>}
        {(error || actionError) && <span aria-hidden="true" className="absolute bottom-0 right-0 h-2 w-2 rounded-full bg-amber-500" />}
      </button>
      {open && (
        <section id="notification-inbox" aria-label={text.title} className="fixed inset-x-2 top-20 z-50 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg sm:absolute sm:inset-x-auto sm:right-0 sm:top-11 sm:w-96">
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 p-3">
            <h2 className="font-semibold text-slate-900">{text.title}</h2>
            <button type="button" disabled={busy || !unread} onClick={() => void markRead()} className="text-right text-xs font-medium text-slate-600 hover:underline disabled:opacity-50">{text.markAll}</button>
          </div>
          {error && <div role="alert" className="flex items-center justify-between gap-2 border-b border-slate-200 p-3 text-xs text-rose-700"><span>{text.error}</span><button type="button" onClick={() => setRevision((value) => value + 1)} className="shrink-0 underline">{text.retry}</button></div>}
          {actionError && <p role="alert" className="border-b border-slate-200 p-3 text-xs text-rose-700">{text.error}</p>}
          <div className="max-h-[min(60vh,28rem)] overflow-y-auto" aria-busy={busy}>
            {!data && !error && <p className="p-4 text-sm text-slate-500">{text.loading}</p>}
            {data && data.items.length === 0 && <p className="p-4 text-sm text-slate-500">{text.empty}</p>}
            {data?.items.map((item) => (
              <article key={item.notificationId} className={`border-b border-slate-100 p-3 ${item.isRead ? "bg-white" : "bg-slate-50"}`}>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900">{item.title}</h3>
                  {!item.isRead && <button type="button" disabled={busy} onClick={() => void markRead(item.notificationId)} className="shrink-0 text-xs font-medium text-slate-600 hover:underline disabled:opacity-50">{text.markRead}</button>}
                </div>
                <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-600">{item.message}</p>
                <time dateTime={item.createdAt} className="mt-1 block text-xs text-slate-500">{formatVietnamDateTime(item.createdAt, locale === "vi" ? "vi-VN" : "en-US", { dateStyle: "medium", timeStyle: "short" })}</time>
              </article>
            ))}
          </div>
          {data && data.totalPages > 1 && <div className="flex items-center justify-between gap-2 p-3 text-xs text-slate-600">
            <button type="button" disabled={busy || page <= 1} onClick={() => changePage(page - 1)} className="hover:underline disabled:opacity-50">{text.previous}</button>
            <span>{text.page} {page} / {data.totalPages}</span>
            <button type="button" disabled={busy || page >= data.totalPages} onClick={() => changePage(page + 1)} className="hover:underline disabled:opacity-50">{text.next}</button>
          </div>}
        </section>
      )}
    </div>
  );
}
