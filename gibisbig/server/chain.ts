import { USDC_MINT } from '../shared/solana.ts';

/** What one Solana transaction did with USDC. Amounts are in USDC, and less than zero for whoever paid. */
export interface UsdcMove { ok: boolean; at: number | null; moves: { owner: string; account: string; change: number }[]; signers: string[] }
/** Looks a transaction up. Null means Solana does not show it yet. It throws when Solana cannot be asked. */
export type Chain = (signature: string) => Promise<UsdcMove | null>;

const PUBLIC_RPC = 'https://api.mainnet.solana.com';

/** `result` is what getTransaction returns with the jsonParsed encoding. */
export function readMove(result: any): UsdcMove {
  const keys: { pubkey: string; signer: boolean }[] = result.transaction.message.accountKeys;
  const seen = new Map<number, { owner: string; account: string; micros: number }>();
  const add = (list: any[] | null, sign: 1 | -1) => {
    for (const b of list ?? []) {
      if (b.mint !== USDC_MINT) continue;
      const m = seen.get(b.accountIndex) ?? { owner: b.owner ?? '', account: keys[b.accountIndex]?.pubkey ?? '', micros: 0 };
      m.micros += sign * Number(b.uiTokenAmount.amount);
      seen.set(b.accountIndex, m);
    }
  };
  add(result.meta?.preTokenBalances, -1); add(result.meta?.postTokenBalances, 1);
  return {
    ok: !!result.meta && result.meta.err === null, at: typeof result.blockTime === 'number' ? result.blockTime * 1000 : null,
    moves: [...seen.values()].map(({ owner, account, micros }) => ({ owner, account, change: micros / 1e6 })), signers: keys.filter((k) => k.signer).map((k) => k.pubkey),
  };
}

export function openChain(url = PUBLIC_RPC, post: typeof fetch = fetch): Chain {
  return async (signature) => {
    const r = await post(url, {
      method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(6000),
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getTransaction', params: [signature, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0 }] }),
    });
    if (!r.ok) throw new Error(`Solana answered ${r.status}`);
    const { result, error } = await r.json();
    if (error) throw new Error(`Solana: ${error.message}`);
    return result ? readMove(result) : null;
  };
}
