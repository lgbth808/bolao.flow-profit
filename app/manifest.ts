import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { getPoolByHeaders } from "@/lib/pool-host";

export default function manifest(): MetadataRoute.Manifest {
  const hostPool = getPoolByHeaders(headers());
  const isAmigos = hostPool.key === "amigos-sodoido";
  const iconUrl = isAmigos ? "/favicon.ico" : "/brand/icones/favicon.png";
  const largeIconUrl = isAmigos ? "/favicon.ico" : "/brand/logos/logo_simbolo.png";

  return {
    name: hostPool.displayName,
    short_name: hostPool.metadataShortName,
    description: hostPool.metadataDescription,
    start_url: "/",
    display: "standalone",
    background_color: "#FFF0D6",
    theme_color: "#0F3D2E",
    icons: [
      {
        src: iconUrl,
        sizes: "192x192",
        type: isAmigos ? "image/svg+xml" : "image/png"
      },
      {
        src: largeIconUrl,
        sizes: "512x512",
        type: isAmigos ? "image/svg+xml" : "image/png"
      }
    ]
  };
}
