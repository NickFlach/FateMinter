export const CONTRACT_CONFIG = {
  // PFORK Token Contracts - REAL ADDRESSES
  PITCHFORK_N3: "0x6f6b80ba2c1c24f16c971c6ae0d30b260d06dbbe", // Neo N3 contract (script hash format)
  PITCHFORK_NEOX: "0x216490C8E6b33b4d8A2390dADcf9f433E30da60F", // Neo X EVM Address
  PITCHFORK_ETH: "0x536d98Ad83F7d0230B9384e606208802ECD728FE", // Ethereum Address
  
  // FATE Token - DEPLOYED on Neo X
  FATE_NEOX: "0xA2f7A50CBc790fA29b5C69Da097fb3Eb9b3AdFCA",
  
  // FateRitual Contract - DEPLOYED on Neo X
  RITUAL_NEOX: "0xE59a9C79b49139F8ad8f005d752F065EA1BE9cC0",
  
  // Treasury address for N3 toll payments
  TREASURY_N3: "NZNos2WqTbu5oCgyfss9kUJgBXJqhuYAaj", // N3 Treasury Address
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
