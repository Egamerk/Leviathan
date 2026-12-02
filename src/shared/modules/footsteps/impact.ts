import { FootstepsConfig, type FootprintProfile } from "shared/config/footsteps";

/** What one print should look like. */
export interface PrintParams {
	/** Multiplier on the template's base size. */
	scale: number;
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

/** How a print on this material looks at this impact, or undefined for no print. */
export function printParams(profile: FootprintProfile | undefined, impact: number): PrintParams | undefined {
	if (profile === undefined || impact < profile.minImpact) return undefined;
	// How far above this material's threshold the impact is, so a hard floor
	// that only just takes a print shows a faint one.
	const t = alpha(impact, profile.minImpact, 1);
	const strength = lerp(0.45, 1, t);
	return {
		scale: profile.size * lerp(0.85, 1.25, impact),
		transparency: 1 - profile.opacity * strength,
		darken: profile.darken * lerp(0.6, 1, t),
		lifetime: profile.lifetime * lerp(0.5, 1.4, impact),
	};
}

/** The profile for a material, or the default (none) when it isn't listed. */
export function profileFor(material: Enum.Material): FootprintProfile | undefined {
	return FootstepsConfig.profiles[material.Name] ?? FootstepsConfig.defaultProfile;
}
