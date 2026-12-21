// SPDX-License-Identifier: MIT
pragma solidity >=0.8.20;

interface IERC721 {
    function safeTransferFrom(address from, address to, uint256 tokenId) external;
}

interface IERC1155 {
    function safeTransferFrom(address from, address to, uint256 id, uint256 amount, bytes calldata data) external;
}

contract AegisNftMarket {
    struct Listing {
        address seller;
        address nft;
        uint256 tokenId;
        uint256 amount;
        uint256 price;
        bool erc1155;
        bool active;
    }

    uint256 public nextId = 1;
    mapping(uint256 => Listing) public listings;

    event Listed(uint256 indexed id, address indexed seller, address indexed nft, uint256 tokenId, uint256 price);
    event Sold(uint256 indexed id, address indexed buyer, uint256 price);
    event Cancelled(uint256 indexed id);

    function listErc721(address nft, uint256 tokenId, uint256 price) external returns (uint256 id) {
        require(price > 0, "price");
        IERC721(nft).safeTransferFrom(msg.sender, address(this), tokenId);
        id = nextId++;
        listings[id] = Listing(msg.sender, nft, tokenId, 1, price, false, true);
        emit Listed(id, msg.sender, nft, tokenId, price);
    }

    function listErc1155(address nft, uint256 tokenId, uint256 amount, uint256 price) external returns (uint256 id) {
        require(price > 0 && amount > 0, "price");
        IERC1155(nft).safeTransferFrom(msg.sender, address(this), tokenId, amount, "");
        id = nextId++;
        listings[id] = Listing(msg.sender, nft, tokenId, amount, price, true, true);
        emit Listed(id, msg.sender, nft, tokenId, price);
    }

    function buy(uint256 id) external payable {
        Listing storage listing = listings[id];
        require(listing.active, "inactive");
        require(msg.value == listing.price, "price");
        listing.active = false;
        (bool paid, ) = listing.seller.call{value: msg.value}("");
        require(paid, "pay");
        if (listing.erc1155) {
            IERC1155(listing.nft).safeTransferFrom(address(this), msg.sender, listing.tokenId, listing.amount, "");
        } else {
            IERC721(listing.nft).safeTransferFrom(address(this), msg.sender, listing.tokenId);
        }
        emit Sold(id, msg.sender, msg.value);
    }

    function cancel(uint256 id) external {
        Listing storage listing = listings[id];
        require(listing.active && listing.seller == msg.sender, "seller");
        listing.active = false;
        if (listing.erc1155) {
            IERC1155(listing.nft).safeTransferFrom(address(this), msg.sender, listing.tokenId, listing.amount, "");
        } else {
            IERC721(listing.nft).safeTransferFrom(address(this), msg.sender, listing.tokenId);
        }
        emit Cancelled(id);
    }

    function onERC721Received(address, address, uint256, bytes calldata) external pure returns (bytes4) {
        return this.onERC721Received.selector;
    }

    function onERC1155Received(address, address, uint256, uint256, bytes calldata) external pure returns (bytes4) {
        return this.onERC1155Received.selector;
    }
}
