// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import "@openzeppelin/contracts/utils/cryptography/MessageHashUtils.sol";

/**
 * @title Neo Message Bridge
 * @notice Verifies Neo N3 transaction proofs on Neo X (EVM)
 * @dev Implements the IMessageBridge interface expected by FateRitual
 * 
 * This contract provides verification of N3 burn transactions through:
 * 1. Multi-signature validator attestation (primary method)
 * 2. Direct proof submission from authorized relayers
 * 
 * The bridge uses a threshold signature scheme where a configurable
 * number of validators must attest to a message for it to be valid.
 * 
 * Future versions can integrate with the official Neo X Message Bridge
 * infrastructure for fully decentralized verification.
 */
contract NeoMessageBridge is Ownable {
    using ECDSA for bytes32;
    using MessageHashUtils for bytes32;

    // Validator management
    mapping(address => bool) public validators;
    address[] public validatorList;
    uint256 public validatorThreshold;

    // Authorized relayers (can submit proofs)
    mapping(address => bool) public authorizedRelayers;

    // Verified message storage
    mapping(bytes32 => bool) public verifiedMessages;
    mapping(bytes32 => uint256) public messageTimestamps;
    
    // N3 transaction data storage for auditing
    struct N3TxRecord {
        bytes32 messageHash;
        bytes data;
        address submitter;
        uint256 timestamp;
    }
    mapping(bytes32 => N3TxRecord) public txRecords;

    // N3 contract hashes for verification context
    bytes32 public pforkN3ContractHash;

    // Pause state
    bool public paused;

    // Events
    event ValidatorAdded(address indexed validator);
    event ValidatorRemoved(address indexed validator);
    event ThresholdUpdated(uint256 oldThreshold, uint256 newThreshold);
    event RelayerUpdated(address indexed relayer, bool authorized);
    event MessageVerified(bytes32 indexed messageHash, address indexed submitter, uint256 timestamp);
    event MessageRevoked(bytes32 indexed messageHash);
    event PforkContractUpdated(bytes32 oldHash, bytes32 newHash);
    event Paused(address account);
    event Unpaused(address account);

    // Errors
    error NotValidator();
    error NotRelayer();
    error AlreadyValidator();
    error NotEnoughValidators();
    error InvalidThreshold();
    error MessageAlreadyVerified();
    error InvalidSignatureCount();
    error DuplicateSignature();
    error InvalidProofFormat();
    error ContractPaused();
    error ZeroAddress();

    modifier whenNotPaused() {
        if (paused) revert ContractPaused();
        _;
    }

    modifier onlyRelayer() {
        if (!authorizedRelayers[msg.sender]) revert NotRelayer();
        _;
    }

    constructor(uint256 _threshold) Ownable(msg.sender) {
        if (_threshold == 0) revert InvalidThreshold();
        validatorThreshold = _threshold;
    }

    // ========================
    // IMessageBridge Interface
    // ========================

    /**
     * @notice Verify an N3 message/transaction proof
     * @param messageHash The hash of the N3 transaction or message
     * @param proof Encoded proof data (validator signatures or relayer attestation)
     * @return bool True if the message is verified
     * 
     * Proof format options:
     * 1. Empty proof (0x): Check if message was pre-verified by relayer
     * 2. Packed signatures: Multi-sig validation from validators
     */
    function verifyN3Message(bytes32 messageHash, bytes calldata proof) external view returns (bool) {
        if (paused) return false;
        
        // If message was already verified by a relayer, return true
        if (verifiedMessages[messageHash]) {
            return true;
        }

        // If proof is empty, message must have been pre-verified
        if (proof.length == 0) {
            return false;
        }

        // Attempt to verify via validator signatures
        return _verifyValidatorSignatures(messageHash, proof);
    }

    /**
     * @notice Submit a verified message (relayer-only)
     * @param messageHash The N3 transaction hash
     * @param n3TxData Transaction data for audit trail (from, amount, txHash encoded)
     */
    function submitVerifiedMessage(
        bytes32 messageHash,
        bytes calldata n3TxData
    ) external whenNotPaused onlyRelayer {
        if (verifiedMessages[messageHash]) revert MessageAlreadyVerified();
        if (n3TxData.length == 0) revert InvalidProofFormat();
        
        verifiedMessages[messageHash] = true;
        messageTimestamps[messageHash] = block.timestamp;
        
        // Store transaction data for auditing
        txRecords[messageHash] = N3TxRecord({
            messageHash: messageHash,
            data: n3TxData,
            submitter: msg.sender,
            timestamp: block.timestamp
        });
        
        emit MessageVerified(messageHash, msg.sender, block.timestamp);
    }

    /**
     * @notice Submit a message with validator signatures
     * @param messageHash The N3 transaction hash
     * @param signatures Packed validator signatures
     */
    function submitWithSignatures(
        bytes32 messageHash,
        bytes calldata signatures
    ) external whenNotPaused {
        if (verifiedMessages[messageHash]) revert MessageAlreadyVerified();
        
        if (!_verifyValidatorSignatures(messageHash, signatures)) {
            revert InvalidSignatureCount();
        }
        
        verifiedMessages[messageHash] = true;
        messageTimestamps[messageHash] = block.timestamp;
        
        emit MessageVerified(messageHash, msg.sender, block.timestamp);
    }

    /**
     * @notice Check if a message has been verified
     * @param messageHash The message hash to check
     */
    function isMessageVerified(bytes32 messageHash) external view returns (bool) {
        return verifiedMessages[messageHash];
    }

    // ========================
    // Internal Verification
    // ========================

    /**
     * @dev Verify that enough validators have signed the message
     * @param messageHash The message to verify
     * @param signatures Packed signatures (65 bytes each: r, s, v)
     */
    function _verifyValidatorSignatures(
        bytes32 messageHash,
        bytes calldata signatures
    ) internal view returns (bool) {
        if (signatures.length == 0 || signatures.length % 65 != 0) {
            return false;
        }

        uint256 signatureCount = signatures.length / 65;
        if (signatureCount < validatorThreshold) {
            return false;
        }

        // Prepare the signed message hash (EIP-191)
        bytes32 ethSignedHash = messageHash.toEthSignedMessageHash();
        
        // Track unique signers to prevent duplicate signatures
        address[] memory signers = new address[](signatureCount);
        uint256 validSignatures = 0;

        for (uint256 i = 0; i < signatureCount; i++) {
            bytes calldata sig = signatures[i * 65:(i + 1) * 65];
            
            // Extract r, s, v
            bytes32 r;
            bytes32 s;
            uint8 v;
            assembly {
                r := calldataload(sig.offset)
                s := calldataload(add(sig.offset, 32))
                v := byte(0, calldataload(add(sig.offset, 64)))
            }
            
            // Normalize v
            if (v < 27) v += 27;
            
            // Recover signer
            address signer = ecrecover(ethSignedHash, v, r, s);
            
            // Check if signer is a validator
            if (signer != address(0) && validators[signer]) {
                // Check for duplicates
                bool isDuplicate = false;
                for (uint256 j = 0; j < validSignatures; j++) {
                    if (signers[j] == signer) {
                        isDuplicate = true;
                        break;
                    }
                }
                
                if (!isDuplicate) {
                    signers[validSignatures] = signer;
                    validSignatures++;
                }
            }
        }

        return validSignatures >= validatorThreshold;
    }

    // ========================
    // Admin Functions
    // ========================

    function addValidator(address validator) external onlyOwner {
        if (validator == address(0)) revert ZeroAddress();
        if (validators[validator]) revert AlreadyValidator();
        
        validators[validator] = true;
        validatorList.push(validator);
        
        emit ValidatorAdded(validator);
    }

    function removeValidator(address validator) external onlyOwner {
        if (!validators[validator]) revert NotValidator();
        
        validators[validator] = false;
        
        // Remove from list
        for (uint256 i = 0; i < validatorList.length; i++) {
            if (validatorList[i] == validator) {
                validatorList[i] = validatorList[validatorList.length - 1];
                validatorList.pop();
                break;
            }
        }
        
        // Ensure threshold is still valid
        if (validatorList.length < validatorThreshold && validatorList.length > 0) {
            validatorThreshold = validatorList.length;
            emit ThresholdUpdated(validatorThreshold + 1, validatorThreshold);
        }
        
        emit ValidatorRemoved(validator);
    }

    function setThreshold(uint256 newThreshold) external onlyOwner {
        if (newThreshold == 0) revert InvalidThreshold();
        if (newThreshold > validatorList.length) revert NotEnoughValidators();
        
        uint256 oldThreshold = validatorThreshold;
        validatorThreshold = newThreshold;
        
        emit ThresholdUpdated(oldThreshold, newThreshold);
    }

    function setRelayer(address relayer, bool authorized) external onlyOwner {
        if (relayer == address(0)) revert ZeroAddress();
        
        authorizedRelayers[relayer] = authorized;
        
        emit RelayerUpdated(relayer, authorized);
    }

    function setPforkContractHash(bytes32 contractHash) external onlyOwner {
        bytes32 oldHash = pforkN3ContractHash;
        pforkN3ContractHash = contractHash;
        
        emit PforkContractUpdated(oldHash, contractHash);
    }

    function revokeMessage(bytes32 messageHash) external onlyOwner {
        verifiedMessages[messageHash] = false;
        
        emit MessageRevoked(messageHash);
    }

    function pause() external onlyOwner {
        paused = true;
        emit Paused(msg.sender);
    }

    function unpause() external onlyOwner {
        paused = false;
        emit Unpaused(msg.sender);
    }

    // ========================
    // View Functions
    // ========================

    function getValidatorCount() external view returns (uint256) {
        return validatorList.length;
    }

    function getValidators() external view returns (address[] memory) {
        return validatorList;
    }

    function getMessageInfo(bytes32 messageHash) external view returns (
        bool verified,
        uint256 timestamp
    ) {
        return (verifiedMessages[messageHash], messageTimestamps[messageHash]);
    }

    function getTxRecord(bytes32 messageHash) external view returns (
        bytes memory data,
        address submitter,
        uint256 timestamp
    ) {
        N3TxRecord storage record = txRecords[messageHash];
        return (record.data, record.submitter, record.timestamp);
    }
}
