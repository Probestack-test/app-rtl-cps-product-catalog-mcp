import { createHash, timingSafeEqual } from 'node:crypto';

/** What ForgeSphere found for this server to call its own API with. */
export interface UpstreamCredential {
  source?: string; label?: string; apiKey?: string; clientId?: string; clientSecret?: string;
  scopes?: string[]; tokenUrl?: string;
}
interface Snapshot { keys: Buffer[]; upstream?: UpstreamCredential; fetchedAt: number; ttlMs: number }

const url = process.env.FORGESPHERE_CREDENTIALS_URL ?? '';
const clientId = process.env.FORGESPHERE_RUNTIME_CLIENT_ID ?? '';
const clientSecret = process.env.FORGESPHERE_RUNTIME_CLIENT_SECRET ?? '';
const STALE_GRACE_MS = 60_000;
/** True when the deployment gave this server a ForgeSphere runtime identity. */
export const managed = Boolean(url && clientId && clientSecret);

let snapshot: Snapshot | undefined;
let loading: Promise<Snapshot> | undefined;
let lastForcedAt = 0;

function digest(value: string): Buffer { return createHash('sha256').update(value).digest(); }

async function fetchSnapshot(): Promise<Snapshot> {
  const response = await fetch(url, {
    headers: { authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`,
      accept: 'application/json' },
    signal: AbortSignal.timeout(Number(process.env.FORGESPHERE_CREDENTIALS_TIMEOUT_MS ?? 5000)) });
  if (!response.ok) throw new Error(`ForgeSphere credentials answered ${response.status}`);
  const body = await response.json() as { accessKeys?: { sha256?: string[] }; upstream?: UpstreamCredential | null;
    cacheSeconds?: number };
  const keys = (body.accessKeys?.sha256 ?? []).filter(v => /^[0-9a-f]{64}$/.test(v)).map(v => Buffer.from(v, 'hex'));
  return { keys, upstream: body.upstream ?? undefined, fetchedAt: Date.now(),
    ttlMs: Math.max(0, Math.min(Number(body.cacheSeconds ?? 5), 60)) * 1000 };
}

async function current(force: boolean): Promise<Snapshot> {
  if (!managed) throw new Error('No ForgeSphere runtime identity is configured');
  const now = Date.now();
  if (snapshot && !force && now - snapshot.fetchedAt < snapshot.ttlMs) return snapshot;
  if (force) {
    // at most one forced refresh a second: a caller inside that second waits for the next one
    const wait = lastForcedAt + 1000 - now;
    if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait));
    if (snapshot && snapshot.fetchedAt >= now) return snapshot;
    if (!loading) lastForcedAt = Date.now();
  }
  loading ??= fetchSnapshot().finally(() => { loading = undefined; });
  try {
    snapshot = await loading;
  } catch (error) {
    if (!snapshot || now - snapshot.fetchedAt > snapshot.ttlMs + STALE_GRACE_MS) throw error;
  }
  return snapshot;
}

function known(state: Snapshot, value: string): boolean {
  const candidate = digest(value); let ok = false;
  for (const key of state.keys) if (timingSafeEqual(candidate, key)) ok = true;
  return ok;
}

/** Whether ForgeSphere lists this access key for the server now. */
export async function keyAccepted(value: string): Promise<boolean> {
  try {
    if (known(await current(false), value)) return true;
    return known(await current(true), value);
  } catch {
    return false;
  }
}

/** The credential ForgeSphere found for calling this server's API, if any. */
export async function upstreamCredential(): Promise<UpstreamCredential | undefined> {
  return (await current(false)).upstream;
}
