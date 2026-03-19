# HUD "Gold & Void" Premium Redesign

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Complete visual overhaul of the in-game HUD with a "Gold & Void" premium aesthetic — deep void backgrounds, gold/amber accents, SVG-based icons, smaller debug info, and per-element toggle options. Also slow down hunger drain.

**Architecture:** All changes are CSS + HTML + minor TS. The HUD HTML lives inline in `index.html`. Styles for the HUD are also inline in `index.html` `<style>`. TS logic lives in `src/ui/hud.ts`, `src/ui/hotbar.ts`, `src/ui/compass.ts`. Settings in `src/ui/settingsManager.ts` + `src/ui/settingsUI.ts`. Hunger constants in `src/gameplay/data/gameplayConstants.ts`.

**Tech Stack:** HTML/CSS (inline in index.html), TypeScript, SVG icons inline

---

## Task 1: Slow down hunger drain

**Files:**

- Modify: `src/gameplay/data/gameplayConstants.ts:12-13`

- [ ] **Step 1: Reduce exhaustion rates**

In `src/gameplay/data/gameplayConstants.ts`, change:

```ts
export const EXHAUSTION_SPRINT = 0.04; // was 0.1
export const EXHAUSTION_JUMP = 0.02; // was 0.05
export const EXHAUSTION_MINE = 0.002; // was 0.005
```

- [ ] **Step 2: Verify the game still runs**

Run: `pnpm build`
Expected: no errors

- [ ] **Step 3: Commit**

```bash
git add src/gameplay/data/gameplayConstants.ts
git commit -m "tweak: slow down hunger drain rates"
```

---

## Task 2: Add new HUD settings (showCompass, showDebugInfo, showMinimap)

**Files:**

- Modify: `src/ui/settingsManager.ts` — add 3 new boolean settings
- Modify: `index.html` — add 3 toggle rows in settings-gameplay section
- Modify: `src/main.ts` — apply new settings in `applySettings()`

- [ ] **Step 1: Add settings to GameSettings interface and defaults**

In `src/ui/settingsManager.ts`, add to the `GameSettings` interface after `showCrosshair`:

```ts
showCompass: boolean; // default true
showDebugInfo: boolean; // default true
showMinimap: boolean; // default true
```

Add to `DEFAULTS` after `showCrosshair: true`:

```ts
  showCompass: true,
  showDebugInfo: true,
  showMinimap: true,
```

- [ ] **Step 2: Add toggle HTML in index.html**

In `index.html`, inside `#settings-gameplay` after the showCrosshair toggle (after line ~1014), add:

```html
<div class="sp-toggle-field">
  <span class="sp-slider-label">Afficher la boussole</span>
  <button class="sp-toggle" data-key="showCompass"><span class="toggle-state">Oui</span></button>
</div>
<div class="sp-toggle-field">
  <span class="sp-slider-label">Afficher les infos debug</span>
  <button class="sp-toggle" data-key="showDebugInfo"><span class="toggle-state">Oui</span></button>
</div>
<div class="sp-toggle-field">
  <span class="sp-slider-label">Afficher la minimap</span>
  <button class="sp-toggle" data-key="showMinimap"><span class="toggle-state">Oui</span></button>
</div>
```

- [ ] **Step 3: Apply settings in main.ts**

In `src/main.ts`, in the `applySettings()` function, after the crosshair lines, add:

```ts
const compass = document.getElementById('compass-bar');
if (compass) compass.style.display = s.showCompass ? '' : 'none';
const debug = document.getElementById('hud-debug');
if (debug) debug.style.display = s.showDebugInfo ? '' : 'none';
const minimap = document.getElementById('minimap');
if (minimap)
  minimap.style.display = s.showMinimap && minimap.style.display !== 'none' ? 'block' : 'none';
```

- [ ] **Step 4: Build check**

Run: `pnpm build`
Expected: no errors

- [ ] **Step 5: Commit**

```bash
git add src/ui/settingsManager.ts index.html src/main.ts
git commit -m "feat: add per-element HUD visibility toggles (compass, debug, minimap)"
```

