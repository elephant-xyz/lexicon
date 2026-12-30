import Ajv from 'ajv';
import { EventEmitter } from 'node:events';
import fs from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  generateBlockchainCatalog,
  generateJSONSchemaForRelationship,
} from '../../vite-plugins/json-schema-generator/generator.mjs';
import {
  RAW_LEAF_MAX_BYTES,
  cidV1Raw,
  createDraft07Validator,
  diffManifests,
  fetchLiveManifest,
  filebaseRpc,
  filebaseToken,
  generateAndPinLexicon,
  immutableFileName,
  isPinned,
  isValidCid,
  manifestsEqual,
  parsePositiveInt,
  parseRetryAfterMs,
  pinJson,
  publishManifestAndIpns,
  requireMainHead,
  validateCatalogManifest,
  verifyIpnsKey,
} from '../../scripts/publish-ipfs.mjs';

function mockHttpsRequest(
  responses: Array<{ status: number; body: string; headers?: Record<string, string> }>
) {
  let idx = 0;
  const calls: Array<{ url: string; options: any; payload: string }> = [];
  const requestFn = (url: string, options: any, cb: (res: any) => void) => {
    const req = new EventEmitter() as any;
    req.end = (payload?: Buffer) => {
      calls.push({ url, options, payload: payload ? payload.toString('utf8') : '' });
      const next = responses[Math.min(idx++, responses.length - 1)];
      const res = new EventEmitter() as any;
      res.statusCode = next.status;
      res.headers = next.headers || {};
      cb(res);
      res.emit('data', Buffer.from(next.body, 'utf8'));
      res.emit('end');
    };
    return req;
  };
  return { requestFn, calls };
}

