import * as THREE from 'three';
import { World }                      from './engine/world';
import { Chunk, BlockType }           from './engine/chunk';
import { Camera }                     from './render/camera';
import { Controls }                   from './render/controls';
import { Renderer }                   from './render/renderer';
import { Menu }                       from './ui/menu';
import { Hotbar }                     from './ui/hotbar';
import { Inventory }                  from './ui/inventory';
import { BlockInteraction, canDrop, DROP_TABLE }  from './engine/blockInteraction';
import { openChunkDB, loadChunk, saveChunk, saveWorldMeta, loadWorldMeta, clearWorld } from './engine/storage';
import { buildTextureAtlas }                from './render/textureAtlas';
import { ItemEntityManager }               from './engine/itemEntity';
import { CraftingTableUI }                 from './ui/craftingTable';
import { MobManager }                     from './engine/mobManager';
import { DayNight }                        from './engine/dayNight';
import { sound, blockToMaterial }         from './audio/soundEngine';
// Vite bundles the worker as a separate module; the ?worker suffix is mandatory.
import ChunkWorkerCtor from './workers/chunkWorker?worker';

// ─── HUD elements ─────────────────────────────────────────────────────────────
const hudPos    = document.getElementById('hud-pos')        as HTMLElement;
const hudChunk  = document.getElementById('hud-chunk')      as HTMLElement;
const hudChunks = document.getElementById('hud-chunks')     as HTMLElement;
const hudFps    = document.getElementById('hud-fps')        as HTMLElement;
const hudState  = document.getElementById('hud-state')      as HTMLElement;
const breakFill  = document.getElementById('break-bar-fill') as HTMLElement;
const heartEls   = Array.from(document.querySelectorAll('#health-bar .heart')) as HTMLElement[];

function updateHealthHUD(hp: number): void {
  heartEls.forEach((el, i) => {
    const filled = hp - i * 2;
    el.className = filled >= 2 ? 'heart' : filled >= 1 ? 'heart half' : 'heart empty';
  });
}

function updateHUD(pos: THREE.Vector3, world: World, fps: number): void {
  const [cx, cz] = World.worldToChunk(pos.x, pos.z);
  hudPos   .textContent = `pos  ${pos.x.toFixed(1)}, ${pos.y.toFixed(1)}, ${pos.z.toFixed(1)}`;
  hudChunk .textContent = `chunk ${cx}, ${cz}`;
  hudChunks.textContent = `loaded ${world.chunkCount} / pending ${world.pendingCount}`;
  hudFps   .textContent = `fps ${fps}`;
}