---

## Task 3: Redesign debug info panel (smaller, compact)

**Files:**

- Modify: `index.html` — CSS for `#hud-debug`

- [ ] **Step 1: Replace the #hud-debug CSS block**

In `index.html`, replace the existing `#hud-debug` CSS (around line 114-122):

```css
#hud-debug {
  position: fixed;
  top: 8px;
  left: 8px;
  font-family: 'Courier New', monospace;
  font-size: 11px;
  line-height: 1.5;
  color: rgba(220, 190, 120, 0.6);
  text-shadow: 0 0 4px rgba(0, 0, 0, 0.8);
  background: rgba(0, 0, 0, 0.25);
  padding: 3px 8px;
  border-left: 1px solid rgba(184, 142, 74, 0.15);
  border-radius: 0 4px 4px 0;
  pointer-events: none;
}
```

- [ ] **Step 2: Commit**

```bash
git add index.html
git commit -m "style: smaller, more discreet debug info panel"
```

---

## Task 4: Redesign compass (smaller, gold accent)

**Files:**

- Modify: `src/ui/compass.ts` — update styles

- [ ] **Step 1: Update compass wrapper style**

In `src/ui/compass.ts`, replace `setWrapperStyle`:

```ts
function setWrapperStyle(el: HTMLElement): void {
  el.style.cssText =
    `position:fixed;top:4px;left:50%;transform:translateX(-50%);` +
    `width:180px;height:18px;overflow:hidden;` +
    `pointer-events:none;z-index:50;` +
    `background:rgba(0,0,0,0.3);border-radius:3px;` +
    `border:1px solid rgba(184,142,74,0.12);`;
}
```

- [ ] **Step 2: Update tick style**

Replace `setTickStyle`:

```ts
function setTickStyle(el: HTMLElement): void {
  el.style.cssText =
    'position:absolute;left:50%;top:0;width:1.5px;height:100%;' +
    'background:rgba(220,170,60,0.8);transform:translateX(-50%);z-index:2;' +
    'box-shadow:0 0 4px rgba(220,170,60,0.4);';
}
```

- [ ] **Step 3: Update strip CSS and constants**

Change constants at top:

```ts
const STRIP_WIDTH = 180;
```

Replace `buildStripCss`:

```ts
function buildStripCss(): string {
  return (
    `position:absolute;top:0;height:100%;` +
    `width:${TOTAL_WIDTH}px;display:flex;` +
    `align-items:center;font-family:'Courier New',monospace;font-size:10px;` +
    `color:rgba(184,142,74,0.45);white-space:nowrap;`
  );
}
```

- [ ] **Step 4: Update highlight colors**

Replace `highlightCenter`:

```ts
function highlightCenter(yaw: number): void {
  if (!strip) return;
  const idx = Math.round(yaw / DEG_PER_DIR) % DIRECTIONS.length;
  const active = DIRECTIONS[idx];
  const spans = strip.querySelectorAll('span');
  spans.forEach((s) => {
    const isActive = s.dataset['dir'] === active;
    s.style.color = isActive ? 'rgba(220,170,60,0.9)' : 'rgba(184,142,74,0.4)';
    s.style.fontWeight = isActive ? 'bold' : 'normal';
    s.style.textShadow = isActive ? '0 0 6px rgba(220,170,60,0.4)' : 'none';
  });
}
```

- [ ] **Step 5: Commit**

```bash
git add src/ui/compass.ts
git commit -m "style: smaller, gold-accent compass"
```

---

## Task 5: Redesign hotbar — Gold & Void premium

**Files:**

- Modify: `index.html` — replace all hotbar CSS

- [ ] **Step 1: Replace hotbar CSS**

Replace the entire `/* Hotbar */` section (lines ~229-288) with:

