import { atom, computed } from "@rbxts/charm";

/**
 * Local inventory state, written only by `InventoryController`.
 *
 * `toolsAtom` holds every Tool the player has (Backpack + the equipped one) in
 * the order they were received. The hotbar and the inventory are separate:
 * `hotbarAtom` maps hotbar slots (0 = key 1 … 9 = key 0) to tools, and the
 * inventory panel shows every other tool (`inventoryToolsAtom`).
 */
export const toolsAtom = atom<ReadonlyArray<Tool>>([]);

/** Hotbar slot (0-based; slot 0 is key 1, slot 9 is key 0) → the tool in it. Empty slots are absent. */
export const hotbarAtom = atom<ReadonlyMap<number, Tool>>(new Map());

/** The hotbar slot holding `tool`, if it is on the hotbar. */
export function hotbarSlotOf(hotbar: ReadonlyMap<number, Tool>, tool: Tool): number | undefined {
	for (const [slot, held] of hotbar) if (held === tool) return slot;
	return undefined;
}

/** Tools in the inventory panel: everything not on the hotbar. */
export const inventoryToolsAtom = computed(() => {
	const hotbar = hotbarAtom();
	return toolsAtom().filter((tool) => hotbarSlotOf(hotbar, tool) === undefined);
});

/** The Tool currently in the character's hands, if any. */
export const equippedToolAtom = atom<Tool | undefined>(undefined);

/** Whether the inventory panel is open. */
export const inventoryOpenAtom = atom(false);
