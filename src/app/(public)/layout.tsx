import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { getCurrentUser } from "@/lib/auth";

export default async function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  const isVip = Boolean(user?.vipSiteId);

  // VIP : pas de navigation publique (catalogue, tarifs, mon-compte, recharges…)
  if (isVip) {
    return (
      <div className="min-h-screen flex flex-col bg-archive-50">
        <main id="contenu-principal" className="flex-1" tabIndex={-1}>
          {children}
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      <main id="contenu-principal" className="flex-1" tabIndex={-1}>
        {children}
      </main>
      <Footer />
    </div>
  );
}