```css
/* Hotbar — Gold & Void */
#hotbar {
  display: flex;
  align-items: center;
  background: linear-gradient(180deg, rgba(8, 6, 14, 0.92) 0%, rgba(4, 2, 8, 0.96) 100%);
  border: 1px solid rgba(184, 142, 74, 0.2);
  border-radius: 8px;
  box-shadow:
    0 6px 24px rgba(0, 0, 0, 0.8),
    0 0 1px rgba(220, 170, 60, 0.3),
    inset 0 1px 0 rgba(220, 170, 60, 0.06),
    inset 0 -1px 0 rgba(0, 0, 0, 0.6);
  padding: 4px 6px;
  gap: 2px;
  position: relative;
}
#hotbar::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: 8px;
  background: linear-gradient(180deg, rgba(220, 170, 60, 0.04) 0%, transparent 50%);
  pointer-events: none;
}
.hb-slot {
  width: 44px;
  height: 44px;
  background: rgba(220, 170, 60, 0.03);
  border: 1px solid rgba(184, 142, 74, 0.08);
  border-radius: 4px;
  box-shadow: inset 0 0 8px rgba(0, 0, 0, 0.4);
  position: relative;
  transition:
    border-color 0.15s ease,
    background 0.15s ease,
    box-shadow 0.15s ease;
  z-index: 0;
}
.hb-slot:hover {
  background: rgba(220, 170, 60, 0.06);
  border-color: rgba(184, 142, 74, 0.25);
}
.hb-slot.active {
  border-color: rgba(220, 170, 60, 0.6);
  background: rgba(220, 170, 60, 0.06);
  box-shadow:
    inset 0 0 10px rgba(220, 170, 60, 0.1),
    0 0 8px rgba(220, 170, 60, 0.2);
  z-index: 1;
}
#hb-selector {
  position: absolute;
  top: 2px;
  left: 6px;
  width: 46px;
  height: 46px;
  border: 1.5px solid rgba(220, 170, 60, 0.7);
  border-radius: 5px;
  box-shadow:
    0 0 10px rgba(220, 170, 60, 0.25),
    inset 0 0 6px rgba(220, 170, 60, 0.1);
  pointer-events: none;
  z-index: 2;
  transition: transform 120ms cubic-bezier(0.25, 0.46, 0.45, 0.94);
}
@keyframes slot-glow {
  0%,
  100% {
    box-shadow:
      inset 0 0 10px rgba(220, 170, 60, 0.1),
      0 0 8px rgba(220, 170, 60, 0.2);
  }
  50% {
    box-shadow:
      inset 0 0 14px rgba(220, 170, 60, 0.2),
      0 0 14px rgba(220, 170, 60, 0.3);
  }
}
.hb-slot.active {
  animation: slot-glow 3s ease-in-out infinite;
}
.hb-slot::after {
  content: attr(data-n);
  position: absolute;
  bottom: 0px;
  right: 2px;
  font-family: 'Courier New', monospace;
  font-size: 9px;
  color: rgba(184, 142, 74, 0.2);
  line-height: 1;
}
.hb-slot .block-preview {
  width: 36px;
  height: 36px;
  margin: 3px auto;
  image-rendering: pixelated;
  overflow: hidden;
}
```

- [ ] **Step 2: Update selector translateX offset in hotbar.ts**

In `src/ui/hotbar.ts`, line 64, change the selector offset to match the new 44px+2px gap slots:

```ts
this.selectorEl.style.transform = `translateX(${active * 46}px)`;
```

- [ ] **Step 3: Commit**

```bash
git add index.html src/ui/hotbar.ts
git commit -m "style: Gold & Void hotbar redesign"
```

---

## Task 6: Redesign health hearts — SVG-based, premium gold tones

**Files:**

- Modify: `index.html` — replace heart HTML + CSS

- [ ] **Step 1: Replace heart HTML**

In `index.html`, replace the `#health-bar` div content (lines ~1079-1085) with SVG-based hearts:

