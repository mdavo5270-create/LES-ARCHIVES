import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-sans",
});

export const metadata: Metadata = {
  title: {
    default: "LES ARCHIVES — Documents professionnels numériques",
    template: "%s · LES ARCHIVES",
  },
  description:
    "Plateforme de documents professionnels. Crédits en FCFA, modèles à personnaliser, PDF prêts à imprimer. Sans abonnement.",
  applicationName: "LES ARCHIVES",
  icons: {
    icon: [{ url: "/favicon.svg", type: "image/svg+xml" }],
    apple: [{ url: "/favicon.svg" }],
  },
  openGraph: {
    title: "LES ARCHIVES",
    description:
      "Documents professionnels numériques. Crédits, modèles, PDF personnalisés.",
    siteName: "LES ARCHIVES",
    locale: "fr_FR",
    type: "website",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f8f7f4" },
    { media: "(prefers-color-scheme: dark)", color: "#2c221c" },
  ],
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="fr" className={inter.variable}>
      <body className={`${inter.className} min-h-screen antialiased`}>
        <a href="#contenu-principal" className="skip-link">
          Aller au contenu principal
        </a>
        {children}
      </body>
    </html>
  );
}
