import React, { useState } from "@rbxts/react";
import { equippedToolAtom, inventoryToolsAtom } from "client/store/inventory";
import { useAtom } from "client/ui/hooks/use-atom";
import { useScreenHeight } from "client/ui/hooks/use-screen-height";
import { dragAtom, pressAtom } from "./drag";
import { HotbarConfig, InventoryConfig, InventoryFonts } from "./inventory.config";
import { ItemTile } from "./item-tile";

/** Gap between tiles in pixels. */
const GAP_PX = 6;
/** Padding inside the item group box, in pixels. */
const GROUP_PAD_PX = 5;
/** Room left for the scroll bar, in pixels. */
const SCROLLBAR_PX = 8;
/** Padding inside the panel, as a fraction of screen height. */
const PANEL_PAD = 0.014;

function PanelBackground() {
	if (InventoryConfig.panelImage !== undefined) {
		return (
			<imagelabel
				key="Background"
				BackgroundTransparency={1}
				Image={InventoryConfig.panelImage}
				ScaleType={Enum.ScaleType.Slice}
				SliceCenter={InventoryConfig.panelSlice}
				Size={UDim2.fromScale(1, 1)}
				ZIndex={0}
			/>
		);
	}
	// Until InventoryPanel.png is uploaded: the same look from plain instances.
	return (
		<frame
			key="Background"
			BackgroundColor3={InventoryConfig.panelColor}
			BackgroundTransparency={InventoryConfig.panelTransparency}
			Size={UDim2.fromScale(1, 1)}
			ZIndex={0}
		>
			<uicorner CornerRadius={new UDim(0, 6)} />
			<uistroke Color={Color3.fromRGB(18, 21, 25)} Thickness={2} />
		</frame>
	);
}

/**
 * Left-side inventory panel: every tool that isn't on the hotbar, as a grid
 * of tiles the same size as the hotbar's, as many per row as fit. The panel is as tall as its contents,
 * up to the screen's height less the top / bottom margins, then it scrolls.
 */