```html
<div id="health-bar">
  <div class="heart">
    <svg viewBox="0 0 16 16" width="16" height="16">
      <path
        d="M8 14s-5.5-4-5.5-7.5C2.5 4 4 2.5 5.5 3.5 6.5 4.2 7.5 5 8 6c.5-1 1.5-1.8 2.5-2.5C12 2.5 13.5 4 13.5 6.5 13.5 10 8 14 8 14z"
        fill="currentColor"
      />
    </svg>
  </div>
  <div class="heart">
    <svg viewBox="0 0 16 16" width="16" height="16">
      <path
        d="M8 14s-5.5-4-5.5-7.5C2.5 4 4 2.5 5.5 3.5 6.5 4.2 7.5 5 8 6c.5-1 1.5-1.8 2.5-2.5C12 2.5 13.5 4 13.5 6.5 13.5 10 8 14 8 14z"
        fill="currentColor"
      />
    </svg>
  </div>
  <div class="heart">
    <svg viewBox="0 0 16 16" width="16" height="16">
      <path
        d="M8 14s-5.5-4-5.5-7.5C2.5 4 4 2.5 5.5 3.5 6.5 4.2 7.5 5 8 6c.5-1 1.5-1.8 2.5-2.5C12 2.5 13.5 4 13.5 6.5 13.5 10 8 14 8 14z"
        fill="currentColor"
      />
    </svg>
  </div>
  <div class="heart">
    <svg viewBox="0 0 16 16" width="16" height="16">
      <path
        d="M8 14s-5.5-4-5.5-7.5C2.5 4 4 2.5 5.5 3.5 6.5 4.2 7.5 5 8 6c.5-1 1.5-1.8 2.5-2.5C12 2.5 13.5 4 13.5 6.5 13.5 10 8 14 8 14z"
        fill="currentColor"
      />
    </svg>
  </div>
  <div class="heart">
    <svg viewBox="0 0 16 16" width="16" height="16">
      <path
        d="M8 14s-5.5-4-5.5-7.5C2.5 4 4 2.5 5.5 3.5 6.5 4.2 7.5 5 8 6c.5-1 1.5-1.8 2.5-2.5C12 2.5 13.5 4 13.5 6.5 13.5 10 8 14 8 14z"
        fill="currentColor"
      />
    </svg>
  </div>
  <div class="heart">
    <svg viewBox="0 0 16 16" width="16" height="16">
      <path
        d="M8 14s-5.5-4-5.5-7.5C2.5 4 4 2.5 5.5 3.5 6.5 4.2 7.5 5 8 6c.5-1 1.5-1.8 2.5-2.5C12 2.5 13.5 4 13.5 6.5 13.5 10 8 14 8 14z"
        fill="currentColor"
      />
    </svg>
  </div>
  <div class="heart">
    <svg viewBox="0 0 16 16" width="16" height="16">
      <path
        d="M8 14s-5.5-4-5.5-7.5C2.5 4 4 2.5 5.5 3.5 6.5 4.2 7.5 5 8 6c.5-1 1.5-1.8 2.5-2.5C12 2.5 13.5 4 13.5 6.5 13.5 10 8 14 8 14z"
        fill="currentColor"
      />
    </svg>
  </div>
  <div class="heart">
    <svg viewBox="0 0 16 16" width="16" height="16">
      <path
        d="M8 14s-5.5-4-5.5-7.5C2.5 4 4 2.5 5.5 3.5 6.5 4.2 7.5 5 8 6c.5-1 1.5-1.8 2.5-2.5C12 2.5 13.5 4 13.5 6.5 13.5 10 8 14 8 14z"
        fill="currentColor"
      />
    </svg>
  </div>
  <div class="heart">
    <svg viewBox="0 0 16 16" width="16" height="16">
      <path
        d="M8 14s-5.5-4-5.5-7.5C2.5 4 4 2.5 5.5 3.5 6.5 4.2 7.5 5 8 6c.5-1 1.5-1.8 2.5-2.5C12 2.5 13.5 4 13.5 6.5 13.5 10 8 14 8 14z"
        fill="currentColor"
      />
    </svg>
  </div>
  <div class="heart">
    <svg viewBox="0 0 16 16" width="16" height="16">
      <path
        d="M8 14s-5.5-4-5.5-7.5C2.5 4 4 2.5 5.5 3.5 6.5 4.2 7.5 5 8 6c.5-1 1.5-1.8 2.5-2.5C12 2.5 13.5 4 13.5 6.5 13.5 10 8 14 8 14z"
        fill="currentColor"
      />
    </svg>
  </div>
</div>
```

