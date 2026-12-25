"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function VipLogoutButton({ slug }: { slug: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function logout() {
    setLoading(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.push(`/v/${slug}`);
      router.refresh();
      setLoading(false);
    }
  }

  return (
    <button
      type="button"
      onClick={logout}
      disabled={loading}
      className="inline-flex items-center min-h-[40px] px-3 py-2 rounded-lg border border-white/30 text-xs font-medium hover:bg-white/10 disabled:opacity-50"
    >
      {loading ? "…" : "Déconnexion"}
    </button>
  );
}
