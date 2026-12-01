import React, { useEffect, useState } from "@rbxts/react";
import { TextService } from "@rbxts/services";
import { useSmoothedNumber } from "client/ui/hooks/use-smoothed-number";
import { FrameBorder, frameScale } from "./frame-border";
import { InventoryFonts, rarityOf } from "./inventory.config";

interface ToolLook {
	name: string;
	icon: string;
	quantity?: number;
	color?: Color3;
}

function readLook(tool: Tool): ToolLook {
	const quantity = tool.GetAttribute("Quantity");
	const color = tool.GetAttribute("Color");
	return {
		name: tool.Name,
		icon: tool.TextureId,
		quantity: typeIs(quantity, "number") ? quantity : undefined,
		color: typeIs(color, "Color3") ? color : undefined,
	};
}

/** Re-renders when the tool's name, icon or attributes change. */
function useToolLook(tool: Tool): ToolLook {
	const [look, setLook] = useState(() => readLook(tool));
	useEffect(() => {
		setLook(readLook(tool));
		const update = () => setLook(readLook(tool));
		const connections = [
			tool.AttributeChanged.Connect(update),
			tool.GetPropertyChangedSignal("Name").Connect(update),
			tool.GetPropertyChangedSignal("TextureId").Connect(update),
		];
		return () => connections.forEach((c) => c.Disconnect());
	}, [tool]);
	return look;
}

interface ItemTileProps {
	tool: Tool;
	equipped: boolean;
	/** Mouse / touch went down on the tile (GUI pixels). Omit for a display-only tile (the drag ghost). */
	onPress?: (position: Vector2) => void;
	/** Shaded: this tile is the one being dragged. */
	dimmed?: boolean;
	layoutOrder?: number;
	/** Small label above the tile (the hotbar key). */
	keyLabel?: string;
}

/** Name text height as a fraction of the tile; smaller only when a name needs it to fit (see fitNameSize). */
const NAME_TEXT = 0.19;
/** Name box, as a fraction of the tile. */
const NAME_WIDTH = 0.8;
const NAME_HEIGHT = 0.62;
/** Measured with the enum version of the tile font (TextService.GetTextSize takes an Enum.Font). */
const NAME_FONT = Enum.Font.Merriweather;
const UNBOUNDED = new Vector2(math.huge, math.huge);

/**
 * Largest text size up to `start` at which the name fits its box without
 * splitting a word across lines (which TextWrapped does when a word is wider
 * than the box).
 */
function fitNameSize(name: string, start: number, width: number, height: number): number {
	const words = name.split(" ").filter((word) => word !== "");
	for (let size = start; size > 6; size--) {
		const wordsFit = words.every((word) => TextService.GetTextSize(word, size, NAME_FONT, UNBOUNDED).X <= width);
		if (wordsFit && TextService.GetTextSize(name, size, NAME_FONT, new Vector2(width, math.huge)).Y <= height) {
			return size;
		}
	}
	return 6;
}

const BADGE_FILL = Color3.fromRGB(238, 232, 210);
const BADGE_EDGE = Color3.fromRGB(28, 28, 30);
const KEY_TEXT = Color3.fromRGB(225, 228, 230);
/** Equipped tile: how much bigger it grows, and how far its colour moves toward white. */
/** Hovered tile colour multiplier (below 1 = darker). */
const HOVER_DARKEN = 0.85;
const EQUIPPED_GROW = 0.08;
const EQUIPPED_BRIGHTEN = 0.35;
const WHITE = new Color3(1, 1, 1);

/** Tint on the frame and key number of the equipped item. */
const EQUIPPED_TINT = Color3.fromRGB(255, 198, 96);

function scale(color: Color3, by: number): Color3 {
	return new Color3(math.min(color.R * by, 1), math.min(color.G * by, 1), math.min(color.B * by, 1));
}

/**
 * One square item tile in the reference style: the rarity colour fills only
 * the inside of the frame art (so the frame's light band reads against the
 * panel behind it), the frame on top, then the icon or the name in a small
 * serif, and a cream count badge just above the bottom edge. The equipped item
 * grows slightly, brightens, and gets a gold frame and key number.
 */
