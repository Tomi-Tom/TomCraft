/**
 * @file renderReset.test.ts
 * @description Non-regression net for the session-lifecycle fix: leaving a world resets the render systems instead of destroying them
 * @author Tomi-Tom
 *
 * The bug this guards against: RenderSystems is built once, in the Game
 * constructor, and one Game serves every session — but shutdown used to run a
 * full teardown. The worst part was `disposeAll` unsubscribing the chunk mesh
 * manager from 'ChunkMeshed': the second world then drew 5 244 triangles
 * instead of 651 034, because no chunk mesh could ever reach the scene again.
 *
 * The load-bearing assertion is therefore "emitting 'ChunkMeshed' after a reset
 * still queues a mesh". Everything below is jsdom-only — no WebGL context is
 * created, no shader is compiled.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
// eslint-disable-next-line no-restricted-imports -- test for render/ modules that take Scene and Light
import * as THREE from 'three';

// postProcessing is the only module in gameRenderer's graph that imports a
// .glsl file, which the test runner cannot parse (see vitest.config.ts). It
// plays no part in the reset, so it is stubbed away rather than pulled in.
vi.mock('../../render/postProcessing', () => ({
  renderWithPostProcessing: () => {},
  updatePostProcessingSize: () => {},
}));

// Four HUD overlays that grab their DOM node at import time. Stubbing them is
// what keeps this suite on the `node` environment: none of them is on the
// reset path, and none is touched by any assertion below.
vi.mock('../../ui/sleepTransition', () => ({}));
vi.mock('../../ui/crosshairUI', () => ({}));
vi.mock('../../ui/damageVignette', () => ({}));
vi.mock('../../ui/hud', () => ({}));

import { EventBus } from '../../core/events/eventBus';
import { EcsWorld } from '../../core/ecs/world';
import { ChunkManager } from '../../world/chunk/chunkManager';
import { createChunkLoader } from '../../world/chunkLoader';
import {
  createChunkMeshManager,
  clearAllChunkMeshes,
  processPendingMeshes,
  type ChunkMeshEvent,
  type ChunkMeshManagerState,
} from '../../render/chunkMeshManager';
import { applySunShadow, resetRenderSystems, type RenderSystems } from '../../render/gameRenderer';
import { setShadowsEnabled, sunCastsShadow, type RendererState } from '../../render/renderer';
import {
  createBlockLights,
  resetBlockLights,
  updateBlockLights,
  markLightsDirty,
} from '../../render/effects/blockLights';
import { geo, mat } from '../../render/systems/mobMeshBuilders/shared';
import { disposeGameSubsystems, type ShutdownContext } from '../../game/gameLifecycle';
import type { MeshData, SplitMeshData } from '../../world/meshing/meshBuilder';

/** One quad's worth of mesh data — enough for processPendingMeshes to build. */
function quad(): MeshData {
  return {
    positions: new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]),
    normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]),
    uvs: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
    colors: new Float32Array(12).fill(1),
    indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
    ao: new Float32Array(4).fill(1),
    light: new Float32Array(4).fill(1),
    animTypes: new Float32Array(4),
    tileIndices: new Float32Array(4),
    vertCount: 4,
    indexCount: 6,
  };
}

function empty(): MeshData {
  return {
    positions: new Float32Array(0),
    normals: new Float32Array(0),
    uvs: new Float32Array(0),
    colors: new Float32Array(0),
    indices: new Uint32Array(0),
    ao: new Float32Array(0),
    light: new Float32Array(0),
    animTypes: new Float32Array(0),
    tileIndices: new Float32Array(0),
    vertCount: 0,
    indexCount: 0,
  };
}

function meshEvent(cx: number, cz: number): ChunkMeshEvent {
  const data: SplitMeshData = { opaque: quad(), water: empty() };
  return { cx, cz, data };
}

function buildOne(cmm: ChunkMeshManagerState, scene: THREE.Scene): void {
  const m = new THREE.ShaderMaterial();
  processPendingMeshes(cmm, scene, m, m);
}

/**
 * A RenderSystems with only the parts resetRenderSystems touches. Everything
 * else stays undefined on purpose: if the reset ever grows a new dependency,
 * this throws instead of silently passing.
 */
function stubRenderSystems(cmm: ChunkMeshManagerState, scene: THREE.Scene): RenderSystems {
  const material = new THREE.MeshBasicMaterial();
  return {
    scenes: { worldScene: scene },
    cmm,
    mrSys: { groups: new Map(), dyingMobs: new Map(), meshParts: new Map(), scene, time: 0 },
    idSys: { scene, material, meshes: new Map(), spinAngles: new Map() },
    fbSys: { scene, material, meshes: new Map() },
    blockLights: createBlockLights(scene),
    hotbar: { reset: () => {} },
  } as unknown as RenderSystems;
}

