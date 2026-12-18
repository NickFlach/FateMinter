import { ethers } from "ethers";
import bs58 from "bs58";
import { createHash } from "crypto";

// ETH burn address - using precompile address that MetaMask allows
const ETH_BURN_ADDRESS = "0x0000000000000000000000000000000000000001";
const N3_BURN_ADDRESS = "NSy3Gffa2X45rzEP8x5wwLBbukEUVCg4KE";

// Zero hash (20 zero bytes) represents a null/burn recipient in some RPC encodings
const ZERO_HASH_BASE64 = Buffer.alloc(20, 0).toString("base64"); // "AAAAAAAAAAAAAAAAAAAAAAAAAAA="

// Convert Neo N3 address to script hash bytes (little-endian as stored in Neo)
function n3AddressToScriptHashBytes(address: string): Buffer | null {
  try {
    const decoded = bs58.decode(address);
    // Format: [version byte (1)] [script hash (20)] [checksum (4)]
    if (decoded.length !== 25) return null;
    
    // Verify version byte is 0x35 (53 decimal) for Neo N3 mainnet
    if (decoded[0] !== 0x35) return null;
    
    // Verify checksum
    const data = decoded.slice(0, 21);
    const checksum = decoded.slice(21, 25);
    const hash1 = createHash("sha256").update(data).digest();
    const hash2 = createHash("sha256").update(hash1).digest();
    const computedChecksum = hash2.slice(0, 4);
    
    if (!checksum.every((b, i) => b === computedChecksum[i])) return null;
    
    return Buffer.from(decoded.slice(1, 21));
  } catch {
    return null;
  }
}

// Convert script hash bytes (from RPC) to N3 address
function scriptHashBytesToN3Address(scriptHashBytes: Buffer): string | null {
  try {
    if (scriptHashBytes.length !== 20) return null;
    
    // Add version byte
    const data = Buffer.concat([Buffer.from([0x35]), scriptHashBytes]);
    
    // Compute checksum
    const hash1 = createHash("sha256").update(data).digest();
    const hash2 = createHash("sha256").update(hash1).digest();
    const checksum = hash2.slice(0, 4);
    
    // Encode as Base58
    const fullData = Buffer.concat([data, checksum]);
    return bs58.encode(fullData);
  } catch {
    return null;
  }
}

// Pre-compute the burn address script hash in both endianness
const N3_BURN_SCRIPT_HASH_LE = n3AddressToScriptHashBytes(N3_BURN_ADDRESS);
const N3_BURN_SCRIPT_HASH_BE = N3_BURN_SCRIPT_HASH_LE 
  ? Buffer.from(Array.from(N3_BURN_SCRIPT_HASH_LE).reverse()) 
  : null;

// Base64 encodings for comparison with RPC notification payloads
const N3_BURN_SCRIPT_HASH_LE_BASE64 = N3_BURN_SCRIPT_HASH_LE?.toString("base64") || "";
const N3_BURN_SCRIPT_HASH_BE_BASE64 = N3_BURN_SCRIPT_HASH_BE?.toString("base64") || "";

// Check if a recipient value indicates a burn (null, empty, zero-hash, or designated burn address)
function isN3BurnRecipient(recipientValue: any): boolean {
  // Null or empty string is a standard burn
  if (recipientValue === null || recipientValue === "") return true;
  
  if (typeof recipientValue !== "string") return false;
  
  // Zero hash (20 zero bytes) represents null in some encodings
  if (recipientValue === ZERO_HASH_BASE64) return true;
  
  // Check if it matches our designated burn address (both endianness)
  if (recipientValue === N3_BURN_SCRIPT_HASH_LE_BASE64) return true;
  if (recipientValue === N3_BURN_SCRIPT_HASH_BE_BASE64) return true;
  
  return false;
}

// Check if an RPC script hash (base64) matches a given N3 address
// Tries both endianness since Neo RPC format can vary
function rpcScriptHashMatchesAddress(base64ScriptHash: string | null, n3Address: string): boolean {
  if (!base64ScriptHash) return false;
  
  try {
    const rpcBytes = Buffer.from(base64ScriptHash, "base64");
    if (rpcBytes.length !== 20) return false;
    
    const addressBytes = n3AddressToScriptHashBytes(n3Address);
    if (!addressBytes) return false;
    
    // Check direct match (same endianness)
    if (rpcBytes.equals(addressBytes)) return true;
    
    // Check reversed match (different endianness)
    const reversedRpcBytes = Buffer.from(Array.from(rpcBytes).reverse());
    if (reversedRpcBytes.equals(addressBytes)) return true;
    
    return false;
  } catch {
    return false;
  }
}

