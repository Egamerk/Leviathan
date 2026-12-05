import { FootstepsConfig, type FootprintProfile } from "shared/config/footsteps";

/** What one print should look like. */
export interface PrintParams {
	/** Multiplier on the template's base size. */
	scale: number;
	/** Extra multiplier on the print's height only (landings). Default 1. */
	heightScale?: number;
	/** Part transparency at its strongest (1 - opacity). */
	transparency: number;
	/** 0..1, how far the colour goes from the surface towards the profile's shadow. */
	darken: number;
	/** Seconds the print lasts, fading included. */
	lifetime: number;
}

function alpha(value: number, from: number, to: number): number {
	return to > from ? math.clamp((value - from) / (to - from), 0, 1) : value >= to ? 1 : 0;
}

function lerp(a: number, b: number, t: number): number {
	return a + (b - a) * t;
}

/** Impact (0..1) of an ordinary step at this horizontal speed (studs/s). */
export function stepImpact(horizontalSpeed: number): number {
	const c = FootstepsConfig;
	return lerp(c.stepImpactMin, c.stepImpactMax, alpha(horizontalSpeed, c.walkSpeed, c.sprintSpeed));
}

/**
 * Impact (0..1) of landing at this downward speed (studs/s, positive).
 * Undefined when the fall was too gentle to count as more than a step.
 */
export function landingImpact(fallSpeed: number): number | undefined {
	const c = FootstepsConfig;
	if (fallSpeed < c.landingMinSpeed) return undefined;
	// Squared so short drops stay subtle and long falls stand out.
	const t = alpha(fallSpeed, c.landingMinSpeed, c.landingMaxSpeed) ** 2;
	return lerp(c.landingImpactMin, c.landingImpactMax, t);
}

/** How a print on this material looks at this impact. Every impact leaves one. */
export function printParams(profile: FootprintProfile, impact: number): PrintParams {
	const strength = lerp(0.45, 1, impact);
	return {
		scale: profile.size * lerp(0.85, 1.25, impact),
		transparency: 1 - profile.opacity * strength,
		darken: profile.darken * lerp(0.6, 1, impact),
		lifetime: profile.lifetime * lerp(0.5, 1.4, impact),
	};
}

/**
 * Size multiplier of a landing's single print, by fall speed (studs/s,
 * positive): grows with the height fallen from. Linear in speed, which goes
 * as the square root of the height, so big drops don't make giant prints.
 */
export function landingScale(fallSpeed: number): number {
	const c = FootstepsConfig;
	return lerp(c.landingScaleMin, c.landingScaleMax, alpha(fallSpeed, c.landingMinSpeed, c.landingMaxSpeed));
}

/** Height multiplier of a landing's print, by fall speed (studs/s, positive): harder hits leave taller prints. */
export function landingHeight(fallSpeed: number): number {
	const c = FootstepsConfig;
	return lerp(c.landingHeightMin, c.landingHeightMax, alpha(fallSpeed, c.landingMinSpeed, c.landingMaxSpeed));
}

/** The profile for a material, or the default when it isn't listed. */
export function profileFor(material: Enum.Material): FootprintProfile {
	return FootstepsConfig.profiles[material.Name] ?? FootstepsConfig.defaultProfile;
}
