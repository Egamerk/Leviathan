import { BodyConfig as C } from "shared/config/body";
import type { BodyMechanic } from "../context";
import { fraction, maxBloodFor } from "../util";

/** CHARACTER STATS → Sanity: drifts by (positives − negatives). Factors unchanged; sanity design is paused. */
export const sanity: BodyMechanic = {
	id: "sanity",
	apply(ctx) {
		const s = ctx.state;
		const F = C.sanityFactors;
		let net = 0;
		const good = (label: string) => {
			ctx.tag("sanityPositive", label);
			net += 1;
		};
		const bad = (label: string) => {
			ctx.tag("sanityNegative", label);
			net -= 1;
		};
		if (s.hunger >= F.wellFed) good("well fed");
		if (s.thirst >= F.hydrated) good("hydrated");
		if (s.hunger < F.hungry) bad("hungry");
		if (s.thirst < F.thirsty) bad("thirsty");
		if (ctx.get("feltPain") > F.inPain) bad("in pain");
		if (fraction(s.brainIntegrity, ctx.stats.maxBrainIntegrity) < F.brainDamage) bad("brain damage");
		if (fraction(s.oxygen, C.maxOxygen) < F.lowOxygen) bad("low oxygen");
		if (s.spO2 < C.healthySpO2) bad("low SpO2");
		const maxBlood = maxBloodFor(s.weightKg);
		if (maxBlood > 0 && (maxBlood - s.blood) / maxBlood > F.bloodLoss) bad("blood loss");
		if (net !== 0) ctx.rate("sanity", net * C.sanityPerFactorPerMinute, "sanity");
	},
};
