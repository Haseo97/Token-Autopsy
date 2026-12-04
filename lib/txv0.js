// Minimal Solana v0 transaction compiler (no @solana/web3.js).
// Compiles instructions + address lookup tables into an unsigned VersionedTransaction (base64),
// following the v0 message format: https://solana.com/docs/core/transactions
import { b58decode } from './b58.js';

const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
export function b58encode(bytes) {
  let n = 0n;
  for (const b of bytes) n = (n << 8n) + BigInt(b);
  let s = '';
  while (n > 0n) { s = B58[Number(n % 58n)] + s; n /= 58n; }
  for (const b of bytes) { if (b === 0) s = '1' + s; else break; }
  return s;
}

export const compactU16 = (n) => {
  const out = [];
  for (;;) { const b = n & 0x7f; n >>= 7; if (n) out.push(b | 0x80); else { out.push(b); return out; } }
};

/**
 * @param payer         fee payer (base58)
 * @param instructions  [{ programId, accounts: [{ pubkey, isSigner, isWritable }], data: Uint8Array|Buffer }]
 * @param blockhash     base58 string or 32-byte array
 * @param lookupTables  { [altAddress]: string[] } — table contents (as returned by Jupiter /build)
 * @returns { base64, staticKeys, lookups, numSigners }
 */
export function compileV0({ payer, instructions, blockhash, lookupTables = {} }) {
  const metas = new Map();
  const add = (key, signer, writable, invoked = false) => {
    const m = metas.get(key) || { key, signer: false, writable: false, invoked: false };
    m.signer ||= signer; m.writable ||= writable; m.invoked ||= invoked;
    metas.set(key, m);
  };
  add(payer, true, true);
  for (const ix of instructions) {
    add(ix.programId, false, false, true);
    for (const a of ix.accounts) add(a.pubkey, a.isSigner, a.isWritable);
  }

  // Non-signer, non-program accounts can be loaded from lookup tables (first table that contains them).
  const drained = new Set();
  const lookups = [];
  for (const [table, addrs] of Object.entries(lookupTables || {})) {
    const pos = new Map(addrs.map((a, i) => [a, i]));
    const l = { table, writableIndexes: [], readonlyIndexes: [], writableKeys: [], readonlyKeys: [] };
    for (const m of metas.values()) {
      if (m.signer || m.invoked || drained.has(m.key)) continue;
      const i = pos.get(m.key);
      if (i === undefined || i > 255) continue;
      if (m.writable) { l.writableIndexes.push(i); l.writableKeys.push(m.key); } else { l.readonlyIndexes.push(i); l.readonlyKeys.push(m.key); }
      drained.add(m.key);
    }
    if (l.writableIndexes.length || l.readonlyIndexes.length) lookups.push(l);
  }

  const stat = [...metas.values()].filter((m) => !drained.has(m.key));
  const rest = stat.filter((m) => m.key !== payer);
  const staticKeys = [
    metas.get(payer),
    ...rest.filter((m) => m.signer && m.writable),
    ...rest.filter((m) => m.signer && !m.writable),
    ...rest.filter((m) => !m.signer && m.writable),
    ...rest.filter((m) => !m.signer && !m.writable),
  ];
  const numSigners = staticKeys.filter((m) => m.signer).length;
  const header = [
    numSigners,
    staticKeys.filter((m) => m.signer && !m.writable).length,
    staticKeys.filter((m) => !m.signer && !m.writable).length,
  ];
  const order = [
    ...staticKeys.map((m) => m.key),
    ...lookups.flatMap((l) => l.writableKeys),
    ...lookups.flatMap((l) => l.readonlyKeys),
  ];
  const index = new Map(order.map((k, i) => [k, i]));
  if (order.length > 256) throw new Error('Too many accounts for one transaction');

  const bh = typeof blockhash === 'string' ? b58decode(blockhash) : Uint8Array.from(blockhash);
  if (bh.length !== 32) throw new Error('Invalid blockhash');

  const bytes = [0x80, ...header, ...compactU16(staticKeys.length)];
  for (const m of staticKeys) bytes.push(...b58decode(m.key));
  bytes.push(...bh, ...compactU16(instructions.length));
  for (const ix of instructions) {
    const data = ix.data instanceof Uint8Array ? ix.data : Uint8Array.from(ix.data);
    bytes.push(index.get(ix.programId), ...compactU16(ix.accounts.length), ...ix.accounts.map((a) => index.get(a.pubkey)));
    bytes.push(...compactU16(data.length), ...data);
  }
  bytes.push(...compactU16(lookups.length));
  for (const l of lookups) {
    bytes.push(...b58decode(l.table));
    bytes.push(...compactU16(l.writableIndexes.length), ...l.writableIndexes);
    bytes.push(...compactU16(l.readonlyIndexes.length), ...l.readonlyIndexes);
  }
  const message = Uint8Array.from(bytes);
  const tx = new Uint8Array(1 + 64 * numSigners + message.length);
  tx[0] = numSigners; // compactU16 for < 128
  tx.set(message, 1 + 64 * numSigners);
  return { base64: Buffer.from(tx).toString('base64'), staticKeys: staticKeys.map((m) => m.key), lookups, numSigners, size: tx.length };
}

/** ComputeBudget SetComputeUnitLimit instruction. */
export function setComputeUnitLimitIx(units) {
  const data = new Uint8Array(5);
  data[0] = 0x02;
  new DataView(data.buffer).setUint32(1, units, true);
  return { programId: 'ComputeBudget111111111111111111111111111111', accounts: [], data };
}
