import { getHostFromHeaders, getPoolByHost } from "@/lib/pool-host";

export function GET(request: Request) {
  const hostPool = getPoolByHost(getHostFromHeaders(request.headers));

  if (hostPool.key === "amigos-sodoido") {
    return new Response(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="14" fill="#0F3D2E"/>
  <circle cx="32" cy="32" r="22" fill="#F2C230"/>
  <text x="32" y="39" text-anchor="middle" font-family="Arial, sans-serif" font-size="22" font-weight="800" fill="#0F3D2E">AS</text>
</svg>`,
      {
        headers: {
          "Content-Type": "image/svg+xml",
          "Cache-Control": "public, max-age=3600"
        }
      }
    );
  }

  return Response.redirect(new URL("/brand/icones/favicon.png", request.url), 307);
}
