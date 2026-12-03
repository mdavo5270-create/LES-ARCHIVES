import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "LES ARCHIVES — Documents professionnels numériques",
  description:
    "Plateforme de vente et personnalisation de templates de documents professionnels. Achetez des crédits, personnalisez et générez vos PDF.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="fr">
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