// Convert RPC base64 script hash to N3 address for display
// Returns the address if conversion is successful, otherwise the original base64
function rpcScriptHashToAddress(base64Value: string | null): string | null {
  if (!base64Value) return null;
  try {
    const bytes = Buffer.from(base64Value, "base64");
    if (bytes.length !== 20) return base64Value;
    
    // Try direct encoding
    const direct = scriptHashBytesToN3Address(bytes);
    if (direct) return direct;
    
    // Try reversed bytes
    const reversedBytes = Buffer.from(Array.from(bytes).reverse());
    const reversed = scriptHashBytesToN3Address(reversedBytes);
    if (reversed) return reversed;
    
    return base64Value;
  } catch {
    return base64Value;
  }
}

const ERC20_TRANSFER_TOPIC = ethers.id("Transfer(address,address,uint256)");

const N3_RPC_URL = "https://mainnet1.neo.coz.io:443";
const ETH_RPC_URL = process.env.ETH_RPC_URL || "https://eth.llamarpc.com";
const NEOX_RPC_URL = "https://mainnet-1.rpc.banelabs.org";

const CONTRACT_CONFIG = {
  PITCHFORK_N3: "0x6f6b80ba2c1c24f16c971c6ae0d30b260d06dbbe",
  PITCHFORK_ETH: "0x536d98Ad83F7d0230B9384e606208802ECD728FE",
  RITUAL_NEOX: "0x967AEa4663cBC6E3a822A8B8D2521b1fc5eaF7bB",
};

// Required burn amounts (1 PFORK on each chain, with respective decimals)
const REQUIRED_BURN_AMOUNTS = {
  ETH: ethers.parseUnits("1", 18),  // 1 PFORK (18 decimals on ETH)
  N3: BigInt("100000000"),          // 1 PFORK (8 decimals on N3/NEP-17)
};

export interface VerificationRequest {
  chain: "N3" | "ETH";
  txHash: string;
  participant: string;
  consentSignature: string;
}

export interface VerificationResult {
  success: boolean;
  error?: string;
  txHash?: string;
  verified?: boolean;
}

const FATE_RITUAL_VERIFY_ABI = [
  "function verifyN3Burn(address participant, bytes32 n3TxHash, bytes proof, bytes participantSig) external",
  "function verifyEthBurn(address participant, bytes32 ethTxHash, bytes participantSig) external",
  "function nonces(address) external view returns (uint256)",
  "function messageBridge() external view returns (address)",
  "function trustedVerifiers(address) external view returns (bool)",
];

const NEO_MESSAGE_BRIDGE_ABI = [
  "function verifyN3Message(bytes32 messageHash, bytes proof) external view returns (bool)",
  "function submitVerifiedMessage(bytes32 messageHash, bytes n3TxData) external",
  "function isMessageVerified(bytes32 messageHash) external view returns (bool)",
  "function authorizedRelayers(address) external view returns (bool)",
];

export class BurnVerifier {
  private ethProvider: ethers.JsonRpcProvider;
  private neoXProvider: ethers.JsonRpcProvider;
  private verifierWallet?: ethers.Wallet;
  private ritualContract?: ethers.Contract;
  private bridgeContract?: ethers.Contract;
  private bridgeAddress?: string;
  private isTrustedVerifier: boolean = false;
  private isAuthorizedRelayer: boolean = false;
  private isReady: boolean = false;
  private initPromise?: Promise<void>;

  constructor() {
    this.ethProvider = new ethers.JsonRpcProvider(ETH_RPC_URL);
    this.neoXProvider = new ethers.JsonRpcProvider(NEOX_RPC_URL);

    const verifierPrivateKey = process.env.VERIFIER_PRIVATE_KEY;
    if (verifierPrivateKey) {
      this.verifierWallet = new ethers.Wallet(verifierPrivateKey, this.neoXProvider);
      this.ritualContract = new ethers.Contract(
        CONTRACT_CONFIG.RITUAL_NEOX,
        FATE_RITUAL_VERIFY_ABI,
        this.verifierWallet
      );
      console.log("[Verifier] Initialized with wallet:", this.verifierWallet.address);
      
      // Initialize async configuration and store promise for waiting
      this.initPromise = this.initializeAsync();
    } else {
      console.log("[Verifier] Running in read-only mode (no VERIFIER_PRIVATE_KEY)");
      this.isReady = true;
    }
  }

