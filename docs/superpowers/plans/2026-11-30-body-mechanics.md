# Body Mechanics (Plug-in Setup + Oxygen Chain) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the hard-coded character-stat formulas into plug-in mechanics (one file each, switchable in config), add the oxygen chain with passive rationing, and let body values change in real time (out of combat) behind a dev toggle.

**Architecture:** `deriveBody` runs every enabled `BodyMechanic` simultaneously against one read-only snapshot (stored state + previous pass's values). Each mechanic only contributes adds and multipliers to named instant values (breathing, demand, heart rate…) and per-minute rates on stored values, every contribution tagged with its mechanic id; results combine order-free (`sum of adds × product of multipliers`, then clamp). Passes repeat until values settle. A pure `advanceBody` applies rates over elapsed minutes; `BodyService` calls it from a 1-second Heartbeat loop for players with ticking switched on.

**Tech Stack:** roblox-ts 3, Flamework, Charm atoms, existing `/body` dev command.

**Spec:** `docs/superpowers/specs/2026-11-30-body-mechanics-design.md`

## Global Constraints

- Real time (out of combat) only. No turn-based timing, no combat state, no status effects.
- Resting breathing rate is **20/min** (designer value). All other numbers are config values in `src/shared/config/body.ts`.
- Sanity drift factors stay exactly as they are today; passives stay paused; no opium tolerance; adrenaline has no effect.
- Ticking is **off by default** for every player.
- Nothing outside dev commands reads the body yet (no HUD, combat, or stamina hook).
- No test framework exists in this repo: verification is `npm run build`, `npm run lint`, and the `/body` readout in a Studio playtest (Studio + Rojo are connected; commands can be sent from the Client datamodel with `TextChannels.RBXGeneral:SendAsync`, one `task.delay` per command).
- Do not commit unless the user asks (uncommitted inventory work is in the tree).

- **Simultaneous, order-free** (designer requirement): no mechanic reads another's output from the same pass; shuffling the mechanic list must not change any result.

## Review Focus

- **Order independence:** reversing the mechanic list gives identical readouts. Pinned in Task 2 Step 5.
- **Settling:** chains converge within 10 passes; if not, the last pass is used and a warning is logged once. Pinned in Task 2 Step 5.

- **Division by zero:** demand of 0 (or a mechanic disabled) must not produce NaN; oxygenation treats demand ≤ 0 as "no shortfall". Pinned in Task 2 Step 5.
- **Disabling a mechanic:** with `tank` switched off, oxygenation treats intake as equal to demand, so SpO2 holds instead of crashing. Pinned in Task 2 Step 5.
- **Tick overshoot:** a fast-forwarded tick must never push values past their range (oxygen below 0, SpO2 above 100); `BodyService` clamps after `advanceBody`. Pinned in Task 3 Step 4.
- **Player leaves while ticking:** the tick loop skips players with no body state and the tick settings are cleared on leave. Pinned in Task 3 Step 4.
- **Main stats change while ticking:** the existing limb-% rescale on stat change still works. Pinned in Task 3 Step 4.

---

## File Structure

| File | Responsibility |
| --- | --- |
| `src/shared/config/body.ts` (modify) | new numbers + `mechanics` on/off map |
| `src/shared/modules/body/types.ts` (modify) | `exertion` stored value; readout gains values, rates, sources |
| `src/shared/modules/body/context.ts` (create) | `BodyValue`, `BodyMechanic`, `BodyContext` (records every change with its source) |
| `src/shared/modules/body/mechanics/*.ts` (create) | one file per mechanic |
| `src/shared/modules/body/mechanics/index.ts` (create) | the ordered mechanic list |
| `src/shared/modules/body/derive.ts` (modify) | `deriveBody` runs the list; `advanceBody` applies rates |
| `src/server/services/body/body.service.ts` (modify) | tick loop, per-player tick on/off + speed |
| `src/server/services/dev/body-command.service.ts` (modify) | `/body tick …`, `/body sources`, readout lines |
| `docs/STATS.md` (modify) | mechanics table, tick commands |

---

### Task 1: Context and mechanic contract

**Files:**
- Create: `src/shared/modules/body/context.ts`
- Modify: `src/shared/modules/body/types.ts`, `src/shared/modules/body/index.ts`

**Interfaces:**
- Produces:
  - `type BodyValue = "respiratoryRate" | "oxygenDemand" | "oxygenIntake" | "oxygenDelivery" | "heartRate" | "systolic" | "diastolic" | "viscosity" | "feltPain" | "painNullified" | "carryCapacity" | "moveReduction" | "ritualTimeReduction" | "physicalDamagePenalty"`
  - `const BODY_VALUES: readonly BodyValue[]`
  - `interface BodyChange { readonly source: string; readonly amount: number }`
  - `interface BodyMechanic { readonly id: string; apply(ctx: BodyContext): void }`
  - `class BodyContext` with `readonly state: Readonly<BodyState>`, `readonly stats: DerivedStats`, `readonly healthFraction: number`, `readonly limbs: Readonly<Record<LimbId, LimbReadout>>`, and methods:
    - `get(value: BodyValue): number` — reads the **snapshot** (previous pass), never this pass's contributions
    - `has(value: BodyValue): boolean` — whether any mechanic contributed to it in the previous pass
    - `add(value: BodyValue, amount: number, source: string): void`
    - `multiply(value: BodyValue, factor: number, source: string): void`
    - `rate(stat: BodyStatName, perMinute: number, source: string): void`
    - `tag(list: "sanityPositive" | "sanityNegative", label: string): void`
  - `function combine(ctx: BodyContext): { values: Record<BodyValue, number>; rates; sources; tags }` — per value: `(sum of adds) × (product of multipliers)`, then clamp to `VALUE_RANGES` (respiratoryRate ≥ 0, heartRate 30–220, systolic/diastolic ≥ 0, carryCapacity ≥ 0, moveReduction 0–1, all others unclamped). `sources` lists every add and multiplier with its mechanic id (`Heart 102 = baseline +72, exertion +30`).
  - `const SETTLE_TOLERANCE = 0.0001`, `const MAX_PASSES = 10`.
  - `BodyState.exertion: number` (0..100) added to `BODY_STATS`.
  - `BodyReadout` keeps every existing field and adds: `oxygenDemand`, `oxygenIntake`, `oxygenDelivery`, `viscosity`, `perMinute: Partial<Record<BodyStatName, number>>`, `sources` (shape above).

- [ ] **Step 1:** Add `exertion` to `BodyState`, `BODY_STATS`, `bodyLimits` (max `BodyConfig.maxExertion` = 100) and `defaultBody` (0).
- [ ] **Step 2:** Write `context.ts` with the interface above. Changes accumulate per value in insertion order; `rate()` accumulates per stat.
- [ ] **Step 3:** Export `context.ts` from `modules/body/index.ts`.
- [ ] **Step 4:** Run `npm run build`. Expected: exits 0 (`deriveBody` is untouched, so nothing else changes yet).

### Task 2: Mechanics and pipeline

**Files:**
- Modify: `src/shared/config/body.ts`, `src/shared/modules/body/derive.ts`
- Create: `src/shared/modules/body/mechanics/{baseline,exertion,breathing,opium,pain,rationing,tank,hydration,blood,oxygenation,hypoxia,heart,limbs,sanity,index}.ts`

**Interfaces:**
- Consumes: Task 1 `BodyContext`, `BodyMechanic`.
- Produces: `MECHANICS: readonly BodyMechanic[]` (baseline, exertion, breathing, opium, pain, rationing, tank, hydration, blood, oxygenation, hypoxia, heart, limbs, sanity — order has no effect). `deriveBody(state, stats, healthFraction?)` keeps its signature and return type (plus the Task 1 readout fields). `advanceBody(state: BodyState, readout: BodyReadout, minutes: number): BodyState` (unclamped: `stat + perMinute × minutes` for each rate).

**New config values** (in `BodyConfig`):
`mechanics: Record<string, boolean>` with every id above set to `true`; `baseOxygenDemand: 5`; `airPerBreath: 0.25`; `exertionDemandPerPoint: 0.01`; `exertionHeartRatePerPoint: 0.3`; `rationingThreshold: 0.3`; `rationingMaxCut: 0.3`; `thirstViscosityThreshold: 50`; `viscosityPerThirstPoint: 0.04`; `healthySpO2Target: 98`; `spO2RecoveryPerMinute: 2`; `spO2LossPerMinute: 10`; `hypoxiaHeartRatePerPoint: 1` (below `healthySpO2` 95); `hypoxiaConsciousnessThreshold: 90`; `consciousnessLossPerPoint: 2`; `hypoxiaBrainThreshold: 80`; `brainLossPerPoint: 0.5`; `maxExertion: 100`. Remove `lowOxygenThreshold` / `lowOxygenRespiratory` (replaced by rationing). Keep all other existing values.

**What each mechanic does** (values in config; anything not listed keeps today's formula):

| id | Behaviour |
| --- | --- |
"Snapshot" below = `ctx.get(...)`, i.e. the previous pass.

| id | Behaviour |
| --- | --- |
| baseline | `add` respiratoryRate 20, heartRate 72, systolic 120, diastolic 80, oxygenDemand 5, oxygenDelivery 1, viscosity = state.bloodViscosity, feltPain = state.pain, carryCapacity = stats.carryCapacity |
| exertion | `multiply` oxygenDemand by `1 + exertion × 0.01`; `add` heartRate `exertion × 0.3` |
| breathing | `multiply` respiratoryRate by snapshot `oxygenDemand / baseOxygenDemand` (1 on the first pass) |
| opium | painNullified = today's formula (no tolerance), `add`ed to painNullified; `add` feltPain −nullified; respiratoryRate −0.08 × opium; heartRate −0.2 × opium |
| pain | respiratoryRate +0.06 × snapshot feltPain; heartRate +0.2 × snapshot feltPain |
| rationing | if tank fraction < 0.3: `multiply` respiratoryRate by `1 − 0.3 × (1 − fraction / 0.3)` |
| tank | `add` oxygenIntake = snapshot respiratoryRate × 0.25 (0 when tank is empty); `rate` oxygen −that intake |
| hydration | if thirst < 50: `add` viscosity `(50 − thirst) × 0.04` |
| blood | `add` systolic/diastolic offsets from blood fraction and snapshot **viscosity** (today's weights); `multiply` oxygenDelivery by `min(bloodFraction, 1)`; `rate` blood = today's regen |
| oxygenation | intake = snapshot oxygenIntake if `has`, else snapshot demand (no tank mechanic = body supplied); effective = intake × snapshot delivery; if demand ≤ 0 or effective ≥ demand: `rate` spO2 +2 while spO2 < 98; else `rate` spO2 `−10 × (1 − effective/demand)` |
| hypoxia | heartRate +1 per SpO2 point below 95; `rate` consciousness −2 per point below 90; `rate` brainIntegrity −0.5 per point below 80 |
| heart | `add` today's BP compensation from snapshot systolic, and the low-health bonus (the 30–220 clamp is in `VALUE_RANGES`) |
| limbs | today's limb debuffs into carryCapacity, moveReduction, ritualTimeReduction, physicalDamagePenalty |
| sanity | today's factors via `tag`, with "low oxygen" now meaning tank < 30%; `rate` sanity = drift |

- [ ] **Step 1:** Add the config values above.
- [ ] **Step 2:** Write the 14 mechanic files and `mechanics/index.ts`. `deriveBody` repeats passes: build a `BodyContext` over the previous pass's values (empty on pass 1), run every mechanic whose `BodyConfig.mechanics[id]` is true, `combine`, and stop when every value and rate moved less than `SETTLE_TOLERANCE` (max `MAX_PASSES`). Map the final pass into `BodyReadout` (`respiratoryRate`, `heartRate`, `systolic`, `diastolic`, `effectivePain` ← feltPain, `painNullified`, limb debuffs, `sanityDriftPerMinute` ← perMinute.sanity, `bloodRegenPerMinute` ← perMinute.blood, plus the Task 1 fields). Add `advanceBody`.
- [ ] **Step 3:** Run `npm run build` and `npm run lint`. Expected: both exit 0.
- [ ] **Step 4: Studio check at rest.** Playtest, send `/body full` then `/body show`. Expected: Respiratory 20/min, demand 5, intake 5, SpO2 change 0/min, oxygen −5/min, Heart 72, BP 120/80.
- [ ] **Step 5: Studio check of the chain.** Send each and compare:
  - `/body exertion 100` → demand 10, Respiratory 40, intake 10, Heart 102.
  - `/body full`, `/body oxygen 15` → Respiratory 17, intake 4.25, SpO2 −1.5/min.
  - `/body oxygen 0` → intake 0, SpO2 −10/min.
  - `/body full`, `/body spo2 75` → Heart 92, Consciousness −30/min, Brain Integrity −2.5/min.
  - `/body full`, `/body thirst 0` → viscosity 6, BP 130/86, Heart 64.5.
  - Review Focus: set `mechanics.tank = false` temporarily, `/body full`, `/body show` → SpO2 change 0 (not NaN). Restore `true`.
  - Review Focus (order): temporarily reverse `MECHANICS`, rebuild, repeat the `/body thirst 0` and `/body exertion 100` checks → identical numbers. Restore the order.
  - Review Focus (settling): no "did not settle" warning appears in output during any check above.

### Task 3: Real-time ticking and dev commands

**Files:**
- Modify: `src/server/services/body/body.service.ts`, `src/server/services/dev/body-command.service.ts`, `docs/STATS.md`

**Interfaces:**
- Consumes: Task 2 `deriveBody`, `advanceBody`, `BodyReadout.sources`.
- Produces: `BodyService.setTicking(player: Player, on: boolean): void`, `BodyService.setTickSpeed(player: Player, speed: number): void` (speed clamped to 0.1–600), `BodyService.isTicking(player: Player): boolean`.

- [ ] **Step 1:** In `BodyService.onStart`, connect one `RunService.Heartbeat` loop that accumulates time and, about once per second, for each ticking player with body state: readout → `advanceBody(state, readout, elapsedSeconds / 60 × speed)` → `write` (which clamps). Clear tick settings in `onPlayerLeaving`.
- [ ] **Step 2:** Extend `/body`: `tick on`, `tick off`, `tick speed <x>`; `sources` prints, for every value and rate, the per-mechanic changes (`Heart 102 = baseline 72 + exertion 30`). Add `demand / intake / delivery / viscosity` and a "Per minute" line (every non-zero rate) to the normal readout. Update `USAGE`.
- [ ] **Step 3:** Update `docs/STATS.md`: replace the Character-stats formulas table with the mechanics table from Task 2 (order + behaviour), list the tick commands, and remove the old low-oxygen row.
- [ ] **Step 4: Studio check.** Run `npm run build`, `npm run lint`, then in a playtest:
  - `/body oxygen 0`, `/body tick speed 60`, `/body tick on`; after about 3 s, `/body show` → SpO2 has fallen roughly 30 and never goes below 0; `/body tick off`, and a later `/body show` is unchanged.
  - `/body full`, `/body tick on`, `/body tick speed 600`; after 3 s, oxygen is 0, not negative; `/body tick off`.
  - With ticking on, `/stats end 10` → limbs keep their % (earlier fix still works), no errors in output.
  - Stop the playtest while ticking is on → no errors in output.
