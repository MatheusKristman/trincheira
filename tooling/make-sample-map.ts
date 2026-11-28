// Gera o mapa de exemplo por imagem (spec 001, R3 e R7.6): client/public/maps/sample-map.png.
// Uso: npm run maps:sample. O PNG fica versionado; este script só o torna reproduzível.
//
// O mapa tem morros, uma caverna fechada e duas ilhas flutuantes, para exercitar o que só mapas
// por imagem permitem (R3.3). PNG RGBA sem dependências: node:zlib + CRC32 próprio. Pixels
// sólidos têm alfa 255 e os vazios alfa 0, então o limiar de 128 não tem casos ambíguos.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { deflateSync } from 'node:zlib';
import { MAP_HEIGHT, MAP_WIDTH, SOLID, createTerrain, terrainHash } from '@trincheira/shared';

export const SAMPLE_MAP_PATH = path.resolve(
  import.meta.dirname,
  '../client/public/maps/sample-map.png',
);

function insideEllipse(x: number, y: number, cx: number, cy: number, rx: number, ry: number) {
  const dx = (x - cx) / rx;
  const dy = (y - cy) / ry;
  return dx * dx + dy * dy <= 1;
}

/** Máscara do mapa de exemplo: 1 = sólido, 0 = vazio. */
export function drawSampleMask(width = MAP_WIDTH, height = MAP_HEIGHT): Uint8Array {
  const mask = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const surface = 900 + 130 * Math.sin(x / 320) + 55 * Math.sin(x / 97 + 1);
      let solid = y >= surface;
      // Caverna fechada dentro do morro.
      if (insideEllipse(x, y, 1300, 1170, 280, 85)) solid = false;
      // Ilhas flutuantes: topo reto, fundo arredondado.
      if (y >= 420 && insideEllipse(x, y, 650, 420, 230, 70)) solid = true;
      if (y >= 330 && insideEllipse(x, y, 1950, 330, 170, 55)) solid = true;
      if (solid) mask[y * width + x] = 1;
    }
  }
  return mask;
}

/** Converte a máscara em RGBA: terra opaca onde é sólido, transparente no resto. */
export function maskToRgba(mask: Uint8Array): Uint8Array {
  const rgba = new Uint8Array(mask.length * 4);
  for (let i = 0; i < mask.length; i++) {
    if (mask[i] !== 1) continue;
    rgba.set([122, 86, 52, 255], i * 4);
  }
  return rgba;
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const byte of bytes) c = (CRC_TABLE[(c ^ byte) & 0xff] ?? 0) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const typeAndData = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(typeAndData));
  return Buffer.concat([length, typeAndData, crc]);
}

/** PNG RGBA de 8 bits, sem filtros (filtro 0 em cada linha). */
export function encodePng(width: number, height: number, rgba: Uint8Array): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bits por canal
  header[9] = 6; // RGBA
  const rowBytes = width * 4;
  const raw = Buffer.alloc((rowBytes + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (rowBytes + 1)] = 0;
    raw.set(rgba.subarray(y * rowBytes, (y + 1) * rowBytes), y * (rowBytes + 1) + 1);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(raw, { level: 9 })),
    pngChunk('IEND', new Uint8Array(0)),
  ]);
}

if (import.meta.main) {
  const mask = drawSampleMask();
  writeFileSync(SAMPLE_MAP_PATH, encodePng(MAP_WIDTH, MAP_HEIGHT, maskToRgba(mask)));
  // Hash esperado na cena de teste (tecla I), para comparar navegador e Node.
  const terrain = createTerrain(MAP_WIDTH, MAP_HEIGHT);
  terrain.cells.set(mask.map((v) => (v === 1 ? SOLID : 0)));
  console.log(`sample-map.png gravado em ${SAMPLE_MAP_PATH}`);
  console.log(`hash do terreno: ${terrainHash(terrain)}`);
}
