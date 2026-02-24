function getRankByProbability() {
  const roll = Math.random() * 100;
  let acc = 0;
  for (const item of RANK_PROBABILITIES) {
    acc += item.chance;
    if (roll <= acc) return item.rank;
  }
  return 'N';
}

function normalizeHref(basePath, href) {
  if (!href || href.startsWith('?') || href.startsWith('#')) return null;
  if (href.startsWith('http://') || href.startsWith('https://')) return null;
  if (href.startsWith('../')) return null;
  if (href.startsWith('/')) return href;
  return `${basePath}${href}`;
}

function naturalSortPaths(paths) {
  return [...paths].sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
  );
}

function withCacheBust(path) {
  if (!path) return path;
  return `${path}${path.includes('?') ? '&' : '?'}${ASSET_CACHE_BUST}`;
}

function fitSpriteToSize(sprite, maxSize) {
  if (!sprite.texture || !sprite.texture.source || sprite.texture.source.length === 0) return;
  const source = sprite.texture.source[0];
  const srcW = source.width || sprite.width || 1;
  const srcH = source.height || sprite.height || 1;
  const scale = maxSize / Math.max(srcW, srcH);
  sprite.setScale(scale);
}

function applyCenteredRectHitArea(sprite) {
  const frame = sprite.frame;
  const rawW = frame?.realWidth || frame?.width || sprite.width || 64;
  const rawH = frame?.realHeight || frame?.height || sprite.height || 64;
  const hitW = Math.max(24, rawW * TOWER_CLICK_BOX_W_RATIO);
  const hitH = Math.max(28, rawH * TOWER_CLICK_BOX_H_RATIO);
  const hitX = (rawW - hitW) / 2;
  const hitY = (rawH - hitH) / 2 + rawH * TOWER_CLICK_BOX_Y_OFFSET_RATIO;
  sprite.setInteractive(new Phaser.Geom.Rectangle(hitX, hitY, hitW, hitH), Phaser.Geom.Rectangle.Contains);
}

function blendColor(colorA, colorB, t) {
  const aR = (colorA >> 16) & 0xff;
  const aG = (colorA >> 8) & 0xff;
  const aB = colorA & 0xff;
  const bR = (colorB >> 16) & 0xff;
  const bG = (colorB >> 8) & 0xff;
  const bB = colorB & 0xff;

  const r = Math.round(aR + (bR - aR) * t);
  const g = Math.round(aG + (bG - aG) * t);
  const b = Math.round(aB + (bB - aB) * t);
  return (r << 16) | (g << 8) | b;
}

function colorIntToHex(colorInt) {
  const safe = Number.isFinite(colorInt) ? colorInt : 0xffffff;
  return `#${(safe & 0xffffff).toString(16).padStart(6, '0')}`;
}

function colorIntToRgba(colorInt, alpha = 1) {
  const safe = Number.isFinite(colorInt) ? colorInt : 0xffffff;
  const r = (safe >> 16) & 0xff;
  const g = (safe >> 8) & 0xff;
  const b = safe & 0xff;
  return `rgba(${r}, ${g}, ${b}, ${Phaser.Math.Clamp(alpha, 0, 1)})`;
}

function normalizeStatProfile(input) {
  if (!input) return {};
  const out = {};
  if (Number.isFinite(input.attackPower)) out.attackPower = input.attackPower;
  if (Number.isFinite(input.attackSpeed)) out.attackSpeed = input.attackSpeed;
  if (Number.isFinite(input.upgradeWeight)) out.upgradeWeight = input.upgradeWeight;
  if (Number.isFinite(input.critDamageMultiplier)) out.critDamageMultiplier = input.critDamageMultiplier;
  if (Number.isFinite(input.critChance)) out.critChance = input.critChance;
  if (Number.isFinite(input.allDamageIncreasePercent)) out.allDamageIncreasePercent = input.allDamageIncreasePercent;
  if (Number.isFinite(input.range)) out.range = input.range;
  if (Array.isArray(input.skills)) out.skills = [...input.skills];
  return out;
}

function mergeStatProfiles(...profiles) {
  const merged = {};
  for (const profile of profiles) {
    if (!profile) continue;
    Object.assign(merged, normalizeStatProfile(profile));
  }
  if (!Array.isArray(merged.skills)) merged.skills = [];
  return merged;
}

async function loadUnitStatsConfig() {
  unitStatsConfig = JSON.parse(JSON.stringify(DEFAULT_UNIT_STATS_CONFIG));
  try {
    const response = await fetch('assets/unitImage/unit_stats.json', { cache: 'no-store' });
    if (!response.ok) return;
    const json = await response.json();
    const rankDefaults = {};
    for (const rank of Object.keys(DEFAULT_UNIT_STATS_CONFIG.rankDefaults)) {
      rankDefaults[rank] = mergeStatProfiles(
        DEFAULT_UNIT_STATS_CONFIG.rankDefaults[rank],
        json?.rankDefaults?.[rank]
      );
    }

    unitStatsConfig = {
      version: json?.version || DEFAULT_UNIT_STATS_CONFIG.version,
      defaults: mergeStatProfiles(DEFAULT_UNIT_STATS_CONFIG.defaults, json?.defaults),
      rankDefaults,
      units: json?.units || {},
      skills: json?.skills || {}
    };
  } catch (error) {
    // Fallback to defaults when the file is absent or malformed.
  }
}

