/**
 * Sound ids, by name. Hand-maintained (images are generated from a CSV; sounds
 * are few enough to list here).
 */
export const Sounds = {
	/** Glass cracking: played when health drops into a crack threshold. */
	GlassCrack: "rbxassetid://134479213763201",
} as const;

/**
 * One footstep sound per surface, the same every step (no random variations or
 * pitch, so steps are easy to follow). All free Creator Store audio, checked to
 * load in this experience and to hold exactly one footfall: a clip with two hits
 * makes a single step sound doubled (checked with an AudioAnalyzer by counting
 * loudness onsets). Which materials use which sound: `FootstepsConfig.sounds`.
 */
export const FootstepSounds = {
	/** "Snow Footstep - 1" by prodaikawa. */
	Snow: "rbxassetid://96692894596329",
	/** "Sand Footstep 1" by MaxedPerfection. */
	Sand: "rbxassetid://105524009768242",
	/** "footstep grass 1" by Robloxmastermanyay. */
	Grass: "rbxassetid://129956418693357",
	/** "footstep wood 1" by Robloxmastermanyay. */
	Wood: "rbxassetid://116028889166618",
	/** "Stone Footstep 2 (SFX)" by YuvoNet. */
	Stone: "rbxassetid://93803555891980",
	/** "Dirty Road 1" by Coreway36. */
	Dirt: "rbxassetid://105907344231497",
	/** "Carpet_Footstep_3" by iLoveSwiss_0: rugs and fabric floors. */
	Carpet: "rbxassetid://73343053773763",
	/** Pro Sound Effects (Roblox licensed library): hollow metal-surface step. */
	Metal: "rbxassetid://9125818616",
} as const;

export type FootstepSoundSet = keyof typeof FootstepSounds;
