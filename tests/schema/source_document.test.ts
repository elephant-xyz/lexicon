import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import lexiconJson from '../../src/data/lexicon.json';
import { generateJSONSchemaForClass } from '../../vite-plugins/json-schema-generator';
import type { LexiconData } from '../../src/types/lexicon';

const lexicon = lexiconJson as unknown as LexiconData;
const SAMPLE_ARCHIVE_URI = 'ipfs://bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi';

function compileSourceDocumentValidator() {
  const cls = lexicon.classes.find(candidate => candidate.type === 'source_document');
  expect(cls).toBeDefined();

  const schema = generateJSONSchemaForClass(cls!);
  const ajv = new Ajv({ allErrors: true, strict: false, validateSchema: false });
  addFormats(ajv);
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

    // Bundled example validates cleanly and decodes back to valid HTML
    expect(validate(cls.example), JSON.stringify(validate.errors)).toBe(true);
    const decoded = gunzipSync(Buffer.from(cls.example!.content as string, 'base64')).toString(
      'utf8'
    );
    expect(decoded).toContain('<!doctype html>');
  });

  it('validates individual captures and rejects archive_ipfs_url on individual scope', () => {
    const { validate } = compileSourceDocumentValidator();

    // Valid inline gzip capture (archive_ipfs_url omitted)
    expect(
      validate({
        name: 'property-detail',
        scope: 'individual',
        content_type: 'text/html',
        content_encoding: 'gzip',
        content: 'H4sIAAAAAAAAA7PJSM3JyVcozy/KSQEAFv29/QwAAAA=',
      })
    ).toBe(true);

    // Valid inline identity JSON capture with explicit null archive_ipfs_url
    expect(
      validate({
        name: 'input.json',
        scope: 'individual',
        content_type: 'application/json',
        content_encoding: 'identity',
        content: '{"parcel":"10101001D"}',
        archive_ipfs_url: null,
      })
    ).toBe(true);

    // Rejects individual capture when archive_ipfs_url is populated
    expect(
      validate({
        name: 'property-detail',
        scope: 'individual',
        content_type: 'text/html',
        content_encoding: 'identity',
        content: '<html></html>',
        archive_ipfs_url: SAMPLE_ARCHIVE_URI,
      })
    ).toBe(false);

    // Rejects individual capture missing content or content_encoding
    expect(
      validate({
        name: 'property-detail',
        scope: 'individual',
        content_type: 'text/html',
        content_encoding: 'gzip',
      })
    ).toBe(false);
    expect(
      validate({
        name: 'property-detail',
        scope: 'individual',
        content_type: 'text/html',
        content: '<html></html>',
      })
    ).toBe(false);

    // Rejects individual capture with null content or null content_encoding
    expect(
      validate({
        name: 'property-detail',
        scope: 'individual',
        content_type: 'text/html',
        content_encoding: 'gzip',
        content: null,
      })
    ).toBe(false);
    expect(
      validate({
        name: 'property-detail',
        scope: 'individual',
        content_type: 'text/html',
        content_encoding: null,
        content: '<html></html>',
      })
    ).toBe(false);
  });

  it('validates archive documents and rejects content/content_encoding on archive scope', () => {
    const { validate } = compileSourceDocumentValidator();

    // Valid archive document (content and content_encoding omitted)
    expect(
      validate({
        name: 'real_acct.txt.gz',
        scope: 'archive',
        content_type: 'text/plain',
        archive_ipfs_url: SAMPLE_ARCHIVE_URI,
      })
    ).toBe(true);

    // Valid archive document with explicit null content and content_encoding
    expect(
      validate({
        name: 'DCPAO-REAL-ESTATE.zip',
        scope: 'archive',
        content_type: 'text/csv',
        archive_ipfs_url: SAMPLE_ARCHIVE_URI,
        content: null,
        content_encoding: null,
      })
    ).toBe(true);

    // Rejects archive document when content is populated
    expect(
      validate({
        name: 'real_acct.txt.gz',
        scope: 'archive',
        content_type: 'text/plain',
        archive_ipfs_url: SAMPLE_ARCHIVE_URI,
        content: 'row1|row2',
      })
    ).toBe(false);

    // Rejects archive document when content_encoding is populated
    expect(
      validate({
        name: 'real_acct.txt.gz',
        scope: 'archive',
        content_type: 'text/plain',
        archive_ipfs_url: SAMPLE_ARCHIVE_URI,
        content_encoding: 'gzip',
      })
    ).toBe(false);

    // Rejects archive document missing archive_ipfs_url or with null archive_ipfs_url
    expect(
      validate({
        name: 'real_acct.txt.gz',
        scope: 'archive',
        content_type: 'text/plain',
      })
    ).toBe(false);
    expect(
      validate({
        name: 'real_acct.txt.gz',
        scope: 'archive',
        content_type: 'text/plain',
        archive_ipfs_url: null,
      })
    ).toBe(false);

    // Rejects invalid scope, invalid content_type, empty content, and extra keys
    expect(
      validate({
        name: 'property-detail',
        scope: 'inline',
        content_type: 'text/html',
        content_encoding: 'identity',
        content: '<html></html>',
      })
    ).toBe(false);
    expect(
      validate({
        name: 'property-detail',
        scope: 'individual',
        content_type: 'image/png',
        content_encoding: 'identity',
        content: 'png',
      })
    ).toBe(false);
    expect(
      validate({
        name: 'property-detail',
        scope: 'individual',
        content_type: 'text/html',
        content_encoding: 'identity',
        content: '',
      })
    ).toBe(false);
    expect(
      validate({
        name: 'property-detail',
        scope: 'individual',
        content_type: 'text/html',
        content_encoding: 'identity',
        content: '<html></html>',
        captured_at: '2026-12-09T00:00:00Z',
      })
    ).toBe(false);
  });

  it('links source_http_request and work to source_document across every non-Seed data group (keeping Seed pure)', () => {
    const seed = lexicon.data_groups.find(group => group.label === 'Seed');
    expect(seed).toBeDefined();
    expect(
      seed!.relationships.some(
        rel => rel.from === 'source_document' || rel.to === 'source_document'
      )
    ).toBe(false);

    for (const group of lexicon.data_groups) {
      if (group.label === 'Seed') continue;

      expect(
        group.relationships,
        `${group.label}: source_http_request_has_source_document`
      ).toContainEqual({
        type: 'relationship',
        from: 'source_http_request',
        to: 'source_document',
        relationship_type: 'source_http_request_has_source_document',
      });
      expect(
        group.one_to_many_relationships,
        `${group.label}: source_http_request_has_source_document`
      ).toContain('source_http_request_has_source_document');
      expect(group.required ?? [], `${group.label}: optional`).not.toContain(
        'source_http_request_has_source_document'
      );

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