- [ ] **Step 2: Replace heart + food CSS**

Replace the `.heart, .food-icon` block and all related heart/food CSS (lines ~152-183) with:

```css
.heart,
.food-icon {
  width: 16px;
  height: 16px;
  display: flex;
  align-items: center;
  justify-content: center;
  transition:
    transform 0.15s ease,
    filter 0.15s ease;
}
.heart svg,
.food-icon svg {
  display: block;
}
.heart {
  color: #d4443c;
  filter: drop-shadow(0 0 3px rgba(212, 68, 60, 0.5));
}
.heart.half {
  color: #7a2a25;
  filter: drop-shadow(0 0 2px rgba(122, 42, 37, 0.3));
}
.heart.empty {
  color: rgba(184, 142, 74, 0.15);
  filter: none;
}
.heart.anim-damage {
  animation: heart-damage 0.3s ease-out;
}
.heart.anim-heal {
  animation: heart-heal 0.35s ease-out;
}
@keyframes heart-damage {
  0% {
    transform: translate(0);
    color: #ff4444;
    filter: drop-shadow(0 0 6px rgba(255, 0, 0, 0.8));
  }
  25% {
    transform: translateX(-2px);
  }
  50% {
    transform: translateX(2px);
    color: #ff0000;
  }
  100% {
    transform: translate(0);
  }
}
@keyframes heart-heal {
  0% {
    color: #44ff66;
    transform: scale(1.3);
    filter: drop-shadow(0 0 6px rgba(68, 255, 102, 0.6));
  }
  100% {
    transform: scale(1);
  }
}
.food-icon {
  color: #d4952d;
  filter: drop-shadow(0 0 2px rgba(212, 149, 45, 0.4));
}
.food-icon.half {
  color: #7a5a15;
  filter: none;
}
.food-icon.empty {
  color: rgba(184, 142, 74, 0.12);
  filter: none;
}
.food-icon.saturated {
  filter: drop-shadow(0 0 4px rgba(220, 170, 60, 0.6));
}
.food-icon.shake {
  animation: foodShake 0.4s infinite;
}
.food-icon.flash {
  animation: foodFlash 0.3s ease-out;
}
@keyframes foodShake {
  0%,
  100% {
    transform: translateY(0);
  }
  25% {
    transform: translateY(-1px);
  }
  75% {
    transform: translateY(1px);
  }
}
@keyframes foodFlash {
  0% {
    filter: brightness(2) drop-shadow(0 0 4px rgba(220, 170, 60, 0.8));
  }
  100% {
    filter: brightness(1);
  }
}
```

- [ ] **Step 3: Update hud.ts heart query selector**

In `src/ui/hud.ts`, line 31, the heart query already uses `.heart` class on divs which matches. But ensure it still works since we changed `<span>` to `<div>`:

```ts
const heartEls = Array.from(document.querySelectorAll('#health-bar .heart')) as HTMLElement[];
```

No change needed — `#health-bar .heart` matches both `<span>` and `<div>`.

- [ ] **Step 4: Commit**

```bash
git add index.html
git commit -m "style: SVG hearts with Gold & Void theme"
```

---

## Task 7: Redesign food bar — SVG drumsticks

**Files:**

- Modify: `index.html` — replace food-bar HTML

- [ ] **Step 1: Replace food-bar HTML**

Replace the `#food-bar` div content (lines ~1086-1092) with SVG drumsticks:

