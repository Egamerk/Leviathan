import { Controller, OnStart } from "@flamework/core";
import Log from "@rbxts/log";
import { CollectionService, ContentProvider, Lighting, Players, TweenService, Workspace } from "@rbxts/services";
import {
	type AnimatedSky,
	isLightingPreset,
	LightingBlendSeconds,
	LightingDefault,
	LightingOverrideAttribute,
	type LightingPreset,
	type LightingPresetName,
	LightingPresets,
	LightingZoneTag,
	type StudioLightingPreset,
} from "shared/config/lighting";

/** How often (seconds) to check which zone the player is in. */
const CHECK_INTERVAL = 0.25;
const EFFECT_PREFIX = "Leviathan_";

interface Effects {
	atmosphere: Atmosphere;
	colorCorrection: ColorCorrectionEffect;
	bloom: BloomEffect;
	sunRays: SunRaysEffect;
	depthOfField: DepthOfFieldEffect;
}

/**
 * Applies the lighting preset for the zone the player is in, blending
 * smoothly between presets (see shared/config/lighting.ts for presets,
 * zones and testing).
 *
 * It owns its own post effects under Lighting and drives the place's
 * Atmosphere (or its own, if the place has none).
 *
 * A `studio` preset is the lighting as saved in Studio (captured here before
 * anything changes it): Lighting properties, Atmosphere, the place's own post
 * effects and Sky. Tuned presets switch the place's effects off and remove its
 * Sky so the default sky shows. A `studio` preset with an animated `sky` steps
 * the place Sky's top face through the frames; the original comes back after.
 */
@Controller()
export class LightingController implements OnStart {
	private readonly logger = Log.ForContext(LightingController);
	private current?: LightingPresetName;
	private effects!: Effects;
	/** The lighting as saved in Studio, for `studio` presets. */
	private studio!: LightingPreset;
	/** The place's Sky (saved under Lighting) and its own top face. */
	private placeSky?: Sky;
	private placeSkyUp = "";
	/** The place's own post effects under Lighting and whether each was on in Studio. */
	private readonly placeEffects = new Array<{ effect: PostEffect; enabled: boolean }>();
	/** Bumped on every sky change so an old frame loop stops. */
	private skyGeneration = 0;
	private readonly preloaded = new Set<AnimatedSky>();

	public onStart(): void {
		this.studio = this.captureStudio();
		this.placeSky = Lighting.FindFirstChildOfClass("Sky");
		if (this.placeSky) this.placeSkyUp = this.placeSky.SkyboxUp;
		for (const child of Lighting.GetChildren()) {
			if (child.IsA("PostEffect") && !child.Name.find(EFFECT_PREFIX, 1, true)[0]) {
				this.placeEffects.push({ effect: child, enabled: child.Enabled });
			}
		}
		this.effects = this.createEffects();
		this.apply(this.target(), 0);
		task.spawn(() => {
			while (task.wait(CHECK_INTERVAL)) {
				const target = this.target();
				if (target !== this.current) this.apply(target, LightingBlendSeconds);
			}
		});
		Workspace.GetAttributeChangedSignal(LightingOverrideAttribute).Connect(() => {
			const forced = Workspace.GetAttribute(LightingOverrideAttribute);
			if (forced !== undefined && !isLightingPreset(forced)) {
				this.logger.Warn("Unknown lighting preset {Name}", tostring(forced));
			}
		});
	}

	/** Forced preset > highest-priority zone containing the player > default. */
	private target(): LightingPresetName {
		const forced = Workspace.GetAttribute(LightingOverrideAttribute);
		if (isLightingPreset(forced)) return forced;

		const position = this.focusPosition();
		if (position === undefined) return LightingDefault;

		let best: LightingPresetName | undefined;
		let bestPriority = -math.huge;
		for (const zone of CollectionService.GetTagged(LightingZoneTag)) {
			if (!zone.IsA("BasePart")) continue;
			const preset = zone.GetAttribute("Preset");
			if (!isLightingPreset(preset)) continue;
			const offset = zone.CFrame.PointToObjectSpace(position);
			const half = zone.Size.div(2);
			if (math.abs(offset.X) > half.X || math.abs(offset.Y) > half.Y || math.abs(offset.Z) > half.Z) continue;
			const priority = (zone.GetAttribute("Priority") as number | undefined) ?? 0;
			if (priority > bestPriority) {
				best = preset;
				bestPriority = priority;
			}
		}
		return best ?? LightingDefault;
	}

	/** The character's root part, else the camera. */
	private focusPosition(): Vector3 | undefined {
		const root = Players.LocalPlayer.Character?.FindFirstChild("HumanoidRootPart");
		if (root?.IsA("BasePart")) return root.Position;
		return Workspace.CurrentCamera?.CFrame.Position;
	}

