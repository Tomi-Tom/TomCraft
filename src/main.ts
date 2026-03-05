import * as THREE from 'three';
import { World }                      from './engine/world';
import { Chunk, BlockType }           from './engine/chunk';
import { Camera }                     from './render/camera';
import { Controls }                   from './render/controls';
import { Renderer, type RaycastHit }  from './render/renderer';
import { Menu }                       from './ui/menu';
import { Hotbar }                     from './ui/hotbar';
import { openChunkDB, loadChunk, saveChunk } from './engine/storage';
// Vite bundles the worker as a separate module; the ?worker suffix is mandatory.
import ChunkWorkerCtor from './workers/chunkWorker?worker';

// ─── HUD elements ─────────────────────────────────────────────────────────────
const hudPos    = document.getElementById('hud-pos')       as HTMLElement;
const hudChunk  = document.getElementById('hud-chunk')     as HTMLElement;
const hudChunks = document.getElementById('hud-chunks')    as HTMLElement;
const hudFps    = document.getElementById('hud-fps')       as HTMLElement;
const breakFill = document.getElementById('break-bar-fill') as HTMLElement;

function updateHUD(pos: THREE.Vector3, world: World, fps: number): void {
  const [cx, cz] = World.worldToChunk(pos.x, pos.z);
  hudPos   .textContent = `pos  ${pos.x.toFixed(1)}, ${pos.y.toFixed(1)}, ${pos.z.toFixed(1)}`;
  hudChunk .textContent = `chunk ${cx}, ${cz}`;
  hudChunks.textContent = `loaded ${world.chunkCount} / pending ${world.pendingCount}`;
  hudFps   .textContent = `fps ${fps}`;
}

// ─── Break times (seconds) per block type ────────────────────────────────────
const BREAK_TIMES: Partial<Record<BlockType, number>> = {
  [BlockType.GRASS]:   0.75,
  [BlockType.DIRT]:    0.75,
  [BlockType.STONE]:   1.50,
  [BlockType.SAND]:    0.75,
  [BlockType.WOOD]:    1.50,
  [BlockType.LEAVES]:  0.40,
  [BlockType.WATER]:   0,    // instant (fluid)
  [BlockType.BEDROCK]: Infinity,
};

// ─── Player AABB overlap test ─────────────────────────────────────────────────
function overlapsPlayer(pos: THREE.Vector3, bx: number, by: number, bz: number): boolean {
  return (
    bx >= Math.floor(pos.x - 0.3) && bx <= Math.floor(pos.x + 0.3) &&
    by >= Math.floor(pos.y)        && by <= Math.floor(pos.y + 1.8) &&
    bz >= Math.floor(pos.z - 0.3) && bz <= Math.floor(pos.z + 0.3)
  );
}

// ─── Bootstrap ────────────────────────────────────────────────────────────────