function updateStateHUD(sprinting: boolean, crouching: boolean): void {
  if (sprinting) {
    hudState.textContent = '▶▶ Sprint';
    hudState.className = 'visible sprint';
  } else if (crouching) {
    hudState.textContent = '▼ Accroupi';
    hudState.className = 'visible crouch';
  } else {
    hudState.textContent = '';
    hudState.className = '';
  }
}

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
  const canvas           = document.getElementById('canvas') as HTMLCanvasElement;
  const [db, atlas]      = await Promise.all([openChunkDB(), buildTextureAtlas()]);
  const inventory        = new Inventory(() => controls?.lock());
  const hotbar           = new Hotbar(inventory);
  const craftingTable    = new CraftingTableUI(inventory, () => controls?.lock());
  const blockInteraction = new BlockInteraction(breakFill);

  let world:    World              | null = null;
  let controls: Controls           | null = null;
  let renderer: Renderer           | null = null;
  let camera:   Camera             | null = null;
  let worker:   Worker             | null = null;
  let items:    ItemEntityManager  | null = null;
  let mobs:     MobManager         | null = null;
  let dayNight: DayNight           | null = null;

  let playerHp = 20;
  const maxHp  = 20;

  // ── Menu ──────────────────────────────────────────────────────────────────
  const menu = new Menu({
    async onPlay(seed, name, _renderDist, fov) {
      // Clear any previous world so stale chunks don't bleed into the new seed
      await clearWorld(db);
      await saveWorldMeta(db, seed, name);
      menu.setWorldInfo({ seed, name, created: Date.now() });
      startGame(seed, fov);
      // controls.lock() is called by onLoadingComplete once chunks are ready
    },
    onContinue(seed, _renderDist, fov) {
      startGame(seed, fov);
      // controls.lock() is called by onLoadingComplete once chunks are ready
    },
    async onDeleteWorld() {
      await clearWorld(db);
    },
    onResume() {
      controls!.sensitivity = 0.002 * (menu.getSensitivity() / 100);
      controls!.lock();
    },
    onQuit() {
      if (worker)   { worker.terminate(); worker = null; }
      if (items)    { items.clear(); items = null; }
      if (renderer) { world!.forEachChunk(c => renderer!.removeChunk(c)); }
      mobs?.clear(); mobs = null;
      dayNight = null;
      world = controls = renderer = camera = null;
      blockInteraction.stopBreak();
    },
  });

  menu.onLoadingComplete = () => {
    controls!.sensitivity = 0.002 * (menu.getSensitivity() / 100);
    controls!.lock();
  };

  // Check for a saved world and inform the menu
  loadWorldMeta(db).then(meta => menu.setWorldInfo(meta)).catch(() => {});

  // ── Pointer-lock ─────────────────────────────────────────────────────────
  document.addEventListener('pointerlockchange', () => {
    if (!document.pointerLockElement && menu.isPlaying() && !inventory.isOpen && !craftingTable.isOpen) {
      menu.showPause();
      blockInteraction.stopBreak();
    }
  });

  // ── Inventory (E key) ─────────────────────────────────────────────────────
  document.addEventListener('keydown', (e) => {
    if (e.code === 'KeyE' && menu.isPlaying()) {
      if (craftingTable.isOpen) {
        craftingTable.close();
        sound.playInventoryClose();
      } else if (inventory.isOpen) {
        inventory.close();
        sound.playInventoryClose();
      } else if (controls?.isLocked) {
        document.exitPointerLock();
        inventory.open();
        sound.playInventoryOpen();
      }
    }

    if (e.code === 'Escape' && craftingTable.isOpen) {
      craftingTable.closeQuiet();
      menu.showPause();
    }

    if (e.code === 'Escape' && inventory.isOpen) {
      inventory.closeQuiet();
      menu.showPause();
    }

    // Drop item from active hotbar slot (Q on QWERTY = A on AZERTY, same physical key = KeyQ)
    if (e.code === 'KeyQ' && controls?.isLocked && menu.isPlaying()) {
      const type = inventory.dropFromActiveSlot();
      if (type !== null && items) {
        const pos = controls.position;
        const dir = controls.getLookDir();
        items.spawn(pos.x + dir.x * 0.4, pos.y + 1.4, pos.z + dir.z * 0.4, type);
      }
    }
  });

  // ── Block interaction ─────────────────────────────────────────────────────
  // NOTE: listeners on `document`, not `canvas` — pointer lock is requested on
  // document.body so mouse events are dispatched there and bubble to document,
  // not down to canvas (a child element).
  document.addEventListener('mousedown', (e) => {
    if (!controls?.isLocked || !world || !camera || !renderer) return;

    if (e.button === 0) {
      // Left click — start breaking
      blockInteraction.startBreak();

    } else if (e.button === 1) {
      // Middle click — pick block under cursor (like Minecraft)
      e.preventDefault();
      const hit = renderer.raycast(camera.position, controls.getLookDir());
      if (hit) hotbar.selectByType(world.getBlock(hit.x, hit.y, hit.z));

    } else if (e.button === 2) {
      // Right click — interact with block or place
      const hit = renderer.raycast(camera.position, controls.getLookDir());
      if (!hit) return;

      // Crafting table interaction
      if (world.getBlock(hit.x, hit.y, hit.z) === BlockType.CRAFTING_TABLE) {
        document.exitPointerLock();
        craftingTable.open();
        return;
      }

      const placed = blockInteraction.placeBlock(
        hit,
        hotbar.selectedBlock,
        world,
        (px, py, pz) => overlapsPlayer(controls!.position, px, py, pz),
      );
      if (placed) {
        sound.playBlockPlace(blockToMaterial(hotbar.selectedBlock as BlockType));
        const chunk = world.getChunkAt(placed.x, placed.z);
        if (chunk) saveChunk(db, chunk.cx, chunk.cz, chunk.serialize());
      }
    }
  });

  document.addEventListener('mouseup',     (e) => { if (e.button === 0) blockInteraction.stopBreak(); });
  document.addEventListener('contextmenu', (e) => e.preventDefault());

  // ── Game loop ─────────────────────────────────────────────────────────────
  let frameId       = 0;
  let lastTime      = 0;
  let frames        = 0;
  let fpsAcc        = 0;
  let fps           = 0;
  let loadingStartMs = 0;

  function loop(now: number): void {
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    frames++;
    fpsAcc += dt;
    if (fpsAcc >= 0.5) { fps = Math.round(frames / fpsAcc); frames = 0; fpsAcc = 0; }

    if (controls && world && renderer && camera) {
      if (controls.isLocked) controls.update(dt);

      world.update(controls.position.x, controls.position.z);

      // ── Loading screen progress ──────────────────────────────────────────
      if (menu.isLoading()) {
        const loaded  = world.chunkCount;
        const pending = world.pendingCount;
        const total   = Math.max(loaded + pending, 9);
        menu.setLoadingProgress(loaded, total);
        const elapsed = now - loadingStartMs;
        if (loaded >= 9 && elapsed >= 1500 && pending === 0) {
          menu.startPlaying();
        }
      }

      if (controls.isLocked) {
        const hit = renderer.raycast(camera.position, controls.getLookDir());

        // ── Hold-to-break ───────────────────────────────────────────────────
        blockInteraction.update(dt, hit, world, hotbar.selectedBlock, (x, y, z) => {
          const brokenType = world!.getBlock(x, y, z);
          sound.playBlockBreak(blockToMaterial(brokenType as BlockType));
          world!.setBlock(x, y, z, BlockType.AIR);
          const chunk = world!.getChunkAt(x, z);
          if (chunk) saveChunk(db, chunk.cx, chunk.cz, chunk.serialize());
          if (items && brokenType !== BlockType.AIR && canDrop(brokenType, hotbar.selectedBlock)) {
            const dropType = DROP_TABLE[brokenType as BlockType] ?? brokenType;
            items.spawn(x, y, z, dropType as BlockType);
          }
        });

        const progress = blockInteraction.isBreaking ? blockInteraction.progress : 0;
        renderer.setHighlight(hit, progress);

        items?.update(dt, controls.position, world, (type) => { const added = inventory.addBlock(type); if (added) sound.playPickup(); return added; });
        mobs?.update(dt, world, controls.position, dayNight?.isNight ?? false);

        hotbar.tick(dt);

      } else {
        renderer.setHighlight(null);
      }

      dayNight?.update(dt);
      renderer.updateSky(
        dayNight?.daylight ?? 1,
        dayNight?.time     ?? 0,
        camera.position,
        dt,
      );

      renderer.render(camera.camera);
      updateHUD(camera.position, world, fps);
      updateStateHUD(controls.isSprinting, controls.isCrouching);
    }

    frameId = requestAnimationFrame(loop);
  }

  function startGame(seed: number, fov = 75): void {
    if (frameId) cancelAnimationFrame(frameId);
    blockInteraction.reset();
    inventory.reset();

    world    = new World(seed);
    camera   = new Camera(fov);
    controls = new Controls(camera, world);
    controls.baseFov = fov;
    controls.sound   = sound;
    renderer = new Renderer(canvas, world, atlas);
    items    = new ItemEntityManager(renderer.threeScene);
    mobs     = new MobManager(renderer.threeScene);
    mobs.sound = sound;
    mobs.onPlayerDamage = (amount) => {
      playerHp = Math.max(0, playerHp - amount);
      updateHealthHUD(playerHp);
      sound.playPlayerHurt();
    };

    dayNight = new DayNight(600);
    playerHp = maxHp;
    updateHealthHUD(playerHp);
    sound.preload();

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

    lastTime      = performance.now();
    loadingStartMs = lastTime;
    frameId        = requestAnimationFrame(loop);
  }
}

boot().catch(console.error);
