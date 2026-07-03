import { PublicPool } from "@/components/public-pool";
import { getPublicPoolData } from "@/lib/pool-data";
import { getPoolByHeaders } from "@/lib/pool-host";
import { headers } from "next/headers";

export const dynamic = "force-dynamic";

export default async function BetsPage({
  searchParams
}: {
  searchParams?: { poolId?: string };
}) {
  const hostPool = getPoolByHeaders(headers());
  const data = await getPublicPoolData(undefined, {
    hostPool,
    poolId: searchParams?.poolId
  });

  return <PublicPool initialData={data} />;
}
