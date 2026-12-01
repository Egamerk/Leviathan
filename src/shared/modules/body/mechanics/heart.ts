import { BodyConfig as C } from "shared/config/body";
import type { BodyMechanic } from "../context";

/** Heart Rate card: compensates for blood pressure outside 120 ± 5; low Health speeds it up. */
export const heart: BodyMechanic = {
	id: "heart",
	apply(ctx) {
		const systolic = ctx.has("systolic") ? ctx.get("systolic") : C.baseSystolic;
		const low = C.baseSystolic - C.healthyBand;
		const high = C.baseSystolic + C.healthyBand;
		if (systolic < low) ctx.add("heartRate", (low - systolic) * C.heartRatePerSystolicOffset, "heart");
		else if (systolic > high) ctx.add("heartRate", -(systolic - high) * C.heartRatePerSystolicOffset, "heart");
		const missingHealth = 1 - math.clamp(ctx.healthFraction, 0, 1);
		if (missingHealth > 0) ctx.add("heartRate", missingHealth * C.heartRateAtZeroHealth, "heart");
	},
};
