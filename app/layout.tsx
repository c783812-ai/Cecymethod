import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

// Las letras van dentro de la página (no se descargan de Google al publicar), así una falla de red no rompe la publicación.
const outfit = localFont({ src: "./fonts/outfit.woff2", weight: "100 900", variable: "--font-outfit", display: "swap" });
const dmsans = localFont({ src: "./fonts/dm-sans.woff2", weight: "100 1000", variable: "--font-dmsans", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL("https://cecymethod.com"),
  // La tarjeta con foto que sale al compartir el link en WhatsApp, Instagram o Facebook.
  openGraph: { siteName: "Cecy Method", locale: "es_MX", type: "website", images: [{ url: "/cecilia-hero.jpg", alt: "Cecilia Rivera, nutrióloga" }] },
  title: "Cecilia Rivera · Nutrióloga",
  description: "Nutrición basada en tus análisis de sangre, para latinas que viven lejos de casa.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon.png", apple: "/apple-icon.png" },
  appleWebApp: { capable: true, title: "Cecy Method", statusBarStyle: "default" },
};
export const viewport: Viewport = { themeColor: "#1D2849", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${outfit.variable} ${dmsans.variable}`}>
      <body>{children}</body>
    </html>
  );
}