```html
<div id="food-bar">
  <div class="food-icon">
    <svg viewBox="0 0 16 16" width="14" height="14">
      <path
        d="M4 12l2-3c-.5-1-.5-2.5.5-3.5s2.5-1 3.5-.5l3-2c0 0-1-2-3-2s-3 1-4 2-2 2-2 4c0 1 0 2 0 3z"
        fill="currentColor"
      />
      <circle cx="4.5" cy="12.5" r="1.5" fill="currentColor" />
    </svg>
  </div>
  <div class="food-icon">
    <svg viewBox="0 0 16 16" width="14" height="14">
      <path
        d="M4 12l2-3c-.5-1-.5-2.5.5-3.5s2.5-1 3.5-.5l3-2c0 0-1-2-3-2s-3 1-4 2-2 2-2 4c0 1 0 2 0 3z"
        fill="currentColor"
      />
      <circle cx="4.5" cy="12.5" r="1.5" fill="currentColor" />
    </svg>
  </div>
  <div class="food-icon">
    <svg viewBox="0 0 16 16" width="14" height="14">
      <path
        d="M4 12l2-3c-.5-1-.5-2.5.5-3.5s2.5-1 3.5-.5l3-2c0 0-1-2-3-2s-3 1-4 2-2 2-2 4c0 1 0 2 0 3z"
        fill="currentColor"
      />
      <circle cx="4.5" cy="12.5" r="1.5" fill="currentColor" />
    </svg>
  </div>
  <div class="food-icon">
    <svg viewBox="0 0 16 16" width="14" height="14">
      <path
        d="M4 12l2-3c-.5-1-.5-2.5.5-3.5s2.5-1 3.5-.5l3-2c0 0-1-2-3-2s-3 1-4 2-2 2-2 4c0 1 0 2 0 3z"
        fill="currentColor"
      />
      <circle cx="4.5" cy="12.5" r="1.5" fill="currentColor" />
    </svg>
  </div>
  <div class="food-icon">
    <svg viewBox="0 0 16 16" width="14" height="14">
      <path
        d="M4 12l2-3c-.5-1-.5-2.5.5-3.5s2.5-1 3.5-.5l3-2c0 0-1-2-3-2s-3 1-4 2-2 2-2 4c0 1 0 2 0 3z"
        fill="currentColor"
      />
      <circle cx="4.5" cy="12.5" r="1.5" fill="currentColor" />
    </svg>
  </div>
  <div class="food-icon">
    <svg viewBox="0 0 16 16" width="14" height="14">
      <path
        d="M4 12l2-3c-.5-1-.5-2.5.5-3.5s2.5-1 3.5-.5l3-2c0 0-1-2-3-2s-3 1-4 2-2 2-2 4c0 1 0 2 0 3z"
        fill="currentColor"
      />
      <circle cx="4.5" cy="12.5" r="1.5" fill="currentColor" />
    </svg>
  </div>
  <div class="food-icon">
    <svg viewBox="0 0 16 16" width="14" height="14">
      <path
        d="M4 12l2-3c-.5-1-.5-2.5.5-3.5s2.5-1 3.5-.5l3-2c0 0-1-2-3-2s-3 1-4 2-2 2-2 4c0 1 0 2 0 3z"
        fill="currentColor"
      />
      <circle cx="4.5" cy="12.5" r="1.5" fill="currentColor" />
    </svg>
  </div>
  <div class="food-icon">
    <svg viewBox="0 0 16 16" width="14" height="14">
      <path
        d="M4 12l2-3c-.5-1-.5-2.5.5-3.5s2.5-1 3.5-.5l3-2c0 0-1-2-3-2s-3 1-4 2-2 2-2 4c0 1 0 2 0 3z"
        fill="currentColor"
      />
      <circle cx="4.5" cy="12.5" r="1.5" fill="currentColor" />
    </svg>
  </div>
  <div class="food-icon">
    <svg viewBox="0 0 16 16" width="14" height="14">
      <path
        d="M4 12l2-3c-.5-1-.5-2.5.5-3.5s2.5-1 3.5-.5l3-2c0 0-1-2-3-2s-3 1-4 2-2 2-2 4c0 1 0 2 0 3z"
        fill="currentColor"
      />
      <circle cx="4.5" cy="12.5" r="1.5" fill="currentColor" />
    </svg>
  </div>
  <div class="food-icon">
    <svg viewBox="0 0 16 16" width="14" height="14">
      <path
        d="M4 12l2-3c-.5-1-.5-2.5.5-3.5s2.5-1 3.5-.5l3-2c0 0-1-2-3-2s-3 1-4 2-2 2-2 4c0 1 0 2 0 3z"
        fill="currentColor"
      />
      <circle cx="4.5" cy="12.5" r="1.5" fill="currentColor" />
    </svg>
  </div>
</div>
```

