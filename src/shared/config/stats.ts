/**
 * Base stat tunables (Trello: Limbs/Body → MAIN STATS; Main Systems → Health,
 * Energy Types, Universal Passives; Out of Combat → Initiative; The Vessels).
 *
 * Values marked DECIDED weren't on the board, or the cards disagreed; the
 * reasoning for each is in docs/STATS.md. Change them here if the board changes.
 */
export const StatsConfig = {
	/** Trello: "{Scaled by 35 Max} +15 possibly". Max total per stat. */
	statCap: 35,
	/** The "+15 possibly" headroom; raise `statCap` to this if it's adopted. */
	statCapExtended: 50,
	/** Points invested in the vessel's stat at creation (Trello: The Vessels). */
	vesselStatBonus: 3,
	/**
	 * Universal passives are PAUSED (designed before character stats). While false,
	 * none unlock and their modifiers don't apply. Flip to true to bring them back.
	 */
	passivesEnabled: false,
	/** Unspent stat points a new character starts with. DECIDED: 0, so points come only from Contracts. */
	startingStatPoints: 0,

	perPoint: {
		strength: {
			/** "Increases Dexterity Scaling by 0.5" */
			dexterityScaling: 0.5,
			/** "[0.5 Parry Scaling per point]". DECIDED over the QTE card's 0.75. */
			parryStrength: 0.5,
			/** "Increases Carry Capacity by 0.25 u" */
			carryCapacity: 0.25,
			/** CHARACTER STATS → Pain: max Pain "+0.1" per Strength. */
			maxPain: 0.1,
		},
		dexterity: {
			/** "Increases Strength Scaling by 0.5" */
			strengthScaling: 0.5,
			/** "Increases the dodge frames by 0.02 seconds per 1" */
			dodgeWindowSeconds: 0.02,
			/** "Increases Stealth by 1% per point" (shrinks enemy detection range) */
			stealth: 0.01,
			/** Out-of-combat speed/climb/swim-dash multiplier per point. DECIDED: +1% (+35% at cap) */
			explorationSpeed: 0.01,
			/** Extra combat move distance (studs) per point. DECIDED: 0.5 (37.5 studs at cap) */
			combatMoveStuds: 0.5,
			/** Trello: Initiative "slight scaling with Dexterity [0.05 Per]" */
			initiative: 0.05,
		},
		endurance: {
			/** "Increases Health by 0.5 per point" */
			maxHealth: 0.5,
			/** "Adds [0.25 Parry Scaling] per point" */
			parryStrength: 0.25,
			/** Physical ailment resistance per point. DECIDED: 1% (35% at cap) */
			physicalAilmentResistance: 0.01,
			/** "Increases Carry Capacity by 0.1 u" */
			carryCapacity: 0.1,
			/** CHARACTER STATS → Pain: max Pain "+0.25" per Endurance. */
			maxPain: 0.25,
			/**
			 * CHARACTER STATS → Pain: "reduce the amount of pain received from all
			 * sources by -0.02 per point". DECIDED: read as 2% less per point (70% at cap).
			 */
			painReduction: 0.02,
		},
		occult: {
			/** "Increases Brain Integrity by 0.1 per point" (raises the max above 100) */
			brainIntegrity: 0.1,
			/** CHARACTER STATS → Consciousness: "+0.1" per Occult (raises the max above 100) */
			consciousness: 0.1,
			/** "Increases Sanity by 0.1 per point" (raises the max above 100) */
			sanity: 0.1,
			/** "Increases Depth Affinity by 0.25 per point" */
			depthAffinity: 0.25,
			/** Inflicted ailment effectiveness per point. DECIDED: +1% (+35% at cap) */
			ailmentPotency: 0.01,
		},
		connection: {
			/** "Increases Brain Integrity by 0.25 per point" (raises the max above 100) */
			brainIntegrity: 0.25,
			/** CHARACTER STATS → Consciousness: "+0.25" per Connection (raises the max above 100) */
			consciousness: 0.25,
			/** "Increases Sanity by 0.25 per point" (raises the max above 100) */
			sanity: 0.25,
			/** "Increases Depth Affinity by 0.75 per point" */
			depthAffinity: 0.75,
			/** Mental ailment resistance per point. DECIDED: 1% (35% at cap) */
			mentalAilmentResistance: 0.01,
		},
	},

	base: {
		/** Trello: Health — "a base of 4 maximum health, provided by their armor". */
		maxHealth: 4,
		/** Trello: Energy Types — "a max of 4 Stamina". */
		maxStamina: 4,
		/** Trello: Energy Types — "a base 2 Auxiliary Points due to their armor". */
		maxAuxiliary: 2,
		/** Trello: Energy Types — "By default you will have 6 Max Reservoir". */
		maxReservoir: 6,
		/** Trello: Initiative — "By default the player will start with 5 Initiative". */
		initiative: 5,
		/** Base combat move distance (studs) before Dexterity. DECIDED */
		combatMoveStuds: 20,
		/** Base dodge window (seconds) before Dexterity. DECIDED: tighter than parry, per the QTE card */
		dodgeWindowSeconds: 0.15,
		/** MAIN STATS: "Default Max Carry Weight is 13u". */
		carryCapacity: 13,
		/** CHARACTER STATS: Sanity, Brain Integrity and Consciousness are 100 before stats. */
		maxSanity: 100,
		maxBrainIntegrity: 100,
		maxConsciousness: 100,
		/** CHARACTER STATS → Pain: "by default is 0-100". */
		maxPain: 100,
	},

	/** Trello: Combat → Player Turn (Recover) and Energy Types (regeneration). */
	recover: { stamina: 2, health: 3, reservoir: 1 },
	staminaPerTurn: 1,
	auxiliaryPerBattle: 1,
	/** Trello: Health — a single hit above this multiple of max health implodes the diver. */
	implodeRatio: 1.2,

	/**
	 * Depth Affinity needed to unlock Reservoir. DECIDED: 3 (Energy Types and
	 * Player Turn) over Universal Passives' 5.
	 */
	reservoirDepthAffinity: 3,
	/** Endurance can't make you numb. DECIDED: 70% cap (exactly 35 END) */
	maxPainReduction: 0.7,
	/** Stealth can't make you fully invisible. DECIDED: 90% cap (unreachable at 35 DEX, a safety net) */
	maxStealth: 0.9,
} as const;
