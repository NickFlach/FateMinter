export const CONTRACT_CONFIG = {
  // PFORK Token Contracts - REAL ADDRESSES
  PITCHFORK_N3: "0x6f6b80ba2c1c24f16c971c6ae0d30b260d06dbbe", // Neo N3 contract (script hash format)
  PITCHFORK_NEOX: "0x216490C8E6b33b4d8A2390dADcf9f433E30da60F", // Neo X EVM Address
  PITCHFORK_ETH: "0x536d98Ad83F7d0230B9384e606208802ECD728FE", // Ethereum Address
  
  // Bridged N3 PFORK on Neo X (via Neo Bridge)
  // TODO: Update this address once the bridge wrapped token is identified
  PITCHFORK_BRIDGED_N3: "", // Wrapped N3 PFORK on Neo X - will be set after bridge is used
  
  // FATE Token - DEPLOYED on Neo X
  FATE_NEOX: "0x97921766802428581E11B6716c7EB2605e5AA771",
  
  // FateRitual Contract - DEPLOYED on Neo X
  RITUAL_NEOX: "0x967AEa4663cBC6E3a822A8B8D2521b1fc5eaF7bB",
  
  // Treasury address for N3 toll payments
  TREASURY_N3: "NZNos2WqTbu5oCgyfss9kUJgBXJqhuYAaj", // N3 Treasury Address
  
  // Neo X Bridge
  NEO_BRIDGE_URL: "https://bridge.neo.org",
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