	private apply(name: LightingPresetName, seconds: number): void {
		const config: LightingPreset | StudioLightingPreset = LightingPresets[name];
		const preset = "studio" in config ? this.studio : config;
		this.current = name;
		this.logger.Info("Lighting: {Preset}", name);
		const info = new TweenInfo(seconds, Enum.EasingStyle.Sine, Enum.EasingDirection.InOut);
		const tween = <T extends Instance>(instance: T, goal: Partial<ExtractMembers<T, Tweenable>>) => {
			if (seconds <= 0) {
				for (const [key, value] of pairs(goal as object)) {
					(instance as unknown as Record<string, unknown>)[key as string] = value;
				}
			} else {
				TweenService.Create(instance, info, goal).Play();
			}
		};
		tween(Lighting, preset.lighting);
		tween(this.effects.atmosphere, preset.atmosphere);
		tween(this.effects.colorCorrection, preset.colorCorrection);
		tween(this.effects.bloom, preset.bloom);
		tween(this.effects.sunRays, preset.sunRays);
		tween(this.effects.depthOfField, preset.depthOfField);
		const studio = "studio" in config;
		// The place's own effects and Sky belong to the Studio look; tuned presets
		// hide them, so their grade doesn't stack and the default (sunny) sky shows.
		for (const { effect, enabled } of this.placeEffects) effect.Enabled = studio && enabled;
		if (this.placeSky) this.placeSky.Parent = studio ? Lighting : undefined;
		this.applySky(studio ? config.sky : undefined);
	}

	/**
	 * Lighting as saved in Studio: the Lighting service's properties and the
	 * place's Atmosphere (none means no fog), with the controller's own post
	 * effects neutral. Must run before anything changes Lighting.
	 */
	private captureStudio(): LightingPreset {
		const white = new Color3(1, 1, 1);
		const atmosphere = Lighting.FindFirstChildOfClass("Atmosphere");
		return {
			lighting: {
				Ambient: Lighting.Ambient,
				OutdoorAmbient: Lighting.OutdoorAmbient,
				Brightness: Lighting.Brightness,
				ClockTime: Lighting.ClockTime,
				GeographicLatitude: Lighting.GeographicLatitude,
				ColorShift_Top: Lighting.ColorShift_Top,
				ColorShift_Bottom: Lighting.ColorShift_Bottom,
				EnvironmentDiffuseScale: Lighting.EnvironmentDiffuseScale,
				EnvironmentSpecularScale: Lighting.EnvironmentSpecularScale,
				ExposureCompensation: Lighting.ExposureCompensation,
			},
			atmosphere: atmosphere
				? {
						Density: atmosphere.Density,
						Offset: atmosphere.Offset,
						Color: atmosphere.Color,
						Decay: atmosphere.Decay,
						Glare: atmosphere.Glare,
						Haze: atmosphere.Haze,
					}
				: { Density: 0, Offset: 0, Color: white, Decay: white, Glare: 0, Haze: 0 },
			colorCorrection: { Brightness: 0, Contrast: 0, Saturation: 0, TintColor: white },
			bloom: { Intensity: 0, Size: 24, Threshold: 2 },
			sunRays: { Intensity: 0, Spread: 1 },
			depthOfField: { FarIntensity: 0, FocusDistance: 0, InFocusRadius: 50, NearIntensity: 0 },
		};
	}

	/** Animate the top face of the place's Sky, or (undefined) restore it. */
	private applySky(config: AnimatedSky | undefined): void {
		const generation = ++this.skyGeneration;
		const sky = this.placeSky;
		if (sky === undefined) {
			if (config) this.logger.Warn("Animated sky needs a Sky under Lighting in Studio; there is none");
			return;
		}
		if (config === undefined || config.up.size() === 0) {
			sky.SkyboxUp = this.placeSkyUp;
			return;
		}
		sky.SkyboxUp = config.up[0];

		// Load every frame up front so the loop doesn't flash blank while one downloads.
		if (!this.preloaded.has(config)) {
			this.preloaded.add(config);
			task.spawn(() => ContentProvider.PreloadAsync([...config.up]));
		}

		const frameTime = 1 / math.max(config.fps, 1);
		task.spawn(() => {
			let frame = 0;
			let elapsed = 0;
			while (this.skyGeneration === generation) {
				elapsed += task.wait(frameTime);
				const steps = math.floor(elapsed / frameTime);
				if (steps <= 0 || this.skyGeneration !== generation) continue;
				elapsed -= steps * frameTime;
				frame = (frame + steps) % config.up.size();
				sky.SkyboxUp = config.up[frame];
			}
		});
	}

	private createEffects(): Effects {
		const own = <T extends keyof CreatableInstances>(className: T, key: string): CreatableInstances[T] => {
			const name = EFFECT_PREFIX + key;
			const existing = Lighting.FindFirstChild(name);
			if (existing !== undefined && existing.ClassName === className) return existing as CreatableInstances[T];
			const instance = new Instance(className);
			instance.Name = name;
			instance.Parent = Lighting;
			return instance;
		};

		// Only one Atmosphere can be active: reuse the place's if it has one.
		let atmosphere = Lighting.FindFirstChildOfClass("Atmosphere");
		if (atmosphere === undefined) {
			atmosphere = new Instance("Atmosphere");
			atmosphere.Name = EFFECT_PREFIX + "Atmosphere";
			atmosphere.Parent = Lighting;
		}

		return {
			atmosphere,
			colorCorrection: own("ColorCorrectionEffect", "ColorCorrection"),
			bloom: own("BloomEffect", "Bloom"),
			sunRays: own("SunRaysEffect", "SunRays"),
			depthOfField: own("DepthOfFieldEffect", "DepthOfField"),
		};
	}
}
