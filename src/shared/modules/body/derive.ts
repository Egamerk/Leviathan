import { BodyConfig } from "shared/config/body";
import type { DerivedStats } from "shared/modules/stats/types";
import { BODY_VALUES, BodyContext, type BodyPass } from "./context";
import { MECHANICS } from "./mechanics";
import {
	BODY_STATS,
	type BodyReadout,
	type BodyState,
	type BodyStatName,
	LIMBS,
	type LimbId,
	type LimbReadout,
	type LimbState,
} from "./types";
import { fraction, maxBloodFor, maxMuscleFor } from "./util";

export { fraction, maxBloodFor, maxMuscleFor } from "./util";

const C = BodyConfig;

/** Min / max for every plain body stat. Main stats raise some maximums. */
export function bodyLimits(
	stats: DerivedStats,
	weightKg: number,
): { min: Record<BodyStatName, number>; max: Record<BodyStatName, number> } {
	const max: Record<BodyStatName, number> = {
		sanity: stats.maxSanity,
		brainIntegrity: stats.maxBrainIntegrity,
		consciousness: stats.maxConsciousness,
		pain: stats.maxPain,
		opium: C.maxOpium,
		immunity: C.maxImmunity,
		blood: maxBloodFor(weightKg) * C.maxBloodRatio,
		bloodViscosity: C.maxViscosity,
		hunger: C.needsMax,
		thirst: C.needsMax,
		oxygen: C.maxOxygen,
		spO2: 100,
		adrenaline: C.maxAdrenaline,
		exertion: C.maxExertion,
		weightKg: C.maxWeightKg,
	};
	const min = {} as Record<BodyStatName, number>;
	for (const stat of BODY_STATS) min[stat] = 0;
	min.bloodViscosity = C.minViscosity;
	min.weightKg = C.minWeightKg;
	return { min, max };
}

/** A healthy, rested body: everything full, no pain, no drugs. */
export function defaultBody(stats: DerivedStats, weightKg: number = C.defaultWeightKg): BodyState {
	const limbs = {} as Record<LimbId, LimbState>;
	for (const limb of LIMBS) {
		const muscle = maxMuscleFor(limb, stats);
		limbs[limb] = { muscle, skin: muscle * C.skinHealthRatio };
	}
	return {
		sanity: stats.maxSanity,
		brainIntegrity: stats.maxBrainIntegrity,
		consciousness: stats.maxConsciousness,
		pain: 0,
		opium: 0,
		immunity: C.maxImmunity,
		blood: maxBloodFor(weightKg),
		bloodViscosity: C.baseViscosity,
		hunger: C.needsFull,
		thirst: C.needsFull,
		oxygen: C.maxOxygen,
		spO2: C.startingSpO2,
		adrenaline: 0,
		exertion: 0,
		weightKg,
		limbs,
	};
}

/** Clamp every value into its range (ranges move when main stats change). */
export function clampBody(state: BodyState, stats: DerivedStats): BodyState {
	const weightKg = math.clamp(state.weightKg, C.minWeightKg, C.maxWeightKg);
	const { min, max } = bodyLimits(stats, weightKg);
	const clamped = { ...state, weightKg };
	for (const stat of BODY_STATS) clamped[stat] = math.clamp(state[stat], min[stat], max[stat]);
	const limbs = {} as Record<LimbId, LimbState>;
	for (const limb of LIMBS) {
		const maxMuscle = maxMuscleFor(limb, stats);
		limbs[limb] = {
			muscle: math.clamp(state.limbs[limb].muscle, 0, maxMuscle),
			skin: math.clamp(state.limbs[limb].skin, 0, maxMuscle * C.skinHealthRatio),
		};
	}
	clamped.limbs = limbs;
	return clamped;
}

/** Pain actually added after Endurance's reduction (CHARACTER STATS → Pain). */
export function receivedPain(rawPain: number, stats: DerivedStats): number {
	return math.max(rawPain, 0) * (1 - stats.painReduction);
}

