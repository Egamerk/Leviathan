import { BodyConfig as C } from "shared/config/body";
import type { BodyMechanic } from "../context";

/** SpO2 recovers while oxygen in keeps up with oxygen needed, and falls by the shortfall. */
export const oxygenation: BodyMechanic = {
	id: "oxygenation",
	apply(ctx) {
		const demand = ctx.get("oxygenDemand");
		// No tank mechanic contributing → the body is simply supplied.
		const intake = ctx.has("oxygenIntake") ? ctx.get("oxygenIntake") : demand;
		const delivery = ctx.has("oxygenDelivery") ? ctx.get("oxygenDelivery") : 1;
		const effective = intake * delivery;
		if (demand <= 0 || effective >= demand) {
			if (ctx.state.spO2 < C.healthySpO2Target) {
				ctx.rate("spO2", C.spO2RecoveryPerMinute, "oxygenation", C.healthySpO2Target);
			}
			return;
		}
		ctx.rate("spO2", -C.spO2LossPerMinute * (1 - effective / demand), "oxygenation");
	},
};
