import { describe, expect, it } from 'vitest';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import lexiconJson from '../../src/data/lexicon.json';
import { generateJSONSchemaForClass } from '../../vite-plugins/json-schema-generator';
import type { LexiconData } from '../../src/types/lexicon';

const lexicon = lexiconJson as unknown as LexiconData;

describe('work class and data-group wiring', () => {
  it('defines work as a flat {from, to, from_value?} blockchain class', () => {
    const blockchainTag = lexicon.tags.find(tag => tag.name === 'blockchain');
    expect(blockchainTag?.classes).toContain('work');

    const cls = lexicon.classes.find(candidate => candidate.type === 'work');
    expect(cls).toBeDefined();

    const schema = generateJSONSchemaForClass(cls!);
    expect(schema.required).toEqual(['from', 'to']);
    expect(Object.keys(schema.properties as Record<string, unknown>)).toEqual([
      'from',
      'to',
      'from_value',
    ]);
    expect(schema.additionalProperties).toBe(false);

    const ajv = new Ajv({ allErrors: true, strict: false, validateSchema: false });
    addFormats(ajv);
    const validate = ajv.compile(schema);

    // Bundled example validates cleanly
    expect(validate(cls!.example)).toBe(true);

    // Mapped fact without from_value (default deduplicating form)
    expect(
      validate({
        from: '/html/body/main/table/tr[2]/td[2]',
        to: 'parcel_identifier',
      })
    ).toBe(true);

    // Unmapped unit with explicit null target and raw from_value
    expect(
      validate({
        from: '/html/body/main/table/tr[3]/td[2]',
        to: null,
        from_value: 'EXEMPT CODE 42',
      })
    ).toBe(true);

    // Rejects omitted `to` (unmapped must be explicit null)
    expect(validate({ from: '/html/body/main/table/tr[3]/td[2]' })).toBe(false);

    // Rejects empty `from`
    expect(validate({ from: '', to: 'street_name' })).toBe(false);

    // Rejects invalid property name in `to` (e.g. dotted class.property)
    expect(
      validate({
        from: '/html/body/main/table/tr[1]/td[2]',
        to: 'address.street_name',
      })
    ).toBe(false);

    // Rejects extra keys
    expect(
      validate({
        from: '/html/body/main/table/tr[1]/td[2]',
        to: 'street_name',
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
