import { OnStart, Service } from "@flamework/core";
import Log from "@rbxts/log";
import { registerDevCommand } from "./dev-commands";

interface TestItem {
	name: string;
	rarity: string;
	quantity?: number;
}

/** A spread of rarities, stack counts and name lengths for checking the hotbar and inventory. */
const TEST_ITEMS: readonly TestItem[] = [
	{ name: "Sword", rarity: "Common" },
	{ name: "Torch", rarity: "Common", quantity: 12 },
	{ name: "Rope", rarity: "Common", quantity: 3 },
	{ name: "Healing Salve", rarity: "Uncommon", quantity: 5 },
	{ name: "Iron Spear", rarity: "Rare" },
	{ name: "Lantern", rarity: "Common" },
	{ name: "Bandage", rarity: "Common", quantity: 20 },
	{ name: "Dagger", rarity: "Uncommon" },
	{ name: "War Hammer", rarity: "Epic" },
	{ name: "Compass", rarity: "Rare" },
	{ name: "Shortbow", rarity: "Common" },
	{ name: "Arrows", rarity: "Common", quantity: 64 },
	{ name: "Round Shield", rarity: "Uncommon" },
	{ name: "Crystal Staff", rarity: "Legendary" },
	{ name: "Ancient Greataxe", rarity: "Legendary" },
];

const TEST_TAG = "DevTestItem";

/**
 * STUDIO ONLY. Gives test Tools for the hotbar / inventory:
 *   /items          give the full test set (15 items)
 *   /items 5        give the first 5
 *   /items clear    remove the test items again
 */
@Service()
export class ItemsCommandService implements OnStart {
	public onStart(): void {
		registerDevCommand("/items", (player, [arg]) => {
			const backpack = player.FindFirstChildOfClass("Backpack");
			if (backpack === undefined) {
				Log.Warn("/items: {Player} has no Backpack yet", player.Name);
				return;
			}
			if (arg === "clear") {
				for (const container of [backpack, player.Character]) {
					for (const child of container?.GetChildren() ?? []) {
						if (child.IsA("Tool") && child.HasTag(TEST_TAG)) child.Destroy();
					}
				}
				return;
			}
			const count = arg !== undefined ? tonumber(arg) : undefined;
			if (arg !== undefined && count === undefined) {
				Log.Warn("Usage: /items, /items <count>, or /items clear");
				return;
			}
			TEST_ITEMS.filter((_, index) => index < (count ?? TEST_ITEMS.size())).forEach((item) => {
				const tool = new Instance("Tool");
				tool.Name = item.name;
				tool.RequiresHandle = false;
				tool.CanBeDropped = false;
				tool.SetAttribute("Rarity", item.rarity);
				if (item.quantity !== undefined) tool.SetAttribute("Quantity", item.quantity);
				tool.AddTag(TEST_TAG);
				tool.Parent = backpack;
			});
		});
	}
}
