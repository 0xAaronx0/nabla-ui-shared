// Shared per-hub data loader for the Nabla preview UIs (git submodule src/shared).
// Byte-identical logic already lived in both apps' live.js; extracted verbatim.
// Pure: depends only on its 4 args + the helpers/ABI imported below — references
// NO app config. This is the loader that computes worthPerShare for the backstop
// CLAIM minOut, so a fix here lands in both apps at once. Edit HERE only; bump the
// submodule pointer in each app.
import { normSym, scale, aprPct, hubLetter, HUB_NAMES } from "./poolMath.js";
import { BACKSTOP_WORTH_ABI } from "./abis.js";

/* one hub's { tokens, pools, backstop } in the UI's internal shape.
   bsp          : a backstopPool node from the subgraph (with coveredSwapPools)
   client       : a viem PublicClient for the hub's chain
   priceByAddr  : { tokenAddr(lower) : float USD }
   rawOf        : (addrLower) => bigint  raw 1e18 oracle price for getTotalPoolWorth */
export async function buildHub(bsp, client, priceByAddr, rawOf) {
  const priceOf = (t) => priceByAddr[t.id.toLowerCase()] ?? 0;
  const tokens = {}, pools = [];
  for (const p of bsp.coveredSwapPools) {
    const sym = normSym(p.token.symbol);
    const price = priceOf(p.token);
    tokens[sym] = { symbol: sym, name: p.token.name, decimals: p.token.decimals, price, address: p.token.id, priceFeedId: p.token.priceFeedId };
    const liab = scale(p.liabilities, p.token.decimals);
    const reserve = scale(p.reserves, p.token.decimals);
    pools.push({
      id: p.id.toLowerCase(), token: sym, lp: p.symbol, address: p.id, router: p.router?.id,
      inactive: !!(p.paused || p.deprecated),
      tvl: liab * price, volume24h: null,
      lpFees24h: scale(p.lpFees24h, p.token.decimals) * price, lpFees7d: scale(p.lpFees7d, p.token.decimals) * price,
      apy: aprPct(p.apr24h, p.token.decimals), apy7d: aprPct(Number(p.apr7d) > 0 ? p.apr7d : p.apr, p.token.decimals),
      reserve: reserve * price, liab, cap: scale(p.poolCap, p.token.decimals),
      insuranceFee: Number(p.backstopInsuranceFeeBps) / 10_000,
    });
  }
  const bsSym = normSym(bsp.token.symbol);
  const bsPrice = priceOf(bsp.token);
  if (!tokens[bsSym]) tokens[bsSym] = { symbol: bsSym, name: bsp.token.name || bsSym, decimals: bsp.token.decimals, price: bsPrice, address: bsp.token.id, priceFeedId: bsp.token.priceFeedId };
  const bsReservesUsd = scale(bsp.reserves, bsp.token.decimals) * bsPrice;
  const deficits = pools.reduce((s, p) => s + (p.inactive ? 0 : Math.max(p.liab * tokens[p.token].price - p.reserve, 0)), 0);
  const netSurplusUsd = pools.reduce((s, p) => s + (p.reserve - p.liab * tokens[p.token].price), 0);
  let bsTvlUsd = bsReservesUsd + netSurplusUsd;
  // backstop-token per BSP share: worth_ ÷ totalSupply (both in backstop-token base
  // units). The real payout-per-share for a backstop CLAIM's minOut — without this
  // the claim collapses to the wrong "1 share = 1 backstop token" floor. Falls back
  // to 1.0 if the read fails.
  let worthPerShare = 1;
  try {
    const pricesArg = [bsp.token, ...bsp.coveredSwapPools.map((p) => p.token)].map((t) => rawOf(t.id.toLowerCase()));
    const [worth] = await client.readContract({ address: bsp.id, abi: BACKSTOP_WORTH_ABI, functionName: "getTotalPoolWorth", args: [pricesArg] });
    bsTvlUsd = (Number(worth) / 10 ** bsp.token.decimals) * bsPrice;
    const ts = Number(bsp.totalSupply);
    if (ts > 0 && Number.isFinite(Number(worth))) worthPerShare = Math.max(0, Number(worth) / ts);
  } catch (e) {
    console.warn("getTotalPoolWorth read failed for hub", bsp.symbol, "→ subgraph-derived TVL");
  }
  const backstop = {
    id: "backstop", token: bsSym, lp: bsp.symbol, address: bsp.id, tvl: bsTvlUsd,
    worthPerShare,
    reservesUsd: bsReservesUsd, netSurplusUsd, apy: null,
    coverRatio: deficits > 1 ? bsReservesUsd / deficits : null,
    cap: scale(bsp.poolCap, bsp.token.decimals),
    withdrawalDelaySec: Number(bsp.withdrawalDelay), claimPeriodSec: Number(bsp.withdrawalClaimPeriod),
  };
  const key = hubLetter(bsp.symbol);
  return { id: bsp.id.toLowerCase(), symbol: bsp.symbol, key, name: HUB_NAMES[key] || "Hub", token: bsSym, activeCount: pools.filter((p) => !p.inactive).length, tokens, pools, backstop };
}
