import { BodyConfig as C } from "shared/config/body";
import type { BodyMechanic } from "../context";
import { maxBloodFor } from "../util";

/** Blood volume and thickness set blood pressure; volume limits oxygen delivery; blood regenerates. */
export const blood: BodyMechanic = {
	id: "blood",
	apply(ctx) {
		const volume = ctx.state.blood;
		const maxBlood = maxBloodFor(ctx.state.weightKg);
		const bloodFraction = maxBlood > 0 ? volume / maxBlood : 0;
		const viscosity = ctx.has("viscosity") ? ctx.get("viscosity") : ctx.state.bloodViscosity;
		const thick = viscosity - C.baseViscosity;
		const systolic = (bloodFraction - 1) * C.systolicPerBloodFraction + thick * C.systolicPerViscosity;
		const diastolic = (bloodFraction - 1) * C.diastolicPerBloodFraction + thick * C.diastolicPerViscosity;
		if (systolic !== 0) ctx.add("systolic", systolic, "blood");
		if (diastolic !== 0) ctx.add("diastolic", diastolic, "blood");
		// Small loss is harmless; past 10% lost, delivery falls in proportion.
		if (bloodFraction < C.bloodDeliveryThreshold && C.bloodDeliveryThreshold > 0) {
			ctx.multiply("oxygenDelivery", bloodFraction / C.bloodDeliveryThreshold, "blood");
		}

		// CHARACTER STATS → Blood Regeneration: toward max, scaled by Hunger.
		const regen = C.bloodRegenMlPerMinute * (math.min(ctx.state.hunger, C.needsFull) / C.needsFull);
		if (regen <= 0) return;
		if (volume < maxBlood) ctx.rate("blood", regen, "blood", maxBlood);
		else if (volume > maxBlood) ctx.rate("blood", -regen, "blood", maxBlood);
	},
};
