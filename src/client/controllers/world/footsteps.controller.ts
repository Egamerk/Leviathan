import { Controller, OnStart } from "@flamework/core";
import {
	CollectionService,
	Debris,
	Players,
	ReplicatedStorage,
	RunService,
	TweenService,
	Workspace,
} from "@rbxts/services";
import { FootstepSounds } from "shared/assets/sounds";
import { FootstepsConfig } from "shared/config/footsteps";
import {
	landingHeight,
	landingImpact,
	landingScale,
	type PrintParams,
	printParams,
	profileFor,
	stepImpact,
} from "shared/modules/footsteps";

type Foot = "Left" | "Right";
type TemplateKind = "left" | "right" | "landing";

/** Per-foot gait tracking (see `updateFeet`). */
interface FootState {
	lastSole?: Vector3;
	/** How far ahead of the root, in the character's own frame (flipped when walking backwards), the sole was last frame. */
	lastForward?: number;
	/** Already stepped this swing; re-armed once the foot swings STEP_ARM_DISTANCE ahead again. */
	printed: boolean;
}

interface Tracked {
	character: Model;
	root: BasePart;
	feet: Record<Foot, FootState>;
	/** Stride distance travelled since the last step (only for rigs without foot parts). */
	distance: number;
	nextFoot: Foot;
	/** Fastest downward speed in the current fall (0 when not falling). */
	peakFall: number;
	lastLanding: number;
	/** os.clock() of the last step, to keep a minimum gap between steps. */
	lastStep: number;
	/** 1 walking forwards (or sideways), -1 walking backwards. */
	direction: number;
	/** Horizontal studs travelled since the last step (or landing). */
	sinceStep: number;
}

interface Pool {
	parts: BasePart[];
	next: number;
	cap: number;
	baseSize: Vector3;
	make: () => BasePart;
}

/**
 * Ground rays start this far above the root part (at the foot's X/Z) and are
 * this long. Starting from the feet misses on hard landings: the feet sink
 * into the ground for a frame, and a ray that starts inside terrain hits nothing.
 */
const RAY_START_ABOVE_ROOT = 1;
const RAY_LENGTH = 8;
/** Seconds after a landing during which another landing is ignored. */
const LANDING_COOLDOWN = 0.35;
/**
 * Falling means moving down faster than this (studs/s). A fall ends, and is
 * scored as a landing by its peak speed, once the character slows below it.
 * A hard stop can take two frames, so scoring by the last frame would undercount.
 */
const FALLING_SPEED = 20;
/** How far ahead of the hip (studs) a foot must swing before its next step can trigger. */
const STEP_ARM_DISTANCE = 0.2;
/** Lift above the surface so prints don't z-fight with it. */
const SURFACE_LIFT = 0.02;

/**
 * Leaves footprints under every player character (and Models tagged
 * `FootstepsConfig.npcTag`). Purely cosmetic and client-side: each client
 * draws everyone's prints, so nothing goes over the network.
 *
 * Steps come from the animated feet: a print goes down where each foot plants
 * (see `updateFeet`). Landings come from a sudden stop in downward velocity.
 * Both work for other players' characters too, because their animations and
 * velocity replicate. See shared/config/footsteps.ts for
 * materials, impact and meshes.
 */
@Controller()
export class FootstepsController implements OnStart {
	private readonly tracked = new Map<Model, Tracked>();
	private readonly generation = new Map<BasePart, number>();
	private readonly pools = new Map<TemplateKind, Pool>();
	private readonly rayParams = new RaycastParams();
	private readonly rng = new Random();
	private folder!: Folder;

