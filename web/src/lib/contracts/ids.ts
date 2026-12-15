// Public deployment identifiers (testnet). Secrets are never stored here.
export const IDS = {
  network: "testnet",
  registry: process.env.REGISTRY_CONTRACT_ID ?? "",
  pool: process.env.POOL_CONTRACT_ID ?? "",
  collateralAssetCode: "TBILL",
  collateralAssetIssuer: "GADR4GRQTLCA2JC2IZMAG5WMHQATJABDRBVYNGQVAKDIRYOVB3BV3H43",
  collateralSac: "CDFBAZ7WQCDSO4LPF7HLZPT2VN6WA2L5QRSX3UR763GY6KRCFDHQSTME",
  usdcSac: "CBVFCK57YTKN4DVQANKKJDUFXNMB5IBWIN3OI2TYXFHLYXNGAT5KYIXC",
  explorerBase: "https://stellar.expert/explorer/testnet",
} as const;