describe('scripts/publish-ipfs.mjs', () => {
  it('computes CIDv1 raw sha2-256 deterministically and enforces the 256 KiB raw-leaf limit', () => {
    // Known CIDv1 raw sha2-256 vectors for empty bytes and "{}"
    expect(cidV1Raw('')).toBe('bafkreihdwdcefgh4dqkjv67uzcmw7ojee6xedzdetojuzjevtenxquvyku');
    expect(cidV1Raw('{}')).toBe('bafkreicecnx2gvntm6fbcrvnc336qze6st5u7qq7457igegamd3bzkx7ri');
    // Boundary: exact 262,144 bytes succeeds; 262,145 bytes throws
    expect(cidV1Raw(Buffer.alloc(RAW_LEAF_MAX_BYTES, 0x61))).toMatch(/^bafkrei[a-z2-7]+$/);
    expect(() => cidV1Raw(Buffer.alloc(RAW_LEAF_MAX_BYTES + 1, 0x61))).toThrow(
      /exceeds the 262144-byte single raw-leaf limit/
    );
  });

  it('builds immutable content-addressed Filebase filenames', () => {
    expect(immutableFileName('County.json', 'bafkreiabc')).toBe('County-bafkreiabc.json');
    expect(immutableFileName('schema-manifest.json', 'bafkreixyz')).toBe(
      'schema-manifest-bafkreixyz.json'
    );
  });

  it('validates positive integer env vars and parses Retry-After headers', () => {
    expect(parsePositiveInt(undefined, 4, 'X')).toBe(4);
    expect(parsePositiveInt('8', 4, 'X')).toBe(8);
    expect(() => parsePositiveInt('abc', 4, 'X')).toThrow(/positive integer/);
    expect(() => parsePositiveInt('0', 4, 'X')).toThrow(/positive integer/);
    expect(() => parsePositiveInt('-2', 4, 'X')).toThrow(/positive integer/);

    expect(parseRetryAfterMs('5')).toBe(5_000);
    expect(parseRetryAfterMs('999')).toBe(60_000);
    expect(
      parseRetryAfterMs('Wed, 21 Oct 2026 07:28:00 GMT', () =>
        Date.parse('Wed, 21 Oct 2026 07:27:50 GMT')
      )
    ).toBe(10_000);
    expect(parseRetryAfterMs(undefined)).toBeNull();
  });

  it('encodes Filebase bearer token and rejects missing env vars', () => {
    expect(
      filebaseToken({
        FILEBASE_ACCESS_KEY: ' key ',
        FILEBASE_SECRET_KEY: ' secret ',
        FILEBASE_BUCKET: ' elephant-lexicon ',
      })
    ).toBe(Buffer.from('key:secret:elephant-lexicon').toString('base64'));

    expect(() => filebaseToken({ FILEBASE_ACCESS_KEY: 'key' })).toThrow(
      /FILEBASE_ACCESS_KEY, FILEBASE_SECRET_KEY, and FILEBASE_BUCKET/
    );
  });

  it('validates generated JSON schemas against draft-07 and rejects duplicate enum values', () => {
    const validate = createDraft07Validator();
    expect(() =>
      validate(
        {
          $schema: 'https://json-schema.org/draft-07/schema#',
          type: 'object',
          properties: { status: { type: 'string', enum: ['a', 'b'] } },
        },
        'valid.json'
      )
    ).not.toThrow();

    expect(() =>
      validate(
        {
          $schema: 'https://json-schema.org/draft-07/schema#',
          type: 'object',
          properties: { county: { type: 'string', enum: ['Lake', 'Lake'] } },
        },
        'dup.json'
      )
    ).toThrow(/Invalid draft-07 JSON Schema \(dup\.json\)/);
  });

  it('generates and draft-07 validates the full catalog from src/data/lexicon.json with no duplicate or missing entries', async () => {
    const lexiconData = JSON.parse(
      await fs.readFile(path.join(process.cwd(), 'src', 'data', 'lexicon.json'), 'utf8')
    );
    const pinned = new Map<string, string>();
    const { manifest, stats } = await generateAndPinLexicon(lexiconData, {
      concurrency: 4,
      pin: async (canonical: string) => {
        const cid = cidV1Raw(canonical);
        pinned.set(cid, canonical);
        return { cid, uploaded: false };
      },
    });

    // Exact 1:1 count between emitted objects and manifest keys (no silent overwrites)
    expect(stats.total).toBe(Object.keys(manifest).length);
    expect(stats.total).toBeGreaterThan(160);

    for (const key of ['license', 'listing_observation', 'sale_availability_assessment']) {
      expect(manifest[key]?.type).toBe('class');
      expect(manifest[key]?.ipfsCid).toMatch(/^bafkrei[a-z2-7]+$/);
    }
    expect(manifest.Sale_Availability?.type).toBe('dataGroup');
    expect(manifest.Sale_Availability?.ipfsCid).toMatch(/^bafkrei[a-z2-7]+$/);

    // Sales History must preserve both property_has_sales_history (singleton) and sales_history_has_file
    const salesHistory = JSON.parse(pinned.get(manifest.Sales_History.ipfsCid)!);
    expect(salesHistory.properties.relationships.properties.property_has_sales_history.cid).toBe(
      manifest.property_to_sales_history.ipfsCid
    );
    expect(salesHistory.properties.relationships.properties.sales_history_has_file.cid).toBe(
      manifest.sales_history_to_file.ipfsCid
    );
    expect(salesHistory.properties.relationships.required).toEqual([
      'property_has_file',
      'property_has_address',
      'property_has_location',
      'source_http_request_has_source_document',
    ]);

    // County data group links through property_to_normalized_address to the normalized_address schema
    const countySchema = JSON.parse(pinned.get(manifest.County.ipfsCid)!);
    const addrRelCid = countySchema.properties.relationships.properties.property_has_address.cid;
    expect(addrRelCid).toBe(manifest.property_to_normalized_address.ipfsCid);
    const addrRelSchema = JSON.parse(pinned.get(addrRelCid)!);
    expect(addrRelSchema.properties.to.cid).toBe(manifest.normalized_address.ipfsCid);
    expect(Array.isArray(addrRelSchema.else?.allOf)).toBe(true);
    expect(addrRelSchema.else?.allOf).toHaveLength(3);
    const addrSchema = JSON.parse(pinned.get(manifest.normalized_address.ipfsCid)!);
    expect(addrSchema.properties.county_name.enum).toContain('Cobb');
    expect(addrSchema.properties.county_name.enum).toContain('Pima');
  });

  it('allows only Seed to omit source links and validates published links and examples', async () => {
    const lexicon = JSON.parse(await fs.readFile('src/data/lexicon.json', 'utf8'));
    const pinned = new Map<string, string>();
    const { manifest } = await generateAndPinLexicon(lexicon, {
      pin: async (canonical: string) => {
        const cid = cidV1Raw(canonical);
        pinned.set(cid, canonical);
        return { cid, uploaded: false };
      },
    });
    const read = (key: string) => JSON.parse(pinned.get(manifest[key].ipfsCid)!);
    const ajv = new Ajv({ strict: false, validateSchema: false });
    ajv.addFormat('cid', isValidCid);
    const source = 'source_http_request_has_source_document';
    const sourceCid = manifest[`relationship_${source}_example`].ipfsCid;
    const link = JSON.parse(pinned.get(sourceCid)!);
    expect(link).toEqual({
      from: { '/': manifest.source_http_request_example.ipfsCid },
      to: { '/': manifest.source_document_example.ipfsCid },
    });
    const linkKey = 'source_http_request_to_source_document';
    const validateLink = ajv.compile(read(linkKey));
    expect(validateLink(link)).toBe(true);
    const ref = { '/': sourceCid };
    const badLinks = [
      null,
      '',
      'x'.repeat(59),
      sourceCid,
      {},
      { '/': 'x'.repeat(59) },
      { ...ref, extra: true },
    ];
    for (const [key, entry] of Object.entries(manifest)) {
      if (entry.type !== 'relationship') continue;
      const check = ajv.compile(read(key));
      expect(check(link), key).toBe(true);
      for (const bad of badLinks) {
        expect(check({ ...link, from: bad }), key).toBe(false);
        expect(check({ ...link, to: bad }), key).toBe(false);
      }
    }

    for (const group of lexicon.data_groups) {
      const key = group.label.replace(/\s+/g, '_');
      const schema = read(key);
      const { properties, required } = schema.properties.relationships;
      expect(properties[source].items.cid, key).toBe(manifest[linkKey].ipfsCid);
      const validate = ajv.compile(schema);
      const relationships = Object.fromEntries(
        required.map((name: string) => [name, properties[name].items ? [ref] : ref])
      );
      const payload = { label: group.label, relationships };
      expect(validate(payload), key).toBe(true);
      const isSeed = group.label === 'Seed';
      for (const absent of [undefined, null]) {
        expect(
          validate({ ...payload, relationships: { ...relationships, [source]: absent } }),
          key
        ).toBe(isSeed);
      }
      for (const invalid of [[], ref, ...badLinks.map(bad => [bad])]) {
        expect(
          validate({ ...payload, relationships: { ...relationships, [source]: invalid } }),
          key
        ).toBe(false);
      }
      // A cited class brings the work link the group's dependencies ask for.
      const dependencies: Record<string, { required: string[] }> =
        schema.properties.relationships.dependencies ?? {};
      const linkOf = (other: string) => (properties[other].items ? [ref] : ref);
      for (const [name, property] of Object.entries<{ items?: unknown }>(properties)) {
        const value = property.items ? [ref] : ref;
        const companions = Object.fromEntries(
          (dependencies[name]?.required ?? []).map(other => [other, linkOf(other)])
        );
        const check = (item: unknown) =>
          validate({
            ...payload,
            relationships: { ...relationships, ...companions, [name]: item },
          });
        expect(check(value), name).toBe(true);
        expect(check(null), name).toBe(!required.includes(name));
        expect(check(property.items ? [sourceCid] : sourceCid), name).toBe(false);
      }
      if (group.example) {
        const example = read(`${key}_example`);
        expect(validate(example), ajv.errorsText(validate.errors)).toBe(true);
        expect(example.relationships[source]).toEqual(isSeed ? undefined : [ref]);
      }
    }
  });

  it('rejects duplicate classes, undefined tagged classes, duplicate relationship_type, and unresolved required relationships', async () => {
    const source = {
      from: 'source_http_request',
      to: 'source_document',
      relationship_type: 'source_http_request_has_source_document',
    };
    const baseLexicon = () => ({
      tags: [{ name: 'blockchain', classes: ['a', 'b', source.from, source.to] }],
      classes: [
        { type: 'a', properties: { x: { type: 'string' } } },
        { type: 'b', properties: { y: { type: 'string' } } },
        { type: source.from, properties: {} },
        { type: source.to, properties: {} },
      ],
      data_groups: [
        {
          label: 'Group One',
          relationships: [{ from: 'a', to: 'b', relationship_type: 'a_has_b' }, source],
          required: ['a_has_b', source.relationship_type],
          one_to_many_relationships: [source.relationship_type],
        },
        {
          label: 'Seed',
          relationships: [{ from: 'b', to: 'a', relationship_type: 'b_has_a' }, source],
          required: ['b_has_a'],
          one_to_many_relationships: [source.relationship_type],
        },
      ],
    });
    const fakePin = async (c: string) => ({ cid: cidV1Raw(c), uploaded: false });

    const dupTag = baseLexicon();
    dupTag.tags[0].classes.push('a');
    await expect(generateAndPinLexicon(dupTag, { pin: fakePin })).rejects.toThrow(
      /Duplicate class "a"/
    );

    const undefTag = baseLexicon();
    undefTag.tags[0].classes.push('ghost');
    await expect(generateAndPinLexicon(undefTag, { pin: fakePin })).rejects.toThrow(
      /undefined class "ghost"/
    );

    const dupRelType = baseLexicon();
    dupRelType.data_groups[0].relationships.push({
      from: 'b',
      to: 'a',
      relationship_type: 'a_has_b',
    });
    await expect(generateAndPinLexicon(dupRelType, { pin: fakePin })).rejects.toThrow(
      /duplicate relationship_type "a_has_b"/
    );

    const missingReq = baseLexicon();
    missingReq.data_groups[0].required.push('does_not_exist');
    await expect(generateAndPinLexicon(missingReq, { pin: fakePin })).rejects.toThrow(
      /requires "does_not_exist"/
    );

    const missingSource = baseLexicon();
    const group = missingSource.data_groups[0];
    group.relationships.pop();
    group.required = ['a_has_b'];
    group.one_to_many_relationships = [];
    await expect(generateAndPinLexicon(missingSource, { pin: fakePin })).rejects.toThrow(
      /Group One.*must require "source_http_request_has_source_document"/
    );

    const invalidExample = baseLexicon();
    Object.assign(invalidExample.data_groups[0], {
      example: { label: 'Group One', relationships: { a_has_b: { '/': cidV1Raw('example') } } },
    });
    await expect(generateAndPinLexicon(invalidExample, { pin: fakePin })).rejects.toThrow(
      /Invalid data group example "Group One".*source_http_request_has_source_document/
    );

    const optionalSource = baseLexicon();
    optionalSource.data_groups[0].required = ['a_has_b'];
    await expect(generateAndPinLexicon(optionalSource, { pin: fakePin })).rejects.toThrow(
      /Group One.*must require "source_http_request_has_source_document"/
    );

    const singleSource = baseLexicon();
    singleSource.data_groups[1].one_to_many_relationships = [];
    await expect(generateAndPinLexicon(singleSource, { pin: fakePin })).rejects.toThrow(
      /Seed.*source_http_request_has_source_document.*one-to-many/
    );

    // Distinct relationship_types sharing the same (from, to) endpoints are both preserved
    const sharedEndpoints = baseLexicon();
    sharedEndpoints.data_groups[0].relationships.push({
      from: 'a',
      to: 'b',
      relationship_type: 'a_owns_b',
    });
    const pinnedShared = new Map<string, string>();
    const sharedOut = await generateAndPinLexicon(sharedEndpoints, {
      pin: async (c: string) => {
        const cid = cidV1Raw(c);
        pinnedShared.set(cid, c);
        return { cid, uploaded: false };
      },
    });
    const groupOne = JSON.parse(pinnedShared.get(sharedOut.manifest.Group_One.ipfsCid)!);
    expect(Object.keys(groupOne.properties.relationships.properties).sort()).toEqual([
      'a_has_b',
      'a_owns_b',
      source.relationship_type,
    ]);
    expect(groupOne.properties.relationships.properties.a_has_b.cid).toBe(
      sharedOut.manifest.a_to_b.ipfsCid
    );
    expect(groupOne.properties.relationships.properties.a_owns_b.cid).toBe(
      sharedOut.manifest.a_to_b.ipfsCid
    );

    // Conflicting allOf rules for the same (from, to) relationship fail in strict mode
    const conflictingAllOf = baseLexicon();
    conflictingAllOf.data_groups[1].relationships.push({
      from: 'a',
      to: 'b',
      relationship_type: 'a_has_b_strict',
      allOf: [{ properties: { to: { required: ['y'] } } }],
    } as any);
    await expect(generateAndPinLexicon(conflictingAllOf, { pin: fakePin })).rejects.toThrow(
      /Relationship "a_to_b" has conflicting allOf rules/
    );

    // Missing class CID fails when requireCids=true
    expect(() =>
      generateJSONSchemaForRelationship(
        { type: 'relationship', from: 'a', to: 'b', relationship_type: 'a_has_b' },
        { a: 'bafkrei123' },
        { requireCids: true }
      )
    ).toThrow(/missing class CID/);

    // Unmatched relationship example fails in strict mode
    const orphanEx = baseLexicon() as any;
    orphanEx.classes.push({
      type: 'relationship',
      properties: {},
      examples: [{ from: 'a', to: 'b', type: 'orphan_rel_example' }],
    });
    await expect(generateAndPinLexicon(orphanEx, { pin: fakePin })).rejects.toThrow(
      /do not match any blockchain relationship/
    );

    // Manifest key collision (same key emitted twice with different CIDs) fails in strict mode
    const colliding = baseLexicon();
    colliding.data_groups.push({
      ...colliding.data_groups[0],
      label: 'Group_One',
    });
    await expect(
      generateBlockchainCatalog(colliding as any, {
        strict: true,
        emit: async ({ canonical }) => ({ cid: cidV1Raw(canonical), uploaded: false }),
      })
    ).rejects.toThrow(/Manifest key collision|Duplicate manifest key/);
  });

  it('handles filebaseRpc NDJSON, Retry-After 429 retries, 5xx retries, and non-retryable 4xx / not-pinned 500', async () => {
    const env = {
      FILEBASE_ACCESS_KEY: 'a',
      FILEBASE_SECRET_KEY: 'b',
      FILEBASE_BUCKET: 'c',
    };
    const sleeps: number[] = [];
    const sleepFn = async (ms: number) => {
      sleeps.push(ms);
    };

    // 429 with Retry-After -> 503 -> 200 NDJSON
    const okMock = mockHttpsRequest([
      { status: 429, body: 'slow down', headers: { 'retry-after': '3' } },
      { status: 503, body: 'unavailable' },
      { status: 200, body: '{"Hash":"bafkrei1"}\n{"Hash":"bafkrei2"}\n' },
    ]);
    const res = await filebaseRpc('add?pin=true', {
      env,
      requestFn: okMock.requestFn as any,
      sleepFn,
    });
    expect(res).toEqual([{ Hash: 'bafkrei1' }, { Hash: 'bafkrei2' }]);
    expect(sleeps).toEqual([3_000, 2_000]);

    // 403 and 302 fail immediately without retry
    const authMock = mockHttpsRequest([{ status: 403, body: 'forbidden' }]);
    await expect(
      filebaseRpc('pin/ls', { env, requestFn: authMock.requestFn as any, sleepFn })
    ).rejects.toThrow(/HTTP 403/);
    expect(authMock.calls).toHaveLength(1);

    const redirectMock = mockHttpsRequest([{ status: 302, body: 'moved' }]);
    await expect(
      filebaseRpc('add', { env, requestFn: redirectMock.requestFn as any, sleepFn })
    ).rejects.toThrow(/HTTP 302/);
    expect(redirectMock.calls).toHaveLength(1);

    // 500 "not pinned" fails immediately without retry even if text > 200 chars
    const notPinnedMock = mockHttpsRequest([
      { status: 500, body: `${'x'.repeat(250)} path is not pinned` },
    ]);
    await expect(
      filebaseRpc('pin/ls?arg=bafkrei1', {
        env,
        requestFn: notPinnedMock.requestFn as any,
        sleepFn,
      })
    ).rejects.toThrow(/not pinned/);
    expect(notPinnedMock.calls).toHaveLength(1);
  });

  it('uses immutable filenames in pinJson, skips already-pinned objects unless forced, and validates CIDs', async () => {
    const content = '{"hello":"world"}';
    const expected = cidV1Raw(content);

    const callSkip = vi.fn();
    expect(
      await pinJson(content, 'County.json', {
        call: callSkip,
        checkPinned: async () => true,
      })
    ).toEqual({ cid: expected, uploaded: false });
    expect(callSkip).not.toHaveBeenCalled();

    let uploadedName = '';
    const callUpload = vi.fn(async (_rpcPath: string, opts: any) => {
      const file = opts.body.get('file');
      uploadedName = file.name;
      return [{ Hash: expected }];
    });
    expect(
      await pinJson(content, 'County.json', {
        call: callUpload,
        checkPinned: async () => true,
        force: true,
      })
    ).toEqual({ cid: expected, uploaded: true });
    expect(uploadedName).toBe(`County-${expected}.json`);

    await expect(
      pinJson(content, 'County.json', {
        call: async () => [{ Hash: 'bafkreiwrong' }],
        checkPinned: async () => false,
      })
    ).rejects.toThrow(/CID mismatch/);

    await expect(
      pinJson(Buffer.alloc(RAW_LEAF_MAX_BYTES + 1, 0x61), 'huge.json', {
        call: callUpload,
        checkPinned: async () => false,
      })
    ).rejects.toThrow(/single raw-leaf limit/);
  });

  it('detects pinned vs unpinned CIDs and falls through to idempotent add on non-auth pin/ls errors', async () => {
    expect(
      await isPinned('bafkrei123', {
        call: async () => [{ Keys: { bafkrei123: { Type: 'recursive' } } }],
      })
    ).toBe(true);

    // Both Kubo HTTP 500 and Filebase HTTP 400 "not pinned" return false quietly (no warning)
    const quietWarnings: string[] = [];
    expect(
      await isPinned('bafkrei123', {
        call: async () => {
          throw new Error('pin/ls: HTTP 500 {"Message":"path is not pinned"}');
        },
        log: (m: string) => quietWarnings.push(m),
      })
    ).toBe(false);
    expect(
      await isPinned('bafkrei123', {
        call: async () => {
          const err: any = new Error(
            'pin/ls: HTTP 400 {"Message":"path \'bafkrei123\' is not pinned","Code":1,"Type":"error"}'
          );
          err.status = 400;
          throw err;
        },
        log: (m: string) => quietWarnings.push(m),
      })
    ).toBe(false);
    expect(quietWarnings).toEqual([]);

    // Non-auth transient error falls through with warning instead of aborting publish
    const warnings: string[] = [];
    expect(
      await isPinned('bafkrei123', {
        call: async () => {
          throw new Error('pin/ls: HTTP 502 bad gateway');
        },
        log: (m: string) => warnings.push(m),
      })
    ).toBe(false);
    expect(warnings.length).toBe(1);

    // Auth error still throws — even if the response body mentions "not pinned"
    await expect(
      isPinned('bafkrei123', {
        call: async () => {
          throw new Error('pin/ls: HTTP 401 unauthorized');
        },
      })
    ).rejects.toThrow(/HTTP 401/);

    await expect(
      isPinned('bafkrei123', {
        call: async () => {
          const err: any = new Error('pin/ls: HTTP 403 not pinned');
          err.status = 403;
          throw err;
        },
      })
    ).rejects.toThrow(/HTTP 403/);
  });

  it('verifies HEAD against origin/main (allowing docs-only advances, blocking stale publish inputs, non-ancestors, and dirty inputs)', () => {
    // Exact HEAD === origin/main succeeds
    expect(
      requireMainHead('/repo', {
        env: {},
        runGit: (...args: string[]) =>
          args[0] === 'fetch' || args[0] === 'status' ? '' : 'abc123',
      })
    ).toBe('abc123');

    // Two-push sequence: docs-only commit landed on origin/main while HEAD is an ancestor with identical publish inputs -> allowed
    expect(
      requireMainHead('/repo', {
        env: {},
        runGit: (...args: string[]) => {
          if (args[0] === 'fetch' || args[0] === 'status' || args[0] === 'merge-base') return '';
          if (args[0] === 'diff') return '';
          return args[1] === 'HEAD' ? 'schema111' : 'docs222';
        },
      })
    ).toBe('schema111');

    // Two-push sequence: origin/main updated src/data/lexicon.json after checkout -> rejected as stale
    expect(() =>
      requireMainHead('/repo', {
        env: {},
        runGit: (...args: string[]) => {
          if (args[0] === 'fetch' || args[0] === 'merge-base') return '';
          if (args[0] === 'diff') return 'src/data/lexicon.json';
          return args[1] === 'HEAD' ? 'old111' : 'new222';
        },
      })
    ).toThrow(/Refusing to publish IPNS from stale commit old111.*src\/data\/lexicon\.json/);

    // Diverged / non-ancestor commit -> rejected as non-main
    expect(() =>
      requireMainHead('/repo', {
        env: {},
        runGit: (...args: string[]) => {
          if (args[0] === 'fetch') return '';
          if (args[0] === 'merge-base') throw new Error('exit 1');
          return args[1] === 'HEAD' ? 'feat111' : 'main222';
        },
      })
    ).toThrow(/Refusing to publish IPNS from non-main commit feat111/);

    // Queued/rerun workflow whose GITHUB_SHA workflow YAML differs from origin/main -> rejected
    expect(() =>
      requireMainHead('/repo', {
        env: { GITHUB_SHA: 'olderworkflow111' },
        runGit: (...args: string[]) => {
          if (args[0] === 'fetch' || args[0] === 'status') return '';
          if (args[0] === 'diff' && args.includes('.github/workflows/publish.yml')) {
            return '.github/workflows/publish.yml';
          }
          return 'abc123';
        },
      })
    ).toThrow(/outdated workflow definition at olderworkflow111/);

    expect(() =>
      requireMainHead('/repo', {
        env: {},
        runGit: (...args: string[]) =>
          args[0] === 'fetch' ? '' : args[0] === 'status' ? ' M src/data/lexicon.json' : 'abc123',
      })
    ).toThrow(/uncommitted changes in publish inputs/);
  });

  it('verifies IPNS key-to-ID binding BEFORE calling name/publish', async () => {
    await expect(
      verifyIpnsKey('elephant-lexicon', 'k51expected', {
        call: async () => [{ Keys: [{ Name: 'elephant-lexicon', Id: 'k51other' }] }],
      })
    ).rejects.toThrow(/maps to k51other, expected LEXICON_IPNS_ID=k51expected/);

    await expect(
      verifyIpnsKey('missing-key', 'k51expected', {
        call: async () => [{ Keys: [{ Name: 'elephant-lexicon', Id: 'k51expected' }] }],
      })
    ).rejects.toThrow(/not found in Filebase key\/list/);
  });

  it('verifies key/list before publish, publishes IPNS, polls resolve + gateway + live /api/manifest', async () => {
    const manifestObj = {
      County: { ipfsCid: cidV1Raw('{"title":"County"}'), type: 'dataGroup' },
      Seed: { ipfsCid: cidV1Raw('{"title":"Seed"}'), type: 'dataGroup' },
    };
    const manifestJson = JSON.stringify(manifestObj, null, 2);
    const manifestCid = cidV1Raw(manifestJson);
    const ipnsId = 'k51qzi5uqu5dexample';
    const calls: string[] = [];
    let resolveCount = 0;

    const call = vi.fn(async (rpcPath: string) => {
      calls.push(rpcPath);
      if (rpcPath === 'key/list') return [{ Keys: [{ Name: 'elephant-lexicon', Id: ipnsId }] }];
      if (rpcPath.startsWith('add?')) return [{ Hash: manifestCid }];
      if (rpcPath.startsWith('name/resolve?')) {
        resolveCount += 1;
        if (resolveCount < 3) return [{ Path: '/ipfs/bafkreiold' }];
        return [{ Path: `/ipfs/${manifestCid}` }];
      }
      if (rpcPath.startsWith('name/publish?')) {
        // Filebase returns the key name in Name (while Kubo returns the k51... ID); both are accepted
        return [{ Name: 'elephant-lexicon', Value: manifestCid }];
      }
      throw new Error(`unexpected rpc ${rpcPath}`);
    });

    let gatewayReads = 0;
    let apiReads = 0;
    const fetchFn = vi.fn(async (url: string) => {
      if (url.includes('/ipns/')) {
        gatewayReads += 1;
        return new Response(gatewayReads === 1 ? 'stale' : manifestJson, { status: 200 });
      }
      apiReads += 1;
      // Live API returns re-serialized JSON (different whitespace) on attempt 2
      return new Response(
        apiReads === 1
          ? JSON.stringify({ County: { ipfsCid: 'bafkreiold', type: 'dataGroup' } })
          : JSON.stringify(manifestObj),
        { status: 200 }
      );
    });

    const result = await publishManifestAndIpns(manifestJson, {
      call,
      checkPinned: async () => false,
      fetchFn,
      ipnsKey: 'elephant-lexicon',
      ipnsId,
      gateway: 'https://ipfs.filebase.io',
      liveManifestUrl: 'https://lexicon.elephant.xyz/api/manifest',
      sleepFn: async () => {},
      log: () => {},
    });

    expect(result).toEqual({
      manifestCid,
      ipnsId,
      gatewayUrl: `https://ipfs.filebase.io/ipns/${ipnsId}`,
      liveManifestUrl: 'https://lexicon.elephant.xyz/api/manifest',
      uploaded: true,
    });
    expect(calls[0]).toBe('key/list');
    expect(
      calls.some(c => c.startsWith(`name/publish?arg=/ipfs/${manifestCid}&key=elephant-lexicon`))
    ).toBe(true);
    expect(gatewayReads).toBe(2);
    expect(apiReads).toBe(2);
  });

  it('requires LEXICON_IPNS_ID, supports alreadyResolved skip, forces IPNS republish on force=true, and fails on deadline expiry', async () => {
    const manifestJson = JSON.stringify({
      County: { ipfsCid: cidV1Raw('{"title":"County"}'), type: 'dataGroup' },
      Seed: { ipfsCid: cidV1Raw('{"title":"Seed"}'), type: 'dataGroup' },
    });
    const manifestCid = cidV1Raw(manifestJson);
    const ipnsId = 'k51qzi5uqu5dexample';

    await expect(
      publishManifestAndIpns(manifestJson, { ipnsKey: 'elephant-lexicon', ipnsId: '' })
    ).rejects.toThrow(/LEXICON_IPNS_ID is required/);

    // Already resolved & !force skips name/publish
    const skipCalls: string[] = [];
    await publishManifestAndIpns(manifestJson, {
      call: async (p: string) => {
        skipCalls.push(p);
        if (p === 'key/list') return [{ Keys: [{ Name: 'elephant-lexicon', Id: ipnsId }] }];
        if (p.startsWith('name/resolve?')) return [{ Path: `/ipfs/${manifestCid}` }];
        throw new Error(`unexpected ${p}`);
      },
      checkPinned: async () => true,
      fetchFn: async () => new Response(manifestJson, { status: 200 }),
      ipnsKey: 'elephant-lexicon',
      ipnsId,
      liveManifestUrl: 'https://lexicon.elephant.xyz/api/manifest',
      sleepFn: async () => {},
      log: () => {},
    });
    expect(skipCalls.some(c => c.startsWith('name/publish'))).toBe(false);

    // force=true republishes IPNS even if already resolved
    const forceCalls: string[] = [];
    await publishManifestAndIpns(manifestJson, {
      call: async (p: string) => {
        forceCalls.push(p);
        if (p === 'key/list') return [{ Keys: [{ Name: 'elephant-lexicon', Id: ipnsId }] }];
        if (p.startsWith('add?')) return [{ Hash: manifestCid }];
        if (p.startsWith('name/publish?')) return [{ Name: ipnsId, Value: `/ipfs/${manifestCid}` }];
        if (p.startsWith('name/resolve?')) return [{ Path: `/ipfs/${manifestCid}` }];
        throw new Error(`unexpected ${p}`);
      },
      checkPinned: async () => true,
      fetchFn: async () => new Response(manifestJson, { status: 200 }),
      ipnsKey: 'elephant-lexicon',
      ipnsId,
      liveManifestUrl: 'https://lexicon.elephant.xyz/api/manifest',
      force: true,
      sleepFn: async () => {},
      log: () => {},
    });
    expect(forceCalls.some(c => c.startsWith('name/publish'))).toBe(true);

    // Deadline expiry when live /api/manifest stays stale
    let t = 0;
    await expect(
      publishManifestAndIpns(manifestJson, {
        call: async (p: string) => {
          if (p === 'key/list') return [{ Keys: [{ Name: 'elephant-lexicon', Id: ipnsId }] }];
          if (p.startsWith('name/resolve?')) return [{ Path: `/ipfs/${manifestCid}` }];
          throw new Error(`unexpected ${p}`);
        },
        checkPinned: async () => true,
        fetchFn: async (url: string) =>
          url.includes('/ipns/')
            ? new Response(manifestJson, { status: 200 })
            : new Response(JSON.stringify({ County: { ipfsCid: 'stale', type: 'dataGroup' } }), {
                status: 200,
              }),
        ipnsKey: 'elephant-lexicon',
        ipnsId,
        liveManifestUrl: 'https://lexicon.elephant.xyz/api/manifest',
        deadlineMs: 1_000,
        gatewayIntervalMs: 600,
        sleepFn: async (ms: number) => {
          t += ms;
        },
        now: () => t,
        log: () => {},
      })
    ).rejects.toThrow(/did not serve the published manifest/);
    // Late response that finishes AFTER the shared deadline must still fail
    let lateClock = 0;
    await expect(
      publishManifestAndIpns(manifestJson, {
        call: async (p: string) => {
          if (p === 'key/list') return [{ Keys: [{ Name: 'elephant-lexicon', Id: ipnsId }] }];
          if (p.startsWith('name/resolve?')) return [{ Path: `/ipfs/${manifestCid}` }];
          throw new Error(`unexpected ${p}`);
        },
        checkPinned: async () => true,
        fetchFn: async () => {
          lateClock += 220;
          return new Response(manifestJson, { status: 200 });
        },
        ipnsKey: 'elephant-lexicon',
        ipnsId,
        liveManifestUrl: 'https://lexicon.elephant.xyz/api/manifest',
        deadlineMs: 100,
        gatewayIntervalMs: 50,
        sleepFn: async (ms: number) => {
          lateClock += ms;
        },
        now: () => lateClock,
        log: () => {},
      })
    ).rejects.toThrow(/did not serve the published schema-manifest\.json/);
    // Manifest pin (pin/ls and add) must receive and enforce the shared deadline
    let pinClock = 0;
    let receivedAddOpts: any = null;
    await expect(
      publishManifestAndIpns(manifestJson, {
        call: async (p: string, opts: any) => {
          if (p === 'key/list') return [{ Keys: [{ Name: 'elephant-lexicon', Id: ipnsId }] }];
          if (p.startsWith('pin/ls?')) return [{}];
          if (p.startsWith('add?')) {
            receivedAddOpts = opts;
            pinClock += 4_000;
            return [{ Hash: manifestCid }];
          }
          throw new Error(`unexpected ${p}`);
        },
        fetchFn: async () => new Response(manifestJson, { status: 200 }),
        ipnsKey: 'elephant-lexicon',
        ipnsId,
        deadlineMs: 100,
        sleepFn: async (ms: number) => {
          pinClock += ms;
        },
        now: () => pinClock,
        log: () => {},
      })
    ).rejects.toThrow(/deadline exceeded while pinning schema-manifest\.json/);
    expect(receivedAddOpts?.deadlineAt).toBe(100);
    expect(receivedAddOpts?.timeoutMs).toBe(100);

    // beforePublish hook runs immediately before EVERY mutating name/publish attempt (including retries)
    const beforeCalls: string[] = [];
    await expect(
      publishManifestAndIpns(manifestJson, {
        call: async (p: string) => {
          beforeCalls.push(p);
          if (p === 'key/list') return [{ Keys: [{ Name: 'elephant-lexicon', Id: ipnsId }] }];
          if (p.startsWith('name/resolve?')) return [{ Path: '/ipfs/bafkreiold' }];
          if (p.startsWith('name/publish?')) throw new Error('must not publish when stale');
          throw new Error(`unexpected ${p}`);
        },
        checkPinned: async () => true,
        beforePublish: () => {
          throw new Error('Refusing to publish IPNS from stale commit');
        },
        ipnsKey: 'elephant-lexicon',
        ipnsId,
        sleepFn: async () => {},
        log: () => {},
      })
    ).rejects.toThrow(/Refusing to publish IPNS from stale commit/);
    expect(beforeCalls.some(c => c.startsWith('name/publish'))).toBe(false);

    // Retry after 429 on name/publish MUST re-run beforePublish before the second mutating attempt
    let publishAttempts = 0;
    let guardRuns = 0;
    await publishManifestAndIpns(manifestJson, {
      call: async (p: string) => {
        if (p === 'key/list') return [{ Keys: [{ Name: 'elephant-lexicon', Id: ipnsId }] }];
        if (p.startsWith('name/resolve?')) {
          return [{ Path: publishAttempts >= 2 ? `/ipfs/${manifestCid}` : '/ipfs/bafkreiold' }];
        }
        if (p.startsWith('name/publish?')) {
          publishAttempts += 1;
          if (publishAttempts === 1) {
            const err: any = new Error('name/publish: HTTP 429 rate limited');
            err.status = 429;
            err.retryAfterMs = 10;
            throw err;
          }
          return [{ Name: ipnsId, Value: `/ipfs/${manifestCid}` }];
        }
        throw new Error(`unexpected ${p}`);
      },
      checkPinned: async () => true,
      fetchFn: async () => new Response(manifestJson, { status: 200 }),
      beforePublish: () => {
        guardRuns += 1;
      },
      ipnsKey: 'elephant-lexicon',
      ipnsId,
      liveManifestUrl: 'https://lexicon.elephant.xyz/api/manifest',
      sleepFn: async () => {},
      log: () => {},
    });
    expect(publishAttempts).toBe(2);
    expect(guardRuns).toBe(2);
  });

  it('rejects undefined relationship endpoints, missing Seed, malformed CIDs (with zero RPC calls), and invalid live-diff JSON', async () => {
    const raw = JSON.parse(
      await fs.readFile(path.resolve(process.cwd(), 'src/data/lexicon.json'), 'utf8')
    );

    // Misspelled relationship endpoint in a data group must fail strict generation (never drop required relationships)
    const typoEndpoint = JSON.parse(JSON.stringify(raw));
    const taxGroup = typoEndpoint.data_groups.find((g: any) => g.label === 'Tax');
    const taxRel = taxGroup.relationships.find(
      (r: any) => r.relationship_type === 'property_has_tax'
    );
    taxRel.to = 'tax_typo';
    await expect(
      generateAndPinLexicon(typoEndpoint, {
        pin: async (canonical: string) => ({ cid: cidV1Raw(canonical), uploaded: false }),
      })
    ).rejects.toThrow(/references undefined class "tax_typo"/);

    // Removing Seed's relationships must fail strict generation (never emit a manifest without Seed)
    const noSeedRels = JSON.parse(JSON.stringify(raw));
    const seedGroup = noSeedRels.data_groups.find((g: any) => g.label === 'Seed');
    seedGroup.relationships = [];
    await expect(
      generateAndPinLexicon(noSeedRels, {
        pin: async (canonical: string) => ({ cid: cidV1Raw(canonical), uploaded: false }),
      })
    ).rejects.toThrow(/Data group "Seed" emitted no valid blockchain relationships/);

    const validCountyCid = cidV1Raw('{"title":"County"}');
    const validSeedCid = cidV1Raw('{"title":"Seed"}');

    // Direct manifest validation and publishManifestAndIpns reject missing Seed, aliased Seed CID, and malformed CIDs with ZERO RPC calls
    expect(() =>
      validateCatalogManifest({ County: { ipfsCid: validCountyCid, type: 'dataGroup' } })
    ).toThrow(/missing required Seed dataGroup entry/);
    expect(() =>
      validateCatalogManifest({
        County: { ipfsCid: validSeedCid, type: 'dataGroup' },
        Seed: { ipfsCid: validSeedCid, type: 'dataGroup' },
      })
    ).toThrow(/maps non-Seed dataGroup "County" to Seed CID/);
    expect(() =>
      validateCatalogManifest({
        County: { ipfsCid: validCountyCid, type: 'dataGroup' },
        Seed: { ipfsCid: 'malformed', type: 'dataGroup' },
      })
    ).toThrow(/invalid shape or CID/);

    const zeroRpcCall = vi.fn();
    for (const badCid of ['malformed', `Qm${'1'.repeat(44)}`, `${cidV1Raw('{}')}a`]) {
      await expect(
        publishManifestAndIpns(
          JSON.stringify({
            County: { ipfsCid: validCountyCid, type: 'dataGroup' },
            Seed: { ipfsCid: badCid, type: 'dataGroup' },
          }),
          {
            call: zeroRpcCall,
            ipnsKey: 'elephant-lexicon',
            ipnsId: 'k51qzi5uqu5dexample',
          }
        )
      ).rejects.toThrow(/invalid shape or CID/);
    }
    expect(zeroRpcCall).not.toHaveBeenCalled();

    await expect(
      publishManifestAndIpns(
        JSON.stringify({ County: { ipfsCid: validCountyCid, type: 'dataGroup' } }),
        {
          call: zeroRpcCall,
          ipnsKey: 'elephant-lexicon',
          ipnsId: 'k51qzi5uqu5dexample',
        }
      )
    ).rejects.toThrow(/missing required Seed dataGroup entry/);
    expect(zeroRpcCall).not.toHaveBeenCalled();

    // fetchLiveManifest reports failure reason for HTTP errors, network errors, and HTTP 200 error payloads
    expect(
      await fetchLiveManifest('https://lexicon.test/api/manifest', {
        fetchFn: async () => new Response('down', { status: 503 }),
      })
    ).toEqual({ manifest: null, error: 'HTTP 503' });
    expect(
      await fetchLiveManifest('https://lexicon.test/api/manifest', {
        fetchFn: async () =>
          new Response(JSON.stringify({ error: 'bad catalog' }), { status: 200 }),
      })
    ).toEqual({
      manifest: null,
      error: 'Catalog manifest entry "error" has invalid shape or CID',
    });
    expect(
      await fetchLiveManifest('https://lexicon.test/api/manifest', {
        fetchFn: async () => {
          throw new Error('connect ECONNREFUSED');
        },
      })
    ).toEqual({ manifest: null, error: 'connect ECONNREFUSED' });
  });

  it('preserves singleton Sales_History property_has_sales_history wire shape and matches multiple relationship types sharing (from, to)', async () => {
    const raw = JSON.parse(
      await fs.readFile(path.resolve(process.cwd(), 'src/data/lexicon.json'), 'utf8')
    );
    const objects = new Map<string, string>();
    const { manifest } = await generateAndPinLexicon(raw, {
      pin: async (canonical: string) => {
        const cid = cidV1Raw(canonical);
        objects.set(cid, canonical);
        return { cid, uploaded: false };
      },
    });

    // Validate a singleton property_has_sales_history document against the generated Sales_History schema
    const salesSchema = JSON.parse(objects.get(manifest.Sales_History.ipfsCid)!);
    expect(salesSchema.properties.relationships.properties.property_has_sales_history.type).toEqual(
      ['object', 'null']
    );
    expect(salesSchema.properties.relationships.properties.property_has_sales_history.cid).toBe(
      manifest.property_to_sales_history.ipfsCid
    );
    expect(salesSchema.properties.relationships.properties.sales_history_has_file.cid).toBe(
      manifest.sales_history_to_file.ipfsCid
    );

    const validate = createDraft07Validator();
    expect(() => validate(salesSchema, 'Sales_History')).not.toThrow();
    const ajv = new Ajv({ strict: false });
    ajv.addFormat('cid', isValidCid);
    const { $schema: _ignoredSchema, ...compilableSalesSchema } = salesSchema;
    void _ignoredSchema;
    const checkSales = ajv.compile(compilableSalesSchema);
    expect(
      checkSales({
        label: 'Sales History',
        relationships: {
          property_has_file: [{ '/': cidV1Raw('file') }],
          property_has_sales_history: { '/': cidV1Raw('sale') },
          property_has_address: { '/': cidV1Raw('address') },
          property_has_location: { '/': cidV1Raw('location') },
          source_http_request_has_source_document: [
            { '/': manifest.relationship_source_http_request_has_source_document_example.ipfsCid },
          ],
        },
      })
    ).toBe(true);

    // Adding an example for a second relationship_type sharing (homeowners_association -> company) must succeed
    const withSecondRelExample = JSON.parse(JSON.stringify(raw));
    const relClass = withSecondRelExample.classes.find((c: any) => c.type === 'relationship');
    relClass.examples = [
      ...(relClass.examples || []),
      {
        type: 'homeowners_association_has_property_management',
        from: { '/': cidV1Raw('from') },
        to: { '/': cidV1Raw('to') },
      },
    ];
    const secondRun = await generateAndPinLexicon(withSecondRelExample, {
      pin: async (canonical: string) => ({ cid: cidV1Raw(canonical), uploaded: false }),
    });
    expect(
      secondRun.manifest.relationship_homeowners_association_has_property_management_example
    ).toBeDefined();
  });

  it('diffs and compares manifests accurately', () => {
    expect(
      manifestsEqual(
        { County: { ipfsCid: 'a', type: 'dataGroup' } },
        { County: { ipfsCid: 'a', type: 'dataGroup' } }
      )
    ).toBe(true);
    expect(
      manifestsEqual(
        { County: { ipfsCid: 'a', type: 'dataGroup' } },
        { County: { ipfsCid: 'b', type: 'dataGroup' } }
      )
    ).toBe(false);

    const diff = diffManifests(
      {
        County: { ipfsCid: 'cid-old', type: 'dataGroup' },
        company: { ipfsCid: 'cid-same', type: 'class' },
        removed_item: { ipfsCid: 'cid-del', type: 'class' },
      },
      {
        County: { ipfsCid: 'cid-new', type: 'dataGroup' },
        company: { ipfsCid: 'cid-same', type: 'class' },
        license: { ipfsCid: 'cid-add', type: 'class' },
      }
    );

    expect(diff.added.map((e: any) => e.key)).toEqual(['license']);
    expect(diff.updated.map((e: any) => e.key)).toEqual(['County']);
    expect(diff.removed.map((e: any) => e.key)).toEqual(['removed_item']);
    expect(diff.unchanged.map((e: any) => e.key)).toEqual(['company']);
  });
});
