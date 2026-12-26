import { describe, it, expect } from 'vitest';
import Ajv from 'ajv';
import lexicon from '../../src/data/lexicon.json';
import { generateJSONSchemaForClass } from '../../vite-plugins/json-schema-generator';

const PARCEL_FIELDS = ['township', 'range', 'section', 'block', 'lot'];
const LOCATION_FIELDS = [...PARCEL_FIELDS, 'latitude', 'longitude'];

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

  it('leaves Seed as on main: a deprecated, optional property_seed link to unnormalized_address', () => {
    const seed = lexicon.data_groups.find(group => group.label === 'Seed') as any;
    expect(seed.relationships).toContainEqual({
      type: 'relationship',
      from: 'property_seed',
      to: 'unnormalized_address',
      relationship_type: 'property_seed',
    });
    expect(seed.deprecated_relationships).toEqual(['property_seed']);
    expect(seed.required).toEqual([]);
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
    expect(schema.properties).toHaveProperty('route_number');
    for (const moved of [...LOCATION_FIELDS, 'unnormalized_address']) {
      expect(schema.properties, moved).not.toHaveProperty(moved);
    }
    expect(new Set(schema.required).size).toBe(schema.required.length);
  });

  it('keeps the parcel, legal-location and coordinate fields on location', () => {
    const schema = generateJSONSchemaForClass(find('location')) as any;
    expect(Object.keys(schema.properties).sort()).toEqual([...LOCATION_FIELDS].sort());
  });

  it('attaches location to property, not to normalized_address', () => {
    for (const group of lexicon.data_groups as any[]) {
      expect(
        group.relationships.some(
          (rel: any) => rel.from === 'normalized_address' && rel.to === 'location'
        ),
        group.label
      ).toBe(false);
      const hasAddress = (group.required ?? []).includes('property_has_address');
      const hasLocation = group.relationships.some(
        (rel: any) => rel.relationship_type === 'property_has_location'
      );
      expect(hasLocation, group.label).toBe(hasAddress);
      if (!hasAddress) continue;
      expect(group.required, group.label).toContain('property_has_location');
      expect(group.one_to_many_relationships, group.label).toEqual(
        expect.arrayContaining(['location_has_source_http_request', 'location_has_work'])
      );
      expect(group.one_to_many_relationships, group.label).not.toContain('property_has_location');
      expect(group.relationships, group.label).toContainEqual({
        type: 'relationship',
        from: 'property',
        to: 'location',
        relationship_type: 'property_has_location',
      });
    }
  });
});

describe('normalized_address.street_name pattern', () => {
  const schema = generateJSONSchemaForClass(find('normalized_address')) as any;
  const ajv = new Ajv({ strict: false, logger: false });
  const validStreetName = ajv.compile(schema.properties.street_name);

  // Real street names whose middle or leading initials are N, S, E or W.
  it.each([
    'JOSEPH E LOWERY',
    'BENJAMIN E MAYS',
    'HAMILTON E HOLMES',
    'CESAR E CHAVEZ',
    'JOHN W CARPENTER',
    'ROBERT E LEE',
    'HARRY S TRUMAN',
    'W W M DAVIS',
    'E R S BAILEY',
    'MAIN',
    'WEST',
    'NEWTON',
    "O'NEIL",
    'MARTIN LUTHER KING JR',
    // streets named by a letter: 1419 E St in Sacramento, Avenue S in Palmdale
    'E',
    'N',
    'S',
    'W',
    'AVENUE N',
    'AVE S',
    'Avenue E',
    "ANGELA'S",
  ])('accepts %s', name => {
    expect(validStreetName(name)).toBe(true);
  });

  // A lone direction that belongs in street_pre_directional_text or street_post_directional_text.
  it.each([
    'NE',
    'SW',
    'AVENUE NE',
    'AVENUE K E',
    'S N',
    'N MAIN',
    'E LOWERY',
    'N-MAIN',
    'MAIN N',
    'MAIN ST NE',
    'OLD NW MILL',
    'N E 2ND',
    'S W 8TH',
    'W W',
  ])('refuses %s', name => {
    expect(validStreetName(name)).toBe(false);
  });

  it('still allows null', () => {
    expect(validStreetName(null)).toBe(true);
  });
});

describe('data group audit', () => {
  const groups = lexicon.data_groups as any[];

  it('requires a link to normalized_address in every data group except Seed', () => {
    for (const group of groups) {
      if (group.label === 'Seed') continue;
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
