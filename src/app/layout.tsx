import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

function resolveSiteUrl(): string {
  const raw =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim() ||
    "https://evolu-shalom.vercel.app";
  const withProtocol = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  return withProtocol.replace(/\/+$/, "");
}

const SITE_URL = resolveSiteUrl();
const OG_IMAGE_URL = `${SITE_URL}/images/og-creciendo-contigo.jpg`;
const OG_TITLE = "Creciendo Contigo — Tu crecimiento comienza aquí.";
const OG_DESCRIPTION =
  "Un espacio diseñado para descubrir tu potencial, fortalecer tus habilidades y desarrollar las competencias que te llevarán al siguiente nivel profesional.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "EVOLU | Gestión del Talento — Shalom Empresarial",
  description:
    "Plataforma interna de Gestión del Talento, People Analytics y Movilidad Interna de Shalom Empresarial.",
  openGraph: {
    type: "website",
    locale: "es_PE",
    url: SITE_URL,
    siteName: "Shalom | Capacitación y Desarrollo",
    title: OG_TITLE,
    description: OG_DESCRIPTION,
    images: [
      {
        url: OG_IMAGE_URL,
        secureUrl: OG_IMAGE_URL,
        width: 1200,
        height: 630,
        type: "image/jpeg",
        alt: "Shalom Capacitación y Desarrollo - Creciendo Contigo",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: OG_TITLE,
    description: OG_DESCRIPTION,
    images: [OG_IMAGE_URL],
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
