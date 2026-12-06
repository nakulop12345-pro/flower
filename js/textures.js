import * as THREE from 'three';

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const sstep = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mix = (a, b, t) => a + (b - a) * t;

function hash(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}
function vnoise(x, y) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi);
  const b = hash(xi + 1, yi);
  const c = hash(xi, yi + 1);
  const d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/**
 * Procedural petal colour + bump maps.
 * Texture space: V runs base -> tip, U runs across the petal.
 * Features: dark star-shaped eye, radiating veins, fine crepe grain, paler margin.
 */
export function createPetalTextures(renderer, preset) {
  const W = 512;
  const H = 768;

  const cMap = document.createElement('canvas');
  const cBump = document.createElement('canvas');
  cMap.width = cBump.width = W;
  cMap.height = cBump.height = H;

  const map = new THREE.CanvasTexture(cMap);
  map.colorSpace = THREE.SRGBColorSpace;
  const bump = new THREE.CanvasTexture(cBump);

  const aniso = renderer.capabilities.getMaxAnisotropy();
  map.anisotropy = aniso;
  bump.anisotropy = aniso;

  const ctxM = cMap.getContext('2d');
  const ctxB = cBump.getContext('2d');
  const imgM = ctxM.createImageData(W, H);
  const imgB = ctxB.createImageData(W, H);
  let bumpDone = false;

  function paint(p) {
    const base = hexToRgb(p.base);
    const edge = hexToRgb(p.edge);
    const eyeC = hexToRgb(p.eye);
    const dM = imgM.data;
    const dB = imgB.data;
    const wantBump = !bumpDone;

    for (let py = 0; py < H; py++) {
      const t = 1 - py / (H - 1);
      for (let px = 0; px < W; px++) {
        const s = (px / (W - 1)) * 2 - 1;
        const as = Math.abs(s);
        const ang = Math.atan2(s * 0.5, t + 0.06);
        const n1 = vnoise(t * 5 + 3.1, s * 5 + 7.7);
        const n2 = vnoise(t * 34, s * 34);

        const vein = 1 - sstep(0, 0.32, Math.abs(Math.sin(ang * 30 + n1 * 2.2)));
        const fine = 1 - sstep(0, 0.3, Math.abs(Math.sin(ang * 84 + n2 * 3)));

        const edgeT = 0.27 + 0.085 * Math.sin(ang * 17 + n1 * 3) + 0.07 * (n1 - 0.5);
        const eye = 1 - sstep(edgeT - 0.16, edgeT + 0.04, t);
        const edgeMix = sstep(0.55, 1, t) * 0.45 + sstep(0.55, 1, as) * 0.2;

        const shade =
          (1 - 0.2 * vein * (0.35 + 0.65 * sstep(0.08, 0.5, t)) * (1 - eye * 0.5)) *
          (1 - 0.06 * fine) *
          (0.94 + 0.12 * n2) *
          (0.55 + 0.45 * sstep(0, 0.1, t));

        const k = (py * W + px) * 4;
        for (let c = 0; c < 3; c++) {
          const body = mix(base[c], edge[c], edgeMix);
          const col = mix(body, eyeC[c], eye) * shade;
          dM[k + c] = clamp01(col) * 255;
        }
        dM[k + 3] = 255;

        if (wantBump) {
          const b = clamp01(0.58 - 0.4 * vein * sstep(0.05, 0.4, t) - 0.1 * fine + 0.14 * (n2 - 0.5));
          dB[k] = dB[k + 1] = dB[k + 2] = b * 255;
          dB[k + 3] = 255;
        }
      }
    }
    ctxM.putImageData(imgM, 0, 0);
    map.needsUpdate = true;
    if (wantBump) {
      ctxB.putImageData(imgB, 0, 0);
      bump.needsUpdate = true;
      bumpDone = true;
    }
  }

  paint(preset);
  return { map, bump, repaint: paint };
}

/** Procedural leaf colour + bump: midrib and sweeping lateral veins. */
export function createLeafTextures(renderer) {
  const W = 256;
  const H = 512;
  const cMap = document.createElement('canvas');
  const cBump = document.createElement('canvas');
  cMap.width = cBump.width = W;
  cMap.height = cBump.height = H;
  const ctxM = cMap.getContext('2d');
  const ctxB = cBump.getContext('2d');
  const imgM = ctxM.createImageData(W, H);
  const imgB = ctxB.createImageData(W, H);

  for (let py = 0; py < H; py++) {
    const t = 1 - py / (H - 1);
    for (let px = 0; px < W; px++) {
      const s = (px / (W - 1)) * 2 - 1;
      const as = Math.abs(s);
      const n1 = vnoise(t * 6, s * 6 + 2);
      const n2 = vnoise(t * 40, s * 40);

      const vc = (t - as * 0.55) * 11 + n1 * 0.15;
      const d = Math.abs(vc - Math.round(vc));
      const lateral = (1 - sstep(0, 0.07, d)) * sstep(0.03, 0.12, as) * (1 - sstep(0.7, 1, as));
      const rib = 1 - sstep(0, 0.045, as);

      const light = clamp01(lateral * 0.55 + rib * 0.8);
      const g = [0.14 + 0.05 * n1, 0.3 + 0.1 * n1 + 0.03 * n2, 0.09 + 0.03 * n1];
      const hi = [0.45, 0.62, 0.25];

      const k = (py * W + px) * 4;
      for (let c = 0; c < 3; c++) {
        imgM.data[k + c] = clamp01(mix(g[c], hi[c], light) * (0.9 + 0.2 * n2)) * 255;
      }
      imgM.data[k + 3] = 255;

      const b = clamp01(0.55 - 0.3 * lateral - 0.35 * rib + 0.1 * (n2 - 0.5));
      imgB.data[k] = imgB.data[k + 1] = imgB.data[k + 2] = b * 255;
      imgB.data[k + 3] = 255;
    }
  }
  ctxM.putImageData(imgM, 0, 0);
  ctxB.putImageData(imgB, 0, 0);

  const map = new THREE.CanvasTexture(cMap);
  map.colorSpace = THREE.SRGBColorSpace;
  const bump = new THREE.CanvasTexture(cBump);
  map.anisotropy = bump.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return { map, bump };
}
