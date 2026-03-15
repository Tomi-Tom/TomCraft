# Menu Redesign Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign main menu, world creation, and options with a "Dark Brass Steampunk" visual identity featuring a rotating 3D golden block, particle effects, and rich button interactions.

**Architecture:** Extract menu CSS from inline styles into a dedicated CSS file with new design tokens. Replace the terrain panorama with a golden block renderer. Migrate each screen's HTML and CSS one at a time, keeping JS bindings compatible by preserving element IDs.

**Tech Stack:** CSS custom properties, Three.js (existing), TypeScript, HTML

**Spec:** `docs/superpowers/specs/2026-03-15-menu-redesign-design.md`

---

## Task 1: Create Menu CSS File with Design Tokens

**Files:**

- Create: `src/ui/styles/menu.css`
- Modify: `index.html` — add CSS link

- [ ] **Step 1: Create the CSS file with design tokens and base styles**

Create `src/ui/styles/menu.css` with the full steampunk design system: custom properties (palette, typography), panel styles, button system (base, primary, secondary, danger), form controls (inputs, sliders, toggles, button groups), and all animations (pulse, gear-spin, particle-rise).

Key design tokens:

```css
:root {
  --sp-bg-deep: #0d0b0f;
  --sp-bg-mid: #1a1520;
  --sp-bg-warm: #2a1f28;
  --sp-brass: #b88e4a;
  --sp-brass-light: #e8d5a3;
  --sp-brass-bright: #dc9a40;
  --sp-text-muted: rgba(255, 255, 255, 0.35);
  --sp-text-dim: rgba(255, 255, 255, 0.15);
  --sp-panel-bg: rgba(255, 255, 255, 0.03);
  --sp-panel-border: rgba(184, 142, 74, 0.2);
}
```

Include all `.sp-*` prefixed classes: `.sp-panel`, `.sp-btn`, `.sp-btn-primary`, `.sp-btn-secondary`, `.sp-btn-danger`, `.sp-input`, `.sp-label`, `.sp-slider`, `.sp-toggle`, `.sp-btn-group`, `.sp-sidebar`, `.sp-sidebar-item`.

Include all keyframe animations: `sp-pulse`, `sp-gear-spin`, `sp-particle-rise`, `sp-panel-in`.

Include button hover particle effect using `::before`/`::after` pseudo-elements.

Include the gear icon that appears on button hover (via `::after` content: "⚙").

- [ ] **Step 2: Link CSS in index.html**

In `index.html`, add before the closing `</head>`:

```html
<link rel="stylesheet" href="/src/ui/styles/menu.css" />
```

- [ ] **Step 3: Verify existing game still works**

Run: `npm run dev`
Expected: Game loads unchanged. New CSS has no effect yet (no elements use `sp-` classes).

---

## Task 2: 3D Golden Block Renderer

**Files:**

- Create: `src/render/menuBlock.ts`
- Modify: `src/main.ts` — wire up the new renderer

- [ ] **Step 1: Create menuBlock.ts**

Create `src/render/menuBlock.ts` that renders a rotating golden dirt block with orbiting particles. Use the existing Three.js setup pattern from `menuPanorama.ts`.

The module should export:

- `MenuBlockState` interface
- `createMenuBlock(canvas: HTMLCanvasElement): MenuBlockState`
- `startMenuBlock(state: MenuBlockState): void`
- `stopMenuBlock(state: MenuBlockState): void`
- `disposeMenuBlock(state: MenuBlockState): void`
- `updateBlockSeed(state: MenuBlockState, seed: string): void`

Block implementation:

