import { describe, expect, it } from 'vitest';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import lexiconJson from '../../src/data/lexicon.json';
import {
  fieldWorkRulesForDataGroup,
  generateJSONSchemaForDataGroup,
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

// A schema for the record as elephant-cli validates it: every link replaced by the block it names. The
// relationship schemas are left open here so the test exercises only the data group's own rules.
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
    lexicon.data_groups.map(candidate => candidate.label),
    { classes: lexicon.classes }
  ) as { properties: { relationships: { properties: Record<string, unknown> } } };
  const open = { anyOf: [{ type: 'null' }, { type: 'object' }, { type: 'array' }] };
  for (const name of Object.keys(schema.properties.relationships.properties))
    schema.properties.relationships.properties[name] = open;
  const ajv = new Ajv({ allErrors: true, strict: false, validateSchema: false });
  addFormats(ajv);
  ajv.addFormat('cid', isValidCid);
  return ajv.compile(schema);
}

const ledger = (fields: Record<string, string[]>) => ({
  labels: Object.fromEntries(
    Object.entries(fields).map(([cls, names]) => [
      cls,
      { entities: [], fields: Object.fromEntries(names.map(name => [name, [[0]]])) },
    ])
  ),
});

// A Sales History record with one property and one sale, inlined, each linked to its ledger.
function salesRecord(
  property: Record<string, unknown>,
  sale: Record<string, unknown>,
  mapped: Record<string, string[]>,
  address: Record<string, unknown> = { street_name: 'MAIN', state_code: 'NC' }
) {
  const work = ledger(mapped);
  return {
    label: 'Sales History',
    relationships: {
      property_has_file: [LINK],
      source_http_request_has_source_document: [LINK],
      property_has_address: LINK,
      property_has_location: LINK,
      property_has_source_http_request: [LINK],
      property_has_work: [{ from: property, to: work }],
      sales_history_has_source_http_request: [LINK],
      sales_history_has_work: [{ from: sale, to: work }],
      normalized_address_has_source_http_request: [LINK],
      normalized_address_has_work: [{ from: address, to: work }],
    },
  };
}

const MAPPED = {
  property: ['parcel_identifier', 'property_legal_description_text'],
  sales_history: ['ownership_transfer_date'],
  normalized_address: ['street_name'],
};

describe('written fields require a mapping', () => {
  it.each(ENFORCED)('emits a rule per mappable field of each work-linked class in %s', label => {
    const rules = fieldWorkRulesForDataGroup(group(label), lexicon.classes)!;
    expect(rules).not.toBeNull();
    const linked = group(label)
      .relationships.map(relationship => relationship.relationship_type)
      .filter(type => type.endsWith('_has_work'))
      .map(type => type.slice(0, -'_has_work'.length))
      .filter(cls => !['work', 'source_http_request', 'source_document', 'file'].includes(cls));
    const expected = linked.flatMap(cls => {
      const properties =
        lexicon.classes.find(candidate => candidate.type === cls)?.properties ?? {};
      return Object.entries(properties)
        .filter(([, definition]) => !definition.work_exempt)
        .map(([field]) => `${cls}_has_work.${field}`);
    });
    const emitted = rules.map(rule => {
      const [type, body] = Object.entries(rule.properties as Record<string, unknown>)[0];
      const condition = (body as { if: { contains?: unknown } }).if;
      const set = (condition.contains ?? condition) as {
        properties: { from: { required: string[] } };
      };
      return `${type}.${set.properties.from.required[0]}`;
    });
    expect(emitted.sort()).toEqual(expected.sort());
  });

  it('leaves groups without the flag, and calls without classes, unchanged', () => {
    expect(fieldWorkRulesForDataGroup(group('Mortgage'), lexicon.classes)).toBeNull();
    expect(fieldWorkRulesForDataGroup(group('County'), undefined)).toBeNull();
  });

  it('exempts the address values a transform supplies rather than reads', () => {
    const address = lexicon.classes.find(candidate => candidate.type === 'normalized_address')!;
    const exempt = Object.entries(address.properties)
      .filter(([, definition]) => definition.work_exempt)
      .map(([field]) => field)
      .sort();
    expect(exempt).toEqual(['country_code', 'county_name', 'state_code']);
  });

  it('exempts the parcel kind and the layout ordinal, which some sources never state', () => {
    const exempt = (type: string) =>
      Object.entries(lexicon.classes.find(candidate => candidate.type === type)!.properties)
        .filter(([, definition]) => definition.work_exempt)
        .map(([field]) => field);
    expect(exempt('property')).toEqual(['property_type']);
    expect(exempt('layout')).toEqual(['space_type_index']);
  });

  it('accepts an unmapped property_type, and still rejects other unmapped property fields', () => {
    const validate = validator(group('Sales History'));
    const written = {
      parcel_identifier: '1',
      property_legal_description_text: 'LOT 1',
      property_type: 'LandParcel',
    };
    expect(validate(salesRecord(written, { ownership_transfer_date: '2020-01-02' }, MAPPED))).toBe(
      true
    );
    expect(
      validate(
        salesRecord(
          { ...written, subdivision: 'OAKS' },
          { ownership_transfer_date: '2020-01-02' },
          MAPPED
        )
      )
    ).toBe(false);
  });

  it('accepts a record whose every written field is mapped', () => {
    const validate = validator(group('Sales History'));
    const ok = validate(
      salesRecord(
        { parcel_identifier: '1', property_legal_description_text: 'LOT 1', subdivision: null },
        { ownership_transfer_date: '2020-01-02' },
        MAPPED
      )
    );
    expect(validate.errors).toBeNull();
    expect(ok).toBe(true);
  });

  it('rejects a written field its ledger does not map', () => {
    const validate = validator(group('Sales History'));
    const ok = validate(
      salesRecord(
        { parcel_identifier: '1', property_legal_description_text: 'LOT 1' },
        { ownership_transfer_date: '2020-01-02' },
        { ...MAPPED, property: ['parcel_identifier'] }
      )
    );
    expect(ok).toBe(false);
    expect(
      validate.errors?.some(error => error.instancePath === '/relationships/property_has_work')
    ).toBe(true);
  });

  it('accepts a field mapped by any of several ledgers', () => {
    const validate = validator(group('Sales History'));
    const record = salesRecord(
      { parcel_identifier: '1', property_legal_description_text: 'LOT 1' },
      { ownership_transfer_date: '2020-01-02' },
      MAPPED
    );
    const property = { parcel_identifier: '1', property_legal_description_text: 'LOT 1' };
    record.relationships.property_has_work = [
      { from: property, to: ledger({ property: ['parcel_identifier'] }) },
      { from: property, to: ledger({ property: ['property_legal_description_text'] }) },
    ];
    expect(validate(record)).toBe(true);
  });

  it('accepts bare links, as a validator that checks one block at a time sees them', () => {
    const validate = validator(group('Sales History'));
    const record = salesRecord({}, {}, {}) as { relationships: Record<string, unknown> };
    for (const name of [
      'property_has_work',
      'sales_history_has_work',
      'normalized_address_has_work',
    ])
      record.relationships[name] = [LINK];
    expect(validate(record)).toBe(true);
  });
});
