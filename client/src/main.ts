import * as Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '@trincheira/shared';
import { BootScene } from './scenes/BootScene.ts';
import { TerrainTestScene } from './scenes/TerrainTestScene.ts';

// Cenas de teste só existem no modo de desenvolvimento (R7.1 da spec 001).
const devScenes = import.meta.env.DEV ? [TerrainTestScene] : [];

// Resolução lógica fixa (1280x720) escalada para caber na janela, mantendo a proporção.
// O Scale Manager do Phaser reajusta sozinho quando a janela é redimensionada.
new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: GAME_WIDTH,
  height: GAME_HEIGHT,
  backgroundColor: '#1d2a33',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [BootScene, ...devScenes],
});
