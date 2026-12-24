import { describe, it, expect } from 'vitest';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import { isValidCid } from '../../vite-plugins/json-schema-generator/cid.mjs';
import lexicon from '../../src/data/lexicon.json';
import {
  generateJSONSchemaForClass,
  generateJSONSchemaForDataGroup,
} from '../../vite-plugins/json-schema-generator';

const CID = 'bafkreifvrvlob5uulheto2xk7i2nlzwmcktz4azqabwxjin374hx4xlcqy';
const ajv = new Ajv({ allErrors: true, strict: false, validateSchema: false, logger: false });
addFormats(ajv);
ajv.addFormat('cid', isValidCid);

const cls = (name: string) => lexicon.classes.find(item => item.type === name) as any;
const validator = (name: string) => ajv.compile(generateJSONSchemaForClass(cls(name)));

describe('configuration classes', () => {
  it('are blockchain classes whose examples validate', () => {
    const blockchain = lexicon.tags.find(tag => tag.name === 'blockchain')!.classes;
    for (const name of ['county_reference', 'county_configuration', 'script']) {
      expect(blockchain, name).toContain(name);
      expect(validator(name)(cls(name).example), name).toBe(true);
    }
  });

  it('identify a county by its FIPS code', () => {
    const validate = validator('county_reference');
    expect(validate({ county_identifier: '12071' })).toBe(true);
    expect(validate({ county_identifier: '1207' })).toBe(false);
    expect(validate({ county_identifier: 'Lee' })).toBe(false);
  });

  it('require a configuration id, a states/<ST>/<County> identifier and a date', () => {
    const validate = validator('county_configuration');
    const example = cls('county_configuration').example;
    const { description: _, ...withoutDescription } = example;
    expect(validate(withoutDescription)).toBe(true);
    expect(validate({ ...example, configuration_identifier: 'Lee' })).toBe(false);
    expect(validate({ ...example, configuration_date: 'yesterday' })).toBe(false);
    const { merkle_cid: __, ...withoutId } = example;
    expect(validate(withoutId)).toBe(false);
  });

  it('give each script its file CID and path', () => {
    const validate = validator('script');
    const file = { '/': CID };
    expect(validate({ block_cid: file, path: 'transforms/county/handler.js' })).toBe(true);
    expect(validate({ block_cid: file, path: 'manifest.yaml' })).toBe(true);
    expect(validate({ block_cid: file, path: 'a' })).toBe(true);
    expect(validate({ block_cid: CID, path: 'a.js' })).toBe(false);
    expect(validate({ block_cid: { '/': 'not-a-cid' }, path: 'a.js' })).toBe(false);
    // Inside the county folder, ASCII, and no ., .. or empty segment.
    for (const path of [
      '',
      '/a.js',
      'a/',
      'a//b',
      '../a.js',
      'a/../b',
      './a',
      '.hidden',
      'a\\b',
      'é.js',
    ]) {
      expect(validate({ block_cid: file, path }), path).toBe(false);
    }
  });

  it('let work and the upload index carry the configuration CID, optionally', () => {
    const work = validator('work');
    const ledger = cls('work').example;
    expect(work(ledger)).toBe(true);
    expect(work({ ...ledger, configuration: CID })).toBe(true);
    expect(work({ ...ledger, configuration: 'not-a-cid' })).toBe(false);

    const index = validator('data_group_index');
    const { configuration, ...withoutConfiguration } = cls('data_group_index').example;
    expect(typeof configuration).toBe('string');
    expect(index(withoutConfiguration)).toBe(true);
    expect(index({ ...withoutConfiguration, configuration: 'not-a-cid' })).toBe(false);
  });
});

describe('Configuration data group', () => {
  const group = lexicon.data_groups.find(item => item.label === 'Configuration') as any;
  const labels = lexicon.data_groups.map(item => item.label);
  const schema = generateJSONSchemaForDataGroup(
    group,
    Object.fromEntries(
      group.relationships.map((rel: any) => [
        `${rel.from}_to_${rel.to}`,
        { cid: CID, relationshipType: rel.relationship_type },
      ])
    ),
    labels,
    { strict: true }
  );

  it('links a county to its configuration and the configuration to its scripts', () => {
    expect(group.source_link).toBe(false);
    expect(group.required).toEqual([
      'county_reference_has_county_configuration',
      'county_configuration_has_script',
    ]);
    expect(group.one_to_many_relationships).toEqual(['county_configuration_has_script']);
  });

  it('accepts its example and rejects one without scripts', () => {
    expect(ajv.validate(schema, group.example), ajv.errorsText()).toBe(true);
    const { county_configuration_has_script: _, ...noScripts } = group.example.relationships;
    expect(ajv.validate(schema, { ...group.example, relationships: noScripts })).toBe(false);
  });
});
