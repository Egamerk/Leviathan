import { OnStart, Service } from "@flamework/core";
import { subscribe } from "@rbxts/charm";
import { Players, RunService } from "@rbxts/services";
import type { OnPlayerDataLoaded, OnPlayerLeaving } from "server/lifecycles";
import { StatsService } from "server/services/stats/stats.service";
import { VitalsService } from "server/services/vitals/vitals.service";
import { bodyAtom, playerDataAtom, withEntry } from "server/store";
import {
	advanceBody,
	type BodyMechanic,
	type BodyReadout,
	type BodyState,
	type BodyStatName,
	clampBody,
	defaultBody,
	deriveBody,
	MAX_STEP_MINUTES,
	type LimbId,
	type LimbState,
	receivedPain,
} from "shared/modules/body";

/** Seconds between real-time body ticks. */
const TICK_INTERVAL = 1;
const MIN_TICK_SPEED = 0.1;
const MAX_TICK_SPEED = 600;

/**
 * Owns each player's character stats (Trello: Limbs/Body → CHARACTER STATS):
 * pain, blood, sanity, limbs and the rest. Values are always clamped to the
 * ranges from main stats, including when stats change.
 *
 * Real time (out of combat): while ticking is on for a player (dev command for
 * now), per-minute rates from the body mechanics are applied about once a
 * second. In-combat (turn-based) timing comes later with the combat system.
 * Other systems change values ONLY through `set` / `change` / `setLimb` / `addPain`.
 */
@Service()
export class BodyService implements OnStart, OnPlayerDataLoaded, OnPlayerLeaving {
	constructor(
		private readonly stats: StatsService,
		private readonly vitals: VitalsService,
	) {}

	/** Max Health each body was last clamped against, so limbs can keep their % when it changes. */
	private readonly lastMaxHealth = new Map<Player, number>();
	/** Players whose body changes in real time. Off by default. */
	private readonly ticking = new Set<Player>();
	/** Fast-forward multiplier per player (1 = real time). */
	private readonly tickSpeed = new Map<Player, number>();

	public onStart(): void {
		// Real time (out of combat): apply per-minute rates about once a second.
		let elapsed = 0;
		RunService.Heartbeat.Connect((dt) => {
			elapsed += dt;
			if (elapsed < TICK_INTERVAL) return;
			const seconds = elapsed;
			elapsed = 0;
			for (const player of this.ticking) this.tick(player, (seconds / 60) * this.getTickSpeed(player));
		});

		// Main stats move some maximums (Sanity, Pain, limb health): re-clamp everyone.
		subscribe(playerDataAtom, () => {
			for (const player of Players.GetPlayers()) {
				const current = this.get(player);
				const derived = this.stats.getDerived(player);
				if (current === undefined || derived === undefined) continue;
				// Limb health is a share of max Health: keep each limb's % rather than its absolute value.
				const previous = this.lastMaxHealth.get(player);
				const scale = previous !== undefined && previous > 0 ? derived.maxHealth / previous : 1;
				if (scale === 1) {
					this.write(player, current);
					continue;
				}
				const limbs = {} as Record<LimbId, LimbState>;
				for (const [limb, l] of pairs(current.limbs)) {
					limbs[limb] = { muscle: l.muscle * scale, skin: l.skin * scale };
				}
				this.write(player, { ...current, limbs });
			}
		});
	}

	public onPlayerDataLoaded(player: Player): void {
		this.restore(player);
	}

	public onPlayerLeaving(player: Player): void {
		this.lastMaxHealth.delete(player);
		this.ticking.delete(player);
		this.tickSpeed.delete(player);
		bodyAtom((map) => withEntry(map, player.UserId, undefined));
	}

	public get(player: Player): Readonly<BodyState> | undefined {
		return bodyAtom().get(player.UserId);
	}

	/** Every computed value (heart rate, blood pressure, limb debuffs…). */
	public getReadout(player: Player, mechanics?: readonly BodyMechanic[]): BodyReadout | undefined {
		const state = this.get(player);
		return state && this.readoutFor(player, state, mechanics);
	}