export function ItemTile({ tool, equipped, onPress, dimmed, layoutOrder, keyLabel }: ItemTileProps) {
	const look = useToolLook(tool);
	const rarity = rarityOf(tool);
	const [hovered, setHovered] = useState(false);
	const [size, setSize] = useState(0);
	// Hover darkens the tile; being equipped brightens it (below).
	const base = scale(look.color ?? rarity.color, hovered ? HOVER_DARKEN : 1);
	// 0 → 1 as the item is equipped, eased so the tile grows and brightens smoothly.
	const equipT = useSmoothedNumber(equipped ? 1 : 0, 14);
	const textSize =
		size > 0
			? fitNameSize(look.name, math.max(math.floor(size * NAME_TEXT), 8), size * NAME_WIDTH, size * NAME_HEIGHT)
			: 8;
	// Colour fills up to the border band's inner edge (1 px under it so no gap shows).
	const inset = math.max(math.floor(rarity.frame.inner * frameScale(rarity.frame, size)) - 1, 0);

	return (
		<frame
			BackgroundTransparency={1}
			LayoutOrder={layoutOrder}
			Size={UDim2.fromScale(1, 1)}
			Change={{ AbsoluteSize: (rbx) => setSize(rbx.AbsoluteSize.Y) }}
		>
			<uiaspectratioconstraint AspectRatio={1} />
			<imagebutton
				key="Tile"
				AnchorPoint={new Vector2(0.5, 0.5)}
				AutoButtonColor={false}
				BackgroundTransparency={1}
				Image=""
				Position={UDim2.fromScale(0.5, 0.5)}
				Size={UDim2.fromScale(1, 1)}
				Event={{
					InputBegan: (_, input) => {
						const inputType = input.UserInputType;
						if (inputType === Enum.UserInputType.MouseButton1 || inputType === Enum.UserInputType.Touch) {
							onPress?.(new Vector2(input.Position.X, input.Position.Y));
						}
					},
					MouseEnter: () => setHovered(true),
					MouseLeave: () => setHovered(false),
				}}
			>
				{/* Grows about its centre (the button is centre-anchored). */}
				<uiscale Scale={equipT.map((t) => 1 + EQUIPPED_GROW * t)} />
				<frame
					key="Fill"
					BackgroundColor3={equipT.map((t) => base.Lerp(WHITE, EQUIPPED_BRIGHTEN * t))}
					BorderSizePixel={0}
					Position={UDim2.fromOffset(inset, inset)}
					Size={new UDim2(1, -2 * inset, 1, -2 * inset)}
					ZIndex={1}
				>
					{/* Lit from above, slightly darker toward the bottom. */}
					<uigradient
						Color={new ColorSequence(new Color3(1, 1, 1), new Color3(0.84, 0.84, 0.84))}
						Rotation={90}
					/>
				</frame>
				<FrameBorder art={rarity.frame} tile={size} color={equipped ? EQUIPPED_TINT : undefined} zIndex={2} />
				{look.icon !== "" ? (
					<imagelabel
						key="Icon"
						AnchorPoint={new Vector2(0.5, 0.5)}
						BackgroundTransparency={1}
						Image={look.icon}
						Position={UDim2.fromScale(0.5, 0.5)}
						Size={UDim2.fromScale(0.68, 0.68)}
						ScaleType={Enum.ScaleType.Fit}
						ZIndex={3}
					/>
				) : (
					<textlabel
						key="Name"
						AnchorPoint={new Vector2(0.5, 0.5)}
						BackgroundTransparency={1}
						FontFace={InventoryFonts.tile}
						LineHeight={0.9}
						Position={UDim2.fromScale(0.5, 0.48)}
						Size={UDim2.fromScale(NAME_WIDTH, NAME_HEIGHT)}
						Text={look.name}
						TextColor3={rarity.text}
						TextSize={textSize}
						TextTruncate={Enum.TextTruncate.AtEnd}
						TextWrapped={true}
						ZIndex={3}
					/>
				)}
				{look.quantity !== undefined && (
					<frame
						key="Quantity"
						// Just inside the border, clear of the middle connector on the bottom edge.
						AnchorPoint={new Vector2(0.5, 1)}
						AutomaticSize={Enum.AutomaticSize.X}
						BackgroundColor3={BADGE_FILL}
						BorderSizePixel={0}
						Position={new UDim2(0.5, 0, 1, -inset - 2)}
						Size={UDim2.fromScale(0, 0.16)}
						ZIndex={4}
					>
						<uistroke Color={BADGE_EDGE} Thickness={1} />
						<uipadding PaddingLeft={new UDim(0, 3)} PaddingRight={new UDim(0, 3)} />
						<textlabel
							AutomaticSize={Enum.AutomaticSize.X}
							BackgroundTransparency={1}
							FontFace={InventoryFonts.small}
							Size={UDim2.fromScale(0, 1)}
							Text={`x${look.quantity}`}
							TextColor3={BADGE_EDGE}
							TextSize={math.max(math.floor(size * 0.13), 6)}
							ZIndex={4}
						/>
					</frame>
				)}
				{dimmed && (
					<frame
						key="DragShade"
						BackgroundColor3={new Color3(0, 0, 0)}
						BackgroundTransparency={0.45}
						BorderSizePixel={0}
						Size={UDim2.fromScale(1, 1)}
						ZIndex={5}
					/>
				)}
			</imagebutton>
			{keyLabel !== undefined && (
				<textlabel
					key="Key"
					AnchorPoint={new Vector2(0.5, 1)}
					BackgroundTransparency={1}
					FontFace={InventoryFonts.small}
					Position={new UDim2(0.5, 0, 0, -2)}
					Size={UDim2.fromScale(0.4, 0.24)}
					Text={keyLabel}
					TextColor3={equipped ? EQUIPPED_TINT : KEY_TEXT}
					TextScaled={true}
					TextStrokeTransparency={0.4}
				/>
			)}
		</frame>
	);
}
