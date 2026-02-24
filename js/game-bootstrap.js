const config = {
  type: Phaser.AUTO,
  parent: 'game-container',
  width: GAME_WIDTH,
  height: GAME_HEIGHT,
  backgroundColor: '#000000',
  scene: [MainScene],
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH
  }
};

function hasRequiredManifestAssets() {
  return Array.isArray(assetManifest.towerIdle) && assetManifest.towerIdle.length > 0 &&
    Array.isArray(assetManifest.towerAttack) && assetManifest.towerAttack.length > 0 &&
    Array.isArray(assetManifest.enemyWalk) && assetManifest.enemyWalk.length > 0;
}

async function discoverManifestWithRetry(maxAttempts = 3) {
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    await discoverAssetManifest();
    if (hasRequiredManifestAssets()) return;
    if (attempt < maxAttempts) {
      bootLoading.setStatus(`에셋 인덱싱 재시도 중... (${attempt + 1}/${maxAttempts})`);
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  }
}

async function bootstrapGame() {
  try {
    bootLoading.init();
    bootLoading.setStatus('유닛 설정 불러오는 중...');
    bootLoading.setProgress(0.15);
    await loadUnitStatsConfig();

    bootLoading.setStatus('에셋 인덱싱 중...');
    bootLoading.setProgress(0.35);
    await discoverManifestWithRetry(3);
    if (!hasRequiredManifestAssets()) {
      throw new Error('필수 에셋 인덱싱 실패: towerIdle/towerAttack/enemyWalk');
    }
    bootLoading.setProgress(0.55);

    bootLoading.setStatus('게임 엔진 시작 중...');
    new Phaser.Game(config);
  } catch (error) {
    console.error(error);
    bootLoading.setStatus('로딩 실패 - 콘솔 확인');
    bootLoading.setProgress(1);
  }
}
