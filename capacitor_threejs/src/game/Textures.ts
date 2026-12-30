import * as THREE from 'three';

export interface CityTextureBank {
  asphaltRoad: THREE.CanvasTexture;
  asphaltNormal: THREE.CanvasTexture;
  asphaltRoughness: THREE.CanvasTexture;
  intersection: THREE.CanvasTexture;
  sidewalk: THREE.CanvasTexture;
  sidewalkNormal: THREE.CanvasTexture;
  officeFacade: THREE.CanvasTexture;
  shopFacade: THREE.CanvasTexture;
  industrialFacade: THREE.CanvasTexture;
  neonTowerFacade: THREE.CanvasTexture;
  glassTowerFacade: THREE.CanvasTexture;
  facadeNormal: THREE.CanvasTexture;
  containerRed: THREE.CanvasTexture;
  containerBlue: THREE.CanvasTexture;
  containerYellow: THREE.CanvasTexture;
  policeLivery: THREE.CanvasTexture;
  fireLivery: THREE.CanvasTexture;
  busLivery: THREE.CanvasTexture;
  truckLivery: THREE.CanvasTexture;
  neonSignPorto: THREE.CanvasTexture;
  neonSign24h: THREE.CanvasTexture;
  billboardA: THREE.CanvasTexture;
  billboardB: THREE.CanvasTexture;
  concrete: THREE.CanvasTexture;
  harborPier: THREE.CanvasTexture;
  waterNormal: THREE.CanvasTexture;
  bark: THREE.CanvasTexture;
  barkNormal: THREE.CanvasTexture;
  foliage: THREE.CanvasTexture;
  fabricFire: THREE.CanvasTexture;
  fabricPolice: THREE.CanvasTexture;
  fabricUrban: THREE.CanvasTexture;
  skinTone: THREE.CanvasTexture;
  dashboard: THREE.CanvasTexture;
  licensePlate: THREE.CanvasTexture;
  skyDay: THREE.CanvasTexture;
  skySunset: THREE.CanvasTexture;
  skyNight: THREE.CanvasTexture;
  dispose: () => void;
}