- [ ] **Step 2: Commit**

```bash
git add index.html
git commit -m "style: SVG food icons for Gold & Void theme"
```

---

## Task 8: Redesign XP bar — Gold & Void premium

**Files:**

- Modify: `index.html` — replace XP bar CSS

- [ ] **Step 1: Replace XP bar CSS**

Replace the XP bar CSS section (lines ~186-212) with:

```css
/* XP bar — Gold & Void */
#xp-bar {
  width: 364px;
  height: 4px;
  background: rgba(0, 0, 0, 0.5);
  border: 1px solid rgba(184, 142, 74, 0.12);
  border-radius: 2px;
  position: relative;
  overflow: hidden;
}
#xp-fill {
  height: 100%;
  width: 0%;
  background: linear-gradient(90deg, #80ff20, #a0ff60);
  box-shadow: 0 0 6px rgba(128, 255, 32, 0.4);
  border-radius: 2px;
  transition: width 0.35s ease;
}
#xp-level {
  position: absolute;
  top: -12px;
  left: 50%;
  transform: translateX(-50%);
  font-family: 'Courier New', monospace;
  font-size: 11px;
  color: #80ff20;
  text-shadow:
    0 0 4px rgba(128, 255, 32, 0.5),
    1px 1px 0 #000;
  pointer-events: none;
  line-height: 1;
}
#xp-bar.level-up-glow {
  box-shadow:
    0 0 12px rgba(128, 255, 32, 0.5),
    0 0 24px rgba(128, 255, 32, 0.3);
  transition: box-shadow 0.15s;
}
.level-up-text {
  position: absolute;
  top: -20px;
  left: 50%;
  transform: translateX(-50%);
  font-family: var(--font);
  font-size: 13px;
  color: #ffdd40;
  text-shadow:
    0 0 6px rgba(220, 170, 60, 0.6),
    1px 1px 0 #000;
  pointer-events: none;
  animation: level-float 1.5s ease-out forwards;
}
@keyframes level-float {
  0% {
    opacity: 1;
    top: -20px;
  }
  70% {
    opacity: 1;
  }
  100% {
    opacity: 0;
    top: -38px;
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add index.html
git commit -m "style: Gold & Void XP bar redesign"
```

---

## Task 9: Redesign hud-bottom layout and bars container

**Files:**

- Modify: `index.html` — CSS for `#hud-bottom`, `#hud-bars`, block-name, state badge, break bar

- [ ] **Step 1: Replace hud-bottom and hud-bars CSS**

Replace the `/* Bottom HUD */` section (lines ~142-150) with:

```css
/* Bottom HUD — Gold & Void */
#hud-bottom {
  position: fixed;
  bottom: 0;
  left: 50%;
  transform: translateX(-50%) scale(var(--scale));
  transform-origin: bottom center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding-bottom: 6px;
}
#hud-bars {
  display: flex;
  justify-content: space-between;
  width: 364px;
  margin-bottom: 1px;
  padding: 0 2px;
}
#health-bar,
#food-bar {
  display: flex;
  gap: 1px;
  align-items: center;
}
```

- [ ] **Step 2: Update block-name tooltip**

Replace `#block-name` CSS (lines ~215-226) with:

```css
#block-name {
  font-family: var(--font);
  font-size: 16px;
  color: rgba(220, 170, 60, 0.8);
  text-shadow:
    0 0 4px rgba(0, 0, 0, 0.8),
    1px 1px 0 #000;
  text-align: center;
  pointer-events: none;
  min-height: 20px;
  opacity: 1;
  transition: opacity 0.3s ease;
}
#block-name.hidden {
  display: block !important;
  opacity: 0 !important;
  pointer-events: none !important;
}
```

- [ ] **Step 3: Update state badge**

Replace `#hud-state` CSS (lines ~125-139) with:

