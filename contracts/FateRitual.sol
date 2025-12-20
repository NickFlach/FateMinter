// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/ERC20Burnable.sol";

/**
 * @title Fate Ritual Contract
 * @notice Orchestrates the cross-chain Pitchfork burning ritual and FATE minting
 * @dev Deployed on Neo X Mainnet
 * 
 * The ritual requires:
 * 1. Burning 1 PFORK on Neo N3 (verified via Message Bridge)
 * 2. Burning 1 PFORK on Neo X (direct contract call)
 * 3. Burning 1 PFORK on Ethereum (verified via oracle/bridge)
 * 4. Paying 1 NEO toll to treasury (N3 or Neo X)
 * 
 * Upon completion, 1 FATE is minted to the participant.
 */

interface IFateToken {
    function forge(address recipient) external;
}

interface IMessageBridge {
    function verifyN3Message(bytes32 messageHash, bytes calldata proof) external view returns (bool);
}

contract FateRitual is Ownable, ReentrancyGuard {
    /// @notice The FATE token contract
    IFateToken public fateToken;
    
    /// @notice Treasury address for NEO toll payments
    address public treasury;
    
    /// @notice PFORK token on Neo X
    ERC20Burnable public pforkNeoX;
    
    /// @notice Message Bridge for cross-chain verification
    IMessageBridge public messageBridge;
    
    /// @notice Required toll in NEO (wei representation)
    uint256 public constant TOLL_AMOUNT = 1 ether; // 1 NEO = 1e18 wei
    
    /// @notice Trusted verifier addresses for off-chain burn proofs
    mapping(address => bool) public trustedVerifiers;

    /// @notice Ritual state for each participant
    struct RitualState {
        bool n3Burned;
        bool neoXBurned;
        bool ethBurned;
        bool tollPaid;
        bool completed;
        bytes32 n3TxHash;
        bytes32 ethTxHash;
    }
    
    /// @notice Mapping of participant address to their ritual state
    mapping(address => RitualState) public rituals;
    
    /// @notice Track used transaction hashes to prevent replay
    mapping(bytes32 => bool) public usedTxHashes;

    /// @notice Statistics
    uint256 public totalN3Burns;
    uint256 public totalNeoXBurns;
    uint256 public totalEthBurns;
    uint256 public totalTollsCollected;
    uint256 public totalRitualsCompleted;

    // Events
    event N3BurnVerified(address indexed participant, bytes32 txHash);
    event NeoXBurnExecuted(address indexed participant, uint256 amount);
    event EthBurnVerified(address indexed participant, bytes32 txHash);
    event TollPaid(address indexed participant, uint256 amount);
    event RitualCompleted(address indexed participant, uint256 ritualNumber);
    event TreasuryUpdated(address indexed oldTreasury, address indexed newTreasury);
    event VerifierUpdated(address indexed verifier, bool trusted);

    // Errors
    error AlreadyBurned();
    error AlreadyPaid();
    error AlreadyCompleted();
    error TxHashUsed();
    error InvalidProof();
    error InsufficientToll();
    error RitualIncomplete();
    error TransferFailed();
    error ZeroAddress();
    error NotTrustedVerifier();

    constructor(
        address _fateToken,
        address _treasury,
        address _pforkNeoX
    ) Ownable(msg.sender) {
        if (_fateToken == address(0) || _treasury == address(0) || _pforkNeoX == address(0)) {
            revert ZeroAddress();
        }
        fateToken = IFateToken(_fateToken);
        treasury = _treasury;
        pforkNeoX = ERC20Burnable(_pforkNeoX);
    }

    // ============ Verifier Management ============

    /**
     * @notice Add or remove a trusted verifier
     * @param verifier Address of the verifier
     * @param trusted Whether the verifier is trusted
     */
    function setTrustedVerifier(address verifier, bool trusted) external onlyOwner {
        trustedVerifiers[verifier] = trusted;
        emit VerifierUpdated(verifier, trusted);
    }

    /**
     * @notice Update the treasury address
     * @param _treasury New treasury address
     */
    function setTreasury(address _treasury) external onlyOwner {
        if (_treasury == address(0)) revert ZeroAddress();
        address oldTreasury = treasury;
        treasury = _treasury;
        emit TreasuryUpdated(oldTreasury, _treasury);
    }

    /**
     * @notice Set the Message Bridge contract
     * @param _bridge Address of the Message Bridge
     */
    function setMessageBridge(address _bridge) external onlyOwner {
        messageBridge = IMessageBridge(_bridge);
    }

    // ============ Burn Verification ============

    /**
     * @notice Verify and record N3 PFORK burn (called by trusted verifier or via bridge)
     * @param participant Address of the ritual participant
     * @param n3TxHash Transaction hash of the N3 burn
     * @param proof Proof data from Message Bridge (if using bridge verification)
     */
    function verifyN3Burn(
        address participant,
        bytes32 n3TxHash,
        bytes calldata proof
    ) external {
        RitualState storage state = rituals[participant];
        
        if (state.n3Burned) revert AlreadyBurned();
        if (usedTxHashes[n3TxHash]) revert TxHashUsed();
        
        // Verify via trusted verifier or message bridge
        if (!trustedVerifiers[msg.sender]) {
            if (address(messageBridge) != address(0)) {
                if (!messageBridge.verifyN3Message(n3TxHash, proof)) {
                    revert InvalidProof();
                }
            } else {
                revert NotTrustedVerifier();
            }
        }
        
        state.n3Burned = true;
        state.n3TxHash = n3TxHash;
        usedTxHashes[n3TxHash] = true;
        totalN3Burns++;
        
        emit N3BurnVerified(participant, n3TxHash);
        _checkAndComplete(participant);
    }

    /**
     * @notice Burn PFORK on Neo X (direct call)
     * @dev Requires approval of PFORK tokens to this contract
     */
    function burnNeoX() external nonReentrant {
        RitualState storage state = rituals[msg.sender];
        
        if (state.neoXBurned) revert AlreadyBurned();
        
        // Burn 1 PFORK (assuming 18 decimals)
        uint256 burnAmount = 1 * 10**18;
        pforkNeoX.burnFrom(msg.sender, burnAmount);
        
        state.neoXBurned = true;
        totalNeoXBurns++;
        
        emit NeoXBurnExecuted(msg.sender, burnAmount);
        _checkAndComplete(msg.sender);
    }

    /**
     * @notice Verify and record Ethereum PFORK burn
     * @param participant Address of the ritual participant
     * @param ethTxHash Transaction hash of the Ethereum burn
     */
    function verifyEthBurn(
        address participant,
        bytes32 ethTxHash
    ) external {
        if (!trustedVerifiers[msg.sender]) revert NotTrustedVerifier();
        
        RitualState storage state = rituals[participant];
        
        if (state.ethBurned) revert AlreadyBurned();
        if (usedTxHashes[ethTxHash]) revert TxHashUsed();
        
        state.ethBurned = true;
        state.ethTxHash = ethTxHash;
        usedTxHashes[ethTxHash] = true;
        totalEthBurns++;
        
        emit EthBurnVerified(participant, ethTxHash);
        _checkAndComplete(participant);
    }

    // ============ Toll Payment ============

    /**
     * @notice Pay the 1 NEO toll (on Neo X)
     * @dev NEO is the native token on Neo X, send via msg.value
     */
    function payToll() external payable nonReentrant {
        RitualState storage state = rituals[msg.sender];
        
        if (state.tollPaid) revert AlreadyPaid();
        if (msg.value < TOLL_AMOUNT) revert InsufficientToll();
        
        // Transfer to treasury
        (bool success, ) = treasury.call{value: msg.value}("");
        if (!success) revert TransferFailed();
        
        state.tollPaid = true;
        totalTollsCollected++;
        
        emit TollPaid(msg.sender, msg.value);
        _checkAndComplete(msg.sender);
    }

    /**
     * @notice Record N3 toll payment (verified by trusted verifier)
     * @param participant Address of the participant
     * @param n3TxHash Transaction hash of the N3 payment
     */
    function verifyN3TollPayment(
        address participant,
        bytes32 n3TxHash
    ) external {
        if (!trustedVerifiers[msg.sender]) revert NotTrustedVerifier();
        
        RitualState storage state = rituals[participant];
        
        if (state.tollPaid) revert AlreadyPaid();
        if (usedTxHashes[n3TxHash]) revert TxHashUsed();
        
        state.tollPaid = true;
        usedTxHashes[n3TxHash] = true;
        totalTollsCollected++;
        
        emit TollPaid(participant, TOLL_AMOUNT);
        _checkAndComplete(participant);
    }

    // ============ Internal Functions ============

    /**
     * @notice Check if all requirements are met and complete the ritual
     * @param participant Address of the participant
     */
    function _checkAndComplete(address participant) internal {
        RitualState storage state = rituals[participant];
        
        if (state.completed) return;
        
        // Check all requirements
        if (state.n3Burned && state.neoXBurned && state.ethBurned && state.tollPaid) {
            state.completed = true;
            totalRitualsCompleted++;
            
            // Mint FATE
            fateToken.forge(participant);
            
            emit RitualCompleted(participant, totalRitualsCompleted);
        }
    }

    // ============ View Functions ============

    /**
     * @notice Get the ritual state for a participant
     * @param participant Address to check
     * @return RitualState struct with current progress
     */
    function getRitualState(address participant) external view returns (RitualState memory) {
        return rituals[participant];
    }

    /**
     * @notice Check if a participant has completed the ritual
     * @param participant Address to check
     * @return True if ritual is complete
     */
    function isRitualComplete(address participant) external view returns (bool) {
        return rituals[participant].completed;
    }

    /**
     * @notice Get global statistics
     * @return n3Burns Total N3 burns verified
     * @return neoXBurns Total Neo X burns executed
     * @return ethBurns Total Ethereum burns verified
     * @return tolls Total tolls collected
     * @return completed Total rituals completed
     */
    function getStats() external view returns (
        uint256 n3Burns,
        uint256 neoXBurns,
        uint256 ethBurns,
        uint256 tolls,
        uint256 completed
    ) {
        return (
            totalN3Burns,
            totalNeoXBurns,
            totalEthBurns,
            totalTollsCollected,
            totalRitualsCompleted
        );
    }
}
