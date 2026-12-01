export const config = { runtime: 'edge' };

type ManifestEntry = {
  ipfsCid: string;
  type: 'class' | 'relationship' | 'dataGroup';
};

// Keep total worst-case latency safely under Vercel Edge's 25s time-to-first-byte limit.
const TOTAL_BUDGET_MS = 20_000;
const PER_ATTEMPT_TIMEOUT_MS = 7_000;
const FETCH_ATTEMPTS = 3;
const RETRY_DELAY_MS = 300;

class NonRetryableError extends Error {}

function isManifest(value: unknown): value is Record<string, ManifestEntry> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const entries = Object.values(value);
  return (
    entries.length > 0 &&
    entries.every(
      entry =>
        !!entry &&
        typeof entry === 'object' &&
        typeof (entry as ManifestEntry).ipfsCid === 'string' &&
        (entry as ManifestEntry).ipfsCid.length > 0 &&
        ['class', 'relationship', 'dataGroup'].includes((entry as ManifestEntry).type)
    )
  );
}

// The one IPNS name the publish workflow writes (repository variable LEXICON_IPNS_ID; publish-ipfs.mjs refuses any
// other). Reading it here, instead of a deployment setting, keeps /api/manifest on the catalog every merge publishes.
export const PUBLISHED_LEXICON_IPNS =
  'k51qzi5uqu5dgf5wuxw5fm9kucczml4m6g0lbo0ljmg7qtx6zdx0h41zitehgp';

function catalogUrl(): string {
  return `https://ipfs.filebase.io/ipns/${PUBLISHED_LEXICON_IPNS}`;
}

async function fetchManifestWithRetry(url: string): Promise<Record<string, ManifestEntry>> {
  const deadline = Date.now() + TOTAL_BUDGET_MS;
  let lastError: unknown;

  for (let attempt = 1; attempt <= FETCH_ATTEMPTS; attempt += 1) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) break;

    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(),
      Math.min(PER_ATTEMPT_TIMEOUT_MS, remaining)
    );
    try {
      const response = await fetch(url, {
        headers: { Accept: 'application/json' },
        cache: 'no-store',
        signal: controller.signal,
      });
      if (!response.ok) {
        const retryable = response.status === 429 || response.status >= 500;
        const error = retryable
          ? new Error(`${response.status}`)
          : new NonRetryableError(`${response.status}`);
        throw error;
      }
      const text = await response.text();
      let value: unknown;
      try {
        value = JSON.parse(text);
      } catch {
        throw new NonRetryableError('invalid manifest json');
      }
      if (!isManifest(value)) throw new NonRetryableError('invalid manifest');
      return value;
    } catch (error) {
      lastError = error;
      if (error instanceof NonRetryableError || attempt >= FETCH_ATTEMPTS) {
        throw error;
      }
      const delayMs = Math.min(RETRY_DELAY_MS * attempt, Math.max(0, deadline - Date.now()));
      if (delayMs > 0) {
        await new Promise(resolve => setTimeout(resolve, delayMs));
      }
    } finally {
      clearTimeout(timeout);
    }
  }
  throw lastError ?? new Error('timeout');
}

export default async function handler(): Promise<Response> {
  const url = catalogUrl();

  try {
    const value = await fetchManifestWithRetry(url);
    return new Response(JSON.stringify(value), {
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
        'X-Lexicon-Manifest-Source': 'filebase',
      },
    });
  } catch {
    return new Response(
      JSON.stringify({ error: 'Published Filebase catalog could not be read.' }),
      {
        status: 502,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      }
    );
  }
}
