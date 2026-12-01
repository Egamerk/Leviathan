import { atom } from "@rbxts/charm";
import type { BodyState } from "shared/modules/body/types";
import type { PlayerData } from "shared/schemas/player-data";
import type { Vitals } from "shared/schemas/vitals";

/**
 * Client state (Charm atoms).
 *
 *  - "Synced" atoms are written ONLY by `StateSyncController` from server
 *    patches. Treat them as read-only.
 *  - Local atoms (UI state, selections, settings) can be written freely by
 *    controllers.
 *
 * React reads any atom through `useAtom` (client/ui/hooks/use-atom.ts).
 */

// ── Synced from server (see shared/schemas/synced-state.ts) ─────────────────
export const playerDataAtom = atom<PlayerData | undefined>(undefined);
export const vitalsAtom = atom<Vitals | undefined>(undefined);
export const bodyAtom = atom<BodyState | undefined>(undefined);

// ── Local ────────────────────────────────────────────────────────────────────

/**
 * Oxygen remaining, 0..1. Placeholder until the Oxygen system exists (Trello:
 * V1.0 "Oxygen System"); the HUD bar already reads it.
 */
export const oxygenFractionAtom = atom(1);
