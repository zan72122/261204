import * as THREE from 'three';

const cache = new Map();

function hash2(x, y, seed = 1) {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise(x, y, seed = 1) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, seed);
  const b = hash2(xi + 1, yi, seed);
  const c = hash2(xi, yi + 1, seed);
  const d = hash2(xi + 1, yi + 1, seed);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

function fbm(x, y, octaves = 4, seed = 1) {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    val += amp * valueNoise(x * freq, y * freq, seed + i * 13);
    freq *= 2.03;
    amp *= 0.5;
  }
  return val;
}

function heightToNormalTexture(heights, size, strength = 2.5) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const ym = (y - 1 + size) % size;
      const yp = (y + 1) % size;
      const dx = (heights[y * size + xp] - heights[y * size + xm]) * strength;
      const dy = (heights[yp * size + x] - heights[ym * size + x]) * strength;
      let nx = -dx;
      let ny = -dy;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;
      const idx = (y * size + x) * 4;
      data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

export function getSurfaceTextures(kind) {
  if (cache.has(kind)) return cache.get(kind);

  let result = {};
  const size = 128;
  const heights = new Float32Array(size * size);

  if (kind === 'fiber') {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const weaveX = Math.sin((x / size) * Math.PI * 28);
        const weaveY = Math.sin((y / size) * Math.PI * 28);
        const fuzz = fbm((x / size) * 18, (y / size) * 18, 3, 7);
        heights[y * size + x] = weaveX * 0.25 + weaveY * 0.25 + fuzz * 0.5;
      }
    }
    result = { normalMap: heightToNormalTexture(heights, size, 2.2) };
  } else if (kind === 'fur') {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const strand = fbm((x / size) * 32, (y / size) * 10, 4, 19);
        heights[y * size + x] = strand;
      }
    }
    result = { normalMap: heightToNormalTexture(heights, size, 2.8) };
  } else if (kind === 'roughStone') {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const base = fbm((x / size) * 10, (y / size) * 10, 5, 31);
        const crease = Math.abs(fbm((x / size) * 16, (y / size) * 8, 3, 43) - 0.5) * 1.4;
        heights[y * size + x] = base * 0.65 + crease * 0.35;
      }
    }
    result = { normalMap: heightToNormalTexture(heights, size, 3.6) };
  } else if (kind === 'powder') {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const grain = hash2(x, y, 61) * 0.55 + fbm((x / size) * 24, (y / size) * 24, 3, 67) * 0.45;
        heights[y * size + x] = grain;
      }
    }
    result = { normalMap: heightToNormalTexture(heights, size, 2.0) };
  } else if (kind === 'brushedMetal') {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const brush = fbm((x / size) * 4, (y / size) * 48, 3, 89);
        const patina = fbm((x / size) * 7, (y / size) * 7, 3, 97);
        heights[y * size + x] = brush * 0.7 + patina * 0.3;
      }
    }
    result = { normalMap: heightToNormalTexture(heights, size, 1.3) };
  } else if (kind === 'strawberry') {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#ff3355');
    grad.addColorStop(0.25, '#e0112b');
    grad.addColorStop(1, '#b8081e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    for (let row = 0; row < 12; row++) {
      for (let col = 0; col < 14; col++) {
        const sx = ((col + (row % 2) * 0.5) / 14) * 256;
        const sy = ((row + 0.6) / 12.5) * 256;
        ctx.fillStyle = 'rgba(110, 0, 15, 0.45)';
        ctx.beginPath();
        ctx.ellipse(sx, sy + 1, 4.2, 5.8, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffe169';
        ctx.beginPath();
        ctx.ellipse(sx, sy, 2.1, 3.3, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const gx = (x / size) * 14;
        const gy = (y / size) * 12;
        const row = Math.floor(gy);
        const fx = (gx + (row % 2) * 0.5) % 1 - 0.5;
        const fy = (gy % 1) - 0.5;
        const d = Math.hypot(fx, fy * 0.8);
        heights[y * size + x] = d < 0.25 ? 0.2 + d : 0.7;
      }
    }
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    result = { map, normalMap: heightToNormalTexture(heights, size, 2.6) };
  } else if (kind === 'watermelon') {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#38a34c';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#144522';
    for (let i = 0; i < 11; i++) {
      const baseX = (i / 11) * 256 + 10;
      ctx.beginPath();
      for (let y = 0; y <= 256; y += 8) {
        const wave = Math.sin(y * 0.09 + i) * 5 + Math.sin(y * 0.23 + i * 2) * 2.5;
        const w = 6 + Math.sin(y * 0.14 + i * 3) * 2.5;
        if (y === 0) ctx.moveTo(baseX + wave - w, y);
        else ctx.lineTo(baseX + wave - w, y);
      }
      for (let y = 256; y >= 0; y -= 8) {
        const wave = Math.sin(y * 0.09 + i) * 5 + Math.sin(y * 0.23 + i * 2) * 2.5;
        const w = 6 + Math.sin(y * 0.14 + i * 3) * 2.5;
        ctx.lineTo(baseX + wave + w, y);
      }
      ctx.closePath();
      ctx.fill();
    }
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    result = { map };
  } else if (kind === 'giraffe') {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#f6cb7e';
    ctx.fillRect(0, 0, 256, 256);
    const pts = [];
    for (let i = 0; i < 34; i++) {
      pts.push({
        x: hash2(i, 3, 11) * 256,
        y: hash2(i, 9, 17) * 256,
        r: 16 + hash2(i, 5, 23) * 14
      });
    }
    ctx.fillStyle = '#8d4718';
    for (const p of pts) {
      ctx.beginPath();
      for (let a = 0; a < 7; a++) {
        const ang = (a / 7) * Math.PI * 2;
        const rad = p.r * (0.75 + hash2(p.x, a, 31) * 0.38);
        const px = p.x + Math.cos(ang) * rad;
        const py = p.y + Math.sin(ang) * rad;
        if (a === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    result = { map, normalMap: getSurfaceTextures('fur').normalMap };
  } else if (kind === 'domeQuilt') {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = (x / size) * 14;
        const v = (y / size) * 14;
        const d1 = Math.abs(((u + v) % 1) - 0.5) * 2;
        const d2 = Math.abs(((u - v + 14) % 1) - 0.5) * 2;
        const pillow = Math.sin(Math.min(d1, d2) * Math.PI * 0.5);
        heights[y * size + x] = pillow;
      }
    }
    result = { normalMap: heightToNormalTexture(heights, size, 3.2) };
  } else if (kind === 'dappledGobo') {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#243020';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 55; i++) {
      const x = hash2(i, 1, 101) * 256;
      const y = hash2(i, 2, 103) * 256;
      const r = 14 + hash2(i, 3, 107) * 26;
      const g = ctx.createRadialGradient(x, y, 2, x, y, r);
      g.addColorStop(0, 'rgba(255, 250, 220, 0.95)');
      g.addColorStop(0.6, 'rgba(220, 240, 190, 0.45)');
      g.addColorStop(1, 'rgba(30, 45, 25, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    result = { map };
  } else if (kind === 'caustics') {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(256, 256);
    const cells = [];
    for (let i = 0; i < 28; i++) {
      cells.push({ x: hash2(i, 4, 211), y: hash2(i, 8, 223) });
    }
    for (let y = 0; y < 256; y++) {
      for (let x = 0; x < 256; x++) {
        const ux = x / 256;
        const uy = y / 256;
        let d1 = 9;
        let d2 = 9;
        for (const c of cells) {
          let dx = Math.abs(ux - c.x);
          let dy = Math.abs(uy - c.y);
          if (dx > 0.5) dx = 1 - dx;
          if (dy > 0.5) dy = 1 - dy;
          const d = Math.hypot(dx, dy);
          if (d < d1) {
            d2 = d1;
            d1 = d;
          } else if (d < d2) {
            d2 = d;
          }
        }
        const edge = Math.pow(Math.max(0, 1 - (d2 - d1) * 9.5), 3.2);
        const idx = (y * 256 + x) * 4;
        img.data[idx] = Math.min(255, Math.round(60 + edge * 195));
        img.data[idx + 1] = Math.min(255, Math.round(160 + edge * 95));
        img.data[idx + 2] = Math.min(255, Math.round(215 + edge * 40));
        img.data[idx + 3] = Math.round(edge * 220);
      }
    }
    ctx.putImageData(img, 0, 0);
    const map = new THREE.CanvasTexture(canvas);
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.colorSpace = THREE.SRGBColorSpace;
    result = { map };
  } else if (kind === 'groundMeadow' || kind === 'groundWood' || kind === 'groundUrban' || kind === 'groundSavanna' || kind === 'groundMuseum' || kind === 'groundOcean') {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    for (let y = 0; y < 256; y++) {
      for (let x = 0; x < 256; x++) {
        const n = fbm((x / 256) * 14, (y / 256) * 14, 4, 307);
        let r = 200, g = 200, b = 200;
        if (kind === 'groundMeadow') {
          r = 96 + n * 48;
          g = 152 + n * 52;
          b = 74 + n * 30;
        } else if (kind === 'groundWood') {
          const grain = Math.sin((y / 256) * Math.PI * 16 + n * 5) * 0.5 + 0.5;
          r = 188 + grain * 34;
          g = 142 + grain * 28;
          b = 98 + grain * 20;
        } else if (kind === 'groundUrban') {
          r = 68 + n * 28;
          g = 74 + n * 28;
          b = 84 + n * 30;
        } else if (kind === 'groundSavanna') {
          r = 194 + n * 38;
          g = 164 + n * 32;
          b = 112 + n * 24;
        } else if (kind === 'groundOcean') {
          r = 46 + n * 36;
          g = 128 + n * 46;
          b = 158 + n * 44;
        } else {
          // Museum specimen linen
          const weave = ((x + y) % 4 === 0 ? 6 : 0);
          r = 232 + n * 14 - weave;
          g = 226 + n * 14 - weave;
          b = 214 + n * 14 - weave;
        }
        ctx.fillStyle = `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
        ctx.fillRect(x, y, 2, 2);
        x++;
      }
      y++;
    }
    const map = new THREE.CanvasTexture(canvas);
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(6, 6);
    map.colorSpace = THREE.SRGBColorSpace;
    result = { map, normalMap: getSurfaceTextures(kind === 'groundMuseum' ? 'fiber' : 'roughStone').normalMap };
  }

  cache.set(kind, result);
  return result;
}
