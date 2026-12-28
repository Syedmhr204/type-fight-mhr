// src/bus.js — the only cross-module channel. Frozen contract.
const listeners = new Map();

export function on(type, fn) {
    if (!listeners.has(type)) listeners.set(type, new Set());
    const wrapped = (detail) => {
        try { fn(detail); }
        catch (err) { console.error(`[bus] "${type}" handler threw:`, err); }
    };
    listeners.get(type).add(wrapped);
    return () => listeners.get(type)?.delete(wrapped);
}

export function emit(type, detail) {
    const set = listeners.get(type);
    if (!set) return;
    for (const fn of [...set]) fn(detail);
}