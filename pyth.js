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
     Nabla's own antenna service (with a WBTC→BTC feed substitution).
   - chains flagged by detectPushOracle() (push-feed adapter on-chain) send [] and 0. */
const PYTH_CHAIN_FEE = { 8453: 4000000000000n, 42161: 4000000000000n, 80094: 0n }; // Berachain: DirectPriceOracle.getUpdateFee() is 0, any value sent would be stranded in the pool
export const pythChainFee = (chainId) => (pushOracleChains.has(chainId) ? 0n : (PYTH_CHAIN_FEE[chainId] ?? 1n));
const NABLA_PRICED_CHAINS = new Set([80094, 42220]); // berachain (+ celo) use antenna.nabla.fi
export const isNablaPricedChain = (chainId) => NABLA_PRICED_CHAINS.has(chainId);
const ANTENNA_URL = "https://antenna.nabla.fi/v1/updates/price/latest";
const ANTENNA_MAX_AGE_MS = 5 * 60_000;
/* Antenna (Nabla's own price service, feeds the DirectPriceOracle on the antenna chains)
   latest prices -> { feedId(no 0x): float USD }. parsed[].price.price is USD x 1e8,
   publish_time is in ms; WBTC is served under the BTC feed id (same substitution as
   fetchVaa). Entries older than 5 min are dropped. */
export async function fetchAntennaPrices(feedIds) {
  const ids = [...new Set(feedIds.map(cleanFeed))].filter((f) => /^[0-9a-f]{64}$/.test(f) && f !== "0".repeat(64));
  if (!ids.length) return {};
  const mapped = [...new Set(ids.map((id) => (id === WBTC_FEED ? BTC_FEED : id)))];
  const res = await fetch(ANTENNA_URL + "?" + mapped.map((i) => "ids[]=" + i).join("&"));
  if (!res.ok) throw new Error("antenna " + res.status);
  const json = await res.json();
  const byFeed = {};
  for (const p of json.parsed || []) {
    const px = Number(p.price?.price) / 1e8, t = Number(p.price?.publish_time);
    if (px > 0 && (!t || Date.now() - t < ANTENNA_MAX_AGE_MS)) byFeed[cleanFeed(p.id)] = px;
  }
  const out = {};
  for (const id of ids) { const v = byFeed[id === WBTC_FEED ? BTC_FEED : id]; if (v != null) out[id] = v; }
  return out;
}

/* ---- push-oracle detection (Pyth Hermes key-gated 2026-08-26, antenna empty since) ----
   A chain whose router adapter is a PUSH-feed adapter (Chainlink/RedStone-style, e.g.
   Berachain after the wind-down switch, Arbitrum/Base after their Chainlink adapter
   swap) needs NO price-update payload: its updatePriceFeeds([]) is a no-op that
   returns a word, while the Pyth/antenna adapters revert on an empty array
   (PA:updatePriceFeeds:NO_UPDATE_DATA / DPO__updatePriceFeeds_NO_UPDATE_DATA).
   detectPushOracle() probes every router of a chain once (eth_call, cached; a
   negative probe is retried after PROBE_TTL_MS so the UI flips by itself once the
   owner has switched the adapter). While a chain is flagged, fetchVaa returns []
   and pythChainFee 0n - sending the old value would leave it stuck in the pool
   (OraclePriceUpdater forwards only the adapter's fee, which is 0). */
const PROBE_ABI = [
  { type: "function", name: "oracleAdapter", inputs: [], outputs: [{ type: "address" }], stateMutability: "view" },
  // declared view so viem issues a plain eth_call; the real function is payable
  { type: "function", name: "updatePriceFeeds", inputs: [{ name: "_priceUpdateData", type: "bytes[]" }], outputs: [{ type: "uint256" }], stateMutability: "view" },
];
const PROBE_TTL_MS = 60_000;
const pushOracleChains = new Set();
const probeCache = {}; // router (lowercase) -> { at, result, promise }
async function probeRouter(client, router) {
  const adapter = await client.readContract({ address: router, abi: PROBE_ABI, functionName: "oracleAdapter" });
  await client.readContract({ address: adapter, abi: PROBE_ABI, functionName: "updatePriceFeeds", args: [[]] });
  return true; // no revert on an empty update -> push oracle, no payload needed
}
/* probe the routers of one chain; flags the chain only when EVERY router is push-based
   (multi-hub chains switch hub by hub). Resolves to the flag. */
