import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { getPalette } from "./palettes";
import type { ThemeId } from "./types";

/* ------------------------------------------------------------------ */
/* Deterministic procedural textures (no external image downloads)     */
/* ------------------------------------------------------------------ */

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
  return [canvas, ctx];
}

function makeTexture(width: number, height: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(width, height);
  draw(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  return tex;
}

function makeBumpTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(width, height);
  draw(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 2;
  return tex;
}

export function seeded(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const textureCache = new Map<string, THREE.CanvasTexture>();

function cachedTexture(key: string, build: () => THREE.CanvasTexture): THREE.CanvasTexture {
  const existing = textureCache.get(key);
  if (existing) return existing;
  const tex = build();
  textureCache.set(key, tex);
  return tex;
}

export function marbleTexture(repeatX = 6, repeatY = 5): THREE.CanvasTexture {
  return cachedTexture(`marble-${repeatX}-${repeatY}`, () =>
    makeTexture(
      512,
      512,
      (ctx, w, h) => {
        const grad = ctx.createLinearGradient(0, 0, w, h);
        grad.addColorStop(0, "#f4ecdf");
        grad.addColorStop(0.5, "#eadfce");
        grad.addColorStop(1, "#f1e7d8");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
        const rnd = seeded(7);
        for (let i = 0; i < 26; i++) {
          ctx.beginPath();
          let x = rnd() * w;
          let y = rnd() * h;
          ctx.moveTo(x, y);
          for (let k = 0; k < 4; k++) {
            const cx = x + (rnd() - 0.3) * 140;
            const cy = y + (rnd() - 0.5) * 90;
            x += (rnd() - 0.2) * 150;
            y += (rnd() - 0.5) * 100;
            ctx.quadraticCurveTo(cx, cy, x, y);
          }
          ctx.strokeStyle = i % 4 === 0 ? "rgba(190,158,102,0.22)" : "rgba(140,128,112,0.14)";
          ctx.lineWidth = 1 + rnd() * 2.2;
          ctx.stroke();
        }
        for (let i = 0; i < 2500; i++) {
          ctx.fillStyle = `rgba(255,255,255,${0.04 + rnd() * 0.06})`;
          ctx.fillRect(rnd() * w, rnd() * h, 2, 2);
        }
        // large tile seams
        ctx.strokeStyle = "rgba(160,138,105,0.22)";
        ctx.lineWidth = 2;
        for (let i = 0; i <= 2; i++) {
          ctx.beginPath();
          ctx.moveTo((i * w) / 2, 0);
          ctx.lineTo((i * w) / 2, h);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(0, (i * h) / 2);
          ctx.lineTo(w, (i * h) / 2);
          ctx.stroke();
        }
      },
      repeatX,
      repeatY
    )
  );
}

export function woodTexture(repeatX = 3, repeatY = 2): THREE.CanvasTexture {
  return cachedTexture(`wood-${repeatX}-${repeatY}`, () =>
    makeTexture(
      512,
      256,
      (ctx, w, h) => {
        ctx.fillStyle = "#6c452b";
        ctx.fillRect(0, 0, w, h);
        const rnd = seeded(21);
        for (let i = 0; i < 90; i++) {
          const y = rnd() * h;
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.bezierCurveTo(w * 0.3, y + (rnd() - 0.5) * 12, w * 0.7, y + (rnd() - 0.5) * 12, w, y + (rnd() - 0.5) * 6);
          ctx.strokeStyle = i % 3 === 0 ? "rgba(255,210,150,0.09)" : "rgba(30,16,8,0.18)";
          ctx.lineWidth = 0.6 + rnd() * 2.2;
          ctx.stroke();
        }
        for (let i = 0; i < 7; i++) {
          ctx.strokeStyle = "rgba(25,12,6,0.28)";
          ctx.lineWidth = 2;
          const x = (i * w) / 7;
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, h);
          ctx.stroke();
        }
      },
      repeatX,
      repeatY
    )
  );
}

export function grassTexture(): THREE.CanvasTexture {
  return cachedTexture("grass", () =>
    makeTexture(
      512,
      512,
      (ctx, w, h) => {
        const grad = ctx.createLinearGradient(0, 0, w, h);
        grad.addColorStop(0, "#5f8d51");
        grad.addColorStop(0.5, "#4f7d45");
        grad.addColorStop(1, "#5d894e");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
        const rnd = seeded(33);
        for (let i = 0; i < 7000; i++) {
          const x = rnd() * w;
          const y = rnd() * h;
          ctx.strokeStyle = rnd() > 0.5 ? "rgba(150,190,110,0.22)" : "rgba(30,70,35,0.22)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + (rnd() - 0.5) * 3, y - 2 - rnd() * 4);
          ctx.stroke();
        }
      },
      10,
      8
    )
  );
}

export function stoneTileTexture(): THREE.CanvasTexture {
  return cachedTexture("stone-tile", () =>
    makeTexture(
      512,
      512,
      (ctx, w, h) => {
        ctx.fillStyle = "#cdbfa8";
        ctx.fillRect(0, 0, w, h);
        const rnd = seeded(52);
        for (let y = 0; y < 4; y++) {
          for (let x = 0; x < 4; x++) {
            const px = x * (w / 4);
            const py = y * (h / 4);
            ctx.fillStyle = rnd() > 0.5 ? "rgba(255,248,235,0.18)" : "rgba(120,100,80,0.12)";
            ctx.fillRect(px, py, w / 4, h / 4);
            ctx.strokeStyle = "rgba(100,84,64,0.25)";
            ctx.lineWidth = 3;
            ctx.strokeRect(px + 1.5, py + 1.5, w / 4 - 3, h / 4 - 3);
          }
        }
      },
      8,
      6
    )
  );
}

export function carpetTexture(): THREE.CanvasTexture {
  return cachedTexture("carpet", () =>
    makeTexture(
      256,
      512,
      (ctx, w, h) => {
        ctx.fillStyle = "#7b2234";
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = "#d9b25f";
        ctx.lineWidth = 10;
        ctx.strokeRect(12, 8, w - 24, h - 16);
        ctx.lineWidth = 3;
        ctx.strokeRect(26, 22, w - 52, h - 44);
        for (let y = 70; y < h - 50; y += 84) {
          ctx.save();
          ctx.translate(w / 2, y);
          ctx.fillStyle = "rgba(230,190,110,0.55)";
          for (let p = 0; p < 8; p++) {
            ctx.rotate(Math.PI / 4);
            ctx.beginPath();
            ctx.ellipse(0, 22, 7, 18, 0, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      },
      1,
      4
    )
  );
}

export function danceFloorTexture(): THREE.CanvasTexture {
  return cachedTexture("dance-floor", () =>
    makeTexture(
      512,
      512,
      (ctx, w, h) => {
        const cells = 4;
        const size = w / cells;
        for (let y = 0; y < cells; y++) {
          for (let x = 0; x < cells; x++) {
            const even = (x + y) % 2 === 0;
            const g = ctx.createLinearGradient(x * size, y * size, (x + 1) * size, (y + 1) * size);
            g.addColorStop(0, even ? "#fff9ee" : "#ead8b8");
            g.addColorStop(1, even ? "#f3e7d2" : "#d8c19b");
            ctx.fillStyle = g;
            ctx.fillRect(x * size, y * size, size, size);
            ctx.strokeStyle = "rgba(190,150,72,0.85)";
            ctx.lineWidth = 4;
            ctx.strokeRect(x * size + 2, y * size + 2, size - 4, size - 4);
          }
        }
      },
      1,
      1
    )
  );
}

export function ledScreenTexture(): THREE.CanvasTexture {
  return cachedTexture("led-screen", () =>
    makeTexture(
      1024,
      640,
      (ctx, w, h) => {
        const bg = ctx.createLinearGradient(0, 0, w, h);
        bg.addColorStop(0, "#2a0f2f");
        bg.addColorStop(0.5, "#7a2a46");
        bg.addColorStop(1, "#d2803e");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);
        const cx = w / 2;
        const cy = h / 2;
        // radial glow
        const glow = ctx.createRadialGradient(cx, cy, 20, cx, cy, 420);
        glow.addColorStop(0, "rgba(255,214,130,0.55)");
        glow.addColorStop(1, "rgba(255,214,130,0)");
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, w, h);
        // mandala petals
        ctx.save();
        ctx.translate(cx, cy);
        for (let ring = 0; ring < 3; ring++) {
          const count = 24 - ring * 4;
          const radius = 80 + ring * 75;
          for (let i = 0; i < count; i++) {
            ctx.save();
            ctx.rotate((i / count) * Math.PI * 2);
            ctx.strokeStyle = ring === 0 ? "rgba(255,222,150,0.95)" : "rgba(255,170,190,0.7)";
            ctx.lineWidth = ring === 0 ? 4 : 2.5;
            ctx.beginPath();
            ctx.ellipse(0, radius, 14 + ring * 5, 40 + ring * 12, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }
        }
        for (let r = 40; r < 360; r += 36) {
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.strokeStyle = "rgba(255,232,180,0.28)";
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
        ctx.restore();
        ctx.fillStyle = "rgba(255,244,220,0.92)";
        ctx.font = "600 34px Georgia, serif";
        ctx.textAlign = "center";
        ctx.fillText("FOREVER BEGINS TODAY", cx, h - 72);
        ctx.font = "500 20px Arial, sans-serif";
        ctx.fillStyle = "rgba(255,224,170,0.8)";
        ctx.fillText("WEDDING CELEBRATION", cx, h - 38);
      },
      1,
      1
    )
  );
}

export function welcomeSignTexture(): THREE.CanvasTexture {
  return cachedTexture("welcome-sign", () =>
    makeTexture(512, 768, (ctx, w, h) => {
      ctx.fillStyle = "#fbf3e5";
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#c79b47";
      ctx.lineWidth = 10;
      ctx.strokeRect(26, 26, w - 52, h - 52);
      ctx.lineWidth = 2;
      ctx.strokeRect(42, 42, w - 84, h - 84);
      ctx.fillStyle = "#8a5a1f";
      ctx.textAlign = "center";
      ctx.font = "600 74px Georgia, serif";
      ctx.fillText("WELCOME", w / 2, 250);
      ctx.font = "italic 34px Georgia, serif";
      ctx.fillStyle = "#5d4636";
      ctx.fillText("to our wedding", w / 2, 320);
      ctx.fillStyle = "#c79b47";
      ctx.font = "28px Georgia, serif";
      ctx.fillText("✦  ❀  ✦", w / 2, 390);
      ctx.font = "26px Georgia, serif";
      ctx.fillStyle = "#6b5140";
      ctx.fillText("Love • Laughter • Forever", w / 2, 470);
      ctx.strokeStyle = "#c79b47";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(w / 2 - 90, 520);
      ctx.lineTo(w / 2 + 90, 520);
      ctx.stroke();
      ctx.font = "22px Arial, sans-serif";
      ctx.fillText("PLEASE FIND YOUR SEAT", w / 2, 585);
    })
  );
}

export function eventScreenTexture(kind: "corporate" | "birthday"): THREE.CanvasTexture {
  return cachedTexture(`event-screen-${kind}`, () =>
    makeTexture(1024, 640, (ctx, w, h) => {
      if (kind === "corporate") {
        const g = ctx.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, "#0b1730");
        g.addColorStop(0.55, "#132c55");
        g.addColorStop(1, "#0d3f58");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = "rgba(230,188,100,0.35)";
        ctx.lineWidth = 2;
        for (let i = 0; i < 14; i++) {
          ctx.beginPath();
          ctx.moveTo(0, 80 + i * 42);
          ctx.lineTo(w, 40 + i * 42);
          ctx.stroke();
        }
        ctx.fillStyle = "#e9c675";
        ctx.fillRect(w * 0.08, h * 0.28, 8, h * 0.38);
        ctx.fillStyle = "rgba(240,234,220,0.96)";
        ctx.font = "700 78px Georgia, serif";
        ctx.textAlign = "left";
        ctx.fillText("WELCOME", w * 0.13, h * 0.48);
        ctx.fillStyle = "rgba(233,198,117,0.92)";
        ctx.font = "600 28px Arial, sans-serif";
        ctx.fillText("ANNUAL SUMMIT & CONFERENCE", w * 0.135, h * 0.59);
        ctx.fillStyle = "rgba(220,228,240,0.65)";
        ctx.font = "400 20px Arial, sans-serif";
        ctx.fillText("Connect · Learn · Celebrate", w * 0.135, h * 0.69);
      } else {
        const g = ctx.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, "#3a154a");
        g.addColorStop(0.5, "#7a2a58");
        g.addColorStop(1, "#d2683e");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        const rnd = seeded(171);
        const colors = ["#ffd166", "#ff8fab", "#7bdff2", "#c9b6ff", "#fff0d4", "#ffb26b"];
        for (let i = 0; i < 26; i++) {
          ctx.fillStyle = colors[i % colors.length];
          ctx.globalAlpha = 0.55;
          ctx.beginPath();
          ctx.arc(rnd() * w, rnd() * h, 24 + rnd() * 50, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
        ctx.textAlign = "center";
        ctx.fillStyle = "#fff4dc";
        ctx.font = "700 92px Georgia, serif";
        ctx.fillText("HAPPY", w / 2, h * 0.4);
        ctx.fillText("BIRTHDAY!", w / 2, h * 0.56);
        ctx.fillStyle = "rgba(255,220,150,0.95)";
        ctx.font = "600 28px Arial, sans-serif";
        ctx.fillText("LET'S CELEBRATE TOGETHER", w / 2, h * 0.7);
      }
    })
  );
}

export function campusBannerTexture(): THREE.CanvasTexture {
  return cachedTexture("campus-banner", () =>
    makeTexture(1024, 192, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, "#5f1f30");
      g.addColorStop(0.5, "#8a2f45");
      g.addColorStop(1, "#551b2a");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#e8c675";
      ctx.lineWidth = 8;
      ctx.strokeRect(12, 12, w - 24, h - 24);
      ctx.strokeStyle = "rgba(232,198,117,0.5)";
      ctx.lineWidth = 2;
      ctx.strokeRect(24, 24, w - 48, h - 48);
      ctx.fillStyle = "#f9edcf";
      ctx.textAlign = "center";
      ctx.font = "700 82px Georgia, serif";
      ctx.fillText("CAMPUS EVENT", w / 2, 108);
      ctx.fillStyle = "#e8c675";
      ctx.font = "600 26px Arial, sans-serif";
      ctx.fillText("WELCOME  \u00b7  STUDENTS  \u00b7  FACULTY  \u00b7  GUESTS", w / 2, 154);
    })
  );
}

export function exitSignTexture(): THREE.CanvasTexture {
  return cachedTexture("exit-sign", () =>
    makeTexture(256, 96, (ctx, w, h) => {
      ctx.fillStyle = "#0d7a45";
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#eafff2";
      ctx.lineWidth = 4;
      ctx.strokeRect(5, 5, w - 10, h - 10);
      ctx.fillStyle = "#f4fff8";
      ctx.font = "700 46px Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("EXIT  →", w / 2, 64);
    })
  );
}

export function rangoliTexture(): THREE.CanvasTexture {
  return cachedTexture("rangoli", () =>
    makeTexture(512, 512, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const cx = w / 2;
      const cy = h / 2;
      const colors = ["#d98b2b", "#b23a48", "#e8c05a", "#f3e4c8", "#6d9b5f", "#b23a48", "#d98b2b"];
      for (let ring = 7; ring >= 1; ring--) {
        const petals = ring * 4;
        const radius = ring * 31;
        for (let i = 0; i < petals; i++) {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate((i / petals) * Math.PI * 2);
          ctx.fillStyle = colors[(ring + i) % colors.length];
          ctx.globalAlpha = 0.88;
          ctx.beginPath();
          ctx.ellipse(0, radius, 14, 24, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = "#f2c65a";
      ctx.beginPath();
      ctx.arc(cx, cy, 34, 0, Math.PI * 2);
      ctx.fill();
    })
  );
}

export function skyTexture(theme: ThemeId): THREE.CanvasTexture {
  return cachedTexture(`sky-${theme}`, () =>
    makeTexture(1024, 512, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      if (theme === "day") {
        g.addColorStop(0, "#6fb2df");
        g.addColorStop(0.55, "#b9dcec");
        g.addColorStop(0.8, "#f1e3ca");
        g.addColorStop(1, "#e6cba4");
      } else if (theme === "reception") {
        g.addColorStop(0, "#202848");
        g.addColorStop(0.45, "#5a4560");
        g.addColorStop(0.75, "#d98c74");
        g.addColorStop(1, "#f0b483");
      } else {
        g.addColorStop(0, "#060a1c");
        g.addColorStop(0.55, "#14214a");
        g.addColorStop(0.85, "#3a3666");
        g.addColorStop(1, "#5a456b");
      }
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      if (theme !== "day") {
        const rnd = seeded(theme === "night" ? 99 : 77);
        const count = theme === "night" ? 420 : 150;
        for (let i = 0; i < count; i++) {
          const x = rnd() * w;
          const y = rnd() * h * 0.62;
          const r = rnd() * 1.6 + 0.4;
          ctx.fillStyle = `rgba(255,246,224,${0.35 + rnd() * 0.6})`;
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
        }
        if (theme === "reception") {
          const sun = ctx.createRadialGradient(w * 0.7, h * 0.82, 6, w * 0.7, h * 0.82, 210);
          sun.addColorStop(0, "rgba(255,226,170,0.85)");
          sun.addColorStop(1, "rgba(255,226,170,0)");
          ctx.fillStyle = sun;
          ctx.fillRect(0, 0, w, h);
        } else {
          ctx.fillStyle = "rgba(255,248,236,0.9)";
          ctx.beginPath();
          ctx.arc(w * 0.78, h * 0.22, 30, 0, Math.PI * 2);
          ctx.fill();
          const glow = ctx.createRadialGradient(w * 0.78, h * 0.22, 20, w * 0.78, h * 0.22, 130);
          glow.addColorStop(0, "rgba(220,228,255,0.45)");
          glow.addColorStop(1, "rgba(220,228,255,0)");
          ctx.fillStyle = glow;
          ctx.fillRect(0, 0, w, h);
        }
      } else {
        const sun = ctx.createRadialGradient(w * 0.76, h * 0.26, 8, w * 0.76, h * 0.26, 190);
        sun.addColorStop(0, "rgba(255,250,220,0.95)");
        sun.addColorStop(0.25, "rgba(255,240,190,0.55)");
        sun.addColorStop(1, "rgba(255,240,190,0)");
        ctx.fillStyle = sun;
        ctx.fillRect(0, 0, w, h);
      }
    })
  );
}

/* ------------------------------------------------------------------ */
/* Shared materials                                                    */
/* ------------------------------------------------------------------ */

export interface SceneMaterials {
  gold: THREE.MeshStandardMaterial;
  goldBright: THREE.MeshStandardMaterial;
  goldSoft: THREE.MeshStandardMaterial;
  ivory: THREE.MeshStandardMaterial;
  ivoryFabric: THREE.MeshStandardMaterial;
  blushFabric: THREE.MeshStandardMaterial;
  roseFabric: THREE.MeshStandardMaterial;
  maroonFabric: THREE.MeshStandardMaterial;
  haldiYellow: THREE.MeshStandardMaterial;
  haldiOrange: THREE.MeshStandardMaterial;
  foliage: THREE.MeshStandardMaterial;
  foliageLight: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  darkWood: THREE.MeshStandardMaterial;
  marble: THREE.MeshPhysicalMaterial;
  stone: THREE.MeshStandardMaterial;
  black: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  silver: THREE.MeshStandardMaterial;
  glass: THREE.MeshPhysicalMaterial;
  glassDark: THREE.MeshStandardMaterial;
  candle: THREE.MeshStandardMaterial;
  screenGlow: THREE.MeshStandardMaterial;
  matteWhite: THREE.MeshStandardMaterial;
  ceramic: THREE.MeshStandardMaterial;
  plaster: THREE.MeshStandardMaterial;
  plasterDark: THREE.MeshStandardMaterial;
  flowerIvory: THREE.MeshStandardMaterial;
  flowerBlush: THREE.MeshStandardMaterial;
  flowerRose: THREE.MeshStandardMaterial;
  flowerMaroon: THREE.MeshStandardMaterial;
  marigold: THREE.MeshStandardMaterial;
  marigoldYellow: THREE.MeshStandardMaterial;
  leafDeep: THREE.MeshStandardMaterial;
  redCarpet: THREE.MeshStandardMaterial;
  grass: THREE.MeshStandardMaterial;
  hedge: THREE.MeshStandardMaterial;
  trunk: THREE.MeshStandardMaterial;
  ledScreen: THREE.MeshStandardMaterial;
  danceFloor: THREE.MeshPhysicalMaterial;
  lineGlowWarm: THREE.MeshBasicMaterial;
  lineGlowPink: THREE.MeshBasicMaterial;
}

let cachedMaterials: SceneMaterials | null = null;

export function getMaterials(): SceneMaterials {
  if (cachedMaterials) return cachedMaterials;
  const std = (opts: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(opts);
  const gold = std({ color: 0xc9993f, metalness: 0.9, roughness: 0.24, envMapIntensity: 1.5 });
  const fabricBump = fabricBumpTexture();
  const blushFabric = std({ color: 0xe6b4bd, roughness: 0.92, map: fabricTexture(0xe8b6bf), bumpMap: fabricBump, bumpScale: 0.022 });
  const ivoryFabric = std({ color: 0xf4ead8, roughness: 0.94, map: fabricTexture(0xf5ecdd), bumpMap: fabricBump, bumpScale: 0.022 });
  cachedMaterials = {
    gold,
    goldBright: std({ color: 0xf1d184, metalness: 0.84, roughness: 0.18, envMapIntensity: 1.6 }),
    goldSoft: std({ color: 0xd7b56c, metalness: 0.64, roughness: 0.34, envMapIntensity: 1.2 }),
    ivory: std({ color: 0xf3e8d4, roughness: 0.82 }),
    ivoryFabric,
    blushFabric,
    roseFabric: std({ color: 0xc86a7c, roughness: 0.9, map: fabricTexture(0xcb7284), bumpMap: fabricBump, bumpScale: 0.022 }),
    maroonFabric: std({ color: 0x6e2437, roughness: 0.9, map: fabricTexture(0x752b3e), bumpMap: fabricBump, bumpScale: 0.022 }),
    haldiYellow: std({ color: 0xf4c63d, roughness: 0.92, map: fabricTexture(0xf4c63d), bumpMap: fabricBump, bumpScale: 0.02 }),
    haldiOrange: std({ color: 0xee8a28, roughness: 0.92, map: fabricTexture(0xee8a28), bumpMap: fabricBump, bumpScale: 0.02 }),
    foliage: std({ color: 0x3f6b45, roughness: 0.92 }),
    foliageLight: std({ color: 0x6d9b5f, roughness: 0.9 }),
    wood: std({ map: woodTexture(3, 2), bumpMap: woodTexture(3, 2), bumpScale: 0.018, color: 0xffffff, roughness: 0.52, metalness: 0.05 }),
    darkWood: std({ color: 0x3c2519, roughness: 0.55 }),
    marble: new THREE.MeshPhysicalMaterial({
      map: marbleTexture(6, 5),
      bumpMap: marbleTexture(6, 5),
      bumpScale: 0.012,
      color: 0xffffff,
      roughness: 0.24,
      metalness: 0.02,
      clearcoat: 0.6,
      clearcoatRoughness: 0.16,
      envMapIntensity: 1.15,
    }),
    stone: std({ map: stoneTileTexture(), bumpMap: stoneTileTexture(), bumpScale: 0.05, color: 0xffffff, roughness: 0.82 }),
    black: std({ color: 0x17151a, roughness: 0.55, metalness: 0.25 }),
    metal: std({ color: 0x9a9da4, metalness: 0.86, roughness: 0.28, envMapIntensity: 1.25 }),
    silver: std({ color: 0xd8d9dc, metalness: 0.9, roughness: 0.18, envMapIntensity: 1.4 }),
    glass: new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.24,
      roughness: 0.04,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.35,
      depthWrite: false,
    }),
    glassDark: std({ color: 0x223322, roughness: 0.15, metalness: 0.3 }),
    candle: std({ color: 0xfff1d0, emissive: 0xffb45e, emissiveIntensity: 2.1, roughness: 0.6 }),
    screenGlow: std({ color: 0x201a12, emissive: 0xffc16b, emissiveIntensity: 1.5, roughness: 0.4 }),
    matteWhite: std({ color: 0xf7f2e8, roughness: 0.7 }),
    ceramic: std({ color: 0xfbf6ee, roughness: 0.26, metalness: 0.04, envMapIntensity: 1.2 }),
    plaster: std({ color: 0xeadfcd, roughness: 0.9, bumpMap: plasterBumpTexture(), bumpScale: 0.018 }),
    plasterDark: std({ color: 0xd8c6ab, roughness: 0.9, bumpMap: plasterBumpTexture(), bumpScale: 0.018 }),
    flowerIvory: std({ color: 0xfff4e2, roughness: 0.72 }),
    flowerBlush: std({ color: 0xf3b6c1, roughness: 0.72 }),
    flowerRose: std({ color: 0xdd7c8e, roughness: 0.72 }),
    flowerMaroon: std({ color: 0x7d2237, roughness: 0.75 }),
    marigold: std({ color: 0xf0911d, roughness: 0.7, emissive: 0x5a2c00, emissiveIntensity: 0.3 }),
    marigoldYellow: std({ color: 0xf6c445, roughness: 0.7, emissive: 0x5a4200, emissiveIntensity: 0.25 }),
    leafDeep: std({ color: 0x35573a, roughness: 0.9 }),
    redCarpet: std({ map: carpetTexture(), bumpMap: carpetTexture(), bumpScale: 0.05, color: 0xffffff, roughness: 0.96 }),
    grass: std({ map: grassTexture(), bumpMap: grassTexture(), bumpScale: 0.09, color: 0xffffff, roughness: 0.96 }),
    hedge: std({ color: 0x3e6b43, roughness: 0.95 }),
    trunk: std({ color: 0x5a4030, roughness: 0.9 }),
    ledScreen: std({
      map: ledScreenTexture(),
      color: 0x222222,
      emissive: 0xffffff,
      emissiveMap: ledScreenTexture(),
      emissiveIntensity: 1.15,
      roughness: 0.35,
    }),
    danceFloor: new THREE.MeshPhysicalMaterial({
      map: danceFloorTexture(),
      bumpMap: danceFloorTexture(),
      bumpScale: 0.018,
      roughness: 0.12,
      metalness: 0.08,
      clearcoat: 1,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.25,
    }),
    lineGlowWarm: new THREE.MeshBasicMaterial({ color: 0xffc978, transparent: true, opacity: 0.9 }),
    lineGlowPink: new THREE.MeshBasicMaterial({ color: 0xff8fb1, transparent: true, opacity: 0.85 }),
  };
  return cachedMaterials;
}

/** Applies a curated preview palette to the shared scene materials. */
export function applyScenePalette(paletteId?: string | null): void {
  const m = getMaterials();
  const colors = getPalette(paletteId).colors;
  for (const key of Object.keys(colors) as Array<keyof typeof colors>) {
    const material = (m as any)[key] as THREE.MeshStandardMaterial | undefined;
    if (!material || !material.color) continue;
    material.color.setHex(colors[key]);
    material.needsUpdate = true;
  }
}

function fabricTexture(baseHex: number): THREE.CanvasTexture {
  return cachedTexture(`fabric-${baseHex}`, () =>
    makeTexture(
      128,
      128,
      (ctx, w, h) => {
        ctx.fillStyle = `#${baseHex.toString(16).padStart(6, "0")}`;
        ctx.fillRect(0, 0, w, h);
        const rnd = seeded(baseHex);
        for (let i = 0; i < w; i += 2) {
          ctx.fillStyle = `rgba(255,255,255,${0.025 + rnd() * 0.04})`;
          ctx.fillRect(i, 0, 1, h);
        }
        for (let i = 0; i < h; i += 3) {
          ctx.fillStyle = `rgba(0,0,0,${0.025 + rnd() * 0.035})`;
          ctx.fillRect(0, i, w, 1);
        }
      },
      5,
      5
    )
  );
}

function fabricBumpTexture(): THREE.CanvasTexture {
  return cachedTexture("fabric-bump", () =>
    makeBumpTexture(
      128,
      128,
      (ctx, w, h) => {
        ctx.fillStyle = "#808080";
        ctx.fillRect(0, 0, w, h);
        for (let x = 0; x < w; x += 4) {
          ctx.fillStyle = x % 8 === 0 ? "rgba(255,255,255,0.38)" : "rgba(0,0,0,0.28)";
          ctx.fillRect(x, 0, 2, h);
        }
        for (let y = 0; y < h; y += 4) {
          ctx.fillStyle = y % 8 === 0 ? "rgba(255,255,255,0.24)" : "rgba(0,0,0,0.2)";
          ctx.fillRect(0, y, w, 2);
        }
      },
      10,
      10
    )
  );
}

function plasterBumpTexture(): THREE.CanvasTexture {
  return cachedTexture("plaster-bump", () =>
    makeBumpTexture(
      128,
      128,
      (ctx, w, h) => {
        ctx.fillStyle = "#808080";
        ctx.fillRect(0, 0, w, h);
        const rnd = seeded(404);
        for (let i = 0; i < 900; i++) {
          const v = Math.floor(112 + rnd() * 36);
          ctx.fillStyle = `rgba(${v},${v},${v},0.35)`;
          ctx.beginPath();
          ctx.arc(rnd() * w, rnd() * h, 1 + rnd() * 3, 0, Math.PI * 2);
          ctx.fill();
        }
      },
      2,
      2
    )
  );
}

/* ------------------------------------------------------------------ */
/* Shared geometry cache + creation helpers                            */
/* ------------------------------------------------------------------ */

const geoCache = new Map<string, THREE.BufferGeometry>();

export function boxGeo(w: number, h: number, d: number): THREE.BoxGeometry {
  const key = `b:${w.toFixed(3)}:${h.toFixed(3)}:${d.toFixed(3)}`;
  let geo = geoCache.get(key) as THREE.BoxGeometry | undefined;
  if (!geo) {
    geo = new THREE.BoxGeometry(w, h, d);
    geoCache.set(key, geo);
  }
  return geo;
}

export function cylGeo(rt: number, rb: number, h: number, seg = 24, open = false): THREE.CylinderGeometry {
  const key = `c:${rt.toFixed(3)}:${rb.toFixed(3)}:${h.toFixed(3)}:${seg}:${open}`;
  let geo = geoCache.get(key) as THREE.CylinderGeometry | undefined;
  if (!geo) {
    geo = new THREE.CylinderGeometry(rt, rb, h, seg, 1, open);
    geoCache.set(key, geo);
  }
  return geo;
}

export function sphereGeo(r: number, ws = 16, hs = 12): THREE.SphereGeometry {
  const key = `s:${r.toFixed(3)}:${ws}:${hs}`;
  let geo = geoCache.get(key) as THREE.SphereGeometry | undefined;
  if (!geo) {
    geo = new THREE.SphereGeometry(r, ws, hs);
    geoCache.set(key, geo);
  }
  return geo;
}

export function torusGeo(r: number, tube: number, radial = 8, tubular = 32, arc = Math.PI * 2): THREE.TorusGeometry {
  const key = `t:${r.toFixed(3)}:${tube.toFixed(3)}:${radial}:${tubular}:${arc.toFixed(3)}`;
  let geo = geoCache.get(key) as THREE.TorusGeometry | undefined;
  if (!geo) {
    geo = new THREE.TorusGeometry(r, tube, radial, tubular, arc);
    geoCache.set(key, geo);
  }
  return geo;
}

export function planeGeo(w: number, h: number): THREE.PlaneGeometry {
  const key = `p:${w.toFixed(3)}:${h.toFixed(3)}`;
  let geo = geoCache.get(key) as THREE.PlaneGeometry | undefined;
  if (!geo) {
    geo = new THREE.PlaneGeometry(w, h);
    geoCache.set(key, geo);
  }
  return geo;
}

interface MeshOpts {
  rx?: number;
  ry?: number;
  rz?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
  renderOrder?: number;
}

export function addBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  opts: MeshOpts = {}
): THREE.Mesh {
  const mesh = new THREE.Mesh(boxGeo(w, h, d), mat);
  mesh.position.set(x, y, z);
  if (opts.rx) mesh.rotation.x = opts.rx;
  if (opts.ry) mesh.rotation.y = opts.ry;
  if (opts.rz) mesh.rotation.z = opts.rz;
  mesh.castShadow = opts.castShadow ?? true;
  mesh.receiveShadow = opts.receiveShadow ?? false;
  if (opts.renderOrder !== undefined) mesh.renderOrder = opts.renderOrder;
  parent.add(mesh);
  return mesh;
}

export function addCyl(
  parent: THREE.Object3D,
  rt: number,
  rb: number,
  h: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  opts: MeshOpts & { seg?: number; open?: boolean } = {}
): THREE.Mesh {
  const mesh = new THREE.Mesh(cylGeo(rt, rb, h, opts.seg ?? 24, opts.open ?? false), mat);
  mesh.position.set(x, y, z);
  if (opts.rx) mesh.rotation.x = opts.rx;
  if (opts.ry) mesh.rotation.y = opts.ry;
  if (opts.rz) mesh.rotation.z = opts.rz;
  mesh.castShadow = opts.castShadow ?? true;
  mesh.receiveShadow = opts.receiveShadow ?? false;
  parent.add(mesh);
  return mesh;
}

export function addSphere(
  parent: THREE.Object3D,
  r: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  opts: MeshOpts & { ws?: number; hs?: number } = {}
): THREE.Mesh {
  const mesh = new THREE.Mesh(sphereGeo(r, opts.ws ?? 16, opts.hs ?? 12), mat);
  mesh.position.set(x, y, z);
  if (opts.rx) mesh.rotation.x = opts.rx;
  if (opts.ry) mesh.rotation.y = opts.ry;
  if (opts.rz) mesh.rotation.z = opts.rz;
  mesh.castShadow = opts.castShadow ?? true;
  mesh.receiveShadow = opts.receiveShadow ?? false;
  parent.add(mesh);
  return mesh;
}

export function addMesh(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  opts: MeshOpts = {}
): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  if (opts.rx) mesh.rotation.x = opts.rx;
  if (opts.ry) mesh.rotation.y = opts.ry;
  if (opts.rz) mesh.rotation.z = opts.rz;
  mesh.castShadow = opts.castShadow ?? true;
  mesh.receiveShadow = opts.receiveShadow ?? false;
  if (opts.renderOrder !== undefined) mesh.renderOrder = opts.renderOrder;
  parent.add(mesh);
  return mesh;
}

