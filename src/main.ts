import * as THREE from 'three';
import { World }                      from './engine/world';
import { Chunk, BlockType }           from './engine/chunk';
import { Camera }                     from './render/camera';
import { Controls }                   from './render/controls';
import { Renderer }                   from './render/renderer';
import { Menu }                       from './ui/menu';
import { openChunkDB, loadChunk, saveChunk } from './engine/storage';
// Vite bundles the worker as a separate module; the ?worker suffix is mandatory.
import ChunkWorkerCtor from './workers/chunkWorker?worker';

// ─── HUD helpers ──────────────────────────────────────────────────────────────
const hudPos    = document.getElementById('hud-pos')    as HTMLElement;
const hudChunk  = document.getElementById('hud-chunk')  as HTMLElement;
const hudChunks = document.getElementById('hud-chunks') as HTMLElement;
const hudFps    = document.getElementById('hud-fps')    as HTMLElement;

function updateHUD(pos: THREE.Vector3, world: World, fps: number): void {
  const [cx, cz] = World.worldToChunk(pos.x, pos.z);
  hudPos   .textContent = `pos  ${pos.x.toFixed(1)}, ${pos.y.toFixed(1)}, ${pos.z.toFixed(1)}`;
  hudChunk .textContent = `chunk ${cx}, ${cz}`;
  hudChunks.textContent = `loaded ${world.chunkCount} / pending ${world.pendingCount}`;
  hudFps   .textContent = `fps ${fps}`;
}

// ─── Bootstrap ───────────────────────────────────────────────────────────────

async function boot(): Promise<void> {
  const canvas = document.getElementById('canvas') as HTMLCanvasElement;
  const db     = await openChunkDB();

  let world: World | null    = null;
  let controls: Controls | null = null;
  let renderer: Renderer | null = null;
  let camera: Camera | null   = null;
  let worker: Worker | null   = null;

  // ── Menu ─────────────────────────────────────────────────────────────────
  const menu = new Menu({
    onPlay(seed) {
      startGame(seed);
      controls!.lock();
    },
    onResume() {
      controls!.lock();
    },
    onQuit() {
      // Tear down existing game so a new one can start cleanly.
      if (worker)   { worker.terminate(); worker = null; }
      if (renderer) {
        world!.forEachChunk(c => renderer!.removeChunk(c));
      }
      world = controls = renderer = camera = null;
    },
  });

  // ── Pointer-lock integration ──────────────────────────────────────────────
  document.addEventListener('pointerlockchange', () => {
    if (!document.pointerLockElement && menu.isPlaying()) {
      menu.showPause();
    }
  });

  // ── Block interaction (left/right click) ──────────────────────────────────
  canvas.addEventListener('mousedown', (e) => {
    if (!controls?.isLocked) return;

    const hit = renderer!.raycast(camera!.position, controls.getLookDir());
    if (!hit) return;

    if (e.button === 0) {
      // Destroy block
      world!.setBlock(hit.x, hit.y, hit.z, BlockType.AIR);
      const chunk = world!.getChunkAt(hit.x, hit.z);
      if (chunk) saveChunk(db, chunk.cx, chunk.cz, chunk.serialize());

    } else if (e.button === 2) {
      // Place block on the adjacent face
      const px = hit.x + hit.nx;
      const py = hit.y + hit.ny;
      const pz = hit.z + hit.nz;
      // Don't place inside the player.
      const feet = controls.position;
      const overlap =
        px === Math.floor(feet.x) && py >= Math.floor(feet.y) &&
        py <= Math.floor(feet.y + 1.8) && pz === Math.floor(feet.z);
      if (overlap) return;

      world!.setBlock(px, py, pz, BlockType.STONE);
      const chunk = world!.getChunkAt(px, pz);
      if (chunk) saveChunk(db, chunk.cx, chunk.cz, chunk.serialize());
    }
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

      const p = controls.position;
      world.update(p.x, p.z);

      if (controls.isLocked) {
        const hit = renderer.raycast(camera.position, controls.getLookDir());
        renderer.setHighlight(hit);
      }

      renderer.render(camera.camera);
      updateHUD(camera.position, world, fps);
    }

    frameId = requestAnimationFrame(loop);
  }

  function startGame(seed: number): void {
    if (frameId) cancelAnimationFrame(frameId);

    world    = new World(seed);
    camera   = new Camera();
    controls = new Controls(camera, world);
    renderer = new Renderer(canvas, world);

    // Start player above terrain; gravity will drop them onto the surface.
    controls.position.set(0, 50, 0);

    // ── Chunk worker ────────────────────────────────────────────────────────
    worker = new ChunkWorkerCtor();

    world.onChunkRequested = async (chunk: Chunk) => {
      // Check persisted modifications first.
      try {
        const buf = await loadChunk(db, chunk.cx, chunk.cz);
        if (buf) {
          world!.registerChunk(Chunk.deserialize(chunk.cx, chunk.cz, buf));
          return;
        }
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
