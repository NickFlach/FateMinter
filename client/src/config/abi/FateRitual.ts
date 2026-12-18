export const FATE_RITUAL_ABI = [
  {
    "inputs": [
      { "internalType": "address", "name": "_fateToken", "type": "address" },
      { "internalType": "address", "name": "_treasury", "type": "address" },
      { "internalType": "address", "name": "_pforkNeoX", "type": "address" },
      { "internalType": "uint256", "name": "_pforkBurnAmount", "type": "uint256" }
    ],
    "stateMutability": "nonpayable",
    "type": "constructor"
  },
  { "inputs": [], "name": "AlreadyBurned", "type": "error" },
  { "inputs": [], "name": "AlreadyCompleted", "type": "error" },
  { "inputs": [], "name": "AlreadyPaid", "type": "error" },
  { "inputs": [], "name": "ECDSAInvalidSignature", "type": "error" },
  { "inputs": [{ "internalType": "uint256", "name": "length", "type": "uint256" }], "name": "ECDSAInvalidSignatureLength", "type": "error" },
  { "inputs": [{ "internalType": "bytes32", "name": "s", "type": "bytes32" }], "name": "ECDSAInvalidSignatureS", "type": "error" },
  { "inputs": [], "name": "InvalidProof", "type": "error" },
  { "inputs": [], "name": "InvalidSignature", "type": "error" },
  { "inputs": [], "name": "NotTrustedVerifier", "type": "error" },
  { "inputs": [{ "internalType": "address", "name": "owner", "type": "address" }], "name": "OwnableInvalidOwner", "type": "error" },
  { "inputs": [{ "internalType": "address", "name": "account", "type": "address" }], "name": "OwnableUnauthorizedAccount", "type": "error" },
  { "inputs": [], "name": "PausedError", "type": "error" },
  { "inputs": [], "name": "ProofUsed", "type": "error" },
  { "inputs": [], "name": "ReentrancyGuardReentrantCall", "type": "error" },
  { "inputs": [], "name": "TransferFailed", "type": "error" },
  { "inputs": [], "name": "WrongTollAmount", "type": "error" },
  { "inputs": [], "name": "ZeroAddress", "type": "error" },
  { "inputs": [], "name": "ZeroTxHash", "type": "error" },
  {
    "anonymous": false,
    "inputs": [
      { "indexed": true, "internalType": "address", "name": "participant", "type": "address" },
      { "indexed": false, "internalType": "bytes32", "name": "ethTxHash", "type": "bytes32" },
      { "indexed": false, "internalType": "bytes32", "name": "proofId", "type": "bytes32" }
    ],
    "name": "EthBurnVerified",
    "type": "event"
  },
  {
    "anonymous": false,
    "inputs": [{ "indexed": true, "internalType": "address", "name": "bridge", "type": "address" }],
    "name": "MessageBridgeUpdated",
    "type": "event"
  },
  {
    "anonymous": false,
    "inputs": [
      { "indexed": true, "internalType": "address", "name": "participant", "type": "address" },
      { "indexed": false, "internalType": "bytes32", "name": "n3TxHash", "type": "bytes32" },
      { "indexed": false, "internalType": "bytes32", "name": "proofId", "type": "bytes32" }
    ],
    "name": "N3BurnVerified",
    "type": "event"
  },
  {
    "anonymous": false,
    "inputs": [
      { "indexed": true, "internalType": "address", "name": "participant", "type": "address" },
      { "indexed": false, "internalType": "uint256", "name": "amount", "type": "uint256" }
    ],
    "name": "N3BurnExecuted",
    "type": "event"
  },
  {
    "anonymous": false,
    "inputs": [
      { "indexed": true, "internalType": "address", "name": "participant", "type": "address" },
      { "indexed": false, "internalType": "uint256", "name": "amount", "type": "uint256" }
    ],
    "name": "NeoXBurnExecuted",
    "type": "event"
  },
  {
    "anonymous": false,
    "inputs": [
      { "indexed": true, "internalType": "address", "name": "oldToken", "type": "address" },
      { "indexed": true, "internalType": "address", "name": "newToken", "type": "address" }
    ],
    "name": "BridgedN3TokenUpdated",
    "type": "event"
  },
  { "inputs": [], "name": "BridgedTokenNotConfigured", "type": "error" },
  {
    "anonymous": false,
    "inputs": [
      { "indexed": true, "internalType": "address", "name": "previousOwner", "type": "address" },
      { "indexed": true, "internalType": "address", "name": "newOwner", "type": "address" }
    ],
    "name": "OwnershipTransferred",
    "type": "event"
  },
  {
    "anonymous": false,
    "inputs": [{ "indexed": false, "internalType": "bool", "name": "paused", "type": "bool" }],
    "name": "Paused",
    "type": "event"
  },
  {
    "anonymous": false,
    "inputs": [
      { "indexed": true, "internalType": "address", "name": "participant", "type": "address" },
      { "indexed": false, "internalType": "uint256", "name": "ritualNumber", "type": "uint256" }
    ],
    "name": "RitualCompleted",
    "type": "event"
  },
  {
    "anonymous": false,
    "inputs": [
      { "indexed": true, "internalType": "address", "name": "participant", "type": "address" },
      { "indexed": false, "internalType": "bytes32", "name": "n3TxHash", "type": "bytes32" },
      { "indexed": false, "internalType": "bytes32", "name": "proofId", "type": "bytes32" }
    ],
    "name": "TollPaidN3Verified",
    "type": "event"
  },
  {
    "anonymous": false,
    "inputs": [
      { "indexed": true, "internalType": "address", "name": "participant", "type": "address" },
      { "indexed": false, "internalType": "uint256", "name": "amount", "type": "uint256" }
    ],
    "name": "TollPaidNeoX",
    "type": "event"
  },
  {
    "anonymous": false,
    "inputs": [
      { "indexed": true, "internalType": "address", "name": "oldTreasury", "type": "address" },
      { "indexed": true, "internalType": "address", "name": "newTreasury", "type": "address" }
    ],
    "name": "TreasuryUpdated",
    "type": "event"
  },
  {
    "anonymous": false,
    "inputs": [
      { "indexed": true, "internalType": "address", "name": "verifier", "type": "address" },
      { "indexed": false, "internalType": "bool", "name": "trusted", "type": "bool" }
    ],
    "name": "VerifierUpdated",
    "type": "event"
  },
  {
    "inputs": [],
    "name": "BURN_ADDRESS",
    "outputs": [{ "internalType": "address", "name": "", "type": "address" }],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "PFORK_BURN_AMOUNT",
    "outputs": [{ "internalType": "uint256", "name": "", "type": "uint256" }],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "TOLL_AMOUNT",
    "outputs": [{ "internalType": "uint256", "name": "", "type": "uint256" }],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "burnNeoX",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "burnBridgedN3",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "pforkBridgedN3",
    "outputs": [{ "internalType": "contract IERC20", "name": "", "type": "address" }],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [{ "internalType": "address", "name": "_bridgedN3Token", "type": "address" }],
    "name": "setBridgedN3Token",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "fateToken",
    "outputs": [{ "internalType": "contract IFateToken", "name": "", "type": "address" }],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [{ "internalType": "address", "name": "participant", "type": "address" }],
    "name": "getRitualState",
    "outputs": [
      {
        "components": [
          { "internalType": "bool", "name": "n3Burned", "type": "bool" },
          { "internalType": "bool", "name": "neoXBurned", "type": "bool" },
          { "internalType": "bool", "name": "ethBurned", "type": "bool" },
          { "internalType": "bool", "name": "tollPaid", "type": "bool" },
          { "internalType": "bool", "name": "completed", "type": "bool" },
          { "internalType": "bytes32", "name": "n3TxHash", "type": "bytes32" },
          { "internalType": "bytes32", "name": "ethTxHash", "type": "bytes32" },
          { "internalType": "bytes32", "name": "n3TollTxHash", "type": "bytes32" }
        ],
        "internalType": "struct FateRitual.RitualState",
        "name": "",
        "type": "tuple"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "getStats",
    "outputs": [
      { "internalType": "uint256", "name": "n3Burns", "type": "uint256" },
      { "internalType": "uint256", "name": "neoXBurns", "type": "uint256" },
      { "internalType": "uint256", "name": "ethBurns", "type": "uint256" },
      { "internalType": "uint256", "name": "tollPayments", "type": "uint256" },
      { "internalType": "uint256", "name": "tollAmountCollected", "type": "uint256" },
      { "internalType": "uint256", "name": "completed", "type": "uint256" }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [{ "internalType": "address", "name": "participant", "type": "address" }],
    "name": "isRitualComplete",
    "outputs": [{ "internalType": "bool", "name": "", "type": "bool" }],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "messageBridge",
    "outputs": [{ "internalType": "contract IMessageBridge", "name": "", "type": "address" }],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [{ "internalType": "address", "name": "", "type": "address" }],
    "name": "nonces",
    "outputs": [{ "internalType": "uint256", "name": "", "type": "uint256" }],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "owner",
    "outputs": [{ "internalType": "address", "name": "", "type": "address" }],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "paused",
    "outputs": [{ "internalType": "bool", "name": "", "type": "bool" }],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "payToll",
    "outputs": [],
    "stateMutability": "payable",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "pforkNeoX",
    "outputs": [{ "internalType": "contract IERC20", "name": "", "type": "address" }],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "renounceOwnership",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [{ "internalType": "address", "name": "_bridge", "type": "address" }],
    "name": "setMessageBridge",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [{ "internalType": "bool", "name": "_paused", "type": "bool" }],
    "name": "setPaused",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [{ "internalType": "address", "name": "_treasury", "type": "address" }],
    "name": "setTreasury",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [{ "internalType": "address", "name": "_verifier", "type": "address" }, { "internalType": "bool", "name": "_trusted", "type": "bool" }],
    "name": "setVerifier",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [{ "internalType": "address", "name": "newOwner", "type": "address" }],
    "name": "transferOwnership",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "treasury",
    "outputs": [{ "internalType": "address", "name": "", "type": "address" }],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [{ "internalType": "address", "name": "", "type": "address" }],
    "name": "trustedVerifiers",
    "outputs": [{ "internalType": "bool", "name": "", "type": "bool" }],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [{ "internalType": "bytes32", "name": "", "type": "bytes32" }],
    "name": "usedProofIds",
    "outputs": [{ "internalType": "bool", "name": "", "type": "bool" }],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [
      { "internalType": "address", "name": "participant", "type": "address" },
      { "internalType": "bytes32", "name": "ethTxHash", "type": "bytes32" },
      { "internalType": "bytes", "name": "proof", "type": "bytes" },
      { "internalType": "bytes", "name": "consentSignature", "type": "bytes" }
    ],
    "name": "verifyEthBurn",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [
      { "internalType": "address", "name": "participant", "type": "address" },
      { "internalType": "bytes32", "name": "n3TxHash", "type": "bytes32" },
      { "internalType": "bytes", "name": "proof", "type": "bytes" },
      { "internalType": "bytes", "name": "consentSignature", "type": "bytes" }
    ],
    "name": "verifyN3Burn",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  }
] as const;
