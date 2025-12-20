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
     * @param salt Unique salt for CREATE2 deployment
     * @param fateToken The FateToken address (will be computed if deploying together)
     * @param treasury Treasury address for toll payments
     * @param pforkNeoX PFORK token address on Neo X
     * @param pforkBurnAmount Amount of PFORK to burn (with decimals)
     */
    function computeRitualAddress(
        bytes32 salt,
        address fateToken,
        address treasury,
        address pforkNeoX,
        uint256 pforkBurnAmount
    ) public view returns (address) {
        bytes memory bytecode = abi.encodePacked(
            type(FateRitual).creationCode,
            abi.encode(fateToken, treasury, pforkNeoX, pforkBurnAmount)
        );
        bytes32 hash = keccak256(
            abi.encodePacked(bytes1(0xff), address(this), salt, keccak256(bytecode))
        );
        return address(uint160(uint256(hash)));
    }

    /**
     * @notice Simpler deployment: Deploy FateToken first, then FateRitual
     * @dev Since FateToken.setRitualContract exists, we don't need complex CREATE2 for both
     * @param treasury Treasury address for toll payments
     * @param pforkNeoX PFORK token address on Neo X
     * @param pforkBurnAmount Amount of PFORK to burn (with decimals)
     * @return fateToken The deployed FateToken address
     * @return fateRitual The deployed FateRitual address
     */
    function deploySimple(
        address treasury,
        address pforkNeoX,
        uint256 pforkBurnAmount
    ) external returns (address fateToken, address fateRitual) {
        // Deploy FateToken with a placeholder ritual address
        // Using address(1) as placeholder since address(0) reverts
        FateToken token = new FateToken(address(1));
        fateToken = address(token);

        // Deploy FateRitual with the real FateToken address
        FateRitual ritual = new FateRitual(fateToken, treasury, pforkNeoX, pforkBurnAmount);
        fateRitual = address(ritual);

        // Update FateToken with the real ritual address
        token.setRitualContract(fateRitual);

        // Transfer ownership of both contracts to the deployer
        token.transferOwnership(msg.sender);
        ritual.transferOwnership(msg.sender);

        emit Deployed(fateToken, fateRitual, bytes32(0));
    }

    /**
     * @notice Deploy with true CREATE2 for deterministic addresses
     * @param salt Unique salt for CREATE2 deployment
     * @param treasury Treasury address for toll payments
     * @param pforkNeoX PFORK token address on Neo X
     * @param pforkBurnAmount Amount of PFORK to burn (with decimals)
     * @return fateToken The deployed FateToken address
     * @return fateRitual The deployed FateRitual address
     */
    function deployWithCreate2(
        bytes32 salt,
        address treasury,
        address pforkNeoX,
        uint256 pforkBurnAmount
    ) external returns (address fateToken, address fateRitual) {
        // Use different salts for token and ritual to avoid collision
        bytes32 tokenSalt = keccak256(abi.encodePacked(salt, "TOKEN"));
        bytes32 ritualSalt = keccak256(abi.encodePacked(salt, "RITUAL"));

        // Step 1: Pre-compute the token address
        bytes memory tokenBytecode = abi.encodePacked(
            type(FateToken).creationCode,
            abi.encode(address(1)) // placeholder
        );
        address predictedToken = address(uint160(uint256(keccak256(
            abi.encodePacked(bytes1(0xff), address(this), tokenSalt, keccak256(tokenBytecode))
        ))));

        // Step 2: Pre-compute the ritual address using predicted token
        bytes memory ritualBytecode = abi.encodePacked(
            type(FateRitual).creationCode,
            abi.encode(predictedToken, treasury, pforkNeoX, pforkBurnAmount)
        );
        address predictedRitual = address(uint160(uint256(keccak256(
            abi.encodePacked(bytes1(0xff), address(this), ritualSalt, keccak256(ritualBytecode))
        ))));

        // Step 3: Deploy FateToken with placeholder
        FateToken token = new FateToken{salt: tokenSalt}(address(1));
        fateToken = address(token);
        require(fateToken == predictedToken, "Token prediction failed");

        // Step 4: Deploy FateRitual
        FateRitual ritual = new FateRitual{salt: ritualSalt}(fateToken, treasury, pforkNeoX, pforkBurnAmount);
        fateRitual = address(ritual);
        require(fateRitual == predictedRitual, "Ritual prediction failed");

        // Step 5: Update token with real ritual address
        token.setRitualContract(fateRitual);

        // Step 6: Transfer ownership
        token.transferOwnership(msg.sender);
        ritual.transferOwnership(msg.sender);

        emit Deployed(fateToken, fateRitual, salt);
    }

    /**
     * @notice Pre-compute addresses for deployWithCreate2
     * @param salt The salt to use
     * @param treasury Treasury address
     * @param pforkNeoX PFORK token address
     * @param pforkBurnAmount Burn amount
     * @return predictedToken The predicted FateToken address
     * @return predictedRitual The predicted FateRitual address
     */
    function predictAddresses(
        bytes32 salt,
        address treasury,
        address pforkNeoX,
        uint256 pforkBurnAmount
    ) external view returns (address predictedToken, address predictedRitual) {
        bytes32 tokenSalt = keccak256(abi.encodePacked(salt, "TOKEN"));
        bytes32 ritualSalt = keccak256(abi.encodePacked(salt, "RITUAL"));

        bytes memory tokenBytecode = abi.encodePacked(
            type(FateToken).creationCode,
            abi.encode(address(1))
        );
        predictedToken = address(uint160(uint256(keccak256(
            abi.encodePacked(bytes1(0xff), address(this), tokenSalt, keccak256(tokenBytecode))
        ))));

        bytes memory ritualBytecode = abi.encodePacked(
            type(FateRitual).creationCode,
            abi.encode(predictedToken, treasury, pforkNeoX, pforkBurnAmount)
        );
        predictedRitual = address(uint160(uint256(keccak256(
            abi.encodePacked(bytes1(0xff), address(this), ritualSalt, keccak256(ritualBytecode))
        ))));
    }
}
