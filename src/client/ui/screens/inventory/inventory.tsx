import { Dependency } from "@flamework/core";
import React, { useEffect, useRef } from "@rbxts/react";
import { UserInputService } from "@rbxts/services";
import type { InventoryController } from "client/controllers/inventory/inventory.controller";
import { inventoryOpenAtom } from "client/store/inventory";
import { useAtom } from "client/ui/hooks/use-atom";
import { DRAG_THRESHOLD, type Drag, dragAtom, hotbarSlotAt, isOver, pressAtom } from "./drag";
import { DragGhost } from "./drag-ghost";
import { Hotbar } from "./hotbar";
import { InventoryPanel } from "./inventory-panel";

const controller = () => Dependency<InventoryController>();

function isPointer(input: InputObject, ...types: Enum.UserInputType[]): boolean {
	return types.includes(input.UserInputType);
}

/**
 * Where a drag was dropped: onto a hotbar slot (see Hotbar: every slot is
 * drawn while dragging) or onto the open inventory panel (take it off the
 * hotbar). Anywhere else cancels.
 */
function drop(drag: Drag, hotbarFrame: Frame | undefined, panelFrame: Frame | undefined): void {
	const slot = hotbarSlotAt(hotbarFrame, drag.position);
	if (slot !== undefined) controller().moveToHotbar(drag.tool, slot);
	else if (drag.source === "hotbar" && isOver(panelFrame, drag.position)) controller().moveToInventory(drag.tool);
}

/**
 * Hotbar (always) and the left inventory panel (toggled with `). Replaces
 * Roblox's backpack. Click a tile to equip it; drag it between the hotbar and
 * the inventory, or onto any hotbar slot (all 10 show while dragging).
 */
export function Inventory() {
	const open = useAtom(inventoryOpenAtom);
	const hotbarRef = useRef<Frame>();
	const panelRef = useRef<Frame>();

	useEffect(() => {
		const moved = UserInputService.InputChanged.Connect((input) => {
			if (!isPointer(input, Enum.UserInputType.MouseMovement, Enum.UserInputType.Touch)) return;
			const press = pressAtom();
			if (press === undefined) return;
			const position = new Vector2(input.Position.X, input.Position.Y);
			const drag = dragAtom();
			if (drag !== undefined) dragAtom({ ...drag, position });
			else if (position.sub(press.start).Magnitude >= DRAG_THRESHOLD) {
				dragAtom({ tool: press.tool, source: press.source, position });
			}
		});
		const ended = UserInputService.InputEnded.Connect((input) => {
			if (!isPointer(input, Enum.UserInputType.MouseButton1, Enum.UserInputType.Touch)) return;
			const press = pressAtom();
			if (press === undefined) return;
			const drag = dragAtom();
			pressAtom(undefined);
			dragAtom(undefined);
			if (drag === undefined) controller().toggleEquip(press.tool);
			else drop(drag, hotbarRef.current, panelRef.current);
		});
		return () => {
			moved.Disconnect();
			ended.Disconnect();
			pressAtom(undefined);
			dragAtom(undefined);
		};
	}, []);

	return (
		<screengui key="Inventory" ResetOnSpawn={false} ZIndexBehavior={Enum.ZIndexBehavior.Sibling}>
			<Hotbar frameRef={hotbarRef} />
			{open && <InventoryPanel frameRef={panelRef} />}
			<DragGhost />
		</screengui>
	);
}
