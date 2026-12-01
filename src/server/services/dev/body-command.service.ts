import { OnStart, Service } from "@flamework/core";
import Log from "@rbxts/log";
import { BodyService } from "server/services/body/body.service";
import { StatsService } from "server/services/stats/stats.service";
import {
	BODY_STATS,
	BODY_VALUES,
	type BodyChange,
	type BodyReadout,
	type BodyValue,
	LIMBS,
	type LimbId,
	MECHANICS,
} from "shared/modules/body";
import { registerDevCommand } from "./dev-commands";
import { findName, fmt, parseDevValue } from "./dev-values";

const LIMB_PARTS = ["muscle", "skin", "both"] as const;

function reverseList<T extends defined>(list: readonly T[]): T[] {
	const reversed = new Array<T>();
	for (let i = list.size() - 1; i >= 0; i--) reversed.push(list[i]);
	return reversed;
}

const USAGE = [
	"Usage:",
	"  /body [show]                       print every character stat",
	"  /body <stat> <n | +n | -n | n%>    e.g. /body pain 40, /body blood -20%, /body opium +10",
	"  /body limb <limb|all> <muscle|skin|both> <n | +n | -n | n%>   e.g. /body limb leftLeg muscle 40%",
	"  /body hurt <n>                     add pain through Endurance's reduction",
	"  /body full                         healthy, rested body",
	"  /body tick on|off                  real-time (out of combat) changes; off by default",
	"  /body tick speed <x>               fast-forward multiplier, 0.1–600",
	"  /body sources                      which mechanic changed each value and rate",
	"  /body checkorder                   confirm mechanic order has no effect",
	`  stats: ${BODY_STATS.join(" ")}`,
	`  limbs: ${LIMBS.join(" ")}`,
].join("\n");

/**
 * STUDIO ONLY. Chat commands for every CHARACTER STATS value (Trello: Limbs/Body).
 * Each change prints the full readout so the formulas can be checked by eye.
 */
@Service()
export class BodyCommandService implements OnStart {
	constructor(
		private readonly body: BodyService,
		private readonly stats: StatsService,
	) {}

	public onStart(): void {
		registerDevCommand("/body", (player, args) => {
			const [command, a, b, c] = args;
			const lower = command?.lower();
			if (lower === undefined || lower === "show") return this.report(player);
			if (lower === "help") return print(USAGE);
			if (lower === "full") {
				this.body.restore(player);
				return this.report(player);
			}
			if (lower === "hurt") {
				const raw = a !== undefined ? tonumber(a) : undefined;
				if (raw === undefined) return Log.Warn(USAGE);
				const added = this.body.addPain(player, raw);
				if (added !== undefined) print(`/body hurt: ${fmt(raw)} raw pain → ${fmt(added)} after Endurance`);
				return this.report(player);
			}
			if (lower === "limb") {
				if (!this.setLimbs(player, a, b, c)) return Log.Warn(USAGE);
				return this.report(player);
			}
			if (lower === "tick") return this.tickCommand(player, a, b);
			if (lower === "sources") return this.sources(player);
			if (lower === "checkorder") return this.checkOrder(player);
			const stat = findName(BODY_STATS, command);
			const state = this.body.get(player);
			const readout = this.body.getReadout(player);
			if (stat === undefined || state === undefined || readout === undefined) return Log.Warn(USAGE);
			const value = parseDevValue(a, state[stat], readout.max[stat]);
			if (value === undefined) return Log.Warn(USAGE);
			this.body.set(player, { [stat]: value });
			this.report(player);
		});
	}