```css
#hud-state {
  position: fixed;
  bottom: 80px;
  left: 8px;
  font-family: 'Courier New', monospace;
  font-size: 12px;
  color: rgba(220, 170, 60, 0.7);
  text-shadow: 0 0 4px rgba(0, 0, 0, 0.8);
  background: rgba(0, 0, 0, 0.25);
  padding: 2px 8px;
  border-left: 1px solid rgba(184, 142, 74, 0.2);
  border-radius: 0 3px 3px 0;
  opacity: 0;
  transition: opacity 0.15s ease;
  pointer-events: none;
}
#hud-state.visible {
  opacity: 1;
}
#hud-state.sprint {
  color: rgba(220, 170, 60, 0.9);
  border-left-color: rgba(220, 170, 60, 0.5);
}
#hud-state.crouch {
  color: rgba(160, 200, 255, 0.7);
  border-left-color: rgba(160, 200, 255, 0.3);
}
```

- [ ] **Step 4: Update break bar**

Replace `#break-bar-wrap` / `#break-bar-fill` CSS (lines ~102-111) with:

```css
#break-bar-wrap {
  position: fixed;
  top: calc(50% + 18px);
  left: 50%;
  transform: translateX(-50%);
  width: 80px;
  height: 4px;
  background: rgba(0, 0, 0, 0.4);
  border: 1px solid rgba(184, 142, 74, 0.1);
  border-radius: 2px;
}
#break-bar-fill {
  height: 100%;
  width: 0%;
  background: rgba(220, 170, 60, 0.8);
  border-radius: 2px;
  transition: width 0.05s linear;
}
#break-bar-fill.effective {
  background: rgba(80, 200, 80, 0.8);
}
#break-bar-fill.ineffective {
  background: rgba(200, 80, 80, 0.8);
}
```

- [ ] **Step 5: Commit**

```bash
git add index.html
git commit -m "style: Gold & Void bottom HUD, state badge, break bar"
```

---

## Task 10: Add air bubble bar HTML and CSS

**Files:**

- Modify: `index.html` — add air bar HTML + CSS

- [ ] **Step 1: Add air bar HTML**

In `index.html`, inside `#hud-bottom`, right after `#hud-bars` closing div and before `#xp-bar`, add:

```html
<div id="air-bar" style="display:none">
  <div class="air-icon">&#x25cf;</div>
  <div class="air-icon">&#x25cf;</div>
  <div class="air-icon">&#x25cf;</div>
  <div class="air-icon">&#x25cf;</div>
  <div class="air-icon">&#x25cf;</div>
  <div class="air-icon">&#x25cf;</div>
  <div class="air-icon">&#x25cf;</div>
  <div class="air-icon">&#x25cf;</div>
  <div class="air-icon">&#x25cf;</div>
  <div class="air-icon">&#x25cf;</div>
</div>
```

- [ ] **Step 2: Add air bar CSS**

Add after the food-icon CSS block:

```css
/* Air bubbles — Gold & Void */
#air-bar {
  display: flex;
  gap: 1px;
  justify-content: center;
}
.air-icon {
  width: 14px;
  height: 14px;
  font-size: 10px;
  text-align: center;
  line-height: 14px;
  color: rgba(100, 180, 255, 0.7);
  filter: drop-shadow(0 0 2px rgba(100, 180, 255, 0.3));
  transition: color 0.2s;
}
.air-icon.half {
  color: rgba(100, 180, 255, 0.35);
}
.air-icon.empty {
  color: rgba(184, 142, 74, 0.1);
  filter: none;
}
```

- [ ] **Step 3: Commit**

```bash
git add index.html
git commit -m "feat: add air bubble bar with Gold & Void styling"
```

---

## Task 11: Final build verification and version bump

**Files:**

- Modify: `index.html` — version text

- [ ] **Step 1: Run full build**

Run: `pnpm build`
Expected: no errors

- [ ] **Step 2: Run tests**

Run: `pnpm test`
Expected: all tests pass

- [ ] **Step 3: Commit final**

```bash
git add -A
git commit -m "feat: complete Gold & Void HUD redesign v1.7.0"
```
