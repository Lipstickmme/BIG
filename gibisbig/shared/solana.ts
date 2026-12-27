/** The few Solana facts the app needs, without pulling in a wallet library. */
export const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const LETTERS = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

/** How many bytes a base58 text holds, or -1 when it is not base58. */
function base58Bytes(text: string): number {
  if (!text || text.length > 100) return -1;
  let n = 0n;
  for (const c of text) { const i = LETTERS.indexOf(c); if (i < 0) return -1; n = n * 58n + BigInt(i); }
  const zeros = text.length - text.replace(/^1+/, '').length;
  return zeros + (n ? Math.ceil(n.toString(16).length / 2) : 0);
}
export const isAddress = (text: string) => base58Bytes(text) === 32;

/** Finds the transaction signature in pasted text, which may be an explorer link. */
export const findSignature = (text: string) => (text.match(/[1-9A-HJ-NP-Za-km-z]{80,90}/g) ?? []).find((t) => base58Bytes(t) === 64) ?? null;

/** Opens a wallet with everything filled in (Solana Pay transfer request). */
export const payLink = (address: string, usdc: number, memo: string) =>
  `solana:${address}?amount=${usdc}&spl-token=${USDC_MINT}&label=GIBISBIG&memo=${encodeURIComponent(memo)}`;
export const txLink = (signature: string) => `https://solscan.io/tx/${signature}`;
