# Menu Redesign — Design Spec

## Problem Statement

The current menus use a basic Minecraft-style aesthetic (gray stone gradients, sharp corners, flat buttons). They need a modern, premium redesign with a "Dark Brass Steampunk" identity — combining gaming-modern polish with pixel-art character and steampunk flair.

## Goals

- Redesign main menu, world creation menu, and options menu
- Establish a cohesive "Dark Brass Steampunk" visual language
- Add a rotating 3D golden dirt block as hero element
- Rich button interactions (glow, scale, mechanical animations, particles)
- Keep the existing VT323 pixel font for character
- Maintain all existing functionality (settings, world creation, navigation)

---

## 1. Global Style System

### Color Palette

| Token          | Value                  | Usage                          |
| -------------- | ---------------------- | ------------------------------ |
| --bg-deep      | #0d0b0f                | Deepest background             |
| --bg-mid       | #1a1520                | Panel backgrounds              |
| --bg-warm      | #2a1f28                | Warm background accent         |
| --brass        | #b88e4a                | Primary accent, borders, icons |
| --brass-light  | #e8d5a3                | Text on dark, active states    |
| --brass-bright | #dc9a40                | Highlights, hover glow         |
| --text-muted   | rgba(255,255,255,0.35) | Secondary text                 |
| --text-dim     | rgba(255,255,255,0.15) | Disabled/version text          |
| --panel-bg     | rgba(255,255,255,0.03) | Glass panel fill               |
| --panel-border | rgba(184,142,74,0.2)   | Glass panel border             |

### Typography

- Font: VT323 (Google Fonts, already loaded)
- Title: 42px, letter-spacing 4px, text-shadow glow
- Heading: 20-22px, letter-spacing 3px
- Button: 18-20px, letter-spacing 2px
- Label: 11-12px, uppercase, letter-spacing 2px, brass at 50% opacity
- Body: 13-14px

### Panel Style (Glass-morphism)

```css
.sp-panel {
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(184, 142, 74, 0.2);
  border-radius: 8px;
  box-shadow:
    0 8px 32px rgba(0, 0, 0, 0.4),
    inset 0 1px 0 rgba(255, 255, 255, 0.05);
}
```

### Decorative Elements

- **Gear circles**: Large circles (80-120px) with 3px brass borders at 6-15% opacity, positioned at panel corners, partially off-screen
- **Pipe lines**: 2px vertical lines with brass gradient (transparent → 30% → transparent), positioned at screen edges
- **Pipe rivets**: 6px brass dots at 50% opacity on pipe lines
- **Scanlines**: Repeating horizontal gradient overlay (4px period, 3% black), pointer-events:none

---

## 2. Button System

### Base Button (.sp-btn)

```css
.sp-btn {
  background: linear-gradient(180deg, rgba(184, 142, 74, 0.2) 0%, rgba(184, 142, 74, 0.08) 100%);
  border: 1px solid rgba(184, 142, 74, 0.35);
  border-radius: 4px;
  color: #e8d5a3;
  font-family: 'VT323', monospace;
  font-size: 18px;
  letter-spacing: 2px;
  padding: 12px 24px;
  cursor: pointer;
  transition: all 0.25s ease;
  position: relative;
  overflow: hidden;
}
```

### Hover State

- `box-shadow: 0 0 20px rgba(184,142,74,0.25)` — golden glow intensifies
- `transform: scale(1.03)` — slight scale up
- Gear icon (⚙) fades in next to text and rotates via CSS animation
- Particle emitter activates: golden sparkles rise from bottom edge

### Press State

- `transform: scale(0.97)` — pressed-in feel
- Brief flash: `box-shadow: 0 0 30px rgba(184,142,74,0.5)` for 100ms

### Primary Button (.sp-btn-primary)

- Stronger gradient: 30% → 12% brass
- Border: 40% brass opacity
- Idle: Subtle pulse animation on box-shadow (breathe effect, 3s cycle)
- `box-shadow: 0 0 16px rgba(184,142,74,0.15)` base

### Secondary Button (.sp-btn-secondary)

- `background: rgba(255,255,255,0.04)`
- `border: 1px solid rgba(255,255,255,0.08)`
- `color: rgba(255,255,255,0.45)`
- Hover: border and text brighten toward brass

### Danger Button (.sp-btn-danger)

- Same as secondary but hover text/border shifts to `#cc4444`

### Particle System

CSS-only particle effect using `@keyframes`:

- On hover, pseudo-elements (::before/::after) or spawned spans animate upward
- 4-6 small dots (2-3px) with brass color, fade out as they rise
- Duration: 600ms, staggered delays
- Implementation: CSS animation triggered by hover, no JS needed for basic effect
- Enhanced version: Small JS particle spawner for more natural randomness

---

## 3. Main Menu

### Background: 3D Golden Block

A large rotating golden dirt block rendered with Three.js (reusing the existing `menuPanorama.ts` infrastructure).

**Block properties:**

