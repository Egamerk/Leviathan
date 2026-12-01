import type { BodyMechanic } from "../context";
import { baseline } from "./baseline";
import { blood } from "./blood";
import { breathing } from "./breathing";
import { exertion } from "./exertion";
import { heart } from "./heart";
import { hydration } from "./hydration";
import { hypoxia } from "./hypoxia";
import { limbs } from "./limbs";
import { opium } from "./opium";
import { oxygenation } from "./oxygenation";
import { pain } from "./pain";
import { rationing } from "./rationing";
import { sanity } from "./sanity";
import { tank } from "./tank";

/**
 * Every body mechanic. They run simultaneously, so the order here has no
 * effect. To add one (e.g. temperature): write its file, list it here, and add
 * its id to `BodyConfig.mechanics`.
 */
export const MECHANICS: readonly BodyMechanic[] = [
	baseline,
	exertion,
	breathing,
	opium,
	pain,
	rationing,
	tank,
	hydration,
	blood,
	oxygenation,
	hypoxia,
	heart,
	limbs,
	sanity,
];
