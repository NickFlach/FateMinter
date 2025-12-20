// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import "@openzeppelin/contracts/utils/cryptography/MessageHashUtils.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";

/**
 * @title Fate Ritual Contract (Audited Revision)
 * @notice Orchestrates the cross-chain Pitchfork burning ritual and FATE minting
 * @dev Deployed on Neo X Mainnet
 *
 * Ritual requirements per mint:
 * 1) Burn 1 PFORK on Neo N3 (verified via Message Bridge OR trusted verifier OR bridge-first flow)
 * 2) Burn 1 PFORK on Neo X (direct burnFrom caller)
 * 3) Burn 1 PFORK on Ethereum (verified via trusted verifier)
 * 4) Pay 1 GAS toll to treasury (on Neo X via msg.value OR verified N3 payment)
 *
 * Security notes / changes vs original:
 * - Enforces EXACT toll amount on Neo X
 * - Removes 18-decimal assumption: PFORK burn amount is immutable constructor arg
 * - Namespaces tx hashes by chain to prevent cross-domain replay/collision
 * - Adds pause circuit breaker
 * - Adds participant-consent gating via EIP-191 signature for off-chain verifications
 * - Tracks tolls as AMOUNT (not count); also tracks count separately
 * - Supports bridge-first N3 flow: users can bridge N3 PFORK to Neo X and burn wrapped tokens
 */

interface IFateToken {
    function forge(address recipient) external;
}

interface IMessageBridge {
    function verifyN3Message(bytes32 messageHash, bytes calldata proof) external view returns (bool);
}

