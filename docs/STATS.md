# Base stats

Source: Trello → Limbs/Body (MAIN STATS), Main Systems (Health, Energy Types, Universal Passives),
Out of Combat → Initiative, and Vessel → The Vessels. All numbers are in `src/shared/config/stats.ts`.
Character stats (pain, blood, limbs…) are further down under [Character stats](#character-stats).

## Model

- **Five main stats:** Strength, Dexterity, Endurance, Occult, Connection.
- **Total** = allocated points + **3** in the vessel's stat. Each stat caps at **35** (the board's
  "+15 possibly" headroom is `statCapExtended = 50`).
- **Stat points** are spent with `allocateStat` (client) → `StatsService.allocate` (server). Both
  sides validate with the same `checkAllocation`. `StatsService.grantPoints` exists for Contract
  rewards.
- **Saved data:** `PlayerData.stats = { allocated, unspentPoints }` and `PlayerData.vessel`. The
  vessel bonus is computed, not stored, so changing it later never corrupts saves.
- **Everything else is derived** by the pure `deriveStats(allocated, vessel)`: on the server through
  `StatsService.getDerived(player)`, and on the client through `localStatsAtom`.

## Derived values

| Value | Formula | Card |
| --- | --- | --- |
| Max Health | 4 (armor) + 0.5 × END | Health, Main Stats |
| Max Stamina | 4 | Energy Types |
| Max Auxiliary | 2 | Energy Types |
| Max Reservoir | 6 if unlocked, else 0 | Energy Types |
| Reservoir unlocked | Depth Affinity ≥ 3, or Occultist / Apostle | Energy Types |
| Max Sanity | 100 + 0.1 × OCC + 0.25 × CON (the bonus part is `sanityBonus`) | MAIN STATS, CHARACTER STATS |
| Max Brain Integrity | 100 + 0.1 × OCC + 0.25 × CON | MAIN STATS |
| Max Consciousness | 100 + 0.1 × OCC + 0.25 × CON | CHARACTER STATS |
| Max Pain | 100 + 0.1 × STR + 0.25 × END | CHARACTER STATS |
| Pain reduction | 2% × END (capped at 70%) | CHARACTER STATS |
| Carry capacity | 13 + 0.25 × STR + 0.1 × END (u) | MAIN STATS |
| Depth Affinity | 0.25 × OCC + 0.75 × CON | Main Stats |
| Parry Strength | 0.5 × STR + 0.25 × END + passives | Main Stats |
| Strength Scaling | 0.5 × DEX | Main Stats (Dexterity) |
| Dexterity Scaling | 0.5 × STR | Main Stats (Strength) |
| Dodge window | 0.15 s + 0.02 s × DEX | Main Stats |
| Stealth | 1% × DEX (capped at 90%) | Main Stats |
| Base Initiative | 5 + 0.05 × DEX (combat scales it by health) | Initiative |
| Combat move distance | 20 + 0.5 × DEX studs | Main Stats |
| Exploration speed | × (1 + 0.01 × DEX) | Main Stats |
| Ailment resist / potency | 1% × END / CON / OCC | Main Stats |

### Universal passives (`shared/definitions/stat-passives.ts`) — PAUSED

These were designed before character stats and are being reworked. `StatsConfig.passivesEnabled`
is `false`, so none unlock right now. The table is kept for reference.

| Passive | Requires | Effect in stats |
| --- | --- | --- |
| Riposte | 7 DEX | unlock flag (combat will check for `"Riposte"`) |
| Resolute Will | 7 END, 7 Sanity | unlock flag (Unconscious system) |
| Iron Bulwark | 8 STR, 10 END | +3 Parry Strength, +15% parry chip reduction |

## Decisions

The cards disagreed, or didn't give a number, so these were decided. Each one is a single value in
`src/shared/config/stats.ts`, marked `DECIDED`.

**Where cards conflicted:**

| Question | Decision | Why |
| --- | --- | --- |
| Parry per Strength: 0.5 (Main Stats) or 0.75 (QTE card) | **0.5** | Main Stats is the card that defines what stats do |
| Depth Affinity to unlock Reservoir: 3 (Energy Types, Player Turn) or 5 (Universal Passives) | **3** | two cards agree, and Energy Types is the card that defines Reservoir |
| Strength raises *Dexterity* Scaling and Dexterity raises *Strength* Scaling | **kept as written** | both cards mirror each other consistently, which rewards hybrid builds |

