import React, { useBinding, useEffect, useRef } from "@rbxts/react";
import { RunService } from "@rbxts/services";
import { equippedToolAtom } from "client/store/inventory";
import { useAtom } from "client/ui/hooks/use-atom";
import { dragAtom } from "./drag";
import { HotbarConfig } from "./inventory.config";
import { ItemTile } from "./item-tile";

/**
 * Feel of the dragged item. It hangs from the cursor by its top edge and stays
 * pinned there (so it always looks held); only its angle moves. It swings like
 * a pendulum pushed by how the mouse speeds up and slows down, and leans back a
 * little while moving (air drag), then settles when the mouse stops.
 */
const Swing = {
	/** Gravity in pixels / s², scaled by tile size (so it feels the same at any resolution). */
	gravityPerTile: 40,
	/** How quickly the swing dies down. */
	swingDamping: 6,
	/**
	 * How much the mouse's acceleration pushes the swing (1 = a real pendulum). A cursor
	 * accelerates far harder than anything you'd hang, so this keeps it to a sway.
	 */
	swingStrength: 0.06,
	/**
	 * Lean while moving steadily. Steady lean = atan(speed × airDrag ÷ gravity); with a
	 * ~52 px tile, 0.75 leans about 10° at 500 px/s.
	 */
	airDrag: 0.75,
	/**
	 * Smoothing of the mouse's measured speed (per second). Mouse input arrives in
	 * uneven steps; without this the swing would jitter.
	 */
	velocitySmoothing: 14,
	/** Furthest the item can swing either way, in degrees. */
	maxAngle: 25,
	/** How far up the tile the cursor grips it, as a fraction of the tile (0 = top edge). */
	gripDepth: 0.08,
} as const;

/** Module-level so useAtom gets a stable getter. */
const draggedTool = () => dragAtom()?.tool;

function HangingTile({ tool, equipped }: { tool: Tool; equipped: boolean }) {
	const start = dragAtom()?.position ?? Vector2.zero;
	const [grip, setGrip] = useBinding(start);
	const [angle, setAngle] = useBinding(0);
	const container = useRef<Frame>();

	useEffect(() => {
		let last = start;
		let velocityX = 0;
		let theta = 0;
		let omega = 0;
		const connection = RunService.RenderStepped.Connect((rawDt) => {
			const dt = math.clamp(rawDt, 1 / 240, 1 / 30);
			const position = dragAtom()?.position ?? last;
			const tile = container.current?.AbsoluteSize.X ?? 60;

			// Smoothed horizontal speed of the mouse, and how fast that is changing.
			const rawVelocityX = (position.X - last.X) / dt;
			last = position;
			const previousVelocityX = velocityX;
			velocityX += (rawVelocityX - velocityX) * (1 - math.exp(-Swing.velocitySmoothing * dt));
			const accelerationX = (velocityX - previousVelocityX) / dt;

			// Pendulum hanging from the cursor; theta > 0 swings the bottom to the left
			// (clockwise on screen), which is what moving right does.
			const length = tile * (0.5 - Swing.gripDepth) + tile * 0.05;
			const gravity = Swing.gravityPerTile * tile;
			const push = accelerationX * Swing.swingStrength + velocityX * Swing.airDrag;
			const alpha =
				(-gravity / length) * math.sin(theta) + (push / length) * math.cos(theta) - Swing.swingDamping * omega;
			omega += alpha * dt;
			theta += omega * dt;
			// At the limit, stop the swing there so it eases back instead of sticking.
			const limit = math.rad(Swing.maxAngle);
			if (math.abs(theta) > limit) {
				theta = math.clamp(theta, -limit, limit);
				omega = 0;
			}

			setGrip(position);
			setAngle(math.deg(theta));
		});
		return () => connection.Disconnect();
	}, []);

	return (
		// Twice the tile's height, centred on the grip, so Rotation (which turns about the
		// centre) swings the tile about the grip. The tile hangs in the lower half.
		<frame
			key="DragGhost"
			ref={container}
			AnchorPoint={new Vector2(0.5, 0.5)}
			BackgroundTransparency={1}
			Position={grip.map((p) => UDim2.fromOffset(p.X, p.Y))}
			Rotation={angle}
			Size={UDim2.fromScale(1, HotbarConfig.slotSize * 2)}
			ZIndex={20}
		>
			<uiaspectratioconstraint AspectRatio={0.5} DominantAxis={Enum.DominantAxis.Height} />
			<frame
				BackgroundTransparency={1}
				Position={UDim2.fromScale(0, 0.5 - Swing.gripDepth / 2)}
				Size={UDim2.fromScale(1, 0.5)}
				ZIndex={20}
			>
				<ItemTile tool={tool} equipped={equipped} />
			</frame>
		</frame>
	);
}

/** The item following the mouse while it is dragged. */
export function DragGhost() {
	const tool = useAtom(draggedTool);
	const equipped = useAtom(equippedToolAtom);
	if (tool === undefined) return undefined;
	return <HangingTile key="Hanging" tool={tool} equipped={tool === equipped} />;
}
