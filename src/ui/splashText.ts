/**
 * @file splashText.ts
 * @description Random French splash line displayed under the main menu title
 * @author Tomi-Tom
 */

const SPLASHES = [
  'Fait avec des cubes !',
  '100% steampunk !',
  'Attention aux creepers !',
  'Pas de microtransactions !',
  'Meilleur que la réalité !',
  'Crafté à la main !',
  'Explorez le monde !',
  'Les vaches sont vos amies.',
  'Aussi en 3ème personne !',
  "N'oubliez pas de sauvegarder !",
  'Totalement cubique !',
  'Version alpha !',
  "Les portes s'ouvrent !",
  'Rivières améliorées !',
  'Plein de biomes !',
  'Gare à la lave !',
  'Craftez des diamants !',
  'Tom approuve.',
];

export function randomSplash(): void {
  const el = document.getElementById('splash-text');
  if (el) el.textContent = SPLASHES[Math.floor(Math.random() * SPLASHES.length)];
}
