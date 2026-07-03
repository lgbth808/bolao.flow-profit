import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { getPoolByHeaders } from "@/lib/pool-host";

export default function manifest(): MetadataRoute.Manifest {
  const hostPool = getPoolByHeaders(headers());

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
        src: "/brand/icones/favicon.png",
        sizes: "192x192",
        type: "image/png"
      },
      {
        src: "/brand/logos/logo_simbolo.png",
        sizes: "512x512",
        type: "image/png"
      }
    ]
  };
}
