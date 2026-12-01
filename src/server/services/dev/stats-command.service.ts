import { OnStart, Service } from "@flamework/core";
import Log from "@rbxts/log";
import { PlayerDataService } from "server/services/data/player-data.service";
import { StatsService } from "server/services/stats/stats.service";
import { VitalsService } from "server/services/vitals/vitals.service";
import { StatsConfig } from "shared/config/stats";
import { Vessels } from "shared/definitions/vessels";
import { MAIN_STATS, type MainStat } from "shared/modules/stats";
import { registerDevCommand } from "./dev-commands";
import { findName, fmt, parseDevValue } from "./dev-values";

const SHORT_NAMES: Record<string, MainStat> = {
	str: "strength",
	dex: "dexterity",
	end: "endurance",
	occ: "occult",
	con: "connection",
};

const USAGE =
	"Usage: /stats <strength|dexterity|endurance|occult|connection|all> <n | +n | -n>, /stats show, /stats reset " +
	"(short names: str dex end occ con)";

/**
 * STUDIO ONLY. Main stat testing (values are ALLOCATED points; the vessel's +3 is on top):
 *   /stats dex 10        set Dexterity to 10
 *   /stats con +2        add 2 Connection (2 on the default build unlocks Reservoir)
 *   /stats str -1        remove 1 Strength
 *   /stats all 35        every stat to 35 (capped)
 *   /stats show          print totals and every derived value
 *   /stats reset         back to a new character
 * Vitals are refilled afterwards so new maximums show up full.
 */
@Service()
export class StatsCommandService implements OnStart {
	constructor(
		private readonly stats: StatsService,
		private readonly vitals: VitalsService,
		private readonly playerData: PlayerDataService,
	) {}

	public onStart(): void {
		registerDevCommand("/stats", (player, [name, value]) => {
			const lower = name?.lower();
			if (lower === undefined || lower === "show") {
				this.report(player);
				return;
			}
			if (lower === "reset") {
				this.stats.resetStats(player);
				this.vitals.restore(player);
				this.report(player);
				return;
			}
			const stat = SHORT_NAMES[lower] ?? findName(MAIN_STATS, name);
			const targets = lower === "all" ? MAIN_STATS : stat !== undefined ? [stat] : undefined;
			if (targets === undefined || value === undefined) {
				Log.Warn(USAGE);
				return;
			}
			for (const stat of targets) {
				if (!this.setStat(player, stat, value)) {
					Log.Warn(USAGE);
					return;
				}
			}
			this.vitals.restore(player);
			this.report(player);
		});
	}

	/** Moves one stat's allocated points to the requested value, within the cap. */
	private setStat(player: Player, stat: MainStat, value: string): boolean {
		const data = this.playerData.get(player);
		if (data === undefined) return true;
		const vesselBonus =
			data.vessel !== undefined && Vessels.get(data.vessel).stat === stat ? StatsConfig.vesselStatBonus : 0;
		const maxAllocated = StatsConfig.statCap - vesselBonus;
		const current = data.stats.allocated[stat];
		const parsed = parseDevValue(value, current, maxAllocated);
		if (parsed === undefined) return false;
		const target = math.clamp(math.floor(parsed), 0, maxAllocated);
		const delta = target - current;
		if (delta > 0) {
			this.stats.grantPoints(player, delta, "studio /stats command");
			const rejection = this.stats.allocate(player, stat, delta);
			if (rejection !== undefined) Log.Warn("/stats {Stat} rejected: {Reason}", stat, rejection);
		} else if (delta < 0) {
			this.stats.refund(player, stat, -delta, false);
		}
		return true;
	}

	private report(player: Player): void {
		const data = this.playerData.get(player);
		const d = this.stats.getDerived(player);
		if (data === undefined || d === undefined) {
			Log.Warn("/stats: {Player}'s data isn't loaded yet", player.Name);
			return;
		}
		const t = d.totals;
		const lines = [
			`── Main stats: ${player.Name} (vessel: ${data.vessel ?? "none"}, unspent: ${data.stats.unspentPoints}) ──`,
			`STR ${t.strength}  DEX ${t.dexterity}  END ${t.endurance}  OCC ${t.occult}  CON ${t.connection}`,
			`Max Health ${fmt(d.maxHealth)}  Stamina ${fmt(d.maxStamina)}  Auxiliary ${fmt(d.maxAuxiliary)}  Reservoir ${fmt(d.maxReservoir)}${d.hasReservoir ? "" : " (locked)"}`,
			`Carry ${fmt(d.carryCapacity)}u  Max Pain ${fmt(d.maxPain)}  Pain reduction ${fmt(d.painReduction * 100)}%`,
			`Max Sanity ${fmt(d.maxSanity)} (+${fmt(d.sanityBonus)})  Max Brain Integrity ${fmt(d.maxBrainIntegrity)}  Max Consciousness ${fmt(d.maxConsciousness)}  Depth Affinity ${fmt(d.depthAffinity)}`,
			`Parry ${fmt(d.parryStrength)} (chip -${fmt(d.parryChipReduction * 100)}%)  STR scaling ${fmt(d.strengthScaling)}  DEX scaling ${fmt(d.dexterityScaling)}`,
			`Dodge ${fmt(d.dodgeWindowSeconds)}s  Stealth ${fmt(d.stealth * 100)}%  Explore x${fmt(d.explorationSpeedMultiplier)}  Combat move ${fmt(d.combatMoveStuds)}  Initiative ${fmt(d.baseInitiative)}`,
			`Ailments: physical resist ${fmt(d.physicalAilmentResistance * 100)}%  mental resist ${fmt(d.mentalAilmentResistance * 100)}%  potency +${fmt(d.ailmentPotency * 100)}%`,
			`Passives: ${d.passives.size() > 0 ? d.passives.join(", ") : "none"}`,
		];
		print(lines.join("\n"));
	}
}
