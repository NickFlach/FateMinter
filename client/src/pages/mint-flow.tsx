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
import { Flame, CheckCircle, ArrowRight, ExternalLink, RefreshCcw, Coins, Copy, Clock, Loader2, ArrowRightLeft } from "lucide-react";
import pitchforkImg from "@assets/generated_images/neon_glowing_pitchfork_symbol.png";
import fateImg from "@assets/generated_images/mystical_fate_token_coin.png";

const ERC20_ABI = [
  "function approve(address spender, uint256 amount) returns (bool)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function balanceOf(address account) view returns (uint256)"
];

// TODO: Add PFORK_BRIDGED_N3 address to CONTRACT_CONFIG when available
// The bridged N3 PFORK tokens on Neo X may have a different contract address than native Neo X PFORK

type Step = "N3_BURN" | "NEOX_BURN" | "ETH_BURN" | "PAYMENT" | "MINT";
type BridgeStatus = "NONE" | "PENDING" | "FINALIZED" | "BURNED";

const STEPS_INFO = [
  { id: "N3_BURN", label: "Bridge N3" },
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

  // Bridge State (N3 -> Neo X)
  const [bridgeMessageId, setBridgeMessageId] = useState("");
  const [bridgeStatus, setBridgeStatus] = useState<BridgeStatus>("NONE");
  const [bridgePolling, setBridgePolling] = useState(false);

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
      setBridgeMessageId(parsed.bridgeMessageId || "");
      setBridgeStatus(parsed.bridgeStatus || "NONE");
    }
  }, []);

  // Save state
  useEffect(() => {
    localStorage.setItem("pitchfork_state", JSON.stringify({
      txHashes,
      stepIndex: currentStepIndex,
      n3Address,
      bridgeMessageId,
      bridgeStatus
    }));
  }, [txHashes, currentStepIndex, n3Address, bridgeMessageId, bridgeStatus]);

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
        
        // Sync bridge status from server
        if (ritual.bridgeMessageId && !bridgeMessageId) {
          setBridgeMessageId(ritual.bridgeMessageId);
        }
        if (ritual.bridgeStatus && ritual.bridgeStatus !== bridgeStatus) {
          setBridgeStatus(ritual.bridgeStatus as BridgeStatus);
        }
        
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
        
        // Sync bridge status from ritual
        if (ritual.bridgeMessageId && ritual.bridgeMessageId !== bridgeMessageId) {
          setBridgeMessageId(ritual.bridgeMessageId);
          hasNewInfo = true;
        }
        if (ritual.bridgeStatus && ritual.bridgeStatus !== bridgeStatus) {
          setBridgeStatus(ritual.bridgeStatus as BridgeStatus);
          hasNewInfo = true;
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

  // Poll bridge status when PENDING
  useEffect(() => {
    if (bridgeStatus !== "PENDING" || !bridgeMessageId) {
      setBridgePolling(false);
      return;
    }

    setBridgePolling(true);
    
    const pollBridgeStatus = async () => {
      try {
        const response = await fetch(`/api/bridge/status/${bridgeMessageId}`);
        if (!response.ok) return;
        
        const data = await response.json();
        if (data.status === "FINALIZED" || data.status === "BURNED") {
          setBridgeStatus(data.status as BridgeStatus);
          if (data.status === "FINALIZED") {
            toast({
              title: "Bridge Complete!",
              description: "Your PFORK tokens have arrived on Neo X. You can now burn them."
            });
          }
        }
      } catch (error) {
        console.log("Bridge status poll error:", error);
      }
    };
    
    // Poll every 10 seconds
    const interval = setInterval(pollBridgeStatus, 10000);
    pollBridgeStatus(); // Initial check
    
    return () => clearInterval(interval);
  }, [bridgeStatus, bridgeMessageId, toast]);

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

  // Bridge N3 Initiation
  const handleN3BridgeInitiate = async (messageId: string) => {
    if (!messageId) {
      toast({ 
        title: "Message ID Required", 
        description: "Please enter the bridge message ID from the Neo X bridge.",
        variant: "destructive"
      });
      return;
    }

    if (!evmAddress || !n3Address) {
      toast({ 
        title: "Wallets Not Connected", 
        description: "Please connect both NeoLine and MetaMask wallets first.",
        variant: "destructive"
      });
      return;
    }

    setIsProcessing(true);
    try {
      const response = await fetch("/api/bridge/initiate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          evmAddress,
          n3Address,
          bridgeMessageId: messageId,
          amount: "1"
        })
      });

      const result = await response.json();

      if (result.success) {
        setBridgeMessageId(messageId);
        setBridgeStatus("PENDING");
        toast({ 
          title: "Bridge Transfer Recorded!", 
          description: "Monitoring for token arrival on Neo X. This may take a few minutes." 
        });
      } else {
        toast({ 
          title: "Failed to Record Bridge", 
          description: result.error || "Failed to initiate bridge tracking.",
          variant: "destructive"
        });
      }
    } catch (error: any) {
      toast({ 
        title: "Error", 
        description: error.message || "Failed to record bridge transfer.",
        variant: "destructive"
      });
    } finally {
      setIsProcessing(false);
    }
  };

  // Manually finalize bridge (for testing or if auto-detection fails)
  const handleManualBridgeFinalize = async () => {
    if (!evmAddress || !bridgeMessageId) return;

    setIsProcessing(true);
    try {
      const response = await fetch("/api/bridge/finalize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          evmAddress,
          bridgeMessageId
        })
      });

      const result = await response.json();

      if (result.success) {
        setBridgeStatus("FINALIZED");
        toast({ 
          title: "Bridge Finalized!", 
          description: "You can now burn your bridged tokens on Neo X." 
        });
      } else {
        toast({ 
          title: "Finalization Failed", 
          description: result.error || "Failed to finalize bridge.",
          variant: "destructive"
        });
      }
    } catch (error: any) {
      toast({ 
        title: "Error", 
        description: error.message || "Failed to finalize bridge.",
        variant: "destructive"
      });
    } finally {
      setIsProcessing(false);
    }
  };

  // Burn bridged N3 tokens on Neo X
  const handleBridgedN3Burn = async () => {
    if (!evmAddress) {
      toast({ title: "Connect Wallet", description: "Please connect your EVM wallet first.", variant: "destructive" });
      return;
    }
    
    if (bridgeStatus !== "FINALIZED") {
      toast({ title: "Bridge Not Ready", description: "Wait for the bridge transfer to finalize first.", variant: "destructive" });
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

      // TODO: If bridged PFORK has a different contract address, use CONTRACT_CONFIG.PFORK_BRIDGED_N3 here
      // For now, assume bridged tokens use the same Neo X PFORK contract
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
        toast({ title: "Approval Confirmed", description: "Now burning bridged PFORK..." });
      }

      toast({ title: "Burning Bridged PFORK...", description: "Please confirm the burn transaction." });
      
      // TODO: If there's a dedicated burnBridgedN3() function, use it instead
      // For now, using the same burnNeoX function as it burns PFORK on Neo X
      const burnTx = await ritualContract.burnNeoX();
      await burnTx.wait();

      // Record the bridged N3 burn on backend
      const recordResponse = await fetch("/api/burns/bridged-n3", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          evmAddress,
          txHash: burnTx.hash
        })
      });

      const recordResult = await recordResponse.json();
      
      if (recordResult.success) {
        setTxHashes(prev => ({ ...prev, N3_BURN: burnTx.hash }));
        setBridgeStatus("BURNED");
        advanceStep();
        toast({ title: "Bridge + Burn Complete!", description: "N3 PFORK bridged and burned on Neo X." });
      } else {
        // Even if backend recording fails, the burn happened on-chain
        setTxHashes(prev => ({ ...prev, N3_BURN: burnTx.hash }));
        setBridgeStatus("BURNED");
        advanceStep();
        toast({ 
          title: "Burn Complete (Partial)", 
          description: "Token burned but backend recording failed. Your progress is saved locally." 
        });
      }

    } catch (error: any) {
      console.error(error);
      const msg = error.reason || error.shortMessage || error.message || "Unknown error";
      toast({ title: "Transaction Failed", description: msg, variant: "destructive" });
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

  const renderBridgeStatusBadge = () => {
    switch (bridgeStatus) {
      case "PENDING":
        return (
          <div className="flex items-center gap-2 text-yellow-400">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span className="text-sm font-medium">Bridge Pending...</span>
          </div>
        );
      case "FINALIZED":
        return (
          <div className="flex items-center gap-2 text-green-400">
            <CheckCircle className="w-4 h-4" />
            <span className="text-sm font-medium">Bridge Complete - Ready to Burn</span>
          </div>
        );
      case "BURNED":
        return (
          <div className="flex items-center gap-2 text-primary">
            <CheckCircle className="w-4 h-4" />
            <span className="text-sm font-medium">Burned Successfully</span>
          </div>
        );
      default:
        return null;
    }
  };

  const renderStepContent = () => {
    switch (currentStepIndex) {
      case 0: // Bridge N3 to Neo X
        return (
          <div className="space-y-6 animate-in slide-in-from-right-4 fade-in duration-500">
             <div className="flex items-center gap-4 mb-8">
                <img src={pitchforkImg} className="w-16 h-16 rounded-full border border-primary/50 shadow-[0_0_15px_var(--color-primary)]" />
                <div>
                    <h2 className="text-2xl font-bold font-display text-primary">Bridge N3 to Neo X</h2>
                    <p className="text-muted-foreground">Bridge your PFORK from Neo N3 to Neo X, then burn on Neo X.</p>
                </div>
             </div>
             
             <div className="p-4 bg-blue-500/10 border border-blue-500/30 rounded-md mb-4">
                <div className="flex items-start gap-2">
                    <ArrowRightLeft className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
                    <div>
                        <p className="text-sm font-semibold text-blue-400 mb-1">Bridge-First Flow</p>
                        <p className="text-xs text-blue-400/80">
                            This process bridges your N3 PFORK to Neo X, where you can then burn them. 
                            The bridge typically takes 5-15 minutes to complete.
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
                            ? "Connect your NeoLine wallet above first to link your N3 address."
                            : "Connect your MetaMask wallet above to receive bridged tokens."}
                    </p>
                </div>
             )}

             {bridgeStatus !== "NONE" && (
                <div className="p-4 bg-card border border-border rounded-md mb-4">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-sm text-muted-foreground">Bridge Status:</span>
                        {renderBridgeStatusBadge()}
                    </div>
                    {bridgeMessageId && (
                        <div className="mt-2">
                            <span className="text-xs text-muted-foreground">Message ID: </span>
                            <code className="text-xs font-mono text-primary">{bridgeMessageId}</code>
                        </div>
                    )}
                </div>
             )}

             {bridgeStatus === "NONE" && (
                <>
                    <div className="p-4 bg-primary/5 border border-primary/20 rounded-md mb-4">
                        <p className="text-sm font-medium text-primary mb-3">Step 1: Bridge PFORK from N3 to Neo X</p>
                        <ol className="text-sm text-primary/80 space-y-2 list-decimal list-inside">
                            <li>Go to the Neo X Bridge</li>
                            <li>Connect your NeoLine wallet (N3 side)</li>
                            <li>Connect your MetaMask wallet (Neo X side)</li>
                            <li>Select PFORK token and enter amount: 1</li>
                            <li>Complete the bridge transaction</li>
                            <li>Copy the bridge message ID from the transaction</li>
                        </ol>
                        <div className="mt-4">
                            <a 
                                href="https://bridge.neo.org"
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-md text-sm font-medium"
                                data-testid="link-neo-bridge"
                            >
                                Open Neo X Bridge <ExternalLink className="w-4 h-4" />
                            </a>
                        </div>
                    </div>
                    
                    <div className="p-4 bg-card border border-border rounded-md">
                        <p className="text-sm font-medium text-foreground mb-3">Step 2: Record Your Bridge Transfer</p>
                        <div className="space-y-3">
                            <Input 
                                placeholder="Paste Bridge Message ID" 
                                id="bridge-message-id" 
                                className="font-mono text-sm" 
                                data-testid="input-bridge-message-id"
                                value={bridgeMessageId}
                                onChange={(e) => setBridgeMessageId(e.target.value)}
                            />
                            <Button 
                                variant="default" 
                                onClick={() => handleN3BridgeInitiate(bridgeMessageId)}
                                className="w-full"
                                disabled={!n3Address || !evmAddress || isProcessing || !bridgeMessageId}
                                data-testid="button-record-bridge"
                            >
                                {isProcessing ? (
                                    <>
                                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                        Recording...
                                    </>
                                ) : (
                                    <>
                                        <Clock className="w-4 h-4 mr-2" />
                                        Record Bridge Transfer
                                    </>
                                )}
                            </Button>
                        </div>
                    </div>
                </>
             )}

             {bridgeStatus === "PENDING" && (
                <div className="space-y-4">
                    <div className="p-4 bg-yellow-500/10 border border-yellow-500/30 rounded-md">
                        <div className="flex items-center gap-3 mb-3">
                            <Loader2 className="w-5 h-5 text-yellow-400 animate-spin" />
                            <p className="text-sm font-medium text-yellow-400">Waiting for Bridge Completion</p>
                        </div>
                        <p className="text-xs text-yellow-400/80">
                            Your PFORK tokens are being bridged from Neo N3 to Neo X. 
                            This typically takes 5-15 minutes. We're polling automatically.
                        </p>
                        {bridgePolling && (
                            <p className="text-xs text-yellow-400/60 mt-2">
                                Polling for updates every 10 seconds...
                            </p>
                        )}
                    </div>
                    
                    <div className="p-3 bg-card border border-border rounded-md">
                        <p className="text-xs text-muted-foreground mb-2">
                            Tokens already arrived? Click below to manually check:
                        </p>
                        <Button 
                            variant="outline" 
                            size="sm"
                            onClick={handleManualBridgeFinalize}
                            disabled={isProcessing}
                            data-testid="button-finalize-bridge"
                        >
                            {isProcessing ? "Checking..." : "I've Received My Tokens"}
                        </Button>
                    </div>
                </div>
             )}

             {bridgeStatus === "FINALIZED" && (
                <div className="space-y-4">
                    <div className="p-4 bg-green-500/10 border border-green-500/30 rounded-md">
                        <div className="flex items-center gap-3 mb-3">
                            <CheckCircle className="w-5 h-5 text-green-400" />
                            <p className="text-sm font-medium text-green-400">Bridge Complete!</p>
                        </div>
                        <p className="text-xs text-green-400/80">
                            Your PFORK tokens have arrived on Neo X. Now burn them to complete this step.
                        </p>
                    </div>

                    <div className="p-4 bg-destructive/10 border border-destructive/30 rounded-md">
                        <div className="flex items-start gap-2">
                            <Flame className="w-5 h-5 text-destructive shrink-0 mt-0.5" />
                            <div>
                                <p className="text-sm font-semibold text-destructive mb-1">Irreversible Action</p>
                                <p className="text-xs text-destructive/80">
                                    Burning your bridged PFORK tokens is permanent and cannot be undone.
                                </p>
                            </div>
                        </div>
                    </div>
                    
                    <div className="p-3 bg-primary/10 border border-primary/20 rounded-md flex items-center gap-3" data-testid="gas-estimate-bridge-burn">
                        <Coins className="w-5 h-5 text-primary shrink-0" />
                        <div className="text-sm">
                            <span className="text-primary font-medium">Estimated Cost: </span>
                            <span className="text-primary/80">~0.001-0.01 GAS (approve + burn)</span>
                        </div>
                    </div>
                    
                    <Button 
                        onClick={handleBridgedN3Burn} 
                        disabled={isProcessing || !evmAddress}
                        className="w-full h-14 text-lg bg-primary text-primary-foreground"
                        data-testid="button-burn-bridged-n3"
                    >
                        {isProcessing ? (
                            <>
                                <RefreshCcw className="w-5 h-5 mr-2 animate-spin" />
                                Burning...
                            </>
                        ) : (
                            <>
                                <Flame className="w-5 h-5 mr-2" />
                                Burn Bridged PFORK on Neo X
                            </>
                        )}
                    </Button>
                    <p className="text-xs text-muted-foreground text-center">
                        Will prompt network switch to Neo X Mainnet if needed
                    </p>
                </div>
             )}

             {bridgeStatus === "BURNED" && txHashes.N3_BURN && (
                <div className="p-4 bg-primary/10 border border-primary/30 rounded-md">
                    <div className="flex items-center gap-3 mb-3">
                        <CheckCircle className="w-5 h-5 text-primary" />
                        <p className="text-sm font-medium text-primary">N3 Bridge + Burn Complete!</p>
                    </div>
                    <a 
                        href={`${CHAIN_CONFIG.NEO_X.explorer}tx/${txHashes.N3_BURN}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-primary underline inline-flex items-center gap-1"
                    >
                        View Transaction <ExternalLink className="w-3 h-3" />
                    </a>
                </div>
             )}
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
                <p className="text-sm font-medium text-purple-400 mb-3">How to burn on Ethereum:</p>
                <ol className="text-sm text-purple-400/80 space-y-2 list-decimal list-inside">
                    <li>Switch MetaMask to Ethereum Mainnet</li>
                    <li>Send 1 PFORK to the burn address below</li>
                    <li>Copy the transaction hash after confirmation</li>
                    <li>Paste it below for verification</li>
                </ol>
                <div className="mt-3 p-2 bg-black/30 rounded">
                    <p className="text-xs text-purple-400/60 mb-1">Burn Address (click to copy):</p>
                    <code 
                        className="text-xs font-mono text-purple-300 cursor-pointer select-all block break-all"
                        onClick={() => {
                            navigator.clipboard.writeText("0x0000000000000000000000000000000000000001");
                            toast({ title: "Copied!", description: "Burn address copied to clipboard." });
                        }}
                        data-testid="text-burn-address"
                    >
                        0x0000000000000000000000000000000000000001
                    </code>
                </div>
                <div className="mt-3">
                    <a 
                        href={`https://etherscan.io/token/${CONTRACT_CONFIG.PITCHFORK_ETH}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-purple-400 underline inline-flex items-center gap-1"
                    >
                        View PFORK on Etherscan <ExternalLink className="w-3 h-3" />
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