function makeTex(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  repeatX = 1,
  repeatY = 1,
  clamp = false,
  isLinear = false
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isLinear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  if (!clamp && (repeatX > 1 || repeatY > 1)) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  } else if (!clamp) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  } else {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/** Sobel filter height-to-tangent-space normal map generator. */
function makeNormalFromHeight(
  w: number,
  h: number,
  drawHeight: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  strength: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const src = document.createElement('canvas');
  src.width = w;
  src.height = h;
  const sctx = src.getContext('2d')!;
  drawHeight(sctx, w, h);
  const srcData = sctx.getImageData(0, 0, w, h).data;

  const dst = document.createElement('canvas');
  dst.width = w;
  dst.height = h;
  const dctx = dst.getContext('2d')!;
  const out = dctx.createImageData(w, h);
  const od = out.data;

  const hAt = (x: number, y: number) => {
    const wx = (x + w) % w;
    const wy = (y + h) % h;
    return srcData[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = hAt(x - 1, y - 1);
      const t = hAt(x, y - 1);
      const tr = hAt(x + 1, y - 1);
      const l = hAt(x - 1, y);
      const r = hAt(x + 1, y);
      const bl = hAt(x - 1, y + 1);
      const b = hAt(x, y + 1);
      const br = hAt(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      const idx = (y * w + x) * 4;
      od[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      od[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      od[idx + 2] = Math.round(((dz / len) * 0.5 + 0.5) * 255);
      od[idx + 3] = 255;
    }
  }
  dctx.putImageData(out, 0, 0);
  const tex = new THREE.CanvasTexture(dst);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function bakeBottomAO(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const grad = ctx.createLinearGradient(0, h * 0.62, 0, h);
  grad.addColorStop(0, 'rgba(4,8,14,0)');
  grad.addColorStop(1, 'rgba(4,8,14,0.78)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, h * 0.62, w, h * 0.38);
}

function seededRand(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function drawClouds(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  seed: number,
  color: string,
  count: number,
  minY: number,
  maxY: number
) {
  const rand = seededRand(seed);
  ctx.fillStyle = color;
  for (let i = 0; i < count; i++) {
    const cx = rand() * w;
    const cy = minY + rand() * (maxY - minY);
    const rw = 40 + rand() * 140;
    const rh = 10 + rand() * 24;
    for (let p = 0; p < 4; p++) {
      ctx.beginPath();
      ctx.ellipse(
        cx + (rand() - 0.5) * rw * 0.6,
        cy + (rand() - 0.5) * rh * 0.6,
        rw * (0.35 + rand() * 0.45),
        rh * (0.5 + rand() * 0.5),
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
  }
}

export function createCityTextureBank(): CityTextureBank {
  const all: THREE.CanvasTexture[] = [];
  const reg = (t: THREE.CanvasTexture) => {
    all.push(t);
    return t;
  };

  // Shared puddle coordinates so albedo & roughness match 1:1
  const puddleList: { x: number; y: number; r: number }[] = [];
  {
    const pr = seededRand(777);
    for (let i = 0; i < 18; i++) {
      puddleList.push({ x: pr() * 1024, y: pr() * 1024, r: 44 + pr() * 92 });
    }
  }

  // Ultra-crisp 1024px granular asphalt road with tire ruts, cracks, manholes & puddles
  const asphaltRoad = reg(
    makeTex(
      1024,
      1024,
      (ctx, w, h) => {
        const rand = seededRand(42);
        // Realistic neutral warm-dark asphalt charcoal (no blue-slate tint)
        ctx.fillStyle = '#2f3134';
        ctx.fillRect(0, 0, w, h);
        for (let i = 0; i < 24000; i++) {
          const g = 34 + Math.floor(rand() * 38);
          const warm = rand() > 0.65 ? 2 : 0;
          ctx.fillStyle = `rgb(${g + warm},${g + warm},${g})`;
          ctx.fillRect(rand() * w, rand() * h, 2, 2);
        }
        // Subtle worn tire track grooves (darker charcoal rubber)
        ctx.fillStyle = 'rgba(18,19,21,0.34)';
        ctx.fillRect(w * 0.19, 0, 28, h);
        ctx.fillRect(w * 0.34, 0, 28, h);
        ctx.fillRect(w * 0.60, 0, 28, h);
        ctx.fillRect(w * 0.75, 0, 28, h);
        // Tar repair seams & branching cracks
        ctx.strokeStyle = 'rgba(14,15,17,0.78)';
        ctx.lineWidth = 2.2;
        for (let c = 0; c < 12; c++) {
          let cx = rand() * w;
          let cy = rand() * h;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          for (let s = 0; s < 6; s++) {
            cx += (rand() - 0.5) * 48;
            cy += (rand() - 0.5) * 48;
            ctx.lineTo(cx, cy);
          }
          ctx.stroke();
        }
        // Neutral damp asphalt patches (no artificial blue puddles)
        for (const p of puddleList) {
          const grad = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, p.r);
          grad.addColorStop(0, 'rgba(20,21,23,0.42)');
          grad.addColorStop(0.6, 'rgba(28,30,32,0.18)');
          grad.addColorStop(1, 'rgba(38,40,42,0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
        // Detailed cast-iron manhole cover & storm grate
        ctx.fillStyle = '#474a4f';
        ctx.beginPath();
        ctx.arc(w * 0.16, h * 0.62, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#1b1d20';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.strokeStyle = '#25272b';
        ctx.lineWidth = 2;
        for (let gx = -10; gx <= 10; gx += 5) {
          ctx.beginPath();
          ctx.moveTo(w * 0.16 + gx, h * 0.62 - 12);
          ctx.lineTo(w * 0.16 + gx, h * 0.62 + 12);
          ctx.stroke();
        }
        // Light concrete curb gutter edges for crisp contrast against dark asphalt
        ctx.fillStyle = '#9aa1a9';
        ctx.fillRect(0, 0, 36, h);
        ctx.fillRect(w - 36, 0, 36, h);
        ctx.fillStyle = '#43464b';
        ctx.fillRect(36, 0, 14, h);
        ctx.fillRect(w - 50, 0, 14, h);
        // Double yellow center stripe
        ctx.fillStyle = '#eab308';
        ctx.fillRect(w * 0.5 - 22, 0, 14, h);
        ctx.fillRect(w * 0.5 + 8, 0, 14, h);
        // Crisp dashed white lane dividers
        ctx.fillStyle = 'rgba(240,242,245,0.92)';
        for (let y = 44; y < h; y += 220) {
          ctx.fillRect(w * 0.25 - 8, y, 16, 110);
          ctx.fillRect(w * 0.75 - 8, y, 16, 110);
        }
      },
      1,
      26
    )
  );

  // Matching PBR Roughness map (puddles = dark/glossy ~0.1, dry grit = bright/matte ~0.88)
  const asphaltRoughness = reg(
    makeTex(
      1024,
      1024,
      (ctx, w, h) => {
        const rand = seededRand(43);
        ctx.fillStyle = '#d4d4d4';
        ctx.fillRect(0, 0, w, h);
        for (let i = 0; i < 4000; i++) {
          const g = 185 + Math.floor(rand() * 55);
          ctx.fillStyle = `rgb(${g},${g},${g})`;
          ctx.fillRect(rand() * w, rand() * h, 4, 4);
        }
        // Tire wear slightly smoother
        ctx.fillStyle = 'rgba(130,130,130,0.45)';
        ctx.fillRect(w * 0.19, 0, 28, h);
        ctx.fillRect(w * 0.60, 0, 28, h);
        // Wet puddles mirror-smooth!
        for (const p of puddleList) {
          const grad = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, p.r);
          grad.addColorStop(0, '#141414');
          grad.addColorStop(0.7, '#2a2a2a');
          grad.addColorStop(1, 'rgba(210,210,210,0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
      },
      1,
      26,
      false,
      true
    )
  );

  const asphaltNormal = reg(
    makeNormalFromHeight(
      512,
      512,
      (ctx, w, h) => {
        const rand = seededRand(44);
        ctx.fillStyle = '#808080';
        ctx.fillRect(0, 0, w, h);
        for (let i = 0; i < 7000; i++) {
          const g = 90 + Math.floor(rand() * 85);
          ctx.fillStyle = `rgb(${g},${g},${g})`;
          ctx.fillRect(rand() * w, rand() * h, 2, 2);
        }
        ctx.strokeStyle = '#202020';
        ctx.lineWidth = 2;
        for (let c = 0; c < 8; c++) {
          let cx = rand() * w;
          let cy = rand() * h;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          for (let s = 0; s < 5; s++) {
            cx += (rand() - 0.5) * 32;
            cy += (rand() - 0.5) * 32;
            ctx.lineTo(cx, cy);
          }
          ctx.stroke();
        }
      },
      1.6,
      1,
      26
    )
  );

  const intersection = reg(
    makeTex(512, 512, (ctx, w, h) => {
      const rand = seededRand(99);
      ctx.fillStyle = '#303235';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 6500; i++) {
        const g = 34 + Math.floor(rand() * 34);
        ctx.fillStyle = `rgb(${g},${g},${g})`;
        ctx.fillRect(rand() * w, rand() * h, 2, 2);
      }
      ctx.fillStyle = 'rgba(240,242,245,0.94)';
      for (let i = 42; i < w - 42; i += 52) {
        ctx.fillRect(i, 12, 28, 56);
        ctx.fillRect(i, h - 68, 28, 56);
        ctx.fillRect(12, i, 56, 28);
        ctx.fillRect(w - 68, i, 56, 28);
      }
      // White stop bars
      ctx.fillRect(12, 74, w * 0.44, 10);
      ctx.fillRect(w * 0.54, h - 84, w * 0.44, 10);
      // Center cast-iron manhole
      ctx.fillStyle = '#474a4f';
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1b1d20';
      ctx.lineWidth = 4;
      ctx.stroke();
    })
  );

  const sidewalk = reg(
    makeTex(
      256,
      256,
      (ctx, w, h) => {
        const rand = seededRand(12);
        // Lighter concrete gray sidewalk slabs for strong daylight/night separation from asphalt
        ctx.fillStyle = '#b9bfc7';
        ctx.fillRect(0, 0, w, h);
        for (let y = 0; y < h; y += 64) {
          for (let x = 0; x < w; x += 64) {
            const tint = 176 + Math.floor(rand() * 24);
            ctx.fillStyle = `rgb(${tint},${tint + 2},${tint + 4})`;
            ctx.fillRect(x + 2, y + 2, 60, 60);
          }
        }
        ctx.strokeStyle = '#7b828b';
        ctx.lineWidth = 3.5;
        for (let i = 0; i <= w; i += 64) {
          ctx.beginPath();
          ctx.moveTo(i, 0);
          ctx.lineTo(i, h);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(0, i);
          ctx.lineTo(w, i);
          ctx.stroke();
        }
        for (let i = 0; i < 1800; i++) {
          const g = 152 + Math.floor(rand() * 52);
          ctx.fillStyle = `rgba(${g},${g + 1},${g + 2},0.34)`;
          ctx.fillRect(rand() * w, rand() * h, 2, 2);
        }
      },
      6,
      6
    )
  );

  const sidewalkNormal = reg(
    makeNormalFromHeight(
      256,
      256,
      (ctx, w, h) => {
        ctx.fillStyle = '#a0a0a0';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#202020';
        ctx.lineWidth = 6;
        for (let i = 0; i <= w; i += 64) {
          ctx.beginPath();
          ctx.moveTo(i, 0);
          ctx.lineTo(i, h);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(0, i);
          ctx.lineTo(w, i);
          ctx.stroke();
        }
      },
      1.8,
      6,
      6
    )
  );

  const facadeNormal = reg(
    makeNormalFromHeight(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#c0c0c0';
      ctx.fillRect(0, 0, w, h);
      for (let r = 0; r < 8; r++) {
        // Raised concrete ledge
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, r * 32 + 27, w, 4);
        // Recessed window panes
        for (let c = 0; c < 6; c++) {
          ctx.fillStyle = '#404040';
          ctx.fillRect(10 + c * 40, 6 + r * 32, 28, 18);
        }
      }
    }, 2.2)
  );

  // High-res 512px Office Tower Facade with interior blind/curtain parallax feel
  const officeFacade = reg(
    makeTex(512, 512, (ctx, w, h) => {
      const rand = seededRand(101);
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#3a4b63');
      bg.addColorStop(1, '#1c2636');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      for (let r = 0; r < 8; r++) {
        ctx.fillStyle = '#4b5c73';
        ctx.fillRect(0, r * 60 + 54, w, 6);
        for (let c = 0; c < 6; c++) {
          const x = 22 + c * 80;
          const y = 14 + r * 60;
          const v = rand();
          const wg = ctx.createLinearGradient(x, y, x, y + 36);
          if (v > 0.7) {
            wg.addColorStop(0, '#fef3c7');
            wg.addColorStop(1, '#b45309');
          } else if (v > 0.4) {
            wg.addColorStop(0, '#93c5fd');
            wg.addColorStop(1, '#1e3a5f');
          } else {
            wg.addColorStop(0, '#1e293b');
            wg.addColorStop(1, '#0b1220');
          }
          ctx.fillStyle = wg;
          ctx.fillRect(x, y, 56, 36);
          // Interior blinds / mullions
          ctx.fillStyle = 'rgba(0,0,0,0.22)';
          if (rand() > 0.5) ctx.fillRect(x, y, 56, 12);
          ctx.fillStyle = '#334155';
          ctx.fillRect(x + 26, y, 4, 36);
          ctx.fillRect(x, y + 18, 56, 2);
        }
      }
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(184, 444, 144, 68);
      ctx.fillStyle = '#7dd3fc';
      ctx.fillRect(194, 452, 58, 56);
      ctx.fillRect(260, 452, 58, 56);
      bakeBottomAO(ctx, w, h);
    })
  );

  // Sleek reflective glass curtain-wall skyscraper (Financial District)
  const glassTowerFacade = reg(
    makeTex(512, 512, (ctx, w, h) => {
      const rand = seededRand(505);
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#0c4a6e');
      bg.addColorStop(0.5, '#1e3a5f');
      bg.addColorStop(1, '#0f172a');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      for (let r = 0; r < 12; r++) {
        for (let c = 0; c < 10; c++) {
          const x = c * 51;
          const y = r * 42;
          const v = rand();
          ctx.fillStyle =
            v > 0.82 ? 'rgba(254,240,138,0.85)' : v > 0.52 ? 'rgba(56,189,248,0.45)' : 'rgba(15,23,42,0.55)';
          ctx.fillRect(x + 3, y + 3, 45, 36);
          // Diagonal sky reflection sheen
          ctx.fillStyle = 'rgba(255,255,255,0.08)';
          ctx.beginPath();
          ctx.moveTo(x + 3, y + 3);
          ctx.lineTo(x + 28, y + 3);
          ctx.lineTo(x + 3, y + 28);
          ctx.closePath();
          ctx.fill();
        }
      }
      // Subtle cyan corporate band near top
      ctx.fillStyle = 'rgba(56,189,248,0.75)';
      ctx.fillRect(0, 26, w, 6);
      bakeBottomAO(ctx, w, h);
    })
  );

  const shopFacade = reg(
    makeTex(512, 512, (ctx, w, h) => {
      const rand = seededRand(303);
      ctx.fillStyle = '#5c4f46';
      ctx.fillRect(0, 0, w, h);
      // Brick courses
      for (let y = 0; y < h; y += 16) {
        ctx.fillStyle = 'rgba(0,0,0,0.12)';
        ctx.fillRect(0, y, w, 2);
      }
      for (let r = 0; r < 5; r++) {
        for (let c = 0; c < 5; c++) {
          ctx.fillStyle = rand() > 0.48 ? '#fed7aa' : '#1f2937';
          ctx.fillRect(28 + c * 96, 24 + r * 68, 64, 42);
          ctx.fillStyle = '#292524';
          ctx.fillRect(24 + c * 96, 66 + r * 68, 72, 8);
          // AC unit under some windows
          if (rand() > 0.65) {
            ctx.fillStyle = '#94a3b8';
            ctx.fillRect(36 + c * 96, 70 + r * 68, 22, 14);
          }
        }
      }
      // Striped shop awning
      for (let x = 0; x < w; x += 32) {
        ctx.fillStyle = (x / 32) % 2 === 0 ? '#b91c1c' : '#fef2f2';
        ctx.fillRect(x, 368, 32, 36);
      }
      ctx.fillStyle = '#facc15';
      ctx.fillRect(24, 380, w - 48, 12);
      // Lit storefront displays
      ctx.fillStyle = '#bae6fd';
      ctx.fillRect(28, 414, 152, 92);
      ctx.fillStyle = '#451a03';
      ctx.fillRect(208, 414, 96, 92);
      ctx.fillStyle = '#bae6fd';
      ctx.fillRect(332, 414, 152, 92);
      bakeBottomAO(ctx, w, h);
    })
  );

  const industrialFacade = reg(
    makeTex(512, 512, (ctx, w, h) => {
      ctx.fillStyle = '#38414b';
      ctx.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 24) {
        ctx.fillStyle = (x / 24) % 2 === 0 ? '#4b5766' : '#2b333d';
        ctx.fillRect(x, 0, 12, h);
      }
      // Hazard stripe band
      for (let x = -64; x < w; x += 48) {
        ctx.fillStyle = '#eab308';
        ctx.fillRect(x, 424, 24, 42);
        ctx.fillStyle = '#18181b';
        ctx.fillRect(x + 24, 424, 24, 42);
      }
      ctx.fillStyle = '#fb923c';
      ctx.fillRect(48, 102, 128, 56);
      ctx.fillRect(336, 102, 128, 56);
      // Rolling steel bay door
      ctx.fillStyle = '#64748b';
      ctx.fillRect(176, 282, 160, 224);
      for (let y = 294; y < 504; y += 16) {
        ctx.fillStyle = '#334155';
        ctx.fillRect(180, y, 152, 4);
      }
      bakeBottomAO(ctx, w, h);
    })
  );

  const neonTowerFacade = reg(
    makeTex(512, 512, (ctx, w, h) => {
      const rand = seededRand(909);
      ctx.fillStyle = '#131a29';
      ctx.fillRect(0, 0, w, h);
      for (let r = 0; r < 10; r++) {
        for (let c = 0; c < 8; c++) {
          const v = rand();
          ctx.fillStyle =
            v > 0.78 ? '#38bdf8' : v > 0.63 ? '#f472b6' : v > 0.48 ? '#fde68a' : '#0f172a';
          ctx.fillRect(20 + c * 60, 16 + r * 48, 44, 26);
        }
      }
      bakeBottomAO(ctx, w, h);
    })
  );

  const containerTex = (hex: string, label: string) =>
    reg(
      makeTex(512, 256, (ctx, w, h) => {
        ctx.fillStyle = hex;
        ctx.fillRect(0, 0, w, h);
        for (let x = 0; x < w; x += 18) {
          ctx.fillStyle = 'rgba(0,0,0,0.22)';
          ctx.fillRect(x, 0, 7, h);
          ctx.fillStyle = 'rgba(255,255,255,0.06)';
          ctx.fillRect(x + 7, 0, 4, h);
        }
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.font = 'bold 52px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(label, w / 2, h / 2 + 18);
        bakeBottomAO(ctx, w, h);
      })
    );

  const policeLivery = reg(
    makeTex(512, 256, (ctx, w, h) => {
      // Metallic deep navy base with subtle vertical clearcoat shading
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#172554');
      bg.addColorStop(0.5, '#0f172a');
      bg.addColorStop(1, '#090e1a');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      // White tactical door panel
      const door = ctx.createLinearGradient(0, 0, 0, h);
      door.addColorStop(0, '#f8fafc');
      door.addColorStop(1, '#dce3ec');
      ctx.fillStyle = door;
      ctx.fillRect(w * 0.21, 0, w * 0.58, h);
      // Blue & gold reflective stripes
      ctx.fillStyle = '#1d4ed8';
      ctx.fillRect(0, h * 0.68, w, 26);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(0, h * 0.79, w, 8);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(0, h * 0.65, w, 4);
      // Crisp panel seams
      ctx.strokeStyle = 'rgba(15,23,42,0.45)';
      ctx.lineWidth = 3;
      ctx.strokeRect(w * 0.21, 4, w * 0.29, h - 8);
      ctx.strokeRect(w * 0.50, 4, w * 0.29, h - 8);
      // Shield emblem + typography
      ctx.fillStyle = '#0f172a';
      ctx.font = '900 50px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('POLÍCIA', w / 2, h * 0.42);
      ctx.fillStyle = '#1e3a8a';
      ctx.font = 'bold 20px monospace';
      ctx.fillText('ROTA 190 • PORTO VELHO', w / 2, h * 0.56);
    })
  );

  const fireLivery = reg(
    makeTex(512, 256, (ctx, w, h) => {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#ef4444');
      bg.addColorStop(0.55, '#dc2626');
      bg.addColorStop(1, '#991b1b');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      // Metallic roller shutter ribs
      for (let y = 18; y < h * 0.52; y += 14) {
        ctx.fillStyle = 'rgba(0,0,0,0.14)';
        ctx.fillRect(0, y, w, 3);
      }
      // High-visibility safety chevrons & reflective stripes
      ctx.fillStyle = '#facc15';
      ctx.fillRect(0, h * 0.56, w, 30);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, h * 0.70, w, 20);
      ctx.fillStyle = '#111827';
      ctx.fillRect(0, h * 0.80, w, 10);
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 48px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('BOMBEIROS', w / 2, 92);
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 22px monospace';
      ctx.fillText('ABT-193 • RESGATE', w / 2, 128);
    })
  );

  const busLivery = reg(
    makeTex(512, 256, (ctx, w, h) => {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#f8fafc');
      bg.addColorStop(1, '#d8dee6');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      // Lower sky-blue & yellow transit stripes
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(0, h * 0.44, w, 68);
      ctx.fillStyle = '#eab308';
      ctx.fillRect(0, h * 0.72, w, 20);
      ctx.fillStyle = '#334155';
      ctx.fillRect(0, h * 0.82, w, 12);
      // Panel seam lines
      ctx.strokeStyle = 'rgba(15,23,42,0.28)';
      ctx.lineWidth = 3;
      for (let x = 96; x < w; x += 108) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      ctx.fillStyle = '#0f172a';
      ctx.font = '900 42px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PORTO TRANS', w / 2, 74);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 22px monospace';
      ctx.fillText('LINHA 402 • CENTRO / PORTO', w / 2, 152);
    })
  );

  const truckLivery = reg(
    makeTex(512, 256, (ctx, w, h) => {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#f1f5f9');
      bg.addColorStop(1, '#cbd5e1');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      // Corrugated box ribs & metallic frame rivets
      for (let x = 0; x < w; x += 28) {
        ctx.fillStyle = 'rgba(0,0,0,0.09)';
        ctx.fillRect(x, 0, 3, h);
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        ctx.fillRect(x + 3, 0, 2, h);
      }
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, w - 10, h - 10);
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(0, h * 0.66, w, 34);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, h * 0.80, w, 10);
      ctx.fillStyle = '#0f172a';
      ctx.font = '900 48px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('CARGA SUL', w / 2, 114);
      ctx.fillStyle = '#ea580c';
      ctx.font = 'bold 20px monospace';
      ctx.fillText('LOGÍSTICA & FRETE • PV', w / 2, 146);
    })
  );

  const makeSign = (bg: string, fg: string, text: string, sub?: string) =>
    reg(
      makeTex(
        512,
        192,
        (ctx, w, h) => {
          ctx.fillStyle = bg;
          ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = fg;
          ctx.lineWidth = 12;
          ctx.strokeRect(8, 8, w - 16, h - 16);
          ctx.fillStyle = fg;
          ctx.font = sub ? 'bold 58px sans-serif' : 'bold 74px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(text, w / 2, sub ? h * 0.42 : h / 2);
          if (sub) {
            ctx.fillStyle = '#f8fafc';
            ctx.font = 'bold 28px monospace';
            ctx.fillText(sub, w / 2, h * 0.72);
          }
        },
        1,
        1,
        true
      )
    );

  const concrete = reg(
    makeTex(256, 256, (ctx, w, h) => {
      const rand = seededRand(55);
      ctx.fillStyle = '#525c6a';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 1800; i++) {
        const g = 60 + Math.floor(rand() * 44);
        ctx.fillStyle = `rgb(${g},${g + 2},${g + 5})`;
        ctx.fillRect(rand() * w, rand() * h, 3, 3);
      }
      ctx.strokeStyle = 'rgba(20,25,35,0.28)';
      ctx.lineWidth = 2;
      ctx.strokeRect(2, 2, w - 4, h - 4);
    })
  );

  const harborPier = reg(
    makeTex(
      256,
      256,
      (ctx, w, h) => {
        const rand = seededRand(88);
        ctx.fillStyle = '#475569';
        ctx.fillRect(0, 0, w, h);
        for (let y = 0; y < h; y += 32) {
          const g = 64 + Math.floor(rand() * 24);
          ctx.fillStyle = `rgb(${g},${g + 4},${g + 10})`;
          ctx.fillRect(0, y + 2, w, 28);
        }
        // Yellow port edge markings
        ctx.fillStyle = '#facc15';
        ctx.fillRect(0, h - 18, w, 12);
      },
      8,
      2
    )
  );

  const waterNormal = reg(
    makeNormalFromHeight(
      256,
      256,
      (ctx, w, h) => {
        const rand = seededRand(121);
        ctx.fillStyle = '#808080';
        ctx.fillRect(0, 0, w, h);
        for (let i = 0; i < 140; i++) {
          const x = rand() * w;
          const y = rand() * h;
          const r = 10 + rand() * 28;
          const grad = ctx.createRadialGradient(x, y, 2, x, y, r);
          grad.addColorStop(0, '#c8c8c8');
          grad.addColorStop(1, 'rgba(128,128,128,0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.ellipse(x, y, r * 1.4, r * 0.45, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      },
      1.9,
      14,
      6
    )
  );

  const bark = reg(
    makeTex(256, 256, (ctx, w, h) => {
      const rand = seededRand(71);
      ctx.fillStyle = '#5c4028';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 420; i++) {
        ctx.fillStyle = rand() > 0.5 ? '#3d2817' : '#7a583a';
        ctx.fillRect(rand() * w, rand() * h, 5, 24 + rand() * 28);
      }
    })
  );

  const barkNormal = reg(
    makeNormalFromHeight(256, 256, (ctx, w, h) => {
      const rand = seededRand(72);
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 360; i++) {
        ctx.fillStyle = rand() > 0.5 ? '#d0d0d0' : '#303030';
        ctx.fillRect(rand() * w, rand() * h, 4, 24 + rand() * 28);
      }
    }, 2.4)
  );

  const foliage = reg(
    makeTex(
      256,
      256,
      (ctx, w, h) => {
        const rand = seededRand(131);
        ctx.clearRect(0, 0, w, h);
        for (let i = 0; i < 140; i++) {
          const angle = rand() * Math.PI * 2;
          const dist = rand() * 88;
          const lx = w / 2 + Math.cos(angle) * dist;
          const ly = h / 2 + Math.sin(angle) * dist;
          const r = 16 + rand() * 24;
          const shade = Math.floor(rand() * 4);
          ctx.fillStyle =
            shade === 0 ? '#14532d' : shade === 1 ? '#166534' : shade === 2 ? '#15803d' : '#22c55e';
          ctx.beginPath();
          ctx.ellipse(lx, ly, r, r * 0.62, rand() * Math.PI, 0, Math.PI * 2);
          ctx.fill();
        }
      },
      1,
      1,
      true
    )
  );

  const makeFabric = (base: string, accent: string, seed: number) =>
    reg(
      makeTex(256, 256, (ctx, w, h) => {
        const rand = seededRand(seed);
        ctx.fillStyle = base;
        ctx.fillRect(0, 0, w, h);
        for (let y = 0; y < h; y += 4) {
          for (let x = 0; x < w; x += 4) {
            ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.09)';
            ctx.fillRect(x, y, 2, 2);
          }
        }
        ctx.fillStyle = accent;
        ctx.fillRect(0, h - 28, w, 10);
      })
    );

  const fabricFire = makeFabric('#1e1d1b', '#d9f99d', 201);
  const fabricPolice = makeFabric('#132844', '#38bdf8', 202);
  const fabricUrban = makeFabric('#27272a', '#10b981', 203);

  const skinTone = reg(
    makeTex(128, 128, (ctx, w, h) => {
      const rand = seededRand(309);
      ctx.fillStyle = '#cf9e7e';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 400; i++) {
        ctx.fillStyle = rand() > 0.5 ? 'rgba(255,220,200,0.08)' : 'rgba(110,70,45,0.07)';
        ctx.fillRect(rand() * w, rand() * h, 3, 3);
      }
    })
  );

  const dashboard = reg(
    makeTex(
      512,
      192,
      (ctx, w, h) => {
        ctx.fillStyle = '#101622';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#334155';
        ctx.setLineDash([6, 4]);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, 14);
        ctx.lineTo(w, 14);
        ctx.stroke();
        ctx.setLineDash([]);

        const drawDial = (cx: number, cy: number, r: number, label: string, redZone: boolean) => {
          ctx.fillStyle = '#070b12';
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 3;
          ctx.stroke();
          for (let i = 0; i <= 8; i++) {
            const a = Math.PI * 0.78 + (i / 8) * Math.PI * 1.44;
            ctx.strokeStyle = redZone && i >= 6 ? '#ef4444' : '#e2e8f0';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.moveTo(cx + Math.cos(a) * (r - 12), cy + Math.sin(a) * (r - 12));
            ctx.lineTo(cx + Math.cos(a) * (r - 4), cy + Math.sin(a) * (r - 4));
            ctx.stroke();
          }
          ctx.fillStyle = '#94a3b8';
          ctx.font = 'bold 11px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(label, cx, cy + 20);
        };
        drawDial(92, 108, 46, 'RPM x1000', true);
        drawDial(206, 108, 46, 'KM/H', false);

        ['#ef4444', '#facc15', '#22c55e', '#38bdf8'].forEach((col, i) => {
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(128 + i * 16, 46, 4.5, 0, Math.PI * 2);
          ctx.fill();
        });

        ctx.fillStyle = '#0b1220';
        ctx.fillRect(284, 52, 168, 92);
        ctx.strokeStyle = '#0ea5e9';
        ctx.lineWidth = 3;
        ctx.strokeRect(284, 52, 168, 92);
        ctx.fillStyle = '#38bdf8';
        ctx.font = 'bold 14px monospace';
        ctx.textAlign = 'left';
        ctx.fillText('PROTO-FM 98.7', 298, 82);
        ctx.fillStyle = '#4ade80';
        ctx.font = 'bold 11px monospace';
        ctx.fillText('GPS: PORTO SUL', 298, 104);
        ctx.fillStyle = '#facc15';
        ctx.fillText('CANAL: ESQUADRA', 298, 126);
      },
      1,
      1,
      true
    )
  );

  const licensePlate = reg(
    makeTex(
      128,
      48,
      (ctx, w, h) => {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#1d4ed8';
        ctx.fillRect(0, 0, w, 12);
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 20px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('PVS-4090', w / 2, 34);
      },
      1,
      1,
      true
    )
  );

  // High-res Equirectangular Sky Dome textures for real PBR reflections (PMREM) & atmospheric horizon
  const skyDay = reg(
    makeTex(
      2048,
      1024,
      (ctx, w, h) => {
        const grad = ctx.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0.0, '#1e4ea8');
        grad.addColorStop(0.32, '#4f9be8');
        grad.addColorStop(0.50, '#b8dcf8');
        grad.addColorStop(0.56, '#d9eaf7');
        grad.addColorStop(1.0, '#364a5e');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
        // Sun disc + glow
        const sg = ctx.createRadialGradient(w * 0.72, h * 0.24, 12, w * 0.72, h * 0.24, 220);
        sg.addColorStop(0, 'rgba(255,253,230,1)');
        sg.addColorStop(0.25, 'rgba(255,240,185,0.6)');
        sg.addColorStop(1, 'rgba(255,240,185,0)');
        ctx.fillStyle = sg;
        ctx.fillRect(0, 0, w, h);
        drawClouds(ctx, w, h, 11, 'rgba(255,255,255,0.52)', 28, h * 0.14, h * 0.44);
      },
      1,
      1,
      true
    )
  );

  const skySunset = reg(
    makeTex(
      2048,
      1024,
      (ctx, w, h) => {
        const grad = ctx.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0.0, '#1f1c3d');
        grad.addColorStop(0.26, '#6d2e46');
        grad.addColorStop(0.42, '#d95e3a');
        grad.addColorStop(0.51, '#fbbf24');
        grad.addColorStop(0.58, '#4f2419');
        grad.addColorStop(1.0, '#18141c');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
        const sg = ctx.createRadialGradient(w * 0.5, h * 0.46, 24, w * 0.5, h * 0.46, 360);
        sg.addColorStop(0, 'rgba(255,250,205,1)');
        sg.addColorStop(0.22, 'rgba(251,146,60,0.75)');
        sg.addColorStop(1, 'rgba(251,146,60,0)');
        ctx.fillStyle = sg;
        ctx.fillRect(0, 0, w, h);
        drawClouds(ctx, w, h, 29, 'rgba(254,194,132,0.45)', 24, h * 0.24, h * 0.48);
      },
      1,
      1,
      true
    )
  );

  const skyNight = reg(
    makeTex(
      2048,
      1024,
      (ctx, w, h) => {
        const grad = ctx.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0.0, '#040914');
        grad.addColorStop(0.32, '#0c1930');
        grad.addColorStop(0.49, '#1c2f4f');
        grad.addColorStop(0.55, '#121b2c');
        grad.addColorStop(1.0, '#070b12');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
        // Starfield
        const sr = seededRand(888);
        for (let i = 0; i < 420; i++) {
          const sx = sr() * w;
          const sy = sr() * h * 0.44;
          const alpha = 0.25 + sr() * 0.75;
          ctx.fillStyle = `rgba(226,238,255,${alpha})`;
          ctx.fillRect(sx, sy, sr() > 0.85 ? 2 : 1, sr() > 0.85 ? 2 : 1);
        }
        // Full moon halo
        const mg = ctx.createRadialGradient(w * 0.28, h * 0.2, 6, w * 0.28, h * 0.2, 95);
        mg.addColorStop(0, 'rgba(235,245,255,1)');
        mg.addColorStop(0.22, 'rgba(147,197,253,0.48)');
        mg.addColorStop(1, 'rgba(147,197,253,0)');
        ctx.fillStyle = mg;
        ctx.fillRect(0, 0, w, h);
        drawClouds(ctx, w, h, 37, 'rgba(30,48,78,0.42)', 16, h * 0.18, h * 0.46);
      },
      1,
      1,
      true
    )
  );

  return {
    asphaltRoad,
    asphaltNormal,
    asphaltRoughness,
    intersection,
    sidewalk,
    sidewalkNormal,
    officeFacade,
    shopFacade,
    industrialFacade,
    neonTowerFacade,
    glassTowerFacade,
    facadeNormal,
    containerRed: containerTex('#b91c1c', 'PORTO SUL'),
    containerBlue: containerTex('#1d4ed8', 'LOGÍSTICA'),
    containerYellow: containerTex('#ca8a04', 'CARGA BR'),
    policeLivery,
    fireLivery,
    busLivery,
    truckLivery,
    neonSignPorto: makeSign('#071724', '#38bdf8', 'PORTO 24H', 'DOCA NORTE • 01'),
    neonSign24h: makeSign('#240914', '#f472b6', 'DOCA SUL', 'MERCADO • BAR'),
    billboardA: makeSign('#0b1220', '#38bdf8', 'PROTO-FM 98.7', 'SUA TRILHA NO ASFALTO'),
    billboardB: makeSign('#1c1008', '#f59e0b', 'PORTO VELHO', 'ZONA PORTUÁRIA ATIVA'),
    concrete,
    harborPier,
    waterNormal,
    bark,
    barkNormal,
    foliage,
    fabricFire,
    fabricPolice,
    fabricUrban,
    skinTone,
    dashboard,
    licensePlate,
    skyDay,
    skySunset,
    skyNight,
    dispose: () => all.forEach((t) => t.dispose()),
  };
}
