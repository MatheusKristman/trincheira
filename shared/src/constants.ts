/** Passo de tempo fixo da simulação, em segundos. Toda física avança em múltiplos disso. */
export const FIXED_DT = 1 / 60;

/** Taxa de simulação derivada (ticks por segundo). */
export const TICK_RATE = 60;

/** Resolução lógica do jogo. O cliente escala para a janela; a simulação usa estas unidades. */
export const GAME_WIDTH = 1280;
export const GAME_HEIGHT = 720;

/** Tamanho do mapa (terreno) em pixels: 2x a tela. A câmera mostra uma parte dele. */
export const MAP_WIDTH = 2560;
export const MAP_HEIGHT = 1440;