/** Mark a geometry as owned by its mesh so it is disposed when the plan rebuilds. */
export function owned<T extends THREE.Mesh>(mesh: T): T {
  mesh.userData.ownedGeometry = true;
  return mesh;
}

/* ------------------------------------------------------------------ */
/* Floral / garland helpers                                            */
/* ------------------------------------------------------------------ */

export function mergeTransformed(
  parts: Array<{ geo: THREE.BufferGeometry; matrix: THREE.Matrix4 }>
): THREE.BufferGeometry | null {
  if (parts.length === 0) return null;
  const geos = parts.map((part) => {
    const g = part.geo.clone();
    g.applyMatrix4(part.matrix);
    // drop uv to avoid attribute mismatch when merging mixed primitives
    if (g.getAttribute("uv")) g.deleteAttribute("uv");
    if (g.getAttribute("normal")) {
      // keep normals
    }
    return g;
  });
  // Ensure attribute sets match (position + normal only).
  for (const g of geos) {
    for (const name of Object.keys(g.attributes)) {
      if (name !== "position" && name !== "normal") g.deleteAttribute(name);
    }
  }
  const merged = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  return merged;
}

export function xform(
  pos: [number, number, number],
  scale: [number, number, number] = [1, 1, 1],
  rot: [number, number, number] = [0, 0, 0]
): THREE.Matrix4 {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2]));
  m.compose(new THREE.Vector3(pos[0], pos[1], pos[2]), q, new THREE.Vector3(scale[0], scale[1], scale[2]));
  return m;
}

