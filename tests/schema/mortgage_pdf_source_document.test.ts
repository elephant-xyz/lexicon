import { gunzipSync, gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import lexiconJson from '../../src/data/lexicon.json';
import {
  generateJSONSchemaForClass,
  generateJSONSchemaForDataGroup,
} from '../../vite-plugins/json-schema-generator';
import { isValidCid } from '../../vite-plugins/json-schema-generator/cid.mjs';
import type { LexiconData } from '../../src/types/lexicon';

const lexicon = lexiconJson as unknown as LexiconData;

// A one-page PDF exercises the legacy inline gzip and base64 encoding.
const PDF_BYTES = Buffer.from(
  '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n' +
    '2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n' +
    '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]>>endobj\n' +
    'trailer<</Root 1 0 R>>\n%%EOF\n',
  'latin1'
);
const PDF_CONTENT = gzipSync(PDF_BYTES).toString('base64');
const CID = { '/': 'bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi' };

function ajv() {
  const instance = new Ajv({ allErrors: true, strict: false, validateSchema: false });
  addFormats(instance);
  instance.addFormat('ipfs_uri', value => /^ipfs:\/\/[A-Za-z0-9]{46,64}$/.test(value));
  instance.addFormat('cid', isValidCid);
  return instance;
}

function sourceDocumentValidator() {
  const cls = lexicon.classes.find(candidate => candidate.type === 'source_document');
  expect(cls).toBeDefined();
  return ajv().compile(generateJSONSchemaForClass(cls!));
}

function mortgage() {
  const group = lexicon.data_groups.find(candidate => candidate.label === 'Mortgage');
  expect(group).toBeDefined();
  return group!;
}

function mortgageValidator() {
  const group = mortgage();
  const relationshipCids = Object.fromEntries(
    group.relationships.map(relationship => [
      `${relationship.from}_to_${relationship.to}`,
      { cid: '', relationshipType: relationship.relationship_type },
    ])
  );
  const schema = generateJSONSchemaForDataGroup(
    group,
    relationshipCids,
    lexicon.data_groups.map(candidate => candidate.label)
  );
  return ajv().compile(schema);
}

describe('mortgage PDFs as source documents', () => {
  it('accepts a PDF source_document whose content is base64 of the gzipped raw bytes', () => {
    const validate = sourceDocumentValidator();
    const document = {
      name: 'deed-of-trust-2024-0012345.pdf',
      scope: 'individual',
      content_type: 'application/pdf',
      content_encoding: 'gzip',
      content: PDF_CONTENT,
    };
    expect(validate(document), JSON.stringify(validate.errors)).toBe(true);
    expect(validate({ ...document, content_encoding: 'zstd' })).toBe(true);
    // The payload is the PDF itself, byte for byte.
    expect(gunzipSync(Buffer.from(document.content, 'base64')).equals(PDF_BYTES)).toBe(true);
  });

  it('accepts one linked tar.gz for an individual PDF', () => {
    const validate = sourceDocumentValidator();
    const document = {
      name: 'document',
      scope: 'individual',
      content_type: 'application/pdf',
      content_encoding: 'tar.gz',
      content: { '/': 'bafybeiarp6briejogf4v3odbs3zypuz45fdz3i452oglemjaf4mzbz4f4a' },
    };
    expect(validate(document), JSON.stringify(validate.errors)).toBe(true);
  });

  it('rejects a PDF sent as raw text, without an encoding, or as a shared archive', () => {
    const validate = sourceDocumentValidator();
    const base = {
      name: 'deed-of-trust.pdf',
      scope: 'individual',
      content_type: 'application/pdf',
      content: PDF_CONTENT,
    };
    expect(validate({ ...base, content_encoding: 'identity' })).toBe(false);
    expect(validate(base)).toBe(false);
    expect(
      validate({
        name: 'deed-of-trust.pdf',
        scope: 'archive',
        content_type: 'application/pdf',
        archive_ipfs_url: 'ipfs://bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi',
      })
    ).toBe(false);
  });

  it('keeps identity encoding for text types', () => {
    const validate = sourceDocumentValidator();
    expect(
      validate({
        name: 'input.json',
        scope: 'individual',
        content_type: 'application/json',
        content_encoding: 'identity',
        content: '{"a":1}',
      })
    ).toBe(true);
  });

  it('drops file from Mortgage: no loan_has_file, file_has_source_http_request or file_has_work', () => {
    const types = mortgage().relationships.map(relationship => relationship.relationship_type);
    for (const removed of ['loan_has_file', 'file_has_source_http_request', 'file_has_work']) {
      expect(types).not.toContain(removed);
    }
    expect(mortgage().relationships.some(r => r.from === 'file' || r.to === 'file')).toBe(false);
    // A loan reaches its PDF through the request that captured it.
    expect(types).toContain('loan_has_source_http_request');
    expect(types).toContain('source_http_request_has_source_document');
  });

  it('rejects a Mortgage data group that links a file, and accepts one without', () => {
    const validate = mortgageValidator();
    const relationships = {
      source_http_request_has_source_document: [CID],
      loan_has_source_http_request: [CID],
      loan_has_address: [CID],
    };
    expect(validate({ label: 'Mortgage', relationships }), JSON.stringify(validate.errors)).toBe(
      true
    );
    expect(
      validate({ label: 'Mortgage', relationships: { ...relationships, loan_has_file: [CID] } })
    ).toBe(false);
    expect(
      validate({
        label: 'Mortgage',
        relationships: { ...relationships, file_has_source_http_request: [CID] },
      })
    ).toBe(false);
  });

  it('leaves file in the other data groups that still use it', () => {
    const stillUsing = lexicon.data_groups
      .filter(group => group.relationships.some(r => r.from === 'file' || r.to === 'file'))
      .map(group => group.label)
      .sort();
    expect(stillUsing).toEqual([
      'County',
      'Photo',
      'Photo Metadata',
      'Property Improvement',
      'Sale Availability',
      'Sales History',
      'Tax',
    ]);
  });
});
