// Pyth / VAA price-update helpers — byte-identical in both Nabla preview UIs.
// Consumed as part of the git submodule at src/shared. Edit HERE only, then bump
// the submodule pointer in each app. This module imports NO app config: callers
// pass hermesUrl (both apps' config.HERMES_URL is the same Pyth Hermes v2 endpoint).

// strip 0x + lowercase a Pyth feed id; "" for falsy
export const cleanFeed = (f) => (f ? String(f).replace(/^0x/, "").toLowerCase() : "");

/* ---- REAL on-chain writes on alt chains: the Pyth price-update (VAA) inputs ----
   Production reference: monorepo apps/app/server/pyth + modules/swap + modules/pool.
   - msg.value per write = priceIds.length * pythChainFee(chainId) (swap/redeem use fee=1).
   - priceUpdateData (bytes[]) = VAAs: Base/Arbitrum from Pyth Hermes; Berachain from
     Nabla's own antenna service (with a WBTC→BTC feed substitution). */
const PYTH_CHAIN_FEE = { 8453: 4000000000000n, 42161: 4000000000000n, 80094: 2500000000000000n };
export const pythChainFee = (chainId) => PYTH_CHAIN_FEE[chainId] ?? 1n;
const NABLA_PRICED_CHAINS = new Set([80094, 42220]); // berachain (+ celo) use antenna.nabla.fi
const WBTC_FEED = "c9d8b075a5c69303365ae23633d4e085199bf5c520a3b90fed1322a0342ffc33";
const BTC_FEED = "e62df6c8b4a85fe1a67db44dc12de5db330f7ac66b72dc658afedf0f4a415b43";

/* fetch the price-update VAAs (bytes[]) for a set of feed ids on one alt chain.
   cfg = the per-chain config object (only cfg.chain.id is read; hyperevm calls it
   altCfg, multichain modeCfg — same shape). hermesUrl = each app's config.HERMES_URL. */
export async function fetchVaa(cfg, feedIds, hermesUrl) {
  const ids = [...new Set(feedIds.map(cleanFeed))].filter((f) => /^[0-9a-f]{64}$/.test(f) && f !== "0".repeat(64));
  if (!ids.length) return [];
  let url;
  if (NABLA_PRICED_CHAINS.has(cfg.chain.id)) {
    const mapped = ids.map((id) => (id === WBTC_FEED ? BTC_FEED : id)); // WBTC priced off BTC on antenna
    url = "https://antenna.nabla.fi/v1/updates/price/latest?" + mapped.map((i) => "ids[]=" + i).join("&");
  } else {
    url = hermesUrl + "?" + ids.map((i) => "ids[]=" + i).join("&") + "&encoding=hex";
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error("price update " + res.status);
  const data = await res.json();
  return (data.binary?.data || []).map((d) => "0x" + d);
}

/* Pyth Hermes latest prices for a set of feed ids → { feedId(no 0x) : float USD }. */
export async function fetchHermes(feedIds, hermesUrl) {
  const ids = [...new Set(feedIds.map(cleanFeed))].filter((f) => /^[0-9a-f]{64}$/.test(f) && f !== "0".repeat(64));
  if (!ids.length) return {};
  const res = await fetch(hermesUrl + "?" + ids.map((i) => "ids[]=" + i).join("&"));
  if (!res.ok) throw new Error("hermes " + res.status);
  const json = await res.json();
  const out = {};
  for (const p of json.parsed || []) { const px = Number(p.price?.price) * 10 ** Number(p.price?.expo); if (px > 0) out[cleanFeed(p.id)] = px; }
  return out;
}