export function addGarland(
  parent: THREE.Object3D,
  points: THREE.Vector3[],
  materials: SceneMaterials,
  beadRadius = 0.055,
  beadSpacing = 0.13
): THREE.Group {
  const group = new THREE.Group();
  const unit = new THREE.SphereGeometry(beadRadius, 8, 6);
  const partsA: Array<{ geo: THREE.BufferGeometry; matrix: THREE.Matrix4 }> = [];
  const partsB: Array<{ geo: THREE.BufferGeometry; matrix: THREE.Matrix4 }> = [];
  let toggle = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const dist = a.distanceTo(b);
    const steps = Math.max(1, Math.round(dist / beadSpacing));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const p = a.clone().lerp(b, t);
      // gentle sag between control points already encoded by caller; add tiny jitter for organic look
      p.x += Math.sin((i * 7 + s) * 1.3) * 0.012;
      p.y += Math.cos((i * 3 + s) * 1.7) * 0.018;
      const scale = 0.82 + ((i + s) % 3) * 0.12;
      const matrix = xform([p.x, p.y, p.z], [scale, scale, scale]);
      if (toggle++ % 2 === 0) partsA.push({ geo: unit, matrix });
      else partsB.push({ geo: unit, matrix });
    }
  }
  const geoA = mergeTransformed(partsA);
  const geoB = mergeTransformed(partsB);
  if (geoA) {
    const mesh = new THREE.Mesh(geoA, materials.marigold);
    mesh.castShadow = false;
    group.add(mesh);
  }
  if (geoB) {
    const mesh = new THREE.Mesh(geoB, materials.marigoldYellow);
    mesh.castShadow = false;
    group.add(mesh);
  }
  unit.dispose();
  parent.add(group);
  return group;
}