**Numbers the board didn't give:**

| Value | Decision | At 35 (cap) |
| --- | --- | --- |
| Starting stat points | **0** (all points come from Contracts; the vessel gives +3) | n/a |
| Base dodge window | **0.15 s**, + 0.02 s per DEX | 0.85 s |
| Base combat move distance | **20 studs**, + 0.5 per DEX | 37.5 studs |
| Exploration speed | **+1%** per DEX | +35% |
| Physical / mental ailment resistance | **1%** per END / CON | 35% |
| Inflicted ailment effectiveness | **+1%** per OCC | +35% |
| Stealth cap | **90%** (a safety net; 35 DEX only reaches 35%) | n/a |

## Not included (separate systems)

- Vessel innate passives and weapons (Slipstream, Warden of the Lost Tides, …).
- Insight / loadout slots.
- Sanity tiers and armor stats.
- Character creation UI (`StatsService.setVessel` is ready for it).
- A stat allocation UI.

# Character stats

Source: Trello → Limbs/Body (CHARACTER STATS, DESCRIPTION, General). Numbers are in
`src/shared/config/body.ts`; each mechanic is one file in `src/shared/modules/body/mechanics/`.
Design: `docs/superpowers/specs/2026-11-30-body-mechanics-design.md`.

**Not hooked up to the rest of the game yet.** No combat, UI or movement reads these. Values only
change over time while ticking is switched on with a dev command (real time, out of combat).
In-combat (turn-based) timing comes later with the combat system.

## How mechanics work (plug-in, simultaneous)

- Each mechanic (`BodyMechanic`) is one file that **adds** amounts or **multiplies** named body
  values (breathing, heart rate, demand…) and adds **per-minute rates** to stored values.
- **All mechanics run at the same time.** Each reads the same snapshot (the previous pass) and none
  can see another's output from the same pass, so list order never changes anything
  (`/body checkorder` proves it). Value = (sum of adds) × (product of multipliers), then clamped.
- Chains (Thirst → viscosity → blood pressure → heart rate) settle by repeating the pass until
  values stop moving (tolerance 0.0001, max 10 passes).
- **Adding a mechanic** (e.g. temperature): write `mechanics/temperature.ts`, list it in
  `mechanics/index.ts`, add `temperature: true` to `BodyConfig.mechanics`. **Switch one off** by
  setting its entry to `false`.

## Model

- **Stored (`BodyState`)**, owned by `BodyService`, synced to the owning client as `body`, session-only
  (like Vitals): Sanity, Brain Integrity, Consciousness, Pain, Opium, Immunity, Blood,
  Blood Viscosity, Hunger, Thirst, Oxygen, SpO2, Adrenaline, Exertion, Weight, and Muscle / Skin Health for
  head, torso, both arms and both legs. Health and Stamina stay in Vitals.
- **Computed (`BodyReadout`)** by the pure `deriveBody(state, derivedStats, healthFraction)`: server
  `BodyService.getReadout(player)`, client `localBodyAtom`.
- Every stored value is clamped to its range; main stats move some ranges (Sanity, Brain Integrity,
  Consciousness, Pain, limb health) and the service re-clamps when stats change.
- Future systems write through `BodyService.set / change / setLimb / addPain / restore`.

## Mechanics

