import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import {
  generateBlockchainCatalog,
  generateJSONSchemaForClass,
  generateJSONSchemaForRelationship,
} from '../../vite-plugins/json-schema-generator';
import type { DataGroupRelationship, LexiconData } from '../../src/types/lexicon';

const lexicon: LexiconData = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), 'src', 'data', 'lexicon.json'), 'utf-8')
);

const classSchema = (type: string) =>
  generateJSONSchemaForClass(lexicon.classes.find(c => c.type === type)!);

const propertyHasAddress = lexicon.data_groups
  .find(group => group.label === 'County')!
  .relationships.find(rel => rel.relationship_type === 'property_has_address')!;

/**
 * elephant-cli validates a data group with every `cid` link replaced by the schema it names and
 * every `{"/": "./file.json"}` replaced by that file. Do the same for one relationship so the
 * test sees what `elephant-cli validate` sees.
 */
function compilePropertyHasAddress() {
  const schema = generateJSONSchemaForRelationship(propertyHasAddress, {}) as Record<string, any>;
  schema.properties = { from: classSchema('property'), to: classSchema('address') };
  const ajv = new Ajv({
    allErrors: true,
    strict: false,
    allowUnionTypes: true,
    validateSchema: false,
  });
  addFormats(ajv);
  ajv.addFormat('ipfs_uri', true);
  ajv.addFormat('rate_percent', /^\d+\.\d{3}$/);
  ajv.addFormat('currency', { type: 'number', validate: () => true });
  return ajv.compile(schema);
}

const example = (type: string) =>
  JSON.parse(JSON.stringify(lexicon.classes.find(c => c.type === type)!.example)) as Record<
    string,
    unknown
  >;

const request = {
  method: 'GET',
  url: 'https://pbcpao.gov/Property/Details',
  multiValueQueryString: { parcelId: ['52434205310037080'] },
};

function parcel(property: Record<string, unknown>, address: Record<string, unknown> | 'raw') {
  const baseProperty = example('property');
  delete baseProperty.attachment_type; // deprecated, still in the class example
  const baseAddress = { ...example('address'), route_number: null };
  return {
    from: { ...baseProperty, source_http_request: request, ...property },
    to:
      address === 'raw'
        ? {
            source_http_request: request,
            request_identifier: baseAddress.request_identifier,
            unnormalized_address: '2558 GARDENS PKWY, PALM BEACH GARDENS, FL 33410',
          }
        : { ...baseAddress, source_http_request: request, ...address },
  };
}

describe('property_has_address rules', () => {
  const validate = compilePropertyHasAddress();
  const errorsOf = (data: unknown) => {
    validate(data);
    return (validate.errors || []).map(e => `${e.instancePath} ${e.message}`);
  };

  it('accepts a complete house address', () => {
    expect(errorsOf(parcel({ property_type: 'SingleFamily' }, {}))).toEqual([]);
  });

  it('rejects a house with no street name', () => {
    expect(errorsOf(parcel({ property_type: 'SingleFamily' }, { street_name: null }))).toContain(
      '/to/street_name must be string'
    );
  });

  it('rejects a house whose address is only the raw one-line string', () => {
    const errors = errorsOf(parcel({ property_type: 'SingleFamily' }, 'raw'));
    expect(errors).toContain("/to must have required property 'street_number'");
    expect(errors).toContain("/to must have required property 'street_name'");
  });

  it('accepts a LandParcel with no street number', () => {
    expect(errorsOf(parcel({ property_type: 'LandParcel' }, { street_number: null }))).toEqual([]);
  });

  it('rejects a Unit with no unit_identifier and accepts the same parcel with one', () => {
    expect(errorsOf(parcel({ property_type: 'Unit' }, { unit_identifier: null }))).toContain(
      '/to/unit_identifier must be string'
    );
    expect(errorsOf(parcel({ property_type: 'Unit' }, { unit_identifier: '4B' }))).toEqual([]);
  });

  it.each([
    { ownership_estate_type: 'Condominium' },
    { ownership_estate_type: 'Cooperative' },
    { ownership_estate_type: 'Timeshare' },
    { ownership_estate_type: 'NonWarrantableCondo' },
    { structure_form: 'ApartmentUnit' },
    { structure_form: 'Loft' },
  ])('requires a unit_identifier when %o', marker => {
    const property = { property_type: 'SingleFamily', ...marker };
    expect(errorsOf(parcel(property, { unit_identifier: null }))).toContain(
      '/to/unit_identifier must be string'
    );
    expect(errorsOf(parcel(property, { unit_identifier: '12' }))).toEqual([]);
  });

  it('does not require a unit_identifier for a fee-simple single family home', () => {
    expect(
      errorsOf(
        parcel(
          { property_type: 'SingleFamily', ownership_estate_type: 'FeeSimple' },
          { unit_identifier: null }
        )
      )
    ).toEqual([]);
  });
});

describe('generateJSONSchemaForRelationship rules', () => {
  const rel: DataGroupRelationship = {
    type: 'relationship',
    from: 'property',
    to: 'address',
    relationship_type: 'property_has_address',
  };

  it('emits no allOf for a relationship without rules', () => {
    expect(generateJSONSchemaForRelationship(rel, {})).not.toHaveProperty('allOf');
  });

  it('carries the lexicon rules into the relationship schema', () => {
    const rules = [{ required: ['from'] }];
    expect(generateJSONSchemaForRelationship({ ...rel, allOf: rules }, {}).allOf).toEqual(rules);
  });

  it('refuses an empty rule list', () => {
    expect(() => generateJSONSchemaForRelationship({ ...rel, allOf: [] }, {})).toThrow(
      /non-empty array/
    );
  });

  it('refuses two data groups giving one relationship different rules', async () => {
    const county = lexicon.data_groups.find(group => group.label === 'County')!;
    const seed = lexicon.data_groups.find(group => group.label === 'Seed')!;
    const seedWithOtherRules = {
      ...seed,
      relationships: [...seed.relationships, { ...propertyHasAddress, allOf: [{}] }],
    };
    await expect(
      generateBlockchainCatalog(
        { ...lexicon, data_groups: [county, seedWithOtherRules] },
        { emit: async () => ({ cid: '', uploaded: false }) }
      )
    ).rejects.toThrow(/different allOf rules/);
  });
});
