import { describe, expect, it } from 'vitest';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import lexiconJson from '../../src/data/lexicon.json';
import { generateJSONSchemaForClass } from '../../vite-plugins/json-schema-generator';
import type { LexiconData } from '../../src/types/lexicon';

const lexicon = lexiconJson as unknown as LexiconData;

describe('work class and data-group wiring', () => {
  it('defines work as the per-document ledger and rejects every older work shape', () => {
    const blockchainTag = lexicon.tags.find(tag => tag.name === 'blockchain');
    expect(blockchainTag?.classes).toContain('work');

    const cls = lexicon.classes.find(candidate => candidate.type === 'work');
    expect(cls).toBeDefined();

    const keys = ['version', 'source_document', 'counts', 'labels', 'paths', 'shapes'];
    const schema = generateJSONSchemaForClass(cls!);
    expect(schema.required).toEqual(keys);
    // configuration (the CID of the Configuration data group) is optional.
    expect(Object.keys(schema.properties as Record<string, unknown>)).toEqual([
      'version',
      'source_document',
      'configuration',
      'counts',
      'labels',
      'paths',
      'shapes',
    ]);
    expect(schema.additionalProperties).toBe(false);

    const ajv = new Ajv({ allErrors: true, strict: false, validateSchema: false });
    addFormats(ajv);
    const validate = ajv.compile(schema);

    // The bundled example is a real ledger (Cobb) and validates
    const ledger = cls!.example as Record<string, unknown>;
    expect(validate(ledger), JSON.stringify(validate.errors)).toBe(true);

    // Every key is required, and nothing else is allowed
    for (const key of keys) {
      const { [key]: _omitted, ...without } = ledger;
      expect(validate(without), key).toBe(false);
    }
    expect(validate({ ...ledger, stage: 'ledger' })).toBe(false);
    expect(validate({ ...ledger, version: 0 })).toBe(false);
    expect(validate({ ...ledger, source_document: 'not-a-cid' })).toBe(false);
    expect(validate({ ...ledger, counts: { extracted: 1, retained: 1, mapped: 1 } })).toBe(false);
    expect(
      validate({ ...ledger, counts: { extracted: 1, retained: 1, mapped: 1, mapped_retained: -1 } })
    ).toBe(false);

    // A cell is null, one path ID, or several distinct path IDs
    const cells = (column: unknown[]) => ({
      ...ledger,
      labels: {
        address: {
          entities: ['bafkreigh2akiscaildcqabsyg3dfr6chu3fgpregiymsck7e7aqa4s52zy'],
          fields: { city_name: column },
        },
      },
    });
    expect(validate(cells([null]))).toBe(true);
    expect(validate(cells([2]))).toBe(true);
    expect(validate(cells([[2, 3]]))).toBe(true);
    expect(validate(cells([[2]]))).toBe(false);
    expect(validate(cells(['2']))).toBe(false);

    // Every older work shape is rejected
    for (const old of [
      { stage: 'extracted', source_units: ['/html/body/main/table/tr[1]/td[2]'] },
      { stage: 'retained', source_units: ['/html/body/main/table/tr[1]/td[2]'] },
      { stage: 'mapped', from: '/html/body/main/table/tr[1]/td[2]', to: 'street_name' },
      {
        stage: 'mapped',
        from: '/html/body/main/table/tr[1]/td[2]',
        to: 'street_name',
        from_value: '123 MAIN ST',
      },
      { stage: 'extracted', source_units: ['/a'], unit_count: 1, status: 'ok' },
      { ...ledger, stage: 'ledger', source_units: ['/a'] },
      { ...ledger, from: '/a', to: 'street_name' },
    ]) {
      expect(validate(old), JSON.stringify(old).slice(0, 80)).toBe(false);
    }
  });

  it('links every entity class in non-Seed data groups to work and links work to source_http_request (keeping Seed pure)', () => {
    const seed = lexicon.data_groups.find(group => group.label === 'Seed');
    expect(seed).toBeDefined();
    expect(seed!.relationships.some(rel => rel.from === 'work' || rel.to === 'work')).toBe(false);

    for (const group of lexicon.data_groups) {
      if (group.label === 'Seed' || group.source_link === false) continue;

      const entityClasses = new Set<string>();
      for (const rel of group.relationships) {
        if (
          rel.from !== 'source_http_request' &&
          rel.from !== 'work' &&
          rel.from !== 'source_document'
        ) {
          entityClasses.add(rel.from);
        }
        if (rel.to !== 'source_http_request' && rel.to !== 'work' && rel.to !== 'source_document') {
          entityClasses.add(rel.to);
        }
      }

      for (const cls of entityClasses) {
        const expectedType = `${cls}_has_work`;
        expect(group.relationships, `${group.label}: ${expectedType}`).toContainEqual({
          type: 'relationship',
          from: cls,
          to: 'work',
          relationship_type: expectedType,
        });
        expect(group.one_to_many_relationships, `${group.label}: ${expectedType}`).toContain(
          expectedType
        );
      }

      expect(group.relationships, `${group.label}: work_has_source_http_request`).toContainEqual({
        type: 'relationship',
        from: 'work',
        to: 'source_http_request',
        relationship_type: 'work_has_source_http_request',
      });
      expect(
        group.one_to_many_relationships,
        `${group.label}: work_has_source_http_request`
      ).toContain('work_has_source_http_request');
    }
  });
});
