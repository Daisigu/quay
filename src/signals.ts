// SPDX-License-Identifier: GPL-2.0-or-later

interface SignalSource {
    connect(signal: string, callback: (...args: unknown[]) => void): number;
    connect_after?(signal: string, callback: (...args: unknown[]) => void): number;
    disconnect(id: number): void;
}

interface SignalEntry {
    source: SignalSource;
    id: number;
    owner: object;
}

function asSignalSource(source: object): SignalSource {
    const candidate = source as Partial<SignalSource>;
    if (typeof candidate.connect !== 'function' || typeof candidate.disconnect !== 'function')
        throw new Error('[gnome-dock] object has no connect/disconnect');
    return candidate as SignalSource;
}

export class SignalTracker {
    #entries: SignalEntry[] = [];

    connect(
        source: object,
        signal: string,
        callback: (...args: unknown[]) => void,
        owner: object,
    ): void {
        const connectable = asSignalSource(source);
        const id = connectable.connect(signal, callback);
        this.#entries.push({source: connectable, id, owner});
    }

    connectAfter(
        source: object,
        signal: string,
        callback: (...args: unknown[]) => void,
        owner: object,
    ): void {
        const connectable = asSignalSource(source);
        if (typeof connectable.connect_after !== 'function')
            throw new Error('[gnome-dock] object has no connect_after');
        const id = connectable.connect_after(signal, callback);
        this.#entries.push({source: connectable, id, owner});
    }

    disconnectOwner(owner: object): void {
        const kept: SignalEntry[] = [];
        for (const entry of this.#entries) {
            if (entry.owner === owner)
                this.#disconnect(entry);
            else
                kept.push(entry);
        }
        this.#entries = kept;
    }

    destroy(): void {
        const entries = this.#entries;
        this.#entries = [];
        for (let index = entries.length - 1; index >= 0; index--)
            this.#disconnect(entries[index]);
    }

    #disconnect(entry: SignalEntry): void {
        try {
            entry.source.disconnect(entry.id);
        } catch (error) {
            console.error('[gnome-dock] failed to disconnect signal', error);
        }
    }
}
