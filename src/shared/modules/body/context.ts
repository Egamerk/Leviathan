import type { DerivedStats } from "shared/modules/stats/types";
import type { BodyState, BodyStatName, LimbId, LimbReadout } from "./types";

/**
 * Instant body values that mechanics contribute to. Each is rebuilt from
 * scratch every pass: (sum of adds) × (product of multipliers), then clamped.
 */
export const BODY_VALUES = [
	"respiratoryRate",
	"oxygenDemand",
	"oxygenIntake",
	"oxygenDelivery",
	"heartRate",
	"systolic",
	"diastolic",
	"viscosity",
	"feltPain",
	"painNullified",
	"carryCapacity",
	"moveReduction",
	"ritualTimeReduction",
	"physicalDamagePenalty",
] as const;
export type BodyValue = (typeof BODY_VALUES)[number];

/** Ranges applied after combining. Values not listed are unclamped. */
export const VALUE_RANGES: Partial<Record<BodyValue, { min?: number; max?: number }>> = {
	respiratoryRate: { min: 0 },
	heartRate: { min: 30, max: 220 },
	systolic: { min: 0 },
	diastolic: { min: 0 },
	carryCapacity: { min: 0 },
	moveReduction: { min: 0, max: 1 },
};

export type SanityTagList = "sanityPositive" | "sanityNegative";

/** One contribution, kept so the readout can show who changed what. */
export interface BodyChange {
	readonly source: string;
	readonly kind: "add" | "multiply";
	readonly amount: number;
}

export interface BodySources {
	readonly values: Partial<Record<BodyValue, readonly BodyChange[]>>;
	readonly rates: Partial<Record<BodyStatName, readonly BodyChange[]>>;
}

/** The result of one pass: what every mechanic contributed, combined. */
export interface BodyPass {
	readonly values: Readonly<Record<BodyValue, number>>;
	readonly rates: Readonly<Partial<Record<BodyStatName, number>>>;
	/** Values some rates are heading for; a tick stops on them instead of crossing. */
	readonly targets: Readonly<Partial<Record<BodyStatName, number>>>;
	readonly sources: BodySources;
	readonly tags: Readonly<Record<SanityTagList, readonly string[]>>;
}

/**
 * A plug-in piece of body behaviour (pain, blood, oxygen, later temperature…).
 * All mechanics run SIMULTANEOUSLY: each reads the same snapshot through
 * `ctx.get` and only contributes. None can see another's output from the same
 * pass, so the order mechanics are listed in never changes the result.
 */
export interface BodyMechanic {
	readonly id: string;
	apply(ctx: BodyContext): void;
}

/** What a mechanic sees and writes during one pass. */
export class BodyContext {
	private readonly adds = new Map<BodyValue, BodyChange[]>();
	private readonly multipliers = new Map<BodyValue, BodyChange[]>();
	private readonly rateChanges = new Map<BodyStatName, BodyChange[]>();
	private readonly rateTargets: Partial<Record<BodyStatName, number>> = {};
	private readonly tagLists: Record<SanityTagList, string[]> = { sanityPositive: [], sanityNegative: [] };

	constructor(
		public readonly state: Readonly<BodyState>,
		public readonly stats: DerivedStats,
		public readonly healthFraction: number,
		public readonly limbs: Readonly<Record<LimbId, LimbReadout>>,
		/** The previous pass, or undefined on the first pass. */
		private readonly snapshot: BodyPass | undefined,
	) {}

	/** A value from the previous pass (0 on the first pass). Never this pass's contributions. */
	public get(value: BodyValue): number {
		return this.snapshot?.values[value] ?? 0;
	}

	/** Whether any mechanic contributed to `value` in the previous pass. */
	public has(value: BodyValue): boolean {
		return this.snapshot?.sources.values[value] !== undefined;
	}

	public add(value: BodyValue, amount: number, source: string): void {
		push(this.adds, value, { source, kind: "add", amount });
	}

	public multiply(value: BodyValue, factor: number, source: string): void {
		push(this.multipliers, value, { source, kind: "multiply", amount: factor });
	}

	/**
	 * Per-minute change to a stored value (applied only while the body ticks).
	 * Pass `toward` when the change heads for a value (e.g. blood regen toward
	 * max): the tick stops there instead of overshooting.
	 */
	public rate(stat: BodyStatName, perMinute: number, source: string, toward?: number): void {
		push(this.rateChanges, stat, { source, kind: "add", amount: perMinute });
		if (toward !== undefined) this.rateTargets[stat] = toward;
	}

	public tag(list: SanityTagList, label: string): void {
		this.tagLists[list].push(label);
	}

	/** Combine every contribution, order-free: (sum of adds) × (product of multipliers), then clamp. */
	public combine(): BodyPass {
		const values = {} as Record<BodyValue, number>;
		const valueSources: Partial<Record<BodyValue, BodyChange[]>> = {};
		for (const value of BODY_VALUES) {
			const adds = this.adds.get(value) ?? [];
			const factors = this.multipliers.get(value) ?? [];
			let sum = 0;
			for (const change of adds) sum += change.amount;
			let product = 1;
			for (const change of factors) product *= change.amount;
			const range = VALUE_RANGES[value];
			values[value] = math.clamp(sum * product, range?.min ?? -math.huge, range?.max ?? math.huge);
			if (adds.size() + factors.size() > 0) valueSources[value] = [...adds, ...factors];
		}
		const rates: Partial<Record<BodyStatName, number>> = {};
		const rateSources: Partial<Record<BodyStatName, BodyChange[]>> = {};
		for (const [stat, changes] of this.rateChanges) {
			let sum = 0;
			for (const change of changes) sum += change.amount;
			rates[stat] = sum;
			rateSources[stat] = changes;
		}
		return {
			values,
			rates,
			targets: { ...this.rateTargets },
			sources: { values: valueSources, rates: rateSources },
			tags: {
				sanityPositive: [...this.tagLists.sanityPositive],
				sanityNegative: [...this.tagLists.sanityNegative],
			},
		};
	}
}

function push<K>(map: Map<K, BodyChange[]>, key: K, change: BodyChange): void {
	const list = map.get(key);
	if (list) list.push(change);
	else map.set(key, [change]);
}
