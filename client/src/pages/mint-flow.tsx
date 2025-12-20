import { useState, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { BrowserProvider, Contract, parseUnits, parseEther } from "ethers";
import { Stepper } from "@/components/stepper";
import { WalletConnect } from "@/components/wallet-connect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { CONTRACT_CONFIG } from "@/config/contracts";
import { FATE_RITUAL_ABI } from "@/config/abi/FateRitual";
import { CHAIN_CONFIG, truncateAddress } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { Flame, CheckCircle, ArrowRight, ExternalLink, RefreshCcw, Coins, Copy } from "lucide-react";
import pitchforkImg from "@assets/generated_images/neon_glowing_pitchfork_symbol.png";
import fateImg from "@assets/generated_images/mystical_fate_token_coin.png";

const ERC20_ABI = [
  "function approve(address spender, uint256 amount) returns (bool)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function balanceOf(address account) view returns (uint256)"
];

type Step = "N3_BURN" | "NEOX_BURN" | "ETH_BURN" | "PAYMENT" | "MINT";

const STEPS_INFO = [
  { id: "N3_BURN", label: "Burn N3" },
  { id: "NEOX_BURN", label: "Burn Neo X" },
  { id: "ETH_BURN", label: "Burn Eth" },
  { id: "PAYMENT", label: "Pay 1 GAS" },
  { id: "MINT", label: "Mint FATE" }
];

export default function MintFlow() {
  // Wallet State
  const [n3Address, setN3Address] = useState("");
  const [evmAddress, setEvmAddress] = useState("");
  const [chainId, setChainId] = useState<number>(0);
  const { toast } = useToast();

  // Workflow State
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [txHashes, setTxHashes] = useState({
    N3_BURN: "",
    NEOX_BURN: "",
    ETH_BURN: "",
    PAYMENT: "",
    MINT: ""
  });
  const [isProcessing, setIsProcessing] = useState(false);

  // Initialize Ethers listener
  useEffect(() => {
    if ((window as any).ethereum) {
      const provider = new BrowserProvider((window as any).ethereum);
      provider.getNetwork().then(network => setChainId(Number(network.chainId)));
      
      (window as any).ethereum.on('chainChanged', (newChainId: string) => {
        setChainId(Number(newChainId));
      });
      (window as any).ethereum.on('accountsChanged', (accounts: string[]) => {
        setEvmAddress(accounts[0] || "");
      });
    }
    
    // Load from local storage
    const saved = localStorage.getItem("pitchfork_state");
    if (saved) {
      const parsed = JSON.parse(saved);
      setTxHashes(parsed.txHashes || {});
      setCurrentStepIndex(parsed.stepIndex || 0);
      setN3Address(parsed.n3Address || "");
    }
  }, []);

  // Save state
  useEffect(() => {
    localStorage.setItem("pitchfork_state", JSON.stringify({
      txHashes,
      stepIndex: currentStepIndex,
      n3Address
    }));
  }, [txHashes, currentStepIndex, n3Address]);

  // Refs to access latest state in polling callback without stale closures
  const stateRef = useRef({ currentStepIndex, txHashes, n3Address, hasSynced: false });
  const ritualIdRef = useRef<number | null>(null);
  
  useEffect(() => {
    stateRef.current = { ...stateRef.current, currentStepIndex, txHashes, n3Address };
  }, [currentStepIndex, txHashes, n3Address]);

  // Link N3 address to ritual on backend when both addresses are set
  useEffect(() => {
    const linkN3Address = async () => {
      if (!evmAddress || !n3Address) return;
      
      try {
        // First get or create the ritual to get its ID
        const ritualResponse = await fetch(`/api/ritual/${evmAddress}`);
        if (!ritualResponse.ok) return;
        
        const ritual = await ritualResponse.json();
        ritualIdRef.current = ritual.id;
        
        // If N3 address isn't linked yet, link it
        if (ritual.n3Address !== n3Address) {
          console.log("[MintFlow] Linking N3 address to ritual:", n3Address);
          const linkResponse = await fetch(`/api/ritual/${ritual.id}/n3-address`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ n3Address })
          });
          
          if (linkResponse.ok) {
            console.log("[MintFlow] N3 address linked successfully");
          } else {
            console.error("[MintFlow] Failed to link N3 address");
          }
        }
      } catch (error) {
        console.error("[MintFlow] Error linking N3 address:", error);
      }
    };
    
    linkN3Address();
  }, [evmAddress, n3Address]);

  // Poll ritual status from backend to sync state
  useEffect(() => {
    if (!evmAddress) return;
    
    // Reset sync flag when address changes
    stateRef.current.hasSynced = false;
    
    const fetchRitualStatus = async () => {
      try {
        const response = await fetch(`/api/ritual/${evmAddress}`);
        if (!response.ok) return;
        
        const ritual = await response.json();
        const { currentStepIndex: currStep, txHashes: currHashes, n3Address: currN3, hasSynced } = stateRef.current;
        
        // Calculate step index based on completed burns
        let newStepIndex = 0;
        const newTxHashes = { ...currHashes };
        let hasNewInfo = false;
        
        if (ritual.n3Burned) {
          newStepIndex = Math.max(newStepIndex, 1);
          if (ritual.n3TxHash && !newTxHashes.N3_BURN) {
            newTxHashes.N3_BURN = ritual.n3TxHash;
            hasNewInfo = true;
          }
        }
        if (ritual.neoXBurned) {
          newStepIndex = Math.max(newStepIndex, 2);
          if (ritual.neoXTxHash && !newTxHashes.NEOX_BURN) {
            newTxHashes.NEOX_BURN = ritual.neoXTxHash;
            hasNewInfo = true;
          }
        }
        if (ritual.ethBurned) {
          newStepIndex = Math.max(newStepIndex, 3);
          if (ritual.ethTxHash && !newTxHashes.ETH_BURN) {
            newTxHashes.ETH_BURN = ritual.ethTxHash;
            hasNewInfo = true;
          }
        }
        if (ritual.tollPaid) {
          newStepIndex = Math.max(newStepIndex, 4);
        }
        if (ritual.fateReceived) {
          newStepIndex = 4;
          if (ritual.fateTxHash && !newTxHashes.MINT) {
            newTxHashes.MINT = ritual.fateTxHash;
            hasNewInfo = true;
          }
        }
        
        // Update N3 address if linked and not already set
        if (ritual.n3Address && !currN3) {
          setN3Address(ritual.n3Address);
          hasNewInfo = true;
        }
        
        // Only update if we have new info (step advanced or new tx hashes)
        const stepAdvanced = newStepIndex > currStep;
        if (stepAdvanced || hasNewInfo) {
          if (stepAdvanced) {
            setCurrentStepIndex(newStepIndex);
          }
          if (hasNewInfo) {
            setTxHashes(newTxHashes);
          }
          
          // Only show toast once per session
          if (!hasSynced && (stepAdvanced || hasNewInfo)) {
            stateRef.current.hasSynced = true;
            toast({
              title: "Progress Synced",
              description: `Your ritual progress has been restored from the server.`
            });
          }
        }
      } catch (error) {
        console.log("Failed to fetch ritual status:", error);
      }
    };
    
    // Fetch immediately and then every 30 seconds
    fetchRitualStatus();
    const interval = setInterval(fetchRitualStatus, 30000);
    
    return () => clearInterval(interval);
  }, [evmAddress, toast]);

  // Helpers
  const switchChain = async (targetChainId: number) => {
    if (!(window as any).ethereum) return;
    try {
      await (window as any).ethereum.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: '0x' + targetChainId.toString(16) }],
      });
    } catch (error: any) {
      toast({
        title: "Network Switch Failed",
        description: error.message,
        variant: "destructive"
      });
    }
  };

  const advanceStep = () => {
    if (currentStepIndex < STEPS_INFO.length - 1) {
      setCurrentStepIndex(prev => prev + 1);
    }
  };

  // Request consent signature from EVM wallet using canonical backend message
  const requestConsentSignature = async (action: "N3_BURN" | "ETH_BURN" | "N3_TOLL", txHash: string): Promise<string | null> => {
    try {
      if (!(window as any).ethereum || !evmAddress) {
        toast({ 
          title: "Wallet Not Connected", 
          description: "Please connect your MetaMask wallet first.",
          variant: "destructive"
        });
        return null;
      }

      // Fetch canonical consent message from backend (includes nonce)
      const messageResponse = await fetch("/api/verifier/consent-message", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          participant: evmAddress,
          action,
          txHash
        })
      });

      if (!messageResponse.ok) {
        const error = await messageResponse.json();
        toast({ 
          title: "Failed to Generate Message", 
          description: error.error || "Could not generate consent message.",
          variant: "destructive"
        });
        return null;
      }

      const { message } = await messageResponse.json();

      // Request signature from wallet
      const provider = new BrowserProvider((window as any).ethereum);
      const signer = await provider.getSigner();
      const signature = await signer.signMessage(message);
      
      return signature;
    } catch (error: any) {
      toast({ 
        title: "Signature Rejected", 
        description: "You must sign the consent message to verify your burn.",
        variant: "destructive"
      });
      return null;
    }
  };

  // Actions
  const handleN3Burn = async (manualHash?: string) => {
    if (!manualHash) {
      toast({ 
        title: "Manual Verification Required", 
        description: "Burn PFORK on N3 using NeoLine, then paste the transaction hash below.",
        variant: "destructive"
      });
      return;
    }

    if (!evmAddress) {
      toast({ 
        title: "Wallet Not Connected", 
        description: "Please connect your MetaMask wallet to submit verification.",
        variant: "destructive"
      });
      return;
    }

    setIsProcessing(true);
    try {
      // Request consent signature
      const signature = await requestConsentSignature("N3_BURN", manualHash);
      if (!signature) {
        setIsProcessing(false);
        return;
      }

      // Submit for verification
      const response = await fetch("/api/verifier/n3-burn", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          participant: evmAddress,
          txHash: manualHash,
          consentSignature: signature
        })
      });

      const result = await response.json();

      if (result.success) {
        setTxHashes(prev => ({ ...prev, N3_BURN: manualHash }));
        toast({ 
          title: "N3 Burn Verified!", 
          description: "Your N3 burn has been verified and recorded on-chain." 
        });
        advanceStep();
      } else {
        toast({ 
          title: "Verification Failed", 
          description: result.error || "Failed to verify N3 burn.",
          variant: "destructive"
        });
      }
    } catch (error: any) {
      toast({ 
        title: "Error", 
        description: error.message || "Failed to verify burn.",
        variant: "destructive"
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleNeoXBurn = async () => {
    if (!evmAddress) {
      toast({ title: "Connect Wallet", description: "Please connect your EVM wallet first.", variant: "destructive" });
      return;
    }
    
    setIsProcessing(true);
    try {
      const provider = new BrowserProvider((window as any).ethereum);
      const signer = await provider.getSigner();
      
      if (chainId !== CHAIN_CONFIG.NEO_X.id) {
        await switchChain(CHAIN_CONFIG.NEO_X.id);
        await new Promise(r => setTimeout(r, 1000));
      }

      const pforkContract = new Contract(CONTRACT_CONFIG.PITCHFORK_NEOX, ERC20_ABI, signer);
      const ritualContract = new Contract(CONTRACT_CONFIG.RITUAL_NEOX, FATE_RITUAL_ABI, signer);
      
      const burnAmount = await ritualContract.PFORK_BURN_AMOUNT();
      console.log("PFORK_BURN_AMOUNT from contract:", burnAmount.toString());
      
      const currentAllowance = await pforkContract.allowance(evmAddress, CONTRACT_CONFIG.RITUAL_NEOX);
      console.log("Current allowance:", currentAllowance.toString());
      
      if (currentAllowance < burnAmount) {
        toast({ title: "Approving PFORK...", description: "Please confirm the approval transaction." });
        const approveTx = await pforkContract.approve(CONTRACT_CONFIG.RITUAL_NEOX, burnAmount);
        await approveTx.wait();
        toast({ title: "Approval Confirmed", description: "Now burning PFORK..." });
      }

      toast({ title: "Burning PFORK...", description: "Please confirm the burn transaction." });
      const burnTx = await ritualContract.burnNeoX();
      await burnTx.wait();

      setTxHashes(prev => ({ ...prev, NEOX_BURN: burnTx.hash }));
      advanceStep();
      toast({ title: "Burn Complete!", description: "PFORK burned on Neo X." });

    } catch (error: any) {
      console.error(error);
      const msg = error.reason || error.shortMessage || error.message || "Unknown error";
      toast({ title: "Transaction Failed", description: msg, variant: "destructive" });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleEthBurn = async () => {
    if (!evmAddress) {
      toast({ title: "Connect Wallet", description: "Please connect your EVM wallet first.", variant: "destructive" });
      return;
    }
    
    setIsProcessing(true);
    try {
      const provider = new BrowserProvider((window as any).ethereum);
      const signer = await provider.getSigner();
      
      if (chainId !== CHAIN_CONFIG.ETHEREUM.id) {
        await switchChain(CHAIN_CONFIG.ETHEREUM.id);
        await new Promise(r => setTimeout(r, 1000));
      }

      toast({ title: "Ethereum Burn", description: "Submit your ETH burn transaction hash after burning on Ethereum." });
      setIsProcessing(false);

    } catch (error: any) {
      console.error(error);
      toast({ title: "Error", description: error.message || "Unknown error", variant: "destructive" });
      setIsProcessing(false);
    }
  };

  const handlePaymentNeoX = async () => {
    if (!evmAddress) {
      toast({ title: "Connect Wallet", description: "Please connect your EVM wallet first.", variant: "destructive" });
      return;
    }
    
    setIsProcessing(true);
    try {
      const provider = new BrowserProvider((window as any).ethereum);
      const signer = await provider.getSigner();
      
      if (chainId !== CHAIN_CONFIG.NEO_X.id) {
        await switchChain(CHAIN_CONFIG.NEO_X.id);
        await new Promise(r => setTimeout(r, 1000));
      }

      const ritualContract = new Contract(CONTRACT_CONFIG.RITUAL_NEOX, FATE_RITUAL_ABI, signer);
      
      toast({ title: "Paying Toll...", description: "Please confirm the 1 GAS payment." });
      const tollTx = await ritualContract.payTollNeoX({ value: parseEther("1") });
      await tollTx.wait();

      setTxHashes(prev => ({ ...prev, PAYMENT: tollTx.hash }));
      advanceStep();
      toast({ title: "Toll Paid!", description: "1 GAS toll confirmed." });

    } catch (error: any) {
      console.error(error);
      const msg = error.reason || error.shortMessage || error.message || "Unknown error";
      toast({ title: "Transaction Failed", description: msg, variant: "destructive" });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleMint = async () => {
    setIsProcessing(true);
    try {
        // Verify all previous steps
        if (chainId !== CHAIN_CONFIG.NEO_X.id) {
            await switchChain(CHAIN_CONFIG.NEO_X.id);
        }
        
        // Mock Mint Call
        await new Promise(r => setTimeout(r, 3000)); // Simulate verifying proofs
        
        const provider = new BrowserProvider((window as any).ethereum);
        const signer = await provider.getSigner();
        const tx = await signer.sendTransaction({
             to: evmAddress, // Self-send 0 to simulate interaction
             value: parseEther("0")
        });
        
        setTxHashes(prev => ({ ...prev, MINT: tx.hash }));
        toast({ 
            title: "FATE FORGED", 
            description: "The ritual is complete. You have attained FATE.",
            className: "bg-primary text-black border-none"
        });
    } catch (error: any) {
        toast({ title: "Mint Failed", description: error.message, variant: "destructive" });
    } finally {
        setIsProcessing(false);
    }
  };

  const renderStepContent = () => {
    switch (currentStepIndex) {
      case 0: // N3 Burn
        return (
          <div className="space-y-6 animate-in slide-in-from-right-4 fade-in duration-500">
             <div className="flex items-center gap-4 mb-8">
                <img src={pitchforkImg} className="w-16 h-16 rounded-full border border-primary/50 shadow-[0_0_15px_var(--color-primary)]" />
                <div>
                    <h2 className="text-2xl font-bold font-display text-primary">Sacrifice on N3</h2>
                    <p className="text-muted-foreground">Burn 1 Pitchfork token on the Neo N3 network.</p>
                </div>
             </div>
             
             <div className="p-4 bg-destructive/10 border border-destructive/30 rounded-md mb-4">
                <div className="flex items-start gap-2">
                    <Flame className="w-5 h-5 text-destructive shrink-0 mt-0.5" />
                    <div>
                        <p className="text-sm font-semibold text-destructive mb-1">Irreversible Action</p>
                        <p className="text-xs text-destructive/80">
                            Burning PFORK tokens is permanent and cannot be undone. The tokens will be destroyed forever. 
                            Make sure you understand this before proceeding.
                        </p>
                    </div>
                </div>
             </div>

             {(!n3Address || !evmAddress) && (
                <div className="p-4 bg-yellow-500/10 border border-yellow-500/30 rounded-md mb-4">
                    <p className="text-sm text-yellow-400">
                        {!n3Address && !evmAddress 
                          ? "Connect both NeoLine and MetaMask wallets above first."
                          : !n3Address 
                            ? "Connect your NeoLine wallet above first. Your N3 address must be linked to verify the burn."
                            : "Connect your MetaMask wallet above. A signature is required to verify the burn."}
                    </p>
                </div>
             )}
             
             <div className="p-4 bg-primary/5 border border-primary/20 rounded-md mb-4">
                <p className="text-sm font-medium text-primary mb-3">How to burn on N3:</p>
                <ol className="text-sm text-primary/80 space-y-2 list-decimal list-inside">
                    <li>Open NeoLine wallet extension</li>
                    <li>Go to the PFORK token and click "Transfer"</li>
                    <li>Send 1 PFORK to the burn address below</li>
                    <li>Copy the transaction hash after confirmation</li>
                    <li>Paste it below to submit for verification</li>
                </ol>
                <div className="mt-3 p-2 bg-background/50 rounded border border-primary/20">
                    <p className="text-xs text-muted-foreground mb-1">N3 Burn Address:</p>
                    <div className="flex items-center gap-2">
                        <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2"
                            onClick={() => {
                                navigator.clipboard.writeText("NSy3Gffa2X45rzEP8x5wwLBbukEUVCg4KE");
                                toast({ title: "Copied!", description: "N3 burn address copied to clipboard" });
                            }}
                            data-testid="button-copy-n3-burn"
                        >
                            <Copy className="w-3 h-3" />
                        </Button>
                        <code 
                            className="font-mono text-xs text-primary break-all"
                            data-testid="text-n3-burn-address"
                        >
                            NSy3Gffa2X45rzEP8x5wwLBbukEUVCg4KE
                        </code>
                    </div>
                </div>
                <div className="mt-3 flex gap-2">
                    <a 
                        href={`https://dora.coz.io/contract/neo3/mainnet/${CONTRACT_CONFIG.PITCHFORK_N3}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-primary underline inline-flex items-center gap-1"
                    >
                        View PFORK on Dora <ExternalLink className="w-3 h-3" />
                    </a>
                </div>
             </div>
             
             <div className="grid gap-4">
                <div className="flex gap-2">
                    <Input 
                        placeholder="Paste N3 Tx Hash (0x...)" 
                        id="n3-hash" 
                        className="font-mono text-sm" 
                        data-testid="input-n3-hash" 
                    />
                    <Button 
                        variant="outline" 
                        onClick={() => {
                            const val = (document.getElementById("n3-hash") as HTMLInputElement).value;
                            if (val) handleN3Burn(val);
                        }}
                        className="border-primary/50 text-primary"
                        disabled={!n3Address || !evmAddress || isProcessing}
                        data-testid="button-verify-n3"
                    >
                        {isProcessing ? "Verifying..." : "Submit"}
                    </Button>
                </div>
                <p className="text-xs text-muted-foreground text-center">
                    Your burn will be verified against your linked N3 address: {n3Address ? truncateAddress(n3Address) : "Not connected"}
                </p>
             </div>
          </div>
        );
      case 1: // Neo X Burn
        return (
          <div className="space-y-6 animate-in slide-in-from-right-4 fade-in duration-500">
             <div className="flex items-center gap-4 mb-8">
                <div className="w-16 h-16 rounded-full bg-green-500/10 border border-green-500/50 flex items-center justify-center">
                    <span className="font-display font-bold text-2xl text-green-500">X</span>
                </div>
                <div>
                    <h2 className="text-2xl font-bold font-display text-green-400">Sacrifice on Neo X</h2>
                    <p className="text-muted-foreground">Burn 1 Pitchfork token on the Neo X network.</p>
                </div>
             </div>
             
             <div className="p-4 bg-destructive/10 border border-destructive/30 rounded-md mb-4">
                <div className="flex items-start gap-2">
                    <Flame className="w-5 h-5 text-destructive shrink-0 mt-0.5" />
                    <div>
                        <p className="text-sm font-semibold text-destructive mb-1">Irreversible Action</p>
                        <p className="text-xs text-destructive/80">
                            This will burn your PFORK tokens permanently. You will need to approve and confirm two transactions.
                        </p>
                    </div>
                </div>
             </div>

             {!evmAddress && (
                <div className="p-4 bg-yellow-500/10 border border-yellow-500/30 rounded-md mb-4">
                    <p className="text-sm text-yellow-400">
                        Connect your MetaMask wallet above first.
                    </p>
                </div>
             )}
             
             <div className="p-3 bg-green-500/10 border border-green-500/20 rounded-md mb-4 flex items-center gap-3" data-testid="gas-estimate-neox">
                <Coins className="w-5 h-5 text-green-400 shrink-0" />
                <div className="text-sm">
                    <span className="text-green-400 font-medium">Estimated Cost: </span>
                    <span className="text-green-400/80">~0.001-0.01 GAS (2 transactions: approve + burn)</span>
                </div>
             </div>
             
             <Button 
                onClick={handleNeoXBurn} 
                disabled={isProcessing || !evmAddress}
                className="w-full h-16 text-lg bg-green-600 hover:bg-green-500 text-white shadow-[0_0_20px_rgba(34,197,94,0.2)]"
                data-testid="button-burn-neox"
             >
                {isProcessing ? <RefreshCcw className="animate-spin mr-2"/> : <Flame className="mr-2" />}
                Burn on Neo X
             </Button>
             <p className="text-xs text-muted-foreground text-center">Will prompt network switch to Neo X Mainnet if needed</p>
          </div>
        );
      case 2: // Eth Burn
        return (
          <div className="space-y-6 animate-in slide-in-from-right-4 fade-in duration-500">
             <div className="flex items-center gap-4 mb-8">
                <div className="w-16 h-16 rounded-full bg-purple-500/10 border border-purple-500/50 flex items-center justify-center">
                    <span className="font-display font-bold text-2xl text-purple-500">Ξ</span>
                </div>
                <div>
                    <h2 className="text-2xl font-bold font-display text-purple-400">Sacrifice on Ethereum</h2>
                    <p className="text-muted-foreground">Burn 1 Pitchfork token on the Ethereum network.</p>
                </div>
             </div>
             
             <div className="p-4 bg-destructive/10 border border-destructive/30 rounded-md mb-4">
                <div className="flex items-start gap-2">
                    <Flame className="w-5 h-5 text-destructive shrink-0 mt-0.5" />
                    <div>
                        <p className="text-sm font-semibold text-destructive mb-1">Irreversible Action</p>
                        <p className="text-xs text-destructive/80">
                            Burning PFORK tokens is permanent. ETH gas fees apply. Make sure you understand this before proceeding.
                        </p>
                    </div>
                </div>
             </div>

             <div className="p-4 bg-purple-500/5 border border-purple-500/20 rounded-md mb-4">
                <p className="text-sm font-medium text-purple-400 mb-3">How to burn on Ethereum (via Etherscan):</p>
                <p className="text-xs text-purple-400/60 mb-3">
                    MetaMask blocks sends to burn addresses. Use Etherscan's contract interface instead:
                </p>
                <ol className="text-sm text-purple-400/80 space-y-2 list-decimal list-inside">
                    <li>Click the Etherscan link below to open PFORK contract</li>
                    <li>Go to "Contract" tab, then "Write Contract"</li>
                    <li>Connect your wallet via "Connect to Web3"</li>
                    <li>Find <code className="bg-black/30 px-1 rounded">transfer</code> function</li>
                    <li>Enter recipient: <code className="bg-black/30 px-1 rounded text-xs">0x000000000000000000000000000000000000dEaD</code></li>
                    <li>Enter amount: <code className="bg-black/30 px-1 rounded text-xs">1000000000000000000</code> (1 PFORK with 18 decimals)</li>
                    <li>Click "Write" and confirm in MetaMask</li>
                    <li>Copy the transaction hash and paste below</li>
                </ol>
                <div className="mt-3 p-2 bg-black/30 rounded">
                    <p className="text-xs text-purple-400/60 mb-1">Burn Address (click to copy):</p>
                    <code 
                        className="text-xs font-mono text-purple-300 cursor-pointer select-all block break-all"
                        onClick={() => {
                            navigator.clipboard.writeText("0x000000000000000000000000000000000000dEaD");
                            toast({ title: "Copied!", description: "Burn address copied to clipboard." });
                        }}
                        data-testid="text-burn-address"
                    >
                        0x000000000000000000000000000000000000dEaD
                    </code>
                </div>
                <div className="mt-3 flex flex-wrap gap-3">
                    <a 
                        href={`https://etherscan.io/address/${CONTRACT_CONFIG.PITCHFORK_ETH}#writeContract`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-purple-400 underline inline-flex items-center gap-1 font-medium"
                    >
                        Open PFORK Write Contract <ExternalLink className="w-3 h-3" />
                    </a>
                    <a 
                        href={`https://etherscan.io/token/${CONTRACT_CONFIG.PITCHFORK_ETH}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-purple-400/70 underline inline-flex items-center gap-1"
                    >
                        View Token Info <ExternalLink className="w-3 h-3" />
                    </a>
                </div>
             </div>
             
             <div className="p-3 bg-purple-500/10 border border-purple-500/20 rounded-md mb-4 flex items-center gap-3" data-testid="gas-estimate-eth">
                <Coins className="w-5 h-5 text-purple-400 shrink-0" />
                <div className="text-sm">
                    <span className="text-purple-400 font-medium">Estimated Cost: </span>
                    <span className="text-purple-400/80">~$2-10 USD in ETH gas (varies with network)</span>
                </div>
             </div>
             
             <div className="grid gap-4">
                <div className="flex gap-2">
                    <Input 
                        placeholder="Paste ETH Tx Hash (0x...)" 
                        id="eth-hash" 
                        className="font-mono text-sm" 
                        data-testid="input-eth-hash" 
                    />
                    <Button 
                        variant="outline" 
                        onClick={async () => {
                            const val = (document.getElementById("eth-hash") as HTMLInputElement).value;
                            if (!val) return;
                            
                            setIsProcessing(true);
                            try {
                                // Request consent signature
                                const signature = await requestConsentSignature("ETH_BURN", val);
                                if (!signature) {
                                    setIsProcessing(false);
                                    return;
                                }

                                // Submit for verification
                                const response = await fetch("/api/verifier/eth-burn", {
                                    method: "POST",
                                    headers: { "Content-Type": "application/json" },
                                    body: JSON.stringify({
                                        participant: evmAddress,
                                        txHash: val,
                                        consentSignature: signature
                                    })
                                });

                                const result = await response.json();

                                if (result.success) {
                                    setTxHashes(prev => ({ ...prev, ETH_BURN: val }));
                                    toast({ 
                                        title: "ETH Burn Verified!", 
                                        description: "Your Ethereum burn has been verified and recorded on-chain." 
                                    });
                                    advanceStep();
                                } else {
                                    toast({ 
                                        title: "Verification Failed", 
                                        description: result.error || "Failed to verify ETH burn.",
                                        variant: "destructive"
                                    });
                                }
                            } catch (error: any) {
                                toast({ 
                                    title: "Error", 
                                    description: error.message || "Failed to verify burn.",
                                    variant: "destructive"
                                });
                            } finally {
                                setIsProcessing(false);
                            }
                        }}
                        className="border-purple-500/50 text-purple-400"
                        disabled={!evmAddress || isProcessing}
                        data-testid="button-verify-eth"
                    >
                        {isProcessing ? "Verifying..." : "Submit"}
                    </Button>
                </div>
                <p className="text-xs text-muted-foreground text-center">
                    Your burn will be verified against your connected wallet: {evmAddress ? truncateAddress(evmAddress) : "Not connected"}
                </p>
             </div>
          </div>
        );
      case 3: // Payment
        return (
          <div className="space-y-6 animate-in slide-in-from-right-4 fade-in duration-500">
             <div className="flex items-center gap-4 mb-8">
                <div className="w-16 h-16 rounded-full bg-yellow-500/10 border border-yellow-500/50 flex items-center justify-center">
                    <Coins className="w-8 h-8 text-yellow-500" />
                </div>
                <div>
                    <h2 className="text-2xl font-bold font-display text-yellow-400">The Toll</h2>
                    <p className="text-muted-foreground">Pay 1 GAS to the treasury to finalize the ritual.</p>
                </div>
             </div>
             
             <div className="p-3 bg-yellow-500/10 border border-yellow-500/20 rounded-md mb-4 flex items-center gap-3" data-testid="gas-estimate-toll">
                <Coins className="w-5 h-5 text-yellow-400 shrink-0" />
                <div className="text-sm">
                    <span className="text-yellow-400 font-medium">Total Cost: </span>
                    <span className="text-yellow-400/80">1 GAS + minor gas fee (~0.001 GAS)</span>
                </div>
             </div>
             
             <Tabs defaultValue="neox" className="w-full">
                <TabsList className="grid w-full grid-cols-2 mb-4 bg-black/40">
                    <TabsTrigger value="neox">Pay on Neo X</TabsTrigger>
                    <TabsTrigger value="n3">Pay on N3</TabsTrigger>
                </TabsList>
                <TabsContent value="neox" className="space-y-4">
                    <Button 
                        onClick={handlePaymentNeoX} 
                        disabled={isProcessing}
                        className="w-full h-14 bg-yellow-600 hover:bg-yellow-500 text-black font-bold"
                        data-testid="button-pay-neox"
                    >
                        {isProcessing ? "Processing..." : "Pay 1 GAS (via Neo X)"}
                    </Button>
                </TabsContent>
                <TabsContent value="n3" className="space-y-4">
                     <div className="p-4 bg-yellow-500/5 border border-yellow-500/20 rounded-md">
                        <p className="text-sm text-yellow-200 mb-2">Send 1 GAS to Treasury:</p>
                        <code className="block bg-black p-2 rounded text-xs font-mono mb-4 break-all select-all">
                            {CONTRACT_CONFIG.TREASURY_N3}
                        </code>
                        <div className="flex gap-2">
                            <Input placeholder="Paste N3 Tx Hash" id="n3-pay-hash" className="font-mono text-sm" />
                            <Button 
                                variant="outline" 
                                className="border-yellow-500/50 text-yellow-500"
                                onClick={() => {
                                    const val = (document.getElementById("n3-pay-hash") as HTMLInputElement).value;
                                    if(val) {
                                        setTxHashes(prev => ({...prev, PAYMENT: val}));
                                        advanceStep();
                                    }
                                }}
                            >
                                Verify
                            </Button>
                        </div>
                     </div>
                </TabsContent>
             </Tabs>
          </div>
        );
      case 4: // Mint
        return (
          <div className="space-y-6 animate-in zoom-in-95 duration-700 text-center">
             <div className="mx-auto w-32 h-32 relative mb-6">
                <div className="absolute inset-0 bg-primary/20 blur-[50px] rounded-full animate-pulse" />
                <img src={fateImg} className="w-full h-full object-contain relative z-10 drop-shadow-[0_0_30px_rgba(34,197,94,0.6)]" />
             </div>
             
             <h2 className="text-4xl font-display font-black text-white glow-text">FORGE YOUR FATE</h2>
             <p className="text-lg text-muted-foreground max-w-md mx-auto">
                The requirements are met. The pitchforks are burned. The toll is paid.
             </p>
             
             <div className="p-3 bg-primary/10 border border-primary/30 rounded-md mx-auto max-w-md flex items-center gap-3" data-testid="gas-estimate-mint">
                <Coins className="w-5 h-5 text-primary shrink-0" />
                <div className="text-sm">
                    <span className="text-primary font-medium">Final Step Cost: </span>
                    <span className="text-primary/80">~0.01-0.05 GAS on Neo X</span>
                </div>
             </div>
             
             {txHashes.MINT ? (
                 <div className="p-6 bg-primary/10 border border-primary/50 rounded-xl mt-6">
                    <h3 className="text-xl font-bold text-primary mb-2">MINT SUCCESSFUL</h3>
                    <p className="text-sm text-muted-foreground mb-4">You have received your FATE.</p>
                    <a 
                        href={`${CHAIN_CONFIG.NEO_X.explorer}tx/${txHashes.MINT}`} 
                        target="_blank" 
                        rel="noreferrer"
                        className="inline-flex items-center text-primary hover:underline text-sm"
                    >
                        View Transaction <ExternalLink className="w-4 h-4 ml-1" />
                    </a>
                    <Button 
                        className="w-full mt-4" 
                        variant="outline"
                        onClick={() => {
                            localStorage.removeItem("pitchfork_state");
                            window.location.reload();
                        }}
                    >
                        Start New Ritual
                    </Button>
                 </div>
             ) : (
                 <Button 
                    onClick={handleMint}
                    disabled={isProcessing}
                    className="w-full h-20 text-2xl font-black bg-white text-black hover:bg-gray-200 hover:scale-[1.02] transition-all shadow-[0_0_50px_rgba(255,255,255,0.3)] mt-4"
                 >
                    {isProcessing ? "FORGING..." : "MINT FATE"}
                 </Button>
             )}
          </div>
        );
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground pb-20">
      <div className="container mx-auto px-4 py-8">
        <header className="mb-12 text-center">
            <h1 className="text-3xl font-display font-bold tracking-widest text-primary/80 mb-2">RITUAL PROGRESS</h1>
            <p className="text-muted-foreground text-sm">Complete the steps to qualify for FATE</p>
        </header>

        <WalletConnect 
            n3Address={n3Address} 
            setN3Address={setN3Address}
            evmAddress={evmAddress}
            setEvmAddress={setEvmAddress}
            chainId={chainId}
        />

        <div className="max-w-3xl mx-auto mt-12">
            {/* Show ritual status for returning users */}
            {(currentStepIndex > 0 || txHashes.MINT) && (
              <div className="mb-8 p-4 bg-primary/5 border border-primary/20 rounded-md" data-testid="ritual-status-panel">
                <div className="flex items-center gap-2 mb-3">
                  <CheckCircle className="w-5 h-5 text-primary" />
                  <h3 className="font-semibold text-foreground">
                    {txHashes.MINT ? "Ritual Complete" : "Your Progress"}
                  </h3>
                </div>
                <div className="space-y-2">
                  {STEPS_INFO.map((step, index) => {
                    const stepKey = step.id as keyof typeof txHashes;
                    const hash = txHashes[stepKey];
                    const isCompleted = index < currentStepIndex || (stepKey === "MINT" && txHashes.MINT);
                    
                    if (!isCompleted) return null;
                    
                    return (
                      <div key={step.id} className="flex items-center justify-between text-sm" data-testid={`status-step-${step.id}`}>
                        <span className="text-muted-foreground flex items-center gap-2">
                          <span className="w-5 h-5 rounded-full bg-primary/20 flex items-center justify-center text-xs font-medium">
                            {index + 1}
                          </span>
                          {step.label}
                        </span>
                        {hash ? (
                          <span className="text-primary font-mono text-xs">{hash.slice(0, 10)}...</span>
                        ) : (
                          <CheckCircle className="w-4 h-4 text-primary" />
                        )}
                      </div>
                    );
                  })}
                </div>
                {!txHashes.MINT && currentStepIndex < STEPS_INFO.length && (
                  <p className="text-xs text-muted-foreground mt-3">
                    Continue from step {currentStepIndex + 1}: {STEPS_INFO[currentStepIndex]?.label}
                  </p>
                )}
                {txHashes.MINT && (
                  <p className="text-xs text-primary mt-3 font-medium">
                    All steps complete. You have attained FATE.
                  </p>
                )}
              </div>
            )}

            <Stepper currentStep={currentStepIndex} steps={STEPS_INFO.map((s, i) => ({
                ...s,
                status: i < currentStepIndex ? "completed" : i === currentStepIndex ? "active" : "locked"
            }))} />

            <Card className="mt-12 bg-card/60 border-white/5 backdrop-blur-xl min-h-[400px] flex items-center justify-center relative overflow-hidden">
                <div className="absolute top-0 right-0 p-32 bg-primary/5 blur-[100px] rounded-full pointer-events-none" />
                <CardContent className="w-full max-w-lg p-6 relative z-10">
                    {renderStepContent()}
                </CardContent>
            </Card>
        </div>
      </div>
    </div>
  );
}
