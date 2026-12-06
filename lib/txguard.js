// Server-side check of a Jupiter swap before it is compiled and handed to the user's wallet.
// The Blink only ever returns a transaction that:
//   - charges no platform fee (none is requested, and a fee reported by Jupiter is refused), and
//   - calls only the expected programs, each in the expected way:
//       ComputeBudget  set CU limit / price
//       ATA            create (idempotent) an account owned by the user, paid by the user
//       System         transfer from the user to the user's own wrapped-SOL account (SOL wrapping)
//       Token/2022     syncNative, or closeAccount back to the user
//       Jupiter v6     the swap itself
//       Memo           note
// Anything else (an unknown program, a SOL transfer to someone else, a tip, a token transfer, ...) is refused.
import crypto from 'node:crypto';
import { b58decode, isOnCurve } from './b58.js';
import { b58encode } from './txv0.js';

export const PROGRAMS = {
  computeBudget: 'ComputeBudget111111111111111111111111111111',
  ata: 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL',
  system: '11111111111111111111111111111111',
  token: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
  token2022: 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb',
  jupiter: 'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4',
  memo: 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr',
};
export const WSOL_MINT = 'So11111111111111111111111111111111111111112';

export class UnsafeTxError extends Error {
  constructor(msg) { super(msg); this.code = 'unsafe_tx'; this.status = 400; }
}

/** Program-derived address (same algorithm as PublicKey.findProgramAddressSync). */
export function findPda(seeds, programId) {
  const pid = b58decode(programId);
  for (let bump = 255; bump >= 0; bump--) {
    const h = crypto.createHash('sha256');
    for (const s of seeds) h.update(s);
    h.update(Buffer.from([bump])).update(pid).update(Buffer.from('ProgramDerivedAddress'));
    const d = h.digest();
    if (!isOnCurve(d)) return b58encode(d);
  }
  throw new Error('no PDA found');
}

/** Associated token account of `owner` for `mint` (classic Token program). */
export const ataOf = (owner, mint, tokenProgram = PROGRAMS.token) =>
  findPda([b58decode(owner), b58decode(tokenProgram), b58decode(mint)], PROGRAMS.ata);

const key = (ix, i) => ix.accounts?.[i]?.pubkey;

/**
 * Throws UnsafeTxError unless every instruction matches the rules above and no platform fee is reported.
 * @param payer         user wallet (base58)
 * @param build         raw Jupiter /build response (fee fields)
 * @param instructions  [{ programId, accounts: [{ pubkey }], data: Buffer }] exactly as they will be compiled
 */
export function assertSafeSwap({ payer, build, instructions }) {
  const fee = build?.platformFee;
  if ((fee && Number(fee.amount || 0) > 0) || Number(fee?.feeBps || build?.feeBps || 0) > 0 || build?.feeMint || build?.feeAccount) {
    throw new UnsafeTxError('Jupiter reported a platform fee; refusing to build the swap.');
  }
  const wsolAta = ataOf(payer, WSOL_MINT);
  let swaps = 0;
  instructions.forEach((ix, n) => {
    const d = Buffer.from(ix.data || []);
    const where = `instruction ${n} (${ix.programId})`;
    switch (ix.programId) {
      case PROGRAMS.computeBudget:
        if (d[0] !== 2 && d[0] !== 3) throw new UnsafeTxError(`${where}: unexpected compute-budget instruction`);
        return;
      case PROGRAMS.ata:
        if (!(d.length === 0 || (d.length === 1 && (d[0] === 0 || d[0] === 1)))) throw new UnsafeTxError(`${where}: unexpected ATA instruction`);
        if (key(ix, 0) !== payer || key(ix, 2) !== payer) throw new UnsafeTxError(`${where}: creates an account for another wallet`);
        return;
      case PROGRAMS.system:
        if (d.length < 4 || d.readUInt32LE(0) !== 2) throw new UnsafeTxError(`${where}: only a SOL transfer is allowed`);
        if (key(ix, 0) !== payer || key(ix, 1) !== wsolAta) throw new UnsafeTxError(`${where}: SOL transfer to an account other than the user's wrapped-SOL account`);
        return;
      case PROGRAMS.token:
      case PROGRAMS.token2022:
        if (d[0] === 17) return; // syncNative
        if (d[0] === 9 && key(ix, 1) === payer && key(ix, 2) === payer) return; // closeAccount, rent back to the user
        throw new UnsafeTxError(`${where}: unexpected token instruction`);
      case PROGRAMS.jupiter:
        swaps++;
        return;
      case PROGRAMS.memo:
        return;
      default:
        throw new UnsafeTxError(`${where}: program not allowed`);
    }
  });
  if (swaps !== 1) throw new UnsafeTxError(`expected exactly one Jupiter swap instruction, got ${swaps}`);
}
