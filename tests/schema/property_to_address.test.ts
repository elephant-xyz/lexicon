import { describe, it, expect, beforeAll } from 'vitest';
import fs from 'node:fs/promises';
import path from 'node:path';
import Ajv, { ValidateFunction } from 'ajv';
import addFormats from 'ajv-formats';
import {
  generateJSONSchemaForClass,
  generateJSONSchemaForRelationship,
} from '../../vite-plugins/json-schema-generator';
import type { LexiconData } from '../../src/types/lexicon';

const BASE_SOURCE_HTTP = {
  method: 'GET',
  url: 'https://example.com/parcel/12345',
};

function makeProperty(overrides: Record<string, unknown> = {}) {
  return {
    source_http_request: BASE_SOURCE_HTTP,
    request_identifier: '12345',
    parcel_identifier: '52-43-42-05-31-003-7080',
    property_legal_description_text: 'HARBOUR OAKS LT 3708',
    property_type: 'Building',
    ownership_estate_type: 'FeeSimple',
    structure_form: 'SingleFamilyDetached',
    ...overrides,
  };
}

function makeStructuredAddress(overrides: Record<string, unknown> = {}) {
  return {
    source_http_request: BASE_SOURCE_HTTP,
    request_identifier: '12345',
    block: null,
    city_name: 'PALM BEACH GARDENS',
    country_code: 'US',
    county_name: 'Palm Beach',
    latitude: null,
    longitude: null,
    plus_four_postal_code: null,
    postal_code: '33410',
    range: null,
    route_number: null,
    section: null,
    state_code: 'FL',
    street_name: 'GARDENS',
    street_number: '2558',
    street_post_directional_text: null,
    street_pre_directional_text: null,
    street_suffix_type: 'Pkwy',
    township: null,
    unit_identifier: null,
    ...overrides,
  };
}

describe('property_to_address relationship conditional rules', () => {
  let validate: ValidateFunction;
  let generatedRelSchema: ReturnType<typeof generateJSONSchemaForRelationship>;

  beforeAll(async () => {
    const lexiconPath = path.join(process.cwd(), 'src', 'data', 'lexicon.json');
    const lexiconData = JSON.parse(await fs.readFile(lexiconPath, 'utf-8')) as LexiconData;

    const propertyClass = lexiconData.classes.find(c => c.type === 'property');
    const addressClass = lexiconData.classes.find(c => c.type === 'address');
    const countyGroup = lexiconData.data_groups.find(g => g.label === 'County');
    const relDef = countyGroup?.relationships.find(
      r => r.relationship_type === 'property_has_address'
    );

    expect(propertyClass).toBeDefined();
    expect(addressClass).toBeDefined();
    expect(relDef).toBeDefined();

    const propertySchema = generateJSONSchemaForClass(propertyClass!);
    const addressSchema = generateJSONSchemaForClass(addressClass!);
    generatedRelSchema = generateJSONSchemaForRelationship(relDef!, {
      property: 'bafkreiproperty',
      address: 'bafkreiaddress',
    });

    // Inline from/to schemas the same way elephant-cli resolves CID links before validating
    const resolvedRelSchema = {
      ...generatedRelSchema,
      properties: {
        ...generatedRelSchema.properties,
        from: propertySchema,
        to: addressSchema,
      },
    };

    const ajv = new Ajv({ allErrors: true, strict: false, validateSchema: false });
    addFormats(ajv);
    ajv.addFormat('cid', { type: 'string', validate: () => true });
    ajv.addFormat('ipfs_uri', { type: 'string', validate: () => true });
    ajv.addFormat('currency', { type: 'number', validate: () => true });
    ajv.addFormat('rate_percent', { type: 'string', validate: () => true });
    validate = ajv.compile(resolvedRelSchema);
  });

  it('emits allOf rules on the generated property_to_address relationship schema', () => {
    expect(Array.isArray(generatedRelSchema.allOf)).toBe(true);
    expect(generatedRelSchema.allOf).toHaveLength(3);
  });

  it('accepts a Building with street_number and street_name and null unit_identifier', () => {
    expect(validate({ from: makeProperty(), to: makeStructuredAddress() })).toBe(true);
  });

  it('rejects a Building with null street_number', () => {
    expect(
      validate({ from: makeProperty(), to: makeStructuredAddress({ street_number: null }) })
    ).toBe(false);
  });

  it('rejects a Building with empty street_number', () => {
    expect(
      validate({ from: makeProperty(), to: makeStructuredAddress({ street_number: '' }) })
    ).toBe(false);
  });

  it('rejects a Building with null street_name', () => {
    expect(
      validate({ from: makeProperty(), to: makeStructuredAddress({ street_name: null }) })
    ).toBe(false);
  });

  it('rejects a raw unnormalized_address-only address on property_to_address', () => {
    expect(
      validate({
        from: makeProperty(),
        to: {
          source_http_request: BASE_SOURCE_HTTP,
          request_identifier: '12345',
          unnormalized_address: '2558 GARDENS PKWY, PALM BEACH GARDENS, FL 33410',
        },
      })
    ).toBe(false);
  });

  it('allows null street_number on a LandParcel when street_name is present', () => {
    expect(
      validate({
        from: makeProperty({ property_type: 'LandParcel', structure_form: null }),
        to: makeStructuredAddress({ street_number: null }),
      })
    ).toBe(true);
  });

  it('still rejects null street_name on a LandParcel', () => {
    expect(
      validate({
        from: makeProperty({ property_type: 'LandParcel', structure_form: null }),
        to: makeStructuredAddress({ street_number: null, street_name: null }),
      })
    ).toBe(false);
  });

  it('requires unit_identifier when property_type is Unit', () => {
    const unit = makeProperty({ property_type: 'Unit', structure_form: null });
    expect(validate({ from: unit, to: makeStructuredAddress({ unit_identifier: null }) })).toBe(
      false
    );
    expect(validate({ from: unit, to: makeStructuredAddress({ unit_identifier: '4B' }) })).toBe(
      true
    );
  });

  it.each(['Condominium', 'Cooperative', 'Timeshare', 'NonWarrantableCondo'])(
    'requires unit_identifier when ownership_estate_type is %s',
    estateType => {
      const prop = makeProperty({ ownership_estate_type: estateType });
      expect(validate({ from: prop, to: makeStructuredAddress({ unit_identifier: null }) })).toBe(
        false
      );
      expect(validate({ from: prop, to: makeStructuredAddress({ unit_identifier: '12A' }) })).toBe(
        true
      );
    }
  );

  it.each(['ApartmentUnit', 'Loft'])('requires unit_identifier when structure_form is %s', form => {
    const prop = makeProperty({ structure_form: form });
    expect(validate({ from: prop, to: makeStructuredAddress({ unit_identifier: null }) })).toBe(
      false
    );
    expect(validate({ from: prop, to: makeStructuredAddress({ unit_identifier: 'L3' }) })).toBe(
      true
    );
  });
});
