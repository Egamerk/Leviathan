/**
 * Footprint tunables (client/controllers/world/footsteps.controller.ts).
 *
 * Every step and landing gets an "impact" from 0 to 1: walking is low,
 * sprinting higher, and landing from a height higher still (see
 * shared/modules/footsteps/impact.ts). Steps leave prints only on the
 * materials in `printMaterials` (sounds play everywhere); the material's
 * profile and the impact decide how deep, big and long-lived it is. A landing
 * from a fall leaves one print, sized by the fall, with `landingDustEmitter`.
 *
 * Meshes: the BaseParts named in `templates`, looked up in
 * ReplicatedStorage.Assets.Footprints (then Workspace). Length along -Z /
 * LookVector, thin along Y. Their Size is the base size and gets scaled per
 * print. Untextured meshes take the colour, material and MaterialVariant of
 * the surface they land on. A missing mesh falls back to a flat oval.
 *
 * Dust: every ParticleEmitter inside a print mesh fires when the print is
 * placed. Prints without one borrow the emitter from the left mesh. The dust
 * takes the ground's exact colour, comes off the heel (`dustHeelOffset`) and
 * drifts opposite to the walking direction.
 * The emitter's "EmitCount" attribute is the particle count of the lightest
 * step, and its Acceleration magnitude is the drift strength.
 */

import type { FootstepSoundSet } from "shared/assets/sounds";

/** How one set of footstep sounds plays (ids live in shared/assets/sounds.ts). */
export interface FootstepSoundStyle {
	/** Volume of the lightest step; scales up to `volume * landingVolumeBoost` at full impact. */
	volume: number;
	/** Play only the first N seconds (for clips that run on past the step). */
	maxLength?: number;
	/** Skip this many seconds of silence at the start, so the hit lines up with the foot. */
	startAt?: number;
}

export interface FootprintProfile {
	/** Opacity of the print at full impact (0..1). */
	opacity: number;
	/** How far the print colour goes from the surface colour towards `shadow` (0..1). */
	darken: number;
	/** Seconds the print lasts at full impact (fading included). */
	lifetime: number;
	/** Size multiplier (soft ground spreads the print a little). */
	size: number;
	/** Colour the print darkens towards. Default: black. */
	shadow?: Color3;
}

const SOFT_SNOW: FootprintProfile = {
	opacity: 0.85,
	darken: 0.5,
	lifetime: 45,
	size: 1.1,
	shadow: Color3.fromRGB(90, 110, 140),
};

const SAND: FootprintProfile = {
	opacity: 0.75,
	darken: 0.6,
	lifetime: 30,
	size: 1.05,
	shadow: Color3.fromRGB(80, 60, 35),
};

const MUD: FootprintProfile = { opacity: 0.8, darken: 0.6, lifetime: 40, size: 1 };
const SOIL: FootprintProfile = { opacity: 0.65, darken: 0.5, lifetime: 15, size: 1 };
const GRASS: FootprintProfile = { opacity: 0.5, darken: 0.3, lifetime: 10, size: 1 };
/** Hard floors: shallow, short-lived prints. Also the default for unlisted materials. */
const HARD: FootprintProfile = { opacity: 0.4, darken: 0.35, lifetime: 8, size: 1 };

