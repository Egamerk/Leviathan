import { Controller, OnStart } from "@flamework/core";
import Log from "@rbxts/log";
import { subscribe } from "@rbxts/charm";
import { ContextActionService, Players, StarterGui, TextChatService } from "@rbxts/services";
import type { OnCharacterAdded } from "client/lifecycles";
import { equippedToolAtom, hotbarAtom, hotbarSlotOf, inventoryOpenAtom, toolsAtom } from "client/store/inventory";
import { HotbarConfig, InventoryConfig } from "client/ui/screens/inventory/inventory.config";

/** A writable copy of the hotbar (roblox-ts can't copy a Map with `new Map(map)`). */
function copyHotbar(): Map<number, Tool> {
	const copy = new Map<number, Tool>();
	for (const [slot, tool] of hotbarAtom()) copy.set(slot, tool);
	return copy;
}

const SLOT_KEYS: Enum.KeyCode[] = [
	Enum.KeyCode.One,
	Enum.KeyCode.Two,
	Enum.KeyCode.Three,
	Enum.KeyCode.Four,
	Enum.KeyCode.Five,
	Enum.KeyCode.Six,
	Enum.KeyCode.Seven,
	Enum.KeyCode.Eight,
	Enum.KeyCode.Nine,
	Enum.KeyCode.Zero,
];

/**
 * Replaces Roblox's default backpack. Tracks the player's Tools (Backpack +
 * equipped) into `toolsAtom` in the order they were received, and keeps the
 * hotbar as its own list: a new tool goes on the hotbar while it has room,
 * otherwise into the inventory, and the player moves tools between them by
 * dragging. Binds the hotbar keys (1–9, 0) and the inventory toggle (`).
 */
@Controller()
export class InventoryController implements OnStart, OnCharacterAdded {
	private readonly logger = Log.ForContext(InventoryController);
	private readonly player = Players.LocalPlayer;
	private character?: Model;
	private readonly watched = new Map<Tool, RBXScriptConnection>();

	public onStart(): void {
		this.disableDefaultBackpack();
		subscribe(inventoryOpenAtom, (open) => this.setChatHidden(open));

		this.player.ChildAdded.Connect((child) => {
			if (child.IsA("Backpack")) this.watchContainer(child);
		});
		const backpack = this.player.FindFirstChildOfClass("Backpack");
		if (backpack) this.watchContainer(backpack);

		ContextActionService.BindAction(
			"InventoryHotbar",
			(_, state, input) => {
				if (state !== Enum.UserInputState.Begin) return Enum.ContextActionResult.Pass;
				const index = SLOT_KEYS.indexOf(input.KeyCode);
				if (index === -1 || index >= HotbarConfig.slots) return Enum.ContextActionResult.Pass;
				this.toggleEquip(hotbarAtom().get(index));
				return Enum.ContextActionResult.Sink;
			},
			false,
			...SLOT_KEYS,
		);
		ContextActionService.BindAction(
			"InventoryToggle",
			(_, state) => {
				if (state !== Enum.UserInputState.Begin) return Enum.ContextActionResult.Pass;
				inventoryOpenAtom((open) => !open);
				return Enum.ContextActionResult.Sink;
			},
			false,
			InventoryConfig.toggleKey,
		);
	}

	public onCharacterAdded(character: Model): void {
		this.character = character;
		this.watchContainer(character);
	}

	/** Equips `tool`, or unequips it if it is already in hand. */
	public toggleEquip(tool: Tool | undefined): void {
		const humanoid = this.character?.FindFirstChildOfClass("Humanoid");
		if (!tool || !humanoid || humanoid.Health <= 0) return;
		if (tool.Parent === this.character) humanoid.UnequipTools();
		else humanoid.EquipTool(tool);
	}

