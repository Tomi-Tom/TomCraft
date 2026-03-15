#!/usr/bin/env node
/**
 * Downloads original Minecraft sounds from Mojang's asset server.
 * Uses the version manifest -> version meta -> asset index pipeline.
 *
 * Sounds are saved as .ogg files in public/assets/sounds/original/
 * organized by category (dig, step, mob, random, liquid, etc.)
 */

const https = require('https');
const fs = require('fs');
const path = require('path');

const RESOURCE_BASE = 'https://resources.download.minecraft.net';
const OUTPUT_DIR = path.join(__dirname, '..', 'public', 'assets', 'sounds', 'original');

// We use a legacy asset index (1.19.2 / index "2") that still has the classic sound paths
// Modern versions reorganized sounds under minecraft/sounds/block/, entity/, etc.
// But we want both classic and modern paths.
const ASSET_INDEX_URL = 'https://piston-meta.mojang.com/v1/packages/863d838501cf9d9859d852ddbc6c7673fce00e56/29.json';

// Sound categories we want to download - mapped to output subdirectories
const SOUND_FILTERS = [
  // Classic paths (pre-1.7)
  { match: 'minecraft/sounds/dig/', outputDir: 'dig' },
  { match: 'minecraft/sounds/step/', outputDir: 'step' },
  { match: 'minecraft/sounds/mob/', outputDir: 'mob' },
  { match: 'minecraft/sounds/random/', outputDir: 'random' },
  { match: 'minecraft/sounds/liquid/', outputDir: 'liquid' },
  { match: 'minecraft/sounds/fire/', outputDir: 'fire' },
  { match: 'minecraft/sounds/damage/', outputDir: 'damage' },
  { match: 'minecraft/sounds/music/', outputDir: 'music' },

  // Modern paths (1.7+) - block sounds
  { match: 'minecraft/sounds/block/grass/', outputDir: 'block/grass' },
  { match: 'minecraft/sounds/block/stone/', outputDir: 'block/stone' },
  { match: 'minecraft/sounds/block/gravel/', outputDir: 'block/gravel' },
  { match: 'minecraft/sounds/block/sand/', outputDir: 'block/sand' },
  { match: 'minecraft/sounds/block/wood/', outputDir: 'block/wood' },
  { match: 'minecraft/sounds/block/glass/', outputDir: 'block/glass' },
  { match: 'minecraft/sounds/block/cloth/', outputDir: 'block/cloth' },
  { match: 'minecraft/sounds/block/snow/', outputDir: 'block/snow' },
  { match: 'minecraft/sounds/block/ladder/', outputDir: 'block/ladder' },
  { match: 'minecraft/sounds/block/anvil/', outputDir: 'block/anvil' },
  { match: 'minecraft/sounds/block/chest/', outputDir: 'block/chest' },
  { match: 'minecraft/sounds/block/lever/', outputDir: 'block/lever' },
  { match: 'minecraft/sounds/block/piston/', outputDir: 'block/piston' },
  { match: 'minecraft/sounds/block/metal/', outputDir: 'block/metal' },
  { match: 'minecraft/sounds/block/lava/', outputDir: 'block/lava' },
  { match: 'minecraft/sounds/block/water/', outputDir: 'block/water' },
  { match: 'minecraft/sounds/block/fire/', outputDir: 'block/fire' },

  // Entity sounds
  { match: 'minecraft/sounds/entity/zombie/', outputDir: 'entity/zombie' },
  { match: 'minecraft/sounds/entity/skeleton/', outputDir: 'entity/skeleton' },
  { match: 'minecraft/sounds/entity/creeper/', outputDir: 'entity/creeper' },
  { match: 'minecraft/sounds/entity/spider/', outputDir: 'entity/spider' },
  { match: 'minecraft/sounds/entity/enderman/', outputDir: 'entity/enderman' },
  { match: 'minecraft/sounds/entity/cow/', outputDir: 'entity/cow' },
  { match: 'minecraft/sounds/entity/pig/', outputDir: 'entity/pig' },
  { match: 'minecraft/sounds/entity/sheep/', outputDir: 'entity/sheep' },
  { match: 'minecraft/sounds/entity/chicken/', outputDir: 'entity/chicken' },
  { match: 'minecraft/sounds/entity/player/', outputDir: 'entity/player' },
  { match: 'minecraft/sounds/entity/generic/', outputDir: 'entity/generic' },
  { match: 'minecraft/sounds/entity/experience_orb/', outputDir: 'entity/experience_orb' },
  { match: 'minecraft/sounds/entity/arrow/', outputDir: 'entity/arrow' },
  { match: 'minecraft/sounds/entity/item/', outputDir: 'entity/item' },
  { match: 'minecraft/sounds/entity/villager/', outputDir: 'entity/villager' },
  { match: 'minecraft/sounds/entity/wolf/', outputDir: 'entity/wolf' },

  // UI sounds
  { match: 'minecraft/sounds/ui/', outputDir: 'ui' },

  // Ambient
  { match: 'minecraft/sounds/ambient/', outputDir: 'ambient' },

  // Environment
  { match: 'minecraft/sounds/enchant/', outputDir: 'enchant' },
  { match: 'minecraft/sounds/item/', outputDir: 'item' },
];