export async function detectPushOracle(client, routers, chainId) {
  const list = [...new Set((routers || []).filter(Boolean).map((r) => String(r).toLowerCase()))];
  if (!list.length) return pushOracleChains.has(chainId);
  const results = await Promise.all(list.map((r) => {
    const c = probeCache[r];
    if (c && (c.result === true || Date.now() - c.at < PROBE_TTL_MS)) return c.promise;
    const entry = { at: Date.now(), result: null, promise: null };
    entry.promise = probeRouter(client, r).then(() => { entry.result = true; return true; }, () => { entry.result = false; return false; });
    probeCache[r] = entry;
    return entry.promise;
  }));
  if (results.every(Boolean)) pushOracleChains.add(chainId); else pushOracleChains.delete(chainId);
  return pushOracleChains.has(chainId);
}
export const isPushOracleChain = (chainId) => pushOracleChains.has(chainId);

/* ---- display-price fallback: on-chain push feeds (Chainlink / RedStone, AggregatorV3) ----
   Used by the alt-chain loaders for tokens that neither Hermes (key-gated since 2026-08-26)
   nor the router adapter (the Pyth / antenna adapters revert on a plain read) could price.
   token address (lowercase) -> { feed, via? }; `via` is a USD feed whose answer multiplies a
   ratio feed (weETH/ETH x ETH/USD). Display only - contracts price with their own adapter.
   Every feed verified live 2026-09-21 (answer, decimals, freshness). */
const AGG_ABI = [
  { type: "function", name: "latestRoundData", inputs: [], outputs: [{ type: "uint80" }, { type: "int256" }, { type: "uint256" }, { type: "uint256" }, { type: "uint80" }], stateMutability: "view" },
  { type: "function", name: "decimals", inputs: [], outputs: [{ type: "uint8" }], stateMutability: "view" },
];
const ARB_ETH_USD = "0x639Fe6ab55C921f74e7fac1ee960C0B6293ba612";
export const PUSH_FEEDS = {
  42161: { // Chainlink Data Feeds on Arbitrum One
    "0x82af49447d8a07e3bd95bd0d56f35241523fbab1": { feed: ARB_ETH_USD },                                   // WETH   ETH/USD
    "0x2f2a2543b76a4166549f7aab2e75bef0aefc5b0f": { feed: "0xd0C7101eACbB49F3deCcCc166d238410D6D46d57" }, // WBTC   WBTC/USD
    "0xcbb7c0000ab88b473b1f5afd9ef808440eed33bf": { feed: "0x6ce185860a4963106506C203335A2910413708e9" }, // cbBTC  BTC/USD
    "0x912ce59144191c1204e64559fe8253a0e49e6548": { feed: "0xb2A824043730FE05F3DA2efaFa1CBbe83fa548D6" }, // ARB    ARB/USD
    "0xaf88d065e77c8cc2239327c5edb3a432268e5831": { feed: "0x50834F3163758fcC1Df9973b6e91f0F0F0434aD3" }, // USDC   USDC/USD
    "0xfd086bc7cd5c481dcc9c85ebe478a1c0b69fcbb9": { feed: "0x3f3f5dF88dC9F13eac63DF89EC16ef6e7E25DdE7" }, // USDT   USDT/USD
    "0x5d3a1ff2b6bab83b63cd9ad0787074081a52ef34": { feed: "0x88AC7Bca36567525A866138F03a6F6844868E0Bc" }, // USDe   USDe/USD
    "0x35751007a407ca6feffe80b3cb397736d2cf4dbe": { feed: "0xE141425bc1594b8039De6390db1cDaf4397EA22b", via: ARB_ETH_USD }, // weETH  weETH/ETH x ETH/USD
    "0x5979d7b546e38e414f7e9822514be443a4800529": { feed: "0xb523AE262D20A936BC152e6023996e46FDC2A95D", via: ARB_ETH_USD }, // wstETH wstETH/ETH x ETH/USD
    "0x4186bfc76e2e237523cbc30fd220fe055156b41f": { feed: "0xb0EA543f9F8d4B818550365d13F66Da747e1476A", via: ARB_ETH_USD }, // rsETH  rsETH/ETH x ETH/USD
  },
  8453: { // Chainlink Data Feeds on Base (the classic ETH/USD 0x71041ddd… and BTC/USD 0x64c91199…
          // proxies still update but left Chainlink's feed directory; the listed proxies carry the same answers)
    "0x4200000000000000000000000000000000000006": { feed: "0xa4250cE1aA15Ff4cb5E5a8655293b65694e436Ed" }, // WETH   ETH/USD
    "0xcbb7c0000ab88b473b1f5afd9ef808440eed33bf": { feed: "0x07DA0E54543a844a80ABE69c8A12F22B3aA59f9D" }, // cbBTC  cbBTC/USD
    "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913": { feed: "0x7e860098F58bBFC8648a4311b374B1D669a2bc6B" }, // USDC   USDC/USD
    "0x4ed4e862860bed51a9570b96d89af5e1b0efefed": { feed: "0xE62BcE5D7CB9d16AB8b4D622538bc0A50A5799c2" }, // DEGEN  DEGEN/USD
    "0x2da56acb9ea78330f947bd57c54119debda7af71": { feed: "0x4aeb6D15769EaD32D0c5Be2940F40c7CFf53801d" }, // MOG    MOG/USD (18 dec)
    // BRETT 0x532f27101965dd16442e59d40670faf5ebb142e4: no Chainlink feed on Base -> stays unpriced
  },
  80094: { // RedStone push feeds on Berachain (Chainlink has no Data Feeds there)
    "0x2f6f07cdcf3588944bf4c42ac74ff24bf56e7590": { feed: "0xD15862FC3D5407A03B696548b6902D6464A69b8c" }, // WETH   ETH/USD
    "0x0555e30da8f98308edb960aa94c0db47230d2b9c": { feed: "0x4aF6b78d92432D32E3a635E824d3A541866f7a78" }, // WBTC   BTC/USD
    "0x549943e04f40284185054145c6e4e9568c1d3241": { feed: "0xb4fe9028A4D4D8B3d00e52341F2BB0798860532C" }, // USDC.e USDC/USD
  },
};
const PUSH_FEED_MAX_AGE_SEC = 172800; // 48h: the slowest listed feeds have a 24h heartbeat
const to18 = (answer, dec) => (dec <= 18 ? answer * 10n ** BigInt(18 - dec) : answer / 10n ** BigInt(dec - 18));
/* prices for `addrs` (token addresses, any case) on `chainId` via `client` (viem public client)
   -> { addrLower: { price: float USD, raw: 1e18 BigInt } }. Stale / invalid feeds are skipped,
   tokens without a feed are simply absent. */
