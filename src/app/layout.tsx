import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "LES ARCHIVES \u2014 Documents professionnels num\u00e9riques",
    template: "%s \u00b7 LES ARCHIVES",
  },
  description:
    "Plateforme de vente et personnalisation de documents professionnels. Cr\u00e9dits en FCFA, acc\u00e8s temporaire ou d\u00e9finitif, PDF personnalis\u00e9s.",
  applicationName: "LES ARCHIVES",
  icons: {
    icon: [{ url: "/favicon.svg", type: "image/svg+xml" }],
    apple: [{ url: "/favicon.svg" }],
  },
  openGraph: {
    title: "LES ARCHIVES",
    description:
      "Documents professionnels num\u00e9riques. Cr\u00e9dits, templates, PDF.",
    siteName: "LES ARCHIVES",
    locale: "fr_FR",
    type: "website",
  },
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