	/** Readout for a given state (used mid-tick, before the state is written back). */
	private readoutFor(
		player: Player,
		state: Readonly<BodyState>,
		mechanics?: readonly BodyMechanic[],
	): BodyReadout | undefined {
		const derived = this.stats.getDerived(player);
		if (derived === undefined) return undefined;
		const vitals = this.vitals.get(player);
		const healthFraction = vitals && derived.maxHealth > 0 ? vitals.health / derived.maxHealth : 1;
		return deriveBody(state, derived, healthFraction, mechanics);
	}

	/** Overwrite some plain stats (clamped). Returns false if the player isn't loaded. */
	public set(player: Player, values: Partial<Record<BodyStatName, number>>): boolean {
		const current = this.get(player);
		if (current === undefined) return false;
		return this.write(player, { ...current, ...values });
	}

	/** Add (or subtract) to plain stats, clamped. */
	public change(player: Player, deltas: Partial<Record<BodyStatName, number>>): boolean {
		const current = this.get(player);
		if (current === undefined) return false;
		const updated = { ...current };
		for (const [stat, delta] of pairs(deltas)) updated[stat] = current[stat] + delta;
		return this.write(player, updated);
	}

	/** Overwrite one limb's Muscle and/or Skin Health (clamped). */
	public setLimb(player: Player, limb: LimbId, values: Partial<LimbState>): boolean {
		const current = this.get(player);
		if (current === undefined) return false;
		return this.write(player, {
			...current,
			limbs: { ...current.limbs, [limb]: { ...current.limbs[limb], ...values } },
		});
	}

	/** Add pain from a source; Endurance reduces it first. Returns the pain actually added. */
	public addPain(player: Player, rawPain: number): number | undefined {
		const derived = this.stats.getDerived(player);
		const current = this.get(player);
		if (derived === undefined || current === undefined) return undefined;
		const added = receivedPain(rawPain, derived);
		this.write(player, { ...current, pain: current.pain + added });
		return added;
	}

	/** Turn real-time body changes on or off for a player (off by default). */
	public setTicking(player: Player, on: boolean): void {
		if (on) this.ticking.add(player);
		else this.ticking.delete(player);
	}

	/** Fast-forward multiplier while ticking (clamped 0.1–600). */
	public setTickSpeed(player: Player, speed: number): boolean {
		// `speed !== speed` catches NaN, which math.clamp would pass through.
		if (speed !== speed) return false;
		this.tickSpeed.set(player, math.clamp(speed, MIN_TICK_SPEED, MAX_TICK_SPEED));
		return true;
	}

	public isTicking(player: Player): boolean {
		return this.ticking.has(player);
	}

	public getTickSpeed(player: Player): number {
		return this.tickSpeed.get(player) ?? 1;
	}

	/**
	 * Advance one player's body by `minutes` of real time, in steps of at most
	 * MAX_STEP_MINUTES so rates are re-derived as values move (fast-forward
	 * doesn't skip stages such as rationing below 30% tank).
	 */
	private tick(player: Player, minutes: number): void {
		const derived = this.stats.getDerived(player);
		let state = this.get(player);
		if (state === undefined || derived === undefined || !(minutes > 0)) return;
		let remaining = minutes;
		while (remaining > 0) {
			const step = math.min(remaining, MAX_STEP_MINUTES);
			remaining -= step;
			const readout = this.readoutFor(player, state);
			if (readout === undefined) return;
			state = clampBody(advanceBody(state, readout, step), derived);
		}
		this.write(player, state);
	}

	/** Back to a healthy, rested body (keeps body weight). */
	public restore(player: Player): boolean {
		const derived = this.stats.getDerived(player);
		if (derived === undefined) return false;
		const weight = this.get(player)?.weightKg;
		this.lastMaxHealth.set(player, derived.maxHealth);
		bodyAtom((map) => withEntry(map, player.UserId, defaultBody(derived, weight)));
		return true;
	}

	private write(player: Player, state: BodyState): boolean {
		const derived = this.stats.getDerived(player);
		if (derived === undefined) return false;
		this.lastMaxHealth.set(player, derived.maxHealth);
		bodyAtom((map) => withEntry(map, player.UserId, clampBody(state, derived)));
		return true;
	}
}