	public onStart(): void {
		this.folder = new Instance("Folder");
		this.folder.Name = "Footprints";
		this.folder.Parent = Workspace;
		this.rayParams.FilterType = Enum.RaycastFilterType.Exclude;
		this.rayParams.IgnoreWater = true;

		const watchPlayer = (player: Player) => {
			player.CharacterAdded.Connect((character) => this.track(character));
			player.CharacterRemoving.Connect((character) => this.untrack(character));
			if (player.Character) this.track(player.Character);
		};
		Players.PlayerAdded.Connect(watchPlayer);
		for (const player of Players.GetPlayers()) watchPlayer(player);

		const tag = FootstepsConfig.npcTag;
		CollectionService.GetInstanceAddedSignal(tag).Connect((i) => {
			if (i.IsA("Model")) this.track(i);
		});
		CollectionService.GetInstanceRemovedSignal(tag).Connect((i) => {
			if (i.IsA("Model")) this.untrack(i);
		});
		for (const i of CollectionService.GetTagged(tag)) if (i.IsA("Model")) this.track(i);

		RunService.Heartbeat.Connect((dt) => this.update(dt));
	}

	private track(character: Model): void {
		if (this.tracked.has(character)) return;
		task.spawn(() => {
			const root = character.WaitForChild("HumanoidRootPart", 10);
			if (!root?.IsA("BasePart") || character.Parent === undefined || this.tracked.has(character)) return;
			this.tracked.set(character, {
				character,
				root,
				feet: { Left: { printed: false }, Right: { printed: false } },
				distance: 0,
				nextFoot: "Left",
				peakFall: 0,
				lastLanding: 0,
				lastStep: 0,
				direction: 1,
				sinceStep: 0,
			});
			this.refreshFilter();
			if (FootstepsConfig.sounds.muteDefaultRunning) muteDefaultRunning(root);
			character.AncestryChanged.Connect(() => {
				if (!character.IsDescendantOf(Workspace)) this.untrack(character);
			});
		});
	}

	private untrack(character: Model): void {
		if (this.tracked.delete(character)) this.refreshFilter();
	}

	/** Rays ignore every character and the prints themselves. */
	private refreshFilter(): void {
		const exclude: Instance[] = [this.folder];
		for (const [character] of this.tracked) exclude.push(character);
		this.rayParams.FilterDescendantsInstances = exclude;
	}

	private update(dt: number): void {
		const camera = Workspace.CurrentCamera;
		const now = os.clock();
		for (const [, state] of this.tracked) {
			const velocity = state.root.AssemblyLinearVelocity;
			const vy = velocity.Y;
			// Track the fall; it ends once downward speed drops below FALLING_SPEED.
			let landedFrom: number | undefined;
			if (-vy > FALLING_SPEED) {
				state.peakFall = math.max(state.peakFall, -vy);
			} else if (state.peakFall > 0) {
				landedFrom = state.peakFall;
				state.peakFall = 0;
			}

			const far =
				camera !== undefined &&
				camera.CFrame.Position.sub(state.root.Position).Magnitude > FootstepsConfig.maxDistance;
			if (far) continue;

			if (landedFrom !== undefined && now - state.lastLanding > LANDING_COOLDOWN) {
				const impact = landingImpact(landedFrom);
				if (impact !== undefined) {
					state.lastLanding = now;
					// The landing is this moment's footfall: the next step waits a full stride.
					state.lastStep = now;
					state.sinceStep = 0;
					state.distance = 0;
					this.land(state, impact, landedFrom);
					state.feet.Left.printed = true;
					state.feet.Right.printed = true;
					continue;
				}
			}

			// Steps: only while moving roughly level (not mid-jump).
			const flat = new Vector3(velocity.X, 0, velocity.Z);
			const horizontal = flat.Magnitude;
			if (math.abs(vy) > FootstepsConfig.maxVerticalSpeedForSteps || horizontal < FootstepsConfig.minStepSpeed) {
				this.resetFeet(state);
				continue;
			}
			if (this.updateFeet(state, dt, flat.Unit, horizontal)) continue;

			// No foot parts: fall back to one print per stride length.
			state.distance += horizontal * dt;
			if (state.distance < FootstepsConfig.strideLength) continue;
			state.distance -= FootstepsConfig.strideLength;
			this.step(state, state.nextFoot, stepImpact(horizontal));
			state.nextFoot = state.nextFoot === "Left" ? "Right" : "Left";
		}
	}

