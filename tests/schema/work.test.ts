import { describe, expect, it } from 'vitest';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import lexiconJson from '../../src/data/lexicon.json';
import { generateJSONSchemaForClass } from '../../vite-plugins/json-schema-generator';
import type { LexiconData } from '../../src/types/lexicon';

const lexicon = lexiconJson as unknown as LexiconData;

describe('work class and data-group wiring', () => {
  it('defines work as a staged (extracted | retained | mapped) blockchain class with conditional validation', () => {
    const blockchainTag = lexicon.tags.find(tag => tag.name === 'blockchain');
    expect(blockchainTag?.classes).toContain('work');

    const cls = lexicon.classes.find(candidate => candidate.type === 'work');
    expect(cls).toBeDefined();

    const schema = generateJSONSchemaForClass(cls!);
    expect(schema.required).toEqual(['stage']);
    expect(Object.keys(schema.properties as Record<string, unknown>)).toEqual([
      'stage',
      'source_units',
      'from',
      'to',
    ]);
    expect(schema.additionalProperties).toBe(false);
    expect(Array.isArray(schema.allOf)).toBe(true);

    const ajv = new Ajv({ allErrors: true, strict: false, validateSchema: false });
    addFormats(ajv);
    const validate = ajv.compile(schema);

    // Bundled example and all stage examples validate cleanly
    expect(validate(cls!.example), JSON.stringify(validate.errors)).toBe(true);
    expect(Array.isArray(cls!.examples) && cls!.examples.length === 3).toBe(true);
    for (const ex of cls!.examples!) {
      expect(validate(ex), JSON.stringify(validate.errors)).toBe(true);
    }

    // Stage 1: extracted (all raw source units in source_document)
    expect(
      validate({
        stage: 'extracted',
        source_units: ['/html/body/header/nav/a[1]', '/html/body/main/table/tr[1]/td[2]'],
      })
    ).toBe(true);

    // Stage 2: retained (empty list allowed when K = 0; explicit null from/to allowed)
    expect(
      validate({
        stage: 'retained',
        source_units: [],
        from: null,
        to: null,
      })
    ).toBe(true);

    // Stage 3: mapped (flat from -> to fact)
    expect(
      validate({
        stage: 'mapped',
        from: '/html/body/main/table/tr[2]/td[2]',
        to: 'parcel_identifier',
      })
    ).toBe(true);

    // Rejects missing stage or unknown stage
    expect(validate({ from: '/html/body/main/table/tr[2]/td[2]', to: 'parcel_identifier' })).toBe(
      false
    );
    expect(validate({ stage: 'unmapped', from: '/a', to: null })).toBe(false);

    // Rejects extracted/retained missing source_units, with empty-string item, or with from/to set
    expect(validate({ stage: 'extracted' })).toBe(false);
    expect(validate({ stage: 'retained', source_units: [''] })).toBe(false);
    expect(validate({ stage: 'retained', source_units: [123] })).toBe(false);
    expect(
      validate({
        stage: 'extracted',
        source_units: ['/a'],
        from: '/a',
      })
    ).toBe(false);
    expect(
      validate({
        stage: 'retained',
        source_units: ['/a'],
        to: 'street_name',
      })
    ).toBe(false);

    // Rejects mapped missing from/to, null to, empty from, invalid dotted to, or source_units set
    expect(validate({ stage: 'mapped', from: '/a' })).toBe(false);
    expect(validate({ stage: 'mapped', from: '/a', to: null })).toBe(false);
    expect(validate({ stage: 'mapped', from: '', to: 'street_name' })).toBe(false);
    expect(validate({ stage: 'mapped', from: '/a', to: 'address.street_name' })).toBe(false);
    expect(
      validate({
        stage: 'mapped',
        from: '/a',
        to: 'street_name',
        source_units: ['/a'],
      })
    ).toBe(false);
    expect(
      validate({
        stage: 'mapped',
        from: '/a',
        to: 'street_name',
        source_units: null,
      })
    ).toBe(false);

    // Rejects extra keys (including removed from_value)
    expect(
      validate({
        stage: 'mapped',
        from: '/a',
        to: 'street_name',
        from_value: '123 MAIN ST',
      })
    ).toBe(false);
  });

  it('links every entity class in non-Seed data groups to work and links work to source_http_request (keeping Seed pure)', () => {
    const seed = lexicon.data_groups.find(group => group.label === 'Seed');
    expect(seed).toBeDefined();
    expect(seed!.relationships.some(rel => rel.from === 'work' || rel.to === 'work')).toBe(false);

    for (const group of lexicon.data_groups) {
      if (group.label === 'Seed') continue;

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
