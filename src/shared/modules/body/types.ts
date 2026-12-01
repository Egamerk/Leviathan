import type { BodySources } from "./context";

/** Limbs with their own Muscle / Skin Health (Trello: Limbs/Body → DESCRIPTION). */
export const LIMBS = ["head", "torso", "leftArm", "rightArm", "leftLeg", "rightLeg"] as const;
export type LimbId = (typeof LIMBS)[number];

export interface LimbState {
	/** Muscle Health, 0..max (max = ratio × max Health). */
	muscle: number;
	/** "Skin" Health (Armor Integrity for divers later), 0..max. */
	skin: number;
}

/**
 * The stored half of the CHARACTER STATS card: values that go up and down.
 * Health and Stamina stay in `Vitals`. Everything computed from these lives
 * in `BodyReadout`. Session state, not persisted (like Vitals).
 */
export interface BodyState {
	/** 0..maxSanity (100 + Occult / Connection). */
	sanity: number;
	/** 0..maxBrainIntegrity. */
	brainIntegrity: number;
	/** 0..maxConsciousness. */
	consciousness: number;
	/** 0..maxPain. Raw pain; Opium hides some of it (see effectivePain). */
	pain: number;
	/** 0..maxOpium. */
	opium: number;
	/** 0..maxImmunity. */
	immunity: number;
	/** Millilitres, 0..maxBlood × maxBloodRatio. */
	blood: number;
	/** Centipoise. */
	bloodViscosity: number;
	/** 0..needsMax; 100 = full. */
	hunger: number;
	/** 0..needsMax; 100 = full. */
	thirst: number;
	/** Tank oxygen, 0..maxOxygen. */
	oxygen: number;
	/** Blood oxygen saturation %, 0..100. */
	spO2: number;
	/** Placeholder value, 0..maxAdrenaline. Affects nothing yet. */
	adrenaline: number;
	/** Physical effort, 0..maxExertion. Placeholder until stamina feeds it. */
	exertion: number;
	/** Body weight in kg; sets max Blood. */
	weightKg: number;
	limbs: Record<LimbId, LimbState>;
}

/** The plain-number fields of BodyState (everything except limbs). */
export type BodyStatName = Exclude<keyof BodyState, "limbs">;

export const BODY_STATS: readonly BodyStatName[] = [
	"sanity",
	"brainIntegrity",
	"consciousness",
	"pain",
	"opium",
	"immunity",
	"blood",
	"bloodViscosity",
	"hunger",
	"thirst",
	"oxygen",
	"spO2",
	"adrenaline",
	"exertion",
	"weightKg",
];

export interface LimbReadout {
	readonly maxMuscle: number;
	readonly maxSkin: number;
	/** muscle / maxMuscle, 0..1 */
	readonly muscleFraction: number;
	readonly skinFraction: number;
	/** Muscle Health regained per player turn in combat. */
	readonly regenPerTurn: number;
}

/** Everything computed from BodyState + derived main stats + current Health. */
export interface BodyReadout {
	readonly limbs: Readonly<Record<LimbId, LimbReadout>>;

	/** Ranges each stored value is clamped to. */
	readonly max: Readonly<Record<BodyStatName, number>>;
	readonly min: Readonly<Record<BodyStatName, number>>;

	// Pain
	/** Pain Opium is currently hiding. */
	readonly painNullified: number;
	/** What the body actually feels: pain - painNullified. */
	readonly effectivePain: number;

	// Vitals
	readonly respiratoryRate: number;
	readonly heartRate: number;
	readonly systolic: number;
	readonly diastolic: number;

	// Oxygen
	/** Oxygen the body needs, units/min. */
	readonly oxygenDemand: number;
	/** Oxygen drawn from the tank, units/min. */
	readonly oxygenIntake: number;
	/** How well blood carries oxygen, 0..1. */
	readonly oxygenDelivery: number;
	/** Blood viscosity after hydration etc. (cP). */
	readonly viscosity: number;

	/** Per-minute change of each stored value (applied while ticking). */
	readonly perMinute: Readonly<Partial<Record<BodyStatName, number>>>;
	/** Where target-seeking rates stop (e.g. blood at max, SpO2 at 98). */
	readonly targets: Readonly<Partial<Record<BodyStatName, number>>>;
	/** Every mechanic's contribution to each value and rate. */
	readonly sources: BodySources;

	// Blood
	readonly maxBlood: number;
	readonly bloodLoss: number;
	/** ml/min, positive toward max from below, negative from above. */
	readonly bloodRegenPerMinute: number;

	// Sanity
	readonly sanityPositives: readonly string[];
	readonly sanityNegatives: readonly string[];
	/** Sanity change per minute from those factors. */
	readonly sanityDriftPerMinute: number;

	// Limb debuffs (General card)
	/** Fraction Ritual Casting time is cut by (arms + head under 50%). */
	readonly ritualTimeReduction: number;
	/** Flat damage taken off physical attacks (missing arm Muscle Health). */
	readonly physicalDamagePenalty: number;
	/** Fraction off combat move distance / walk speed (legs). */
	readonly moveReduction: number;
	/** Carry capacity after torso / leg injuries. */
	readonly carryCapacity: number;
}
