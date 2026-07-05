import type { Metadata } from "next";
import { headers } from "next/headers";

import { PlayerEntry } from "@/components/player-entry";
import { getPublicPoolData } from "@/lib/pool-data";
import { getPoolByHeaders } from "@/lib/pool-host";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

function normalize(value: string) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

async function getLoginBranding() {
  const hostPool = getPoolByHeaders(headers());
  const data = await getPublicPoolData(undefined, { hostPool });

  let selectedPool: { id: string; name: string; logoUrl: string | null } | null =
    data.pools.find((pool) => pool.id === data.selectedPoolId) ??
    data.pools[0] ??
    null;

  if (!selectedPool) {
    const pools = await prisma.pool.findMany({
      select: {
        id: true,
        name: true,
        logoUrl: true
      }
    });

    selectedPool =
      hostPool.key === "amigos-sodoido"
        ? pools.find((pool) => normalize(pool.name).includes("amigos")) ?? null
        : pools.find((pool) => normalize(pool.name).includes("barao")) ?? pools[0] ?? null;
  }

  return { hostPool, selectedPool };
}

export async function generateMetadata(): Promise<Metadata> {
  const { hostPool, selectedPool } = await getLoginBranding();

  return {
    title: `${selectedPool?.name ?? hostPool.displayName} | F.L.O.W bets`
  };
}

export default async function HomePage() {
  const { hostPool, selectedPool } = await getLoginBranding();

  return (
    <PlayerEntry
      hostPool={hostPool}
      communityLogoUrl={selectedPool?.logoUrl ?? null}
      communityName={selectedPool?.name ?? hostPool.displayName}
    />
  );
}
