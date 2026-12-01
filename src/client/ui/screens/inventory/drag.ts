import { atom } from "@rbxts/charm";

export type ItemSource = "hotbar" | "inventory";

/** A tile the mouse went down on. It becomes a drag once the mouse moves far enough; a release before that is a click. */
export interface Press {
	tool: Tool;
	source: ItemSource;
	start: Vector2;
}

export interface Drag {
	tool: Tool;
	source: ItemSource;
	/** Mouse position in GUI pixels (same space as AbsolutePosition). */
	position: Vector2;
}

export const pressAtom = atom<Press | undefined>(undefined);
export const dragAtom = atom<Drag | undefined>(undefined);

/** Pixels the mouse must move with the button held before a press turns into a drag. */
export const DRAG_THRESHOLD = 6;

/** Whether `point` is inside `gui`, optionally with extra room above it. */
export function isOver(gui: GuiObject | undefined, point: Vector2, extraTop = 0): boolean {
	if (gui === undefined) return false;
	const position = gui.AbsolutePosition;
	const size = gui.AbsoluteSize;
	return (
		point.X >= position.X &&
		point.X <= position.X + size.X &&
		point.Y >= position.Y - extraTop &&
		point.Y <= position.Y + size.Y
	);
}

/**
 * The hotbar slot under `point`, or undefined if it isn't over one. Slot
 * holders are the hotbar's child frames; each one's LayoutOrder is its slot
 * number. There is extra room above the bar so the key numbers count too.
 */
export function hotbarSlotAt(hotbarFrame: Frame | undefined, point: Vector2): number | undefined {
	if (hotbarFrame === undefined || !isOver(hotbarFrame, point, hotbarFrame.AbsoluteSize.Y * 0.5)) return undefined;
	for (const child of hotbarFrame.GetChildren()) {
		if (!child.IsA("Frame")) continue;
		const left = child.AbsolutePosition.X;
		if (point.X >= left && point.X <= left + child.AbsoluteSize.X) return child.LayoutOrder;
	}
	return undefined;
}
