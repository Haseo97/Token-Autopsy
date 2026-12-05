// Known Solana token locker / vesting programs.
// A non-LP program account holding > 50% of supply is treated as risky unless the account is owned by one of these
// programs (locker escrows are PDAs whose account owner is the locker program).
// Every entry cites an official source (docs or official repository) that contains the program id; all ids were
// confirmed executable on mainnet via Solana RPC getAccountInfo (2026-12-05).

export const LOCKER_PROGRAMS = {
  strmRqUCoQUgGUan5YhzUZa6KqdzwX5L6FpUxfmKg5m: {
    name: 'Streamflow',
    source: 'https://docs.streamflow.finance/en/articles/9675598-chain-addresses', // "Solana Address: strmRqUC…"
  },
  aSTRM2NKoKxNnkmLWk9sz3k74gKBk9t7bpPrTGxMszH: {
    name: 'Streamflow Aligned Unlocks',
    source: 'https://github.com/streamflow-finance/js-sdk/blob/master/packages/stream/solana/constants.ts', // ALIGNED_UNLOCKS_PROGRAM_ID (Mainnet)
  },
  LocpQgucEQHbqNABEYvBvwoxCPsSbG91A1QaQhQQqjn: {
    name: 'Jupiter Lock',
    source: 'https://developers.jup.ag/docs/lock/index.md', // "Jupiter Lock (Program ID: Locp…) … locking and vesting tokens"
    // also the locker used by Meteora DBC: https://docs.meteora.ag/developer-guides/dbc/typescript-sdk/reference.md
  },
  CChTq6PthWU82YZkbveA3WDf7s97BWhBK4Vx9bmsT743: {
    name: 'Bonfida token-vesting',
    source: 'https://github.com/Bonfida/token-vesting/blob/master/README.md', // "mainnet: CChTq6…"
  },
  magnaSHyv8zzKJJmr8NSz5JXmtdGDTTFPEADmvNAwbj: {
    name: 'Magna Airlock V2',
    source: 'https://docs.magna.so/admins/privacy-and-security/magna-contract-deployments',
  },
  '3zK38YBP6u3BpLUpaa6QhRHh4VXdv3J8cmD24fFpuyqy': {
    name: 'Magna Airlock V1',
    source: 'https://docs.magna.so/admins/privacy-and-security/magna-contract-deployments',
  },
  REWArDioXgQJ2fZKkfu9LCLjQfRwYWVVfsvcsR5hoXi: {
    name: 'Solana Foundation Rewards (vesting)',
    source: 'https://github.com/solana-program/rewards/blob/main/README.md', // "Program ID REWArD… direct allocations with vesting"
  },
};

export function lockerFor(owner) {
  return owner ? LOCKER_PROGRAMS[owner] || null : null;
}
