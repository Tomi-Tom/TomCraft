/**
 * Achievement system: tracks player milestones, persists to localStorage,
 * displays toast notifications on unlock.
 *
 * @author Tomi-Tom
 */

export interface AchievementDef {
  id: string;
  name: string;
  description: string;
  icon: string;
}

const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'first_wood',
    name: 'Bûcheron',
    description: 'Minez votre premier bloc de bois',
    icon: '🪵',
  },
  {
    id: 'first_stone',
    name: 'Age de Pierre',
    description: 'Minez votre premier bloc de pierre',
    icon: '⛏',
  },
  { id: 'first_diamond', name: 'Diamants !', description: 'Trouvez du diamant', icon: '💎' },
  { id: 'first_craft', name: 'Artisan', description: 'Craftez votre premier objet', icon: '🔨' },
  { id: 'first_furnace', name: 'Fondeur', description: 'Faites fonctionner un four', icon: '🔥' },
  {
    id: 'first_trade',
    name: 'Marchand',
    description: 'Effectuez un échange avec un villageois',
    icon: '🤝',
  },
  {
    id: 'first_night',
    name: 'Première Nuit',
    description: 'Survivez votre première nuit',
    icon: '🌙',
  },
  { id: 'first_kill', name: 'Chasseur', description: 'Éliminez un mob hostile', icon: '⚔' },
  { id: 'first_redstone', name: 'Ingénieur', description: 'Placez de la redstone', icon: '🔴' },
  { id: 'first_iron', name: 'Age de Fer', description: 'Minez du minerai de fer', icon: '🪨' },
  { id: 'first_enchant', name: 'Enchanteur', description: 'Enchantez un objet', icon: '✨' },
  {
    id: 'first_nether_portal',
    name: 'Explorateur',
    description: 'Construisez un portail',
    icon: '🌀',
  },
];

const STORAGE_KEY = 'tomcraft_achievements';

let unlocked: Set<string> = new Set();
let initialized = false;

/** Load achievements from localStorage. */
export function initAchievements(): void {
  if (initialized) return;
  initialized = true;
  try {
    const data = localStorage.getItem(STORAGE_KEY);
    if (data) unlocked = new Set(JSON.parse(data) as string[]);
  } catch {
    unlocked = new Set();
  }
}

function save(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...unlocked]));
  } catch {
    // Storage full or unavailable
  }
}

/** Check if an achievement is already unlocked. */
export function hasAchievement(id: string): boolean {
  return unlocked.has(id);
}

/** Unlock an achievement. Shows a toast if newly unlocked. */
export function unlockAchievement(id: string): void {
  if (unlocked.has(id)) return;
  const def = ACHIEVEMENTS.find((a) => a.id === id);
  if (!def) return;
  unlocked.add(id);
  save();
  showAchievementToast(def);
}

/** Get all achievement definitions with their unlock status. */
export function getAllAchievements(): (AchievementDef & { unlocked: boolean })[] {
  return ACHIEVEMENTS.map((a) => ({ ...a, unlocked: unlocked.has(a.id) }));
}

// ── Toast Notification ──

let toastContainer: HTMLDivElement | null = null;

function ensureContainer(): HTMLDivElement {
  if (!toastContainer) {
    toastContainer = document.createElement('div');
    toastContainer.style.cssText =
      'position:fixed;top:20px;right:20px;z-index:100;display:flex;flex-direction:column;gap:8px;pointer-events:none;';
    document.body.appendChild(toastContainer);
  }
  return toastContainer;
}

function showAchievementToast(def: AchievementDef): void {
  const container = ensureContainer();
  const toast = document.createElement('div');
  toast.style.cssText =
    'background:rgba(20,20,40,0.92);border:2px solid #ffd700;border-radius:8px;padding:12px 18px;' +
    'color:#fff;font-family:monospace;display:flex;align-items:center;gap:12px;' +
    'animation:slideIn 0.4s ease-out;min-width:250px;box-shadow:0 4px 16px rgba(0,0,0,0.5);';

  toast.innerHTML = `
    <span style="font-size:28px;">${def.icon}</span>
    <div>
      <div style="color:#ffd700;font-weight:bold;font-size:13px;">SUCCÈS DÉBLOQUÉ !</div>
      <div style="font-size:15px;margin-top:2px;">${def.name}</div>
      <div style="font-size:11px;color:#aaa;margin-top:1px;">${def.description}</div>
    </div>
  `;

  container.appendChild(toast);

  // Fade out after 4s
  setTimeout(() => {
    toast.style.transition = 'opacity 0.5s, transform 0.5s';
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(50px)';
    setTimeout(() => toast.remove(), 500);
  }, 4000);
}

// Add the CSS animation
if (typeof document !== 'undefined') {
  const style = document.createElement('style');
  style.textContent = `
    @keyframes slideIn {
      from { opacity: 0; transform: translateX(50px); }
      to { opacity: 1; transform: translateX(0); }
    }
  `;
  document.head.appendChild(style);
}