async function crawlDirectory(rootPath) {
  const visited = new Set();
  const queue = [rootPath];
  const files = [];

  while (queue.length > 0) {
    const current = queue.shift();
    if (visited.has(current)) continue;
    visited.add(current);

    let html;
    try {
      const response = await fetch(current, { cache: 'no-store' });
      if (!response.ok) continue;
      html = await response.text();
    } catch (error) {
      continue;
    }

    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    const anchors = Array.from(doc.querySelectorAll('a'));

    for (const anchor of anchors) {
      const href = anchor.getAttribute('href');
      const resolved = normalizeHref(current, href);
      if (!resolved) continue;
      const lowered = resolved.toLowerCase();

      if (lowered.endsWith('/')) {
        queue.push(resolved);
      } else if (/\.(png|jpg|jpeg|webp)$/i.test(lowered)) {
        files.push(resolved);
      }
    }
  }

  return files;
}

async function discoverAssetManifest() {
  let files = [];
  try {
    const manifestResponse = await fetch('assets/asset-manifest.json', { cache: 'no-store' });
    if (manifestResponse.ok) {
      const manifestJson = await manifestResponse.json();
      const listed = Array.isArray(manifestJson) ? manifestJson : manifestJson?.files;
      if (Array.isArray(listed)) {
        files = listed
          .filter((p) => typeof p === 'string' && p.length > 0)
          .map((p) => p.replace(/\\/g, '/'))
          .filter((p) => /^assets\//i.test(p))
          .filter((p) => /\.(png|jpg|jpeg|webp)$/i.test(p));
      }
    }
  } catch (error) {
    // Fallback to directory crawl when manifest fetch fails.
  }

  if (files.length <= 0) {
    files = await crawlDirectory('assets/');
  }

  discoveredPngFiles = naturalSortPaths(files);
  discoveredPngSet = new Set(discoveredPngFiles.map((p) => p.toLowerCase()));
  const lowerFiles = files.map((path) => ({
    path,
    lower: path.toLowerCase()
  }));
  const isLegacyUnitLibraryPath = (lowerPath) =>
    lowerPath.includes('/unitimage/unitlibrary/') && !lowerPath.includes('/unitimage/unitlibrary_256/');

  assetManifest.towerIdle = naturalSortPaths(
    lowerFiles
      .filter((f) =>
        (f.lower.includes('/idle/') || f.lower.includes('/idel/')) &&
        !isLegacyUnitLibraryPath(f.lower) &&
        !f.lower.includes('/enemy') &&
        !f.lower.includes('/ssr/')
      )
      .map((f) => f.path)
  );
  assetManifest.towerAttack = naturalSortPaths(
    lowerFiles
      .filter((f) =>
        f.lower.includes('/attack/') &&
        !isLegacyUnitLibraryPath(f.lower) &&
        !f.lower.includes('/enemy') &&
        !f.lower.includes('/ssr/')
      )
      .map((f) => f.path)
  );
  assetManifest.towerSsrIdle = naturalSortPaths(
    lowerFiles
      .filter((f) =>
        f.lower.includes('/ssr/') &&
        !isLegacyUnitLibraryPath(f.lower) &&
        (f.lower.includes('/idle/') || f.lower.includes('/idel/'))
      )
      .map((f) => f.path)
  );
  assetManifest.towerSsrAttack = naturalSortPaths(
    lowerFiles
      .filter((f) =>
        f.lower.includes('/ssr/') &&
        !isLegacyUnitLibraryPath(f.lower) &&
        f.lower.includes('/attack/')
      )
      .map((f) => f.path)
  );
  const enemyWalkCandidates = lowerFiles.filter((f) => f.lower.includes('/enemy') && (f.lower.includes('/walk/') || /\/tile\d+\.(png|jpg|jpeg|webp)$/i.test(f.path)));
  const genericCandidates = enemyWalkCandidates.filter((f) => f.lower.includes('/genericunit/') || f.lower.includes('/generic/'));
  const eliteCandidates = enemyWalkCandidates.filter((f) => f.lower.includes('/elite/'));
  const enemyTileWalk = naturalSortPaths(
    enemyWalkCandidates.filter((f) => /\/tile\d+\.(png|jpg|jpeg|webp)$/i.test(f.path)).map((f) => f.path)
  );
  const enemyFallbackWalk = naturalSortPaths(enemyWalkCandidates.map((f) => f.path));
  const genericTileWalk = naturalSortPaths(
    genericCandidates.filter((f) => /\/tile\d+\.(png|jpg|jpeg|webp)$/i.test(f.path)).map((f) => f.path)
  );
  const eliteTileWalk = naturalSortPaths(
    eliteCandidates.filter((f) => /\/tile\d+\.(png|jpg|jpeg|webp)$/i.test(f.path)).map((f) => f.path)
  );

  assetManifest.enemyWalk = enemyTileWalk.length > 0 ? enemyTileWalk : enemyFallbackWalk;
  assetManifest.enemyGenericWalk = genericTileWalk.length > 0 ? genericTileWalk : naturalSortPaths(genericCandidates.map((f) => f.path));
  assetManifest.enemyEliteWalk = eliteTileWalk.length > 0 ? eliteTileWalk : naturalSortPaths(eliteCandidates.map((f) => f.path));

  if (assetManifest.towerIdle.length === 0 || assetManifest.towerAttack.length === 0 || assetManifest.enemyWalk.length === 0) {
    console.warn('Asset auto-discovery incomplete.', assetManifest);
  }
}

