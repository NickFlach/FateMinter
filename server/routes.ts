import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertRitualSchema, insertBurnRecordSchema } from "@shared/schema";
import { z } from "zod";
import { verifier } from "./verifier";

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  
  // Initialize global stats on startup
  await storage.initializeStats();

  // ============ Stats API ============
  
  // Get global statistics
  app.get("/api/stats", async (req, res) => {
    try {
      const stats = await storage.getGlobalStats();
      if (!stats) {
        return res.json({
          totalN3Burns: 0,
          totalNeoXBurns: 0,
          totalEthBurns: 0,
          totalTollsCollected: 0,
          totalRitualsCompleted: 0
        });
      }
      res.json({
        totalN3Burns: stats.totalN3Burns,
        totalNeoXBurns: stats.totalNeoXBurns,
        totalEthBurns: stats.totalEthBurns,
        totalTollsCollected: stats.totalTollsCollected,
        totalRitualsCompleted: stats.totalRitualsCompleted
      });
    } catch (error) {
      console.error("Error fetching stats:", error);
      res.status(500).json({ error: "Failed to fetch stats" });
    }
  });

  // ============ Ritual API ============
  
  // Get or create ritual for an address
  app.get("/api/ritual/:address", async (req, res) => {
    try {
      const { address } = req.params;
      let ritual = await storage.getRitualByEvmAddress(address);
      
      if (!ritual) {
        ritual = await storage.createRitual({ evmAddress: address });
      }
      
      res.json(ritual);
    } catch (error) {
      console.error("Error fetching ritual:", error);
      res.status(500).json({ error: "Failed to fetch ritual" });
    }
  });

  // Update ritual with N3 address
  app.patch("/api/ritual/:id/n3-address", async (req, res) => {
    try {
      const { id } = req.params;
      const { n3Address } = req.body;
      
      if (!n3Address || typeof n3Address !== 'string') {
        return res.status(400).json({ error: "Invalid N3 address" });
      }
      
      const ritual = await storage.updateRitual(id, { n3Address });
      res.json(ritual);
    } catch (error) {
      console.error("Error updating ritual:", error);
      res.status(500).json({ error: "Failed to update ritual" });
    }
  });

  // ============ Burn Verification API ============
  
  const verifyBurnSchema = z.object({
    chain: z.enum(["N3", "NEOX", "ETH"]),
    txHash: z.string().min(10),
    burnerAddress: z.string().min(10),
  });

  // Record and verify a burn
  app.post("/api/burns/verify", async (req, res) => {
    try {
      const parsed = verifyBurnSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid burn data", details: parsed.error });
      }
      
      const { chain, txHash, burnerAddress } = parsed.data;
      
      // Check if already recorded
      const existing = await storage.getBurnByTxHash(txHash);
      if (existing) {
        return res.status(409).json({ error: "Transaction already recorded", burn: existing });
      }
      
      // Record the burn
      const burn = await storage.recordBurn({
        chain,
        txHash,
        burnerAddress,
        amount: "1"
      });
      
      // Update stats
      const statsField = chain === "N3" ? "totalN3Burns" 
        : chain === "NEOX" ? "totalNeoXBurns" 
        : "totalEthBurns";
      await storage.incrementStats(statsField as any);
      
      // Update ritual state - only if not already set
      const ritual = await storage.getRitualByEvmAddress(burnerAddress);
      if (ritual) {
        // Prevent double-counting - check if this chain burn is already set
        if (chain === "N3" && ritual.n3Burned) {
          return res.status(409).json({ error: "N3 burn already recorded for this address" });
        }
        if (chain === "NEOX" && ritual.neoXBurned) {
          return res.status(409).json({ error: "Neo X burn already recorded for this address" });
        }
        if (chain === "ETH" && ritual.ethBurned) {
          return res.status(409).json({ error: "Ethereum burn already recorded for this address" });
        }
        
        const updateField = chain === "N3" ? { n3Burned: true, n3TxHash: txHash }
          : chain === "NEOX" ? { neoXBurned: true, neoXTxHash: txHash }
          : { ethBurned: true, ethTxHash: txHash };
        
        await storage.updateRitual(ritual.id, updateField);
      }
      
      res.json({ success: true, burn });
    } catch (error) {
      console.error("Error verifying burn:", error);
      res.status(500).json({ error: "Failed to verify burn" });
    }
  });

  // Get burns by address
  app.get("/api/burns/:address", async (req, res) => {
    try {
      const { address } = req.params;
      const burns = await storage.getBurnsByAddress(address);
      res.json(burns);
    } catch (error) {
      console.error("Error fetching burns:", error);
      res.status(500).json({ error: "Failed to fetch burns" });
    }
  });

  // ============ Toll Payment API ============
  
  const tollPaymentSchema = z.object({
    txHash: z.string().min(10),
    chain: z.enum(["N3", "NEOX"]),
    payerAddress: z.string().min(10),
  });

  // Record toll payment
  app.post("/api/toll/verify", async (req, res) => {
    try {
      const parsed = tollPaymentSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid toll data", details: parsed.error });
      }
      
      const { txHash, chain, payerAddress } = parsed.data;
      
      // Check if tx hash already used (in burns OR toll payments)
      const isUsed = await storage.isTxHashUsed(txHash);
      if (isUsed) {
        return res.status(409).json({ error: "Transaction already used" });
      }
      
      // Update ritual state
      const ritual = await storage.getRitualByEvmAddress(payerAddress);
      if (!ritual) {
        return res.status(404).json({ error: "Ritual not found for this address" });
      }
      
      if (ritual.tollPaid) {
        return res.status(409).json({ error: "Toll already paid" });
      }
      
      await storage.updateRitual(ritual.id, {
        tollPaid: true,
        tollTxHash: txHash,
        tollChain: chain
      });
      
      await storage.incrementStats("totalTollsCollected");
      
      res.json({ success: true });
    } catch (error) {
      console.error("Error verifying toll:", error);
      res.status(500).json({ error: "Failed to verify toll" });
    }
  });

  // ============ Ritual Completion API ============
  
  // Check if ritual is complete and record FATE mint
  app.post("/api/ritual/:id/complete", async (req, res) => {
    try {
      const { id } = req.params;
      const { fateTxHash } = req.body;
      
      // Fix: use getRitualById for ID-based lookup
      const ritual = await storage.getRitualById(id);
      if (!ritual) {
        return res.status(404).json({ error: "Ritual not found" });
      }
      
      // Prevent completing already completed ritual
      if (ritual.completed) {
        return res.status(409).json({ error: "Ritual already completed" });
      }
      
      // Verify all steps complete
      if (!ritual.n3Burned || !ritual.neoXBurned || !ritual.ethBurned || !ritual.tollPaid) {
        return res.status(400).json({ 
          error: "Ritual incomplete",
          status: {
            n3Burned: ritual.n3Burned,
            neoXBurned: ritual.neoXBurned,
            ethBurned: ritual.ethBurned,
            tollPaid: ritual.tollPaid
          }
        });
      }
      
      await storage.updateRitual(ritual.id, {
        completed: true,
        fateTxHash,
        completedAt: new Date()
      });
      
      await storage.incrementStats("totalRitualsCompleted");
      
      res.json({ success: true, message: "FATE has been forged!" });
    } catch (error) {
      console.error("Error completing ritual:", error);
      res.status(500).json({ error: "Failed to complete ritual" });
    }
  });

  // Get all completed rituals (for leaderboard/stats)
  app.get("/api/rituals/completed", async (req, res) => {
    try {
      const completed = await storage.getCompletedRituals();
      res.json(completed);
    } catch (error) {
      console.error("Error fetching completed rituals:", error);
      res.status(500).json({ error: "Failed to fetch completed rituals" });
    }
  });

  // ============ Cross-Chain Verification API ============

  // Get verifier status
  app.get("/api/verifier/status", async (req, res) => {
    res.json({
      configured: verifier.isConfigured(),
      message: verifier.isConfigured()
        ? "Verifier ready"
        : "Verifier running in read-only mode",
    });
  });

  // Get consent nonce for a participant
  app.get("/api/verifier/nonce/:address", async (req, res) => {
    try {
      const { address } = req.params;
      
      if (!verifier.isConfigured()) {
        return res.status(503).json({ error: "Verifier not configured" });
      }
      
      const nonce = await verifier.getNonce(address);
      res.json({ nonce: nonce.toString() });
    } catch (error) {
      console.error("Error fetching nonce:", error);
      res.status(500).json({ error: "Failed to fetch nonce" });
    }
  });

  // Verify N3 burn on-chain
  const verifyOnChainSchema = z.object({
    participant: z.string().min(10),
    txHash: z.string().min(10),
    consentSignature: z.string().min(10),
  });

  app.post("/api/verifier/n3-burn", async (req, res) => {
    try {
      const parsed = verifyOnChainSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid request data", details: parsed.error });
      }

      const { participant, txHash, consentSignature } = parsed.data;

      if (!verifier.isConfigured()) {
        return res.status(503).json({ error: "Verifier not configured" });
      }

      const ritual = await storage.getRitualByEvmAddress(participant);
      if (!ritual) {
        return res.status(404).json({ error: "Ritual not found. Connect your wallet first." });
      }

      if (!ritual.n3Address) {
        return res.status(400).json({ error: "N3 address not linked. Please link your NeoLine wallet first." });
      }

      const result = await verifier.submitN3BurnVerification(
        participant,
        txHash,
        consentSignature,
        ritual.n3Address
      );

      if (result.success && !ritual.n3Burned) {
        await storage.updateRitual(ritual.id, { n3Burned: true, n3TxHash: txHash });
        await storage.incrementStats("totalN3Burns");
      }

      res.json(result);
    } catch (error) {
      console.error("Error verifying N3 burn:", error);
      res.status(500).json({ error: "Failed to verify N3 burn" });
    }
  });

  // Verify ETH burn on-chain
  app.post("/api/verifier/eth-burn", async (req, res) => {
    try {
      const parsed = verifyOnChainSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid request data", details: parsed.error });
      }

      const { participant, txHash, consentSignature } = parsed.data;

      if (!verifier.isConfigured()) {
        return res.status(503).json({ error: "Verifier not configured" });
      }

      const result = await verifier.submitEthBurnVerification(
        participant,
        txHash,
        consentSignature
      );

      if (result.success) {
        const ritual = await storage.getRitualByEvmAddress(participant);
        if (ritual && !ritual.ethBurned) {
          await storage.updateRitual(ritual.id, { ethBurned: true, ethTxHash: txHash });
          await storage.incrementStats("totalEthBurns");
        }
      }

      res.json(result);
    } catch (error) {
      console.error("Error verifying ETH burn:", error);
      res.status(500).json({ error: "Failed to verify ETH burn" });
    }
  });

  // Validate burn transactions (without submitting on-chain)
  const validateBurnSchema = z.object({
    chain: z.enum(["N3", "ETH"]),
    txHash: z.string().min(10),
  });

  app.post("/api/verifier/validate-burn", async (req, res) => {
    try {
      const parsed = validateBurnSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid request data", details: parsed.error });
      }

      const { chain, txHash } = parsed.data;

      let result;
      if (chain === "N3") {
        result = await verifier.verifyN3Burn(txHash);
      } else {
        result = await verifier.verifyEthereumBurn(txHash);
      }

      res.json(result);
    } catch (error) {
      console.error("Error validating burn:", error);
      res.status(500).json({ error: "Failed to validate burn" });
    }
  });

  return httpServer;
}