async function boot(): Promise<void> {
  const canvas = document.getElementById('canvas') as HTMLCanvasElement;
  const db = await openChunkDB();
  const hotbar = new Hotbar();

  let world:    World    | null = null;
  let controls: Controls | null = null;
  let renderer: Renderer | null = null;
  let camera:   Camera   | null = null;
  let worker:   Worker   | null = null;

  // ── Hold-to-break state ───────────────────────────────────────────────────
  let lmbHeld:      boolean         = false;
  let breakTarget:  RaycastHit | null = null;
  let breakProgress = 0;

  // Resets the break-in-progress state WITHOUT touching lmbHeld.
  // lmbHeld is managed exclusively by mousedown / mouseup.
  function resetBreak(): void {
    breakTarget = null; breakProgress = 0;
    breakFill.style.width = '0%';
  }

  // ── Menu ──────────────────────────────────────────────────────────────────
  const menu = new Menu({
    onPlay(seed, _renderDist, fov) {
      startGame(seed, fov);
      controls!.sensitivity = 0.002 * (menu.getSensitivity() / 100);
      controls!.lock();
    },
    onResume() {
      controls!.sensitivity = 0.002 * (menu.getSensitivity() / 100);
      controls!.lock();
    },
    onQuit() {
      if (worker)   { worker.terminate(); worker = null; }
      if (renderer) { world!.forEachChunk(c => renderer!.removeChunk(c)); }
      world = controls = renderer = camera = null;
      lmbHeld = false; resetBreak();
    },
  });

  // ── Pointer-lock ─────────────────────────────────────────────────────────
  document.addEventListener('pointerlockchange', () => {
    if (!document.pointerLockElement && menu.isPlaying()) {
      menu.showPause();
      lmbHeld = false; resetBreak();
    }
  });

  // ── Block interaction ─────────────────────────────────────────────────────
  canvas.addEventListener('mousedown', (e) => {
    if (!controls?.isLocked) return;

    if (e.button === 0) {
      lmbHeld = true;

    } else if (e.button === 2) {
      const hit = renderer!.raycast(camera!.position, controls.getLookDir());
      if (!hit) return;

      const px = hit.x + hit.nx;
      const py = hit.y + hit.ny;
      const pz = hit.z + hit.nz;

      if (overlapsPlayer(controls.position, px, py, pz)) return;

      const type = hotbar.selectedBlock;
      if (type === BlockType.AIR) return;

      world!.setBlock(px, py, pz, type);
      const chunk = world!.getChunkAt(px, pz);
      if (chunk) saveChunk(db, chunk.cx, chunk.cz, chunk.serialize());
    }
  });

  canvas.addEventListener('mouseup', (e) => {
    if (e.button === 0) { lmbHeld = false; resetBreak(); }
  });

  canvas.addEventListener('contextmenu', e => e.preventDefault());

  // ── Game loop ─────────────────────────────────────────────────────────────
  let frameId  = 0;
  let lastTime = 0;
  let frames   = 0;
  let fpsAcc   = 0;
  let fps      = 0;

  function loop(now: number): void {
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    frames++;
    fpsAcc += dt;
    if (fpsAcc >= 0.5) { fps = Math.round(frames / fpsAcc); frames = 0; fpsAcc = 0; }

    if (controls && world && renderer && camera) {
      if (controls.isLocked) controls.update(dt);

      world.update(controls.position.x, controls.position.z);

      if (controls.isLocked) {
        const hit = renderer.raycast(camera.position, controls.getLookDir());

        // ── Hold-to-break ───────────────────────────────────────────────────
        if (lmbHeld && hit) {
          const same = breakTarget &&
            hit.x === breakTarget.x &&
            hit.y === breakTarget.y &&
            hit.z === breakTarget.z;

          if (!same) { breakTarget = hit; breakProgress = 0; }

          const btime = BREAK_TIMES[world.getBlock(hit.x, hit.y, hit.z)] ?? 1.0;
          if (btime !== Infinity) {
            breakProgress = Math.min(1, breakProgress + dt / btime);
            if (breakProgress >= 1) {
              world.setBlock(hit.x, hit.y, hit.z, BlockType.AIR);
              const chunk = world.getChunkAt(hit.x, hit.z);
              if (chunk) saveChunk(db, chunk.cx, chunk.cz, chunk.serialize());
              resetBreak();
            }
          }
        } else if (!hit) {
          breakTarget = null; breakProgress = 0;
        }

        const progress = (lmbHeld && breakTarget) ? breakProgress : 0;
        renderer.setHighlight(hit, progress);
        breakFill.style.width = `${Math.round(progress * 100)}%`;

        hotbar.tick(dt);

      } else {
        renderer.setHighlight(null);
      }

      renderer.render(camera.camera);
      updateHUD(camera.position, world, fps);
    }

    frameId = requestAnimationFrame(loop);
  }

  function startGame(seed: number, fov = 75): void {
    if (frameId) cancelAnimationFrame(frameId);
    resetBreak();

    world    = new World(seed);
    camera   = new Camera(fov);
    controls = new Controls(camera, world);
    renderer = new Renderer(canvas, world);

    // Start player above terrain; gravity will drop them onto the surface.
    controls.position.set(0, 50, 0);

    // ── Chunk worker ──────────────────────────────────────────────────────
    worker = new ChunkWorkerCtor();

    world.onChunkRequested = async (chunk: Chunk) => {
      try {
        const buf = await loadChunk(db, chunk.cx, chunk.cz);
        if (buf) { world!.registerChunk(Chunk.deserialize(chunk.cx, chunk.cz, buf)); return; }
      } catch { /* ignore IDB errors — generate procedurally */ }
      worker!.postMessage({ cx: chunk.cx, cz: chunk.cz, seed: world!.seed });
    };

    worker.onmessage = (e: MessageEvent<{ cx: number; cz: number; buffer: ArrayBuffer }>) => {
      if (!world) return;
      world.registerChunk(Chunk.fromTransfer(e.data));
    };

    world.onChunkUnloaded = (chunk: Chunk) => renderer!.removeChunk(chunk);

    lastTime = performance.now();
    frameId  = requestAnimationFrame(loop);
  }
}

boot().catch(console.error);