describe('chunk mesh manager survives a session reset', () => {
  it('keeps queueing meshes after clearAllChunkMeshes', () => {
    const bus = new EventBus();
    const scene = new THREE.Scene();
    const cmm = createChunkMeshManager(bus, scene, new THREE.ShaderMaterial());

    bus.emit<ChunkMeshEvent>('ChunkMeshed', meshEvent(0, 0));
    expect(cmm.pendingMeshes.size).toBe(1);
    buildOne(cmm, scene);
    expect(cmm.meshes.size).toBe(1);

    clearAllChunkMeshes(cmm, scene);
    expect(cmm.meshes.size).toBe(0);
    expect(cmm.pendingMeshes.size).toBe(0);

    // THE assertion: a re-subscribed-once manager must still be listening.
    bus.emit<ChunkMeshEvent>('ChunkMeshed', meshEvent(1, 0));
    expect(cmm.pendingMeshes.size).toBe(1);
  });

  it('keeps queueing meshes after resetRenderSystems', () => {
    const bus = new EventBus();
    const scene = new THREE.Scene();
    const cmm = createChunkMeshManager(bus, scene, new THREE.ShaderMaterial());
    const rs = stubRenderSystems(cmm, scene);

    bus.emit<ChunkMeshEvent>('ChunkMeshed', meshEvent(0, 0));
    buildOne(cmm, scene);
    expect(cmm.meshes.size).toBe(1);

    resetRenderSystems(rs);
    expect(cmm.meshes.size).toBe(0);

    bus.emit<ChunkMeshEvent>('ChunkMeshed', meshEvent(2, 3));
    expect(cmm.pendingMeshes.size).toBe(1);
    buildOne(cmm, scene);
    expect(cmm.meshes.size).toBe(1);
  });

  it('hands the block light pool over clean, through the reset', () => {
    const bus = new EventBus();
    const scene = new THREE.Scene();
    const rs = stubRenderSystems(
      createChunkMeshManager(bus, scene, new THREE.ShaderMaterial()),
      scene,
    );

    // Light the previous world up, and put the player somewhere in it.
    rs.blockLights.lights[0].intensity = 0.8;
    (rs.blockLights.lights[0].userData as { baseIntensity: number }).baseIntensity = 0.8;
    rs.blockLights.lastPcx = 5;

    // Unwiring resetBlockLights from resetRenderSystems is what this catches:
    // the pool is permanent, so the next world would inherit these torches.
    resetRenderSystems(rs);

    expect(rs.blockLights.lights[0].intensity).toBe(0);
    expect(rs.blockLights.lastPcx).toBe(-9999);
  });

  it('keeps queueing meshes after a full disposeGameSubsystems', () => {
    const bus = new EventBus();
    const scene = new THREE.Scene();
    const cmm = createChunkMeshManager(bus, scene, new THREE.ShaderMaterial());
    const ctx: ShutdownContext = {
      ecsWorld: new EcsWorld(),
      eventBus: bus,
      chunkManager: new ChunkManager(bus),
      loader: createChunkLoader(),
      rs: stubRenderSystems(cmm, scene),
      playerEntity: -1,
      worldLock: null,
    };

    bus.emit<ChunkMeshEvent>('ChunkMeshed', meshEvent(0, 0));
    buildOne(cmm, scene);
    disposeGameSubsystems(ctx);

    expect(cmm.meshes.size).toBe(0);
    bus.emit<ChunkMeshEvent>('ChunkMeshed', meshEvent(0, 1));
    expect(cmm.pendingMeshes.size).toBe(1);
  });

  it('hands out fresh mob primitives after a reset disposed the shared caches', () => {
    const bus = new EventBus();
    const scene = new THREE.Scene();
    const cmm = createChunkMeshManager(bus, scene, new THREE.ShaderMaterial());
    const rs = stubRenderSystems(cmm, scene);

    const geoBefore = geo(1, 1, 1);
    const matBefore = mat(0xabcdef);

    resetRenderSystems(rs);

    // disposeSharedMobPrimitives cleared both caches, so the next session must
    // get new resources — handing back the disposed ones renders nothing.
    expect(geo(1, 1, 1)).not.toBe(geoBefore);
    expect(mat(0xabcdef)).not.toBe(matBefore);
    expect(geo(1, 1, 1).getAttribute('position')).toBeDefined();
  });
});

