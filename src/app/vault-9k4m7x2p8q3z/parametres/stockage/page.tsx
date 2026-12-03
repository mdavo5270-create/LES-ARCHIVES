import { readdir, stat } from "fs/promises";
import path from "path";
import { redirect } from "next/navigation";
import { requireAdminPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

async function dirStats(dirPath: string): Promise<{ files: number; bytes: number }> {
  try {
    const entries = await readdir(dirPath, { withFileTypes: true });
    let files = 0;
    let bytes = 0;
    for (const entry of entries) {
      if (entry.isFile() && entry.name !== ".gitkeep") {
        const s = await stat(path.join(dirPath, entry.name));
        files++;
        bytes += s.size;
      }
    }
    return { files, bytes };
  } catch {
    return { files: 0, bytes: 0 };
  }
}

export default async function AdminStockagePage() {
  const admin = await requireAdminPermission("backups.manage");
  if (!admin) redirect("/vault-9k4m7x2p8q3z");

  const storageRoot = path.resolve(process.cwd(), "storage");
  const [templatesDir, documentsDir, proofsDir, imagesDir, dbCounts] =
    await Promise.all([
      dirStats(path.join(storageRoot, "templates")),
      dirStats(path.join(storageRoot, "documents")),
      dirStats(path.join(storageRoot, "proofs")),
      dirStats(path.join(storageRoot, "images")),
      Promise.all([
        prisma.template.count(),
        prisma.generatedDocument.count(),
        prisma.recharge.count({ where: { proofUrl: { not: null } } }),
      ]),
    ]);

  const supabaseEnabled = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY)
  );

  const folders = [
    { name: "Templates originaux (privé)", ...templatesDir, db: `${dbCounts[0]} modèles` },
    { name: "Documents PDF générés (privé)", ...documentsDir, db: `${dbCounts[1]} PDF` },
    { name: "Preuves de paiement (privé)", ...proofsDir, db: `${dbCounts[2]} preuves` },
    { name: "Images de présentation", ...imagesDir, db: "Public / API" },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-serif text-slate-900">Stockage &amp; Sauvegardes</h1>
        <p className="text-xs text-slate-500 mt-1">
          Mode actif :{" "}
          <strong>
            {supabaseEnabled
              ? "Supabase Storage (buckets privés + local fallback)"
              : "Stockage privé local (./storage/)"}
          </strong>
        </p>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {folders.map((f) => (
          <div
            key={f.name}
            className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm"
          >
            <p className="text-xs text-slate-500">{f.name}</p>
            <p className="text-xl font-bold text-slate-900 mt-1">
              {(f.bytes / 1024).toFixed(1)} Ko
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {f.files} fichier(s) local · {f.db}
            </p>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-6 flex flex-wrap items-center justify-between gap-4 shadow-sm">
        <div>
          <h2 className="font-semibold text-base text-slate-900">
            Sauvegarde de la base de données
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Exporte un snapshot JSON sécurisé (utilisateurs sans mots de passe, templates, catégories, achats, transactions, paramètres). Action journalisée.
          </p>
        </div>
        <a
          href="/api/admin/backup"
          className="px-5 py-2.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
        >
          Télécharger une sauvegarde JSON
        </a>
      </div>
    </div>
  );
}
