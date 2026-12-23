import { gzipSync, zstdCompressSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import lexiconJson from '../../src/data/lexicon.json';
import { generateJSONSchemaForClass } from '../../vite-plugins/json-schema-generator';
import { isValidCid } from '../../vite-plugins/json-schema-generator/cid.mjs';
import type { LexiconData } from '../../src/types/lexicon';

const lexicon = lexiconJson as unknown as LexiconData;
const SAMPLE_ARCHIVE_URI = 'ipfs://bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi';

const linked = {
  name: 'page',
  scope: 'individual',
  content_type: 'text/html',
  content_encoding: 'tar.gz',
  content: { '/': 'bafkreihbhlzyu5v2sdhxthky2qewcuo4rkcufq7ctmgy3fdztjpciu7x5m' },
};

function compileSourceDocumentValidator() {
  const cls = lexicon.classes.find(candidate => candidate.type === 'source_document');
  expect(cls).toBeDefined();

  const schema = generateJSONSchemaForClass(cls!);
  const ajv = new Ajv({ allErrors: true, strict: false, validateSchema: false });
  addFormats(ajv);
  ajv.addFormat('cid', isValidCid);
  ajv.addFormat('ipfs_uri', value => /^ipfs:\/\/[A-Za-z0-9]{46,64}$/.test(value));

  return { cls: cls!, schema, validate: ajv.compile(schema) };
}

describe('source_document class and data-group wiring', () => {
  it('defines source_document as a blockchain class with mutually exclusive individual vs archive scopes', () => {
    const blockchainTag = lexicon.tags.find(tag => tag.name === 'blockchain');
    expect(blockchainTag?.classes).toContain('source_document');

    const { cls, schema, validate } = compileSourceDocumentValidator();
    expect(cls.container_name).toBe('source_documents');
    expect(schema.required).toEqual(['name', 'scope', 'content_type']);
    expect(Object.keys(schema.properties as Record<string, unknown>)).toEqual([
      'name',
      'scope',
      'content_type',
      'content_encoding',
      'content',
      'archive_ipfs_url',
    ]);
    expect(schema.additionalProperties).toBe(false);
    expect(Array.isArray(schema.allOf)).toBe(true);

    expect(validate(cls.example), JSON.stringify(validate.errors)).toBe(true);
    expect(cls.example).toMatchObject({ scope: 'individual', content_encoding: 'tar.gz' });
  });

  it('accepts a tar.gz file linked from an individual capture', () => {
    const { validate } = compileSourceDocumentValidator();
    expect(validate(linked), JSON.stringify(validate.errors)).toBe(true);
  });

  it('requires exactly one valid IPLD link for tar.gz', () => {
    const { validate } = compileSourceDocumentValidator();
    const cid = linked.content['/'];
    for (const content of [
      cid,
      'ipfs://' + cid,
      {},
      { '/': 'bad-cid' },
      { '/': cid.slice(0, -1) },
      { '/': cid, filename: 'page.html' },
      { '/': './page.html.tar.gz' },
    ]) {
      expect(validate({ ...linked, content }), JSON.stringify(content)).toBe(false);
    }
    for (const content_encoding of ['identity', 'gzip', 'zstd']) {
      expect(validate({ ...linked, content_encoding }), content_encoding).toBe(false);
    }
    expect(validate({ ...linked, archive_ipfs_url: SAMPLE_ARCHIVE_URI })).toBe(false);
    expect(validate({ ...linked, scope: 'archive', archive_ipfs_url: SAMPLE_ARCHIVE_URI })).toBe(
      false
    );
  });

  it.each([
    ['identity', 'application/json', '{"parcel":"10101001D"}'],
    ['gzip', 'text/html', gzipSync('<html></html>').toString('base64')],
    ['zstd', 'text/plain', zstdCompressSync('hello').toString('base64')],
  ])('rejects inline %s individual captures', (content_encoding, content_type, content) => {
    const { validate } = compileSourceDocumentValidator();
    expect(validate({ ...linked, content_encoding, content_type, content })).toBe(false);
  });

  it('requires both the link and encoding for individual captures', () => {
    const { validate } = compileSourceDocumentValidator();
    expect(validate({ ...linked, archive_ipfs_url: null })).toBe(true);
    for (const field of ['content', 'content_encoding']) {
      expect(validate({ ...linked, [field]: null })).toBe(false);
      expect(validate({ ...linked, [field]: undefined })).toBe(false);
    }
  });

  it('requires a shared archive URI and allows omitted or null capture fields', () => {
    const { validate } = compileSourceDocumentValidator();
    const archive = {
      name: 'real_acct.txt.gz',
      scope: 'archive',
      content_type: 'text/plain',
      archive_ipfs_url: SAMPLE_ARCHIVE_URI,
    };
    expect(validate(archive)).toBe(true);
    expect(validate({ ...archive, content: null, content_encoding: null })).toBe(true);
    expect(validate({ ...archive, content: linked.content })).toBe(false);
    expect(validate({ ...archive, content_encoding: 'tar.gz' })).toBe(false);
    expect(validate({ ...archive, archive_ipfs_url: undefined })).toBe(false);
    expect(validate({ ...archive, archive_ipfs_url: null })).toBe(false);
  });

  it('rejects invalid scope, MIME type and extra fields', () => {
    const { validate } = compileSourceDocumentValidator();
    expect(validate({ ...linked, scope: 'inline' })).toBe(false);
    expect(validate({ ...linked, content_type: 'image/png' })).toBe(false);
    expect(validate({ ...linked, captured_at: '2026-12-09T00:00:00Z' })).toBe(false);
  });

  it('requires a request-to-document link in every data group except Seed and Upload', () => {
    const source = 'source_http_request_has_source_document';
    for (const group of lexicon.data_groups as any[]) {
      if (group.source_link === false) {
        expect(
          group.relationships.map((rel: any) => rel.relationship_type),
          group.label
        ).not.toContain(source);
        continue;
      }
      expect(group.relationships, group.label).toContainEqual({
        type: 'relationship',
        from: 'source_http_request',
        to: 'source_document',
        relationship_type: source,
      });
      expect(group.one_to_many_relationships, group.label).toContain(source);
      expect(group.required?.includes(source) ?? false, group.label).toBe(group.label !== 'Seed');
    }
  });

  it('keeps work-to-document links optional outside Seed', () => {
    for (const group of lexicon.data_groups as any[]) {
      if (group.label === 'Seed' || group.source_link === false) continue;

      expect(group.relationships, `${group.label}: work_has_source_document`).toContainEqual({
        type: 'relationship',
        from: 'work',
        to: 'source_document',
        relationship_type: 'work_has_source_document',
      });
      expect(group.one_to_many_relationships, `${group.label}: work_has_source_document`).toContain(
        'work_has_source_document'
      );
      expect(group.required ?? [], `${group.label}: optional`).not.toContain(
        'work_has_source_document'
      );
    }
  });
});
