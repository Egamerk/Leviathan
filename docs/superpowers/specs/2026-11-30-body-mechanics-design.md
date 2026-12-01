# Body mechanics: plug-in setup + oxygen chain

## Why

Character stats should all affect each other (oxygen, breathing, SpO2, heart, blood…), and future
mechanics such as temperature must plug in without rewriting existing formulas.

## Goals / non-goals

- **Goals:** each mechanic in its own file; add or remove one with a single line; oxygen chain with
  passive rationing below 30% tank; a readout that shows which mechanic changed each number; a way
  to watch values change over time in Studio.
- **Non-goals:** sanity design (paused, existing drift kept as is), passives (paused), opium
  tolerance, adrenaline effects, QTEs, UI, in-combat (turn-based) timing, status effects, hooking
  into combat / stamina / the HUD oxygen bar.
- **Anti-goals:** a new mechanic that has to edit other mechanics' formulas.

## Approaches

- **A. Mechanics add to shared values (chosen).** Each mechanic adds amounts (and multipliers) to
  named body values; the body combines them. Simple, easy to debug.
- B. Full web of stat connections with automatic ordering: flexible but heavy, harder to debug.
- C. One function with on/off switches: every new mechanic edits core formulas, so not hot-swappable.

## Design (decided)

- `BodyMechanic = { id, apply(ctx) }`. **All mechanics run simultaneously** (designer requirement):
  every mechanic reads the same snapshot (stored state + the previous pass's values) and only adds
  contributions; none can see another's output from the same pass. List order has no effect.
- Contributions combine order-free: `value = (sum of adds) × (product of multipliers)`, then the
  value's own range clamp (e.g. heart 30–220). Rates are summed.
- Chains (thirst → viscosity → blood pressure → heart rate) settle by repeating the pass with the
  previous result as the snapshot until values stop changing (tolerance 0.0001, at most 10 passes).
- `BodyConfig.mechanics` switches each on or off by id. Temperature later = one file + one entry
  in the mechanic list.
- Two kinds of output:
  - **Instant values:** breathing rate, oxygen demand / intake, heart rate, blood pressure, felt pain,
    effective viscosity, limb debuffs. Every addition is recorded with its mechanic id.
  - **Per-minute changes** to stored values: tank oxygen, SpO2, blood, Consciousness, Brain
    Integrity, Sanity. Each is recorded with its mechanic id, like instant values.
- **Real time only (out of combat).** Changes apply continuously as per-minute rates while the body
  ticks. Ticking is off by default: `/body tick on|off` per player, `/body tick speed <x>` to
  fast-forward.
- **In combat is deferred** until turn-based combat exists. Known requirement for then: in combat
  nothing runs on a clock; each change applies at the start or end of the player's own turn, and
  anything harmful lands at the start of their turn so it never hits during the enemy's turn. The
  real-time changes are kept separate (one per-minute list the tick applies), so a turn-based path
  can be added beside it later without rewriting mechanics.
- Future status effects (bleed, out-of-combat injuries that block vision or movement) are a later
  project.
- **Rationing (passive, no QTE):** below 30% tank, breathing is cut by 0% → 30%, in proportion as the
  tank goes from 30% → 0%. Empty tank = zero intake.
- **New stored value `exertion`** (0–100, placeholder until stamina feeds it; settable with `/body`).

## Mechanics and starting numbers (all in config, all DECIDED unless noted)

| Mechanic | Does |
| --- | --- |
| baseline | breathing 20/min (designer), heart 72, BP 120/80, oxygen demand 5 units/min |
| exertion | demand × (1 + 1% per exertion point); heart +0.3 bpm per point |
| breathing | breathing rate scales with demand ÷ base demand (the body breathes to meet need) |
| pain | breathing +0.06 per felt pain (card), heart +0.2 per felt pain |
| opium | hides pain (card); breathing −0.08 and heart −0.2 per point |
| rationing | below 30% tank, breathing −0% → −30% |
| tank | intake = breathing × 0.25 units per breath (0 if tank empty); tank drains by intake per minute |
| hydration | effective viscosity +0.04 cP per Thirst point below 50 |
| blood | BP from blood volume + effective viscosity (existing numbers); oxygen delivery 100% until more than 10% blood is lost, then × (blood fraction ÷ 0.9) (designer); blood regen (existing) |
| oxygenation | intake ≥ demand: SpO2 rises 2/min toward 98; otherwise falls by 10/min × shortfall fraction |
| hypoxia | heart +1 bpm per SpO2 point below 95; Consciousness −2/min per point below 90; Brain Integrity −0.5/min per point below 80 |
| heart | BP compensation 1.5 bpm per mmHg outside 115–125, low-health bonus (existing), clamp 30–220 |
| limbs | existing limb debuffs, unchanged |
| sanity | existing drift factors, unchanged |

At rest, intake (20 × 0.25 = 5) equals demand (5), so SpO2 holds steady and a full 100-unit tank
lasts about 20 minutes.
## Left to the builder

File names, exact readout formatting, tick interval (about 1 s), and keeping the public API of
`deriveBody` / `BodyService` compatible.
