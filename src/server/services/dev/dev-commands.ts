import Log from "@rbxts/log";
import { Players, RunService, TextChatService } from "@rbxts/services";

type Handler = (player: Player, args: string[]) => void;

/**
 * STUDIO-ONLY chat commands (e.g. "/vitals stamina 2").
 *
 * Two independent routes, so a command works regardless of chat setup:
 *  1. A TextChatCommand under TextChatService. When Roblox matches it, the
 *     message is swallowed (not shown in chat).
 *  2. Player.Chatted on the server, which fires for any message that was
 *     actually sent (new and legacy chat). Studio has been seen firing both
 *     for one message, so `run` skips an immediate repeat.
 */
const handlers = new Map<string, Handler>();
let chattedHooked = false;
let warnedLegacy = false;

/**
 * Legacy chat ("old Roblox chat") is deprecated and may never deliver the
 * message to the server, so commands can't run. Say so once, clearly.
 */
function warnIfLegacyChat() {
	if (warnedLegacy || TextChatService.ChatVersion === Enum.ChatVersion.TextChatService) return;
	warnedLegacy = true;
	warn(
		"[DevCommands] This place uses the old (legacy) chat, so /vitals and /stats may not run. " +
			"Fix: Explorer → TextChatService → set ChatVersion to TextChatService, then press Play again.",
	);
}

/**
 * Last command each player ran. In practice Studio can fire BOTH routes for one
 * message (TextChatCommand and Chatted), so a repeat of the same message within
 * a moment is treated as the same send and skipped.
 */
const lastRun = new Map<Player, { message: string; at: number }>();
const DUPLICATE_WINDOW = 0.5;

function run(player: Player, message: string, via: string): boolean {
	const words = message.split(" ").filter((word) => word !== "");
	const alias = words[0]?.lower();
	const handler = alias !== undefined ? handlers.get(alias) : undefined;
	if (handler === undefined) return false;
	const now = os.clock();
	const last = lastRun.get(player);
	if (last !== undefined && last.message === message && now - last.at < DUPLICATE_WINDOW) return true;
	lastRun.set(player, { message, at: now });
	Log.Info("{Player} ran {Message} (via {Route})", player.Name, message, via);
	handler(
		player,
		words.filter((_, index) => index > 0),
	);
	return true;
}

function hookChatted() {
	if (chattedHooked) return;
	chattedHooked = true;
	const hook = (player: Player) => player.Chatted.Connect((message) => run(player, message, "Chatted"));
	Players.PlayerRemoving.Connect((player) => lastRun.delete(player));
	Players.PlayerAdded.Connect(hook);
	for (const player of Players.GetPlayers()) hook(player);
}

function addTextChatCommand(alias: string) {
	if (TextChatService.ChatVersion !== Enum.ChatVersion.TextChatService) return;
	let folder = TextChatService.FindFirstChild("DevCommands");
	if (folder === undefined) {
		folder = new Instance("Folder");
		folder.Name = "DevCommands";
		folder.Parent = TextChatService;
	}
	const command = new Instance("TextChatCommand");
	command.Name = alias.sub(2);
	command.PrimaryAlias = alias;
	command.Parent = folder;
	command.Triggered.Connect((source, message) => {
		const player = Players.GetPlayerByUserId(source.UserId);
		if (player !== undefined) run(player, message, "TextChatCommand");
	});
}

export function registerDevCommand(alias: string, handler: Handler): void {
	if (!RunService.IsStudio()) return;
	handlers.set(alias.lower(), handler);
	hookChatted();
	addTextChatCommand(alias);
	warnIfLegacyChat();
	Log.Info("Dev command {Alias} registered", alias);
}
