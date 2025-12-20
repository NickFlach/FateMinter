import { sql } from "drizzle-orm";
import { pgTable, text, varchar, integer, boolean, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Users table (for session management if needed)
export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
});

export const insertUserSchema = createInsertSchema(users).pick({
  username: true,
  password: true,
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;

// Ritual participants tracking
export const rituals = pgTable("rituals", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  evmAddress: text("evm_address").notNull(),
  n3Address: text("n3_address"),
  
  // Burn status
  n3Burned: boolean("n3_burned").default(false),
  n3TxHash: text("n3_tx_hash"),
  n3BurnMethod: text("n3_burn_method"), // "BRIDGE" (bridged to Neo X then burned) or "NATIVE" (verified via trusted verifier)
  
  // Bridge tracking for N3 (when using bridge-first flow)
  bridgeMessageId: text("bridge_message_id"), // Neo bridge message ID for tracking
  bridgeStatus: text("bridge_status"), // "PENDING", "FINALIZED", "BURNED"
  bridgedAmount: text("bridged_amount"), // Amount bridged from N3
  
  neoXBurned: boolean("neox_burned").default(false),
  neoXTxHash: text("neox_tx_hash"),
  ethBurned: boolean("eth_burned").default(false),
  ethTxHash: text("eth_tx_hash"),
  
  // Payment status
  tollPaid: boolean("toll_paid").default(false),
  tollTxHash: text("toll_tx_hash"),
  tollChain: text("toll_chain"), // "N3" or "NEOX"
  
  // Completion
  completed: boolean("completed").default(false),
  fateTxHash: text("fate_tx_hash"),
  completedAt: timestamp("completed_at"),
  
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertRitualSchema = createInsertSchema(rituals).pick({
  evmAddress: true,
  n3Address: true,
});

export type InsertRitual = z.infer<typeof insertRitualSchema>;
export type Ritual = typeof rituals.$inferSelect;

// Burn records for individual chain burns
export const burnRecords = pgTable("burn_records", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  chain: text("chain").notNull(), // "N3", "NEOX", "ETH"
  txHash: text("tx_hash").notNull().unique(),
  burnerAddress: text("burner_address").notNull(),
  amount: text("amount").default("1"),
  verified: boolean("verified").default(false),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertBurnRecordSchema = createInsertSchema(burnRecords).pick({
  chain: true,
  txHash: true,
  burnerAddress: true,
  amount: true,
});

export type InsertBurnRecord = z.infer<typeof insertBurnRecordSchema>;
export type BurnRecord = typeof burnRecords.$inferSelect;

// Global stats (singleton row for caching)
export const globalStats = pgTable("global_stats", {
  id: integer("id").primaryKey().default(1),
  totalN3Burns: integer("total_n3_burns").default(0),
  totalNeoXBurns: integer("total_neox_burns").default(0),
  totalEthBurns: integer("total_eth_burns").default(0),
  totalTollsCollected: integer("total_tolls_collected").default(0),
  totalRitualsCompleted: integer("total_rituals_completed").default(0),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export type GlobalStats = typeof globalStats.$inferSelect;
