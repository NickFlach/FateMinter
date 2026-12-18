import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowLeft, Flame, TrendingUp, Users, Coins, Award } from "lucide-react";
import { motion } from "framer-motion";
import { TOKEN_SUPPLY, CONTRACT_CONFIG, EXPLORER_URLS } from "@/config/contracts";

interface Stats {
  totalN3Burns: number;
  totalNeoXBurns: number;
  totalEthBurns: number;
  totalTollsCollected: number;
  totalRitualsCompleted: number;
}

export default function Stats() {
  const { data: stats, isLoading, error } = useQuery<Stats>({
    queryKey: ["/api/stats"],
    refetchInterval: 30000, // Refresh every 30 seconds
  });

  const totalBurned = (stats?.totalN3Burns ?? 0) + (stats?.totalNeoXBurns ?? 0) + (stats?.totalEthBurns ?? 0);
  
  // Calculate theoretical max FATE (limited by N3 supply)
  const theoreticalMaxFate = Math.min(TOKEN_SUPPLY.N3, TOKEN_SUPPLY.NEOX);
  const burnProgress = stats ? (stats.totalRitualsCompleted / theoreticalMaxFate * 100) : 0;

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Header */}
      <header className="container mx-auto px-6 py-6 flex justify-between items-center">
        <Link href="/">
          <Button variant="ghost" className="text-muted-foreground" data-testid="link-back-home">
            <ArrowLeft className="mr-2 w-4 h-4" />
            Back to Harbor
          </Button>
        </Link>
      </header>

      <div className="container mx-auto px-6 py-12 max-w-6xl">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
        >
          {/* Title */}
          <div className="text-center mb-12">
            <div className="inline-flex items-center gap-2 mb-4">
              <TrendingUp className="w-8 h-8 text-primary" />
            </div>
            <h1 className="text-4xl md:text-5xl font-display font-black tracking-tighter mb-4" data-testid="text-stats-title">
              RITUAL STATISTICS
            </h1>
            <p className="text-muted-foreground">
              Real-time transparency into the burning ritual
            </p>
          </div>

          {/* Main Stats Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-12">
            {/* Total Rituals Completed */}
            <Card className="bg-card/50 border-primary/20 backdrop-blur-sm col-span-full lg:col-span-1">
              <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">FATE Minted</CardTitle>
                <Award className="w-5 h-5 text-primary" />
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <Skeleton className="h-12 w-24" />
                ) : (
                  <div className="text-5xl font-display font-black text-primary" data-testid="text-fate-minted">
                    {stats?.totalRitualsCompleted ?? 0}
                  </div>
                )}
                <p className="text-xs text-muted-foreground mt-2">
                  Rituals completed successfully
                </p>
              </CardContent>
            </Card>

            {/* Toll Collected */}
            <Card className="bg-card/50 border-yellow-500/20 backdrop-blur-sm">
              <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">Treasury Collected</CardTitle>
                <Coins className="w-5 h-5 text-yellow-500" />
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <Skeleton className="h-10 w-20" />
                ) : (
                  <div className="text-4xl font-display font-black text-yellow-400" data-testid="text-tolls-collected">
                    {stats?.totalTollsCollected ?? 0}
                    <span className="text-lg ml-2 text-yellow-400/70">NEO</span>
                  </div>
                )}
                <p className="text-xs text-muted-foreground mt-2">
                  Total toll payments received
                </p>
              </CardContent>
            </Card>

            {/* Total Burns */}
            <Card className="bg-card/50 border-orange-500/20 backdrop-blur-sm">
              <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">Total Pitchforks Burned</CardTitle>
                <Flame className="w-5 h-5 text-orange-500" />
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <Skeleton className="h-10 w-20" />
                ) : (
                  <div className="text-4xl font-display font-black text-orange-400" data-testid="text-total-burned">
                    {totalBurned}
                  </div>
                )}
                <p className="text-xs text-muted-foreground mt-2">
                  Across all three chains
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Chain-specific Burns */}
          <h2 className="text-2xl font-display font-bold mb-6 text-center">Burns by Chain</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12">
            {/* N3 Burns */}
            <Card className="bg-gradient-to-br from-green-500/10 to-green-500/5 border-green-500/30">
              <CardHeader className="pb-2">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-green-500/20 flex items-center justify-center">
                    <span className="font-bold text-xs text-green-400">N3</span>
                  </div>
                  <CardTitle className="text-lg text-green-400">Neo N3</CardTitle>
                </div>
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <Skeleton className="h-10 w-16" />
                ) : (
                  <div className="text-3xl font-display font-black text-green-400" data-testid="text-n3-burns">
                    {stats?.totalN3Burns ?? 0}
                  </div>
                )}
                <div className="mt-4 space-y-2">
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>Total Supply</span>
                    <span className="text-green-400">{TOKEN_SUPPLY.N3.toLocaleString()}</span>
                  </div>
                  <div className="h-2 bg-green-500/10 rounded-full overflow-hidden">
                    <div 
                      className="h-full bg-green-500 transition-all duration-500"
                      style={{ width: `${Math.min(((stats?.totalN3Burns ?? 0) / TOKEN_SUPPLY.N3) * 100, 100)}%` }}
                    />
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Neo X Burns */}
            <Card className="bg-gradient-to-br from-green-600/10 to-green-600/5 border-green-600/30">
              <CardHeader className="pb-2">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-green-600/20 flex items-center justify-center">
                    <span className="font-bold text-xs text-green-500">X</span>
                  </div>
                  <CardTitle className="text-lg text-green-500">Neo X</CardTitle>
                </div>
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <Skeleton className="h-10 w-16" />
                ) : (
                  <div className="text-3xl font-display font-black text-green-500" data-testid="text-neox-burns">
                    {stats?.totalNeoXBurns ?? 0}
                  </div>
                )}
                <div className="mt-4 space-y-2">
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>Total Supply</span>
                    <span className="text-green-500">{TOKEN_SUPPLY.NEOX.toLocaleString()}</span>
                  </div>
                  <div className="h-2 bg-green-600/10 rounded-full overflow-hidden">
                    <div 
                      className="h-full bg-green-600 transition-all duration-500"
                      style={{ width: `${Math.min(((stats?.totalNeoXBurns ?? 0) / TOKEN_SUPPLY.NEOX) * 100, 100)}%` }}
                    />
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Ethereum Burns */}
            <Card className="bg-gradient-to-br from-purple-500/10 to-purple-500/5 border-purple-500/30">
              <CardHeader className="pb-2">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-purple-500/20 flex items-center justify-center">
                    <span className="font-bold text-sm text-purple-400">Ξ</span>
                  </div>
                  <CardTitle className="text-lg text-purple-400">Ethereum</CardTitle>
                </div>
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <Skeleton className="h-10 w-16" />
                ) : (
                  <div className="text-3xl font-display font-black text-purple-400" data-testid="text-eth-burns">
                    {stats?.totalEthBurns ?? 0}
                  </div>
                )}
                <div className="mt-4 space-y-2">
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>Total Supply</span>
                    <span className="text-purple-400">{(TOKEN_SUPPLY.ETH / 1_000_000_000).toFixed(0)}B</span>
                  </div>
                  <div className="h-2 bg-purple-500/10 rounded-full overflow-hidden">
                    <div 
                      className="h-full bg-purple-500 transition-all duration-500"
                      style={{ width: `${Math.min(((stats?.totalEthBurns ?? 0) / TOKEN_SUPPLY.ETH) * 100, 100)}%` }}
                    />
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Contract Addresses */}
          <h2 className="text-2xl font-display font-bold mb-6 text-center">Contract Addresses</h2>
          <Card className="bg-card/30 border-white/10 backdrop-blur-sm mb-12">
            <CardContent className="p-6 space-y-4">
              <div className="grid gap-4">
                {/* FATE Contracts */}
                <div className="flex flex-col md:flex-row md:items-center gap-2 md:gap-4 p-4 bg-primary/10 rounded-lg border border-primary/30">
                  <span className="text-sm text-primary font-medium w-24">FATE Token</span>
                  <code className="text-xs font-mono text-muted-foreground break-all flex-1" data-testid="text-fate-address">
                    {CONTRACT_CONFIG.FATE_NEOX}
                  </code>
                  <a 
                    href={`${EXPLORER_URLS.NEOX_ADDRESS}${CONTRACT_CONFIG.FATE_NEOX}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs text-primary hover:underline"
                  >
                    View
                  </a>
                </div>
                
                <div className="flex flex-col md:flex-row md:items-center gap-2 md:gap-4 p-4 bg-primary/10 rounded-lg border border-primary/30">
                  <span className="text-sm text-primary font-medium w-24">FateRitual</span>
                  <code className="text-xs font-mono text-muted-foreground break-all flex-1" data-testid="text-ritual-address">
                    {CONTRACT_CONFIG.RITUAL_NEOX}
                  </code>
                  <a 
                    href={`${EXPLORER_URLS.NEOX_ADDRESS}${CONTRACT_CONFIG.RITUAL_NEOX}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs text-primary hover:underline"
                  >
                    View
                  </a>
                </div>
              
                {/* PFORK Contracts */}
                <div className="flex flex-col md:flex-row md:items-center gap-2 md:gap-4 p-4 bg-green-500/5 rounded-lg border border-green-500/20">
                  <span className="text-sm text-green-400 font-medium w-24">PFORK N3</span>
                  <code className="text-xs font-mono text-muted-foreground break-all flex-1" data-testid="text-pfork-n3-address">
                    {CONTRACT_CONFIG.PITCHFORK_N3}
                  </code>
                  <a 
                    href={`${EXPLORER_URLS.N3_CONTRACT}${CONTRACT_CONFIG.PITCHFORK_N3}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs text-green-400 hover:underline"
                  >
                    View
                  </a>
                </div>
                
                <div className="flex flex-col md:flex-row md:items-center gap-2 md:gap-4 p-4 bg-green-600/5 rounded-lg border border-green-600/20">
                  <span className="text-sm text-green-500 font-medium w-24">PFORK Neo X</span>
                  <code className="text-xs font-mono text-muted-foreground break-all flex-1" data-testid="text-pfork-neox-address">
                    {CONTRACT_CONFIG.PITCHFORK_NEOX}
                  </code>
                  <a 
                    href={`${EXPLORER_URLS.NEOX_ADDRESS}${CONTRACT_CONFIG.PITCHFORK_NEOX}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs text-green-500 hover:underline"
                  >
                    View
                  </a>
                </div>
                
                <div className="flex flex-col md:flex-row md:items-center gap-2 md:gap-4 p-4 bg-purple-500/5 rounded-lg border border-purple-500/20">
                  <span className="text-sm text-purple-400 font-medium w-24">PFORK ETH</span>
                  <code className="text-xs font-mono text-muted-foreground break-all flex-1" data-testid="text-pfork-eth-address">
                    {CONTRACT_CONFIG.PITCHFORK_ETH}
                  </code>
                  <a 
                    href={`${EXPLORER_URLS.ETH_ADDRESS}${CONTRACT_CONFIG.PITCHFORK_ETH}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs text-purple-400 hover:underline"
                  >
                    View
                  </a>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* CTA */}
          <div className="text-center">
            <Link href="/mint">
              <Button 
                size="lg" 
                className="h-14 px-8 text-lg bg-primary hover:bg-green-400 text-black font-bold"
                data-testid="button-join-ritual"
              >
                <Flame className="mr-2" />
                Join The Ritual
              </Button>
            </Link>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
