export type PoolDomainKey = "familia-silva" | "amigos-sodoido";

export type PoolHostResolution = {
  key: PoolDomainKey;
  canonicalHost: string;
  siteUrl: string;
  poolName: string;
  poolAliases: readonly string[];
  displayName: string;
  loginEyebrow: string;
  metadataTitle: string;
  metadataDescription: string;
  metadataShortName: string;
  strictPoolMatch: boolean;
};

type HeaderReader = {
  get(name: string): string | null;
};

export const FAMILY_POOL_NAME = "Família Silva e agregados";
export const AMIGOS_POOL_NAME = "Amigos SóDoido";

const FAMILY_POOL_ALIASES = [
  FAMILY_POOL_NAME,
  "Bolão da d. Rosa do BRAASSSSSIIILLLLLLL"
] as const;

const AMIGOS_POOL_ALIASES = [AMIGOS_POOL_NAME] as const;

const FAMILY_HOST_POOL: PoolHostResolution = {
  key: "familia-silva",
  canonicalHost: "bolao.flow-profit.com",
  siteUrl: "https://bolao.flow-profit.com",
  poolName: FAMILY_POOL_NAME,
  poolAliases: FAMILY_POOL_ALIASES,
  displayName: "Bet Barão by d. Rosa",
  loginEyebrow: "Família Silva, agregados e amigos",
  metadataTitle: "Bet Barão by d. Rosa",
  metadataDescription: "O bolão da família Silva, agregados e amigos.",
  metadataShortName: "Bet Barão",
  strictPoolMatch: false
};

const AMIGOS_HOST_POOL: PoolHostResolution = {
  key: "amigos-sodoido",
  canonicalHost: "bolaoamigos.flow-profit.com",
  siteUrl: "https://bolaoamigos.flow-profit.com",
  poolName: AMIGOS_POOL_NAME,
  poolAliases: AMIGOS_POOL_ALIASES,
  displayName: AMIGOS_POOL_NAME,
  loginEyebrow: AMIGOS_POOL_NAME,
  metadataTitle: AMIGOS_POOL_NAME,
  metadataDescription: "Bolão Amigos SóDoido.",
  metadataShortName: "SóDoido",
  strictPoolMatch: true
};

const POOL_BY_HOSTNAME = new Map<string, PoolHostResolution>([
  ["bolao.flow-profit.com", FAMILY_HOST_POOL],
  ["www.bolao.flow-profit.com", FAMILY_HOST_POOL],
  ["bolaoamigos.flow-profit.com", AMIGOS_HOST_POOL],
  ["www.bolaoamigos.flow-profit.com", AMIGOS_HOST_POOL],
  ["localhost", FAMILY_HOST_POOL],
  ["127.0.0.1", FAMILY_HOST_POOL],
  ["0.0.0.0", FAMILY_HOST_POOL],
  ["::1", FAMILY_HOST_POOL]
]);

function normalizePoolName(value: string) {
  return value.trim().toLocaleLowerCase("pt-BR");
}

export function normalizeRequestHost(host?: string | null) {
  const firstHost = host?.split(",")[0]?.trim();

  if (!firstHost) {
    return "";
  }

  const withoutProtocol = firstHost
    .replace(/^[a-z][a-z0-9+.-]*:\/\//i, "")
    .split("/")[0]
    .trim();

  if (withoutProtocol.startsWith("[")) {
    const endIndex = withoutProtocol.indexOf("]");

    return withoutProtocol
      .slice(1, endIndex === -1 ? undefined : endIndex)
      .toLocaleLowerCase("en-US");
  }

  return withoutProtocol
    .replace(/:\d+$/, "")
    .replace(/\.$/, "")
    .toLocaleLowerCase("en-US");
}

export function getHostFromHeaders(headers: HeaderReader) {
  return headers.get("x-forwarded-host") ?? headers.get("host") ?? "";
}

export function getPoolByHost(host?: string | null): PoolHostResolution {
  const normalizedHost = normalizeRequestHost(host);

  return POOL_BY_HOSTNAME.get(normalizedHost) ?? FAMILY_HOST_POOL;
}

export function getPoolByHeaders(headers: HeaderReader) {
  return getPoolByHost(getHostFromHeaders(headers));
}

export function poolNameMatchesHost(
  poolName: string | null | undefined,
  hostPool: PoolHostResolution
) {
  if (!poolName) {
    return false;
  }

  const normalized = normalizePoolName(poolName);

  return hostPool.poolAliases.some(
    (alias) => normalizePoolName(alias) === normalized
  );
}

export function getPoolHostByPoolName(poolName: string | null | undefined) {
  if (poolNameMatchesHost(poolName, AMIGOS_HOST_POOL)) {
    return AMIGOS_HOST_POOL;
  }

  if (poolNameMatchesHost(poolName, FAMILY_HOST_POOL)) {
    return FAMILY_HOST_POOL;
  }

  return null;
}

export function getSiteUrlForPoolName(poolName: string | null | undefined) {
  return getPoolHostByPoolName(poolName)?.siteUrl ?? FAMILY_HOST_POOL.siteUrl;
}

export function getWhatsappBrandForPoolName(
  poolName: string | null | undefined
) {
  return getPoolHostByPoolName(poolName)?.displayName ?? FAMILY_HOST_POOL.displayName;
}

export function isAmigosPoolName(poolName: string | null | undefined) {
  return poolNameMatchesHost(poolName, AMIGOS_HOST_POOL);
}