- Geometry: BoxGeometry(2, 2, 2) with dirt texture tinted gold via shader/material
- Material: MeshStandardMaterial with:
  - Base color: gold tint (#c9a84c) blended with dirt texture
  - Metalness: 0.3, Roughness: 0.6
  - Emissive: subtle brass (#b88e4a) at 0.05 intensity
- Lighting:
  - DirectionalLight (warm white, intensity 1.2) from upper-right
  - AmbientLight (warm, intensity 0.3)
  - PointLight (brass colored, intensity 0.5) orbiting the block
- Animation: Slow rotation (Y-axis 0.3 rad/s, X-axis 0.1 rad/s)
- Camera: Positioned to show the block at ~40% of viewport height

**Orbiting particles:**

- 20-30 small golden dots (Three.js Points or sprites)
- Orbit around the block in randomized elliptical paths
- Varying size (1-3px), opacity (0.3-0.8), and speed
- Subtle glow via additive blending

**CSS overlay:**

- Scanlines (repeating-linear-gradient, 4px period, 3% opacity)
- Vignette (radial-gradient, dark edges)

### Layout

```
┌─────────────────────────────────┐
│ (decorative gears & pipes)      │
│                                 │
│         MINEONLINE              │
│       ━━━ EDITION ━━━          │
│                                 │
│    [3D golden block rotating]   │
│    [particles orbiting]         │
│                                 │
│       [▸ JOUER]  (primary)     │
│    [OPTIONS]  [QUITTER]         │
│                                 │
│ v0.1.0              © 2026     │
└─────────────────────────────────┘
```

- Title: centered, 42px, brass-light color, glow shadow, letter-spacing 4px
- Subtitle: small, brass at 50%, letter-spacing 6px
- Buttons: centered column, JOUER is primary (full width 280px), OPTIONS+QUITTER side-by-side secondary
- Version: absolute bottom-left, dim text

### Transition from Main Menu

When clicking JOUER, the golden block scales up slightly and brightens before fading to the next screen (300ms).

---

## 4. World Creation Menu — Split Layout

### Layout

```
┌────────────────┬─────────────────┐
│                │                  │
│   3D BLOCK     │  NOUVEAU MONDE  │
│   PREVIEW      │                  │
│                │  NOM DU MONDE    │
│  [rotating     │  [____________]  │
│   shape that   │                  │
│   reacts to    │  SEED            │
│   seed]        │  [____________]  │
│                │                  │
│  APERÇU        │  MODE DE JEU     │
│  Seed: xxx     │  [⚔Survie][✦Cré]│
│                │                  │
│                │  [⚡ CRÉER]      │
│                │  [← RETOUR]      │
└────────────────┴─────────────────┘
```

### Left Panel: 3D Seed Preview

Same Three.js renderer, but the block geometry changes based on the seed value:

**Seed → Shape mapping:**

- Hash the seed string to a uint32
- Use bits to select: geometry type (4 options), scale variation, rotation speed, color tint
- Geometry types:
  - `hash & 0x3 == 0`: Standard cube (BoxGeometry)
  - `hash & 0x3 == 1`: Tall pillar (BoxGeometry 1×2×1)
  - `hash & 0x3 == 2`: Flat slab (BoxGeometry 2×0.5×2)
  - `hash & 0x3 == 3`: L-shape (two merged box geometries)
- Color tint: interpolate between gold (#c9a84c) and copper (#b47830) based on `(hash >> 4) & 0xFF`
- Rotation speed: 0.2 + ((hash >> 12) & 0xF) / 30 rad/s

**Real-time reactivity:**

- On seed input change (debounced 200ms), recompute hash and morph the block
- Smooth transition: lerp geometry scale and color over 500ms
- Particles burst on seed change (short flurry of 10 extra sparkles)

### Right Panel: Form

- Title: "NOUVEAU MONDE", brass-light, letter-spacing 3px
- Fields:
  - NOM DU MONDE: text input, label uppercase brass 50%
  - SEED: text input, placeholder "Aléatoire..."
  - MODE DE JEU: two toggle buttons (⚔ Survie / ✦ Créatif), active = brass gradient
- Buttons:
  - "⚡ CRÉER LE MONDE" — primary, full width
  - "← RETOUR" — secondary, full width, below

### Input Style

```css
.sp-input {
  background: rgba(0, 0, 0, 0.4);
  border: 1px solid rgba(184, 142, 74, 0.15);
  border-radius: 4px;
  padding: 10px 12px;
  color: #e8d5a3;
  font-family: 'VT323', monospace;
  font-size: 16px;
}
.sp-input:focus {
  border-color: rgba(184, 142, 74, 0.4);
  box-shadow: 0 0 8px rgba(184, 142, 74, 0.15);
  outline: none;
}
```

---

## 5. Options Menu — Sidebar Layout

### Layout

```
┌──────────┬──────────────────────┐
│ OPTIONS  │                      │
│          │  ⚙ VIDÉO             │
│ ⚙ Vidéo ◄│                      │
│ 🎨 Graph. │  Distance de rendu   │
│ 🔊 Audio  │  [━━━━━●━━━━] 8     │
│ 🎮 Ctrl   │                      │
│ ⚡ Jeu    │  Limite FPS          │
│ ♿ Accès. │  [30][60][120][∞]    │
│          │                      │
│          │  Champ de vision      │
│          │  [━━━━━━●━━━] 70°    │
│          │                      │
│          │  VSync          [●━] │
│ ✓ Terminé│                      │
└──────────┴──────────────────────┘
```

### Sidebar (.sp-sidebar)

- Width: 140px
- Background: rgba(0,0,0,0.25)
- Border-right: 1px solid rgba(184,142,74,0.12)
- Title "OPTIONS" centered at top, brass-light, 16px

### Category Items (.sp-sidebar-item)

- Padding: 10px 14px
- Font-size: 13px
- Icon + text, flex row, gap 8px
- Inactive: text-muted color
- Active: brass-light text, left border 2px solid brass, background rgba(184,142,74,0.12)
- Hover: text brightens to brass-light

### Content Area

- Padding: 20px
- Category title at top: brass-light, 16px, letter-spacing 2px
- Settings grouped vertically with 16px gap

### Form Controls

**Slider (.sp-slider):**

- Track: 4px height, rgba(0,0,0,0.4), border 1px brass 10%, border-radius 2px
- Fill: linear-gradient(90deg, #b88e4a, #dc9a40)
- Thumb: 14px circle, brass gradient, box-shadow glow
- Value display: right-aligned, brass-light text

**Toggle (.sp-toggle):**

- 40px × 20px, border-radius 10px
- Off: rgba(255,255,255,0.1) background
- On: linear-gradient(90deg, #b88e4a, #dc9a40)
- Knob: 16px white circle, transition 0.2s

**Button Group (.sp-btn-group):**

- Flex row, gap 4px
- Each option: secondary button style
- Active option: brass gradient background, brass border, brass-light text

**Keybind (.sp-keybind):**

- Display current key in a small brass-bordered box
- Click to enter "listening" state: border pulses, text shows "..."
- Capture next keypress, display new binding

### Category Transition

- Content area fades out (opacity 0, 100ms), swaps content, fades in (opacity 1, 100ms)
- Active sidebar item transitions smoothly (background-color 200ms)

### Done Button

- At bottom of sidebar, separated by a top border
- Secondary style, "✓ TERMINÉ"
- Returns to previous screen (main menu or pause menu, tracked by `settingsOrigin`)

---

## 6. Shared Animations

### @keyframes sp-pulse (button breathe)

```css
@keyframes sp-pulse {
  0%,
  100% {
    box-shadow: 0 0 16px rgba(184, 142, 74, 0.15);
  }
  50% {
    box-shadow: 0 0 24px rgba(184, 142, 74, 0.3);
  }
}
```

Duration: 3s, infinite, ease-in-out. Applied to primary buttons.

### @keyframes sp-gear-spin (hover gear icon)

```css
@keyframes sp-gear-spin {
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
}
```

Duration: 2s, linear, infinite. Applied to gear pseudo-element on hover.

### @keyframes sp-particle-rise (button sparkles)

```css
@keyframes sp-particle-rise {
  0% {
    transform: translateY(0);
    opacity: 0.8;
  }
  100% {
    transform: translateY(-20px);
    opacity: 0;
  }
}
```

Duration: 600ms, ease-out. Staggered on 4-6 pseudo-element particles.

### @keyframes sp-float (3D block orbit particles)

Three.js animated, not CSS. Points orbit with sin/cos paths, varying radius and speed.

---

## 7. Technical Approach

### CSS Architecture

- Move all menu styles from inline `<style>` in index.html to a new `src/ui/styles/menu.css`
- Use CSS custom properties for the design tokens (palette, sizes)
- All new classes prefixed with `sp-` (steampunk) to avoid conflicts during migration
- Existing `.mc-*` classes phased out as screens are migrated

### HTML Structure

- Keep the existing overlay/screen system in index.html
- Replace the HTML content of each screen div with new markup
- Keep the same element IDs for JavaScript binding compatibility
- Add new structural elements (sidebar, split panes) inside existing screen divs

### 3D Block Renderer

- Modify existing `src/render/menuPanorama.ts` or create new `src/render/menuBlock.ts`
- Reuse the existing Three.js scene setup but replace the terrain panorama with the golden block
- Export functions: `initMenuBlock()`, `updateMenuBlock(seed?: string)`, `disposeMenuBlock()`
- The same renderer canvas is shared between main menu and world creation (different camera positions)

### File Changes

**Create:**

- `src/ui/styles/menu.css` — all new menu styles
- `src/render/menuBlock.ts` — 3D golden block renderer with particles

**Modify:**

- `index.html` — replace menu screen HTML markup, link new CSS, remove old inline styles for menu screens
- `src/ui/menu.ts` — update event bindings for new element structure
- `src/ui/settingsUI.ts` — update bindings for new sidebar navigation and form controls
- `src/render/menuPanorama.ts` — potentially remove or refactor (replaced by menuBlock)

### Migration Strategy

Replace one screen at a time:

1. Global styles + button system (CSS file + design tokens)
2. Main menu (HTML + 3D block)
3. World creation menu (HTML + seed-reactive block)
4. Options menu (HTML + sidebar navigation)
5. Remove old inline styles for migrated screens
