# nabla-ui-shared

Single source of truth for code shared by the two Nabla preview UIs:

- [`nabla-hyperevm-ui`](https://github.com/0xAaronx0/nabla-hyperevm-ui) → `nabla.kitescout.tech`
- [`nabla-multichain-ui`](https://github.com/0xAaronx0/nabla-multichain-ui) → `nablatest.kitescout.tech`

Both consume this repo as a **git submodule at `src/shared`** (Docker-safe: the
submodule is checked out into the build context, unlike a sibling symlink).

## Contents

| File | Exports |
|------|---------|
| `format.js` | `fmtUsd`, `esc`, `fmtAmt`, `fmtTok`, `fmtPct`, `fmtInt`, `aprPair`, `fmtCountdown` |
| `poolMath.js` | `normSym`, `scale`, `aprPct`, `hubLetter`, `HUB_NAMES`, `HUB_ORDER` |
| `pyth.js` | `cleanFeed`, `pythChainFee`, `fetchVaa(cfg, feedIds, hermesUrl)`, `fetchHermes(feedIds, hermesUrl)` |
| `buildHub.js` | `buildHub(bsp, client, priceByAddr, rawOf)` — the per-hub loader (computes `worthPerShare`) |
| `abis.js` | `ERC20_ABI`, `ROUTER_PYTH_ABI`, `SWAP_POOL_ABI`, `BACKSTOP_ABI`, `BACKSTOP_WORTH_ABI`, `STAKING_TX_ABI` |

Everything here is **byte-identical** across both apps. Edit here, commit, then bump
the submodule pointer in each app (`git -C <app> submodule update --remote src/shared`).

`pyth.js` imports no app config — `fetchVaa`/`fetchHermes` take `hermesUrl` as a param;
each app's `live.js` re-exports a thin wrapper that binds its `config.HERMES_URL`, so
`main.js`'s `lv.fetchVaa(cfg, feeds)` / `lv.pythChainFee` public API is unchanged.

## Still local per app (genuinely repo-specific)

- HyperEVM native, no-Pyth: `ROUTER_SWAP_ABI` (the `…WithoutPriceFeedUpdate` variant),
  `ORACLE_GETPRICE_ABI`, `EMPTY_PRICE_UPDATE`, and the native `loadLiveData` loader.
- Each app's outer loader (`loadAltChainData` / `loadLiveData`): subgraph queries,
  price-resolution, client caches, and `isStable`/config-bound helpers.

## Consuming app requirement

The app CI must check out submodules (`actions/checkout@v4` with `submodules: true`),
otherwise `src/shared` is empty in the Docker build and the bundle fails.
