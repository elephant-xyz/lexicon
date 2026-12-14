export const BASE32_ALPHABET = 'abcdefghijklmnopqrstuvwxyz234567';

function readUvarint(bytes, offset) {
  let value = 0;
  let shift = 0;
  let pos = offset;
  while (pos < bytes.length) {
    const byte = bytes[pos++];
    value += (byte & 0x7f) * 2 ** shift;
    if ((byte & 0x80) === 0) {
      return { value, offset: pos };
    }
    shift += 7;
    if (shift > 49) return null;
  }
  return null;
}

const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

function decodeBase58(str) {
  const bytes = [0];
  for (const ch of str) {
    const val = BASE58_ALPHABET.indexOf(ch);
    if (val === -1) return null;
    let carry = val;
    for (let i = 0; i < bytes.length; i++) {
      carry += bytes[i] * 58;
      bytes[i] = carry & 0xff;
      carry >>>= 8;
    }
    while (carry > 0) {
      bytes.push(carry & 0xff);
      carry >>>= 8;
    }
  }
  for (let i = 0; i < str.length && str[i] === '1'; i++) {
    bytes.push(0);
  }
  return Uint8Array.from(bytes.reverse());
}

/**
 * Validate CIDv0 (base58btc decoding to a 34-byte sha2-256 multihash `[0x12, 0x20, ...32 bytes]`)
 * or CIDv1 (canonical multibase 'b' base32lower with valid varint header, exact digest length, and
 * no redundant trailing characters or non-zero pad bits).
 */
export function isValidCid(cid) {
  if (typeof cid !== 'string' || !cid.length) return false;
  if (cid.startsWith('Qm') && cid.length === 46) {
    const decoded = decodeBase58(cid);
    return Boolean(decoded && decoded.length === 34 && decoded[0] === 0x12 && decoded[1] === 0x20);
  }
  if (!cid.startsWith('b') || cid.length < 16 || !/^[a-z2-7]+$/.test(cid.slice(1))) return false;
  let bits = 0;
  let acc = 0;
  const bytes = [];
  for (let i = 1; i < cid.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(cid[i]);
    if (idx === -1) return false;
    acc = (acc << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((acc >>> bits) & 0xff);
    }
  }
  // Reject non-zero trailing pad bits and redundant trailing base32 characters.
  if (bits > 0 && (acc & ((1 << bits) - 1)) !== 0) return false;
  if (cid.length - 1 !== Math.ceil((bytes.length * 8) / 5)) return false;
  const version = readUvarint(bytes, 0);
  if (!version || version.value !== 1) return false;
  const codec = readUvarint(bytes, version.offset);
  if (!codec) return false;
  const hashCode = readUvarint(bytes, codec.offset);
  if (!hashCode) return false;
  const digestLen = readUvarint(bytes, hashCode.offset);
  if (!digestLen || digestLen.value <= 0) return false;
  return digestLen.offset + digestLen.value === bytes.length;
}
