import { 
  type User, type InsertUser,
  type Ritual, type InsertRitual,
  type BurnRecord, type InsertBurnRecord,
  type GlobalStats,
  users, rituals, burnRecords, globalStats
} from "@shared/schema";
import { db } from "./db";
import { eq, and } from "drizzle-orm";

export interface IStorage {
  // Users
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  
  // Rituals
  getRitualById(id: string): Promise<Ritual | undefined>;
  getRitualByEvmAddress(evmAddress: string): Promise<Ritual | undefined>;
  createRitual(ritual: InsertRitual): Promise<Ritual>;
  updateRitual(id: string, updates: Partial<Ritual>): Promise<Ritual | undefined>;
  getAllRituals(): Promise<Ritual[]>;
  getCompletedRituals(): Promise<Ritual[]>;
  
  // Check if tx hash is used
  isTxHashUsed(txHash: string): Promise<boolean>;
  
  // Burns
  recordBurn(burn: InsertBurnRecord): Promise<BurnRecord>;
  getBurnByTxHash(txHash: string): Promise<BurnRecord | undefined>;
  getBurnsByChain(chain: string): Promise<BurnRecord[]>;
  getBurnsByAddress(address: string): Promise<BurnRecord[]>;
  
  // Stats
  getGlobalStats(): Promise<GlobalStats | undefined>;
  incrementStats(field: keyof Pick<GlobalStats, 'totalN3Burns' | 'totalNeoXBurns' | 'totalEthBurns' | 'totalTollsCollected' | 'totalRitualsCompleted'>): Promise<void>;
  initializeStats(): Promise<GlobalStats>;
}

export class DatabaseStorage implements IStorage {
  // Users
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.username, username));
    return user;
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const [user] = await db.insert(users).values(insertUser).returning();
    return user;
  }

  // Rituals
  async getRitualById(id: string): Promise<Ritual | undefined> {
    const [ritual] = await db.select().from(rituals).where(eq(rituals.id, id));
    return ritual;
  }

  async getRitualByEvmAddress(evmAddress: string): Promise<Ritual | undefined> {
    const [ritual] = await db.select().from(rituals).where(eq(rituals.evmAddress, evmAddress.toLowerCase()));
    return ritual;
  }
  
  async isTxHashUsed(txHash: string): Promise<boolean> {
    // Check in burn records
    const [burn] = await db.select().from(burnRecords).where(eq(burnRecords.txHash, txHash));
    if (burn) return true;
    
    // Also check in rituals for toll tx hashes
    const allRituals = await db.select().from(rituals);
    return allRituals.some((r: Ritual) => r.tollTxHash === txHash);
  }

  async createRitual(ritual: InsertRitual): Promise<Ritual> {
    const [created] = await db.insert(rituals).values({
      ...ritual,
      evmAddress: ritual.evmAddress.toLowerCase()
    }).returning();
    return created;
  }

  async updateRitual(id: string, updates: Partial<Ritual>): Promise<Ritual | undefined> {
    const [updated] = await db.update(rituals)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(rituals.id, id))
      .returning();
    return updated;
  }

  async getAllRituals(): Promise<Ritual[]> {
    return db.select().from(rituals);
  }

  async getCompletedRituals(): Promise<Ritual[]> {
    return db.select().from(rituals).where(eq(rituals.completed, true));
  }

  // Burns
  async recordBurn(burn: InsertBurnRecord): Promise<BurnRecord> {
    const [created] = await db.insert(burnRecords).values({
      ...burn,
      burnerAddress: burn.burnerAddress.toLowerCase()
    }).returning();
    return created;
  }

  async getBurnByTxHash(txHash: string): Promise<BurnRecord | undefined> {
    const [burn] = await db.select().from(burnRecords).where(eq(burnRecords.txHash, txHash));
    return burn;
  }

  async getBurnsByChain(chain: string): Promise<BurnRecord[]> {
    return db.select().from(burnRecords).where(eq(burnRecords.chain, chain));
  }

  async getBurnsByAddress(address: string): Promise<BurnRecord[]> {
    return db.select().from(burnRecords).where(eq(burnRecords.burnerAddress, address.toLowerCase()));
  }

  // Stats
  async getGlobalStats(): Promise<GlobalStats | undefined> {
    const [stats] = await db.select().from(globalStats).where(eq(globalStats.id, 1));
    return stats;
  }

  async initializeStats(): Promise<GlobalStats> {
    const existing = await this.getGlobalStats();
    if (existing) return existing;
    
    const [stats] = await db.insert(globalStats).values({ id: 1 }).returning();
    return stats;
  }

  async incrementStats(field: keyof Pick<GlobalStats, 'totalN3Burns' | 'totalNeoXBurns' | 'totalEthBurns' | 'totalTollsCollected' | 'totalRitualsCompleted'>): Promise<void> {
    const stats = await this.getGlobalStats();
    if (!stats) {
      await this.initializeStats();
    }
    
    const currentValue = stats?.[field] ?? 0;
    await db.update(globalStats)
      .set({ 
        [field]: currentValue + 1,
        updatedAt: new Date()
      })
      .where(eq(globalStats.id, 1));
  }
}

export const storage = new DatabaseStorage();