	/**
	 * Steps each foot as it swings back past the hip (directly under the body),
	 * at the exact spot it crossed. A weight-bearing foot moves backward relative
	 * to the body, so this happens once per foot per step and the feet alternate
	 * evenly, which keeps the sounds on tempo. It is also where the foot is
	 * lowest, in stiff "scissor" walks and in animations that plant properly.
	 * (Triggering on the foot's slowest moment was tried first: it was noisy and
	 * made uneven, doubled-up steps.)
	 *
	 * "Forward" is measured in the character's own frame, the same frame the walk
	 * animation swings the legs in, so turning can't fake a crossing (measuring
	 * along the travel direction did, and doubled steps in turns). Walking
	 * backwards the weight-bearing foot moves forward instead, so the crossing
	 * direction flips. A foot must swing STEP_ARM_DISTANCE ahead before its next
	 * crossing counts, so jitter around the crossing point can't trigger twice.
	 * Returns false when the rig has no foot parts.
	 */
	private updateFeet(state: Tracked, dt: number, moveDir: Vector3, speed: number): boolean {
		if (dt <= 0) return true;
		state.sinceStep += speed * dt;
		const impact = stepImpact(speed);
		const facing = state.root.CFrame.LookVector;
		const direction = moveDir.Dot(new Vector3(facing.X, 0, facing.Z).Unit) < -0.3 ? -1 : 1;
		if (direction !== state.direction) {
			state.direction = direction;
			this.resetFeet(state);
		}
		let found = false;
		for (const foot of ["Left", "Right"] as const) {
			const part = this.footPart(state, foot);
			if (part === undefined) continue;
			found = true;
			const f = state.feet[foot];
			const sole = part.CFrame.mul(new CFrame(0, -part.Size.Y / 2, 0)).Position;
			const forward = -state.root.CFrame.PointToObjectSpace(sole).Z * direction;
			if (forward > STEP_ARM_DISTANCE) f.printed = false;
			if (f.lastSole !== undefined && f.lastForward !== undefined) {
				if (!f.printed && f.lastForward >= 0 && forward < 0) {
					f.printed = true;
					const now = os.clock();
					// The walk animation restarts at sharp turns and short stops, and the
					// snap looks like a crossing. A real step covers most of a stride, so
					// anything closer than minStepDistance to the last one is a snap.
					if (
						now - state.lastStep >= FootstepsConfig.minStepInterval &&
						state.sinceStep >= FootstepsConfig.minStepDistance
					) {
						state.lastStep = now;
						state.sinceStep = 0;
						// Where between last frame and this one the sole crossed under the hip.
						const t = f.lastForward / (f.lastForward - forward);
						this.step(state, foot, impact, f.lastSole.Lerp(sole, t));
					}
				}
			}
			f.lastSole = sole;
			f.lastForward = forward;
		}
		return found;
	}

	private resetFeet(state: Tracked): void {
		for (const foot of ["Left", "Right"] as const) {
			const f = state.feet[foot];
			f.lastSole = undefined;
			f.lastForward = undefined;
		}
	}

	/** A landing: one print under the body instead of two, sized by how fast (so how far) the character fell. */
	private land(state: Tracked, impact: number, fallSpeed: number): void {
		const hit = this.groundBelow(state.root.Position);
		if (hit === undefined) return;
		this.playStepSound(hit, impact);
		if (!leavesPrints(hit.Material)) return;
		const profile = profileFor(hit.Material);
		const params = printParams(profile, impact);
		params.scale *= landingScale(fallSpeed);
		params.heightScale = landingHeight(fallSpeed);
		this.place("landing", hit.Position, hit, state.root, params, profile.shadow, impact, true);
	}

	/** Places one foot's print, with its sound. */
	private step(state: Tracked, foot: Foot, impact: number, at?: Vector3): void {
		const footPos = at ?? this.footPosition(state, foot);
		const hit = this.groundBelow(new Vector3(footPos.X, state.root.Position.Y, footPos.Z));
		if (hit === undefined) return;
		this.playStepSound(hit, impact);
		if (!leavesPrints(hit.Material)) return;
		const profile = profileFor(hit.Material);
		const kind = foot === "Left" ? "left" : "right";
		this.place(kind, hit.Position, hit, state.root, printParams(profile, impact), profile.shadow, impact);
	}