/**
 * The three handles Game wires once in its constructor. They used to be
 * released on shutdown, which killed the world-camera resize, froze the FPS
 * limit and permanently locked the hotbar's disposer. This is a compile-time
 * guard: putting any of them back into ShutdownContext turns the type into a
 * string union and fails `tsc --noEmit`.
 */
type PermanentHandleKeys = Extract<
  keyof ShutdownContext,
  'cleanupResize' | 'unsubscribeSettings' | 'hotbar'
>;

describe('shutdown context', () => {
  it('carries no handle that is wired once for the whole page', () => {
    const noPermanentHandles: PermanentHandleKeys extends never ? true : false = true;
    expect(noPermanentHandles).toBe(true);
  });
});

describe('shadow flags stay coherent', () => {
  function rendererStub(): RendererState {
    return {
      gl: { shadowMap: { enabled: true } },
      scenes: { sunLight: new THREE.DirectionalLight() },
      shadowsEnabled: true,
    } as unknown as RendererState;
  }

  it('never lets the sun cast while the shadow map is off', () => {
    const state = rendererStub();
    setShadowsEnabled(state, false);
    expect(state.gl.shadowMap.enabled).toBe(false);
    expect(state.scenes.sunLight.castShadow).toBe(false);
    // Broad daylight: the per-frame sky pass used to force castShadow back on.
    expect(sunCastsShadow(state, 1)).toBe(false);
  });

  it('follows the daylight again once shadows are re-enabled', () => {
    const state = rendererStub();
    setShadowsEnabled(state, false);
    setShadowsEnabled(state, true);
    expect(state.gl.shadowMap.enabled).toBe(true);
    expect(sunCastsShadow(state, 1)).toBe(true);
    expect(sunCastsShadow(state, 0)).toBe(false);
  });

  /**
   * The two assertions above only exercise the helper. The bug lived at the
   * call site, so this covers the sky pass itself: writing `dl > threshold`
   * straight into castShadow there turns this red.
   */
  it('never contradicts the setting from the per-frame sky pass', () => {
    const rdr = rendererStub();
    const rs = { rdr, scenes: rdr.scenes } as unknown as RenderSystems;

    setShadowsEnabled(rdr, false);
    applySunShadow(rs, 1);
    expect(rs.scenes.sunLight.castShadow).toBe(false);

    setShadowsEnabled(rdr, true);
    applySunShadow(rs, 1);
    expect(rs.scenes.sunLight.castShadow).toBe(true);
    applySunShadow(rs, 0);
    expect(rs.scenes.sunLight.castShadow).toBe(false);
  });
});

/**
 * blockLights lives here rather than in its own file because what is tested is
 * the same thing: the pool is a permanent fixture that must be handed to the
 * next session clean, not inherited from the previous world.
 */
describe('block light pool between sessions', () => {
  const cm = new ChunkManager(new EventBus());
  const player = { x: 8, y: 64, z: 8 };

  beforeEach(() => {
    // The dirty flag is module state shared by every test in the file.
    markLightsDirty();
  });

  it('parks every light and rearms a scan', () => {
    const state = createBlockLights(new THREE.Scene());
    state.lights[0].position.set(10, 20, 30);
    state.lights[0].intensity = 0.8;
    (state.lights[0].userData as { baseIntensity: number }).baseIntensity = 0.8;
    state.elapsed = 42;

    resetBlockLights(state);

    for (const pl of state.lights) {
      expect(pl.intensity).toBe(0);
      expect(pl.position.y).toBe(-1000);
      expect((pl.userData as { baseIntensity?: number }).baseIntensity).toBe(0);
    }
    expect(state.elapsed).toBe(0);
    expect(state.lastPcx).toBe(-9999);

    // A scan really runs again: lastPcx picks up the player's chunk.
    updateBlockLights(state, cm, 1, player);
    expect(state.lastPcx).toBe(0);
    expect(state.lastPcz).toBe(0);
  });

  it('rescans when the player changes chunk, not while they stay put', () => {
    const state = createBlockLights(new THREE.Scene());
    updateBlockLights(state, cm, 1, player);
    expect(state.lastPcx).toBe(0);

    // Same chunk, no block edit: the throttle timer must not even be consumed.
    updateBlockLights(state, cm, 1, { x: 9, y: 64, z: 9 });
    expect(state.timer).toBeGreaterThanOrEqual(1);
    expect(state.lastPcx).toBe(0);

    // One chunk east: a rescan, with no markLightsDirty in sight.
    updateBlockLights(state, cm, 1, { x: 40, y: 64, z: 8 });
    expect(state.lastPcx).toBe(2);
  });
});
