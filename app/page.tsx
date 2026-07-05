import { PlayerEntry } from "@/components/player-entry";
import { getPoolByHeaders } from "@/lib/pool-host";
import { getPublicPoolData } from "@/lib/pool-data";
import { headers } from "next/headers";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const hostPool = getPoolByHeaders(headers());
  const data = await getPublicPoolData(undefined, { hostPool });

  const selectedPool =
    data.pools.find((pool) => pool.id === data.selectedPoolId) ?? data.pools[0] ?? null;

  return (
    <PlayerEntry
      hostPool={hostPool}
      communityLogoUrl={selectedPool?.logoUrl ?? null}
      communityName={selectedPool?.name ?? null}
    />
  );
}
