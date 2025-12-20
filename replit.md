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

## N3 Token Handling: Bridge-First Architecture

The application supports two approaches for N3 PFORK tokens:

### 1. Bridge-First Flow (Recommended - Primary)
Users bridge N3 PFORK to Neo X using the Neo Bridge, then burn the bridged tokens directly on Neo X.

**How it works:**
1. User connects NeoLine and MetaMask wallets
2. User initiates bridge transfer at https://bridge.neo.org (N3 → Neo X)
3. User enters the bridge message ID in the app
4. Backend polls bridge status until FINALIZED
5. User burns the bridged PFORK on Neo X via `burnBridgedN3()`
6. Contract records the N3 burn and allows ritual progression

**Benefits:**
- All burns happen on Neo X (no cross-chain verification needed)
- Uses Neo's official bridge for token transfer
- Simpler architecture with fewer trust assumptions

**Smart Contract:**
- `pforkBridgedN3` - Address of the bridged N3 PFORK token on Neo X
- `setBridgedN3Token(address)` - Admin function to configure the bridged token
- `burnBridgedN3()` - Burns bridged tokens and sets n3Burned flag

**API Endpoints:**
- `POST /api/bridge/initiate` - Record bridge initiation with message ID
- `GET /api/bridge/status/:messageId` - Poll bridge status (PENDING → FINALIZED)
- `POST /api/bridge/finalize` - Manual finalization if auto-detection fails
- `POST /api/burns/bridged-n3` - Record the bridged token burn

### 2. Trusted Verifier (Legacy - Still Supported)
Backend verifier wallet attests to N3 burns via direct RPC verification.

**How it works:**
1. Backend receives N3 burn tx hash from frontend
2. Backend queries N3 RPC to verify the burn (checks Transfer event to burn address)
3. Backend submits verification directly to FateRitual contract
4. FateRitual trusts the verifier wallet and records the burn

**Status:** Working (logs show `Is trusted verifier: true`)

### Message Bridge (Optional - Not Deployed)
For additional audit trail, the `NeoMessageBridge.sol` contract can be deployed.

**Admin Endpoints:**
- `GET /api/verifier/status` - Check verifier configuration (includes isReady flag)
- `GET /api/admin/bridge-deploy-script` - Get deployment script for the bridge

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
- December 2024: Bridge-First Architecture for N3 Tokens
  - Replaced N3 native burn with bridge-then-burn flow
  - Added burnBridgedN3() function to FateRitual.sol
  - Added pforkBridgedN3 state variable with setBridgedN3Token() admin function
  - Extended schema with bridge tracking (bridgeMessageId, bridgeStatus, bridgedAmount)
  - Added API endpoints: /api/bridge/initiate, status, finalize, /api/burns/bridged-n3
  - Updated mint flow UI with bridge instructions, status polling, and burn button
  - Maintained backwards compatibility with trusted verifier path

## Deployment
See `DEPLOYMENT.md` for the complete deployment cheat sheet including:
- Environment variables and secrets
- Verifier wallet setup
- Security validations
- Troubleshooting guide
