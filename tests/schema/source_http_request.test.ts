import { describe, expect, it } from 'vitest';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import lexiconJson from '../../src/data/lexicon.json';
import { generateJSONSchemaForClass } from '../../vite-plugins/json-schema-generator';
import type { LexiconData } from '../../src/types/lexicon';

const lexicon = lexiconJson as unknown as LexiconData;

describe('source_http_request class and model cleanup', () => {
  it('defines source_http_request as a standalone blockchain class with HTTP validation rules', () => {
    const blockchainTag = lexicon.tags.find(tag => tag.name === 'blockchain');
    expect(blockchainTag?.classes).toContain('source_http_request');

    const cls = lexicon.classes.find(candidate => candidate.type === 'source_http_request');
    expect(cls).toBeDefined();

    const schema = generateJSONSchemaForClass(cls!);
    expect(schema.required).toEqual(['method', 'url']);
    expect(Array.isArray(schema.allOf)).toBe(true);

    const ajv = new Ajv({ allErrors: true, strict: false, validateSchema: false });
    addFormats(ajv);
    const validate = ajv.compile(schema);

    expect(
      validate({
        method: 'GET',
        url: 'https://pbcpao.gov/Property/Details',
        multiValueQueryString: { parcelId: ['52434205310037080'] },
      })
    ).toBe(true);

    expect(
      validate({
        method: 'GET',
        url: 'https://pbcpao.gov/Property/Details',
        body: 'not-allowed-on-get',
      })
    ).toBe(false);

    expect(
      validate({
        method: 'POST',
        url: 'https://pbcpao.gov/api/query',
        headers: { 'content-type': 'application/json' },
        json: { parcelId: '52434205310037080' },
      })
    ).toBe(true);

    expect(
      validate({
        method: 'POST',
        url: 'https://pbcpao.gov/api/query',
        headers: { 'content-type': 'application/json' },
        body: 'must-use-json-instead',
      })
    ).toBe(false);
  });

  it('removes inline source_http_request and request_identifier from all classes', () => {
    for (const cls of lexicon.classes) {
      expect(cls.properties, cls.type).not.toHaveProperty('source_http_request');
      expect(cls.properties, cls.type).not.toHaveProperty('request_identifier');
      expect(cls.required ?? [], cls.type).not.toContain('source_http_request');
      expect(cls.required ?? [], cls.type).not.toContain('request_identifier');
    }
  });

  it('removes fact_sheet class and all fact_sheet relationships completely', () => {
    const blockchainTag = lexicon.tags.find(tag => tag.name === 'blockchain');
    expect(blockchainTag?.classes).not.toContain('fact_sheet');
    expect(lexicon.classes.find(candidate => candidate.type === 'fact_sheet')).toBeUndefined();

    for (const group of lexicon.data_groups) {
      for (const rel of group.relationships) {
        expect(rel.from, group.label).not.toBe('fact_sheet');
        expect(rel.to, group.label).not.toBe('fact_sheet');
        expect(rel.relationship_type, group.label).not.toContain('fact_sheet');
      }
    }
  });

  it('links every entity class in every non-Seed data group to source_http_request', () => {
    const seed = lexicon.data_groups.find(group => group.label === 'Seed');
    expect(seed).toBeDefined();
    expect(seed!.relationships.some(rel => rel.to === 'source_http_request')).toBe(false);

    for (const group of lexicon.data_groups) {
      if (group.label === 'Seed' || group.source_link === false) continue;
      const entityClasses = new Set<string>();
      for (const rel of group.relationships) {
        if (rel.from !== 'source_http_request' && rel.from !== 'source_document') {
          entityClasses.add(rel.from);
        }
        if (rel.to !== 'source_http_request' && rel.to !== 'source_document') {
          entityClasses.add(rel.to);
        }
      }
      for (const cls of entityClasses) {
        const expectedType = `${cls}_has_source_http_request`;
        expect(group.relationships, `${group.label}: ${expectedType}`).toContainEqual({
          type: 'relationship',
          from: cls,
          to: 'source_http_request',
          relationship_type: expectedType,
        });
        expect(group.one_to_many_relationships, `${group.label}: ${expectedType}`).toContain(
          expectedType
        );
      }
    }
  });
});