	/** A random variation of the surface's footstep sound, from the spot the foot landed. */
	private playStepSound(hit: RaycastResult, impact: number): void {
		const c = FootstepsConfig.sounds;
		const set = c.materials[hit.Material.Name] ?? c.defaultSet;
		const style = c.styles[set];
		const emitter = new Instance("Attachment");
		emitter.WorldPosition = hit.Position;
		const sound = new Instance("Sound");
		sound.SoundId = FootstepSounds[set];
		sound.Volume = style.volume * (1 + (c.landingVolumeBoost - 1) * impact);
		sound.RollOffMode = Enum.RollOffMode.InverseTapered;
		sound.RollOffMinDistance = c.rollOffMin;
		sound.RollOffMaxDistance = c.rollOffMax;
		if (style.maxLength !== undefined || style.startAt !== undefined) {
			sound.PlaybackRegionsEnabled = true;
			sound.PlaybackRegion = new NumberRange(style.startAt ?? 0, style.maxLength ?? 60);
		}
		sound.Parent = emitter;
		emitter.Parent = Workspace.Terrain;
		sound.Play();
		Debris.AddItem(emitter, (style.maxLength ?? 3) + 0.5);
	}

	/** R15 foot, else R6 leg. */
	private footPart(state: Tracked, foot: Foot): BasePart | undefined {
		const part = state.character.FindFirstChild(`${foot}Foot`) ?? state.character.FindFirstChild(`${foot} Leg`);
		return part?.IsA("BasePart") ? part : undefined;
	}

	/** The foot part, else beside the root part. */
	private footPosition(state: Tracked, foot: Foot): Vector3 {
		const part = this.footPart(state, foot);
		if (part) return part.Position;
		const side = foot === "Left" ? -0.5 : 0.5;
		return state.root.CFrame.PointToWorldSpace(new Vector3(side, 0, 0));
	}

	private groundBelow(position: Vector3): RaycastResult | undefined {
		const origin = position.add(new Vector3(0, RAY_START_ABOVE_ROOT, 0));
		return Workspace.Raycast(origin, new Vector3(0, -RAY_LENGTH, 0), this.rayParams);
	}

	private place(
		kind: TemplateKind,
		position: Vector3,
		hit: RaycastResult,
		root: BasePart,
		params: PrintParams,
		shadow: Color3 | undefined,
		impact: number,
		landing = false,
	): void {
		const pool = this.pool(kind);
		const part = this.take(pool);

		// Face the way the character faces, lying flat on the surface.
		const normal = hit.Normal;
		const look = root.CFrame.LookVector;
		let forward = look.sub(normal.mul(look.Dot(normal)));
		if (forward.Magnitude < 1e-3) forward = normal.Cross(Vector3.xAxis);
		forward = forward.Unit;
		const right = forward.Cross(normal);

		const c = FootstepsConfig;
		const appearance = part.FindFirstChildOfClass("SurfaceAppearance");
		// Solid prints read as pressed in; a see-through one looks like glass. How
		// strong the print is shows as how deep it is instead.
		const strength = 1 - params.transparency;
		const heightScale =
			(c.printHeightMin + (c.printHeightMax - c.printHeightMin) * strength) * (params.heightScale ?? 1);
		const jitter = 1 + this.rng.NextNumber(-c.printSizeJitter, c.printSizeJitter);
		const size = pool.baseSize.mul(new Vector3(params.scale * jitter, heightScale, params.scale * jitter));
		const yaw = CFrame.Angles(0, math.rad(this.rng.NextNumber(-c.printYawJitter, c.printYawJitter)), 0);
		part.Size = size;
		part.CFrame = CFrame.fromMatrix(position.add(normal.mul(size.Y / 2 + SURFACE_LIFT)), right, normal).mul(yaw);
		const ground = this.surfaceColor(hit);
		if (appearance) {
			// A SurfaceAppearance ignores part colour, and its texture darkens whatever tint it gets.
			const tint = ground.Lerp(new Color3(1, 1, 1), c.textureTintLighten);
			pcall(() => (appearance.Color = tint.Lerp(shadow ?? new Color3(0, 0, 0), params.darken * 0.4)));
			part.Transparency = 0;
		} else {
			// The ground's own colour, material and variant: the mesh's shape is the print.
			part.Color = ground;
			if (!pcall(() => (part.Material = hit.Material))[0]) part.Material = Enum.Material.Fabric;
			const surface = hit.Instance;
			part.MaterialVariant = surface.IsA("BasePart") && !surface.IsA("Terrain") ? surface.MaterialVariant : "";
			part.Transparency = 0;
		}
		part.Parent = this.folder;
		this.emitDust(part, root, ground, impact, landing);

		const id = (this.generation.get(part) ?? 0) + 1;
		this.generation.set(part, id);
		const fade = math.min(FootstepsConfig.fadeSeconds, params.lifetime);
		task.delay(params.lifetime - fade, () => {
			if (this.generation.get(part) !== id) return;
			const tween = TweenService.Create(part, new TweenInfo(fade, Enum.EasingStyle.Linear), { Transparency: 1 });
			tween.Completed.Connect(() => {
				if (this.generation.get(part) === id) part.Parent = undefined;
			});
			tween.Play();
		});
	}

