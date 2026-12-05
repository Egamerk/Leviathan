# Lighting

Presets in `src/shared/config/lighting.ts`; applied by `client/controllers/world/lighting.controller.ts`.

| Preset                | Area                 | Look                                                                                                                       |
| --------------------- | -------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `Corridor`            | industrial corridors | near-black ambient so the caged lamps carry the scene; warm haze; glow around lamps; warm, slightly desaturated grade      |
| `Cathedral` (default) | gothic halls         | cold blue key light with light shafts through the windows; deep blue shadows; pale-blue haze; glow on windows and lanterns |
| `Ocean`               | under the sea        | the lighting exactly as set in Studio; the top of the place's Sky loops through the ocean-surface frames at 12 fps         |

## Zones

1. Add a Part covering the area (Anchored, CanCollide/CanQuery/CanTouch off, Transparency 1).
2. Tag it `LightingZone` (Properties → Tags, or the Tag Editor).
3. Give it a string attribute `Preset` = `Cathedral` (or another preset name).
4. Optional number attribute `Priority` for overlapping zones (higher wins).

Outside every zone the default preset applies. Moving between zones blends over 1.6 s
(`LightingBlendSeconds`).

## Testing

- Studio chat: `/ocean`, `/cathedral`, `/corridor` (or `/lighting <name>`), `/lighting off` (back to zones).
- Or set the Workspace attribute `LightingPreset` while playing.

## Notes

- Rojo doesn't manage the Lighting service: its properties (Technology, GlobalShadows, ...)
  and anything under it are edited in Studio and saved with the place. The lamps need
  Technology **Future** for real point-light shadows.
- The controller owns its own `Leviathan_*` post effects and drives the Atmosphere under
  Lighting. Post effects and the Sky saved directly under Lighting belong to the `Ocean` (Studio)
  look: tuned presets switch those effects off and remove the Sky, so the default sunny sky shows.
- Light shafts come from the sun's direction: tune `ClockTime` and `GeographicLatitude` in the
  `Cathedral` preset so they come through your windows.
- Add a preset by copying one in `LightingPresets`; its key is the name used in zones.

## Studio lighting and animated skies

A preset written `{ studio: true }` (`StudioLightingPreset`) blends to the lighting as saved
in Studio: the Lighting service's properties and the Atmosphere directly under Lighting (none
means no fog), captured when the client starts, before anything changes them. Its own post effects and Sky
saved directly under Lighting come back too; the controller's effects go neutral.

It can also have a `sky` (`AnimatedSky`): SkyboxUp frames and an `fps`. Only the top face of
the Sky directly under Lighting (currently `UnderwaterBasic`) changes, looping through the
frames; its other faces stay as set in Studio, and its own top face comes back when you leave
the preset. Frame ids live in `src/shared/assets/skies.ts`.
