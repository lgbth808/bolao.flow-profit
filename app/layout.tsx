import type { Metadata } from "next";
import { headers } from "next/headers";
import { getPoolByHeaders } from "@/lib/pool-host";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const hostPool = getPoolByHeaders(headers());
  const isAmigos = hostPool.key === "amigos-sodoido";
  const iconUrl = isAmigos ? "/favicon.ico" : "/brand/icones/favicon.png";
  const largeIconUrl = isAmigos ? "/favicon.ico" : "/brand/logos/logo_simbolo.png";

  return {
    metadataBase: new URL(hostPool.siteUrl),
    applicationName: hostPool.displayName,
    title: hostPool.metadataTitle,
    description: hostPool.metadataDescription,
    icons: {
      icon: [
        { url: iconUrl, type: isAmigos ? "image/svg+xml" : "image/png" },
        { url: largeIconUrl, type: isAmigos ? "image/svg+xml" : "image/png" }
      ],
      apple: [{ url: largeIconUrl, type: isAmigos ? "image/svg+xml" : "image/png" }],
      shortcut: iconUrl
    },
    manifest: "/manifest.webmanifest",
    openGraph: {
      title: hostPool.metadataTitle,
      description: hostPool.metadataDescription,
      url: hostPool.siteUrl,
      siteName: hostPool.displayName,
      images: [
        {
          url: "/brand/og_image.png",
          width: 1200,
          height: 630,
          alt: `${hostPool.displayName}, bolão Copa 2026`
        }
      ],
      locale: "pt_BR",
      type: "website"
    },
    twitter: {
      card: "summary_large_image",
      title: hostPool.metadataTitle,
      description: hostPool.metadataDescription,
      images: ["/brand/og_image.png"]
    },
    appleWebApp: {
      title: hostPool.metadataShortName,
      capable: true
    }
  };
}

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
