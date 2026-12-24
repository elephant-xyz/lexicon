/**
 * The merkle_cid of the upload and configuration classes, pinned as code.
 *
 * data_group_index, data_group_index_shard, tabular_export, tabular_export_table and
 * county_configuration carry no block of their own in the graph, so each has a computed id,
 * merkle_cid. (data_group_reference, tabular_export_part and script name real blocks and carry
 * block_cid instead.) Every producer must compute
 * merkle_cid exactly as `uploadMerkleCid` does; tests/fixtures/upload-merkle-cid.json is the test
 * vector.
 *
 * merkle_cid = CIDv1, raw codec (0x55), sha2-256, base32 lower ("bafkrei..."), of the RFC 8785
 * (JCS) canonical JSON of
 *
 *   {
 *     "class": "<class name>",
 *     "properties": { every property of the record except merkle_cid },
 *     "children": { "<relationship_type>": "<child id>" | ["<child id>", ...] }
 *   }
 *
 * - A child id is the child's merkle_cid, or the CID string of its block_cid link ({"/": cid})
 *   when the child is a data_group_reference or a tabular_export_part. A script child is
 *   {"block_cid": <CID string>, "path"}, so the same file at two paths stays two children.
 * - A property whose value is null is left out, so an absent and a null optional property give
 *   the same id.
 * - `name` and `path` are ASCII (the lexicon patterns say so), so sorting by UTF-16 code unit, by
 *   code point and by UTF-8 byte all agree.
 * - The children of each relationship are listed in the order given in UPLOAD_MERKLE_CHILDREN:
 *   by `position` (which must run 0, 1, 2, ... with no gap or repeat), or by `name` or `path` (which
 *   must be unique), never in the order the producer happened to hold them.
 * - Every relationship listed for a class is required; a single link is a string, not a list.
 */
import { createHash } from 'node:crypto';
import { canonicalize } from 'json-canonicalize';

export const UPLOAD_MERKLE_CHILDREN = {
  data_group_index: [
    {
      relationship: 'data_group_index_has_data_group_index_shard',
      target: 'data_group_index_shard',
      many: true,
      orderBy: 'position',
    },
  ],
  data_group_index_shard: [
    {
      relationship: 'data_group_index_shard_has_data_group_reference',
      target: 'data_group_reference',
      many: true,
      orderBy: 'position',
    },
  ],
  tabular_export: [
    {
      relationship: 'tabular_export_has_data_group_index',
      target: 'data_group_index',
      many: false,
    },
    {
      relationship: 'tabular_export_has_tabular_export_table',
      target: 'tabular_export_table',
      many: true,
      orderBy: 'name',
    },
  ],
  county_configuration: [
    {
      relationship: 'county_configuration_has_script',
      target: 'script',
      many: true,
      orderBy: 'path',
    },
  ],
  tabular_export_table: [
    {
      relationship: 'tabular_export_table_has_tabular_export_part',
      target: 'tabular_export_part',
      many: true,
      orderBy: 'position',
    },
  ],
};

/** Classes that name a real block and are identified by block_cid. */
export const UPLOAD_BLOCK_CLASSES = ['data_group_reference', 'tabular_export_part', 'script'];

const BASE32 = 'abcdefghijklmnopqrstuvwxyz234567';

function base32(bytes) {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += BASE32[(value << (5 - bits)) & 31];
  return out;
}

/** CIDv1 raw sha2-256 base32 of a string, without a size limit (a full shard is ~300 KB). */
export function rawCid(text) {
  const digest = createHash('sha256').update(Buffer.from(text, 'utf8')).digest();
  return `b${base32(Buffer.concat([Buffer.from([0x01, 0x55, 0x12, 0x20]), digest]))}`;
}

/** The CID a block_cid link names: {"/": "<cid>"} and nothing else. */
function linkCid(value) {
  const ok =
    value !== null &&
    typeof value === 'object' &&
    Object.keys(value).length === 1 &&
    typeof value['/'] === 'string';
  return ok ? value['/'] : undefined;
}

function childId(target, child) {
  const block = UPLOAD_BLOCK_CLASSES.includes(target);
  const id = block ? linkCid(child?.block_cid) : child?.merkle_cid;
  if (typeof id !== 'string') {
    throw new Error(
      block
        ? `A ${target} child needs a block_cid link {"/": cid}`
        : `A ${target} child needs its merkle_cid`
    );
  }
  if (target === 'script') {
    if (typeof child.path !== 'string') throw new Error('A script child needs its path');
    return { block_cid: id, path: child.path };
  }
  return id;
}

function ordered(rule, list) {
  if (!Array.isArray(list) || list.length === 0) {
    throw new Error(`${rule.relationship} needs at least one ${rule.target}`);
  }
  const key = rule.orderBy;
  const sorted = [...list].sort((a, b) =>
    key === 'position' ? a.position - b.position : a[key] < b[key] ? -1 : a[key] > b[key] ? 1 : 0
  );
  sorted.forEach((child, i) => {
    if (key === 'position' && child.position !== i) {
      throw new Error(`${rule.relationship}: positions must run 0..${sorted.length - 1}`);
    }
    if (key !== 'position' && i > 0 && sorted[i - 1][key] === child[key]) {
      throw new Error(`${rule.relationship}: ${key} "${child[key]}" is repeated`);
    }
  });
  return sorted.map(child => childId(rule.target, child));
}

/** The canonical preimage whose raw CID is the merkle_cid. Exported for debugging producers. */
export function uploadMerklePreimage(className, record, children) {
  const rules = UPLOAD_MERKLE_CHILDREN[className];
  if (!rules) throw new Error(`${className} has no merkle_cid`);
  const properties = Object.fromEntries(
    Object.entries(record).filter(([name, value]) => name !== 'merkle_cid' && value !== null)
  );
  const linked = {};
  for (const rule of rules) {
    const value = children?.[rule.relationship];
    if (rule.many) {
      linked[rule.relationship] = ordered(rule, value);
    } else {
      if (value === undefined || Array.isArray(value)) {
        throw new Error(`${rule.relationship} needs exactly one ${rule.target}`);
      }
      linked[rule.relationship] = childId(rule.target, value);
    }
  }
  const extra = Object.keys(children ?? {}).filter(
    name => !rules.some(rule => rule.relationship === name)
  );
  if (extra.length > 0) throw new Error(`${className} has no relationship ${extra.join(', ')}`);
  return canonicalize({ class: className, properties, children: linked });
}

/** The merkle_cid of an upload record given its children (child records keyed by relationship). */
export function uploadMerkleCid(className, record, children) {
  return rawCid(uploadMerklePreimage(className, record, children));
}
