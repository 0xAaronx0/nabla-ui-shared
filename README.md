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
| `abis.js` | `ERC20_ABI`, `ROUTER_PYTH_ABI` |

Everything here is **byte-identical** across both apps. Edit here, commit, then bump
the submodule pointer in each app (`git -C <app> submodule update --remote src/shared`).

## Not yet shared (pending reconciliation, v2)

These diverged between the apps and need to be normalised to a common shape before
they can move here — doing so is the high-value dedup (the worthPerShare bug lived in
this layer):

- `SWAP_POOL_ABI` (named vs unnamed `quoteWithdraw` outputs)
- backstop ABIs (`BACKSTOP_ABI` vs split `BACKSTOP_VIEW_ABI` + `BACKSTOP_TX_ABI`)
- `fetchVaa` / `fetchHermes` (param name + body differ) and the `buildHub` loader

## Consuming app requirement

The app CI must check out submodules (`actions/checkout@v4` with `submodules: true`),
otherwise `src/shared` is empty in the Docker build and the bundle fails.
