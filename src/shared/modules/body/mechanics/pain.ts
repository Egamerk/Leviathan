import { BodyConfig as C } from "shared/config/body";
import type { BodyMechanic } from "../context";

/** CHARACTER STATS → Pain: +0.06 breaths/min per point; pain is a heart-rate stressor. */
export const pain: BodyMechanic = {
	id: "pain",
	apply(ctx) {
		const felt = ctx.get("feltPain");
		if (felt <= 0) return;
		ctx.add("respiratoryRate", felt * C.respiratoryPerPain, "pain");
		ctx.add("heartRate", felt * C.heartRatePerPain, "pain");
	},
};
