// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title Amor Fati (FATE) Token
 * @notice ERC20 token minted upon completion of the Pitchfork burning ritual
 * @dev No maximum supply - tokens are minted 1:1 upon ritual completion
 * 
 * The FATE token represents proof of passage through the cross-chain burning ritual.
 * Each FATE requires burning Pitchforks on three chains (N3, Neo X, Ethereum) plus
 * a 1 NEO toll payment. Supply is naturally limited by N3's 9M PFORK supply.
 * 
 * Deployed on Neo X Mainnet.
 */
contract FateToken is ERC20, Ownable {
    /// @notice The ritual contract authorized to mint FATE
    address public ritualContract;
    
    /// @notice Total number of rituals completed (FATE minted)
    uint256 public ritualsCompleted;

    /// @notice Emitted when a new FATE is forged
    event FateForged(address indexed recipient, uint256 indexed ritualNumber);
    
    /// @notice Emitted when ritual contract is updated
    event RitualContractUpdated(address indexed oldContract, address indexed newContract);

    error OnlyRitualContract();
    error ZeroAddress();

    modifier onlyRitual() {
        if (msg.sender != ritualContract) revert OnlyRitualContract();
        _;
    }

    constructor() ERC20("Amor Fati", "FATE") Ownable(msg.sender) {}

    /**
     * @notice Set the ritual contract address that can mint FATE
     * @param _ritualContract Address of the FateRitual contract
     */
    function setRitualContract(address _ritualContract) external onlyOwner {
        if (_ritualContract == address(0)) revert ZeroAddress();
        address oldContract = ritualContract;
        ritualContract = _ritualContract;
        emit RitualContractUpdated(oldContract, _ritualContract);
    }

    /**
     * @notice Mint 1 FATE to the recipient upon ritual completion
     * @param recipient Address to receive the FATE token
     * @dev Can only be called by the authorized ritual contract
     */
    function forge(address recipient) external onlyRitual {
        if (recipient == address(0)) revert ZeroAddress();
        ritualsCompleted++;
        _mint(recipient, 1 * 10**decimals());
        emit FateForged(recipient, ritualsCompleted);
    }

    /**
     * @notice Get the number of decimals for the token
     * @return Number of decimals (18)
     */
    function decimals() public pure override returns (uint8) {
        return 18;
    }
}
