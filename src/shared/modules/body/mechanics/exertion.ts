import { BodyConfig as C } from "shared/config/body";
import type { BodyMechanic } from "../context";

/** Effort raises oxygen demand and heart rate (Heart Rate card: stamina usage). */
export const exertion: BodyMechanic = {
	id: "exertion",
	apply(ctx) {
		const e = ctx.state.exertion;
		if (e <= 0) return;
		ctx.multiply("oxygenDemand", 1 + e * C.exertionDemandPerPoint, "exertion");
		ctx.add("heartRate", e * C.exertionHeartRatePerPoint, "exertion");
	},
};
