export class IntentQueue {
    constructor() {
        this.entries = [];
    }
    enqueue(tile) {
        this.entries = [...this.entries, tile];
    }
    consume() {
        if (this.entries.length === 0) {
            return null;
        }
        const [next, ...rest] = this.entries;
        this.entries = rest;
        return next;
    }
    clear() {
        this.entries = [];
    }
    snapshot() {
        return [...this.entries];
    }
    tail() {
        return this.entries[this.entries.length - 1] ?? null;
    }
    isEmpty() {
        return this.entries.length === 0;
    }
}
