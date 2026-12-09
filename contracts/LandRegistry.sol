// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title LandRegistry
 * @notice A decentralized land registry. A trusted registrar registers parcels,
 *         while ownership transfers require consent from the buyer, the seller
 *         and the registrar before the chain of title is updated.
 *
 * Roles
 *  - Admin:     deploys the contract, manages the registrar set.
 *  - Registrar: registers land, approves transfers, flags/resolves disputes.
 *  - Owner:     holds title, can initiate transfers and update documents.
 */
contract LandRegistry {
    enum Status {
        Registered,       // clear title, may be transferred
        PendingTransfer,  // a transfer request is in progress
        Disputed          // flagged by a registrar, transfers blocked
    }

    struct Land {
        uint256 id;
        string surveyNumber;
        string location;
        uint256 area;          // in square units (e.g. sq. ft.)
        address owner;
        string documentHash;   // IPFS CID or hash of the deed
        Status status;
        uint256 registeredAt;
        uint256 updatedAt;
    }

    struct TransferRequest {
        uint256 id;
        uint256 landId;
        address seller;
        address buyer;
        uint256 price;         // in wei, informational
        bool buyerApproved;
        bool registrarApproved;
        bool completed;
        bool cancelled;
        bool exists;
    }

    address public immutable admin;
    uint256 public landCount;
    uint256 public requestCount;

    mapping(address => bool) public isRegistrar;
    mapping(uint256 => Land) private lands;
    mapping(string => uint256) public landIdBySurveyNumber; // 0 means unknown
    mapping(uint256 => address[]) private ownershipHistory;
    mapping(uint256 => TransferRequest) public transfers;
    mapping(uint256 => uint256[]) private transfersByLand;
    mapping(uint256 => string) public disputeReason;

    event RegistrarAdded(address indexed account);
    event RegistrarRemoved(address indexed account);

    event LandRegistered(
        uint256 indexed landId,
        address indexed owner,
        string surveyNumber,
        string location,
        uint256 area
    );
    event DocumentUpdated(uint256 indexed landId, string documentHash, address indexed by);
    event TransferInitiated(
        uint256 indexed requestId,
        uint256 indexed landId,
        address indexed seller,
        address buyer,
        uint256 price
    );
    event TransferApproved(uint256 indexed requestId, address indexed approver);
    event TransferCompleted(
        uint256 indexed requestId,
        uint256 indexed landId,
        address indexed seller,
        address buyer
    );
    event TransferCancelled(uint256 indexed requestId, address indexed by);
    event DisputeFlagged(uint256 indexed landId, string reason, address indexed registrar);
    event DisputeResolved(uint256 indexed landId, address indexed registrar);

    modifier onlyAdmin() {
        require(msg.sender == admin, "LandRegistry: admin only");
        _;
    }

    modifier onlyRegistrar() {
        require(isRegistrar[msg.sender], "LandRegistry: registrar only");
        _;
    }

    constructor() {
        admin = msg.sender;
        isRegistrar[msg.sender] = true;
        emit RegistrarAdded(msg.sender);
    }

    // ---------------------------------------------------------------------
    // Registrar management
    // ---------------------------------------------------------------------

    function addRegistrar(address account) external onlyAdmin {
        require(account != address(0), "LandRegistry: zero address");
        require(!isRegistrar[account], "LandRegistry: already registrar");
        isRegistrar[account] = true;
        emit RegistrarAdded(account);
    }

    function removeRegistrar(address account) external onlyAdmin {
        require(account != admin, "LandRegistry: cannot remove admin");
        require(isRegistrar[account], "LandRegistry: not registrar");
        isRegistrar[account] = false;
        emit RegistrarRemoved(account);
    }

    // ---------------------------------------------------------------------
    // Land lifecycle
    // ---------------------------------------------------------------------

    function registerLand(
        string calldata surveyNumber,
        string calldata location,
        uint256 area,
        address owner,
        string calldata documentHash
    ) external onlyRegistrar returns (uint256) {
        require(bytes(surveyNumber).length > 0, "LandRegistry: survey required");
        require(bytes(location).length > 0, "LandRegistry: location required");
        require(area > 0, "LandRegistry: area required");
        require(owner != address(0), "LandRegistry: zero owner");
        require(landIdBySurveyNumber[surveyNumber] == 0, "LandRegistry: survey exists");

        landCount += 1;
        uint256 id = landCount;

        lands[id] = Land({
            id: id,
            surveyNumber: surveyNumber,
            location: location,
            area: area,
            owner: owner,
            documentHash: documentHash,
            status: Status.Registered,
            registeredAt: block.timestamp,
            updatedAt: block.timestamp
        });

        landIdBySurveyNumber[surveyNumber] = id;
        ownershipHistory[id].push(owner);

        emit LandRegistered(id, owner, surveyNumber, location, area);
        return id;
    }

    function updateDocument(uint256 landId, string calldata documentHash) external {
        Land storage land = _requireLand(landId);
        require(
            msg.sender == land.owner || isRegistrar[msg.sender],
            "LandRegistry: not authorized"
        );
        land.documentHash = documentHash;
        land.updatedAt = block.timestamp;
        emit DocumentUpdated(landId, documentHash, msg.sender);
    }

    function flagDispute(uint256 landId, string calldata reason) external onlyRegistrar {
        Land storage land = _requireLand(landId);
        require(land.status != Status.Disputed, "LandRegistry: already disputed");
        land.status = Status.Disputed;
        land.updatedAt = block.timestamp;
        disputeReason[landId] = reason;
        emit DisputeFlagged(landId, reason, msg.sender);
    }

    function resolveDispute(uint256 landId) external onlyRegistrar {
        Land storage land = _requireLand(landId);
        require(land.status == Status.Disputed, "LandRegistry: not disputed");
        land.status = Status.Registered;
        land.updatedAt = block.timestamp;
        delete disputeReason[landId];
        emit DisputeResolved(landId, msg.sender);
    }

    // ---------------------------------------------------------------------
    // Ownership transfer (buyer + registrar consent required)
    // ---------------------------------------------------------------------

    function initiateTransfer(
        uint256 landId,
        address buyer,
        uint256 price
    ) external returns (uint256) {
        Land storage land = _requireLand(landId);
        require(msg.sender == land.owner, "LandRegistry: not owner");
        require(land.status == Status.Registered, "LandRegistry: land unavailable");
        require(buyer != address(0), "LandRegistry: zero buyer");
        require(buyer != msg.sender, "LandRegistry: seller is buyer");

        land.status = Status.PendingTransfer;

        requestCount += 1;
        uint256 requestId = requestCount;
        transfers[requestId] = TransferRequest({
            id: requestId,
            landId: landId,
            seller: msg.sender,
            buyer: buyer,
            price: price,
            buyerApproved: false,
            registrarApproved: false,
            completed: false,
            cancelled: false,
            exists: true
        });
        transfersByLand[landId].push(requestId);

        emit TransferInitiated(requestId, landId, msg.sender, buyer, price);
        return requestId;
    }

    /// @notice Buyer confirms they accept the parcel and the price.
    function approveTransferAsBuyer(uint256 requestId) external {
        TransferRequest storage request = _requireActiveTransfer(requestId);
        require(msg.sender == request.buyer, "LandRegistry: not buyer");
        require(!request.buyerApproved, "LandRegistry: buyer already approved");

        request.buyerApproved = true;
        emit TransferApproved(requestId, msg.sender);
        _finalizeIfReady(requestId);
    }

    /// @notice Registrar verifies the transfer and seals the new title.
    function approveTransferAsRegistrar(uint256 requestId) external onlyRegistrar {
        TransferRequest storage request = _requireActiveTransfer(requestId);
        require(request.buyerApproved, "LandRegistry: buyer not approved");
        require(!request.registrarApproved, "LandRegistry: registrar already approved");

        request.registrarApproved = true;
        emit TransferApproved(requestId, msg.sender);
        _finalizeIfReady(requestId);
    }

    function cancelTransfer(uint256 requestId) external {
        TransferRequest storage request = _requireActiveTransfer(requestId);
        require(
            msg.sender == request.seller || isRegistrar[msg.sender],
            "LandRegistry: not authorized"
        );

        request.cancelled = true;
        Land storage land = lands[request.landId];
        if (land.status == Status.PendingTransfer) {
            land.status = Status.Registered;
            land.updatedAt = block.timestamp;
        }
        emit TransferCancelled(requestId, msg.sender);
    }

    function _finalizeIfReady(uint256 requestId) internal {
        TransferRequest storage request = transfers[requestId];
        if (!(request.buyerApproved && request.registrarApproved)) {
            return;
        }

        Land storage land = lands[request.landId];
        land.owner = request.buyer;
        land.status = Status.Registered;
        land.updatedAt = block.timestamp;
        ownershipHistory[request.landId].push(request.buyer);
        request.completed = true;

        emit TransferCompleted(requestId, request.landId, request.seller, request.buyer);
    }

    // ---------------------------------------------------------------------
    // Views
    // ---------------------------------------------------------------------

    function getLand(uint256 landId) external view returns (Land memory) {
        return _requireLand(landId);
    }

    function getAllLands() external view returns (Land[] memory all) {
        all = new Land[](landCount);
        for (uint256 i = 1; i <= landCount; i++) {
            all[i - 1] = lands[i];
        }
    }

    function getOwnershipHistory(uint256 landId) external view returns (address[] memory) {
        _requireLand(landId);
        return ownershipHistory[landId];
    }

    function getTransfersForLand(uint256 landId) external view returns (uint256[] memory) {
        _requireLand(landId);
        return transfersByLand[landId];
    }

    function verifyOwnership(uint256 landId, address account) external view returns (bool) {
        return lands[landId].id != 0 && lands[landId].owner == account;
    }

    function _requireLand(uint256 landId) internal view returns (Land storage land) {
        land = lands[landId];
        require(land.id != 0, "LandRegistry: unknown land");
    }

    function _requireActiveTransfer(
        uint256 requestId
    ) internal view returns (TransferRequest storage request) {
        request = transfers[requestId];
        require(request.exists, "LandRegistry: unknown request");
        require(!request.completed && !request.cancelled, "LandRegistry: request closed");
    }
}