  private async initializeAsync() {
    try {
      // Check if verifier is trusted
      if (this.ritualContract && this.verifierWallet) {
        this.isTrustedVerifier = await this.ritualContract.trustedVerifiers(this.verifierWallet.address);
        console.log("[Verifier] Is trusted verifier:", this.isTrustedVerifier);
        
        // Get the message bridge address from the ritual contract
        this.bridgeAddress = await this.ritualContract.messageBridge();
        console.log("[Verifier] Message bridge address:", this.bridgeAddress);
        
        if (this.bridgeAddress && this.bridgeAddress !== ethers.ZeroAddress) {
          this.bridgeContract = new ethers.Contract(
            this.bridgeAddress,
            NEO_MESSAGE_BRIDGE_ABI,
            this.verifierWallet
          );
          
          // Check if we're an authorized relayer on the bridge
          this.isAuthorizedRelayer = await this.bridgeContract.authorizedRelayers(this.verifierWallet.address);
          console.log("[Verifier] Is authorized relayer:", this.isAuthorizedRelayer);
        }
      }
    } catch (error) {
      console.error("[Verifier] Error during async initialization:", error);
    } finally {
      this.isReady = true;
      console.log("[Verifier] Initialization complete, ready for submissions");
    }
  }

  async waitUntilReady(): Promise<void> {
    if (this.isReady) return;
    if (this.initPromise) {
      await this.initPromise;
    }
  }

  getVerifierAddress(): string | undefined {
    return this.verifierWallet?.address;
  }

  getVerifierStatus(): {
    address?: string;
    isTrustedVerifier: boolean;
    isAuthorizedRelayer: boolean;
    bridgeAddress?: string;
    hasBridge: boolean;
    isReady: boolean;
  } {
    return {
      address: this.verifierWallet?.address,
      isTrustedVerifier: this.isTrustedVerifier,
      isAuthorizedRelayer: this.isAuthorizedRelayer,
      bridgeAddress: this.bridgeAddress,
      hasBridge: !!this.bridgeAddress && this.bridgeAddress !== ethers.ZeroAddress,
      isReady: this.isReady,
    };
  }

  async verifyEthereumBurn(txHash: string): Promise<{
    valid: boolean;
    from?: string;
    amount?: string;
    error?: string;
  }> {
    try {
      const receipt = await this.ethProvider.getTransactionReceipt(txHash);
      if (!receipt) {
        return { valid: false, error: "Transaction not found" };
      }

      if (receipt.status !== 1) {
        return { valid: false, error: "Transaction failed" };
      }

      for (const log of receipt.logs) {
        if (
          log.address.toLowerCase() === CONTRACT_CONFIG.PITCHFORK_ETH.toLowerCase() &&
          log.topics[0] === ERC20_TRANSFER_TOPIC
        ) {
          const to = ethers.getAddress("0x" + log.topics[2].slice(26));
          if (to.toLowerCase() === ETH_BURN_ADDRESS.toLowerCase()) {
            const from = ethers.getAddress("0x" + log.topics[1].slice(26));
            const amount = ethers.toBigInt(log.data);
            
            return {
              valid: true,
              from,
              amount: amount.toString(),
            };
          }
        }
      }

      return { valid: false, error: "No PFORK burn to burn address found in transaction" };
    } catch (error) {
      console.error("[Verifier] Error verifying ETH burn:", error);
      return { valid: false, error: String(error) };
    }
  }

