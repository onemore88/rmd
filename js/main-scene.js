class MainScene extends Phaser.Scene {
  constructor() {
    super('MainScene');
    this.skillsEnabled = true;
    this.speedMultipliers = [1, 2, 3];
    this.speedIndex = 0;
    this.gameSpeed = 1;

    this.stage = 1;
    this.phase = PHASE.PREP;
    this.phaseTimeLeft = 30;
    this.phaseAccumulator = 0;
    this.gameTimeMs = 0;

    this.gold = 50;
    this.manaStones = 1000;
    this.enemies = [];
    this.towers = [];
    this.projectiles = [];
    this.elementEnhanceLevels = {
      fire: 0,
      ice: 0,
      wind: 0,
      earth: 0,
      light: 0,
      dark: 0
    };

    this.selectedTower = null;
    this.selectedTowers = [];
    this.selectedTowerIds = new Set();
    this.stateLocked = false;

    this.fightSpawnAccumulator = 0;
    this.fightElapsed = 0;
    this.fightSpawnedCount = 0;
    this.bossSpawned = false;
    this.totalSpawned = 0;
    this.totalKills = 0;
    this.stageKills = 0;
    this.lastDrawText = '아직 뽑기 기록이 없습니다.';
    this.activePopup = null;

    this.isSelecting = false;
    this.selectStart = null;
    this.selectionBox = null;
    this.selectionCircles = null;
    this.moveGuide = null;
    this.rangeGraphics = null;
    this.hitboxDebugGraphics = null;

    this.isGroupDragging = false;
    this.groupDragStart = null;
    this.groupStartPositions = [];
    this.groupCenterStart = null;
    this.groupPreviewSprites = [];
    this.lastTowerClickAt = 0;
    this.lastTowerClickId = null;

    this.commandHoldTimer = null;
    this.commandHoldData = null;
    this.commandPopupTarget = null;
    this.isSummoning = false;
    this.sellPreview = null;

    this.deckData = [];
    this.deckElements = new Set();
    this.deckRanks = new Set();
    this.deckSortMode = 'element';
    this.deckSortDirection = {
      element: 'asc',
      rank: 'asc'
    };
    this.deckIdleFrameMap = new Map();
    this.deckSummonByRank = new Map();
    this.unitAnimCache = new Map();
    this.unitAnimLoadPromises = new Map();
    this.deckIdleTimer = null;
    this.deckIdleTick = 0;
    this.deckRankFxTimer = null;
    this.deckRankFxCanvas = null;
    this.deckRankFxCtx = null;
    this.deckRankFxStep = 0;
    this.shopSelectedUnitId = null;
    this.statsTab = 'log';
    this.statsData = {
      summonLogs: [],
      resources: {
        gold: { gained: 0, spent: 0, gainedBy: {}, spentBy: {} },
        mana: { gained: 0, spent: 0, gainedBy: {}, spentBy: {} }
      },
      allies: {
        byRankElement: {},
        byUnit: {},
        totalSummoned: 0,
        totalPurchased: 0,
        totalSold: 0
      }
    };
    this.skillCutsceneAssetByUnit = {};
    this.skillCutsceneFrameCache = {};
    this.skillCutsceneSheetMetaByUnit = {};
    this.skillCutsceneImageByPath = {};
    this.skillCutsceneImagePromiseByPath = {};
    this.skillCutsceneResolvePromiseByUnit = {};
    this.skillCutsceneMetaByUnit = {
      '00650000001': {
        bgColor: 0xffd56a
      },
      '00550000001': {
        bgColor: 0x6ac8ff
      }
    };
    this.skillTooltipHoldTimer = null;
    this.skillTooltipPressItem = null;
    this.skillTooltipFloatingEl = null;
    this.transformSkillAnimCache = new Map();
    this.transformSkillLoadPromises = new Map();
    this.globalAllyBuffs = {
      stormDriveUntil: 0
    };
    this.bootReady = false;
  }

  preload() {
    bootLoading.setStatus('리소스 로드 중...');
    let loadErrorCount = 0;
    this.load.on('progress', (value) => {
      // 55%~95% 구간은 Phaser 리소스 로드 진행도에 대응.
      bootLoading.setProgress(0.55 + value * 0.4);
    });
    this.load.on('loaderror', () => {
      loadErrorCount += 1;
      bootLoading.setStatus(`리소스 로드 중... (오류 ${loadErrorCount})`);
    });
    this.load.once('complete', () => {
      bootLoading.setProgress(0.95);
      bootLoading.setStatus('화면 구성 중...');
    });

    assetManifest.towerIdle.forEach((path, i) => {
      this.load.image(`tower_idle_${i}`, withCacheBust(path));
    });
    assetManifest.towerAttack.forEach((path, i) => {
      this.load.image(`tower_attack_${i}`, withCacheBust(path));
    });
    assetManifest.towerSsrIdle.forEach((path, i) => {
      this.load.image(`tower_ssr_idle_${i}`, withCacheBust(path));
    });
    assetManifest.towerSsrAttack.forEach((path, i) => {
      this.load.image(`tower_ssr_attack_${i}`, withCacheBust(path));
    });
    assetManifest.enemyWalk.forEach((path, i) => {
      this.load.image(`enemy_walk_${i}`, withCacheBust(path));
    });
    (assetManifest.enemyGenericWalk || []).forEach((path, i) => {
      this.load.image(`enemy_generic_walk_${i}`, withCacheBust(path));
    });
    (assetManifest.enemyEliteWalk || []).forEach((path, i) => {
      this.load.image(`enemy_elite_walk_${i}`, withCacheBust(path));
    });
    this.load.image(
      'mana_gem_icon',
      withCacheBust('assets/UI/GUI Pro-FantsyRPG/Icon_ItemIcons/Shadow/64/icon_gem_0_purple.png')
    );
    this.load.image('map_garo', withCacheBust('assets/map/garo_map.jpeg'));

  }

  create() {
    this.computeMapRects();
    this.buildMapVisual();
    this.buildPath();
    this.createAnimations();
    this.createProjectileTextures();
    this.createImpactTextures();
    this.bindHud();
    this.applyGameSpeed(this.gameSpeed);
    this.initHudSafeAreaSync();
    this.initSelectionTools();
    this.startDeckRankBadgeEffects();
    this.updateHud();

    this.gameOverText = this.add.text(GAME_WIDTH / 2, GAME_HEIGHT / 2, '', {
      fontFamily: '"Black Ops One", "Black Han Sans", sans-serif',
      fontSize: '112px',
      color: '#ff2d2d',
      stroke: '#000000',
      strokeThickness: 12,
      align: 'center'
    }).setOrigin(0.5).setDepth(999).setVisible(false);

    this.restartButton = this.add.text(GAME_WIDTH / 2, (GAME_HEIGHT / 2) + 96, '재시작', {
      fontFamily: '"Black Han Sans", "Black Ops One", sans-serif',
      fontSize: '52px',
      color: '#ffffff',
      stroke: '#000000',
      strokeThickness: 8,
      backgroundColor: '#c52a2a',
      padding: { left: 22, right: 22, top: 10, bottom: 10 }
    })
      .setOrigin(0.5)
      .setDepth(1000)
      .setVisible(false)
      .setInteractive({ useHandCursor: true });
    this.restartButton.on('pointerdown', () => {
      window.location.reload();
    });

    this.noticeText = this.add.text(GAME_WIDTH / 2, GAME_HEIGHT / 2, '', {
      fontFamily: '"Black Han Sans", "Black Ops One", sans-serif',
      fontSize: '42px',
      color: '#ffffff',
      stroke: '#000000',
      strokeThickness: 8,
      align: 'center'
    }).setOrigin(0.5).setDepth(998).setVisible(false);
    this.noticeHideTimer = null;

    this.primeSkillCutsceneAssets();
    this.ensureDeckDataLoaded()
      .then(() => {
        this.updateHud();
      })
      .catch((error) => {
        console.error('Deck data load failed during boot.', error);
      })
      .finally(async () => {
        this.bootReady = true;
        bootLoading.setProgress(1);
        bootLoading.setStatus('준비 완료');
        await bootLoading.finish();
      });
  }

  async primeSkillCutsceneAssets() {
    await Promise.all([
      this.resolveSkillCutsceneAsset('00650000001'),
      this.resolveSkillCutsceneAsset('00550000001')
    ]);
  }

  async resolveSkillCutsceneAsset(unitCode) {
    if (!unitCode) return null;
    if (this.skillCutsceneAssetByUnit[unitCode]) return this.skillCutsceneAssetByUnit[unitCode] || null;
    if (this.skillCutsceneResolvePromiseByUnit[unitCode]) {
      return this.skillCutsceneResolvePromiseByUnit[unitCode];
    }
    this.skillCutsceneResolvePromiseByUnit[unitCode] = (async () => {
    const m = String(unitCode).match(/^(\d{3})(\d{3})(\d{5})$/);
    if (!m) return null;
    const [, rankCode, elementCode, serial] = m;
    const prefix = `assets/unitImage/unitLibrary_256/${rankCode}/${elementCode}/${serial}/cutScene/`.toLowerCase();
    const frames = naturalSortPaths(
      discoveredPngFiles.filter((p) => {
        const lower = p.toLowerCase();
        return lower.startsWith(prefix) && /\.(png|jpg|jpeg|webp)$/i.test(lower);
      })
    );
    if (frames.length <= 0) {
      this.skillCutsceneAssetByUnit[unitCode] = [];
      return [];
    }

    const spriteSheetWithCount = frames.find((p) => /sprite-sheet[\s_]*[\(_](\d+)[\)_]\.(png|jpg|jpeg|webp)$/i.test(p));
    if (spriteSheetWithCount) {
      const sm = spriteSheetWithCount.match(/sprite-sheet[\s_]*[\(_](\d+)[\)_]\.(png|jpg|jpeg|webp)$/i);
      const frameCount = Math.max(1, Number(sm?.[1] || 1));
      this.skillCutsceneSheetMetaByUnit[unitCode] = { path: spriteSheetWithCount, frameCount };
      await this.preloadCutsceneImages([spriteSheetWithCount]);
      this.skillCutsceneAssetByUnit[unitCode] = [spriteSheetWithCount];
      return this.skillCutsceneAssetByUnit[unitCode];
    }

    const spriteSheetSkillName = frames.find((p) => /(?:^|\/)skill\.(png|jpg|jpeg|webp)$/i.test(p.toLowerCase().replace(/\\/g, '/')));
    if (spriteSheetSkillName) {
      // skill.png는 컷신 스프라이트시트로 간주 (4행 6열 = 24프레임)
      this.skillCutsceneSheetMetaByUnit[unitCode] = { path: spriteSheetSkillName, frameCount: 24 };
      await this.preloadCutsceneImages([spriteSheetSkillName]);
      this.skillCutsceneAssetByUnit[unitCode] = [spriteSheetSkillName];
      return this.skillCutsceneAssetByUnit[unitCode];
    }

    await this.preloadCutsceneImages(frames);
    this.skillCutsceneAssetByUnit[unitCode] = frames;
    return frames;
    })().finally(() => {
      delete this.skillCutsceneResolvePromiseByUnit[unitCode];
    });
    return this.skillCutsceneResolvePromiseByUnit[unitCode];
  }

  async preloadCutsceneImages(paths) {
    if (!Array.isArray(paths) || paths.length <= 0) return [];
    const unique = Array.from(new Set(paths.filter((p) => typeof p === 'string' && p.length > 0)));
    return Promise.all(unique.map((path) => this.preloadCutsceneImage(path)));
  }

  preloadCutsceneImage(path) {
    if (!path) return Promise.resolve(null);
    if (this.skillCutsceneImageByPath[path]) return Promise.resolve(this.skillCutsceneImageByPath[path]);
    if (this.skillCutsceneImagePromiseByPath[path]) return this.skillCutsceneImagePromiseByPath[path];

    this.skillCutsceneImagePromiseByPath[path] = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        this.skillCutsceneImageByPath[path] = img;
        resolve(img);
      };
      img.onerror = () => resolve(null);
      img.src = withCacheBust(path);
    }).finally(() => {
      delete this.skillCutsceneImagePromiseByPath[path];
    });

    return this.skillCutsceneImagePromiseByPath[path];
  }

  getPreloadedCutsceneImage(path) {
    if (!path) return null;
    return this.skillCutsceneImageByPath[path] || null;
  }

  async sliceCutsceneSpriteSheet(path) {
    if (!path) return [];
    if (this.skillCutsceneFrameCache[path]) return this.skillCutsceneFrameCache[path];
    const m = path.match(/sprite-sheet[\s_]*[\(_](\d+)[\)_]\.(png|jpg|jpeg|webp)$/i);
    const expectedFrameCount = Math.max(1, Number(m?.[1] || 0));

    try {
      const frames = await new Promise((resolve) => {
        const onReady = (img) => {
          if (!img) {
            resolve([path]);
            return;
          }
          const buildGrid256 = () => {
            const tileSize = 256;
            const cols = Math.floor(img.width / tileSize);
            const rows = Math.floor(img.height / tileSize);
            if (cols <= 0 || rows <= 0) return [];
            const out = [];
            const total = rows * cols;
            const limit = expectedFrameCount > 0 ? Math.min(expectedFrameCount, total) : total;
            for (let i = 0; i < limit; i += 1) {
              const cx = i % cols;
              const cy = Math.floor(i / cols);
              const canvas = document.createElement('canvas');
              canvas.width = tileSize;
              canvas.height = tileSize;
              const ctx = canvas.getContext('2d');
              ctx.clearRect(0, 0, tileSize, tileSize);
              ctx.drawImage(
                img,
                cx * tileSize,
                cy * tileSize,
                tileSize,
                tileSize,
                0,
                0,
                tileSize,
                tileSize
              );
              out.push(canvas.toDataURL('image/png'));
            }
            return out;
          };

          const buildHorizontalN = () => {
            if (expectedFrameCount <= 1) return [];
            const fw = Math.floor(img.width / expectedFrameCount);
            const fh = img.height;
            if (fw <= 0 || fh <= 0) return [];
            const out = [];
            for (let i = 0; i < expectedFrameCount; i += 1) {
              const canvas = document.createElement('canvas');
              canvas.width = fw;
              canvas.height = fh;
              const ctx = canvas.getContext('2d');
              ctx.clearRect(0, 0, fw, fh);
              ctx.drawImage(img, i * fw, 0, fw, fh, 0, 0, fw, fh);
              out.push(canvas.toDataURL('image/png'));
            }
            return out;
          };

          let out = buildGrid256();
          if (out.length <= 1) {
            const h = buildHorizontalN();
            if (h.length > 1) out = h;
          }
          resolve(out.length > 0 ? out : [path]);
        };
        const cached = this.getPreloadedCutsceneImage(path);
        if (cached?.complete) {
          onReady(cached);
          return;
        }
        this.preloadCutsceneImage(path).then((img) => onReady(img));
      });
      this.skillCutsceneFrameCache[path] = frames;
      return frames;
    } catch (error) {
      this.skillCutsceneFrameCache[path] = [path];
      return [path];
    }
  }

  getCutsceneMetaForTower(tower) {
    const fallback = {
      bgColor: tower?.element === 'light' ? 0xffd56a : 0x8c6bff
    };
    if (!tower?.unitCode) return fallback;
    const byUnit = this.skillCutsceneMetaByUnit?.[tower.unitCode];
    if (!byUnit) return fallback;
    return {
      bgColor: Number.isFinite(byUnit.bgColor) ? byUnit.bgColor : fallback.bgColor
    };
  }

  createProjectileTextures() {
    const g = this.make.graphics({ x: 0, y: 0, add: false });
    const draw = (key, drawer, width = 32, height = 32) => {
      if (this.textures.exists(key)) return;
      g.clear();
      drawer(g);
      g.generateTexture(key, width, height);
    };

    draw('proj_fire', (ctx) => {
      ctx.fillStyle(0xff7a1a, 0.42);
      ctx.fillCircle(16, 16, 13);
      ctx.fillStyle(0xff4500, 0.95);
      ctx.fillTriangle(16, 4, 7, 22, 25, 22);
      ctx.fillStyle(0xffdc5a, 0.95);
      ctx.fillTriangle(16, 8, 11, 20, 21, 20);
      ctx.lineStyle(2, 0xffcc66, 0.95);
      ctx.strokeCircle(16, 16, 8);
    });

    draw('proj_ice', (ctx) => {
      ctx.fillStyle(0x77d7ff, 0.28);
      ctx.fillCircle(16, 16, 12);
      ctx.fillStyle(0x95f1ff, 0.95);
      ctx.fillPoints([
        new Phaser.Geom.Point(16, 4),
        new Phaser.Geom.Point(26, 16),
        new Phaser.Geom.Point(16, 28),
        new Phaser.Geom.Point(6, 16)
      ], true);
      ctx.lineStyle(2, 0xe8fcff, 0.95);
      ctx.strokeLineShape(new Phaser.Geom.Line(16, 7, 16, 25));
      ctx.strokeLineShape(new Phaser.Geom.Line(9, 16, 23, 16));
    });

    draw('proj_icicle', (ctx) => {
      ctx.fillStyle(0xcaf6ff, 0.24);
      ctx.fillTriangle(12, 2, 20, 2, 16, 46);
      ctx.fillStyle(0xa9ecff, 0.96);
      ctx.fillTriangle(13, 2, 19, 2, 16, 43);
      ctx.fillStyle(0xefffff, 0.88);
      ctx.fillTriangle(15, 4, 17, 4, 16, 35);
      ctx.lineStyle(1, 0x8bdfff, 0.95);
      ctx.strokeLineShape(new Phaser.Geom.Line(16, 5, 16, 42));
    }, 32, 48);

    draw('proj_wind', (ctx) => {
      ctx.lineStyle(3, 0x89ff9f, 0.9);
      ctx.strokeCircle(16, 16, 9);
      ctx.lineStyle(2, 0x50d46d, 0.95);
      ctx.strokeCircle(16, 16, 6);
      ctx.fillStyle(0x5cff86, 0.9);
      ctx.fillCircle(23, 16, 3);
      ctx.fillCircle(10, 22, 2);
    });

    draw('proj_earth', (ctx) => {
      ctx.fillStyle(0x7a4d24, 0.95);
      ctx.fillPoints([
        new Phaser.Geom.Point(8, 7),
        new Phaser.Geom.Point(22, 5),
        new Phaser.Geom.Point(28, 14),
        new Phaser.Geom.Point(24, 25),
        new Phaser.Geom.Point(10, 27),
        new Phaser.Geom.Point(5, 16)
      ], true);
      ctx.lineStyle(2, 0xb07b4b, 0.8);
      ctx.strokeLineShape(new Phaser.Geom.Line(10, 12, 22, 10));
      ctx.strokeLineShape(new Phaser.Geom.Line(9, 18, 23, 20));
    });

    draw('proj_light', (ctx) => {
      ctx.fillStyle(0xfff6a5, 0.4);
      ctx.fillCircle(16, 16, 13);
      ctx.fillStyle(0xffffd8, 1);
      ctx.fillCircle(16, 16, 8);
      ctx.lineStyle(2, 0xffee88, 0.95);
      ctx.strokeCircle(16, 16, 10);
      ctx.lineStyle(1, 0xffffff, 0.9);
      ctx.strokeLineShape(new Phaser.Geom.Line(16, 4, 16, 28));
      ctx.strokeLineShape(new Phaser.Geom.Line(4, 16, 28, 16));
    });

    draw('proj_dark', (ctx) => {
      ctx.fillStyle(0x8f56ff, 0.28);
      ctx.fillCircle(16, 16, 13);
      ctx.fillStyle(0x16101f, 1);
      ctx.fillCircle(16, 16, 8);
      ctx.lineStyle(2, 0x6c3dc2, 0.95);
      ctx.strokeCircle(16, 16, 10);
      ctx.fillStyle(0x4b2a85, 0.95);
      ctx.fillCircle(22, 11, 2);
      ctx.fillCircle(10, 22, 2);
    });

    draw('proj_neutral', (ctx) => {
      ctx.fillStyle(0xfff35c, 0.95);
      ctx.fillCircle(16, 16, 6);
      ctx.lineStyle(2, 0xffdb33, 0.9);
      ctx.strokeCircle(16, 16, 8);
    });

    draw('proj_laser_short', (ctx) => {
      const cy = 12;
      ctx.fillStyle(0xfff8d4, 0.24);
      ctx.fillRoundedRect(2, 3, 68, 18, 8);
      ctx.fillStyle(0xfff6a3, 0.92);
      ctx.fillRoundedRect(4, 8, 58, 8, 4);
      ctx.fillStyle(0xffffff, 0.96);
      ctx.fillRoundedRect(6, 10, 52, 4, 2);
      ctx.fillStyle(0xffef8a, 0.95);
      ctx.fillCircle(63, cy, 4);
      ctx.lineStyle(2, 0xfff1b3, 0.9);
      ctx.strokeRoundedRect(3, 7, 61, 10, 5);
    }, 72, 24);

    draw('passive_light_orb', (ctx) => {
      ctx.fillStyle(0xfff6b2, 0.35);
      ctx.fillCircle(16, 16, 13);
      ctx.fillStyle(0xfff3a0, 0.95);
      ctx.fillCircle(16, 16, 8);
      ctx.fillStyle(0xffffff, 0.95);
      ctx.fillCircle(14, 14, 3);
      ctx.lineStyle(2, 0xffe890, 0.9);
      ctx.strokeCircle(16, 16, 10);
    });

    g.destroy();
  }

  createImpactTextures() {
    const g = this.make.graphics({ x: 0, y: 0, add: false });
    const draw = (key, drawer) => {
      if (this.textures.exists(key)) return;
      g.clear();
      drawer(g);
      g.generateTexture(key, 48, 48);
    };

    draw('impact_fire', (ctx) => {
      ctx.fillStyle(0xff8a33, 0.26);
      ctx.fillCircle(24, 24, 18);
      ctx.fillStyle(0xff4d1a, 0.92);
      ctx.fillTriangle(24, 6, 14, 32, 34, 32);
      ctx.fillStyle(0xffd37a, 0.9);
      ctx.fillTriangle(24, 11, 18, 29, 30, 29);
      ctx.lineStyle(2, 0xffcc66, 0.9);
      ctx.strokeCircle(24, 24, 13);
    });

    draw('impact_ice', (ctx) => {
      ctx.fillStyle(0x9be9ff, 0.2);
      ctx.fillCircle(24, 24, 18);
      ctx.lineStyle(3, 0xbdf6ff, 0.95);
      ctx.strokeLineShape(new Phaser.Geom.Line(24, 7, 24, 41));
      ctx.strokeLineShape(new Phaser.Geom.Line(7, 24, 41, 24));
      ctx.lineStyle(2, 0xdffcff, 0.9);
      ctx.strokeLineShape(new Phaser.Geom.Line(13, 13, 35, 35));
      ctx.strokeLineShape(new Phaser.Geom.Line(13, 35, 35, 13));
    });

    draw('impact_wind', (ctx) => {
      ctx.lineStyle(3, 0x87ffac, 0.9);
      ctx.strokeCircle(24, 24, 15);
      ctx.lineStyle(2, 0x55dd7a, 0.9);
      ctx.strokeCircle(24, 24, 10);
      ctx.fillStyle(0x76ff9f, 0.9);
      ctx.fillCircle(36, 24, 3);
      ctx.fillCircle(14, 33, 2.5);
      ctx.fillCircle(22, 14, 2.5);
    });

    draw('impact_earth', (ctx) => {
      ctx.fillStyle(0x8c5b2e, 0.92);
      ctx.fillPoints([
        new Phaser.Geom.Point(10, 14),
        new Phaser.Geom.Point(22, 8),
        new Phaser.Geom.Point(37, 13),
        new Phaser.Geom.Point(40, 24),
        new Phaser.Geom.Point(30, 38),
        new Phaser.Geom.Point(16, 40),
        new Phaser.Geom.Point(8, 29)
      ], true);
      ctx.lineStyle(2, 0xb78453, 0.85);
      ctx.strokeLineShape(new Phaser.Geom.Line(14, 22, 34, 18));
      ctx.strokeLineShape(new Phaser.Geom.Line(12, 28, 32, 33));
    });

    draw('impact_light', (ctx) => {
      ctx.fillStyle(0xfff7b5, 0.3);
      ctx.fillCircle(24, 24, 19);
      ctx.fillStyle(0xffffff, 1);
      ctx.fillCircle(24, 24, 8);
      ctx.lineStyle(2, 0xfff1a8, 0.95);
      ctx.strokeCircle(24, 24, 14);
      ctx.lineStyle(2, 0xffffff, 0.95);
      ctx.strokeLineShape(new Phaser.Geom.Line(24, 6, 24, 42));
      ctx.strokeLineShape(new Phaser.Geom.Line(6, 24, 42, 24));
    });

    draw('impact_dark', (ctx) => {
      ctx.fillStyle(0x8d63ff, 0.22);
      ctx.fillCircle(24, 24, 19);
      ctx.fillStyle(0x171023, 0.96);
      ctx.fillCircle(24, 24, 11);
      ctx.lineStyle(2, 0x6a41bd, 0.95);
      ctx.strokeCircle(24, 24, 14);
      ctx.fillStyle(0x553195, 0.95);
      ctx.fillCircle(34, 16, 2.5);
      ctx.fillCircle(16, 34, 2.5);
    });

    draw('impact_neutral', (ctx) => {
      ctx.fillStyle(0xffdf66, 0.95);
      ctx.fillCircle(24, 24, 7);
      ctx.lineStyle(2, 0xffc947, 0.9);
      ctx.strokeCircle(24, 24, 12);
    });

    g.destroy();
  }

  computeMapRects() {
    const isLandscape = GAME_WIDTH >= GAME_HEIGHT;
    const fitScaleByViewport = Math.min(window.innerWidth / GAME_WIDTH, window.innerHeight / GAME_HEIGHT);
    const uiFinalScaleEstimate = Phaser.Math.Clamp(fitScaleByViewport * 1.35, 0.76, 1.35);
    const panelBaseWidth = Math.min(250, GAME_WIDTH * 0.24);
    const panelPad = 8;
    const sideReserve = Math.ceil(panelBaseWidth * uiFinalScaleEstimate) + panelPad * 2;
    const topReserve = Math.ceil(74 * uiFinalScaleEstimate) + 18;
    const bottomReserve = Math.ceil(8 * uiFinalScaleEstimate) + 12;
    const safeTop = isLandscape ? topReserve : 92;
    const safeBottom = isLandscape ? bottomReserve : 330;
    const safeSide = isLandscape ? sideReserve : 36;
    const availW = GAME_WIDTH - safeSide * 2 - 12;
    const availH = GAME_HEIGHT - safeTop - safeBottom - 12;
    const BASE_MAP_SIZE = 636;
    const growthScale = Phaser.Math.Clamp(Math.min(availW / BASE_MAP_SIZE, availH / BASE_MAP_SIZE), 1.2, 1.35);
    this.worldScale = growthScale;
    this.trackThickness = Math.round(TRACK_THICKNESS * growthScale);
    const mapSize = Math.max(320, Math.min(Math.round(BASE_MAP_SIZE * growthScale), availW, availH));
    const mapX = (GAME_WIDTH - mapSize) / 2;
    const mapY = (GAME_HEIGHT - mapSize) / 2;
    this.outerTrackRect = new Phaser.Geom.Rectangle(mapX, mapY, mapSize, mapSize);
    this.innerGrassRect = new Phaser.Geom.Rectangle(
      this.outerTrackRect.x + this.trackThickness,
      this.outerTrackRect.y + this.trackThickness,
      this.outerTrackRect.width - this.trackThickness * 2,
      this.outerTrackRect.height - this.trackThickness * 2
    );
  }

  buildMapVisual() {
    const mapBg = this.add.image(GAME_WIDTH * 0.5, GAME_HEIGHT * 0.5, 'map_garo');
    mapBg.setDisplaySize(GAME_WIDTH, GAME_HEIGHT);
    mapBg.setDepth(-6);
    this.mapBackground = mapBg;
  }

  buildPath() {
    const track = this.trackThickness || TRACK_THICKNESS;
    const left = this.outerTrackRect.x + track / 2;
    const right = this.outerTrackRect.right - track / 2;
    const top = this.outerTrackRect.y + track / 2;
    const bottom = this.outerTrackRect.bottom - track / 2;

    this.pathPoints = [
      new Phaser.Math.Vector2(right, top),
      new Phaser.Math.Vector2(left, top),
      new Phaser.Math.Vector2(left, bottom),
      new Phaser.Math.Vector2(right, bottom)
    ];
  }

  getWorldScale() {
    return this.worldScale || 1;
  }

  scaleUnitSize(baseSize) {
    return Math.round(baseSize * this.getWorldScale());
  }

  scaleEffectSize(baseScale) {
    return baseScale * this.getWorldScale();
  }

  getTowerCollisionRadius() {
    return Math.max(20, Math.round(TOWER_COLLISION_RADIUS * this.getWorldScale()));
  }

  getTowerMinDistance() {
    return this.getTowerCollisionRadius() * 2;
  }

  createAnimations() {
    const idleFrames = Array.from({ length: assetManifest.towerIdle.length }, (_, i) => ({ key: `tower_idle_${i}` }));
    const attackFrames = Array.from({ length: assetManifest.towerAttack.length }, (_, i) => ({ key: `tower_attack_${i}` }));
    const ssrIdleFrames = Array.from({ length: assetManifest.towerSsrIdle.length }, (_, i) => ({ key: `tower_ssr_idle_${i}` }));
    const ssrAttackFrames = Array.from({ length: assetManifest.towerSsrAttack.length }, (_, i) => ({ key: `tower_ssr_attack_${i}` }));
    const enemyFrames = Array.from({ length: assetManifest.enemyWalk.length }, (_, i) => ({ key: `enemy_walk_${i}` }));
    const enemyGenericFrames = Array.from({ length: (assetManifest.enemyGenericWalk || []).length }, (_, i) => ({ key: `enemy_generic_walk_${i}` }));
    const enemyEliteFrames = Array.from({ length: (assetManifest.enemyEliteWalk || []).length }, (_, i) => ({ key: `enemy_elite_walk_${i}` }));
    this.attackAnimFrameRate = 18;
    this.attackAnimBaseDurationMs = 0;
    this.ssrAttackAnimBaseDurationMs = 0;

    if (idleFrames.length > 0) {
      this.anims.create({
        key: 'tower_idle',
        frames: idleFrames,
        frameRate: 10,
        repeat: -1
      });
    }

    if (attackFrames.length > 0) {
      this.anims.create({
        key: 'tower_attack',
        frames: attackFrames,
        frameRate: this.attackAnimFrameRate,
        repeat: 0
      });
      this.attackAnimBaseDurationMs = (attackFrames.length / this.attackAnimFrameRate) * 1000;
    }

    if (ssrIdleFrames.length > 0) {
      this.anims.create({
        key: 'tower_ssr_idle',
        frames: ssrIdleFrames,
        frameRate: 10,
        repeat: -1
      });
    }

    if (ssrAttackFrames.length > 0) {
      this.anims.create({
        key: 'tower_ssr_attack',
        frames: ssrAttackFrames,
        frameRate: this.attackAnimFrameRate,
        repeat: 0
      });
      this.ssrAttackAnimBaseDurationMs = (ssrAttackFrames.length / this.attackAnimFrameRate) * 1000;
    }

    if (enemyFrames.length > 0) {
      this.anims.create({
        key: 'enemy_walk',
        frames: enemyFrames,
        frameRate: 10,
        repeat: -1
      });
    }
    if (enemyGenericFrames.length > 0) {
      this.anims.create({
        key: 'enemy_walk_generic',
        frames: enemyGenericFrames,
        frameRate: 10,
        repeat: -1
      });
    }
    if (enemyEliteFrames.length > 0) {
      this.anims.create({
        key: 'enemy_walk_elite',
        frames: enemyEliteFrames,
        frameRate: 10,
        repeat: -1
      });
    }
  }

  bindHud() {
    this.hud = {
      stage: document.getElementById('hud-stage'),
      phase: document.getElementById('hud-phase'),
      timer: document.getElementById('hud-timer'),
      gold: document.getElementById('hud-gold'),
      mana: document.getElementById('hud-mana'),
      enemies: document.getElementById('hud-enemies'),
      spawned: document.getElementById('hud-spawned'),
      kills: document.getElementById('hud-kills'),
      selected: document.getElementById('hud-selected'),
      selectedElement: document.getElementById('hud-selected-element'),
      selectedElementIcon: document.getElementById('hud-selected-element-icon'),
      selectedElementText: document.getElementById('hud-selected-element-text'),
      selectedStats: document.getElementById('hud-selected-stats'),
      skills: document.getElementById('hud-skills'),
      skillsList: document.getElementById('hud-skills-list'),
      leftBar: document.getElementById('hud-leftbar'),
      unitPanel: document.getElementById('hud-unit-panel'),
      enemyDetail: document.getElementById('hud-enemy-detail'),
      lastDraw: document.getElementById('hud-last-draw'),
      popupBackdrop: document.getElementById('popup-backdrop'),
      popupBattle: document.getElementById('popup-battle'),
      popupSell: document.getElementById('popup-sell'),
      popupEnhance: document.getElementById('popup-enhance'),
      popupRestartConfirm: document.getElementById('popup-restart-confirm'),
      drawBtn: document.getElementById('btn-draw'),
      sellBtn: document.getElementById('btn-sell'),
      upgradeBtn: document.getElementById('btn-upgrade'),
      readyBtn: document.getElementById('btn-ready'),
      openBattleBtn: document.getElementById('btn-open-battle'),
      closeUnitBtn: document.getElementById('btn-close-unit'),
      closeBattleBtn: document.getElementById('btn-close-battle'),
      closeSellBtn: document.getElementById('btn-close-sell'),
      closeEnhanceBtn: document.getElementById('btn-close-enhance'),
      cancelSellBtn: document.getElementById('btn-cancel-sell'),
      confirmSellBtn: document.getElementById('btn-confirm-sell'),
      sellSsrOption: document.getElementById('sell-ssr-option'),
      sellExcludeSsrCheck: document.getElementById('sell-exclude-ssr'),
      sellMessage: document.getElementById('hud-sell-message'),
      sellTotal: document.getElementById('hud-sell-total'),
      commandPopup: document.getElementById('command-popup'),
      commandMoveBtn: document.getElementById('btn-command-move'),
      settingsBtn: document.getElementById('btn-settings'),
      speedBtn: document.getElementById('btn-speed'),
      shopBtn: document.getElementById('btn-shop'),
      settingsPopup: document.getElementById('popup-settings'),
      closeSettingsBtn: document.getElementById('btn-close-settings'),
      deckViewBtn: document.getElementById('btn-deck-view'),
      statsViewBtn: document.getElementById('btn-stats-view'),
      exitBtn: document.getElementById('btn-exit'),
      closeRestartConfirmBtn: document.getElementById('btn-close-restart-confirm'),
      cancelRestartBtn: document.getElementById('btn-cancel-restart'),
      confirmRestartBtn: document.getElementById('btn-confirm-restart'),
      deckPopup: document.getElementById('popup-deck'),
      closeDeckBtn: document.getElementById('btn-close-deck'),
      statsPopup: document.getElementById('popup-stats'),
      closeStatsBtn: document.getElementById('btn-close-stats'),
      statsTabLogBtn: document.getElementById('btn-stats-tab-log'),
      statsTabResourceBtn: document.getElementById('btn-stats-tab-resource'),
      statsTabAlliesBtn: document.getElementById('btn-stats-tab-allies'),
      statsPaneLog: document.getElementById('stats-pane-log'),
      statsPaneResource: document.getElementById('stats-pane-resource'),
      statsPaneAllies: document.getElementById('stats-pane-allies'),
      statsLogList: document.getElementById('stats-log-list'),
      statsResourceView: document.getElementById('stats-resource-view'),
      statsAlliesView: document.getElementById('stats-allies-view'),
      rightWavePhase: document.getElementById('right-wave-phase'),
      rightWaveSpawned: document.getElementById('right-wave-spawned'),
      rightWaveKills: document.getElementById('right-wave-kills'),
      rightSelectedMain: document.getElementById('right-selected-main'),
      rightSelectedStats: document.getElementById('right-selected-stats'),
      shopPopup: document.getElementById('popup-shop'),
      closeShopBtn: document.getElementById('btn-close-shop'),
      shopGrid: document.getElementById('shop-grid'),
      shopEmpty: document.getElementById('shop-empty'),
      shopManaDisplay: document.getElementById('shop-mana-display'),
      shopDetailPopup: document.getElementById('popup-shop-detail'),
      closeShopDetailBtn: document.getElementById('btn-close-shop-detail'),
      cancelShopBuyBtn: document.getElementById('btn-cancel-shop-buy'),
      confirmShopBuyBtn: document.getElementById('btn-confirm-shop-buy'),
      shopDetailPreview: document.getElementById('shop-detail-preview'),
      shopDetailMain: document.getElementById('shop-detail-main'),
      shopDetailStats: document.getElementById('shop-detail-stats'),
      shopDetailSkills: document.getElementById('shop-detail-skills'),
      shopDetailPrice: document.getElementById('shop-detail-price'),
      deckFilterToggleBtn: document.getElementById('btn-toggle-deck-filter'),
      deckFilterPanel: document.getElementById('deck-filter-panel'),
      sortElementBtn: document.getElementById('btn-sort-element'),
      sortRankBtn: document.getElementById('btn-sort-rank'),
      resetElementFilterBtn: document.getElementById('btn-reset-element-filter'),
      resetRankFilterBtn: document.getElementById('btn-reset-rank-filter'),
      deckGrid: document.getElementById('deck-grid'),
      deckEmpty: document.getElementById('deck-empty'),
      deckElementBtns: Array.from(document.querySelectorAll('.deck-element-btn')),
      deckRankBtns: Array.from(document.querySelectorAll('.deck-rank-filter-btn')),
      enhanceLevelFire: document.getElementById('enhance-level-fire'),
      enhanceLevelIce: document.getElementById('enhance-level-ice'),
      enhanceLevelWind: document.getElementById('enhance-level-wind'),
      enhanceLevelEarth: document.getElementById('enhance-level-earth'),
      enhanceLevelLight: document.getElementById('enhance-level-light'),
      enhanceLevelDark: document.getElementById('enhance-level-dark'),
      enhanceRateFire: document.getElementById('enhance-rate-fire'),
      enhanceRateIce: document.getElementById('enhance-rate-ice'),
      enhanceRateWind: document.getElementById('enhance-rate-wind'),
      enhanceRateEarth: document.getElementById('enhance-rate-earth'),
      enhanceRateLight: document.getElementById('enhance-rate-light'),
      enhanceRateDark: document.getElementById('enhance-rate-dark'),
      enhanceBreakFire: document.getElementById('enhance-break-fire'),
      enhanceBreakIce: document.getElementById('enhance-break-ice'),
      enhanceBreakWind: document.getElementById('enhance-break-wind'),
      enhanceBreakEarth: document.getElementById('enhance-break-earth'),
      enhanceBreakLight: document.getElementById('enhance-break-light'),
      enhanceBreakDark: document.getElementById('enhance-break-dark'),
      enhanceCostFire: document.getElementById('enhance-cost-fire'),
      enhanceCostIce: document.getElementById('enhance-cost-ice'),
      enhanceCostWind: document.getElementById('enhance-cost-wind'),
      enhanceCostEarth: document.getElementById('enhance-cost-earth'),
      enhanceCostLight: document.getElementById('enhance-cost-light'),
      enhanceCostDark: document.getElementById('enhance-cost-dark'),
      enhanceBtnFire: document.getElementById('btn-enhance-fire'),
      enhanceBtnIce: document.getElementById('btn-enhance-ice'),
      enhanceBtnWind: document.getElementById('btn-enhance-wind'),
      enhanceBtnEarth: document.getElementById('btn-enhance-earth'),
      enhanceBtnLight: document.getElementById('btn-enhance-light'),
      enhanceBtnDark: document.getElementById('btn-enhance-dark')
    };

    this.hud.drawBtn.addEventListener('click', () => this.drawTower());
    this.hud.sellBtn.addEventListener('click', () => this.openSellPopup());
    this.hud.upgradeBtn.addEventListener('click', () => this.openEnhancePopup());
    this.hud.readyBtn.addEventListener('click', () => {
      if (this.phase === PHASE.PREP && !this.stateLocked) {
        this.startFight();
      }
    });
    if (this.hud.openBattleBtn) this.hud.openBattleBtn.addEventListener('click', () => this.openPopup('battle'));
    if (this.hud.closeUnitBtn) this.hud.closeUnitBtn.addEventListener('click', () => this.hideUnitPanel());
    if (this.hud.closeBattleBtn) this.hud.closeBattleBtn.addEventListener('click', () => this.closePopup());
    if (this.hud.closeSellBtn) this.hud.closeSellBtn.addEventListener('click', () => this.closePopup());
    if (this.hud.closeEnhanceBtn) this.hud.closeEnhanceBtn.addEventListener('click', () => this.closePopup());
    if (this.hud.cancelSellBtn) this.hud.cancelSellBtn.addEventListener('click', () => this.closePopup());
    if (this.hud.confirmSellBtn) this.hud.confirmSellBtn.addEventListener('click', () => this.confirmSellSelected());
    if (this.hud.sellExcludeSsrCheck) this.hud.sellExcludeSsrCheck.addEventListener('change', () => this.refreshSellPopup());
    if (this.hud.popupBackdrop) this.hud.popupBackdrop.addEventListener('click', () => this.closePopup());
    if (this.hud.enhanceBtnFire) this.hud.enhanceBtnFire.addEventListener('click', () => this.tryEnhanceElement('fire'));
    if (this.hud.enhanceBtnIce) this.hud.enhanceBtnIce.addEventListener('click', () => this.tryEnhanceElement('ice'));
    if (this.hud.enhanceBtnWind) this.hud.enhanceBtnWind.addEventListener('click', () => this.tryEnhanceElement('wind'));
    if (this.hud.enhanceBtnEarth) this.hud.enhanceBtnEarth.addEventListener('click', () => this.tryEnhanceElement('earth'));
    if (this.hud.enhanceBtnLight) this.hud.enhanceBtnLight.addEventListener('click', () => this.tryEnhanceElement('light'));
    if (this.hud.enhanceBtnDark) this.hud.enhanceBtnDark.addEventListener('click', () => this.tryEnhanceElement('dark'));
    if (this.hud.commandMoveBtn) this.hud.commandMoveBtn.addEventListener('click', () => this.executeMoveCommand());
    if (this.hud.shopBtn) {
      let openedAt = 0;
      const openShop = (event) => {
        if (event) {
          event.preventDefault();
          event.stopPropagation();
        }
        const now = performance.now();
        if (now - openedAt < 120) return;
        openedAt = now;
        this.openShopView();
      };
      this.hud.shopBtn.addEventListener('click', openShop);
      this.hud.shopBtn.addEventListener('pointerup', openShop);
    }
    if (this.hud.settingsBtn) this.hud.settingsBtn.addEventListener('click', () => this.toggleSettingsPopup());
    if (this.hud.speedBtn) this.hud.speedBtn.addEventListener('click', () => this.cycleGameSpeed());
    if (this.hud.closeSettingsBtn) this.hud.closeSettingsBtn.addEventListener('click', () => this.closeSettingsPopup());
    if (this.hud.deckViewBtn) this.hud.deckViewBtn.addEventListener('click', () => this.openDeckView());
    if (this.hud.statsViewBtn) this.hud.statsViewBtn.addEventListener('click', () => this.openStatsView());
    if (this.hud.exitBtn) this.hud.exitBtn.addEventListener('click', () => this.openRestartConfirmPopup());
    if (this.hud.closeRestartConfirmBtn) this.hud.closeRestartConfirmBtn.addEventListener('click', () => this.closePopup());
    if (this.hud.cancelRestartBtn) this.hud.cancelRestartBtn.addEventListener('click', () => this.closePopup());
    if (this.hud.confirmRestartBtn) this.hud.confirmRestartBtn.addEventListener('click', () => this.confirmRestartGame());
    if (this.hud.closeDeckBtn) this.hud.closeDeckBtn.addEventListener('click', () => this.closeDeckView());
    if (this.hud.closeStatsBtn) this.hud.closeStatsBtn.addEventListener('click', () => this.closeStatsView());
    if (this.hud.statsTabLogBtn) this.hud.statsTabLogBtn.addEventListener('click', () => this.switchStatsTab('log'));
    if (this.hud.statsTabResourceBtn) this.hud.statsTabResourceBtn.addEventListener('click', () => this.switchStatsTab('resource'));
    if (this.hud.statsTabAlliesBtn) this.hud.statsTabAlliesBtn.addEventListener('click', () => this.switchStatsTab('allies'));
    if (this.hud.closeShopBtn) this.hud.closeShopBtn.addEventListener('click', () => this.closeShopView());
    if (this.hud.closeShopDetailBtn) this.hud.closeShopDetailBtn.addEventListener('click', () => this.closeShopDetail());
    if (this.hud.cancelShopBuyBtn) this.hud.cancelShopBuyBtn.addEventListener('click', () => this.closeShopDetail());
    if (this.hud.confirmShopBuyBtn) this.hud.confirmShopBuyBtn.addEventListener('click', () => this.confirmShopBuy());
    if (this.hud.shopGrid) {
      const onShopPick = (event) => {
        const buyBtn = event.target.closest('.shop-buy-mini[data-shop-buy-id]');
        if (buyBtn) {
          event.preventDefault();
          event.stopPropagation();
          const unitId = buyBtn.getAttribute('data-shop-buy-id');
          if (unitId) this.openShopDetail(unitId);
          return;
        }
        const card = event.target.closest('.deck-card[data-shop-unit-id]');
        if (!card) return;
        event.preventDefault();
        const unitId = card.getAttribute('data-shop-unit-id');
        if (unitId) this.openShopDetail(unitId);
      };
      this.hud.shopGrid.addEventListener('pointerup', onShopPick);
      this.hud.shopGrid.addEventListener('click', onShopPick);
    }
    if (this.hud.deckFilterToggleBtn) {
      this.hud.deckFilterToggleBtn.addEventListener('click', () => {
        if (!this.hud.deckFilterPanel) return;
        const isHidden = this.hud.deckFilterPanel.classList.contains('hidden');
        this.hud.deckFilterPanel.classList.toggle('hidden', !isHidden);
        this.hud.deckFilterToggleBtn.classList.toggle('is-active', isHidden);
      });
    }
    if (this.hud.sortElementBtn) {
      this.hud.sortElementBtn.addEventListener('click', () => {
        if (this.deckSortMode === 'element') {
          this.deckSortDirection.element = this.deckSortDirection.element === 'asc' ? 'desc' : 'asc';
        } else {
          this.deckSortMode = 'element';
        }
        this.renderDeckView();
      });
    }
    if (this.hud.sortRankBtn) {
      this.hud.sortRankBtn.addEventListener('click', () => {
        if (this.deckSortMode === 'rank') {
          this.deckSortDirection.rank = this.deckSortDirection.rank === 'asc' ? 'desc' : 'asc';
        } else {
          this.deckSortMode = 'rank';
        }
        this.renderDeckView();
      });
    }
    if (this.hud.resetElementFilterBtn) {
      this.hud.resetElementFilterBtn.addEventListener('click', () => {
        this.deckElements.clear();
        this.renderDeckView();
      });
    }
    if (this.hud.resetRankFilterBtn) {
      this.hud.resetRankFilterBtn.addEventListener('click', () => {
        this.deckRanks.clear();
        this.renderDeckView();
      });
    }
    if (this.hud.deckElementBtns) {
      this.hud.deckElementBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          const element = btn.dataset.element || '';
          if (!element) return;
          if (this.deckElements.has(element)) {
            this.deckElements.delete(element);
          } else {
            this.deckElements.add(element);
          }
          this.renderDeckView();
        });
      });
    }
    if (this.hud.deckRankBtns) {
      this.hud.deckRankBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          const rank = btn.dataset.rank || '';
          if (!rank) return;
          if (this.deckRanks.has(rank)) {
            this.deckRanks.delete(rank);
          } else {
            this.deckRanks.add(rank);
          }
          this.renderDeckView();
        });
      });
    }
    window.addEventListener('pointerdown', (event) => {
      const popup = this.hud?.settingsPopup;
      const btn = this.hud?.settingsBtn;
      if (!popup || popup.classList.contains('hidden')) return;
      const target = event.target;
      if (popup.contains(target) || btn?.contains(target)) return;
      this.closeSettingsPopup();
    });
    window.addEventListener('pointerdown', (event) => {
      const popup = this.hud?.deckPopup;
      if (!popup || popup.classList.contains('hidden')) return;
      const panel = popup.querySelector('.deck-panel');
      if (!panel) return;
      if (!panel.contains(event.target)) this.closeDeckView();
    });
    this.refreshSpeedButton();
  }

  initHudSafeAreaSync() {
    const applySafeArea = () => {
      const root = document.getElementById('app-root');
      const canvas = this.game?.canvas;
      if (!root || !canvas) return;
      const rootRect = root.getBoundingClientRect();
      const rect = canvas.getBoundingClientRect();

      const vv = window.visualViewport;
      const vvInsetLeft = vv ? Math.max(0, vv.offsetLeft) : 0;
      const vvInsetTop = vv ? Math.max(0, vv.offsetTop) : 0;
      const vvInsetRight = vv ? Math.max(0, window.innerWidth - (vv.offsetLeft + vv.width)) : 0;
      const vvInsetBottom = vv ? Math.max(0, window.innerHeight - (vv.offsetTop + vv.height)) : 0;

      const insetLeft = vvInsetLeft;
      const insetRight = vvInsetRight;
      const insetTop = vvInsetTop;
      const insetBottom = vvInsetBottom;

      const canvasLeft = Math.max(0, rect.left - rootRect.left);
      const canvasTop = Math.max(0, rect.top - rootRect.top);
      const canvasRightGap = Math.max(0, rootRect.width - (canvasLeft + rect.width));
      const canvasBottomGap = Math.max(0, rootRect.height - (canvasTop + rect.height));

      const left = Math.max(canvasLeft, insetLeft);
      const top = Math.max(canvasTop, insetTop);
      const right = Math.max(canvasRightGap, insetRight);
      const bottom = Math.max(canvasBottomGap, insetBottom);
      const width = Math.max(0, rootRect.width - left - right);
      const height = Math.max(0, rootRect.height - top - bottom);

      root.style.setProperty('--safe-left', `${left}px`);
      root.style.setProperty('--safe-top', `${top}px`);
      root.style.setProperty('--safe-width', `${width}px`);
      root.style.setProperty('--safe-height', `${height}px`);
      root.style.setProperty('--safe-right', `${right}px`);
      root.style.setProperty('--safe-bottom', `${bottom}px`);

      const fitScale = Math.min(width / GAME_WIDTH, height / GAME_HEIGHT);
      const uiScale = Phaser.Math.Clamp(fitScale, 0.35, 1.1);
      const uiFinalScale = uiScale;
      root.style.setProperty('--ui-scale', `${uiScale}`);
      root.style.setProperty('--ui-final-scale', `${uiFinalScale}`);
    };

    applySafeArea();
    this.scale.on('resize', applySafeArea);
    window.addEventListener('resize', applySafeArea);
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', applySafeArea);
      window.visualViewport.addEventListener('scroll', applySafeArea);
    }
  }

  initSelectionTools() {
    this.selectionBox = this.add.graphics().setDepth(30);
    this.selectionCircles = this.add.graphics().setDepth(9);
    this.rangeGraphics = this.add.graphics().setDepth(8);
    this.moveGuide = this.add.graphics().setDepth(31);
    this.hitboxDebugGraphics = this.add.graphics().setDepth(32);

    this.input.on('pointerdown', (pointer, currentlyOver) => {
      if (this.stateLocked || this.isGroupDragging) return;
      this.hideCommandPopup();
      const overTower = (currentlyOver || []).some((go) => this.towers.some((t) => t.sprite === go));
      if (overTower) return;
      if (!this.pointInMap(pointer.worldX, pointer.worldY)) return;

      if (this.selectedTowers.length > 0) {
        this.commandHoldData = {
          x: pointer.worldX,
          y: pointer.worldY,
          moved: false
        };
        this.commandHoldTimer = setTimeout(() => {
          if (!this.commandHoldData || this.commandHoldData.moved) return;
          this.isSelecting = false;
          this.selectStart = null;
          this.selectionBox.clear();
          this.showCommandPopup(this.commandHoldData.x, this.commandHoldData.y);
        }, COMMAND_HOLD_MS);
      }

      this.isSelecting = true;
      this.selectStart = { x: pointer.worldX, y: pointer.worldY };
      this.updateSelectionBox(pointer.worldX, pointer.worldY);
    });

    this.input.on('pointermove', (pointer) => {
      if (this.commandHoldData) {
        const dx = pointer.worldX - this.commandHoldData.x;
        const dy = pointer.worldY - this.commandHoldData.y;
        if ((dx * dx + dy * dy) > (COMMAND_HOLD_MOVE_THRESHOLD * COMMAND_HOLD_MOVE_THRESHOLD)) {
          this.commandHoldData.moved = true;
          this.clearCommandHold();
        }
      }
      if (this.isSelecting && this.selectStart) {
        this.updateSelectionBox(pointer.worldX, pointer.worldY);
      }
      if (this.isGroupDragging) {
        this.updateGroupDrag(pointer);
      }
    });

    this.input.on('pointerup', (pointer) => {
      this.clearCommandHold();
      if (this.isSelecting && this.selectStart) {
        this.finishSelection(pointer.worldX, pointer.worldY);
      }
      if (this.isGroupDragging) {
        this.finishGroupDrag();
      }
    });
  }

  pointInInner(x, y) {
    return Phaser.Geom.Rectangle.Contains(this.innerGrassRect, x, y);
  }

  pointInMap(x, y) {
    return x >= 0 && x <= GAME_WIDTH && y >= 0 && y <= GAME_HEIGHT;
  }

  clearCommandHold() {
    if (this.commandHoldTimer) {
      clearTimeout(this.commandHoldTimer);
      this.commandHoldTimer = null;
    }
    this.commandHoldData = null;
  }

  worldToScreenPoint(worldX, worldY) {
    const canvas = this.game.canvas;
    const rect = canvas.getBoundingClientRect();
    const sx = rect.left + (worldX / GAME_WIDTH) * rect.width;
    const sy = rect.top + (worldY / GAME_HEIGHT) * rect.height;
    return { x: sx, y: sy };
  }

  showCommandPopup(worldX, worldY) {
    if (!this.hud.commandPopup || this.selectedTowers.length === 0) return;
    const pt = this.worldToScreenPoint(worldX, worldY);
    this.commandPopupTarget = { x: worldX, y: worldY };
    this.hud.commandPopup.classList.remove('hidden');
    this.hud.commandPopup.style.transform = 'translate(-50%, -120%)';

    const root = document.getElementById('app-root');
    const canvas = this.game?.canvas;
    if (!root || !canvas) {
      this.hud.commandPopup.style.left = `${Math.round(pt.x)}px`;
      this.hud.commandPopup.style.top = `${Math.round(pt.y)}px`;
      return;
    }

    const rootRect = root.getBoundingClientRect();
    const safeRect = canvas.getBoundingClientRect();
    const popupRect = this.hud.commandPopup.getBoundingClientRect();
    const margin = 8;

    let x = pt.x;
    let y = pt.y;
    const minX = (safeRect.left - rootRect.left) + popupRect.width / 2 + margin;
    const maxX = (safeRect.right - rootRect.left) - popupRect.width / 2 - margin;
    const minY = (safeRect.top - rootRect.top) + popupRect.height + margin;
    const maxY = (safeRect.bottom - rootRect.top) - margin;

    x = Phaser.Math.Clamp(x, minX, maxX);
    y = Phaser.Math.Clamp(y, minY, maxY);
    this.hud.commandPopup.style.left = `${Math.round(x)}px`;
    this.hud.commandPopup.style.top = `${Math.round(y)}px`;
  }

  hideCommandPopup() {
    this.commandPopupTarget = null;
    if (this.hud?.commandPopup) {
      this.hud.commandPopup.classList.add('hidden');
    }
  }

  toggleSettingsPopup() {
    if (!this.hud?.settingsPopup) return;
    if (this.hud.settingsPopup.classList.contains('hidden')) {
      this.hud.settingsPopup.classList.remove('hidden');
    } else {
      this.hud.settingsPopup.classList.add('hidden');
    }
  }

  closeSettingsPopup() {
    if (this.hud?.settingsPopup) this.hud.settingsPopup.classList.add('hidden');
  }

  getStatsRankColor(rank) {
    return colorIntToHex(RANK_META[rank]?.color || 0xffffff);
  }

  getStatsTimeLabel(timeMs) {
    const sec = Math.max(0, Math.floor((timeMs || 0) / 1000));
    const mm = String(Math.floor(sec / 60)).padStart(2, '0');
    const ss = String(sec % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  }

  getStatsResourceLabel(resourceKey) {
    if (resourceKey === 'gold') return '골드';
    if (resourceKey === 'mana') return '마정석';
    return resourceKey;
  }

  getStatsSourceLabel(sourceKey) {
    const labels = {
      summon_draw: '소환',
      enemy_kill: '적 처치',
      enemy_drop: '적 드랍',
      sell: '판매',
      shop_buy: '상점 구매',
      enhance: '강화'
    };
    return labels[sourceKey] || sourceKey;
  }

  recordResourceChange(resourceKey, amount, sourceKey) {
    if (!Number.isFinite(amount) || amount === 0) return;
    const bucket = this.statsData?.resources?.[resourceKey];
    if (!bucket) return;
    if (amount > 0) {
      bucket.gained += amount;
      bucket.gainedBy[sourceKey] = (bucket.gainedBy[sourceKey] || 0) + amount;
    } else {
      const spent = Math.abs(amount);
      bucket.spent += spent;
      bucket.spentBy[sourceKey] = (bucket.spentBy[sourceKey] || 0) + spent;
    }
    this.refreshStatsIfOpen();
  }

  getOrCreateAllyStatEntry(rank, element) {
    const key = `${rank}|${element}`;
    if (!this.statsData.allies.byRankElement[key]) {
      this.statsData.allies.byRankElement[key] = {
        rank,
        element,
        current: 0,
        summoned: 0,
        purchased: 0,
        sold: 0
      };
    }
    return this.statsData.allies.byRankElement[key];
  }

  getOrCreateUnitStatEntry(unitCode, rank, element) {
    if (!this.statsData.allies.byUnit[unitCode]) {
      this.statsData.allies.byUnit[unitCode] = {
        unitCode,
        rank,
        element,
        current: 0,
        summoned: 0,
        purchased: 0,
        sold: 0
      };
    }
    return this.statsData.allies.byUnit[unitCode];
  }

  recordAllySpawn(tower, sourceType = 'summon') {
    if (!tower) return;
    const rank = tower.rank || 'N';
    const element = tower.element || 'fire';
    const unitCode = tower.unitCode || 'UNKNOWN';
    const rankElementEntry = this.getOrCreateAllyStatEntry(rank, element);
    const unitEntry = this.getOrCreateUnitStatEntry(unitCode, rank, element);
    rankElementEntry.current += 1;
    unitEntry.current += 1;
    if (sourceType === 'purchase') {
      rankElementEntry.purchased += 1;
      unitEntry.purchased += 1;
      this.statsData.allies.totalPurchased += 1;
    } else {
      rankElementEntry.summoned += 1;
      unitEntry.summoned += 1;
      this.statsData.allies.totalSummoned += 1;
    }
    this.recordSummonLog(sourceType, unitCode, rank, element);
    this.refreshStatsIfOpen();
  }

  recordAllySold(tower) {
    if (!tower) return;
    const rank = tower.rank || 'N';
    const element = tower.element || 'fire';
    const unitCode = tower.unitCode || 'UNKNOWN';
    const rankElementEntry = this.getOrCreateAllyStatEntry(rank, element);
    const unitEntry = this.getOrCreateUnitStatEntry(unitCode, rank, element);
    rankElementEntry.current = Math.max(0, rankElementEntry.current - 1);
    unitEntry.current = Math.max(0, unitEntry.current - 1);
    rankElementEntry.sold += 1;
    unitEntry.sold += 1;
    this.statsData.allies.totalSold += 1;
    this.refreshStatsIfOpen();
  }

  recordSummonLog(type, unitCode, rank, element) {
    const action = type === 'purchase' ? '구매' : '소환';
    this.statsData.summonLogs.push({
      timeMs: this.gameTimeMs,
      stage: this.stage,
      action,
      unitCode,
      rank,
      element
    });
    if (this.statsData.summonLogs.length > 300) {
      this.statsData.summonLogs.shift();
    }
    this.refreshStatsIfOpen();
  }

  refreshStatsIfOpen() {
    if (!this.hud?.statsPopup) return;
    if (this.hud.statsPopup.classList.contains('hidden')) return;
    this.renderStatsView();
  }

  switchStatsTab(tab) {
    this.statsTab = tab;
    if (this.hud?.statsTabLogBtn) this.hud.statsTabLogBtn.classList.toggle('is-active', tab === 'log');
    if (this.hud?.statsTabResourceBtn) this.hud.statsTabResourceBtn.classList.toggle('is-active', tab === 'resource');
    if (this.hud?.statsTabAlliesBtn) this.hud.statsTabAlliesBtn.classList.toggle('is-active', tab === 'allies');
    if (this.hud?.statsPaneLog) this.hud.statsPaneLog.classList.toggle('hidden', tab !== 'log');
    if (this.hud?.statsPaneResource) this.hud.statsPaneResource.classList.toggle('hidden', tab !== 'resource');
    if (this.hud?.statsPaneAllies) this.hud.statsPaneAllies.classList.toggle('hidden', tab !== 'allies');
    this.renderStatsView();
  }

  renderStatsSummonLog() {
    if (!this.hud?.statsLogList) return;
    const logs = [...this.statsData.summonLogs].reverse();
    if (logs.length === 0) {
      this.hud.statsLogList.innerHTML = '<div class="stats-empty">아직 소환/구매 기록이 없습니다.</div>';
      return;
    }
    this.hud.statsLogList.innerHTML = logs.map((log) => {
      const elementLabel = ELEMENT_META[log.element]?.label || log.element;
      const rankColor = this.getStatsRankColor(log.rank);
      return `
        <div class="stats-row">
          <span class="stats-row-action ${log.action === '구매' ? 'is-buy' : ''}">${log.action}</span>
          <span>${log.unitCode} · ${elementLabel}</span>
          <span class="stats-rank-text" style="color:${rankColor}">${log.rank}</span>
          <span class="stats-row-meta">S${log.stage} · ${this.getStatsTimeLabel(log.timeMs)}</span>
        </div>
      `;
    }).join('');
  }

  renderStatsResource() {
    if (!this.hud?.statsResourceView) return;
    const renderOne = (resourceKey) => {
      const item = this.statsData.resources[resourceKey];
      const gainedLines = Object.entries(item.gainedBy).sort((a, b) => b[1] - a[1]);
      const spentLines = Object.entries(item.spentBy).sort((a, b) => b[1] - a[1]);
      const net = item.gained - item.spent;
      return `
        <div class="stats-resource-card">
          <div class="stats-resource-head">
            <span>${this.getStatsResourceLabel(resourceKey)}</span>
            <strong>${net >= 0 ? '+' : ''}${Math.floor(net)}</strong>
          </div>
          <div class="stats-resource-breakdown">
            <div class="stats-resource-line"><span>획득</span><strong>+${Math.floor(item.gained)}</strong></div>
            ${gainedLines.map(([k, v]) => `<div class="stats-resource-line"><span>- ${this.getStatsSourceLabel(k)}</span><span>+${Math.floor(v)}</span></div>`).join('') || '<div class="stats-resource-line"><span>- 내역 없음</span><span>+0</span></div>'}
            <div class="stats-resource-line"><span>사용</span><strong>-${Math.floor(item.spent)}</strong></div>
            ${spentLines.map(([k, v]) => `<div class="stats-resource-line"><span>- ${this.getStatsSourceLabel(k)}</span><span>-${Math.floor(v)}</span></div>`).join('') || '<div class="stats-resource-line"><span>- 내역 없음</span><span>-0</span></div>'}
          </div>
        </div>
      `;
    };
    this.hud.statsResourceView.innerHTML = `${renderOne('gold')}${renderOne('mana')}`;
  }

  renderStatsAllies() {
    if (!this.hud?.statsAlliesView) return;
    const rows = Object.values(this.statsData.allies.byRankElement).sort((a, b) => {
      const rankDiff = (RANK_SORT_ORDER[a.rank] || 99) - (RANK_SORT_ORDER[b.rank] || 99);
      if (rankDiff !== 0) return rankDiff;
      return (ELEMENT_SORT_ORDER[a.element] || 99) - (ELEMENT_SORT_ORDER[b.element] || 99);
    });
    const totalCurrent = rows.reduce((acc, row) => acc + row.current, 0);
    const totalSold = this.statsData.allies.totalSold;
    const totalSummoned = this.statsData.allies.totalSummoned;
    const totalPurchased = this.statsData.allies.totalPurchased;
    const table = rows.length === 0
      ? '<div class="stats-empty">집계된 아군 유닛이 없습니다.</div>'
      : `
      <table class="stats-table">
        <thead>
          <tr><th>등급</th><th>속성</th><th>보유</th><th>소환</th><th>구매</th><th>판매</th></tr>
        </thead>
        <tbody>
          ${rows.map((row) => `
            <tr>
              <td><span class="stats-rank-text" style="color:${this.getStatsRankColor(row.rank)}">${row.rank}</span></td>
              <td>${ELEMENT_META[row.element]?.label || row.element}</td>
              <td>${row.current}</td>
              <td>${row.summoned}</td>
              <td>${row.purchased}</td>
              <td>${row.sold}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>`;
    this.hud.statsAlliesView.innerHTML = `
      <div class="stats-allies-summary">
        <div class="stats-allies-chip">현재 보유<strong>${totalCurrent}</strong></div>
        <div class="stats-allies-chip">누적 소환<strong>${totalSummoned}</strong></div>
        <div class="stats-allies-chip">누적 구매<strong>${totalPurchased}</strong></div>
        <div class="stats-allies-chip">누적 판매<strong>${totalSold}</strong></div>
      </div>
      ${table}
    `;
  }

  renderStatsView() {
    this.renderStatsSummonLog();
    this.renderStatsResource();
    this.renderStatsAllies();
  }

  async openStatsView() {
    this.closeSettingsPopup();
    await this.ensureDeckDataLoaded();
    this.closeDeckView();
    this.closeShopView();
    if (this.hud?.statsPopup) this.hud.statsPopup.classList.remove('hidden');
    this.switchStatsTab(this.statsTab || 'log');
  }

  closeStatsView() {
    if (this.hud?.statsPopup) this.hud.statsPopup.classList.add('hidden');
  }

  async ensureDeckDataLoaded() {
    if (this.deckData.length > 0) return;
    const byUnitId = new Map();
    for (const path of discoveredPngFiles) {
      const match = path.match(/^assets\/unitImage\/unitLibrary_256\/(\d{3})\/(\d{3})\/(\d{5})\/(idle|attack|skill)\/[^/]+\.(png|jpg|jpeg|webp)$/i);
      if (!match) continue;
      const [, rankCode, elementCode, serial, animTypeRaw] = match;
      const rank = RANK_CODE_MAP[rankCode];
      const element = ELEMENT_CODE_MAP[elementCode];
      if (!rank || !element) continue;
      const unitId = `${rankCode}${elementCode}${serial}`;
      if (!byUnitId.has(unitId)) {
        byUnitId.set(unitId, {
          unitId,
          rank,
          element,
          preview: path,
          idleFrames: [],
          attackFrames: [],
          skillFrames: []
        });
      }
      const unit = byUnitId.get(unitId);
      const animType = animTypeRaw.toLowerCase();
      if (animType === 'idle') unit.idleFrames.push(path);
      if (animType === 'attack') unit.attackFrames.push(path);
      if (animType === 'skill') unit.skillFrames.push(path);
    }

    this.deckData = Array.from(byUnitId.values())
      .filter((item) => item.idleFrames.length > 0)
      .map((item) => {
        item.idleFrames = naturalSortPaths(item.idleFrames);
        item.attackFrames = naturalSortPaths(item.attackFrames);
        item.skillFrames = naturalSortPaths(item.skillFrames || []);
        const preview = item.idleFrames[0] || item.attackFrames[0];
        return { ...item, preview };
      });

    this.deckIdleFrameMap = new Map(this.deckData.map((item) => [item.unitId, item.idleFrames || [item.preview]]));
    this.rebuildDeckSummonPool();
  }

  rebuildDeckSummonPool() {
    this.deckSummonByRank = new Map();
    for (const unit of this.deckData) {
      if (!this.deckSummonByRank.has(unit.rank)) this.deckSummonByRank.set(unit.rank, []);
      this.deckSummonByRank.get(unit.rank).push(unit);
    }
  }

  getDeckUnitsByRank(rank) {
    return this.deckSummonByRank.get(rank) || [];
  }

  pickDeckUnitForSummon() {
    if (!this.deckData || this.deckData.length === 0) return null;
    const availableRankWeights = RANK_PROBABILITIES
      .map((item) => ({
        rank: item.rank,
        chance: item.chance,
        candidates: this.getDeckUnitsByRank(item.rank)
      }))
      .filter((item) => item.candidates.length > 0 && item.chance > 0);

    if (availableRankWeights.length === 0) return null;

    const totalChance = availableRankWeights.reduce((acc, item) => acc + item.chance, 0);
    let roll = Math.random() * totalChance;
    for (const item of availableRankWeights) {
      roll -= item.chance;
      if (roll <= 0) {
        return Phaser.Utils.Array.GetRandom(item.candidates);
      }
    }

    return Phaser.Utils.Array.GetRandom(availableRankWeights[availableRankWeights.length - 1].candidates);
  }

  getUnitFrameKey(unitId, animType, frameIndex) {
    return `unit_${unitId}_${animType}_${frameIndex}`;
  }

  async ensureUnitAnimationReady(unitData) {
    if (!unitData) return null;
    if (this.unitAnimCache.has(unitData.unitId)) return this.unitAnimCache.get(unitData.unitId);
    if (this.unitAnimLoadPromises.has(unitData.unitId)) return this.unitAnimLoadPromises.get(unitData.unitId);

    const promise = (async () => {
      const idleFrames = unitData.idleFrames || [];
      const attackFrames = unitData.attackFrames || [];
      const skillFrames = unitData.skillFrames || [];

      for (let i = 0; i < idleFrames.length; i += 1) {
        const key = this.getUnitFrameKey(unitData.unitId, 'idle', i);
        if (!this.textures.exists(key)) this.load.image(key, withCacheBust(idleFrames[i]));
      }
      for (let i = 0; i < attackFrames.length; i += 1) {
        const key = this.getUnitFrameKey(unitData.unitId, 'attack', i);
        if (!this.textures.exists(key)) this.load.image(key, withCacheBust(attackFrames[i]));
      }
      for (let i = 0; i < skillFrames.length; i += 1) {
        const key = this.getUnitFrameKey(unitData.unitId, 'skill', i);
        if (!this.textures.exists(key)) this.load.image(key, withCacheBust(skillFrames[i]));
      }

      if (this.load.list.size > 0) {
        await new Promise((resolve) => {
          this.load.once(Phaser.Loader.Events.COMPLETE, resolve);
          this.load.start();
        });
      }

      const idleAnimKey = `unit_idle_${unitData.unitId}`;
      if (!this.anims.exists(idleAnimKey)) {
        this.anims.create({
          key: idleAnimKey,
          frames: idleFrames.map((_, i) => ({ key: this.getUnitFrameKey(unitData.unitId, 'idle', i) })),
          frameRate: 10,
          repeat: -1
        });
      }

      let attackAnimKey = null;
      let attackAnimBaseDuration = 0;
      if (attackFrames.length > 0) {
        attackAnimKey = `unit_attack_${unitData.unitId}`;
        if (!this.anims.exists(attackAnimKey)) {
          this.anims.create({
            key: attackAnimKey,
            frames: attackFrames.map((_, i) => ({ key: this.getUnitFrameKey(unitData.unitId, 'attack', i) })),
            frameRate: this.attackAnimFrameRate,
            repeat: 0
          });
        }
        attackAnimBaseDuration = (attackFrames.length / this.attackAnimFrameRate) * 1000;
      }

      let skillAnimKey = null;
      let skillAnimBaseDuration = 0;
      if (skillFrames.length > 0) {
        skillAnimKey = `unit_skill_${unitData.unitId}`;
        const targetSkillDurationSec = 2.0;
        const skillFrameRate = Math.max(1, skillFrames.length / targetSkillDurationSec);
        if (!this.anims.exists(skillAnimKey)) {
          this.anims.create({
            key: skillAnimKey,
            frames: skillFrames.map((_, i) => ({ key: this.getUnitFrameKey(unitData.unitId, 'skill', i) })),
            frameRate: skillFrameRate,
            repeat: 0
          });
        }
        skillAnimBaseDuration = (skillFrames.length / skillFrameRate) * 1000;
      }

      const ready = {
        textureKey: this.getUnitFrameKey(unitData.unitId, 'idle', 0),
        idleAnimKey,
        attackAnimKey,
        attackAnimBaseDuration,
        skillAnimKey,
        skillAnimBaseDuration
      };
      this.unitAnimCache.set(unitData.unitId, ready);
      return ready;
    })();

    this.unitAnimLoadPromises.set(unitData.unitId, promise);
    try {
      return await promise;
    } finally {
      this.unitAnimLoadPromises.delete(unitData.unitId);
    }
  }

  renderDeckView() {
    if (!this.hud?.deckGrid || !this.hud?.deckEmpty) return;

    const selectedElements = this.deckElements;
    const selectedRanks = this.deckRanks;
    this.hud.deckElementBtns?.forEach((btn) => {
      const element = btn.dataset.element || '';
      btn.classList.toggle('is-active', selectedElements.has(element));
    });
    this.hud.deckRankBtns?.forEach((btn) => {
      const rank = btn.dataset.rank || '';
      const rankColor = RANK_META[rank]?.color ?? 0xffffff;
      btn.style.setProperty('--rank-filter-color', colorIntToHex(rankColor));
      btn.style.setProperty('--rank-filter-bg', colorIntToRgba(rankColor, 0.14));
      btn.style.setProperty('--rank-filter-border', colorIntToRgba(rankColor, 0.42));
      btn.style.setProperty('--rank-filter-active-bg', colorIntToRgba(rankColor, 0.34));
      btn.classList.toggle('is-active', selectedRanks.has(rank));
    });
    if (this.hud.sortElementBtn) {
      this.hud.sortElementBtn.classList.toggle('is-active', this.deckSortMode === 'element');
      this.hud.sortElementBtn.classList.toggle('sort-asc', this.deckSortDirection.element === 'asc');
      this.hud.sortElementBtn.classList.toggle('sort-desc', this.deckSortDirection.element === 'desc');
    }
    if (this.hud.sortRankBtn) {
      this.hud.sortRankBtn.classList.toggle('is-active', this.deckSortMode === 'rank');
      this.hud.sortRankBtn.classList.toggle('sort-asc', this.deckSortDirection.rank === 'asc');
      this.hud.sortRankBtn.classList.toggle('sort-desc', this.deckSortDirection.rank === 'desc');
    }

    let filtered = this.deckData;
    if (selectedElements.size > 0) {
      filtered = filtered.filter((item) => selectedElements.has(item.element));
    }
    if (selectedRanks.size > 0) {
      filtered = filtered.filter((item) => selectedRanks.has(item.rank));
    }
    const sorted = [...filtered].sort((a, b) => {
      if (this.deckSortMode === 'rank') {
        const rankDiff = (RANK_SORT_ORDER[a.rank] || 99) - (RANK_SORT_ORDER[b.rank] || 99);
        if (rankDiff !== 0) return rankDiff;
        const elementDiff = (ELEMENT_SORT_ORDER[a.element] || 99) - (ELEMENT_SORT_ORDER[b.element] || 99);
        if (elementDiff !== 0) return elementDiff;
      } else {
        const elementDiff = (ELEMENT_SORT_ORDER[a.element] || 99) - (ELEMENT_SORT_ORDER[b.element] || 99);
        if (elementDiff !== 0) return elementDiff;
        const rankDiff = (RANK_SORT_ORDER[a.rank] || 99) - (RANK_SORT_ORDER[b.rank] || 99);
        if (rankDiff !== 0) return rankDiff;
      }
      return a.unitId.localeCompare(b.unitId, undefined, { numeric: true, sensitivity: 'base' });
    });
    if (this.deckSortDirection[this.deckSortMode] === 'desc') {
      sorted.reverse();
    }
    this.hud.deckGrid.innerHTML = sorted.map((item) => `
      <div class="deck-card" style="--deck-bg-top:${DECK_ELEMENT_THEME[item.element]?.top || 'rgba(168, 60, 42, 0.86)'}; --deck-bg-bottom:${DECK_ELEMENT_THEME[item.element]?.bottom || 'rgba(120, 30, 18, 0.88)'}; --deck-rank-color:${colorIntToHex(RANK_META[item.rank]?.color || 0xffffff)};">
        <img class="${DECK_IDLE_ANIM_RANKS.has(item.rank) ? 'deck-preview-anim' : ''}" data-unit-id="${item.unitId}" src="${withCacheBust(item.preview)}" alt="${item.unitId}">
        <div class="deck-rank-badge ${item.rank === 'LR' ? 'deck-rank-badge-lrfx' : ''} ${item.rank === 'UR' ? 'deck-rank-badge-ur-alt' : ''}" ${item.rank === 'UR' ? 'id="deck-rank-ur-alt"' : ''}>${item.rank === 'UR' ? 'UR' : item.rank}</div>
      </div>
    `).join('');
    this.hud.deckEmpty.classList.toggle('hidden', sorted.length > 0);
    this.startDeckIdleAnimations();
  }

  async openDeckView() {
    this.closeSettingsPopup();
    this.closeStatsView();
    await this.ensureDeckDataLoaded();
    if (this.hud?.deckPopup) this.hud.deckPopup.classList.remove('hidden');
    this.renderDeckView();
  }

  closeDeckView() {
    if (this.hud?.deckPopup) this.hud.deckPopup.classList.add('hidden');
    if (this.hud?.deckFilterPanel) this.hud.deckFilterPanel.classList.add('hidden');
    if (this.hud?.deckFilterToggleBtn) this.hud.deckFilterToggleBtn.classList.remove('is-active');
    this.stopDeckIdleAnimations();
  }

  getShopPriceByRank(rank) {
    if (rank === 'SSR') return 100;
    if (rank === 'UR') return 300;
    if (rank === 'LR') return 500;
    return 0;
  }

  getShopSkillList(unit) {
    if (!unit) return [];
    const skillList = [];
    if (unit.unitId === '00650000001') {
      skillList.push({
        icon: 'assets/UI/user_icons/skills/sprite_7_21.png',
        text: '패시브: 5레벨당 구체 1개 추가 (최대 4개)'
      });
      skillList.push({
        icon: 'assets/UI/user_icons/skills/sprite_9_21.png',
        text: '액티브: 구체 6개 소환, 3분 유지 (쿨타임 5분)'
      });
    }
    if (unit.unitId === '00550000001') {
      skillList.push({
        icon: 'assets/UI/user_icons/skills/sprite_12_21.png',
        text: '액티브: 4방향 왕복 레이저 1회, 적 접촉 시 1000%'
      });
    }
    if (unit.unitId === '00620000001') {
      skillList.push({
        icon: 'assets/unitImage/unitLibrary_256/006/200/00001/skill_icon/sprite_11_40.png',
        text: '액티브: 용으로 변신, 5초간 맵 전체 눈보라 (1초마다 500%)'
      });
    }
    if (unit.unitId === '00610000001') {
      skillList.push({
        icon: 'assets/UI/user_icons/skills/sprite_15_15.png',
        text: '액티브: 변신 후 3초간 초대형 화염 레이저 (1초마다 3000%)'
      });
    }
    if (unit.unitId === '00560000001') {
      skillList.push({
        icon: 'assets/UI/user_icons/skills/sprite_2_35.png',
        text: '액티브: 변신 후 공격 자세 유지, 종료 시 원상복귀'
      });
    }
    if (unit.unitId === '00530000001') {
      skillList.push({
        icon: 'assets/UI/user_icons/skills/sprite_3_18.png',
        text: '액티브: 변신 후 5초간 토네이도 20회 강타 (500%)'
      });
    }
    if (unit.unitId === '00540000001') {
      skillList.push({
        icon: 'assets/UI/user_icons/skills/sprite_2_19.png',
        text: '액티브: 낙석 난타 후 보스 우선 거대 운석 단일 강타(1000%)'
      });
    }
    if (unit.unitId === '00510000001') {
      skillList.push({
        icon: 'assets/UI/user_icons/skills/sprite_15_102.png',
        text: '액티브: 파란 불꽃 흡수, 흡수량 비례 1분 공격력 증가'
      });
    }
    if (unit.unitId === '00520000001') {
      skillList.push({
        icon: 'assets/UI/user_icons/skills/sprite_14_20.png',
        text: '액티브: 10초간 서리 확산, 매초 100% 피해 + 이동속도 50% 감소'
      });
    }
    if (unit.unitId === '00640000001') {
      skillList.push({
        icon: 'assets/UI/user_icons/skills/sprite_11_33.png',
        text: '액티브: 대지 균열 전개, 전체 적에게 3000% 단발 피해'
      });
    }
    if (unit.unitId === '00630000001') {
      skillList.push({
        icon: 'assets/UI/user_icons/skills/sprite_11_31.png',
        text: '액티브: 초고속 난무 후 아군 15초간 공격력/공속 100% 증가'
      });
    }
    if (unit.unitId === '00660000001') {
      skillList.push({
        icon: 'assets/UI/user_icons/skills/sprite_13_36.png',
        text: '액티브: 블랙홀 생성, 모든 적 흡입 후 10000% 피해'
      });
    }
    return skillList;
  }

  getShopUnits() {
    const allowed = new Set(['SSR', 'UR', 'LR']);
    const shopRankOrder = { LR: 1, UR: 2, SSR: 3 };
    return this.deckData
      .filter((unit) => allowed.has(unit.rank))
      .sort((a, b) => {
        const rankDiff = (shopRankOrder[a.rank] || 99) - (shopRankOrder[b.rank] || 99);
        if (rankDiff !== 0) return rankDiff;
        const elementDiff = (ELEMENT_SORT_ORDER[a.element] || 99) - (ELEMENT_SORT_ORDER[b.element] || 99);
        if (elementDiff !== 0) return elementDiff;
        return a.unitId.localeCompare(b.unitId, undefined, { numeric: true, sensitivity: 'base' });
      });
  }

  renderShopView() {
    if (!this.hud?.shopGrid || !this.hud?.shopEmpty) return;
    const units = this.getShopUnits();
    if (this.hud.shopManaDisplay) this.hud.shopManaDisplay.textContent = `${Math.floor(this.manaStones)}`;
    this.hud.shopGrid.innerHTML = units.map((item) => {
      const price = this.getShopPriceByRank(item.rank);
      return `
      <div class="deck-card" data-shop-unit-id="${item.unitId}" style="--deck-bg-top:${DECK_ELEMENT_THEME[item.element]?.top || 'rgba(168, 60, 42, 0.86)'}; --deck-bg-bottom:${DECK_ELEMENT_THEME[item.element]?.bottom || 'rgba(120, 30, 18, 0.88)'}; --deck-rank-color:${colorIntToHex(RANK_META[item.rank]?.color || 0xffffff)};">
        <button type="button" class="shop-buy-mini" data-shop-buy-id="${item.unitId}">구매</button>
        <img src="${withCacheBust(item.preview)}" alt="${item.unitId}">
        <div class="deck-rank-badge ${item.rank === 'LR' ? 'deck-rank-badge-lrfx' : ''} ${item.rank === 'UR' ? 'deck-rank-badge-ur-alt' : ''}">${item.rank}</div>
        <div class="shop-price-badge"><img src="assets/UI/GUI Pro-FantsyRPG/Icon_ItemIcons/Shadow/64/icon_gem_0_purple.png" alt="마정석">${price}</div>
      </div>`;
    }).join('');
    this.hud.shopEmpty.classList.toggle('hidden', units.length > 0);
  }

  async openShopView() {
    this.closeSettingsPopup();
    this.closeStatsView();
    await this.ensureDeckDataLoaded();
    this.renderShopView();
    if (this.hud?.shopPopup) this.hud.shopPopup.classList.remove('hidden');
  }

  closeShopView() {
    if (this.hud?.shopPopup) this.hud.shopPopup.classList.add('hidden');
    this.closeShopDetail();
  }

  openShopDetail(unitId) {
    const unit = this.deckData.find((x) => x.unitId === unitId);
    if (!unit || !this.hud?.shopDetailPopup) return;
    const price = this.getShopPriceByRank(unit.rank);
    if (price <= 0) return;
    this.shopSelectedUnitId = unitId;

    const tempTower = {
      rank: unit.rank,
      element: unit.element,
      unitCode: unit.unitId,
      level: 0
    };
    const stats = this.getTowerStatProfile(tempTower);
    const dmg = Math.round(this.getTowerDamage(tempTower));
    const rankLabel = RANK_META[unit.rank]?.label || unit.rank;
    const elementLabel = ELEMENT_META[unit.element]?.label || unit.element;
    if (this.hud.shopDetailPreview) this.hud.shopDetailPreview.src = withCacheBust(unit.preview);
    if (this.hud.shopDetailMain) this.hud.shopDetailMain.textContent = `${rankLabel} / ${elementLabel} / ${unit.unitId}`;
    if (this.hud.shopDetailStats) {
      this.hud.shopDetailStats.textContent = `공격력 ${dmg} | 공속 ${stats.attackSpeed.toFixed(2)} | 치확 ${(stats.critChance * 100).toFixed(1)}% | 사거리 ${stats.range}`;
    }
    if (this.hud.shopDetailSkills) {
      const skills = this.getShopSkillList(unit);
      if (skills.length === 0) {
        this.hud.shopDetailSkills.innerHTML = '<div class="shop-detail-skill">스킬: 없음</div>';
      } else {
        this.hud.shopDetailSkills.innerHTML = skills
          .map((s) => `<div class="shop-detail-skill"><img src="${s.icon}" alt="스킬 아이콘"><span>${s.text}</span></div>`)
          .join('');
      }
    }
    if (this.hud.shopDetailPrice) this.hud.shopDetailPrice.textContent = `${price}`;
    if (this.hud.confirmShopBuyBtn) this.hud.confirmShopBuyBtn.disabled = this.manaStones < price;
    this.hud.shopDetailPopup.style.display = 'block';
    this.hud.shopDetailPopup.classList.remove('hidden');
  }

  closeShopDetail() {
    this.shopSelectedUnitId = null;
    if (this.hud?.shopDetailPopup) {
      this.hud.shopDetailPopup.classList.add('hidden');
      this.hud.shopDetailPopup.style.display = '';
    }
  }

  async summonSpecificUnit(picked, sourceType = 'summon') {
    if (!picked) return false;
    const animReady = await this.ensureUnitAnimationReady(picked);
    if (!animReady || !this.textures.exists(animReady.textureKey)) {
      this.showCenterNotice('덱 데이터 로딩에 실패했습니다.');
      return false;
    }

    const rank = picked.rank;
    const element = picked.element;
    const idleAnimKey = animReady.idleAnimKey;
    const attackAnimKey = animReady.attackAnimKey;
    const skillAnimKey = animReady.skillAnimKey || null;
    const textureKey = animReady.textureKey;
    const startX = this.innerGrassRect.centerX;
    const startY = this.innerGrassRect.centerY;
    const clamped = this.clampToInner(startX, startY, 32);
    const sprite = this.add.sprite(clamped.x, clamped.y, textureKey);
    sprite.setDepth(10);
    fitSpriteToSize(sprite, this.scaleUnitSize(UNIT_DISPLAY.tower));
    applyCenteredRectHitArea(sprite);
    sprite.setFlipX(!TOWER_DEFAULT_FACING_RIGHT);
    if (this.anims.exists(idleAnimKey)) sprite.play(idleAnimKey);

    const tower = {
      id: Phaser.Utils.String.UUID(),
      sprite,
      baseScale: sprite.scaleX,
      rank,
      level: 0,
      kills: 0,
      damageDone: 0,
      nextShotAt: 0,
      attackAnimOverrideKey: null,
      lastValidPos: { x: clamped.x, y: clamped.y },
      idleAnimKey,
      attackAnimKey,
      skillAnimKey,
      attackAnimBaseDuration: animReady.attackAnimBaseDuration || 0,
      skillAnimBaseDuration: animReady.skillAnimBaseDuration || 0,
      unitCode: picked.unitId,
      element,
      skills: [],
      skillState: {},
      pointerDownAt: 0,
      dragUnlocked: false,
      holdConfirmed: false,
      isDragging: false,
      holdTimer: null,
      isGroupAnchor: false,
      justDragged: false,
      pendingCollapseMulti: false,
      isSkillLocked: false,
      passiveLightOrbs: []
    };
    tower.skills = this.getTowerStatProfile(tower).skills || [];

    const clearTowerHoldTimer = () => {
      if (tower.holdTimer) {
        clearTimeout(tower.holdTimer);
        tower.holdTimer = null;
      }
    };

    sprite.on('pointerdown', () => {
      tower.pointerDownAt = this.time.now;
      tower.dragUnlocked = false;
      tower.holdConfirmed = false;
      tower.isDragging = false;
      tower.isGroupAnchor = false;
      tower.pendingCollapseMulti = false;
      if (this.selectedTowers.length > 1 && this.isTowerSelected(tower)) {
        tower.pendingCollapseMulti = true;
        this.selectedTower = tower;
        this.updateHud();
      } else {
        this.selectTower(tower);
      }
      clearTowerHoldTimer();
      tower.holdTimer = setTimeout(() => {
        if (!tower.sprite?.active || this.stateLocked) return;
        tower.holdConfirmed = true;
        tower.dragUnlocked = true;
        if (!this.isTowerSelected(tower)) this.selectTower(tower);
      }, TOWER_DRAG_HOLD_MS);
    });
    sprite.on('pointerup', () => {
      if (tower.justDragged) {
        tower.justDragged = false;
        clearTowerHoldTimer();
        tower.holdConfirmed = false;
        tower.dragUnlocked = false;
        tower.isDragging = false;
        tower.isGroupAnchor = false;
        tower.pendingCollapseMulti = false;
        return;
      }
      const now = this.time.now;
      const heldMs = now - tower.pointerDownAt;
      if (!tower.isDragging && heldMs < TOWER_DRAG_HOLD_MS) {
        const isDoubleClick = this.lastTowerClickId === tower.id && (now - this.lastTowerClickAt) <= TOWER_DOUBLE_CLICK_MS;
        if (isDoubleClick) {
          this.selectTowersByRank(tower.rank, tower);
          this.lastTowerClickId = null;
          this.lastTowerClickAt = 0;
        } else {
          if (tower.pendingCollapseMulti) this.selectTower(tower);
          this.lastTowerClickId = tower.id;
          this.lastTowerClickAt = now;
        }
      }
      clearTowerHoldTimer();
      tower.holdConfirmed = false;
      tower.dragUnlocked = false;
      tower.isDragging = false;
      tower.isGroupAnchor = false;
      tower.pendingCollapseMulti = false;
    });
    sprite.on('dragstart', (pointer) => {
      const heldMs = this.time.now - tower.pointerDownAt;
      if (!tower.holdConfirmed && heldMs >= TOWER_DRAG_HOLD_MS) {
        tower.holdConfirmed = true;
        tower.dragUnlocked = true;
        if (!this.isTowerSelected(tower)) this.selectTower(tower);
      }
      if (!tower.holdConfirmed) {
        tower.isDragging = false;
        return;
      }
      tower.isDragging = true;
      tower.isGroupAnchor = true;
      if (!this.isTowerSelected(tower)) this.selectTower(tower);
      this.startGroupDrag(pointer);
    });
    sprite.on('drag', (pointer) => {
      if (this.isGroupDragging) {
        if (tower.isGroupAnchor) this.updateGroupDrag(pointer);
      }
    });
    sprite.on('dragend', () => {
      clearTowerHoldTimer();
      if (!tower.isDragging) {
        tower.holdConfirmed = false;
        tower.dragUnlocked = false;
        return;
      }
      tower.justDragged = true;
      tower.dragUnlocked = false;
      tower.holdConfirmed = false;
      if (this.isGroupDragging && tower.isGroupAnchor) this.finishGroupDrag();
      tower.isDragging = false;
      tower.isGroupAnchor = false;
      tower.pendingCollapseMulti = false;
    });
    this.input.setDraggable(sprite);
    this.towers.push(tower);
    this.setSelectedTowers([], null);
    this.applyTowerTint(tower);
    this.recordAllySpawn(tower, sourceType);
    this.updateHud();
    return true;
  }

  async confirmShopBuy() {
    if (!this.shopSelectedUnitId || this.stateLocked) return;
    const picked = this.deckData.find((x) => x.unitId === this.shopSelectedUnitId);
    if (!picked) return;
    const price = this.getShopPriceByRank(picked.rank);
    if (price <= 0) return;
    if (this.towers.length >= MAX_TOWERS) {
      this.showCenterNotice('더이상 소환할수없습니다.\n유닛을 판매하세요.');
      return;
    }
    if (this.manaStones < price) {
      this.showCenterNotice('마정석이 부족합니다.');
      return;
    }
    this.manaStones -= price;
    this.recordResourceChange('mana', -price, 'shop_buy');
    const ok = await this.summonSpecificUnit(picked, 'purchase');
    if (ok) {
      this.lastDrawText = `상점 구매: ${picked.rank} ${ELEMENT_META[picked.element]?.label || picked.element}`;
      this.showCenterNotice(`구매 완료\n${picked.rank} ${ELEMENT_META[picked.element]?.label || picked.element}`);
      this.closeShopDetail();
      this.renderShopView();
      this.updateHud();
    }
  }

  startDeckIdleAnimations() {
    this.stopDeckIdleAnimations();
    if (!this.hud?.deckPopup) return;
    const animImgs = Array.from(this.hud.deckPopup.querySelectorAll('img.deck-preview-anim'));
    if (animImgs.length === 0) return;

    this.deckIdleTick = 0;
    this.deckIdleTimer = setInterval(() => {
      this.deckIdleTick += 1;
      for (const img of animImgs) {
        const unitId = img.dataset.unitId;
        if (!unitId) continue;
        const frames = this.deckIdleFrameMap.get(unitId);
        if (!frames || frames.length <= 1) continue;
        img.src = withCacheBust(frames[this.deckIdleTick % frames.length]);
      }
    }, 110);
    this.startDeckRankBadgeEffects();
  }

  stopDeckIdleAnimations() {
    if (this.deckIdleTimer) {
      clearInterval(this.deckIdleTimer);
      this.deckIdleTimer = null;
    }
  }

  startDeckRankBadgeEffects() {
    // UI rule (ui-rules.json): LR ?띿뒪?몃뒗 諛섎뱶??罹붾쾭??湲곕컲 臾댁?媛?洹몃씪?붿뼵?몃? ?ъ슜?쒕떎.
    this.stopDeckRankBadgeEffects();
    const root = document.getElementById('app-root') || document;

    if (!this.deckRankFxCanvas) {
      this.deckRankFxCanvas = document.createElement('canvas');
      this.deckRankFxCanvas.width = 180;
      this.deckRankFxCanvas.height = 52;
      this.deckRankFxCtx = this.deckRankFxCanvas.getContext('2d');
    }
    const drawFrame = () => {
      const ctx = this.deckRankFxCtx;
      const canvas = this.deckRankFxCanvas;
      if (!ctx || !canvas) return;
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      const grad = ctx.createLinearGradient(0, 0, w, 0);
      for (let i = 0; i <= 10; i += 1) {
        const hue = (((i / 10) + this.deckRankFxStep * 0.04) % 1) * 360;
        grad.addColorStop(i / 10, `hsl(${hue}, 100%, 58%)`);
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      const dataUrl = canvas.toDataURL('image/png');
      const targets = Array.from(root.querySelectorAll('.deck-rank-badge-lrfx, .hud-rank-lrfx'));
      for (const el of targets) {
        if (!el.isConnected) continue;
        el.style.backgroundImage = `url("${dataUrl}")`;
      }

      this.deckRankFxStep += 1;
    };

    drawFrame();
    this.deckRankFxTimer = setInterval(drawFrame, 33);
  }

  stopDeckRankBadgeEffects() {
    if (this.deckRankFxTimer) {
      clearInterval(this.deckRankFxTimer);
      this.deckRankFxTimer = null;
    }
    const root = document.getElementById('app-root') || document;
    if (root) {
      const targets = root.querySelectorAll('.deck-rank-badge-lrfx, .hud-rank-lrfx');
      targets.forEach((el) => {
        el.style.backgroundImage = '';
      });
    }
    this.initSkillTooltipInteractions();
  }

  initSkillTooltipInteractions() {
    if (!this.hud?.skillsList) return;
    const list = this.hud.skillsList;

    const clearHold = () => {
      if (this.skillTooltipHoldTimer) {
        clearTimeout(this.skillTooltipHoldTimer);
        this.skillTooltipHoldTimer = null;
      }
    };

    const hide = () => {
      clearHold();
      this.skillTooltipPressItem = null;
      this.hideSkillTooltipFloating();
    };

    list.addEventListener('pointerdown', (event) => {
      const item = event.target.closest('.unit-skill-item');
      if (!item || !list.contains(item)) return;
      clearHold();
      this.skillTooltipPressItem = item;
      this.skillTooltipHoldTimer = setTimeout(() => {
        if (this.skillTooltipPressItem === item) {
          this.showSkillTooltipFloating(item);
        }
      }, 260);
    });
    list.addEventListener('pointerup', hide);
    list.addEventListener('pointercancel', hide);
    list.addEventListener('pointerleave', hide);
  }

  showSkillTooltipFloating(item) {
    if (!item?.isConnected) return;
    const html = item.getAttribute('data-tooltip-html') || '';
    const text = item.getAttribute('data-tooltip') || '';
    if (!html && !text) return;
    const root = document.getElementById('app-root');
    if (!root) return;
    if (!this.skillTooltipFloatingEl) {
      const el = document.createElement('div');
      el.className = 'unit-skill-tooltip-floating';
      this.skillTooltipFloatingEl = el;
    }
    const el = this.skillTooltipFloatingEl;
    if (html) {
      el.innerHTML = html;
    } else {
      el.textContent = text;
    }
    if (!el.parentElement) root.appendChild(el);

    const rootRect = root.getBoundingClientRect();
    const itemRect = item.getBoundingClientRect();
    const bubbleRect = el.getBoundingClientRect();
    let x = itemRect.left - rootRect.left + (itemRect.width / 2) - (bubbleRect.width / 2);
    let y = itemRect.top - rootRect.top - bubbleRect.height - 8;
    const pad = 8;
    const canvasRect = this.game?.canvas?.getBoundingClientRect?.();
    const clampLeft = canvasRect ? (canvasRect.left - rootRect.left + pad) : pad;
    const clampRight = canvasRect
      ? (canvasRect.right - rootRect.left - bubbleRect.width - pad)
      : (rootRect.width - bubbleRect.width - pad);
    const clampTop = canvasRect ? (canvasRect.top - rootRect.top + pad) : pad;
    const clampBottom = canvasRect
      ? (canvasRect.bottom - rootRect.top - bubbleRect.height - pad)
      : (rootRect.height - bubbleRect.height - pad);
    x = Phaser.Math.Clamp(x, clampLeft, Math.max(clampLeft, clampRight));
    y = Phaser.Math.Clamp(y, clampTop, Math.max(clampTop, clampBottom));
    el.style.left = `${Math.round(x)}px`;
    el.style.top = `${Math.round(y)}px`;
  }

  hideSkillTooltipFloating() {
    if (this.skillTooltipFloatingEl?.parentElement) {
      this.skillTooltipFloatingEl.parentElement.removeChild(this.skillTooltipFloatingEl);
    }
  }

  executeMoveCommand() {
    if (!this.commandPopupTarget || this.selectedTowers.length === 0) {
      this.hideCommandPopup();
      return;
    }

    const spacing = Math.max(18, this.getTowerMinDistance() - 8);
    const count = this.selectedTowers.length;
    const cols = Math.ceil(Math.sqrt(count));
    const rows = Math.ceil(count / cols);
    const startX = this.commandPopupTarget.x - ((cols - 1) * spacing) / 2;
    const startY = this.commandPopupTarget.y - ((rows - 1) * spacing) / 2;

    this.selectedTowers.forEach((tower, idx) => {
      if (!tower?.sprite?.active) return;
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const tx = startX + col * spacing;
      const ty = startY + row * spacing;
      const clamped = this.clampToInner(tx, ty, this.getTowerCollisionRadius());
      tower.sprite.setPosition(clamped.x, clamped.y);
      tower.lastValidPos = { x: clamped.x, y: clamped.y };
    });

    this.resolveTowerSeparation();
    this.redrawSelectionCircles();
    this.hideCommandPopup();
  }

  updateSelectionBox(x, y) {
    const sx = this.selectStart.x;
    const sy = this.selectStart.y;
    const rx = Math.min(sx, x);
    const ry = Math.min(sy, y);
    const rw = Math.abs(x - sx);
    const rh = Math.abs(y - sy);

    this.selectionBox.clear();
    this.selectionBox.fillStyle(0x7dff7d, 0.22);
    this.selectionBox.fillRect(rx, ry, rw, rh);
    this.selectionBox.lineStyle(2, 0x7dff7d, 0.9);
    this.selectionBox.strokeRect(rx, ry, rw, rh);
  }

  finishSelection(x, y) {
    const sx = this.selectStart.x;
    const sy = this.selectStart.y;
    const rx = Math.min(sx, x);
    const ry = Math.min(sy, y);
    const rw = Math.abs(x - sx);
    const rh = Math.abs(y - sy);
    const rect = new Phaser.Geom.Rectangle(rx, ry, rw, rh);
    const selected = this.towers.filter((tower) => Phaser.Geom.Rectangle.Contains(rect, tower.sprite.x, tower.sprite.y));
    this.setSelectedTowers(selected, selected[0] || null);

    this.isSelecting = false;
    this.selectStart = null;
    this.selectionBox.clear();
  }

  setSelectedTowers(towers, primaryTower = null) {
    const selectableTowers = (towers || []).filter((tower) => tower?.sprite?.active && !tower.isSkillLocked);
    this.selectedTowers = selectableTowers;
    this.selectedTowerIds = new Set(selectableTowers.map((tower) => tower.id));
    this.selectedTower = (primaryTower && this.selectedTowerIds.has(primaryTower.id)) ? primaryTower : (selectableTowers[0] || null);
    this.towers.forEach((item) => this.applyTowerTint(item));
    this.redrawSelectionCircles();

    if (this.selectedTower) {
      this.showUnitPanel();
    } else {
      this.hideUnitPanel();
    }
    this.updateHud();
  }

  isTowerSelected(tower) {
    return this.selectedTowerIds.has(tower.id);
  }

  redrawSelectionCircles() {
    this.selectionCircles.clear();
    this.rangeGraphics.clear();
    for (const tower of this.selectedTowers) {
      if (!tower.sprite.active) continue;
      const stats = this.getTowerStatProfile(tower);
      let rankColor = RANK_META[tower.rank]?.color ?? 0x1fff6d;
      if (tower.rank === 'LR') {
        rankColor = Phaser.Display.Color.HSLToColor(((this.deckRankFxStep * 0.04) % 1), 1, 0.58).color;
      } else if (tower.rank === 'UR') {
        const pulse = (Math.sin(this.deckRankFxStep * 0.22) + 1) / 2;
        rankColor = blendColor(0xffc6de, 0xbddcff, pulse);
      }
      const radius = Math.max(13, tower.sprite.displayWidth * 0.26);
      const y = tower.sprite.y + tower.sprite.displayHeight * 0.28;
      this.selectionCircles.lineStyle(3, 0x0b0b0b, 1);
      this.selectionCircles.strokeCircle(tower.sprite.x, y, radius + 1);
      this.selectionCircles.lineStyle(2, rankColor, 1);
      this.selectionCircles.fillStyle(rankColor, 1);
      this.selectionCircles.fillCircle(tower.sprite.x, y, radius);
      this.selectionCircles.strokeCircle(tower.sprite.x, y, radius);
      this.rangeGraphics.lineStyle(1, RANGE_RING_COLOR, 0.68);
      this.rangeGraphics.strokeCircle(tower.sprite.x, tower.sprite.y, stats.range);
    }
  }

  startGroupDrag(pointer) {
    this.hideCommandPopup();
    this.closeSettingsPopup();
    this.isGroupDragging = true;
    this.groupDragStart = { x: pointer.worldX, y: pointer.worldY };
    this.clearGroupPreviewSprites();
    this.groupStartPositions = this.selectedTowers.map((tower) => ({
      tower,
      x: tower.sprite.x,
      y: tower.sprite.y,
      previewX: tower.sprite.x,
      previewY: tower.sprite.y
    }));

    this.groupPreviewSprites = this.groupStartPositions.map((item) => {
      const src = item.tower.sprite;
      const preview = this.add.image(src.x, src.y, src.texture.key, src.frame.name);
      preview.setDepth(src.depth + 1);
      preview.setScale(src.scaleX, src.scaleY);
      preview.setFlipX(src.flipX);
      if (src.tintTopLeft !== 0xffffff) preview.setTint(src.tintTopLeft);
      preview.setAlpha(0.7);
      return preview;
    });

    const cx = this.groupStartPositions.reduce((acc, item) => acc + item.x, 0) / this.groupStartPositions.length;
    const cy = this.groupStartPositions.reduce((acc, item) => acc + item.y, 0) / this.groupStartPositions.length;
    this.groupCenterStart = { x: cx, y: cy };
    this.updateMoveGuide(pointer.worldX, pointer.worldY);
  }

  updateGroupDrag(pointer) {
    if (!this.isGroupDragging || !this.groupDragStart) return;
    const dx = pointer.worldX - this.groupDragStart.x;
    const dy = pointer.worldY - this.groupDragStart.y;

    for (let i = 0; i < this.groupStartPositions.length; i += 1) {
      const item = this.groupStartPositions[i];
      const next = this.clampToInner(item.x + dx, item.y + dy, 32);
      item.previewX = next.x;
      item.previewY = next.y;
      const preview = this.groupPreviewSprites[i];
      if (preview?.active) preview.setPosition(next.x, next.y);
    }

    this.updateMoveGuide(pointer.worldX, pointer.worldY);
  }

  updateMoveGuide(pointerX, pointerY) {
    if (!this.isGroupDragging || !this.groupCenterStart) return;
    this.moveGuide.clear();
  }

  renderTowerHitboxes() {
    if (!this.hitboxDebugGraphics) return;
    this.hitboxDebugGraphics.clear();
    if (!SHOW_TOWER_HITBOX_DEBUG) return;

    for (const tower of this.towers) {
      if (!tower?.sprite?.active) continue;
      const sprite = tower.sprite;
      const hitW = sprite.displayWidth * TOWER_CLICK_BOX_W_RATIO;
      const hitH = sprite.displayHeight * TOWER_CLICK_BOX_H_RATIO;
      const x = sprite.x - hitW / 2;
      const y = sprite.y - hitH / 2 + sprite.displayHeight * TOWER_CLICK_BOX_Y_OFFSET_RATIO;
      const isSelected = this.isTowerSelected(tower);
      const color = isSelected ? 0x00ff88 : 0xffc857;
      this.hitboxDebugGraphics.lineStyle(2, color, 0.92);
      this.hitboxDebugGraphics.fillStyle(color, 0.14);
      this.hitboxDebugGraphics.fillRect(x, y, hitW, hitH);
      this.hitboxDebugGraphics.strokeRect(x, y, hitW, hitH);
    }
  }

  finishGroupDrag() {
    for (const item of this.groupStartPositions) {
      item.tower.sprite.setPosition(item.previewX, item.previewY);
      item.tower.lastValidPos = { x: item.previewX, y: item.previewY };
    }
    this.clearGroupPreviewSprites();
    this.isGroupDragging = false;
    this.groupDragStart = null;
    this.groupStartPositions = [];
    this.groupCenterStart = null;
    this.moveGuide.clear();
    this.redrawSelectionCircles();
  }

  clearGroupPreviewSprites() {
    for (const sprite of this.groupPreviewSprites) {
      if (sprite?.active) sprite.destroy();
    }
    this.groupPreviewSprites = [];
  }

  getElementEnhanceCost(elementKey) {
    const lv = this.elementEnhanceLevels[elementKey] || 0;
    return lv + 1;
  }

  isManaEnhanceElement(elementKey) {
    return elementKey === 'light' || elementKey === 'dark';
  }

  getElementEnhanceLevelForTower(tower) {
    if (!tower?.element || !this.elementEnhanceLevels) return 0;
    return this.elementEnhanceLevels[tower.element] || 0;
  }

  getTowerEnhanceBonusDamage(tower, profile = null) {
    const stats = profile || this.getTowerStatProfile(tower);
    const enhanceLv = this.getElementEnhanceLevelForTower(tower);
    if (enhanceLv <= 0) return 0;
    return enhanceLv * (stats.upgradeWeight || 1);
  }

  getElementEnhanceSuccessRate(elementKey) {
    const lv = this.elementEnhanceLevels[elementKey] || 0;
    if (lv < 10) return 1;
    const reduced = 1 - ((lv - 9) * 0.01);
    return Phaser.Math.Clamp(reduced, 0.01, 1);
  }

  getElementEnhanceBreakRate(elementKey) {
    return 0;
  }

  tryEnhanceElement(elementKey) {
    if (this.stateLocked) return;
    if (!this.elementEnhanceLevels || !(elementKey in this.elementEnhanceLevels)) return;

    const cost = this.getElementEnhanceCost(elementKey);
    const useMana = this.isManaEnhanceElement(elementKey);
    const currentResource = useMana ? this.manaStones : this.gold;
    if (currentResource < cost) {
      this.showCenterNotice(useMana ? '마정석이 부족합니다.' : '골드가 부족합니다.');
      return;
    }

    const currentLv = this.elementEnhanceLevels[elementKey] || 0;
    const successRate = this.getElementEnhanceSuccessRate(elementKey);
    if (useMana) this.manaStones -= cost;
    else this.gold -= cost;
    this.recordResourceChange(useMana ? 'mana' : 'gold', -cost, 'enhance');

    if (Math.random() <= successRate) {
      this.elementEnhanceLevels[elementKey] = currentLv + 1;
      this.showCenterNotice(`${ELEMENT_META[elementKey]?.label || elementKey} 강화 성공\nLv.${currentLv + 1}`);
    } else {
      let nextLv = currentLv;
      if (currentLv >= 20) {
        nextLv = Math.max(0, currentLv - 1);
        this.showCenterNotice(`${ELEMENT_META[elementKey]?.label || elementKey} 강화 실패\nLv.${nextLv} 하락`);
      } else if (currentLv >= 15) {
        nextLv = Math.max(0, currentLv - 1);
        this.showCenterNotice(`${ELEMENT_META[elementKey]?.label || elementKey} 강화 실패\nLv.${nextLv} 하락`);
      } else {
        this.showCenterNotice(`${ELEMENT_META[elementKey]?.label || elementKey} 강화 실패`);
      }
      this.elementEnhanceLevels[elementKey] = nextLv;
    }

    this.refreshEnhancePopup();
    this.updateHud();
  }

  refreshEnhancePopup() {
    if (!this.hud) return;
    if (this.hud.enhanceLevelFire) this.hud.enhanceLevelFire.textContent = `Lv.${this.elementEnhanceLevels.fire}`;
    if (this.hud.enhanceLevelIce) this.hud.enhanceLevelIce.textContent = `Lv.${this.elementEnhanceLevels.ice}`;
    if (this.hud.enhanceLevelWind) this.hud.enhanceLevelWind.textContent = `Lv.${this.elementEnhanceLevels.wind}`;
    if (this.hud.enhanceLevelEarth) this.hud.enhanceLevelEarth.textContent = `Lv.${this.elementEnhanceLevels.earth}`;
    if (this.hud.enhanceLevelLight) this.hud.enhanceLevelLight.textContent = `Lv.${this.elementEnhanceLevels.light}`;
    if (this.hud.enhanceLevelDark) this.hud.enhanceLevelDark.textContent = `Lv.${this.elementEnhanceLevels.dark}`;

    const fireSuccess = Math.round(this.getElementEnhanceSuccessRate('fire') * 100);
    const iceSuccess = Math.round(this.getElementEnhanceSuccessRate('ice') * 100);
    const windSuccess = Math.round(this.getElementEnhanceSuccessRate('wind') * 100);
    const earthSuccess = Math.round(this.getElementEnhanceSuccessRate('earth') * 100);
    const lightSuccess = Math.round(this.getElementEnhanceSuccessRate('light') * 100);
    const darkSuccess = Math.round(this.getElementEnhanceSuccessRate('dark') * 100);
    if (this.hud.enhanceRateFire) this.hud.enhanceRateFire.textContent = `성공 ${fireSuccess}%`;
    if (this.hud.enhanceRateIce) this.hud.enhanceRateIce.textContent = `성공 ${iceSuccess}%`;
    if (this.hud.enhanceRateWind) this.hud.enhanceRateWind.textContent = `성공 ${windSuccess}%`;
    if (this.hud.enhanceRateEarth) this.hud.enhanceRateEarth.textContent = `성공 ${earthSuccess}%`;
    if (this.hud.enhanceRateLight) this.hud.enhanceRateLight.textContent = `성공 ${lightSuccess}%`;
    if (this.hud.enhanceRateDark) this.hud.enhanceRateDark.textContent = `성공 ${darkSuccess}%`;

    if (this.hud.enhanceBreakFire) {
      this.hud.enhanceBreakFire.textContent = '';
      this.hud.enhanceBreakFire.classList.add('hidden');
    }
    if (this.hud.enhanceBreakIce) {
      this.hud.enhanceBreakIce.textContent = '';
      this.hud.enhanceBreakIce.classList.add('hidden');
    }
    if (this.hud.enhanceBreakWind) {
      this.hud.enhanceBreakWind.textContent = '';
      this.hud.enhanceBreakWind.classList.add('hidden');
    }
    if (this.hud.enhanceBreakEarth) {
      this.hud.enhanceBreakEarth.textContent = '';
      this.hud.enhanceBreakEarth.classList.add('hidden');
    }
    if (this.hud.enhanceBreakLight) {
      this.hud.enhanceBreakLight.textContent = '';
      this.hud.enhanceBreakLight.classList.add('hidden');
    }
    if (this.hud.enhanceBreakDark) {
      this.hud.enhanceBreakDark.textContent = '';
      this.hud.enhanceBreakDark.classList.add('hidden');
    }

    if (this.hud.enhanceCostFire) this.hud.enhanceCostFire.textContent = `${this.getElementEnhanceCost('fire')}`;
    if (this.hud.enhanceCostIce) this.hud.enhanceCostIce.textContent = `${this.getElementEnhanceCost('ice')}`;
    if (this.hud.enhanceCostWind) this.hud.enhanceCostWind.textContent = `${this.getElementEnhanceCost('wind')}`;
    if (this.hud.enhanceCostEarth) this.hud.enhanceCostEarth.textContent = `${this.getElementEnhanceCost('earth')}`;
    if (this.hud.enhanceCostLight) this.hud.enhanceCostLight.textContent = `${this.getElementEnhanceCost('light')}`;
    if (this.hud.enhanceCostDark) this.hud.enhanceCostDark.textContent = `${this.getElementEnhanceCost('dark')}`;
  }

  openEnhancePopup() {
    if (this.stateLocked) return;
    this.refreshEnhancePopup();
    this.openPopup('enhance');
  }

  openPopup(type) {
    this.closePopup();
    this.activePopup = type;
    this.hud.popupBackdrop.classList.remove('hidden');
    if (type === 'battle') this.hud.popupBattle.classList.remove('hidden');
    if (type === 'sell') this.hud.popupSell.classList.remove('hidden');
    if (type === 'enhance') this.hud.popupEnhance.classList.remove('hidden');
    if (type === 'restartConfirm' && this.hud.popupRestartConfirm) this.hud.popupRestartConfirm.classList.remove('hidden');
    this.updateHud();
  }

  closePopup() {
    this.activePopup = null;
    this.hud.popupBackdrop.classList.add('hidden');
    this.hud.popupBattle.classList.add('hidden');
    this.hud.popupSell.classList.add('hidden');
    this.hud.popupEnhance.classList.add('hidden');
    if (this.hud.popupRestartConfirm) this.hud.popupRestartConfirm.classList.add('hidden');
  }

  openRestartConfirmPopup() {
    this.closeSettingsPopup();
    this.openPopup('restartConfirm');
  }

  confirmRestartGame() {
    window.location.reload();
  }

  showUnitPanel() {
    if (this.hud.leftBar) this.hud.leftBar.classList.remove('hidden');
    if (this.hud.unitPanel) this.hud.unitPanel.classList.remove('hidden');
  }

  hideUnitPanel() {
    if (this.hud.unitPanel) this.hud.unitPanel.classList.add('hidden');
    if (this.hud.leftBar) this.hud.leftBar.classList.add('hidden');
  }

  getSellPriceByRank(rank) {
    return SELL_PRICE_BY_RANK[rank] || 0;
  }

  buildSellPreview(excludeSsr) {
    const selected = this.selectedTowers.filter((tower) => tower?.sprite?.active);
    const sellable = [];
    const blocked = [];
    const excluded = [];

    for (const tower of selected) {
      if (tower.rank === 'UR' || tower.rank === 'LR') {
        blocked.push(tower);
        continue;
      }
      if (excludeSsr && tower.rank === 'SSR') {
        excluded.push(tower);
        continue;
      }
      const price = this.getSellPriceByRank(tower.rank);
      if (price <= 0) {
        blocked.push(tower);
        continue;
      }
      sellable.push({ tower, price });
    }

    const total = sellable.reduce((acc, item) => acc + item.price, 0);
    return { selected, sellable, blocked, excluded, total };
  }

  refreshSellPopup() {
    if (!this.hud.sellMessage || !this.hud.sellTotal || !this.hud.confirmSellBtn) return;
    const selected = this.selectedTowers.filter((tower) => tower?.sprite?.active);
    const hasSsrSelected = selected.some((tower) => tower.rank === 'SSR');
    if (!hasSsrSelected && this.hud.sellExcludeSsrCheck) {
      this.hud.sellExcludeSsrCheck.checked = false;
    }
    if (this.hud.sellSsrOption) {
      this.hud.sellSsrOption.classList.toggle('hidden', !hasSsrSelected);
    }

    const excludeSsr = hasSsrSelected && !!this.hud.sellExcludeSsrCheck?.checked;
    this.sellPreview = this.buildSellPreview(excludeSsr);
    const p = this.sellPreview;

    const blockedText = p.blocked.length > 0 ? ` / 판매불가(UR/LR): ${p.blocked.length}` : '';
    const excludedText = hasSsrSelected && p.excluded.length > 0 ? ` / SSR 제외: ${p.excluded.length}` : '';
    this.hud.sellMessage.textContent = `선택 ${p.selected.length}기 중 판매 가능 ${p.sellable.length}기${blockedText}${excludedText}`;
    this.hud.sellTotal.textContent = `판매 금액: ${p.total}G`;
    this.hud.confirmSellBtn.disabled = p.sellable.length === 0;
  }

  openSellPopup() {
    if (this.selectedTowers.length === 0 || this.stateLocked) return;
    if (this.hud.sellExcludeSsrCheck) this.hud.sellExcludeSsrCheck.checked = true;
    this.refreshSellPopup();
    this.openPopup('sell');
  }

  removeTowersById(ids) {
    if (!ids || ids.size === 0) return;
    this.towers.forEach((tower) => {
      if (!ids.has(tower.id)) return;
      if (tower.holdTimer) {
        clearTimeout(tower.holdTimer);
        tower.holdTimer = null;
      }
      this.destroyTowerVisualExtras(tower);
      if (tower.sprite?.active) tower.sprite.destroy();
    });
    this.towers = this.towers.filter((tower) => !ids.has(tower.id));

    this.projectiles = this.projectiles.filter((projectile) => {
      const remove = projectile?.owner?.id && ids.has(projectile.owner.id);
      if (remove && projectile.sprite?.active) projectile.sprite.destroy();
      return !remove;
    });

    const remainSelected = this.selectedTowers.filter((tower) => tower?.id && !ids.has(tower.id));
    this.setSelectedTowers(remainSelected, remainSelected[0] || null);
  }

  confirmSellSelected() {
    if (!this.sellPreview) this.refreshSellPopup();
    const p = this.sellPreview;
    if (!p || p.sellable.length === 0) {
      this.closePopup();
      return;
    }

    const ids = new Set(p.sellable.map((item) => item.tower.id));
    for (const item of p.sellable) {
      this.recordAllySold(item.tower);
    }
    this.removeTowersById(ids);
    this.gold += p.total;
    this.recordResourceChange('gold', p.total, 'sell');
    this.lastDrawText = `판매 완료 +${p.total}G`;
    this.closePopup();
    this.showCenterNotice(`판매 완료\n+${p.total}G`, 1200);
    this.updateHud();
  }

  async drawTower() {
    if (this.stateLocked || this.isSummoning) return;
    this.isSummoning = true;
    try {
      if (this.towers.length >= MAX_TOWERS) {
        this.showCenterNotice('더이상 소환할수없습니다.\n유닛을 판매하세요.');
        return;
      }
      if (this.gold < 10) return;

      await this.ensureDeckDataLoaded();
      if (!this.deckData || this.deckData.length === 0) {
        this.showCenterNotice('덱에 있는 유닛만 소환할 수 있습니다.');
        return;
      }

      const picked = this.pickDeckUnitForSummon();
      if (!picked) {
        this.showCenterNotice('소환 가능한 유닛이 없습니다.');
        return;
      }

      const animReady = await this.ensureUnitAnimationReady(picked);
      if (!animReady || !this.textures.exists(animReady.textureKey)) {
        this.showCenterNotice('덱 데이터 로딩에 실패했습니다.');
        return;
      }

      this.gold -= 10;
      this.recordResourceChange('gold', -10, 'summon_draw');
      const rank = picked.rank;
      const element = picked.element;
      const elementLabel = ELEMENT_META[element]?.label || element;
      this.lastDrawText = `${rank} ${elementLabel} 획득`;
      const idleAnimKey = animReady.idleAnimKey;
      const attackAnimKey = animReady.attackAnimKey;
      const skillAnimKey = animReady.skillAnimKey || null;
      const textureKey = animReady.textureKey;

      const startX = this.innerGrassRect.centerX;
      const startY = this.innerGrassRect.centerY;
      const clamped = this.clampToInner(startX, startY, 32);

      const sprite = this.add.sprite(clamped.x, clamped.y, textureKey);
      sprite.setDepth(10);
      fitSpriteToSize(sprite, this.scaleUnitSize(UNIT_DISPLAY.tower));
      applyCenteredRectHitArea(sprite);
      sprite.setFlipX(!TOWER_DEFAULT_FACING_RIGHT);
      if (this.anims.exists(idleAnimKey)) {
        sprite.play(idleAnimKey);
      }

      const tower = {
        id: Phaser.Utils.String.UUID(),
        sprite,
        baseScale: sprite.scaleX,
        rank,
        level: 0,
        kills: 0,
        damageDone: 0,
        nextShotAt: 0,
        attackAnimOverrideKey: null,
        lastValidPos: { x: clamped.x, y: clamped.y },
        idleAnimKey,
        attackAnimKey,
        skillAnimKey,
        attackAnimBaseDuration: animReady.attackAnimBaseDuration || 0,
        skillAnimBaseDuration: animReady.skillAnimBaseDuration || 0,
        unitCode: picked.unitId,
        element,
        skills: [],
        skillState: {},
        pointerDownAt: 0,
        dragUnlocked: false,
        holdConfirmed: false,
        isDragging: false,
        holdTimer: null,
        isGroupAnchor: false,
        justDragged: false,
        pendingCollapseMulti: false,
        isSkillLocked: false,
        passiveLightOrbs: []
      };
      tower.skills = this.getTowerStatProfile(tower).skills || [];

      const clearTowerHoldTimer = () => {
        if (tower.holdTimer) {
          clearTimeout(tower.holdTimer);
          tower.holdTimer = null;
        }
      };

      sprite.on('pointerdown', () => {
      tower.pointerDownAt = this.time.now;
      tower.dragUnlocked = false;
      tower.holdConfirmed = false;
      tower.isDragging = false;
      tower.isGroupAnchor = false;
      tower.pendingCollapseMulti = false;
      if (this.selectedTowers.length > 1 && this.isTowerSelected(tower)) {
        tower.pendingCollapseMulti = true;
        this.selectedTower = tower;
        this.updateHud();
      } else {
        this.selectTower(tower);
      }
      clearTowerHoldTimer();
      tower.holdTimer = setTimeout(() => {
        if (!tower.sprite?.active || this.stateLocked) return;
        tower.holdConfirmed = true;
        tower.dragUnlocked = true;
        if (!this.isTowerSelected(tower)) {
          this.selectTower(tower);
        }
      }, TOWER_DRAG_HOLD_MS);
      });

      sprite.on('pointerup', () => {
      if (tower.justDragged) {
        tower.justDragged = false;
        clearTowerHoldTimer();
        tower.holdConfirmed = false;
        tower.dragUnlocked = false;
        tower.isDragging = false;
        tower.isGroupAnchor = false;
        tower.pendingCollapseMulti = false;
        return;
      }

      const now = this.time.now;
      const heldMs = now - tower.pointerDownAt;
      if (!tower.isDragging && heldMs < TOWER_DRAG_HOLD_MS) {
        const isDoubleClick =
          this.lastTowerClickId === tower.id &&
          (now - this.lastTowerClickAt) <= TOWER_DOUBLE_CLICK_MS;
        if (isDoubleClick) {
          this.selectTowersByRank(tower.rank, tower);
          this.lastTowerClickId = null;
          this.lastTowerClickAt = 0;
        } else {
          if (tower.pendingCollapseMulti) {
            this.selectTower(tower);
          }
          this.lastTowerClickId = tower.id;
          this.lastTowerClickAt = now;
        }
      }

      clearTowerHoldTimer();
      tower.holdConfirmed = false;
      tower.dragUnlocked = false;
      tower.isDragging = false;
      tower.isGroupAnchor = false;
      tower.pendingCollapseMulti = false;
      });

      sprite.on('dragstart', (pointer) => {
      const heldMs = this.time.now - tower.pointerDownAt;
      if (!tower.holdConfirmed && heldMs >= TOWER_DRAG_HOLD_MS) {
        tower.holdConfirmed = true;
        tower.dragUnlocked = true;
        if (!this.isTowerSelected(tower)) {
          this.selectTower(tower);
        }
      }

      if (!tower.holdConfirmed) {
        tower.isDragging = false;
        return;
      }
      tower.isDragging = true;
      tower.isGroupAnchor = true;
      if (!this.isTowerSelected(tower)) {
        this.selectTower(tower);
      }
      this.startGroupDrag(pointer);
      });

      sprite.on('drag', (pointer) => {
      if (!tower.isDragging || !tower.dragUnlocked) return;

      if (this.isGroupDragging) {
        if (tower.isGroupAnchor) this.updateGroupDrag(pointer);
      }
      });

      sprite.on('dragend', () => {
      clearTowerHoldTimer();
      if (!tower.isDragging) {
        tower.holdConfirmed = false;
        tower.dragUnlocked = false;
        return;
      }
      tower.justDragged = true;
      tower.dragUnlocked = false;
      tower.holdConfirmed = false;
      if (this.isGroupDragging && tower.isGroupAnchor) {
        this.finishGroupDrag();
      }
      tower.isDragging = false;
      tower.isGroupAnchor = false;
      tower.pendingCollapseMulti = false;
      });

      this.input.setDraggable(sprite);

      this.towers.push(tower);
      this.setSelectedTowers([], null);
      this.applyTowerTint(tower);
      this.recordAllySpawn(tower, 'summon');
      this.updateHud();
    } finally {
      this.isSummoning = false;
    }
  }

  upgradeSelectedTower() {
    if (!this.selectedTower || this.stateLocked) return;

    const tower = this.selectedTower;
    const cost = 10 + tower.level * 5 + (RANK_COST_INDEX[tower.rank] || 1) * 2;
    if (this.gold < cost) return;

    this.gold -= cost;
    this.recordResourceChange('gold', -cost, 'enhance');
    tower.level += 1;
    this.updateHud();
  }

  selectTower(tower) {
    this.setSelectedTowers([tower], tower);
  }

  selectTowersByRank(rank, primaryTower = null) {
    const sameRank = this.towers.filter((tower) => tower.sprite?.active && tower.rank === rank);
    if (sameRank.length === 0) return;
    this.setSelectedTowers(sameRank, primaryTower || sameRank[0]);
  }

  getTowerStatProfile(tower) {
    const defaults = unitStatsConfig.defaults || DEFAULT_UNIT_STATS_CONFIG.defaults;
    const rankDefaults = (unitStatsConfig.rankDefaults && unitStatsConfig.rankDefaults[tower.rank])
      || DEFAULT_UNIT_STATS_CONFIG.rankDefaults[tower.rank]
      || DEFAULT_UNIT_STATS_CONFIG.defaults;
    const unitOverrideRaw = tower.unitCode
      ? (unitStatsConfig.units?.[tower.unitCode] || unitStatsConfig.units?.[String(tower.unitCode)] || null)
      : null;
    const unitOverrideStats = unitOverrideRaw?.stats || unitOverrideRaw || null;
    const merged = mergeStatProfiles(defaults, rankDefaults, unitOverrideStats);

    const mod = ELEMENT_STAT_MODIFIERS[tower.element];
    if (mod) {
      merged.attackPower *= mod.attackPowerMul ?? 1;
      merged.attackSpeed *= mod.attackSpeedMul ?? 1;
      merged.critChance *= mod.critChanceMul ?? 1;
      merged.allDamageIncreasePercent = (merged.allDamageIncreasePercent ?? 0) + (mod.allDamageIncreasePercentAdd ?? 0);
    }

    if (FORCED_RANGE_BY_RANK[tower.rank]) {
      merged.range = FORCED_RANGE_BY_RANK[tower.rank];
    }

    merged.critChance = Phaser.Math.Clamp(merged.critChance ?? 0, 0, 0.95);
    merged.attackSpeed = Math.max(0.01, (merged.attackSpeed ?? 1) * this.getAllyAttackSpeedMultiplier(tower));
    return merged;
  }

  getAllyDamageMultiplier() {
    return this.gameTimeMs < (this.globalAllyBuffs?.stormDriveUntil || 0) ? 2 : 1;
  }

  getAllyAttackSpeedMultiplier() {
    return this.gameTimeMs < (this.globalAllyBuffs?.stormDriveUntil || 0) ? 2 : 1;
  }

  rollCriticalDamage(baseDamage, tower) {
    const profile = this.getTowerStatProfile(tower);
    const critChance = Phaser.Math.Clamp(profile.critChance ?? 0, 0, 1);
    const critMul = Math.max(1, profile.critDamageMultiplier ?? 1.5);
    const isCrit = Math.random() < critChance;
    return isCrit ? (baseDamage * critMul) : baseDamage;
  }

  applyTowerTint(tower) {
    tower.sprite.clearTint();
    const isSelected = this.isTowerSelected(tower);
    const dragonState = tower?.skillState?.dragonTransform;
    const lockScaleBySkill = !!tower?.isSkillLocked || !!dragonState?.active || !!dragonState?.transforming || !!dragonState?.reverting;
    tower.sprite.setAlpha(isSelected ? 1 : 0.96);
    if (!lockScaleBySkill) {
      tower.sprite.setScale((isSelected ? 1.06 : 1.0) * tower.baseScale);
    }
  }

  isTowerNonCollidingNow(tower) {
    if (!tower?.sprite?.active) return false;
    if (!this.isStormDriveSkillUnit(tower)) return false;
    const state = this.getStormDriveState(tower);
    return !!(state?.active || state?.transforming || state?.reverting || state?.isDashing);
  }

  clampToInner(x, y, padding = 0) {
    return {
      x: Phaser.Math.Clamp(x, this.innerGrassRect.x + padding, this.innerGrassRect.right - padding),
      y: Phaser.Math.Clamp(y, this.innerGrassRect.y + padding, this.innerGrassRect.bottom - padding)
    };
  }

  resolveTowerSeparation() {
    if (this.towers.length <= 1) return;

    const minDist = this.getTowerMinDistance();
    const minDistSq = minDist * minDist;
    let anyMoved = false;

    for (let iteration = 0; iteration < TOWER_SEPARATION_ITERATIONS; iteration += 1) {
      for (let i = 0; i < this.towers.length; i += 1) {
        const a = this.towers[i];
        if (!a?.sprite?.active) continue;
        if (this.isTowerNonCollidingNow(a)) continue;

        for (let j = i + 1; j < this.towers.length; j += 1) {
          const b = this.towers[j];
          if (!b?.sprite?.active) continue;
          if (this.isTowerNonCollidingNow(b)) continue;

          let dx = b.sprite.x - a.sprite.x;
          let dy = b.sprite.y - a.sprite.y;
          let distSq = dx * dx + dy * dy;

          if (distSq >= minDistSq) continue;

          if (distSq < 0.0001) {
            const angle = Math.random() * Math.PI * 2;
            dx = Math.cos(angle);
            dy = Math.sin(angle);
            distSq = 1;
          }

          const dist = Math.sqrt(distSq);
          const overlap = minDist - dist;
          if (overlap <= 0) continue;

          const nx = dx / dist;
          const ny = dy / dist;
          const push = overlap * 0.5;

          a.sprite.x -= nx * push;
          a.sprite.y -= ny * push;
          b.sprite.x += nx * push;
          b.sprite.y += ny * push;

          const aClamped = this.clampToInner(a.sprite.x, a.sprite.y, this.getTowerCollisionRadius());
          const bClamped = this.clampToInner(b.sprite.x, b.sprite.y, this.getTowerCollisionRadius());
          a.sprite.setPosition(aClamped.x, aClamped.y);
          b.sprite.setPosition(bClamped.x, bClamped.y);
          a.lastValidPos = { x: aClamped.x, y: aClamped.y };
          b.lastValidPos = { x: bClamped.x, y: bClamped.y };
          anyMoved = true;
        }
      }
    }

    if (anyMoved && this.selectedTowers.length > 0) {
      this.redrawSelectionCircles();
    }
  }

  startFight() {
    this.phase = PHASE.FIGHT;
    this.phaseTimeLeft = 30;
    this.phaseAccumulator = 0;

    this.fightElapsed = 0;
    this.fightSpawnAccumulator = 0;
    this.fightSpawnedCount = 0;
    this.bossSpawned = false;
    this.stageKills = 0;

    this.updateHud();
  }

  startPrep() {
    this.phase = PHASE.PREP;
    this.phaseTimeLeft = 15;
    this.phaseAccumulator = 0;
    this.updateHud();
  }

  spawnEnemy(isBoss = false) {
    const genericCount = (assetManifest.enemyGenericWalk || []).length;
    const eliteCount = (assetManifest.enemyEliteWalk || []).length;
    const fallbackCount = assetManifest.enemyWalk.length;
    if (genericCount === 0 && eliteCount === 0 && fallbackCount === 0) return;

    const baseHp = 12 + this.stage * 3;
    const baseSpeed = 80 + this.stage * 0.5;
    const tenStageTier = Math.floor((this.stage - 1) / 10);
    const normalExtraHp = tenStageTier * (this.stage * 3);
    const stageClearMultiplier = 1 + tenStageTier;

    const scaledBaseHp = Math.max(1, Math.round((baseHp + normalExtraHp) * stageClearMultiplier));
    const hp = isBoss
      ? Math.max(1, Math.round(scaledBaseHp * 40))
      : scaledBaseHp;
    const speed = isBoss ? baseSpeed * 0.7 : baseSpeed;
    const size = isBoss ? 32 : 16;

    const spawn = this.pathPoints[0];
    let firstFrameKey = 'enemy_walk_0';
    let animKey = 'enemy_walk';
    if (isBoss && eliteCount > 0) {
      firstFrameKey = 'enemy_elite_walk_0';
      animKey = 'enemy_walk_elite';
    } else if (!isBoss && genericCount > 0) {
      firstFrameKey = 'enemy_generic_walk_0';
      animKey = 'enemy_walk_generic';
    } else if (fallbackCount > 0) {
      firstFrameKey = 'enemy_walk_0';
      animKey = 'enemy_walk';
    } else if (isBoss && genericCount > 0) {
      firstFrameKey = 'enemy_generic_walk_0';
      animKey = 'enemy_walk_generic';
    } else if (!isBoss && eliteCount > 0) {
      firstFrameKey = 'enemy_elite_walk_0';
      animKey = 'enemy_walk_elite';
    }
    const sprite = this.add.sprite(spawn.x, spawn.y, firstFrameKey);
    fitSpriteToSize(sprite, this.scaleUnitSize(isBoss ? UNIT_DISPLAY.boss : UNIT_DISPLAY.enemy));
    // Spawn point starts moving left on top edge.
    sprite.setFlipX(ENEMY_DEFAULT_FACING_RIGHT);
    if (this.anims.exists(animKey)) {
      sprite.play(animKey);
    } else if (this.anims.exists('enemy_walk')) {
      sprite.play('enemy_walk');
    }

    const enemy = {
      id: Phaser.Utils.String.UUID(),
      sprite,
      spawnStage: this.stage,
      hp,
      maxHp: hp,
      speed,
      size,
      isBoss,
      waypoint: 1,
      alive: true,
      hpBar: this.add.graphics().setDepth(8)
    };

    this.applyEnemyStageTint(enemy);
    this.totalSpawned += 1;
    this.enemies.push(enemy);
    this.updateEnemyHpBar(enemy);
    this.updateHud();
  }

  applyEnemyStageTint(enemy) {
    if (!enemy?.sprite?.active) return;
    if ((enemy.spawnStage || 0) === 2) {
      enemy.sprite.setTint(0xff1a1a);
    } else {
      enemy.sprite.clearTint();
    }
  }

  refreshAllEnemyStageTints() {
    for (const enemy of this.enemies) {
      if (!enemy?.alive || !enemy?.sprite?.active) continue;
      this.applyEnemyStageTint(enemy);
    }
  }

  updateEnemyMovement(dtSec) {
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;

      let remainingMove = enemy.speed * this.getEnemyMoveSpeedMultiplier(enemy) * dtSec;
      while (remainingMove > 0 && enemy.alive) {
        const target = this.pathPoints[enemy.waypoint];
        const dx = target.x - enemy.sprite.x;
        const dy = target.y - enemy.sprite.y;
        this.updateEnemyFacing(enemy, dx, dy);
        const dist = Math.hypot(dx, dy);

        if (dist < 0.001) {
          enemy.waypoint = (enemy.waypoint + 1) % this.pathPoints.length;
          continue;
        }

        if (remainingMove >= dist) {
          enemy.sprite.setPosition(target.x, target.y);
          remainingMove -= dist;
          enemy.waypoint = (enemy.waypoint + 1) % this.pathPoints.length;
        } else {
          const ratio = remainingMove / dist;
          enemy.sprite.setPosition(enemy.sprite.x + dx * ratio, enemy.sprite.y + dy * ratio);
          remainingMove = 0;
        }
      }
      this.updateEnemyHpBar(enemy);
    }
  }

  getEnemyMoveSpeedMultiplier(enemy) {
    if (!enemy?.alive || !enemy?.sprite?.active) return 1;
    let mult = 1;
    const now = this.gameTimeMs;
    for (const tower of this.towers) {
      if (!tower?.sprite?.active || !this.isFrostSpreadSkillUnit(tower)) continue;
      const state = this.getFrostSpreadState(tower);
      if (!state?.active) continue;
      if (this.isEnemyInsideFrostSpread(enemy, tower, state, now)) {
        mult = Math.min(mult, 0.5);
      }
    }
    return mult;
  }

  updateEnemyFacing(enemy, dx, dy) {
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);

    // Horizontal movement: face movement direction.
    if (absX >= absY) {
      const movingRight = dx > 0;
      enemy.sprite.setFlipX(ENEMY_DEFAULT_FACING_RIGHT ? !movingRight : movingRight);
      return;
    }

    // Vertical movement: face inward side of the rectangular track.
    const centerX = this.outerTrackRect.centerX;
    const onLeftHalf = enemy.sprite.x <= centerX;
    const inwardRight = onLeftHalf;
    enemy.sprite.setFlipX(ENEMY_DEFAULT_FACING_RIGHT ? !inwardRight : inwardRight);
  }

  updateEnemyHpBar(enemy) {
    if (!enemy.hpBar) return;
    enemy.hpBar.clear();
    if (!enemy.alive) return;

    const width = enemy.isBoss ? 56 : 34;
    const height = enemy.isBoss ? 7 : 5;
    const x = enemy.sprite.x - width / 2;
    const y = enemy.sprite.y - enemy.sprite.displayHeight * 0.5 - 12;
    const hpRatio = Phaser.Math.Clamp(enemy.hp / enemy.maxHp, 0, 1);

    enemy.hpBar.fillStyle(0x1e2433, 0.95);
    enemy.hpBar.fillRect(x - 1, y - 1, width + 2, height + 2);
    enemy.hpBar.fillStyle(0x3ce36c, 0.95);
    enemy.hpBar.fillRect(x, y, width * hpRatio, height);
  }

  getClosestEnemyInRange(x, y, range) {
    let best = null;
    let bestDistSq = Number.POSITIVE_INFINITY;

    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      const distSq = Phaser.Math.Distance.Squared(x, y, enemy.sprite.x, enemy.sprite.y);
      if (distSq <= range * range && distSq < bestDistSq) {
        best = enemy;
        bestDistSq = distSq;
      }
    }

    return best;
  }

  // Skill targeting rule: if a boss exists in range, always prioritize boss first.
  getPrioritySkillTargetInRange(x, y, range) {
    const rangeSq = range * range;
    let bestBoss = null;
    let bestBossDistSq = Number.POSITIVE_INFINITY;
    let bestNormal = null;
    let bestNormalDistSq = Number.POSITIVE_INFINITY;

    for (const enemy of this.enemies) {
      if (!enemy?.alive || !enemy?.sprite?.active) continue;
      const distSq = Phaser.Math.Distance.Squared(x, y, enemy.sprite.x, enemy.sprite.y);
      if (distSq > rangeSq) continue;

      if (enemy.isBoss) {
        if (distSq < bestBossDistSq) {
          bestBoss = enemy;
          bestBossDistSq = distSq;
        }
      } else if (distSq < bestNormalDistSq) {
        bestNormal = enemy;
        bestNormalDistSq = distSq;
      }
    }

    return bestBoss || bestNormal;
  }

  getTowerDamageBaseRaw(tower) {
    const profile = this.getTowerStatProfile(tower);
    const base = profile.attackPower;
    const levelBonus = tower.level * (profile.upgradeWeight || 1);
    const enhanceBonus = this.getTowerEnhanceBonusDamage(tower, profile);
    return base + levelBonus + enhanceBonus;
  }

  getTowerDamage(tower) {
    const raw = this.getTowerDamageBaseRaw(tower);
    const buffPct = this.getBlueFlameBuffPercent(tower);
    return raw * (1 + buffPct) * this.getAllyDamageMultiplier(tower);
  }

  getBlueFlameBuffPercent(tower, now = this.gameTimeMs) {
    if (!tower?.skillState?.blueFlameSiphon) return 0;
    const state = tower.skillState.blueFlameSiphon;
    if (!Number.isFinite(state.buffPercent) || state.buffPercent <= 0) return 0;
    if ((state.buffUntil || 0) <= now) {
      state.buffPercent = 0;
      state.buffUntil = 0;
      return 0;
    }
    return state.buffPercent;
  }

  getTowerDps(tower) {
    const stats = this.getTowerStatProfile(tower);
    const averageDamage = this.getTowerDamage(tower);
    const critChance = Phaser.Math.Clamp(stats.critChance ?? 0, 0, 1);
    const critDamage = averageDamage * Math.max(1, stats.critDamageMultiplier ?? 1.5);
    const nonCritChance = 1 - critChance;
    const effectiveDamage = (averageDamage * nonCritChance) + (critDamage * critChance);
    const attacksPerSec = Math.max(0.01, stats.attackSpeed ?? 1);
    const allDamageIncreasePct = Number.isFinite(stats.allDamageIncreasePercent) ? stats.allDamageIncreasePercent : 0;
    return effectiveDamage * attacksPerSec * (1 + allDamageIncreasePct / 100);
  }

  updateTowerAttacks(now) {
    for (const tower of this.towers) {
      if (tower.isSkillLocked) continue;
      const stats = this.getTowerStatProfile(tower);
      if (now < tower.nextShotAt) continue;

      const target = this.getClosestEnemyInRange(tower.sprite.x, tower.sprite.y, stats.range);
      if (!target) continue;

      this.updateTowerFacingByTarget(tower, target);

      const attackKey = tower.attackAnimOverrideKey || tower.attackAnimKey;
      const shotIntervalMs = 1000 / Math.max(0.01, stats.attackSpeed);
      let forcedAnimDurationMs = 0;
      if (tower.attackAnimOverrideKey && attackKey === tower.attackAnimOverrideKey) {
        forcedAnimDurationMs = tower.skillAnimBaseDuration || 0;
        if (forcedAnimDurationMs <= 0 && this.anims.exists(attackKey)) {
          const anim = this.anims.get(attackKey);
          const frameTotal = anim?.frames?.length || 0;
          const frameRate = anim?.frameRate || 0;
          if (frameTotal > 0 && frameRate > 0) {
            forcedAnimDurationMs = (frameTotal / frameRate) * 1000;
          }
        }
      } else if (attackKey && attackKey === tower.attackAnimKey) {
        forcedAnimDurationMs = tower.attackAnimBaseDuration || 0;
      }
      tower.nextShotAt = now + Math.max(shotIntervalMs, forcedAnimDurationMs);
      const idleKey = tower.idleAnimKey || 'tower_idle';
      if (attackKey && this.anims.exists(attackKey)) {
        tower.sprite.anims.timeScale = 1;
        tower.sprite.off(`animationcomplete-${attackKey}`);
        tower.sprite.play(attackKey);
        tower.sprite.once(`animationcomplete-${attackKey}`, () => {
          if (tower.sprite && tower.sprite.active && this.anims.exists(idleKey)) {
            tower.sprite.anims.timeScale = 1;
            tower.sprite.play(idleKey, true);
          }
        });
      }

      if (this.isLightOrbPassiveUnit(tower)) {
        this.syncLightOrbVisuals(tower, now);
        const damage = this.getTowerDamage(tower);
        const orbCount = this.getLightOrbCount(tower);
        const orbShots = tower.passiveLightOrbs || [];
        const fireFromOrbs = (orbs, count) => {
          for (let i = 0; i < Math.min(count, orbs.length); i += 1) {
            const orb = orbs[i];
            if (!orb?.active) continue;
            this.spawnProjectile(tower, target, damage, {
              x: orb.x,
              y: orb.y,
              textureKey: 'proj_laser_short',
              isShortLaser: true,
              element: 'light',
              speed: 760
            });
          }
        };

        if (orbShots.length > 0) fireFromOrbs(orbShots, orbCount);
        else {
          this.spawnProjectile(tower, target, damage, {
            textureKey: 'proj_laser_short',
            isShortLaser: true,
            element: 'light',
            speed: 760
          });
        }

        const activeOrbs = tower.skillState?.lightOrbActive?.activeOrbs || [];
        if (this.isLightOrbActiveSkillRunning(tower, now) && activeOrbs.length > 0) {
          fireFromOrbs(activeOrbs, 6);
        }
      } else {
        this.spawnProjectile(tower, target, this.getTowerDamage(tower));
      }
    }
  }

  updateTowerFacingByTarget(tower, target) {
    const dx = target.sprite.x - tower.sprite.x;
    if (Math.abs(dx) < 1) return;
    const faceRight = dx > 0;
    tower.sprite.setFlipX(this.getFlipXForFacing(tower, faceRight));
  }

  updateTowerFacingByDirection(tower, dirX) {
    if (!tower?.sprite?.active) return;
    if (!Number.isFinite(dirX) || Math.abs(dirX) < 0.001) return;
    const faceRight = dirX > 0;
    tower.sprite.setFlipX(this.getFlipXForFacing(tower, faceRight));
  }

  getFlipXForFacing(tower, faceRight) {
    const isTransformSkillState = !!tower?.isSkillLocked && (
      this.isDragonTransformSkillUnit(tower)
      || this.isInfernoTransformSkillUnit(tower)
      || this.isShadowOverdriveSkillUnit(tower)
      || this.isWindTornadoSkillUnit(tower)
      || this.isMeteorStormSkillUnit(tower)
      || this.isBlueFlameSiphonSkillUnit(tower)
      || this.isFrostSpreadSkillUnit(tower)
      || this.isEarthRiftSkillUnit(tower)
      || this.isStormDriveSkillUnit(tower)
      || this.isBlackHoleSkillUnit(tower)
    );
    if (TOWER_DEFAULT_FACING_RIGHT) {
      return isTransformSkillState ? faceRight : !faceRight;
    }
    return isTransformSkillState ? !faceRight : faceRight;
  }

  getProjectileTextureKey(tower) {
    if (tower?.unitCode === '00550000001') return 'proj_laser_short';
    const element = tower?.element;
    switch (element) {
      case 'fire': return 'proj_fire';
      case 'ice': return 'proj_ice';
      case 'wind': return 'proj_wind';
      case 'earth': return 'proj_earth';
      case 'light': return 'proj_light';
      case 'dark': return 'proj_dark';
      default: return 'proj_neutral';
    }
  }

  getImpactTextureKey(element) {
    switch (element) {
      case 'fire': return 'impact_fire';
      case 'ice': return 'impact_ice';
      case 'wind': return 'impact_wind';
      case 'earth': return 'impact_earth';
      case 'light': return 'impact_light';
      case 'dark': return 'impact_dark';
      default: return 'impact_neutral';
    }
  }

  spawnImpactEffect(element, x, y) {
    const key = this.getImpactTextureKey(element);
    if (!this.textures.exists(key)) return;

    const fx = this.add.image(x, y, key);
    fx.setDepth(7);
    fx.setScale(this.scaleEffectSize(0.55));
    if (element === 'light') fx.setBlendMode(Phaser.BlendModes.ADD);
    if (element === 'dark') fx.setAlpha(0.92);

    this.tweens.add({
      targets: fx,
      scale: { from: this.scaleEffectSize(0.52), to: this.scaleEffectSize(1.08) },
      alpha: { from: 0.95, to: 0 },
      duration: element === 'earth' ? 180 : 140,
      ease: 'Quad.Out',
      onComplete: () => fx.destroy()
    });
  }

  spawnProjectile(tower, target, damage, options = {}) {
    const element = options.element || tower.element || 'neutral';
    const textureKey = options.textureKey || this.getProjectileTextureKey(tower);
    const isShortLaser = options.isShortLaser ?? (tower.unitCode === '00550000001');
    const startX = options.x ?? tower.sprite.x;
    const startY = options.y ?? tower.sprite.y;
    const sprite = this.add.image(startX, startY, textureKey);
    sprite.setDepth(6);
    sprite.setScale(this.scaleEffectSize(isShortLaser ? 0.68 : 0.8));
    if (isShortLaser) {
      sprite.setOrigin(0.2, 0.5);
      sprite.rotation = Phaser.Math.Angle.Between(tower.sprite.x, tower.sprite.y, target.sprite.x, target.sprite.y);
    }

    if (element === 'light') {
      sprite.setBlendMode(Phaser.BlendModes.ADD);
    } else if (element === 'dark') {
      sprite.setAlpha(0.95);
    } else if (element === 'wind') {
      sprite.setAlpha(0.92);
    }

    const projectile = {
      sprite,
      target,
      owner: tower,
      damage,
      speed: options.speed ?? (isShortLaser ? 640 : 480),
      element,
      isShortLaser,
      alive: true
    };

    this.projectiles.push(projectile);
  }

  isLightOrbPassiveUnit(tower) {
    return tower?.unitCode === '00650000001';
  }

  isLightOrbActiveSkillUnit(tower) {
    return tower?.unitCode === '00650000001';
  }

  isOrbitalBeamSkillUnit(tower) {
    return tower?.unitCode === '00550000001' && tower?.rank === 'UR' && tower?.element === 'light';
  }

  isDragonTransformSkillUnit(tower) {
    return tower?.unitCode === '00620000001';
  }

  isInfernoTransformSkillUnit(tower) {
    return tower?.unitCode === '00610000001';
  }

  isShadowOverdriveSkillUnit(tower) {
    return tower?.unitCode === '00560000001';
  }

  isWindTornadoSkillUnit(tower) {
    return tower?.unitCode === '00530000001';
  }

  isMeteorStormSkillUnit(tower) {
    return tower?.unitCode === '00540000001';
  }

  isBlueFlameSiphonSkillUnit(tower) {
    return tower?.unitCode === '00510000001';
  }

  isFrostSpreadSkillUnit(tower) {
    return tower?.unitCode === '00520000001';
  }

  isEarthRiftSkillUnit(tower) {
    return tower?.unitCode === '00640000001';
  }

  isStormDriveSkillUnit(tower) {
    return tower?.unitCode === '00630000001';
  }

  isBlackHoleSkillUnit(tower) {
    return tower?.unitCode === '00660000001';
  }

  async ensureDragonTransformAssetsReady(unitCode) {
    if (!unitCode) return null;
    if (this.transformSkillAnimCache.has(unitCode)) return this.transformSkillAnimCache.get(unitCode);
    if (this.transformSkillLoadPromises.has(unitCode)) return this.transformSkillLoadPromises.get(unitCode);

    const promise = (async () => {
      const m = String(unitCode).match(/^(\d{3})(\d{3})(\d{5})$/);
      if (!m) return null;
      const [, rankCode, elementCode, serial] = m;
      const rootPrefix = `assets/unitImage/unitLibrary_256/${rankCode}/${elementCode}/${serial}/transform/`.toLowerCase();
      const rootPrefixTypo = `assets/unitImage/unitLibrary_256/${rankCode}/${elementCode}/${serial}/transfrom/`.toLowerCase();
      const rootPrefixTypo2 = `assets/unitImage/unitLibrary_256/${rankCode}/${elementCode}/${serial}/tramsform/`.toLowerCase();
      const attackPrefix = `${rootPrefix}attack/`;
      const attackPrefixTypo = `${rootPrefixTypo}attack/`;
      const attackPrefixTypo2 = `${rootPrefixTypo2}attack/`;
      const attackShadowPrefix = `${rootPrefix}attack_shadow/`;
      const attackShadowPrefixTypo = `${rootPrefixTypo}attack_shadow/`;
      const attackShadowPrefixTypo2 = `${rootPrefixTypo2}attack_shadow/`;
      const transformFrames = naturalSortPaths(
        discoveredPngFiles.filter((p) => {
          const lower = p.toLowerCase();
            return (lower.startsWith(rootPrefix) || lower.startsWith(rootPrefixTypo) || lower.startsWith(rootPrefixTypo2)) &&
              !lower.startsWith(attackPrefix) &&
              !lower.startsWith(attackPrefixTypo) &&
              !lower.startsWith(attackPrefixTypo2) &&
              !lower.startsWith(attackShadowPrefix) &&
              !lower.startsWith(attackShadowPrefixTypo) &&
              !lower.startsWith(attackShadowPrefixTypo2) &&
              /\.(png|jpg|jpeg|webp)$/i.test(lower);
          })
        );
      const attackFrames = naturalSortPaths(
        discoveredPngFiles.filter((p) => {
          const lower = p.toLowerCase();
            return (lower.startsWith(attackPrefix) || lower.startsWith(attackPrefixTypo) || lower.startsWith(attackPrefixTypo2)) && /\.(png|jpg|jpeg|webp)$/i.test(lower);
          })
        );
      const attackShadowFrames = naturalSortPaths(
        discoveredPngFiles.filter((p) => {
          const lower = p.toLowerCase();
            return (lower.startsWith(attackShadowPrefix) || lower.startsWith(attackShadowPrefixTypo) || lower.startsWith(attackShadowPrefixTypo2)) && /\.(png|jpg|jpeg|webp)$/i.test(lower);
          })
        );
      if (transformFrames.length <= 0) return null;

      for (let i = 0; i < transformFrames.length; i += 1) {
        const key = `unit_${unitCode}_transform_${i}`;
        if (!this.textures.exists(key)) this.load.image(key, withCacheBust(transformFrames[i]));
      }
      for (let i = 0; i < attackFrames.length; i += 1) {
        const key = `unit_${unitCode}_transform_attack_${i}`;
        if (!this.textures.exists(key)) this.load.image(key, withCacheBust(attackFrames[i]));
      }
      for (let i = 0; i < attackShadowFrames.length; i += 1) {
        const key = `unit_${unitCode}_transform_attack_shadow_${i}`;
        if (!this.textures.exists(key)) this.load.image(key, withCacheBust(attackShadowFrames[i]));
      }
      if (this.load.list.size > 0) {
        await new Promise((resolve) => {
          this.load.once(Phaser.Loader.Events.COMPLETE, resolve);
          this.load.start();
        });
      }

      const transformAnimKey = `unit_transform_${unitCode}`;
      if (!this.anims.exists(transformAnimKey)) {
        this.anims.create({
          key: transformAnimKey,
          frames: transformFrames.map((_, i) => ({ key: `unit_${unitCode}_transform_${i}` })),
          frameRate: 14,
          repeat: 0
        });
      }
      const transformReverseAnimKey = `unit_transform_reverse_${unitCode}`;
      if (!this.anims.exists(transformReverseAnimKey)) {
        this.anims.create({
          key: transformReverseAnimKey,
          frames: transformFrames.map((_, i) => ({ key: `unit_${unitCode}_transform_${i}` })).reverse(),
          frameRate: 14,
          repeat: 0
        });
      }

      let attackLoopAnimKey = null;
      if (attackFrames.length > 0) {
        attackLoopAnimKey = `unit_transform_attack_${unitCode}`;
        if (!this.anims.exists(attackLoopAnimKey)) {
          this.anims.create({
            key: attackLoopAnimKey,
            frames: attackFrames.map((_, i) => ({ key: `unit_${unitCode}_transform_attack_${i}` })),
            frameRate: 12,
            repeat: -1
          });
        }
      }

      const transformDurationMs = Math.max(300, Math.floor((transformFrames.length / 14) * 1000));
      const ready = {
        transformAnimKey,
        transformReverseAnimKey,
        attackLoopAnimKey,
        transformDurationMs,
        attackShadowFrameKeys: attackShadowFrames.map((_, i) => `unit_${unitCode}_transform_attack_shadow_${i}`)
      };
      this.transformSkillAnimCache.set(unitCode, ready);
      return ready;
    })();

    this.transformSkillLoadPromises.set(unitCode, promise);
    try {
      return await promise;
    } finally {
      this.transformSkillLoadPromises.delete(unitCode);
    }
  }

  getLightOrbCount(tower) {
    if (!this.isLightOrbPassiveUnit(tower)) return 0;
    const totalLevel = (tower.level || 0) + this.getElementEnhanceLevelForTower(tower);
    return Phaser.Math.Clamp(1 + Math.floor(totalLevel / 5), 1, 4);
  }

  isLightUrCooldownException(tower) {
    return tower?.rank === 'UR' && tower?.element === 'light';
  }

  getSkillCooldownScale(tower) {
    return this.isLightUrCooldownException(tower) ? 1 : 2;
  }

  getSkillCooldownMs(baseMs, tower) {
    return Math.max(1000, Math.round(baseMs * this.getSkillCooldownScale(tower)));
  }

  shouldStartSkillOnCooldown(tower) {
    return tower?.rank === 'UR' || tower?.rank === 'LR';
  }

  getInitialSkillCooldownUntil(baseMs, tower) {
    if (!this.shouldStartSkillOnCooldown(tower)) return 0;
    return this.gameTimeMs + this.getSkillCooldownMs(baseMs, tower);
  }

  getSkillState(tower) {
    if (!tower.skillState) tower.skillState = {};
    if (!tower.skillState.lightOrbActive) {
      tower.skillState.lightOrbActive = {
        cooldownUntil: this.getInitialSkillCooldownUntil(5 * 60 * 1000, tower),
        activeUntil: 0,
        castLockUntil: 0,
        cutscenePlaying: false,
        activeOrbs: []
      };
    }
    if (!tower.skillState.orbitalBeam) {
      tower.skillState.orbitalBeam = {
        cooldownUntil: this.getInitialSkillCooldownUntil(28 * 1000, tower),
        activeUntil: 0,
        castLockUntil: 0,
        cutscenePlaying: false,
        active: false,
        speed: 420,
        radius: 58,
        explosionRadius: 66,
        hitDamage: 0,
        hitIntervalMs: 1000,
        hitCooldownByEnemy: {},
        vfxCooldownByBeam: {},
        beams: [],
        gfx: null
      };
    }
    if (!tower.skillState.dragonTransform) {
      tower.skillState.dragonTransform = {
        cooldownUntil: this.getInitialSkillCooldownUntil(30000, tower),
        activeUntil: 0,
        castLockUntil: 0,
        nextTickAt: 0,
        transforming: false,
        active: false,
        reverting: false,
        loading: false,
        ready: null,
        overlay: null,
        particles: null,
        snowParticles: null
      };
    }
    if (!tower.skillState.infernoTransform) {
      tower.skillState.infernoTransform = {
        cooldownUntil: this.getInitialSkillCooldownUntil(26000, tower),
        activeUntil: 0,
        castLockUntil: 0,
        nextTickAt: 0,
        transforming: false,
        active: false,
        reverting: false,
        loading: false,
        ready: null,
        targetId: null,
        beamDirX: 1,
        beamDirY: 0,
        beamLen: GAME_WIDTH * 1.8,
        beamRadius: 54,
        gfx: null,
        sparks: null
      };
    }
      if (!tower.skillState.shadowOverdrive) {
        tower.skillState.shadowOverdrive = {
        cooldownUntil: this.getInitialSkillCooldownUntil(22000, tower),
        activeUntil: 0,
        castLockUntil: 0,
        active: false,
        transforming: false,
        reverting: false,
        loading: false,
        ready: null,
        summonCount: 0,
        nextSummonAt: 0,
          shadowFrameIndex: 0
        };
      }
      if (!tower.skillState.windTornado) {
        tower.skillState.windTornado = {
          cooldownUntil: this.getInitialSkillCooldownUntil(24000, tower),
          activeUntil: 0,
          castLockUntil: 0,
          active: false,
          transforming: false,
          reverting: false,
          loading: false,
          ready: null,
          nextSpawnAt: 0,
          spawnCount: 0,
          tornadoAnimKey: null,
          tornadoSprites: []
        };
      }
      if (!tower.skillState.meteorStorm) {
        tower.skillState.meteorStorm = {
          cooldownUntil: this.getInitialSkillCooldownUntil(26000, tower),
          activeUntil: 0,
          castLockUntil: 0,
          active: false,
          transforming: false,
          reverting: false,
          loading: false,
          ready: null,
          nextSpawnAt: 0,
          spawnCount: 0,
          spawnTotal: 0,
          meteors: [],
          largeMeteorStarted: false,
          largeMeteorDone: false
        };
      }
      if (!tower.skillState.blueFlameSiphon) {
        tower.skillState.blueFlameSiphon = {
          cooldownUntil: this.getInitialSkillCooldownUntil(30000, tower),
          activeUntil: 0,
          castLockUntil: 0,
          active: false,
          transforming: false,
          reverting: false,
          loading: false,
          ready: null,
          flames: [],
          absorbedCount: 0,
          buffPercent: 0,
          buffUntil: 0
        };
      }
      if (!tower.skillState.frostSpread) {
        tower.skillState.frostSpread = {
          cooldownUntil: this.getInitialSkillCooldownUntil(28000, tower),
          activeUntil: 0,
          castLockUntil: 0,
          nextTickAt: 0,
          active: false,
          transforming: false,
          reverting: false,
          loading: false,
          ready: null,
          expandStartAt: 0,
          expandEndAt: 0,
          damageRadius: 0,
          gfx: null,
          frostMist: null
        };
      }
      if (!tower.skillState.earthRift) {
        tower.skillState.earthRift = {
          cooldownUntil: this.getInitialSkillCooldownUntil(26000, tower),
          activeUntil: 0,
          castLockUntil: 0,
          active: false,
          transforming: false,
          reverting: false,
          loading: false,
          ready: null,
          gfx: null,
          cracks: [],
          expandStartAt: 0,
          expandEndAt: 0,
          radius: 0,
          didBurstDamage: false
        };
      }
      if (!tower.skillState.stormDrive) {
        tower.skillState.stormDrive = {
          cooldownUntil: this.getInitialSkillCooldownUntil(30000, tower),
          activeUntil: 0,
          castLockUntil: 0,
          active: false,
          transforming: false,
          reverting: false,
          loading: false,
          ready: null,
          originX: 0,
          originY: 0,
          dashes: [],
          dashIndex: 0,
          isDashing: false,
          nextDashAt: 0,
          trailParticles: null
        };
      }
      if (!tower.skillState.blackHole) {
        tower.skillState.blackHole = {
          cooldownUntil: this.getInitialSkillCooldownUntil(34000, tower),
          activeUntil: 0,
          castLockUntil: 0,
          active: false,
          transforming: false,
          reverting: false,
          loading: false,
          ready: null,
          centerX: 0,
          centerY: 0,
          radius: 0,
          pullPower: 0,
          didBurstDamage: false,
          originalEnemyStates: {},
          gfx: null,
          particles: null,
          spin: 0
        };
      }
      return tower.skillState.lightOrbActive;
    }

  hasDisplaySkills(tower) {
    return tower?.unitCode === '00650000001'
      || this.isOrbitalBeamSkillUnit(tower)
      || this.isDragonTransformSkillUnit(tower)
      || this.isInfernoTransformSkillUnit(tower)
      || this.isShadowOverdriveSkillUnit(tower)
      || this.isWindTornadoSkillUnit(tower)
      || this.isMeteorStormSkillUnit(tower)
      || this.isBlueFlameSiphonSkillUnit(tower)
      || this.isFrostSpreadSkillUnit(tower)
      || this.isEarthRiftSkillUnit(tower)
      || this.isStormDriveSkillUnit(tower)
      || this.isBlackHoleSkillUnit(tower);
  }

  formatCooldownMmSs(ms) {
    const sec = Math.max(0, Math.ceil(ms / 1000));
    const mm = String(Math.floor(sec / 60)).padStart(2, '0');
    const ss = String(sec % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  }

  renderUnitSkillPanel(tower) {
    if (!this.hud?.skills || !this.hud?.skillsList) return;
    if (!tower || !this.hasDisplaySkills(tower)) {
      this.hud.skills.classList.add('hidden');
      this.hud.skillsList.innerHTML = '';
      this.hideSkillTooltipFloating();
      return;
    }

    if (this.isLightOrbPassiveUnit(tower)) {
      const passiveDesc = '5레벨당 구체 1개 추가(최대 4개)';
      const state = this.getSkillState(tower);
      const cooldownTotalMs = this.getSkillCooldownMs(5 * 60 * 1000, tower);
      const remainingMs = Math.max(0, (state.cooldownUntil || 0) - this.gameTimeMs);
      const cooldownFill = remainingMs > 0
        ? Phaser.Math.Clamp(1 - (remainingMs / cooldownTotalMs), 0, 1)
        : 1;
      const activeDesc = `구체 6개를 소환하고 3분간 유지된다. (쿨타임: ${remainingMs > 0 ? this.formatCooldownMmSs(remainingMs) : '준비완료'})`;
      const passiveDescHtml = `
        <div class="skill-tip-title">성광의 궤도 (패시브)</div>
        <div class="skill-tip-line">매 <span class="skill-v skill-v-time">Lv.5</span>마다 구체 <span class="skill-v skill-v-count">+1</span></div>
        <div class="skill-tip-line">최대 <span class="skill-v skill-v-count">4개</span> 운용</div>
      `;
      const activeDescHtml = `
        <div class="skill-tip-title">천공 성역 (액티브)</div>
        <div class="skill-tip-line">추가 구체 <span class="skill-v skill-v-count">6개</span> 소환</div>
        <div class="skill-tip-line">지속 <span class="skill-v skill-v-time">180초</span> · 쿨 <span class="skill-v skill-v-cd">${remainingMs > 0 ? this.formatCooldownMmSs(remainingMs) : '준비완료'}</span></div>
      `;

      const passiveIcon = 'assets/UI/user_icons/skills/sprite_7_21.png';
      const activeIcon = 'assets/UI/user_icons/skills/sprite_9_21.png';
      if (!this.hud.skillsList.querySelector('.unit-skill-item.skill-passive')) {
        this.hud.skillsList.innerHTML = `
          <div class="unit-skill-item skill-passive skill-element-${tower.element}">
            <img src="${passiveIcon}" alt="패시브 스킬 아이콘">
          </div>
          <div class="unit-skill-item skill-active skill-element-${tower.element}">
            <div class="unit-skill-fill"></div>
            <img src="${activeIcon}" alt="액티브 스킬 아이콘">
          </div>
        `;
      }
      const passiveEl = this.hud.skillsList.querySelector('.unit-skill-item.skill-passive');
      const activeEl = this.hud.skillsList.querySelector('.unit-skill-item.skill-active');
      const activeFillEl = this.hud.skillsList.querySelector('.unit-skill-item.skill-active .unit-skill-fill');
      if (passiveEl) passiveEl.className = `unit-skill-item skill-passive skill-element-${tower.element}`;
      if (activeEl) activeEl.className = `unit-skill-item skill-active skill-element-${tower.element}`;
      if (passiveEl) passiveEl.setAttribute('data-tooltip', passiveDesc);
      if (activeEl) activeEl.setAttribute('data-tooltip', activeDesc);
      if (passiveEl) passiveEl.setAttribute('data-tooltip-html', passiveDescHtml.trim());
      if (activeEl) activeEl.setAttribute('data-tooltip-html', activeDescHtml.trim());
      if (activeFillEl) activeFillEl.style.setProperty('--cool-fill', `${Math.round(cooldownFill * 100)}%`);
    } else if (this.isOrbitalBeamSkillUnit(tower)) {
      const orbital = this.getOrbitalBeamState(tower);
      const cooldownTotalMs = this.getSkillCooldownMs(28 * 1000, tower);
      const remainingMs = Math.max(0, (orbital?.cooldownUntil || 0) - this.gameTimeMs);
      const cooldownFill = remainingMs > 0
        ? Phaser.Math.Clamp(1 - (remainingMs / cooldownTotalMs), 0, 1)
        : 1;
      const status = orbital?.active ? '발동 중' : (remainingMs > 0 ? this.formatCooldownMmSs(remainingMs) : '준비완료');
      const activeDesc = `상/우/하/좌 레이저가 모서리에서 비스듬히 시작해 왕복 1회 후 종료. 적에게 닿는 즉시 공격력 1000% 피해, 같은 적은 1초 후 재피격. (상태: ${status})`;
      const activeDescHtml = `
        <div class="skill-tip-title">사성 궤멸광</div>
        <div class="skill-tip-line">4방향 레이저 <span class="skill-v skill-v-count">왕복 1회</span></div>
        <div class="skill-tip-line">접촉 즉시 <span class="skill-v skill-v-dmg">1000%</span></div>
        <div class="skill-tip-line">재피격 간격 <span class="skill-v skill-v-time">1초</span> · 상태 <span class="skill-v skill-v-cd">${status}</span></div>
      `;
      const activeIcon = 'assets/UI/user_icons/skills/sprite_12_21.png';
      if (!this.hud.skillsList.querySelector('.unit-skill-item.skill-orbital')) {
        this.hud.skillsList.innerHTML = `
          <div class="unit-skill-item skill-orbital skill-element-${tower.element}">
            <div class="unit-skill-fill"></div>
            <img src="${activeIcon}" alt="위성 레이저 스킬 아이콘">
          </div>
        `;
      }
      const activeEl = this.hud.skillsList.querySelector('.unit-skill-item.skill-orbital');
      const activeFillEl = this.hud.skillsList.querySelector('.unit-skill-item.skill-orbital .unit-skill-fill');
      if (activeEl) activeEl.className = `unit-skill-item skill-orbital skill-element-${tower.element}`;
      if (activeEl) activeEl.setAttribute('data-tooltip', activeDesc);
      if (activeEl) activeEl.setAttribute('data-tooltip-html', activeDescHtml.trim());
      if (activeFillEl) activeFillEl.style.setProperty('--cool-fill', `${Math.round(cooldownFill * 100)}%`);
    } else if (this.isDragonTransformSkillUnit(tower)) {
      const state = this.getDragonTransformState(tower);
      const cooldownTotalMs = this.getSkillCooldownMs(30000, tower);
      const remainingMs = Math.max(0, (state?.cooldownUntil || 0) - this.gameTimeMs);
      const cooldownFill = remainingMs > 0
        ? Phaser.Math.Clamp(1 - (remainingMs / cooldownTotalMs), 0, 1)
        : 1;
      const status = state?.active
        ? '변신 중'
        : (state?.reverting
          ? '복귀 중'
          : (state?.transforming ? '변신 준비' : (remainingMs > 0 ? this.formatCooldownMmSs(remainingMs) : '준비완료')));
      const activeDesc = `용으로 변신해 5초간 맵 전체 눈보라를 소환한다. 모든 적에게 1초마다 공격력 500% 피해. (상태: ${status})`;
      const activeDescHtml = `
        <div class="skill-tip-title">빙룡 강림</div>
        <div class="skill-tip-line">용의 형상으로 각성해 눈보라 전개</div>
        <div class="skill-tip-line"><span class="skill-v skill-v-time">5초</span> 동안 매초 <span class="skill-v skill-v-dmg">500%</span> 광역 피해</div>
        <div class="skill-tip-line">상태 <span class="skill-v skill-v-cd">${status}</span></div>
      `;
      const activeIcon = 'assets/unitImage/unitLibrary_256/006/200/00001/skill_icon/sprite_11_40.png';
      if (!this.hud.skillsList.querySelector('.unit-skill-item.skill-dragon')) {
        this.hud.skillsList.innerHTML = `
          <div class="unit-skill-item skill-dragon skill-element-${tower.element}">
            <div class="unit-skill-fill"></div>
            <img src="${activeIcon}" alt="변신 스킬 아이콘">
          </div>
        `;
      }
      const activeEl = this.hud.skillsList.querySelector('.unit-skill-item.skill-dragon');
      const activeFillEl = this.hud.skillsList.querySelector('.unit-skill-item.skill-dragon .unit-skill-fill');
      if (activeEl) activeEl.className = `unit-skill-item skill-dragon skill-element-${tower.element}`;
      if (activeEl) activeEl.setAttribute('data-tooltip', activeDesc);
      if (activeEl) activeEl.setAttribute('data-tooltip-html', activeDescHtml.trim());
      if (activeFillEl) activeFillEl.style.setProperty('--cool-fill', `${Math.round(cooldownFill * 100)}%`);
    } else if (this.isInfernoTransformSkillUnit(tower)) {
      const state = this.getInfernoTransformState(tower);
      const cooldownTotalMs = this.getSkillCooldownMs(26000, tower);
      const remainingMs = Math.max(0, (state?.cooldownUntil || 0) - this.gameTimeMs);
      const cooldownFill = remainingMs > 0
        ? Phaser.Math.Clamp(1 - (remainingMs / cooldownTotalMs), 0, 1)
        : 1;
      const status = state?.active
        ? '발동 중'
        : (state?.reverting
          ? '복귀 중'
          : (state?.transforming ? '변신 준비' : (remainingMs > 0 ? this.formatCooldownMmSs(remainingMs) : '준비완료')));
      const activeDesc = `변신 후 3초간 맵 끝까지 이어지는 초대형 화염 레이저를 발사한다. 적에게 1초마다 공격력 3000% 피해. (상태: ${status})`;
      const activeDescHtml = `
        <div class="skill-tip-title">업화의 심판</div>
        <div class="skill-tip-line">초대형 화염 레이저를 관통 발사</div>
        <div class="skill-tip-line"><span class="skill-v skill-v-time">3초</span> 동안 매초 <span class="skill-v skill-v-dmg">3000%</span> 피해</div>
        <div class="skill-tip-line">상태 <span class="skill-v skill-v-cd">${status}</span></div>
      `;
      const activeIcon = 'assets/UI/user_icons/skills/sprite_15_15.png';
      if (!this.hud.skillsList.querySelector('.unit-skill-item.skill-inferno')) {
        this.hud.skillsList.innerHTML = `
          <div class="unit-skill-item skill-inferno skill-element-${tower.element}">
            <div class="unit-skill-fill"></div>
            <img src="${activeIcon}" alt="화염 변신 스킬 아이콘">
          </div>
        `;
      }
      const activeEl = this.hud.skillsList.querySelector('.unit-skill-item.skill-inferno');
      const activeFillEl = this.hud.skillsList.querySelector('.unit-skill-item.skill-inferno .unit-skill-fill');
      const activeImgEl = this.hud.skillsList.querySelector('.unit-skill-item.skill-inferno img');
      if (activeEl) activeEl.className = `unit-skill-item skill-inferno skill-element-${tower.element}`;
      if (activeImgEl) activeImgEl.src = withCacheBust(activeIcon);
      if (activeEl) activeEl.setAttribute('data-tooltip', activeDesc);
      if (activeEl) activeEl.setAttribute('data-tooltip-html', activeDescHtml.trim());
      if (activeFillEl) activeFillEl.style.setProperty('--cool-fill', `${Math.round(cooldownFill * 100)}%`);
    } else if (this.isWindTornadoSkillUnit(tower)) {
      const state = this.getWindTornadoState(tower);
      const cooldownTotalMs = this.getSkillCooldownMs(24000, tower);
      const remainingMs = Math.max(0, (state?.cooldownUntil || 0) - this.gameTimeMs);
      const cooldownFill = remainingMs > 0
        ? Phaser.Math.Clamp(1 - (remainingMs / cooldownTotalMs), 0, 1)
        : 1;
      const status = state?.active
        ? '폭풍 전개'
        : (state?.reverting
          ? '복귀 중'
          : (state?.transforming ? '변신 중' : (remainingMs > 0 ? this.formatCooldownMmSs(remainingMs) : '준비완료')));
      const activeDesc = `변신 후 5초간 랜덤 적 위치로 토네이도 20회를 흩뿌려 범위 내 적에게 500% 피해. (상태: ${status})`;
      const activeDescHtml = `
        <div class="skill-tip-title">폭풍난무</div>
        <div class="skill-tip-line"><span class="skill-v skill-v-time">5초</span> 동안 토네이도 난사</div>
        <div class="skill-tip-line">총 <span class="skill-v skill-v-count">20회</span> · 적중 피해 <span class="skill-v skill-v-dmg">500%</span></div>
        <div class="skill-tip-line">상태 <span class="skill-v skill-v-cd">${status}</span></div>
      `;
      const activeIcon = 'assets/UI/user_icons/skills/sprite_3_18.png';
      if (!this.hud.skillsList.querySelector('.unit-skill-item.skill-wind-tornado')) {
        this.hud.skillsList.innerHTML = `
          <div class="unit-skill-item skill-wind-tornado skill-element-${tower.element}">
            <div class="unit-skill-fill"></div>
            <img src="${activeIcon}" alt="토네이도 스킬 아이콘">
          </div>
        `;
      }
      const activeEl = this.hud.skillsList.querySelector('.unit-skill-item.skill-wind-tornado');
      const activeFillEl = this.hud.skillsList.querySelector('.unit-skill-item.skill-wind-tornado .unit-skill-fill');
      if (activeEl) activeEl.className = `unit-skill-item skill-wind-tornado skill-element-${tower.element}`;
      if (activeEl) activeEl.setAttribute('data-tooltip', activeDesc);
      if (activeEl) activeEl.setAttribute('data-tooltip-html', activeDescHtml.trim());
      if (activeFillEl) activeFillEl.style.setProperty('--cool-fill', `${Math.round(cooldownFill * 100)}%`);
    } else if (this.isMeteorStormSkillUnit(tower)) {
      const state = this.getMeteorStormState(tower);
      const cooldownTotalMs = this.getSkillCooldownMs(26000, tower);
      const remainingMs = Math.max(0, (state?.cooldownUntil || 0) - this.gameTimeMs);
      const cooldownFill = remainingMs > 0
        ? Phaser.Math.Clamp(1 - (remainingMs / cooldownTotalMs), 0, 1)
        : 1;
      const status = state?.active
        ? '유성 낙하'
        : (state?.reverting
          ? '복귀 중'
          : (state?.transforming ? '변신 중' : (remainingMs > 0 ? this.formatCooldownMmSs(remainingMs) : '준비완료')));
      const activeDesc = `변신 후 10~15개의 암석이 사선으로 낙하해 적중 시 300% 피해. 마지막에는 보스 우선 랜덤 타겟에게 거대 운석이 떨어져 1000% 피해. (상태: ${status})`;
      const activeDescHtml = `
        <div class="skill-tip-title">천암 낙성</div>
        <div class="skill-tip-line">사선 낙하 암석 <span class="skill-v skill-v-count">10~15개</span></div>
        <div class="skill-tip-line">암석 적중 <span class="skill-v skill-v-dmg">300%</span> · 거대 운석 <span class="skill-v skill-v-dmg">1000%</span></div>
        <div class="skill-tip-line">상태 <span class="skill-v skill-v-cd">${status}</span></div>
      `;
      const activeIcon = 'assets/UI/user_icons/skills/sprite_2_19.png';
      if (!this.hud.skillsList.querySelector('.unit-skill-item.skill-meteor-storm')) {
        this.hud.skillsList.innerHTML = `
          <div class="unit-skill-item skill-meteor-storm skill-element-${tower.element}">
            <div class="unit-skill-fill"></div>
            <img src="${activeIcon}" alt="유성 낙하 스킬 아이콘">
          </div>
        `;
      }
      const activeEl = this.hud.skillsList.querySelector('.unit-skill-item.skill-meteor-storm');
      const activeFillEl = this.hud.skillsList.querySelector('.unit-skill-item.skill-meteor-storm .unit-skill-fill');
      const activeImgEl = this.hud.skillsList.querySelector('.unit-skill-item.skill-meteor-storm img');
      if (activeEl) activeEl.className = `unit-skill-item skill-meteor-storm skill-element-${tower.element}`;
      if (activeImgEl) activeImgEl.src = withCacheBust(activeIcon);
      if (activeEl) activeEl.setAttribute('data-tooltip', activeDesc);
      if (activeEl) activeEl.setAttribute('data-tooltip-html', activeDescHtml.trim());
      if (activeFillEl) activeFillEl.style.setProperty('--cool-fill', `${Math.round(cooldownFill * 100)}%`);
    } else if (this.isBlueFlameSiphonSkillUnit(tower)) {
      const state = this.getBlueFlameSiphonState(tower);
      const cooldownTotalMs = this.getSkillCooldownMs(30000, tower);
      const remainingMs = Math.max(0, (state?.cooldownUntil || 0) - this.gameTimeMs);
      const cooldownFill = remainingMs > 0
        ? Phaser.Math.Clamp(1 - (remainingMs / cooldownTotalMs), 0, 1)
        : 1;
      const buffPct = this.getBlueFlameBuffPercent(tower);
      const buffRemainMs = Math.max(0, (state?.buffUntil || 0) - this.gameTimeMs);
      const status = state?.active
        ? '흡수 진행'
        : (state?.reverting
          ? '복귀 중'
          : (state?.transforming ? '변신 중' : (remainingMs > 0 ? this.formatCooldownMmSs(remainingMs) : '준비완료')));
      const activeDesc = `변신 중 모든 적에게 청염 씨앗을 생성(300%). 흡수 완료 시 청염 1개당 공격력 +1%(60초). 현재 버프 ${(buffPct * 100).toFixed(0)}%. (상태: ${status})`;
      const activeDescHtml = `
        <div class="skill-tip-title">청염 수확</div>
        <div class="skill-tip-line">생성 시 적중 <span class="skill-v skill-v-dmg">300%</span></div>
        <div class="skill-tip-line">청염 1개당 공격력 <span class="skill-v skill-v-dmg">+1%</span> · 지속 <span class="skill-v skill-v-time">60초</span></div>
        <div class="skill-tip-line">현재 버프 <span class="skill-v skill-v-count">${(buffPct * 100).toFixed(0)}%</span>${buffRemainMs > 0 ? ` (${this.formatCooldownMmSs(buffRemainMs)})` : ''}</div>
        <div class="skill-tip-line">상태 <span class="skill-v skill-v-cd">${status}</span></div>
      `;
      const activeIcon = 'assets/UI/user_icons/skills/sprite_15_102.png';
      if (!this.hud.skillsList.querySelector('.unit-skill-item.skill-blueflame')) {
        this.hud.skillsList.innerHTML = `
          <div class="unit-skill-item skill-blueflame skill-element-${tower.element}">
            <div class="unit-skill-fill"></div>
            <img src="${activeIcon}" alt="청염 흡수 스킬 아이콘">
          </div>
        `;
      }
      const activeEl = this.hud.skillsList.querySelector('.unit-skill-item.skill-blueflame');
      const activeFillEl = this.hud.skillsList.querySelector('.unit-skill-item.skill-blueflame .unit-skill-fill');
      if (activeEl) activeEl.className = `unit-skill-item skill-blueflame skill-element-${tower.element}`;
      if (activeEl) activeEl.setAttribute('data-tooltip', activeDesc);
      if (activeEl) activeEl.setAttribute('data-tooltip-html', activeDescHtml.trim());
      if (activeFillEl) activeFillEl.style.setProperty('--cool-fill', `${Math.round(cooldownFill * 100)}%`);
    } else if (this.isFrostSpreadSkillUnit(tower)) {
      const state = this.getFrostSpreadState(tower);
      const cooldownTotalMs = this.getSkillCooldownMs(28000, tower);
      const remainingMs = Math.max(0, (state?.cooldownUntil || 0) - this.gameTimeMs);
      const cooldownFill = remainingMs > 0
        ? Phaser.Math.Clamp(1 - (remainingMs / cooldownTotalMs), 0, 1)
        : 1;
      const status = state?.active
        ? '빙결 장악'
        : (state?.reverting
          ? '복귀 중'
          : (state?.transforming ? '변신 중' : (remainingMs > 0 ? this.formatCooldownMmSs(remainingMs) : '준비완료')));
      const activeDesc = `변신 후 서리가 전장을 뒤덮는다. 10초간 매초 100% 피해 + 이동속도 50% 감소. (상태: ${status})`;
      const activeDescHtml = `
        <div class="skill-tip-title">빙천 결계</div>
        <div class="skill-tip-line">유닛 발밑에서 전장 전체로 서리 확산</div>
        <div class="skill-tip-line"><span class="skill-v skill-v-time">10초</span> 동안 매초 <span class="skill-v skill-v-dmg">100%</span> 피해</div>
        <div class="skill-tip-line">이동속도 <span class="skill-v skill-v-count">50%</span> 감소 · 상태 <span class="skill-v skill-v-cd">${status}</span></div>
      `;
      const activeIcon = 'assets/UI/user_icons/skills/sprite_14_20.png';
      if (!this.hud.skillsList.querySelector('.unit-skill-item.skill-frost-spread')) {
        this.hud.skillsList.innerHTML = `
          <div class="unit-skill-item skill-frost-spread skill-element-${tower.element}">
            <div class="unit-skill-fill"></div>
            <img src="${activeIcon}" alt="빙결 확산 스킬 아이콘">
          </div>
        `;
      }
      const activeEl = this.hud.skillsList.querySelector('.unit-skill-item.skill-frost-spread');
      const activeFillEl = this.hud.skillsList.querySelector('.unit-skill-item.skill-frost-spread .unit-skill-fill');
      if (activeEl) activeEl.className = `unit-skill-item skill-frost-spread skill-element-${tower.element}`;
      if (activeEl) activeEl.setAttribute('data-tooltip', activeDesc);
      if (activeEl) activeEl.setAttribute('data-tooltip-html', activeDescHtml.trim());
      if (activeFillEl) activeFillEl.style.setProperty('--cool-fill', `${Math.round(cooldownFill * 100)}%`);
    } else if (this.isEarthRiftSkillUnit(tower)) {
      const state = this.getEarthRiftState(tower);
      const cooldownTotalMs = this.getSkillCooldownMs(26000, tower);
      const remainingMs = Math.max(0, (state?.cooldownUntil || 0) - this.gameTimeMs);
      const cooldownFill = remainingMs > 0
        ? Phaser.Math.Clamp(1 - (remainingMs / cooldownTotalMs), 0, 1)
        : 1;
      const status = state?.active
        ? '대지 파열'
        : (state?.reverting
          ? '복귀 중'
          : (state?.transforming ? '변신 중' : (remainingMs > 0 ? this.formatCooldownMmSs(remainingMs) : '준비완료')));
      const activeDesc = `검은 균열이 번개처럼 퍼져나가며, 발동 시 전체 적에게 공격력 3000% 단발 피해. (상태: ${status})`;
      const activeDescHtml = `
        <div class="skill-tip-title">대지붕괴</div>
        <div class="skill-tip-line">지면이 갈라지며 균열이 전장으로 확산</div>
        <div class="skill-tip-line">전체 적 즉시 <span class="skill-v skill-v-dmg">3000%</span> 피해</div>
        <div class="skill-tip-line">상태 <span class="skill-v skill-v-cd">${status}</span></div>
      `;
      const activeIcon = 'assets/UI/user_icons/skills/sprite_11_33.png';
      if (!this.hud.skillsList.querySelector('.unit-skill-item.skill-earth-rift')) {
        this.hud.skillsList.innerHTML = `
          <div class="unit-skill-item skill-earth-rift skill-element-${tower.element}">
            <div class="unit-skill-fill"></div>
            <img src="${activeIcon}" alt="대지 균열 스킬 아이콘">
          </div>
        `;
      }
      const activeEl = this.hud.skillsList.querySelector('.unit-skill-item.skill-earth-rift');
      const activeFillEl = this.hud.skillsList.querySelector('.unit-skill-item.skill-earth-rift .unit-skill-fill');
      const activeImgEl = this.hud.skillsList.querySelector('.unit-skill-item.skill-earth-rift img');
      if (activeEl) activeEl.className = `unit-skill-item skill-earth-rift skill-element-${tower.element}`;
      if (activeImgEl) activeImgEl.src = withCacheBust(activeIcon);
      if (activeEl) activeEl.setAttribute('data-tooltip', activeDesc);
      if (activeEl) activeEl.setAttribute('data-tooltip-html', activeDescHtml.trim());
      if (activeFillEl) activeFillEl.style.setProperty('--cool-fill', `${Math.round(cooldownFill * 100)}%`);
    } else if (this.isStormDriveSkillUnit(tower)) {
      const state = this.getStormDriveState(tower);
      const cooldownTotalMs = this.getSkillCooldownMs(30000, tower);
      const remainingMs = Math.max(0, (state?.cooldownUntil || 0) - this.gameTimeMs);
      const cooldownFill = remainingMs > 0
        ? Phaser.Math.Clamp(1 - (remainingMs / cooldownTotalMs), 0, 1)
        : 1;
      const buffRemainMs = Math.max(0, (this.globalAllyBuffs?.stormDriveUntil || 0) - this.gameTimeMs);
      const status = state?.active
        ? '질풍 난무'
        : (state?.reverting
          ? '복귀 중'
          : (state?.transforming ? '변신 중' : (remainingMs > 0 ? this.formatCooldownMmSs(remainingMs) : '준비완료')));
      const activeDesc = `변신 후 전장을 초고속으로 누빈다. 발동 시 아군 전체 공격력/공속 100% 증가(15초). (상태: ${status})`;
      const activeDescHtml = `
        <div class="skill-tip-title">요정의 손길</div>
        <div class="skill-tip-line">맵 곳곳을 질주한 뒤 원위치 복귀</div>
        <div class="skill-tip-line">아군 전체 <span class="skill-v skill-v-dmg">공격력 +100%</span> · <span class="skill-v skill-v-count">공속 +100%</span></div>
        <div class="skill-tip-line">지속 <span class="skill-v skill-v-time">15초</span>${buffRemainMs > 0 ? ` · 남은시간 <span class="skill-v skill-v-cd">${this.formatCooldownMmSs(buffRemainMs)}</span>` : ''}</div>
      `;
      const activeIcon = 'assets/UI/user_icons/skills/sprite_11_31.png';
      if (!this.hud.skillsList.querySelector('.unit-skill-item.skill-storm-drive')) {
        this.hud.skillsList.innerHTML = `
          <div class="unit-skill-item skill-storm-drive skill-element-${tower.element}">
            <div class="unit-skill-fill"></div>
            <img src="${activeIcon}" alt="요정의 손길 스킬 아이콘">
          </div>
        `;
      }
      const activeEl = this.hud.skillsList.querySelector('.unit-skill-item.skill-storm-drive');
      const activeFillEl = this.hud.skillsList.querySelector('.unit-skill-item.skill-storm-drive .unit-skill-fill');
      const activeImgEl = this.hud.skillsList.querySelector('.unit-skill-item.skill-storm-drive img');
      if (activeEl) activeEl.className = `unit-skill-item skill-storm-drive skill-element-${tower.element}`;
      if (activeImgEl) activeImgEl.src = withCacheBust(activeIcon);
      if (activeEl) activeEl.setAttribute('data-tooltip', activeDesc);
      if (activeEl) activeEl.setAttribute('data-tooltip-html', activeDescHtml.trim());
      if (activeFillEl) activeFillEl.style.setProperty('--cool-fill', `${Math.round(cooldownFill * 100)}%`);
    } else if (this.isBlackHoleSkillUnit(tower)) {
      const state = this.getBlackHoleState(tower);
      const cooldownTotalMs = this.getSkillCooldownMs(34000, tower);
      const remainingMs = Math.max(0, (state?.cooldownUntil || 0) - this.gameTimeMs);
      const cooldownFill = remainingMs > 0
        ? Phaser.Math.Clamp(1 - (remainingMs / cooldownTotalMs), 0, 1)
        : 1;
      const status = state?.active
        ? '붕괴 중심'
        : (state?.reverting
          ? '복귀 중'
          : (state?.transforming ? '변신 중' : (remainingMs > 0 ? this.formatCooldownMmSs(remainingMs) : '준비완료')));
      const activeDesc = `거대한 블랙홀을 생성해 모든 적을 빨아들이고, 최종 붕괴로 공격력 10000% 피해를 준다. (상태: ${status})`;
      const activeDescHtml = `
        <div class="skill-tip-title">심연의 사건지평선</div>
        <div class="skill-tip-line">모든 적을 중심으로 강제 흡입</div>
        <div class="skill-tip-line">최종 붕괴 시 <span class="skill-v skill-v-dmg">10000%</span> 피해</div>
        <div class="skill-tip-line">상태 <span class="skill-v skill-v-cd">${status}</span></div>
      `;
      const activeIcon = 'assets/UI/user_icons/skills/sprite_13_36.png';
      if (!this.hud.skillsList.querySelector('.unit-skill-item.skill-black-hole')) {
        this.hud.skillsList.innerHTML = `
          <div class="unit-skill-item skill-black-hole skill-element-${tower.element}">
            <div class="unit-skill-fill"></div>
            <img src="${activeIcon}" alt="블랙홀 스킬 아이콘">
          </div>
        `;
      }
      const activeEl = this.hud.skillsList.querySelector('.unit-skill-item.skill-black-hole');
      const activeFillEl = this.hud.skillsList.querySelector('.unit-skill-item.skill-black-hole .unit-skill-fill');
      const activeImgEl = this.hud.skillsList.querySelector('.unit-skill-item.skill-black-hole img');
      if (activeEl) activeEl.className = `unit-skill-item skill-black-hole skill-element-${tower.element}`;
      if (activeImgEl) activeImgEl.src = withCacheBust(activeIcon);
      if (activeEl) activeEl.setAttribute('data-tooltip', activeDesc);
      if (activeEl) activeEl.setAttribute('data-tooltip-html', activeDescHtml.trim());
      if (activeFillEl) activeFillEl.style.setProperty('--cool-fill', `${Math.round(cooldownFill * 100)}%`);
    } else if (this.isShadowOverdriveSkillUnit(tower)) {
      const state = this.getShadowOverdriveState(tower);
      const cooldownTotalMs = this.getSkillCooldownMs(22000, tower);
      const remainingMs = Math.max(0, (state?.cooldownUntil || 0) - this.gameTimeMs);
      const cooldownFill = remainingMs > 0
        ? Phaser.Math.Clamp(1 - (remainingMs / cooldownTotalMs), 0, 1)
        : 1;
      const status = state?.active
        ? '분신 발동 중'
        : (state?.reverting
          ? '복귀 중'
          : (state?.transforming ? '변신 중' : (remainingMs > 0 ? this.formatCooldownMmSs(remainingMs) : '준비완료')));
      const activeDesc = `변신 후 3초간 공격 자세를 유지한다. 0.2초마다 본체에서 잔상이 랜덤 적에게 날아가 총 10회 분신이 생성(1-2-3-4 순환)되며, 도착 시 범위 내 적에게 공격력 500% 피해. (상태: ${status})`;
      const activeDescHtml = `
        <div class="skill-tip-title">환영 난무</div>
        <div class="skill-tip-line">잔상이 적을 추적해 분신을 남긴다</div>
        <div class="skill-tip-line"><span class="skill-v skill-v-time">0.2초</span> 간격 · 총 <span class="skill-v skill-v-count">10회</span></div>
        <div class="skill-tip-line">도착 범위 피해 <span class="skill-v skill-v-dmg">500%</span> · 상태 <span class="skill-v skill-v-cd">${status}</span></div>
      `;
      const activeIcon = 'assets/UI/user_icons/skills/sprite_2_35.png';
      if (!this.hud.skillsList.querySelector('.unit-skill-item.skill-shadow-overdrive')) {
        this.hud.skillsList.innerHTML = `
          <div class="unit-skill-item skill-shadow-overdrive skill-element-${tower.element}">
            <div class="unit-skill-fill"></div>
            <img src="${activeIcon}" alt="오버드라이브 스킬 아이콘">
          </div>
        `;
      }
      const activeEl = this.hud.skillsList.querySelector('.unit-skill-item.skill-shadow-overdrive');
      const activeFillEl = this.hud.skillsList.querySelector('.unit-skill-item.skill-shadow-overdrive .unit-skill-fill');
      if (activeEl) activeEl.className = `unit-skill-item skill-shadow-overdrive skill-element-${tower.element}`;
      if (activeEl) activeEl.setAttribute('data-tooltip', activeDesc);
      if (activeEl) activeEl.setAttribute('data-tooltip-html', activeDescHtml.trim());
      if (activeFillEl) activeFillEl.style.setProperty('--cool-fill', `${Math.round(cooldownFill * 100)}%`);
    }

    if (this.skillTooltipFloatingEl?.parentElement && this.skillTooltipPressItem?.isConnected) {
      this.showSkillTooltipFloating(this.skillTooltipPressItem);
    }
    this.hud.skills.classList.remove('hidden');
  }

  isLightOrbActiveSkillRunning(tower, now = this.gameTimeMs) {
    const state = this.getSkillState(tower);
    return now < state.activeUntil;
  }

  tryTriggerLightOrbActiveSkill(tower, now) {
    if (!this.isLightOrbActiveSkillUnit(tower) || !tower?.sprite?.active) return;
    if (!this.skillCutsceneAssetByUnit?.[tower.unitCode]) {
      this.resolveSkillCutsceneAsset(tower.unitCode);
      return;
    }
    const state = this.getSkillState(tower);
    if (state.cutscenePlaying) return;
    if (now < state.cooldownUntil) return;
    if (now < state.castLockUntil) return;
    if (this.aliveEnemiesCount() <= 0) return;

    state.cutscenePlaying = true;
    state.cooldownUntil = now + this.getSkillCooldownMs(5 * 60 * 1000, tower);
    state.activeUntil = now + (3 * 60 * 1000);
    state.castLockUntil = now + 1800;

    this.playTowerSkillCutscene(tower, () => {
      state.cutscenePlaying = false;
      this.syncActiveSkillOrbs(tower, this.time.now, this.gameTimeMs);
    });
  }

  refreshSpeedButton() {
    if (!this.hud?.speedBtn) return;
    const arrowCount = Math.max(1, Math.min(3, Math.round(this.gameSpeed)));
    this.hud.speedBtn.textContent = '>'.repeat(arrowCount);
  }

  applyGameSpeed(multiplier = 1) {
    const next = this.speedMultipliers.includes(multiplier) ? multiplier : 1;
    this.gameSpeed = next;
    if (this.time) this.time.timeScale = next;
    if (this.tweens) this.tweens.timeScale = next;
    if (this.anims) this.anims.globalTimeScale = next;
    this.refreshSpeedButton();
  }

  cycleGameSpeed() {
    this.speedIndex = (this.speedIndex + 1) % this.speedMultipliers.length;
    const next = this.speedMultipliers[this.speedIndex];
    this.applyGameSpeed(next);
  }

  playTowerSkillCutscene(tower, onComplete) {
    const cutsceneMeta = this.getCutsceneMetaForTower(tower);
    const bgColor = cutsceneMeta.bgColor;
    const cutsceneFrames = this.skillCutsceneAssetByUnit[tower?.unitCode] || [];
    this.playSkillCutsceneSfx();
    const overlay = this.add.rectangle(
      GAME_WIDTH / 2,
      GAME_HEIGHT / 2,
      GAME_WIDTH,
      GAME_HEIGHT,
      bgColor,
      0
    );
    overlay.setDepth(995);

    this.tweens.add({
      targets: overlay,
      alpha: 0.7,
      duration: 180,
      ease: 'Sine.Out'
    });
    const root = document.getElementById('app-root');
    const canvas = this.game?.canvas;
    if (!root || !canvas || cutsceneFrames.length <= 0) {
      this.time.delayedCall(1300, () => {
        if (overlay?.active) overlay.destroy();
        if (onComplete) onComplete();
      });
      return;
    }

    const rootRect = root.getBoundingClientRect();
    const safeRect = canvas.getBoundingClientRect();
    const toRootX = (wx) => (safeRect.left - rootRect.left) + ((wx / GAME_WIDTH) * safeRect.width);
    const toRootY = (wy) => (safeRect.top - rootRect.top) + ((wy / GAME_HEIGHT) * safeRect.height);

    const layer = document.createElement('div');
    layer.style.position = 'absolute';
    layer.style.left = '0';
    layer.style.top = '0';
    layer.style.width = '100%';
    layer.style.height = '100%';
    layer.style.pointerEvents = 'none';
    layer.style.zIndex = '997';
    const displaySize = Math.floor(Math.min(safeRect.width * 0.96, safeRect.height * 0.96));
    const sheetMeta = this.skillCutsceneSheetMetaByUnit?.[tower?.unitCode] || null;
    let frameTimer = null;
    let visualEl = null;

    if (sheetMeta?.path && sheetMeta.frameCount > 1) {
      const canvasEl = document.createElement('canvas');
      canvasEl.width = 256;
      canvasEl.height = 256;
      canvasEl.style.position = 'absolute';
      canvasEl.style.left = `${toRootX(GAME_WIDTH * 0.5)}px`;
      canvasEl.style.top = `${toRootY(GAME_HEIGHT * 0.5)}px`;
      canvasEl.style.width = `${displaySize}px`;
      canvasEl.style.height = `${displaySize}px`;
      canvasEl.style.imageRendering = 'pixelated';
      canvasEl.style.opacity = '0.96';
      canvasEl.style.transform = 'translate(-130%, 120%)';
      canvasEl.style.transition = 'transform 230ms cubic-bezier(0.34,1.56,0.64,1), opacity 230ms ease';
      layer.appendChild(canvasEl);
      root.appendChild(layer);
      visualEl = canvasEl;

      const ctx = canvasEl.getContext('2d');
      const drawFromSource = (source) => {
        if (!source) return;
        const cols = 6;
        const rows = 4;
        const fw = Math.floor(source.width / cols);
        const fh = Math.floor(source.height / rows);
        if (fw <= 0 || fh <= 0) return;
        const maxFrames = cols * rows;
        const configuredFrameCount = Number.isFinite(sheetMeta.frameCount) ? Number(sheetMeta.frameCount) : 0;
        const useFrames = Math.max(1, Math.min(configuredFrameCount > 0 ? configuredFrameCount : maxFrames, maxFrames));
        let frameIndex = 0;
        const drawFrame = () => {
          if (!canvasEl.isConnected) return;
          const idx = frameIndex % useFrames;
          const cx = idx % cols;
          const cy = Math.floor(idx / cols);
          ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);
          ctx.drawImage(
            source,
            cx * fw,
            cy * fh,
            fw,
            fh,
            0,
            0,
            256,
            256
          );
          frameIndex = (frameIndex + 1) % useFrames;
        };
        drawFrame();
        frameTimer = setInterval(() => {
          drawFrame();
        }, 60);
      };
      const cachedSource = this.getPreloadedCutsceneImage(sheetMeta.path);
      if (cachedSource?.complete) {
        drawFromSource(cachedSource);
      } else {
        this.preloadCutsceneImage(sheetMeta.path).then((img) => {
          drawFromSource(img);
        });
      }
    } else {
      const img = document.createElement('img');
      const resolveFrameSrc = (frame) => (typeof frame === 'string' && frame.startsWith('data:') ? frame : withCacheBust(frame));
      img.src = resolveFrameSrc(cutsceneFrames[0]);
      img.alt = 'skill_cutscene_sprite';
      img.style.position = 'absolute';
      img.style.left = `${toRootX(GAME_WIDTH * 0.5)}px`;
      img.style.top = `${toRootY(GAME_HEIGHT * 0.5)}px`;
      img.style.width = `${displaySize}px`;
      img.style.height = `${displaySize}px`;
      img.style.objectFit = 'contain';
      img.style.imageRendering = 'pixelated';
      img.style.opacity = '0.96';
      img.style.transform = 'translate(-130%, 120%)';
      img.style.transition = 'transform 230ms cubic-bezier(0.34,1.56,0.64,1), opacity 230ms ease';
      layer.appendChild(img);
      root.appendChild(layer);
      visualEl = img;

      let frameIndex = 0;
      frameTimer = setInterval(() => {
        frameIndex = (frameIndex + 1) % cutsceneFrames.length;
        img.src = resolveFrameSrc(cutsceneFrames[frameIndex]);
      }, 60);
    }

    requestAnimationFrame(() => {
      if (visualEl) visualEl.style.transform = 'translate(-50%, -50%)';
    });

    this.time.delayedCall(1230, () => {
      if (visualEl) {
        visualEl.style.transform = 'translate(120%, -140%)';
        visualEl.style.opacity = '0';
      }

      this.tweens.add({
        targets: overlay,
        alpha: 0.0,
        duration: 230,
        ease: 'Sine.In',
        onComplete: () => {
          if (overlay?.active) overlay.destroy();
        }
      });

      this.time.delayedCall(300, () => {
        if (frameTimer) clearInterval(frameTimer);
        if (layer.parentElement) layer.parentElement.removeChild(layer);
        if (onComplete) onComplete();
      });
    });
  }

  playSkillCutsceneSfx() {
    try {
      const audioCtx = this.sound?.context;
      if (!audioCtx || typeof audioCtx.createOscillator !== 'function') return;
      if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }

      const now = audioCtx.currentTime;
      const master = audioCtx.createGain();
      master.gain.setValueAtTime(0.0001, now);
      master.gain.linearRampToValueAtTime(0.045, now + 0.02);
      master.gain.exponentialRampToValueAtTime(0.0001, now + 0.5);
      master.connect(audioCtx.destination);

      const oscA = audioCtx.createOscillator();
      oscA.type = 'triangle';
      oscA.frequency.setValueAtTime(520, now);
      oscA.frequency.exponentialRampToValueAtTime(860, now + 0.18);
      oscA.frequency.exponentialRampToValueAtTime(460, now + 0.48);

      const oscB = audioCtx.createOscillator();
      oscB.type = 'sine';
      oscB.frequency.setValueAtTime(260, now);
      oscB.frequency.exponentialRampToValueAtTime(420, now + 0.24);
      oscB.frequency.exponentialRampToValueAtTime(230, now + 0.5);

      const gainB = audioCtx.createGain();
      gainB.gain.setValueAtTime(0.55, now);

      oscA.connect(master);
      oscB.connect(gainB);
      gainB.connect(master);

      oscA.start(now);
      oscB.start(now);
      oscA.stop(now + 0.52);
      oscB.stop(now + 0.52);
      oscA.onended = () => {
        try {
          oscA.disconnect();
          oscB.disconnect();
          gainB.disconnect();
          master.disconnect();
        } catch (error) {
          // no-op
        }
      };
    } catch (error) {
      // Audio unavailable on some browsers/devices.
    }
  }

  syncActiveSkillOrbs(tower, renderNow, skillNow = renderNow) {
    if (!tower?.sprite?.active) return;
    const state = this.getSkillState(tower);
    const active = skillNow < state.activeUntil;
    const neededCount = active ? 6 : 0;
    if (!Array.isArray(state.activeOrbs)) state.activeOrbs = [];

    while (state.activeOrbs.length < neededCount) {
      const orb = this.add.image(tower.sprite.x, tower.sprite.y, 'passive_light_orb');
      orb.setDepth(tower.sprite.depth + 2);
      orb.setScale(this.scaleEffectSize(0.8));
      orb.setBlendMode(Phaser.BlendModes.ADD);
      state.activeOrbs.push(orb);
    }

    while (state.activeOrbs.length > neededCount) {
      const orb = state.activeOrbs.pop();
      if (orb?.active) orb.destroy();
    }

    if (!active || state.activeOrbs.length === 0) return;
    const cx = tower.sprite.x;
    const cy = tower.sprite.y - tower.sprite.displayHeight * 0.36;
    const radiusX = 48;
    const radiusY = 18;
    const t = renderNow * 0.003;
    for (let i = 0; i < state.activeOrbs.length; i += 1) {
      const orb = state.activeOrbs[i];
      if (!orb?.active) continue;
      const angle = t + ((Math.PI * 2 * i) / state.activeOrbs.length);
      orb.setPosition(cx + Math.cos(angle) * radiusX, cy + Math.sin(angle) * radiusY);
    }
  }

  getOrbitalBeamState(tower) {
    if (!tower) return null;
    this.getSkillState(tower);
    return tower.skillState?.orbitalBeam || null;
  }

  getDragonTransformState(tower) {
    if (!tower) return null;
    this.getSkillState(tower);
    return tower.skillState?.dragonTransform || null;
  }

  getInfernoTransformState(tower) {
    if (!tower) return null;
    this.getSkillState(tower);
    return tower.skillState?.infernoTransform || null;
  }

  getShadowOverdriveState(tower) {
    if (!tower) return null;
    this.getSkillState(tower);
    return tower.skillState?.shadowOverdrive || null;
  }

  getWindTornadoState(tower) {
    if (!tower) return null;
    this.getSkillState(tower);
    return tower.skillState?.windTornado || null;
  }

  getMeteorStormState(tower) {
    if (!tower) return null;
    this.getSkillState(tower);
    return tower.skillState?.meteorStorm || null;
  }

  getBlueFlameSiphonState(tower) {
    if (!tower) return null;
    this.getSkillState(tower);
    return tower.skillState?.blueFlameSiphon || null;
  }

  getFrostSpreadState(tower) {
    if (!tower) return null;
    this.getSkillState(tower);
    return tower.skillState?.frostSpread || null;
  }

  getEarthRiftState(tower) {
    if (!tower) return null;
    this.getSkillState(tower);
    return tower.skillState?.earthRift || null;
  }

  getStormDriveState(tower) {
    if (!tower) return null;
    this.getSkillState(tower);
    return tower.skillState?.stormDrive || null;
  }

  getBlackHoleState(tower) {
    if (!tower) return null;
    this.getSkillState(tower);
    return tower.skillState?.blackHole || null;
  }

  getOrCreatePingPongAnimFromBase(baseAnimKey, newAnimKey, frameRate = 14) {
    if (!baseAnimKey || !newAnimKey) return null;
    if (!this.anims.exists(baseAnimKey)) return null;
    if (this.anims.exists(newAnimKey)) return newAnimKey;
    const base = this.anims.get(baseAnimKey);
    const keys = (base?.frames || []).map((f) => f.frame?.textureKey || f.textureFrame || f.key).filter(Boolean);
    if (keys.length <= 0) return null;
    const forward = keys.map((k) => ({ key: k }));
    const reverseKeys = keys.slice(1, Math.max(1, keys.length - 1)).reverse();
    const reverse = reverseKeys.map((k) => ({ key: k }));
    this.anims.create({
      key: newAnimKey,
      frames: [...forward, ...reverse],
      frameRate: Math.max(1, frameRate),
      repeat: -1
    });
    return newAnimKey;
  }

  getOrCreateLoopAnimFromBase(baseAnimKey, newAnimKey, frameRate = 14) {
    if (!baseAnimKey || !newAnimKey) return null;
    if (!this.anims.exists(baseAnimKey)) return null;
    if (this.anims.exists(newAnimKey)) return newAnimKey;
    const base = this.anims.get(baseAnimKey);
    const frames = (base?.frames || []).map((f) => ({ key: f.frame?.textureKey || f.textureFrame || f.key })).filter((f) => f.key);
    if (frames.length <= 0) return null;
    this.anims.create({
      key: newAnimKey,
      frames,
      frameRate: Math.max(1, frameRate),
      repeat: -1
    });
    return newAnimKey;
  }

  async ensureWindTornadoAssetsReady(unitCode) {
    const baseReady = await this.ensureDragonTransformAssetsReady(unitCode);
    if (!baseReady || !unitCode) return null;

    const m = String(unitCode).match(/^(\d{3})(\d{3})(\d{5})$/);
    if (!m) return baseReady;
    const [, rankCode, elementCode, serial] = m;
    const tornadoPrefix = `assets/unitImage/unitLibrary_256/${rankCode}/${elementCode}/${serial}/tornado/`.toLowerCase();
    const tornadoFrames = naturalSortPaths(
      discoveredPngFiles.filter((p) => {
        const lower = p.toLowerCase();
        return lower.startsWith(tornadoPrefix) && /\.(png|jpg|jpeg|webp)$/i.test(lower);
      })
    );
    for (let i = 0; i < tornadoFrames.length; i += 1) {
      const key = `unit_${unitCode}_tornado_${i}`;
      if (!this.textures.exists(key)) this.load.image(key, withCacheBust(tornadoFrames[i]));
    }
    if (this.load.list.size > 0) {
      await new Promise((resolve) => {
        this.load.once(Phaser.Loader.Events.COMPLETE, resolve);
        this.load.start();
      });
    }

    let tornadoAnimKey = null;
    if (tornadoFrames.length > 0) {
      tornadoAnimKey = `unit_tornado_pingpong_${unitCode}`;
      if (!this.anims.exists(tornadoAnimKey)) {
        const forward = tornadoFrames.map((_, i) => ({ key: `unit_${unitCode}_tornado_${i}` }));
        const reverse = tornadoFrames.slice(1, Math.max(1, tornadoFrames.length - 1)).map((_, i) => ({
          key: `unit_${unitCode}_tornado_${Math.max(1, tornadoFrames.length - 2) - i}`
        }));
        this.anims.create({
          key: tornadoAnimKey,
          frames: [...forward, ...reverse],
          frameRate: 20,
          repeat: -1
        });
      }
    }
    return { ...baseReady, tornadoAnimKey, tornadoFrameCount: tornadoFrames.length };
  }

  async ensureMeteorStormAssetsReady(unitCode) {
    const baseReady = await this.ensureDragonTransformAssetsReady(unitCode);
    if (!baseReady || !unitCode) return null;

    const m = String(unitCode).match(/^(\d{3})(\d{3})(\d{5})$/);
    if (!m) return baseReady;
    const [, rankCode, elementCode, serial] = m;
    const rootA = `assets/unitImage/unitLibrary_256/${rankCode}/${elementCode}/${serial}/transform/skill/`.toLowerCase();
    const rootB = `assets/unitImage/unitLibrary_256/${rankCode}/${elementCode}/${serial}/transfrom/skill/`.toLowerCase();
    const rootC = `assets/unitImage/unitLibrary_256/${rankCode}/${elementCode}/${serial}/tramsform/skill/`.toLowerCase();
    const skillFrames = naturalSortPaths(
      discoveredPngFiles.filter((p) => {
        const lower = p.toLowerCase();
        return (lower.startsWith(rootA) || lower.startsWith(rootB) || lower.startsWith(rootC))
          && /\.(png|jpg|jpeg|webp)$/i.test(lower);
      })
    );
    for (let i = 0; i < skillFrames.length; i += 1) {
      const key = `unit_${unitCode}_meteor_skill_${i}`;
      if (!this.textures.exists(key)) this.load.image(key, withCacheBust(skillFrames[i]));
    }
    if (this.load.list.size > 0) {
      await new Promise((resolve) => {
        this.load.once(Phaser.Loader.Events.COMPLETE, resolve);
        this.load.start();
      });
    }

    let skillLoopAnimKey = null;
    if (skillFrames.length > 0) {
      skillLoopAnimKey = `unit_meteor_skill_loop_${unitCode}`;
      if (!this.anims.exists(skillLoopAnimKey)) {
        this.anims.create({
          key: skillLoopAnimKey,
          frames: skillFrames.map((_, i) => ({ key: `unit_${unitCode}_meteor_skill_${i}` })),
          frameRate: 12,
          repeat: -1
        });
      }
    }
    return { ...baseReady, skillLoopAnimKey };
  }

  ensureMeteorRockTextures() {
    const makeRock = (key, size) => {
      if (this.textures.exists(key)) return;
      const canvas = this.textures.createCanvas(key, size, size);
      const ctx = canvas.getContext();
      const cx = size / 2;
      const cy = size / 2;
      const baseR = size * 0.34;
      ctx.clearRect(0, 0, size, size);
      ctx.beginPath();
      for (let i = 0; i < 12; i += 1) {
        const a = (Math.PI * 2 * i) / 12;
        const r = baseR * (0.82 + Math.random() * 0.38);
        const x = cx + Math.cos(a) * r;
        const y = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fillStyle = '#705f4f';
      ctx.fill();
      ctx.lineWidth = Math.max(1, size * 0.03);
      ctx.strokeStyle = '#3b342c';
      ctx.stroke();

      ctx.globalAlpha = 0.22;
      ctx.fillStyle = '#c8b9a8';
      ctx.beginPath();
      ctx.arc(cx - size * 0.1, cy - size * 0.1, size * 0.16, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      ctx.fillStyle = '#1b1816';
      const dots = Math.max(6, Math.floor(size * 0.08));
      for (let i = 0; i < dots; i += 1) {
        const a = Math.random() * Math.PI * 2;
        const r = baseR * Math.random() * 0.72;
        const x = cx + Math.cos(a) * r;
        const y = cy + Math.sin(a) * r;
        const rr = Math.max(1, size * (0.014 + Math.random() * 0.02));
        ctx.beginPath();
        ctx.arc(x, y, rr, 0, Math.PI * 2);
        ctx.fill();
      }
      canvas.refresh();
    };
    makeRock('meteor_rock_small', 64);
    makeRock('meteor_rock_big', 120);
  }

  endMeteorStormSkill(tower, state, immediate = false) {
    if (!tower || !state) return;
    if (immediate && Array.isArray(state.meteors)) {
      for (const m of state.meteors) {
        if (m?.active) m.destroy();
      }
      state.meteors = [];
    }
    state.active = false;
    state.transforming = false;
    state.reverting = false;
    state.spawnCount = 0;
    state.spawnTotal = 0;
    state.nextSpawnAt = 0;
    state.largeMeteorStarted = false;
    state.largeMeteorDone = false;
    tower.attackAnimOverrideKey = null;
    if (tower?.sprite?.active) {
      if (tower.idleAnimKey && this.anims.exists(tower.idleAnimKey)) {
        tower.sprite.play(tower.idleAnimKey, true);
      }
      tower.sprite.setInteractive();
      applyCenteredRectHitArea(tower.sprite);
      this.input.setDraggable(tower.sprite);
    }
    tower.isSkillLocked = false;
  }

  tryTriggerMeteorStormSkill(tower, now) {
    if (!this.isMeteorStormSkillUnit(tower) || !tower?.sprite?.active) return;
    const state = this.getMeteorStormState(tower);
    if (!state || state.active || state.transforming || state.reverting) return;
    if (now < state.cooldownUntil) return;
    if (now < state.castLockUntil) return;
    if (this.aliveEnemiesCount() <= 0) return;

    if (!state.ready && !state.loading) {
      state.loading = true;
      this.ensureMeteorStormAssetsReady(tower.unitCode).then((ready) => {
        state.ready = ready;
      }).finally(() => {
        state.loading = false;
      });
      return;
    }
    if (!state.ready) return;

    this.ensureMeteorRockTextures();
    state.transforming = true;
    state.castLockUntil = now + 1200;
    state.cooldownUntil = now + this.getSkillCooldownMs(26000, tower);
    tower.isSkillLocked = true;
    tower.sprite.disableInteractive();
    tower.sprite.play(state.ready.transformAnimKey, true);
    tower.sprite.once(`animationcomplete-${state.ready.transformAnimKey}`, () => {
      if (!tower?.sprite?.active) return;
      state.transforming = false;
      state.active = true;
      state.activeUntil = this.gameTimeMs + 3600;
      state.nextSpawnAt = this.gameTimeMs;
      state.spawnCount = 0;
      state.spawnTotal = Phaser.Math.Between(10, 15);
      state.largeMeteorStarted = false;
      state.largeMeteorDone = false;
      state.meteors = [];
      const loopKey = state.ready.skillLoopAnimKey || state.ready.attackLoopAnimKey || tower.skillAnimKey;
      if (loopKey && this.anims.exists(loopKey)) {
        tower.sprite.play(loopKey, true);
      }
    });
  }

  spawnMeteorStormRock(tower, state) {
    if (!tower?.sprite?.active) return;
    const aliveTargets = this.enemies.filter((e) => e?.alive && e?.sprite?.active);
    if (aliveTargets.length <= 0) return;
    const target = Phaser.Utils.Array.GetRandom(aliveTargets);
    const tx = Phaser.Math.Clamp(target.sprite.x + Phaser.Math.Between(-22, 22), 16, GAME_WIDTH - 16);
    const ty = Phaser.Math.Clamp(target.sprite.y + Phaser.Math.Between(-22, 22), 16, GAME_HEIGHT - 16);
    const sx = tx - Phaser.Math.Between(220, 320);
    const sy = ty - Phaser.Math.Between(280, 420);
    const rock = this.add.image(sx, sy, 'meteor_rock_small').setDepth(19);
    rock.setScale(this.scaleEffectSize(Phaser.Math.FloatBetween(0.72, 0.94)));
    rock.rotation = Phaser.Math.FloatBetween(-0.7, 0.7);
    if (!Array.isArray(state.meteors)) state.meteors = [];
    state.meteors.push(rock);

    this.tweens.add({
      targets: rock,
      x: tx,
      y: ty,
      rotation: rock.rotation + Phaser.Math.FloatBetween(1.6, 2.5),
      duration: Phaser.Math.Between(420, 560),
      ease: 'Quad.In',
      onComplete: () => {
        if (rock?.active) rock.destroy();
        const hitRadius = 52;
        const shock = this.add.circle(tx, ty, hitRadius, 0x7b6451, 0.36).setDepth(18.5);
        shock.setStrokeStyle(2, 0xc4a37a, 0.9);
        this.tweens.add({
          targets: shock,
          alpha: 0,
          scaleX: 1.45,
          scaleY: 1.45,
          duration: 240,
          ease: 'Cubic.Out',
          onComplete: () => { if (shock?.active) shock.destroy(); }
        });
        const damage = this.getTowerDamage(tower) * 3;
        for (const enemy of this.enemies) {
          if (!enemy?.alive || !enemy?.sprite?.active) continue;
          if (Phaser.Math.Distance.Between(enemy.sprite.x, enemy.sprite.y, tx, ty) > hitRadius) continue;
          this.spawnImpactEffect('earth', enemy.sprite.x, enemy.sprite.y);
          this.applyDamage(enemy, damage, tower);
        }
      }
    });
  }

  spawnMeteorStormFinalRock(tower, state) {
    if (!tower?.sprite?.active || state.largeMeteorStarted) return;
    state.largeMeteorStarted = true;
    const alive = this.enemies.filter((e) => e?.alive && e?.sprite?.active);
    if (alive.length <= 0) {
      state.largeMeteorDone = true;
      return;
    }
    const bosses = alive.filter((e) => e.isBoss);
    const target = bosses.length > 0
      ? Phaser.Utils.Array.GetRandom(bosses)
      : Phaser.Utils.Array.GetRandom(alive);
    const tx = Phaser.Math.Clamp(target.sprite.x, 24, GAME_WIDTH - 24);
    const ty = Phaser.Math.Clamp(target.sprite.y, 24, GAME_HEIGHT - 24);
    const sx = tx - Phaser.Math.Between(240, 320);
    const sy = -140;
    const rock = this.add.image(sx, sy, 'meteor_rock_big').setDepth(20);
    rock.setScale(this.scaleEffectSize(1.36));
    if (!Array.isArray(state.meteors)) state.meteors = [];
    state.meteors.push(rock);
    this.tweens.add({
      targets: rock,
      x: tx,
      y: ty,
      rotation: Phaser.Math.FloatBetween(-0.6, 0.6),
      duration: 1300,
      ease: 'Sine.In',
      onComplete: () => {
        if (rock?.active) rock.destroy();
        const blast = this.add.circle(tx, ty, 170, 0x8f7861, 0.34).setDepth(19);
        blast.setStrokeStyle(3, 0xe2c399, 0.85);
        this.tweens.add({
          targets: blast,
          alpha: 0,
          scaleX: 1.25,
          scaleY: 1.25,
          duration: 380,
          ease: 'Quad.Out',
          onComplete: () => { if (blast?.active) blast.destroy(); }
        });
        // Small shard burst (visual only)
        const shardCount = Phaser.Math.Between(10, 14);
        for (let i = 0; i < shardCount; i += 1) {
          const shard = this.add.image(tx, ty, 'meteor_rock_small').setDepth(19.5);
          shard.setScale(this.scaleEffectSize(Phaser.Math.FloatBetween(0.22, 0.36)));
          shard.rotation = Phaser.Math.FloatBetween(-Math.PI, Math.PI);
          const a = Phaser.Math.FloatBetween(0, Math.PI * 2);
          const d = Phaser.Math.Between(48, 120);
          const ex = tx + Math.cos(a) * d;
          const ey = ty + Math.sin(a) * d + Phaser.Math.Between(-18, 12);
          this.tweens.add({
            targets: shard,
            x: ex,
            y: ey,
            rotation: shard.rotation + Phaser.Math.FloatBetween(-2.8, 2.8),
            alpha: { from: 0.96, to: 0 },
            duration: Phaser.Math.Between(420, 620),
            ease: 'Quad.Out',
            onComplete: () => { if (shard?.active) shard.destroy(); }
          });
        }

        const damage = this.getTowerDamage(tower) * 10;
        const aoeRadius = 170;
        for (const enemy of this.enemies) {
          if (!enemy?.alive || !enemy?.sprite?.active) continue;
          if (Phaser.Math.Distance.Between(enemy.sprite.x, enemy.sprite.y, tx, ty) > aoeRadius) continue;
          this.spawnImpactEffect('earth', enemy.sprite.x, enemy.sprite.y);
          this.applyDamage(enemy, damage, tower);
        }
        state.largeMeteorDone = true;
      }
    });
  }

  updateMeteorStormSkill(tower, now) {
    if (!this.isMeteorStormSkillUnit(tower) || !tower?.sprite?.active) return;
    const state = this.getMeteorStormState(tower);
    if (!state || !state.active) return;

    if (now >= state.nextSpawnAt && state.spawnCount < state.spawnTotal) {
      this.spawnMeteorStormRock(tower, state);
      state.spawnCount += 1;
      state.nextSpawnAt = now + Phaser.Math.Between(180, 260);
    }

    if (state.spawnCount >= state.spawnTotal && now >= state.activeUntil && !state.largeMeteorStarted) {
      this.spawnMeteorStormFinalRock(tower, state);
    }

    state.meteors = (state.meteors || []).filter((m) => m?.active);
    if (state.largeMeteorDone && state.meteors.length <= 0) {
      this.endMeteorStormSkill(tower, state);
    }
  }

  endBlueFlameSiphonSkill(tower, state, immediate = false) {
    if (!tower || !state) return;
    if (Array.isArray(state.flames)) {
      for (const f of state.flames) {
        if (f?.sprite?.active) f.sprite.destroy();
      }
      state.flames = [];
    }
    state.active = false;
    state.transforming = false;
    state.reverting = false;
    state.absorbedCount = 0;
    if (immediate || !tower?.sprite?.active || !state?.ready?.transformReverseAnimKey) {
      if (tower?.sprite?.active) {
        if (tower.idleAnimKey && this.anims.exists(tower.idleAnimKey)) {
          tower.sprite.play(tower.idleAnimKey, true);
        }
        tower.sprite.setInteractive();
        applyCenteredRectHitArea(tower.sprite);
        this.input.setDraggable(tower.sprite);
      }
      tower.isSkillLocked = false;
      return;
    }

    state.reverting = true;
    tower.sprite.play(state.ready.transformReverseAnimKey, true);
    tower.sprite.once(`animationcomplete-${state.ready.transformReverseAnimKey}`, () => {
      if (!tower?.sprite?.active) return;
      state.reverting = false;
      if (tower.idleAnimKey && this.anims.exists(tower.idleAnimKey)) {
        tower.sprite.play(tower.idleAnimKey, true);
      }
      tower.sprite.setInteractive();
      applyCenteredRectHitArea(tower.sprite);
      this.input.setDraggable(tower.sprite);
      tower.isSkillLocked = false;
    });
  }

  spawnBlueFlameSeed(tower, state, enemy, now) {
    if (!tower?.sprite?.active || !enemy?.alive || !enemy?.sprite?.active) return;
    const flame = this.add.image(enemy.sprite.x, enemy.sprite.y - 8, 'proj_ice').setDepth(19);
    flame.setTint(0x6fd6ff);
    flame.setBlendMode(Phaser.BlendModes.ADD);
    flame.setScale(this.scaleEffectSize(0.42));
    flame.setAlpha(0.92);

    const tx = tower.sprite.x;
    const ty = tower.sprite.y - tower.sprite.displayHeight * 0.28;
    const vx = tx - enemy.sprite.x;
    const vy = ty - enemy.sprite.y;
    const len = Math.hypot(vx, vy) || 1;
    const nx = -vy / len;
    const ny = vx / len;

    if (!Array.isArray(state.flames)) state.flames = [];
    state.flames.push({
      sprite: flame,
      startX: enemy.sprite.x,
      startY: enemy.sprite.y - 8,
      startAt: now,
      duration: Phaser.Math.Between(920, 1320),
      amp: Phaser.Math.FloatBetween(34, 52),
      freq: Phaser.Math.FloatBetween(2.4, 3.5),
      phase: Phaser.Math.FloatBetween(0, Math.PI * 2),
      perpX: nx,
      perpY: ny,
      absorbed: false
    });
  }

  tryTriggerBlueFlameSiphonSkill(tower, now) {
    if (!this.isBlueFlameSiphonSkillUnit(tower) || !tower?.sprite?.active) return;
    const state = this.getBlueFlameSiphonState(tower);
    if (!state || state.active || state.transforming || state.reverting) return;
    if (now < state.cooldownUntil) return;
    if (now < state.castLockUntil) return;

    const targets = this.enemies.filter((e) => e?.alive && e?.sprite?.active);
    if (targets.length <= 0) return;

    if (!state.ready && !state.loading) {
      state.loading = true;
      this.ensureDragonTransformAssetsReady(tower.unitCode).then((ready) => {
        state.ready = ready;
      }).finally(() => {
        state.loading = false;
      });
      return;
    }
    if (!state.ready) return;

    state.transforming = true;
    state.castLockUntil = now + 1200;
    state.cooldownUntil = now + this.getSkillCooldownMs(30000, tower);
    state.absorbedCount = 0;
    state.flames = [];
    tower.isSkillLocked = true;
    tower.sprite.disableInteractive();
    tower.sprite.play(state.ready.transformAnimKey, true);
    tower.sprite.once(`animationcomplete-${state.ready.transformAnimKey}`, () => {
      if (!tower?.sprite?.active) return;
      state.transforming = false;
      state.active = true;
      state.activeUntil = this.gameTimeMs + 2200;
      const loopKey = state.ready.attackLoopAnimKey || tower.skillAnimKey;
      if (loopKey && this.anims.exists(loopKey)) {
        tower.sprite.play(loopKey, true);
      }

      const seedDamage = this.getTowerDamage(tower) * 3;
      for (const enemy of targets) {
        if (!enemy?.alive || !enemy?.sprite?.active) continue;
        this.spawnBlueFlameSeed(tower, state, enemy, this.gameTimeMs);
        this.spawnImpactEffect('ice', enemy.sprite.x, enemy.sprite.y);
        this.applyDamage(enemy, seedDamage, tower);
      }
    });
  }

  updateBlueFlameSiphonSkill(tower, now) {
    if (!this.isBlueFlameSiphonSkillUnit(tower) || !tower?.sprite?.active) return;
    const state = this.getBlueFlameSiphonState(tower);
    if (!state) return;
    if (!state.active && (!Array.isArray(state.flames) || state.flames.length <= 0)) return;

    const towerX = tower.sprite.x;
    const towerY = tower.sprite.y - tower.sprite.displayHeight * 0.28;
    const aliveFlames = [];
    for (const flame of state.flames || []) {
      const s = flame?.sprite;
      if (!s?.active || flame.absorbed) continue;
      const tRaw = (now - flame.startAt) / Math.max(1, flame.duration);
      const t = Phaser.Math.Clamp(tRaw, 0, 1);
      const lx = Phaser.Math.Linear(flame.startX, towerX, t);
      const ly = Phaser.Math.Linear(flame.startY, towerY, t);
      const spin = (Math.sin((t * Math.PI * 2 * flame.freq) + flame.phase) * flame.amp * (1 - t));
      const wobble = (Math.cos((t * Math.PI * 2 * (flame.freq * 0.72)) + flame.phase) * flame.amp * 0.26 * (1 - t));
      s.setPosition(lx + flame.perpX * spin, ly + flame.perpY * spin + wobble);
      s.setScale(this.scaleEffectSize(0.22 + (1 - t) * 0.26 + Math.sin(now * 0.02 + flame.phase) * 0.03));
      s.setAlpha(0.42 + (1 - t) * 0.5);
      s.rotation += 0.12;

      if (t >= 1) {
        flame.absorbed = true;
        if (s?.active) s.destroy();
        state.absorbedCount += 1;
        const pulse = this.add.circle(towerX, towerY, 10, 0x7fd9ff, 0.45).setDepth(19);
        pulse.setBlendMode(Phaser.BlendModes.ADD);
        this.tweens.add({
          targets: pulse,
          alpha: 0,
          scaleX: 1.7,
          scaleY: 1.7,
          duration: 220,
          ease: 'Quad.Out',
          onComplete: () => { if (pulse?.active) pulse.destroy(); }
        });
      } else {
        aliveFlames.push(flame);
      }
    }
    state.flames = aliveFlames;

    const canFinish = now >= state.activeUntil && state.flames.length <= 0;
    if (canFinish) {
      const gainPct = (state.absorbedCount || 0) * 0.01;
      const currentPct = this.getBlueFlameBuffPercent(tower, now);
      state.buffPercent = currentPct + gainPct;
      state.buffUntil = now + 60000;
      this.endBlueFlameSiphonSkill(tower, state);
    }
  }

  startFrostSpreadEffect(state) {
    if (!state) return;
    if (!state.gfx || !state.gfx.active) {
      state.gfx = this.add.graphics();
      // Keep frost field under enemies/towers but above map background.
      state.gfx.setDepth(-0.5);
    }
    state.frostMist = null;
  }

  clearFrostSpreadEffect(state) {
    if (!state) return;
    if (state.gfx?.active) state.gfx.destroy();
    if (state.frostMist?.active) state.frostMist.destroy();
    state.gfx = null;
    state.frostMist = null;
  }

  getFrostSpreadProgress(state, now) {
    if (!state) return 0;
    const duration = Math.max(1, (state.expandEndAt || 0) - (state.expandStartAt || 0));
    return Phaser.Math.Clamp((now - (state.expandStartAt || 0)) / duration, 0, 1);
  }

  getFrostSpreadRadius(state, now) {
    const progress = this.getFrostSpreadProgress(state, now);
    return (state?.damageRadius || 0) * progress;
  }

  isEnemyInsideFrostSpread(enemy, tower, state, now) {
    if (!enemy?.alive || !enemy?.sprite?.active || !tower?.sprite?.active || !state?.active) return false;
    const progress = this.getFrostSpreadProgress(state, now);
    if (progress >= 0.999) return true;
    const radius = this.getFrostSpreadRadius(state, now);
    const d = Phaser.Math.Distance.Between(enemy.sprite.x, enemy.sprite.y, tower.sprite.x, tower.sprite.y);
    return d <= radius;
  }

  drawFrostSpreadField(tower, state, now) {
    if (!tower?.sprite?.active || !state?.gfx?.active) return;
    const g = state.gfx;
    const progress = this.getFrostSpreadProgress(state, now);
    const radius = this.getFrostSpreadRadius(state, now);
    const cx = tower.sprite.x;
    const cy = tower.sprite.y;
    g.clear();

    // Square-tile frost style (restored).
    const cell = 16;
    const half = cell * 0.5;
    for (let y = half; y < GAME_HEIGHT; y += cell) {
      for (let x = half; x < GAME_WIDTH; x += cell) {
        const d = Phaser.Math.Distance.Between(x, y, cx, cy);
        if (d > radius + 12) continue;
        const alt = ((Math.floor(x / cell) + Math.floor(y / cell)) % 2) === 0;
        const color = alt ? 0xdaf3ff : 0xc4e9ff;
        g.fillStyle(color, 1);
        g.fillRect(x - half, y - half, cell, cell);
      }
    }

    g.lineStyle(3, 0xf6fdff, 1);
    g.strokeCircle(cx, cy, Math.max(8, radius));
    g.lineStyle(2, 0x9fd8ff, 1);
    g.strokeCircle(cx, cy, Math.max(6, radius - 10));
  }

  endFrostSpreadSkill(tower, state, immediate = false) {
    if (!tower || !state) return;
    if (immediate || !tower?.sprite?.active || !state?.ready?.transformReverseAnimKey) {
      state.active = false;
      state.transforming = false;
      state.reverting = false;
      state.nextTickAt = 0;
      this.clearFrostSpreadEffect(state);
      if (tower?.sprite?.active) {
        if (tower.idleAnimKey && this.anims.exists(tower.idleAnimKey)) {
          tower.sprite.play(tower.idleAnimKey, true);
        }
        applyCenteredRectHitArea(tower.sprite);
        this.input.setDraggable(tower.sprite);
      }
      tower.isSkillLocked = false;
      return;
    }

    if (state.reverting) return;
    state.active = false;
    state.transforming = false;
    state.reverting = true;
    state.nextTickAt = 0;
    this.clearFrostSpreadEffect(state);
    tower.sprite.play(state.ready.transformReverseAnimKey, true);
    tower.sprite.once(`animationcomplete-${state.ready.transformReverseAnimKey}`, () => {
      if (!tower?.sprite?.active) return;
      state.reverting = false;
      if (tower.idleAnimKey && this.anims.exists(tower.idleAnimKey)) {
        tower.sprite.play(tower.idleAnimKey, true);
      }
      applyCenteredRectHitArea(tower.sprite);
      this.input.setDraggable(tower.sprite);
      tower.isSkillLocked = false;
    });
  }

  tryTriggerFrostSpreadSkill(tower, now) {
    if (!this.isFrostSpreadSkillUnit(tower) || !tower?.sprite?.active) return;
    const state = this.getFrostSpreadState(tower);
    if (!state || state.active || state.transforming || state.reverting) return;
    if (now < state.cooldownUntil) return;
    if (now < state.castLockUntil) return;
    if (this.aliveEnemiesCount() <= 0) return;

    if (!state.ready && !state.loading) {
      state.loading = true;
      this.ensureDragonTransformAssetsReady(tower.unitCode).then((ready) => {
        state.ready = ready;
      }).finally(() => {
        state.loading = false;
      });
      return;
    }
    if (!state.ready) return;

    state.transforming = true;
    state.castLockUntil = now + 1300;
    state.cooldownUntil = now + this.getSkillCooldownMs(28000, tower);
    tower.isSkillLocked = true;
    tower.sprite.disableInteractive();
    tower.sprite.play(state.ready.transformAnimKey, true);
    tower.sprite.once(`animationcomplete-${state.ready.transformAnimKey}`, () => {
      if (!tower?.sprite?.active) return;
      state.transforming = false;
      state.active = true;
      state.activeUntil = this.gameTimeMs + 10000;
      state.nextTickAt = this.gameTimeMs;
      state.expandStartAt = this.gameTimeMs;
      state.expandEndAt = this.gameTimeMs + 2400;
      state.damageRadius = 450;
      if (state.ready.attackLoopAnimKey && this.anims.exists(state.ready.attackLoopAnimKey)) {
        tower.sprite.play(state.ready.attackLoopAnimKey, true);
      }
      this.startFrostSpreadEffect(state);
    });
  }

  updateFrostSpreadSkill(tower, now) {
    if (!this.isFrostSpreadSkillUnit(tower) || !tower?.sprite?.active) return;
    const state = this.getFrostSpreadState(tower);
    if (!state || !state.active) return;

    this.drawFrostSpreadField(tower, state, now);

    if (now >= state.activeUntil) {
      this.endFrostSpreadSkill(tower, state);
      return;
    }

    if (now < state.nextTickAt) return;
    const damage = this.getTowerDamage(tower);
    for (const enemy of this.enemies) {
      if (!this.isEnemyInsideFrostSpread(enemy, tower, state, now)) continue;
      this.spawnImpactEffect('ice', enemy.sprite.x, enemy.sprite.y);
      this.applyDamage(enemy, damage, tower);
    }
    state.nextTickAt = now + 1000;
  }

  buildEarthRiftCracks(originX, originY, radius) {
    const branches = [];
    const mainCount = 12;
    for (let i = 0; i < mainCount; i += 1) {
      const angle = (Math.PI * 2 * i) / mainCount + Phaser.Math.FloatBetween(-0.12, 0.12);
      const points = [{ x: originX, y: originY }];
      const segCount = Phaser.Math.Between(7, 11);
      let x = originX;
      let y = originY;
      let dir = angle;
      let totalLen = 0;
      const maxLen = radius * Phaser.Math.FloatBetween(0.78, 1.04);
      for (let s = 0; s < segCount && totalLen < maxLen; s += 1) {
        dir += Phaser.Math.FloatBetween(-0.26, 0.26);
        const step = Phaser.Math.FloatBetween(18, 36);
        x += Math.cos(dir) * step;
        y += Math.sin(dir) * step;
        totalLen += step;
        points.push({ x, y });
      }
      branches.push(points);

      const forkFrom = Phaser.Math.Between(2, Math.max(2, points.length - 2));
      const forkBase = points[forkFrom];
      const forkAngle = dir + Phaser.Math.FloatBetween(-0.95, 0.95);
      const fork = [{ x: forkBase.x, y: forkBase.y }];
      let fx = forkBase.x;
      let fy = forkBase.y;
      let fdir = forkAngle;
      const forkSeg = Phaser.Math.Between(3, 5);
      for (let s = 0; s < forkSeg; s += 1) {
        fdir += Phaser.Math.FloatBetween(-0.22, 0.22);
        const step = Phaser.Math.FloatBetween(12, 24);
        fx += Math.cos(fdir) * step;
        fy += Math.sin(fdir) * step;
        fork.push({ x: fx, y: fy });
      }
      branches.push(fork);
    }
    return branches;
  }

  startEarthRiftEffect(state, tower) {
    if (!state || !tower?.sprite?.active) return;
    if (!state.gfx || !state.gfx.active) {
      state.gfx = this.add.graphics();
      // map above bg, below units
      state.gfx.setDepth(-0.4);
    }
    state.radius = Math.max(360, Math.min(560, Math.hypot(this.outerTrackRect.width, this.outerTrackRect.height) * 0.55));
    state.cracks = this.buildEarthRiftCracks(tower.sprite.x, tower.sprite.y, state.radius);
  }

  drawEarthRiftEffect(tower, state, now) {
    if (!tower?.sprite?.active || !state?.gfx?.active) return;
    const g = state.gfx;
    const progress = Phaser.Math.Clamp((now - state.expandStartAt) / Math.max(1, state.expandEndAt - state.expandStartAt), 0, 1);
    const currentRadius = state.radius * progress;
    g.clear();

    // Black cracks spreading like lightning (no brown overlay).
    const jitter = Math.sin(now * 0.022) * 0.4;
    for (const crack of state.cracks || []) {
      if (!Array.isArray(crack) || crack.length < 2) continue;
      let drawn = false;
      for (let i = 1; i < crack.length; i += 1) {
        const a = crack[i - 1];
        const b = crack[i];
        const distA = Phaser.Math.Distance.Between(a.x, a.y, tower.sprite.x, tower.sprite.y);
        if (distA > currentRadius) break;
        const width = Math.max(1.2, 3.8 - i * 0.28);
        g.lineStyle(width, 0x0a0a0a, 1);
        g.lineBetween(a.x, a.y, b.x + jitter, b.y - jitter);
        drawn = true;
      }
      if (drawn) {
        const tip = crack[Math.min(crack.length - 1, 2)];
        g.fillStyle(0x111111, 1);
        g.fillCircle(tip.x, tip.y, 1.8);
      }
    }
  }

  endEarthRiftSkill(tower, state, immediate = false) {
    if (!tower || !state) return;
    if (immediate || !tower?.sprite?.active || !state?.ready?.transformReverseAnimKey) {
      state.active = false;
      state.transforming = false;
      state.reverting = false;
      state.didBurstDamage = false;
      if (state.gfx?.active) state.gfx.destroy();
      state.gfx = null;
      if (tower?.sprite?.active) {
        if (tower.idleAnimKey && this.anims.exists(tower.idleAnimKey)) {
          tower.sprite.play(tower.idleAnimKey, true);
        }
        applyCenteredRectHitArea(tower.sprite);
        this.input.setDraggable(tower.sprite);
      }
      tower.isSkillLocked = false;
      return;
    }

    if (state.reverting) return;
    state.active = false;
    state.transforming = false;
    state.reverting = true;
    if (state.gfx?.active) state.gfx.destroy();
    state.gfx = null;
    tower.sprite.play(state.ready.transformReverseAnimKey, true);
    tower.sprite.once(`animationcomplete-${state.ready.transformReverseAnimKey}`, () => {
      if (!tower?.sprite?.active) return;
      state.reverting = false;
      state.didBurstDamage = false;
      if (tower.idleAnimKey && this.anims.exists(tower.idleAnimKey)) {
        tower.sprite.play(tower.idleAnimKey, true);
      }
      applyCenteredRectHitArea(tower.sprite);
      this.input.setDraggable(tower.sprite);
      tower.isSkillLocked = false;
    });
  }

  tryTriggerEarthRiftSkill(tower, now) {
    if (!this.isEarthRiftSkillUnit(tower) || !tower?.sprite?.active) return;
    const state = this.getEarthRiftState(tower);
    if (!state || state.active || state.transforming || state.reverting) return;
    if (now < state.cooldownUntil) return;
    if (now < state.castLockUntil) return;
    if (this.aliveEnemiesCount() <= 0) return;

    if (!state.ready && !state.loading) {
      state.loading = true;
      this.ensureDragonTransformAssetsReady(tower.unitCode).then((ready) => {
        state.ready = ready;
      }).finally(() => {
        state.loading = false;
      });
      return;
    }
    if (!state.ready) return;

    state.transforming = true;
    state.castLockUntil = now + 1100;
    state.cooldownUntil = now + this.getSkillCooldownMs(26000, tower);
    state.didBurstDamage = false;
    tower.isSkillLocked = true;
    tower.sprite.disableInteractive();
    tower.sprite.play(state.ready.transformAnimKey, true);
    tower.sprite.once(`animationcomplete-${state.ready.transformAnimKey}`, () => {
      if (!tower?.sprite?.active) return;
      state.transforming = false;
      state.active = true;
      state.activeUntil = this.gameTimeMs + 1300;
      state.expandStartAt = this.gameTimeMs;
      state.expandEndAt = this.gameTimeMs + 850;
      if (state.ready.attackLoopAnimKey && this.anims.exists(state.ready.attackLoopAnimKey)) {
        tower.sprite.play(state.ready.attackLoopAnimKey, true);
      }
      this.startEarthRiftEffect(state, tower);

      // One-time global burst damage: 3000%
      const damage = this.getTowerDamage(tower) * 30;
      for (const enemy of this.enemies) {
        if (!enemy?.alive || !enemy?.sprite?.active) continue;
        this.spawnImpactEffect('earth', enemy.sprite.x, enemy.sprite.y);
        this.applyDamage(enemy, damage, tower);
      }
      state.didBurstDamage = true;
    });
  }

  updateEarthRiftSkill(tower, now) {
    if (!this.isEarthRiftSkillUnit(tower) || !tower?.sprite?.active) return;
    const state = this.getEarthRiftState(tower);
    if (!state || !state.active) return;
    this.drawEarthRiftEffect(tower, state, now);
    if (now >= state.activeUntil) {
      this.endEarthRiftSkill(tower, state);
    }
  }

  buildStormDriveDashPoints(tower) {
    const points = [];
    const count = 9;
    const pad = 46;
    for (let i = 0; i < count; i += 1) {
      points.push({
        x: Phaser.Math.Between(this.innerGrassRect.left + pad, this.innerGrassRect.right - pad),
        y: Phaser.Math.Between(this.innerGrassRect.top + pad, this.innerGrassRect.bottom - pad)
      });
    }
    points.push({ x: tower.sprite.x, y: tower.sprite.y });
    return points;
  }

  endStormDriveSkill(tower, state, immediate = false) {
    if (!tower || !state) return;
    if (immediate || !tower?.sprite?.active || !state?.ready?.transformReverseAnimKey) {
      state.active = false;
      state.transforming = false;
      state.reverting = false;
      state.isDashing = false;
      state.dashes = [];
      if (state.trailParticles?.active) state.trailParticles.destroy();
      state.trailParticles = null;
      if (tower?.sprite?.active) {
        this.tweens.killTweensOf(tower.sprite);
        if (tower.idleAnimKey && this.anims.exists(tower.idleAnimKey)) {
          tower.sprite.play(tower.idleAnimKey, true);
        }
        tower.sprite.setPosition(state.originX || tower.sprite.x, state.originY || tower.sprite.y);
        applyCenteredRectHitArea(tower.sprite);
        this.input.setDraggable(tower.sprite);
      }
      tower.isSkillLocked = false;
      return;
    }

    if (state.reverting) return;
    state.active = false;
    state.transforming = false;
    state.reverting = true;
    state.isDashing = false;
    state.dashes = [];
    if (state.trailParticles?.active) state.trailParticles.destroy();
    state.trailParticles = null;
    this.tweens.killTweensOf(tower.sprite);
    tower.sprite.play(state.ready.transformReverseAnimKey, true);
    tower.sprite.once(`animationcomplete-${state.ready.transformReverseAnimKey}`, () => {
      if (!tower?.sprite?.active) return;
      state.reverting = false;
      if (tower.idleAnimKey && this.anims.exists(tower.idleAnimKey)) {
        tower.sprite.play(tower.idleAnimKey, true);
      }
      tower.sprite.setPosition(state.originX || tower.sprite.x, state.originY || tower.sprite.y);
      applyCenteredRectHitArea(tower.sprite);
      this.input.setDraggable(tower.sprite);
      tower.isSkillLocked = false;
    });
  }

  tryTriggerStormDriveSkill(tower, now) {
    if (!this.isStormDriveSkillUnit(tower) || !tower?.sprite?.active) return;
    const state = this.getStormDriveState(tower);
    if (!state || state.active || state.transforming || state.reverting) return;
    if (now < state.cooldownUntil) return;
    if (now < state.castLockUntil) return;
    if (this.aliveEnemiesCount() <= 0) return;

    if (!state.ready && !state.loading) {
      state.loading = true;
      this.ensureDragonTransformAssetsReady(tower.unitCode).then((ready) => {
        state.ready = ready;
      }).finally(() => {
        state.loading = false;
      });
      return;
    }
    if (!state.ready) return;

    state.transforming = true;
    state.castLockUntil = now + 1100;
    state.cooldownUntil = now + this.getSkillCooldownMs(30000, tower);
    state.originX = tower.sprite.x;
    state.originY = tower.sprite.y;
    tower.isSkillLocked = true;
    tower.sprite.disableInteractive();
    tower.sprite.play(state.ready.transformAnimKey, true);
    tower.sprite.once(`animationcomplete-${state.ready.transformAnimKey}`, () => {
      if (!tower?.sprite?.active) return;
      state.transforming = false;
      state.active = true;
      state.activeUntil = this.gameTimeMs + 3000;
      state.nextDashAt = this.gameTimeMs;
      state.dashIndex = 0;
      state.isDashing = false;
      state.dashes = this.buildStormDriveDashPoints(tower);
      if (state.ready.attackLoopAnimKey && this.anims.exists(state.ready.attackLoopAnimKey)) {
        tower.sprite.play(state.ready.attackLoopAnimKey, true);
      }
      if (!state.trailParticles?.active) {
        state.trailParticles = this.add.particles(0, 0, 'proj_wind', {
          lifespan: { min: 260, max: 520 },
          speed: { min: 26, max: 86 },
          angle: { min: 160, max: 340 },
          scale: { start: 0.2, end: 0.02 },
          alpha: { start: 0.58, end: 0.04 },
          quantity: 2,
          frequency: 24,
          tint: [0x56e27d, 0x7af3a0, 0xb8ffd1],
          blendMode: Phaser.BlendModes.NORMAL
        });
        state.trailParticles.setDepth(9.7);
        state.trailParticles.startFollow(tower.sprite, 0, tower.sprite.displayHeight * 0.12);
      }
      this.globalAllyBuffs.stormDriveUntil = Math.max(this.globalAllyBuffs.stormDriveUntil || 0, this.gameTimeMs + 15000);
    });
  }

  updateStormDriveSkill(tower, now) {
    if (!this.isStormDriveSkillUnit(tower) || !tower?.sprite?.active) return;
    const state = this.getStormDriveState(tower);
    if (!state || !state.active) return;

    if (!state.isDashing && now >= state.nextDashAt && state.dashIndex < (state.dashes?.length || 0)) {
      const target = state.dashes[state.dashIndex];
      if (target) {
        state.isDashing = true;
        this.updateTowerFacingByDirection(tower, target.x - tower.sprite.x);
        const trail = this.add.image(tower.sprite.x, tower.sprite.y, tower.sprite.texture.key).setDepth(9.8);
        trail.setScale(tower.sprite.scaleX, tower.sprite.scaleY);
        trail.setAlpha(0.42);
        this.tweens.add({
          targets: trail,
          alpha: 0,
          duration: 160,
          ease: 'Quad.Out',
          onComplete: () => { if (trail?.active) trail.destroy(); }
        });
        this.tweens.add({
          targets: tower.sprite,
          x: target.x,
          y: target.y,
          duration: 440,
          ease: 'Sine.InOut',
          onComplete: () => {
            state.isDashing = false;
            state.dashIndex += 1;
            state.nextDashAt = this.gameTimeMs + 80;
          }
        });
      }
    }

    const doneDash = state.dashIndex >= (state.dashes?.length || 0) && !state.isDashing;
    if (doneDash || now >= state.activeUntil) {
      this.endStormDriveSkill(tower, state);
    }
  }

  startBlackHoleEffect(state, tower) {
    if (!state || !tower?.sprite?.active) return;
    if (!state.gfx || !state.gfx.active) {
      state.gfx = this.add.graphics();
      state.gfx.setDepth(11.8);
    }
    if (!state.particles || !state.particles.active) {
      state.particles = this.add.particles(0, 0, 'proj_dark', {
        lifespan: { min: 300, max: 700 },
        speed: { min: 120, max: 280 },
        angle: { min: 0, max: 360 },
        scale: { start: 0.18, end: 0.02 },
        alpha: { start: 0.55, end: 0.04 },
        quantity: 2,
        frequency: 20,
        tint: [0x5a4a7f, 0x3a2a58, 0xffffff],
        blendMode: Phaser.BlendModes.ADD
      });
      state.particles.setDepth(12.1);
      state.particles.startFollow(tower.sprite, 0, -8);
    }
  }

  clearBlackHoleEffect(state) {
    if (!state) return;
    if (state.gfx?.active) state.gfx.destroy();
    if (state.particles?.active) state.particles.destroy();
    state.gfx = null;
    state.particles = null;
  }

  drawBlackHole(state, now) {
    if (!state?.gfx?.active) return;
    const g = state.gfx;
    const cx = state.centerX;
    const cy = state.centerY;
    const r = state.radius;
    state.spin += 0.045;
    const pulse = 0.9 + Math.sin(now * 0.012) * 0.08;
    g.clear();

    // Outer suction glow
    g.fillStyle(0x2a1f3f, 0.28);
    g.fillCircle(cx, cy, r * 1.35 * pulse);
    g.fillStyle(0x17111f, 0.92);
    g.fillCircle(cx, cy, r);

    // Event horizon white ring
    g.lineStyle(4, 0xf2f6ff, 0.95);
    g.strokeCircle(cx, cy, r * 1.02);
    g.lineStyle(2, 0xffffff, 0.72);
    g.strokeCircle(cx, cy, r * 0.9);

    // Inner rotating dark swirls
    for (let i = 0; i < 6; i += 1) {
      const t = state.spin + ((Math.PI * 2 * i) / 6);
      const rx = r * (0.24 + i * 0.05);
      const ry = r * (0.11 + i * 0.04);
      const x = cx + Math.cos(t) * (r * 0.22);
      const y = cy + Math.sin(t * 1.18) * (r * 0.16);
      g.fillStyle(i % 2 === 0 ? 0x050507 : 0x111118, 0.9);
      g.fillEllipse(x, y, rx, ry);
    }
  }

  pullEnemiesToBlackHole(state, dtSec) {
    if (!state?.active) return;
    const cx = state.centerX;
    const cy = state.centerY;
    for (const enemy of this.enemies) {
      if (!enemy?.alive || !enemy?.sprite?.active) continue;
      const dx = cx - enemy.sprite.x;
      const dy = cy - enemy.sprite.y;
      const dist = Math.hypot(dx, dy) || 0.001;
      const nx = dx / dist;
      const ny = dy / dist;
      const strength = (state.pullPower || 480) * Phaser.Math.Clamp(1 + ((state.radius - dist) / Math.max(1, state.radius)), 0.45, 1.8);
      const step = strength * dtSec;
      enemy.sprite.x += nx * Math.min(step, dist);
      enemy.sprite.y += ny * Math.min(step, dist);
    }
  }

  endBlackHoleSkill(tower, state, immediate = false) {
    if (!tower || !state) return;
    if (immediate || !tower?.sprite?.active || !state?.ready?.transformReverseAnimKey) {
      state.active = false;
      state.transforming = false;
      state.reverting = false;
      state.originalEnemyStates = {};
      this.clearBlackHoleEffect(state);
      if (tower?.sprite?.active) {
        if (tower.idleAnimKey && this.anims.exists(tower.idleAnimKey)) {
          tower.sprite.play(tower.idleAnimKey, true);
        }
        applyCenteredRectHitArea(tower.sprite);
        this.input.setDraggable(tower.sprite);
      }
      tower.isSkillLocked = false;
      return;
    }

    if (state.reverting) return;
    state.active = false;
    state.transforming = false;
    state.reverting = true;
    this.restoreEnemiesAfterBlackHole(state);
    this.clearBlackHoleEffect(state);
    tower.sprite.play(state.ready.transformReverseAnimKey, true);
    tower.sprite.once(`animationcomplete-${state.ready.transformReverseAnimKey}`, () => {
      if (!tower?.sprite?.active) return;
      state.reverting = false;
      state.originalEnemyStates = {};
      if (tower.idleAnimKey && this.anims.exists(tower.idleAnimKey)) {
        tower.sprite.play(tower.idleAnimKey, true);
      }
      applyCenteredRectHitArea(tower.sprite);
      this.input.setDraggable(tower.sprite);
      tower.isSkillLocked = false;
    });
  }

  tryTriggerBlackHoleSkill(tower, now) {
    if (!this.isBlackHoleSkillUnit(tower) || !tower?.sprite?.active) return;
    const state = this.getBlackHoleState(tower);
    if (!state || state.active || state.transforming || state.reverting) return;
    if (now < state.cooldownUntil) return;
    if (now < state.castLockUntil) return;
    if (this.aliveEnemiesCount() <= 0) return;

    if (!state.ready && !state.loading) {
      state.loading = true;
      this.ensureDragonTransformAssetsReady(tower.unitCode).then((ready) => {
        state.ready = ready;
      }).finally(() => {
        state.loading = false;
      });
      return;
    }
    if (!state.ready) return;

    state.transforming = true;
    state.castLockUntil = now + 1200;
    state.cooldownUntil = now + this.getSkillCooldownMs(34000, tower);
    state.didBurstDamage = false;
    state.centerX = tower.sprite.x;
    state.centerY = tower.sprite.y;
    state.radius = 108;
    state.pullPower = 520;
    state.spin = 0;
    tower.isSkillLocked = true;
    tower.sprite.disableInteractive();
    tower.sprite.play(state.ready.transformAnimKey, true);
    tower.sprite.once(`animationcomplete-${state.ready.transformAnimKey}`, () => {
      if (!tower?.sprite?.active) return;
      state.transforming = false;
      state.active = true;
      state.activeUntil = this.gameTimeMs + 2600;
      state.originalEnemyStates = {};
      for (const enemy of this.enemies) {
        if (!enemy?.alive || !enemy?.sprite?.active) continue;
        state.originalEnemyStates[enemy.id] = {
          x: enemy.sprite.x,
          y: enemy.sprite.y,
          waypoint: enemy.waypoint
        };
      }
      if (state.ready.attackLoopAnimKey && this.anims.exists(state.ready.attackLoopAnimKey)) {
        tower.sprite.play(state.ready.attackLoopAnimKey, true);
      }
      this.startBlackHoleEffect(state, tower);
    });
  }

  restoreEnemiesAfterBlackHole(state) {
    if (!state || !state.originalEnemyStates) return;
    for (const enemy of this.enemies) {
      if (!enemy?.alive || !enemy?.sprite?.active) continue;
      const origin = state.originalEnemyStates[enemy.id];
      if (!origin) continue;
      this.tweens.killTweensOf(enemy.sprite);
      this.tweens.add({
        targets: enemy.sprite,
        x: origin.x,
        y: origin.y,
        duration: 240,
        ease: 'Back.Out',
        onUpdate: () => {
          this.updateEnemyHpBar(enemy);
        },
        onComplete: () => {
          enemy.waypoint = Number.isFinite(origin.waypoint) ? origin.waypoint : enemy.waypoint;
          this.updateEnemyHpBar(enemy);
        }
      });
    }
  }

  updateBlackHoleSkill(tower, now, dtSec) {
    if (!this.isBlackHoleSkillUnit(tower) || !tower?.sprite?.active) return;
    const state = this.getBlackHoleState(tower);
    if (!state || !state.active) return;

    this.drawBlackHole(state, now);
    this.pullEnemiesToBlackHole(state, dtSec);

    if (now >= state.activeUntil && !state.didBurstDamage) {
      const damage = this.getTowerDamage(tower) * 100;
      for (const enemy of this.enemies) {
        if (!enemy?.alive || !enemy?.sprite?.active) continue;
        this.spawnImpactEffect('dark', enemy.sprite.x, enemy.sprite.y);
        this.applyDamage(enemy, damage, tower);
      }
      state.didBurstDamage = true;
      this.endBlackHoleSkill(tower, state);
    }
  }

  endShadowOverdriveSkill(tower, state, immediate = false) {
    if (!tower || !state) return;
    if (immediate || !tower?.sprite?.active || !state?.ready?.transformReverseAnimKey) {
      state.active = false;
      state.transforming = false;
      state.reverting = false;
      if (tower?.sprite?.active) {
        if (tower.idleAnimKey && this.anims.exists(tower.idleAnimKey)) {
          tower.sprite.play(tower.idleAnimKey, true);
        }
        applyCenteredRectHitArea(tower.sprite);
        this.input.setDraggable(tower.sprite);
      }
      tower.attackAnimOverrideKey = null;
      tower.isSkillLocked = false;
      return;
    }

    if (state.reverting) return;
    state.active = false;
    state.transforming = false;
    state.reverting = true;
    state.summonCount = 0;
    state.nextSummonAt = 0;
    tower.sprite.play(state.ready.transformReverseAnimKey, true);
    tower.sprite.once(`animationcomplete-${state.ready.transformReverseAnimKey}`, () => {
      if (!tower?.sprite?.active) return;
      state.reverting = false;
      if (tower.idleAnimKey && this.anims.exists(tower.idleAnimKey)) {
        tower.sprite.play(tower.idleAnimKey, true);
      }
      applyCenteredRectHitArea(tower.sprite);
      this.input.setDraggable(tower.sprite);
      tower.isSkillLocked = false;
    });
  }

  tryTriggerShadowOverdriveSkill(tower, now) {
    if (!this.isShadowOverdriveSkillUnit(tower) || !tower?.sprite?.active) return;
    const state = this.getShadowOverdriveState(tower);
    if (!state || state.active || state.transforming || state.reverting) return;
    if (now < state.cooldownUntil) return;
    if (now < state.castLockUntil) return;

    const target = this.getPrioritySkillTargetInRange(tower.sprite.x, tower.sprite.y, Number.POSITIVE_INFINITY);
    if (!target) return;
    this.updateTowerFacingByTarget(tower, target);

    if (!state.ready && !state.loading) {
      state.loading = true;
      this.ensureDragonTransformAssetsReady(tower.unitCode).then((ready) => {
        state.ready = ready;
      }).finally(() => {
        state.loading = false;
      });
      return;
    }
    if (!state.ready) return;

    state.transforming = true;
    state.castLockUntil = now + 1300;
    state.cooldownUntil = now + this.getSkillCooldownMs(22000, tower);
    tower.isSkillLocked = true;
    tower.sprite.disableInteractive();
    tower.sprite.play(state.ready.transformAnimKey, true);
    tower.sprite.once(`animationcomplete-${state.ready.transformAnimKey}`, () => {
      if (!tower?.sprite?.active) return;
      state.transforming = false;
      state.active = true;
      state.activeUntil = this.gameTimeMs + 3000;
      state.nextSummonAt = this.gameTimeMs;
      state.summonCount = 0;
      state.shadowFrameIndex = 0;
      if (state.ready.attackLoopAnimKey && this.anims.exists(state.ready.attackLoopAnimKey)) {
        tower.sprite.play(state.ready.attackLoopAnimKey, true);
      }
    });
  }

  spawnShadowCloneBurst(tower, state) {
    if (!tower?.sprite?.active || !state) return;
    const keys = state.ready?.attackShadowFrameKeys || [];
    if (keys.length <= 0) return;
    const aliveTargets = this.enemies.filter((e) => e?.alive && e?.sprite?.active);
    if (aliveTargets.length <= 0) return;

    const frameOrder = [0, 1, 2, 3];
    const idx = frameOrder[state.summonCount % frameOrder.length] % keys.length;
    const texKey = keys[idx];
    if (!this.textures.exists(texKey)) return;

    const targetEnemy = Phaser.Utils.Array.GetRandom(aliveTargets);
    const x = targetEnemy.sprite.x;
    const y = targetEnemy.sprite.y;

    // 본체에서 잔상이 빠르게 이동한 뒤, 도착 지점에 분신을 생성한다.
    const trail = this.add.image(tower.sprite.x, tower.sprite.y, texKey).setDepth(17);
    trail.setAlpha(0.62);
    fitSpriteToSize(trail, this.scaleUnitSize(UNIT_DISPLAY.tower));
    this.tweens.add({
      targets: trail,
      x,
      y,
      alpha: 0.25,
      duration: 130,
      ease: 'Cubic.Out',
      onComplete: () => {
        if (trail?.active) trail.destroy();
        if (!tower?.sprite?.active) return;

        const clone = this.add.image(x, y, texKey).setDepth(17);
        clone.setAlpha(1);
        fitSpriteToSize(clone, this.scaleUnitSize(UNIT_DISPLAY.tower));
        const hitRadius = Math.max(clone.displayWidth * 0.62, 34);
        const hitFx = this.add.circle(x, y, hitRadius, 0x4b1a7a, 0.28).setDepth(16.5);
        hitFx.setStrokeStyle(2, 0x9a4dff, 0.9);
        this.tweens.add({
          targets: hitFx,
          alpha: 0,
          scaleX: 1.35,
          scaleY: 1.35,
          duration: 260,
          ease: 'Cubic.Out',
          onComplete: () => {
            if (hitFx?.active) hitFx.destroy();
          }
        });
        this.tweens.add({
          targets: clone,
          alpha: 0,
          duration: 1000,
          ease: 'Sine.Out',
          onComplete: () => {
            if (clone?.active) clone.destroy();
          }
        });

        const damage = this.getTowerDamage(tower) * 5;
        for (const enemy of this.enemies) {
          if (!enemy?.alive || !enemy?.sprite?.active) continue;
          if (Phaser.Math.Distance.Between(enemy.sprite.x, enemy.sprite.y, x, y) > hitRadius) continue;
          this.spawnImpactEffect('dark', enemy.sprite.x, enemy.sprite.y);
          this.applyDamage(enemy, damage, tower);
        }
      }
    });
  }

  getRandomPointOnEnemyTrack() {
    if (!Array.isArray(this.pathPoints) || this.pathPoints.length < 4) {
      return {
        x: Phaser.Math.Between(20, GAME_WIDTH - 20),
        y: Phaser.Math.Between(20, GAME_HEIGHT - 20)
      };
    }
    const idx = Phaser.Math.Between(0, this.pathPoints.length - 1);
    const a = this.pathPoints[idx];
    const b = this.pathPoints[(idx + 1) % this.pathPoints.length];
    const t = Math.random();
    return {
      x: Phaser.Math.Linear(a.x, b.x, t),
      y: Phaser.Math.Linear(a.y, b.y, t)
    };
  }

  updateShadowOverdriveSkill(tower, now) {
    if (!this.isShadowOverdriveSkillUnit(tower) || !tower?.sprite?.active) return;
    const state = this.getShadowOverdriveState(tower);
    if (!state) return;
    if (!state.active) return;

    if (now >= state.nextSummonAt && state.summonCount < 10) {
      this.spawnShadowCloneBurst(tower, state);
      state.summonCount += 1;
      state.nextSummonAt = now + 200;
    }

    if (now >= state.activeUntil) {
      this.endShadowOverdriveSkill(tower, state);
    }
  }

  endWindTornadoSkill(tower, state, immediate = false) {
    if (!tower || !state) return;
    // 일반 종료에서는 남아있는 토네이도(잔류 2초)를 유지한다.
    // 강제 종료(즉시/파괴)일 때만 정리한다.
    if (immediate && Array.isArray(state.tornadoSprites)) {
      for (const s of state.tornadoSprites) {
        if (s?.active) s.destroy();
      }
      state.tornadoSprites = [];
    }
    if (immediate || !tower?.sprite?.active) {
      state.active = false;
      state.transforming = false;
      state.reverting = false;
      state.spawnCount = 0;
      state.nextSpawnAt = 0;
      tower.attackAnimOverrideKey = null;
      tower.skillLoopAnimKey = null;
      if (tower?.sprite?.active) {
        if (tower.idleAnimKey && this.anims.exists(tower.idleAnimKey)) {
          tower.sprite.play(tower.idleAnimKey, true);
        }
        tower.sprite.setFlipX(!TOWER_DEFAULT_FACING_RIGHT);
        tower.sprite.setInteractive();
        applyCenteredRectHitArea(tower.sprite);
        this.input.setDraggable(tower.sprite);
      }
      tower.isSkillLocked = false;
      return;
    }

    // 00530000001은 복귀 연출도 스킵하고 즉시 원상복귀한다.
    state.active = false;
    state.transforming = false;
    state.reverting = false;
    state.spawnCount = 0;
    state.nextSpawnAt = 0;
    tower.attackAnimOverrideKey = null;
    tower.skillLoopAnimKey = null;
    if (tower.idleAnimKey && this.anims.exists(tower.idleAnimKey)) {
      tower.sprite.play(tower.idleAnimKey, true);
    }
    tower.sprite.setFlipX(!TOWER_DEFAULT_FACING_RIGHT);
    tower.sprite.setInteractive();
    applyCenteredRectHitArea(tower.sprite);
    this.input.setDraggable(tower.sprite);
    tower.isSkillLocked = false;
  }

  tryTriggerWindTornadoSkill(tower, now) {
    if (!this.isWindTornadoSkillUnit(tower) || !tower?.sprite?.active) return;
    const state = this.getWindTornadoState(tower);
    if (!state || state.active || state.transforming || state.reverting) return;
    if (now < state.cooldownUntil) return;
    if (now < state.castLockUntil) return;
    if (this.aliveEnemiesCount() <= 0) return;

    if (!state.ready && !state.loading) {
      state.loading = true;
      this.ensureWindTornadoAssetsReady(tower.unitCode).then((ready) => {
        state.ready = ready;
      }).finally(() => {
        state.loading = false;
      });
      return;
    }
    if (!state.ready) return;

    state.transforming = false;
    state.castLockUntil = now + 200;
    state.cooldownUntil = now + this.getSkillCooldownMs(24000, tower);
    state.reverting = false;
    tower.isSkillLocked = true;
    tower.sprite.disableInteractive();
    state.active = true;
    state.activeUntil = this.gameTimeMs + 5000;
    state.spawnCount = 0;
    state.nextSpawnAt = this.gameTimeMs;
    state.tornadoSprites = [];
    tower.attackAnimOverrideKey = null;
    tower.skillLoopAnimKey = null;
    if (state.ready?.attackLoopAnimKey && this.anims.exists(state.ready.attackLoopAnimKey)) {
      tower.skillLoopAnimKey = state.ready.attackLoopAnimKey;
      tower.sprite.play(state.ready.attackLoopAnimKey, true);
    } else if (tower.skillAnimKey && this.anims.exists(tower.skillAnimKey)) {
      const loopKey = this.getOrCreateLoopAnimFromBase(
        tower.skillAnimKey,
        `unit_skill_loop_${tower.unitCode}`,
        14
      );
      if (loopKey && this.anims.exists(loopKey)) {
        tower.skillLoopAnimKey = loopKey;
        tower.sprite.play(loopKey, true);
      } else {
        tower.sprite.play(tower.skillAnimKey, true);
      }
    }
  }

  spawnWindTornadoBurst(tower, state) {
    if (!tower?.sprite?.active || !state?.ready) return;
    const aliveTargets = this.enemies.filter((e) => e?.alive && e?.sprite?.active);
    if (aliveTargets.length <= 0) return;
    const targetEnemy = Phaser.Utils.Array.GetRandom(aliveTargets);
    this.updateTowerFacingByTarget(tower, targetEnemy);
    const baseX = targetEnemy.sprite.x + Phaser.Math.Between(-32, 32);
    const baseY = targetEnemy.sprite.y + Phaser.Math.Between(-32, 32);
    const x = Phaser.Math.Clamp(baseX, 8, GAME_WIDTH - 8);
    const y = Phaser.Math.Clamp(baseY, 8, GAME_HEIGHT - 8);
    const hitRadius = 18;

    const tornadoTextureKey = `unit_${tower.unitCode}_tornado_0`;
    const travelTextureKey = this.textures.exists(tornadoTextureKey)
      ? tornadoTextureKey
      : (this.textures.exists('proj_wind') ? 'proj_wind' : null);
    if (!travelTextureKey) return;

    const travelFx = this.add.image(tower.sprite.x, tower.sprite.y, travelTextureKey).setDepth(18.2);
    fitSpriteToSize(travelFx, this.scaleUnitSize(UNIT_DISPLAY.tower * 0.72));
    travelFx.setTint(0x59d86a);
    travelFx.setAlpha(1);
    this.tweens.add({
      targets: travelFx,
      x,
      y,
      duration: 560,
      ease: 'Cubic.Out',
      onComplete: () => {
        if (travelFx?.active) travelFx.destroy();
        if (!tower?.sprite?.active) return;

        let tornado = null;
        if (state.ready.tornadoAnimKey && this.anims.exists(state.ready.tornadoAnimKey) && this.textures.exists(tornadoTextureKey)) {
          tornado = this.add.sprite(x, y, tornadoTextureKey).setDepth(18);
          tornado.play(state.ready.tornadoAnimKey, true);
          tornado.setTint(0x59d86a);
          fitSpriteToSize(tornado, this.scaleUnitSize(UNIT_DISPLAY.tower * 0.9));
        } else if (this.textures.exists('proj_wind')) {
          tornado = this.add.image(x, y, 'proj_wind').setDepth(18);
          tornado.setScale(this.scaleEffectSize(2.0));
          tornado.setTint(0x59d86a);
          tornado.setAlpha(1);
        }

        if (tornado) {
          if (!Array.isArray(state.tornadoSprites)) state.tornadoSprites = [];
          state.tornadoSprites.push(tornado);
          tornado.setData('expiresAt', this.gameTimeMs + 2000);
          tornado.setData('hitCooldownByEnemy', new Map());
          this.tweens.add({
            targets: tornado,
            alpha: { from: 1, to: 0.28 },
            duration: 2000,
            ease: 'Sine.Out'
          });
        }

        const hitFx = this.add.circle(x, y, hitRadius, 0x4fdc77, 0.22).setDepth(17);
        hitFx.setStrokeStyle(2, 0xa7ffd0, 0.86);
        this.tweens.add({
          targets: hitFx,
          alpha: 0,
          scaleX: 1.28,
          scaleY: 1.28,
          duration: 260,
          ease: 'Cubic.Out',
          onComplete: () => {
            if (hitFx?.active) hitFx.destroy();
          }
        });

        // 즉발 타격 대신, 2초 동안 남아있는 토네이도에 닿으면 데미지를 받는다.
      }
    });
  }

  updateWindTornadoSkill(tower, now) {
    if (!this.isWindTornadoSkillUnit(tower) || !tower?.sprite?.active) return;
    const state = this.getWindTornadoState(tower);
    if (!state) return;

    // 스킬 종료 후에도 남아있는 토네이도 장판은 유지/피해 판정을 계속 수행한다.
    const damage = this.getTowerDamage(tower) * 5;
    const activeTornados = Array.isArray(state.tornadoSprites) ? state.tornadoSprites : [];
    for (const tornado of activeTornados) {
      if (!tornado?.active) continue;
      const expiresAt = Number(tornado.getData('expiresAt') || 0);
      if (now >= expiresAt) {
        tornado.destroy();
        continue;
      }
      const cooldownByEnemy = tornado.getData('hitCooldownByEnemy') || new Map();
      const hitRadius = 18;
      for (const enemy of this.enemies) {
        if (!enemy?.alive || !enemy?.sprite?.active) continue;
        if (Phaser.Math.Distance.Between(enemy.sprite.x, enemy.sprite.y, tornado.x, tornado.y) > hitRadius) continue;
        const key = enemy.id || `${Math.round(enemy.sprite.x)}_${Math.round(enemy.sprite.y)}`;
        const nextAt = cooldownByEnemy.get(key) || 0;
        if (now < nextAt) continue;
        this.spawnImpactEffect('wind', enemy.sprite.x, enemy.sprite.y);
        this.applyDamage(enemy, damage, tower);
        cooldownByEnemy.set(key, now + 350);
      }
      tornado.setData('hitCooldownByEnemy', cooldownByEnemy);
    }
    state.tornadoSprites = activeTornados.filter((s) => s?.active);

    if (!state.active) return;
    if (now >= state.nextSpawnAt && state.spawnCount < 20) {
      this.spawnWindTornadoBurst(tower, state);
      state.spawnCount += 1;
      state.nextSpawnAt = now + 320;
    }

    // 스킬 종료 이후 토네이도는 잔류(2초) 상태로 계속 남는다.
    const spawnsDone = state.spawnCount >= 20;
    if (now >= state.activeUntil && spawnsDone) {
      this.endWindTornadoSkill(tower, state);
    }
  }

  startDragonBlizzardEffect(state) {
    if (!state) return;
    if (!state.overlay || !state.overlay.active) {
      state.overlay = this.add.rectangle(
        GAME_WIDTH / 2,
        GAME_HEIGHT / 2,
        GAME_WIDTH,
        GAME_HEIGHT,
        0xb9e8ff,
        0.18
      ).setDepth(12);
    }
    if (!state.particles || !state.particles.active) {
      state.particles = this.add.particles(0, 0, 'proj_icicle', {
        x: { min: -GAME_WIDTH * 0.25, max: GAME_WIDTH * 1.25 },
        y: { min: -160, max: GAME_HEIGHT * 0.35 },
        lifespan: { min: 700, max: 1050 },
        speedX: { min: -520, max: -320 },
        speedY: { min: 720, max: 980 },
        scale: { start: 0.82, end: 0.3 },
        angle: { min: 120, max: 140 },
        rotate: { min: -18, max: 18 },
        alpha: { start: 0.82, end: 0.05 },
        quantity: 5,
        blendMode: Phaser.BlendModes.ADD,
        frequency: 16
      });
      state.particles.setDepth(13);
    }
    if (!state.snowParticles || !state.snowParticles.active) {
      state.snowParticles = this.add.particles(0, 0, 'proj_ice', {
        x: { min: -GAME_WIDTH * 0.15, max: GAME_WIDTH * 1.15 },
        y: { min: -80, max: GAME_HEIGHT * 0.2 },
        lifespan: { min: 900, max: 1500 },
        speedX: { min: -260, max: -140 },
        speedY: { min: 300, max: 520 },
        scale: { start: 0.26, end: 0.06 },
        alpha: { start: 0.3, end: 0.02 },
        quantity: 3,
        frequency: 26,
        blendMode: Phaser.BlendModes.ADD
      });
      state.snowParticles.setDepth(12);
    }
  }

  clearDragonBlizzardEffect(state) {
    if (!state) return;
    if (state.overlay?.active) state.overlay.destroy();
    if (state.particles?.active) state.particles.destroy();
    if (state.snowParticles?.active) state.snowParticles.destroy();
    state.overlay = null;
    state.particles = null;
    state.snowParticles = null;
  }

  endDragonTransformSkill(tower, state, immediate = false) {
    if (!tower || !state) return;
    if (immediate || !tower?.sprite?.active || !state?.ready?.transformReverseAnimKey) {
      state.active = false;
      state.transforming = false;
      state.reverting = false;
      this.clearDragonBlizzardEffect(state);
      if (tower?.sprite?.active) {
        tower.sprite.setScale(tower.baseScale, tower.baseScale);
        if (tower.idleAnimKey && this.anims.exists(tower.idleAnimKey)) {
          tower.sprite.play(tower.idleAnimKey, true);
        }
        applyCenteredRectHitArea(tower.sprite);
        this.input.setDraggable(tower.sprite);
      }
      tower.isSkillLocked = false;
      return;
    }

    if (state.reverting) return;
    state.active = false;
    state.transforming = false;
    state.reverting = true;
    this.clearDragonBlizzardEffect(state);

    const reverseDuration = Math.max(320, state.ready.transformDurationMs || 850);
    tower.sprite.play(state.ready.transformReverseAnimKey, true);
    this.tweens.add({
      targets: tower.sprite,
      scaleX: tower.baseScale,
      scaleY: tower.baseScale,
      duration: reverseDuration,
      ease: 'Sine.InOut'
    });

    tower.sprite.once(`animationcomplete-${state.ready.transformReverseAnimKey}`, () => {
      if (!tower?.sprite?.active) return;
      state.reverting = false;
      if (tower.idleAnimKey && this.anims.exists(tower.idleAnimKey)) {
        tower.sprite.play(tower.idleAnimKey, true);
      }
      applyCenteredRectHitArea(tower.sprite);
      this.input.setDraggable(tower.sprite);
      tower.isSkillLocked = false;
    });
  }

  startInfernoBeamEffect(state) {
    if (!state) return;
    if (!state.gfx || !state.gfx.active) {
      state.gfx = this.add.graphics();
      state.gfx.setDepth(15);
      state.gfx.setBlendMode(Phaser.BlendModes.ADD);
    }
    if (!state.sparks || !state.sparks.active) {
      state.sparks = this.add.particles(0, 0, 'proj_fire', {
        x: { min: 0, max: GAME_WIDTH },
        y: { min: 0, max: GAME_HEIGHT },
        lifespan: { min: 140, max: 260 },
        speedX: { min: -80, max: 80 },
        speedY: { min: -120, max: 120 },
        scale: { start: 0.22, end: 0.02 },
        alpha: { start: 0.66, end: 0.02 },
        quantity: 0,
        frequency: -1,
        blendMode: Phaser.BlendModes.ADD
      });
      state.sparks.setDepth(16);
    }
  }

  clearInfernoBeamEffect(state) {
    if (!state) return;
    if (state.gfx?.active) state.gfx.destroy();
    if (state.sparks?.active) state.sparks.destroy();
    state.gfx = null;
    state.sparks = null;
  }

  drawInfernoBeam(tower, state) {
    if (!tower?.sprite?.active || !state?.gfx?.active) return null;
    const sx = tower.sprite.x;
    const sy = tower.sprite.y - tower.sprite.displayHeight * 0.26;
    const ex = sx + (state.beamDirX * state.beamLen);
    const ey = sy + (state.beamDirY * state.beamLen);
    const dx = ex - sx;
    const dy = ey - sy;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const g = state.gfx;
    g.clear();
    const w = Math.max(40, state.beamRadius * 2.1);
    const flameLen = state.beamLen * 0.95;

    // Dense flamethrower ribbons (no circular blobs).
    const layers = [
      { color: 0xff3418, alpha: 0.32, widthMul: 0.46, freq: 0.95, ampMul: 0.36, phase: 0.0 },
      { color: 0xff6a1c, alpha: 0.46, widthMul: 0.32, freq: 1.15, ampMul: 0.27, phase: 1.3 },
      { color: 0xffa83a, alpha: 0.58, widthMul: 0.21, freq: 1.35, ampMul: 0.20, phase: 2.6 },
      { color: 0xffde74, alpha: 0.72, widthMul: 0.12, freq: 1.6, ampMul: 0.14, phase: 3.9 }
    ];
    const segments = 54;
    const time = this.time.now * 0.012;
    for (const layer of layers) {
      let prevX = sx;
      let prevY = sy;
      for (let i = 1; i <= segments; i += 1) {
        const t = i / segments;
        const alongX = sx + (state.beamDirX * flameLen * t);
        const alongY = sy + (state.beamDirY * flameLen * t);
        const spread = w * (0.12 + t * 0.78);
        const waveA = Math.sin((t * 12 * layer.freq) + time + layer.phase);
        const waveB = Math.sin((t * 27) - time * 1.7 + layer.phase * 0.7);
        const jitter = (waveA * 0.72 + waveB * 0.28) * spread * layer.ampMul;
        const px = alongX + nx * jitter;
        const py = alongY + ny * jitter;
        const width = Math.max(1.5, w * layer.widthMul * (1 - t * 0.45));
        g.lineStyle(width, layer.color, layer.alpha * (1 - t * 0.18));
        g.lineBetween(prevX, prevY, px, py);
        prevX = px;
        prevY = py;
      }
    }

    // Dense muzzle flare using short crossed strokes.
    const muzzle = Math.max(12, w * 0.18);
    g.lineStyle(Math.max(2, muzzle * 0.42), 0xffa84d, 0.75);
    g.lineBetween(sx - nx * muzzle, sy - ny * muzzle, sx + nx * muzzle, sy + ny * muzzle);
    g.lineStyle(Math.max(1.5, muzzle * 0.25), 0xfff1c2, 0.85);
    g.lineBetween(
      sx - state.beamDirX * (muzzle * 0.6),
      sy - state.beamDirY * (muzzle * 0.6),
      sx + state.beamDirX * (muzzle * 1.2),
      sy + state.beamDirY * (muzzle * 1.2)
    );
    return { sx, sy, ex, ey };
  }

  endInfernoTransformSkill(tower, state, immediate = false) {
    if (!tower || !state) return;
    if (immediate || !tower?.sprite?.active || !state?.ready?.transformReverseAnimKey) {
      state.active = false;
      state.transforming = false;
      state.reverting = false;
      this.clearInfernoBeamEffect(state);
      if (tower?.sprite?.active) {
        if (tower.idleAnimKey && this.anims.exists(tower.idleAnimKey)) {
          tower.sprite.play(tower.idleAnimKey, true);
        }
        applyCenteredRectHitArea(tower.sprite);
        this.input.setDraggable(tower.sprite);
      }
      tower.isSkillLocked = false;
      return;
    }

    if (state.reverting) return;
    state.active = false;
    state.transforming = false;
    state.reverting = true;
    this.clearInfernoBeamEffect(state);
    tower.sprite.play(state.ready.transformReverseAnimKey, true);
    tower.sprite.once(`animationcomplete-${state.ready.transformReverseAnimKey}`, () => {
      if (!tower?.sprite?.active) return;
      state.reverting = false;
      if (tower.idleAnimKey && this.anims.exists(tower.idleAnimKey)) {
        tower.sprite.play(tower.idleAnimKey, true);
      }
      applyCenteredRectHitArea(tower.sprite);
      this.input.setDraggable(tower.sprite);
      tower.isSkillLocked = false;
    });
  }

  tryTriggerInfernoTransformSkill(tower, now) {
    if (!this.isInfernoTransformSkillUnit(tower) || !tower?.sprite?.active) return;
    const state = this.getInfernoTransformState(tower);
    if (!state || state.active || state.transforming || state.reverting) return;
    if (now < state.cooldownUntil) return;
    if (now < state.castLockUntil) return;
    const target = this.getPrioritySkillTargetInRange(tower.sprite.x, tower.sprite.y, Number.POSITIVE_INFINITY);
    if (!target) return;

    if (!state.ready && !state.loading) {
      state.loading = true;
      this.ensureDragonTransformAssetsReady(tower.unitCode).then((ready) => {
        state.ready = ready;
      }).finally(() => {
        state.loading = false;
      });
      return;
    }
    if (!state.ready) return;

    state.transforming = true;
    state.castLockUntil = now + 1200;
    state.cooldownUntil = now + this.getSkillCooldownMs(26000, tower);
    state.targetId = target.id;
    tower.isSkillLocked = true;
    tower.sprite.disableInteractive();
    tower.sprite.play(state.ready.transformAnimKey, true);
    tower.sprite.once(`animationcomplete-${state.ready.transformAnimKey}`, () => {
      if (!tower?.sprite?.active) return;
      state.transforming = false;
      state.active = true;
      state.activeUntil = this.gameTimeMs + 3000;
      state.nextTickAt = this.gameTimeMs;
      const liveTarget = this.enemies.find((e) => e?.alive && e.id === state.targetId) || target;
      const tx = liveTarget?.sprite?.x ?? (tower.sprite.x + 1);
      const ty = liveTarget?.sprite?.y ?? tower.sprite.y;
      const dx = tx - tower.sprite.x;
      const dy = ty - tower.sprite.y;
      const len = Math.hypot(dx, dy) || 1;
      state.beamDirX = dx / len;
      state.beamDirY = dy / len;
      this.updateTowerFacingByDirection(tower, state.beamDirX);
      state.beamRadius = Math.max(34, (tower.sprite.displayWidth || 72) * 1.5);
      if (state.ready.attackLoopAnimKey && this.anims.exists(state.ready.attackLoopAnimKey)) {
        tower.sprite.play(state.ready.attackLoopAnimKey, true);
      }
      this.startInfernoBeamEffect(state);
    });
  }

  updateInfernoTransformSkill(tower, skillNow) {
    if (!this.isInfernoTransformSkillUnit(tower) || !tower?.sprite?.active) return;
    const state = this.getInfernoTransformState(tower);
    if (!state || !state.active) return;
    this.updateTowerFacingByDirection(tower, state.beamDirX);
    const beam = this.drawInfernoBeam(tower, state);
    if (!beam) return;

    if (state.sparks?.active) {
      const dx = beam.ex - beam.sx;
      const dy = beam.ey - beam.sy;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      for (let i = 0; i < 3; i += 1) {
        const t = 0.1 + Math.random() * 0.75;
        const baseX = Phaser.Math.Interpolation.Linear([beam.sx, beam.ex], t);
        const baseY = Phaser.Math.Interpolation.Linear([beam.sy, beam.ey], t);
        const spread = state.beamRadius * (0.22 + t * 0.28);
        const j = (Math.random() - 0.5) * spread;
        state.sparks.explode(4, baseX + nx * j, baseY + ny * j);
      }
    }

    if (skillNow >= state.activeUntil) {
      this.endInfernoTransformSkill(tower, state);
      return;
    }

    if (skillNow < state.nextTickAt) return;
    const damage = this.getTowerDamage(tower) * 30;
    for (const enemy of this.enemies) {
      if (!enemy?.alive || !enemy?.sprite?.active) continue;
      const d = this.pointToSegmentDistance(enemy.sprite.x, enemy.sprite.y, beam.sx, beam.sy, beam.ex, beam.ey);
      if (d <= state.beamRadius) {
        this.spawnImpactEffect('fire', enemy.sprite.x, enemy.sprite.y);
        this.applyDamage(enemy, damage, tower);
      }
    }
    state.nextTickAt = skillNow + 1000;
  }

  tryTriggerDragonTransformSkill(tower, now) {
    if (!this.isDragonTransformSkillUnit(tower) || !tower?.sprite?.active) return;
    const state = this.getDragonTransformState(tower);
    if (!state) return;
    if (state.active || state.transforming || state.reverting) return;
    if (now < state.cooldownUntil) return;
    if (now < state.castLockUntil) return;
    if (this.aliveEnemiesCount() <= 0) return;

    if (!state.ready && !state.loading) {
      state.loading = true;
      this.ensureDragonTransformAssetsReady(tower.unitCode).then((ready) => {
        state.ready = ready;
      }).finally(() => {
        state.loading = false;
      });
      return;
    }
    if (!state.ready) return;

    state.transforming = true;
    state.castLockUntil = now + 1400;
    state.cooldownUntil = now + this.getSkillCooldownMs(30000, tower);

    if (this.isTowerSelected(tower)) {
      const remainSelected = this.selectedTowers.filter((item) => item.id !== tower.id);
      this.setSelectedTowers(remainSelected, remainSelected[0] || null);
    }

    tower.isSkillLocked = true;
    tower.sprite.disableInteractive();
    tower.sprite.play(state.ready.transformAnimKey, true);

    this.tweens.add({
      targets: tower.sprite,
      scaleX: tower.baseScale * 2,
      scaleY: tower.baseScale * 2,
      duration: state.ready.transformDurationMs || 850,
      ease: 'Sine.Out'
    });

    tower.sprite.once(`animationcomplete-${state.ready.transformAnimKey}`, () => {
      if (!tower?.sprite?.active) return;
      state.transforming = false;
      state.active = true;
      state.activeUntil = this.gameTimeMs + 5000;
      state.nextTickAt = this.gameTimeMs;
      if (state.ready.attackLoopAnimKey && this.anims.exists(state.ready.attackLoopAnimKey)) {
        tower.sprite.play(state.ready.attackLoopAnimKey, true);
      }
      this.startDragonBlizzardEffect(state);
    });
  }

  updateDragonTransformSkill(tower, skillNow) {
    if (!this.isDragonTransformSkillUnit(tower) || !tower?.sprite?.active) return;
    const state = this.getDragonTransformState(tower);
    if (!state || !state.active) return;

    if (skillNow >= state.activeUntil) {
      this.endDragonTransformSkill(tower, state);
      return;
    }

    if (skillNow < state.nextTickAt) return;
    const damage = this.getTowerDamage(tower) * 5;
    for (const enemy of this.enemies) {
      if (!enemy?.alive || !enemy?.sprite?.active) continue;
      this.spawnImpactEffect('ice', enemy.sprite.x, enemy.sprite.y);
      this.applyDamage(enemy, damage, tower);
    }
    state.nextTickAt = skillNow + 1000;
  }

  getEnemyMoveDirection(enemy) {
    if (!enemy?.alive || !enemy?.sprite) return { x: 0, y: 0 };
    const waypointIndex = enemy.waypoint ?? 0;
    const target = this.pathPoints?.[waypointIndex];
    if (!target) return { x: 0, y: 0 };
    let dx = target.x - enemy.sprite.x;
    let dy = target.y - enemy.sprite.y;
    let dist = Math.hypot(dx, dy);
    if (dist < 0.001) {
      const next = this.pathPoints[(waypointIndex + 1) % this.pathPoints.length];
      if (!next) return { x: 0, y: 0 };
      dx = next.x - enemy.sprite.x;
      dy = next.y - enemy.sprite.y;
      dist = Math.hypot(dx, dy);
      if (dist < 0.001) return { x: 0, y: 0 };
    }
    return { x: dx / dist, y: dy / dist };
  }

  drawOrbitalBeam(state, renderNow) {
    if (!state?.gfx?.active) return;
    const g = state.gfx;
    g.clear();
    const pulse = (Math.sin(renderNow * 0.02) + 1) * 0.5;
    for (const beam of state.beams || []) {
      const x = Phaser.Math.Clamp(beam.x, 0, GAME_WIDTH);
      const y = Phaser.Math.Clamp(beam.y, 0, GAME_HEIGHT);
      let ox = x;
      let oy = y;
      if (beam.side === 'top') {
        ox = x - 220;
        oy = y - 960;
      } else if (beam.side === 'right') {
        ox = x + 960;
        oy = y - 220;
      } else if (beam.side === 'bottom') {
        ox = x + 220;
        oy = y + 960;
      } else {
        ox = x - 960;
        oy = y + 220;
      }

      g.lineStyle(14, beam.color, 0.18 + pulse * 0.08);
      g.lineBetween(ox, oy, x, y);
      g.lineStyle(7, beam.color, 0.34 + pulse * 0.12);
      g.lineBetween(ox, oy, x, y);
      g.lineStyle(2, 0xeef9ff, 0.94);
      g.lineBetween(ox, oy, x, y);
      g.fillStyle(beam.color, 0.9);
      g.fillCircle(x, y, 3.1);
    }
  }

  clearOrbitalBeam(state) {
    if (!state) return;
    state.active = false;
    state.cutscenePlaying = false;
    state.hitCooldownByEnemy = {};
    state.vfxCooldownByBeam = {};
    state.beams = [];
    if (state.gfx?.active) state.gfx.destroy();
    state.gfx = null;
  }

  pointToSegmentDistance(px, py, x1, y1, x2, y2) {
    const vx = x2 - x1;
    const vy = y2 - y1;
    const wx = px - x1;
    const wy = py - y1;
    const vv = vx * vx + vy * vy;
    if (vv <= 0.0001) return Math.hypot(px - x1, py - y1);
    let t = ((wx * vx) + (wy * vy)) / vv;
    t = Phaser.Math.Clamp(t, 0, 1);
    const cx = x1 + vx * t;
    const cy = y1 + vy * t;
    return Math.hypot(px - cx, py - cy);
  }

  spawnOrbitalBeamExplosion(x, y) {
    this.spawnImpactEffect('fire', x, y);
    const blast = this.add.circle(x, y, 22, 0xff4d1a, 0.42).setDepth(13);
    blast.setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({
      targets: blast,
      radius: { from: 22, to: 58 },
      alpha: { from: 0.42, to: 0 },
      duration: 200,
      ease: 'Quad.Out',
      onComplete: () => {
        if (blast?.active) blast.destroy();
      }
    });
  }

  tryApplyOrbitalBeamHit(enemy, tower, state, nowMs, hitX, hitY, beamIdx = 0) {
    if (!enemy?.alive || !enemy?.sprite?.active || !tower || !state) return;
    const key = enemy.id || `${enemy.sprite?.x || 0}_${enemy.sprite?.y || 0}`;
    const nextAt = state.hitCooldownByEnemy[key] || 0;
    if (nowMs < nextAt) return;
    this.applyDamage(enemy, state.hitDamage, tower);
    state.hitCooldownByEnemy[key] = nowMs + state.hitIntervalMs;
    const vfxNext = state.vfxCooldownByBeam[beamIdx] || 0;
    if (nowMs >= vfxNext) {
      this.spawnOrbitalBeamExplosion(hitX, hitY);
      state.vfxCooldownByBeam[beamIdx] = nowMs + 120;
    }
  }

  tryTriggerOrbitalBeamSkill(tower, now) {
    if (!this.isOrbitalBeamSkillUnit(tower) || !tower?.sprite?.active) return;
    if (!this.skillCutsceneAssetByUnit?.[tower.unitCode]) {
      this.resolveSkillCutsceneAsset(tower.unitCode);
      return;
    }
    const state = this.getOrbitalBeamState(tower);
    if (!state || state.active) return;
    if (state.cutscenePlaying) return;
    if (now < state.cooldownUntil) return;
    if (now < state.castLockUntil) return;

    const target = this.getPrioritySkillTargetInRange(tower.sprite.x, tower.sprite.y, Number.POSITIVE_INFINITY);
    if (!target) return;
    if (!this.pathPoints || this.pathPoints.length < 4) return;
    const left = this.pathPoints[1].x;
    const right = this.pathPoints[0].x;
    const top = this.pathPoints[0].y;
    const bottom = this.pathPoints[2].y;

    state.cutscenePlaying = true;
    state.cooldownUntil = now + this.getSkillCooldownMs(28000, tower);
    state.castLockUntil = now + 1800;
    this.playTowerSkillCutscene(tower, () => {
      if (!tower?.sprite?.active) {
        state.cutscenePlaying = false;
        return;
      }
      const triggerNow = this.gameTimeMs;
      state.active = true;
      state.cutscenePlaying = false;
      state.activeUntil = triggerNow + 10000;
      state.castLockUntil = triggerNow + 500;
      state.hitCooldownByEnemy = {};
      state.vfxCooldownByBeam = {};
      state.hitDamage = this.getTowerDamage(tower) * 10;
      state.beams = [
        { side: 'top', axis: 'x', min: left, max: right, fixed: top, x: left, y: top, prevX: left, prevY: top, dir: 1, color: 0x63ccff, travel: 0, cycleLength: (right - left) * 2 },
        { side: 'right', axis: 'y', min: top, max: bottom, fixed: right, x: right, y: top, prevX: right, prevY: top, dir: 1, color: 0xc06dff, travel: 0, cycleLength: (bottom - top) * 2 },
        { side: 'bottom', axis: 'x', min: left, max: right, fixed: bottom, x: right, y: bottom, prevX: right, prevY: bottom, dir: -1, color: 0xffdf6b, travel: 0, cycleLength: (right - left) * 2 },
        { side: 'left', axis: 'y', min: top, max: bottom, fixed: left, x: left, y: bottom, prevX: left, prevY: bottom, dir: -1, color: 0x6dff8f, travel: 0, cycleLength: (bottom - top) * 2 }
      ];
      if (!state.gfx || !state.gfx.active) {
        state.gfx = this.add.graphics();
        state.gfx.setDepth(14);
        state.gfx.setBlendMode(Phaser.BlendModes.ADD);
      }
    });
  }

  moveSingleOrbitalBeam(beam, moveAmount) {
    beam.prevX = beam.x;
    beam.prevY = beam.y;
    beam.travel = (beam.travel || 0) + moveAmount;
    if (beam.axis === 'x') {
      let next = beam.x + (moveAmount * beam.dir);
      if (next > beam.max) {
        next = beam.max - (next - beam.max);
        beam.dir = -1;
      } else if (next < beam.min) {
        next = beam.min + (beam.min - next);
        beam.dir = 1;
      }
      beam.x = Phaser.Math.Clamp(next, beam.min, beam.max);
      beam.y = beam.fixed;
    } else {
      let next = beam.y + (moveAmount * beam.dir);
      if (next > beam.max) {
        next = beam.max - (next - beam.max);
        beam.dir = -1;
      } else if (next < beam.min) {
        next = beam.min + (beam.min - next);
        beam.dir = 1;
      }
      beam.y = Phaser.Math.Clamp(next, beam.min, beam.max);
      beam.x = beam.fixed;
    }
  }

  updateOrbitalBeamSkill(tower, dtSec, renderNow, skillNow) {
    if (!this.isOrbitalBeamSkillUnit(tower) || !tower?.sprite?.active) return;
    const state = this.getOrbitalBeamState(tower);
    if (!state) return;

    if (!state.active) {
      this.clearOrbitalBeam(state);
      return;
    }

    if (skillNow >= state.activeUntil) {
      this.clearOrbitalBeam(state);
      return;
    }

    const moveAmount = state.speed * dtSec;
    for (const beam of state.beams || []) {
      this.moveSingleOrbitalBeam(beam, moveAmount);
    }
    const doneRoundTrip = (state.beams || []).length > 0 && state.beams.every((beam) => (beam.travel || 0) >= (beam.cycleLength || 0));
    if (doneRoundTrip) {
      this.clearOrbitalBeam(state);
      return;
    }
    this.drawOrbitalBeam(state, renderNow);

    const enemies = this.enemies.filter((enemy) => enemy.alive);
      for (let beamIdx = 0; beamIdx < (state.beams || []).length; beamIdx += 1) {
        const beam = state.beams[beamIdx];
        for (const enemy of enemies) {
          if (!enemy?.alive || !enemy?.sprite?.active) continue;
          const distLine = this.pointToSegmentDistance(
            enemy.sprite.x,
            enemy.sprite.y,
          beam.prevX,
          beam.prevY,
          beam.x,
          beam.y
        );
          const distBurst = Phaser.Math.Distance.Between(beam.x, beam.y, enemy.sprite.x, enemy.sprite.y);
          if (distLine <= state.radius || distBurst <= state.explosionRadius) {
          this.tryApplyOrbitalBeamHit(enemy, tower, state, skillNow, enemy.sprite.x, enemy.sprite.y, beamIdx);
          }
        }
      }
  }

  syncLightOrbVisuals(tower, now) {
    if (!tower?.sprite?.active) return;
    const neededCount = this.getLightOrbCount(tower);
    if (!tower.passiveLightOrbs) tower.passiveLightOrbs = [];

    while (tower.passiveLightOrbs.length < neededCount) {
      const orb = this.add.image(tower.sprite.x, tower.sprite.y, 'passive_light_orb');
      orb.setDepth(tower.sprite.depth + 2);
      orb.setScale(this.scaleEffectSize(0.6));
      orb.setBlendMode(Phaser.BlendModes.ADD);
      tower.passiveLightOrbs.push(orb);
    }

    while (tower.passiveLightOrbs.length > neededCount) {
      const orb = tower.passiveLightOrbs.pop();
      if (orb?.active) orb.destroy();
    }

    if (neededCount <= 0) return;

    const cx = tower.sprite.x;
    const cy = tower.sprite.y - tower.sprite.displayHeight * 0.56;
    const orbitRadius = 16;
    const t = now * 0.0022;
    for (let i = 0; i < tower.passiveLightOrbs.length; i += 1) {
      const orb = tower.passiveLightOrbs[i];
      if (!orb?.active) continue;
      const angle = t + ((Math.PI * 2 * i) / tower.passiveLightOrbs.length);
      const ox = cx + Math.cos(angle) * orbitRadius;
      const oy = cy + Math.sin(angle) * 7 - 2;
      orb.setPosition(ox, oy);
    }
  }

  destroyTowerVisualExtras(tower) {
    if (tower?.passiveLightOrbs) {
      for (const orb of tower.passiveLightOrbs) {
        if (orb?.active) orb.destroy();
      }
      tower.passiveLightOrbs = [];
    }
    const activeOrbs = tower?.skillState?.lightOrbActive?.activeOrbs;
    if (Array.isArray(activeOrbs)) {
      for (const orb of activeOrbs) {
        if (orb?.active) orb.destroy();
      }
      tower.skillState.lightOrbActive.activeOrbs = [];
    }
    const orbital = tower?.skillState?.orbitalBeam;
    if (orbital) {
      this.clearOrbitalBeam(orbital);
    }
    const dragon = tower?.skillState?.dragonTransform;
    if (dragon) {
      this.endDragonTransformSkill(tower, dragon, true);
    }
    const inferno = tower?.skillState?.infernoTransform;
    if (inferno) {
      this.endInfernoTransformSkill(tower, inferno, true);
    }
    const shadow = tower?.skillState?.shadowOverdrive;
    if (shadow) {
      this.endShadowOverdriveSkill(tower, shadow, true);
    }
    const windTornado = tower?.skillState?.windTornado;
    if (windTornado) {
      this.endWindTornadoSkill(tower, windTornado, true);
    }
    const meteorStorm = tower?.skillState?.meteorStorm;
    if (meteorStorm) {
      this.endMeteorStormSkill(tower, meteorStorm, true);
    }
    const blueFlame = tower?.skillState?.blueFlameSiphon;
    if (blueFlame) {
      this.endBlueFlameSiphonSkill(tower, blueFlame, true);
    }
    const frostSpread = tower?.skillState?.frostSpread;
    if (frostSpread) {
      this.endFrostSpreadSkill(tower, frostSpread, true);
    }
    const earthRift = tower?.skillState?.earthRift;
    if (earthRift) {
      this.endEarthRiftSkill(tower, earthRift, true);
    }
    const stormDrive = tower?.skillState?.stormDrive;
    if (stormDrive) {
      this.endStormDriveSkill(tower, stormDrive, true);
    }
    const blackHole = tower?.skillState?.blackHole;
    if (blackHole) {
      this.endBlackHoleSkill(tower, blackHole, true);
    }
  }

  updateTowerVisualPassives(dtSec, renderNow, skillNow) {
    if (!this.skillsEnabled) {
      for (const tower of this.towers) {
        if (!tower?.sprite?.active) continue;
        this.destroyTowerVisualExtras(tower);
      }
      return;
    }
    for (const tower of this.towers) {
      if (!tower?.sprite?.active) continue;
      if (this.isLightOrbActiveSkillUnit(tower)) {
        this.tryTriggerLightOrbActiveSkill(tower, skillNow);
      }
      if (this.isOrbitalBeamSkillUnit(tower)) {
        this.tryTriggerOrbitalBeamSkill(tower, skillNow);
      }
      if (this.isDragonTransformSkillUnit(tower)) {
        this.tryTriggerDragonTransformSkill(tower, skillNow);
      }
      if (this.isInfernoTransformSkillUnit(tower)) {
        this.tryTriggerInfernoTransformSkill(tower, skillNow);
      }
      if (this.isShadowOverdriveSkillUnit(tower)) {
        this.tryTriggerShadowOverdriveSkill(tower, skillNow);
      }
      if (this.isWindTornadoSkillUnit(tower)) {
        this.tryTriggerWindTornadoSkill(tower, skillNow);
      }
      if (this.isMeteorStormSkillUnit(tower)) {
        this.tryTriggerMeteorStormSkill(tower, skillNow);
      }
      if (this.isBlueFlameSiphonSkillUnit(tower)) {
        this.tryTriggerBlueFlameSiphonSkill(tower, skillNow);
      }
      if (this.isFrostSpreadSkillUnit(tower)) {
        this.tryTriggerFrostSpreadSkill(tower, skillNow);
      }
      if (this.isEarthRiftSkillUnit(tower)) {
        this.tryTriggerEarthRiftSkill(tower, skillNow);
      }
      if (this.isStormDriveSkillUnit(tower)) {
        this.tryTriggerStormDriveSkill(tower, skillNow);
      }
      if (this.isBlackHoleSkillUnit(tower)) {
        this.tryTriggerBlackHoleSkill(tower, skillNow);
      }
      if (this.isLightOrbPassiveUnit(tower)) {
        this.syncLightOrbVisuals(tower, renderNow);
      } else if (!this.isOrbitalBeamSkillUnit(tower) && !this.isDragonTransformSkillUnit(tower) && !this.isInfernoTransformSkillUnit(tower) && !this.isShadowOverdriveSkillUnit(tower) && !this.isWindTornadoSkillUnit(tower) && !this.isMeteorStormSkillUnit(tower) && !this.isBlueFlameSiphonSkillUnit(tower) && !this.isFrostSpreadSkillUnit(tower) && !this.isEarthRiftSkillUnit(tower) && !this.isStormDriveSkillUnit(tower) && !this.isBlackHoleSkillUnit(tower)) {
        this.destroyTowerVisualExtras(tower);
      }
      if (this.isLightOrbActiveSkillUnit(tower)) {
        this.syncActiveSkillOrbs(tower, renderNow, skillNow);
      }
      if (this.isOrbitalBeamSkillUnit(tower)) {
        this.updateOrbitalBeamSkill(tower, dtSec, renderNow, skillNow);
      }
      if (this.isDragonTransformSkillUnit(tower)) {
        this.updateDragonTransformSkill(tower, skillNow);
      }
      if (this.isInfernoTransformSkillUnit(tower)) {
        this.updateInfernoTransformSkill(tower, skillNow);
      }
      if (this.isShadowOverdriveSkillUnit(tower)) {
        this.updateShadowOverdriveSkill(tower, skillNow);
      }
      if (this.isWindTornadoSkillUnit(tower)) {
        this.updateWindTornadoSkill(tower, skillNow);
      }
      if (this.isMeteorStormSkillUnit(tower)) {
        this.updateMeteorStormSkill(tower, skillNow);
      }
      if (this.isBlueFlameSiphonSkillUnit(tower)) {
        this.updateBlueFlameSiphonSkill(tower, skillNow);
      }
      if (this.isFrostSpreadSkillUnit(tower)) {
        this.updateFrostSpreadSkill(tower, skillNow);
      }
      if (this.isEarthRiftSkillUnit(tower)) {
        this.updateEarthRiftSkill(tower, skillNow);
      }
      if (this.isStormDriveSkillUnit(tower)) {
        this.updateStormDriveSkill(tower, skillNow);
      }
      if (this.isBlackHoleSkillUnit(tower)) {
        this.updateBlackHoleSkill(tower, skillNow, dtSec);
      }
    }
  }

  updateProjectiles(dtSec) {
    for (const projectile of this.projectiles) {
      if (!projectile.alive) continue;

      const target = projectile.target;
      if (!target || !target.alive) {
        projectile.alive = false;
        projectile.sprite.destroy();
        continue;
      }

      const dx = target.sprite.x - projectile.sprite.x;
      const dy = target.sprite.y - projectile.sprite.y;
      const dist = Math.hypot(dx, dy);
      const angle = Math.atan2(dy, dx);
      if (projectile.isShortLaser) {
        projectile.sprite.rotation = angle;
        projectile.sprite.setScale(
          this.scaleEffectSize(0.68),
          this.scaleEffectSize(0.62 + Math.sin(this.time.now * 0.03) * 0.05)
        );
      }

      if (dist < 1 || dist <= projectile.speed * dtSec) {
        const finalDamage = this.rollCriticalDamage(projectile.damage, projectile.owner);
        this.spawnImpactEffect(projectile.element, target.sprite.x, target.sprite.y);
        this.applyDamage(target, finalDamage, projectile.owner);
        projectile.alive = false;
        projectile.sprite.destroy();
      } else {
        const step = projectile.speed * dtSec;
        projectile.sprite.x += (dx / dist) * step;
        projectile.sprite.y += (dy / dist) * step;

        if (projectile.element === 'wind') {
          projectile.sprite.rotation += dtSec * 11;
        } else if (projectile.element === 'earth') {
          projectile.sprite.rotation += dtSec * 5;
        } else if (projectile.element === 'dark') {
          projectile.sprite.rotation -= dtSec * 4;
        } else if (projectile.element === 'fire') {
          projectile.sprite.rotation += dtSec * 2;
        } else if (projectile.isShortLaser) {
          projectile.sprite.rotation = angle;
        }
      }
    }

    this.projectiles = this.projectiles.filter((p) => p.alive);
  }

  applyDamage(enemy, damage, ownerTower = null) {
    if (!enemy.alive) return;

    const dealt = Math.min(enemy.hp, damage);
    enemy.hp -= damage;
    if (ownerTower) {
      ownerTower.damageDone += dealt;
    }
    this.updateEnemyHpBar(enemy);
    if (enemy.hp <= 0) {
      const deathX = enemy.sprite.x;
      const deathY = enemy.sprite.y;
      enemy.alive = false;
      if (enemy.hpBar) {
        enemy.hpBar.destroy();
        enemy.hpBar = null;
      }
      enemy.sprite.destroy();
      const goldReward = enemy.isBoss ? 25 : 3;
      this.gold += goldReward;
      this.recordResourceChange('gold', goldReward, 'enemy_kill');
      const manaDrop = Phaser.Math.Between(0, 2);
      if (manaDrop > 0) {
        this.manaStones += manaDrop;
        this.recordResourceChange('mana', manaDrop, 'enemy_drop');
        this.spawnManaGainPopup(deathX, deathY, manaDrop);
      }
      this.totalKills += 1;
      this.stageKills += 1;
      if (ownerTower) {
        ownerTower.kills += 1;
      }
      this.updateHud();
    }
  }

  spawnManaGainPopup(x, y, amount) {
    if (!this.textures.exists('mana_gem_icon')) return;
    const popup = this.add.container(x, y - 26).setDepth(30);
    const icon = this.add.image(-18, 0, 'mana_gem_icon');
    icon.setScale(0.28);
    const text = this.add.text(0, 0, `+${amount}`, {
      fontFamily: '"Black Han Sans", "Black Ops One", sans-serif',
      fontSize: '28px',
      color: '#f4ddff',
      stroke: '#200a31',
      strokeThickness: 6
    }).setOrigin(0, 0.5);
    popup.add([icon, text]);

    this.tweens.add({
      targets: popup,
      y: popup.y - 52,
      alpha: { from: 1, to: 0 },
      duration: 700,
      ease: 'Cubic.Out',
      onComplete: () => popup.destroy()
    });
  }

  handleFightSpawns(dtSec) {
    this.fightElapsed += dtSec;

    if (this.fightElapsed <= 30 && this.fightSpawnedCount < 30) {
      this.fightSpawnAccumulator += dtSec;
      while (this.fightSpawnAccumulator >= 1 && this.fightSpawnedCount < 30) {
        this.spawnEnemy(false);
        this.fightSpawnAccumulator -= 1;
        this.fightSpawnedCount += 1;
      }
    }

    if (this.stage % 10 === 0 && !this.bossSpawned && this.fightElapsed >= 5) {
      this.spawnEnemy(true);
      this.bossSpawned = true;
    }
  }

  aliveEnemiesCount() {
    let count = 0;
    for (const enemy of this.enemies) {
      if (enemy.alive) count += 1;
    }
    return count;
  }

  checkEndConditions() {
    const alive = this.aliveEnemiesCount();
    if (alive >= MAX_ALIVE_ENEMIES) {
      this.endGame(false);
      return true;
    }

    return false;
  }

  endGame(isVictory = false) {
    this.stateLocked = true;
    const text = isVictory ? 'VICTORY' : 'GAME OVER';
    const color = isVictory ? '#ffe48a' : '#ff2d2d';
    this.gameOverText
      .setText(text)
      .setColor(color)
      .setVisible(true);
    if (this.restartButton) this.restartButton.setVisible(true);
    this.updateHud();
  }

  advancePhase() {
    if (this.phase === PHASE.PREP) {
      this.startFight();
      return;
    }

    if (this.stage >= 100) {
      this.endGame(true);
      return;
    }

    this.stage += 1;
    this.refreshAllEnemyStageTints();
    this.startPrep();
  }

  updateHud() {
    const alive = this.aliveEnemiesCount();
    const timer = Math.max(0, Math.ceil(this.phaseTimeLeft));
    const mm = String(Math.floor(timer / 60)).padStart(2, '0');
    const ss = String(timer % 60).padStart(2, '0');

    this.hud.stage.textContent = `WAVE ${this.stage}`;
    this.hud.phase.textContent = this.phase;
    this.hud.timer.textContent = `${mm}:${ss}`;
    this.hud.gold.textContent = `${Math.floor(this.gold)}`;
    if (this.hud.mana) this.hud.mana.textContent = `${Math.floor(this.manaStones)}`;
    this.hud.enemies.textContent = `${alive} / ${MAX_ALIVE_ENEMIES}`;
    this.hud.spawned.textContent = `Spawn ${this.totalSpawned}`;
    this.hud.kills.textContent = `Kill ${this.totalKills}`;
    if (this.hud.rightWavePhase) this.hud.rightWavePhase.textContent = `${this.phase}`;
    if (this.hud.rightWaveSpawned) this.hud.rightWaveSpawned.textContent = `${this.totalSpawned}`;
    if (this.hud.rightWaveKills) this.hud.rightWaveKills.textContent = `${this.totalKills}`;
    this.hud.lastDraw.textContent = this.lastDrawText;
    this.hud.enemyDetail.textContent = `현재 적 ${alive} / 누적 스폰 ${this.totalSpawned} / 누적 처치 ${this.totalKills} / 이번 전투 처치 ${this.stageKills}`;
    if (this.selectedTower) {
      this.showUnitPanel();
      const tower = this.selectedTower;
      const rankInfo = RANK_META[tower.rank];
      const stats = this.getTowerStatProfile(tower);
      const combatPower = Math.round(this.getTowerDps(tower));
      const elementEnhanceLv = this.getElementEnhanceLevelForTower(tower);
      const enhanceBonus = this.getTowerEnhanceBonusDamage(tower, stats);
      const totalLevel = tower.level + elementEnhanceLv;
      const baseAttackWithoutBuff = stats.attackPower + (tower.level * (stats.upgradeWeight || 1));
      const baseAttackRaw = this.getTowerDamageBaseRaw(tower);
      const blueFlameBuffPct = this.getBlueFlameBuffPercent(tower);
      const stormBuffRemainSec = Math.max(0, Math.ceil(((this.globalAllyBuffs?.stormDriveUntil || 0) - this.gameTimeMs) / 1000));
      const allyDmgMult = this.getAllyDamageMultiplier(tower);
      const allyAspdMult = this.getAllyAttackSpeedMultiplier(tower);
      const displayAttack = Math.round(this.getTowerDamage(tower));
      const baseAttackDisplay = Math.round(baseAttackWithoutBuff);
      const attackBeforeAllyBuff = baseAttackRaw * (1 + blueFlameBuffPct);
      const enhanceAttackBonusDisplay = Math.max(0, Math.round(enhanceBonus));
      const buffAttackBonusDisplay = Math.max(0, displayAttack - baseAttackDisplay - enhanceAttackBonusDisplay);
      const attackParts = [
        `<em class="unit-stat-part-base">${baseAttackDisplay}</em>`
      ];
      if (enhanceAttackBonusDisplay >= 1) {
        attackParts.push(`<em class="unit-stat-part-enhance">(+${enhanceAttackBonusDisplay})</em>`);
      }
      if (buffAttackBonusDisplay >= 1) {
        attackParts.push(`<em class="unit-stat-part-buff">(+${buffAttackBonusDisplay})</em>`);
      }
      const displayAttackSpeed = stats.attackSpeed;
      const totalAttackSpeedDisplay = Number(displayAttackSpeed.toFixed(2));
      const attackSpeedBeforeAllyBuff = allyAspdMult > 0 ? (displayAttackSpeed / allyAspdMult) : displayAttackSpeed;
      const baseAttackSpeedDisplay = Number(attackSpeedBeforeAllyBuff.toFixed(2));
      const enhanceAttackSpeedBonusDisplay = 0;
      const buffAttackSpeedBonusDisplay = Math.max(0, Number((displayAttackSpeed - baseAttackSpeedDisplay - enhanceAttackSpeedBonusDisplay).toFixed(2)));
      const attackSpeedParts = [
        `<em class="unit-stat-part-base">${baseAttackSpeedDisplay.toFixed(2)}</em>`
      ];
      if (enhanceAttackSpeedBonusDisplay >= 1) {
        attackSpeedParts.push(`<em class="unit-stat-part-enhance">(+${enhanceAttackSpeedBonusDisplay.toFixed(2)})</em>`);
      }
      if (buffAttackSpeedBonusDisplay >= 1) {
        attackSpeedParts.push(`<em class="unit-stat-part-buff">(+${buffAttackSpeedBonusDisplay.toFixed(2)})</em>`);
      }
      const stormBuffInfoHtml = stormBuffRemainSec > 0 ? `<em class="unit-buff">아군 버프 ${stormBuffRemainSec}s</em>` : '';
      this.hud.selected.textContent = `${rankInfo.label} / Lv.${totalLevel}`;
      this.hud.selectedStats.innerHTML = `
        <div class="unit-stat-head">
          <span class="unit-stat-label">전투력</span>
          <strong class="unit-stat-value">${combatPower}</strong>
        </div>
        <div class="unit-stat-grid">
          <div class="unit-stat-cell unit-stat-cell-wide">
            <span class="unit-stat-label">공격력</span>
            <span class="unit-stat-value"><em class="unit-stat-total">종합 ${displayAttack}</em></span>
            <span class="unit-stat-sub">${attackParts.join(' ')}</span>
          </div>
          <div class="unit-stat-cell unit-stat-cell-wide">
            <span class="unit-stat-label">공속</span>
            <span class="unit-stat-value"><em class="unit-stat-total">종합 ${totalAttackSpeedDisplay.toFixed(2)}</em></span>
            <span class="unit-stat-sub">${attackSpeedParts.join(' ')}</span>
          </div>
          <div class="unit-stat-cell">
            <span class="unit-stat-label">사거리</span>
            <span class="unit-stat-value">${stats.range}</span>
          </div>
          <div class="unit-stat-cell">
            <span class="unit-stat-label">강화 Lv</span>
            <span class="unit-stat-value">Lv.${elementEnhanceLv}</span>
          </div>
        </div>
        <div class="unit-stat-foot">
          ${stormBuffInfoHtml}
        </div>
      `;
      if (this.hud.rightSelectedMain) this.hud.rightSelectedMain.textContent = `${rankInfo.label} / Lv.${totalLevel}`;
      if (this.hud.rightSelectedStats) this.hud.rightSelectedStats.textContent = `공격력 ${displayAttack} | 공속 ${totalAttackSpeedDisplay.toFixed(2)} | 사거리 ${stats.range}`;
      if (tower.rank === 'LR') {
        this.hud.selected.classList.add('hud-rank-lrfx');
        this.hud.selected.classList.remove('hud-rank-urfx');
        this.hud.selected.style.color = '';
      } else if (tower.rank === 'UR') {
        this.hud.selected.classList.remove('hud-rank-lrfx');
        this.hud.selected.classList.add('hud-rank-urfx');
        this.hud.selected.style.backgroundImage = '';
        this.hud.selected.style.color = 'transparent';
        this.hud.selected.style.webkitTextFillColor = 'transparent';
      } else {
        this.hud.selected.classList.remove('hud-rank-lrfx');
        this.hud.selected.classList.remove('hud-rank-urfx');
        this.hud.selected.style.backgroundImage = '';
        this.hud.selected.style.webkitTextFillColor = '';
        this.hud.selected.style.color = `#${rankInfo.color.toString(16).padStart(6, '0')}`;
      }
      const elementMeta = ELEMENT_META[tower.element];
      if (elementMeta && this.hud.selectedElement && this.hud.selectedElementIcon && this.hud.selectedElementText) {
        this.hud.selectedElement.classList.remove('hidden');
        this.hud.selectedElementIcon.src = elementMeta.icon;
        this.hud.selectedElementIcon.alt = elementMeta.label;
        this.hud.selectedElementText.textContent = elementMeta.label;
      } else if (this.hud.selectedElement) {
        this.hud.selectedElement.classList.add('hidden');
      }
      this.renderUnitSkillPanel(tower);
    } else {
      this.hideUnitPanel();
      this.hud.selected.textContent = '선택 영웅';
      this.hud.selectedStats.innerHTML = '';
      this.hud.selected.classList.remove('hud-rank-lrfx');
      this.hud.selected.classList.remove('hud-rank-urfx');
      this.hud.selected.style.backgroundImage = '';
      this.hud.selected.style.webkitTextFillColor = '';
      this.hud.selected.style.color = '';
      if (this.hud.selectedElement) this.hud.selectedElement.classList.add('hidden');
      this.renderUnitSkillPanel(null);
    }

    this.hud.readyBtn.disabled = this.phase !== PHASE.PREP || this.stateLocked;
    this.hud.drawBtn.disabled =
      this.gold < 10 ||
      this.stateLocked ||
      this.towers.length >= MAX_TOWERS ||
      this.deckData.length === 0;
    this.hud.sellBtn.disabled = this.selectedTowers.length === 0 || this.stateLocked;
    this.hud.upgradeBtn.disabled = this.stateLocked;
    if (this.activePopup === 'enhance') this.refreshEnhancePopup();
  }

  showCenterNotice(message, durationMs = 1500) {
    if (!this.noticeText) return;
    this.noticeText.setText(message).setVisible(true);
    if (this.noticeHideTimer) {
      this.noticeHideTimer.remove(false);
      this.noticeHideTimer = null;
    }
    this.noticeHideTimer = this.time.delayedCall(durationMs, () => {
      if (this.noticeText) this.noticeText.setVisible(false);
      this.noticeHideTimer = null;
    });
  }

  update(time, delta) {
    if (this.stateLocked) return;

    const scaledDelta = delta * this.gameSpeed;
    const dtSec = scaledDelta / 1000;
    this.gameTimeMs += scaledDelta;

    this.phaseAccumulator += dtSec;
    while (this.phaseAccumulator >= 1) {
      this.phaseTimeLeft -= 1;
      this.phaseAccumulator -= 1;
      if (this.phaseTimeLeft <= 0) {
        this.advancePhase();
      }
    }

    if (this.phase === PHASE.FIGHT) {
      this.handleFightSpawns(dtSec);
    }

    this.updateEnemyMovement(dtSec);
    this.updateTowerVisualPassives(dtSec, time, this.gameTimeMs);
    this.updateTowerAttacks(time);
    this.updateProjectiles(dtSec);
    this.resolveTowerSeparation();
    if (this.selectedTowers.some((tower) => tower.rank === 'LR' || tower.rank === 'UR')) {
      this.redrawSelectionCircles();
    }
    this.renderTowerHitboxes();

    if (this.checkEndConditions()) {
      return;
    }

    this.updateHud();
  }
}



