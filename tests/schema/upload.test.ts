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
  'data_group_reference',
  'tabular_export',
  'tabular_export_table',
  'tabular_export_part',
];
const CID = 'bafkreifvrvlob5uulheto2xk7i2nlzwmcktz4azqabwxjin374hx4xlcqy';

const ajv = new Ajv({ allErrors: true, strict: false, validateSchema: false, logger: false });
addFormats(ajv);
ajv.addFormat('cid', isValidCid);

const cls = (name: string) => lexicon.classes.find(candidate => candidate.type === name) as any;
const validator = (name: string) => ajv.compile(generateJSONSchemaForClass(cls(name)));
const group = (label: string) => lexicon.data_groups.find(item => item.label === label) as any;
const labels = lexicon.data_groups.map(item => item.label);

describe('upload classes', () => {
  it('are blockchain classes with a required id: merkle_cid, or block_cid for real blocks', () => {
    const blockchain = lexicon.tags.find(tag => tag.name === 'blockchain')!.classes;
    for (const name of CLASSES) {
      expect(blockchain, name).toContain(name);
      const validate = validator(name);
      const example = cls(name).example;
      expect(validate(example), name).toBe(true);
      const id = ['data_group_reference', 'tabular_export_part'].includes(name)
        ? 'block_cid'
        : 'merkle_cid';
      const { [id]: _, ...withoutId } = example;
      expect(validate(withoutId), name).toBe(false);
      expect(validate({ ...example, [id]: 'not-a-cid' }), name).toBe(false);
    }
  });

  it('pin the index label and format version as strings', () => {
    const validate = validator('data_group_index');
    const index = cls('data_group_index').example;
    expect(validate({ ...index, label: 'Index' })).toBe(false);
    expect(validate({ ...index, format_version: '2' })).toBe(false);
    expect(validate({ ...index, format_version: 3 })).toBe(false);
    expect(validate({ ...index, count: 0 })).toBe(false);
    // Shards are edges now, not an inline list.
    expect(validate({ ...index, shards: [{ '/': CID }] })).toBe(false);
  });

  it('cap a shard at 5000 data groups through the reference position', () => {
    expect(cls('data_group_reference').properties.position.maximum).toBe(4999);
    const validate = validator('data_group_reference');
    expect(validate({ block_cid: { '/': CID }, position: 4999 })).toBe(true);
    expect(validate({ block_cid: { '/': CID }, position: -1 })).toBe(false);
    // block_cid is an IPLD link, so pinning the upload pins the data group; a bare string is refused.
    expect(validate({ block_cid: CID, position: 0 })).toBe(false);
    // The class generator does not emit maximum for any class yet (school scores and
    // geometry bounds included), so only the Model enforces the cap. Pinned here so a
    // generator fix shows up as a deliberate change.
    expect(validate({ block_cid: { '/': CID }, position: 5000 })).toBe(true);
  });

  it('pin the export label, format version and codec', () => {
    const validate = validator('tabular_export');
    const exported = cls('tabular_export').example;
    expect(validate({ ...exported, codec: 'gzip' })).toBe(false);
    expect(validate({ ...exported, format_version: '1' })).toBe(false);
    expect(validate({ ...exported, county_root: { '/': CID } })).toBe(false);
  });
});

describe('Upload and Upload Tables data groups', () => {
  const schemaFor = (label: string) => {
    const dataGroup = group(label);
    const relationshipCids = Object.fromEntries(
      dataGroup.relationships.map((rel: any) => [
        `${rel.from}_to_${rel.to}`,
        { cid: CID, relationshipType: rel.relationship_type },
      ])
    );
    return generateJSONSchemaForDataGroup(dataGroup, relationshipCids, labels, { strict: true });
  };

  it('are the only groups without a source link', () => {
    const exempt = lexicon.data_groups
      .filter(item => (item as any).source_link === false)
      .map(item => item.label);
    expect(exempt).toEqual(['Upload', 'Upload Tables', 'Configuration']);
  });

  it('Upload requires the index-to-shard and shard-to-data-group edges', () => {
    const upload = group('Upload');
    expect(upload.relationships.map((rel: any) => rel.relationship_type)).toEqual([
      'data_group_index_has_data_group_index_shard',
      'data_group_index_shard_has_data_group_reference',
    ]);
    expect(upload.required).toEqual(upload.one_to_many_relationships);
  });

  it('Upload Tables requires its index, tables and parts', () => {
    const tables = group('Upload Tables');
    expect(tables.required).toEqual([
      'tabular_export_has_data_group_index',
      'tabular_export_has_tabular_export_table',
      'tabular_export_table_has_tabular_export_part',
    ]);
    const schema = schemaFor('Upload Tables');
    const { tabular_export_has_tabular_export_table: _, ...noTables } =
      tables.example.relationships;
    expect(ajv.validate(schema, { ...tables.example, relationships: noTables })).toBe(false);
  });

  it.each(['Upload', 'Upload Tables'])('%s needs no source link and accepts its example', label => {
    const schema = schemaFor(label);
    const props = schema.properties.relationships.properties as Record<string, unknown>;
    expect(props.source_http_request_has_source_document).toBeUndefined();
    expect(ajv.validate(schema, group(label).example), ajv.errorsText()).toBe(true);
  });
});

describe('source_link flag in the generator', () => {
  const county = () => lexicon.data_groups.find(item => item.label === 'County') as any;

  it('refuses source_link: false on a group that defines the source link', () => {
    expect(() =>
      generateJSONSchemaForDataGroup({ ...county(), source_link: false }, {}, labels)
    ).toThrow(/source_link: false/);
  });

  it('does not crash on a source_link: false group without relationships', () => {
    expect(() =>
      generateJSONSchemaForDataGroup(
        { label: 'Empty', source_link: false, relationships: undefined } as any,
        {},
        labels
      )
    ).not.toThrow(TypeError);
  });

  it('still requires the source link on every other non-Seed group', () => {
    const withoutSource = {
      ...county(),
      required: county().required.filter(
        (name: string) => name !== 'source_http_request_has_source_document'
      ),
    };
    expect(() => generateJSONSchemaForDataGroup(withoutSource, {}, labels)).toThrow(
      /must require "source_http_request_has_source_document"/
    );
  });
});
