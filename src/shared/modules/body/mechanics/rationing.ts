import { BodyConfig as C } from "shared/config/body";
import type { BodyMechanic } from "../context";
import { fraction } from "../util";

/** Passive rationing below 30% tank: breathing is cut 0% → 30% as the tank empties. */
export const rationing: BodyMechanic = {
	id: "rationing",
	apply(ctx) {
		const tank = fraction(ctx.state.oxygen, C.maxOxygen);
		if (tank >= C.rationingThreshold) return;
		ctx.multiply("respiratoryRate", 1 - C.rationingMaxCut * (1 - tank / C.rationingThreshold), "rationing");
	},
};
