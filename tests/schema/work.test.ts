import { describe, expect, it } from 'vitest';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import lexiconJson from '../../src/data/lexicon.json';
import { generateJSONSchemaForClass } from '../../vite-plugins/json-schema-generator';
import type { LexiconData } from '../../src/types/lexicon';

const lexicon = lexiconJson as unknown as LexiconData;

describe('work class and data-group wiring', () => {
  it('defines work as a content-deterministic blockchain class with full unit trace and mapping schema', () => {
    const blockchainTag = lexicon.tags.find(tag => tag.name === 'blockchain');
    expect(blockchainTag?.classes).toContain('work');

    const cls = lexicon.classes.find(candidate => candidate.type === 'work');
    expect(cls).toBeDefined();

    const schema = generateJSONSchemaForClass(cls!);
    expect(schema.required).toEqual([
      'unit_scheme_version',
      'api_used',
      'units_total',
      'units_counted',
      'units_excluded',
      'units_transformed',
      'coverage',
      'captures',
      'units',
    ]);
    expect(schema.properties).not.toHaveProperty('generated_at');
    expect(schema.properties).not.toHaveProperty('transaction_id');

    const ajv = new Ajv({ allErrors: true, strict: false, validateSchema: false });
    addFormats(ajv);
    const validate = ajv.compile(schema);

    // The bundled example must validate cleanly against the generated JSON Schema
    expect(validate(cls!.example)).toBe(true);

    // Unmigrated script (api_used: false, coverage: null, nullable selector set fields)
    expect(
      validate({
        unit_scheme_version: 1,
        api_used: false,
        units_total: 12,
        units_counted: 12,
        units_excluded: 0,
        units_transformed: 0,
        coverage: null,
        selector_set_county_id: null,
        selector_set_version: null,
        selector_set_error: 'SELECTOR_SET_MISSING',
        captures: [
          {
            capture_id: 'cap_01',
            content_type: 'json',
            raw_sha256: 'a'.repeat(64),
            units_counted: 12,
            units_transformed: 0,
          },
        ],
        units: [],
      })
    ).toBe(true);

    // Rejects invalid raw_sha256
    expect(
      validate({
        ...(cls!.example as Record<string, unknown>),
        captures: [
          {
            capture_id: 'cap_01',
            content_type: 'html',
            raw_sha256: 'not-a-sha256',
            units_counted: 1,
            units_transformed: 1,
          },
        ],
      })
    ).toBe(false);

    // Rejects empty captures array
    expect(
      validate({
        ...(cls!.example as Record<string, unknown>),
        captures: [],
      })
    ).toBe(false);

    // Rejects unknown properties (e.g. non-deterministic run timestamps)
    expect(
      validate({
        ...(cls!.example as Record<string, unknown>),
        generated_at: '2026-12-09T00:00:00Z',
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
        if (rel.from !== 'source_http_request' && rel.from !== 'work') entityClasses.add(rel.from);
        if (rel.to !== 'source_http_request' && rel.to !== 'work') entityClasses.add(rel.to);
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