	private setLimbs(player: Player, limbText?: string, partText?: string, valueText?: string): boolean {
		const one = findName(LIMBS, limbText);
		const limbs: readonly LimbId[] | undefined =
			limbText?.lower() === "all" ? LIMBS : one !== undefined ? [one] : undefined;
		const part = findName(LIMB_PARTS, partText);
		const state = this.body.get(player);
		const readout = this.body.getReadout(player);
		if (limbs === undefined || part === undefined || state === undefined || readout === undefined) return false;
		for (const limb of limbs) {
			const current = state.limbs[limb];
			const info = readout.limbs[limb];
			const muscle = parseDevValue(valueText, current.muscle, info.maxMuscle);
			const skin = parseDevValue(valueText, current.skin, info.maxSkin);
			if (muscle === undefined || skin === undefined) return false;
			this.body.setLimb(player, limb, {
				muscle: part === "skin" ? current.muscle : muscle,
				skin: part === "muscle" ? current.skin : skin,
			});
		}
		return true;
	}

	private tickCommand(player: Player, mode?: string, value?: string): void {
		const lower = mode?.lower();
		if (lower === "on" || lower === "off") {
			this.body.setTicking(player, lower === "on");
		} else if (lower === "speed") {
			const speed = value !== undefined ? tonumber(value) : undefined;
			if (speed === undefined || !this.body.setTickSpeed(player, speed)) return Log.Warn(USAGE);
		} else {
			return Log.Warn(USAGE);
		}
		const on = this.body.isTicking(player) ? "ON" : "off";
		print(`/body tick: ${on}, speed x${fmt(this.body.getTickSpeed(player))}`);
	}

	private sources(player: Player): void {
		const r = this.body.getReadout(player);
		if (r === undefined) return Log.Warn("/body: {Player}'s data isn't loaded yet", player.Name);
		const describe = (changes: readonly BodyChange[]) =>
			changes
				.map((c) =>
					c.kind === "add"
						? `${c.source} ${c.amount >= 0 ? "+" : ""}${fmt(c.amount)}`
						: `${c.source} ×${fmt(c.amount)}`,
				)
				.join(", ");
		const lines = ["── Body sources (adds summed, then multipliers) ──"];
		for (const value of BODY_VALUES) {
			const changes = r.sources.values[value];
			if (changes === undefined) continue;
			lines.push(`  ${value} ${fmt(this.valueOf(r, value))} = ${describe(changes)}`);
		}
		lines.push("Per minute:");
		for (const stat of BODY_STATS) {
			const changes = r.sources.rates[stat];
			if (changes === undefined) continue;
			lines.push(`  ${stat} ${fmt(r.perMinute[stat] ?? 0)}/min = ${describe(changes)}`);
		}
		print(lines.join("\n"));
	}

	/** Derives with the mechanic list reversed and compares every value and rate. */
	private checkOrder(player: Player): void {
		const forward = this.body.getReadout(player);
		const backward = this.body.getReadout(player, reverseList(MECHANICS));
		if (forward === undefined || backward === undefined) return Log.Warn("/body: data isn't loaded yet");
		const mismatches = new Array<string>();
		for (const value of BODY_VALUES) {
			const a = this.valueOf(forward, value);
			const b = this.valueOf(backward, value);
			if (math.abs(a - b) > 1e-6) mismatches.push(`${value} ${fmt(a)} vs ${fmt(b)}`);
		}
		for (const stat of BODY_STATS) {
			const a = forward.perMinute[stat] ?? 0;
			const b = backward.perMinute[stat] ?? 0;
			if (math.abs(a - b) > 1e-6) mismatches.push(`${stat}/min ${fmt(a)} vs ${fmt(b)}`);
		}
		print(
			mismatches.size() === 0
				? "/body checkorder: identical with the mechanic list reversed"
				: `/body checkorder: MISMATCH ${mismatches.join("; ")}`,
		);
	}

	private valueOf(r: BodyReadout, value: BodyValue): number {
		const map: Record<BodyValue, number> = {
			respiratoryRate: r.respiratoryRate,
			oxygenDemand: r.oxygenDemand,
			oxygenIntake: r.oxygenIntake,
			oxygenDelivery: r.oxygenDelivery,
			heartRate: r.heartRate,
			systolic: r.systolic,
			diastolic: r.diastolic,
			viscosity: r.viscosity,
			feltPain: r.effectivePain,
			painNullified: r.painNullified,
			carryCapacity: r.carryCapacity,
			moveReduction: r.moveReduction,
			ritualTimeReduction: r.ritualTimeReduction,
			physicalDamagePenalty: r.physicalDamagePenalty,
		};
		return map[value];
	}