export const FootstepsConfig = {
	/** Profiles by `Enum.Material` name. Materials not listed use `defaultProfile`. */
	profiles: {
		Snow: SOFT_SNOW,
		Glacier: HARD,
		Ice: HARD,
		Sand: SAND,
		Sandstone: HARD,
		Salt: { ...SAND, darken: 0.35 },
		Mud: MUD,
		Ground: SOIL,
		LeafyGrass: GRASS,
		Grass: GRASS,
		Fabric: GRASS,
		Concrete: HARD,
		Slate: HARD,
		Rock: HARD,
		Basalt: HARD,
		Pavement: HARD,
		Cobblestone: HARD,
		Brick: HARD,
		Wood: HARD,
		WoodPlanks: HARD,
	} as Readonly<Record<string, FootprintProfile>>,
	/** Every material not listed (metal, plastic, marble, ...). */
	defaultProfile: HARD as FootprintProfile,
	/**
	 * Only these `Enum.Material` names get prints and dust. Every other surface
	 * still plays its footstep sound but leaves no print.
	 */
	printMaterials: ["Sand"] as ReadonlyArray<string>,

	// ── Steps ────────────────────────────────────────────────────────────────
	/** Studs travelled per footstep, only for rigs without foot parts (steps otherwise follow the animated feet). */
	strideLength: 2.6,
	/** Below this horizontal speed (studs/s) the character is standing, not stepping. */
	minStepSpeed: 2,
	/** Never two steps closer together than this (seconds), so feet can't double up. */
	minStepInterval: 0.15,
	/**
	 * Never two steps closer together than this (studs travelled). The R6 walk
	 * covers about 5 studs per step at any speed (it speeds up with WalkSpeed)
	 * but unevenly: left-to-right steps are ~4.3 studs, right-to-left ~5.4.
	 * Animation restarts (starting off, sharp turns) fake steps 0.2-2.8 studs
	 * after a real one. Keep this between the two.
	 */
	minStepDistance: 3,
	/** Horizontal speed (studs/s) of a slow walk → `stepImpactMin`, and of a sprint → `stepImpactMax`. */
	walkSpeed: 8,
	sprintSpeed: 26,
	stepImpactMin: 0.2,
	stepImpactMax: 0.55,
	/** Ignore stride distance while moving vertically faster than this (jumping / falling). */
	maxVerticalSpeedForSteps: 8,

	// ── Landings ─────────────────────────────────────────────────────────────
	/**
	 * Fall speeds (studs/s) mapped to landing impact. A normal jump lands at
	 * about 50 studs/s, so it counts as an ordinary step. 140 studs/s is a drop
	 * of about 50 studs at default gravity.
	 */
	landingMinSpeed: 55,
	landingMaxSpeed: 140,
	/** Landing impact at `landingMinSpeed` and at `landingMaxSpeed` (eased in between). */
	landingImpactMin: 0.55,
	landingImpactMax: 1,
	/**
	 * A landing leaves one print instead of two, this many times the left mesh's
	 * size: `landingScaleMin` at `landingMinSpeed`, `landingScaleMax` at
	 * `landingMaxSpeed` (so it grows with the height fallen from).
	 */
	landingScaleMin: 1.5,
	landingScaleMax: 3.5,
	/**
	 * The landing print is also this many times taller than a normal print:
	 * `landingHeightMin` at `landingMinSpeed`, `landingHeightMax` at
	 * `landingMaxSpeed` (so harder hits leave a taller print).
	 */
	landingHeightMin: 1.5,
	landingHeightMax: 5,

	// ── Rendering ────────────────────────────────────────────────────────────
	/** Mesh names. Without a landing mesh, landings use the left one. */
	templates: { left: "Footstep1", right: "Footstep2", landing: "FootstepLanding" },
	/**
	 * Emitter (inside the print mesh, e.g. Footstep1) that fires for landings
	 * from a height instead of the ordinary step dust. Ordinary steps never fire
	 * it. A print without one uses its ordinary dust for landings too.
	 */
	landingDustEmitter: "DustStepLarge",
	/** Dust particles and drift strength at impact 1, as multiples of the lightest step's. */
	dustCountAtFullImpact: 4,
	dustDriftAtFullImpact: 3,
	/** Dust comes off the heel: this fraction of the print's length behind its centre (0.5 = the back edge). */
	dustHeelOffset: 0.4,
	/** Print height as a fraction of the mesh's, from the faintest print to the strongest (prints are solid, so strength shows as depth). */
	printHeightMin: 0.5,
	printHeightMax: 1,
	/** Textured prints: ground colour lightened this much towards white before tinting (the texture darkens it). */
	textureTintLighten: 0.3,
	/** Random variation per print so a trail doesn't repeat: ± size fraction and ± degrees of turn. */
	printSizeJitter: 0.08,
	printYawJitter: 10,
	/** Restyle the template's dust as a soft puff (see softenDust in the controller). False keeps the emitter as authored. */
	softDust: false,
	/** Base size used when no template mesh exists. */
	fallbackPrintSize: new Vector3(0.75, 0.05, 1.5),
	/** Most foot prints alive at once (per left/right mesh); the oldest is recycled beyond this. */
	maxPrints: 200,
	/** Most landing prints alive at once. */
	maxLandings: 20,
	/** Seconds over which a print fades out at the end of its lifetime. */
	fadeSeconds: 3,
	/** Characters farther than this from the camera don't leave prints. */
	maxDistance: 200,
	/** Tag a Model with a Humanoid (e.g. an NPC) to give it footprints too. */
	npcTag: "Footprints",

	// ── Sounds ───────────────────────────────────────────────────────────────
	sounds: {
		/** Sound set per `Enum.Material` name; anything unlisted uses `defaultSet`. */
		materials: {
			Snow: "Snow",
			Glacier: "Snow",
			Sand: "Sand",
			Salt: "Sand",
			Grass: "Grass",
			LeafyGrass: "Grass",
			Fabric: "Carpet",
			Ground: "Dirt",
			Mud: "Dirt",
			Wood: "Wood",
			WoodPlanks: "Wood",
			Metal: "Metal",
			DiamondPlate: "Metal",
			CorrodedMetal: "Metal",
			Foil: "Metal",
		} as Readonly<Record<string, FootstepSoundSet>>,
		defaultSet: "Stone" as FootstepSoundSet,
		styles: {
			Snow: { volume: 0.45 },
			Sand: { volume: 0.45 },
			Grass: { volume: 0.4 },
			Wood: { volume: 0.45 },
			Stone: { volume: 0.4 },
			Dirt: { volume: 0.4, startAt: 0.1 },
			Carpet: { volume: 0.35 },
			Metal: { volume: 0.35, maxLength: 0.6 },
		} as Readonly<Record<FootstepSoundSet, FootstepSoundStyle>>,
		/** Volume multiplier at impact 1 (sprints and landings are louder). */
		landingVolumeBoost: 1.8,
		/** 3D falloff: full volume within min, silent past max (studs). */
		rollOffMin: 6,
		rollOffMax: 70,
		/** Mute Roblox's default looping walk sound so it doesn't play over these. */
		muteDefaultRunning: true,
	},
} as const;
