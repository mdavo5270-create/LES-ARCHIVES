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
      className="text-xs underline text-archive-300 hover:text-white disabled:opacity-50"
    >
      {loading ? "…" : "Déconnexion"}
    </button>
  );
}
