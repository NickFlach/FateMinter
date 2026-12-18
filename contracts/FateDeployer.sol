// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "./FateToken.sol";
import "./FateRitual.sol";

/**
 * @title FateDeployer
 * @notice Deploys FateToken and FateRitual using CREATE2 for deterministic addresses
 * @dev This allows pre-computing the FateRitual address before FateToken is deployed,
 *      solving the chicken-and-egg problem where FateToken needs ritual address in constructor.
 *
 * Deployment flow:
 * 1. Deploy this FateDeployer contract
 * 2. Call computeRitualAddress() with your params to get the future FateRitual address
 * 3. Call deployAll() which:
 *    a. Deploys FateToken with the pre-computed ritual address
 *    b. Deploys FateRitual using CREATE2 at the pre-computed address
 * 4. Both contracts are ready to use with correct cross-references
 */
contract FateDeployer {
    event Deployed(
        address indexed fateToken,
        address indexed fateRitual,
        bytes32 salt
    );

    /**
     * @notice Compute the FateRitual address that will be deployed with given parameters
     */
    function computeRitualAddress(
        bytes32 salt,
        address fateToken,
        address treasury,
        address pforkNeoX,
        uint256 pforkBurnAmount
    ) public view returns (address) {
        bytes32 hash = keccak256(
            abi.encodePacked(
                bytes1(0xff),
                address(this),
                salt,
                keccak256(_getRitualBytecode(fateToken, treasury, pforkNeoX, pforkBurnAmount))
            )
        );
        return address(uint160(uint256(hash)));
    }

    /**
     * @notice Simpler deployment: Deploy FateToken first, then FateRitual
     */
    function deploySimple(
        address treasury,
        address pforkNeoX,
        uint256 pforkBurnAmount
    ) external returns (address fateToken, address fateRitual) {
        FateToken token = new FateToken(address(1));
        fateToken = address(token);

        FateRitual ritual = new FateRitual(fateToken, treasury, pforkNeoX, pforkBurnAmount);
        fateRitual = address(ritual);

        token.setRitualContract(fateRitual);
        token.transferOwnership(msg.sender);
        ritual.transferOwnership(msg.sender);

        emit Deployed(fateToken, fateRitual, bytes32(0));
    }

    /**
     * @notice Deploy with true CREATE2 for deterministic addresses
     */
    function deployWithCreate2(
        bytes32 salt,
        address treasury,
        address pforkNeoX,
        uint256 pforkBurnAmount
    ) external returns (address fateToken, address fateRitual) {
        (bytes32 tokenSalt, bytes32 ritualSalt) = _deriveSalts(salt);
        
        address predictedToken = _predictTokenAddress(tokenSalt);
        address predictedRitual = _predictRitualAddress(ritualSalt, predictedToken, treasury, pforkNeoX, pforkBurnAmount);

        fateToken = _deployToken(tokenSalt, predictedToken);
        fateRitual = _deployRitual(ritualSalt, predictedRitual, fateToken, treasury, pforkNeoX, pforkBurnAmount);

        emit Deployed(fateToken, fateRitual, salt);
    }

    /**
     * @notice Pre-compute addresses for deployWithCreate2
     */
    function predictAddresses(
        bytes32 salt,
        address treasury,
        address pforkNeoX,
        uint256 pforkBurnAmount
    ) external view returns (address predictedToken, address predictedRitual) {
        (bytes32 tokenSalt, bytes32 ritualSalt) = _deriveSalts(salt);
        predictedToken = _predictTokenAddress(tokenSalt);
        predictedRitual = _predictRitualAddress(ritualSalt, predictedToken, treasury, pforkNeoX, pforkBurnAmount);
    }

    // ============ Internal Helpers ============

    function _deriveSalts(bytes32 salt) internal pure returns (bytes32 tokenSalt, bytes32 ritualSalt) {
        tokenSalt = keccak256(abi.encodePacked(salt, "TOKEN"));
        ritualSalt = keccak256(abi.encodePacked(salt, "RITUAL"));
    }

    function _getTokenBytecode() internal pure returns (bytes memory) {
        return abi.encodePacked(type(FateToken).creationCode, abi.encode(address(1)));
    }

    function _getRitualBytecode(
        address fateToken,
        address treasury,
        address pforkNeoX,
        uint256 pforkBurnAmount
    ) internal pure returns (bytes memory) {
        return abi.encodePacked(
            type(FateRitual).creationCode,
            abi.encode(fateToken, treasury, pforkNeoX, pforkBurnAmount)
        );
    }

    function _predictTokenAddress(bytes32 tokenSalt) internal view returns (address) {
        bytes32 hash = keccak256(
            abi.encodePacked(bytes1(0xff), address(this), tokenSalt, keccak256(_getTokenBytecode()))
        );
        return address(uint160(uint256(hash)));
    }

    function _predictRitualAddress(
        bytes32 ritualSalt,
        address fateToken,
        address treasury,
        address pforkNeoX,
        uint256 pforkBurnAmount
    ) internal view returns (address) {
        bytes32 hash = keccak256(
            abi.encodePacked(
                bytes1(0xff),
                address(this),
                ritualSalt,
                keccak256(_getRitualBytecode(fateToken, treasury, pforkNeoX, pforkBurnAmount))
            )
        );
        return address(uint160(uint256(hash)));
    }

    function _deployToken(bytes32 tokenSalt, address predictedToken) internal returns (address fateToken) {
        FateToken token = new FateToken{salt: tokenSalt}(address(1));
        fateToken = address(token);
        require(fateToken == predictedToken, "Token prediction failed");
    }

    function _deployRitual(
        bytes32 ritualSalt,
        address predictedRitual,
        address fateToken,
        address treasury,
        address pforkNeoX,
        uint256 pforkBurnAmount
    ) internal returns (address fateRitual) {
        FateRitual ritual = new FateRitual{salt: ritualSalt}(fateToken, treasury, pforkNeoX, pforkBurnAmount);
        fateRitual = address(ritual);
        require(fateRitual == predictedRitual, "Ritual prediction failed");

        FateToken(fateToken).setRitualContract(fateRitual);
        FateToken(fateToken).transferOwnership(msg.sender);
        ritual.transferOwnership(msg.sender);
    }
}
