// Shared contract ABIs for the Nabla preview UIs (git submodule src/shared).
// Reconciled to a single definition consumed by both apps. The native-vs-alt VAA
// difference (HyperEVM passes an empty []/value 0n; alt chains pass a Pyth VAA +
// value) is a CALL-SITE concern in each app's wallet.js, not in the ABI — so the
// combined BACKSTOP_ABI is safe for both. Output NAMES on the view fns are
// informational (viem decodes positionally; every consumer destructures by
// position). Genuinely native-HyperEVM-only ABIs (ROUTER_SWAP_ABI without the
// VAA arg, ORACLE_GETPRICE_ABI) stay local in hyperevm wallet.js.
// Edit HERE only; bump the submodule in each app.

export const ERC20_ABI = [
  { type: "function", name: "balanceOf", stateMutability: "view", inputs: [{ type: "address" }], outputs: [{ type: "uint256" }] },
  { type: "function", name: "allowance", stateMutability: "view", inputs: [{ type: "address" }, { type: "address" }], outputs: [{ type: "uint256" }] },
  { type: "function", name: "approve", stateMutability: "nonpayable", inputs: [{ type: "address" }, { type: "uint256" }], outputs: [{ type: "bool" }] },
];

export const ROUTER_PYTH_ABI = [
  { type: "function", name: "swapExactTokensForTokens", stateMutability: "payable",
    inputs: [{ type: "uint256" }, { type: "uint256" }, { type: "address[]" }, { type: "address" }, { type: "uint256" }, { type: "bytes[]" }],
    outputs: [{ type: "uint256[]" }] },
];

export const SWAP_POOL_ABI = [
  { type: "function", name: "deposit", stateMutability: "nonpayable",
    inputs: [{ type: "uint256" }, { type: "uint256" }, { type: "uint256" }], outputs: [{ type: "uint256" }] },
  { type: "function", name: "withdraw", stateMutability: "nonpayable",
    inputs: [{ type: "uint256" }, { type: "uint256" }, { type: "uint256" }], outputs: [{ type: "uint256" }] },
  { type: "function", name: "quoteDeposit", stateMutability: "view",
    inputs: [{ type: "uint256" }], outputs: [{ name: "sharesToMint_", type: "uint256" }, { name: "slippageReward_", type: "uint256" }] },
  { type: "function", name: "quoteWithdraw", stateMutability: "view",
    inputs: [{ type: "uint256" }], outputs: [{ name: "payoutAmount_", type: "uint256" }, { name: "slippagePenalty_", type: "uint256" }] },
];

// Combined backstop ABI: getWithdrawal (view) + all tx fns. tx fns are payable and
// take a bytes[] price-update arg in both apps.
export const BACKSTOP_ABI = [
  { type: "function", name: "deposit", stateMutability: "payable",
    inputs: [{ type: "uint256" }, { type: "uint256" }, { type: "uint256" }, { type: "bytes[]" }], outputs: [{ type: "uint256" }] },
  { type: "function", name: "initiateWithdraw", stateMutability: "nonpayable",
    inputs: [{ type: "uint256" }], outputs: [{ type: "bool" }] },
  { type: "function", name: "finalizeWithdrawBackstopLiquidity", stateMutability: "payable",
    inputs: [{ type: "uint256" }, { type: "uint256" }, { type: "bytes[]" }], outputs: [{ type: "uint256" }] },
  { type: "function", name: "finalizeWithdrawExcessSwapLiquidity", stateMutability: "payable",
    inputs: [{ type: "address" }, { type: "uint256" }, { type: "uint256" }, { type: "bytes[]" }], outputs: [{ type: "uint256" }] },
  { type: "function", name: "redeemSwapPoolShares", stateMutability: "payable",
    inputs: [{ type: "address" }, { type: "uint256" }, { type: "uint256" }, { type: "uint256" }, { type: "bytes[]" }], outputs: [{ type: "uint256" }] },
  // burn shares of _swapPool, receive the token of an over-covered _targetSwapPool
  { type: "function", name: "redeemCrossSwapPoolShares", stateMutability: "payable",
    inputs: [{ type: "address" }, { type: "address" }, { type: "uint256" }, { type: "uint256" }, { type: "uint256" }, { type: "bytes[]" }], outputs: [{ type: "uint256" }] },
  { type: "function", name: "cancelWithdraw", stateMutability: "nonpayable", inputs: [], outputs: [{ type: "bool" }] },
  { type: "function", name: "getWithdrawal", stateMutability: "view", inputs: [{ type: "address" }],
    outputs: [{ name: "startClaimPeriod_", type: "uint128" }, { name: "endClaimPeriod_", type: "uint128" }, { name: "sharesToBurn_", type: "uint256" }] },
];

// backstop getTotalPoolWorth (view) — drives TVL + the worthPerShare claim floor.
export const BACKSTOP_WORTH_ABI = [{
  type: "function", name: "getTotalPoolWorth",
  inputs: [{ name: "_allTokenPrices", type: "uint256[]" }],
  outputs: [{ name: "value_", type: "int256" }, { name: "totalExcessLiquidity_", type: "int256" }],
  stateMutability: "view",
}];

// $NABLA staking (Base).
export const STAKING_TX_ABI = [
  { type: "function", name: "stake", stateMutability: "nonpayable", inputs: [{ type: "uint256" }], outputs: [] },
  { type: "function", name: "initiateUnstake", stateMutability: "nonpayable", inputs: [{ type: "uint256" }], outputs: [] },
  { type: "function", name: "unstake", stateMutability: "nonpayable", inputs: [], outputs: [] },
  { type: "function", name: "claimRewards", stateMutability: "nonpayable", inputs: [], outputs: [] },
];
