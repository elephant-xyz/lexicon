import { describe, expect, it } from 'vitest';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import lexiconJson from '../../src/data/lexicon.json';
import {
  generateJSONSchemaForDataGroup,
  workDependenciesForDataGroup,
} from '../../vite-plugins/json-schema-generator';
import { isValidCid } from '../../vite-plugins/json-schema-generator/cid.mjs';
import type { DataGroup, LexiconData } from '../../src/types/lexicon';

const lexicon = lexiconJson as unknown as LexiconData;
const ENFORCED = ['County', 'Tax', 'Sales History', 'Property Improvement'];
const LINK = { '/': 'bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi' };

function group(label: string): DataGroup {
  const found = lexicon.data_groups.find(candidate => candidate.label === label);
  expect(found).toBeDefined();
  return found!;
}

function validator(dataGroup: DataGroup) {
  const relationshipCids = Object.fromEntries(
    dataGroup.relationships.map(relationship => [
      relationship.relationship_type,
      { cid: '', relationshipType: relationship.relationship_type },
    ])
  );
  const schema = generateJSONSchemaForDataGroup(
    dataGroup,
    relationshipCids,
    lexicon.data_groups.map(candidate => candidate.label)
  );
  const ajv = new Ajv({ allErrors: true, strict: false, validateSchema: false });
  addFormats(ajv);
  ajv.addFormat('cid', isValidCid);
  return ajv.compile(schema);
}

// The smallest County record: its required links plus a cited, mapped property.
function countyRecord(relationships: Record<string, unknown>) {
  return {
    label: 'County',
    relationships: {
      source_http_request_has_source_document: [LINK],
      property_has_address: LINK,
      property_has_location: LINK,
      work_has_source_document: [LINK],
      ...relationships,
    },
  };
}

describe('cited entities require work', () => {
  it('is enabled for County, Tax, Sales History and Property Improvement only', () => {
    const enabled = lexicon.data_groups
      .filter(candidate => candidate.cited_entities_require_work)
      .map(candidate => candidate.label)
      .sort();
    expect(enabled).toEqual([...ENFORCED].sort());
  });

  it.each(ENFORCED)('pairs every cited class in %s with its work link', label => {
    const dependencies = workDependenciesForDataGroup(group(label))!;
    expect(dependencies).not.toBeNull();
    const cited = group(label)
      .relationships.map(relationship => relationship.relationship_type)
      .filter(type => type.endsWith('_has_source_http_request'))
      .map(type => type.slice(0, -'_has_source_http_request'.length))
      .filter(cls => !['work', 'file'].includes(cls));
    expect(Object.keys(dependencies).sort()).toEqual(
      cited.map(cls => `${cls}_has_source_http_request`).sort()
    );
    for (const cls of cited)
      expect(dependencies[`${cls}_has_source_http_request`].required).toEqual([`${cls}_has_work`]);
  });

  it('leaves groups without the flag unchanged', () => {
    expect(workDependenciesForDataGroup(group('Mortgage'))).toBeNull();
    expect(workDependenciesForDataGroup(group('HOA '))).toBeNull();
  });

  it('accepts a County record whose cited classes link their work', () => {
    const validate = validator(group('County'));
    const ok = validate(
      countyRecord({
        property_has_source_http_request: [LINK],
        property_has_work: [LINK],
        person_has_source_http_request: [LINK],
        person_has_work: [LINK],
      })
    );
    expect(validate.errors).toBeNull();
    expect(ok).toBe(true);
  });

  it('rejects a County record that cites a person without its work link', () => {
    const validate = validator(group('County'));
    const ok = validate(
      countyRecord({
        property_has_source_http_request: [LINK],
        property_has_work: [LINK],
        person_has_source_http_request: [LINK],
      })
    );
    expect(ok).toBe(false);
    expect(validate.errors?.some(error => error.params.missingProperty === 'person_has_work')).toBe(
      true
    );
  });

  it('rejects a null work link next to a cited class', () => {
    const validate = validator(group('County'));
    expect(
      validate(countyRecord({ property_has_source_http_request: [LINK], property_has_work: null }))
    ).toBe(false);
  });

  it('does not require work for a cited file', () => {
    const validate = validator(group('Sales History'));
    const salesGroup = group('Sales History');
    const required = Object.fromEntries(
      (salesGroup.required ?? []).map(type => [
        type,
        salesGroup.one_to_many_relationships?.includes(type) ? [LINK] : LINK,
      ])
    );
    const ok = validate({
      label: 'Sales History',
      relationships: {
        ...required,
        property_has_source_http_request: [LINK],
        property_has_work: [LINK],
        file_has_source_http_request: [LINK],
      },
    });
    expect(validate.errors).toBeNull();
    expect(ok).toBe(true);
  });

  it('refuses a flagged group that cites a class it declares no work link for', () => {
    expect(() =>
      workDependenciesForDataGroup({
        label: 'Broken',
        cited_entities_require_work: true,
        relationships: [
          {
            type: 'relationship',
            from: 'tax',
            to: 'source_http_request',
            relationship_type: 'tax_has_source_http_request',
          },
        ],
      } as DataGroup)
    ).toThrow(/tax_has_work/);
  });
});
