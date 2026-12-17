export type TrustProxy = false | ((address: string, hop: number) => boolean);

// Fastify ignores a bare hop count (it cannot tell a proxy from a direct client), so the count becomes a function.
// "true" is refused: behind Cloud Run it trusts the X-Forwarded-For entries the caller writes. A typo fails the boot,
// because a silent fallback would put every user in the proxy's rate-limit bucket.
export function parseTrustProxy(value: string | undefined): TrustProxy {
  if (value === undefined || value === '' || value === 'false' || value === '0') return false;
  if (!/^[1-9]$/.test(value)) throw new Error('TRUST_PROXY must be a hop count from 1 to 9 (Cloud Run: 1).');
  const hops = Number(value);
  return (_address, hop) => hop < hops;
}
