import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertRitualSchema, insertBurnRecordSchema } from "@shared/schema";
import { z } from "zod";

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

  return httpServer;
}
