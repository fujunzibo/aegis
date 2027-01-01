// SPDX-License-Identifier: MIT
pragma solidity >=0.8.20;

contract AegisOrderBook {
    struct Order {
        address account;
        uint8 side;
        uint64 tick;
        uint64 qty;
        bool active;
    }

    mapping(bytes32 => uint256) public nextOrderId;
    mapping(bytes32 => mapping(uint256 => Order)) public orders;
    mapping(bytes32 => uint256[]) private orderIndex;
    mapping(address => mapping(bytes32 => uint256)) public leverageOf;

    event Placed(bytes32 indexed market, uint256 indexed id, address indexed account, uint8 side, uint64 tick, uint64 qty);
    event Filled(bytes32 indexed market, uint256 indexed makerId, uint64 qty);
    event Cancelled(bytes32 indexed market, uint256 indexed id);
    event LeverageSet(address indexed account, bytes32 indexed market, uint256 leverage);

    function marketKey(string calldata market) public pure returns (bytes32) {
        require(bytes(market).length > 0 && bytes(market).length <= 32, "market");
        return keccak256(bytes(market));
    }

    function place(string calldata market, uint8 side, uint64 tick, uint64 qty) external returns (uint256 orderId) {
        require(side <= 1, "side");
        require(tick > 0 && qty > 0, "qty");
        bytes32 key = marketKey(market);
        if (nextOrderId[key] == 0) nextOrderId[key] = 1;
        uint64 left = _match(key, side, tick, qty);
        if (left == 0) return 0;
        orderId = nextOrderId[key]++;
        orders[key][orderId] = Order(msg.sender, side, tick, left, true);
        orderIndex[key].push(orderId);
        emit Placed(key, orderId, msg.sender, side, tick, left);
    }

    function cancel(string calldata market, uint256 orderId) external {
        bytes32 key = marketKey(market);
        Order storage order = orders[key][orderId];
        require(order.active && order.account == msg.sender, "order");
        order.active = false;
        order.qty = 0;
        emit Cancelled(key, orderId);
    }

    function setLeverage(string calldata market, uint256 leverage) external {
        require(leverage >= 1 && leverage <= 100, "leverage");
        bytes32 key = marketKey(market);
        leverageOf[msg.sender][key] = leverage;
        emit LeverageSet(msg.sender, key, leverage);
    }

    function leverage(address account, string calldata market) external view returns (uint256) {
        uint256 value = leverageOf[account][marketKey(market)];
        return value == 0 ? 1 : value;
    }

    function orderCount(string calldata market) external view returns (uint256) {
        return orderIndex[marketKey(market)].length;
    }

    function orderIdAt(string calldata market, uint256 index) external view returns (uint256) {
        return orderIndex[marketKey(market)][index];
    }

    function getOrder(string calldata market, uint256 orderId)
        external
        view
        returns (address account, uint8 side, uint64 tick, uint64 qty, bool active)
    {
        Order storage order = orders[marketKey(market)][orderId];
        return (order.account, order.side, order.tick, order.qty, order.active);
    }

    function _match(bytes32 key, uint8 side, uint64 tick, uint64 qty) private returns (uint64 left) {
        left = qty;
        uint8 makerSide = side == 0 ? 1 : 0;
        while (left > 0) {
            uint256 bestId = 0;
            uint64 bestTick = 0;
            uint256[] storage ids = orderIndex[key];
            for (uint256 i = 0; i < ids.length; i++) {
                Order storage maker = orders[key][ids[i]];
                if (!maker.active || maker.side != makerSide || maker.qty == 0) continue;
                if (
                    bestId == 0 ||
                    (makerSide == 0 && (maker.tick > bestTick || (maker.tick == bestTick && ids[i] < bestId))) ||
                    (makerSide == 1 && (maker.tick < bestTick || (maker.tick == bestTick && ids[i] < bestId)))
                ) {
                    bestId = ids[i];
                    bestTick = maker.tick;
                }
            }
            if (bestId == 0) break;
            if (side == 0 && bestTick > tick) break;
            if (side == 1 && bestTick < tick) break;
            Order storage best = orders[key][bestId];
            uint64 fill = left < best.qty ? left : best.qty;
            best.qty -= fill;
            left -= fill;
            emit Filled(key, bestId, fill);
            if (best.qty == 0) best.active = false;
        }
    }
}
