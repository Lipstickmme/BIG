// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/utils/ReentrancyGuardUpgradeable.sol";

/**
 * @title StorageBreakingV5
 * @notice Test fixture only. Never deploy this.
 *
 * A deliberately incompatible successor to BigMarketV4: it inserts a variable ahead of
 * the inherited layout instead of appending, which shifts every subsequent slot.
 *
 * Its only job is to make the upgrade-safety test prove something. Without it, the
 * assertions that V5 preserves state could pass simply because nothing was validating
 * layout at all — this contract must be *rejected*, which shows the check is live.
 */
contract StorageBreakingV5 is
    Initializable,
    UUPSUpgradeable,
    OwnableUpgradeable,
    ReentrancyGuardUpgradeable
{
    struct Event {
        string title;
        string category;
        bytes imageData;
        string context;
        uint256 endTime;
        string[] outcomes;
        uint256[] pools;
        uint256 totalPool;
        bool resolved;
        uint256 winningOutcome;
        address creator;
    }

    /// @dev Inserted before the V1 layout — this is the incompatibility.
    uint256 public insertedAhead;

    mapping(uint256 => Event) public events;
    mapping(address => bool) public authorizedCreators;
    mapping(uint256 => mapping(address => mapping(uint256 => uint256))) public bets;
    mapping(uint256 => mapping(address => bool)) public claimed;

    uint256 public eventCount;
    uint256 public totalPlatformFees;
    bool public paused;

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    function _authorizeUpgrade(address) internal override onlyOwner {}
}
