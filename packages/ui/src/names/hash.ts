// A short name for each readable one, worked out from the name alone, so two builds, the
// server and the client, and two machines agree without sharing a table: FNV-1a over its
// characters, then a capital (no Tailwind utility starts with one, and a selector needs no
// escape) and four of 0-9a-zA-Z.

const FIRST = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const REST = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** The 32-bit FNV-1a hash of an ASCII string, unsigned. */
export function fnv1a(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash;
}

/** The short name a hashed build gives `name`: five characters, a capital first. */
export function shortName(name: string): string {
  let hash = fnv1a(name);
  let out = FIRST[hash % 26];
  hash = Math.floor(hash / 26);
  for (let i = 0; i < 4; i++) {
    out += REST[hash % 62];
    hash = Math.floor(hash / 62);
  }
  return out;
}

/** Each pair of `names` that `hash` gives one short name. */
export function collisions(
  names: Iterable<string>,
  hash: (name: string) => string = shortName,
): [string, string][] {
  const seen = new Map<string, string>();
  const pairs: [string, string][] = [];
  for (const name of names) {
    const short = hash(name);
    const other = seen.get(short);
    if (other !== undefined && other !== name) pairs.push([other, name]);
    else seen.set(short, name);
  }
  return pairs;
}
