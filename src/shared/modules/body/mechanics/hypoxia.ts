import { BodyConfig as C } from "shared/config/body";
import type { BodyMechanic } from "../context";

/** Low SpO2: the heart races, then Consciousness drops, then Brain Integrity is damaged. */
export const hypoxia: BodyMechanic = {
	id: "hypoxia",
	apply(ctx) {
		const spO2 = ctx.state.spO2;
		if (spO2 < C.healthySpO2) {
			ctx.add("heartRate", (C.healthySpO2 - spO2) * C.hypoxiaHeartRatePerPoint, "hypoxia");
		}
		if (spO2 < C.hypoxiaConsciousnessThreshold) {
			const loss = (C.hypoxiaConsciousnessThreshold - spO2) * C.consciousnessLossPerPoint;
			ctx.rate("consciousness", -loss, "hypoxia");
		}
		if (spO2 < C.hypoxiaBrainThreshold) {
			ctx.rate("brainIntegrity", -(C.hypoxiaBrainThreshold - spO2) * C.brainLossPerPoint, "hypoxia");
		}
	},
};