	/**
	 * Fires the print's dust in the ground's colour, drifting opposite to the way
	 * the character moves. Landings fire only `landingDustEmitter` (when the print
	 * has one); ordinary steps fire every other emitter.
	 */
	private emitDust(part: BasePart, root: BasePart, ground: Color3, impact: number, landing: boolean): void {
		const velocity = root.AssemblyLinearVelocity;
		let moving = new Vector3(velocity.X, 0, velocity.Z);
		if (moving.Magnitude < 0.5) moving = root.CFrame.LookVector.mul(new Vector3(1, 0, 1));
		if (moving.Magnitude < 1e-3) return;
		const back = moving.Unit.mul(-1);
		const color = new ColorSequence(ground);
		const c = FootstepsConfig;
		// The print's back edge (+Z; the print faces -Z), on its top surface. Set per
		// print because attachments don't move when the part is resized.
		const heel = new Vector3(0, part.Size.Y / 2, part.Size.Z * c.dustHeelOffset);
		const largeName = c.landingDustEmitter;
		const hasLarge = part.FindFirstChild(largeName, true)?.IsA("ParticleEmitter") === true;
		for (const emitter of part.GetDescendants()) {
			if (!emitter.IsA("ParticleEmitter")) continue;
			const isLarge = emitter.Name === largeName;
			if (landing && hasLarge ? !isLarge : isLarge) continue;
			const holder = emitter.Parent;
			if (holder?.IsA("Attachment")) holder.Position = heel;
			const drift = (emitter.GetAttribute("DustDrift") as number | undefined) ?? 1;
			const count = (emitter.GetAttribute("EmitCount") as number | undefined) ?? 1;
			emitter.Color = color;
			emitter.Acceleration = back.mul(drift * (1 + (c.dustDriftAtFullImpact - 1) * impact));
			emitter.Emit(math.max(1, math.round(count * (1 + (c.dustCountAtFullImpact - 1) * impact))));
		}
	}

	private surfaceColor(hit: RaycastResult): Color3 {
		const instance = hit.Instance;
		if (instance.IsA("Terrain")) {
			const [ok, color] = pcall(() => instance.GetMaterialColor(hit.Material));
			if (ok) return color;
		}
		return instance.IsA("BasePart") ? instance.Color : new Color3(0.5, 0.5, 0.5);
	}

	/** Next free part, or the oldest one once the pool is full. */
	private take(pool: Pool): BasePart {
		if (pool.parts.size() < pool.cap) {
			const part = pool.make();
			pool.parts.push(part);
			return part;
		}
		const part = pool.parts[pool.next % pool.parts.size()];
		pool.next = (pool.next + 1) % pool.parts.size();
		this.generation.set(part, (this.generation.get(part) ?? 0) + 1);
		return part;
	}

