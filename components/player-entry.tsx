"use client";

import Image from "next/image";
import { FormEvent, useEffect, useState } from "react";
import {
  DEFAULT_WHATSAPP_PREFIX,
  normalizeWhatsappForSubmit
} from "@/lib/phone";
import type { PoolHostResolution } from "@/lib/pool-host";
import { WhatsappInput } from "@/components/whatsapp-input";

type IdentifiedPlayer = {
  id: string;
  name: string;
  whatsapp: string;
  whatsappFormatted: string;
  poolId: string | null;
  poolName: string | null;
};

type ApiResult<T> = T & {
  error?: string;
  requiresName?: boolean;
};

const PLAYER_STORAGE_KEY = "bolao-d-rosa-do-brassssillll-player";
const SELECTED_POOL_STORAGE_KEY = "bolao-d-rosa-do-brassssillll-pool";
const SWITCH_PLAYER_STORAGE_KEY = "bolao-d-rosa-switch-player";

function LoginBrandMark({ hostPool }: { hostPool: PoolHostResolution }) {
  const isAmigos = hostPool.key === "amigos-sodoido";
  const logoSrc = isAmigos
    ? "/assets/brand/sodoidos/logo/vertical/logo-sodoidos-vertical-v3.png"
    : "/brand/logos/logo_principal.png";
  const logoAlt = isAmigos ? "bet Amigos SóDoidos" : "bet Barão by d. Rosa";

  return (
    <div className="relative h-[8.5rem] w-[8.5rem] max-w-[60vw]">
      <Image
        src={logoSrc}
        alt={logoAlt}
        fill
        priority
        sizes="8.5rem"
        className="object-contain"
      />
    </div>
  );
}

