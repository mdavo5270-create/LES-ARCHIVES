import { getCurrentAdmin } from "@/lib/auth";
import { ADMIN_ROLE_LABELS, getEffectivePermissions } from "@/lib/permissions";
import { AdminShell } from "@/components/admin/AdminShell";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const admin = await getCurrentAdmin();

  if (!admin) {
    return <div className="min-h-screen bg-slate-950">{children}</div>;
  }

  const permissions = Array.from(
    getEffectivePermissions(admin.adminRole, admin.permissions)
  );

  return (
    <AdminShell
      admin={{
        identifier: admin.identifier,
        firstName: admin.firstName,
        lastName: admin.lastName,
        adminRoleLabel: ADMIN_ROLE_LABELS[admin.adminRole] || "Administrateur",
        twoFactorEnabled: admin.twoFactorEnabled,
        permissions,
      }}
    >
      {children}
    </AdminShell>
  );
}
