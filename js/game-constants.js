/* eslint-disable no-console */
const GAME_WIDTH = 1920;
const GAME_HEIGHT = 1080;
const TRACK_THICKNESS = 60;
const MAX_ALIVE_ENEMIES = 100;
const MAX_TOWERS = 120;

const PHASE = {
  PREP: 'Prep',
  FIGHT: 'Fight'
};

const SELL_PRICE_BY_RANK = {
  N: 5,
  R: 8,
  SR: 15,
  SSR: 20,
  UR: 0,
  LR: 0
};

const RANK_COST_INDEX = {
  N: 1,
  R: 2,
  SR: 3,
  SSR: 4,
  UR: 5,
  LR: 6
};

const RANK_PROBABILITIES = [
  { rank: 'N', chance: 52.0 },
  { rank: 'R', chance: 21.0 },
  { rank: 'SR', chance: 14.0 },
  { rank: 'SSR', chance: 8.0 },
  { rank: 'UR', chance: 4.0 },
  { rank: 'LR', chance: 1.0 }
];

const RANK_META = {
  N: { color: 0xb87333, label: 'N' },     // copper
  R: { color: 0x3b82f6, label: 'R' },     // blue
  SR: { color: 0xc0c0c0, label: 'SR' },   // silver
  SSR: { color: 0xffd700, label: 'SSR' }, // gold
  UR: { color: 0x2ecc71, label: 'UR' },   // emerald
  LR: { color: 0xa31f4b, label: 'LR' }    // ruby-purple
};

const ELEMENT_META = {
  fire: { label: '불', icon: 'assets/UI/user_icons/elements/fire_01.png' },
  ice: { label: '얼음', icon: 'assets/UI/user_icons/elements/ice_01.png' },
  wind: { label: '바람', icon: 'assets/UI/user_icons/elements/wind_01.png' },
  earth: { label: '땅', icon: 'assets/UI/user_icons/elements/earth_01.png' },
  light: { label: '빛', icon: 'assets/UI/user_icons/elements/light_01.png' },
  dark: { label: '어둠', icon: 'assets/UI/user_icons/elements/dark_01.png' }
};
const DECK_ELEMENT_THEME = {
  fire: { top: 'rgba(188, 74, 52, 0.9)', bottom: 'rgba(114, 30, 20, 0.93)' },
  ice: { top: 'rgba(88, 150, 216, 0.9)', bottom: 'rgba(34, 74, 138, 0.93)' },
  wind: { top: 'rgba(92, 172, 108, 0.9)', bottom: 'rgba(37, 102, 61, 0.93)' },
  earth: { top: 'rgba(156, 120, 70, 0.9)', bottom: 'rgba(92, 67, 36, 0.93)' },
  light: { top: 'rgba(206, 178, 90, 0.9)', bottom: 'rgba(130, 105, 42, 0.93)' },
  dark: { top: 'rgba(135, 91, 186, 0.9)', bottom: 'rgba(76, 42, 116, 0.93)' }
};
const RANK_CODE_MAP = { '001': 'N', '002': 'R', '003': 'SR', '004': 'SSR', '005': 'UR', '006': 'LR' };
const RANK_SORT_ORDER = { N: 1, R: 2, SR: 3, SSR: 4, UR: 5, LR: 6 };
const ELEMENT_SORT_ORDER = { fire: 1, ice: 2, wind: 3, earth: 4, light: 5, dark: 6 };
const FORCED_RANGE_BY_RANK = {
  SSR: 300,
  UR: 400,
  LR: 1000
};
const ELEMENT_CODE_MAP = {
  '100': 'fire',
  '200': 'ice',
  '300': 'wind',
  '400': 'earth',
  '500': 'light',
  '600': 'dark'
};

const DEFAULT_UNIT_STATS_CONFIG = {
  version: 1,
  defaults: {
    attackPower: 10,
    attackSpeed: 1.0,
    upgradeWeight: 1.05,
    critDamageMultiplier: 1.5,
    critChance: 0.08,
    allDamageIncreasePercent: 0,
    range: 120,
    skills: []
  },
  rankDefaults: {
    // Target baseline combat power scale (DPS 湲곗?): N -> R -> SR -> SSR -> UR -> LR = x2??利앷?
    N: { attackPower: 10, attackSpeed: 1.0, upgradeWeight: 1.05, critDamageMultiplier: 1.5, critChance: 0.08, allDamageIncreasePercent: 0, range: 120, skills: [] },
    R: { attackPower: 18, attackSpeed: 1.1, upgradeWeight: 1.1, critDamageMultiplier: 1.55, critChance: 0.1, allDamageIncreasePercent: 0, range: 130, skills: [] },
    SR: { attackPower: 34, attackSpeed: 1.15, upgradeWeight: 1.2, critDamageMultiplier: 1.6, critChance: 0.12, allDamageIncreasePercent: 0, range: 145, skills: [] },
    SSR: { attackPower: 64, attackSpeed: 1.2, upgradeWeight: 1.3, critDamageMultiplier: 1.7, critChance: 0.14, allDamageIncreasePercent: 0, range: 300, skills: [] },
    UR: { attackPower: 120, attackSpeed: 1.25, upgradeWeight: 1.35, critDamageMultiplier: 1.8, critChance: 0.16, allDamageIncreasePercent: 0, range: 400, skills: [] },
    LR: { attackPower: 220, attackSpeed: 1.3, upgradeWeight: 1.5, critDamageMultiplier: 1.9, critChance: 0.2, allDamageIncreasePercent: 0, range: 1000, skills: [] }
  },
  units: {},
  skills: {}
};

