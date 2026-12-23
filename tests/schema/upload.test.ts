import { describe, it, expect } from 'vitest';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import { isValidCid } from '../../vite-plugins/json-schema-generator/cid.mjs';
import lexicon from '../../src/data/lexicon.json';
import {
  generateJSONSchemaForClass,
  generateJSONSchemaForDataGroup,
} from '../../vite-plugins/json-schema-generator';

const CLASSES = [
  'data_group_index',
  'data_group_index_shard',
  'county_tables',
  'county_table',
  'county_table_part',
];
const CID = 'bafkreifvrvlob5uulheto2xk7i2nlzwmcktz4azqabwxjin374hx4xlcqy';

const ajv = new Ajv({ allErrors: true, strict: false, validateSchema: false, logger: false });
addFormats(ajv);
ajv.addFormat('cid', isValidCid);

const cls = (name: string) => lexicon.classes.find(candidate => candidate.type === name) as any;
const validator = (name: string) => ajv.compile(generateJSONSchemaForClass(cls(name)));
const upload = lexicon.data_groups.find(group => group.label === 'Upload') as any;

describe('upload classes', () => {
  it('are blockchain classes', () => {
    const blockchain = lexicon.tags.find(tag => tag.name === 'blockchain')!.classes;
    for (const name of CLASSES) expect(blockchain, name).toContain(name);
  });

  it('pin the index label and version', () => {
    const validate = validator('data_group_index');
    const index = cls('data_group_index').example;
    expect(validate(index)).toBe(true);
    expect(validate({ ...index, label: 'Index' })).toBe(false);
    expect(validate({ ...index, version: 2 })).toBe(false);
    expect(validate({ ...index, count: 0 })).toBe(false);
    expect(validate({ ...index, schema: 'not-a-cid' })).toBe(false);
    // Shards are edges now, not an inline list.
    expect(validate({ ...index, shards: [{ '/': CID }] })).toBe(false);
  });

  it('caps a shard at 5000 data groups', () => {
    const validate = validator('data_group_index_shard');
    const group = { '/': CID };
    expect(validate({ position: 0, groups: Array(5000).fill(group) })).toBe(true);
    expect(validate({ position: 0, groups: Array(5001).fill(group) })).toBe(false);
    expect(validate({ position: 0, groups: [] })).toBe(false);
    expect(validate({ position: 0, groups: [CID] })).toBe(false);
  });

  it('pin the tables label, version and codec', () => {
    const validate = validator('county_tables');
    const tables = cls('county_tables').example;
    expect(validate(tables)).toBe(true);
    expect(validate({ ...tables, codec: 'gzip' })).toBe(false);
    expect(validate({ ...tables, version: 1 })).toBe(false);
    expect(validate({ ...tables, county_root: { '/': CID } })).toBe(false);
  });

  it('require a link to the part bytes', () => {
    const validate = validator('county_table_part');
    const part = cls('county_table_part').example;
    expect(validate(part)).toBe(true);
    expect(validate({ ...part, content: CID })).toBe(false);
    expect(validate({ ...part, bytes: 0 })).toBe(false);
  });
});

describe('Upload data group', () => {
  const relationshipCids = Object.fromEntries(
    upload.relationships.map((rel: any) => [
      `${rel.from}_to_${rel.to}`,
      { cid: CID, relationshipType: rel.relationship_type },
    ])
  );
  const labels = lexicon.data_groups.map(group => group.label);

  it('links the index to its shards and the tables to the index, tables and parts', () => {
    expect(upload.source_link).toBe(false);
    expect(upload.relationships.map((rel: any) => rel.relationship_type)).toEqual([
      'data_group_index_has_data_group_index_shard',
      'county_tables_has_data_group_index',
      'county_tables_has_county_table',
      'county_table_has_county_table_part',
    ]);
    expect(upload.required).toEqual(['data_group_index_has_data_group_index_shard']);
  });

  it('needs no source link and accepts its example', () => {
    const schema = generateJSONSchemaForDataGroup(upload, relationshipCids, labels, {
      strict: true,
    });
    const props = schema.properties.relationships.properties as Record<string, unknown>;
    expect(props.source_http_request_has_source_document).toBeUndefined();
    expect(ajv.validate(schema, upload.example), ajv.errorsText()).toBe(true);
  });

  it('refuses source_link: false on a group that defines the source link', () => {
    const county = lexicon.data_groups.find(group => group.label === 'County') as any;
    expect(() =>
      generateJSONSchemaForDataGroup({ ...county, source_link: false }, {}, labels)
    ).toThrow(/source_link: false/);
  });

  it('still requires the source link on every other non-Seed group', () => {
    const county = lexicon.data_groups.find(group => group.label === 'County') as any;
    const withoutSource = {
      ...county,
      required: county.required.filter(
        (name: string) => name !== 'source_http_request_has_source_document'
      ),
    };
    expect(() => generateJSONSchemaForDataGroup(withoutSource, {}, labels)).toThrow(
      /must require "source_http_request_has_source_document"/
    );
  });
});
