// Solana on-chain reads + Memo attestation transactions.
// Zero-dependency on purpose: @solana/web3.js pulls rpc-websockets/uuid which crashes on Vercel (ERR_REQUIRE_ESM).
import { cached } from './cache.js';
import { b58decode, isOnCurve } from './b58.js';

export const RPC_URL = process.env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com';
export const MEMO_PROGRAM_ID = 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr';
export const MEMO_TAG = 'TokenAutopsy';

const SYSTEM_PROGRAM = '11111111111111111111111111111111';
const TOKEN_PROGRAM = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
const TOKEN_2022 = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';

export function isValidAddress(s) {
  if (typeof s !== 'string' || s.length < 32 || s.length > 44) return false;
  try { return b58decode(s).length === 32; } catch { return false; }
}

async function rpc(method, params) {
  const res = await fetch(RPC_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  const j = await res.json();
  if (j.error) throw new Error(`RPC ${method}: ${j.error.message}`);
  return j.result;
}

/**
 * Read the mint account directly from Solana and decode what matters for risk:
 * authorities, supply, token program (SPL vs Token-2022) and dangerous Token-2022 extensions.
 */
export async function readMint(address) {
  return cached(`mint:${address}`, 60_000, async () => {
    const r = await rpc('getAccountInfo', [address, { encoding: 'jsonParsed', commitment: 'confirmed' }]);
    const v = r?.value;
    if (!v) return { exists: false };
    const parsed = v.data?.parsed;
    if (!parsed || parsed.type !== 'mint') return { exists: true, isMint: false, owner: v.owner };
    const info = parsed.info;
    const exts = (info.extensions || []).map((e) => e.extension);
    const ext = Object.fromEntries((info.extensions || []).map((e) => [e.extension, e.state || {}]));
    const transferFeeBps = Number(ext.transferFeeConfig?.newerTransferFee?.transferFeeBasisPoints ?? 0);
    return {
      exists: true,
      isMint: true,
      // label from the mint account's owner program (Token-2022 vs the original SPL Token program)
      program: v.owner === TOKEN_2022 ? 'Token-2022' : v.owner === TOKEN_PROGRAM ? 'SPL Token' : v.owner,
      programId: v.owner,
      mintAuthority: info.mintAuthority || null,
      freezeAuthority: info.freezeAuthority || null,
      decimals: info.decimals,
      supply: info.supply,
      slot: r.context?.slot,
      extensions: exts,
      permanentDelegate: ext.permanentDelegate?.delegate || null,
      transferHook: ext.transferHook?.programId || null,
      transferFeeBps,
      defaultFrozen: ext.defaultAccountState?.accountState === 'frozen',
      nonTransferable: exts.includes('nonTransferable'),
    };
  });
}

/**
 * Classify top-holder wallets on-chain:
 *  - off-curve address (PDA)          => controlled by a program (AMM pool / vault / locker)
 *  - account owned by non-System prog => program-owned
 *  - otherwise                        => regular wallet (a person / team / exchange)
 */
export async function classifyHolders(addresses) {
  if (!addresses.length) return {};
  const key = `cls:${addresses.join(',')}`;
  return cached(key, 300_000, async () => {
    const out = {};
    const res = await rpc('getMultipleAccounts', [addresses, { encoding: 'base64', dataSlice: { offset: 0, length: 0 } }]);
    addresses.forEach((a, i) => {
      const acc = res?.value?.[i];
      let pda = false;
      try { pda = !isOnCurve(b58decode(a)); } catch {}
      const owner = acc?.owner || null;
      const programOwned = pda || (owner && owner !== SYSTEM_PROGRAM);
      out[a] = { pda, owner, solBalance: acc ? acc.lamports / 1e9 : 0, kind: programOwned ? 'program' : 'wallet' };
    });
    return out;
  });
}

const compactU16 = (n) => {
  const out = [];
  for (;;) { let b = n & 0x7f; n >>= 7; if (n) { out.push(b | 0x80); } else { out.push(b); return out; } }
};

/** Build an unsigned legacy tx with a single Memo instruction signed by `account` (fee payer). */
export async function buildMemoTx(account, memo) {
  const { value } = await rpc('getLatestBlockhash', [{ commitment: 'finalized' }]);
  const payer = b58decode(account);
  const memoPid = b58decode(MEMO_PROGRAM_ID);
  const data = Buffer.from(memo, 'utf8');
  const message = Buffer.from([
    1, 0, 1,                         // header: 1 signer (writable payer), 0 ro-signed, 1 ro-unsigned (memo program)
    ...compactU16(2), ...payer, ...memoPid,
    ...b58decode(value.blockhash),
    ...compactU16(1),                // 1 instruction
    1,                               // program id index -> memo program
    ...compactU16(1), 0,             // accounts: [payer] (memo requires signer)
    ...compactU16(data.length), ...data,
  ]);
  const tx = Buffer.concat([Buffer.from(compactU16(1)), Buffer.alloc(64), message]);
  return tx.toString('base64');
}

/**
 * Simulate an unsigned transaction (sigVerify off, fresh blockhash). Returns { err, unitsConsumed, logs }.
 */
export async function simulateTx(base64) {
  const r = await rpc('simulateTransaction', [base64, { encoding: 'base64', sigVerify: false, replaceRecentBlockhash: true, commitment: 'confirmed' }]);
  return { err: r?.value?.err || null, unitsConsumed: r?.value?.unitsConsumed || 0, logs: r?.value?.logs || [] };
}

/** Past autopsy attestations made by a wallet (reads memo field of its signatures). */
export async function attestationHistory(wallet, limit = 100) {
  const sigs = await rpc('getSignaturesForAddress', [wallet, { limit }]);
  return (sigs || [])
    .filter((s) => s.memo && s.memo.includes(MEMO_TAG))
    .map((s) => ({
      signature: s.signature,
      time: s.blockTime ? new Date(s.blockTime * 1000).toISOString() : null,
      memo: s.memo.replace(/^\[\d+\]\s*/, ''),
      ok: !s.err,
    }));
}