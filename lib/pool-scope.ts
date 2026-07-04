import { prisma } from "./prisma";
import {
  getHostFromHeaders,
  getPoolByHost,
  isAmigosPoolName,
  poolNameMatchesHost,
  type PoolHostResolution
} from "./pool-host";

type HeaderReader = {
  get(name: string): string | null;
};

const scopedPoolSelect = {
  id: true,
  name: true,
  status: true
} as const;

export async function getDatabasePoolForHost(hostPool: PoolHostResolution) {
  const pools = await prisma.pool.findMany({
    select: scopedPoolSelect,
    orderBy: [{ createdAt: "asc" }, { name: "asc" }]
  });
  const mappedPool = pools.find((pool) =>
    poolNameMatchesHost(pool.name, hostPool)
  );

  if (mappedPool || hostPool.strictPoolMatch) {
    return mappedPool ?? null;
  }

  return pools.find((pool) => !isAmigosPoolName(pool.name)) ?? null;
}

export async function getPoolScopeFromHeaders(headers: HeaderReader) {
  const hostPool = getPoolByHost(getHostFromHeaders(headers));
  const databasePool = await getDatabasePoolForHost(hostPool);

  return {
    hostPool,
    databasePool
  };
}
