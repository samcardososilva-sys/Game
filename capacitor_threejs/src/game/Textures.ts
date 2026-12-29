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
  busLivery: THREE.CanvasTexture;
  truckLivery: THREE.CanvasTexture;
  neonSignPorto: THREE.CanvasTexture;
  neonSign24h: THREE.CanvasTexture;
  concrete: THREE.CanvasTexture;
  bark: THREE.CanvasTexture;
  foliage: THREE.CanvasTexture;
  fabricFire: THREE.CanvasTexture;
  fabricPolice: THREE.CanvasTexture;
  fabricUrban: THREE.CanvasTexture;
  skinTone: THREE.CanvasTexture;
  dashboard: THREE.CanvasTexture;
  licensePlate: THREE.CanvasTexture;
  dispose: () => void;
}

function makeTex(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  repeatX = 1,
  repeatY = 1,
  clamp = false
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (!clamp && (repeatX > 1 || repeatY > 1)) {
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
  const grad = ctx.createLinearGradient(0, h * 0.62, 0, h);
  grad.addColorStop(0, 'rgba(4,8,14,0)');
  grad.addColorStop(1, 'rgba(4,8,14,0.74)');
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

export function createCityTextureBank(): CityTextureBank {
  const all: THREE.CanvasTexture[] = [];
  const reg = (t: THREE.CanvasTexture) => {
    all.push(t);
    return t;
  };

  // Granular asphalt with cracks, tire skid marks, manholes & wet reflective puddles
  const asphaltRoad = reg(
    makeTex(
      256,
      256,
      (ctx, w, h) => {
        const rand = seededRand(42);
        ctx.fillStyle = '#252a32';
        ctx.fillRect(0, 0, w, h);
        for (let i = 0; i < 2400; i++) {
          const g = 24 + Math.floor(rand() * 38);
          ctx.fillStyle = `rgb(${g},${g + 2},${g + 5})`;
          ctx.fillRect(rand() * w, rand() * h, 2, 2);
        }
        // Darkened tire wear ruts
        ctx.fillStyle = 'rgba(10,14,20,0.28)';
        ctx.fillRect(w * 0.2, 0, 14, h);
        ctx.fillRect(w * 0.34, 0, 14, h);
        ctx.fillRect(w * 0.6, 0, 14, h);
        ctx.fillRect(w * 0.74, 0, 14, h);
        // Subtle asphalt cracks
        ctx.strokeStyle = 'rgba(12,14,18,0.6)';
        ctx.lineWidth = 1.4;
        for (let c = 0; c < 6; c++) {
          let cx = rand() * w;
          let cy = rand() * h;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          for (let s = 0; s < 5; s++) {
            cx += (rand() - 0.5) * 26;
            cy += (rand() - 0.5) * 26;
            ctx.lineTo(cx, cy);
          }
          ctx.stroke();
        }
        // Wet reflective puddle patches
        for (let i = 0; i < 14; i++) {
          const px = rand() * w;
          const py = rand() * h;
          const r = 10 + rand() * 26;
          const grad = ctx.createRadialGradient(px, py, 2, px, py, r);
          grad.addColorStop(0, 'rgba(96,138,184,0.24)');
          grad.addColorStop(1, 'rgba(40,60,90,0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(px, py, r, 0, Math.PI * 2);
          ctx.fill();
        }
        // Storm drain manhole cover
        ctx.fillStyle = '#3f4752';
        ctx.beginPath();
        ctx.arc(w * 0.14, h * 0.62, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#181c24';
        ctx.lineWidth = 2;
        ctx.stroke();
        // Curb wear edges
        ctx.fillStyle = '#525b68';
        ctx.fillRect(0, 0, 10, h);
        ctx.fillRect(w - 10, 0, 10, h);
        // Double yellow center line
        ctx.fillStyle = '#eab308';
        ctx.fillRect(w * 0.5 - 6, 0, 4, h);
        ctx.fillRect(w * 0.5 + 2, 0, 4, h);
        // Dashed white lane lines
        ctx.fillStyle = 'rgba(235,240,245,0.9)';
        for (let y = 12; y < h; y += 64) {
          ctx.fillRect(w * 0.25 - 2, y, 4, 30);
          ctx.fillRect(w * 0.75 - 2, y, 4, 30);
        }
      },
      1,
      12
    )
  );

  const intersection = reg(
    makeTex(256, 256, (ctx, w, h) => {
      const rand = seededRand(99);
      ctx.fillStyle = '#293039';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 1100; i++) {
        const g = 30 + Math.floor(rand() * 28);
        ctx.fillStyle = `rgb(${g},${g + 2},${g + 5})`;
        ctx.fillRect(rand() * w, rand() * h, 2, 2);
      }
      ctx.fillStyle = 'rgba(236,241,247,0.92)';
      for (let i = 20; i < w - 20; i += 26) {
        ctx.fillRect(i, 6, 14, 28);
        ctx.fillRect(i, h - 34, 14, 28);
        ctx.fillRect(6, i, 28, 14);
        ctx.fillRect(w - 34, i, 28, 14);
      }
      // Subtle center manhole
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 2;
      ctx.stroke();
    })
  );

  const sidewalk = reg(
    makeTex(
      128,
      128,
      (ctx, w, h) => {
        const rand = seededRand(12);
        ctx.fillStyle = '#737c88';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#47505c';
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
        for (let i = 0; i < 320; i++) {
          const g = 92 + Math.floor(rand() * 38);
          ctx.fillStyle = `rgba(${g},${g + 3},${g + 7},0.42)`;
          ctx.fillRect(rand() * w, rand() * h, 2, 2);
        }
      },
      6,
      6
    )
  );

  const officeFacade = reg(
    makeTex(256, 256, (ctx, w, h) => {
      const rand = seededRand(101);
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#36455a');
      bg.addColorStop(1, '#1e293b');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      for (let r = 0; r < 8; r++) {
        // Horizontal concrete balcony ledge
        ctx.fillStyle = '#475569';
        ctx.fillRect(0, r * 30 + 27, w, 3);
        for (let c = 0; c < 6; c++) {
          const x = 12 + c * 40;
          const y = 8 + r * 30;
          const v = rand();
          ctx.fillStyle = v > 0.72 ? '#fde68a' : v > 0.45 ? '#7dd3fc' : '#16202e';
          ctx.fillRect(x, y, 28, 18);
          ctx.fillStyle = '#334155';
          ctx.fillRect(x + 13, y, 2, 18);
        }
      }
      // Lobby glass door at bottom
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(92, 224, 72, 32);
      ctx.fillStyle = '#7dd3fc';
      ctx.fillRect(98, 228, 28, 26);
      ctx.fillRect(130, 228, 28, 26);
      bakeBottomAO(ctx, w, h);
    })
  );

  const shopFacade = reg(
    makeTex(256, 256, (ctx, w, h) => {
      const rand = seededRand(303);
      ctx.fillStyle = '#524943';
      ctx.fillRect(0, 0, w, h);
      for (let r = 0; r < 5; r++) {
        for (let c = 0; c < 5; c++) {
          ctx.fillStyle = rand() > 0.52 ? '#fed7aa' : '#1f2937';
          ctx.fillRect(14 + c * 48, 12 + r * 34, 32, 20);
          ctx.fillStyle = '#292524';
          ctx.fillRect(12 + c * 48, 32 + r * 34, 36, 4);
        }
      }
      // Awning strip
      ctx.fillStyle = '#b91c1c';
      ctx.fillRect(0, 184, w, 20);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(16, 190, w - 32, 6);
      // Storefront windows & door
      ctx.fillStyle = '#bae6fd';
      ctx.fillRect(14, 208, 76, 44);
      ctx.fillStyle = '#451a03';
      ctx.fillRect(104, 208, 48, 44);
      ctx.fillStyle = '#bae6fd';
      ctx.fillRect(166, 208, 76, 44);
      bakeBottomAO(ctx, w, h);
    })
  );

  const industrialFacade = reg(
    makeTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#38414b';
      ctx.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 16) {
        ctx.fillStyle = (x / 16) % 2 === 0 ? '#47525f' : '#2d353e';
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
      for (let y = 152; y < 248; y += 10) {
        ctx.fillStyle = '#334155';
        ctx.fillRect(90, y, 76, 2);
      }
      bakeBottomAO(ctx, w, h);
    })
  );

  const neonTowerFacade = reg(
    makeTex(256, 256, (ctx, w, h) => {
      const rand = seededRand(909);
      ctx.fillStyle = '#161e2e';
      ctx.fillRect(0, 0, w, h);
      for (let r = 0; r < 10; r++) {
        for (let c = 0; c < 8; c++) {
          const v = rand();
          ctx.fillStyle =
            v > 0.78 ? '#38bdf8' : v > 0.63 ? '#f472b6' : v > 0.48 ? '#fde68a' : '#111827';
          ctx.fillRect(10 + c * 30, 8 + r * 24, 22, 13);
        }
      }
      bakeBottomAO(ctx, w, h);
    })
  );

  const containerTex = (hex: string, label: string) =>
    reg(
      makeTex(256, 128, (ctx, w, h) => {
        ctx.fillStyle = hex;
        ctx.fillRect(0, 0, w, h);
        for (let x = 0; x < w; x += 12) {
          ctx.fillStyle = 'rgba(0,0,0,0.18)';
          ctx.fillRect(x, 0, 5, h);
        }
        ctx.fillStyle = 'rgba(255,255,255,0.88)';
        ctx.font = 'bold 28px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(label, w / 2, h / 2 + 10);
        bakeBottomAO(ctx, w, h);
      })
    );

  const policeLivery = reg(
    makeTex(256, 128, (ctx, w, h) => {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(w * 0.24, 0, w * 0.52, h);
      ctx.fillStyle = '#1d4ed8';
      ctx.fillRect(0, h * 0.72, w, 12);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(0, h * 0.82, w, 4);
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 26px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('POLÍCIA', w / 2, h / 2 + 6);
    })
  );

  const fireLivery = reg(
    makeTex(256, 128, (ctx, w, h) => {
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(0, h * 0.56, w, 16);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, h * 0.70, w, 10);
      ctx.font = 'bold 24px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('BOMBEIROS', w / 2, 46);
    })
  );

  const busLivery = reg(
    makeTex(256, 128, (ctx, w, h) => {
      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(0, h * 0.54, w, 26);
      ctx.fillStyle = '#eab308';
      ctx.fillRect(0, h * 0.75, w, 10);
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 22px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PORTO TRANS', w / 2, 42);
    })
  );

  const truckLivery = reg(
    makeTex(256, 128, (ctx, w, h) => {
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 24) {
        ctx.fillStyle = 'rgba(0,0,0,0.08)';
        ctx.fillRect(x, 0, 2, h);
      }
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(0, h * 0.68, w, 14);
      ctx.fillStyle = '#1e293b';
      ctx.font = 'bold 24px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('CARGA SUL', w / 2, 54);
    })
  );

  const makeSign = (bg: string, fg: string, text: string) =>
    reg(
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
      })
    );

  const concrete = reg(
    makeTex(128, 128, (ctx, w, h) => {
      const rand = seededRand(55);
      ctx.fillStyle = '#4b5563';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 420; i++) {
        const g = 60 + Math.floor(rand() * 35);
        ctx.fillStyle = `rgb(${g},${g + 2},${g + 5})`;
        ctx.fillRect(rand() * w, rand() * h, 3, 3);
      }
    })
  );

  // Organic tree bark texture
  const bark = reg(
    makeTex(128, 128, (ctx, w, h) => {
      const rand = seededRand(71);
      ctx.fillStyle = '#5c4028';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 200; i++) {
        const x = rand() * w;
        const y = rand() * h;
        ctx.fillStyle = rand() > 0.5 ? '#432d1b' : '#735337';
        ctx.fillRect(x, y, 4, 18 + rand() * 18);
      }
    })
  );

  // Alpha-cutout organic foliage cluster texture (zero flat green spheres!)
  const foliage = reg(
    makeTex(
      128,
      128,
      (ctx, w, h) => {
        const rand = seededRand(131);
        ctx.clearRect(0, 0, w, h);
        for (let i = 0; i < 85; i++) {
          const angle = rand() * Math.PI * 2;
          const dist = rand() * 44;
          const lx = w / 2 + Math.cos(angle) * dist;
          const ly = h / 2 + Math.sin(angle) * dist;
          const r = 10 + rand() * 12;
          const shade = Math.floor(rand() * 3);
          ctx.fillStyle = shade === 0 ? '#166534' : shade === 1 ? '#15803d' : '#22c55e';
          ctx.beginPath();
          ctx.ellipse(lx, ly, r, r * 0.65, rand() * Math.PI, 0, Math.PI * 2);
          ctx.fill();
        }
      },
      1,
      1,
      true
    )
  );

  // Character PBR fabric / leather / skin textures
  const makeFabric = (base: string, accent: string, seed: number) =>
    reg(
      makeTex(128, 128, (ctx, w, h) => {
        const rand = seededRand(seed);
        ctx.fillStyle = base;
        ctx.fillRect(0, 0, w, h);
        for (let y = 0; y < h; y += 4) {
          for (let x = 0; x < w; x += 4) {
            ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.08)';
            ctx.fillRect(x, y, 2, 2);
          }
        }
        ctx.fillStyle = accent;
        ctx.fillRect(0, h - 18, w, 6);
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

  // Detailed 3D Cockpit Dashboard Texture (Speedometer, RPM Tachometer, Alert Lights, Radio/Multimedia)
  const dashboard = reg(
    makeTex(
      512,
      192,
      (ctx, w, h) => {
        ctx.fillStyle = '#101622';
        ctx.fillRect(0, 0, w, h);
        // Leather stitching top trim
        ctx.strokeStyle = '#334155';
        ctx.setLineDash([6, 4]);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, 14);
        ctx.lineTo(w, 14);
        ctx.stroke();
        ctx.setLineDash([]);

        // Left: RPM Tachometer dial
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

        // Warning LEDs
        const leds = ['#ef4444', '#facc15', '#22c55e', '#38bdf8'];
        leds.forEach((col, i) => {
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(128 + i * 16, 46, 4.5, 0, Math.PI * 2);
          ctx.fill();
        });

        // Center Radio / Multimedia Screen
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

  return {
    asphaltRoad,
    intersection,
    sidewalk,
    officeFacade,
    shopFacade,
    industrialFacade,
    neonTowerFacade,
    containerRed: containerTex('#b91c1c', 'PORTO'),
    containerBlue: containerTex('#1d4ed8', 'CARGA'),
    policeLivery,
    fireLivery,
    busLivery,
    truckLivery,
    neonSignPorto: makeSign('#071724', '#38bdf8', 'PORTO 24H'),
    neonSign24h: makeSign('#240914', '#f472b6', 'DOCA SUL'),
    concrete,
    bark,
    foliage,
    fabricFire,
    fabricPolice,
    fabricUrban,
    skinTone,
    dashboard,
    licensePlate,
    dispose: () => all.forEach((t) => t.dispose()),
  };
}
