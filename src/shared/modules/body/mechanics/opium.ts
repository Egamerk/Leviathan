import { BodyConfig as C } from "shared/config/body";
import type { BodyMechanic } from "../context";
import { LIMBS } from "../types";

/** CHARACTER STATS → Opium: hides pain, slows breathing and heart rate. */
export const opium: BodyMechanic = {
	id: "opium",
	apply(ctx) {
		const dose = ctx.state.opium;
		if (dose <= 0) return;
		const hidden = math.min(ctx.state.pain, math.min(dose, C.opiumPainTierCap) * C.opiumPainPerLimb * LIMBS.size());
		if (hidden > 0) {
			ctx.add("painNullified", hidden, "opium");
			ctx.add("feltPain", -hidden, "opium");
		}
		ctx.add("respiratoryRate", -dose * C.opiumRespiratoryPerPoint, "opium");
		ctx.add("heartRate", -dose * C.opiumHeartRatePerPoint, "opium");
	},
};
