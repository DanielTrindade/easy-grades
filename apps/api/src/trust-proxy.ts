export type TrustProxy = false | ((address: string, hop: number) => boolean);

// Fastify ignores a bare hop count (it cannot tell a proxy from a direct client), so the count becomes a function.
// "true" used to trust every hop, which behind Cloud Run takes the X-Forwarded-For entries the caller writes; it now
// means one hop, so a service still configured with it keeps working and stops being spoofable. A typo fails the
// boot, because a silent fallback would put every user in the proxy's rate-limit bucket.
export function parseTrustProxy(value: string | undefined): TrustProxy {
  if (value === undefined || value === '' || value === 'false' || value === '0') return false;
  if (value !== 'true' && !/^[1-9]$/.test(value)) throw new Error('TRUST_PROXY must be a hop count from 1 to 9 (Cloud Run: 1).');
  const hops = value === 'true' ? 1 : Number(value);
  return (_address, hop) => hop < hops;
}
