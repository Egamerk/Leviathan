/**
 * Character stat ("body") tunables. Trello: Limbs/Body → CHARACTER STATS,
 * DESCRIPTION (limb health) and General (limb debuffs).
 *
 * Nothing in the game reads these yet: they are the numbers and formulas the
 * future body / medical systems will use. Values marked DECIDED weren't on the
 * board; the reasoning is in docs/STATS.md.
 */
export const BodyConfig = {
	// ── Limbs (DESCRIPTION card) ──────────────────────────────────────────────
	/** Muscle Health per limb as a multiple of max Health. */
	limbHealthRatio: {
		head: 0.35,
		torso: 0.65,
		leftArm: 0.5,
		rightArm: 0.5,
		leftLeg: 0.5,
		rightLeg: 0.5,
	},
	/** "Skin" Health max as a multiple of the limb's max Muscle Health. DECIDED: 1 (card says "determined by" Muscle Health) */
	skinHealthRatio: 1,
	/** "a flat 0.25 per player turn + 2% of the max health of the limb" */
	muscleRegenPerTurn: 0.25,
	muscleRegenPerTurnOfMax: 0.02,
	/** "In-between battles Muscle Health regenerates at a rate of 0.017/sec" */
	muscleRegenPerSecond: 0.017,

	// ── Limb debuffs (General card) ───────────────────────────────────────────
	arms: {
		/** "If under 50% Muscle Health reduce time in Ritual Casting by 15% [Per Arm]" */
		ritualThreshold: 0.5,
		ritualTimeReduction: 0.15,
		/** "Reduces damage by a flat 0.2 for all physical attacks for every 10% missing muscle health" (per arm) */
		damagePenaltyPerStep: 0.2,
		damagePenaltyStep: 0.1,
	},
	legs: {
		/** "If under 75%-25% Muscle Health reduce maximum move distance ... (from -1% to -15% at 25%)" [Per Leg] */
		moveStartThreshold: 0.75,
		moveFullThreshold: 0.25,
		moveMinReduction: 0.01,
		moveMaxReduction: 0.15,
		/** "If under 50% Muscle Health Reduce Carry Weight by 2.5% of its maximum" [Per Leg] */
		carryThreshold: 0.5,
		carryReduction: 0.025,
	},
	torso: {
		/** "If under 75% Muscle Health, reduce Carry Weight by 2u + 5% maximum Carry Weight" */
		carryThreshold: 0.75,
		carryFlat: 2,
		carryReduction: 0.05,
	},
	head: {
		/** "If under 50% Muscle Health reduce time in Ritual Casting by 15%" */
		ritualThreshold: 0.5,
		ritualTimeReduction: 0.15,
	},

	// ── Pain & Opium ─────────────────────────────────────────────────────────
	/** "For every point of pain, gain 0.06/m of Respiratory Rate" */
	respiratoryPerPain: 0.06,
	/** Opium "scales from 0-X". DECIDED: X = 100; the card only defines 0-50 so far. */
	maxOpium: 100,
	/** "0-50: Nullify 0.3 pain level for every limb on the body [per] point of Opium" */
	opiumPainPerLimb: 0.3,
	/** The tier above only covers this much opium; points past it don't nullify more pain (yet). */
	opiumPainTierCap: 50,
	/** Opium "slows down Respiratory Rate and in turn lowers Heart Rate". DECIDED per opium point. */
	opiumRespiratoryPerPoint: 0.08,
	opiumHeartRatePerPoint: 0.2,

	// ── Mechanics on/off (shared/modules/body/mechanics) ─────────────────────
	/** Switch a mechanic off to remove its effect everywhere. New mechanics add an entry here. */
	mechanics: {
		baseline: true,
		exertion: true,
		breathing: true,
		opium: true,
		pain: true,
		rationing: true,
		tank: true,
		hydration: true,
		blood: true,
		oxygenation: true,
		hypoxia: true,
		heart: true,
		limbs: true,
		sanity: true,
	} as Record<string, boolean>,
	/** Body values settle by repeating the simultaneous pass until nothing moves more than this. */
	settleTolerance: 0.0001,
	maxPasses: 10,

	// ── Oxygen chain ─────────────────────────────────────────────────────────
	/** Oxygen the body needs at rest, units/min. DECIDED: equals intake at 20 breaths × 0.25. */
	baseOxygenDemand: 5,
	/** Tank units drawn per breath. DECIDED: a 100-unit tank lasts ~20 min at rest. */
	airPerBreath: 0.25,
	/** Rationing (passive, designer): below this tank fraction breathing is cut... */
	rationingThreshold: 0.3,
	/** ...by up to this much at an empty tank, in proportion. DECIDED: 30%. */
	rationingMaxCut: 0.3,
	/** SpO2 rises toward this while oxygen keeps up. */
	healthySpO2Target: 98,
	/** DECIDED rates, SpO2 points per minute. */
	spO2RecoveryPerMinute: 2,
	spO2LossPerMinute: 10,
	/** Hypoxia, DECIDED: heart +1 bpm per SpO2 point below healthySpO2 (95). */
	hypoxiaHeartRatePerPoint: 1,
	hypoxiaConsciousnessThreshold: 90,
	consciousnessLossPerPoint: 2,
	hypoxiaBrainThreshold: 80,
	brainLossPerPoint: 0.5,

	// ── Exertion & hydration ─────────────────────────────────────────────────
	/** Exertion 0..100, placeholder until stamina feeds it. */
	maxExertion: 100,
	/** DECIDED: demand +1% and heart +0.3 bpm per exertion point. */
	exertionDemandPerPoint: 0.01,
	exertionHeartRatePerPoint: 0.3,
	/** DECIDED: below 50 Thirst, viscosity +0.04 cP per point. */
	thirstViscosityThreshold: 50,
	viscosityPerThirstPoint: 0.04,

	// ── Breathing & heart ────────────────────────────────────────────────────
	/** Resting breaths per minute (designer). */
	baseRespiratoryRate: 20,
	/** "with a base rate of 72 bpm" */
	baseHeartRate: 72,
	/** Adrenaline is a placeholder value (no tiers, no effect yet). DECIDED range 0..100. */
	maxAdrenaline: 100,
	/** "Blood Pressure: will attempt to offset at +- 1.5bpm to equalize". DECIDED: per mmHg systolic outside the healthy band. */
	heartRatePerSystolicOffset: 1.5,
	/** Pain is listed as a stress factor. DECIDED: +0.2 bpm per effective pain. */
	heartRatePerPain: 0.2,
	/** Health card: lower health → faster heart rate. DECIDED: up to +20 bpm at 0 health, linear. */
	heartRateAtZeroHealth: 20,
	minHeartRate: 30,
	maxHeartRate: 220,

	// ── Blood ────────────────────────────────────────────────────────────────
	/**
	 * Small blood loss is harmless (designer): oxygen delivery stays 100% until
	 * more than 10% is lost, then drops in proportion (delivery = fraction ÷ 0.9,
	 * so it starts falling smoothly from 100% at exactly 10% lost).
	 */
	bloodDeliveryThreshold: 0.9,
	/** "approximately 70 milliliters per kg" */
	bloodMlPerKg: 70,
	/** Starting body weight. DECIDED: 75 kg for every vessel until the board gives per-vessel weights. */
	defaultWeightKg: 75,
	minWeightKg: 30,
	maxWeightKg: 200,
	/** Blood can sit above max ("if you are above/below your maximum blood"). DECIDED: up to 120%. */
	maxBloodRatio: 1.2,
	/**
	 * Blood moves toward max at this rate (ml/min) scaled by Hunger/100. DECIDED:
	 * the card's "100/Hunger" reads as Hunger/100 (fuller = faster), base 10 ml/min.
	 */
	bloodRegenMlPerMinute: 10,
	/** "Healthy blood pressure is around 120/80 give or take 5" */
	baseSystolic: 120,
	baseDiastolic: 80,
	healthyBand: 5,
	/** DECIDED: mmHg change per 100% of blood volume away from max (losing 20% → -20/-12). */
	systolicPerBloodFraction: 100,
	diastolicPerBloodFraction: 60,
	/** Viscosity in centipoise. DECIDED: base 4 (normal blood), range 1-10. */
	baseViscosity: 4,
	minViscosity: 1,
	maxViscosity: 10,
	/** DECIDED: thicker blood raises pressure, mmHg per cP above base. */
	systolicPerViscosity: 5,
	diastolicPerViscosity: 3,

	// ── Needs, oxygen, immunity ──────────────────────────────────────────────
	/** Hunger / Thirst are "X-100-0": 100 is full, over-eating goes past it. DECIDED: X = 120. */
	needsFull: 100,
	needsMax: 120,
	/** Armor cards: "Oxygen: 100". */
	maxOxygen: 100,
	/** SpO2 is a fixed 0-100 scale; healthy is 95-100. DECIDED: start at 98. */
	startingSpO2: 98,
	healthySpO2: 95,
	/** Immunity "X-100-0". DECIDED: X = 100 until something raises it. */
	maxImmunity: 100,

	// ── Sanity drift (CHARACTER STATS → Sanity) ──────────────────────────────
	/**
	 * "will never just decrease for existing": drift = (positives - negatives) × rate.
	 * DECIDED: 0.5 Sanity per minute per net factor, and the factor thresholds below.
	 */
	sanityPerFactorPerMinute: 0.5,
	sanityFactors: {
		/** Positive while Hunger / Thirst are at least this. */
		wellFed: 80,
		hydrated: 80,
		/** Negative while Hunger / Thirst are below this. */
		hungry: 25,
		thirsty: 25,
		/** Card: ">10 Pain" is the first pain threshold. */
		inPain: 10,
		/** Negative below this fraction of max Brain Integrity. */
		brainDamage: 0.75,
		/** Negative while more than this fraction of blood is missing. */
		bloodLoss: 0.1,
		/** Negative while the tank is below this fraction. */
		lowOxygen: 0.3,
	},
} as const;