export function PlayerEntry({

  useEffect(() => {
    if (communityName) {
      document.title = `${communityName} | F.L.O.W bets`;
    }
  }, [communityName]);
 hostPool }: { hostPool: PoolHostResolution }) {
  const [name, setName] = useState("");
  const [whatsapp, setWhatsapp] = useState(DEFAULT_WHATSAPP_PREFIX);
  const [pin, setPin] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [needsNameModal, setNeedsNameModal] = useState(false);

  const isPinReady = /^\d{4}$/.test(pin);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const shouldSwitchPlayer =
      params.get("trocar") === "1" ||
      window.sessionStorage.getItem(SWITCH_PLAYER_STORAGE_KEY) === "1";

    if (shouldSwitchPlayer) {
      window.localStorage.removeItem(PLAYER_STORAGE_KEY);
      window.localStorage.removeItem(SELECTED_POOL_STORAGE_KEY);
      window.sessionStorage.removeItem(SWITCH_PLAYER_STORAGE_KEY);
      window.history.replaceState(null, "", "/");
      return;
    }

    const saved = window.localStorage.getItem(PLAYER_STORAGE_KEY);

    if (saved) {
      window.location.href = "/apostas";
    }
  }, []);

  async function identifyPlayer(nameOverride?: string) {
    const response = await fetch("/api/players/identify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: nameOverride ?? "",
        whatsapp: normalizeWhatsappForSubmit(whatsapp),
        pin
      })
    });
    const payload = (await response.json()) as ApiResult<{
      player: IdentifiedPlayer;
      created: boolean;
    }>;

    if (!response.ok) {
      if (payload.requiresName) {
        setNeedsNameModal(true);
        setMessage("");
        return null;
      }

      throw new Error(payload.error ?? "Erro inesperado.");
    }

    return payload;
  }

  async function handleIdentify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsBusy(true);
    setError("");
    setMessage("");

    try {
      const result = await identifyPlayer();

      if (!result) {
        return;
      }

      window.localStorage.setItem(PLAYER_STORAGE_KEY, JSON.stringify(result.player));
      setMessage(result.created ? "Cadastro criado." : "Cadastro localizado.");
      window.location.href = "/apostas";
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Erro ao identificar jogador.");
    } finally {
      setIsBusy(false);
    }
  }

  async function handleRegisterName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsBusy(true);
    setError("");
    setMessage("");

    try {
      const result = await identifyPlayer(name);

      if (!result) {
        return;
      }

      window.localStorage.setItem(PLAYER_STORAGE_KEY, JSON.stringify(result.player));
      setNeedsNameModal(false);
      setMessage("Cadastro criado.");
      window.location.href = "/apostas";
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Erro ao cadastrar.");
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <main
      data-brand={hostPool.key}
      className="login-brand-bg flex min-h-[100svh] items-start px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-24 sm:min-h-screen sm:items-center sm:py-8"
    >
      <section className="mx-auto flex w-full max-w-6xl justify-center sm:min-h-[calc(100vh-3rem)] sm:items-center lg:justify-end">
        <div className="relative w-full max-w-sm rounded-lg border border-canary/80 bg-white p-4 shadow-panel sm:max-w-md sm:bg-white/95 sm:p-7 lg:translate-y-8">
          <div className="pointer-events-none absolute right-4 top-4 z-10 rounded-lg border border-sky-500/25 bg-white/70 px-2 py-1 text-right text-[0.48rem] font-bold uppercase leading-tight tracking-[0.10em] text-sky-700/60 shadow-sm backdrop-blur">
            Made by F.L.O.W<br />since 2025
          </div>

          <div className="text-center">
            <div className="mb-3 flex justify-center">
              {communityLogoUrl ? (
                <img
                  src={communityLogoUrl}
                  alt={communityName ?? hostPool.poolName}
                  className="h-28 w-28 rounded-2xl border border-sky-500/20 bg-white object-contain shadow-sm"
                  onError={(event) => {
                    event.currentTarget.style.display = "none";
                  }}
                />
              ) : (
                <LoginBrandMark hostPool={hostPool} />
              )}
            </div>
            <h1 className="mt-2 text-2xl font-black leading-tight text-ink sm:text-4xl">
              Acesso do palpiteiro
            </h1>
            <p className="mt-2 text-sm font-semibold leading-snug text-coal/70 sm:text-base">
              Informe seu WhatsApp e um PIN de 4 números.
            </p>
            <p className="mt-1 rounded-md border border-canary/45 bg-mist/90 px-3 py-2 text-[11px] font-semibold text-coal/75 whitespace-nowrap overflow-hidden text-ellipsis">
              Se ainda não tiver cadastro, sua conta será criada automaticamente.
            </p>
          </div>

          <form onSubmit={handleIdentify} className="mt-2 grid gap-2 sm:mt-3 sm:gap-3">
            <div className="grid gap-1 text-sm font-semibold text-coal">
              <span>WhatsApp</span>
              <WhatsappInput
                value={whatsapp}
                onValueChange={setWhatsapp}
                required
              />
            </div>
            <label className="grid gap-1 text-sm font-semibold text-coal">
              Senha de 4 números
              <input
                value={pin}
                onChange={(event) =>
                  setPin(event.target.value.replace(/\D/g, "").slice(0, 4))
                }
                placeholder="Ex.: 1234"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="one-time-code"
                type="password"
                maxLength={4}
                className="h-10 rounded-md border border-line px-3 text-base font-normal text-ink outline-none transition focus:border-field focus:ring-2 focus:ring-field/15 sm:h-11 sm:text-sm"
              />
            </label>
            <button
              type="submit"
              disabled={isBusy || !isPinReady}
              className="h-11 rounded-md bg-field px-4 text-base font-semibold text-white transition hover:bg-field/90 disabled:bg-coal/30 sm:h-12"
            >
              Entrar
            </button>
          </form>

          {message ? (
            <p className="mt-4 rounded-md border border-field/20 bg-field/5 px-3 py-2 text-sm font-semibold text-field">
              {message}
            </p>
          ) : null}
          {error ? (
            <p className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">
              {error}
            </p>
          ) : null}
        </div>
      </section>

      {needsNameModal ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="name-dialog-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-ink/45 px-4 py-5 backdrop-blur-sm sm:items-center"
        >
          <form
            onSubmit={handleRegisterName}
            className="w-full max-w-sm rounded-lg border border-line bg-white p-5 shadow-panel"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="name-dialog-title" className="text-lg font-semibold text-ink">
                  Primeiro acesso
                </h2>
                <p className="mt-1 text-sm text-coal/70">
                  Informe como seu nome deve aparecer no bolão.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNeedsNameModal(false)}
                className="flex h-9 w-9 items-center justify-center rounded-md border border-line text-lg font-semibold text-coal transition hover:border-field hover:text-field"
                aria-label="Fechar cadastro"
              >
                ×
              </button>
            </div>

            <label className="mt-4 grid gap-1 text-sm font-semibold text-coal">
              Nome
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                autoFocus
                placeholder="Nome do palpiteiro"
                className="h-11 rounded-md border border-line px-3 text-sm font-normal text-ink outline-none transition focus:border-field focus:ring-2 focus:ring-field/15"
              />
            </label>

            <button
              disabled={isBusy || name.trim().length < 2}
              className="mt-4 h-11 w-full rounded-md bg-field px-4 text-sm font-semibold text-white transition hover:bg-field/90 disabled:bg-coal/30"
            >
              Criar cadastro
            </button>
          </form>
        </div>
      ) : null}

    </main>
  );
}
