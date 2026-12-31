// Comparing song titles that are written differently everywhere.

export const plain = (s) => String(s || "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

// without the version: "COSMO 2 - Super Slowed" and "Cosmo 2 (Slowed)" -> "cosmo2"
export const base = (s) => plain(String(s || "").replace(/\(.*?\)|\[.*?\]|\s-\s.*$/g, "")) || plain(s);

export const isRetimed = (s) => /slow|sped|speed|nightcore/i.test(s || "");
export const isRemix = (s) => /remix|cover|live|edit\b.*\bby\b|flip|mashup/i.test(s || "");
