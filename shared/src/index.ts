export {
  FIXED_DT,
  GAME_HEIGHT,
  GAME_WIDTH,
  MAP_HEIGHT,
  MAP_WIDTH,
  TICK_RATE,
} from './constants.ts';
export { createRng, restoreRng } from './rng.ts';
export type { Rng, RngState } from './rng.ts';
export { EMPTY, SOLID, createTerrain, isSolid, isSurface, terrainHash } from './terrain/terrain.ts';
export type { Rect, Terrain } from './terrain/terrain.ts';
export { carveCircle } from './terrain/carve.ts';
export { DEFAULT_MIN_THICKNESS, generateSurface, generateTerrain } from './terrain/generate.ts';
export type { TerrainGenOptions } from './terrain/generate.ts';
export { SOLID_ALPHA_THRESHOLD, terrainFromRgba } from './terrain/fromRgba.ts';
export type { RgbaImage } from './terrain/fromRgba.ts';
export { REFERENCE_EXPLOSIONS, REFERENCE_SEED, runReferenceScenario } from './terrain/reference.ts';
export type { ReferenceExplosion } from './terrain/reference.ts';
export { DEFAULT_WATER_LEVEL, waterY } from './world.ts';
export type { World } from './world.ts';
export { CHARACTER_HEIGHT, CHARACTER_WIDTH } from './character/constants.ts';
export { DEFAULT_CHARACTER_PARAMS, characterHash, placeCharacter } from './character/character.ts';
export type { CharacterParams, CharacterState, DeathCause, Facing } from './character/character.ts';
export { NO_INTENT, stepCharacter } from './character/step.ts';
export type { CharacterIntent } from './character/step.ts';
export {
  REFERENCE_SCRIPT,
  createReferenceWorld,
  runCharacterReference,
} from './character/reference.ts';
export type { ReferenceStep } from './character/reference.ts';
export { cosDeg, sinDeg } from './math/trig.ts';
export {
  AIM_MAX,
  AIM_MIN,
  AIM_SPEED,
  AIM_UNITS_PER_DEGREE,
  CHARGE_STEPS,
  DEFAULT_AIM,
  KNOCKBACK_MIN_UP,
  PROJECTILE_GRAVITY,
  WIND_MAX,
  WIND_MAX_ACCEL,
} from './combat/constants.ts';
export { BAZOOKA, WEAPONS } from './combat/weapons.ts';
export type { WeaponId, WeaponParams } from './combat/weapons.ts';
export { aimDirection } from './combat/aim.ts';
export { createFighter, stepFighterWeapon } from './combat/fighter.ts';
export type { Fighter, WeaponIntent } from './combat/fighter.ts';
export { spawnProjectile, stepProjectile } from './combat/projectile.ts';
export type { ProjectileOutcome, ProjectileState } from './combat/projectile.ts';
export { explode, explosionEffect } from './combat/explosion.ts';
export type { ExplosionEffect } from './combat/explosion.ts';
export {
  IDLE_INTENT,
  createSimulation,
  simulationHash,
  stepSimulation,
} from './simulation/simulation.ts';
export type { PlayerIntent, SimulationEvent, SimulationState } from './simulation/simulation.ts';
export {
  SHOT_REFERENCE_SCRIPT,
  SHOT_REFERENCE_WIND,
  runShotReference,
} from './simulation/reference.ts';
export type { ShotReferenceStep } from './simulation/reference.ts';
