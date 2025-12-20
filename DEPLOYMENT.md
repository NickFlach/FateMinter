# FATE Ritual - Deployment Cheat Sheet

## Pre-Deployment Checklist

### Smart Contracts (Already Deployed)
| Contract | Address | Chain |
|----------|---------|-------|
| FateToken | `0x97921766802428581E11B6716c7EB2605e5AA771` | Neo X |
| FateRitual | `0x967AEa4663cBC6E3a822A8B8D2521b1fc5eaF7bB` | Neo X |
| PFORK (N3) | `0x6f6b80ba2c1c24f16c971c6ae0d30b260d06dbbe` | Neo N3 |
| PFORK (Neo X) | `0x216490C8E6b33b4d8A2390dADcf9f433E30da60F` | Neo X |
| PFORK (ETH) | `0x536d98Ad83F7d0230B9384e606208802ECD728FE` | Ethereum |

### Burn Addresses
| Chain | Burn Address |
|-------|--------------|
| Neo N3 | `NSy3Gffa2X45rzEP8x5wwLBbukEUVCg4KE` |
| Neo X | `0x000000000000000000000000000000000000dEaD` |
| Ethereum | `0x0000000000000000000000000000000000000001` |

### Required Environment Variables

| Variable | Description | Required |
|----------|-------------|----------|
| `DATABASE_URL` | PostgreSQL connection string | Yes (auto-provided by Replit) |
| `VERIFIER_PRIVATE_KEY` | Private key for trusted verifier wallet | Yes (for production) |
| `ETH_RPC_URL` | Ethereum RPC endpoint | Optional (defaults to public RPC) |

### Verifier Wallet Setup

1. Create a new EVM wallet dedicated to the verifier role
2. Fund it with GAS on Neo X (for submitting verification transactions)
3. Set `VERIFIER_PRIVATE_KEY` as a secret in Replit
4. Call `FateRitual.addVerifier(verifierAddress)` on-chain as owner

```solidity
// On FateRitual contract (as owner)
addVerifier(0xYOUR_VERIFIER_ADDRESS);
```

## Security Validations

### Burn Amount Validation
The verifier validates burn amounts before submitting proofs:
- **Ethereum**: Minimum 1 PFORK (1e18 wei)
- **Neo N3**: Minimum 1 PFORK (1e8 units - 8 decimals)
- **Neo X**: Validated on-chain by FateRitual contract

### Ownership Validation
- N3 burns: Must match the linked N3 address in ritual
- ETH burns: Must match the participant's EVM address
- Neo X burns: Direct on-chain transfer, sender verified automatically

### Replay Protection
- Each burn tx hash can only be used once (tracked in FateRitual)
- Consent signatures include nonces to prevent replay
- Ritual state persisted in both blockchain and database

## Ritual Flow

```
1. N3 Burn (NeoLine)
   User burns 1 PFORK on Neo N3 to null address
   Submits tx hash, verifier validates and records

2. Neo X Burn (MetaMask)
   User burns 1 PFORK directly to dead address (0x...dEaD)
   On-chain validation, no verifier needed

3. ETH Burn (MetaMask)
   User burns 1 PFORK on Ethereum to precompile address (0x...0001)
   Submits tx hash, verifier validates and records

4. Toll Payment (MetaMask)
   User pays 1 GAS to treasury on Neo X
   On-chain validation

5. Mint FATE (MetaMask)
   User mints FATE tokens
   Amount = smallest burn across all chains
```

## Database Schema

```sql
-- rituals: Track user progress
CREATE TABLE rituals (
  id SERIAL PRIMARY KEY,
  evm_address VARCHAR NOT NULL UNIQUE,
  n3_address VARCHAR,
  n3_burned BOOLEAN DEFAULT FALSE,
  neo_x_burned BOOLEAN DEFAULT FALSE,
  eth_burned BOOLEAN DEFAULT FALSE,
  toll_paid BOOLEAN DEFAULT FALSE,
  fate_received BOOLEAN DEFAULT FALSE,
  n3_tx_hash VARCHAR,
  neo_x_tx_hash VARCHAR,
  eth_tx_hash VARCHAR,
  fate_tx_hash VARCHAR,
  fate_amount VARCHAR
);

-- burn_records: Individual burn transactions
CREATE TABLE burn_records (
  id SERIAL PRIMARY KEY,
  ritual_id INTEGER REFERENCES rituals(id),
  chain VARCHAR NOT NULL,
  tx_hash VARCHAR NOT NULL,
  amount VARCHAR NOT NULL,
  verified BOOLEAN DEFAULT FALSE
);

-- global_stats: Aggregated statistics
CREATE TABLE global_stats (
  id SERIAL PRIMARY KEY,
  total_n3_burned VARCHAR DEFAULT '0',
  total_neo_x_burned VARCHAR DEFAULT '0',
  total_eth_burned VARCHAR DEFAULT '0',
  total_fate_minted VARCHAR DEFAULT '0',
  total_rituals_completed INTEGER DEFAULT 0
);
```

## Deployment Steps

### 1. Database Setup
```bash
npm run db:push
```

### 2. Configure Secrets
In Replit Secrets tab:
- Add `VERIFIER_PRIVATE_KEY` with verifier wallet private key

### 3. Configure Verifier On-Chain
Using owner wallet, call on FateRitual:
```solidity
addVerifier(VERIFIER_ADDRESS);
```

### 4. Deploy Application
Click "Publish" in Replit to deploy to production

### 5. Verify Configuration
- Check verifier mode in logs (should NOT say "read-only mode")
- Test a small burn on testnet first if available

## Troubleshooting

### "Verifier not configured"
- Ensure `VERIFIER_PRIVATE_KEY` is set in secrets
- Restart the application after adding the secret

### "Insufficient burn amount"
- User must burn at least 1 PFORK (not dust amounts)
- ETH: 1e18 wei, N3: 1e8 units

### "Burn was from wrong address"
- N3: User must link their N3 address to the ritual first
- ETH: Must burn from the same wallet connected to the dApp

### "Token prediction failed" (deployment)
- Salt collision - use a different salt value
- Ensure deployer contract has correct bytecode

## Gas Estimates

| Action | Chain | Estimated Cost |
|--------|-------|----------------|
| N3 Burn | Neo N3 | ~0.001-0.01 GAS |
| Neo X Burn | Neo X | ~0.001-0.01 GAS |
| ETH Burn | Ethereum | ~$2-10 USD (varies) |
| Toll Payment | Neo X | 1 GAS + minor tx fee |
| Mint FATE | Neo X | ~0.01-0.05 GAS |

## Contract Files for Audit

All contracts use OpenZeppelin v5.x:
- `contracts/FateToken.sol` - ERC20 with ritual-only minting
- `contracts/FateRitual.sol` - Burn verification and minting logic
- `contracts/FateDeployer.sol` - CREATE2 deployment helper

Key security features:
- Reentrancy guards on all state-changing functions
- Access control with owner and verifier roles
- Immutable configuration after deployment
- Replay protection via tx hash tracking
