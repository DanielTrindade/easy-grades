export type TrustProxy = boolean | ((address: string, hop: number) => boolean);

/**
 * TRUST_PROXY: a hop count, or "true" to trust every hop. Cloud Run appends the real client address as the last
 * X-Forwarded-For entry and keeps whatever the caller sent before it, so there it must be 1: "true" would take the
 * first entry, which the caller controls, and the per-IP sign-in limits could be dodged. Fastify ignores a bare
 * number (it cannot tell a proxy from a direct client), so the count becomes a function; every request reaches a
 * Cloud Run container through the Google front end, which makes the first hop trustworthy there.
 */
export function parseTrustProxy(value: string | undefined): TrustProxy {
  if (value === 'true') return true;
  if (value === undefined || !/^[1-9]\d?$/.test(value)) return false;
  const hops = Number(value);
  return (_address, hop) => hop < hops;
}
