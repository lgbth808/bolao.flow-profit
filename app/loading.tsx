import Image from "next/image";
import { headers } from "next/headers";
import { getPoolByHeaders } from "@/lib/pool-host";

export default function Loading() {
  const hostPool = getPoolByHeaders(headers());
  const isAmigos = hostPool.key === "amigos-sodoido";

  return (
    <main
      data-brand={hostPool.key}
      className="login-brand-bg flex min-h-screen items-center justify-center px-4"
    >
      <div className="rounded-lg border border-canary/70 bg-white/95 px-6 py-5 text-center shadow-panel backdrop-blur">
        {isAmigos ? (
          <div className="mx-auto flex h-16 w-44 flex-col items-center justify-center rounded-lg border border-canary/70 bg-white text-center">
            <span className="text-[0.7rem] font-black uppercase text-field">
              Bolão
            </span>
            <span className="text-lg font-black leading-tight text-ink">
              Amigos SóDoido
            </span>
          </div>
        ) : (
          <Image
            src="/brand/logos/logo_texto.png"
            alt="Bet Barão by d. Rosa"
            width={180}
            height={64}
            className="mx-auto h-12 w-auto object-contain"
            priority
          />
        )}
        <p className="mt-3 text-sm font-semibold text-coal/70">Carregando...</p>
      </div>
    </main>
  );
}