export function InventoryPanel({ frameRef }: { frameRef: React.Ref<Frame> }) {
	const tools = useAtom(inventoryToolsAtom);
	const equipped = useAtom(equippedToolAtom);
	const dragging = useAtom(dragAtom)?.tool;
	const screen = useScreenHeight();
	const [contentHeight, setContentHeight] = useState(0);

	const pad = math.round(screen * PANEL_PAD);
	const maxHeight = math.round(screen * (1 - InventoryConfig.top - InventoryConfig.bottom));
	const height = math.min(contentHeight + 2 * pad, maxHeight);
	// Same tile size as the hotbar. As many columns as fit in InventoryConfig.width,
	// then the panel is narrowed to wrap them exactly, so rows start flush left.
	const cell = math.floor(screen * HotbarConfig.slotSize);
	const room = screen * InventoryConfig.width - 2 * pad - SCROLLBAR_PX - 2 * GROUP_PAD_PX;
	const columns = math.max(1, math.floor((room + GAP_PX) / (cell + GAP_PX)));
	const width = columns * cell + (columns - 1) * GAP_PX + 2 * GROUP_PAD_PX + SCROLLBAR_PX + 2 * pad;
	const header = math.round(cell * 0.42);

	return (
		<frame
			key="Panel"
			ref={frameRef}
			BackgroundTransparency={1}
			Position={UDim2.fromScale(InventoryConfig.left, InventoryConfig.top)}
			Size={UDim2.fromOffset(width, height)}
		>
			<PanelBackground />
			<frame key="Content" BackgroundTransparency={1} Size={UDim2.fromScale(1, 1)} ZIndex={1}>
				<uipadding
					PaddingLeft={new UDim(0, pad)}
					PaddingRight={new UDim(0, pad)}
					PaddingTop={new UDim(0, pad)}
					PaddingBottom={new UDim(0, pad)}
				/>
				<scrollingframe
					key="Sections"
					AutomaticCanvasSize={Enum.AutomaticSize.Y}
					BackgroundTransparency={1}
					BorderSizePixel={0}
					CanvasSize={new UDim2()}
					ScrollBarImageColor3={InventoryConfig.mutedText}
					ScrollBarThickness={4}
					ScrollingDirection={Enum.ScrollingDirection.Y}
					Size={UDim2.fromScale(1, 1)}
				>
					<uipadding PaddingRight={new UDim(0, SCROLLBAR_PX)} />
					<uilistlayout
						SortOrder={Enum.SortOrder.LayoutOrder}
						Padding={new UDim(0, 4)}
						Change={{ AbsoluteContentSize: (rbx) => setContentHeight(rbx.AbsoluteContentSize.Y) }}
					/>
					<frame key="Header" BackgroundTransparency={1} LayoutOrder={1} Size={new UDim2(1, 0, 0, header)}>
						<textlabel
							key="Title"
							BackgroundTransparency={1}
							FontFace={InventoryFonts.title}
							Size={UDim2.fromScale(0.7, 1)}
							Text="Tools"
							TextColor3={InventoryConfig.headerText}
							TextScaled={true}
							TextXAlignment={Enum.TextXAlignment.Left}
						/>
						<textlabel
							key="Count"
							AnchorPoint={new Vector2(1, 0.5)}
							BackgroundTransparency={1}
							FontFace={InventoryFonts.small}
							Position={UDim2.fromScale(1, 0.5)}
							Size={UDim2.fromScale(0.2, 0.6)}
							Text={tostring(tools.size())}
							TextColor3={InventoryConfig.mutedText}
							TextScaled={true}
							TextXAlignment={Enum.TextXAlignment.Right}
						/>
					</frame>
					<frame
						key="Divider"
						BackgroundColor3={InventoryConfig.divider}
						BackgroundTransparency={0.5}
						BorderSizePixel={0}
						LayoutOrder={2}
						Size={new UDim2(1, 0, 0, 1)}
					/>
					<textlabel
						key="Group"
						BackgroundTransparency={1}
						FontFace={InventoryFonts.small}
						LayoutOrder={3}
						Size={new UDim2(1, 0, 0, math.max(math.round(cell * 0.2), 8))}
						Text="ITEMS"
						TextColor3={InventoryConfig.mutedText}
						TextScaled={true}
						TextXAlignment={Enum.TextXAlignment.Left}
					/>
					<frame
						key="Items"
						AutomaticSize={Enum.AutomaticSize.Y}
						BackgroundColor3={InventoryConfig.groupColor}
						BackgroundTransparency={InventoryConfig.groupTransparency}
						LayoutOrder={4}
						Size={new UDim2(1, 0, 0, cell + 2 * GROUP_PAD_PX)}
					>
						<uicorner CornerRadius={new UDim(0, 3)} />
						<uistroke Color={InventoryConfig.groupEdge} Thickness={1} Transparency={0.3} />
						<uipadding
							PaddingLeft={new UDim(0, GROUP_PAD_PX)}
							PaddingRight={new UDim(0, GROUP_PAD_PX)}
							PaddingTop={new UDim(0, GROUP_PAD_PX)}
							PaddingBottom={new UDim(0, GROUP_PAD_PX)}
						/>
						<uigridlayout
							CellPadding={UDim2.fromOffset(GAP_PX, GAP_PX)}
							CellSize={UDim2.fromOffset(cell, cell)}
							FillDirectionMaxCells={columns}
							SortOrder={Enum.SortOrder.LayoutOrder}
						/>
						{tools.map((tool, index) => (
							<ItemTile
								key={`Item${index}`}
								tool={tool}
								equipped={tool === equipped}
								dimmed={tool === dragging}
								layoutOrder={index}
								onPress={(start) => pressAtom({ tool, source: "inventory", start })}
							/>
						))}
					</frame>
				</scrollingframe>
			</frame>
		</frame>
	);
}
