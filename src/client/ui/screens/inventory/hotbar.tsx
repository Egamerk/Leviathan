import React, { useState } from "@rbxts/react";
import { equippedToolAtom, hotbarAtom } from "client/store/inventory";
import { useAtom } from "client/ui/hooks/use-atom";
import { dragAtom, hotbarSlotAt, pressAtom } from "./drag";
import { FrameBorder } from "./frame-border";
import { CommonFrame, HotbarConfig, InventoryFonts } from "./inventory.config";
import { ItemTile } from "./item-tile";

const KEY_LABELS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"];
const TARGET_GLOW = Color3.fromRGB(255, 244, 205);

/** A blank slot, shown only while dragging so you can drop into it. */
function EmptySlot({ keyLabel, targeted }: { keyLabel: string; targeted: boolean }) {
	const [size, setSize] = useState(0);
	return (
		<frame
			BackgroundTransparency={1}
			Size={UDim2.fromScale(1, 1)}
			Change={{ AbsoluteSize: (rbx) => setSize(rbx.AbsoluteSize.Y) }}
		>
			<frame
				key="Fill"
				AnchorPoint={new Vector2(0.5, 0.5)}
				BackgroundColor3={targeted ? TARGET_GLOW : Color3.fromRGB(24, 28, 32)}
				BackgroundTransparency={targeted ? 0.7 : 0.5}
				BorderSizePixel={0}
				Position={UDim2.fromScale(0.5, 0.5)}
				Size={UDim2.fromScale(0.88, 0.88)}
			/>
			<FrameBorder
				art={CommonFrame}
				tile={size}
				color={targeted ? TARGET_GLOW : undefined}
				transparency={targeted ? 0 : 0.55}
				zIndex={2}
			/>
			<textlabel
				key="Key"
				AnchorPoint={new Vector2(0.5, 1)}
				BackgroundTransparency={1}
				FontFace={InventoryFonts.small}
				Position={new UDim2(0.5, 0, 0, -2)}
				Size={UDim2.fromScale(0.4, 0.24)}
				Text={keyLabel}
				TextColor3={targeted ? TARGET_GLOW : Color3.fromRGB(225, 228, 230)}
				TextScaled={true}
				TextStrokeTransparency={0.4}
				TextTransparency={targeted ? 0 : 0.4}
			/>
		</frame>
	);
}

/**
 * Bottom hotbar, under the vitals HUD. It has 10 fixed slots (keys 1–9, 0).
 * Normally only slots holding an item are drawn, centred on screen. While an
 * item is being dragged, every slot is drawn (blank ones too) and the one under
 * the cursor lights up, so you can drop into exactly the slot you want.
 */
export function Hotbar({ frameRef }: { frameRef: React.MutableRefObject<Frame | undefined> }) {
	const hotbar = useAtom(hotbarAtom);
	const equipped = useAtom(equippedToolAtom);
	const drag = useAtom(dragAtom);
	const slotScale = 1 / (1 + HotbarConfig.gap);
	// Read from the slots drawn last frame; good enough for a highlight that follows the mouse.
	const target = drag !== undefined ? hotbarSlotAt(frameRef.current, drag.position) : undefined;

	const slots = new Array<number>();
	for (let slot = 0; slot < HotbarConfig.slots; slot++) {
		if (drag !== undefined || hotbar.has(slot)) slots.push(slot);
	}

	return (
		<frame
			key="Hotbar"
			ref={frameRef}
			AnchorPoint={new Vector2(0.5, 1)}
			BackgroundTransparency={1}
			Position={UDim2.fromScale(0.5, 1 - HotbarConfig.bottom)}
			Size={UDim2.fromScale(1, HotbarConfig.slotSize)}
		>
			<uilistlayout
				FillDirection={Enum.FillDirection.Horizontal}
				HorizontalAlignment={Enum.HorizontalAlignment.Center}
				VerticalAlignment={Enum.VerticalAlignment.Bottom}
				SortOrder={Enum.SortOrder.LayoutOrder}
			/>
			{slots.map((slot) => {
				const tool = hotbar.get(slot);
				const targeted = slot === target;
				return (
					// Each holder is a slot plus its share of the gap, so spacing scales with the slot.
					// LayoutOrder is the slot number; dropping reads it back (drag.ts).
					<frame
						key={`Slot${slot + 1}`}
						BackgroundTransparency={1}
						LayoutOrder={slot}
						Size={UDim2.fromScale(1, 1)}
					>
						<uiaspectratioconstraint
							AspectRatio={1 + HotbarConfig.gap}
							DominantAxis={Enum.DominantAxis.Height}
						/>
						<frame
							AnchorPoint={new Vector2(0.5, 1)}
							BackgroundTransparency={1}
							Position={UDim2.fromScale(0.5, 1)}
							Size={UDim2.fromScale(slotScale, 1)}
						>
							{tool !== undefined ? (
								<ItemTile
									tool={tool}
									equipped={tool === equipped}
									dimmed={tool === drag?.tool}
									keyLabel={KEY_LABELS[slot]}
									onPress={(start) => pressAtom({ tool, source: "hotbar", start })}
								/>
							) : (
								<EmptySlot keyLabel={KEY_LABELS[slot]} targeted={targeted} />
							)}
							{tool !== undefined && targeted && (
								<frame
									key="TargetGlow"
									BackgroundColor3={TARGET_GLOW}
									BackgroundTransparency={0.75}
									BorderSizePixel={0}
									Size={UDim2.fromScale(1, 1)}
									ZIndex={6}
								/>
							)}
						</frame>
					</frame>
				);
			})}
		</frame>
	);
}
