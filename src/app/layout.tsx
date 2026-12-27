import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Outil DIM · Référentiels & PMSI SMR 2026",
  description:
    "Outil d'aide au codage pour médecins DIM : référentiels, arborescence ClaML, règles MCO/HAD, SMR, PSY et vérificateur d'exclusions CMA.",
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