- BoxGeometry(2, 2, 2) with MeshStandardMaterial, gold tint (#c9a84c), metalness 0.3, roughness 0.6, subtle emissive
- DirectionalLight (warm, intensity 1.2) from upper-right + AmbientLight (0.3) + orbiting PointLight (brass, 0.5)
- Slow rotation: Y 0.3 rad/s, X 0.1 rad/s
- Mouse parallax on camera (reuse pattern from menuPanorama.ts)
- 25 orbiting particles using Three.js Points with additive blending, randomized elliptical orbits
- Dark background (#0d0b0f)
- Camera positioned to show block at ~40% viewport height

Seed-reactive shape (for world creation screen):

- Hash seed string to uint32
- `hash & 0x3` selects geometry: 0=cube, 1=tall pillar (1×2×1), 2=flat slab (2×0.5×2), 3=L-shape (two boxes)
- Color tint interpolated between gold and copper based on hash bits
- On seed change: lerp scale and color over 500ms, burst 10 extra particles

- [ ] **Step 2: Wire menuBlock into main.ts**

Read `src/main.ts` to find where `menuPanorama` is initialized. Replace/supplement with `menuBlock`. The block renderer should start when on menu screens and stop during gameplay, same as the panorama.

Look for calls to `createMenuPanorama`, `startMenuPanorama`, `stopMenuPanorama` and add equivalent `menuBlock` calls. Keep the panorama for now if it's used during loading — or replace entirely if the block is the new background.

- [ ] **Step 3: Verify the golden block renders**

Run: `npm run dev`
Expected: Main menu shows a rotating golden block instead of (or alongside) the terrain panorama.

---

## Task 3: Redesign Main Menu

**Files:**

- Modify: `index.html` — replace `#screen-main` content and add steampunk background elements
- Modify: `src/ui/styles/menu.css` — add main menu specific styles

- [ ] **Step 1: Replace main menu HTML**

In `index.html`, replace the content of `<div id="screen-main" class="overlay">` with the new steampunk layout:

```html
<div id="screen-main" class="overlay sp-screen">
  <!-- Decorative elements -->
  <div class="sp-decor-gear sp-decor-gear--tl"></div>
  <div class="sp-decor-gear sp-decor-gear--br"></div>
  <div class="sp-decor-pipe sp-decor-pipe--left"></div>
  <div class="sp-decor-pipe sp-decor-pipe--right"></div>
  <div class="sp-scanlines"></div>

  <div class="sp-main-layout">
    <h1 class="sp-title">MINEONLINE</h1>
    <div class="sp-subtitle">━━━ EDITION ━━━</div>

    <div class="sp-main-buttons">
      <button id="btn-play" class="sp-btn sp-btn-primary sp-btn-wide">▸ JOUER</button>
      <div class="sp-btn-row">
        <button id="btn-main-settings" class="sp-btn sp-btn-secondary">⚙ OPTIONS</button>
        <button id="btn-quit-game" class="sp-btn sp-btn-secondary">QUITTER</button>
      </div>
    </div>

    <div class="sp-version">v0.1.0</div>
  </div>
</div>
```

Keep the same button IDs (`btn-play`, `btn-main-settings`, `btn-quit-game`) so `menu.ts` bindings work without changes.

- [ ] **Step 2: Add main menu CSS**

In `menu.css`, add styles for `.sp-screen`, `.sp-main-layout`, `.sp-title`, `.sp-subtitle`, `.sp-main-buttons`, `.sp-btn-wide`, `.sp-btn-row`, `.sp-version`, and all decorative elements (gears, pipes, scanlines).

- [ ] **Step 3: Hide/remove old panorama CSS when on sp-screen**

Add CSS to hide `#panorama` when `.sp-screen` is visible, or ensure the 3D block canvas shows through the transparent overlay.

- [ ] **Step 4: Remove splash text element** (replaced by subtitle)

The old `#splash` element and its animation can be removed from the main menu HTML. Update `menu.ts` `randomSplash()` to be a no-op or remove it if it only targets the main menu.

- [ ] **Step 5: Verify main menu looks correct**

Run: `npm run dev`
Expected: Main menu shows steampunk design with golden block background, brass title, and styled buttons with hover effects.

---

## Task 4: Redesign World Creation Menu

**Files:**

- Modify: `index.html` — replace `#screen-create-world` content
- Modify: `src/ui/styles/menu.css` — add create-world styles
- Modify: `src/ui/menu.ts` — add seed input change listener for 3D preview

- [ ] **Step 1: Replace world creation HTML with split layout**

```html
<div id="screen-create-world" class="overlay sp-screen">
  <div class="sp-scanlines"></div>
  <div class="sp-create-layout">
    <!-- Left: 3D preview -->
    <div class="sp-create-preview">
      <canvas id="create-block-canvas"></canvas>
      <div class="sp-preview-label">APERÇU DU MONDE</div>
      <div class="sp-preview-seed" id="preview-seed-display">Seed: aléatoire</div>
    </div>

    <!-- Right: Form -->
    <div class="sp-create-form">
      <div class="sp-heading">NOUVEAU MONDE</div>

      <div class="sp-field">
        <label class="sp-label">NOM DU MONDE</label>
        <input type="text" id="setting-world-name" class="sp-input" value="Mon monde" />
      </div>

      <div class="sp-field">
        <label class="sp-label">SEED</label>
        <input type="text" id="setting-seed" class="sp-input" placeholder="Aléatoire..." />
      </div>

      <div class="sp-field">
        <label class="sp-label">MODE DE JEU</label>
        <div class="sp-mode-row" id="create-mode-row">
          <button class="sp-mode-btn active" data-mode="survival">⚔ Survie</button>
          <button class="sp-mode-btn" data-mode="creative">✦ Créatif</button>
        </div>
      </div>

      <button id="btn-create-world" class="sp-btn sp-btn-primary sp-btn-wide">
        ⚡ CRÉER LE MONDE
      </button>
      <button id="btn-back-main" class="sp-btn sp-btn-secondary sp-btn-wide">← RETOUR</button>
    </div>
  </div>
</div>
```

Same IDs preserved: `setting-world-name`, `setting-seed`, `btn-create-world`, `btn-back-main`.

- [ ] **Step 2: Add split layout CSS**

`.sp-create-layout` uses flexbox with two equal halves. Left side has centered canvas preview, right side has the form. Responsive: stack vertically on narrow screens.

- [ ] **Step 3: Wire seed input to 3D block preview**

In `menu.ts`, add a debounced input listener on `#setting-seed` that calls `updateBlockSeed(state, value)` to morph the 3D block shape in real-time.

Also display the seed value under the preview: `#preview-seed-display`.

- [ ] **Step 4: Add game mode toggle behavior**

Wire `.sp-mode-btn` click handlers to toggle `.active` class and store the selected mode. The existing `menu.ts` already reads seed/name from the inputs — mode selection was already handled similarly.

- [ ] **Step 5: Verify world creation screen**

Run: `npm run dev`
Expected: Split layout with 3D block preview on left, form on right. Changing seed morphs the block in real-time.

---

## Task 5: Redesign World Select Menu

**Files:**

- Modify: `index.html` — replace `#screen-world-select` content

- [ ] **Step 1: Replace world select HTML with steampunk style**

```html
<div id="screen-world-select" class="overlay sp-screen">
  <div class="sp-scanlines"></div>
  <div class="sp-panel sp-panel--narrow">
    <div class="sp-heading">SÉLECTION DU MONDE</div>

    <div class="sp-world-card">
      <div class="sp-world-icon">🌍</div>
      <div class="sp-world-info">
        <div class="sp-world-name" id="world-select-name">Mon monde</div>
        <div class="sp-world-meta" id="world-select-meta">Seed : 12345</div>
      </div>
    </div>

    <button id="btn-continue-world" class="sp-btn sp-btn-primary sp-btn-wide">▸ CONTINUER</button>
    <button id="btn-new-world" class="sp-btn sp-btn-secondary sp-btn-wide">+ NOUVEAU MONDE</button>
    <button id="btn-delete-world" class="sp-btn sp-btn-danger sp-btn-wide">EFFACER CE MONDE</button>
    <button id="btn-back-from-select" class="sp-btn sp-btn-secondary sp-btn-wide">← RETOUR</button>
  </div>
</div>
```

- [ ] **Step 2: Add world card CSS** with brass border, dark background, icon glow

- [ ] **Step 3: Verify world select screen**

---

## Task 6: Redesign Options Menu with Sidebar

**Files:**

- Modify: `index.html` — replace `#screen-settings` content
- Modify: `src/ui/styles/menu.css` — add sidebar and settings styles
- Modify: `src/ui/settingsUI.ts` — update category navigation for sidebar

- [ ] **Step 1: Replace settings HTML with sidebar layout**

```html
<div id="screen-settings" class="overlay sp-screen">
  <div class="sp-scanlines"></div>
  <div class="sp-settings-layout">
    <!-- Sidebar -->
    <nav class="sp-sidebar">
      <div class="sp-sidebar-title">OPTIONS</div>
      <button class="sp-sidebar-item active" data-cat="video"><span>⚙</span> Vidéo</button>
      <button class="sp-sidebar-item" data-cat="graphics"><span>🎨</span> Graphismes</button>
      <button class="sp-sidebar-item" data-cat="audio"><span>🔊</span> Audio</button>
      <button class="sp-sidebar-item" data-cat="controls"><span>🎮</span> Contrôles</button>
      <button class="sp-sidebar-item" data-cat="gameplay"><span>⚡</span> Gameplay</button>
      <button class="sp-sidebar-item" data-cat="accessibility">
        <span>♿</span> Accessibilité
      </button>
      <div class="sp-sidebar-spacer"></div>
      <button id="btn-settings-back" class="sp-sidebar-done">✓ TERMINÉ</button>
    </nav>

    <!-- Content area -->
    <div class="sp-settings-content">
      <!-- Each category page -->
      <div id="settings-video" class="sp-settings-page active">
        <div class="sp-settings-cat-title">⚙ VIDÉO</div>
        <!-- Settings content here — reuse existing data-key attributes -->
      </div>
      <!-- ... other pages: settings-graphics, settings-audio, etc. -->
    </div>
  </div>
</div>
```

Preserve all `data-key` attributes on inputs, toggles, and toggle rows so `settingsUI.ts` bindings work.

- [ ] **Step 2: Populate each settings page**

Move existing settings widgets into the new page structure. Each setting uses new CSS classes but keeps `data-key` attributes:

- Sliders: `.sp-slider-field` with `.sp-slider` input
- Toggles: `.sp-toggle-field` with `.sp-toggle` switch
- Button groups: `.sp-btn-group` with `.sp-btn-group-item` buttons
- Keybinds: `.sp-keybind-row` with `.sp-keybind-btn`

- [ ] **Step 3: Update settingsUI.ts for sidebar navigation**

Replace the old hub/category page navigation with sidebar-based navigation:

- Click sidebar item → hide all `.sp-settings-page`, show the matching one, update `.active` on sidebar items
- The old `.settings-cat-btn` and `.settings-back-btn` selectors become `.sp-sidebar-item`
- Remove the hub screen concept (sidebar replaces it)
- Add content transition: fade out (100ms) → swap → fade in (100ms)

- [ ] **Step 4: Style all form controls**

In `menu.css`, style:

- `.sp-slider`: custom track (4px, dark) and thumb (14px circle, brass gradient)
- `.sp-toggle`: 40×20px rounded, off=gray, on=brass gradient, white knob
- `.sp-btn-group-item`: secondary buttons, `.active` = brass
- `.sp-keybind-btn`: brass border box, `.listening` = pulse animation

- [ ] **Step 5: Verify settings navigation and all controls work**

Run: `npm run dev`
Expected: Sidebar navigation works, all settings change and persist, keybinds work.

---

## Task 7: Redesign Pause Menu & Loading Screen

**Files:**

- Modify: `index.html` — replace `#screen-paused` and `#screen-loading` content

- [ ] **Step 1: Replace pause menu HTML**

```html
<div id="screen-paused" class="overlay sp-screen sp-screen--pause">
  <div class="sp-panel sp-panel--narrow">
    <div class="sp-heading">PAUSE</div>
    <div class="sp-world-label" id="pause-world-name"></div>
    <button id="btn-resume" class="sp-btn sp-btn-primary sp-btn-wide">▸ REPRENDRE</button>
    <button id="btn-pause-settings" class="sp-btn sp-btn-secondary sp-btn-wide">⚙ OPTIONS</button>
    <button id="btn-quit" class="sp-btn sp-btn-danger sp-btn-wide">QUITTER LE MONDE</button>
  </div>
</div>
```

- [ ] **Step 2: Replace loading screen HTML**

```html
<div id="screen-loading" class="overlay sp-screen sp-screen--loading">
  <div class="sp-loading-logo">MINEONLINE</div>
  <div class="sp-loading-world" id="loading-world-name"></div>
  <div class="sp-loading-bar">
    <div class="sp-loading-fill" id="loading-bar-fill"></div>
  </div>
  <div class="sp-loading-tip" id="loading-tip"></div>
</div>
```

- [ ] **Step 3: Add loading/pause CSS**

Loading: dark warm background (#1a1510), brass loading bar with glow, tip text fades.
Pause: dark overlay (rgba(0,0,0,0.7)), glass panel centered.

- [ ] **Step 4: Verify pause and loading screens**

---

## Task 8: Redesign Quit Screen

**Files:**

- Modify: `index.html` — replace `#screen-quit` content

- [ ] **Step 1: Replace quit screen HTML with steampunk style**

Brass farewell text, steampunk panel, site link button with brass styling.

- [ ] **Step 2: Verify quit screen**

---

## Task 9: Cleanup Old Styles

**Files:**

- Modify: `index.html` — remove old CSS for migrated screens

- [ ] **Step 1: Remove old inline CSS for menus**

Remove all `.mc-*` classes and their CSS rules that are no longer used (buttons, panels, title, fields, settings). Keep HUD styles (crosshair, health, hotbar), inventory styles, and crafting table styles — those aren't being redesigned.

Keep:

- Canvas styles (#canvas)
- HUD styles (#screen-hud, #crosshair, health/food bars, hotbar, block-name)
- Inventory styles (.inv-\*)
- Crafting table styles (.ct-\*)
- Utility (.hidden)
- Reduced motion media query

Remove:

- Old panorama CSS (#panorama, .pano-\*, parallax, firefly)
- Old menu styles (.mc-panel, .mc-btn, .mc-title, .mc-heading, .mc-field, .mc-world-card, etc.)
- Old settings styles (.mc-panel--settings, .mc-btn-toggle, .mc-toggle-row, .mc-keybind-\*, settings-tooltip)
- Old loading styles (.loading-\*)

- [ ] **Step 2: Remove old panorama HTML and script**

Remove `<div id="panorama">` and the parallax/firefly `<script>` block from index.html.

- [ ] **Step 3: Remove or refactor menuPanorama.ts**

If no longer used, remove `src/render/menuPanorama.ts` and its imports from `src/main.ts`.

- [ ] **Step 4: Final verification**

Run: `npm run dev`
Verify:

- All menu screens render correctly with steampunk style
- 3D golden block rotates with particles
- Button hover/press effects work (glow, scale, gear, particles)
- World creation seed preview works
- Settings sidebar navigation works, all controls functional
- Loading screen and pause menu work
- In-game HUD unchanged
- Inventory and crafting table unchanged
- No console errors
- Build passes: `npx vite build`
