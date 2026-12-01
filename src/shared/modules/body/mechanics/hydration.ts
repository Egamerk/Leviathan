import { BodyConfig as C } from "shared/config/body";
import type { BodyMechanic } from "../context";

/** Dehydration thickens the blood (Heart Rate card lists hydration). */
export const hydration: BodyMechanic = {
	id: "hydration",
	apply(ctx) {
		const thirst = ctx.state.thirst;
		if (thirst >= C.thirstViscosityThreshold) return;
		ctx.add("viscosity", (C.thirstViscosityThreshold - thirst) * C.viscosityPerThirstPoint, "hydration");
	},
};
