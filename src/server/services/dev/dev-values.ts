/**
 * Parses a dev-command value against a current value and range:
 *   "50"   set to 50
 *   "+10"  add 10       "-5"  subtract 5
 *   "40%"  set to 40% of max ("+10%" / "-10%" are relative)
 * Returns undefined when the text isn't a number.
 */
export function parseDevValue(text: string | undefined, current: number, max: number): number | undefined {
	if (text === undefined) return undefined;
	const isPercent = text.sub(-1) === "%";
	const body = isPercent ? text.sub(1, -2) : text;
	const amount = tonumber(body);
	if (amount === undefined) return undefined;
	const value = isPercent ? (amount / 100) * max : amount;
	const first = body.sub(1, 1);
	return first === "+" || first === "-" ? current + value : value;
}

/** "12.5" / "3" — trims trailing zeros so reports stay readable. */
export function fmt(n: number): string {
	const [text] = string.format("%.2f", n).gsub("%.?0+$", "");
	return text === "-0" ? "0" : text;
}

/** Case-insensitive lookup of a name in a list ("leftarm" → "leftArm"). */
export function findName<T extends string>(names: readonly T[], text: string | undefined): T | undefined {
	if (text === undefined) return undefined;
	const lower = text.lower();
	return names.find((name) => name.lower() === lower);
}