function limbReadouts(state: BodyState, stats: DerivedStats): Record<LimbId, LimbReadout> {
	const limbs = {} as Record<LimbId, LimbReadout>;
	for (const limb of LIMBS) {
		const maxMuscle = maxMuscleFor(limb, stats);
		const maxSkin = maxMuscle * C.skinHealthRatio;
		limbs[limb] = {
			maxMuscle,
			maxSkin,
			muscleFraction: fraction(state.limbs[limb].muscle, maxMuscle),
			skinFraction: fraction(state.limbs[limb].skin, maxSkin),
			regenPerTurn: C.muscleRegenPerTurn + C.muscleRegenPerTurnOfMax * maxMuscle,
		};
	}
	return limbs;
}

function settled(a: BodyPass, b: BodyPass): boolean {
	for (const value of BODY_VALUES) {
		if (math.abs(a.values[value] - b.values[value]) > C.settleTolerance) return false;
	}
	for (const stat of BODY_STATS) {
		if (math.abs((a.rates[stat] ?? 0) - (b.rates[stat] ?? 0)) > C.settleTolerance) return false;
	}
	return true;
}

let warnedUnsettled = false;

/**
 * Pure: every computed CHARACTER STATS value. All enabled mechanics run
 * simultaneously against the previous pass; passes repeat until values settle.
 * `healthFraction` is current / max Health (from Vitals).
 */
export function deriveBody(
	state: BodyState,
	stats: DerivedStats,
	healthFraction = 1,
	mechanics = MECHANICS,
): BodyReadout {
	const { min, max } = bodyLimits(stats, state.weightKg);
	const limbs = limbReadouts(state, stats);

	let pass: BodyPass | undefined;
	let done = false;
	for (let i = 0; i < C.maxPasses && !done; i++) {
		const ctx = new BodyContext(state, stats, healthFraction, limbs, pass);
		for (const mechanic of mechanics) {
			if (C.mechanics[mechanic.id] !== false) mechanic.apply(ctx);
		}
		const result = ctx.combine();
		done = pass !== undefined && settled(pass, result);
		pass = result;
	}
	if (!done && !warnedUnsettled) {
		warnedUnsettled = true;
		warn(`[Body] values did not settle within ${C.maxPasses} passes; using the last pass`);
	}
	const p = pass!;
	const v = p.values;
	const maxBlood = maxBloodFor(state.weightKg);

	return {
		limbs,
		max,
		min,
		painNullified: v.painNullified,
		effectivePain: v.feltPain,
		respiratoryRate: v.respiratoryRate,
		heartRate: v.heartRate,
		systolic: v.systolic,
		diastolic: v.diastolic,
		oxygenDemand: v.oxygenDemand,
		oxygenIntake: v.oxygenIntake,
		oxygenDelivery: v.oxygenDelivery,
		viscosity: v.viscosity,
		perMinute: p.rates,
		targets: p.targets,
		sources: p.sources,
		maxBlood,
		bloodLoss: math.max(maxBlood - state.blood, 0),
		bloodRegenPerMinute: p.rates.blood ?? 0,
		sanityPositives: p.tags.sanityPositive,
		sanityNegatives: p.tags.sanityNegative,
		sanityDriftPerMinute: p.rates.sanity ?? 0,
		ritualTimeReduction: v.ritualTimeReduction,
		physicalDamagePenalty: v.physicalDamagePenalty,
		moveReduction: v.moveReduction,
		carryCapacity: v.carryCapacity,
	};
}

/**
 * Applies each per-minute rate over `minutes` (unclamped; callers clamp). A
 * rate with a target stops on it rather than crossing it. Keep `minutes`
 * small (see `MAX_STEP_MINUTES`) so rates are re-derived as values move.
 */
export function advanceBody(state: BodyState, readout: BodyReadout, minutes: number): BodyState {
	const advanced = { ...state };
	for (const stat of BODY_STATS) {
		const perMinute = readout.perMinute[stat];
		if (perMinute === undefined) continue;
		let value = state[stat] + perMinute * minutes;
		const target = readout.targets[stat];
		if (target !== undefined && (state[stat] - target) * (value - target) <= 0) value = target;
		advanced[stat] = value;
	}
	return advanced;
}

/** Longest single step a tick applies before re-deriving rates (game-minutes). */
export const MAX_STEP_MINUTES = 0.25;
