import { BodyConfig as C } from "shared/config/body";
import type { BodyMechanic } from "../context";

/** Resting values every other mechanic adds to or multiplies. */
export const baseline: BodyMechanic = {
	id: "baseline",
	apply(ctx) {
		ctx.add("respiratoryRate", C.baseRespiratoryRate, "baseline");
		ctx.add("heartRate", C.baseHeartRate, "baseline");
		ctx.add("systolic", C.baseSystolic, "baseline");
		ctx.add("diastolic", C.baseDiastolic, "baseline");
		ctx.add("oxygenDemand", C.baseOxygenDemand, "baseline");
		ctx.add("oxygenDelivery", 1, "baseline");
		ctx.add("viscosity", ctx.state.bloodViscosity, "baseline");
		ctx.add("feltPain", ctx.state.pain, "baseline");
		ctx.add("carryCapacity", ctx.stats.carryCapacity, "baseline");
	},
};