| Mechanic | Does | Source |
| --- | --- | --- |
| baseline | breathing 20/min, heart 72, BP 120/80, oxygen demand 5/min, delivery 1 | designer / cards |
| exertion | demand × (1 + 1% per exertion point); heart +0.3 bpm per point | Heart Rate (stamina use) |
| breathing | breathing × (demand ÷ 5): the body breathes to meet its need | Respiratory Rate |
| opium | hides min(Pain, min(Opium, 50) × 0.3 × 6 limbs); breathing −0.08, heart −0.2 per point | CHARACTER STATS |
| pain | breathing +0.06, heart +0.2 per felt pain point | CHARACTER STATS |
| rationing | tank < 30%: breathing × (1 − 0.3 × (1 − tank ÷ 30%)) — passive, no QTE | designer |
| tank | intake = breathing × 0.25 per breath (0 when empty); tank drains by intake per minute | Oxygen |
| hydration | Thirst < 50: viscosity +0.04 cP per point | Heart Rate (hydration) |
| blood | BP + (blood fraction − 1) × 100/60 + (viscosity − 4) × 5/3; delivery 100% until more than 10% blood is lost, then × (blood fraction ÷ 0.9) (designer); regen 10 ml/min × Hunger/100 toward max | Blood |
| oxygenation | intake × delivery ≥ demand: SpO2 +2/min up to 98; else −10/min × shortfall | DECIDED |
| hypoxia | heart +1 per SpO2 point below 95; Consciousness −2/min per point below 90; Brain Integrity −0.5/min per point below 80 | DECIDED |
| heart | +1.5 bpm per mmHg systolic outside 115–125 (either way); up to +20 at 0 Health; clamp 30–220 | Heart Rate, Health |
| limbs | ritual time −15% per arm < 50% and head < 50%; physical damage −0.2 per 10% missing per arm; move −1% → −15% per leg (75% → 25%); carry −2.5% per leg < 50%, −(2u + 5%) torso < 75% | General |
| sanity | drift (positives − negatives) × 0.5/min (factors below, unchanged; sanity design paused) | CHARACTER STATS |

Also: limb Muscle max = max Health × head 0.35 / torso 0.65 / arm 0.5 / leg 0.5 (Skin = Muscle);
muscle regen 0.25 + 2% of limb max per turn, 0.017/s between battles (not applied yet); pain
received = raw × (1 − pain reduction); max Blood = 70 ml/kg, may sit up to 120%.

At rest intake (20 × 0.25 = 5) equals demand (5), so SpO2 holds and a full tank lasts ~20 minutes.

Sanity factors: **+** well fed (Hunger ≥ 80), hydrated (Thirst ≥ 80). **−** hungry (< 25),
thirsty (< 25), felt Pain > 10, Brain Integrity < 75% of max, tank < 30%, SpO2 < 95,
more than 10% blood lost.

## Decisions (character stats)

| Question | Decision |
| --- | --- |
| "reduce pain received by -0.02 per point" | 2% less per END point, capped at 70% |
| Opium "0-X" | X = 100; only the 0–50 tier is defined, so pain hiding stops growing at 50 |
| Blood regen "100/Hunger" | read as Hunger/100 (fuller regenerates faster), base 10 ml/min |
| Body weight per vessel | 75 kg for all until the board gives weights |
| Hunger / Thirst "X-100-0" | 100 = full, over-eating to 120 |
| Low oxygen and breathing | passive rationing below 30% tank (designer); panic for low Sanity may come later |
| Exertion | placeholder 0–100 until stamina feeds it |
| Resting respiratory rate | 20/min (set by the designer) |
| Blood pressure / heart-rate weights | numbers above; BP doesn't depend on heart rate (avoids a loop) |
| SpO2 start | 98% |
| Viscosity | 4 cP base, 1–10 range |
| Adrenaline | placeholder value 0–100, no tiers, affects nothing yet |
| Opium tolerance | removed for now |
| Opium and blood pressure | no effect for now |

## Dev commands (Studio only)

Values: `n` sets, `+n` / `-n` change, `n%` is a percent of max (works with `+`/`-` too).

| Command | Does |
| --- | --- |
| `/stats [show]` | print main stats and everything derived from them |
| `/stats <stat\|all> <n \| +n \| -n>` | set allocated points (short names `str dex end occ con`), capped |
| `/stats reset` | back to a new character |
| `/body [show]` | print every character stat and computed value |
| `/body <stat> <value>` | e.g. `/body pain 40`, `/body blood -20%`, `/body opium +10` |
| `/body limb <limb\|all> <muscle\|skin\|both> <value>` | e.g. `/body limb leftLeg muscle 40%` |
| `/body hurt <n>` | add pain through Endurance's reduction |
| `/body full` | healthy, rested body |
| `/body tick on\|off` | real-time (out of combat) changes for you; off by default |
| `/body tick speed <x>` | fast-forward multiplier, 0.1–600 |
| `/body sources` | which mechanic added or multiplied each value and rate |
| `/body checkorder` | confirms the mechanic list order has no effect |
| `/body help` | list stat and limb names |
