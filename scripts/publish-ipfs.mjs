#!/usr/bin/env node
// Generate canonicalized JSON Schemas from src/data/lexicon.json, validate every schema against
// JSON Schema draft-07 and the single-block raw-leaf size limit (256 KiB), pin every object to
// Filebase IPFS under an immutable content-addressed filename so historical schema CIDs are never
// unpinned, pin schema-manifest.json, verify key/list before updating Filebase IPNS, and verify
// IPNS resolution, gateway readback, and the live /api/manifest endpoint.
//
// Usage:
//   node scripts/publish-ipfs.mjs                 # pin to Filebase and update IPNS (requires main HEAD)
//   node scripts/publish-ipfs.mjs --dry-run       # validate, compute CIDs & print diff vs live manifest
//   node scripts/publish-ipfs.mjs --force         # re-pin every object and force IPNS republish
//   node scripts/publish-ipfs.mjs --out <dir>     # write schema-manifest.json to <dir>
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { request } from 'node:https';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import { generateBlockchainCatalog } from '../vite-plugins/json-schema-generator/generator.mjs';

export const RAW_LEAF_MAX_BYTES = 262_144;
const BASE32_ALPHABET = 'abcdefghijklmnopqrstuvwxyz234567';
const DEFAULT_RPC = 'https://rpc.filebase.io';
const DEFAULT_GATEWAY = 'https://ipfs.filebase.io';
const DEFAULT_LIVE_MANIFEST_URL = 'https://lexicon.elephant.xyz/api/manifest';
const MAX_RETRY_AFTER_MS = 60_000;

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function base32Encode(buf) {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    out += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return out;
}

/**
 * Compute CIDv1 raw (0x55) sha2-256 (0x12) base32lower string.
 * Rejects payloads larger than RAW_LEAF_MAX_BYTES (262,144 bytes): consumers fetch schemas via
 * `?format=raw` and parse the raw block bytes directly as JSON, so chunked dag-pb roots break them.
 */
export function cidV1Raw(content) {
  const buf = Buffer.isBuffer(content) ? content : Buffer.from(content, 'utf8');
  if (buf.length > RAW_LEAF_MAX_BYTES) {
    throw new Error(
      `Payload (${buf.length} bytes) exceeds the ${RAW_LEAF_MAX_BYTES}-byte single raw-leaf limit`
    );
  }
  const digest = createHash('sha256').update(buf).digest();
  const bytes = Buffer.concat([Buffer.from([0x01, 0x55, 0x12, 0x20]), digest]);
  return `b${base32Encode(bytes)}`;
}

/** Build an immutable content-addressed Filebase S3 filename so updates never overwrite/unpin older CIDs. */
export function immutableFileName(fileName, cid) {
  const ext = path.extname(fileName) || '.json';
  const stem = path.basename(fileName, ext);
  return `${stem}-${cid}${ext}`;
}