	private report(player: Player): void {
		const s = this.body.get(player);
		const r = this.body.getReadout(player);
		const d = this.stats.getDerived(player);
		if (s === undefined || r === undefined || d === undefined) {
			Log.Warn("/body: {Player}'s data isn't loaded yet", player.Name);
			return;
		}
		const of = (value: number, max: number) => `${fmt(value)}/${fmt(max)}`;
		const pct = (fraction: number) => `${fmt(fraction * 100)}%`;
		const list = (items: readonly string[]) => (items.size() > 0 ? items.join(", ") : "none");
		const perMinute = new Array<string>();
		for (const stat of BODY_STATS) {
			const rate = r.perMinute[stat];
			if (rate !== undefined && rate !== 0) perMinute.push(`${stat} ${rate > 0 ? "+" : ""}${fmt(rate)}`);
		}
		const lines = [
			`── Character stats: ${player.Name} ──`,
			`Sanity ${of(s.sanity, r.max.sanity)} (drift ${fmt(r.sanityDriftPerMinute)}/min; + ${list(r.sanityPositives)}; - ${list(r.sanityNegatives)})`,
			`Brain Integrity ${of(s.brainIntegrity, r.max.brainIntegrity)}  Consciousness ${of(s.consciousness, r.max.consciousness)}  Immunity ${of(s.immunity, r.max.immunity)}`,
			`Pain ${of(s.pain, r.max.pain)} → felt ${fmt(r.effectivePain)} (Opium hides ${fmt(r.painNullified)})  Endurance cuts incoming pain ${pct(d.painReduction)}`,
			`Opium ${of(s.opium, r.max.opium)}`,
			`Respiratory ${fmt(r.respiratoryRate)}/min  Heart ${fmt(r.heartRate)} bpm  BP ${fmt(r.systolic)}/${fmt(r.diastolic)}  Adrenaline ${of(s.adrenaline, r.max.adrenaline)}  Exertion ${of(s.exertion, r.max.exertion)}`,
			`Oxygen demand ${fmt(r.oxygenDemand)}/min  intake ${fmt(r.oxygenIntake)}/min  delivery ${pct(r.oxygenDelivery)}`,
			`Blood ${fmt(s.blood)}/${fmt(r.maxBlood)} ml (loss ${fmt(r.bloodLoss)}, regen ${fmt(r.bloodRegenPerMinute)} ml/min)  Viscosity ${fmt(s.bloodViscosity)} → ${fmt(r.viscosity)} cP  Weight ${fmt(s.weightKg)} kg`,
			`Hunger ${of(s.hunger, r.max.hunger)}  Thirst ${of(s.thirst, r.max.thirst)}  Oxygen ${of(s.oxygen, r.max.oxygen)}  SpO2 ${fmt(s.spO2)}%`,
			`Per minute: ${perMinute.size() > 0 ? perMinute.join("  ") : "nothing changing"}  (ticking ${this.body.isTicking(player) ? `ON x${fmt(this.body.getTickSpeed(player))}` : "off"})`,
			"Limbs (muscle / skin, regen per turn):",
		];
		for (const limb of LIMBS) {
			const l = s.limbs[limb];
			const info = r.limbs[limb];
			lines.push(
				`  ${limb}: ${of(l.muscle, info.maxMuscle)} (${pct(info.muscleFraction)}) / ${of(l.skin, info.maxSkin)}  +${fmt(info.regenPerTurn)}`,
			);
		}
		lines.push(
			`Limb debuffs: ritual time -${pct(r.ritualTimeReduction)}  physical damage -${fmt(r.physicalDamagePenalty)}  move -${pct(r.moveReduction)}  carry ${fmt(r.carryCapacity)}/${fmt(d.carryCapacity)}u`,
		);
		print(lines.join("\n"));
	}
}
