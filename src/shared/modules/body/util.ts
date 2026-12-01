import { BodyConfig } from "shared/config/body";
import type { DerivedStats } from "shared/modules/stats/types";
import type { LimbId } from "./types";

/** value / max clamped to 0..1 (0 when max is 0). */
export function fraction(value: number, max: number): number {
	return max > 0 ? math.clamp(value / max, 0, 1) : 0;
}

export function maxBloodFor(weightKg: number): number {
	return weightKg * BodyConfig.bloodMlPerKg;
}

export function maxMuscleFor(limb: LimbId, stats: DerivedStats): number {
	return BodyConfig.limbHealthRatio[limb] * stats.maxHealth;
}
