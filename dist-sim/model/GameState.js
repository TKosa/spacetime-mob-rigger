import { IntentQueue } from './IntentQueue.js';
export class GameState extends EventTarget {
    constructor(map, initialPosition = { x: 1, y: 1 }) {
        super();
        this.tickCounter = 0;
        this.queue = new IntentQueue();
        this.map = map;
        this.characterPosition = initialPosition;
    }
    getMap() {
        return this.map;
    }
    getCharacterPosition() {
        return this.characterPosition;
    }
    getPendingQueue() {
        return this.queue.snapshot();
    }
    getQueueCursor() {
        return this.queue.tail() ?? this.characterPosition;
    }
    getTick() {
        return this.tickCounter;
    }
    enqueueDestination(tile) {
        if (!this.isWithinBounds(tile)) {
            this.dispatchEvent(new CustomEvent('stateChanged', {
                detail: { type: 'pendingMoveRejected', position: tile, reason: 'out-of-bounds' }
            }));
            return false;
        }
        if (!this.isWalkable(tile)) {
            this.dispatchEvent(new CustomEvent('stateChanged', {
                detail: { type: 'pendingMoveRejected', position: tile, reason: 'blocked' }
            }));
            return false;
        }
        this.queue.enqueue(tile);
        this.emitQueueUpdate();
        return true;
    }
    clearPendingQueue() {
        if (this.queue.isEmpty()) {
            return;
        }
        this.queue.clear();
        this.emitQueueUpdate();
    }
    advanceTick() {
        this.tickCounter += 1;
        const next = this.queue.consume();
        if (!next) {
            return;
        }
        this.characterPosition = next;
        this.emitQueueUpdate();
        this.dispatchEvent(new CustomEvent('stateChanged', {
            detail: { type: 'characterMoved', position: this.characterPosition, tick: this.tickCounter }
        }));
    }
    emitQueueUpdate() {
        this.dispatchEvent(new CustomEvent('stateChanged', {
            detail: { type: 'pendingQueueUpdated', queue: this.queue.snapshot() }
        }));
    }
    isWithinBounds(tile) {
        return tile.x >= 0 && tile.y >= 0 && tile.x < this.map.width && tile.y < this.map.height;
    }
    isWalkable(tile) {
        const row = this.map.tiles[tile.y];
        if (!row) {
            return false;
        }
        const tileData = row[tile.x];
        return Boolean(tileData?.walkable);
    }
}
export function buildDemoMap(width = 10, height = 8) {
    const tiles = [];
    for (let y = 0; y < height; y += 1) {
        const row = [];
        for (let x = 0; x < width; x += 1) {
            const isBorder = x === 0 || y === 0 || x === width - 1 || y === height - 1;
            const terrain = isBorder ? 'wall' : 'floor';
            row.push({ x, y, terrain, walkable: !isBorder });
        }
        tiles.push(row);
    }
    // Add a wall pillar to make pathing decisions visible.
    tiles[3][4] = { ...tiles[3][4], terrain: 'wall', walkable: false };
    return { width, height, tiles };
}
