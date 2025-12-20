import { ethers } from "ethers";

const DEAD_ADDRESS = "0x000000000000000000000000000000000000dEaD";

const ERC20_TRANSFER_TOPIC = ethers.id("Transfer(address,address,uint256)");

const N3_RPC_URL = "https://mainnet1.neo.coz.io:443";
const ETH_RPC_URL = process.env.ETH_RPC_URL || "https://eth.llamarpc.com";
const NEOX_RPC_URL = "https://mainnet-1.rpc.banelabs.org";

const CONTRACT_CONFIG = {
  PITCHFORK_N3: "0x6f6b80ba2c1c24f16c971c6ae0d30b260d06dbbe",
  PITCHFORK_ETH: "0x536d98Ad83F7d0230B9384e606208802ECD728FE",
  RITUAL_NEOX: "0xE59a9C79b49139F8ad8f005d752F065EA1BE9cC0",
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
];

export class BurnVerifier {
  private ethProvider: ethers.JsonRpcProvider;
  private neoXProvider: ethers.JsonRpcProvider;
  private verifierWallet?: ethers.Wallet;
  private ritualContract?: ethers.Contract;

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
    } else {
      console.log("[Verifier] Running in read-only mode (no VERIFIER_PRIVATE_KEY)");
    }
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
          if (to.toLowerCase() === DEAD_ADDRESS.toLowerCase()) {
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

      return { valid: false, error: "No PFORK burn to dead address found in transaction" };
    } catch (error) {
      console.error("[Verifier] Error verifying ETH burn:", error);
      return { valid: false, error: String(error) };
    }
  }

  async verifyN3Burn(txHash: string): Promise<{
    valid: boolean;
    from?: string;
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
            
            if (toValue.value === null || toValue.value === "") {
              return {
                valid: true,
                from: fromValue.value || "unknown",
                amount: amountValue.value || "1",
              };
            }
          }
        }
      }

      return { valid: false, error: "No PFORK burn found in transaction" };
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

    try {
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

      if (verification.from?.toLowerCase() !== expectedN3Address.toLowerCase()) {
        return { 
          success: false, 
          error: `Burn was from ${verification.from}, not your linked N3 address ${expectedN3Address}`,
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
