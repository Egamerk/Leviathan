import { useEffect, useState } from "@rbxts/react";
import { GuiService, Workspace } from "@rbxts/services";

/**
 * Height in pixels of a ScreenGui that doesn't ignore the top-bar inset: the
 * same height that Scale sizes on screen-level UI are measured against.
 * Updates when the window is resized.
 */
export function useScreenHeight(): number {
	const read = () => {
		const camera = Workspace.CurrentCamera;
		const [topLeft] = GuiService.GetGuiInset();
		return camera !== undefined ? camera.ViewportSize.Y - topLeft.Y : 0;
	};
	const [height, setHeight] = useState(read);
	useEffect(() => {
		const camera = Workspace.CurrentCamera;
		if (camera === undefined) return;
		setHeight(read());
		const connection = camera.GetPropertyChangedSignal("ViewportSize").Connect(() => setHeight(read()));
		return () => connection.Disconnect();
	}, []);
	return height;
}
