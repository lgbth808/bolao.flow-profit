import { PlayerEntry } from "@/components/player-entry";
import { getPoolByHeaders } from "@/lib/pool-host";
import { headers } from "next/headers";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const hostPool = getPoolByHeaders(headers());

  return <PlayerEntry hostPool={hostPool} />;
}