/** Build a dense floral cluster (blooms + leaves) merged into a few draw calls. */
export function addFlowerCluster(
  parent: THREE.Object3D,
  center: [number, number, number],
  radius: number,
  materials: SceneMaterials,
  seed = 1,
  density = 1
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(center[0], center[1], center[2]);
  const rnd = seeded(seed * 97 + 13);
  const unitBloom = new THREE.SphereGeometry(1, 10, 8);
  const unitLeaf = new THREE.SphereGeometry(1, 8, 6);
  const bloomMats = [materials.flowerIvory, materials.flowerBlush, materials.flowerRose, materials.flowerMaroon];
  const bloomParts: Array<Array<{ geo: THREE.BufferGeometry; matrix: THREE.Matrix4 }>> = bloomMats.map(() => []);
  const leafParts: Array<{ geo: THREE.BufferGeometry; matrix: THREE.Matrix4 }> = [];
  const count = Math.max(8, Math.round(22 * density));
  for (let i = 0; i < count; i++) {
    const theta = rnd() * Math.PI * 2;
    const phi = Math.acos(2 * rnd() - 1);
    const r = radius * (0.35 + rnd() * 0.65);
    const x = r * Math.sin(phi) * Math.cos(theta);
    const y = r * Math.cos(phi) * 0.8;
    const z = r * Math.sin(phi) * Math.sin(theta);
    const size = radius * (0.16 + rnd() * 0.14);
    const matIndex = Math.floor(rnd() * bloomMats.length);
    bloomParts[matIndex].push({
      geo: unitBloom,
      matrix: xform([x, y, z], [size * (0.9 + rnd() * 0.4), size, size]),
    });
    if (rnd() > 0.45) {
      leafParts.push({
        geo: unitLeaf,
        matrix: xform(
          [x * 1.15 + (rnd() - 0.5) * radius * 0.25, y * 0.9 - size * 0.4, z * 1.15 + (rnd() - 0.5) * radius * 0.25],
          [size * 1.3, size * 0.35, size * 0.7],
          [(rnd() - 0.5), rnd() * Math.PI, (rnd() - 0.5)]
        ),
      });
    }
  }
  bloomParts.forEach((parts, idx) => {
    const geo = mergeTransformed(parts);
    if (geo) {
      const mesh = new THREE.Mesh(geo, bloomMats[idx]);
      mesh.castShadow = false;
      group.add(mesh);
    }
  });
  const leafGeo = mergeTransformed(leafParts);
  if (leafGeo) {
    const mesh = new THREE.Mesh(leafGeo, materials.leafDeep);
    mesh.castShadow = false;
    group.add(mesh);
  }
  unitBloom.dispose();
  unitLeaf.dispose();
  parent.add(group);
  return group;
}

export function disposeUnownedGroup(root: THREE.Object3D): void {
  root.traverse((obj: any) => {
    if (obj.isMesh || obj.isLine || obj.isPoints) {
      if (obj.userData?.ownedGeometry && obj.geometry) {
        obj.geometry.dispose();
      }
      if (obj.userData?.ownedMaterial && obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) mat?.dispose?.();
      }
      if (obj.isInstancedMesh && obj.dispose) obj.dispose();
    }
  });
}