	private pool(kind: TemplateKind): Pool {
		const existing = this.pools.get(kind);
		if (existing) return existing;
		const isLanding = kind === "landing";
		const template = this.template(kind) ?? this.template(kind === "left" ? "right" : "left");
		const baseSize = template ? template.Size : FootstepsConfig.fallbackPrintSize;
		const dust = this.dustSource();
		const pool: Pool = {
			parts: [],
			next: 0,
			cap: isLanding ? FootstepsConfig.maxLandings : FootstepsConfig.maxPrints,
			baseSize,
			make: () => {
				const part = prepare(template ? template.Clone() : makeOval());
				if (dust && part.FindFirstChildWhichIsA("ParticleEmitter", true) === undefined) {
					dust.Clone().Parent = part;
				}
				for (const emitter of part.GetDescendants()) {
					if (!emitter.IsA("ParticleEmitter")) continue;
					// Remember the authored drift strength; Acceleration is rewritten per step.
					if (emitter.GetAttribute("DustDrift") === undefined) {
						emitter.SetAttribute("DustDrift", math.max(emitter.Acceleration.Magnitude, 0.5));
					}
					emitter.Rate = 0;
					if (FootstepsConfig.softDust) softenDust(emitter);
				}
				return part;
			},
		};
		this.pools.set(kind, pool);
		return pool;
	}

	private template(kind: TemplateKind): BasePart | undefined {
		const name = FootstepsConfig.templates[kind];
		const found =
			ReplicatedStorage.FindFirstChild("Assets")?.FindFirstChild("Footprints")?.FindFirstChild(name) ??
			Workspace.FindFirstChild(name);
		return found?.IsA("BasePart") ? found : undefined;
	}

	/** The attachment (or emitter) holding dust on whichever print mesh has one. */
	private dustSource(): Instance | undefined {
		for (const kind of ["left", "right"] as const) {
			const emitter = this.template(kind)?.FindFirstChildWhichIsA("ParticleEmitter", true);
			if (emitter) return emitter.Parent?.IsA("Attachment") ? emitter.Parent : emitter;
		}
		return undefined;
	}
}

/** Whether this surface gets prints and dust (see `FootstepsConfig.printMaterials`). */
function leavesPrints(material: Enum.Material): boolean {
	return FootstepsConfig.printMaterials.includes(material.Name);
}

/** Stand-in print: a flat ellipse. */
function makeOval(): BasePart {
	const part = new Instance("Part");
	const mesh = new Instance("SpecialMesh");
	mesh.MeshType = Enum.MeshType.Sphere;
	mesh.Parent = part;
	return part;
}

/** Silences Roblox's default looping walk sound on this character (RbxCharacterSounds makes it). */
function muteDefaultRunning(root: BasePart): void {
	const mute = (child: Instance) => {
		if (!child.IsA("Sound") || child.Name !== "Running") return;
		child.Volume = 0;
		child.GetPropertyChangedSignal("Volume").Connect(() => {
			if (child.Volume !== 0) child.Volume = 0;
		});
	};
	for (const child of root.GetChildren()) mute(child);
	root.ChildAdded.Connect(mute);
}

/** Short puff that grows as it fades and takes some of the scene's light. Keeps the emitter's texture. */
function softenDust(emitter: ParticleEmitter): void {
	emitter.Size = new NumberSequence([new NumberSequenceKeypoint(0, 0.35), new NumberSequenceKeypoint(1, 1.4)]);
	emitter.Transparency = new NumberSequence([
		new NumberSequenceKeypoint(0, 0.55),
		new NumberSequenceKeypoint(0.4, 0.7),
		new NumberSequenceKeypoint(1, 1),
	]);
	emitter.Lifetime = new NumberRange(0.7, 1.2);
	emitter.Speed = new NumberRange(0.8, 1.6);
	emitter.SpreadAngle = new Vector2(35, 35);
	emitter.Drag = 3;
	emitter.Rotation = new NumberRange(0, 360);
	emitter.RotSpeed = new NumberRange(-30, 30);
	emitter.LightInfluence = 0.35;
	emitter.LightEmission = 0;
}

function prepare(part: BasePart): BasePart {
	part.Name = "Footprint";
	part.Anchored = true;
	part.CanCollide = false;
	part.CanQuery = false;
	part.CanTouch = false;
	part.CastShadow = false;
	part.Massless = true;
	return part;
}
