// Pure pool/hub helpers — byte-identical in both Nabla preview UIs (git submodule
// at src/shared). Edit HERE only, then bump the submodule pointer in each app.

/* "USD₮0" → "USDT0" for internal keys/icons; display name keeps the original */
export const normSym = (s) => s.replace("₮", "T");
export const scale = (raw, decimals) => Number(raw) / 10 ** decimals;
/* indexer APRs are scaled by 10^(decimals-2) → percent (see Swap/columns.tsx) */
export const aprPct = (raw, decimals) => Number(raw) / 10 ** (decimals - 2);

export const HUB_NAMES = { c: "Main Crypto Hub", e: "ETH Hub", s: "Stable Hub", m: "Meme Hub" };
export const HUB_ORDER = { c: 0, e: 1, s: 2, m: 3 };
export const hubLetter = (sym) => { const m = /^naBSP([cesm])/i.exec(sym || ""); return m ? m[1].toLowerCase() : null; };