export async function fetchPushFeedPrices(client, chainId, addrs) {
  const map = PUSH_FEEDS[chainId] || {};
  const wanted = [...new Set((addrs || []).map((a) => String(a).toLowerCase()))].filter((a) => map[a]);
  if (!wanted.length) return {};
  const feeds = [...new Set(wanted.flatMap((a) => [map[a].feed, map[a].via].filter(Boolean)))];
  const now = Math.floor(Date.now() / 1000);
  const read = await Promise.allSettled(feeds.map(async (f) => {
    const [round, dec] = await Promise.all([
      client.readContract({ address: f, abi: AGG_ABI, functionName: "latestRoundData" }),
      client.readContract({ address: f, abi: AGG_ABI, functionName: "decimals" }),
    ]);
    const [, answer, , updatedAt] = round;
    if (answer <= 0n || now - Number(updatedAt) > PUSH_FEED_MAX_AGE_SEC) throw new Error("stale/invalid feed " + f);
    return { answer, dec: Number(dec) };
  }));
  const byFeed = {};
  feeds.forEach((f, i) => { if (read[i].status === "fulfilled") byFeed[f] = read[i].value; });
  const out = {};
  for (const a of wanted) {
    const { feed, via } = map[a];
    const p = byFeed[feed];
    if (!p) continue;
    let raw = to18(p.answer, p.dec);
    if (via) { const v = byFeed[via]; if (!v) continue; raw = (raw * v.answer) / 10n ** BigInt(v.dec); }
    if (raw <= 0n) continue;
    out[a] = { raw, price: Number(raw) / 1e18 };
  }
  return out;
}
const WBTC_FEED = "c9d8b075a5c69303365ae23633d4e085199bf5c520a3b90fed1322a0342ffc33";
const BTC_FEED = "e62df6c8b4a85fe1a67db44dc12de5db330f7ac66b72dc658afedf0f4a415b43";

/* fetch the price-update VAAs (bytes[]) for a set of feed ids on one alt chain.
   cfg = the per-chain config object (only cfg.chain.id is read; hyperevm calls it
   altCfg, multichain modeCfg — same shape). hermesUrl = each app's config.HERMES_URL. */
export async function fetchVaa(cfg, feedIds, hermesUrl) {
  if (pushOracleChains.has(cfg.chain.id)) return []; // push oracle on-chain: no antenna / Hermes payload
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
  if (NABLA_PRICED_CHAINS.has(cfg.chain.id)) {
    const got = new Set((data.parsed || []).map((p) => cleanFeed(p.id)));
    const missing = ids.filter((id) => !got.has(id === WBTC_FEED ? BTC_FEED : id));
    if (missing.length) throw new Error("Antenna has no price for " + missing.length + " of " + ids.length + " feeds (" + missing.map((m) => m.slice(0, 8)).join(", ") + ") - the on-chain oracle would stay stale");
  }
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
