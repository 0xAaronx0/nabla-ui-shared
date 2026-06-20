// Shared contract ABIs for the Nabla preview UIs (git submodule src/shared).
// Only ABIs that are byte-identical across both apps live here. SWAP_POOL_ABI and
// the backstop ABIs still differ between the apps (named vs unnamed quoteWithdraw
// outputs; combined vs split view/tx) and are pending reconciliation — keep those
// in each app's wallet.js for now. Edit HERE only; bump the submodule in each app.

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
