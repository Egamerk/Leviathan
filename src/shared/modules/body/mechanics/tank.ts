import { BodyConfig as C } from "shared/config/body";
import type { BodyMechanic } from "../context";

/** Every breath draws from the tank. An empty tank gives no oxygen. */
export const tank: BodyMechanic = {
	id: "tank",
	apply(ctx) {
		const intake = ctx.state.oxygen > 0 ? ctx.get("respiratoryRate") * C.airPerBreath : 0;
		ctx.add("oxygenIntake", intake, "tank");
		if (intake > 0) ctx.rate("oxygen", -intake, "tank");
	},
};
