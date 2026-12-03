"use client";

import { useRouter } from "next/navigation";

export function LogoutButton() {
  const router = useRouter();

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
    router.refresh();
  }

  return (
    <button
      onClick={handleLogout}
      className="rounded-full border border-archive-700 bg-archive-900/80 px-3.5 py-1.5 text-xs font-medium text-archive-200 hover:bg-archive-800 hover:text-white transition-colors"
    >
      Déconnexion
    </button>
  );
}