function fetch(url) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        return fetch(res.headers.location).then(resolve).catch(reject);
      }
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => resolve(Buffer.concat(chunks)));
      res.on('error', reject);
    }).on('error', reject);
  });
}

function downloadFile(url, destPath) {
  return new Promise((resolve, reject) => {
    const dir = path.dirname(destPath);
    fs.mkdirSync(dir, { recursive: true });

    https.get(url, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        return downloadFile(res.headers.location, destPath).then(resolve).catch(reject);
      }
      if (res.statusCode !== 200) {
        reject(new Error(`HTTP ${res.statusCode} for ${url}`));
        return;
      }
      const file = fs.createWriteStream(destPath);
      res.pipe(file);
      file.on('finish', () => { file.close(); resolve(); });
      file.on('error', reject);
    }).on('error', reject);
  });
}

async function main() {
  console.log('Fetching asset index...');
  const indexData = JSON.parse(await fetch(ASSET_INDEX_URL));
  const objects = indexData.objects;

  // Filter sound files
  const soundEntries = [];
  for (const [assetPath, info] of Object.entries(objects)) {
    for (const filter of SOUND_FILTERS) {
      if (assetPath.startsWith(filter.match)) {
        const relativePath = assetPath.substring(filter.match.length);
        const outputPath = path.join(OUTPUT_DIR, filter.outputDir, relativePath);
        soundEntries.push({
          assetPath,
          hash: info.hash,
          size: info.size,
          outputPath,
          url: `${RESOURCE_BASE}/${info.hash.substring(0, 2)}/${info.hash}`
        });
        break;
      }
    }
  }

  console.log(`Found ${soundEntries.length} sound files to download.`);

  if (soundEntries.length === 0) {
    console.log('No matching sounds found. Listing all sound paths for debugging:');
    const allSounds = Object.keys(objects).filter(k => k.includes('sounds/'));
    allSounds.slice(0, 50).forEach(s => console.log('  ', s));
    console.log(`  ... (${allSounds.length} total sound entries)`);
    return;
  }

  // Download with concurrency limit
  const CONCURRENCY = 10;
  let downloaded = 0;
  let failed = 0;

  async function downloadBatch(entries) {
    for (const entry of entries) {
      // Skip if already downloaded
      if (fs.existsSync(entry.outputPath)) {
        downloaded++;
        continue;
      }

      try {
        await downloadFile(entry.url, entry.outputPath);
        downloaded++;
        if (downloaded % 25 === 0) {
          console.log(`  Downloaded ${downloaded}/${soundEntries.length}...`);
        }
      } catch (err) {
        failed++;
        console.error(`  Failed: ${entry.assetPath} - ${err.message}`);
      }
    }
  }

  // Split into chunks for concurrent downloading
  const chunks = [];
  const chunkSize = Math.ceil(soundEntries.length / CONCURRENCY);
  for (let i = 0; i < soundEntries.length; i += chunkSize) {
    chunks.push(soundEntries.slice(i, i + chunkSize));
  }

  console.log('Downloading sounds...');
  await Promise.all(chunks.map(chunk => downloadBatch(chunk)));

  console.log(`\nDone! Downloaded: ${downloaded}, Failed: ${failed}`);

  // Print summary by category
  const categories = {};
  for (const entry of soundEntries) {
    const rel = path.relative(OUTPUT_DIR, entry.outputPath);
    const cat = rel.split(path.sep)[0];
    categories[cat] = (categories[cat] || 0) + 1;
  }
  console.log('\nSounds by category:');
  for (const [cat, count] of Object.entries(categories).sort()) {
    console.log(`  ${cat}: ${count} files`);
  }
}

main().catch(console.error);
