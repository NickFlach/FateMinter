# Pitchfork Burning Ritual - FATE Token Minting dApp

## Overview
A cross-chain token burning ritual application where users burn PFORK (Pitchforks) tokens across three blockchains (Neo N3, Neo X, and Ethereum) to mint FATE (Amor Fati) tokens on Neo X.

## Project Architecture

### Frontend (React + Vite)
- **Landing Page** (`/`) - Hero section with call-to-action
- **Lore** (`/lore`) - Cypher-punk philosophy, tokenomics, and the paradox of fire
- **Mint Flow** (`/mint`) - Step-by-step ritual process
- **Stats Dashboard** (`/stats`) - Real-time burn statistics

### Backend (Express)
- REST API for ritual tracking and verification
- PostgreSQL database for state persistence
- Statistics aggregation

### Smart Contracts (To be deployed externally)
- `FateToken.sol` - ERC20 token with no max supply
- `FateRitual.sol` - Burn verification and FATE minting

## Token Contracts

| Chain | Token | Contract Address |
|-------|-------|------------------|
| Neo N3 | PFORK | `0x6f6b80ba2c1c24f16c971c6ae0d30b260d06dbbe` |
| Neo X | PFORK | `0x216490C8E6b33b4d8A2390dADcf9f433E30da60F` |
| Ethereum | PFORK | `0x536d98Ad83F7d0230B9384e606208802ECD728FE` |
| Neo X | FATE | `0x97921766802428581E11B6716c7EB2605e5AA771` |
| Neo X | FateRitual | `0x967AEa4663cBC6E3a822A8B8D2521b1fc5eaF7bB` |

## Supply Limits
- **Neo N3**: 9 million PFORK
- **Neo X**: 10 million PFORK  
- **Ethereum**: 9 billion PFORK

The theoretical maximum FATE supply is limited by the smallest pool (N3's 9M).

## API Endpoints

### Stats
- `GET /api/stats` - Global burn/mint statistics

### Rituals
- `GET /api/ritual/:address` - Get or create ritual for EVM address
- `PATCH /api/ritual/:id/n3-address` - Link N3 address to ritual
- `POST /api/ritual/:id/complete` - Complete ritual and record FATE mint

### Burns
- `POST /api/burns/verify` - Record a verified burn transaction
- `GET /api/burns/:address` - Get burns for an address

### Toll
- `POST /api/toll/verify` - Record toll payment

## Wallet Integrations
- **NeoLine** - For Neo N3 transactions
- **MetaMask** - For Neo X and Ethereum transactions

## Database Schema
- `rituals` - Tracks ritual progress per user
- `burn_records` - Individual burn transaction records
- `global_stats` - Aggregated statistics

## Development

### Running Locally
```bash
npm run dev
```

### Database Push
```bash
npm run db:push
```

## External Resources
- **Faucet**: https://protocol.pitchforks.social
- **Platform**: https://spacechild.love
- **Neo X Bridge SDK**: https://github.com/bane-labs/bridge-sdk-ts

## Neo Message Bridge Integration

The application supports two verification methods for N3 burns:

### 1. Trusted Verifier (Current - Active)
The backend verifier wallet is set as a trusted verifier on the FateRitual contract. This allows direct verification without a message bridge.

**How it works:**
1. Backend receives N3 burn tx hash from frontend
2. Backend queries N3 RPC to verify the burn (checks Transfer event to burn address)
3. Backend submits verification directly to FateRitual contract
4. FateRitual trusts the verifier wallet and records the burn

**Status:** Working (logs show `Is trusted verifier: true`)

### 2. Message Bridge (Optional - Not Deployed)
For additional audit trail, the `NeoMessageBridge.sol` contract can be deployed:
- Stores N3 transaction data on-chain for auditing via `N3TxRecord` struct
- Authorized relayers can submit verified messages
- Provides `getTxRecord()` for audit access

**Setup for Message Bridge:**
1. Deploy `contracts/NeoMessageBridge.sol` with threshold=1
2. Call `bridge.setRelayer(verifierAddress, true)` to authorize the backend
3. Call `ritual.setMessageBridge(bridgeAddress)` to connect them

**Admin Endpoints:**
- `GET /api/verifier/status` - Check verifier configuration (includes isReady flag)
- `GET /api/admin/bridge-deploy-script` - Get deployment script for the bridge

**Technical Notes:**
- BurnVerifier includes `waitUntilReady()` to prevent race conditions during initialization
- `getVerifierStatus()` returns: address, isTrustedVerifier, isAuthorizedRelayer, bridgeAddress, hasBridge, isReady

## Recent Changes
- December 2024: Initial implementation
  - Lore page with tokenomics and paradox of fire philosophy
  - Stats dashboard with chain-specific burn tracking
  - NeoLine wallet integration
  - Backend API with PostgreSQL
  - OpenZeppelin smart contracts for external audit
- December 2024: UX and Security Improvements
  - Trusted verifier backend for cross-chain burn attestation
  - Burn amount validation (minimum 1 PFORK required)
  - Ritual status display for returning users
  - Gas cost estimates before each step
  - Status polling to sync progress across devices
  - Refactored FateDeployer to fix stack-too-deep errors
- December 2024: Neo Message Bridge Integration
  - Added NeoMessageBridge.sol for decentralized N3 verification
  - Installed @bane-labs/bridge-sdk-ts for Neo X bridge integration
  - Updated verifier to support both trusted verifier and bridge paths
  - Added admin endpoints for bridge configuration status

## Deployment
See `DEPLOYMENT.md` for the complete deployment cheat sheet including:
- Environment variables and secrets
- Verifier wallet setup
- Security validations
- Troubleshooting guide
