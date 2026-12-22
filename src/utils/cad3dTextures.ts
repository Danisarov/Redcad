import * as THREE from 'three';
import type {Cad3DMaterialKind} from '../types/cad3d';

const textureCache = new Map<string, THREE.CanvasTexture>();

function createCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  key: string,
  maxAnisotropy: number,
  repeat = 2
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = Math.max(1, maxAnisotropy);
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

export function getProceduralMaterialTexture(
  kind: Cad3DMaterialKind,
  maxAnisotropy = 4
): THREE.CanvasTexture | null {
  if (kind === 'glass' || kind === 'paint' || kind === 'aluminum') return null;
  const key = `${kind}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const [canvas, ctx] = createCanvas(size);

  if (kind === 'concrete') {
    ctx.fillStyle = '#a3a9b3';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 4200; i++) {
      const x = (i * 73) % size;
      const y = ((i * 151) + Math.floor(i / 3) * 19) % size;
      const tone = 135 + ((i * 29) % 55);
      ctx.fillStyle = `rgba(${tone},${tone + 2},${tone + 5},0.35)`;
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.strokeStyle = 'rgba(65,72,82,0.22)';
    ctx.lineWidth = 1.5;
    for (let p = 0; p < size; p += 64) {
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }
    return finalizeTexture(canvas, key, maxAnisotropy, 2);
  }

  if (kind === 'brick') {
    ctx.fillStyle = '#cbd5e1'; // mortar
    ctx.fillRect(0, 0, size, size);
    const rows = 8;
    const cols = 4;
    const rh = size / rows;
    const cw = size / cols;
    const gap = 3;
    for (let r = 0; r < rows; r++) {
      const offset = r % 2 === 0 ? 0 : cw / 2;
      for (let c = -1; c <= cols; c++) {
        const shade = ((r * 13 + c * 7 + 50) % 24) - 12;
        ctx.fillStyle = `rgb(${178 + shade},${90 + Math.floor(shade * 0.5)},${66 + Math.floor(shade * 0.35)})`;
        ctx.fillRect(c * cw + offset + gap / 2, r * rh + gap / 2, cw - gap, rh - gap);
      }
    }
    return finalizeTexture(canvas, key, maxAnisotropy, 2);
  }

  if (kind === 'wood') {
    ctx.fillStyle = '#a47148';
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y++) {
      const wave = Math.sin(y * 0.14) * 14 + Math.sin(y * 0.037) * 9;
      const lum = Math.max(0, Math.min(255, Math.round(145 + wave)));
      ctx.fillStyle = `rgb(${lum + 22},${Math.round(lum * 0.72)},${Math.round(lum * 0.44)})`;
      ctx.fillRect(0, y, size, 1);
    }
    ctx.strokeStyle = 'rgba(72,40,18,0.28)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 6; i++) {
      const py = i * 44 + 12;
      ctx.beginPath();
      for (let x = 0; x <= size; x += 8) {
        const wy = py + Math.sin(x * 0.045 + i) * 5;
        if (x === 0) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();
    }
    return finalizeTexture(canvas, key, maxAnisotropy, 2);
  }

  if (kind === 'steel') {
    ctx.fillStyle = '#8b97a8';
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 2) {
      const v = 132 + ((y * 17) % 24);
      ctx.fillStyle = `rgba(${v},${v + 6},${v + 12},0.4)`;
      ctx.fillRect(0, y, size, 1);
    }
    ctx.strokeStyle = 'rgba(30,41,59,0.18)';
    ctx.lineWidth = 1;
    for (let i = 0; i < size; i += 32) {
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
    return finalizeTexture(canvas, key, maxAnisotropy, 2);
  }

  if (kind === 'tile') {
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, 0, size, size);
    const n = 4;
    const step = size / n;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const alt = (r + c) % 2 === 0;
        ctx.fillStyle = alt ? '#cbd5e1' : '#b8c4d4';
        ctx.fillRect(c * step + 2, r * step + 2, step - 4, step - 4);
      }
    }
    return finalizeTexture(canvas, key, maxAnisotropy, 2);
  }

  return null;
}

export function disposeAllProceduralTextures(): void {
  textureCache.forEach((t) => t.dispose());
  textureCache.clear();
}