  async verifyN3Burn(txHash: string): Promise<{
    valid: boolean;
    from?: string;
    fromRaw?: string | null;
    amount?: string;
    error?: string;
  }> {
    try {
      const response = await fetch(N3_RPC_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "getapplicationlog",
          params: [txHash],
        }),
      });

      const data = await response.json();
      
      if (data.error) {
        return { valid: false, error: data.error.message };
      }

      const log = data.result;
      if (!log || !log.executions || log.executions.length === 0) {
        return { valid: false, error: "Transaction not found or not executed" };
      }

      const execution = log.executions[0];
      if (execution.vmstate !== "HALT") {
        return { valid: false, error: "Transaction failed (FAULT)" };
      }

      for (const notification of execution.notifications || []) {
        if (
          notification.contract.toLowerCase() === CONTRACT_CONFIG.PITCHFORK_N3.toLowerCase() &&
          notification.eventname === "Transfer"
        ) {
          const state = notification.state;
          if (state && state.value && state.value.length >= 3) {
            const fromValue = state.value[0];
            const toValue = state.value[1];
            const amountValue = state.value[2];
            
            const fromBase64 = fromValue.value;
            const fromAddress = fromBase64 ? rpcScriptHashToAddress(fromBase64) : null;
            
            // Check if recipient indicates a burn (null, zero, or designated burn address)
            const recipientValue = toValue.value;
            const isBurn = isN3BurnRecipient(recipientValue);
            
            console.log("[Verifier] N3 transfer detected - from:", fromAddress || fromBase64, 
              "to:", recipientValue, "amount:", amountValue.value, "isBurn:", isBurn);
            
            if (isBurn) {
              return {
                valid: true,
                from: fromAddress || fromBase64 || "unknown",
                fromRaw: fromBase64 || null,
                amount: amountValue.value || "1",
              };
            }
          }
        }
      }

      return { valid: false, error: "No PFORK burn to valid burn address found in transaction" };
    } catch (error) {
      console.error("[Verifier] Error verifying N3 burn:", error);
      return { valid: false, error: String(error) };
    }
  }

  async submitN3BurnVerification(
    participant: string,
    n3TxHash: string,
    consentSignature: string,
    expectedN3Address: string
  ): Promise<VerificationResult> {
    if (!this.ritualContract || !this.verifierWallet) {
      return { success: false, error: "Verifier not configured" };
    }

    // Wait for initialization to complete before checking flags
    await this.waitUntilReady();

    try {
      // Verify the N3 burn transaction off-chain first
      const verification = await this.verifyN3Burn(n3TxHash);
      if (!verification.valid) {
        return { success: false, error: verification.error, verified: false };
      }

      if (!expectedN3Address) {
        return { 
          success: false, 
          error: "N3 address not linked to ritual. Please link your N3 address first.",
          verified: false 
        };
      }

      // Compare sender using script hash comparison (handles endianness)
      const senderMatches = verification.fromRaw 
        ? rpcScriptHashMatchesAddress(verification.fromRaw, expectedN3Address)
        : verification.from?.toLowerCase() === expectedN3Address.toLowerCase();
      
      if (!senderMatches) {
        console.log(`[Verifier] N3 sender mismatch: tx from ${verification.from} (raw: ${verification.fromRaw}), linked address ${expectedN3Address}`);
        return { 
          success: false, 
          error: `Burn was from ${verification.from}, not your linked N3 address ${expectedN3Address}. Make sure you linked the correct N3 wallet.`,
          verified: false 
        };
      }

      // Validate burn amount
      const burnedAmount = BigInt(verification.amount || "0");
      if (burnedAmount < REQUIRED_BURN_AMOUNTS.N3) {
        return { 
          success: false, 
          error: `Insufficient burn amount: ${burnedAmount} < ${REQUIRED_BURN_AMOUNTS.N3} (1 PFORK required)`,
          verified: false 
        };
      }

      const txHashBytes32 = ethers.zeroPadValue(ethers.toBeHex(n3TxHash), 32);
      
      // Determine verification method based on configuration
      // Option 1: Trusted verifier - direct call
      // Option 2: Message bridge relayer - submit to bridge first, then call ritual
      // Option 3: Neither - error
      
      if (this.isTrustedVerifier) {
        // Direct trusted verifier path
        console.log("[Verifier] Using trusted verifier path");
        const tx = await this.ritualContract.verifyN3Burn(
          participant,
          txHashBytes32,
          "0x",
          consentSignature
        );
        
        const receipt = await tx.wait();
        
        return {
          success: true,
          txHash: receipt.hash,
          verified: true,
        };
      } else if (this.bridgeContract && this.isAuthorizedRelayer) {
        // Message bridge path - submit proof to bridge first
        console.log("[Verifier] Using message bridge path");
        
        // Check if message is already verified on the bridge
        const isAlreadyVerified = await this.bridgeContract.isMessageVerified(txHashBytes32);
        
        if (!isAlreadyVerified) {
          // Submit the verified message to the bridge
          // Encode N3 transaction data as proof
          const n3TxData = ethers.AbiCoder.defaultAbiCoder().encode(
            ["string", "string", "string"],
            [verification.from || "", verification.amount || "0", n3TxHash]
          );
          
          console.log("[Verifier] Submitting message to bridge...");
          const bridgeTx = await this.bridgeContract.submitVerifiedMessage(txHashBytes32, n3TxData);
          await bridgeTx.wait();
          console.log("[Verifier] Message submitted to bridge");
        } else {
          console.log("[Verifier] Message already verified on bridge");
        }
        
        // Now call the ritual contract - it will verify via the bridge
        const tx = await this.ritualContract.verifyN3Burn(
          participant,
          txHashBytes32,
          "0x", // Empty proof - bridge already has the verification
          consentSignature
        );
        
        const receipt = await tx.wait();
        
        return {
          success: true,
          txHash: receipt.hash,
          verified: true,
        };
      } else {
        // Neither trusted nor bridge configured
        const status = this.getVerifierStatus();
        console.log("[Verifier] Cannot submit - not trusted and no bridge access:", status);
        
        let errorMsg = "Verification system not properly configured. ";
        if (!status.hasBridge) {
          errorMsg += "Message bridge not set on ritual contract. ";
        } else if (!this.isAuthorizedRelayer) {
          errorMsg += "Verifier is not an authorized relayer on the bridge. ";
        }
        errorMsg += `Verifier address: ${status.address}`;
        
        return { 
          success: false, 
          error: errorMsg,
          verified: false 
        };
      }
    } catch (error: any) {
      console.error("[Verifier] Error submitting N3 burn:", error);
      return { success: false, error: error.reason || error.message };
    }
  }

  async submitEthBurnVerification(
    participant: string,
    ethTxHash: string,
    consentSignature: string
  ): Promise<VerificationResult> {
    if (!this.ritualContract || !this.verifierWallet) {
      return { success: false, error: "Verifier not configured" };
    }

    try {
      const verification = await this.verifyEthereumBurn(ethTxHash);
      if (!verification.valid) {
        return { success: false, error: verification.error, verified: false };
      }

      if (verification.from?.toLowerCase() !== participant.toLowerCase()) {
        return { 
          success: false, 
          error: `Burn was from ${verification.from}, not ${participant}`,
          verified: false 
        };
      }

      // Validate burn amount
      const burnedAmount = BigInt(verification.amount || "0");
      if (burnedAmount < REQUIRED_BURN_AMOUNTS.ETH) {
        return { 
          success: false, 
          error: `Insufficient burn amount: ${ethers.formatUnits(burnedAmount, 18)} < 1 PFORK required`,
          verified: false 
        };
      }

      const txHashBytes32 = ethers.zeroPadValue(ethers.toBeHex(ethTxHash), 32);
      
      const tx = await this.ritualContract.verifyEthBurn(
        participant,
        txHashBytes32,
        consentSignature
      );
      
      const receipt = await tx.wait();
      
      return {
        success: true,
        txHash: receipt.hash,
        verified: true,
      };
    } catch (error: any) {
      console.error("[Verifier] Error submitting ETH burn:", error);
      return { success: false, error: error.reason || error.message };
    }
  }

  async getNonce(participant: string): Promise<bigint> {
    if (!this.ritualContract) {
      throw new Error("Verifier not configured");
    }
    return await this.ritualContract.nonces(participant);
  }

  getConsentMessage(
    participant: string,
    action: "N3_BURN" | "ETH_BURN" | "N3_TOLL",
    txHash: string,
    nonce: bigint
  ): string {
    const message = ethers.solidityPackedKeccak256(
      ["string", "address", "address", "string", "bytes32", "uint256"],
      [
        "FateRitualConsent:",
        CONTRACT_CONFIG.RITUAL_NEOX,
        participant,
        action,
        ethers.zeroPadValue(ethers.toBeHex(txHash), 32),
        nonce,
      ]
    );
    return message;
  }

  isConfigured(): boolean {
    return !!this.verifierWallet;
  }
}

export const verifier = new BurnVerifier();
