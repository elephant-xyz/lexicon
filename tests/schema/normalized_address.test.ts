import { describe, it, expect } from 'vitest';
import lexicon from '../../src/data/lexicon.json';
import { generateJSONSchemaForClass } from '../../vite-plugins/json-schema-generator';

const PARCEL_FIELDS = ['township', 'range', 'section', 'block', 'lot'];

const find = (type: string) => lexicon.classes.find(candidate => candidate.type === type) as any;

describe('normalized_address and location classes', () => {
  it('removes the address class but keeps unnormalized_address live', () => {
    const blockchain = lexicon.tags.find(tag => tag.name === 'blockchain')!.classes;
    expect(find('address')).toBeUndefined();
    expect(blockchain).not.toContain('address');
    expect(JSON.stringify(lexicon.data_groups)).not.toContain('"address"');
    expect(find('unnormalized_address')?.is_deprecated).toBe(false);
    expect(blockchain).toEqual(
      expect.arrayContaining(['normalized_address', 'location', 'unnormalized_address'])
    );
  });

  it('keeps the Seed link to unnormalized_address deprecated and optional, beside the required normalized link', () => {
    const seed = lexicon.data_groups.find(group => group.label === 'Seed') as any;
    expect(seed.relationships).toContainEqual({
      type: 'relationship',
      from: 'property_seed',
      to: 'unnormalized_address',
      relationship_type: 'property_seed',
    });
    expect(seed.relationships).toContainEqual({
      type: 'relationship',
      from: 'property_seed',
      to: 'normalized_address',
      relationship_type: 'property_seed_has_address',
    });
    expect(seed.deprecated_relationships).toEqual(['property_seed']);
    expect(seed.required).toEqual(['property_seed_has_address']);
  });

  it('is a plain object schema with the street fields and no parcel or raw-string fields', () => {
    const schema = generateJSONSchemaForClass(find('normalized_address')) as any;
    expect(schema.title).toBe('normalized_address');
    expect(schema.oneOf).toBeUndefined();
    expect(schema.additionalProperties).toBe(false);
    for (const field of [
      'street_number',
      'street_name',
      'street_suffix_type',
      'city_name',
      'state_code',
      'postal_code',
      'country_code',
    ]) {
      expect(schema.properties, field).toHaveProperty(field);
      expect(schema.required, field).toContain(field);
    }
    expect(schema.properties).toHaveProperty('county_name');
    for (const moved of [...PARCEL_FIELDS, 'unnormalized_address']) {
      expect(schema.properties, moved).not.toHaveProperty(moved);
    }
    expect(new Set(schema.required).size).toBe(schema.required.length);
  });

  it('keeps the parcel and legal-location fields on location', () => {
    const schema = generateJSONSchemaForClass(find('location')) as any;
    expect(Object.keys(schema.properties).sort()).toEqual([...PARCEL_FIELDS].sort());
  });

  it('links normalized_address to location in the County group', () => {
    const county = lexicon.data_groups.find(group => group.label === 'County')!;
    expect(county.relationships).toContainEqual({
      type: 'relationship',
      from: 'normalized_address',
      to: 'location',
      relationship_type: 'normalized_address_has_location',
    });
  });
});

describe('data group audit', () => {
  const groups = lexicon.data_groups as any[];

  it('requires a link to normalized_address in every data group, Seed included', () => {
    for (const group of groups) {
      const links = group.relationships.filter(
        (rel: any) => rel.to === 'normalized_address' && rel.from !== 'normalized_address'
      );
      const required = links.filter((rel: any) =>
        (group.required ?? []).includes(rel.relationship_type)
      );
      expect(
        required.length,
        `${group.label} requires a link to normalized_address`
      ).toBeGreaterThan(0);
    }
  });

  it('keeps Seed out of every other data group', () => {
    for (const group of groups) {
      if (group.label === 'Seed') continue;
      expect(group.required ?? [], group.label).not.toContain('property_seed');
      expect(
        group.relationships.some(
          (rel: any) => rel.from === 'property_seed' || rel.to === 'property_seed'
        ),
        group.label
      ).toBe(false);
    }
  });

  it('keeps the legal description out of the Mortgage group', () => {
    expect(find('loan').properties).not.toHaveProperty('legal_description_as_written');
    expect(JSON.stringify(find('loan').example)).not.toContain('legal_description');
  });
});
