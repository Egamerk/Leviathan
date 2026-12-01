import { BodyConfig as C } from "shared/config/body";
import type { BodyMechanic } from "../context";

/** Limbs/Body → General: debuffs from low limb Muscle Health. */
export const limbs: BodyMechanic = {
	id: "limbs",
	apply(ctx) {
		const L = ctx.limbs;
		let ritual = 0;
		let damage = 0;
		let move = 0;
		let carryPercent = 0;
		let carryFlat = 0;
		for (const arm of ["leftArm", "rightArm"] as const) {
			const f = L[arm].muscleFraction;
			if (f < C.arms.ritualThreshold) ritual += C.arms.ritualTimeReduction;
			// +1e-6 so 70% health counts as exactly 3 missing steps despite float error.
			damage += math.floor((1 - f) / C.arms.damagePenaltyStep + 1e-6) * C.arms.damagePenaltyPerStep;
		}
		if (L.head.muscleFraction < C.head.ritualThreshold) ritual += C.head.ritualTimeReduction;
		for (const leg of ["leftLeg", "rightLeg"] as const) {
			const f = L[leg].muscleFraction;
			if (f < C.legs.moveStartThreshold) {
				const t = math.clamp(
					(C.legs.moveStartThreshold - f) / (C.legs.moveStartThreshold - C.legs.moveFullThreshold),
					0,
					1,
				);
				move += C.legs.moveMinReduction + (C.legs.moveMaxReduction - C.legs.moveMinReduction) * t;
			}
			if (f < C.legs.carryThreshold) carryPercent += C.legs.carryReduction;
		}
		if (L.torso.muscleFraction < C.torso.carryThreshold) {
			carryPercent += C.torso.carryReduction;
			carryFlat += C.torso.carryFlat;
		}
		if (ritual > 0) ctx.add("ritualTimeReduction", ritual, "limbs");
		if (damage > 0) ctx.add("physicalDamagePenalty", damage, "limbs");
		if (move > 0) ctx.add("moveReduction", move, "limbs");
		const carryLoss = ctx.stats.carryCapacity * carryPercent + carryFlat;
		if (carryLoss > 0) ctx.add("carryCapacity", -carryLoss, "limbs");
	},
};