const ELEMENT_STAT_MODIFIERS = {
  // 遺? 怨듦꺽???믨퀬 怨듭냽 ??쓬
  fire: { attackPowerMul: 1.2, attackSpeedMul: 0.82, critChanceMul: 1.0, allDamageIncreasePercentAdd: 0 },
  // 얼음: 치확 높고 공속 낮음
  ice: { attackPowerMul: 1.0, attackSpeedMul: 0.82, critChanceMul: 1.6, allDamageIncreasePercentAdd: 0 },
  // 諛붾엺: 怨듭냽 ?믨퀬 怨듦꺽????쓬
  wind: { attackPowerMul: 0.8, attackSpeedMul: 1.28, critChanceMul: 1.0, allDamageIncreasePercentAdd: 0 },
  // ?? 諛몃윴??  earth: { attackPowerMul: 1.0, attackSpeedMul: 1.0, critChanceMul: 1.0, allDamageIncreasePercentAdd: 0 },
  // 빛: 공격/공속 우수, 평균보다 약간 높음
  light: { attackPowerMul: 1.12, attackSpeedMul: 1.12, critChanceMul: 1.05, allDamageIncreasePercentAdd: 4 },
  // 어둠: 공격/치확 우수, 평균보다 약간 높음
  dark: { attackPowerMul: 1.12, attackSpeedMul: 1.0, critChanceMul: 1.35, allDamageIncreasePercentAdd: 4 }
};

let unitStatsConfig = JSON.parse(JSON.stringify(DEFAULT_UNIT_STATS_CONFIG));
let discoveredPngFiles = [];
let discoveredPngSet = new Set();

const assetManifest = {
  towerIdle: [],
  towerAttack: [],
  towerSsrIdle: [],
  towerSsrAttack: [],
  enemyWalk: [],
  enemyGenericWalk: [],
  enemyEliteWalk: []
};

const UNIT_DISPLAY = {
  tower: 74,
  enemy: 56,
  boss: 92
};
const TOWER_COLLISION_RADIUS = 20;
const TOWER_COLLISION_MIN_DIST = TOWER_COLLISION_RADIUS * 2;
const TOWER_SEPARATION_ITERATIONS = 2;
const COMMAND_HOLD_MS = 330;
const COMMAND_HOLD_MOVE_THRESHOLD = 14;
const TOWER_DRAG_HOLD_MS = 220;
const TOWER_DOUBLE_CLICK_MS = 300;
const TOWER_CLICK_BOX_W_RATIO = 0.42;
const TOWER_CLICK_BOX_H_RATIO = 0.72;
const TOWER_CLICK_BOX_Y_OFFSET_RATIO = 0.16;
const SHOW_TOWER_HITBOX_DEBUG = false;
const RANGE_RING_COLOR = 0x8fd3ff;
const DECK_IDLE_ANIM_RANKS = new Set(['UR', 'LR']);
const ENEMY_DEFAULT_FACING_RIGHT = true;
const TOWER_DEFAULT_FACING_RIGHT = true;
const MIN_BOOT_LOADING_MS = 1000;
const ASSET_CACHE_BUST = `v=${Date.now()}`;

const bootLoading = {
  startAt: 0,
  overlay: null,
  statusEl: null,
  progressFillEl: null,
  init() {
    this.startAt = performance.now();
    this.overlay = document.getElementById('boot-loading');
    this.statusEl = document.getElementById('boot-status');
    this.progressFillEl = document.getElementById('boot-progress-fill');
    this.setStatus('초기화 중...');
    this.setProgress(0);
  },
  setStatus(text) {
    if (this.statusEl) this.statusEl.textContent = text;
  },
  setProgress(value) {
    if (!this.progressFillEl) return;
    const clamped = Phaser.Math.Clamp(value, 0, 1);
    this.progressFillEl.style.width = `${Math.round(clamped * 100)}%`;
  },
  async finish() {
    const elapsed = performance.now() - this.startAt;
    if (elapsed < MIN_BOOT_LOADING_MS) {
      await new Promise((resolve) => setTimeout(resolve, MIN_BOOT_LOADING_MS - elapsed));
    }
    if (this.overlay) this.overlay.classList.add('hidden');
  }
};


