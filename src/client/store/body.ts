import { computed } from "@rbxts/charm";
import { deriveBody } from "shared/modules/body";
import { bodyAtom, vitalsAtom } from "./index";
import { localStatsAtom } from "./stats";

/**
 * The local player's computed character stats (heart rate, blood pressure,
 * limb debuffs…), the same values the server's `BodyService.getReadout` gives.
 * Undefined until synced data arrives. Nothing in the UI reads it yet.
 */
export const localBodyAtom = computed(() => {
	const body = bodyAtom();
	const stats = localStatsAtom();
	if (body === undefined || stats === undefined) return undefined;
	const vitals = vitalsAtom();
	const healthFraction = vitals && stats.maxHealth > 0 ? vitals.health / stats.maxHealth : 1;
	return deriveBody(body, stats, healthFraction);
});
