"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  link: string | null;
  isRead: boolean;
  createdAt: string;
}

export function NotificationsClient({
  initialNotifications,
}: {
  initialNotifications: NotificationItem[];
}) {
  const router = useRouter();
  const [items, setItems] = useState(initialNotifications);
  const [loading, setLoading] = useState(false);

  async function markAllRead() {
    setLoading(true);
    try {
      await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  async function markOneRead(id: string) {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
    router.refresh();
  }

  const unreadCount = items.filter((n) => !n.isRead).length;

  return (
    <div>
      {unreadCount > 0 && (
        <div className="flex justify-end mb-4">
          <button
            onClick={markAllRead}
            disabled={loading}
            className="btn-secondary text-xs py-1.5 px-3"
          >
            Tout marquer comme lu ({unreadCount})
          </button>
        </div>
      )}

      {items.length === 0 ? (
        <div className="card p-8 text-center text-archive-500">
          Aucune notification pour le moment.
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((n) => (
            <div
              key={n.id}
              className={`card p-4 transition ${
                n.isRead ? "bg-white" : "bg-archive-50 border-gold-400"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    {!n.isRead && (
                      <span className="w-2 h-2 rounded-full bg-gold-500 inline-block" />
                    )}
                    <p className="font-semibold text-sm">{n.title}</p>
                  </div>
                  <p className="text-sm text-archive-700 mt-1">{n.message}</p>
                  <p className="text-xs text-archive-400 mt-2">
                    {new Date(n.createdAt).toLocaleString("fr-FR")}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {n.link && (
                    <Link
                      href={n.link}
                      onClick={() => !n.isRead && markOneRead(n.id)}
                      className="btn-secondary text-xs py-1 px-2.5"
                    >
                      Ouvrir
                    </Link>
                  )}
                  {!n.isRead && (
                    <button
                      onClick={() => markOneRead(n.id)}
                      className="text-xs text-archive-500 underline"
                    >
                      Lu
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
