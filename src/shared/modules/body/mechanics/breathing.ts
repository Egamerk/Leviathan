import { BodyConfig as C } from "shared/config/body";
import type { BodyMechanic } from "../context";

/** The body breathes to meet its oxygen need: rate scales with demand / resting demand. */
export const breathing: BodyMechanic = {
	id: "breathing",
	apply(ctx) {
		if (!ctx.has("oxygenDemand") || C.baseOxygenDemand <= 0) return;
		const factor = ctx.get("oxygenDemand") / C.baseOxygenDemand;
		if (factor !== 1) ctx.multiply("respiratoryRate", factor, "breathing");
	},
};