	/**
	 * Puts `tool` in hotbar `slot`. If another tool is there: when `tool` came
	 * from another hotbar slot the two swap; when it came from the inventory the
	 * other tool goes back to the inventory.
	 */
	public moveToHotbar(tool: Tool, slot: number): void {
		if (slot < 0 || slot >= HotbarConfig.slots) return;
		const hotbar = copyHotbar();
		const from = hotbarSlotOf(hotbar, tool);
		const occupant = hotbar.get(slot);
		if (from !== undefined) {
			hotbar.delete(from);
			if (occupant !== undefined && occupant !== tool) hotbar.set(from, occupant);
		}
		hotbar.set(slot, tool);
		hotbarAtom(hotbar);
	}

	/** Takes `tool` off the hotbar; it shows in the inventory instead. */
	public moveToInventory(tool: Tool): void {
		const hotbar = copyHotbar();
		const slot = hotbarSlotOf(hotbar, tool);
		if (slot === undefined) return;
		hotbar.delete(slot);
		hotbarAtom(hotbar);
	}

	/**
	 * Roblox's chat window sits over the top of the inventory panel and keeps
	 * catching clicks even after it fades, so it is hidden while the inventory is
	 * open. On close it goes back to how it was (left off if it was already off).
	 */
	private chatWasEnabled?: { window: boolean; inputBar: boolean };

	private setChatHidden(hidden: boolean): void {
		const window = TextChatService.FindFirstChildOfClass("ChatWindowConfiguration");
		const inputBar = TextChatService.FindFirstChildOfClass("ChatInputBarConfiguration");
		if (hidden) {
			this.chatWasEnabled = { window: window?.Enabled ?? false, inputBar: inputBar?.Enabled ?? false };
			if (window) window.Enabled = false;
			if (inputBar) inputBar.Enabled = false;
		} else if (this.chatWasEnabled) {
			if (window) window.Enabled = this.chatWasEnabled.window;
			if (inputBar) inputBar.Enabled = this.chatWasEnabled.inputBar;
			this.chatWasEnabled = undefined;
		}
	}

	/** The core backpack can't be disabled until the core scripts have loaded, so retry briefly. */
	private disableDefaultBackpack(): void {
		task.spawn(() => {
			for (let attempt = 0; attempt < 20; attempt++) {
				const [ok] = pcall(() => StarterGui.SetCoreGuiEnabled(Enum.CoreGuiType.Backpack, false));
				if (ok) return;
				task.wait(0.25);
			}
			this.logger.Warn("Could not disable the default backpack");
		});
	}

	private watchContainer(container: Instance): void {
		for (const child of container.GetChildren()) if (child.IsA("Tool")) this.track(child);
		container.ChildAdded.Connect((child) => {
			if (child.IsA("Tool")) this.track(child);
		});
		container.ChildRemoved.Connect(() => this.refreshEquipped());
		this.refreshEquipped();
	}

	private isHeld(tool: Tool): boolean {
		const parent = tool.Parent;
		return parent !== undefined && (parent === this.character || parent.IsA("Backpack"));
	}

	private track(tool: Tool): void {
		if (!this.watched.has(tool)) {
			this.watched.set(
				tool,
				tool.AncestryChanged.Connect(() => {
					// Backpack ⇄ character moves reparent through a frame; check once it settles.
					task.defer(() => {
						if (this.isHeld(tool)) return;
						this.watched.get(tool)?.Disconnect();
						this.watched.delete(tool);
						toolsAtom((tools) => tools.filter((t) => t !== tool));
						this.moveToInventory(tool);
						this.refreshEquipped();
					});
				}),
			);
			toolsAtom((tools) => [...tools, tool]);
			// A new tool takes the first empty hotbar slot, or goes to the inventory if there is none.
			for (let slot = 0; slot < HotbarConfig.slots; slot++) {
				if (!hotbarAtom().has(slot)) {
					this.moveToHotbar(tool, slot);
					break;
				}
			}
		}
		this.refreshEquipped();
	}

	private refreshEquipped(): void {
		equippedToolAtom(this.character?.FindFirstChildOfClass("Tool"));
	}
}
