import { describe, it, expect } from 'vitest';
import fixture from '../fixtures/upload-merkle-cid.json';
import lexicon from '../../src/data/lexicon.json';
import {
  UPLOAD_BLOCK_CLASSES,
  UPLOAD_MERKLE_CHILDREN,
  rawCid,
  uploadMerkleCid,
  uploadMerklePreimage,
} from '../../scripts/upload-merkle-cid.mjs';

type Entry = { class: string; record: Record<string, unknown>; children?: Record<string, any> };
const records = fixture.records as Record<string, Entry>;
const expected = fixture.expected as Record<string, string>;

/** The fixture's records, each with its merkle_cid when it has one, resolved bottom-up. */
function resolve(key: string, ids: Record<string, string> = {}): Record<string, unknown> {
  const entry = records[key];
  if (!entry.children) return entry.record;
  if (!ids[key]) ids[key] = uploadMerkleCid(entry.class, entry.record, childrenOf(entry, ids));
  return { ...entry.record, merkle_cid: ids[key] };
}

function childrenOf(entry: Entry, ids: Record<string, string> = {}) {
  return Object.fromEntries(
    Object.entries(entry.children!).map(([rel, value]) => [
      rel,
      Array.isArray(value) ? value.map(key => resolve(key, ids)) : resolve(value, ids),
    ])
  );
}

describe('merkle_cid', () => {
  it('reproduces the test vector', () => {
    const ids: Record<string, string> = {};
    for (const key of Object.keys(records)) resolve(key, ids);
    expect(ids).toEqual(expected);
  });

  it('is a raw sha2-256 CID of the canonical preimage', () => {
    const shard = records.shard_1;
    const preimage = uploadMerklePreimage(shard.class, shard.record, childrenOf(shard));
    expect(preimage).toBe(
      JSON.stringify({
        children: {
          data_group_index_shard_has_data_group_reference: [records.ref_c.record.block_cid['/']],
        },
        class: 'data_group_index_shard',
        properties: { position: 1 },
      })
    );
    expect(rawCid(preimage)).toBe(expected.shard_1);
    expect(expected.shard_1).toMatch(/^bafkrei[a-z2-7]{52}$/);
  });

  it('ignores input order and any merkle_cid already on the record', () => {
    const table = records.table_parcel;
    const children = childrenOf(table);
    const reversed = {
      tabular_export_table_has_tabular_export_part: [
        ...children.tabular_export_table_has_tabular_export_part,
      ].reverse(),
    };
    expect(uploadMerkleCid(table.class, { ...table.record, merkle_cid: 'stale' }, reversed)).toBe(
      expected.table_parcel
    );
  });

  it('changes when a property or a child changes', () => {
    const shard = records.shard_1;
    const children = childrenOf(shard);
    expect(uploadMerkleCid(shard.class, { position: 2 }, children)).not.toBe(expected.shard_1);
    const other = { data_group_index_shard_has_data_group_reference: [records.ref_a.record] };
    expect(uploadMerkleCid(shard.class, shard.record, other)).not.toBe(expected.shard_1);
  });

  it('refuses gaps, repeats, missing children and unknown relationships', () => {
    const rel = 'data_group_index_shard_has_data_group_reference';
    const ref = (position: number) => ({ block_cid: { '/': rawCid(String(position)) }, position });
    expect(() =>
      uploadMerkleCid('data_group_index_shard', { position: 0 }, { [rel]: [ref(1)] })
    ).toThrow(/positions must run/);
    expect(() =>
      uploadMerkleCid('data_group_index_shard', { position: 0 }, { [rel]: [ref(0), ref(0)] })
    ).toThrow(/positions must run/);
    expect(() => uploadMerkleCid('data_group_index_shard', { position: 0 }, { [rel]: [] })).toThrow(
      /at least one/
    );
    expect(() =>
      uploadMerkleCid('data_group_index_shard', { position: 0 }, { [rel]: [ref(0)], other: [] })
    ).toThrow(/has no relationship other/);
    const exported = records.export;
    const tables = childrenOf(exported).tabular_export_has_tabular_export_table;
    expect(() =>
      uploadMerkleCid(exported.class, exported.record, {
        tabular_export_has_data_group_index: resolve('index'),
        tabular_export_has_tabular_export_table: [tables[0], tables[0]],
      })
    ).toThrow(/is repeated/);
    expect(() =>
      uploadMerkleCid(exported.class, exported.record, {
        tabular_export_has_tabular_export_table: tables,
      })
    ).toThrow(/exactly one data_group_index/);
    expect(() => uploadMerkleCid('data_group_reference', {}, {})).toThrow(/has no merkle_cid/);
  });

  it('matches the lexicon: id property per class, edges and examples', () => {
    const cls = (name: string) => lexicon.classes.find(item => item.type === name) as any;
    for (const name of Object.keys(UPLOAD_MERKLE_CHILDREN)) {
      expect(cls(name).required, name).toContain('merkle_cid');
      expect(cls(name).properties.block_cid, name).toBeUndefined();
    }
    for (const name of UPLOAD_BLOCK_CLASSES) {
      expect(cls(name).required, name).toContain('block_cid');
      expect(cls(name).properties.merkle_cid, name).toBeUndefined();
    }
    const edges = lexicon.data_groups
      .filter(group => ['Upload', 'Upload Tables', 'Configuration'].includes(group.label))
      .flatMap(group => group.relationships)
      // A county is not part of a configuration's id: one county has many configurations.
      .filter(edge => edge.relationship_type !== 'county_reference_has_county_configuration');
    for (const [name, rules] of Object.entries(UPLOAD_MERKLE_CHILDREN)) {
      for (const rule of rules) {
        expect(edges, rule.relationship).toContainEqual({
          type: 'relationship',
          from: name,
          to: rule.target,
          relationship_type: rule.relationship,
        });
      }
    }
    // Every upload edge feeds a merkle_cid, so no child can change without its parent's id.
    expect(edges).toHaveLength(
      Object.values(UPLOAD_MERKLE_CHILDREN).reduce((sum, rules) => sum + rules.length, 0)
    );
    expect(cls('data_group_index').example.merkle_cid).toBe(expected.index);
    expect(cls('tabular_export').example.merkle_cid).toBe(expected.export);
    expect(cls('county_configuration').example.merkle_cid).toBe(expected.configuration);
  });
});

describe('merkle_cid rules from review', () => {
  it('treats an absent and a null optional property alike', () => {
    const config = records.configuration;
    const children = childrenOf(config);
    const { description: _, ...absent } = config.record as Record<string, unknown>;
    const base = uploadMerkleCid(config.class, absent, children);
    expect(uploadMerkleCid(config.class, { ...absent, description: null }, children)).toBe(base);
    expect(uploadMerkleCid(config.class, config.record, children)).not.toBe(base);
  });

  it('needs a block_cid link, not a bare string', () => {
    const rel = 'data_group_index_shard_has_data_group_reference';
    expect(() =>
      uploadMerkleCid(
        'data_group_index_shard',
        { position: 0 },
        {
          [rel]: [{ block_cid: rawCid('0'), position: 0 }],
        }
      )
    ).toThrow(/block_cid link/);
  });
});
