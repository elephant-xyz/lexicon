import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import handler, { PUBLISHED_LEXICON_IPNS } from '../../api/manifest';

const manifest = {
  property: {
    ipfsCid: 'bafkreidmp2ndoc2efglfjezsr3jhzuk25ihunuagwqcpt6dtf2sf36cjau',
    type: 'class',
  },
};

describe('published Filebase catalog reader', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    delete process.env.LEXICON_MANIFEST_IPNS;
    delete process.env.LEXICON_MANIFEST_URL;
  });

  afterEach(() => {
    delete process.env.LEXICON_MANIFEST_IPNS;
    delete process.env.LEXICON_MANIFEST_URL;
  });

  it('reads the published lexicon IPNS catalog, whatever the deployment settings say', async () => {
    process.env.LEXICON_MANIFEST_IPNS = 'k51-some-other-name';
    process.env.LEXICON_MANIFEST_URL = 'https://ipfs.filebase.io/ipfs/bafy-pinned-old-catalog';
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify(manifest), { status: 200 }))
    );

    const response = await handler();

    expect(response.status).toBe(200);
    expect(response.headers.get('X-Lexicon-Manifest-Source')).toBe('filebase');
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith(
      `https://ipfs.filebase.io/ipns/${PUBLISHED_LEXICON_IPNS}`,
      expect.objectContaining({ cache: 'no-store' })
    );
    expect(response.headers.get('Cache-Control')).toBe('no-store');
  });

  it('retries transient 502 and dropped-body responses before succeeding', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 502 })
      .mockResolvedValueOnce({
        ok: true,
        text: vi.fn().mockRejectedValue(new TypeError('body stream interrupted')),
      })
      .mockResolvedValueOnce(new Response(JSON.stringify(manifest), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const response = await handler();

    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('rejects an empty manifest object with 502 without retrying', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const response = await handler();

    expect(response.status).toBe(502);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('fails fast on malformed JSON body with 502 without retrying', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const response = await handler();

    expect(response.status).toBe(502);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('fails fast on non-retryable HTTP 404 without retrying', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 404 });
    vi.stubGlobal('fetch', fetchMock);

    const response = await handler();

    expect(response.status).toBe(502);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
