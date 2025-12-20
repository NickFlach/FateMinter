export const CONTRACT_CONFIG = {
  // PFORK Token Contracts - REAL ADDRESSES
  PITCHFORK_N3: "0x6f6b80ba2c1c24f16c971c6ae0d30b260d06dbbe", // Neo N3 contract (script hash format)
  PITCHFORK_NEOX: "0x216490C8E6b33b4d8A2390dADcf9f433E30da60F", // Neo X EVM Address
  PITCHFORK_ETH: "0x536d98Ad83F7d0230B9384e606208802ECD728FE", // Ethereum Address
  
  // FATE Token - To be deployed
  FATE_NEOX: "", // Set after deployment
  
  // FateRitual Contract - To be deployed  
  RITUAL_NEOX: "", // Set after deployment
  
  // Treasury for 1 NEO payment - To be set on deployment
  TREASURY_NEOX: "", // Set after deployment
  TREASURY_N3: "", // Set after deployment
  
  // Neo X Message Bridge
  MESSAGE_BRIDGE_NEOX: "", // Set when bridge is configured
};

// Supply Information
export const TOKEN_SUPPLY = {
  N3: 9_000_000,
  NEOX: 10_000_000,
  ETH: 9_000_000_000,
};

// Chain IDs
export const CHAIN_IDS = {
  NEO_X_MAINNET: 47763,
  ETHEREUM_MAINNET: 1,
};

export const EXPLORER_URLS = {
  N3: "https://dora.coz.io/transaction/neo3/mainnet/",
  N3_CONTRACT: "https://dora.coz.io/contract/neo3/mainnet/",
  NEOX: "https://xexplorer.neo.org/tx/",
  NEOX_ADDRESS: "https://xexplorer.neo.org/address/",
  ETH: "https://etherscan.io/tx/",
  ETH_ADDRESS: "https://etherscan.io/address/",
};

// Faucet URL
export const FAUCET_URL = "https://protocol.pitchforks.social";
