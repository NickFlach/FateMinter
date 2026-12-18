// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title Amor Fati (FATE) Token
 * @notice ERC20 token minted upon completion of the Pitchfork burning ritual
 * @dev Unlimited supply; minting is restricted to an authorized ritual contract.
 */
contract FateToken is ERC20, Ownable {
    /// @notice The ritual contract authorized to mint FATE
    address public ritualContract;

    /// @notice If true, ritualContract can no longer be changed
    bool public ritualLocked;

    /// @notice Total number of mints performed by the ritual contract
    uint256 public mints;

    event FateForged(address indexed recipient, uint256 indexed mintNumber);
    event RitualContractUpdated(address indexed oldContract, address indexed newContract);
    event RitualContractLocked(address indexed ritualContract);

    error OnlyRitualContract();
    error ZeroAddress();
    error RitualLocked();

    modifier onlyRitual() {
        if (msg.sender != ritualContract) revert OnlyRitualContract();
        _;
    }

    constructor(address _ritualContract) ERC20("Amor Fati", "FATE") Ownable(msg.sender) {
        if (_ritualContract == address(0)) revert ZeroAddress();
        ritualContract = _ritualContract;
        emit RitualContractUpdated(address(0), _ritualContract);
    }

    /**
     * @notice Update the ritual contract (owner-only) unless locked.
     * @dev Consider using a timelock/multisig for owner in production.
     */
    function setRitualContract(address _ritualContract) external onlyOwner {
        if (ritualLocked) revert RitualLocked();
        if (_ritualContract == address(0)) revert ZeroAddress();

        address old = ritualContract;
        ritualContract = _ritualContract;
        emit RitualContractUpdated(old, _ritualContract);
    }

    /**
     * @notice Permanently lock the ritual contract address.
     * @dev Irreversible. Do this once you're confident deployment is correct.
     */
    function lockRitualContract() external onlyOwner {
        if (ritualLocked) revert RitualLocked();
        ritualLocked = true;
        emit RitualContractLocked(ritualContract);
    }

    /**
     * @notice Mint 1 FATE to the recipient upon ritual completion.
     * @dev Only callable by the authorized ritual contract.
     */
    function forge(address recipient) external onlyRitual {
        if (recipient == address(0)) revert ZeroAddress();
        mints += 1;
        _mint(recipient, 1 ether); // 1 * 10^18
        emit FateForged(recipient, mints);
    }
}