/** Parse a required positive integer from an env var / numeric option. */
export function parsePositiveInt(value, fallback, name) {
  if (value === undefined || value === null || String(value).trim() === '') {
    return fallback;
  }
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${name} must be a positive integer, got ${JSON.stringify(value)}`);
  }
  return parsed;
}

/** Parse an HTTP Retry-After header (seconds or HTTP-date) into milliseconds, capped at MAX_RETRY_AFTER_MS. */
export function parseRetryAfterMs(header, now = Date.now) {
  if (!header) return null;
  const trimmed = String(header).trim();
  const seconds = Number(trimmed);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(Math.ceil(seconds * 1_000), MAX_RETRY_AFTER_MS);
  }
  const at = Date.parse(trimmed);
  if (Number.isFinite(at)) {
    return Math.min(Math.max(0, at - now()), MAX_RETRY_AFTER_MS);
  }
  return null;
}

/** Validate a generated JSON Schema against the draft-07 meta-schema (mapping https -> http draft URI). */
export function createDraft07Validator() {
  const ajv = new Ajv({ allErrors: true, strict: false });
  addFormats(ajv);
  return (schema, label = 'schema') => {
    const normalized =
      schema &&
      typeof schema === 'object' &&
      schema.$schema === 'https://json-schema.org/draft-07/schema#'
        ? { ...schema, $schema: 'http://json-schema.org/draft-07/schema#' }
        : schema;
    const valid = ajv.validateSchema(normalized);
    if (!valid) {
      const details = (ajv.errors || [])
        .slice(0, 5)
        .map(err => `${err.instancePath || '/'} ${err.message}`)
        .join('; ');
      throw new Error(`Invalid draft-07 JSON Schema (${label}): ${details}`);
    }
  };
}

/** Kubo RPC bearer token: base64(ACCESS:SECRET:BUCKET). Never log it. */
export function filebaseToken(env = process.env) {
  const access = env.FILEBASE_ACCESS_KEY?.trim();
  const secret = env.FILEBASE_SECRET_KEY?.trim();
  const bucket = env.FILEBASE_BUCKET?.trim();
  if (!access || !secret || !bucket) {
    throw new Error('FILEBASE_ACCESS_KEY, FILEBASE_SECRET_KEY, and FILEBASE_BUCKET are required');
  }
  return Buffer.from(`${access}:${secret}:${bucket}`).toString('base64');
}

/** POST /api/v0/<rpcPath> to Filebase Kubo RPC; returns parsed NDJSON objects. */
export async function filebaseRpc(
  rpcPath,
  {
    body,
    timeoutMs = 60_000,
    deadlineAt = Infinity,
    env = process.env,
    retries = 4,
    sleepFn = sleep,
    now = Date.now,
    requestFn = request,
  } = {}
) {
  const base = (env.FILEBASE_RPC || DEFAULT_RPC).replace(/\/$/, '');
  const auth = `Bearer ${filebaseToken(env)}`;
  let payload;
  let contentType;
  if (body) {
    const encoded = new Response(body);
    contentType = encoded.headers.get('content-type') || 'application/octet-stream';
    payload = Buffer.from(await encoded.arrayBuffer());
  }

  let lastError;
  for (let attempt = 1; attempt <= retries; attempt++) {
    const remainingBefore = deadlineAt - now();
    if (remainingBefore <= 0) {
      throw lastError ?? new Error(`${rpcPath.split('?')[0]}: deadline exceeded`);
    }
    const attemptTimeoutMs = Number.isFinite(deadlineAt)
      ? Math.max(1, Math.min(timeoutMs, remainingBefore))
      : timeoutMs;
    let result;
    try {
      const headers = {
        authorization: auth,
        'content-length': payload ? payload.length : 0,
        ...(contentType ? { 'content-type': contentType } : {}),
      };
      result = await new Promise((resolve, reject) => {
        const req = requestFn(
          `${base}/api/v0/${rpcPath}`,
          { method: 'POST', headers, signal: AbortSignal.timeout(attemptTimeoutMs) },
          res => {
            const chunks = [];
            res.on('data', chunk => chunks.push(chunk));
            res.on('end', () =>
              resolve({
                status: res.statusCode ?? 0,
                text: Buffer.concat(chunks).toString('utf8'),
                retryAfter: res.headers?.['retry-after'],
              })
            );
            res.on('error', reject);
          }
        );
        req.on('error', reject);
        req.end(payload);
      });
    } catch (error) {
      lastError = error;
      const remainingAfter = deadlineAt - now();
      if (attempt >= retries || remainingAfter <= 0) {
        throw error;
      }
      const delayMs = Number.isFinite(deadlineAt)
        ? Math.min(1_000 * 2 ** (attempt - 1), remainingAfter)
        : 1_000 * 2 ** (attempt - 1);
      await sleepFn(delayMs);
      continue;
    }

    const { status, text, retryAfter } = result;
    if (status >= 200 && status < 300) {
      return text
        .split('\n')
        .filter(Boolean)
        .map(line => JSON.parse(line));
    }

    // Filebase reports an unpinned CID as HTTP 400 (Kubo as HTTP 500) "not pinned"; check full body and never retry it.
    const isNotPinned = (status === 400 || status === 500) && /not pinned/i.test(text);
    const preview = text.slice(0, 200);
    const detail =
      isNotPinned && !/not pinned/i.test(preview) ? `${preview} ... (not pinned)` : preview;
    const error = new Error(`${rpcPath.split('?')[0]}: HTTP ${status} ${detail}`);
    error.status = status;
    error.notPinned = isNotPinned;
    error.retryAfterMs = parseRetryAfterMs(retryAfter, now);
    const retryable = !isNotPinned && (status === 429 || status >= 500);
    const remainingAfter = deadlineAt - now();
    if (retryable && attempt < retries && remainingAfter > 0) {
      lastError = error;
      const baseRetryMs = error.retryAfterMs ?? 1_000 * 2 ** (attempt - 1);
      const retryMs = Number.isFinite(deadlineAt)
        ? Math.min(baseRetryMs, remainingAfter)
        : baseRetryMs;
      await sleepFn(retryMs);
      continue;
    }
    throw error;
  }
  throw lastError;
}

/** Check whether `cid` is recursively pinned in the configured Filebase bucket. */
export async function isPinned(
  cid,
  {
    call = filebaseRpc,
    log = console.warn,
    deadlineAt = Infinity,
    sleepFn = sleep,
    now = Date.now,
  } = {}
) {
  try {
    const remaining = deadlineAt - now();
    if (remaining <= 0) {
      throw new Error(`pin/ls: deadline exceeded for ${cid}`);
    }
    const callOptions = Number.isFinite(deadlineAt)
      ? {
          retries: 1,
          timeoutMs: Math.max(1, Math.min(60_000, remaining)),
          deadlineAt,
          sleepFn,
          now,
        }
      : { retries: 1 };
    const [res] = await call(`pin/ls?arg=${cid}&type=recursive`, callOptions);
    if (Number.isFinite(deadlineAt) && now() > deadlineAt) {
      throw new Error(`pin/ls: deadline exceeded for ${cid}`);
    }
    return Boolean(res?.Keys?.[cid]);
  } catch (error) {
    if (error?.status === 401 || error?.status === 403 || /HTTP 40[13]/.test(error.message)) {
      throw error;
    }
    if (/deadline exceeded/i.test(error.message)) {
      throw error;
    }
    if (
      error?.notPinned ||
      ((error?.status === 400 || error?.status === 500 || error?.status == null) &&
        /not pinned/i.test(error.message))
    ) {
      return false;
    }
    // Non-auth pin/ls glitches fall through to idempotent `add`.
    log(`pin/ls failed for ${cid} (${error.message}); proceeding to idempotent pin`);
    return false;
  }
}

/**
 * Pin UTF-8 JSON bytes to Filebase IPFS as a CIDv1 raw leaf under an immutable filename
 * (`<stem>-<cid>.json`), never overwriting historical S3 keys.
 */
export async function pinJson(
  content,
  fileName,
  {
    call = filebaseRpc,
    checkPinned = isPinned,
    force = false,
    deadlineAt = Infinity,
    sleepFn = sleep,
    now = Date.now,
  } = {}
) {
  const bytes = Buffer.isBuffer(content) ? content : Buffer.from(content, 'utf8');
  const expectedCid = cidV1Raw(bytes);

  if (Number.isFinite(deadlineAt) && deadlineAt - now() <= 0) {
    throw new Error(`deadline exceeded before pinning ${fileName}`);
  }

  if (
    !force &&
    (await checkPinned(expectedCid, {
      call,
      ...(Number.isFinite(deadlineAt) ? { deadlineAt, sleepFn, now } : {}),
    }))
  ) {
    if (Number.isFinite(deadlineAt) && now() > deadlineAt) {
      throw new Error(`deadline exceeded while checking pin status for ${fileName}`);
    }
    return { cid: expectedCid, uploaded: false };
  }

  const remaining = deadlineAt - now();
  if (Number.isFinite(deadlineAt) && remaining <= 0) {
    throw new Error(`deadline exceeded before uploading ${fileName}`);
  }

  const form = new FormData();
  form.append(
    'file',
    new Blob([bytes], { type: 'application/json' }),
    immutableFileName(fileName, expectedCid)
  );
  const addOptions = Number.isFinite(deadlineAt)
    ? {
        body: form,
        timeoutMs: Math.max(1, Math.min(60_000, remaining)),
        deadlineAt,
        sleepFn,
        now,
      }
    : { body: form };
  const [added] = await call('add?pin=true&cid-version=1&raw-leaves=true', addOptions);
  if (Number.isFinite(deadlineAt) && now() > deadlineAt) {
    throw new Error(`deadline exceeded while pinning ${fileName}`);
  }
  const cid = added?.Hash;
  if (!cid) {
    throw new Error(`Filebase add did not return a CID for ${fileName}`);
  }
  if (cid !== expectedCid) {
    throw new Error(
      `CID mismatch for ${fileName}: expected ${expectedCid}, Filebase returned ${cid}`
    );
  }
  return { cid, uploaded: true };
}

function readUvarint(bytes, offset) {
  let value = 0;
  let shift = 0;
  let pos = offset;
  while (pos < bytes.length) {
    const byte = bytes[pos++];
    value += (byte & 0x7f) * 2 ** shift;
    if ((byte & 0x80) === 0) {
      return { value, offset: pos };
    }
    shift += 7;
    if (shift > 49) return null;
  }
  return null;
}

const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

function decodeBase58(str) {
  const bytes = [0];
  for (const ch of str) {
    const val = BASE58_ALPHABET.indexOf(ch);
    if (val === -1) return null;
    let carry = val;
    for (let i = 0; i < bytes.length; i++) {
      carry += bytes[i] * 58;
      bytes[i] = carry & 0xff;
      carry >>>= 8;
    }
    while (carry > 0) {
      bytes.push(carry & 0xff);
      carry >>>= 8;
    }
  }
  for (let i = 0; i < str.length && str[i] === '1'; i++) {
    bytes.push(0);
  }
  return Uint8Array.from(bytes.reverse());
}

/**
 * Validate CIDv0 (base58btc decoding to a 34-byte sha2-256 multihash `[0x12, 0x20, ...32 bytes]`)
 * or CIDv1 (canonical multibase 'b' base32lower with valid varint header, exact digest length, and
 * no redundant trailing characters or non-zero pad bits).
 */
export function isValidCid(cid) {
  if (typeof cid !== 'string' || !cid.length) return false;
  if (cid.startsWith('Qm') && cid.length === 46) {
    const decoded = decodeBase58(cid);
    return Boolean(decoded && decoded.length === 34 && decoded[0] === 0x12 && decoded[1] === 0x20);
  }
  if (!cid.startsWith('b') || cid.length < 16 || !/^[a-z2-7]+$/.test(cid.slice(1))) return false;
  let bits = 0;
  let acc = 0;
  const bytes = [];
  for (let i = 1; i < cid.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(cid[i]);
    if (idx === -1) return false;
    acc = (acc << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((acc >>> bits) & 0xff);
    }
  }
  // Reject non-zero trailing pad bits and redundant trailing base32 characters.
  if (bits > 0 && (acc & ((1 << bits) - 1)) !== 0) return false;
  if (cid.length - 1 !== Math.ceil((bytes.length * 8) / 5)) return false;
  const version = readUvarint(bytes, 0);
  if (!version || version.value !== 1) return false;
  const codec = readUvarint(bytes, version.offset);
  if (!codec) return false;
  const hashCode = readUvarint(bytes, codec.offset);
  if (!hashCode) return false;
  const digestLen = readUvarint(bytes, hashCode.offset);
  if (!digestLen || digestLen.value <= 0) return false;
  return digestLen.offset + digestLen.value === bytes.length;
}

function normalizeGroupKey(name) {
  return String(name ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/**
 * Validate a generated schema-manifest.json against the invariants downstream consumers (Atlas)
 * require before anything is published to IPNS: valid entries, valid CIDs, non-empty dataGroups,
 * required Seed dataGroup, no normalized dataGroup collisions, and no non-Seed dataGroup aliasing
 * Seed's CID.
 */
export function validateCatalogManifest(manifest) {
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    throw new Error('Catalog manifest must be a JSON object');
  }
  const entries = Object.entries(manifest);
  if (entries.length === 0) {
    throw new Error('Catalog manifest is empty');
  }

  const dataGroupsByNormalized = new Map();
  for (const [key, entry] of entries) {
    if (
      !entry ||
      typeof entry !== 'object' ||
      typeof entry.ipfsCid !== 'string' ||
      !isValidCid(entry.ipfsCid) ||
      !['class', 'relationship', 'dataGroup'].includes(entry.type)
    ) {
      throw new Error(`Catalog manifest entry ${JSON.stringify(key)} has invalid shape or CID`);
    }
    if (entry.type !== 'dataGroup') continue;
    const normalized = normalizeGroupKey(key);
    if (!normalized) {
      throw new Error(`Catalog manifest dataGroup ${JSON.stringify(key)} normalizes to empty`);
    }
    const existing = dataGroupsByNormalized.get(normalized);
    if (existing && existing.cid !== entry.ipfsCid) {
      throw new Error(
        `Catalog manifest has conflicting dataGroup entries for ${JSON.stringify(normalized)}: ${existing.key} (${existing.cid}) vs ${key} (${entry.ipfsCid})`
      );
    }
    dataGroupsByNormalized.set(normalized, { key, cid: entry.ipfsCid });
  }

  if (dataGroupsByNormalized.size === 0) {
    throw new Error('Catalog manifest contains no dataGroup entries');
  }
  const seed = dataGroupsByNormalized.get('seed');
  if (!seed) {
    throw new Error('Catalog manifest is missing required Seed dataGroup entry');
  }
  for (const [normalized, entry] of dataGroupsByNormalized) {
    if (normalized !== 'seed' && entry.cid === seed.cid) {
      throw new Error(
        `Catalog manifest maps non-Seed dataGroup ${JSON.stringify(entry.key)} to Seed CID ${seed.cid}`
      );
    }
  }
  return manifest;
}

/**
 * Generate, validate (draft-07 + raw-leaf limit + consumer manifest contract), and pin every
 * blockchain class, relationship, data-group schema and example from `lexiconData`.
 */
export async function generateAndPinLexicon(
  lexiconData,
  { pin, concurrency = 4, validateSchema = createDraft07Validator() } = {}
) {
  const result = await generateBlockchainCatalog(lexiconData, {
    concurrency,
    strict: true,
    validateSchema,
    emit: async ({ canonical, fileName }) => {
      // Enforce raw-leaf size limit consistently in both dry-run and live modes.
      cidV1Raw(canonical);
      return pin(canonical, fileName);
    },
  });
  validateCatalogManifest(result.manifest);
  return result;
}

const WORKFLOW_PATH = '.github/workflows/publish.yml';

const PUBLISH_INPUT_PATHS = [
  'src/data/lexicon.json',
  'vite-plugins/json-schema-generator',
  'scripts/publish-ipfs.mjs',
  'package.json',
  'package-lock.json',
  WORKFLOW_PATH,
];

/**
 * Refuse to update production IPNS unless HEAD is origin/main — or an ancestor of origin/main whose
 * publish inputs (including the publish workflow) are identical to origin/main (e.g. a docs-only
 * commit landed mid-run) — AND publish inputs have no uncommitted working-tree modifications.
 * In GitHub Actions, also verify the workflow file at GITHUB_SHA (the revision GitHub actually
 * executed) matches origin/main so a queued/rerun workflow with outdated IPNS env settings cannot
 * mutate the wrong record.
 */
export function requireMainHead(
  root,
  {
    env = process.env,
    runGit = (...args) =>
      execFileSync('git', ['-C', root, ...args], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      }).trim(),
  } = {}
) {
  runGit('fetch', 'origin', 'main');
  const head = runGit('rev-parse', 'HEAD');
  const main = runGit('rev-parse', 'origin/main');
  if (head !== main) {
    let isAncestor = false;
    try {
      runGit('merge-base', '--is-ancestor', 'HEAD', 'origin/main');
      isAncestor = true;
    } catch {
      isAncestor = false;
    }
    if (!isAncestor) {
      throw new Error(
        `Refusing to publish IPNS from non-main commit ${head} (not an ancestor of origin/main ${main})`
      );
    }
    const changedInputs = runGit(
      'diff',
      '--name-only',
      'HEAD',
      'origin/main',
      '--',
      ...PUBLISH_INPUT_PATHS
    );
    if (changedInputs) {
      throw new Error(
        `Refusing to publish IPNS from stale commit ${head} (origin/main ${main} updated publish inputs: ${changedInputs.replace(/\s+/g, ', ')})`
      );
    }
  }
  const workflowSha = env.GITHUB_SHA?.trim();
  if (workflowSha && workflowSha !== main) {
    const workflowChanged = runGit(
      'diff',
      '--name-only',
      workflowSha,
      'origin/main',
      '--',
      WORKFLOW_PATH
    );
    if (workflowChanged) {
      throw new Error(
        `Refusing to publish IPNS from outdated workflow definition at ${workflowSha} (${WORKFLOW_PATH} differs from origin/main ${main})`
      );
    }
  }
  const dirty = runGit('status', '--porcelain', '--', ...PUBLISH_INPUT_PATHS);
  if (dirty) {
    throw new Error(
      `Refusing to publish IPNS with uncommitted changes in publish inputs:\n${dirty}`
    );
  }
  return head;
}

/** Verify `ipnsKey` maps to `ipnsId` via Filebase `key/list` BEFORE calling `name/publish`. */
export async function verifyIpnsKey(ipnsKey, ipnsId, { call = filebaseRpc } = {}) {
  const [res] = await call('key/list', { retries: 2 });
  const keys = Array.isArray(res?.Keys) ? res.Keys : [];
  const match = keys.find(entry => entry?.Name === ipnsKey);
  if (!match) {
    throw new Error(`IPNS key "${ipnsKey}" was not found in Filebase key/list`);
  }
  if (match.Id !== ipnsId) {
    throw new Error(
      `IPNS key "${ipnsKey}" maps to ${match.Id}, expected LEXICON_IPNS_ID=${ipnsId}; refusing to publish`
    );
  }
  return match;
}

/** Deep-compare two parsed manifest objects by keys, ipfsCid, and type. */
export function manifestsEqual(a, b) {
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);
  if (aKeys.length !== bKeys.length) return false;
  return aKeys.every(
    key =>
      Object.hasOwn(b, key) && a[key]?.ipfsCid === b[key]?.ipfsCid && a[key]?.type === b[key]?.type
  );
}

async function pollUntil(check, { deadlineAt, intervalMs, sleepFn = sleep, now = Date.now }) {
  for (;;) {
    const remainingBefore = deadlineAt - now();
    if (remainingBefore <= 0) return false;
    const result = await check(remainingBefore);
    if (result) return now() <= deadlineAt;
    const remaining = deadlineAt - now();
    if (remaining <= 0) return false;
    await sleepFn(Math.min(intervalMs, remaining));
  }
}

/**
 * Pin `manifestJson` to Filebase, verify `ipnsKey` -> `ipnsId` before writing, update IPNS,
 * poll `name/resolve`, verify byte-exact Filebase gateway readback, and verify the deployed
 * `/api/manifest` endpoint serves the exact published entries — all within one shared deadline.
 */
export async function publishManifestAndIpns(
  manifestJson,
  {
    call = filebaseRpc,
    checkPinned = isPinned,
    fetchFn = fetch,
    beforePublish,
    ipnsKey,
    ipnsId,
    gateway = DEFAULT_GATEWAY,
    liveManifestUrl = DEFAULT_LIVE_MANIFEST_URL,
    force = false,
    skipKeyVerification = false,
    deadlineMs = 600_000,
    resolveIntervalMs = 10_000,
    gatewayIntervalMs = 15_000,
    sleepFn = sleep,
    now = Date.now,
    log = console.log,
  } = {}
) {
  const cleanKey = ipnsKey?.trim();
  const cleanId = ipnsId?.trim();
  if (!cleanKey) {
    throw new Error('LEXICON_IPNS_KEY is required to publish the IPNS manifest pointer');
  }
  if (!cleanId) {
    throw new Error(
      'LEXICON_IPNS_ID is required to prevent publishing to an unintended IPNS record'
    );
  }

  const manifestBytes = Buffer.from(manifestJson, 'utf8');
  const expectedManifest = validateCatalogManifest(JSON.parse(manifestJson));

  if (!skipKeyVerification) {
    await verifyIpnsKey(cleanKey, cleanId, { call });
  }

  const deadlineAt = now() + deadlineMs;

  const { cid: manifestCid, uploaded } = await pinJson(manifestBytes, 'schema-manifest.json', {
    call,
    checkPinned,
    force,
    deadlineAt,
    sleepFn,
    now,
  });
  log(`schema-manifest.json ${uploaded ? 'pinned' : 'already pinned'}; cid ${manifestCid}`);

  const want = `/ipfs/${manifestCid}`;
  const resolveIpns = async (id, remainingMs = Math.max(1, deadlineAt - now())) => {
    try {
      const [res] = await call(`name/resolve?arg=/ipns/${id}&nocache=true`, {
        retries: 2,
        timeoutMs: Math.max(1, Math.min(30_000, remainingMs)),
        deadlineAt,
        sleepFn,
        now,
      });
      return res?.Path;
    } catch (error) {
      log(`name/resolve: ${error.message}`);
      return undefined;
    }
  };

  const alreadyResolved = !force && (await resolveIpns(cleanId)) === want;

  if (alreadyResolved) {
    log(`ipns ${cleanId} already resolves to ${want}`);
  } else {
    let published;
    const maxPublishAttempts = 4;
    for (let attempt = 1; attempt <= maxPublishAttempts; attempt++) {
      // Re-run freshness guard before EVERY mutating name/publish attempt (including retries).
      if (beforePublish) {
        await beforePublish();
      }
      const publishRemaining = deadlineAt - now();
      if (publishRemaining <= 0) {
        throw new Error(`deadline exceeded before IPNS name/publish for ${cleanId}`);
      }
      try {
        [published] = await call(`name/publish?arg=${want}&key=${encodeURIComponent(cleanKey)}`, {
          retries: 1,
          timeoutMs: Math.max(1, Math.min(180_000, publishRemaining)),
          deadlineAt,
          sleepFn,
          now,
        });
        break;
      } catch (error) {
        const status = error?.status;
        const retryable = status === undefined || status === 429 || status >= 500;
        const remainingAfter = deadlineAt - now();
        if (!retryable || attempt >= maxPublishAttempts || remainingAfter <= 0) {
          throw error;
        }
        const retryMs = Math.min(error?.retryAfterMs ?? 1_000 * 2 ** (attempt - 1), remainingAfter);
        await sleepFn(retryMs);
      }
    }
    log(`name/publish: ${JSON.stringify(published)}`);
    const publishedName = published?.Name;
    // Standard Kubo returns the k51... peer ID in Name; Filebase returns the IPNS key name
    // (already verified against LEXICON_IPNS_ID via key/list and re-verified via name/resolve below).
    if (publishedName !== cleanId && publishedName !== cleanKey) {
      throw new Error(
        `IPNS key ${cleanKey} published to ${publishedName}, expected LEXICON_IPNS_ID=${cleanId} or key ${cleanKey}`
      );
    }

    let resolvedPath;
    const resolvedOk = await pollUntil(
      async remainingMs => {
        resolvedPath = await resolveIpns(cleanId, remainingMs);
        if (resolvedPath !== want) {
          log(`ipns ${cleanId} still resolves to ${resolvedPath}`);
        }
        return resolvedPath === want;
      },
      { deadlineAt, intervalMs: resolveIntervalMs, sleepFn, now }
    );
    if (!resolvedOk) {
      throw new Error(
        `ipns ${cleanId} resolves to ${resolvedPath}, expected ${want}, within ${deadlineMs / 60_000} min deadline`
      );
    }
    log(`ipns ${cleanId} resolves to ${resolvedPath}`);
  }

  const cleanGateway = gateway.replace(/\/$/, '');
  const gatewayUrl = `${cleanGateway}/ipns/${cleanId}`;
  const served = await pollUntil(
    async remainingMs => {
      try {
        const res = await fetchFn(gatewayUrl, {
          signal: AbortSignal.timeout(Math.max(1, Math.min(30_000, remainingMs))),
          headers: { accept: 'application/json', 'cache-control': 'no-cache' },
        });
        if (!res.ok) {
          log(`${gatewayUrl}: HTTP ${res.status}`);
          return false;
        }
        const body = Buffer.from(await res.arrayBuffer());
        const same = Buffer.compare(body, manifestBytes) === 0;
        log(
          `${gatewayUrl}: ${body.length} bytes, ${same ? 'matches schema-manifest.json' : 'differs from schema-manifest.json'}`
        );
        return same;
      } catch (error) {
        log(`${gatewayUrl}: ${error.message}`);
        return false;
      }
    },
    { deadlineAt, intervalMs: gatewayIntervalMs, sleepFn, now }
  );
  if (!served) {
    throw new Error(
      `${gatewayUrl} did not serve the published schema-manifest.json within ${deadlineMs / 60_000} min deadline`
    );
  }

  // Verify the deployed /api/manifest endpoint serves the updated entries (catches misconfigured
  // Vercel LEXICON_MANIFEST_IPNS / LEXICON_MANIFEST_URL pointers).
  if (liveManifestUrl) {
    const apiMatched = await pollUntil(
      async remainingMs => {
        try {
          const res = await fetchFn(liveManifestUrl, {
            signal: AbortSignal.timeout(Math.max(1, Math.min(30_000, remainingMs))),
            headers: { accept: 'application/json', 'cache-control': 'no-cache' },
          });
          if (!res.ok) {
            log(`${liveManifestUrl}: HTTP ${res.status}`);
            return false;
          }
          const parsed = await res.json();
          const same = manifestsEqual(parsed, expectedManifest);
          log(
            `${liveManifestUrl}: ${Object.keys(parsed || {}).length} entries, ${same ? 'matches published manifest' : 'differs from published manifest'}`
          );
          return same;
        } catch (error) {
          log(`${liveManifestUrl}: ${error.message}`);
          return false;
        }
      },
      { deadlineAt, intervalMs: gatewayIntervalMs, sleepFn, now }
    );
    if (!apiMatched) {
      throw new Error(
        `${liveManifestUrl} did not serve the published manifest within ${deadlineMs / 60_000} min deadline (check Vercel LEXICON_MANIFEST_IPNS)`
      );
    }
  }

  return { manifestCid, ipnsId: cleanId, gatewayUrl, liveManifestUrl, uploaded };
}

/** Compare a newly generated manifest with an existing one. */
export function diffManifests(current, next) {
  const added = [];
  const updated = [];
  const removed = [];
  const unchanged = [];

  for (const [key, entry] of Object.entries(next)) {
    const prev = current?.[key];
    if (!prev) {
      added.push({ key, ...entry });
    } else if (prev.ipfsCid !== entry.ipfsCid || prev.type !== entry.type) {
      updated.push({ key, previousCid: prev.ipfsCid, ...entry });
    } else {
      unchanged.push({ key, ...entry });
    }
  }
  for (const key of Object.keys(current || {})) {
    if (!next[key]) {
      removed.push({ key, ...current[key] });
    }
  }
  return { added, updated, removed, unchanged };
}

function parseArgs(argv) {
  const args = { dryRun: false, force: false, outDir: null };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--dry-run') args.dryRun = true;
    else if (arg === '--force') args.force = true;
    else if (arg === '--out') {
      const value = argv[++i];
      if (!value) throw new Error('--out requires a directory path');
      args.outDir = value;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return args;
}

export async function fetchLiveManifest(url, { fetchFn = fetch } = {}) {
  try {
    const res = await fetchFn(url, {
      headers: { accept: 'application/json', 'cache-control': 'no-cache' },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      return { manifest: null, error: `HTTP ${res.status}` };
    }
    const parsed = await res.json();
    validateCatalogManifest(parsed);
    return { manifest: parsed, error: null };
  } catch (error) {
    return { manifest: null, error: error instanceof Error ? error.message : String(error) };
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const lexiconPath = path.join(root, 'src', 'data', 'lexicon.json');
  const lexiconData = JSON.parse(await readFile(lexiconPath, 'utf8'));

  const concurrency = parsePositiveInt(
    process.env.LEXICON_PUBLISH_PARALLEL,
    4,
    'LEXICON_PUBLISH_PARALLEL'
  );
  const deadlineMs = parsePositiveInt(
    process.env.LEXICON_IPNS_DEADLINE_MS,
    600_000,
    'LEXICON_IPNS_DEADLINE_MS'
  );

  const ipnsKey = process.env.LEXICON_IPNS_KEY?.trim();
  const ipnsId = process.env.LEXICON_IPNS_ID?.trim();
  const gateway = process.env.LEXICON_GATEWAY?.trim() || DEFAULT_GATEWAY;

  if (!args.dryRun) {
    if (process.env.LEXICON_ALLOW_NON_MAIN !== '1') {
      requireMainHead(root);
    }
    if (!ipnsKey) {
      throw new Error('LEXICON_IPNS_KEY is required to publish the IPNS manifest pointer');
    }
    if (!ipnsId) {
      throw new Error(
        'LEXICON_IPNS_ID is required to prevent publishing to an unintended IPNS record'
      );
    }
    // Preflight Filebase credentials and IPNS key-to-ID binding BEFORE pinning any objects.
    await verifyIpnsKey(ipnsKey, ipnsId);
  }

  const pin = args.dryRun
    ? async canonical => ({ cid: cidV1Raw(canonical), uploaded: false })
    : async (canonical, fileName) => pinJson(canonical, fileName, { force: args.force });

  const { manifest, manifestJson, stats } = await generateAndPinLexicon(lexiconData, {
    pin,
    concurrency,
  });

  if (args.outDir) {
    await mkdir(args.outDir, { recursive: true });
    await writeFile(path.join(args.outDir, 'schema-manifest.json'), manifestJson, 'utf8');
  }

  const liveUrl = process.env.LEXICON_LIVE_MANIFEST_URL?.trim() || DEFAULT_LIVE_MANIFEST_URL;
  const { manifest: liveManifest, error: liveError } = await fetchLiveManifest(liveUrl);
  const diff = liveManifest ? diffManifests(liveManifest, manifest) : null;

  if (args.dryRun) {
    const manifestCid = cidV1Raw(manifestJson);
    console.log(
      `[dry-run] Validated & generated ${stats.total} schema objects; schema-manifest.json CID: ${manifestCid}`
    );
    if (diff) {
      console.log(
        `[dry-run] Diff vs ${liveUrl}: +${diff.added.length} added, ~${diff.updated.length} updated, -${diff.removed.length} removed, =${diff.unchanged.length} unchanged`
      );
      const changedGroups = [...diff.added, ...diff.updated].filter(e => e.type === 'dataGroup');
      if (changedGroups.length) {
        console.log('[dry-run] Rotated/new dataGroups:');
        for (const g of changedGroups) {
          console.log(`  - ${g.key}: ${g.ipfsCid}`);
        }
      }
    } else {
      console.log(`[dry-run] Live diff unavailable for ${liveUrl}: ${liveError}`);
    }
    return;
  }

  const result = await publishManifestAndIpns(manifestJson, {
    ipnsKey,
    ipnsId,
    gateway,
    liveManifestUrl: liveUrl,
    force: args.force,
    skipKeyVerification: true,
    deadlineMs,
    // Re-verify publish-input freshness immediately before mutating IPNS so a schema push that
    // landed during pinning cannot be overwritten by an older run.
    beforePublish:
      process.env.LEXICON_ALLOW_NON_MAIN === '1' ? undefined : () => requireMainHead(root),
  });

  const summaryLines = [
    `### Published Lexicon to Filebase IPFS`,
    '',
    `- **Manifest CID:** \`${result.manifestCid}\``,
    `- **IPNS:** \`${result.ipnsId}\` → \`/ipfs/${result.manifestCid}\``,
    `- **Gateway:** ${result.gatewayUrl}`,
    `- **Live API:** ${result.liveManifestUrl}`,
    `- **Objects:** ${stats.total} total (${stats.uploaded} newly pinned, ${stats.reused} already pinned)`,
  ];

  if (diff) {
    summaryLines.push(
      `- **Diff vs previous live manifest:** +${diff.added.length} added, ~${diff.updated.length} updated, -${diff.removed.length} removed, =${diff.unchanged.length} unchanged`
    );
  }

  const summary = summaryLines.join('\n');
  console.log(summary);

  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`);
  }
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(
      process.env.GITHUB_OUTPUT,
      `manifest_cid=${result.manifestCid}\nipns_id=${result.ipnsId}\n`
    );
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => {
    console.error(error instanceof Error ? error.stack || error.message : String(error));
    process.exit(1);
  });
}
