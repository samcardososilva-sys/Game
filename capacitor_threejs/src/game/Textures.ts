import * as THREE from 'three';

export interface CityTextureBank {
  asphaltRoad: THREE.CanvasTexture;
  intersection: THREE.CanvasTexture;
  sidewalk: THREE.CanvasTexture;
  officeFacade: THREE.CanvasTexture;
  shopFacade: THREE.CanvasTexture;
  industrialFacade: THREE.CanvasTexture;
  neonTowerFacade: THREE.CanvasTexture;
  containerRed: THREE.CanvasTexture;
  containerBlue: THREE.CanvasTexture;
  policeLivery: THREE.CanvasTexture;
  fireLivery: THREE.CanvasTexture;
  neonSignPorto: THREE.CanvasTexture;
  neonSign24h: THREE.CanvasTexture;
  concrete: THREE.CanvasTexture;
  dispose: () => void;
}

function makeTex(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (repeatX > 1 || repeatY > 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  } else {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function bakeBottomAO(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const grad = ctx.createLinearGradient(0, h * 0.65, 0, h);
  grad.addColorStop(0, 'rgba(4,8,14,0)');
  grad.addColorStop(1, 'rgba(4,8,14,0.72)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, h * 0.65, w, h * 0.35);
}

function seededRand(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function createCityTextureBank(): CityTextureBank {
  const asphaltRoad = makeTex(
    256,
    256,
    (ctx, w, h) => {
      const rand = seededRand(42);
      ctx.fillStyle = '#262b33';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 1600; i++) {
        const g = 28 + Math.floor(rand() * 34);
        ctx.fillStyle = `rgb(${g},${g + 2},${g + 5})`;
        ctx.fillRect(rand() * w, rand() * h, 2.5, 2.5);
      }
      // Subtle wet reflective puddle patches
      for (let i = 0; i < 14; i++) {
        const px = rand() * w;
        const py = rand() * h;
        const r = 10 + rand() * 28;
        ctx.fillStyle = 'rgba(72,102,138,0.18)';
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
      // Curb wear edges
      ctx.fillStyle = '#474f59';
      ctx.fillRect(0, 0, 10, h);
      ctx.fillRect(w - 10, 0, 10, h);
      // Double yellow center line
      ctx.fillStyle = '#eab308';
      ctx.fillRect(w * 0.5 - 6, 0, 4, h);
      ctx.fillRect(w * 0.5 + 2, 0, 4, h);
      // Dashed white lane lines
      ctx.fillStyle = 'rgba(235,240,245,0.88)';
      for (let y = 12; y < h; y += 64) {
        ctx.fillRect(w * 0.25 - 2, y, 4, 30);
        ctx.fillRect(w * 0.75 - 2, y, 4, 30);
      }
    },
    1,
    12
  );

  const intersection = makeTex(256, 256, (ctx, w, h) => {
    const rand = seededRand(99);
    ctx.fillStyle = '#2a3038';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      const g = 32 + Math.floor(rand() * 26);
      ctx.fillStyle = `rgb(${g},${g + 2},${g + 5})`;
      ctx.fillRect(rand() * w, rand() * h, 2, 2);
    }
    ctx.fillStyle = 'rgba(232,238,244,0.9)';
    for (let i = 20; i < w - 20; i += 26) {
      ctx.fillRect(i, 6, 14, 28);
      ctx.fillRect(i, h - 34, 14, 28);
      ctx.fillRect(6, i, 28, 14);
      ctx.fillRect(w - 34, i, 28, 14);
    }
  });

  const sidewalk = makeTex(
    128,
    128,
    (ctx, w, h) => {
      const rand = seededRand(12);
      ctx.fillStyle = '#737b86';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#474f59';
      ctx.lineWidth = 3;
      for (let i = 0; i <= w; i += 32) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, h);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(w, i);
        ctx.stroke();
      }
      for (let i = 0; i < 280; i++) {
        const g = 96 + Math.floor(rand() * 34);
        ctx.fillStyle = `rgba(${g},${g + 3},${g + 7},0.4)`;
        ctx.fillRect(rand() * w, rand() * h, 2, 2);
      }
    },
    6,
    6
  );

  const officeFacade = makeTex(256, 256, (ctx, w, h) => {
    const rand = seededRand(101);
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#334155');
    bg.addColorStop(1, '#1e293b');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 6; c++) {
        const x = 12 + c * 40;
        const y = 10 + r * 30;
        const v = rand();
        ctx.fillStyle =
          v > 0.72 ? '#fde68a' : v > 0.48 ? '#7dd3fc' : '#16202e';
        ctx.fillRect(x, y, 28, 18);
        ctx.fillStyle = '#334155';
        ctx.fillRect(x + 13, y, 2, 18);
      }
    }
    bakeBottomAO(ctx, w, h);
  });

  const shopFacade = makeTex(256, 256, (ctx, w, h) => {
    const rand = seededRand(303);
    ctx.fillStyle = '#47403c';
    ctx.fillRect(0, 0, w, h);
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 5; c++) {
        ctx.fillStyle = rand() > 0.55 ? '#fed7aa' : '#1f2937';
        ctx.fillRect(14 + c * 48, 12 + r * 34, 32, 20);
      }
    }
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(0, 184, w, 20);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(16, 190, w - 32, 6);
    ctx.fillStyle = '#bae6fd';
    ctx.fillRect(14, 208, 76, 42);
    ctx.fillRect(104, 208, 48, 42);
    ctx.fillRect(166, 208, 76, 42);
    bakeBottomAO(ctx, w, h);
  });

  const industrialFacade = makeTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#38414b';
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 16) {
      ctx.fillStyle = (x / 16) % 2 === 0 ? '#46505c' : '#2d353e';
      ctx.fillRect(x, 0, 8, h);
    }
    for (let x = -32; x < w; x += 32) {
      ctx.fillStyle = '#eab308';
      ctx.fillRect(x, 214, 16, 22);
      ctx.fillStyle = '#18181b';
      ctx.fillRect(x + 16, 214, 16, 22);
    }
    ctx.fillStyle = '#fb923c';
    ctx.fillRect(24, 52, 64, 30);
    ctx.fillRect(168, 52, 64, 30);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(88, 142, 80, 108);
    bakeBottomAO(ctx, w, h);
  });

  const neonTowerFacade = makeTex(256, 256, (ctx, w, h) => {
    const rand = seededRand(909);
    ctx.fillStyle = '#161e2e';
    ctx.fillRect(0, 0, w, h);
    for (let r = 0; r < 10; r++) {
      for (let c = 0; c < 8; c++) {
        const v = rand();
        ctx.fillStyle =
          v > 0.78
            ? '#38bdf8'
            : v > 0.63
            ? '#f472b6'
            : v > 0.48
            ? '#fde68a'
            : '#111827';
        ctx.fillRect(10 + c * 30, 8 + r * 24, 22, 13);
      }
    }
    bakeBottomAO(ctx, w, h);
  });

  const containerTex = (hex: string, label: string) =>
    makeTex(256, 128, (ctx, w, h) => {
      ctx.fillStyle = hex;
      ctx.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 12) {
        ctx.fillStyle = 'rgba(0,0,0,0.18)';
        ctx.fillRect(x, 0, 5, h);
      }
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = 'bold 28px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, w / 2, h / 2 + 10);
      bakeBottomAO(ctx, w, h);
    });

  const policeLivery = makeTex(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(w * 0.25, 0, w * 0.5, h);
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(0, h * 0.72, w, 12);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('POLÍCIA', w / 2, h / 2 + 6);
  });

  const fireLivery = makeTex(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, h * 0.56, w, 16);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, h * 0.70, w, 10);
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BOMBEIROS', w / 2, 46);
  });

  const makeSign = (bg: string, fg: string, text: string) =>
    makeTex(256, 96, (ctx, w, h) => {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = fg;
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, w - 8, h - 8);
      ctx.fillStyle = fg;
      ctx.font = 'bold 42px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, w / 2, h / 2);
    });

  const concrete = makeTex(128, 128, (ctx, w, h) => {
    const rand = seededRand(55);
    ctx.fillStyle = '#4b5563';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 400; i++) {
      const g = 60 + Math.floor(rand() * 35);
      ctx.fillStyle = `rgb(${g},${g + 2},${g + 5})`;
      ctx.fillRect(rand() * w, rand() * h, 3, 3);
    }
  });

  const all = [
    asphaltRoad,
    intersection,
    sidewalk,
    officeFacade,
    shopFacade,
    industrialFacade,
    neonTowerFacade,
    containerTex('#b91c1c', 'PORTO'),
    containerTex('#1d4ed8', 'CARGA'),
    policeLivery,
    fireLivery,
    makeSign('#071724', '#38bdf8', 'PORTO 24H'),
    makeSign('#240914', '#f472b6', 'DOCA SUL'),
    concrete,
  ];

  return {
    asphaltRoad,
    intersection,
    sidewalk,
    officeFacade,
    shopFacade,
    industrialFacade,
    neonTowerFacade,
    containerRed: all[7],
    containerBlue: all[8],
    policeLivery: all[9],
    fireLivery: all[10],
    neonSignPorto: all[11],
    neonSign24h: all[12],
    concrete: all[13],
    dispose: () => all.forEach((t) => t.dispose()),
  };
}