contract FateRitual is Ownable, ReentrancyGuard {
    using ECDSA for bytes32;
    using MessageHashUtils for bytes32;

    // =========================
    // Config / Params
    // =========================

    IFateToken public immutable fateToken;
    IERC20 public immutable pforkNeoX;

    /// @notice Bridged N3 PFORK token on Neo X (for bridge-first flow)
    /// @dev Can be zero initially and configured later via setBridgedN3Token
    IERC20 public pforkBridgedN3;

    /// @notice Dead address for "burning" tokens on Neo X (tokens sent here are effectively destroyed)
    /// Note: Ethereum burns use 0x0000000000000000000000000000000000000001 (ecrecover precompile)
    /// because MetaMask blocks sends to 0xdEaD on mainnet, but ETH burns are verified off-chain anyway.
    address public constant BURN_ADDRESS = 0x000000000000000000000000000000000000dEaD;

    /// @notice Treasury address for toll payments
    address public treasury;

    /// @notice Message bridge for N3 -> Neo X verification (optional)
    IMessageBridge public messageBridge;

    /// @notice Required toll in native token (GAS on Neo X). Neo X uses 18 decimals.
    uint256 public constant TOLL_AMOUNT = 1 ether;

    /// @notice Amount of PFORK to burn on Neo X (configured; avoids decimals assumption)
    uint256 public immutable PFORK_BURN_AMOUNT;

    /// @notice Pause flag for emergency response
    bool public paused;

    /// @notice Trusted verifier addresses for off-chain burn/payment attestations (e.g., Ethereum burns, N3 toll)
    mapping(address => bool) public trustedVerifiers;

    /// @notice Per-participant nonces to prevent signature replay across multiple ritual actions
    mapping(address => uint256) public nonces;

    // =========================
    // Ritual State
    // =========================

    struct RitualState {
        bool n3Burned;
        bool neoXBurned;
        bool ethBurned;
        bool tollPaid;
        bool completed;
        bytes32 n3TxHash;
        bytes32 ethTxHash;
        bytes32 n3TollTxHash;
    }

    mapping(address => RitualState) public rituals;

    /// @notice Track used unique tx proofs to prevent replay
    mapping(bytes32 => bool) public usedProofIds;

    // =========================
    // Stats
    // =========================

    uint256 public totalN3Burns;
    uint256 public totalNeoXBurns;
    uint256 public totalEthBurns;

    /// @notice Count of toll payments recorded (both Neo X and N3 verified)
    uint256 public totalTollPayments;

    /// @notice Total toll AMOUNT collected on Neo X (native transfers)
    uint256 public totalTollsCollectedAmount;

    uint256 public totalRitualsCompleted;

    // =========================
    // Events
    // =========================

    event N3BurnVerified(address indexed participant, bytes32 n3TxHash, bytes32 proofId);
    event N3BurnExecuted(address indexed participant, uint256 amount);
    event NeoXBurnExecuted(address indexed participant, uint256 amount);
    event EthBurnVerified(address indexed participant, bytes32 ethTxHash, bytes32 proofId);

    event TollPaidNeoX(address indexed participant, uint256 amount);
    event TollPaidN3Verified(address indexed participant, bytes32 n3TxHash, bytes32 proofId);

    event RitualCompleted(address indexed participant, uint256 ritualNumber);

    event TreasuryUpdated(address indexed oldTreasury, address indexed newTreasury);
    event VerifierUpdated(address indexed verifier, bool trusted);
    event MessageBridgeUpdated(address indexed bridge);
    event BridgedN3TokenUpdated(address indexed oldToken, address indexed newToken);
    event Paused(bool paused);

    // =========================
    // Errors
    // =========================

    error AlreadyBurned();
    error AlreadyPaid();
    error AlreadyCompleted();
    error ProofUsed();
    error InvalidProof();
    error InvalidSignature();
    error WrongTollAmount();
    error TransferFailed();
    error ZeroAddress();
    error ZeroTxHash();
    error NotTrustedVerifier();
    error PausedError();
    error BridgedTokenNotConfigured();

    // =========================
    // Modifiers
    // =========================

    modifier whenNotPaused() {
        if (paused) revert PausedError();
        _;
    }

    // =========================
    // Constructor
    // =========================

    constructor(
        address _fateToken,
        address _treasury,
        address _pforkNeoX,
        address _pforkBridgedN3,
        uint256 _pforkBurnAmount
    ) Ownable(msg.sender) {
        if (_fateToken == address(0) || _treasury == address(0) || _pforkNeoX == address(0)) {
            revert ZeroAddress();
        }
        if (_pforkBurnAmount == 0) revert InvalidProof(); // reuse error to avoid new one; amount must be >0

        fateToken = IFateToken(_fateToken);
        treasury = _treasury;
        pforkNeoX = IERC20(_pforkNeoX);
        PFORK_BURN_AMOUNT = _pforkBurnAmount;

        // Bridged N3 token can be zero initially and configured later
        if (_pforkBridgedN3 != address(0)) {
            pforkBridgedN3 = IERC20(_pforkBridgedN3);
        }
    }

    // =========================
    // Admin
    // =========================

    function setTrustedVerifier(address verifier, bool trusted) external onlyOwner {
        if (verifier == address(0)) revert ZeroAddress();
        trustedVerifiers[verifier] = trusted;
        emit VerifierUpdated(verifier, trusted);
    }

    function setTreasury(address _treasury) external onlyOwner {
        if (_treasury == address(0)) revert ZeroAddress();
        address oldTreasury = treasury;
        treasury = _treasury;
        emit TreasuryUpdated(oldTreasury, _treasury);
    }

    function setMessageBridge(address _bridge) external onlyOwner {
        // allow disabling by setting to 0
        messageBridge = IMessageBridge(_bridge);
        emit MessageBridgeUpdated(_bridge);
    }

    /// @notice Configure the bridged N3 PFORK token address
    /// @param _bridgedN3Token Address of the bridged N3 PFORK token on Neo X
    function setBridgedN3Token(address _bridgedN3Token) external onlyOwner {
        if (_bridgedN3Token == address(0)) revert ZeroAddress();
        address oldToken = address(pforkBridgedN3);
        pforkBridgedN3 = IERC20(_bridgedN3Token);
        emit BridgedN3TokenUpdated(oldToken, _bridgedN3Token);
    }

    function setPaused(bool _paused) external onlyOwner {
        paused = _paused;
        emit Paused(_paused);
    }

    // =========================
    // Participant Consent (Signatures)
    // =========================
    /**
     * @notice Message that participant signs to authorize an off-chain proof submission on their behalf.
     * @dev We include:
     *  - contract address
     *  - participant
     *  - action string
     *  - tx hash
     *  - current nonce
     * This prevents:
     *  - verifier griefing (no consent)
     *  - replay across contracts/chains
     *  - replay across multiple actions
     */
    function _consentDigest(
        address participant,
        string memory action,
        bytes32 txHash
    ) internal view returns (bytes32) {
        return keccak256(
            abi.encodePacked(
                "FateRitualConsent:",
                address(this),
                participant,
                action,
                txHash,
                nonces[participant]
            )
        ).toEthSignedMessageHash();
    }

    function _requireConsent(
        address participant,
        string memory action,
        bytes32 txHash,
        bytes calldata participantSig
    ) internal {
        bytes32 digest = _consentDigest(participant, action, txHash);
        address recovered = digest.recover(participantSig);
        if (recovered != participant) revert InvalidSignature();
        // Consume nonce (one-time consent for this exact action)
        nonces[participant] += 1;
    }

    // =========================
    // Proof Namespacing
    // =========================

    function _proofId(string memory domain, bytes32 txHash) internal pure returns (bytes32) {
        // domain examples: "N3_BURN", "ETH_BURN", "N3_TOLL"
        return keccak256(abi.encodePacked(domain, txHash));
    }

    function _useProof(bytes32 proofId) internal {
        if (usedProofIds[proofId]) revert ProofUsed();
        usedProofIds[proofId] = true;
    }

    // =========================
    // Burn Verification: Neo N3 (Native - for backwards compatibility)
    // =========================

    /**
     * @notice Verify and record N3 PFORK burn (native N3 burn path).
     * @dev Must be submitted by a trusted verifier OR validated via messageBridge.
     *      Additionally requires participant consent signature to prevent griefing.
     *      Kept for backwards compatibility - some users may have already burned on N3 natively.
     *
     * @param participant Ritual participant
     * @param n3TxHash N3 burn transaction hash (as bytes32)
     * @param proof Optional bridge proof bytes if using messageBridge
     * @param participantSig Participant signature authorizing this submission
     */
    function verifyN3Burn(
        address participant,
        bytes32 n3TxHash,
        bytes calldata proof,
        bytes calldata participantSig
    ) external whenNotPaused {
        if (participant == address(0)) revert ZeroAddress();
        if (n3TxHash == bytes32(0)) revert ZeroTxHash();

        RitualState storage state = rituals[participant];
        if (state.n3Burned) revert AlreadyBurned();
        if (state.completed) revert AlreadyCompleted();

        bytes32 pid = _proofId("N3_BURN", n3TxHash);
        _useProof(pid);

        _requireConsent(participant, "N3_BURN", n3TxHash, participantSig);

        // Verify via trusted verifier or message bridge
        if (!trustedVerifiers[msg.sender]) {
            if (address(messageBridge) == address(0)) revert NotTrustedVerifier();
            bool ok = messageBridge.verifyN3Message(n3TxHash, proof);
            if (!ok) revert InvalidProof();
        }

        state.n3Burned = true;
        state.n3TxHash = n3TxHash;
        totalN3Burns += 1;

        emit N3BurnVerified(participant, n3TxHash, pid);
        _checkAndComplete(participant);
    }

    // =========================
    // Burn Execution: Bridged N3 (Bridge-first flow)
    // =========================

    /**
     * @notice Burn bridged N3 PFORK on Neo X (bridge-first flow).
     * @dev Users bridge their N3 PFORK to Neo X first (getting wrapped tokens),
     *      then call this function to burn those wrapped tokens.
     *      Requires prior allowance to this contract for PFORK_BURN_AMOUNT.
     *      Tokens are sent to the BURN_ADDRESS (0x...dEaD) to effectively destroy them.
     */
    function burnBridgedN3() external nonReentrant whenNotPaused {
        if (address(pforkBridgedN3) == address(0)) revert BridgedTokenNotConfigured();

        RitualState storage state = rituals[msg.sender];

        if (state.n3Burned) revert AlreadyBurned();
        if (state.completed) revert AlreadyCompleted();

        bool success = pforkBridgedN3.transferFrom(msg.sender, BURN_ADDRESS, PFORK_BURN_AMOUNT);
        if (!success) revert TransferFailed();

        state.n3Burned = true;
        totalN3Burns += 1;

        emit N3BurnExecuted(msg.sender, PFORK_BURN_AMOUNT);
        _checkAndComplete(msg.sender);
    }

    // =========================
    // Burn Execution: Neo X
    // =========================

    /**
     * @notice Burn PFORK on Neo X (direct call).
     * @dev Requires prior allowance to this contract for PFORK_BURN_AMOUNT.
     *      Tokens are sent to the BURN_ADDRESS (0x...dEaD) to effectively destroy them.
     */
    function burnNeoX() external nonReentrant whenNotPaused {
        RitualState storage state = rituals[msg.sender];

        if (state.neoXBurned) revert AlreadyBurned();
        if (state.completed) revert AlreadyCompleted();

        bool success = pforkNeoX.transferFrom(msg.sender, BURN_ADDRESS, PFORK_BURN_AMOUNT);
        if (!success) revert TransferFailed();

        state.neoXBurned = true;
        totalNeoXBurns += 1;

        emit NeoXBurnExecuted(msg.sender, PFORK_BURN_AMOUNT);
        _checkAndComplete(msg.sender);
    }

    // =========================
    // Burn Verification: Ethereum
    // =========================

    /**
     * @notice Verify and record Ethereum PFORK burn.
     * @dev Must be submitted by a trusted verifier and requires participant consent signature.
     */
    function verifyEthBurn(
        address participant,
        bytes32 ethTxHash,
        bytes calldata participantSig
    ) external whenNotPaused {
        if (!trustedVerifiers[msg.sender]) revert NotTrustedVerifier();
        if (participant == address(0)) revert ZeroAddress();
        if (ethTxHash == bytes32(0)) revert ZeroTxHash();

        RitualState storage state = rituals[participant];

        if (state.ethBurned) revert AlreadyBurned();
        if (state.completed) revert AlreadyCompleted();

        bytes32 pid = _proofId("ETH_BURN", ethTxHash);
        _useProof(pid);

        _requireConsent(participant, "ETH_BURN", ethTxHash, participantSig);

        state.ethBurned = true;
        state.ethTxHash = ethTxHash;
        totalEthBurns += 1;

        emit EthBurnVerified(participant, ethTxHash, pid);
        _checkAndComplete(participant);
    }

    // =========================
    // Toll Payment: Neo X (Native)
    // =========================

    /**
     * @notice Pay the 1 GAS toll on Neo X.
     * @dev Enforces exact toll to prevent accidental overpayment.
     */
    function payToll() external payable nonReentrant whenNotPaused {
        RitualState storage state = rituals[msg.sender];

        if (state.tollPaid) revert AlreadyPaid();
        if (state.completed) revert AlreadyCompleted();
        if (msg.value != TOLL_AMOUNT) revert WrongTollAmount();

        (bool success, ) = treasury.call{value: msg.value}("");
        if (!success) revert TransferFailed();

        state.tollPaid = true;
        totalTollPayments += 1;
        totalTollsCollectedAmount += msg.value;

        emit TollPaidNeoX(msg.sender, msg.value);
        _checkAndComplete(msg.sender);
    }

    // =========================
    // Toll Payment: Neo N3 (Verified)
    // =========================

    /**
     * @notice Record N3 toll payment (verified off-chain by trusted verifier).
     * @dev Requires participant consent signature. Proof assumes verifier has confirmed amount == 1 GAS.
     */
    function verifyN3TollPayment(
        address participant,
        bytes32 n3TxHash,
        bytes calldata participantSig
    ) external whenNotPaused {
        if (!trustedVerifiers[msg.sender]) revert NotTrustedVerifier();
        if (participant == address(0)) revert ZeroAddress();
        if (n3TxHash == bytes32(0)) revert ZeroTxHash();

        RitualState storage state = rituals[participant];

        if (state.tollPaid) revert AlreadyPaid();
        if (state.completed) revert AlreadyCompleted();

        bytes32 pid = _proofId("N3_TOLL", n3TxHash);
        _useProof(pid);

        _requireConsent(participant, "N3_TOLL", n3TxHash, participantSig);

        state.tollPaid = true;
        state.n3TollTxHash = n3TxHash;
        totalTollPayments += 1;

        emit TollPaidN3Verified(participant, n3TxHash, pid);
        _checkAndComplete(participant);
    }

    // =========================
    // Completion
    // =========================

    function _checkAndComplete(address participant) internal {
        RitualState storage state = rituals[participant];
        if (state.completed) return;

        if (state.n3Burned && state.neoXBurned && state.ethBurned && state.tollPaid) {
            state.completed = true;
            totalRitualsCompleted += 1;

            // Mint FATE (assumes FateToken enforces its own mint permissions)
            fateToken.forge(participant);

            emit RitualCompleted(participant, totalRitualsCompleted);
        }
    }

    // =========================
    // Views
    // =========================

    function getRitualState(address participant) external view returns (RitualState memory) {
        return rituals[participant];
    }

    function isRitualComplete(address participant) external view returns (bool) {
        return rituals[participant].completed;
    }

    function getStats() external view returns (
        uint256 n3Burns,
        uint256 neoXBurns,
        uint256 ethBurns,
        uint256 tollPayments,
        uint256 tollAmountCollected,
        uint256 completed
    ) {
        return (
            totalN3Burns,
            totalNeoXBurns,
            totalEthBurns,
            totalTollPayments,
            totalTollsCollectedAmount,
            totalRitualsCompleted
        );
    }

    // =========================
    // Receive / Fallback
    // =========================

    receive() external payable {
        // Prevent accidental sends; require explicit payToll().
        revert WrongTollAmount();
    }
}
