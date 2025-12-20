// NeoLine Wallet Integration Types and Utilities

export interface NeoLineN3 {
  getAccount: () => Promise<{ address: string; label?: string }>;
  getPublicKey: () => Promise<{ address: string; publicKey: string }>;
  getNetworks: () => Promise<{ networks: string[]; defaultNetwork: string }>;
  invokeRead: (params: InvokeReadParams) => Promise<any>;
  invoke: (params: InvokeParams) => Promise<InvokeResult>;
  invokeMultiple: (params: InvokeMultipleParams) => Promise<InvokeResult>;
  send: (params: SendParams) => Promise<SendResult>;
  signMessage: (params: { message: string }) => Promise<{ publicKey: string; data: string; salt: string; message: string }>;
}

export interface InvokeReadParams {
  scriptHash: string;
  operation: string;
  args: any[];
  signers?: any[];
}

export interface InvokeParams {
  scriptHash: string;
  operation: string;
  args: any[];
  fee?: string;
  extraSystemFee?: string;
  broadcastOverride?: boolean;
  signers?: any[];
}

export interface InvokeMultipleParams {
  invokeArgs: InvokeParams[];
  fee?: string;
  extraSystemFee?: string;
  broadcastOverride?: boolean;
  signers?: any[];
}

export interface InvokeResult {
  txid: string;
  nodeUrl?: string;
  signedTx?: string;
}

export interface SendParams {
  fromAddress: string;
  toAddress: string;
  asset: string; // "NEO" or "GAS" or script hash
  amount: string;
  fee?: string;
  broadcastOverride?: boolean;
}

export interface SendResult {
  txid: string;
  nodeUrl?: string;
}

// Check if NeoLine is available
export function isNeoLineAvailable(): boolean {
  return typeof window !== 'undefined' && 
         typeof (window as any).NEOLine !== 'undefined';
}

// Get NeoLine N3 instance
export async function getNeoLineN3(): Promise<NeoLineN3 | null> {
  if (!isNeoLineAvailable()) {
    return null;
  }
  
  try {
    const neolineN3 = new (window as any).NEOLine.N3.Provider();
    return neolineN3 as NeoLineN3;
  } catch (e) {
    console.error("Failed to initialize NeoLine N3:", e);
    return null;
  }
}

// Wait for NeoLine to be ready
export function waitForNeoLine(timeout = 5000): Promise<boolean> {
  return new Promise((resolve) => {
    if (isNeoLineAvailable()) {
      resolve(true);
      return;
    }
    
    const startTime = Date.now();
    const checkInterval = setInterval(() => {
      if (isNeoLineAvailable()) {
        clearInterval(checkInterval);
        resolve(true);
      } else if (Date.now() - startTime >= timeout) {
        clearInterval(checkInterval);
        resolve(false);
      }
    }, 100);
  });
}

// N3 Contract Addresses
export const N3_CONTRACTS = {
  NEO: "0xef4073a0f2b305a38ec4050e4d3d28bc40ea63f5",
  GAS: "0xd2a4cff31913016155e38e474a2c06d08be276cf",
  PFORK: "0x6f6b80ba2c1c24f16c971c6ae0d30b260d06dbbe",
};

// Burn PFORK on N3
export async function burnPforkN3(neoline: NeoLineN3, amount: string = "1"): Promise<string> {
  const account = await neoline.getAccount();
  
  // Call the burn operation on PFORK contract
  const result = await neoline.invoke({
    scriptHash: N3_CONTRACTS.PFORK,
    operation: "burn",
    args: [
      { type: "Address", value: account.address },
      { type: "Integer", value: amount }
    ],
    signers: [
      {
        account: account.address,
        scopes: 1 // CalledByEntry
      }
    ]
  });
  
  return result.txid;
}

// Send NEO as toll payment
export async function sendNeoToll(neoline: NeoLineN3, toAddress: string, amount: string = "1"): Promise<string> {
  const account = await neoline.getAccount();
  
  const result = await neoline.send({
    fromAddress: account.address,
    toAddress: toAddress,
    asset: "NEO",
    amount: amount
  });
  
  return result.txid;
}
