import * as THREE from 'three';
import {
  isCaodiniuBreedId,
  isCapybaraBreedId,
  isNonCatBreedId,
  resolveCatContour,
  type CatContourResolved,
  type CatEarShape,
  type CatSkinConfig,
} from './catSkins';
import { CapybaraTangerine3D } from './capybaraRig3d';
import {
  getCapybaraIdlePool,
  sampleCapybaraEarWiggle,
  sampleCapybaraZenChew,
  shapeCapybaraHeadPose,
} from './capybaraMotion';
import { CaodiniuRig3D } from './caodiniuRig3d';
import {
  getCaodiniuIdlePool,
  sampleCaodiniuGlare,
  sampleCaodiniuRuminate,
  sampleCaodiniuSigh,
  shapeCaodiniuHeadPose,
} from './caodiniuMotion';
import { formatBubbleForVk, type KeyboardLayoutId, type KeySpec } from './keyboardLayout';
import type { PadPoint } from './trackpad';
import type { CatHitZone, PeekEdge } from './engineTypes';
import type { MonologueHeadAnchor } from './monologueBubbleLayout';
import { DEFAULT_TAIL_KEY_IDS, type KeyboardOrientation, type TailKeyMode } from './tailKeyTypes';
import type { PetInteractionEvent, PetTapZone } from './petInteraction';
import { catAudio, sampleTailYowlMouth } from './audio';
import { CastHandover, disposeSharedActorLayer } from './siameseHandover';
import { castContact, isCastSkin } from './handoverLite/cast';
import siameseYowl from './handoverLite/yowl.json';
import { HandoverStage, type HandoverStageHost } from './handoverStage';
import { computeAnchoredScreenGaze, type ScreenGazeAnchorPoint } from './obsEyeAnchor';
import {
  DEFAULT_KNITTING_PERSISTED,
  KNITTING_MAX_SESSION_SECONDS,
  KNITTING_TARGET_SECONDS,
  buildKnittingSnapshot,
  computeKnittingPoseTargets,
  normalizeKnittingPersisted,
  type KnittingPersistedState,
  type KnittingSnapshot,
} from './knittingState';
import { KnittingProps3D, WearableSantaHat3D } from './knitting3d';
import { TREAT_FLAVORS, type TreatFlavor, type TreatPhase, type TreatStatusSnapshot } from './treatTypes';
import {
  FurShaderSystem,
  resolveFurPalette3D,
  type FurPalette3D,
  type RenderStyle3D,
} from './furShader3d';
import {
  KeyboardAndMouse3D,
  Spring1D,
  Spring3D,
  TaperTube3D,
  approach,
  clamp,
  mergeStaticGeometries,
  mix,
  smoothstep,
  type GamepadInputState,
} from './keyboard3d';
import type { CatNameTagConfig } from './catNameTag';
import { CatNameTag3D } from './catNameTag3d';
import type {
  MoyuDeskPropId,
  MoyuPiggyDisplayState,
  MoyuPropClientRects,
  MoyuTodoDisplayState,
  MoyuVisualOptions,
} from './moyuVisualTypes';
import {
  MOYU_SLEEP_MASK_STYLES,
  normalizeSleepMaskStyle,
  type MoyuSleepMaskStyle,
} from './moyuVisualTypes';
import {
  buildSleepMaskBodyGeometry,
  buildSleepMaskStyleRig,
  type SleepMask3DHost,
  type SleepMaskStyleRig,
} from './sleepMask3d';
import { MoyuSkitDirector } from './moyuSkits';
import type { ShippedLocale } from './i18n';
import {
  PetMonologueDirector,
  type PetMonologueMode,
  type PetMonologuePayload,
} from './petMonologue';
import type { MonologueScenario } from './petMonologueCorpus';
import {
  createStudioToyMaterial,
  STUDIO_KEY_DIR,
  STUDIO_TONEMAP_GLSL,
  type StudioToyMaterial,
  type StudioToyMaterialOptions,
} from './designerMaterials3d';
import { compute3DCameraDistance, computeNativeWindowScale } from './cat3dMath';
import { computeEyeGaze } from './eyeGaze';
import {
  AnimDirector3D,
  anticipatePop,
  easeInOutCubic,
  easeOutBack,
  easeOutElasticSoft,
} from './animDirector3d';

export type CollarColorId = 'none' | 'red' | 'blue' | 'pink' | 'green';

const COLLAR_COLORS: Record<Exclude<CollarColorId, 'none'>, string> = {
  red: '#d9483b',
  blue: '#3d7cc9',
  pink: '#e57b98',
  green: '#4fa368',
};

const EYE_MAX_RX = 0.175;
const EYE_MAX_RY = 0.160;
const Z_SCALE = 0.82;
const BODY_H = 1.98;
const HEAD_CY = 1.56;

interface PawTrack3D {
  side: -1 | 1;
  pos: THREE.Vector3;
  from: THREE.Vector3;
  last: THREE.Vector3;
  spring: Spring3D;
  keyId: string | null;
  t0: number;
  dur: number;
  down: boolean;
  lastActive: number;
  tuckWeight: number;
}

interface Popup3D {
  keyId: string;
  sprite: THREE.Sprite;
  baseW: number;
  baseH: number;
  t0: number;
  upAt: number | null;
  side: -1 | 1;
}

interface Fx3D {
  sprite: THREE.Sprite;
  kind: 'bang' | 'dust' | 'z' | 'heart' | 'sparkle' | 'sneeze' | 'clash' | 'sweat';
  vel: THREE.Vector3;
  t0: number;
  dur: number;
  size: number;
  baseX: number;
}

type MoyuFxKind3D = 'coin' | 'fish' | 'steam' | 'confetti';

interface MoyuFx3D {
  sprite: THREE.Sprite;
  kind: MoyuFxKind3D;
  vel: THREE.Vector3;
  t0: number;
  dur: number;
  size: number;
  baseX: number;
  phase: number;
  spin: number;
}

interface IdleAct3D {
  kind:
    | 'tilt'
    | 'ear'
    | 'slowBlink'
    | 'look'
    | 'tail'
    | 'doze'
    | 'yawn'
    | 'stretch'
    | 'groom'
    | 'knead'
    | 'zenChew'
    | 'earWiggle'
    | 'emoSigh'
    | 'sideGlare'
    | 'ruminate';
  t0: number;
  dur: number;
  side: -1 | 1;
}

interface SimpleLimb3D {
  fill: TaperTube3D;
  caps: THREE.Mesh[];
  update(point: (t: number, out: THREE.Vector3) => void, radius: (t: number) => number): void;
}

/**
 * Limb end caps are plain spheres, so they carry no `along` attribute and the fur shader reads
 * them as along=0 (limb root). Bake the correct value per instance so tail/arm tips keep their
 * tip colour while still allowing clean per-instance GPU disposal.
 */
function createCapGeometry(along: number): THREE.SphereGeometry {
  const geo = new THREE.SphereGeometry(1, 10, 8);
  const count = geo.attributes.position.count;
  geo.setAttribute('along', new THREE.BufferAttribute(new Float32Array(count).fill(along), 1));
  return geo;
}

function createCleanLimb(
  parent: THREE.Object3D,
  opts: {
    segments: number;
    radial: number;
    fill: THREE.Material;
    capGeoStart: THREE.BufferGeometry;
    capGeoEnd: THREE.BufferGeometry;
    order?: number;
    capStart?: boolean;
    capEnd?: boolean;
  },
): SimpleLimb3D {
  const order = opts.order ?? 0;
  const fill = new TaperTube3D(opts.segments, opts.radial, opts.fill, order);
  parent.add(fill.mesh);

  const caps: THREE.Mesh[] = [];
  const capTs: number[] = [];
  if (opts.capStart !== false) capTs.push(0);
  if (opts.capEnd !== false) capTs.push(1);
  for (let i = 0; i < capTs.length; i++) {
    const cap = new THREE.Mesh(capTs[i] >= 1 ? opts.capGeoEnd : opts.capGeoStart, opts.fill);
    cap.renderOrder = order;
    parent.add(cap);
    caps.push(cap);
  }
  const tmp = new THREE.Vector3();

  return {
    fill,
    caps,
    update(point, radius) {
      fill.update(point, radius);
      capTs.forEach((t, idx) => {
        point(t, tmp);
        const r = Math.max(0.002, radius(t));
        caps[idx].position.copy(tmp);
        caps[idx].scale.setScalar(r);
      });
    },
  };
}

const spriteTexCache = new Map<string, { tex: THREE.CanvasTexture; aspect: number }>();
const MAX_POPUP_TEX_CACHE = 20;
let popupProbeCtx: CanvasRenderingContext2D | null = null;

function disposeCanvasTexture(tex: THREE.CanvasTexture): void {
  const img = tex.image as HTMLCanvasElement | undefined;
  if (img && typeof img.width === 'number' && typeof img.height === 'number') {
    img.width = 1;
    img.height = 1;
  }
  tex.dispose();
}

function disposeSpriteTexCache(): void {
  for (const entry of spriteTexCache.values()) {
    disposeCanvasTexture(entry.tex);
  }
  spriteTexCache.clear();
}

function evictIdlePopupTextures(): void {
  for (const [key, entry] of spriteTexCache) {
    if (key.startsWith('pop:')) {
      disposeCanvasTexture(entry.tex);
      spriteTexCache.delete(key);
    }
  }
}

function drawRoundedRectPath(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const cr = Math.min(r, w * 0.5, h * 0.5);
  g.beginPath();
  g.moveTo(x + cr, y);
  g.arcTo(x + w, y, x + w, y + h, cr);
  g.arcTo(x + w, y + h, x, y + h, cr);
  g.arcTo(x, y + h, x, y, cr);
  g.arcTo(x, y, x + w, y, cr);
  g.closePath();
}

function getPopupTexture(text: string): { tex: THREE.CanvasTexture; aspect: number } {
  const key = `pop:${text}`;
  const hit = spriteTexCache.get(key);
  if (hit) return hit;

  if (spriteTexCache.size >= MAX_POPUP_TEX_CACHE) {
    for (const [oldKey, oldEntry] of spriteTexCache) {
      if (oldKey.startsWith('pop:')) {
        disposeCanvasTexture(oldEntry.tex);
        spriteTexCache.delete(oldKey);
        break;
      }
    }
  }

  const h = 114;
  const font = '700 46px "Segoe UI", system-ui, sans-serif';
  if (!popupProbeCtx) {
    const probeCanvas = document.createElement('canvas');
    probeCanvas.width = 1;
    probeCanvas.height = 1;
    popupProbeCtx = probeCanvas.getContext('2d')!;
  }
  popupProbeCtx.font = font;
  const w = Math.max(118, Math.ceil(popupProbeCtx.measureText(text).width) + 56);

  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  const r = 26;

  // Soft studio drop shadow + frosted pearl designer-toy keycap pill
  g.save();
  g.shadowColor = 'rgba(18, 22, 34, 0.24)';
  g.shadowBlur = 10;
  g.shadowOffsetY = 4;
  const bgGrad = g.createLinearGradient(0, 6, 0, h - 10);
  bgGrad.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
  bgGrad.addColorStop(1, 'rgba(235, 239, 248, 0.94)');
  g.fillStyle = bgGrad;
  drawRoundedRectPath(g, 8, 8, w - 16, h - 18, r);
  g.fill();
  g.restore();

  // Inner specular top lip & delicate glass edge border
  g.strokeStyle = 'rgba(255, 255, 255, 0.95)';
  g.lineWidth = 3;
  drawRoundedRectPath(g, 9.5, 9.5, w - 19, h - 21, r - 1);
  g.stroke();

  g.strokeStyle = 'rgba(130, 142, 168, 0.36)';
  g.lineWidth = 2;
  drawRoundedRectPath(g, 8, 8, w - 16, h - 18, r);
  g.stroke();

  g.fillStyle = '#1d2230';
  g.font = font;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, w / 2, (h - 2) / 2);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const entry = { tex, aspect: w / h };
  spriteTexCache.set(key, entry);
  return entry;
}

function getMoyuFxTexture(kind: MoyuFxKind3D): { tex: THREE.CanvasTexture; aspect: number } {
  const key = `mfx:${kind}`;
  const hit = spriteTexCache.get(key);
  if (hit) return hit;

  const s = 128;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const g = c.getContext('2d')!;
  const cx = s * 0.5;
  const cy = s * 0.5;

  if (kind === 'coin') {
    // Brushed champagne-gold blind-box token with chamfer bevel & diagonal glaze
    g.save();
    g.shadowColor = 'rgba(84, 52, 10, 0.28)';
    g.shadowBlur = 10;
    g.shadowOffsetY = 4;
    const rimGrad = g.createLinearGradient(cx - 42, cy - 42, cx + 42, cy + 42);
    rimGrad.addColorStop(0, '#fff6cc');
    rimGrad.addColorStop(0.5, '#f2c14e');
    rimGrad.addColorStop(1, '#b97c18');
    g.fillStyle = rimGrad;
    g.beginPath();
    g.arc(cx, cy, 46, 0, Math.PI * 2);
    g.fill();
    g.restore();

    const faceGrad = g.createRadialGradient(cx - 14, cy - 16, 4, cx, cy, 42);
    faceGrad.addColorStop(0, '#fff8d9');
    faceGrad.addColorStop(0.55, '#f5c758');
    faceGrad.addColorStop(1, '#cf8f1c');
    g.fillStyle = faceGrad;
    g.beginPath();
    g.arc(cx, cy, 39, 0, Math.PI * 2);
    g.fill();

    g.strokeStyle = 'rgba(138, 86, 12, 0.55)';
    g.lineWidth = 2.5;
    g.beginPath();
    g.arc(cx, cy, 34, 0, Math.PI * 2);
    g.stroke();

    // Specular coin glaze arc
    g.fillStyle = 'rgba(255, 255, 255, 0.42)';
    g.beginPath();
    g.ellipse(cx - 12, cy - 18, 22, 10, -0.45, 0, Math.PI * 2);
    g.fill();

    g.fillStyle = '#754305';
    g.font = '800 42px "Segoe UI", system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('¥', cx, cy + 2);
  } else if (kind === 'fish') {
    // Glossy coral-gold enamel taiyaki charm pin
    g.save();
    g.translate(cx, cy);
    g.shadowColor = 'rgba(92, 42, 16, 0.25)';
    g.shadowBlur = 9;
    g.shadowOffsetY = 4;
    const bodyGrad = g.createLinearGradient(-34, -22, 28, 24);
    bodyGrad.addColorStop(0, '#ffe49e');
    bodyGrad.addColorStop(0.45, '#f8a54c');
    bodyGrad.addColorStop(1, '#dc6840');
    g.fillStyle = bodyGrad;
    g.strokeStyle = '#f8e6c2';
    g.lineWidth = 3.5;
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(-42, 0);
    g.quadraticCurveTo(-8, -32, 24, -4);
    g.lineTo(44, -22);
    g.lineTo(36, 0);
    g.lineTo(44, 22);
    g.lineTo(24, 4);
    g.quadraticCurveTo(-8, 32, -42, 0);
    g.closePath();
    g.fill();
    g.restore();

    g.save();
    g.translate(cx, cy);
    g.strokeStyle = 'rgba(130, 56, 28, 0.55)';
    g.lineWidth = 2.5;
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(-42, 0);
    g.quadraticCurveTo(-8, -32, 24, -4);
    g.lineTo(44, -22);
    g.lineTo(36, 0);
    g.lineTo(44, 22);
    g.lineTo(24, 4);
    g.quadraticCurveTo(-8, 32, -42, 0);
    g.closePath();
    g.stroke();

    // Glossy enamel highlight streak
    g.fillStyle = 'rgba(255, 255, 255, 0.45)';
    g.beginPath();
    g.ellipse(-10, -10, 16, 5.5, -0.18, 0, Math.PI * 2);
    g.fill();

    g.fillStyle = '#2d2326';
    g.beginPath();
    g.arc(-20, -4, 4.5, 0, Math.PI * 2);
    g.fill();

    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(-21.5, -5.5, 1.7, 0, Math.PI * 2);
    g.fill();
    g.restore();
  } else if (kind === 'steam') {
    const steamGrad = g.createRadialGradient(cx, cy, 4, cx, cy, 48);
    steamGrad.addColorStop(0, 'rgba(255, 252, 244, 0.92)');
    steamGrad.addColorStop(0.55, 'rgba(244, 241, 234, 0.56)');
    steamGrad.addColorStop(1, 'rgba(244, 241, 234, 0)');
    g.strokeStyle = steamGrad;
    g.lineCap = 'round';
    g.lineWidth = 18;
    g.beginPath();
    g.moveTo(cx - 10, 102);
    g.bezierCurveTo(cx + 22, 74, cx - 22, 48, cx + 8, 22);
    g.stroke();
  } else {
    // Pastel metallic foil confetti ribbon
    g.save();
    g.translate(cx, cy);
    g.rotate(-0.28);
    const confGrad = g.createLinearGradient(-24, -14, 24, 14);
    confGrad.addColorStop(0, '#ffffff');
    confGrad.addColorStop(0.5, '#f2f5fc');
    confGrad.addColorStop(1, '#dce3f0');
    g.fillStyle = confGrad;
    g.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    g.lineWidth = 2.5;
    drawRoundedRectPath(g, -24, -14, 48, 28, 7);
    g.fill();
    g.stroke();
    g.fillStyle = 'rgba(255, 255, 255, 0.55)';
    g.fillRect(-18, -9, 36, 6);
    g.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const entry = { tex, aspect: 1 };
  spriteTexCache.set(key, entry);
  return entry;
}

function getFxTexture(
  kind: 'z' | 'anger' | 'bang' | 'dust' | 'heart' | 'sparkle' | 'sneeze' | 'sweat' | 'clash' | 'dizzyStar',
): THREE.CanvasTexture {
  const key = `fx:${kind}`;
  const hit = spriteTexCache.get(key);
  if (hit) return hit.tex;

  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d')!;
  if (kind === 'z') {
    g.save();
    g.font = '800 80px "Segoe UI", system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.shadowColor = 'rgba(42, 54, 88, 0.35)';
    g.shadowBlur = 10;
    g.shadowOffsetY = 3;
    g.lineWidth = 8;
    g.strokeStyle = 'rgba(130, 152, 206, 0.75)';
    g.strokeText('Z', 64, 68);
    const zGrad = g.createLinearGradient(32, 24, 96, 108);
    zGrad.addColorStop(0, '#ffffff');
    zGrad.addColorStop(1, '#d8e6ff');
    g.fillStyle = zGrad;
    g.fillText('Z', 64, 68);
    g.restore();
  } else if (kind === 'anger') {
    g.save();
    g.lineCap = 'round';
    g.shadowColor = 'rgba(140, 24, 34, 0.28)';
    g.shadowBlur = 8;
    const drawArcs = () => {
      for (const [cx, cy, a0, a1] of [
        [24, 24, 0.1, 1.45],
        [104, 24, 1.7, 3.05],
        [104, 104, 3.25, 4.6],
        [24, 104, 4.82, 6.18],
      ]) {
        g.beginPath();
        g.arc(cx, cy, 31, a0, a1);
        g.stroke();
      }
    };
    g.strokeStyle = 'rgba(255, 232, 232, 0.92)';
    g.lineWidth = 24;
    drawArcs();
    g.strokeStyle = '#ef4d58';
    g.lineWidth = 14;
    drawArcs();
    g.restore();
  } else if (kind === 'bang') {
    g.save();
    g.shadowColor = 'rgba(42, 46, 68, 0.24)';
    g.shadowBlur = 8;
    g.beginPath();
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      const r = i % 2 ? 26 : 56;
      if (i === 0) g.moveTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r);
      else g.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r);
    }
    g.closePath();
    const bgGrad = g.createRadialGradient(64, 64, 6, 64, 64, 56);
    bgGrad.addColorStop(0, '#ffffff');
    bgGrad.addColorStop(1, '#fce7b2');
    g.fillStyle = bgGrad;
    g.fill();
    g.strokeStyle = 'rgba(220, 152, 54, 0.65)';
    g.lineWidth = 4;
    g.stroke();
    g.restore();
  } else if (kind === 'heart') {
    // Glossy coral-peach enamel heart pin with curved top jelly highlight
    g.save();
    g.shadowColor = 'rgba(166, 46, 78, 0.28)';
    g.shadowBlur = 8;
    g.shadowOffsetY = 3;
    g.beginPath();
    g.moveTo(64, 106);
    g.bezierCurveTo(8, 62, 16, 14, 64, 42);
    g.bezierCurveTo(112, 14, 120, 62, 64, 106);
    g.closePath();
    const hGrad = g.createLinearGradient(30, 22, 98, 102);
    hGrad.addColorStop(0, '#ffb6c8');
    hGrad.addColorStop(0.45, '#ff7799');
    hGrad.addColorStop(1, '#e64d75');
    g.fillStyle = hGrad;
    g.fill();
    g.strokeStyle = 'rgba(255, 240, 244, 0.85)';
    g.lineWidth = 4;
    g.lineJoin = 'round';
    g.stroke();
    g.restore();

    g.fillStyle = 'rgba(255, 255, 255, 0.68)';
    g.beginPath();
    g.ellipse(44, 42, 9, 5.5, -0.5, 0, Math.PI * 2);
    g.fill();
  } else if (kind === 'sparkle') {
    g.save();
    g.shadowColor = 'rgba(255, 232, 140, 0.72)';
    g.shadowBlur = 12;
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const r = i % 2 === 0 ? 52 : 14;
      if (i === 0) g.moveTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r);
      else g.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r);
    }
    g.closePath();
    const spGrad = g.createRadialGradient(64, 64, 4, 64, 64, 52);
    spGrad.addColorStop(0, '#ffffff');
    spGrad.addColorStop(0.55, '#fff4b8');
    spGrad.addColorStop(1, '#ffd466');
    g.fillStyle = spGrad;
    g.fill();
    g.restore();
  } else if (kind === 'sneeze') {
    const snGrad = g.createRadialGradient(56, 56, 6, 64, 64, 42);
    snGrad.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
    snGrad.addColorStop(0.65, 'rgba(220, 240, 255, 0.82)');
    snGrad.addColorStop(1, 'rgba(200, 228, 255, 0)');
    g.fillStyle = snGrad;
    g.beginPath();
    g.arc(64, 64, 42, 0, Math.PI * 2);
    g.fill();
  } else if (kind === 'sweat') {
    g.save();
    g.shadowColor = 'rgba(30, 96, 156, 0.28)';
    g.shadowBlur = 8;
    g.beginPath();
    g.moveTo(64, 14);
    g.bezierCurveTo(92, 54, 102, 76, 94, 96);
    g.bezierCurveTo(86, 114, 42, 114, 34, 96);
    g.bezierCurveTo(26, 76, 36, 54, 64, 14);
    g.closePath();
    const swGrad = g.createLinearGradient(42, 24, 88, 110);
    swGrad.addColorStop(0, '#a6ecff');
    swGrad.addColorStop(0.55, '#58c8ff');
    swGrad.addColorStop(1, '#2694db');
    g.fillStyle = swGrad;
    g.fill();
    g.strokeStyle = 'rgba(232, 248, 255, 0.88)';
    g.lineWidth = 4;
    g.lineJoin = 'round';
    g.stroke();
    g.restore();
    g.beginPath();
    g.ellipse(52, 74, 8, 16, -0.22, 0, Math.PI * 2);
    g.fillStyle = 'rgba(255, 255, 255, 0.82)';
    g.fill();
  } else if (kind === 'dizzyStar') {
    // Beveled champagne-gold 5-point blind-box star with warm glow
    g.save();
    g.shadowColor = 'rgba(218, 152, 28, 0.48)';
    g.shadowBlur = 10;
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const r = i % 2 === 0 ? 50 : 22;
      const x = 64 + Math.cos(a) * r;
      const y = 64 + Math.sin(a) * r;
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.closePath();
    const stGrad = g.createLinearGradient(28, 20, 102, 108);
    stGrad.addColorStop(0, '#fff7bd');
    stGrad.addColorStop(0.45, '#ffd74d');
    stGrad.addColorStop(1, '#df9318');
    g.fillStyle = stGrad;
    g.fill();
    g.strokeStyle = 'rgba(255, 248, 214, 0.90)';
    g.lineWidth = 4;
    g.lineJoin = 'round';
    g.stroke();
    g.restore();
    g.beginPath();
    g.arc(54, 52, 8.5, 0, Math.PI * 2);
    g.fillStyle = 'rgba(255, 255, 255, 0.82)';
    g.fill();
  } else if (kind === 'clash') {
    g.save();
    g.shadowColor = 'rgba(235, 168, 28, 0.45)';
    g.shadowBlur = 9;
    g.beginPath();
    g.moveTo(74, 10);
    g.lineTo(36, 62);
    g.lineTo(62, 62);
    g.lineTo(48, 118);
    g.lineTo(94, 56);
    g.lineTo(68, 56);
    g.closePath();
    const clGrad = g.createLinearGradient(36, 12, 92, 116);
    clGrad.addColorStop(0, '#fff4a8');
    clGrad.addColorStop(1, '#f5b82e');
    g.fillStyle = clGrad;
    g.fill();
    g.strokeStyle = 'rgba(255, 248, 224, 0.85)';
    g.lineWidth = 3.5;
    g.lineJoin = 'round';
    g.stroke();
    g.restore();
  } else {
    const dustGrad = g.createRadialGradient(58, 56, 4, 64, 64, 44);
    dustGrad.addColorStop(0, 'rgba(255, 253, 248, 0.95)');
    dustGrad.addColorStop(0.65, 'rgba(236, 232, 224, 0.72)');
    dustGrad.addColorStop(1, 'rgba(220, 215, 206, 0)');
    g.fillStyle = dustGrad;
    g.beginPath();
    g.arc(64, 64, 44, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  spriteTexCache.set(key, { tex, aspect: 1 });
  return tex;
}

function makeSoftShadowTex(): THREE.CanvasTexture {
  const key = 'shadow:cat';
  const hit = spriteTexCache.get(key);
  if (hit) return hit.tex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(128, 128, 28, 128, 128, 122);
  grad.addColorStop(0.0, 'rgba(18, 14, 24, 0.58)');
  grad.addColorStop(0.36, 'rgba(18, 14, 24, 0.34)');
  grad.addColorStop(0.68, 'rgba(18, 14, 24, 0.12)');
  grad.addColorStop(1.0, 'rgba(18, 14, 24, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  spriteTexCache.set(key, { tex, aspect: 1 });
  return tex;
}

function makeBlushTexture(): THREE.CanvasTexture {
  const key = 'blush:soft';
  const hit = spriteTexCache.get(key);
  if (hit) return hit.tex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.55, 'rgba(255, 255, 255, 0.52)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  spriteTexCache.set(key, { tex, aspect: 1 });
  return tex;
}

/**
 * Analytical anti-aliased 3D Glass-Cabochon Doll Eye shader (GLSL ES 1.00 safe):
 * - Deep resin cabochon cornea refraction parallax synced to head orientation & camera view
 * - Radial jewel iris starburst + upper-lid translucent shadow + lower caustic focus crescent
 * - Rounded studio softbox reflection + secondary jewel dot + subtle Fresnel glass rim glint
 * - Zero-seam slanted grumpy upper eyelid clip + hypnotic spiral dizzy eyes
 */
function createEyeShaderMaterial(side: -1 | 1): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    extensions: { derivatives: true } as unknown as THREE.ShaderMaterialParameters['extensions'],
    uniforms: {
      uSide: { value: side },
      uScale: { value: new THREE.Vector2(0.156 / EYE_MAX_RX, 0.136 / EYE_MAX_RY) },
      uTilt: { value: side * -0.09 },
      uEyeTop: { value: new THREE.Color('#d9f74a') },
      uEyeBottom: { value: new THREE.Color('#aee822') },
      uPupilCol: { value: new THREE.Color('#0c0d0f') },
      uLashCol: { value: new THREE.Color('#0b0c10') },
      uPupilCenter: { value: new THREE.Vector2(0, 0) },
      uPupilRad: { value: new THREE.Vector2(0.43, 0.67) },
      uPupilShape: { value: 0 },
      uCross: { value: 0 },
      uRestSquint: { value: 0 },
      uBlink: { value: 0 },
      uCurious: { value: 0 },
      uDizzy: { value: 0 },
      uDizzyPhase: { value: 0 },
      uShineAmt: { value: 0.85 },
      uIs3D: { value: 1 },
      uLimbalAmt: { value: 0.76 },
      uCapyEye: { value: 0 },
      uCaodiniuEye: { value: 0 },
    },
    transparent: true,
    depthTest: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    side: THREE.FrontSide,
    vertexShader: `
      varying vec2 vEye;
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      void main() {
        vEye = uv * 2.0 - 1.0;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalV = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      #if __VERSION__ >= 300 || defined(GL_OES_standard_derivatives)
        #define EYE_FWIDTH(x) fwidth(x)
      #else
        #define EYE_FWIDTH(x) 0.026
      #endif
      uniform float uSide;
      uniform vec2 uScale;
      uniform float uTilt;
      uniform vec3 uEyeTop;
      uniform vec3 uEyeBottom;
      uniform vec3 uPupilCol;
      uniform vec3 uLashCol;
      uniform vec2 uPupilCenter;
      uniform vec2 uPupilRad;
      uniform float uPupilShape;
      uniform float uCross;
      uniform float uRestSquint;
      uniform float uBlink;
      uniform float uCurious;
      uniform float uDizzy;
      uniform float uDizzyPhase;
      uniform float uShineAmt;
      uniform float uIs3D;
      uniform float uLimbalAmt;
      uniform float uCapyEye;
      uniform float uCaodiniuEye;
      varying vec2 vEye;
      varying vec3 vNormalV;
      varying vec3 vViewDir;

      ${STUDIO_TONEMAP_GLSL}

      void main() {
        // Subtle cheeky outward tilt of KuroCat's almond-oval eyes
        float ct = cos(uTilt);
        float st = sin(uTilt);
        vec2 rotEye = vec2(vEye.x * ct - vEye.y * st, vEye.x * st + vEye.y * ct);
        vec2 p = rotEye / max(uScale, vec2(0.05));

        float r = length(p);
        float aa = max(EYE_FWIDTH(r), 0.016);
        float outerMask = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, r);
        if (outerMask < 0.004) discard;

        // Zero-seam upper eyelid (smooth top-to-bottom blink curtain + grumpy brow + resting half-lid)
        float lidAlpha = 1.0;
        float lashMask = 0.0;
        float lidShadow = 0.0;
        if (uCaodiniuEye > 0.5 || uCross > 0.01 || uRestSquint > 0.01 || uBlink > 0.01) {
          float cowCross = uCaodiniuEye > 0.5 ? clamp(0.86 + uCross * 0.12, 0.0, 1.0) : uCross;
          float crossY = cowCross > 0.01
            ? (mix(1.18, uCaodiniuEye > 0.5 ? 0.26 : 0.22, cowCross) + uSide * p.x * (uCaodiniuEye > 0.5 ? 0.50 : 0.34) * cowCross)
            : 2.0;
          float restMinY = uCapyEye > 0.5 ? 0.28 : -0.08;
          float restY = (uCaodiniuEye < 0.5 && uRestSquint > 0.01) ? mix(1.06, restMinY, uRestSquint) : 2.0;
          float blinkCurve = -0.14 * (1.0 - clamp(p.x * p.x, 0.0, 1.0)) * uBlink;
          float blinkY = uBlink > 0.01 ? (mix(1.12, -0.78, uBlink) + blinkCurve) : 2.0;
          float lidY = min(min(crossY, restY), blinkY);
          float lidAmt = max(max(cowCross, uRestSquint), uBlink);
          float lashH = (uCapyEye > 0.5 ? 0.12 : uCaodiniuEye > 0.5 ? 0.13 : 0.115) * smoothstep(0.04, 0.28, lidAmt);
          float lidDist = p.y - lidY;
          if (lidDist > lashH + aa) discard;
          lidAlpha = 1.0 - smoothstep(lashH - aa, lashH + aa, lidDist);
          lashMask = smoothstep(-aa, aa, lidDist);
          lidShadow = smoothstep(-0.56, 0.0, lidDist) * (uCapyEye > 0.5 ? 0.16 : uCaodiniuEye > 0.5 ? 0.44 : 0.30) * lidAmt;
        }

        // Cornea dome refraction parallax: shifts internal iris & pupil deep inside glass cabochon
        vec3 Nv = normalize(vNormalV);
        vec3 Vv = normalize(vViewDir);
        vec2 eyeParallax = vec2(0.0);
        if (uIs3D > 0.5) {
          eyeParallax = clamp((Vv.xy - Nv.xy * 0.45) * 0.11, vec2(-0.15), vec2(0.15));
        }
        vec2 pIris = p - eyeParallax;
        float rIris = length(pIris);

        // Deep glass-cabochon iris gradient (or chill Capybara slit / semi-realistic brooding 草地牛 eye!)
        float ty = clamp(0.5 - pIris.y * 0.52, 0.0, 1.0);
        vec3 col = mix(uEyeTop, uEyeBottom, smoothstep(0.05, 0.96, ty));
        float limbal = smoothstep(0.73, 0.98, r);
        if (uCaodiniuEye > 0.5) {
          // 1:1 Original viral 草地牛 semi-realistic brooding anime eye ("严肃死盯 / 反差萌"):
          // bright crisp sclera, heavy hooded upper lash & fine lower lash rim, large dark charcoal iris shadowed under lid!
          float scleraShade = mix(1.0, 0.86, smoothstep(0.46, 1.0, r));
          col = mix(uEyeTop, uEyeBottom, clamp(0.5 - p.y * 0.5, 0.0, 1.0)) * scleraShade;
          float lowerLash = smoothstep(0.84, 0.98, r) * smoothstep(0.15, -0.55, p.y) * 0.65;
          float upperRim = smoothstep(0.84, 0.99, r) * smoothstep(-0.20, 0.55, p.y) * 0.88;
          col = mix(col, uLashCol, max(lowerLash, upperRim));
          // Slightly larger, darker semi-realistic iris tucked near upper lid so clean white sclera shows below & outer corner
          vec2 cp = p - uPupilCenter * 0.44 - vec2(-uSide * 0.09, 0.09);
          vec2 cpCircle = vec2(cp.x, cp.y * 0.48);
          float irDist = length(cpCircle) / 0.66;
          float irAA = max(EYE_FWIDTH(irDist), 0.032);
          float irisMask = (1.0 - smoothstep(1.0 - irAA, 1.0 + irAA, irDist)) * (1.0 - smoothstep(0.91, 0.98, r));
          vec3 darkIrisTop = vec3(0.042, 0.038, 0.036);
          vec3 darkIrisLow = vec3(0.14, 0.112, 0.098);
          vec3 irisCol = mix(darkIrisTop, darkIrisLow, smoothstep(0.28, -0.82, cpCircle.y / 0.66));
          irisCol = mix(irisCol, vec3(0.025, 0.022, 0.020), smoothstep(0.72, 0.98, irDist));
          col = mix(col, irisCol, irisMask);
          float pDist = length(cpCircle) / 0.46;
          float pAA = max(EYE_FWIDTH(pDist), 0.040);
          float cowPupil = (1.0 - smoothstep(1.0 - pAA, 1.0 + pAA, pDist)) * irisMask;
          col = mix(col, uPupilCol, cowPupil);
          col *= (1.0 - lidShadow);
          if (uShineAmt > 0.02) {
            float dDot = length(cpCircle - vec2(-0.20, 0.12));
            float hDot = 1.0 - smoothstep(0.056, 0.098, dDot);
            col = mix(col, vec3(1.0, 0.99, 0.98), clamp(hDot * 0.95, 0.0, 1.0) * irisMask);
          }
        } else if (uCapyEye > 0.5) {
          // Authentic chill zen Capybara dark-espresso slit/bean eye with subtle glossy satin specular dot
          float beanGlow = smoothstep(0.05, 0.90, -p.y) * (1.0 - smoothstep(0.50, 0.98, r));
          col = mix(uEyeTop, uEyeBottom, beanGlow * 0.45);
          col *= mix(1.0, 0.58, smoothstep(0.70, 0.99, r));
          col *= (1.0 - lidShadow);
          if (uShineAmt > 0.02) {
            float sAmt = clamp(uShineAmt, 0.0, 1.15);
            vec2 gOff = uPupilCenter * 0.18;
            float dMain = length(p - (gOff + vec2(-0.22 * uSide, 0.04)));
            float hMain = 1.0 - smoothstep(0.11 * sAmt, 0.17 * sAmt, dMain);
            col = mix(col, vec3(0.98, 0.95, 0.90), hMain * 0.62 * (1.0 - smoothstep(0.84, 0.96, r)));
          }
        } else {
          if (uIs3D > 0.5) {
            float irisAng = atan(pIris.y, pIris.x);
            float fibersFine = sin(irisAng * 26.0 + sin(irisAng * 11.0 + rIris * 4.0) * 1.4) * 0.5 + 0.5;
            float fibersBroad = sin(irisAng * 9.0 - rIris * 5.2) * 0.5 + 0.5;
            float stromaRing = 0.5 + 0.5 * sin(rIris * 18.0 - 1.2);
            float fiberBlend = smoothstep(0.22, 0.88, rIris) * (1.0 - smoothstep(0.84, 1.0, rIris));
            float irisTex = fibersFine * 0.52 + fibersBroad * 0.30 + stromaRing * 0.18;
            col *= mix(1.0, mix(0.85, 1.18, irisTex), fiberBlend * 0.82);
            // Rich translucent upper-lid cast shadow inside resin lens
            col *= mix(1.0, 0.50, smoothstep(-0.02, 0.88, p.y));
            // Glowing lower caustic half-moon focused by curved resin cabochon
            float crescent = smoothstep(0.12, 0.72, -pIris.y) * smoothstep(0.22, 0.54, rIris) * (1.0 - smoothstep(0.75, 0.94, rIris));
            col = mix(col, min(col * 1.46 + vec3(0.15, 0.15, 0.09), vec3(1.0)), crescent * 0.66);
          }
          float rimDark = uIs3D > 0.5 ? 0.22 : 0.44;
          col = mix(col, col * rimDark + vec3(0.008), limbal * (uIs3D > 0.5 ? max(uLimbalAmt, 0.74) : uLimbalAmt));

          // Delicate feline winged upper eyeliner framing the upper-outer eye arc
          float outerCornerBias = smoothstep(-0.25, 0.85, uSide * p.x);
          float upperLashBand = smoothstep(0.84 - 0.06 * outerCornerBias, 0.96, r) * smoothstep(0.16, 0.62, p.y);
          col = mix(col, uLashCol, upperLashBand * (uIs3D > 0.5 ? 0.62 : 0.38));

          // Crisp analytical pupil strictly clipped inside iris boundary (oval / round / sharp cat slit / dot / star)
          vec2 pd = (pIris - uPupilCenter) / max(uPupilRad, vec2(0.05));
          float pr;
          if (uPupilShape > 1.5 && uPupilShape < 2.5) {
            float pinch = max(0.24, 1.0 - 0.66 * clamp(pd.y * pd.y, 0.0, 1.0));
            pr = length(vec2(pd.x / pinch, pd.y));
          } else {
            pr = length(pd);
          }
          if (uIs3D > 0.5) {
            float collarette = smoothstep(0.95, 1.36, pr) * (1.0 - smoothstep(1.36, 2.10, pr)) * (1.0 - smoothstep(0.82, 0.95, r));
            col = mix(col, min(col * 1.28 + vec3(0.07, 0.06, 0.025), vec3(1.0)), collarette * 0.50);
          }
          float paa = max(EYE_FWIDTH(pr), 0.032);
          float pupilMask = (1.0 - smoothstep(1.0 - paa, 1.0 + paa, pr)) * (1.0 - smoothstep(0.90, 0.96, r));
          col = mix(col, uPupilCol, pupilMask);

          if (uPupilShape > 3.5) {
            // Sparkling 4-point star highlight inside pupil
            vec2 sp = max(abs(pd) * 1.18, vec2(1e-4));
            float starR = pow(pow(sp.x, 0.52) + pow(sp.y, 0.52), 1.92);
            float starMask = (1.0 - smoothstep(0.68, 0.84, starR)) * pupilMask;
            col = mix(col, vec3(1.0), starMask * 0.92);
          }

          col *= (1.0 - lidShadow);

          // Designer-toy curved studio softbox window + specular bloom + lower jewel pinpoint + wet meniscus & Fresnel glint
          if (uShineAmt > 0.02) {
            float sAmt = clamp(uShineAmt, 0.0, 1.35);
            // Primary tilted rounded studio softbox reflection in upper-left cornea
            vec2 q1 = p - (uPupilCenter * 0.28 + vec2(-0.28, 0.34));
            float cr = 0.36;
            vec2 qr1 = vec2(q1.x * cos(cr) - q1.y * sin(cr), q1.x * sin(cr) + q1.y * cos(cr));
            vec2 boxHalf = vec2(0.148, 0.078) * sAmt;
            float boxD = length(max(abs(qr1) - boxHalf, vec2(0.0))) - 0.052 * sAmt;
            float h1 = 1.0 - smoothstep(-0.022, 0.024, boxD);
            float h1Bloom = (1.0 - smoothstep(0.0, 0.15 * sAmt, max(boxD, 0.0))) * 0.26;

            // Secondary crisp pearl pinpoint in lower right
            vec2 d2 = p - (uPupilCenter * 0.24 + vec2(0.30, -0.32));
            float r2 = 0.092 * sAmt;
            float h2 = 1.0 - smoothstep(r2 - 0.020, r2 + 0.018, length(d2));

            // Extra curious sparkle dot + subtle upper-right cornea micro-sparkle + moist inner-corner glint
            float h3 = 0.0;
            if (uCurious > 0.15) {
              vec2 d3 = p - (uPupilCenter * 0.22 + vec2(-0.38, -0.16));
              float r3 = 0.072 * uCurious;
              h3 = 1.0 - smoothstep(r3 - 0.018, r3 + 0.016, length(d3));
            }
            float h3b = 0.0;
            float meniscus = 0.0;
            if (uIs3D > 0.5) {
              vec2 d3b = p - (uPupilCenter * 0.20 + vec2(0.22, 0.36));
              float r3b = 0.038 * sAmt;
              h3b = 1.0 - smoothstep(r3b - 0.014, r3b + 0.014, length(d3b));
              // Delicate wet lower cornea meniscus sheen arc (makes the eye look crystal-clear & alive)
              meniscus = smoothstep(0.76, 0.89, r) * (1.0 - smoothstep(0.89, 0.96, r))
                       * smoothstep(-0.18, -0.78, p.y) * 0.36;
            }
            float hi = clamp(max(max(h1 * 0.96, h1Bloom), max(h2 * 0.92, max(h3, max(h3b * 0.86, meniscus)))), 0.0, 1.0)
                     * (1.0 - smoothstep(0.89, 0.97, r));
            col = mix(col, vec3(1.0), hi * min(1.0, uShineAmt * 1.14));

            if (uIs3D > 0.5) {
              float ndv = clamp(dot(Nv, Vv), 0.0, 1.0);
              float glassRim = pow(1.0 - ndv, 2.30) * (0.38 + 0.62 * max(0.0, Nv.y));
              col = mix(col, vec3(0.95, 0.98, 1.0), glassRim * 0.36 * clamp(sAmt, 0.3, 1.0));
            }
          }
        }

        // Hypnotic spinning Archimedean spiral eyes (蚊香眼 🌀) when shaken dizzy!
        if (uDizzy > 0.01) {
          float turns = 2.25;
          float ang = atan(p.y, p.x);
          float spiralCoord = r * turns + (uSide * ang - uDizzyPhase) / 6.2831853;
          float dArm = abs(fract(spiralCoord + 0.5) - 0.5);
          float fw = max(EYE_FWIDTH(r) * turns, 0.045);
          float armW = mix(0.24, 0.19, r);
          float armMask = 1.0 - smoothstep(armW - fw, armW + fw, dArm);
          float centerDot = 1.0 - smoothstep(0.06, 0.12, r);
          float spiralMask = max(armMask, centerDot) * (1.0 - smoothstep(0.84, 0.94, r));
          vec3 dizzyBg = min(mix(uEyeTop, uEyeBottom, ty) * 1.08 + vec3(0.03), vec3(1.0));
          dizzyBg = mix(dizzyBg, dizzyBg * 0.48 + vec3(0.01), limbal * uLimbalAmt);
          vec3 dizzyCol = mix(dizzyBg, uPupilCol, spiralMask);
          vec2 glintPos = vec2(cos(uDizzyPhase * 0.45 * uSide), sin(uDizzyPhase * 0.45 * uSide)) * 0.34;
          float glint = (1.0 - smoothstep(0.11, 0.17, length(p - glintPos))) * (1.0 - smoothstep(0.84, 0.94, r));
          dizzyCol = mix(dizzyCol, vec3(1.0), glint * 0.52);
          col = mix(col, dizzyCol, uDizzy);
        }

        col = mix(col, uLashCol, lashMask);
        if (uIs3D > 0.5) {
          col = studioTone(col);
        }

        float alpha = outerMask * lidAlpha;
        if (alpha < 0.008) discard;
        gl_FragColor = vec4(col, alpha);
        #include <colorspace_fragment>
      }
    `,
  });
}

/**
 * Satin laminated foil / creamy puree 3D material sampling a crisp procedural CanvasTexture
 * under the exact 3-point vinyl studio key light.
 */
function createTexturedTreatMaterial(
  tex: THREE.CanvasTexture,
  specStrength = 0.20,
  rimStrength = 0.16,
  rimHex = '#ffffff',
  specPower = 30.0,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: tex },
      uRim: { value: new THREE.Color(rimHex) },
      uSpec: { value: specStrength },
      uSpecPow: { value: specPower },
      uRimAmt: { value: rimStrength },
      uIs3D: { value: 1 },
    },
    vertexShader: `
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormalV = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform vec3 uRim;
      uniform float uSpec;
      uniform float uSpecPow;
      uniform float uRimAmt;
      uniform float uIs3D;
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      varying vec2 vUv;
      ${STUDIO_TONEMAP_GLSL}
      void main() {
        vec3 baseCol = texture2D(uMap, vUv).rgb;
        vec3 col = baseCol;
        if (uIs3D > 0.5) {
          vec3 N = normalize(vNormalV);
          vec3 V = normalize(vViewPos);
          vec3 L = ${STUDIO_KEY_DIR};
          float ndl = dot(N, L);
          float wrap = clamp(ndl * 0.44 + 0.64, 0.34, 1.12);
          col = baseCol * mix(0.70, 1.12, wrap);
          vec3 H = normalize(L + V);
          float spec = pow(max(dot(N, H), 0.0), uSpecPow) * uSpec;
          float fres = pow(1.0 - max(dot(N, V), 0.0), 2.6) * uRimAmt;
          col = studioTone(col + vec3(spec) + uRim * fres);
        }
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
}

function buildTreatPouchTexture(flavor: TreatFlavor): THREE.CanvasTexture {
  const spec = TREAT_FLAVORS[flavor];
  const W = 512;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;

  // Remember: CylinderGeometry rotated Y(PI) then Z(-PI/2) puts:
  //   u = 0.50 (x = 256) facing straight at camera (+Z),
  //   u = 0.25 (x = 128) = top heat-seal edge, u = 0.75 (x = 384) = bottom heat-seal edge.
  //   With CanvasTexture flipY = true: y = H (bottom of canvas) = nozzle end (x=0), y = 0 (top) = tail end (x=1)!
  // Base warm matte pearl-ivory foil background
  g.fillStyle = spec.pouchBase;
  g.fillRect(0, 0, W, H);

  // Soft gourmet lower-pouch color band (tail half: y = 0 .. 255) with refined satin gradient
  const tailGrad = g.createLinearGradient(0, 0, 0, 265);
  tailGrad.addColorStop(0.0, spec.tubeDark);
  tailGrad.addColorStop(0.32, spec.tubePrimary);
  tailGrad.addColorStop(0.92, spec.tubePrimary);
  tailGrad.addColorStop(1.0, spec.tubeLight);
  g.fillStyle = tailGrad;
  g.fillRect(0, 0, W, 252);

  // Subtle pastel flavor tint band near the torn nozzle collar (y = 448..512)
  const tipGrad = g.createLinearGradient(0, 444, 0, 512);
  tipGrad.addColorStop(0.0, spec.pouchBase);
  tipGrad.addColorStop(0.38, spec.tubeLight);
  tipGrad.addColorStop(1.0, spec.tubePrimary);
  g.fillStyle = tipGrad;
  g.fillRect(0, 444, W, 68);

  // Brushed champagne-gold gourmet divider pinstripes
  g.fillStyle = spec.stripeColor;
  g.fillRect(0, 250, W, 9);
  g.fillStyle = 'rgba(255, 250, 236, 0.75)';
  g.fillRect(0, 259, W, 3);
  g.fillStyle = spec.stripeColor;
  g.fillRect(0, 441, W, 6);

  // Delicate matte-satin foil diagonal reflection bands across the pouch
  const sheen = g.createLinearGradient(0, 0, W, 0);
  sheen.addColorStop(0.0, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.36, 'rgba(255,255,255,0.16)');
  sheen.addColorStop(0.45, 'rgba(255,255,255,0.03)');
  sheen.addColorStop(0.62, 'rgba(0,0,0,0.06)');
  sheen.addColorStop(1.0, 'rgba(255,255,255,0)');
  g.fillStyle = sheen;
  g.fillRect(0, 0, W, H);

  // Front label graphics centered around u = 0.50 (+Z camera-facing center)
  // Note: with CylinderGeometry rotated Y(PI) then Z(-PI/2):
  //   -canvasY (v: 0->1) points along +X (nozzle -> tail = left-to-right),
  //   +canvasX (u: 0.25->0.75) points along -Y (top edge -> bottom edge = top-to-bottom),
  //   so rotating by -PI/2 aligns local +X rightwards and local +Y downwards upright!
  const drawFaceLabel = (cx: number) => {
    g.save();
    g.translate(cx, 348);
    g.rotate(-Math.PI * 0.5);

    // Cute minimal Japanese Churu-style flavor pill on the creamy ivory half
    // Use arcTo instead of CanvasRenderingContext2D.roundRect for Safari < 16 / WebKitGTK 2.28-2.36 compatibility.
    g.fillStyle = spec.tubePrimary;
    g.beginPath();
    {
      const rx = -64, ry = -26, rw = 128, rh = 36, rr = 18;
      g.moveTo(rx + rr, ry);
      g.arcTo(rx + rw, ry, rx + rw, ry + rh, rr);
      g.arcTo(rx + rw, ry + rh, rx, ry + rh, rr);
      g.arcTo(rx, ry + rh, rx, ry, rr);
      g.arcTo(rx, ry, rx + rw, ry, rr);
      g.closePath();
    }
    g.fill();

    // Subtle crisp ivory typography inside pill
    g.fillStyle = '#fffaf2';
    g.font = '800 22px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(spec.shortName, 0, -7);

    // Subtle tiny English subtitle below pill
    g.fillStyle = spec.tubeDark;
    g.font = '700 13px "Segoe UI", system-ui, sans-serif';
    g.fillText(spec.labelEn, 0, 24);
    g.restore();

    // Minimal cute fish emblem on the lower muted-color tail section!
    g.save();
    g.translate(cx, 138);
    g.rotate(-Math.PI * 0.5);
    g.fillStyle = 'rgba(255, 248, 236, 0.86)';
    // Simple charming stylized fish silhouette
    g.beginPath();
    g.ellipse(-6, 0, 26, 14, 0, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.moveTo(16, 0);
    g.lineTo(32, -13);
    g.lineTo(29, 0);
    g.lineTo(32, 13);
    g.closePath();
    g.fill();
    // Tiny eye dot
    g.fillStyle = spec.tubeDark;
    g.beginPath();
    g.arc(-18, -3, 2.8, 0, Math.PI * 2);
    g.fill();
    g.restore();
  };
  drawFaceLabel(W * 0.5);

  // Subtle pinched flat laminated heat-seal side edges at u = 0.25 (top) and u = 0.75 (bottom)
  for (const sx of [W * 0.25, W * 0.75]) {
    g.fillStyle = 'rgba(232, 227, 218, 0.72)';
    g.fillRect(sx - 10, 0, 20, H);
    g.fillStyle = 'rgba(130, 122, 114, 0.22)';
    g.fillRect(sx - 11, 0, 2, H);
    g.fillRect(sx + 9, 0, 2, H);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function buildTreatPureeTexture(flavor: TreatFlavor): THREE.CanvasTexture {
  const spec = TREAT_FLAVORS[flavor];
  const S = 128;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const g = c.getContext('2d')!;
  g.fillStyle = spec.pureeColor;
  g.fillRect(0, 0, S, S);
  // Subtle organic meat-mousse micro-specks & creamy swirl shading
  let seed = flavor.charCodeAt(0) * 137 + 19;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 64; i++) {
    g.fillStyle = i % 3 === 0 ? spec.pureeHighlight : spec.pureeSpeck;
    g.globalAlpha = 0.14 + rand() * 0.16;
    g.beginPath();
    g.ellipse(rand() * S, rand() * S, 2 + rand() * 5, 1.5 + rand() * 3, rand() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildTreatCrimpTexture(): THREE.CanvasTexture {
  const S = 128;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const g = c.getContext('2d')!;
  g.fillStyle = '#cfd5dd';
  g.fillRect(0, 0, S, S);
  // Fine brushed metallic heat-seal crimp grooves!
  for (let y = 0; y < S; y += 6) {
    g.fillStyle = 'rgba(255,255,255,0.42)';
    g.fillRect(0, y, S, 2);
    g.fillStyle = 'rgba(72,82,96,0.22)';
    g.fillRect(0, y + 3, S, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

interface WebGLRendererAttempt {
  api: 'webgl2' | 'webgl1';
  contextName: 'webgl2' | 'webgl' | 'experimental-webgl';
  antialias: boolean;
  attrs: WebGLContextAttributes;
}

function createResilientWebGLRenderer(canvas: HTMLCanvasElement): THREE.WebGLRenderer {
  // Linux / KylinOS V10 SP1 builds alias `three` -> `three@0.162.0` (the last release with full
  // WebGL 1.0 support), allowing WebKitGTK 2.28-2.38 and legacy OpenGL drivers to render full 3D.
  const rev = Number.parseInt(String(THREE.REVISION), 10);
  const supportsWebGL1 = Number.isFinite(rev) && rev <= 162;

  const attempts: WebGLRendererAttempt[] = [
    {
      api: 'webgl2',
      contextName: 'webgl2',
      antialias: true,
      attrs: {
        alpha: true,
        antialias: true,
        depth: true,
        stencil: false,
        premultipliedAlpha: true,
        powerPreference: 'low-power',
        failIfMajorPerformanceCaveat: false,
      },
    },
    {
      api: 'webgl2',
      contextName: 'webgl2',
      antialias: false,
      attrs: {
        alpha: true,
        antialias: false,
        depth: true,
        stencil: false,
        premultipliedAlpha: true,
        failIfMajorPerformanceCaveat: false,
      },
    },
    {
      api: 'webgl2',
      contextName: 'webgl2',
      antialias: false,
      attrs: { alpha: true, antialias: false },
    },
  ];

  if (supportsWebGL1) {
    for (const contextName of ['webgl', 'experimental-webgl'] as const) {
      attempts.push(
        {
          api: 'webgl1',
          contextName,
          antialias: true,
          attrs: {
            alpha: true,
            antialias: true,
            depth: true,
            stencil: false,
            premultipliedAlpha: true,
            failIfMajorPerformanceCaveat: false,
          },
        },
        {
          api: 'webgl1',
          contextName,
          antialias: false,
          attrs: {
            alpha: true,
            antialias: false,
            depth: true,
            stencil: false,
            premultipliedAlpha: true,
            failIfMajorPerformanceCaveat: false,
          },
        },
        {
          api: 'webgl1',
          contextName,
          antialias: false,
          attrs: { alpha: true, antialias: false },
        },
      );
    }
  }

  const errors: string[] = [];
  for (const attempt of attempts) {
    let gl: WebGLRenderingContext | WebGL2RenderingContext | null = null;
    try {
      gl = canvas.getContext(attempt.contextName, attempt.attrs) as
        | WebGLRenderingContext
        | WebGL2RenderingContext
        | null;
    } catch (err) {
      errors.push(`${attempt.contextName}(aa=${attempt.antialias}): ${String(err)}`);
      continue;
    }
    if (!gl || gl.isContextLost()) {
      errors.push(`${attempt.contextName}(aa=${attempt.antialias}): null`);
      continue;
    }

    try {
      const renderer = new THREE.WebGLRenderer({
        canvas,
        context: gl as WebGLRenderingContext,
        antialias: attempt.antialias,
        alpha: true,
        depth: true,
        stencil: false,
        premultipliedAlpha: true,
        powerPreference: 'low-power',
      });
      let glVer = 'unknown';
      let glRen = 'unknown';
      try {
        glVer = String(gl.getParameter(gl.VERSION) || 'unknown');
        glRen = String(gl.getParameter(gl.RENDERER) || 'unknown');
      } catch {
        // Ignore restricted GL parameter reads
      }
      console.info(
        `[MoyuBox-3D] initialized: api=${attempt.api} aa=${attempt.antialias} rev=${THREE.REVISION} version=${glVer} renderer=${glRen}`,
      );
      return renderer;
    } catch (err) {
      errors.push(`${attempt.contextName}(aa=${attempt.antialias}) renderer: ${String(err)}`);
    }
  }

  throw new Error(`WebGL unavailable (${errors.slice(0, 6).join('; ')})`);
}

/**
 * Original KuroCat 3D Engine:
 * Sculpted directly from KuroCat's iconic continuous BODY_SLICES mochi-pear silhouette
 * (NO KeyCat white sticker rim, NO bobblehead neck seam, NO tall KeyCat ears, NO wired mouse).
 */
export class KuroCatEngine3D {
  public showKeyBubbles = true;
  public privacyMode = false;

  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly desk: KeyboardAndMouse3D;
  private readonly furSystem = new FurShaderSystem();
  private readonly studioToyMats: StudioToyMaterial[] = [];
  private readonly director = new AnimDirector3D();

  private registerToyMat(opts: StudioToyMaterialOptions): StudioToyMaterial {
    const m = createStudioToyMaterial(opts);
    this.studioToyMats.push(m);
    return m;
  }

  private readonly catRoot = new THREE.Group();
  private readonly homePos = new THREE.Vector3(0.02, 0, -0.02);
  private readonly capGeoStart = createCapGeometry(0);
  private readonly capGeoEnd = createCapGeometry(1);
  private bodyGeo: THREE.LatheGeometry;
  private earGeo: THREE.BufferGeometry;
  private disposed = false;
  private readonly bodyMesh: THREE.Mesh;
  private outlineSamplePts: THREE.Vector3[] = [];
  private currentContour: CatContourResolved = resolveCatContour(null);
  private lastContourKey = '';
  private tailFluffy = false;
  private earMountX = 0.295;
  private earMountY = 0.255;
  private earBaseTilt = 0.06;
  private earBaseScale = 1.0;
  private eyePatchRx = EYE_MAX_RX;
  private eyePatchRy = EYE_MAX_RY;
  private noseBaseY = -0.042;
  private mouthEnabled = true;
  private whiskerMesh!: THREE.Mesh;
  private eyebrowMesh!: THREE.Mesh;
  private noseMesh!: THREE.Mesh;
  private philtrumTube!: TaperTube3D;
  private mouthTube!: TaperTube3D;
  private blepMesh!: THREE.Mesh;
  private readonly eyebrowMat = this.registerToyMat({
    color: '#4a3d35',
    roughness: 0.54,
    clearcoat: 0.14,
    rimStrength: 0.16,
    depthTest: true,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  private readonly blepMat = this.registerToyMat({
    color: '#f489a0',
    roughness: 0.24,
    clearcoat: 0.68,
    sssColor: '#ff90aa',
    sssStrength: 0.28,
    rimStrength: 0.20,
    depthTest: true,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  private readonly yawnGroup = new THREE.Group();
  private readonly yowlGroup = new THREE.Group();
  private readonly lickTongueMesh!: THREE.Mesh;
  private readonly catShadow!: THREE.Mesh;
  private readonly hindPaws: Array<{ mesh: THREE.Mesh; baseX: number; baseY: number; baseZ: number }> = [];
  private readonly tailHitMeshes: THREE.Object3D[] = [];

  // Head mount tracks exact head pivot inside the continuous one-piece body mesh
  private readonly headMount = new THREE.Group();
  private readonly headsetGroup = new THREE.Group();
  private readonly headsetShaderMats: THREE.ShaderMaterial[] = [];
  private readonly headsetLedMat = this.registerToyMat({
    color: '#d4f53d',
    roughness: 0.16,
    clearcoat: 0.78,
    selfLit: 0.84,
    rimColor: '#ffffff',
    rimStrength: 0.35,
  });
  private readonly headsetMicLedMat = this.registerToyMat({
    color: '#52f7d4',
    roughness: 0.16,
    clearcoat: 0.78,
    selfLit: 0.84,
    rimColor: '#ffffff',
    rimStrength: 0.35,
  });
  private readonly sHeadset = new Spring1D(0, 5.4, 0.70);
  private headsetOn = false;
  private readonly capybaraTangerine = new CapybaraTangerine3D();
  private isCapybara = false;
  private readonly caodiniuRig = new CaodiniuRig3D();
  private isCaodiniu = false;
  private pawGeoPlush!: THREE.BufferGeometry;
  private pawGeoHoof!: THREE.BufferGeometry;
  private cowSighSlump = 0;
  private cowSighFurrow = 0;
  private cowGlareFurrow = 0;
  private cowGlareAsym = 0;
  private cowGlareGazeX = 0;
  private cowGlareYaw = 0;
  private cowRuminateAmt = 0;
  private cowRuminateShiftX = 0;
  private capyChewAmt = 0;
  private capyChewPuff = 0;
  private capyEarFlutterL = 0;
  private capyEarFlutterR = 0;
  private nextOnsenSteamAt = 0;
  public onCameraBoundsChanged: (() => void) | null = null;
  private readonly sleepMaskGroup = new THREE.Group();
  private readonly sleepMaskStyleGroups = new Map<MoyuSleepMaskStyle, THREE.Group>();
  private readonly sleepMaskStyleRigs = new Map<MoyuSleepMaskStyle, SleepMaskStyleRig>();
  private sleepMaskBodyGeo: THREE.BufferGeometry | null = null;
  private moyuSleepMaskStyle: MoyuSleepMaskStyle = 'classic';
  private moyuActive = false;
  private readonly monologueDirector = new PetMonologueDirector({
    fast: import.meta.env.DEV || (typeof window !== 'undefined' && window.location.hostname === 'localhost'),
  });
  private lastEmittedMonologueKey = '';
  private monologueSuppressed = false;
  private readonly skitDirector = new MoyuSkitDirector(
    import.meta.env.DEV,
    undefined,
    () => this.monologueDirector.drawDreamLine(),
  );
  private skitPeek = 0;
  private skitLook = 0;
  private skitSip = 0;
  private skitSipGrip = 0;
  private skitSipActive = false;
  private skitSipTilt = 0;
  private skitSatisfy = 0;
  private skitSuppressZzz = false;
  private skitDream: string | null = null;
  private skitPeekMonologueFired = false;
  private skitSipMonologueFired = false;
  public onMoyuDream: ((text: string | null) => void) | null = null;
  public onPetMonologue: ((payload: PetMonologuePayload | null) => void) | null = null;
  private sleepMaskAmt = 0;
  private coffeeCupAmt = 0;
  private coffeeSteamAmt = 0;
  private piggyBankAmt = 0;
  private todoStandAmt = 0;
  private moyuWantSleepMask = false;
  private moyuWantCoffeeCup = false;
  private moyuWantCoffeeSteaming = false;
  private moyuPiggyState: MoyuPiggyDisplayState | null = null;
  private moyuTodoState: MoyuTodoDisplayState | null = null;
  private moyuHoveredProp: MoyuDeskPropId | null = null;
  private piggyHoverAmt = 0;
  private coffeeHoverAmt = 0;
  private todoHoverAmt = 0;
  private bothRightCamAmt = 0;
  private readonly sPiggyBounce = new Spring1D(0, 5.8, 0.42);
  private readonly sCoffeeBounce = new Spring1D(0, 5.8, 0.44);
  private readonly sTodoBounce = new Spring1D(0, 6.2, 0.40);
  private lastMoyuPropsVisKey = '';
  private moyuWantCollarOverride = false;
  private moyuCollarText = '摸鱼中';
  private moyuForcedIdle = false;
  private nextMoyuSteamAt = 0;
  private readonly tmpCoffeeTop = new THREE.Vector3();
  private readonly tmpPiggySlot = new THREE.Vector3();
  private readonly tmpTodoTop = new THREE.Vector3();
  private readonly tmpSipPawTarget = new THREE.Vector3();
  private readonly tmpSipNormal = new THREE.Vector3();
  private readonly tmpSipWristDir = new THREE.Vector3();
  private readonly tmpSipWristEnd = new THREE.Vector3();
  private lastMoyuSkitDatasetKey = '';
  private readonly moyuFxList: MoyuFx3D[] = [];
  private userNameTagConfig: CatNameTagConfig;
  private readonly collarGroup = new THREE.Group();
  private readonly collarMat: StudioToyMaterial;
  private readonly bellGroup = new THREE.Group();
  private readonly collarY = 1.32;
  private readonly collarR: number;
  private readonly nameTag3d: CatNameTag3D;

  private readonly ears: Array<{ group: THREE.Group; mesh: THREE.Mesh; s: -1 | 1; tilt: number }> = [];
  private readonly eyes: Array<{
    s: -1 | 1;
    mesh: THREE.Mesh;
    mat: THREE.ShaderMaterial;
    closedArc: THREE.Mesh;
    closedArcTube: TaperTube3D;
    squintSlit: THREE.Mesh;
    squintSlitTube: TaperTube3D;
    happyArc: THREE.Mesh;
    happyArcTube: TaperTube3D;
    blush: THREE.Mesh;
  }> = [];
  private readonly faceGroup = new THREE.Group();

  // Shared materials updated on skin switch
  private readonly pawMat: THREE.ShaderMaterial;
  private readonly toeMat = this.registerToyMat({
    color: '#343640',
    roughness: 0.68,
    rimStrength: 0.10,
    depthTest: true,
  });
  private readonly toeBeanMat = this.registerToyMat({
    color: '#f4a0b2',
    roughness: 0.28,
    clearcoat: 0.56,
    sssColor: '#ff96b0',
    sssStrength: 0.32,
    rimStrength: 0.18,
    depthTest: true,
  });
  private readonly lidArcMat = this.registerToyMat({
    color: '#d4f044',
    roughness: 0.36,
    clearcoat: 0.30,
    rimStrength: 0.20,
    depthTest: true,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  private readonly squintMat = this.registerToyMat({
    color: '#d4f044',
    roughness: 0.36,
    clearcoat: 0.30,
    rimStrength: 0.20,
    depthTest: true,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  private readonly whiskerMat = this.registerToyMat({
    color: '#d4d8e0',
    roughness: 0.45,
    clearcoat: 0.22,
    transparent: true,
    opacity: 0.62,
    depthTest: true,
    depthWrite: false,
  });
  private readonly noseMat = this.registerToyMat({
    color: '#ee8e9e',
    roughness: 0.18,
    clearcoat: 0.90,
    sssColor: '#ff95aa',
    sssStrength: 0.22,
    rimStrength: 0.30,
    depthTest: true,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  private readonly mouthMat = this.registerToyMat({
    color: '#5c524c',
    roughness: 0.50,
    clearcoat: 0.16,
    rimStrength: 0.14,
    depthTest: true,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  private readonly blushMat = new THREE.MeshBasicMaterial({
    color: '#f4889e',
    map: makeBlushTexture(),
    transparent: true,
    opacity: 0,
    depthTest: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  private readonly tuckLineMat = new THREE.MeshBasicMaterial({
    color: '#aeb4c0',
    transparent: true,
    opacity: 0.36,
    depthTest: true,
    depthWrite: false,
  });

  // Articulated sleek arms & graceful tail
  private readonly arms: Array<{
    s: -1 | 1;
    limb: SimpleLimb3D;
    paw: THREE.Mesh;
    tuckArc: THREE.Mesh;
    shoulderLocal: THREE.Vector3;
    shoulder: THREE.Vector3;
    c1: THREE.Vector3;
    c2: THREE.Vector3;
    hand: THREE.Vector3;
  }> = [];
  private readonly tailLimb: SimpleLimb3D;
  private readonly tailCurve: THREE.CatmullRomCurve3;
  // Sleek graceful KuroCat tail curving smoothly out to the right & gently curling up at tip
  private readonly tailRestPts = [
    new THREE.Vector3(0.56, 0.24, -0.14),
    new THREE.Vector3(0.84, 0.16, -0.18),
    new THREE.Vector3(1.10, 0.24, -0.20),
    new THREE.Vector3(1.26, 0.42, -0.18),
    new THREE.Vector3(1.36, 0.56, -0.16),
    new THREE.Vector3(1.48, 0.62, -0.14),
  ];
  private readonly tailSleepPts = [
    new THREE.Vector3(0.56, 0.12, -0.14),
    new THREE.Vector3(0.96, 0.10, 0.02),
    new THREE.Vector3(1.14, 0.10, 0.30),
    new THREE.Vector3(1.04, 0.10, 0.58),
    new THREE.Vector3(0.82, 0.10, 0.72),
    new THREE.Vector3(0.56, 0.10, 0.76),
  ];
  private readonly tailThumpPts = [
    new THREE.Vector3(0.56, 0.24, -0.14),
    new THREE.Vector3(0.84, 0.12, -0.12),
    new THREE.Vector3(1.08, 0.06, -0.02),
    new THREE.Vector3(1.26, 0.05, 0.10),
    new THREE.Vector3(1.42, 0.05, 0.18),
    new THREE.Vector3(1.56, 0.06, 0.22),
  ];
  private readonly tailStretchPts = [
    new THREE.Vector3(0.54, 0.28, -0.16),
    new THREE.Vector3(0.76, 0.56, -0.24),
    new THREE.Vector3(0.92, 0.92, -0.28),
    new THREE.Vector3(0.98, 1.24, -0.26),
    new THREE.Vector3(0.90, 1.46, -0.20),
    new THREE.Vector3(0.76, 1.54, -0.14),
  ];
  private readonly tailScruffPts = [
    new THREE.Vector3(0.50, 0.14, -0.16),
    new THREE.Vector3(0.68, -0.06, -0.18),
    new THREE.Vector3(0.78, -0.26, -0.16),
    new THREE.Vector3(0.82, -0.44, -0.12),
    new THREE.Vector3(0.76, -0.56, -0.06),
    new THREE.Vector3(0.66, -0.62, 0.0),
  ];
  private readonly tailRecoilPts = [
    new THREE.Vector3(0.52, 0.16, -0.12),
    new THREE.Vector3(0.68, 0.12, 0.04),
    new THREE.Vector3(0.72, 0.10, 0.22),
    new THREE.Vector3(0.62, 0.10, 0.36),
    new THREE.Vector3(0.46, 0.10, 0.42),
    new THREE.Vector3(0.32, 0.10, 0.42),
  ];

  private readonly angerSprite: THREE.Sprite;
  private readonly dizzyStars: THREE.Sprite[] = [];
  private readonly popups: Popup3D[] = [];
  private readonly fxList: Fx3D[] = [];
  private readonly petMeshes: THREE.Object3D[] = [];
  private readonly raycaster = new THREE.Raycaster();

  // 240Hz Springs
  private readonly sShift = new Spring1D(0, 1.85, 0.72);
  private readonly sHunch = new Spring1D(0, 1.75, 0.78);
  private readonly sSquash = new Spring1D(0, 2.3, 0.54);
  private readonly sYaw = new Spring1D(0, 2.8, 0.72);
  private readonly sPitch = new Spring1D(-0.04, 2.6, 0.70);
  private readonly sRoll = new Spring1D(0, 2.4, 0.62);
  private readonly sGazeX = new Spring1D(0, 9.2, 0.94);
  private readonly sGazeY = new Spring1D(0, 9.2, 0.94);
  private readonly sEars = new Spring1D(0, 5.2, 0.36);
  private readonly sCross = new Spring1D(0, 1.8, 0.88);
  private readonly sCurious = new Spring1D(0, 3.6, 0.74);
  private readonly sDeskHop = new Spring1D(0, 9.2, 0.34);
  private readonly sScruff = new Spring1D(0, 5.0, 0.72);
  private readonly sScruffSwing = new Spring1D(0, 2.9, 0.24);
  private readonly sTailRecoil = new Spring1D(0, 7.6, 0.42);
  private readonly sPeek = new Spring1D(0, 4.4, 0.72);
  private readonly sPeekHover = new Spring1D(0, 5.8, 0.74);

  // Turntable 360° orbit camera springs (0 = iconic KuroCat elevated front angle)
  private orbitAzimuthTarget = 0;
  private orbitElevTarget = 24.5;
  private readonly sOrbitAz = new Spring1D(0, 4.2, 0.86);
  private readonly sOrbitEl = new Spring1D(24.5, 4.2, 0.86);
  private readonly camAnchor = new THREE.Vector3(0.06, 0.82, 0.36);

  // State machine
  private currentSkin: CatSkinConfig | null = null;
  private privacyTypingAt = -Infinity;
  private currentPalette: FurPalette3D | null = null;
  private renderStyle: RenderStyle3D = '3d';
  private collarId: CollarColorId = 'none';
  private chromaKeyBg: string | null = null;
  private embedded = false;
  private readonly nativeWindowScaleHandled: boolean;
  private renderScale = 1.0;
  private tailKeyMode: TailKeyMode = 'smart';
  private tailKeyIdSet = new Set<string>(DEFAULT_TAIL_KEY_IDS);
  private bend = { x: 0, z: 0, squash: 0, bellySwell: 0 };
  private headRot = { pitch: -0.04, yaw: 0, roll: 0 };

  private paws: { L: PawTrack3D; R: PawTrack3D };
  private tailTap = {
    keyId: null as string | null,
    t0: -100,
    dur: 0.17,
    from: 0,
    down: false,
    landAt: -100,
    reach: 0,
    hover: 0.12,
    tip: new THREE.Vector3(),
  };

  private rafId: number | null = null;
  private idleTimer: number | null = null;
  private isIdlePacing = false;
  private lastFrameMs = 0;
  private nextActiveFrameMs = 0;
  private directRafMs: number | null = null;
  private refreshMs = 1000 / 60;
  private gameActive = false;
  private lastCamKey = '';
  private elapsed = 0;
  private lastInput = 0;
  private lastKey = -100;
  private lastMouse = -100;
  private lastMouseNX = 0.5;
  private lastMouseNY = 0.5;
  private hasGlobalScreenCursor = false;
  private eyeGazeMode: 'screen' | 'window' = 'window';
  private cursorOverCat = false;
  private lastCursorRelX = 0.49;
  private lastCursorRelY = 0.37;
  private leftMouseDown = false;
  private rightMouseDown = false;
  private cursorNdc = new THREE.Vector2(0, 0);
  private cursorActiveAt = -100;
  private screenGazeAnchor: ScreenGazeAnchorPoint | null = null;
  private pointerSamples: Array<{ t: number; dist: number }> = [];
  private lastSampleX: number | null = null;
  private lastSampleY: number | null = null;
  private lastSampleT = -100;

  private petting = false;
  private petUntil = -100;
  private petX = 0;
  private rub = 0;
  private petStrokePrevX: number | null = null;
  private petStrokePrevY: number | null = null;
  private petStrokeDirX = 0;
  private petStrokeDirY = 0;
  private petStrokeTravel = 0;
  private petStrokeCount = 0;
  private petStrokeLastT = -100;
  private squintAmt = 0;
  private asleep = false;
  private sleepAmt = 0;
  private wakeAt = -100;
  private nextZ = 0;
  private privacyClose = 0;

  private strokes: number[] = [];
  private excite = 0;
  private tailPhase = 0;
  private annoy = 0;
  private lastPoke = -100;
  private isCross = false;
  private crossSince = -100;
  private crossHuffDir: -1 | 1 = -1;
  private thumpPhase = 0;
  private thumpLift = 0;
  private thumpLash = 0;
  private lastSlam = -100;
  private curiousUntil = -100;
  private idleAct: IdleAct3D | null = null;
  private nextIdleAct = 4.5;

  // Rich idle vignettes + interactive states (3D parity with 2D!)
  private dozeLidClose = 0;
  private dozeNod = 0;
  private dozeJoltFired = false;
  private yawnAmt = 0;
  private stretchAmt = 0;
  private groomAmt = 0;
  private groomLickAmt = 0;
  private groomEarPressL = 0;
  private groomEarPressR = 0;
  private groomSparkleFired = false;
  private kneadAmt = 0;
  private kneadPhase = 0;
  private hadHeartyPet = false;
  private petEndedAt = -100;
  private yawnDoneThisIdle = false;
  private dozeDoneThisIdle = false;

  private isDragging = false;
  private scruffDemoUntil = -100;
  private scruffAmt = 0;
  private scruffSwing = 0;
  private scruffDragVelX = 0;
  private dizzyUntil = -100;
  private dizzyAmt = 0;
  private dizzyPhase = 0;
  private dizzyWobblePhase = 0;
  private dizzyStarPhase = 0;
  private lastDizzySfxAt = -100;
  private scruffShakeXDir: -1 | 0 | 1 = 0;
  private scruffShakeXOpp = 0;
  private scruffShakeXTimes: number[] = [];
  private scruffShakeYDir: -1 | 0 | 1 = 0;
  private scruffShakeYOpp = 0;
  private scruffShakeYTimes: number[] = [];
  private scruffShakeLastAt = -100;
  private boopStartAt = -100;
  private boopUntil = -100;
  private boopAmt = 0;
  private boopCrossEye = 0;
  private boopSneezeFired = false;
  private boopShake = 0;
  private chinUntil = -100;
  private chinAmt = 0;
  private nextHeartAt = 0;
  private tailRecoil = 0;
  private tailGlanceUntil = -100;
  private tailGlanceAmt = 0;
  private tailPokeTimes: number[] = [];
  private tailLastPokeCurve: THREE.CatmullRomCurve3 | null = null;
  private tailLastPokeAt = -100;
  private tailYowlStartAt = -100;
  private tailYowlAmt = 0;
  private tailYowlWidth = 1;

  // Screen-edge peek mode (cat hides desk & lower torso off-edge, peeking ONLY its head & gripping paws!)
  private peekEdge: PeekEdge = 'none';
  private peekPreviewEdge: PeekEdge = 'none';
  private peekVisualEdge: 'left' | 'right' = 'left';
  private peekAmt = 0;
  private peekHover = 0;
  private peekHoveredNow = false;

  private readonly tmpV1 = new THREE.Vector3();
  private readonly tmpV2 = new THREE.Vector3();
  private readonly tmpV3 = new THREE.Vector3();
  private readonly tmpVec2 = new THREE.Vector2();
  private readonly tmpTailAttached = new THREE.Vector3();
  private readonly tmpTailLoose = new THREE.Vector3();
  private readonly tmpTailScratch = new THREE.Vector3();
  private readonly tmpTailPath = [
    new THREE.Vector3(),
    new THREE.Vector3(),
    new THREE.Vector3(),
    new THREE.Vector3(),
  ];
  private readonly tmpPawLocal = new THREE.Vector3();
  private readonly tmpPawQuatBase = new THREE.Quaternion();
  private readonly tmpPawQuatPriv = new THREE.Quaternion();
  private readonly tmpPawEuler = new THREE.Euler();
  private readonly tmpArmOff = new THREE.Vector3();
  private readonly tmpArmShadowL = new THREE.Vector4(-0.42, 0.45, 0.48, 0);
  private readonly tmpArmShadowR = new THREE.Vector4(0.42, 0.45, 0.48, 0);
  private readonly tmpFxPos = new THREE.Vector3();
  private readonly tmpMat4 = new THREE.Matrix4();
  private readonly tmpPeekC1 = new THREE.Vector3();
  private readonly tmpPeekC2 = new THREE.Vector3();
  private readonly tmpGpL = new THREE.Vector3();
  private readonly tmpGpR = new THREE.Vector3();
  private readonly tmpGpTail = new THREE.Vector3();
  private readonly gpTailTipSmooth = new THREE.Vector3();
  private gpTailReach = 0;
  private gpTailHasPos = false;
  private lastGamepadInput = -100;
  private gpLastButtons = 0;
  private gpLastLtActive = false;
  private gpLastRtActive = false;
  private gpStickX = 0;
  private gpStickY = 0;
  private gpInputLive = false;
  private fpsCap = 0;
  private sleepTrimSent = false;
  // External 3D fishing mode: while set, the desktop fishing controller owns rendering & input (#v5.1.9)
  private externalRenderHook: ((dt: number) => void) | null = null;
  private crownGroup: THREE.Group | null = null;
  private crownLoading = false;
  private crownVisible = false;
  // ---- Rest-time knitting & wearable Santa Hat (v5.2.0) ----
  private knittingProps3d: KnittingProps3D | null = null;
  private santaHat3d: WearableSantaHat3D | null = null;
  private knittingPersisted: KnittingPersistedState = { ...DEFAULT_KNITTING_PERSISTED };
  private knittingActive = false;
  private knittingSessionSec = 0;
  private knittingFinishedThisIdle = false;
  private knittingTimeScale = 1;
  private knittingMaxSessionSec = KNITTING_MAX_SESSION_SECONDS;
  private knittingLastEmitMs = 0;
  private knitAmt = 0;
  private knitPhase = 0;
  private knitGlanceAmt = 0;
  private knitNextGlanceAt = 11.5;
  private knitGlanceUntil = -100;
  private santaHatPopUntil = -100;
  private readonly knitStitchCenter = new THREE.Vector3();
  private readonly knitYarnHome = new THREE.Vector3();
  private readonly knitYarnCtrl = new THREE.Vector3();
  public onKnittingChange:
    | ((snap: KnittingSnapshot, reason: 'start' | 'progress' | 'stop' | 'unlocked' | 'hat') => void)
    | null = null;
  public onDeepSleep: (() => void) | null = null;
  public onInteractionSync: ((ev: PetInteractionEvent) => void) | null = null;
  public onTreatUpdate: ((status: TreatStatusSnapshot) => void) | null = null;

  // Interactive "喂猫条" (Churu squeeze-tube treat) 3D prop & 5-phase state machine
  private treatGroup = new THREE.Group();
  private treatPropBuilt = false;
  private treatBodyMesh!: THREE.Mesh;
  private treatNozzleMesh!: THREE.Mesh;
  private treatRolledMesh!: THREE.Mesh;
  private treatPureeMesh!: THREE.Mesh;
  private treatBodyMat!: THREE.ShaderMaterial;
  private treatPureeMat!: THREE.ShaderMaterial;
  private readonly treatPouchTexCache = new Map<TreatFlavor, THREE.CanvasTexture>();
  private readonly treatPureeTexCache = new Map<TreatFlavor, THREE.CanvasTexture>();
  private treatActive = false;
  private treatFlavor: TreatFlavor = 'tuna';
  private treatPhase: TreatPhase = 'idle';
  private treatAmount = 1.0;
  private treatFedCount = 0;
  private treatAutoDemo = false;
  private treatAutoStartMs = 0;
  private treatSqueezing = false;
  private treatHasPointer = false;
  private treatPointerClientX = 0;
  private treatPointerClientY = 0;
  private treatNearTime = 0;
  private treatSwatUntil = -100;
  private treatSwatSide: -1 | 1 = 1;
  private treatAfterglowUntil = -100;
  private treatLickAmt = 0;
  private treatHugAmt = 0;
  private treatBlissAmt = 0;
  private treatImpatientAmt = 0;
  private treatPopScale = 0;
  private treatLickPhase = 0;
  private treatPawBouncePhase = 0;
  private treatSniffPhase = 0;
  private treatLastLickCycle = 0;
  private treatNextHeartAt = 0;
  private treatLastEmitMs = 0;
  private readonly treatPos = new THREE.Vector3(0.65, 1.32, 0.56);
  private readonly treatGoalPos = new THREE.Vector3(0.65, 1.32, 0.56);
  private readonly treatMouthWorld = new THREE.Vector3(0, 1.36, 0.25);
  private readonly treatDirVec = new THREE.Vector3(0.86, -0.42, 0.24).normalize();
  private readonly treatGripL = new THREE.Vector3();
  private readonly treatGripR = new THREE.Vector3();
  private readonly treatPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.56);
  private readonly treatHit = new THREE.Vector3();
  private readonly treatNdc = new THREE.Vector2();
  private readonly treatQuat = new THREE.Quaternion();
  private readonly treatXAxis = new THREE.Vector3(1, 0, 0);
  private readonly desktopStage?: HandoverStage;
  private readonly viewportSize = new THREE.Vector2();
  private film: {
    player: CastHandover;
    previous: CatSkinConfig;
    nextSkin: CatSkinConfig;
    visible: boolean;
    yowled: boolean;
  } | null = null;
  private handoverCoalesceTimer: number | null = null;
  private pendingHandoverFrom: CatSkinConfig | null = null;
  private pendingHandoverTarget: CatSkinConfig | null = null;
  private readonly handleContextRestored = (): void => {
    this.applyChromaKeyState();
    this.wakeRendering();
  };

  constructor(canvas: HTMLCanvasElement, options?: { embedded?: boolean; stageHost?: HandoverStageHost; nativeWindowScaleHandled?: boolean }) {
    this.canvas = canvas;
    this.embedded = Boolean(options?.embedded);
    this.nativeWindowScaleHandled = Boolean(options?.nativeWindowScaleHandled);
    if (!this.embedded && options?.stageHost) {
      this.desktopStage = new HandoverStage(options.stageHost, canvas, () => {
        if (!this.disposed) this.resize();
      });
    }
    this.renderer = createResilientWebGLRenderer(canvas);
    this.renderer.setPixelRatio(Math.min(2.0, window.devicePixelRatio || 1));
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.camera = new THREE.PerspectiveCamera(22, 1.35, 0.1, 100);
    this.desk = new KeyboardAndMouse3D(this.scene);
    this.desk.setGamepadHome(this.homePos.x, this.homePos.z + 0.98);
    this.pawMat = this.furSystem.createMaterial('PAW');

    // 1) Sculpted Chibi Designer-Toy Silhouette (cheek pillows, muzzle pads, eye sockets & plump torso)
    this.catRoot.position.copy(this.homePos);
    this.catRoot.scale.setScalar(0.90);
    this.scene.add(this.catRoot);

    // Soft studio contact shadow underneath the plush sitting body
    this.catShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.15, 1.75),
      new THREE.MeshBasicMaterial({
        map: makeSoftShadowTex(),
        transparent: true,
        depthWrite: false,
        opacity: 0.78,
      }),
    );
    this.catShadow.rotation.x = -Math.PI / 2;
    this.catShadow.position.set(0, 0.003, 0.02);
    this.catRoot.add(this.catShadow);

    this.bodyGeo = this.buildSculptedBodyGeometry(this.currentContour);

    this.bodyMesh = new THREE.Mesh(this.bodyGeo, this.furSystem.createMaterial('CAT_BODY'));
    this.bodyMesh.frustumCulled = false;
    this.catRoot.add(this.bodyMesh);
    this.petMeshes.push(this.bodyMesh);

    // 2) Subtle Grounded Side Hind Paws with Underside Toe Beans (peek cleanly when scruffed!)
    const pawGeo = this.makePlushPawGeo();
    this.pawGeoPlush = pawGeo;
    this.pawGeoHoof = this.makeCowHoofGeo();
    const toeBeanGeo = this.makeToeBeanPadGeo();
    for (const s of [-1, 1] as const) {
      const hp = new THREE.Mesh(pawGeo, this.pawMat);
      hp.scale.set(0.185, 0.11, 0.165);
      const hBeans = new THREE.Mesh(toeBeanGeo, this.toeBeanMat);
      hBeans.renderOrder = 19;
      hp.add(hBeans);
      const bx = s * 0.56;
      const by = 0.065;
      const bz = 0.34;
      hp.position.set(bx, by, bz);
      hp.rotation.y = s * 0.24;
      this.catRoot.add(hp);
      this.hindPaws.push({ mesh: hp, baseX: bx, baseY: by, baseZ: bz });
    }

    // 3) Optional 3D Collar + Brushed Champagne Gold Swinging Bell
    this.collarR = this.radiusAtY(this.collarY);
    const COLLAR_LIFT = 0.055;
    this.collarMat = this.registerToyMat({
      color: '#d9483b',
      roughness: 0.44,
      clearcoat: 0.22,
      velvet: 0.20,
      rimStrength: 0.22,
      towardEyeLift: COLLAR_LIFT,
    });
    const bellMat = this.registerToyMat({
      color: '#f0c14b',
      metalness: 0.84,
      roughness: 0.22,
      clearcoat: 0.65,
      rimColor: '#fff5d1',
      rimStrength: 0.36,
      towardEyeLift: COLLAR_LIFT,
    });
    const band = createCleanLimb(this.collarGroup, {
      segments: 38,
      radial: 8,
      fill: this.collarMat,
      capGeoStart: this.capGeoStart,
      capGeoEnd: this.capGeoEnd,
      order: 2,
    });
    band.update(
      (t, out) => {
        const a = mix(-1.35, 1.35, t);
        out.set(
          Math.sin(a) * (this.collarR + 0.012),
          0.012 * (1 - Math.cos(a)),
          Math.cos(a) * (this.collarR + 0.012) * Z_SCALE,
        );
      },
      (t) => 0.032 * (0.28 + 0.72 * smoothstep(0, 0.22, Math.min(t, 1 - t))),
    );
    {
      const RB = 0.068;
      const ball = new THREE.Mesh(new THREE.SphereGeometry(RB, 20, 14), bellMat);
      const slitMat = this.registerToyMat({
        color: '#251e16',
        roughness: 0.55,
        depthTest: false,
        towardEyeLift: COLLAR_LIFT + 0.01,
      });
      const glintMat = this.registerToyMat({
        color: '#fff8de',
        roughness: 0.15,
        selfLit: 0.75,
        transparent: true,
        opacity: 0.62,
        depthTest: false,
        depthWrite: false,
        towardEyeLift: COLLAR_LIFT + 0.01,
      });
      const loopMat = this.registerToyMat({
        color: '#7a633e',
        metalness: 0.65,
        roughness: 0.32,
        towardEyeLift: COLLAR_LIFT,
      });
      const slit = new THREE.Mesh(new THREE.PlaneGeometry(0.068, 0.012), slitMat);
      slit.position.set(0, -0.020, Math.sqrt(RB * RB - 0.02 * 0.02) + 0.002);
      slit.rotation.x = -0.33;
      const glint = new THREE.Mesh(new THREE.CircleGeometry(0.014, 12), glintMat);
      glint.position.set(-0.020, 0.022, Math.sqrt(RB * RB - 0.02 * 0.02 - 0.022 * 0.022) + 0.002);
      glint.rotation.set(-0.35, -0.35, 0);
      const loop = new THREE.Mesh(
        new THREE.TorusGeometry(0.019, 0.006, 8, 16),
        loopMat,
      );
      loop.position.y = RB + 0.009;
      const hang = new THREE.Group();
      hang.position.y = -(RB + 0.016);
      hang.add(ball, slit, glint, loop);
      this.bellGroup.add(hang);
      this.bellGroup.position.set(0, -0.012, (this.collarR + 0.044) * Z_SCALE);
    }
    this.collarGroup.add(this.bellGroup);
    this.collarGroup.visible = false;
    this.catRoot.add(this.collarGroup);

    // 3b) Optional Customizable 3D Cat Collar Name Tag
    this.nameTag3d = new CatNameTag3D(this.collarR);
    this.userNameTagConfig = this.nameTag3d.getConfig();
    this.catRoot.add(this.nameTag3d.collarTagRoot);

    // 4) Head Mount (tracks exact head center y=HEAD_CY inside continuous body mesh!)
    this.headMount.position.set(0, HEAD_CY, 0);
    this.catRoot.add(this.headMount);

    // 5) Compact Rounded KuroCat 3D Ears (snug, slightly upright triangular cat tips; dynamically reshaped per earShape!)
    this.earGeo = this.buildEarGeometry('cat');
    for (const s of [-1, 1] as const) {
      const g = new THREE.Group();
      g.position.set(s * 0.295, 0.255, -0.015);
      g.rotation.set(-0.06, 0, -s * 0.06);
      g.scale.set(1.0, 1.04, 1.0);
      const mesh = new THREE.Mesh(this.earGeo, this.furSystem.createMaterial('EAR', s));
      mesh.scale.set(1, 1, 0.56);
      g.add(mesh);
      this.headMount.add(g);
      this.ears.push({ group: g, mesh, s, tilt: 0.06 });
      this.petMeshes.push(mesh);
    }

    // 6) Curved Surface-Conforming KuroCat Eyes + Petting Lazy Slits + Closed Sleep Arcs + Soft Blush
    for (const s of [-1, 1] as const) {
      const lx = s * 0.232;
      const ly = 0.105; // headMount local -> world y = 1.665 (exact KuroCat eye line!)

      const eyeGeo = this.makeCurvedFacePatchGeo(lx, ly, EYE_MAX_RX, EYE_MAX_RY, 0.018, 22, 0.032);
      const eyeMat = createEyeShaderMaterial(s);
      const eyeMesh = new THREE.Mesh(eyeGeo, eyeMat);
      eyeMesh.renderOrder = 10;

      // Gentle U-shaped closed arc for sleep / password privacy / blink
      const closedArc = new TaperTube3D(18, 6, this.lidArcMat, 14);
      closedArc.update(
        (t, out) => {
          const x = lx + mix(-0.132, 0.132, t);
          const y = ly - 0.042 * Math.sin(t * Math.PI);
          out.set(x, y, this.surfaceZ(x, y) + 0.028);
        },
        (t) => 0.012 + 0.005 * Math.sin(t * Math.PI),
      );
      closedArc.mesh.visible = false;

      // Original KuroCat sleek thin lazy-slanted horizontal squint slits when petting!
      const squintSlit = new TaperTube3D(18, 6, this.squintMat, 14);
      squintSlit.update(
        (t, out) => {
          const x = lx + mix(-0.132, 0.132, t);
          const y = ly - 0.012 * Math.sin(t * Math.PI) - s * (t - 0.5) * 0.016;
          out.set(x, y, this.surfaceZ(x, y) + 0.028);
        },
        (t) => 0.011 + 0.004 * Math.sin(t * Math.PI),
      );
      squintSlit.mesh.visible = false;

      // Cozy upturned happy curved arc (◠) for yawn, stretch & chin-scratch bliss!
      const happyArc = new TaperTube3D(18, 6, this.lidArcMat, 14);
      happyArc.update(
        (t, out) => {
          const x = lx + mix(-0.128, 0.128, t);
          const y = ly - 0.014 + 0.050 * Math.sin(t * Math.PI);
          out.set(x, y, this.surfaceZ(x, y) + 0.028);
        },
        (t) => 0.012 + 0.005 * Math.sin(t * Math.PI),
      );
      happyArc.mesh.visible = false;

      const blushGeo = this.makeCurvedFacePatchGeo(lx + s * 0.06, ly - 0.155, 0.10, 0.056, 0.016, 8);
      const blush = new THREE.Mesh(blushGeo, this.blushMat);
      blush.renderOrder = 9;
      blush.visible = false;

      this.headMount.add(blush, eyeMesh, closedArc.mesh, squintSlit.mesh, happyArc.mesh);
      this.eyes.push({
        s,
        mesh: eyeMesh,
        mat: eyeMat,
        closedArc: closedArc.mesh,
        closedArcTube: closedArc,
        squintSlit: squintSlit.mesh,
        squintSlitTube: squintSlit,
        happyArc: happyArc.mesh,
        happyArcTube: happyArc,
        blush,
      });
    }

    // 7) Dainty Short KuroCat Cheek Whiskers + Optional Sculpted Eyebrows (1 static draw call each!)
    this.whiskerMesh = new THREE.Mesh(this.buildWhiskersGeometry(), this.whiskerMat);
    this.whiskerMesh.renderOrder = 12;
    this.eyebrowMesh = new THREE.Mesh(new THREE.BufferGeometry(), this.eyebrowMat);
    this.eyebrowMesh.renderOrder = 13;
    this.eyebrowMesh.visible = false;
    this.headMount.add(this.whiskerMesh, this.eyebrowMesh);

    // 8) Delicate 3D Nose, Sculpted Mouth & Optional Blep Tongue
    {
      const NY = -0.042;
      this.noseMesh = new THREE.Mesh(this.buildNoseGeometry('cat', 1.0), this.noseMat);
      this.noseMesh.position.set(0, NY, this.surfaceZ(0, NY) + 0.020);
      this.noseMesh.renderOrder = 12;

      this.philtrumTube = new TaperTube3D(8, 4, this.mouthMat, 12);
      this.mouthTube = new TaperTube3D(28, 5, this.mouthMat, 12);
      this.updateMouthTube('w', 1.0, NY, 0.0);

      const blepShape = new THREE.Shape();
      blepShape.moveTo(-0.024, 0.0);
      blepShape.bezierCurveTo(-0.028, -0.052, 0.028, -0.052, 0.024, 0.0);
      blepShape.closePath();
      this.blepMesh = new THREE.Mesh(new THREE.ShapeGeometry(blepShape, 10), this.blepMat);
      this.blepMesh.position.set(0, NY - 0.036, this.surfaceZ(0, NY - 0.046) + 0.022);
      this.blepMesh.renderOrder = 11;
      this.blepMesh.visible = false;

      this.faceGroup.add(this.noseMesh, this.philtrumTube.mesh, this.mouthTube.mesh, this.blepMesh);
      this.headMount.add(this.faceGroup);

      // 8a) Expressive 3D Yawn Mouth (cat "ω" upper lip anchored strictly BELOW nose + soft rounded jaw, tiny ivory fangs & nested pink tongue!)
      const yawnY = -0.092;
      const yawnZ =
        Math.max(
          this.surfaceZ(0, yawnY),
          this.surfaceZ(0.065, yawnY),
          this.surfaceZ(0, yawnY - 0.06),
        ) + 0.030;
      const yawnShape = new THREE.Shape();
      yawnShape.moveTo(0, -0.008);
      yawnShape.quadraticCurveTo(0.036, 0.005, 0.068, -0.014);
      yawnShape.bezierCurveTo(0.082, -0.048, 0.058, -0.104, 0, -0.104);
      yawnShape.bezierCurveTo(-0.058, -0.104, -0.082, -0.048, -0.068, -0.014);
      yawnShape.quadraticCurveTo(-0.036, 0.005, 0, -0.008);
      const yawnOuterMat = this.registerToyMat({
        color: '#6d2c3e',
        roughness: 0.85,
        velvet: 0.10,
        rimStrength: 0.08,
        depthTest: true,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      });
      const yawnOuter = new THREE.Mesh(new THREE.ShapeGeometry(yawnShape, 18), yawnOuterMat);
      yawnOuter.renderOrder = 15;

      const tongueShape = new THREE.Shape();
      tongueShape.moveTo(-0.046, -0.064);
      tongueShape.quadraticCurveTo(0, -0.045, 0.046, -0.064);
      tongueShape.bezierCurveTo(0.042, -0.097, -0.042, -0.097, -0.046, -0.064);
      const tongueToyMat = this.registerToyMat({
        color: '#ff9bb3',
        roughness: 0.24,
        clearcoat: 0.68,
        sssColor: '#ff8da8',
        sssStrength: 0.28,
        rimStrength: 0.16,
        depthTest: true,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      });
      const fangMat = this.registerToyMat({
        color: '#fffcf5',
        roughness: 0.20,
        clearcoat: 0.72,
        rimStrength: 0.18,
        depthTest: true,
        polygonOffset: true,
        polygonOffsetFactor: -5,
        polygonOffsetUnits: -5,
      });
      const fangShape = new THREE.Shape();
      fangShape.moveTo(-0.0085, 0.0);
      fangShape.quadraticCurveTo(0, -0.022, 0.0085, 0.0);
      fangShape.closePath();
      const fangGeo = new THREE.ShapeGeometry(fangShape, 6);
      const mkFangs = (xOff: number, yOff: number, order: number) => {
        const g = new THREE.Group();
        for (const s of [-1, 1] as const) {
          const f = new THREE.Mesh(fangGeo, fangMat);
          f.position.set(s * xOff, yOff, 0.005);
          f.renderOrder = order;
          g.add(f);
        }
        return g;
      };

      const yawnTongue = new THREE.Mesh(new THREE.ShapeGeometry(tongueShape, 14), tongueToyMat);
      yawnTongue.position.set(0, 0, 0.004);
      yawnTongue.renderOrder = 16;
      this.yawnGroup.add(yawnOuter, yawnTongue, mkFangs(0.036, -0.005, 17));
      this.yawnGroup.position.set(0, yawnY, yawnZ);
      this.yawnGroup.rotation.x = 0.14;
      this.yawnGroup.visible = false;
      this.headMount.add(this.yawnGroup);

      // 8b) Expressive 3D Cat Yowl Mouth ("老吴~" angry meow — plush feline "ω" upper muzzle lip, tapered rounded lower jaw, micro-fangs & nested pink tongue!)
      const yowlShape = new THREE.Shape();
      yowlShape.moveTo(0, -0.009);
      yowlShape.quadraticCurveTo(0.032, 0.004, 0.062, -0.014);
      yowlShape.bezierCurveTo(0.072, -0.044, 0.048, -0.094, 0, -0.094);
      yowlShape.bezierCurveTo(-0.048, -0.094, -0.072, -0.044, -0.062, -0.014);
      yowlShape.quadraticCurveTo(-0.032, 0.004, 0, -0.009);
      const yowlOuterMat = this.registerToyMat({
        color: '#632234',
        roughness: 0.85,
        velvet: 0.10,
        rimStrength: 0.08,
        depthTest: true,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      });
      const yowlOuter = new THREE.Mesh(new THREE.ShapeGeometry(yowlShape, 18), yowlOuterMat);
      yowlOuter.renderOrder = 16;

      const yowlTongueShape = new THREE.Shape();
      yowlTongueShape.moveTo(-0.039, -0.056);
      yowlTongueShape.quadraticCurveTo(0, -0.040, 0.039, -0.056);
      yowlTongueShape.bezierCurveTo(0.035, -0.088, -0.035, -0.088, -0.039, -0.056);
      const yowlTongue = new THREE.Mesh(new THREE.ShapeGeometry(yowlTongueShape, 14), tongueToyMat);
      yowlTongue.position.set(0, 0, 0.004);
      yowlTongue.renderOrder = 17;
      this.yowlGroup.add(yowlOuter, yowlTongue, mkFangs(0.032, -0.006, 18));
      this.yowlGroup.position.set(0, yawnY, yawnZ + 0.001);
      this.yowlGroup.rotation.x = 0.14;
      this.yowlGroup.visible = false;
      this.headMount.add(this.yowlGroup);

      this.lickTongueMesh = new THREE.Mesh(
        new THREE.CircleGeometry(0.040, 16),
        tongueToyMat,
      );
      this.lickTongueMesh.scale.set(0.88, 1.08, 1);
      this.lickTongueMesh.position.set(0, -0.112, this.surfaceZ(0, -0.112) + 0.032);
      this.lickTongueMesh.renderOrder = 16;
      this.lickTongueMesh.visible = false;
      this.headMount.add(this.lickTongueMesh);
    }

    // 8b) Sculpted 3D Gaming Headset (auto-equipped on PC game detection or manual toggle!)
    this.buildGamingHeadset();

    // 8c) Plush Velvet 3D Moyu Sleep Mask (mounted onto headMount contour!)
    this.buildMoyuSleepMask();

    // 9) Graceful Tapered 3D KuroCat Tail (ZERO white border!)
    this.tailCurve = new THREE.CatmullRomCurve3(
      this.tailRestPts.map((q) => q.clone()),
      false,
      'catmullrom',
      0.5,
    );
    this.tailLimb = createCleanLimb(this.scene, {
      segments: 28,
      radial: 14,
      fill: this.furSystem.createMaterial('TAIL'),
      capGeoStart: this.capGeoStart,
      capGeoEnd: this.capGeoEnd,
      capStart: false,
    });
    this.tailHitMeshes.push(this.tailLimb.fill.mesh, ...this.tailLimb.caps);

    // 10) Sleek Unified KuroCat Arms + Soft Sculpted Plush Paws (curved surface-conforming 3-toe clefts!)
    const toeCleftGeos: Array<{ geo: THREE.BufferGeometry }> = [];
    for (const sgn of [-1, 1] as const) {
      const cleft = new TaperTube3D(10, 5, this.toeMat, 21);
      cleft.update(
        (t, out) => {
          const theta = mix(0.42, 1.48, t); // sweeps cleanly over top-front curve of plush paw dome
          const x = sgn * 0.31;
          const rPlane = Math.sqrt(Math.max(0.04, 1 - x * x));
          const y = Math.cos(theta) * rPlane;
          const z = Math.sin(theta) * rPlane;
          out.set(x * (1 + 0.10 * z), (y < 0 ? y * 0.48 : y) + 0.015, z - 0.012);
        },
        (t) => 0.022 * Math.sin(t * Math.PI) + 0.006,
      );
      toeCleftGeos.push({ geo: cleft.mesh.geometry });
    }
    const mergedToesGeo = mergeStaticGeometries(toeCleftGeos);
    for (const g of toeCleftGeos) g.geo.dispose();

    for (const s of [-1, 1] as const) {
      const limb = createCleanLimb(this.scene, {
        segments: 16,
        radial: 10,
        fill: this.furSystem.createMaterial('ARM', s),
        capGeoStart: this.capGeoStart,
        capGeoEnd: this.capGeoEnd,
        order: 18,
      });
      const paw = new THREE.Mesh(pawGeo, this.pawMat);
      paw.renderOrder = 20;
      const toes = new THREE.Mesh(mergedToesGeo, this.toeMat);
      toes.renderOrder = 21;
      const beans = new THREE.Mesh(toeBeanGeo, this.toeBeanMat);
      beans.renderOrder = 21;
      paw.add(toes, beans);

      const tuckArc = new THREE.Mesh();
      tuckArc.visible = false;
      this.scene.add(paw);
      this.arms.push({
        s,
        limb,
        paw,
        tuckArc,
        // Cozy mid-lower plush flank shoulder (matches approved 2D 0.65/±43 proportions — shorter, cuter arms!)
        shoulderLocal: new THREE.Vector3(s * 0.54, 0.78, 0.22),
        shoulder: new THREE.Vector3(),
        c1: new THREE.Vector3(),
        c2: new THREE.Vector3(),
        hand: new THREE.Vector3(),
      });
    }

    const mkTrack = (side: -1 | 1): PawTrack3D => {
      const pos = new THREE.Vector3(side * 0.28, 0.34, 0.62);
      return {
        side,
        pos,
        from: pos.clone(),
        last: pos.clone(),
        spring: new Spring3D(pos, 3.6, 0.78),
        keyId: null,
        t0: -100,
        dur: 0.08,
        down: false,
        lastActive: -100,
        tuckWeight: 1,
      };
    };
    this.paws = { L: mkTrack(-1), R: mkTrack(1) };

    // 11) Comic anger mark 💢 sprite & orbiting golden dizzy stars ⭐ halo
    this.angerSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: getFxTexture('anger'), depthTest: false, transparent: true }),
    );
    this.angerSprite.renderOrder = 45;
    this.angerSprite.visible = false;
    this.scene.add(this.angerSprite);

    for (let i = 0; i < 3; i++) {
      const star = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: getFxTexture('dizzyStar'), depthTest: false, transparent: true }),
      );
      star.renderOrder = 46;
      star.visible = false;
      this.scene.add(star);
      this.dizzyStars.push(star);
    }

    // 12) Sculpted 3D Churu Squeeze-Tube Cat Treat ("喂猫条") — lazily built on first startTreatMode()
    // so idle startup never allocates 512x512 pouch / 128x128 puree / crimp textures or shaders!
    this.treatGroup.visible = false;

    this.canvas.addEventListener('webglcontextrestored', this.handleContextRestored);
    this.applyChromaKeyState();
    this.resize();
  }

  /**
   * Builds sculpted over-ear gaming headphones on `headMount`:
   * - Arched padded headband curves cleanly behind the cat's ears (zero ear clipping!)
   * - Plush memory-foam cushions hug the chubby cheeks with brushed-titanium yokes
   * - Luminous KuroCat-lime / cyan-RGB breathing LED rings + curved boom microphone
   */
  private buildGamingHeadset(): void {
    const shellMat = this.registerToyMat({
      color: '#242934',
      roughness: 0.34,
      clearcoat: 0.36,
      rimColor: '#9ab4de',
      rimStrength: 0.28,
    });
    const padMat = this.registerToyMat({
      color: '#384050',
      roughness: 0.68,
      velvet: 0.42,
      rimColor: '#7f8da6',
      rimStrength: 0.20,
    });
    const metalMat = this.registerToyMat({
      color: '#a9b6cc',
      metalness: 0.82,
      roughness: 0.26,
      clearcoat: 0.52,
      rimColor: '#eef5ff',
      rimStrength: 0.32,
    });
    const boomMat = this.registerToyMat({
      color: '#202530',
      roughness: 0.60,
      clearcoat: 0.14,
      rimColor: '#7889a6',
      rimStrength: 0.20,
    });

    // Collect static headset meshes by material and merge into 6 single draw calls (was 23 draw calls / 10.2k tris!)
    const shellParts: Array<{ geo: THREE.BufferGeometry; matrix?: THREE.Matrix4 }> = [];
    const padParts: Array<{ geo: THREE.BufferGeometry; matrix?: THREE.Matrix4 }> = [];
    const metalParts: Array<{ geo: THREE.BufferGeometry; matrix?: THREE.Matrix4 }> = [];
    const ledParts: Array<{ geo: THREE.BufferGeometry; matrix?: THREE.Matrix4 }> = [];
    const disposeLater: THREE.BufferGeometry[] = [];

    const makeLocalMat = (
      pos: [number, number, number],
      rot: [number, number, number],
      scl: [number, number, number],
    ) => {
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2]));
      m.compose(new THREE.Vector3(...pos), q, new THREE.Vector3(...scl));
      return m;
    };

    // 1) Main outer headband arch curving smoothly behind the upright cat ears!
    const archCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-0.675, 0.09, -0.015),
        new THREE.Vector3(-0.635, 0.33, -0.068),
        new THREE.Vector3(-0.36, 0.495, -0.106),
        new THREE.Vector3(0.0, 0.535, -0.114),
        new THREE.Vector3(0.36, 0.495, -0.106),
        new THREE.Vector3(0.635, 0.33, -0.068),
        new THREE.Vector3(0.675, 0.09, -0.015),
      ],
      false,
      'centripetal',
    );
    const bandGeo = new THREE.TubeGeometry(archCurve, 28, 0.046, 10, false);
    const bPos = bandGeo.attributes.position;
    for (let i = 0; i < bPos.count; i++) {
      const z = bPos.getZ(i);
      const y = bPos.getY(i);
      const crownW = smoothstep(0.18, 0.52, y);
      bPos.setZ(i, z - crownW * 0.012);
    }
    bandGeo.computeVertexNormals();
    shellParts.push({ geo: bandGeo });
    disposeLater.push(bandGeo);

    // Soft plush inner headband cushion under the crown
    const padPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 12; i++) {
      const u = mix(0.24, 0.76, i / 12);
      const p = archCurve.getPoint(u);
      padPts.push(new THREE.Vector3(p.x * 0.96, p.y - 0.036, p.z + 0.012));
    }
    const innerPadGeo = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(padPts, false, 'centripetal'),
      16,
      0.032,
      8,
      false,
    );
    padParts.push({ geo: innerPadGeo });
    disposeLater.push(innerPadGeo);

    // Brushed-titanium headband slider arms
    for (const s of [-1, 1] as const) {
      const sliderPts = [
        archCurve.getPoint(s < 0 ? 0.02 : 0.98),
        archCurve.getPoint(s < 0 ? 0.09 : 0.91),
        archCurve.getPoint(s < 0 ? 0.16 : 0.84),
      ];
      const sliderGeo = new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(sliderPts),
        8,
        0.052,
        8,
        false,
      );
      metalParts.push({ geo: sliderGeo });
      disposeLater.push(sliderGeo);
    }

    // 2) Sculpted Over-Ear Plush Earcups (Left -1 & Right +1)
    const cushionGeo = new THREE.TorusGeometry(0.145, 0.058, 12, 20);
    cushionGeo.rotateY(Math.PI / 2);

    const shellGeo = new THREE.SphereGeometry(0.185, 16, 12);
    const rimGeo = new THREE.TorusGeometry(0.155, 0.022, 10, 20);
    rimGeo.rotateY(Math.PI / 2);

    const ledRingGeo = new THREE.TorusGeometry(0.112, 0.015, 8, 22);
    ledRingGeo.rotateY(Math.PI / 2);

    const centerCapGeo = new THREE.CylinderGeometry(0.068, 0.078, 0.032, 14);
    centerCapGeo.rotateZ(Math.PI / 2);

    const dotGeo = new THREE.SphereGeometry(0.024, 10, 8);
    const yokeGeo = new THREE.CylinderGeometry(0.036, 0.042, 0.09, 10);
    disposeLater.push(cushionGeo, shellGeo, rimGeo, ledRingGeo, centerCapGeo, dotGeo, yokeGeo);

    for (const s of [-1, 1] as const) {
      const cupMat = makeLocalMat([s * 0.652, 0.045, 0.012], [0, s * 0.08, -s * 0.10], [1, 1, 1]);
      const pushCup = (
        arr: Array<{ geo: THREE.BufferGeometry; matrix?: THREE.Matrix4 }>,
        geo: THREE.BufferGeometry,
        pos: [number, number, number],
        rot: [number, number, number],
        scl: [number, number, number],
      ) => {
        arr.push({ geo, matrix: cupMat.clone().multiply(makeLocalMat(pos, rot, scl)) });
      };

      pushCup(padParts, cushionGeo, [0, 0, 0], [0, 0, 0], [0.95, 1.18, 0.94]);
      pushCup(shellParts, shellGeo, [s * 0.048, 0, 0], [0, 0, 0], [0.56, 1.12, 0.90]);
      pushCup(metalParts, rimGeo, [s * 0.068, 0, 0], [0, 0, 0], [0.85, 1.12, 0.91]);
      pushCup(metalParts, centerCapGeo, [s * 0.132, 0, 0], [0, 0, 0], [1.0, 1.08, 0.92]);
      pushCup(ledParts, ledRingGeo, [s * 0.138, 0, 0], [0, 0, 0], [1.0, 1.10, 0.92]);
      pushCup(ledParts, dotGeo, [s * 0.150, 0, 0], [0, 0, 0], [0.45, 1.0, 1.0]);
      pushCup(metalParts, yokeGeo, [s * 0.032, 0.195, -0.025], [0, 0, s * 0.16], [1, 1, 1]);
    }

    // 3) Sleek Curved Gaming Boom Microphone extending from the left earcup (-X)
    const micCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.64, -0.065, 0.075),
      new THREE.Vector3(-0.585, -0.148, 0.31),
      new THREE.Vector3(-0.415, -0.168, 0.495),
      new THREE.Vector3(-0.235, -0.132, 0.562),
    ]);
    const micArm = new THREE.Mesh(new THREE.TubeGeometry(micCurve, 16, 0.017, 8, false), boomMat);
    this.headsetGroup.add(micArm);

    const micJointGeo = new THREE.SphereGeometry(0.032, 10, 8);
    metalParts.push({
      geo: micJointGeo,
      matrix: makeLocalMat([-0.645, -0.062, 0.072], [0, 0, 0], [1, 1, 1]),
    });
    disposeLater.push(micJointGeo);

    const micTipGeo = new THREE.SphereGeometry(0.044, 12, 10);
    padParts.push({
      geo: micTipGeo,
      matrix: makeLocalMat([-0.222, -0.128, 0.568], [0, -0.35, 0.22], [1.32, 0.88, 0.88]),
    });
    disposeLater.push(micTipGeo);

    this.headsetGroup.add(
      new THREE.Mesh(mergeStaticGeometries(shellParts), shellMat),
      new THREE.Mesh(mergeStaticGeometries(padParts), padMat),
      new THREE.Mesh(mergeStaticGeometries(metalParts), metalMat),
      new THREE.Mesh(mergeStaticGeometries(ledParts), this.headsetLedMat),
    );
    for (const g of disposeLater) g.dispose();

    const micLed = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), this.headsetMicLedMat);
    micLed.position.set(-0.172, -0.118, 0.588);
    this.headsetGroup.add(micLed);

    this.headsetGroup.visible = false;
    this.headMount.add(this.headsetGroup);
    this.headMount.add(this.capybaraTangerine.root);
    this.headMount.add(this.caodiniuRig.headGroup);
    this.catRoot.add(this.caodiniuRig.meadowGroup);
  }

  private makePlushPawGeo(): THREE.SphereGeometry {
    const g = new THREE.SphereGeometry(1, 30, 18);
    const q = g.attributes.position;
    for (let i = 0; i < q.count; i++) {
      const x = q.getX(i);
      const y = q.getY(i);
      let z = q.getZ(i);
      // Distinct 3-toe plush designer-toy paw lobes with front crease valleys & pillowed top knuckles
      if (z > 0.16) {
        const frontU = smoothstep(0.16, 0.92, z) * smoothstep(-0.30, 0.14, y);
        const groove = Math.exp(-(((Math.abs(x) - 0.31) / 0.092) ** 2));
        const lobe =
          Math.exp(-((x / 0.21) ** 2)) * 1.08 +
          Math.exp(-(((Math.abs(x) - 0.58) / 0.21) ** 2));
        z += (lobe * 0.120 - groove * 0.130) * frontU;
      }
      q.setXYZ(i, x * (1 + 0.11 * z), y < 0 ? y * 0.48 : y * 1.03, z);
    }
    g.computeVertexNormals();
    return g;
  }

  /** Smooth rounded cloven cow hoof geometry for 草地牛 (no feline 3-toe ridges!). */
  private makeCowHoofGeo(): THREE.SphereGeometry {
    const g = new THREE.SphereGeometry(1, 28, 16);
    const q = g.attributes.position;
    for (let i = 0; i < q.count; i++) {
      const x = q.getX(i);
      const y = q.getY(i);
      let z = q.getZ(i);
      // Subtle single center hoof cleft at the leading tip + smooth plump rounded cap
      if (z > 0.25) {
        const frontU = smoothstep(0.25, 0.94, z) * smoothstep(-0.35, 0.22, y);
        const cleft = Math.exp(-((x / 0.105) ** 2));
        z -= cleft * 0.115 * frontU;
      }
      q.setXYZ(i, x * 0.94, y < 0 ? y * 0.44 : y * 1.06, z * 0.98);
    }
    g.computeVertexNormals();
    return g;
  }

  /** Merged underside sakura jelly toe-bean pads (heart-shaped palm pad + 4 arched toe beans). */
  private makeToeBeanPadGeo(): THREE.BufferGeometry {
    const parts: Array<{ geo: THREE.BufferGeometry; matrix: THREE.Matrix4 }> = [];
    // Heart-like trifoil main palm pad (center + twin lower-side cushions)
    const mainCenter = new THREE.SphereGeometry(1, 12, 8);
    parts.push({
      geo: mainCenter,
      matrix: new THREE.Matrix4().compose(
        new THREE.Vector3(0, -0.46, -0.02),
        new THREE.Quaternion(),
        new THREE.Vector3(0.27, 0.068, 0.24),
      ),
    });
    for (const sgn of [-1, 1] as const) {
      const lobe = new THREE.SphereGeometry(1, 10, 7);
      parts.push({
        geo: lobe,
        matrix: new THREE.Matrix4().compose(
          new THREE.Vector3(sgn * 0.16, -0.46, -0.14),
          new THREE.Quaternion(),
          new THREE.Vector3(0.19, 0.064, 0.19),
        ),
      });
    }

    // 4 cute arched sakura toe beans
    const beanOffsets: Array<[number, number, number, number]> = [
      [-0.44, -0.46, 0.24, -0.24],
      [-0.16, -0.46, 0.42, -0.08],
      [0.16, -0.46, 0.42, 0.08],
      [0.44, -0.46, 0.24, 0.24],
    ];
    for (const [bx, by, bz, yaw] of beanOffsets) {
      const bean = new THREE.SphereGeometry(1, 10, 6);
      const qRot = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0));
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(bx, by, bz),
        qRot,
        new THREE.Vector3(0.135, 0.062, 0.175),
      );
      parts.push({ geo: bean, matrix: m });
    }
    const merged = mergeStaticGeometries(parts);
    for (const p of parts) p.geo.dispose();
    return merged;
  }

  /** Exact piecewise-linear radius of our continuous KuroCat Lathe profile at body-local height y ∈ [0, BODY_H]. */
  private radiusAtY(y: number): number {
    const cy = clamp(y, 0, BODY_H);
    const pts = this.outlineSamplePts;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      if ((cy >= a.y && cy <= b.y) || (cy <= a.y && cy >= b.y)) {
        const span = b.y - a.y;
        const t = Math.abs(span) > 1e-6 ? clamp((cy - a.y) / span, 0, 1) : 0;
        return mix(a.x, b.x, t);
      }
    }
    return pts[pts.length - 1].x;
  }

  private buildNoseGeometry(shape: CatContourResolved['noseShape'], scale: number): THREE.BufferGeometry {
    const sc = Math.max(0.45, Math.min(1.9, scale));
    if (shape === 'capybara') {
      // Iconic Capybara twin curved dark nostril slits perched in the upper third of the big brown snout oval!
      const parts: Array<{ geo: THREE.BufferGeometry }> = [];
      for (const side of [-1, 1] as const) {
        const ns = new THREE.Shape();
        ns.absellipse(0, 0, 0.030 * sc, 0.0155 * sc, 0, Math.PI * 2, false, 0);
        const g = new THREE.ExtrudeGeometry(ns, {
          depth: 0.012 * sc,
          bevelEnabled: true,
          bevelThickness: 0.005 * sc,
          bevelSize: 0.004 * sc,
          bevelSegments: 4,
          curveSegments: 14,
        });
        g.translate(0, 0, -0.006 * sc);
        g.rotateZ(side * 0.28);
        g.rotateY(side * 0.16);
        g.translate(side * 0.068 * sc, 0, -0.013 * sc);
        parts.push({ geo: g });
      }
      const merged = mergeStaticGeometries(parts);
      for (const p of parts) p.geo.dispose();
      merged.computeVertexNormals();
      return merged;
    }

    if (shape === 'caodiniu') {
      // 1:1 Original viral 草地牛 distinct wider-spaced slanted oval cow nostrils on the broad lower muzzle!
      const parts: Array<{ geo: THREE.BufferGeometry }> = [];
      for (const side of [-1, 1] as const) {
        const ns = new THREE.Shape();
        ns.absellipse(0, 0, 0.0215 * sc, 0.0108 * sc, 0, Math.PI * 2, false, 0);
        const g = new THREE.ExtrudeGeometry(ns, {
          depth: 0.004 * sc,
          bevelEnabled: true,
          bevelThickness: 0.002 * sc,
          bevelSize: 0.0018 * sc,
          bevelSegments: 4,
          curveSegments: 14,
        });
        g.translate(0, 0, -0.002 * sc);
        g.rotateZ(side * 0.24);
        g.rotateY(side * 0.24);
        g.translate(side * 0.125 * sc, 0, -0.008 * sc);
        parts.push({ geo: g });
      }
      const merged = mergeStaticGeometries(parts);
      for (const p of parts) p.geo.dispose();
      merged.computeVertexNormals();
      return merged;
    }

    const s = new THREE.Shape();
    if (shape === 'round') {
      s.absellipse(0, 0, 0.042 * sc, 0.032 * sc, 0, Math.PI * 2, false, 0);
    } else if (shape === 'wide') {
      s.moveTo(-0.060 * sc, 0.014 * sc);
      s.quadraticCurveTo(0, 0.028 * sc, 0.060 * sc, 0.014 * sc);
      s.quadraticCurveTo(0.054 * sc, -0.022 * sc, 0, -0.030 * sc);
      s.quadraticCurveTo(-0.054 * sc, -0.022 * sc, -0.060 * sc, 0.014 * sc);
    } else if (shape === 'small') {
      s.absellipse(0, 0, 0.025 * sc, 0.019 * sc, 0, Math.PI * 2, false, 0);
    } else {
      s.moveTo(-0.040 * sc, 0.011 * sc);
      s.quadraticCurveTo(0, 0.023 * sc, 0.040 * sc, 0.011 * sc);
      s.quadraticCurveTo(0.044 * sc, 0.003 * sc, 0.011 * sc, -0.022 * sc);
      s.quadraticCurveTo(0, -0.028 * sc, -0.011 * sc, -0.022 * sc);
      s.quadraticCurveTo(-0.044 * sc, 0.003 * sc, -0.040 * sc, 0.011 * sc);
    }
    const geo = new THREE.ExtrudeGeometry(s, {
      depth: 0.015 * sc,
      bevelEnabled: true,
      bevelThickness: 0.0085 * sc,
      bevelSize: 0.006 * sc,
      bevelSegments: 5,
      curveSegments: 14,
    });
    geo.translate(0, 0, -0.0075 * sc);
    const nPos = geo.attributes.position;
    const domeR = Math.max(0.032, 0.048 * sc);
    for (let i = 0; i < nPos.count; i++) {
      const nx = nPos.getX(i);
      const ny = nPos.getY(i);
      const nz = nPos.getZ(i);
      if (nz > 0) {
        const rNorm = Math.min(1, Math.hypot(nx, ny * 1.15) / domeR);
        nPos.setZ(i, nz + (1 - rNorm * rNorm) * 0.0085 * sc);
      }
    }
    geo.computeVertexNormals();
    return geo;
  }

  private updateMouthTube(
    shape: CatContourResolved['mouthShape'],
    scale: number,
    noseY: number,
    offsetY: number,
  ): void {
    const sc = Math.max(0.5, Math.min(1.8, scale));
    const isCapyMouth = shape === 'capybara';
    const isCowMouth = shape === 'caodiniu';
    const baseY = isCapyMouth
      ? -0.088 - offsetY * 0.035
      : isCowMouth
        ? -0.262 - offsetY * 0.035
        : noseY - 0.033 - offsetY * 0.048;
    const halfW = 0.066 * sc;
    const thick = (isCapyMouth ? 0.0095 : isCowMouth ? 0.0118 : 0.0052) * Math.max(0.8, Math.sqrt(sc));

    // Crisp vertical philtrum cleft running down the center of the brown snout from between the nostrils to the mouth!
    const philTopY = isCapyMouth ? noseY - 0.006 : noseY - 0.018 * this.currentContour.noseScale;
    const philBotY = baseY + (isCapyMouth ? 0.002 : 0.001);
    const philZOff = isCapyMouth ? 0.025 : 0.0235;
    this.philtrumTube.update(
      (t, out) => {
        const y = mix(philTopY, philBotY, t);
        out.set(0, y, this.surfaceZ(0, y) + philZOff);
      },
      (t) => thick * (isCapyMouth ? mix(0.90, 1.06, t) : mix(0.84, 0.98, t)),
    );
    this.philtrumTube.mesh.visible =
      this.mouthEnabled &&
      this.currentContour.noseShape !== 'none' &&
      (shape === 'w' || shape === 'blep' || shape === 'capybara');

    if (shape === 'caodiniu') {
      // 1:1 Original viral 草地牛 fuller slightly-parted serious dark pouty mouth low on the broad cow muzzle!
      const cowW = 0.128 * sc;
      this.mouthTube.update(
        (t, out) => {
          const u = mix(-1, 1, t);
          const x = u * cowW;
          const arch = 0.012 * (1 - u * u) - 0.010 * sc * u * u;
          const y = baseY + arch;
          out.set(x, y, this.surfaceZ(x, y) + 0.016);
        },
        (t) => thick * (0.38 + 0.86 * Math.pow(Math.sin(t * Math.PI), 0.72)),
      );
    } else if (shape === 'capybara') {
      // Iconic calm Capybara inverted-V / gentle "人" split-lip mouth nestled comfortably inside the lower brown snout oval
      const capyW = 0.078 * sc;
      this.mouthTube.update(
        (t, out) => {
          const u = mix(-1, 1, t);
          const au = Math.abs(u);
          const x = u * capyW;
          const arch = 0.004 * (1 - au) - 0.028 * sc * Math.pow(au, 1.25);
          const y = baseY + arch;
          out.set(x, y, this.surfaceZ(x, y) + 0.026);
        },
        (t) => thick * (0.76 + 0.28 * Math.sin(t * Math.PI)),
      );
    } else if (shape === 'smile') {
      this.mouthTube.update(
        (t, out) => {
          const x = mix(-halfW * 1.05, halfW * 1.05, t);
          const y = baseY + 0.006 - 0.034 * sc * Math.sin(t * Math.PI);
          out.set(x, y, this.surfaceZ(x, y) + 0.024);
        },
        (t) => thick * (0.72 + 0.28 * Math.sin(t * Math.PI)),
      );
    } else if (shape === 'flat') {
      this.mouthTube.update(
        (t, out) => {
          const x = mix(-halfW * 0.95, halfW * 0.95, t);
          const y = baseY - 0.008 + 0.004 * Math.sin(t * Math.PI);
          out.set(x, y, this.surfaceZ(x, y) + 0.024);
        },
        (t) => thick * (0.75 + 0.25 * Math.sin(t * Math.PI)),
      );
    } else if (shape === 'open') {
      const rx = 0.030 * sc;
      const ry = 0.034 * sc;
      const cy = baseY - 0.018 * sc;
      this.mouthTube.update(
        (t, out) => {
          const a = t * Math.PI * 2;
          const x = Math.cos(a) * rx;
          const y = cy + Math.sin(a) * ry;
          out.set(x, y, this.surfaceZ(x, y) + 0.024);
        },
        () => thick * 1.05,
      );
    } else {
      // Plush feline "ω" (:3) smile: soft twin muzzle dips with gently upturned sweet corners & tapered tips
      this.mouthTube.update(
        (t, out) => {
          const u = mix(-1, 1, t);
          const x = u * halfW;
          const au = Math.abs(u);
          const dip = Math.sin(au * Math.PI);
          const cornerLift = smoothstep(0.66, 1.0, au) * 0.0075 * sc;
          const y = baseY - 0.022 * sc * dip + cornerLift;
          out.set(x, y, this.surfaceZ(x, y) + 0.024);
        },
        (t) => thick * (0.68 + 0.34 * Math.sin(t * Math.PI)),
      );
    }
  }

  private buildEyebrowsGeometry(contour: CatContourResolved): THREE.BufferGeometry {
    if (contour.eyebrowStyle === 'none') return new THREE.BufferGeometry();
    const geos: Array<{ geo: THREE.BufferGeometry }> = [];
    const eScale = contour.eyeScale;
    const eAspect = contour.eyeAspect;
    const lyEye = 0.105 - contour.eyeOffsetY * 0.085;
    const browY = lyEye + 0.136 * eScale * eAspect + 0.056;
    const span = 0.095 * Math.max(0.75, eScale);
    for (const s of [-1, 1] as const) {
      const lx = s * 0.232 * contour.eyeSpacing;
      const tube = new TaperTube3D(12, 5, this.eyebrowMat, 13);
      if (contour.eyebrowStyle === 'thick') {
        // Shiba / Husky adorable oval dot brow
        tube.update(
          (t, out) => {
            const x = lx + s * mix(-0.040, 0.026, t) * eScale;
            const y = browY + 0.010 * Math.sin(t * Math.PI) + s * (t - 0.5) * 0.012;
            out.set(x, y, this.surfaceZ(x, y) + 0.028);
          },
          (t) => (0.014 + 0.015 * Math.sin(t * Math.PI)) * Math.max(0.75, eScale),
        );
      } else if (contour.eyebrowStyle === 'angry') {
        tube.update(
          (t, out) => {
            const x = lx + s * mix(-span, span, t);
            const y = browY + mix(-0.028, 0.032, t);
            out.set(x, y, this.surfaceZ(x, y) + 0.028);
          },
          (t) => 0.011 + 0.005 * Math.sin(t * Math.PI),
        );
      } else if (contour.eyebrowStyle === 'worried') {
        tube.update(
          (t, out) => {
            const x = lx + s * mix(-span, span, t);
            const y = browY + mix(0.028, -0.028, t) + 0.008 * Math.sin(t * Math.PI);
            out.set(x, y, this.surfaceZ(x, y) + 0.028);
          },
          (t) => 0.009 + 0.004 * Math.sin(t * Math.PI),
        );
      } else {
        tube.update(
          (t, out) => {
            const x = lx + s * mix(-span, span, t);
            const y = browY - 0.008 + 0.028 * Math.sin(t * Math.PI);
            out.set(x, y, this.surfaceZ(x, y) + 0.028);
          },
          (t) => 0.008 + 0.003 * Math.sin(t * Math.PI),
        );
      }
      geos.push({ geo: tube.mesh.geometry });
    }
    const merged = mergeStaticGeometries(geos);
    for (const item of geos) item.geo.dispose();
    return merged;
  }

  private buildEarGeometry(shape: CatEarShape): THREE.BufferGeometry {
    let earPts: Array<[number, number]>;
    switch (shape) {
      case 'round':
        // Semicircular tiger / panda / bear rounded ear
        earPts = [
          [0.16, -0.04],
          [0.21, 0.02],
          [0.22, 0.09],
          [0.20, 0.16],
          [0.155, 0.215],
          [0.09, 0.252],
          [0.032, 0.268],
          [0.0, 0.272],
        ];
        break;
      case 'tall':
        // Tall pointed fox / bunny / corgi ear
        earPts = [
          [0.19, -0.05],
          [0.18, 0.06],
          [0.155, 0.18],
          [0.12, 0.30],
          [0.072, 0.40],
          [0.032, 0.455],
          [0.010, 0.472],
          [0.0, 0.478],
        ];
        break;
      case 'small':
        // Compact perky Tibetan fox / sea otter ear
        earPts = [
          [0.18, -0.04],
          [0.165, 0.03],
          [0.14, 0.10],
          [0.105, 0.165],
          [0.062, 0.215],
          [0.026, 0.242],
          [0.0, 0.250],
        ];
        break;
      case 'wide':
        // Broad flared fennec / caracal ear
        earPts = [
          [0.28, -0.05],
          [0.26, 0.04],
          [0.22, 0.14],
          [0.165, 0.24],
          [0.098, 0.32],
          [0.040, 0.365],
          [0.012, 0.380],
          [0.0, 0.386],
        ];
        break;
      case 'folded':
        // Scottish Fold compact ear that bends smoothly forward & down at the tip
        earPts = [
          [0.21, -0.04],
          [0.20, 0.03],
          [0.18, 0.11],
          [0.145, 0.19],
          [0.098, 0.25],
          [0.045, 0.285],
          [0.0, 0.295],
        ];
        break;
      case 'floppy':
        // Plush hanging puppy / lop-bunny ear flap (soft fold crown draping generously alongside cheek!)
        earPts = [
          [0.08, 0.08],
          [0.145, 0.02],
          [0.185, -0.08],
          [0.210, -0.22],
          [0.205, -0.36],
          [0.160, -0.47],
          [0.085, -0.53],
          [0.0, -0.55],
        ];
        break;
      case 'capybara':
        // Compact, thick rounded semi-oval Capybara top-temple ear (exact match to 6-view reference!)
        earPts = [
          [0.108, -0.035],
          [0.132, 0.012],
          [0.138, 0.062],
          [0.126, 0.110],
          [0.098, 0.148],
          [0.056, 0.172],
          [0.020, 0.182],
          [0.0, 0.186],
        ];
        break;
      case 'caodiniu':
        // 1:1 Original viral 草地牛 compact cupped rounded baby-calf ears!
        earPts = [
          [0.084, -0.05],
          [0.120, 0.03],
          [0.136, 0.12],
          [0.122, 0.21],
          [0.090, 0.28],
          [0.052, 0.326],
          [0.022, 0.346],
          [0.0, 0.354],
        ];
        break;
      default:
        earPts = [
          [0.23, -0.05],
          [0.21, 0.03],
          [0.18, 0.12],
          [0.135, 0.21],
          [0.082, 0.28],
          [0.036, 0.322],
          [0.012, 0.336],
          [0.0, 0.340],
        ];
        break;
    }
    const earSplinePts = [
      new THREE.Vector2(0, earPts[0][1]),
      ...earPts.map(([r, y]) => new THREE.Vector2(r, y)),
    ];
    const geo = new THREE.LatheGeometry(new THREE.SplineCurve(earSplinePts).getSpacedPoints(20), 26);
    if (shape === 'folded') {
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const foldU = smoothstep(0.06, 0.29, y);
        const ny = y - foldU * foldU * 0.14;
        const nz = z + foldU * 0.22;
        pos.setXYZ(i, x, ny, nz);
      }
      geo.computeVertexNormals();
    } else if (shape === 'floppy') {
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const droopU = smoothstep(0.06, -0.54, y);
        pos.setXYZ(i, x, y, z * 0.82 + droopU * 0.13);
      }
      geo.computeVertexNormals();
    } else {
      // Sculpt a plush concave front inner-ear dish + soft rounded rim & gentle skull-merge base flare
      const pos = geo.attributes.position;
      const hMax =
        shape === 'tall'
          ? 0.42
          : shape === 'wide'
            ? 0.34
            : shape === 'round'
              ? 0.24
              : shape === 'small'
                ? 0.22
                : shape === 'capybara'
                  ? 0.175
                  : shape === 'caodiniu'
                    ? 0.355
                    : 0.30;
      const wMax =
        shape === 'wide'
          ? 0.24
          : shape === 'round'
            ? 0.19
            : shape === 'capybara'
              ? 0.145
              : shape === 'caodiniu'
                ? 0.165
                : 0.18;
      for (let i = 0; i < pos.count; i++) {
        let x = pos.getX(i);
        const y = pos.getY(i);
        let z = pos.getZ(i);
        // Gentle root flare at bottom so ears grow smoothly out of the cranium
        const baseFlare = 1 + (1 - smoothstep(-0.05, 0.07, y)) * 0.12;
        x *= baseFlare;
        z *= baseFlare;
        // Subtle forward cup & rounded ear-tip softness
        const tipCup = smoothstep(hMax * 0.35, hMax, y) * 0.022;
        z += tipCup;
        if (z > 0) {
          const yU = clamp((y - 0.02) / hMax, 0, 1);
          const rimTaper = 1 - yU * 0.78;
          const xNorm = Math.abs(x) / Math.max(0.02, wMax * rimTaper);
          const dishX = 1 - smoothstep(0.22, 0.78, xNorm);
          const dishY = smoothstep(0.015, 0.09, y) * (1 - smoothstep(hMax * 0.72, hMax * 0.96, y));
          const frontW = smoothstep(0.0, 0.055, z);
          z -= dishX * dishY * frontW * 0.088;
        }
        pos.setXYZ(i, x, y, z);
      }
      geo.computeVertexNormals();
    }
    geo.setAttribute('rest', geo.attributes.position.clone());
    return geo;
  }

  private buildWhiskersGeometry(): THREE.BufferGeometry {
    const hw = this.currentContour.headWidth;
    const wLen = this.currentContour.whiskerLength;
    if (wLen <= 0.01) return new THREE.BufferGeometry();
    const xBase = 0.355 * mix(1.0, hw, 0.55);
    const whiskerGeos: Array<{ geo: THREE.BufferGeometry }> = [];
    // Expressive feline 3-whisker radiating fan: top slightly arched upward, middle longest sweeping wide, bottom soft droop
    const fanSpecs: Array<{ y0: number; dx: number; dyMid: number; dyEnd: number; dzEnd: number; lenMul: number }> = [
      { y0: -0.056, dx: 0.21, dyMid: 0.016, dyEnd: 0.008, dzEnd: -0.085, lenMul: 0.94 },
      { y0: -0.094, dx: 0.245, dyMid: 0.003, dyEnd: -0.016, dzEnd: -0.095, lenMul: 1.06 },
      { y0: -0.132, dx: 0.20, dyMid: -0.012, dyEnd: -0.044, dzEnd: -0.088, lenMul: 0.90 },
    ];
    for (const s of [-1, 1] as const) {
      for (const spec of fanSpecs) {
        const tube = new TaperTube3D(10, 5, this.whiskerMat, 12);
        const y0 = spec.y0;
        const x0 = s * xBase;
        const z0 = this.surfaceZ(x0, y0) + 0.014;
        const span = spec.dx * spec.lenMul * wLen;
        const a = new THREE.Vector3(x0, y0, z0);
        const c = new THREE.Vector3(
          s * (xBase + span * 0.52),
          y0 + spec.dyMid * wLen,
          z0 + spec.dzEnd * 0.32 * wLen,
        );
        const b = new THREE.Vector3(
          s * (xBase + span),
          y0 + spec.dyEnd * wLen,
          z0 + spec.dzEnd * wLen,
        );
        tube.update(
          (t, out) => {
            const u = 1 - t;
            out.set(
              u * u * a.x + 2 * u * t * c.x + t * t * b.x,
              u * u * a.y + 2 * u * t * c.y + t * t * b.y,
              u * u * a.z + 2 * u * t * c.z + t * t * b.z,
            );
          },
          (t) => 0.0044 * (1 - 0.68 * t),
        );
        whiskerGeos.push({ geo: tube.mesh.geometry });
      }
    }
    const merged = mergeStaticGeometries(whiskerGeos);
    for (const w of whiskerGeos) w.geo.dispose();
    return merged;
  }

  /** Sculpted chibi vinyl facial & chest relief offset shared identically by body mesh vertices & surfaceZ(). */
  private evalFaceSculptDz(x: number, yLocal: number, contour: CatContourResolved): number {
    if (yLocal < 0.84 || yLocal > BODY_H) return 0;
    const hw = contour.headWidth;
    const symGauss = (v: number, c: number, r: number) =>
      Math.exp(-(((v - c) / r) ** 2)) + Math.exp(-(((v + c) / r) ** 2));

    if (contour.faceShape === 'capybara') {
      const chestBarrel =
        Math.exp(-((x / 0.46) ** 2)) * Math.exp(-(((yLocal - 1.00) / 0.18) ** 2));
      if (yLocal < 1.10) return 0.036 * chestBarrel;

      // Prominent forward-projecting BIG vertical-oval Capybara snout muzzle right at face center!
      const sx = Math.abs(x) / 0.258;
      const sy = Math.abs(yLocal - 1.545) / 0.232;
      const snoutR = Math.pow(sx ** 2.60 + sy ** 2.60, 1 / 2.60);
      const snoutBlock = Math.exp(-(snoutR ** 2.35));
      // Soft twin upper-muzzle cushions framing the vertical philtrum cleft
      const snoutPuff =
        symGauss(x, 0.092, 0.088) * Math.exp(-(((yLocal - 1.472) / 0.096) ** 2));
      // Carved vertical philtrum cleft + twin nostril recesses in the snout mesh for real 3D specular/shadow catches
      const philCleft =
        Math.exp(-((x / 0.028) ** 2)) * Math.exp(-(((yLocal - 1.540) / 0.085) ** 2));
      const nostrilRecess =
        symGauss(x, 0.068, 0.036) * Math.exp(-(((yLocal - 1.652) / 0.025) ** 2));
      // Sculpted 3D eye-socket hollows + subtle upper brow ridge for chill Capybara eyes
      const cEyeX = 0.328 * hw;
      const cEyeY = 1.725;
      const cSocket = symGauss(x, cEyeX, 0.095) * Math.exp(-(((yLocal - cEyeY) / 0.062) ** 2));
      const cBrow =
        symGauss(x, cEyeX, 0.105) * Math.exp(-(((yLocal - (cEyeY + 0.068)) / 0.044) ** 2));
      // Smooth sloping nasal bridge connecting the narrow forehead straight onto the projecting snout
      const snoutBridge =
        Math.exp(-((x / 0.205) ** 2)) * Math.exp(-(((yLocal - 1.695) / 0.115) ** 2));
      // Plump golden cheeks flaring gently outside the big brown snout
      const jowls =
        symGauss(x, 0.37 * hw, 0.20 * hw) * Math.exp(-(((yLocal - 1.435) / 0.170) ** 2));
      // Gentle under-chin tuck so the snout overhangs the chest cleanly from front & side views
      const chinTuck =
        Math.exp(-((x / 0.31) ** 2)) * Math.exp(-(((yLocal - 1.23) / 0.090) ** 2));
      return (
        0.335 * snoutBlock +
        0.044 * snoutPuff -
        0.020 * philCleft -
        0.015 * nostrilRecess -
        0.020 * cSocket +
        0.013 * cBrow +
        0.115 * snoutBridge +
        0.078 * jowls -
        0.028 * chinTuck +
        0.036 * chestBarrel
      );
    }

    if (contour.faceShape === 'caodiniu') {
      // Smooth plump pear-calf torso below the broad heavy cow chin (ZERO muscular pec bulge!)
      if (yLocal < 0.94) return 0;

      // 1:1 Original viral 草地牛 broad, full, heavy lower cow jaw & wide smoothly-integrated muzzle
      const sx = Math.abs(x) / 0.46;
      const sy = Math.abs(yLocal - 1.32) / 0.24;
      const snoutR = Math.pow(sx ** 2.30 + sy ** 2.30, 1 / 2.30);
      const cowMuzzle = Math.exp(-(snoutR ** 2.15));
      const cowBridge =
        Math.exp(-((x / 0.24) ** 2)) * Math.exp(-(((yLocal - 1.52) / 0.13) ** 2));
      const cowEyeX = 0.175 * hw;
      const cowEyeY = 1.628;
      const cowSocket = symGauss(x, cowEyeX, 0.125) * Math.exp(-(((yLocal - cowEyeY) / 0.066) ** 2));
      const cowBrowRidge =
        symGauss(x, cowEyeX, 0.138) * Math.exp(-(((yLocal - (cowEyeY + 0.050)) / 0.044) ** 2));
      const cowCheeks =
        symGauss(x, 0.44 * hw, 0.22 * hw) * Math.exp(-(((yLocal - 1.34) / 0.19) ** 2));
      // Soft lower-chin undercut right above the huddled chest/arms
      const cowChinTuck =
        Math.exp(-((x / 0.44) ** 2)) * Math.exp(-(((yLocal - 0.99) / 0.085) ** 2));
      return (
        0.135 * cowMuzzle +
        0.046 * cowBridge -
        0.022 * cowSocket +
        0.020 * cowBrowRidge +
        0.038 * cowCheeks -
        0.026 * cowChinTuck
      );
    }

    // Soft plush chest-loaf swell right beneath the chin/collar crease
    const chestFluff =
      Math.exp(-((x / 0.34) ** 2)) * Math.exp(-(((yLocal - 1.04) / 0.14) ** 2));
    if (yLocal < 1.18) return 0.018 * chestFluff;

    const cheek =
      symGauss(x, 0.35 * hw, 0.180 * hw) * Math.exp(-(((yLocal - 1.485) / 0.145) ** 2));
    const nyLocal = HEAD_CY - 0.042 - contour.noseOffsetY * 0.055;
    const muzY = nyLocal - 0.030;
    const muz = symGauss(x, 0.088, 0.094) * Math.exp(-(((yLocal - muzY) / 0.076) ** 2));
    // Subtle feline nasal bridge flowing smoothly between inner eye corners down to the nose tip
    const noseBridge =
      Math.exp(-((x / 0.072) ** 2)) * Math.exp(-(((yLocal - (nyLocal + 0.075)) / 0.085) ** 2));
    // Cute plush chin pillow directly beneath the ":3" smile
    const chinPad =
      Math.exp(-((x / 0.105) ** 2)) * Math.exp(-(((yLocal - (nyLocal - 0.115)) / 0.052) ** 2));
    const eyeX = 0.232 * contour.eyeSpacing;
    const eyeY = HEAD_CY + 0.105 - contour.eyeOffsetY * 0.085;
    const eRx = 0.175 * Math.max(0.85, contour.eyeScale);
    const eRy = 0.155 * Math.max(0.85, contour.eyeScale * contour.eyeAspect);
    const socket = symGauss(x, eyeX, eRx * 1.04) * Math.exp(-(((yLocal - eyeY) / (eRy * 1.04)) ** 2));
    const brow =
      symGauss(x, eyeX, eRx * 1.15) * Math.exp(-(((yLocal - (eyeY + eRy * 1.16)) / 0.075) ** 2));
    return (
      0.048 * cheek +
      0.041 * muz +
      0.016 * noseBridge +
      0.015 * chinPad +
      0.018 * chestFluff -
      0.024 * socket +
      0.013 * brow
    );
  }

  private buildSculptedBodyGeometry(contour: CatContourResolved): THREE.LatheGeometry {
    const hw = contour.headWidth;
    const jawSq = contour.jawSquareness;
    const chubby = contour.bodyChubbiness;
    const isCapy = contour.faceShape === 'capybara';
    const isCow = contour.faceShape === 'caodiniu';
    const isHighResBody = isCapy || isCow;
    const isFox = contour.faceShape === 'fox';
    const isWide = contour.faceShape === 'wide';
    const isOval = contour.faceShape === 'oval';

    const ctrlPts: Array<[number, number]> = isCapy
      ? [
          // Authentic pear-dumpling Capybara silhouette: BIG plump chubby bottom tapering smoothly up into a narrower rounded-trapezoid forehead!
          [0.0, 0.0],
          [0.56 * mix(1, chubby, 0.65), 0.008],
          [0.74 * chubby, 0.08],
          [0.84 * chubby, 0.25],
          [0.86 * chubby, 0.48],
          [0.80 * chubby, 0.74],
          [0.71 * chubby, 0.98],
          [0.665 * mix(chubby, hw, 0.45), 1.18],
          [0.64 * hw, 1.32],
          [0.62 * hw, 1.46],
          [0.555 * hw, 1.61],
          [0.465 * hw, 1.73],
          [0.30 * hw, 1.825],
          [0.13 * hw, 1.862],
          [0.0, 1.872],
        ]
      : isCow
        ? [
            // 1:1 Original viral 草地牛 squat chubby pear-dumpling baby-calf silhouette (aspect ~1.10, NOT a tall egg!):
            // Wide plump sitting hips & belly tapering smoothly up through wide full cheeks into a low flat-rounded cow crown!
            [0.0, 0.0],
            [0.52 * mix(1, chubby, 0.55), 0.008],
            [0.71 * mix(1, chubby, 0.56), 0.08],
            [0.82 * mix(1, chubby, 0.56), 0.23],
            [0.84 * mix(1, chubby, 0.56), 0.44],
            [0.79 * mix(1, chubby, 0.52), 0.68],
            [0.74 * mix(1, chubby, 0.48), 0.90],
            [0.715 * mix(1, hw, 0.50), 1.08],
            [0.705 * hw, 1.26],
            [0.680 * hw, 1.41],
            [0.625 * hw, 1.56],
            [0.535 * hw, 1.69],
            [0.405 * hw, 1.782],
            [0.230 * hw, 1.830],
            [0.105 * hw, 1.842],
            [0.0, 1.848],
          ]
        : [
              [0.0, 0.0],
              [0.45 * mix(1, chubby, 0.65), 0.006],
              [0.62 * chubby, 0.06],
              [0.76 * chubby, 0.19],
              [0.80 * chubby, 0.42],
              [0.75 * chubby, 0.68],
              [0.65 * chubby, 0.92],
              [0.54 * mix(chubby, hw, 0.25), 1.12],
              [0.47 * mix(chubby, hw, 0.55) * (1 + jawSq * 0.06 - (isFox ? 0.08 : 0)), 1.26],
              [0.64 * hw * (isFox ? 0.90 : isWide ? 1.04 : 1.0) * (1 + jawSq * 0.05), 1.38],
              [0.70 * hw * (isFox ? 0.90 : isWide ? 1.05 : 1.0) * (1 + jawSq * 0.05), 1.52],
              [0.66 * hw * (1 + jawSq * 0.07) * (isOval ? 0.96 : 1.0), 1.67],
              [0.56 * hw * (1 + jawSq * 0.16) * (isOval ? 0.95 : 1.0), 1.82],
              [0.38 * hw * (1 + jawSq * 0.34), 1.932 - jawSq * 0.016 + (isOval ? 0.024 : 0)],
              [0.0, BODY_H - jawSq * 0.020 + (isOval ? 0.04 : 0)],
            ];

    const bodyCurve = new THREE.CatmullRomCurve3(
      ctrlPts.map(([r, y]) => new THREE.Vector3(r, y, 0)),
      false,
      'centripetal',
    );
    this.outlineSamplePts = bodyCurve.getSpacedPoints(360);
    const profile = bodyCurve
      .getSpacedPoints(isHighResBody ? 80 : 64)
      .map((q) => new THREE.Vector2(Math.max(0, q.x), q.y));
    profile[0].x = 0;
    profile[profile.length - 1].x = 0;

    const segs = isHighResBody ? 96 : 72;
    const geo = new THREE.LatheGeometry(profile, segs, Math.PI, Math.PI * 2);
    const bPos = geo.attributes.position;
    for (let i = 0; i < bPos.count; i++) {
      let x = bPos.getX(i);
      const y = bPos.getY(i);
      let z = bPos.getZ(i);
      const rSlice = Math.max(0.05, Math.hypot(x, z));
      if (jawSq > 0.02) {
        const headMask = smoothstep(1.24, 1.46, y) * (1 - smoothstep(1.90, 1.97, y));
        const sq = jawSq * headMask;
        if (sq > 0.005) {
          const r = Math.hypot(x, z);
          if (r > 1e-5) {
            const cx = Math.abs(x / r);
            const cz = Math.abs(z / r);
            const n = mix(2.0, 4.4, sq);
            const k = 1 / Math.pow(Math.pow(cx, n) + Math.pow(cz, n), 1 / n);
            x *= mix(1.0, k, 0.85);
            z *= mix(1.0, k, 0.72);
          }
        }
      }
      const uz = clamp(z / rSlice, -1, 1);
      let zOut = z * Z_SCALE;
      if (uz > 0.0) {
        const frontW = smoothstep(0.0, 0.35, uz);
        zOut += this.evalFaceSculptDz(x, y, contour) * frontW;
      }
      bPos.setXYZ(i, x, y, zOut);
    }
    geo.computeVertexNormals();
    // Weld/average normals along the rear lathe seam so 360° orbit has zero lighting seam
    const nrmAttr = geo.attributes.normal;
    const ringStride = profile.length;
    for (let row = 0; row < ringStride; row++) {
      const i0 = row;
      const i1 = segs * ringStride + row;
      const nx = nrmAttr.getX(i0) + nrmAttr.getX(i1);
      const ny = nrmAttr.getY(i0) + nrmAttr.getY(i1);
      const nz = nrmAttr.getZ(i0) + nrmAttr.getZ(i1);
      const len = Math.hypot(nx, ny, nz) || 1;
      nrmAttr.setXYZ(i0, nx / len, ny / len, nz / len);
      nrmAttr.setXYZ(i1, nx / len, ny / len, nz / len);
    }
    nrmAttr.needsUpdate = true;
    geo.setAttribute('rest', geo.attributes.position.clone());
    return geo;
  }

  private applyContourGeometry(skin: CatSkinConfig): void {
    const contour = resolveCatContour(skin);
    this.currentContour = contour;
    this.tailFluffy = Boolean(skin.tailFluffy);

    const key = [
      contour.faceShape,
      contour.headWidth.toFixed(3),
      contour.jawSquareness.toFixed(3),
      contour.earShape,
      contour.earScale.toFixed(3),
      contour.earSpacing.toFixed(3),
      contour.earTilt.toFixed(3),
      contour.eyeScale.toFixed(3),
      contour.eyeAspect.toFixed(3),
      contour.eyeSpacing.toFixed(3),
      contour.eyeOffsetY.toFixed(3),
      contour.noseShape,
      contour.noseScale.toFixed(3),
      contour.noseOffsetY.toFixed(3),
      contour.mouthShape,
      contour.mouthScale.toFixed(3),
      contour.mouthOffsetY.toFixed(3),
      contour.whiskerLength.toFixed(3),
      contour.eyebrowStyle,
      contour.blushScale.toFixed(3),
      contour.bodyChubbiness.toFixed(3),
    ].join('|');
    if (key === this.lastContourKey) return;
    this.lastContourKey = key;

    const hw = contour.headWidth;
    const jawSq = contour.jawSquareness;
    const isOval = contour.faceShape === 'oval';

    const nextBodyGeo = this.buildSculptedBodyGeometry(contour);
    const oldBodyGeo = this.bodyGeo;
    this.bodyGeo = nextBodyGeo;
    this.bodyMesh.geometry = nextBodyGeo;
    oldBodyGeo.dispose();

    // Update 3D ear geometry & mount offsets so ears sit cleanly on flat/wide/square crowns or fold/droop naturally
    const nextEarGeo = this.buildEarGeometry(contour.earShape);
    const oldEarGeo = this.earGeo;
    this.earGeo = nextEarGeo;
    this.earMountX =
      (contour.earShape === 'floppy'
        ? 0.56 * hw + jawSq * 0.055
        : contour.earShape === 'capybara'
          ? 0.355 * hw
          : contour.earShape === 'caodiniu'
            ? 0.455 * hw
            : 0.295 * mix(1.0, hw, 0.78) +
              jawSq * 0.075 +
              (contour.earShape === 'round'
                ? 0.05
                : contour.earShape === 'folded'
                  ? 0.06
                  : 0)) *
      contour.earSpacing;
    this.earMountY =
      (contour.earShape === 'floppy'
        ? 0.22 + jawSq * 0.04
        : contour.earShape === 'capybara'
          ? 0.235
          : contour.earShape === 'caodiniu'
            ? 0.158
            : 0.255 +
              jawSq * 0.105 +
              (contour.earShape === 'round'
                ? 0.068
                : contour.earShape === 'small'
                  ? 0.065
                  : contour.earShape === 'folded'
                    ? 0.025
                    : 0)) +
      (isOval ? 0.028 : 0);
    this.earBaseTilt =
      (contour.earShape === 'wide'
        ? 0.24
        : contour.earShape === 'round'
          ? 0.30
          : contour.earShape === 'capybara'
            ? 0.24
            : contour.earShape === 'caodiniu'
              ? 1.08
              : contour.earShape === 'small'
                ? 0.14
                : contour.earShape === 'folded'
                  ? 0.44
                  : contour.earShape === 'floppy'
                    ? -0.24
                    : 0.06) + contour.earTilt;
    this.earBaseScale = contour.earScale;
    for (const e of this.ears) {
      e.mesh.geometry = nextEarGeo;
      e.tilt = this.earBaseTilt;
      e.group.scale.set(
        this.earBaseScale,
        this.earBaseScale * (contour.earShape === 'capybara' ? 1.05 : contour.earShape === 'caodiniu' ? 0.94 : 1.04),
        this.earBaseScale,
      );
    }
    oldEarGeo.dispose();

    // Re-conform curved eyes, blush, closed arcs, squint slits, nose, mouth, blep, eyebrows & whiskers onto the new face surface
    const isCapyFace = contour.faceShape === 'capybara';
    const isCowFace = contour.faceShape === 'caodiniu';
    const eScale = contour.eyeScale;
    const eAspect = contour.eyeAspect;
    this.eyePatchRx = isCapyFace
      ? 0.076
      : isCowFace
        ? 0.130
        : EYE_MAX_RX * Math.max(1.0, eScale * 1.05);
    this.eyePatchRy = isCapyFace
      ? 0.040
      : isCowFace
        ? 0.060
        : EYE_MAX_RY * Math.max(1.0, eScale * eAspect * 1.05);
    const lyEye = isCapyFace ? 0.172 : isCowFace ? 0.068 : 0.105 - contour.eyeOffsetY * 0.085;
    const bScale = contour.blushScale;

    for (const e of this.eyes) {
      // Iconic Capybara tiny chill horizontal eyes sit HIGH & WIDE; 草地牛 eyes sit low on calf face!
      const lx = isCapyFace
        ? e.s * 0.344 * hw
        : isCowFace
          ? e.s * 0.175 * hw
          : e.s * 0.232 * contour.eyeSpacing;
      const ly = lyEye;
      const oldEye = e.mesh.geometry;
      e.mesh.geometry = this.makeCurvedFacePatchGeo(
        lx,
        ly,
        this.eyePatchRx,
        this.eyePatchRy,
        isCapyFace ? 0.015 : isCowFace ? 0.014 : 0.018,
        22,
        isCapyFace ? 0.012 : isCowFace ? 0.020 : 0.032,
      );
      oldEye.dispose();

      const oldBlush = e.blush.geometry;
      e.blush.geometry = this.makeCurvedFacePatchGeo(
        lx + e.s * (isCapyFace ? 0.020 * hw : isCowFace ? 0.10 * hw : 0.06 * hw),
        ly - (isCapyFace ? 0.095 : isCowFace ? 0.13 : 0.155),
        (isCapyFace ? 0.078 : isCowFace ? 0.082 : 0.10) * bScale,
        (isCapyFace ? 0.045 : isCowFace ? 0.044 : 0.056) * bScale,
        0.017,
        8,
      );
      oldBlush.dispose();

      const arcHalf = isCapyFace ? 0.058 : isCowFace ? 0.092 : 0.132 * eScale;
      e.closedArcTube.update(
        (t, out) => {
          const x = lx + mix(-arcHalf, arcHalf, t);
          const y = ly - (isCapyFace ? 0.004 : isCowFace ? 0.016 : 0.042 * eScale) * Math.sin(t * Math.PI);
          out.set(x, y, this.surfaceZ(x, y) + 0.022);
        },
        (t) => (isCapyFace ? 0.011 : isCowFace ? 0.010 : 0.012) + 0.004 * Math.sin(t * Math.PI),
      );

      e.squintSlitTube.update(
        (t, out) => {
          const x = lx + mix(-arcHalf, arcHalf, t);
          const y = isCapyFace
            ? ly + 0.010 * Math.sin(t * Math.PI)
            : isCowFace
              ? ly - 0.004 * Math.sin(t * Math.PI) + e.s * (t - 0.5) * 0.018
              : ly - 0.012 * eScale * Math.sin(t * Math.PI) - e.s * (t - 0.5) * 0.016 * eScale;
          out.set(x, y, this.surfaceZ(x, y) + 0.022);
        },
        (t) => (isCapyFace ? 0.010 : isCowFace ? 0.010 : 0.011) + 0.004 * Math.sin(t * Math.PI),
      );

      const happyHalf = isCapyFace ? 0.060 : isCowFace ? 0.092 : 0.128 * eScale;
      e.happyArcTube.update(
        (t, out) => {
          const x = lx + mix(-happyHalf, happyHalf, t);
          const y =
            ly -
            (isCapyFace ? 0.005 : isCowFace ? 0.006 : 0.014) +
            (isCapyFace ? 0.026 : isCowFace ? 0.028 : 0.050 * eScale) * Math.sin(t * Math.PI);
          out.set(x, y, this.surfaceZ(x, y) + 0.022);
        },
        (t) => (isCapyFace ? 0.011 : isCowFace ? 0.010 : 0.012) + 0.004 * Math.sin(t * Math.PI),
      );
    }

    if (isCowFace) {
      this.caodiniuRig.syncFaceContour((x, y) => this.surfaceZ(x, y), lyEye);
    }

    const NY = isCapyFace ? 0.094 : isCowFace ? -0.145 : -0.042 - contour.noseOffsetY * 0.055;
    this.noseBaseY = NY;
    const oldNoseGeo = this.noseMesh.geometry;
    this.noseMesh.geometry = this.buildNoseGeometry(contour.noseShape, contour.noseScale);
    oldNoseGeo.dispose();
    this.noseMesh.position.set(0, NY, this.surfaceZ(0, NY) + (isCapyFace ? 0.016 : isCowFace ? 0.005 : 0.020));

    const mouthAnchorY = isCapyFace ? -0.100 : isCowFace ? -0.262 : -0.092 - contour.mouthOffsetY * 0.048;
    const yawnZ =
      Math.max(
        this.surfaceZ(0, mouthAnchorY),
        this.surfaceZ(0.065, mouthAnchorY),
        this.surfaceZ(0, mouthAnchorY - 0.06),
      ) + 0.030;
    this.yawnGroup.position.set(0, mouthAnchorY, yawnZ);
    this.yowlGroup.position.set(0, mouthAnchorY, yawnZ + 0.001);
    this.lickTongueMesh.position.set(0, -0.112, this.surfaceZ(0, -0.112) + 0.032);
    this.updateMouthTube(contour.mouthShape, contour.mouthScale, NY, contour.mouthOffsetY);

    const blepY = NY - 0.034 - contour.mouthOffsetY * 0.048;
    const blepZ = Math.max(this.surfaceZ(0, blepY), this.surfaceZ(0, blepY - 0.025)) + 0.022;
    this.blepMesh.position.set(0, blepY, blepZ);
    this.blepMesh.rotation.x = 0;
    this.blepMesh.scale.setScalar(contour.mouthScale);

    const oldWhiskers = this.whiskerMesh.geometry;
    this.whiskerMesh.geometry = this.buildWhiskersGeometry();
    oldWhiskers.dispose();
    this.whiskerMesh.visible = contour.whiskerLength > 0.01;

    const oldBrows = this.eyebrowMesh.geometry;
    this.eyebrowMesh.geometry = this.buildEyebrowsGeometry(contour);
    oldBrows.dispose();
    this.eyebrowMesh.visible = contour.eyebrowStyle !== 'none';

    if (this.sleepMaskStyleRigs.size > 0) {
      const nextMaskBodyGeo = buildSleepMaskBodyGeometry(
        (x, y) => this.surfaceZ(x, y),
        contour.eyeOffsetY,
        contour.eyeSpacing,
      );
      const oldMaskBodyGeo = this.sleepMaskBodyGeo;
      this.sleepMaskBodyGeo = nextMaskBodyGeo;
      const maskHost = this.buildSleepMaskHost(contour);
      for (const rig of this.sleepMaskStyleRigs.values()) {
        rig.updateContour(nextMaskBodyGeo, maskHost);
      }
      oldMaskBodyGeo?.dispose();
    }
  }

  /** Mathematically exact Z depth on the sculpted front face at headMount-local (x, y). */
  private surfaceZ(x: number, y: number): number {
    const ly = HEAD_CY + y;
    const R = Math.max(0.05, this.radiusAtY(ly));
    const ux = clamp(x / R, -0.985, 0.985);
    const jawSq = this.currentContour.jawSquareness;
    let uz: number;
    if (jawSq > 0.02) {
      const headMask = smoothstep(1.24, 1.46, ly) * (1 - smoothstep(1.90, 1.97, ly));
      const sq = jawSq * headMask;
      if (sq > 0.005) {
        const n = mix(2.0, 4.4, sq);
        uz = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(ux), n)), 1 / n);
      } else {
        uz = Math.sqrt(Math.max(0, 1 - ux * ux));
      }
    } else {
      uz = Math.sqrt(Math.max(0, 1 - ux * ux));
    }
    const frontW = smoothstep(0.0, 0.35, uz);
    return R * Z_SCALE * uz + this.evalFaceSculptDz(x, ly, this.currentContour) * frontW;
  }

  private makeCurvedFacePatchGeo(
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    zOffset: number,
    segs = 16,
    domeBulge = 0,
  ): THREE.PlaneGeometry {
    const geo = new THREE.PlaneGeometry(2, 2, segs, segs);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i);
      const v = pos.getY(i);
      const x = cx + u * rx;
      const y = cy + v * ry;
      const rSq = Math.min(1, u * u + v * v);
      const bulge = domeBulge > 0 ? domeBulge * Math.pow(Math.max(0, 1 - rSq), 0.72) : 0;
      pos.setXYZ(i, x, y, this.surfaceZ(x, y) + zOffset + bulge);
    }
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    return geo;
  }

  private spineWeight(y: number): number {
    return smoothstep(0.14, 1.75, y) ** 1.45;
  }

  private sinkWeight(y: number): number {
    return smoothstep(0.18, BODY_H, y);
  }

  private attachLocal(local: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
    const w = this.spineWeight(local.y);
    const swell =
      1 +
      this.bend.bellySwell * smoothstep(1.30, 0.65, local.y) * smoothstep(0.0, 0.25, local.y);
    return out
      .set(
        local.x * swell + this.bend.x * w,
        local.y * (1 - this.bend.squash * this.sinkWeight(local.y)),
        local.z * swell + this.bend.z * w,
      )
      .applyMatrix4(this.catRoot.matrixWorld);
  }

  /**
   * Pushes spine bend + rigid head rotation to the GPU CAT_BODY vertex shader (zero CPU loop,
   * zero computeVertexNormals, zero per-frame PCIe vertex upload!).
   */
  private deformCatBody(): void {
    this.furSystem.setBodyDeform(
      this.bend.x,
      this.bend.z,
      this.bend.squash,
      this.bend.bellySwell,
      this.headRot.pitch,
      this.headRot.yaw,
      this.headRot.roll,
    );
  }

  private placeHeadAndCollar(): void {
    const wHead = this.spineWeight(HEAD_CY);
    const sHead = this.sinkWeight(HEAD_CY);
    this.headMount.position.set(
      this.bend.x * wHead,
      HEAD_CY * (1 - this.bend.squash * sHead),
      this.bend.z * wHead,
    );
    this.headMount.rotation.set(this.headRot.pitch, this.headRot.yaw, this.headRot.roll, 'YXZ');

    if (!this.collarGroup.visible) return;
    // Capybara & 草地牛 share broad/pear neck profiles: hug upper chest/neck cleanly without buried clipping!
    const isPearNeck = this.isCapybara || this.isCaodiniu;
    const y = this.isCapybara
      ? 1.15 - 0.07 * clamp(this.headRot.pitch + 0.06, 0, 0.45)
      : this.isCaodiniu
        ? 0.98 - 0.06 * clamp(this.headRot.pitch + 0.06, 0, 0.45)
        : this.collarY - 0.18 * clamp(this.headRot.pitch + 0.06, 0, 0.45);
    const refR = isPearNeck
      ? Math.min(this.radiusAtY(y), this.radiusAtY(y + 0.16))
      : this.radiusAtY(y);
    const s = refR / Math.max(0.05, this.collarR);
    if (isPearNeck) {
      const headW = smoothstep(1.16, 1.38, y);
      const volExpand = 1 + this.bend.squash * 0.24 * (1 - headW) * smoothstep(0, 0.25, y);
      const sx = this.isCaodiniu ? 0.85 : 0.86;
      const sz = this.isCaodiniu ? 1.02 : 1.04;
      this.collarGroup.scale.set(s * sx * volExpand, 0.88, s * sz * volExpand);
    } else {
      this.collarGroup.scale.set(s, 1, s);
    }
    const w = this.spineWeight(y);
    const dw = (this.spineWeight(y + 0.01) - this.spineWeight(y - 0.01)) / 0.02;
    this.collarGroup.position.set(
      this.bend.x * w,
      y * (1 - this.bend.squash * this.sinkWeight(y)),
      this.bend.z * w,
    );
    const tx = clamp(Math.atan(this.bend.z * dw) * 0.45, -0.16, 0.16);
    const tz = clamp(-Math.atan(this.bend.x * dw) * 0.45, -0.16, 0.16);
    this.collarGroup.rotation.set(tx, 0, tz);
    this.bellGroup.rotation.set(-tx, 0, -tz);
  }

  // ---- Public API ----

  public resize(): void {
    const parent = this.canvas.parentElement;
    const w = Math.max(1, parent ? parent.clientWidth : this.canvas.clientWidth || 640);
    const h = Math.max(1, parent ? parent.clientHeight : this.canvas.clientHeight || 420);
    const g = this.desktopStage?.geometry;
    // Cap expanded full-monitor handover stage at 1.0 DPR and boost desk sharpness to 2.0 DPR (1.5 in game mode).
    const targetDpr = g ? 1.0 : Math.min(this.gameActive ? 1.5 : 2.0, window.devicePixelRatio || 1);
    const dprChanged = Math.abs(this.renderer.getPixelRatio() - targetDpr) > 1e-3;
    if (dprChanged) this.renderer.setPixelRatio(targetDpr);
    this.renderer.getSize(this.viewportSize);
    if (dprChanged || w !== this.viewportSize.x || h !== this.viewportSize.y) {
      this.renderer.setSize(w, h, false);
    }
    if (g) {
      // Extend the original frustum beyond the desk. Its original pixels and
      // the camera distance calculated from its aspect keep their placement.
      this.camera.setViewOffset(g.baseWidth, g.baseHeight, -g.offsetX, -g.offsetY, w, h);
    } else {
      if (this.camera.view?.enabled) this.camera.clearViewOffset();
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }
    this.lastCamKey = '';
    if (g && !this.disposed) this.renderer.render(this.scene, this.camera);
  }

  public renderSnapshot(): void {
    if (!this.disposed && !this.isContextLost()) this.renderer.render(this.scene, this.camera);
  }

  public onDesktopStageCancelled(id: number): void {
    if (this.desktopStage?.owns(id)) this.cancelHandover();
  }

  public start(): void {
    if (this.disposed || this.rafId !== null || this.idleTimer !== null) return;
    this.lastFrameMs = performance.now();
    this.nextActiveFrameMs = 0;
    this.directRafMs = null;
    this.isIdlePacing = false;
    this.rafId = requestAnimationFrame(this.renderFrame);
  }

  public stop(): void {
    // This engine is no longer rendering. A hidden decoder must not keep
    // advancing independently and reveal a stale character when we resume.
    if (this.isHandoverActive()) this.cancelHandover();
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.idleTimer !== null) {
      window.clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
    this.isIdlePacing = false;
    this.nextActiveFrameMs = 0;
    this.directRafMs = null;
  }

  public setGameActive(active: boolean): void {
    const next = Boolean(active);
    if (this.gameActive === next) return;
    this.gameActive = next;
    this.resize();
    if (!next && !this.disposed && this.idleTimer !== null && !this.isIdlePacing) {
      window.clearTimeout(this.idleTimer);
      this.idleTimer = null;
      this.nextActiveFrameMs = 0;
      this.rafId = requestAnimationFrame(this.renderFrame);
    }
  }

  public setFpsCap(cap: number): void {
    this.fpsCap = cap === 30 ? 30 : cap === 60 ? 60 : 0;
  }

  public setEyeGazeMode(mode: 'screen' | 'window'): void {
    const next = mode === 'screen' ? 'screen' : 'window';
    if (this.eyeGazeMode !== next) {
      this.eyeGazeMode = next;
      this.cursorActiveAt = this.elapsed;
      this.wakeRendering();
    }
  }

  /// #218: OBS / Live screen anchor — where the cat sits in the stream scene, so gaze is
  /// computed relative to the anchor instead of the raw screen center (corner overlays can
  /// look into the game instead of off the nearest border).
  public setScreenGazeAnchor(anchor: ScreenGazeAnchorPoint | null): void {
    const next = anchor
      ? {
          x: clamp(Number.isFinite(anchor.x) ? anchor.x : 0.5, 0, 1),
          y: clamp(Number.isFinite(anchor.y) ? anchor.y : 0.5, 0, 1),
        }
      : null;
    if (this.screenGazeAnchor?.x === next?.x && this.screenGazeAnchor?.y === next?.y) {
      return;
    }
    this.screenGazeAnchor = next;
    this.cursorActiveAt = this.elapsed;
    this.wakeRendering();
  }

  // ---- External 3D Fishing Mode Hook & Wearable Golden Crown (#v5.1.9) ----

  /// While a hook is set, the external controller (DesktopFishingController) owns the frame
  /// and all desk/pet input is suppressed; clearing it restores normal interaction.
  public setExternalRenderHook(hook: ((dt: number) => void) | null): void {
    this.externalRenderHook = hook;
    if (hook) {
      this.petting = false;
      this.petUntil = -100;
      this.chinUntil = -100;
      this.boopUntil = -100;
      this.idleAct = null;
      this.paws.L.down = false;
      this.paws.L.keyId = null;
      this.paws.R.down = false;
      this.paws.R.keyId = null;
      this.tailTap.down = false;
      this.tailTap.reach = 0;
      this.tailTap.keyId = null;
      this.leftMouseDown = false;
      this.rightMouseDown = false;
      this.lastKey = -100;
      this.lastMouse = -100;
      this.sShift.x = 0;
      this.sShift.v = 0;
      this.sHunch.x = 0;
      this.sHunch.v = 0;
      for (const popup of this.popups) {
        this.scene.remove(popup.sprite);
        popup.sprite.material.dispose();
      }
      this.popups.length = 0;
      this.resetPetRub();
      this.sleepAmt = 0;
      this.sleepMaskAmt = 0;
      this.sleepMaskGroup.visible = false;
      this.wake('gentle');
      this.wakeRendering();
    } else {
      this.wakeRendering();
    }
  }

  private syncCrownMount(): void {
    if (!this.crownGroup) return;
    if (this.crownGroup.parent !== this.headMount) {
      this.headMount.add(this.crownGroup);
    }
    this.crownGroup.visible = this.crownVisible && !isNonCatBreedId(this.currentSkin?.id);
  }

  public setCrownVisible(visible: boolean): void {
    this.crownVisible = visible;
    if (visible && this.knittingPersisted.wearSantaHat) {
      // Crown and Santa Hat share the top-of-head slot (mutually exclusive)
      this.knittingPersisted.wearSantaHat = false;
      this.emitKnittingSnapshot('hat', true);
    }
    if (visible && !this.crownGroup && !this.crownLoading) {
      this.crownLoading = true;
      void import('./fishingCatches3d')
        .then(({ buildRoyalCrown3D, WEARABLE_CROWN_CALIBRATION }) => {
          this.crownLoading = false;
          if (this.disposed || this.crownGroup || !this.crownVisible) return;
          const crown = buildRoyalCrown3D(WEARABLE_CROWN_CALIBRATION.scale);
          crown.position.set(...WEARABLE_CROWN_CALIBRATION.position);
          crown.rotation.set(...WEARABLE_CROWN_CALIBRATION.rotation);
          this.headMount.add(crown);
          this.crownGroup = crown;
          this.syncCrownMount();
          this.wakeRendering();
        })
        .catch(() => {
          this.crownLoading = false;
        });
    }
    this.syncCrownMount();
    this.wakeRendering();
  }

  /// Releases render lists & cached resources after the external fishing overlay disposes so
  /// V8 GC and the GPU process reclaim freed buffers promptly (#v5.1.9 idle memory).
  public onExternalResourcesDisposed(): void {
    if (this.disposed) return;
    try {
      this.renderer.renderLists.dispose();
    } catch {
      // ignore on context loss
    }
    this.releaseCachedResources();
    if (!this.isContextLost()) {
      this.renderer.render(this.scene, this.camera);
    }
  }

  // ---- Rest-Time Knitting & Wearable Handmade Santa Hat Public API (v5.2.0) ----

  private ensureKnittingProps3D(): KnittingProps3D {
    if (!this.knittingProps3d) {
      this.knittingProps3d = new KnittingProps3D();
      this.scene.add(this.knittingProps3d.root);
    }
    return this.knittingProps3d;
  }

  private ensureSantaHat3D(): WearableSantaHat3D {
    if (!this.santaHat3d) {
      this.santaHat3d = new WearableSantaHat3D();
      this.headMount.add(this.santaHat3d.root);
    }
    return this.santaHat3d;
  }

  private canActiveBreedWearSantaHat(): boolean {
    return !isNonCatBreedId(this.currentSkin?.id);
  }

  private syncSantaHatMount(): void {
    if (!this.santaHat3d) return;
    const wantVisible =
      this.knittingPersisted.santaHatUnlocked &&
      this.knittingPersisted.wearSantaHat &&
      !this.crownVisible;
    if (this.santaHat3d.root.parent !== this.headMount) {
      this.headMount.add(this.santaHat3d.root);
    }
    this.santaHat3d.snapVisible(wantVisible && this.canActiveBreedWearSantaHat());
  }

  private emitKnittingSnapshot(
    reason: 'start' | 'progress' | 'stop' | 'unlocked' | 'hat',
    force = false,
  ): void {
    if (!this.onKnittingChange) return;
    const now = performance.now();
    const minGap = this.knittingTimeScale > 1 ? 120 : 2000;
    if (!force && now - this.knittingLastEmitMs < minGap) return;
    this.knittingLastEmitMs = now;
    this.onKnittingChange(this.getKnittingSnapshot(), reason);
  }

  public getKnittingSnapshot(): KnittingSnapshot {
    return buildKnittingSnapshot(this.knittingPersisted, {
      active: this.knittingActive,
      sessionSeconds: this.knittingSessionSec,
      targetSeconds: KNITTING_TARGET_SECONDS,
    });
  }

  public setKnittingState(state: Partial<KnittingPersistedState>): void {
    const prevWear = this.knittingPersisted.wearSantaHat;
    const prevUnlocked = this.knittingPersisted.santaHatUnlocked;
    const merged = normalizeKnittingPersisted({
      ...this.knittingPersisted,
      ...state,
    });
    this.knittingPersisted = merged;
    const wearChanged =
      prevWear !== merged.wearSantaHat || prevUnlocked !== merged.santaHatUnlocked;
    if (merged.wearSantaHat && merged.santaHatUnlocked) {
      if (this.crownVisible) {
        this.crownVisible = false;
        if (this.crownGroup) this.crownGroup.visible = false;
      }
      if (wearChanged || !this.santaHat3d) {
        this.ensureSantaHat3D();
        this.syncSantaHatMount();
      }
    } else if (this.santaHat3d) {
      this.santaHat3d.snapVisible(false);
    }
    if (wearChanged) {
      this.emitKnittingSnapshot('hat', true);
      this.wakeRendering();
    }
  }

  public setKnittingEnabled(enabled: boolean): void {
    const next = Boolean(enabled);
    if (this.knittingPersisted.enabled === next) return;
    this.knittingPersisted.enabled = next;
    if (!next && this.knittingActive) {
      this.stopKnittingInternal(false);
    }
    this.emitKnittingSnapshot('stop', true);
  }

  public setKnittingTimeScale(scale: number): void {
    this.knittingTimeScale = Number.isFinite(scale) && scale > 0 ? clamp(scale, 1, 7200) : 1;
  }

  public setSantaHatVisible(visible: boolean, animate = true): void {
    const next = Boolean(visible);
    if (next) {
      this.knittingPersisted.santaHatUnlocked = true;
      this.knittingPersisted.wearSantaHat = true;
      if (this.crownVisible) {
        this.crownVisible = false;
        if (this.crownGroup) this.crownGroup.visible = false;
      }
      const hat = this.ensureSantaHat3D();
      this.syncSantaHatMount();
      if (this.canActiveBreedWearSantaHat()) {
        if (animate) {
          hat.triggerPopIn(false);
          this.santaHatPopUntil = this.elapsed + 1.2;
        } else {
          hat.snapVisible(true);
        }
      }
    } else {
      this.knittingPersisted.wearSantaHat = false;
      if (this.santaHat3d) {
        if (animate) {
          this.santaHatPopUntil = this.elapsed + 0.65;
        } else {
          this.santaHat3d.snapVisible(false);
        }
      }
    }
    this.emitKnittingSnapshot('hat', true);
    this.wakeRendering();
  }

  private canActiveBreedKnit(): boolean {
    return !isNonCatBreedId(this.currentSkin?.id);
  }

  public startKnittingDemo(): void {
    if (!this.canActiveBreedKnit()) return;
    this.asleep = false;
    this.knittingFinishedThisIdle = false;
    this.beginKnittingSession();
  }

  public stopKnitting(): void {
    if (!this.knittingActive) return;
    this.stopKnittingInternal(false);
  }

  private beginKnittingSession(): void {
    if (!this.canActiveBreedKnit()) return;
    this.ensureKnittingProps3D();
    this.knittingActive = true;
    this.knittingSessionSec = 0;
    this.knittingPersisted.sessionsCount += 1;
    this.idleAct = null;
    this.isCross = false;
    this.knitNextGlanceAt = this.elapsed + 9.0 + Math.random() * 5.0;
    this.knitGlanceUntil = -100;
    this.emitKnittingSnapshot('start', true);
    this.wakeRendering();
  }

  private stopKnittingInternal(caughtByUser: boolean): void {
    if (!this.knittingActive) return;
    this.knittingActive = false;
    this.knitGlanceUntil = -100;
    if (caughtByUser) {
      this.sSquash.kick(-0.26);
      this.sEars.kick(1.45);
    }
    this.emitKnittingSnapshot('stop', true);
    this.wakeRendering();
  }

  private triggerSantaHatUnlockCelebration(): void {
    this.knittingPersisted.santaHatUnlocked = true;
    this.knittingPersisted.wearSantaHat = true;
    this.knittingPersisted.santaHatBubbleDismissed = false;
    if (this.crownVisible) {
      this.crownVisible = false;
      if (this.crownGroup) this.crownGroup.visible = false;
    }
    this.knittingActive = false;
    this.knittingFinishedThisIdle = true;
    this.knitGlanceUntil = -100;
    // Stay awake & proud wearing the newly knitted Santa Hat before getting sleepy again
    this.lastInput = this.elapsed;

    const hat = this.ensureSantaHat3D();
    this.syncSantaHatMount();
    hat.triggerPopIn(true);
    this.santaHatPopUntil = this.elapsed + 1.8;

    this.sSquash.kick(-0.42);
    this.sEars.kick(2.4);
    this.headMount.updateMatrixWorld(false);
    const fxMat = this.headMount.matrixWorld;
    for (const side of [-1, 0, 1] as const) {
      const fxPos = new THREE.Vector3(side * 0.34, 0.56 + (side === 0 ? 0.14 : 0), 0.14).applyMatrix4(
        fxMat,
      );
      this.spawnFx(
        side === 0 ? 'heart' : 'sparkle',
        fxPos,
        new THREE.Vector3(side * 0.24, 0.52, 0.04),
        side === 0 ? 0.25 : 0.24,
        1.45,
      );
    }
    this.emitKnittingSnapshot('unlocked', true);
    this.wakeRendering();
  }

  public isContextLost(): boolean {
    if (this.disposed) return true;
    try {
      return this.renderer.getContext().isContextLost();
    } catch {
      return true;
    }
  }

  public releaseCachedResources(): void {
    if (this.disposed) return;
    if (this.popups.length === 0) {
      evictIdlePopupTextures();
    }
    if (!this.treatActive && this.treatPopScale <= 0.01) {
      for (const tex of this.treatPouchTexCache.values()) disposeCanvasTexture(tex);
      this.treatPouchTexCache.clear();
      for (const tex of this.treatPureeTexCache.values()) disposeCanvasTexture(tex);
      this.treatPureeTexCache.clear();
    }
  }

  private buildSleepMaskHost(contour = this.currentContour): SleepMask3DHost {
    return {
      surfaceZ: (x, y) => this.surfaceZ(x, y),
      registerToyMat: (opts) => this.registerToyMat(opts),
      headRadiusAt: (y) => this.radiusAtY(HEAD_CY + y) * (1 + contour.jawSquareness * 0.04),
      zScale: Z_SCALE,
      eyeOffsetY: contour.eyeOffsetY,
      eyeSpacing: contour.eyeSpacing,
    };
  }

  private buildMoyuSleepMask(): void {
    const host = this.buildSleepMaskHost();
    const bodyGeo = buildSleepMaskBodyGeometry(
      host.surfaceZ,
      host.eyeOffsetY ?? 0,
      host.eyeSpacing ?? 1,
    );
    this.sleepMaskBodyGeo = bodyGeo;
    for (const style of MOYU_SLEEP_MASK_STYLES) {
      const rig = buildSleepMaskStyleRig(style, bodyGeo, host);
      rig.group.visible = style === this.moyuSleepMaskStyle;
      this.sleepMaskStyleGroups.set(style, rig.group);
      this.sleepMaskStyleRigs.set(style, rig);
      this.sleepMaskGroup.add(rig.group);
    }
    this.sleepMaskGroup.visible = false;
    this.headMount.add(this.sleepMaskGroup);
  }

  private applySleepMaskStyleVisibility(): void {
    for (const [style, group] of this.sleepMaskStyleGroups) {
      group.visible = style === this.moyuSleepMaskStyle;
    }
  }

  private clearMoyuFxSprites(): void {
    for (const fx of this.moyuFxList) {
      this.scene.remove(fx.sprite);
      (fx.sprite.material as THREE.SpriteMaterial).dispose();
    }
    this.moyuFxList.length = 0;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.clearMoyuFxSprites();
    this.cancelHandover();
    this.canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
    this.stop();
    if (this.knittingProps3d) {
      this.scene.remove(this.knittingProps3d.root);
      this.knittingProps3d.dispose();
      this.knittingProps3d = null;
    }
    if (this.santaHat3d) {
      this.santaHat3d.root.removeFromParent();
      this.santaHat3d.dispose();
      this.santaHat3d = null;
    }
    this.capybaraTangerine.dispose();
    this.caodiniuRig.dispose();
    this.pawGeoPlush.dispose();
    this.pawGeoHoof.dispose();
    this.nameTag3d.dispose();
    this.desk.dispose();
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const mat = mesh.material;
      if (Array.isArray(mat)) {
        for (const m of mat) {
          const anyMat = m as unknown as { map?: THREE.Texture | null };
          anyMat.map?.dispose();
          m.dispose();
        }
      } else if (mat) {
        const anyMat = mat as unknown as { map?: THREE.Texture | null };
        anyMat.map?.dispose();
        mat.dispose();
      }
    });
    for (const tex of this.treatPouchTexCache.values()) disposeCanvasTexture(tex);
    this.treatPouchTexCache.clear();
    for (const tex of this.treatPureeTexCache.values()) disposeCanvasTexture(tex);
    this.treatPureeTexCache.clear();
    this.capGeoStart.dispose();
    this.capGeoEnd.dispose();
    disposeSharedActorLayer();
    disposeSpriteTexCache();
    this.renderer.dispose();
    try {
      this.renderer.forceContextLoss();
    } catch {
      // Ignore if context already lost
    }
  }

  private readonly renderFrame = (nowMs: number): void => {
    if (this.disposed) return;
    const frameId = this.rafId;

    // Continuously track native display VSync interval across direct rAF pairs so dragging
    // from a 60 Hz monitor onto a 90/120/144/240 Hz display updates pacing immediately (PR #141).
    if (this.directRafMs !== null && nowMs > this.directRafMs) {
      const gap = nowMs - this.directRafMs;
      if (gap >= 2.5 && gap <= 25) {
        this.refreshMs = Math.min(1000 / 60, gap);
      }
    }
    this.directRafMs = nowMs;

    // Phase-locked pure VSync rAF cadence gating while active (30 FPS eco or 60 FPS cap):
    // skips WebGL draw calls on surplus high-Hz VSync edges without Windows unfocused setTimeout 15.6ms jitter!
    const gameEcoActive = this.gameActive && this.fpsCap !== 60;
    const eco30 = gameEcoActive || this.fpsCap === 30;
    if (!this.isIdlePacing && this.nextActiveFrameMs > 0) {
      const margin = Math.min(2.2, this.refreshMs * 0.35);
      if (nowMs + margin < this.nextActiveFrameMs) {
        this.rafId = requestAnimationFrame(this.renderFrame);
        return;
      }
    }

    const workStart = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;
    this.update(dt);
    this.externalRenderHook?.(dt);
    if (this.externalRenderHook && !this.privacyMode && !this.treatActive) {
      this.updateNameTag3D(dt);
      this.catRoot.updateMatrixWorld(true);
    }
    this.renderer.render(this.scene, this.camera);

    if (this.rafId !== frameId) return;

    const moyuPropSettling =
      (this.sleepMaskAmt > 0.005 && this.sleepMaskAmt < 0.995) ||
      (this.coffeeCupAmt > 0.005 && this.coffeeCupAmt < 0.995) ||
      (this.coffeeSteamAmt > 0.005 && this.coffeeSteamAmt < 0.995) ||
      (this.piggyBankAmt > 0.005 && this.piggyBankAmt < 0.995) ||
      (this.todoStandAmt > 0.005 && this.todoStandAmt < 0.995) ||
      (this.piggyHoverAmt > 0.005 && this.piggyHoverAmt < 0.995) ||
      (this.coffeeHoverAmt > 0.005 && this.coffeeHoverAmt < 0.995) ||
      (this.todoHoverAmt > 0.005 && this.todoHoverAmt < 0.995) ||
      (this.bothRightCamAmt > 0.005 && this.bothRightCamAmt < 0.995) ||
      Math.abs(this.sPiggyBounce.x) > 0.01 ||
      Math.abs(this.sPiggyBounce.v) > 0.02 ||
      Math.abs(this.sCoffeeBounce.x) > 0.01 ||
      Math.abs(this.sCoffeeBounce.v) > 0.02 ||
      Math.abs(this.sTodoBounce.x) > 0.01 ||
      Math.abs(this.sTodoBounce.v) > 0.02 ||
      this.skitSipActive ||
      this.skitSipGrip > 0.005 ||
      this.skitPeek > 0.005 ||
      this.moyuFxList.length > 0;
    const headsetSettling =
      moyuPropSettling ||
      Math.abs(this.sHeadset.v) > 0.02 ||
      Math.abs(this.sHeadset.x - (this.headsetOn ? 1 : 0)) > 0.01;

    // Sleep particles continue drawing at the idle rate.
    const busy =
      this.elapsed - this.lastInput < 3.0 ||
      this.elapsed - this.cursorActiveAt < 2.4 ||
      this.isCross ||
      this.petting ||
      this.idleAct !== null ||
      this.scruffAmt > 0.02 ||
      this.dizzyAmt > 0.02 ||
      (this.peekAmt > 0.01 && this.peekAmt < 0.99) ||
      Math.abs(this.sPeek.v) > 0.02 ||
      Math.abs(this.sPeekHover.v) > 0.02 ||
      this.boopAmt > 0.02 ||
      this.chinAmt > 0.02 ||
      this.tailGlanceAmt > 0.02 ||
      this.tailYowlAmt > 0.02 ||
      this.tailRecoil > 0.02 ||
      this.isHandoverActive() ||
      this.treatActive ||
      Boolean(this.externalRenderHook) ||
      this.treatPopScale > 0.01 ||
      this.treatLickAmt > 0.01 ||
      this.treatBlissAmt > 0.01 ||
      this.elapsed < this.curiousUntil ||
      (this.desk.isGamepadActive() && (this.gpInputLive || this.gpTailReach > 0.02 || this.elapsed - this.lastGamepadInput < 1.25)) ||
      this.popups.length > 0 ||
      this.fxList.some((fx) => fx.kind !== 'z') ||
      (this.sleepAmt > 0.02 && this.sleepAmt < 0.98) ||
      (this.knitAmt > 0.01 && this.knitAmt < 0.96) ||
      this.elapsed < this.santaHatPopUntil ||
      (this.privacyClose > 0.01 && this.privacyClose < 0.99) ||
      (this.privacyMode && this.elapsed - this.privacyTypingAt < 0.5) ||
      headsetSettling ||
      this.elapsed < this.director.celebrateUntil ||
      Math.abs(this.director.celebrateHop.x) > 0.004 ||
      Math.abs(this.director.celebrateHop.v) > 0.01 ||
      Math.abs(this.sOrbitAz.v) > 0.05 ||
      Math.abs(this.sOrbitEl.v) > 0.05;

    // Trigger one-time OS working-set trim & idle popup texture eviction once deeply asleep
    if (this.sleepAmt > 0.96) {
      if (!this.sleepTrimSent) {
        this.sleepTrimSent = true;
        if (this.popups.length === 0) {
          evictIdlePopupTextures();
        }
        this.onDeepSleep?.();
      }
    } else if (this.sleepAmt < 0.2) {
      this.sleepTrimSent = false;
    }

    // Smart adaptive frame pacing:
    // - While active/busy: phase-locked pure VSync rAF (immediately respects 60/30 FPS cap across
    //   60/90/120/144/240 Hz live monitor switches with zero Windows unfocused setTimeout jitter!)
    // - While a handover is preparing (`pending`): pace the stationary 3D cat at ~15 FPS so
    //   slow/integrated GPUs (e.g. Loongson / WebKitGTK) devote main-thread & GPU bandwidth to
    //   asset decoding + stage expansion; `onReady` immediately wakes full-speed playback.
    // - Idle awake: ~18 FPS (55ms); Deep sleep: ~12 FPS (85ms) via low-power timer
    const handoverPending =
      this.film !== null && !this.film.visible && this.film.player.state === 'pending';
    if (busy && !handoverPending) {
      if (gameEcoActive) {
        // Heavy GPU / CAD / game foreground: release VSync rAF between frames so Chromium's
        // compositor & Windows DWM/MPO/VRR stay idle instead of waking at 120-240 Hz over DirectX viewports.
        this.nextActiveFrameMs = 0;
        this.directRafMs = null;
        const workMs = performance.now() - workStart;
        const sleepMs = Math.max(8, Math.round(42 - workMs - this.refreshMs * 0.35));
        this.rafId = null;
        this.isIdlePacing = false;
        this.idleTimer = window.setTimeout(() => {
          this.idleTimer = null;
          if (this.disposed) return;
          this.rafId = requestAnimationFrame(this.renderFrame);
        }, sleepMs);
        return;
      }
      const interval = 1000 / (eco30 ? 30 : 60);
      const prev = this.nextActiveFrameMs;
      this.nextActiveFrameMs =
        prev > 0 && nowMs - prev < interval ? prev + interval : nowMs + interval;
      this.isIdlePacing = false;
      this.rafId = requestAnimationFrame(this.renderFrame);
      return;
    }

    this.nextActiveFrameMs = 0;
    this.directRafMs = null;
    const workMs = performance.now() - workStart;
    const targetMs = handoverPending
      ? 66
      : this.sleepAmt > 0.95
        ? (gameEcoActive ? 110 : 85)
        : this.knittingActive
          ? (gameEcoActive ? 55 : 33)
          : (gameEcoActive ? 75 : 55);
    const sleepMs = Math.max(4, Math.round(targetMs - workMs - this.refreshMs * 0.35));

    this.rafId = null;
    this.isIdlePacing = true;
    this.idleTimer = window.setTimeout(() => {
      this.idleTimer = null;
      this.isIdlePacing = false;
      if (this.disposed) return;
      this.rafId = requestAnimationFrame(this.renderFrame);
    }, sleepMs);
  };

  public setCatSkin(skin: CatSkinConfig): void {
    this.clearPendingHandoverCoalesce(true);
    if (this.film) this.releaseCastHandover();
    this.currentSkin = skin;
    this.monologueDirector.setBreed(skin.id);
    const nextCapy = isCapybaraBreedId(skin.id);
    if (nextCapy !== this.isCapybara) {
      this.isCapybara = nextCapy;
      this.capybaraTangerine.reset();
      if (this.idleAct) this.idleAct = null;
      this.capyChewAmt = 0;
      this.capyChewPuff = 0;
      this.capyEarFlutterL = 0;
      this.capyEarFlutterR = 0;
    }
    const nextCow = isCaodiniuBreedId(skin.id);
    if (nextCow !== this.isCaodiniu) {
      this.isCaodiniu = nextCow;
      if (this.idleAct) this.idleAct = null;
      this.cowSighSlump = 0;
      this.cowSighFurrow = 0;
      this.cowGlareFurrow = 0;
      this.cowGlareAsym = 0;
      this.cowGlareGazeX = 0;
      this.cowGlareYaw = 0;
      this.cowRuminateAmt = 0;
      this.cowRuminateShiftX = 0;
    }
    if (skin.id === 'dafeiyu') {
      if (this.treatActive) this.stopTreatMode();
      return;
    }
    this.applyContourGeometry(skin);
    this.syncCrownMount();
    if (this.santaHat3d) {
      this.santaHat3d.snapVisible(
        !isNonCatBreedId(skin.id) &&
          this.knittingPersisted.santaHatUnlocked &&
          this.knittingPersisted.wearSantaHat &&
          !this.crownVisible,
      );
    }
    this.syncSantaHatMount();
    const p = resolveFurPalette3D(skin, this.renderStyle);
    this.currentPalette = p;
    this.furSystem.applyPalette(p, skin.spots || []);
    this.desk.setAccentColors(p.accent, p.accentRight);
    this.desk.setStyle(this.renderStyle);

    this.toeMat.color.set(p.toe);
    this.toeBeanMat.color.set(p.isDarkFur ? '#634856' : '#f4a0b2');
    this.whiskerMat.color.set(p.whisker);
    this.whiskerMat.opacity = p.whiskerOpacity;
    this.blushMat.color.set(p.blush || '#f4889e');
    this.lidArcMat.color.set(p.lid);
    this.squintMat.color.set(p.squintLine);
    this.tuckLineMat.color.set(p.isDarkFur ? '#b2b8c4' : '#7b6e64');
    this.tuckLineMat.opacity = p.isDarkFur ? 0.36 : 0.24;

    const showNose = Boolean(p.nose) && this.currentContour.noseShape !== 'none';
    this.mouthEnabled = Boolean(p.mouth) && this.currentContour.mouthShape !== 'none';
    this.faceGroup.visible = showNose || this.mouthEnabled;
    this.noseMesh.visible = showNose;
    this.mouthTube.mesh.visible = this.mouthEnabled;
    this.philtrumTube.mesh.visible =
      showNose &&
      this.mouthEnabled &&
      (this.currentContour.mouthShape === 'w' ||
        this.currentContour.mouthShape === 'blep' ||
        this.currentContour.mouthShape === 'capybara');
    this.blepMesh.visible = this.mouthEnabled && this.currentContour.mouthShape === 'blep';
    if (p.nose) this.noseMat.color.set(p.nose);
    if (p.mouth) this.mouthMat.color.set(p.mouth);
    this.eyebrowMat.color.set(p.eyebrow || p.lid);

    const pupilShapeCode =
      this.currentContour.pupilShape === 'round'
        ? 1
        : this.currentContour.pupilShape === 'slit'
          ? 2
          : this.currentContour.pupilShape === 'dot'
            ? 3
            : this.currentContour.pupilShape === 'star'
              ? 4
              : 0;

    const lashCol = p.isDarkFur ? '#0b0c10' : p.lid;
    for (const e of this.eyes) {
      const topCol = e.s === 1 && p.rightEyeTop ? p.rightEyeTop : p.eyeTop;
      const botCol = e.s === 1 && p.rightEyeBottom ? p.rightEyeBottom : p.eyeBottom;
      (e.mat.uniforms.uEyeTop.value as THREE.Color).set(topCol);
      (e.mat.uniforms.uEyeBottom.value as THREE.Color).set(botCol);
      (e.mat.uniforms.uPupilCol.value as THREE.Color).set(p.pupil);
      (e.mat.uniforms.uLashCol.value as THREE.Color).set(lashCol);
      e.mat.uniforms.uRestSquint.value = this.currentContour.eyeSquint;
      e.mat.uniforms.uPupilShape.value = pupilShapeCode;
      e.mat.uniforms.uIs3D.value = this.renderStyle === '3d' ? 1.0 : 0.0;
      e.mat.uniforms.uCapyEye.value = this.isCapybara ? 1.0 : 0.0;
      e.mat.uniforms.uCaodiniuEye.value = this.isCaodiniu ? 1.0 : 0.0;
      e.mat.uniforms.uLimbalAmt.value =
        this.renderStyle === '3d' ? (p.isDarkFur ? 0.72 : 0.78) : p.isDarkFur ? 0.22 : 0.56;
    }
    const activePawGeo = this.isCaodiniu ? this.pawGeoHoof : this.pawGeoPlush;
    for (const arm of this.arms) {
      if (arm.paw.geometry !== activePawGeo) arm.paw.geometry = activePawGeo;
      for (const child of arm.paw.children) {
        child.visible = !this.isCaodiniu;
      }
      if (this.isCapybara) {
        // Chunky conical shoulder merged seamlessly inside the upper-chest/flank pear slope
        arm.shoulderLocal.set(arm.s * 0.50, 0.82, 0.02);
      } else if (this.isCaodiniu) {
        // Anchor shoulders cleanly inside the rounded lower-mid flank so plump arms emerge outward at a clean angle (ZERO pointy belly crescent!)
        arm.shoulderLocal.set(arm.s * 0.56, 0.52, 0.14);
      } else {
        arm.shoulderLocal.set(arm.s * 0.54, 0.78, 0.22);
      }
    }
    for (const hp of this.hindPaws) {
      if (hp.mesh.geometry !== activePawGeo) hp.mesh.geometry = activePawGeo;
      for (const child of hp.mesh.children) {
        child.visible = !this.isCaodiniu;
      }
      const side = Math.sign(hp.baseX) || 1;
      if (this.isCapybara) {
        hp.baseX = side * 0.58;
        hp.mesh.scale.set(0.20, 0.115, 0.175);
      } else if (this.isCaodiniu) {
        hp.baseX = side * 0.46;
        hp.mesh.scale.set(0.165, 0.105, 0.155);
      } else {
        hp.baseX = side * 0.56;
        hp.mesh.scale.set(0.185, 0.11, 0.165);
      }
    }
    this.applyEffectiveNameTag3D();
    this.wakeRendering();
  }

  public setRenderStyle(style: RenderStyle3D): void {
    if (this.renderStyle === style) return;
    if (this.film) this.cancelHandover();
    this.renderStyle = style;
    const is3d = style === '3d' ? 1 : 0;
    for (const m of this.headsetShaderMats) {
      m.uniforms.uIs3D.value = is3d;
    }
    for (const m of this.studioToyMats) {
      m.setIs3D(style === '3d');
    }
    this.nameTag3d.setRenderStyle3D(style === '3d');
    if (this.currentSkin) {
      this.setCatSkin(this.currentSkin);
    }
  }

  public isHandoverActive(): boolean {
    return this.film !== null || this.handoverCoalesceTimer !== null;
  }

  private clearPendingHandoverCoalesce(endStage = false): void {
    const hadPending = this.handoverCoalesceTimer !== null;
    if (this.handoverCoalesceTimer !== null) {
      window.clearTimeout(this.handoverCoalesceTimer);
      this.handoverCoalesceTimer = null;
    }
    this.pendingHandoverFrom = null;
    this.pendingHandoverTarget = null;
    if (endStage && hadPending && !this.film) {
      void this.desktopStage?.end();
    }
  }

  private setSeatedCatVisible(visible: boolean): void {
    const show = visible;
    const showTail = show && !this.isCapybara;
    this.catRoot.visible = show;
    this.tailLimb.fill.mesh.visible = showTail;
    for (const c of this.tailLimb.caps) c.visible = showTail;
    for (const arm of this.arms) {
      arm.limb.fill.mesh.visible = show;
      for (const c of arm.limb.caps) c.visible = show;
      arm.paw.visible = show;
    }
    if (!show) {
      this.angerSprite.visible = false;
      this.treatGroup.visible = false;
      for (const st of this.dizzyStars) st.visible = false;
    }
  }

  public cancelHandover(): void {
    const pendingTarget = this.pendingHandoverTarget;
    this.clearPendingHandoverCoalesce(true);
    if (this.film) {
      this.finishCastHandover(false);
    } else if (pendingTarget) {
      this.setCatSkin(pendingTarget);
      this.resetSeatedRestPose();
    }
  }

  private finishCastHandover(completed: boolean): void {
    if (!this.film) return;
    const { nextSkin } = this.film;
    this.releaseCastHandover(completed);
    this.setCatSkin(nextSkin);
    this.resetSeatedRestPose();
    // Motion sampled during the film belongs to the previous cat. Fresh
    // pointer input (or a button still held) can engage the new cat's paw.
    if (completed) this.lastMouse = -Infinity;
    this.lastInput = this.elapsed;
  }

  private releaseCastHandover(allowYowlTail = false, keepStage = false): void {
    const film = this.film;
    if (!film) return;
    this.film = null;
    film.player.dispose();
    if (!keepStage) {
      void this.desktopStage?.end();
    }
    if (film.yowled && !allowYowlTail) catAudio.stopHandoverYowl();
    this.setSeatedCatVisible(true);
    // Reclaim decoded handover bitmap working set shortly after returning to the 3D seated cat
    if (!keepStage && typeof window !== 'undefined' && this.onDeepSleep) {
      window.setTimeout(() => {
        if (!this.disposed && !this.film && this.handoverCoalesceTimer === null) {
          this.onDeepSleep?.();
        }
      }, 2500);
    }
  }

  private handoverInterrupted(): boolean {
    return (
      this.privacyMode ||
      this.treatActive ||
      this.peekEdge !== 'none' ||
      this.peekPreviewEdge !== 'none' ||
      this.isDragging ||
      this.scruffAmt > 0.25
    );
  }

  private matchesCastView(): boolean {
    return (
      this.renderStyle === '3d' &&
      Math.abs(this.orbitAzimuthTarget) < 2 &&
      Math.abs(this.orbitElevTarget - 24.5) < 2 &&
      Math.abs(this.sOrbitAz.x) < 2 &&
      Math.abs(this.sOrbitEl.x - 24.5) < 2
    );
  }

  /** Snaps the live seated cat (body deform, head, ears, eyes, arms, tail) into its neutral idle rest pose. */
  private resetSeatedRestPose(): void {
    this.catRoot.position.copy(this.homePos);
    this.catRoot.rotation.set(0, 0, 0);
    this.catRoot.scale.setScalar(0.90);
    this.bend.x = 0;
    this.bend.z = 0;
    this.bend.squash = 0;
    this.bend.bellySwell = 0;
    this.headRot.pitch = -0.04;
    this.headRot.yaw = 0;
    this.headRot.roll = 0;
    this.tailYowlStartAt = -100;
    this.tailYowlAmt = 0;
    this.tailYowlWidth = 1;
    this.deformCatBody();
    this.placeHeadAndCollar();
    this.yawnGroup.visible = false;
    this.yowlGroup.visible = false;
    this.mouthTube.mesh.visible = this.mouthEnabled;

    const floppy = this.currentContour.earShape === 'floppy';
    for (const e of this.ears) {
      if (floppy) {
        e.group.rotation.z = -e.s * e.tilt;
        e.group.rotation.x = -0.02;
        e.group.position.set(e.s * this.earMountX, this.earMountY, 0.04);
      } else {
        e.group.rotation.z = -e.s * e.tilt;
        e.group.rotation.x = -0.06;
        e.group.position.set(e.s * this.earMountX, this.earMountY, -0.015);
      }
    }

    const eScale = this.currentContour.eyeScale;
    const eAspect = this.currentContour.eyeAspect;
    const pMul = this.currentContour.pupilScale * eScale;
    const irisRx = this.isCapybara ? 0.056 : this.isCaodiniu ? 0.120 : 0.156 * eScale;
    const irisRy = this.isCapybara
      ? 0.024
      : this.isCaodiniu
        ? 0.052
        : Math.max(0.02, 0.136 * eScale * eAspect);
    const pRx = clamp(0.064 * pMul, 0.014, Math.max(0.016, irisRx - 0.010));
    const pRy = clamp(0.094 * pMul * eAspect, 0.012, Math.max(0.014, irisRy - 0.006));
    for (const e of this.eyes) {
      e.mesh.visible = true;
      e.closedArc.visible = false;
      e.happyArc.visible = false;
      e.squintSlit.visible = false;
      (e.mat.uniforms.uScale.value as THREE.Vector2).set(irisRx / this.eyePatchRx, irisRy / this.eyePatchRy);
      e.mat.uniforms.uTilt.value = this.isCapybara
        ? e.s * (0.14 - this.currentContour.eyeTilt)
        : this.isCaodiniu
          ? 0
          : e.s * -(0.06 + this.currentContour.eyeTilt);
      (e.mat.uniforms.uPupilCenter.value as THREE.Vector2).set(0, 0);
      (e.mat.uniforms.uPupilRad.value as THREE.Vector2).set(pRx / irisRx, pRy / irisRy);
      e.mat.uniforms.uCross.value = 0;
      e.mat.uniforms.uCurious.value = 0;
      e.mat.uniforms.uDizzy.value = 0;
    }

    this.catRoot.updateMatrixWorld(true);
    for (const arm of this.arms) {
      const pawTrack = arm.s < 0 ? this.paws.L : this.paws.R;
      if (this.isCaodiniu) {
        // 1:1 Original 草地牛 chubby huddled "抱膝 / 抱手" resting pose wrapping around the squat round belly!
        this.tmpPawLocal.set(arm.s * 0.15, 0.26, 0.71);
      } else {
        this.tmpPawLocal.set(arm.s * 0.24, 0.16, 0.54);
      }
      this.attachLocal(this.tmpPawLocal, pawTrack.pos);
      pawTrack.last.copy(pawTrack.pos);
      pawTrack.spring.x.copy(pawTrack.pos);
      pawTrack.spring.v.set(0, 0, 0);
      this.attachLocal(arm.shoulderLocal, arm.shoulder);
      arm.hand.copy(pawTrack.pos);
      if (this.isCaodiniu) {
        this.tmpV1.set(arm.s * 0.76, 0.42, 0.36);
        this.attachLocal(this.tmpV1, arm.c1);
        this.tmpV1.set(arm.s * 0.46, 0.27, 0.68);
        this.attachLocal(this.tmpV1, arm.c2);
      } else {
        arm.c1.copy(arm.shoulder).lerp(arm.hand, 0.36);
        arm.c2.copy(arm.shoulder).lerp(arm.hand, 0.72);
      }
      arm.limb.update(
        (uu, out) => {
          const m = 1 - uu;
          const m2 = m * m;
          const u2 = uu * uu;
          out.set(
            m2 * m * arm.shoulder.x + 3 * m2 * uu * arm.c1.x + 3 * m * u2 * arm.c2.x + u2 * uu * arm.hand.x,
            m2 * m * arm.shoulder.y + 3 * m2 * uu * arm.c1.y + 3 * m * u2 * arm.c2.y + u2 * uu * arm.hand.y,
            m2 * m * arm.shoulder.z + 3 * m2 * uu * arm.c1.z + 3 * m * u2 * arm.c2.z + u2 * uu * arm.hand.z,
          );
        },
        (uu) =>
          this.isCapybara
            ? mix(0.148, 0.094, smoothstep(0.0, 0.82, uu)) * mix(1.0, 0.84, 1 - uu * 0.4)
            : this.isCaodiniu
              ? mix(0.142, 0.098, smoothstep(0.0, 0.84, uu))
              : mix(0.118, 0.082, smoothstep(0.0, 0.88, uu)) * mix(1.0, 0.76, 1 - uu * 0.4),
      );
      arm.paw.position.set(arm.hand.x, arm.hand.y - 0.008, arm.hand.z + 0.012);
      if (this.isCaodiniu) {
        arm.paw.scale.set(0.124, 0.094, 0.118);
        arm.paw.rotation.set(0.12, -arm.s * 0.46, arm.s * 0.12);
      } else {
        arm.paw.scale.set(0.120, 0.078, 0.112);
        arm.paw.rotation.set(0, 0, 0);
      }
      if (this.isCapybara || this.isCaodiniu) {
        this.tmpV1.copy(arm.shoulder).lerp(arm.hand, 0.52);
        this.catRoot.worldToLocal(this.tmpV1);
        (arm.s < 0 ? this.tmpArmShadowL : this.tmpArmShadowR).set(this.tmpV1.x, this.tmpV1.y, this.tmpV1.z, 1.0);
      } else {
        (arm.s < 0 ? this.tmpArmShadowL : this.tmpArmShadowR).w = 0;
      }
    }
    this.furSystem.setArmShadows(this.tmpArmShadowL, this.tmpArmShadowR);
    for (let i = 0; i < this.tailRestPts.length; i++) {
      if (this.isCaodiniu) {
        const u = i / Math.max(1, this.tailRestPts.length - 1);
        this.tmpV1.set(0.04 * u, 0.19 - 0.08 * u, -0.46 - 0.14 * u);
        this.attachLocal(this.tmpV1, this.tailCurve.points[i]);
      } else {
        this.attachLocal(this.tailRestPts[i], this.tailCurve.points[i]);
      }
    }
    this.tailLimb.update(
      (uu, out) => this.tailCurve.getPoint(uu, out),
      (uu) => this.tailRadiusAt(uu),
    );
  }

  /** Tail radius at curve parameter u. Public so the desktop café rig bridge can read it. */
  public tailRadiusAt(uu: number): number {
    if (this.isCaodiniu) {
      return mix(0.046, 0.064, smoothstep(0.0, 0.72, uu)) * (1 - 0.35 * smoothstep(0.75, 1.0, uu));
    }
    return mix(0.068, 0.044, uu) * (this.tailFluffy ? 1.38 : 1.0) * (1 - 0.12 * Math.sin(uu * Math.PI));
  }

  private launchCastHandover(prevSkin: CatSkinConfig, nextSkin: CatSkinConfig): void {
    if (
      !this.disposed &&
      isCastSkin(prevSkin) &&
      isCastSkin(nextSkin) &&
      prevSkin.id !== nextSkin.id &&
      this.matchesCastView() &&
      !this.handoverInterrupted()
    ) {
      if (this.currentSkin?.id !== prevSkin.id) this.setCatSkin(prevSkin);
      const stage = this.desktopStage;
      const pixelsPerWorldUnit = () =>
        (this.canvas.height * this.camera.projectionMatrix.elements[5]) /
        (2 * this.camera.position.distanceTo(this.camAnchor));
      const player = new CastHandover(
        this.camAnchor,
        prevSkin.id,
        nextSkin.id,
        pixelsPerWorldUnit,
        stage
          ? async (film) => {
              const expanded = await stage.begin();
              if (this.film?.player !== film || this.disposed) return false;
              const g = stage.geometry;
              return expanded && g !== null && g.width > g.baseWidth + 80 ? true : 'narrow';
            }
          : undefined,
        () => ({ collar: this.collarId, headphones: this.headsetOn }),
        () => {
          if (!this.disposed && !this.film && this.handoverCoalesceTimer === null) {
            this.onDeepSleep?.();
          }
        },
        () => {
          if (!this.disposed) {
            this.onDeepSleep?.();
          }
        },
        () => {
          if (!this.disposed) {
            this.wakeRendering();
          }
        },
      );
      if (player.state !== 'failed') {
        this.film = { player, previous: prevSkin, nextSkin, visible: false, yowled: false };
        this.scene.add(player.mesh);
        this.asleep = false;
        this.idleAct = null;
        this.lastInput = this.elapsed;
        catAudio.prewarmHandoverYowl();
        this.wakeRendering();
        return;
      }
      player.dispose();
    }
    void this.desktopStage?.end();
    this.setCatSkin(nextSkin);
    this.wakeRendering();
  }

  /** The incoming pet approaches the resident's tail from the right, then takes its place at the desk. */
  public transitionToSkin(nextSkin: CatSkinConfig, prevSkinOverride?: CatSkinConfig): void {
    const activeFilm = this.film;
    const hadPending = this.handoverCoalesceTimer !== null;
    const fromSkin =
      this.pendingHandoverFrom ??
      (activeFilm ? (activeFilm.visible ? activeFilm.nextSkin : activeFilm.previous) : undefined) ??
      prevSkinOverride ??
      this.currentSkin;

    const canHandover =
      !this.disposed &&
      isCastSkin(fromSkin) &&
      isCastSkin(nextSkin) &&
      this.matchesCastView() &&
      !this.handoverInterrupted();

    if (!canHandover || fromSkin.id === nextSkin.id) {
      this.clearPendingHandoverCoalesce(true);
      if (this.film) this.releaseCastHandover(false, false);
      this.setCatSkin(nextSkin);
      this.resetSeatedRestPose();
      this.wakeRendering();
      return;
    }

    if (activeFilm || hadPending) {
      // Keep the expanded desktopStage open across rapid consecutive switches so
      // Win32 window resize + DXGI SwapChain reallocation never thrash, and coalesce
      // rapid clicks (140ms) so mashing through cats only prepares the final target once.
      if (this.handoverCoalesceTimer !== null) {
        window.clearTimeout(this.handoverCoalesceTimer);
        this.handoverCoalesceTimer = null;
      }
      if (activeFilm) {
        this.releaseCastHandover(false, true);
        if (this.currentSkin?.id !== fromSkin.id) {
          this.currentSkin = fromSkin;
          this.applyContourGeometry(fromSkin);
          const p = resolveFurPalette3D(fromSkin, this.renderStyle);
          this.currentPalette = p;
          this.furSystem.applyPalette(p, fromSkin.spots || []);
        }
        this.resetSeatedRestPose();
      }
      this.pendingHandoverFrom = fromSkin;
      this.pendingHandoverTarget = nextSkin;
      this.handoverCoalesceTimer = window.setTimeout(() => {
        this.handoverCoalesceTimer = null;
        const from = this.pendingHandoverFrom;
        const to = this.pendingHandoverTarget;
        this.pendingHandoverFrom = null;
        this.pendingHandoverTarget = null;
        if (!this.disposed && from && to) {
          this.launchCastHandover(from, to);
        } else {
          void this.desktopStage?.end();
          if (to && !this.disposed) this.setCatSkin(to);
        }
      }, 140);
      this.wakeRendering();
      return;
    }

    this.launchCastHandover(fromSkin, nextSkin);
  }

  public setCollar(id: CollarColorId): void {
    this.collarId = id;
    if (id === 'none' || this.nameTag3d.isCollarTagActive()) {
      this.collarGroup.visible = false;
    } else {
      this.collarGroup.visible = true;
      this.collarMat.color.set(COLLAR_COLORS[id]);
      this.placeHeadAndCollar();
    }
  }

  public setNameTag(config: Partial<CatNameTagConfig>): void {
    this.userNameTagConfig = { ...this.userNameTagConfig, ...config };
    this.applyEffectiveNameTag3D();
  }

  private applyEffectiveNameTag3D(): void {
    const isDaFeiYu = this.currentSkin?.id === 'dafeiyu';
    if (this.moyuWantCollarOverride && !isDaFeiYu) {
      this.nameTag3d.setConfig({
        ...this.userNameTagConfig,
        enabled: true,
        collarEnabled: true,
        name: this.moyuCollarText || '摸鱼中',
        material: 'gold',
      });
    } else {
      this.nameTag3d.setConfig(this.userNameTagConfig);
    }
    if (this.nameTag3d.isCollarTagActive()) {
      this.collarGroup.visible = false;
    } else {
      this.collarGroup.visible = this.collarId !== 'none';
      if (this.collarGroup.visible) {
        this.collarMat.color.set(COLLAR_COLORS[this.collarId as Exclude<CollarColorId, 'none'>]);
      }
    }
    this.monologueDirector.setPetName(this.userNameTagConfig.name);
    this.placeHeadAndCollar();
    this.updateNameTag3D(1 / 60);
    this.wakeRendering();
  }

  public setMonologueLocale(locale: ShippedLocale): void {
    this.monologueDirector.setLocale(locale);
  }

  public setMonologueMode(mode: PetMonologueMode): void {
    const prev = this.monologueDirector.getMode();
    this.monologueDirector.setMode(mode);
    if (prev !== this.monologueDirector.getMode()) {
      this.syncMonologueOutput();
    }
  }

  public setMonologueSuppressed(suppressed: boolean): void {
    this.monologueSuppressed = suppressed;
    this.monologueDirector.setSuppressed(suppressed);
    this.syncMonologueOutput();
  }

  public triggerPetMonologue(scenario: MonologueScenario, opts?: { force?: boolean }): PetMonologuePayload | null {
    const blocked =
      this.monologueSuppressed ||
      this.privacyMode ||
      Boolean(this.externalRenderHook) ||
      this.treatActive ||
      this.currentSkin?.id === 'dafeiyu';
    const res = this.monologueDirector.trigger(scenario, {
      suppressed: blocked,
      force: opts?.force,
    });
    this.syncMonologueOutput();
    return res;
  }

  private getEffectiveMonologuePayload(): PetMonologuePayload | null {
    const blocked =
      this.monologueSuppressed ||
      this.privacyMode ||
      Boolean(this.externalRenderHook) ||
      this.treatActive ||
      this.currentSkin?.id === 'dafeiyu';
    if (blocked) return null;
    if (this.skitDream && this.monologueDirector.getMode() !== 'quiet') {
      return {
        id: `dream:${this.skitDream}`,
        scenario: 'dream',
        mood: 'dream',
        icon: '💤',
        text: this.skitDream,
        durationSec: 6.2,
      };
    }
    return this.monologueDirector.getActivePayload();
  }

  private syncMonologueOutput(): void {
    const effective = this.getEffectiveMonologuePayload();
    const key = effective ? `${effective.id}|${effective.mood}|${effective.text}` : '';
    if (key === this.lastEmittedMonologueKey) return;
    this.lastEmittedMonologueKey = key;
    this.onPetMonologue?.(effective);
    if (!this.onPetMonologue) {
      this.onMoyuDream?.(effective ? effective.text : null);
    }
  }

  public setMoyuVisualState(opts: MoyuVisualOptions): void {
    const active = Boolean(opts.active);
    this.moyuActive = active;
    const isDaFeiYu = this.currentSkin?.id === 'dafeiyu';
    this.moyuWantSleepMask = active ? opts.sleepMask ?? true : (opts.sleepMask ?? false);
    if (opts.sleepMaskStyle !== undefined) {
      const next = normalizeSleepMaskStyle(opts.sleepMaskStyle);
      if (next !== this.moyuSleepMaskStyle) {
        this.moyuSleepMaskStyle = next;
        this.applySleepMaskStyleVisibility();
      }
    }
    this.moyuWantCoffeeCup = opts.coffeeCup !== undefined ? Boolean(opts.coffeeCup) : active;
    this.moyuWantCoffeeSteaming =
      opts.coffeeSteaming !== undefined ? Boolean(opts.coffeeSteaming) : active;
    if (opts.coffeeCupStyle !== undefined) {
      this.desk.setCoffeeCupStyle(opts.coffeeCupStyle);
    }
    if (opts.piggyBankStyle !== undefined) {
      this.desk.setPiggyBankStyle(opts.piggyBankStyle);
    }
    this.moyuPiggyState = opts.piggyBank ? { ...opts.piggyBank } : null;
    if (opts.todoStandStyle !== undefined) {
      this.desk.setTodoStandStyle(opts.todoStandStyle);
    }
    if (opts.todoDisplay !== undefined) {
      this.moyuTodoState = { ...opts.todoDisplay };
    }
    this.moyuWantCollarOverride = active ? opts.collarTagOverride ?? true : (opts.collarTagOverride ?? false);
    if (opts.collarText !== undefined && opts.collarText.trim()) {
      this.moyuCollarText = opts.collarText.trim();
    } else if (!this.moyuWantCollarOverride) {
      this.moyuCollarText = '摸鱼中';
    }
    if (opts.forcedIdle !== undefined) {
      this.setMoyuForcedIdle(opts.forcedIdle);
    }

    if (opts.instant && !active) {
      this.skitDirector.reset();
      this.skitPeek = 0;
      this.skitLook = 0;
      this.skitSip = 0;
      this.skitSipTilt = 0;
      this.skitSatisfy = 0;
      this.skitSuppressZzz = false;
      this.skitPeekMonologueFired = false;
      this.skitSipMonologueFired = false;
      if (this.skitDream) {
        this.skitDream = null;
        this.onMoyuDream?.(null);
      }
      this.syncMonologueOutput();
      this.sleepMaskAmt = 0;
      this.coffeeCupAmt = 0;
      this.coffeeSteamAmt = 0;
      this.piggyBankAmt = 0;
      this.todoStandAmt = 0;
      this.piggyHoverAmt = 0;
      this.coffeeHoverAmt = 0;
      this.todoHoverAmt = 0;
      this.bothRightCamAmt = 0;
      this.camAnchor.x = 0.06;
      this.moyuHoveredProp = null;
      this.sPiggyBounce.set(0);
      this.sCoffeeBounce.set(0);
      this.sTodoBounce.set(0);
      this.sleepAmt = 0;
      this.asleep = false;
      this.sleepMaskGroup.visible = false;
      this.desk.setCoffeeCupState(0, 0, 0, 0);
      this.desk.setPiggyBankState(0, null, false, 0, 0);
      this.desk.setTodoStandState(0, null, false, 0, 0, false);
      this.clearMoyuFxSprites();
    } else if (isDaFeiYu) {
      this.sleepMaskAmt = 0;
      this.sleepMaskGroup.visible = false;
    }

    this.applyEffectiveNameTag3D();
    this.wakeRendering();
  }

  public setMoyuPropHover(prop: MoyuDeskPropId | null): void {
    if (this.moyuHoveredProp === prop) return;
    this.moyuHoveredProp = prop;
    this.wakeRendering();
  }

  public triggerMoyuPropTap(prop: MoyuDeskPropId): void {
    if (prop === 'piggy') {
      this.sPiggyBounce.kick(-7.5);
    } else if (prop === 'todo') {
      this.sTodoBounce.kick(7.5);
    } else {
      this.sCoffeeBounce.kick(7.0);
    }
    this.wakeRendering();
  }

  public getKeyboardClientBounds(): DOMRect {
    return this.desk.getKeyboardClientRect(this.camera, this.canvas.getBoundingClientRect());
  }

  public hitTestMoyuPropAtClientPoint(clientX: number, clientY: number): MoyuDeskPropId | null {
    if (this.privacyMode || this.peekAmt > 0.35 || this.isDragging || this.isHandoverActive()) {
      return null;
    }
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width < 4 || rect.height < 4) return null;
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((clientY - rect.top) / rect.height) * 2 - 1);
    this.camera.updateMatrixWorld(false);
    this.raycaster.setFromCamera(this.tmpVec2.set(nx, ny), this.camera);
    return this.desk.hitTestMoyuProp(this.raycaster);
  }

  public getMoyuPropClientRects(): MoyuPropClientRects {
    if (this.privacyMode || this.peekAmt > 0.35 || this.isHandoverActive()) {
      return { piggy: null, coffee: null, todo: null };
    }
    this.camera.updateMatrixWorld(false);
    return this.desk.getMoyuPropClientRects(this.camera, this.canvas.getBoundingClientRect());
  }

  public setMoyuForcedIdle(enabled: boolean): void {
    const next = Boolean(enabled);
    if (this.moyuForcedIdle === next) return;
    this.moyuForcedIdle = next;
    if (next) {
      this.asleep = true;
      this.releaseDeskInputActivity();
      this.idleAct = null;
      this.isCross = false;
      this.annoy = 0;
    } else {
      this.wake('gentle');
    }
    this.wakeRendering();
  }

  private spawnMoyuFx(
    kind: MoyuFxKind3D,
    pos: THREE.Vector3,
    vel: THREE.Vector3,
    dur: number,
    size: number,
    tint?: string,
  ): void {
    const entry = getMoyuFxTexture(kind);
    const mat = new THREE.SpriteMaterial({
      map: entry.tex,
      color: tint ? new THREE.Color(tint) : 0xffffff,
      transparent: true,
      depthWrite: false,
      depthTest: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.copy(pos);
    sprite.scale.set(size * entry.aspect, size, 1);
    sprite.renderOrder = 30;
    this.scene.add(sprite);
    this.moyuFxList.push({
      sprite,
      kind,
      vel,
      t0: this.elapsed,
      dur,
      size,
      baseX: pos.x,
      phase: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 9,
    });
    this.wakeRendering();
  }

  public triggerMoyuCoinFx(count = 2): void {
    if (this.privacyMode) return;
    const n = clamp(Math.round(count), 1, 6);
    if (this.piggyBankAmt > 0.45 && this.desk.isPiggyBankVisible()) {
      this.desk.getPiggyCoinSlotWorld(this.tmpPiggySlot);
      for (let i = 0; i < n; i++) {
        const spread = n === 1 ? 0 : (i / (n - 1) - 0.5) * 0.18;
        this.spawnMoyuFx(
          'coin',
          new THREE.Vector3(
            this.tmpPiggySlot.x + spread,
            this.tmpPiggySlot.y + 0.46 + i * 0.06,
            this.tmpPiggySlot.z + 0.02,
          ),
          new THREE.Vector3(-spread * 0.12, -0.22 - Math.random() * 0.12, 0),
          0.62,
          0.23,
        );
      }
      this.sPiggyBounce.kick(-9.5);
      this.wakeRendering();
      return;
    }
    const hx = this.catRoot.position.x + this.headMount.position.x;
    const hy = this.catRoot.position.y + this.headMount.position.y + 0.44;
    const hz = this.catRoot.position.z + this.headMount.position.z + 0.36;
    for (let i = 0; i < n; i++) {
      const spread = n === 1 ? 0 : ((i / (n - 1)) - 0.5) * 0.55;
      this.spawnMoyuFx(
        'coin',
        new THREE.Vector3(hx + spread * 0.35, hy + Math.random() * 0.08, hz),
        new THREE.Vector3(spread * 0.48 + (Math.random() - 0.5) * 0.16, 1.32 + Math.random() * 0.25, 0.05),
        1.15,
        0.28,
      );
    }
    this.sSquash.kick(0.22);
    if (n >= 2) {
      this.triggerPetMonologue('payday');
    }
  }

  public triggerMoyuFishFx(): void {
    if (this.privacyMode) return;
    if (this.coffeeCupAmt > 0.45 && this.desk.isCoffeeCupVisible()) {
      this.desk.getCoffeeCupTopWorld(this.tmpCoffeeTop);
      for (let i = 0; i < 2; i++) {
        const side = i === 0 ? -1 : 1;
        this.spawnMoyuFx(
          'fish',
          new THREE.Vector3(
            this.tmpCoffeeTop.x + side * 0.05,
            this.tmpCoffeeTop.y + 0.04,
            this.tmpCoffeeTop.z + 0.02,
          ),
          new THREE.Vector3(side * 0.26, 0.98 + Math.random() * 0.20, 0.04),
          1.25,
          0.28,
        );
      }
      this.sCoffeeBounce.kick(8.0);
      this.wakeRendering();
      return;
    }
    const hx = this.catRoot.position.x + this.headMount.position.x;
    const hy = this.catRoot.position.y + this.headMount.position.y + 0.38;
    const hz = this.catRoot.position.z + this.headMount.position.z + 0.38;
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -1 : 1;
      this.spawnMoyuFx(
        'fish',
        new THREE.Vector3(hx + side * 0.22, hy, hz),
        new THREE.Vector3(side * 0.34, 1.02 + Math.random() * 0.2, 0.04),
        1.35,
        0.34,
      );
    }
    this.sSquash.kick(0.18);
  }

  public triggerMoyuCelebrateFx(): void {
    if (this.privacyMode) return;
    const hx = this.catRoot.position.x + this.headMount.position.x;
    const hy = this.catRoot.position.y + this.headMount.position.y + 0.46;
    const hz = this.catRoot.position.z + this.headMount.position.z + 0.42;
    const palette = ['#f5c451', '#64e6c1', '#ff7eb6', '#7cc6fe', '#a78bfa'];
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2 + (Math.random() - 0.5) * 0.28;
      const spd = 0.85 + Math.random() * 0.85;
      this.spawnMoyuFx(
        'confetti',
        new THREE.Vector3(hx + (Math.random() - 0.5) * 0.16, hy, hz),
        new THREE.Vector3(Math.cos(ang) * spd * 0.85, 1.15 + Math.sin(ang) * 0.45 + Math.random() * 0.5, 0.08),
        1.55 + Math.random() * 0.35,
        0.16 + Math.random() * 0.06,
        palette[i % palette.length],
      );
    }
    this.triggerMoyuCoinFx(2);
    this.director.triggerCelebrate(this.elapsed);
    this.triggerPetMonologue('payday', { force: true });
  }

  public triggerMoyuTodoCheckFx(allDone = false): void {
    if (this.privacyMode) return;
    this.sTodoBounce.kick(allDone ? 9.5 : 7.5);
    if (this.todoStandAmt > 0.35 && this.desk.isTodoStandVisible()) {
      this.desk.getTodoStandTopWorld(this.tmpTodoTop);
      const count = allDone ? 8 : 4;
      const palette = ['#64e6c1', '#f5c451', '#7cc6fe', '#ff8fb8'];
      for (let i = 0; i < count; i += 1) {
        const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
        const spd = 0.45 + Math.random() * 0.45;
        this.spawnMoyuFx(
          'confetti',
          new THREE.Vector3(
            this.tmpTodoTop.x + (Math.random() - 0.5) * 0.14,
            this.tmpTodoTop.y + 0.02,
            this.tmpTodoTop.z + 0.03,
          ),
          new THREE.Vector3(
            Math.cos(ang) * spd * 0.55,
            0.78 + Math.random() * 0.36,
            0.04,
          ),
          0.95 + Math.random() * 0.25,
          0.14 + Math.random() * 0.04,
          palette[i % palette.length],
        );
      }
    }
    this.sSquash.kick(allDone ? 0.22 : 0.12);
    this.triggerPetMonologue('todo', { force: allDone });
    if (allDone) {
      this.triggerMoyuCelebrateFx();
    }
    this.wakeRendering();
  }

  private updateMoyuFrame(dt: number, t: number): void {
    const isDaFeiYu = this.currentSkin?.id === 'dafeiyu';
    const fishingOverride = Boolean(this.externalRenderHook);
    const wantMask =
      this.moyuWantSleepMask && !isDaFeiYu && !this.privacyMode && !this.isDragging && !fishingOverride ? 1 : 0;
    this.sleepMaskAmt += (wantMask - this.sleepMaskAmt) * approach(wantMask ? 6.5 : 8.5, dt);
    if (this.sleepMaskAmt < 0.003 && !wantMask) this.sleepMaskAmt = 0;
    if (this.sleepMaskAmt > 0.003 && !isDaFeiYu && !fishingOverride) {
      this.sleepMaskGroup.visible = true;
      const p = smoothstep(0, 1, clamp(this.sleepMaskAmt, 0, 1));
      const drop = 1 - p;
      // Slide onto brow smoothly on entry and rest flush against the forehead (instead of floating overhead) on peek
      this.sleepMaskGroup.position.set(
        0,
        drop * 0.16 + this.skitPeek * 0.13,
        drop * 0.045 - this.skitPeek * 0.095,
      );
      this.sleepMaskGroup.rotation.x = -drop * 0.28 - this.skitPeek * 0.22;
      const sc = mix(0.94, 1.0, p);
      this.sleepMaskGroup.scale.set(sc, sc, 1);
    } else {
      this.sleepMaskGroup.visible = false;
      this.sleepMaskGroup.position.set(0, 0, 0);
      this.sleepMaskGroup.rotation.x = 0;
    }

    const wantCoffee = this.moyuWantCoffeeCup && !this.privacyMode && !fishingOverride ? 1 : 0;
    this.coffeeCupAmt += (wantCoffee - this.coffeeCupAmt) * approach(wantCoffee ? 6.0 : 8.0, dt);
    if (this.coffeeCupAmt < 0.003 && !wantCoffee) this.coffeeCupAmt = 0;

    const wantSteam =
      this.moyuWantCoffeeCup && this.moyuWantCoffeeSteaming && !this.privacyMode && !fishingOverride ? 1 : 0;
    this.coffeeSteamAmt += (wantSteam - this.coffeeSteamAmt) * approach(wantSteam ? 5.5 : 8.0, dt);
    if (this.coffeeSteamAmt < 0.003 && !wantSteam) this.coffeeSteamAmt = 0;

    const wantPiggy = this.moyuPiggyState?.visible && !this.privacyMode && !fishingOverride ? 1 : 0;
    this.piggyBankAmt += (wantPiggy - this.piggyBankAmt) * approach(wantPiggy ? 6.0 : 8.5, dt);
    if (this.piggyBankAmt < 0.003 && !wantPiggy) this.piggyBankAmt = 0;

    const wantTodo = this.moyuTodoState?.visible && !this.privacyMode && !fishingOverride ? 1 : 0;
    this.todoStandAmt += (wantTodo - this.todoStandAmt) * approach(wantTodo ? 6.0 : 8.5, dt);
    if (this.todoStandAmt < 0.003 && !wantTodo) this.todoStandAmt = 0;

    const wantPiggyHover = this.moyuHoveredProp === 'piggy' && wantPiggy > 0 ? 1 : 0;
    this.piggyHoverAmt += (wantPiggyHover - this.piggyHoverAmt) * approach(14, dt);
    if (this.piggyHoverAmt < 0.003 && !wantPiggyHover) this.piggyHoverAmt = 0;

    const wantCoffeeHover = this.moyuHoveredProp === 'coffee' && wantCoffee > 0 ? 1 : 0;
    this.coffeeHoverAmt += (wantCoffeeHover - this.coffeeHoverAmt) * approach(14, dt);
    if (this.coffeeHoverAmt < 0.003 && !wantCoffeeHover) this.coffeeHoverAmt = 0;

    const wantTodoHover = this.moyuHoveredProp === 'todo' && wantTodo > 0 ? 1 : 0;
    this.todoHoverAmt += (wantTodoHover - this.todoHoverAmt) * approach(14, dt);
    if (this.todoHoverAmt < 0.003 && !wantTodoHover) this.todoHoverAmt = 0;

    const piggyBounce = this.sPiggyBounce.step(0, dt);
    const coffeeBounce = this.sCoffeeBounce.step(0, dt);
    const todoBounce = this.sTodoBounce.step(0, dt);
    const compact = (this.canvas.parentElement?.clientWidth ?? 420) < 250;

    this.desk.setCoffeeCupState(this.coffeeCupAmt, this.coffeeSteamAmt, this.coffeeHoverAmt, coffeeBounce);
    if (this.skitSip > 0.001) {
      // Align the cup's style-specific drinking rim/straw tip cleanly at the lips while the head tilts back to sip
      this.headMount.updateWorldMatrix(true, false);
      const mouthLocalY = -0.074 - this.currentContour.mouthOffsetY * 0.048;
      const chubbyExtraZ = Math.max(0, this.currentContour.bodyChubbiness - 1) * 0.11;
      const tagExtraZ = this.nameTag3d.isCollarTagActive() ? 0.042 : 0;
      const mouthLocalZ = this.surfaceZ(0, mouthLocalY) + 0.094 + chubbyExtraZ + tagExtraZ * 0.45;
      const mouthWorld = this.headMount.localToWorld(
        this.tmpFxPos.set(-0.022, mouthLocalY, mouthLocalZ),
      );
      this.desk.setCoffeeCupSip(this.skitSip, this.skitSipTilt, mouthWorld);
    } else {
      this.desk.setCoffeeCupSip(0, 0, null);
    }
    this.desk.setPiggyBankState(
      this.piggyBankAmt,
      this.moyuPiggyState,
      compact,
      this.piggyHoverAmt,
      piggyBounce,
    );
    this.desk.setTodoStandState(
      this.todoStandAmt,
      this.moyuTodoState,
      compact,
      this.todoHoverAmt,
      todoBounce,
      Boolean(wantPiggy),
    );

    const propsVisKey = `${this.desk.isPiggyBankVisible() ? 1 : 0}|${this.desk.isCoffeeCupVisible() ? 1 : 0}|${this.desk.isTodoStandVisible() ? 1 : 0}`;
    if (propsVisKey !== this.lastMoyuPropsVisKey) {
      this.lastMoyuPropsVisKey = propsVisKey;
      this.onCameraBoundsChanged?.();
    }

    if (
      this.coffeeCupAmt > 0.72 &&
      this.coffeeSteamAmt > 0.55 &&
      this.skitSip < 0.22 &&
      t >= this.nextMoyuSteamAt
    ) {
      this.nextMoyuSteamAt = t + 0.85 + Math.random() * 0.55;
      this.desk.getCoffeeCupTopWorld(this.tmpCoffeeTop);
      this.spawnMoyuFx(
        'steam',
        this.tmpCoffeeTop.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.05, 0.02, 0.02)),
        new THREE.Vector3((Math.random() - 0.5) * 0.05, 0.42 + Math.random() * 0.12, 0),
        1.55,
        0.22 + Math.random() * 0.06,
      );
    }

    // Signature Capybara Onsen steam wisps drifting serenely from around the head tangerine during Moyu/slacking mode
    if (
      this.isCapybara &&
      (this.moyuActive || this.moyuForcedIdle || this.sleepMaskAmt > 0.25) &&
      !this.privacyMode &&
      !fishingOverride &&
      this.peekAmt < 0.5 &&
      t >= this.nextOnsenSteamAt
    ) {
      this.nextOnsenSteamAt = t + 1.15 + Math.random() * 0.7;
      this.headMount.updateWorldMatrix(true, false);
      const side = Math.random() < 0.5 ? -1 : 1;
      const steamWorld = this.headMount.localToWorld(
        this.tmpFxPos.set(side * (0.14 + Math.random() * 0.16), 0.44 + Math.random() * 0.08, 0.04),
      );
      this.spawnMoyuFx(
        'steam',
        steamWorld.clone(),
        new THREE.Vector3(side * 0.035, 0.32 + Math.random() * 0.10, 0),
        1.75,
        0.24 + Math.random() * 0.06,
      );
    }

    this.updateMoyuFx(dt, t);
  }

  private updateMoyuFx(dt: number, t: number): void {
    for (let i = this.moyuFxList.length - 1; i >= 0; i--) {
      const fx = this.moyuFxList[i];
      const age = t - fx.t0;
      if (age >= fx.dur) {
        this.scene.remove(fx.sprite);
        (fx.sprite.material as THREE.SpriteMaterial).dispose();
        this.moyuFxList.splice(i, 1);
        continue;
      }
      const p = clamp(age / fx.dur, 0, 1);
      const mat = fx.sprite.material as THREE.SpriteMaterial;
      if (fx.kind === 'coin') {
        fx.vel.y -= 1.85 * dt;
        fx.sprite.position.addScaledVector(fx.vel, dt);
        const flip = Math.max(0.24, Math.abs(Math.cos(age * 11 + fx.phase)));
        const fade = p > 0.7 ? (1 - p) / 0.3 : 1;
        const pop = Math.min(1, p * 7.5);
        fx.sprite.scale.set(fx.size * pop * flip, fx.size * pop, 1);
        mat.opacity = fade;
      } else if (fx.kind === 'fish') {
        fx.vel.y -= 0.65 * dt;
        fx.sprite.position.addScaledVector(fx.vel, dt);
        fx.sprite.position.x += Math.sin(age * 10 + fx.phase) * 0.16 * dt;
        mat.rotation = Math.sin(age * 11 + fx.phase) * 0.24;
        const fade = p > 0.68 ? (1 - p) / 0.32 : 1;
        fx.sprite.scale.setScalar(fx.size * mix(0.75, 1.05, Math.min(1, p * 4)));
        mat.opacity = fade;
      } else if (fx.kind === 'steam') {
        fx.sprite.position.y += fx.vel.y * dt;
        fx.sprite.position.x = fx.baseX + Math.sin(age * 3.4 + fx.phase) * 0.048;
        const sc = fx.size * mix(0.65, 1.48, p);
        fx.sprite.scale.setScalar(sc);
        const fadeIn = smoothstep(0, 0.22, p);
        const fadeOut = 1 - smoothstep(0.45, 1, p);
        mat.opacity = 0.72 * fadeIn * fadeOut;
      } else {
        fx.vel.y -= 1.95 * dt;
        fx.vel.x *= Math.max(0, 1 - 1.2 * dt);
        fx.sprite.position.addScaledVector(fx.vel, dt);
        mat.rotation += fx.spin * dt;
        const flutter = 0.35 + 0.65 * Math.abs(Math.sin(age * 12 + fx.phase));
        fx.sprite.scale.set(fx.size, fx.size * flutter, 1);
        mat.opacity = p > 0.72 ? (1 - p) / 0.28 : 1;
      }
    }
  }

  public getNameTagConfig(): Readonly<CatNameTagConfig> {
    return { ...this.userNameTagConfig };
  }

  public hitTestNameTagAtClientPoint(clientX: number, clientY: number): boolean {
    if (this.nameTag3d.hitMeshes.length === 0) return false;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width < 4 || rect.height < 4) return false;
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((clientY - rect.top) / rect.height) * 2 - 1);
    this.camera.updateMatrixWorld(false);
    this.raycaster.setFromCamera(this.tmpVec2.set(nx, ny), this.camera);
    return this.raycaster.intersectObjects(this.nameTag3d.hitMeshes, false).length > 0;
  }

  public onNameTagPointerMove(clientX: number, clientY: number): boolean {
    const over = this.hitTestNameTagAtClientPoint(clientX, clientY);
    this.nameTag3d.setHovered(over);
    if (over) this.wakeRendering();
    return over;
  }

  public callCatByName(): void {
    if (this.privacyMode) return;
    this.wake('gentle');
    this.wakeAt = -100;
    this.isCross = false;
    this.annoy = 0;
    this.curiousUntil = this.elapsed + 2.8;
    this.sCurious.kick(2.6);
    this.sEars.kick(2.9);
    this.sRoll.kick((Math.random() < 0.5 ? -1 : 1) * 1.15);
    this.sSquash.kick(0.45);
    if (this.isCapybara) this.capybaraTangerine.kickBounce(0.95);
    this.nameTag3d.triggerGlint();
    this.nameTag3d.kickTag(1.15);
    const hx = this.catRoot.position.x + this.headMount.position.x;
    const hy = this.catRoot.position.y + this.headMount.position.y;
    const hz = this.catRoot.position.z + this.headMount.position.z;
    for (let i = 0; i < 2; i++) {
      this.spawnFx(
        'heart',
        new THREE.Vector3(hx + (i === 0 ? -0.34 : 0.34), hy + 0.44 + i * 0.08, hz + 0.25),
        new THREE.Vector3((i === 0 ? -0.14 : 0.14), 0.52 + i * 0.12, 0.04),
        0.22,
        1.15 + i * 0.18,
      );
      this.spawnFx(
        'sparkle',
        new THREE.Vector3(hx + (i === 0 ? 0.44 : -0.44), hy + 0.22 + i * 0.14, hz + 0.30),
        new THREE.Vector3((i === 0 ? 0.08 : -0.08), 0.28, 0.02),
        0.19,
        0.78 + i * 0.14,
      );
    }
    this.triggerPetMonologue('pet');
    this.wakeRendering();
  }

  private updateNameTag3D(dt: number): void {
    const isPearNeck = this.isCapybara || this.isCaodiniu;
    const y = this.isCapybara
      ? 1.15 - 0.07 * clamp(this.headRot.pitch + 0.06, 0, 0.45)
      : this.isCaodiniu
        ? 0.99 - 0.06 * clamp(this.headRot.pitch + 0.06, 0, 0.45)
        : this.collarY - 0.18 * clamp(this.headRot.pitch + 0.06, 0, 0.45);
    const w = this.spineWeight(y);
    const dw = (this.spineWeight(y + 0.01) - this.spineWeight(y - 0.01)) / 0.02;
    const tagR = isPearNeck
      ? Math.min(this.radiusAtY(y), this.radiusAtY(y + 0.16)) * (this.isCaodiniu ? 1.02 : 1.04)
      : this.radiusAtY(y);
    this.nameTag3d.update({
      dt,
      collarY: y,
      collarRadiusAtY: tagR,
      spineWeight: w,
      spineSlope: dw,
      sinkWeight: this.sinkWeight(y),
      bendX: this.bend.x,
      bendZ: this.bend.z,
      squash: this.bend.squash,
      bellySwell: this.bend.bellySwell,
      bodyChubbiness: this.currentContour.bodyChubbiness,
      sleepAmt: this.sleepAmt,
      scruffAmt: this.scruffAmt,
      scruffSwing: this.scruffSwing,
    });
  }

  public setHeadphones(active: boolean): void {
    const next = Boolean(active);
    if (next !== this.headsetOn) {
      this.headsetOn = next;
      if (next) {
        this.sHeadset.kick(1.8);
      }
      this.wakeRendering();
    }
  }

  public setTabletActive(active: boolean): void {
    const next = Boolean(active);
    if (next !== this.desk.isTabletActive()) {
      this.desk.setTabletActive(next);
      this.lastCamKey = '';
      this.wakeRendering();
    }
  }

  public setGamepadActive(active: boolean): void {
    const next = Boolean(active);
    if (next !== this.desk.isGamepadActive()) {
      this.desk.setGamepadActive(next);
      if (!next) {
        this.gpInputLive = false;
        this.gpLastButtons = 0;
        this.gpLastLtActive = false;
        this.gpLastRtActive = false;
        this.gpStickX = 0;
        this.gpStickY = 0;
        this.gpTailReach = 0;
        this.gpTailHasPos = false;
      } else {
        this.sDeskHop.kick(0.24);
        this.sSquash.kick(0.32);
      }
      this.lastCamKey = '';
      this.wakeRendering();
    }
  }

  public onGamepadState(state: GamepadInputState): void {
    this.desk.setGamepadState(state);
    const buttons = (Number(state.buttons) || 0) & 0xffff;
    const lx = clamp(Number(state.lx) || 0, -1, 1);
    const ly = clamp(Number(state.ly) || 0, -1, 1);
    const rx = clamp(Number(state.rx) || 0, -1, 1);
    const ry = clamp(Number(state.ry) || 0, -1, 1);
    const lt = clamp(Number(state.lt) || 0, 0, 1);
    const rt = clamp(Number(state.rt) || 0, 0, 1);
    const hasInput =
      buttons !== 0 ||
      Math.abs(lx) >= 0.04 ||
      Math.abs(ly) >= 0.04 ||
      Math.abs(rx) >= 0.04 ||
      Math.abs(ry) >= 0.04 ||
      lt >= 0.04 ||
      rt >= 0.04;
    this.gpInputLive = hasInput;
    this.gpStickX = Math.abs(lx) >= Math.abs(rx) ? lx : rx;
    this.gpStickY = Math.abs(ly) >= Math.abs(ry) ? ly : ry;
    const newlyPressed = buttons & ~this.gpLastButtons;
    const ltNow = lt > 0.18;
    const rtNow = rt > 0.18;
    const triggerNewlyPressed = (ltNow && !this.gpLastLtActive) || (rtNow && !this.gpLastRtActive);
    this.gpLastButtons = buttons;
    this.gpLastLtActive = ltNow;
    this.gpLastRtActive = rtNow;
    if (hasInput) {
      this.wake('gentle');
      this.lastGamepadInput = this.elapsed;
      if (newlyPressed !== 0 || triggerNewlyPressed) {
        this.strokes.push(this.elapsed);
        this.sSquash.kick(0.18);
      }
      this.wakeRendering();
    }
  }

  public setKeyboardConfig(layout: KeyboardLayoutId, orient: KeyboardOrientation, white = false): void {
    this.desk.rebuildBoard(layout, orient, white);
    this.syncDeskFloorShadows();
    this.paws.L.keyId = null;
    this.paws.R.keyId = null;
    this.tailTap.keyId = null;
  }

  public setTrackpad(enabled: boolean): void {
    this.desk.setTrackpad(enabled);
    this.lastCamKey = '';
    this.wakeRendering();
  }

  public onTrackpad(points: readonly PadPoint[]): void {
    if (this.externalRenderHook) return;
    if (!this.desk.pad.enabled) return;
    if (points.length > 0 && this.ignoreDeskInputWhileSleeping('abrupt')) return;
    this.desk.setContacts(points);
    if (points.length) {
      this.wake('abrupt');
      this.lastMouse = this.elapsed;
      this.paws.L.lastActive = this.elapsed;
    }
    this.wakeRendering();
  }

  public setChromaKeyBg(hex: string | null): void {
    const normalized = typeof hex === 'string' && hex.trim() ? hex.trim() : null;
    this.chromaKeyBg = normalized;
    this.applyChromaKeyState();
    this.wakeRendering();
  }

  private applyChromaKeyState(): void {
    if (this.disposed) return;
    if (this.chromaKeyBg) {
      this.renderer.setClearColor(new THREE.Color(this.chromaKeyBg), 1);
      this.catShadow.visible = false;
    } else {
      this.renderer.setClearColor(0x000000, 0);
      this.catShadow.visible = clamp(this.peekAmt, 0, 1) < 0.35;
    }
    this.syncDeskFloorShadows();
  }

  private syncDeskFloorShadows(): void {
    const showFloorShadows = this.chromaKeyBg === null;
    this.desk.deskGroup.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      if (!(obj.geometry instanceof THREE.PlaneGeometry)) return;
      if (obj.renderOrder !== 0) return;
      if (Math.abs(obj.rotation.x + Math.PI / 2) > 0.01 || obj.position.y > 0.01) return;
      const mat = obj.material;
      if (
        mat instanceof THREE.MeshBasicMaterial &&
        mat.transparent &&
        !mat.depthWrite &&
        Boolean(mat.map)
      ) {
        obj.visible = showFloorShadows;
      }
    });
  }

  public setTailKeyConfig(mode: TailKeyMode, keyIds: readonly string[]): void {
    this.tailKeyMode =
      mode === 'custom' || mode === 'edge' || mode === 'off' ? mode : 'smart';
    this.tailKeyIdSet = new Set(
      (Array.isArray(keyIds) ? keyIds : []).map((id) => String(id).trim().toLowerCase()).filter(Boolean),
    );
    if (this.tailKeyMode === 'off') {
      this.tailTap.down = false;
      this.tailTap.keyId = null;
    }
  }

  public setRenderScale(scale: number): void {
    const next = clamp(scale, 0.2, 2.0);
    if (Math.abs(next - this.renderScale) > 1e-4) {
      this.renderScale = next;
      this.lastCamKey = '';
      this.wakeRendering();
    }
  }

  public onPrivacyTyping(): void {
    if (this.privacyMode) {
      this.privacyTypingAt = this.elapsed;
      const peekCalm = 1 - clamp(this.peekAmt, 0, 1);
      if (peekCalm > 0.2) {
        this.sSquash.kick(0.22 * peekCalm);
      }
      this.wakeRendering();
    }
  }

  public getSleepStatus(): { asleep: boolean; sleepAmt: number; idleSec: number; sleepAfterSec: number } {
    return {
      asleep: this.asleep,
      sleepAmt: this.sleepAmt,
      idleSec: Math.max(0, this.elapsed - this.lastInput),
      sleepAfterSec: this.embedded ? 18 : 28,
    };
  }

  public syncPrivacyLabel(): void {
    const changed = this.desk.syncPrivacyLabel(this.currentSkin?.id === 'dafeiyu');
    if (changed && (this.privacyMode || this.privacyClose > 0.01)) {
      this.wakeRendering();
    }
  }

  public setPrivacyMode(active: boolean): void {
    this.privacyMode = active;
    this.desk.syncPrivacyLabel(this.currentSkin?.id === 'dafeiyu');
    if (active) {
      if (this.isHandoverActive()) this.cancelHandover();
      this.desk.releaseAllKeys();
      this.paws.L.down = false;
      this.paws.R.down = false;
      this.tailTap.down = false;
      this.isCross = false;
      this.curiousUntil = -100;
      this.dizzyUntil = -100;
      this.dizzyAmt = 0;
      this.tailYowlStartAt = -100;
      this.tailYowlAmt = 0;
      this.tailYowlWidth = 1;
      this.resetScruffShakeDetector();
      for (const popup of this.popups) {
        this.scene.remove(popup.sprite);
        popup.sprite.material.dispose();
      }
      this.popups.length = 0;
    }
    this.wakeRendering();
  }

  public addOrbitDelta(dAzDeg: number, dElDeg: number): void {
    this.orbitAzimuthTarget = clamp(this.orbitAzimuthTarget + dAzDeg, -165, 165);
    this.orbitElevTarget = clamp(this.orbitElevTarget + dElDeg, 6, 58);
    this.wakeRendering();
  }

  public resetOrbit(): void {
    this.orbitAzimuthTarget = 0;
    this.orbitElevTarget = 24.5;
    this.wakeRendering();
  }

  public triggerCuriousDemo(durSec = 3.6): void {
    this.wake('gentle');
    this.wakeAt = -100;
    this.isCross = false;
    this.annoy = 0;
    this.curiousUntil = this.elapsed + durSec;
    this.sCurious.kick(2.4);
    this.sEars.kick(2.2);
  }

  public triggerCrossDemo(): void {
    this.wake('gentle');
    this.wakeAt = -100;
    this.curiousUntil = -100;
    this.idleAct = null;
    this.boopUntil = -100;
    this.boopAmt = 0;
    this.boopCrossEye = 0;
    this.dizzyUntil = -100;
    this.dizzyAmt = 0;
    this.petting = false;
    this.petUntil = -100;
    this.chinUntil = -100;
    this.chinAmt = 0;
    this.squintAmt = 0;
    this.dozeLidClose = 0;
    this.annoy = 1.0;
    this.lastPoke = this.elapsed;
    this.isCross = true;
    this.crossSince = this.elapsed;
    this.crossHuffDir = this.cursorNdc.x >= 0 ? -1 : 1;
    this.thumpPhase = 0;
    this.sCross.kick(2.6);
    this.sEars.kick(-1.8);
    this.wakeRendering();
  }

  public triggerSleepDemo(): void {
    this.isCross = false;
    this.annoy = 0;
    this.curiousUntil = -100;
    this.idleAct = null;
    this.asleep = true;
    this.releaseDeskInputActivity();
    this.lastInput = this.elapsed - 90;
    this.nextZ = this.elapsed + 0.45;
  }

  public triggerTailPatDemo(): void {
    if (this.privacyMode) return;
    this.wake('gentle');
    this.wakeAt = -100;
    this.isCross = false;
    const targetId = this.desk.getKeyById('enter') ? 'enter' : 'space';
    if (this.isCapybara) {
      // Capybaras have no long cat tail — tap the key briskly with right paw instead!
      this.onKeyDown(targetId === 'enter' ? 13 : 32, false, false);
      window.setTimeout(() => {
        this.desk.setKeyDown(targetId, false);
        if (this.paws.R.keyId === targetId) this.paws.R.down = false;
      }, 160);
      return;
    }
    this.triggerTailKey(targetId, targetId === 'enter' ? 'Enter' : 'Space');
    window.setTimeout(() => {
      if (this.tailTap.keyId === targetId) this.tailTap.down = false;
    }, 180);
  }

  public triggerHappyDemo(durSec = 2.6): void {
    if (this.privacyMode) return;
    this.wake('gentle');
    this.wakeAt = -100;
    this.isCross = false;
    this.annoy = 0;
    this.curiousUntil = -100;
    this.petting = true;
    this.petUntil = Math.max(this.petUntil, this.elapsed + durSec);
    this.sSquash.kick(0.32);
    if (this.isCapybara) this.capybaraTangerine.kickBounce(0.45);
    this.wakeRendering();
  }

  public triggerWakeDemo(): void {
    this.wake('gentle');
    this.wakeAt = -100;
    this.isCross = false;
    this.annoy = 0;
    this.curiousUntil = -100;
    this.idleAct = null;
    this.boopUntil = -100;
    this.boopAmt = 0;
    this.boopCrossEye = 0;
    this.dizzyUntil = -100;
    this.dizzyAmt = 0;
    this.petting = false;
    this.petUntil = -100;
    this.chinUntil = -100;
    this.chinAmt = 0;
    this.squintAmt = 0;
    this.dozeLidClose = 0;
    this.tailYowlStartAt = -100;
    this.tailYowlAmt = 0;
    this.tailYowlWidth = 1;
    this.wakeRendering();
  }

  private startIdleVignette(kind: IdleAct3D['kind'], durSec: number, side: -1 | 1 = Math.random() < 0.5 ? -1 : 1): void {
    this.wake('gentle');
    this.wakeAt = -100;
    this.isCross = false;
    this.annoy = 0;
    this.curiousUntil = -100;
    this.boopUntil = -100;
    this.chinUntil = -100;
    this.dozeJoltFired = false;
    this.groomSparkleFired = false;
    this.kneadPhase = 0;
    this.idleAct = { kind, t0: this.elapsed, dur: durSec, side };
    this.nextIdleAct = this.elapsed + durSec + 3.6 + Math.random() * 4.0;
    this.wakeRendering();
  }

  public triggerDozeDemo(): void {
    this.startIdleVignette('doze', 3.5);
  }

  public triggerYawnDemo(): void {
    this.startIdleVignette('yawn', 2.5);
  }

  public triggerStretchDemo(): void {
    this.startIdleVignette('stretch', 2.7);
  }

  public triggerGroomDemo(): void {
    if (this.isCapybara) {
      this.startIdleVignette('earWiggle', 0.65);
      return;
    }
    this.startIdleVignette('groom', 3.4);
  }

  public triggerKneadDemo(): void {
    if (this.isCapybara) {
      this.startIdleVignette('zenChew', 3.4);
      return;
    }
    this.startIdleVignette('knead', 4.0);
  }

  public triggerZenChewDemo(): void {
    this.startIdleVignette('zenChew', 3.4);
  }

  public triggerEarWiggleDemo(): void {
    this.startIdleVignette('earWiggle', 0.65);
  }

  public setPeekEdge(edge: PeekEdge): void {
    const next: PeekEdge = edge === 'left' || edge === 'right' ? edge : 'none';
    const hadPreview = this.peekPreviewEdge !== 'none';
    this.peekPreviewEdge = 'none';
    if (next !== this.peekEdge) {
      this.peekEdge = next;
      if (next !== 'none') {
        this.peekVisualEdge = next;
        this.isCross = false;
        this.annoy = 0;
        this.idleAct = null;
        this.asleep = false;
        this.sPeek.kick(1.4);
      } else {
        this.sSquash.kick(0.95);
        catAudio.playSoftLand();
      }
      this.wakeRendering();
    } else if (hadPreview) {
      this.wakeRendering();
    }
  }

  /** Live drag preview: cat preemptively tucks desk & peeks its head while dragged into a screen edge (Option 2, no neon bar!). */
  public setPeekPreview(edge: PeekEdge): void {
    const next: PeekEdge = edge === 'left' || edge === 'right' ? edge : 'none';
    if (next !== this.peekPreviewEdge) {
      this.peekPreviewEdge = next;
      if (next !== 'none') {
        this.peekVisualEdge = next;
        this.sEars.kick(1.6);
      }
      this.wakeRendering();
    }
  }

  public getPeekEdge(): PeekEdge {
    return this.peekEdge;
  }

  public triggerScruffDemo(durSec = 2.6): void {
    this.wake('gentle');
    this.wakeAt = -100;
    this.isCross = false;
    this.annoy = 0;
    this.idleAct = null;
    this.curiousUntil = -100;
    this.scruffDemoUntil = this.elapsed + durSec;
    this.sScruff.kick(2.6);
    this.sScruffSwing.kick(4.2);
    this.wakeRendering();
  }

  public setDragging(dragging: boolean, velX = 0): void {
    const wasActive = this.isDragging || this.elapsed < this.scruffDemoUntil;
    this.isDragging = Boolean(dragging);
    if (dragging) {
      if (this.isHandoverActive()) this.cancelHandover();
      this.scruffDemoUntil = -100;
      this.wake('gentle');
      this.wakeAt = -100;
      this.isCross = false;
      this.annoy = 0;
      this.idleAct = null;
      this.curiousUntil = -100;
      this.tailYowlStartAt = -100;
      this.tailYowlAmt = 0;
      this.tailYowlWidth = 1;
      this.scruffDragVelX = clamp(velX, -2.8, 2.8);
      if (!wasActive) {
        this.resetScruffShakeDetector();
        this.sScruff.kick(2.4);
        this.sScruffSwing.kick((Math.random() < 0.5 ? -1 : 1) * 1.9);
      }
      this.wakeRendering();
    } else {
      this.scruffDemoUntil = -100;
      this.scruffDragVelX = 0;
      this.resetScruffShakeDetector();
      if (wasActive && this.scruffAmt > 0.22) {
        this.onScruffLand();
      }
      this.wakeRendering();
    }
  }

  public updateDragVelocity(velX: number, velY = 0): void {
    if (!this.isDragging) return;
    const clampedX = clamp(velX, -2.8, 2.8);
    const clampedY = clamp(velY, -2.8, 2.8);
    this.scruffDragVelX = this.scruffDragVelX * 0.40 + clampedX * 0.60;
    this.sScruffSwing.kick(-clampedX * 2.1);
    if (!this.privacyMode) {
      this.recordScruffShake(clampedX, clampedY, this.elapsed);
    }
    this.wakeRendering();
  }

  private resetScruffShakeDetector(): void {
    this.scruffShakeXDir = 0;
    this.scruffShakeXOpp = 0;
    this.scruffShakeXTimes = [];
    this.scruffShakeYDir = 0;
    this.scruffShakeYOpp = 0;
    this.scruffShakeYTimes = [];
    this.scruffShakeLastAt = -100;
  }

  private recordScruffShake(velX: number, velY: number, now: number): void {
    if (now - this.scruffShakeLastAt > 0.70) {
      this.scruffShakeXDir = 0;
      this.scruffShakeXOpp = 0;
      this.scruffShakeYDir = 0;
      this.scruffShakeYOpp = 0;
    }
    this.scruffShakeLastAt = now;

    const checkAxis = (
      vel: number,
      dir: -1 | 0 | 1,
      opp: number,
      times: number[],
    ): { dir: -1 | 0 | 1; opp: number; times: number[]; triggered: boolean } => {
      const mag = Math.abs(vel);
      if (mag < 0.08) return { dir, opp, times, triggered: false };
      const sign: -1 | 1 = vel > 0 ? 1 : -1;
      if (dir === 0) {
        const nextOpp = opp + mag;
        if (nextOpp >= 0.80) return { dir: sign, opp: 0, times, triggered: false };
        return { dir: 0, opp: nextOpp, times, triggered: false };
      }
      if (sign === dir) {
        return { dir, opp: Math.max(0, opp - mag * 0.5), times, triggered: false };
      }
      const nextOpp = opp + mag;
      if (nextOpp >= 1.15) {
        const lastTs = times.length > 0 ? times[times.length - 1] : -100;
        const recent = times.filter((ts) => now - ts <= 2.4);
        if (now - lastTs >= 0.09) {
          recent.push(now);
        }
        const triggered = recent.length >= 3;
        return {
          dir: sign,
          opp: 0,
          times: triggered ? recent.slice(-2) : recent,
          triggered,
        };
      }
      return { dir, opp: nextOpp, times, triggered: false };
    };

    const rx = checkAxis(velX, this.scruffShakeXDir, this.scruffShakeXOpp, this.scruffShakeXTimes);
    this.scruffShakeXDir = rx.dir;
    this.scruffShakeXOpp = rx.opp;
    this.scruffShakeXTimes = rx.times;

    const ry = checkAxis(velY, this.scruffShakeYDir, this.scruffShakeYOpp, this.scruffShakeYTimes);
    this.scruffShakeYDir = ry.dir;
    this.scruffShakeYOpp = ry.opp;
    this.scruffShakeYTimes = ry.times;

    if (rx.triggered || ry.triggered) {
      this.triggerDizzyDemo(3.8);
      this.onInteractionSync?.({ kind: 'emotion', emotion: 'dizzy', source: 'desktop' });
    }
  }

  public triggerDizzyDemo(durSec = 3.8): void {
    if (this.privacyMode) return;
    this.wake('gentle');
    this.wakeAt = -100;
    this.isCross = false;
    this.annoy = 0;
    this.idleAct = null;
    this.curiousUntil = -100;
    this.boopUntil = -100;
    this.boopAmt = 0;
    this.boopCrossEye = 0;
    this.petting = false;
    this.petUntil = -100;
    this.chinUntil = -100;
    this.chinAmt = 0;
    this.squintAmt = 0;
    this.dozeLidClose = 0;
    this.yawnAmt = 0;
    this.tailYowlStartAt = -100;
    this.tailYowlAmt = 0;
    this.tailYowlWidth = 1;
    this.stretchAmt = 0;
    this.groomAmt = 0;
    this.kneadAmt = 0;
    this.resetPetRub();
    this.dizzyUntil = Math.max(this.dizzyUntil, this.elapsed + durSec);
    this.sRoll.kick((Math.random() < 0.5 ? -1 : 1) * 1.45);
    this.sEars.kick(-1.5);
    if (this.isCapybara) this.capybaraTangerine.kickBounce(0.75);
    if (this.elapsed - this.lastDizzySfxAt > 2.4) {
      this.lastDizzySfxAt = this.elapsed;
      catAudio.playDizzy();
    }
    this.wakeRendering();
  }

  private onScruffLand(): void {
    if (this.elapsed < this.dizzyUntil) {
      this.dizzyUntil = Math.max(this.dizzyUntil, this.elapsed + 2.8);
    }
    this.sSquash.kick(1.45);
    this.sDeskHop.kick(0.46);
    if (this.isCapybara) this.capybaraTangerine.kickBounce(0.85);
    this.director.kickPawImpact(-1, 0.8);
    this.director.kickPawImpact(1, 0.8);
    catAudio.playSoftLand();
    for (const side of [-1, 1] as const) {
      this.spawnFx(
        'dust',
        new THREE.Vector3(this.homePos.x + side * 0.52, 0.10, this.homePos.z + 0.22),
        new THREE.Vector3(side * 0.48, 0.26, 0.14),
        0.15,
        0.42,
      );
    }
  }

  public triggerBoopDemo(): void {
    if (this.privacyMode) return;
    this.wake('gentle');
    this.wakeAt = -100;
    this.isCross = false;
    this.annoy = 0;
    this.idleAct = null;
    this.curiousUntil = -100;
    // Immediately clear petting / chin-scratch / squint / dizzy so cross-eyed boop NEVER gets hidden!
    this.petting = false;
    this.petUntil = -100;
    this.chinUntil = -100;
    this.chinAmt = 0;
    this.squintAmt = 0;
    this.dozeLidClose = 0;
    this.dizzyUntil = -100;
    this.dizzyAmt = 0;
    this.yawnAmt = 0;
    this.tailYowlStartAt = -100;
    this.tailYowlAmt = 0;
    this.tailYowlWidth = 1;
    this.stretchAmt = 0;
    this.groomAmt = 0;
    this.kneadAmt = 0;
    this.resetPetRub();
    this.boopStartAt = this.elapsed;
    this.boopUntil = this.elapsed + 1.65;
    this.boopSneezeFired = false;
    this.sSquash.kick(-0.55);
    this.sPitch.kick(-1.1);
    this.sRoll.kick((Math.random() < 0.5 ? -1 : 1) * 1.2);
    this.sEars.kick(1.8);
    if (this.isCapybara) this.capybaraTangerine.kickBounce(0.58);
    catAudio.playBoopSneeze();
    this.triggerPetMonologue('boop');
    this.wakeRendering();
  }

  public triggerChinScratchDemo(durSec = 2.8): void {
    if (this.privacyMode) return;
    this.wake('gentle');
    this.wakeAt = -100;
    this.isCross = false;
    this.annoy = 0;
    this.idleAct = null;
    this.curiousUntil = -100;
    this.chinUntil = Math.max(this.chinUntil, this.elapsed + durSec);
    this.nextHeartAt = Math.min(this.nextHeartAt, this.elapsed + 0.08);
    this.triggerPetMonologue('pet');
    this.wakeRendering();
  }

  public triggerTailPokeDemo(): void {
    if (this.privacyMode || this.isCapybara) return;
    this.wake('gentle');
    this.wakeAt = -100;
    this.idleAct = null;
    this.curiousUntil = -100;
    this.tailPokeTimes = this.tailPokeTimes.filter((s) => this.elapsed - s < 6.0);
    if (this.tailPokeTimes.length === 0 || this.tailRecoil < 0.25) {
      this.tailLastPokeCurve = new THREE.CatmullRomCurve3(this.tailCurve.points.map((p) => p.clone()));
    }
    this.tailLastPokeAt = this.elapsed;
    this.tailPokeTimes.push(this.elapsed);
    this.sTailRecoil.kick(5.0);
    this.tailGlanceUntil = this.elapsed + 1.55;
    this.sSquash.kick(-0.35);
    this.sYaw.kick(1.2);
    const tip = this.tailCurve.points[this.tailCurve.points.length - 1];
    this.spawnFx(
      'sparkle',
      new THREE.Vector3(tip.x, tip.y + 0.14, tip.z + 0.05),
      new THREE.Vector3(0.14, 0.34, 0.04),
      0.22,
      0.44,
    );
    if (this.tailPokeTimes.length >= 3) {
      this.tailPokeTimes = [];
      this.tailYowlStartAt = this.elapsed;
      this.sPitch.kick(-0.65);
      catAudio.playTailFlick(true, () => {
        this.tailYowlStartAt = this.elapsed;
        this.wakeRendering();
      });
      this.triggerCrossDemo();
      this.triggerPetMonologue('boop');
    } else {
      catAudio.playTailFlick(false);
      if (this.tailPokeTimes.length === 1) {
        this.triggerPetMonologue('boop');
      }
    }
    this.wakeRendering();
  }

  private hitTestTailCurveInClientSpace(
    curve: THREE.CatmullRomCurve3,
    clientX: number,
    clientY: number,
    rect: DOMRect,
    thresholdPx: number,
    tipThresholdPx = thresholdPx,
  ): boolean {
    if (this.peekAmt >= 0.50 || this.isCapybara) return false;
    this.camera.updateMatrixWorld(false);
    const samples = 10;
    let prevX = 0;
    let prevY = 0;
    let minDist = Infinity;
    for (let i = 0; i <= samples; i++) {
      const u = i / samples;
      curve.getPoint(u, this.tmpV1);
      this.tmpV1.project(this.camera);
      const sx = rect.left + (this.tmpV1.x * 0.5 + 0.5) * rect.width;
      const sy = rect.top + (-this.tmpV1.y * 0.5 + 0.5) * rect.height;
      const ptDist = Math.hypot(clientX - sx, clientY - sy);
      if (i === samples && ptDist <= tipThresholdPx) return true;
      if (ptDist < minDist) minDist = ptDist;
      if (i > 0) {
        const dx = sx - prevX;
        const dy = sy - prevY;
        const lenSq = dx * dx + dy * dy;
        const projT = lenSq > 1e-4 ? clamp(((clientX - prevX) * dx + (clientY - prevY) * dy) / lenSq, 0, 1) : 0;
        const segDist = Math.hypot(clientX - (prevX + dx * projT), clientY - (prevY + dy * projT));
        if (segDist < minDist) minDist = segDist;
      }
      prevX = sx;
      prevY = sy;
    }
    return minDist <= thresholdPx;
  }

  public hitTestKeyAtClientPoint(clientX: number, clientY: number): KeySpec | null {
    if (
      this.disposed ||
      this.privacyMode ||
      this.desk.isGamepadActive() ||
      this.peekAmt > 0.35 ||
      this.isDragging ||
      this.film !== null
    ) {
      return null;
    }
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width < 4 || rect.height < 4) return null;
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((clientY - rect.top) / rect.height) * 2 - 1);
    this.raycaster.setFromCamera(this.tmpVec2.set(nx, ny), this.camera);
    return this.desk.hitTestKey(this.raycaster);
  }

  public hitTestCatZoneAtClientPoint(clientX: number, clientY: number): CatHitZone {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width < 4 || rect.height < 4) return null;
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((clientY - rect.top) / rect.height) * 2 - 1);
    this.raycaster.setFromCamera(new THREE.Vector2(nx, ny), this.camera);

    const tailScale = clamp(rect.width / 420, 0.32, 1.35);
    if (
      !this.isCapybara &&
      (this.hitTestTailCurveInClientSpace(this.tailCurve, clientX, clientY, rect, 36 * tailScale, 42 * tailScale) ||
        (this.tailLastPokeCurve &&
          this.elapsed - this.tailLastPokeAt < 3.0 &&
          this.hitTestTailCurveInClientSpace(this.tailLastPokeCurve, clientX, clientY, rect, 42 * tailScale, 46 * tailScale)) ||
        (this.peekAmt < 0.50 && this.raycaster.intersectObjects(this.tailHitMeshes, false).length > 0))
    ) {
      return 'tail';
    }

    const bodyHits = this.raycaster.intersectObjects(this.petMeshes, false);
    if (bodyHits.length === 0) return null;

    this.headMount.updateMatrixWorld(true);
    const localPt = bodyHits[0].point.clone();
    this.headMount.worldToLocal(localPt);
    if (Math.abs(localPt.x) < 0.36 && localPt.y > -0.26 && localPt.y < 0.26 && localPt.z > 0.02) {
      return 'nose';
    }
    if (Math.abs(localPt.x) < 0.38 && localPt.y <= -0.20 && localPt.y > -0.54 && localPt.z > 0.04) {
      return 'chin';
    }
    if (localPt.y >= -0.05) {
      return 'head';
    }
    return 'body';
  }

  public onCatTapAtClientPoint(clientX: number, clientY: number): CatHitZone {
    if (this.externalRenderHook) return null;
    const zone = this.hitTestCatZoneAtClientPoint(clientX, clientY);
    if (!zone || this.privacyMode) return zone;
    this.applyRemoteTap(zone);
    return zone;
  }

  public applyRemoteTap(zone: PetTapZone): void {
    if (!zone || this.privacyMode || this.externalRenderHook) return;
    if (zone === 'tail') {
      this.triggerTailPokeDemo();
    } else if (zone === 'nose' || zone === 'head' || zone === 'chin') {
      // Hover-rub handles petting/chin-scratch; direct click on face/head immediately triggers cross-eyed boop!
      this.triggerBoopDemo();
    } else if (zone === 'body') {
      this.wake('gentle');
      this.sSquash.kick(0.55);
      this.wakeRendering();
    }
  }

  public applyRemotePet(zone: 'head' | 'chin', petX = 0): void {
    if (this.privacyMode || this.externalRenderHook) return;
    if (zone === 'chin') {
      this.chinUntil = Math.max(this.chinUntil, this.elapsed + 0.62);
      this.nextHeartAt = Math.min(this.nextHeartAt, this.elapsed + 0.14);
    } else {
      this.petting = true;
      this.petUntil = Math.max(this.petUntil, this.elapsed + 0.55);
      this.petX = clamp(petX, -1, 1);
      this.hadHeartyPet = true;
      if (this.isCapybara) this.capybaraTangerine.kickBounce(0.20);
    }
    this.wake('gentle');
    this.wakeAt = -100;
    this.isCross = false;
    this.annoy = 0;
    this.wakeRendering();
  }

  public getHitZoneScreenMarkers(): Array<{ zone: CatHitZone; x: number; y: number }> {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width < 4 || rect.height < 4) return [];
    const proj = (world: THREE.Vector3) => {
      const p = world.clone().project(this.camera);
      return {
        x: (p.x * 0.5 + 0.5) * rect.width,
        y: (-p.y * 0.5 + 0.5) * rect.height,
      };
    };
    this.headMount.updateMatrixWorld(true);
    const noseW = new THREE.Vector3(0, -0.03, 0.50).applyMatrix4(this.headMount.matrixWorld);
    const chinW = new THREE.Vector3(0, -0.34, 0.44).applyMatrix4(this.headMount.matrixWorld);
    const headW = new THREE.Vector3(0, 0.28, 0.36).applyMatrix4(this.headMount.matrixWorld);
    const tailW = this.tailCurve.points[Math.min(4, this.tailCurve.points.length - 1)].clone();
    return [
      { zone: 'head', ...proj(headW) },
      { zone: 'nose', ...proj(noseW) },
      { zone: 'chin', ...proj(chinW) },
      { zone: 'tail', ...proj(tailW) },
    ];
  }

  public getMonologueHeadAnchor(
    headwear: 'none' | 'crown' | 'hat' | 'tall' = 'none',
  ): MonologueHeadAnchor | null {
    if (this.disposed) return null;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width < 16 || rect.height < 16) return null;
    this.camera.updateMatrixWorld(false);
    this.headMount.updateMatrixWorld(true);
    const proj = (lx: number, ly: number, lz: number) => {
      this.tmpV1.set(lx, ly, lz).applyMatrix4(this.headMount.matrixWorld).project(this.camera);
      return {
        x: (this.tmpV1.x * 0.5 + 0.5) * rect.width,
        y: (-this.tmpV1.y * 0.5 + 0.5) * rect.height,
      };
    };
    const isDaFeiYu = this.currentSkin?.id === 'dafeiyu';
    const headsetExtraY = this.headsetGroup.visible ? 0.10 : 0;
    const headsetExtraX = this.headsetGroup.visible ? 0.08 : 0;
    const baseTopY = isDaFeiYu
      ? 0.60
      : this.isCapybara
        ? 0.78
        : this.isCaodiniu
          ? 0.70
          : 0.62;
    let topLocalY = baseTopY + headsetExtraY;

    // Account for visible 3D crowns, Santa hat, and Plaza hats mounted on headMount
    if (this.crownGroup?.visible || headwear === 'crown') {
      topLocalY = Math.max(topLocalY, 0.84);
    }
    if (this.santaHat3d?.root.visible || headwear === 'hat') {
      topLocalY = Math.max(topLocalY, 0.92);
    }
    if (headwear === 'tall') {
      topLocalY = Math.max(topLocalY, 1.14);
    }

    const brimExtraX = headwear === 'tall' ? 0.04 : headwear === 'hat' ? 0.03 : 0;
    const sideLocalX =
      (isDaFeiYu ? 0.60 : this.isCapybara ? 0.56 : this.isCaodiniu ? 0.68 : 0.64) +
      Math.max(headsetExtraX, brimExtraX);
    const center = proj(0, 0.08, 0.16);
    const top = proj(0, topLocalY, 0.10);
    const faceTop = proj(0, this.isCapybara ? 0.34 : 0.36, 0.42);
    const faceBottom = proj(0, -0.34, 0.42);
    const cheek = proj(0, 0.22, 0.16);
    const left = proj(-sideLocalX, 0.16, 0.12);
    const right = proj(sideLocalX, 0.16, 0.12);
    const minX = Math.min(left.x, right.x);
    const maxX = Math.max(left.x, right.x);
    return {
      centerX: center.x,
      topY: top.y,
      cheekY: cheek.y,
      leftX: minX,
      rightX: maxX,
      faceTopY: faceTop.y,
      faceBottomY: faceBottom.y,
    };
  }

  public onKeyDown(vk: number, repeat = false, fromDirectClick = false): void {
    if (this.externalRenderHook) return;
    if (this.privacyMode) {
      if (!repeat) {
        this.sSquash.kick(0.25);
        this.wakeRendering();
      }
      return;
    }
    if (this.ignoreDeskInputWhileSleeping(repeat ? 'gentle' : 'abrupt')) return;
    const k = this.desk.resolveKey(vk);
    if (!k) return;
    if (fromDirectClick && !repeat) {
      // User clicked a key directly on KuroCat's desktop keyboard: free the left paw from the mouse
      // so both paws and tail animate naturally just like real typing.
      this.lastMouse = -100;
      this.leftMouseDown = false;
    }
    this.wake(repeat ? 'gentle' : 'abrupt');
    if (repeat) return;

    this.lastKey = this.elapsed;
    this.strokes.push(this.elapsed);
    const burst = this.strokes.filter((s) => this.elapsed - s < 0.18).length;
    if (burst >= 4) {
      this.pokeAnnoy(0.32);
    }

    const useTail =
      !this.isCapybara &&
      !this.isCaodiniu &&
      (this.tailKeyMode === 'custom'
        ? this.tailKeyIdSet.has(k.spec.id)
        : !this.isCross &&
          this.tailKeyMode !== 'off' &&
          (this.desk.isRightEdgeTailKey(k.spec.id) ||
            (this.tailKeyMode === 'smart' && (k.spec.id === 'space' || k.spec.id === 'enter'))));
    const bubble = formatBubbleForVk(vk, k.spec, this.desk.getLayoutId()) || k.spec.label || k.spec.id;
    if (useTail) {
      this.triggerTailKey(k.spec.id, bubble);
      return;
    }

    const mousingNow = this.isMousing();
    const isLeftSideScreen = k.x < 0.05;
    const pawKey: 'L' | 'R' = mousingNow ? 'R' : isLeftSideScreen ? 'L' : 'R';
    const paw = this.paws[pawKey];
    paw.from.copy(paw.pos);
    paw.keyId = k.spec.id;
    paw.t0 = this.elapsed;
    paw.lastActive = this.elapsed;
    const keyWorld = this.desk.keyTopWorld(k.spec.id, this.tmpV1);
    paw.dur = clamp(paw.pos.distanceTo(keyWorld) * 0.085, 0.048, 0.095);
    paw.down = true;
    this.desk.setKeyDown(k.spec.id, true);

    this.sSquash.kick(0.32);
    this.sPitch.kick(0.75);
    if (this.isCapybara) this.capybaraTangerine.kickBounce(0.22);
    this.director.kickPawImpact(paw.side, 1.0);
    this.nameTag3d.onTypingImpulse(paw.side);
    if (this.showKeyBubbles) {
      this.spawnKeyPopup(k.spec.id, bubble, paw.side);
    }
  }

  public onKeyUp(vk: number): void {
    if (this.externalRenderHook) return;
    const k = this.desk.resolveKey(vk);
    if (!k) return;
    if (this.tailTap.keyId === k.spec.id) {
      this.tailTap.down = false;
    }
    this.desk.setKeyDown(k.spec.id, false);
    if (this.paws.L.keyId === k.spec.id) this.paws.L.down = false;
    if (this.paws.R.keyId === k.spec.id) this.paws.R.down = false;
    for (const p of this.popups) {
      if (p.keyId === k.spec.id && p.upAt === null) p.upAt = this.elapsed;
    }
    this.wakeRendering();
  }

  public onGlobalMouseMove(nx: number, ny: number): void {
    if (this.externalRenderHook) return;
    if (this.ignoreDeskInputWhileSleeping('abrupt')) return;
    if (!this.embedded) {
      this.hasGlobalScreenCursor = true;
    }
    const moveDelta = Math.hypot(nx - this.lastMouseNX, ny - this.lastMouseNY);
    // Ignore 0px synthetic repeats & tiny optical-sensor desk vibration so sleep countdown never falsely resets!
    const jitterThreshold =
      this.asleep || this.sleepAmt > 0.35 || this.knittingActive || this.knitAmt > 0.35
        ? 0.006
        : 0.0028;
    if (moveDelta < jitterThreshold) {
      return;
    }

    this.lastMouseNX = nx;
    this.lastMouseNY = ny;
    this.cursorActiveAt = this.elapsed;

    const typingNow = this.elapsed - this.lastKey < 0.5 || this.paws.L.down || this.paws.R.down;
    if (typingNow && moveDelta < 0.015) {
      return;
    }

    this.wake('abrupt');
    const gap = this.elapsed - this.lastSampleT;
    if (this.lastSampleX !== null && this.lastSampleY !== null && gap > 0 && gap <= 0.14) {
      const dist = Math.hypot(nx - this.lastSampleX, ny - this.lastSampleY);
      if (dist > 0.0015 && dist < 0.45) {
        this.pointerSamples.push({ t: this.elapsed, dist });
      }
    }
    this.lastSampleX = nx;
    this.lastSampleY = ny;
    this.lastSampleT = this.elapsed;

    this.desk.setMouseNormalized(clamp(nx, 0, 1), clamp(ny, 0, 1));
    this.lastMouse = this.elapsed;
    this.paws.L.lastActive = this.elapsed;
  }

  private resetPetRub(): void {
    this.petStrokePrevX = null;
    this.petStrokePrevY = null;
    this.petStrokeDirX = 0;
    this.petStrokeDirY = 0;
    this.petStrokeTravel = 0;
    this.petStrokeCount = 0;
  }

  /**
   * Requires intentional back-and-forth rub (or sustained stroke) before squinting eyes for petting,
   * so moving the mouse onto the face to click the nose for cross-eyes NEVER conflicts with petting!
   */
  private advancePetRub(x: number, y: number, minStroke: number, maxStep: number): boolean {
    if (this.elapsed - this.petStrokeLastT > 0.45) {
      this.resetPetRub();
    }
    this.petStrokeLastT = this.elapsed;
    if (this.petStrokePrevX === null || this.petStrokePrevY === null) {
      this.petStrokePrevX = x;
      this.petStrokePrevY = y;
      return false;
    }
    const dx = x - this.petStrokePrevX;
    const dy = y - this.petStrokePrevY;
    const dist = Math.hypot(dx, dy);
    this.petStrokePrevX = x;
    this.petStrokePrevY = y;
    if (dist < minStroke * 0.08 || dist > maxStep) return this.petStrokeCount >= 1;

    const ux = dx / dist;
    const uy = dy / dist;
    if (this.petStrokeDirX === 0 && this.petStrokeDirY === 0) {
      this.petStrokeDirX = ux;
      this.petStrokeDirY = uy;
      this.petStrokeTravel = dist;
    } else {
      const dot = ux * this.petStrokeDirX + uy * this.petStrokeDirY;
      if (dot > 0.25) {
        this.petStrokeTravel += dist;
        if (this.petStrokeTravel >= minStroke * 5.2) {
          this.petStrokeCount += 1;
          this.petStrokeTravel = minStroke;
        }
      } else {
        if (this.petStrokeTravel >= minStroke) {
          this.petStrokeCount += 1;
          this.petStrokeDirX = ux;
          this.petStrokeDirY = uy;
          this.petStrokeTravel = dist;
        } else {
          this.petStrokeDirX = ux;
          this.petStrokeDirY = uy;
          this.petStrokeTravel = dist;
        }
      }
    }
    return this.petStrokeCount >= 1;
  }

  public onWindowCursor(relX: number, relY: number, overCat: boolean): void {
    const delta = Math.hypot(relX - this.lastCursorRelX, relY - this.lastCursorRelY);
    this.lastCursorRelX = relX;
    this.lastCursorRelY = relY;
    this.cursorOverCat = overCat;
    const nextPeekHover = this.peekEdge !== 'none' && overCat;
    if (nextPeekHover !== this.peekHoveredNow) {
      this.peekHoveredNow = nextPeekHover;
      this.wakeRendering();
    }
    if (delta > 0.0015) {
      this.cursorNdc.set(clamp(relX * 2 - 1, -1.6, 1.6), clamp(1 - relY * 2, -1.4, 1.4));
      this.cursorActiveAt = this.elapsed;
      if (!(this.asleep && this.sleepAmt > 0.92 && !overCat)) {
        this.wakeRendering();
      }
    }
    if (
      overCat &&
      !this.privacyMode &&
      !this.externalRenderHook &&
      !this.leftMouseDown &&
      !this.rightMouseDown &&
      this.elapsed >= this.boopUntil &&
      delta > 0.004
    ) {
      if (this.advancePetRub(relX, relY, 0.032, 0.28)) {
        // Lower face / upper chest rub triggers warm chin scratch; upper head rub triggers classic head petting!
        const isChinZone = relY >= 0.44 && relY <= 0.62 && relX >= 0.36 && relX <= 0.64;
        if (isChinZone) {
          this.chinUntil = Math.max(this.chinUntil, this.elapsed + 0.52);
          this.nextHeartAt = Math.min(this.nextHeartAt, this.elapsed + 0.14);
          this.onInteractionSync?.({ kind: 'pet', zone: 'chin' });
        } else {
          this.petting = true;
          this.petUntil = this.elapsed + 0.36;
          this.petX = clamp(this.cursorNdc.x * 2.0, -1, 1);
          this.hadHeartyPet = true;
          this.onInteractionSync?.({ kind: 'pet', zone: 'head', petX: this.petX });
        }
        this.wake('gentle');
        this.wakeAt = -100;
        this.isCross = false;
        this.annoy = 0;
      }
    } else if (!overCat) {
      this.resetPetRub();
    }
  }

  public onMouseDown(btn: string, point?: PadPoint): void {
    if (this.externalRenderHook) return;
    if (this.ignoreDeskInputWhileSleeping('abrupt')) return;
    if (this.desk.pad.enabled) this.desk.pad.press(point);
    this.wake('abrupt');
    this.lastMouse = this.elapsed;
    this.paws.L.lastActive = this.elapsed;
    if (btn === 'left') this.leftMouseDown = true;
    if (btn === 'right') this.rightMouseDown = true;
    if (btn === 'middle') this.desk.pulseScrollWheel();
    this.sSquash.kick(0.24);
    this.director.kickPawImpact(-1, btn === 'left' ? 0.68 : 0.76);
  }

  public onMouseUp(btn: string): void {
    if (this.externalRenderHook) return;
    if (btn === 'left') this.leftMouseDown = false;
    if (btn === 'right') this.rightMouseDown = false;
  }

  public onMouseWheel(delta = 0): void {
    if (this.externalRenderHook) return;
    if (this.ignoreDeskInputWhileSleeping('abrupt')) return;
    this.wake('abrupt');
    this.lastMouse = this.elapsed;
    this.paws.L.lastActive = this.elapsed;
    this.desk.pulseScrollWheel(delta);
    this.director.kickPawImpact(-1, 0.35);
  }

  public onPointerMove(
    clientX: number,
    clientY: number,
    insideCanvas: boolean,
    allowPetting: boolean,
  ): boolean {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width < 4 || rect.height < 4) return false;

    const nx = (clientX - rect.left) / rect.width;
    const ny = (clientY - rect.top) / rect.height;
    this.lastCursorRelX = nx;
    this.lastCursorRelY = ny;
    this.cursorNdc.set(nx * 2 - 1, -(ny * 2 - 1));
    this.cursorActiveAt = this.elapsed;
    this.wakeRendering();

    const sx = clientX / 1440;
    const sy = clientY / 1440;
    const gap = this.elapsed - this.lastSampleT;
    if (this.lastSampleX !== null && this.lastSampleY !== null && gap > 0 && gap <= 0.14) {
      const dist = Math.hypot(sx - this.lastSampleX, sy - this.lastSampleY);
      if (dist > 0.0015 && dist < 0.45) {
        this.pointerSamples.push({ t: this.elapsed, dist });
      }
    }
    this.lastSampleX = sx;
    this.lastSampleY = sy;
    this.lastSampleT = this.elapsed;

    if (insideCanvas) {
      this.desk.setMouseNormalized(clamp(nx, 0, 1), clamp(ny, 0, 1));
      if (this.elapsed - this.lastKey > 0.45) {
        this.lastMouse = this.elapsed;
        this.paws.L.lastActive = this.elapsed;
      }
    }

    let overInteractive = false;
    let hitPettableHead = false;
    this.peekHoveredNow = false;
    if (
      insideCanvas &&
      allowPetting &&
      !this.externalRenderHook &&
      !this.leftMouseDown &&
      !this.rightMouseDown &&
      !this.isDragging
    ) {
      if (this.hitTestTailCurveInClientSpace(this.tailCurve, clientX, clientY, rect, 28, 32)) {
        overInteractive = true;
      }

      this.raycaster.setFromCamera(this.cursorNdc, this.camera);
      const hits = this.raycaster.intersectObjects(this.petMeshes, false);
      if (hits.length > 0 && (this.peekAmt > 0.35 || hits[0].point.y >= 0.92)) {
        this.headMount.updateMatrixWorld(true);
        const localPt = hits[0].point.clone();
        this.headMount.worldToLocal(localPt);
        if (this.peekAmt > 0.35) {
          this.peekHoveredNow = true;
        }
        const inChin = Math.abs(localPt.x) < 0.36 && localPt.y <= -0.16 && localPt.y > -0.52 && localPt.z > 0.04;
        if (inChin) {
          overInteractive = true;
          hitPettableHead = true;
          if (this.elapsed >= this.boopUntil && this.advancePetRub(clientX, clientY, 12, 90)) {
            this.chinUntil = Math.max(this.chinUntil, this.elapsed + 0.45);
            this.nextHeartAt = Math.min(this.nextHeartAt, this.elapsed + 0.14);
            this.wake('gentle');
            this.wakeAt = -100;
            this.isCross = false;
            this.annoy = 0;
            this.onInteractionSync?.({ kind: 'pet', zone: 'chin' });
          }
        } else if (this.peekAmt > 0.35 || hits[0].point.y >= 1.15) {
          overInteractive = true;
          hitPettableHead = true;
          if (this.elapsed >= this.boopUntil && this.advancePetRub(clientX, clientY, 12, 90)) {
            this.petting = true;
            this.petUntil = this.elapsed + 0.36;
            this.petX = clamp(this.cursorNdc.x * 2.5, -1, 1);
            this.hadHeartyPet = true;
            this.wake('gentle');
            this.wakeAt = -100;
            this.isCross = false;
            this.annoy = 0;
            this.onInteractionSync?.({ kind: 'pet', zone: 'head', petX: this.petX });
          }
        }
      }
    }
    if (!hitPettableHead) {
      this.resetPetRub();
    }
    return overInteractive;
  }

  public getStateSummary(): {
    mood: string;
    activeIdle: string | null;
    peekEdge: PeekEdge;
    orbitAz: number;
    orbitEl: number;
    collar: CollarColorId;
    style: RenderStyle3D;
  } {
    const previewActive = this.peekPreviewEdge !== 'none';
    const scruffActive = !previewActive && (this.isDragging || this.elapsed < this.scruffDemoUntil || this.scruffAmt > 0.35);
    const mood = this.privacyMode
      ? '隐私防偷窥 🙈'
      : previewActive
        ? this.peekVisualEdge === 'left'
          ? '松手贴左边偷看 👀'
          : '松手贴右边偷看 👀'
        : this.dizzyAmt > 0.15
          ? '被晃晕啦 😵‍💫'
          : scruffActive
            ? '被拎起后颈皮 🫳'
          : this.peekAmt > 0.45
          ? this.peekVisualEdge === 'left'
            ? '左侧贴边偷看 👀'
            : '右侧贴边偷看 👀'
          : this.boopAmt > 0.15
            ? '戳鼻头斗鸡眼 🤧'
            : this.isCross
              ? '生气飞机耳 💢'
              : this.tailGlanceAmt > 0.25
                ? '被戳尾巴警惕 ⚡'
                : this.chinAmt > 0.25
                  ? '挠下巴超享受 💛'
                  : this.sleepAmt > 0.5
                    ? '打瞌睡 Zzz'
                    : this.idleAct?.kind === 'doze'
                      ? '点头钓鱼犯困 😵‍💫'
                      : this.idleAct?.kind === 'yawn'
                        ? '打哈欠 🥱'
                        : this.idleAct?.kind === 'stretch'
                          ? '伸大懒腰 🐱'
                          : this.idleAct?.kind === 'groom'
                            ? '舔爪洗脸 🐾'
                            : this.idleAct?.kind === 'knead'
                              ? '键盘踩奶 🍞'
                              : this.elapsed < this.curiousUntil
                                ? '好奇大圆瞳 ✨'
                                : this.petting
                                  ? '被摸头呼噜中 💛'
                                  : this.desk.isGamepadActive() && (this.gpInputLive || this.elapsed - this.lastGamepadInput < 3.5)
                                    ? '手柄开黑中 🎮'
                                    : '平静待机 3D 🐾';
    return {
      mood,
      activeIdle: this.idleAct?.kind ?? null,
      peekEdge: this.peekEdge,
      orbitAz: Math.round(this.orbitAzimuthTarget),
      orbitEl: Math.round(this.orbitElevTarget),
      collar: this.collarId,
      style: this.renderStyle,
    };
  }

  // ---- Interactive "喂猫条" (Churu Cat Treat) Public API & 3D Prop ----

  public startTreatMode(flavor?: TreatFlavor): void {
    if (this.currentSkin?.id === 'dafeiyu') return;
    if (this.isHandoverActive()) this.cancelHandover();
    if (flavor) {
      this.treatFlavor = flavor;
    }
    if (!this.treatPropBuilt) {
      this.buildTreatProp();
      this.treatPropBuilt = true;
    } else if (flavor) {
      this.applyTreatFlavorMaterials();
    }
    this.wake('gentle');
    this.isCross = false;
    this.annoy = 0;
    this.idleAct = null;
    this.treatActive = true;
    this.treatAmount = 1.0;
    this.treatPhase = 'tracking';
    this.treatNearTime = 0;
    this.treatSwatUntil = -100;
    this.treatAfterglowUntil = -100;
    this.treatLastLickCycle = Math.floor(this.treatLickPhase / (Math.PI * 2));
    this.treatNextHeartAt = this.elapsed + 0.25;
    // Start tube gracefully off to upper-right of the cat's head
    this.computeTreatMouthWorld();
    this.treatGoalPos.set(
      this.treatMouthWorld.x + 0.72,
      this.treatMouthWorld.y + 0.14,
      this.treatMouthWorld.z + 0.28,
    );
    if (this.treatPopScale < 0.05) {
      this.treatPos.copy(this.treatGoalPos);
    }
    this.wakeRendering();
    this.emitTreatStatus(true);
  }

  public stopTreatMode(): void {
    const wasActive = this.treatActive || this.treatPhase !== 'idle' || this.treatAutoDemo;
    this.treatActive = false;
    this.treatAutoDemo = false;
    this.treatSqueezing = false;
    this.treatHasPointer = false;
    this.treatPhase = 'idle';
    this.treatNearTime = 0;
    this.treatSwatUntil = -100;
    this.treatAfterglowUntil = -100;
    if (wasActive) {
      this.wakeRendering();
      this.emitTreatStatus(true);
    }
  }

  public setTreatFlavor(flavor: TreatFlavor): void {
    this.treatFlavor = flavor;
    this.applyTreatFlavorMaterials();
    this.emitTreatStatus(true);
  }

  public setTreatPointer(clientX: number, clientY: number, squeezing: boolean): void {
    this.treatPointerClientX = clientX;
    this.treatPointerClientY = clientY;
    this.treatHasPointer = true;
    this.treatSqueezing = Boolean(squeezing);
    if (this.treatActive) {
      this.lastInput = this.elapsed;
      this.wakeRendering();
    }
  }

  public setTreatAutoDemo(enabled: boolean): void {
    const next = Boolean(enabled);
    this.treatAutoDemo = next;
    this.treatAutoStartMs = performance.now();
    if (next && (!this.treatActive || this.treatPhase === 'idle' || this.treatPhase === 'afterglow')) {
      this.startTreatMode(this.treatFlavor);
    }
    this.wakeRendering();
    this.emitTreatStatus(true);
  }

  public getTreatStatus(): TreatStatusSnapshot {
    return {
      active: this.treatActive,
      phase: this.treatPhase,
      amount: clamp(this.treatAmount, 0, 1),
      flavor: this.treatFlavor,
      fedCount: this.treatFedCount,
      autoDemo: this.treatAutoDemo,
    };
  }

  private emitTreatStatus(force = false): void {
    if (!this.onTreatUpdate) return;
    const nowMs = performance.now();
    if (!force && nowMs - this.treatLastEmitMs < 65) return;
    this.treatLastEmitMs = nowMs;
    this.onTreatUpdate(this.getTreatStatus());
  }

  private getTreatPouchTexture(flavor: TreatFlavor): THREE.CanvasTexture {
    let tex = this.treatPouchTexCache.get(flavor);
    if (!tex) {
      tex = buildTreatPouchTexture(flavor);
      this.treatPouchTexCache.set(flavor, tex);
    }
    return tex;
  }

  private getTreatPureeTexture(flavor: TreatFlavor): THREE.CanvasTexture {
    let tex = this.treatPureeTexCache.get(flavor);
    if (!tex) {
      tex = buildTreatPureeTexture(flavor);
      this.treatPureeTexCache.set(flavor, tex);
    }
    return tex;
  }

  private buildTreatProp(): void {
    const spec = TREAT_FLAVORS[this.treatFlavor];
    const pouchTex = this.getTreatPouchTexture(this.treatFlavor);
    const pureeTex = this.getTreatPureeTexture(this.treatFlavor);
    const crimpTex = buildTreatCrimpTexture();

    this.treatBodyMat = createTexturedTreatMaterial(pouchTex, 0.22, 0.16, spec.pouchBase, 34.0);
    this.treatPureeMat = createTexturedTreatMaterial(pureeTex, 0.30, 0.18, spec.pureeHighlight, 22.0);
    const foilMat = this.registerToyMat({
      color: '#d5dce5',
      metalness: 0.72,
      roughness: 0.28,
      clearcoat: 0.44,
      rimColor: '#f5f8fc',
      rimStrength: 0.24,
    });
    const foilInnerMat = this.registerToyMat({
      color: '#695446',
      roughness: 0.82,
      rimColor: '#8a705d',
      rimStrength: 0.06,
    });
    const crimpMat = createTexturedTreatMaterial(crimpTex, 0.48, 0.24, '#eef3f9', 26.0);
    const is3dVal = this.renderStyle === '3d' ? 1.0 : 0.0;
    for (const m of [this.treatBodyMat, this.treatPureeMat, crimpMat]) {
      m.uniforms.uIs3D.value = is3dVal;
    }
    foilMat.setIs3D(this.renderStyle === '3d');
    foilInnerMat.setIs3D(this.renderStyle === '3d');
    this.headsetShaderMats.push(this.treatBodyMat, this.treatPureeMat, crimpMat);

    // Local space: (0,0,0) = organic creamy meat-puree dollop emerging from torn foil spout; pouch extends along +X!
    const pureePartA = new THREE.SphereGeometry(0.048, 18, 14);
    pureePartA.scale(1.26, 0.88, 0.88);
    const pureePartB = new THREE.SphereGeometry(0.036, 16, 12);
    pureePartB.scale(1.12, 0.96, 0.92);
    pureePartB.translate(0.024, 0.010, 0.008);
    const mergedPureeGeo = mergeStaticGeometries([{ geo: pureePartA }, { geo: pureePartB }]);
    pureePartA.dispose();
    pureePartB.dispose();
    this.treatPureeMesh = new THREE.Mesh(mergedPureeGeo, this.treatPureeMat);
    this.treatPureeMesh.position.set(-0.014, 0, 0);
    this.treatPureeMesh.renderOrder = 32;

    // Torn brushed-aluminum foil collar + tiny shaded mouth opening where puree squeezes out
    const nozzleGeo = new THREE.CylinderGeometry(0.068, 0.042, 0.072, 20);
    nozzleGeo.rotateZ(-Math.PI / 2);
    nozzleGeo.scale(1.0, 1.0, 0.46);
    this.treatNozzleMesh = new THREE.Mesh(nozzleGeo, foilMat);
    this.treatNozzleMesh.position.set(0.042, 0, 0);
    this.treatNozzleMesh.renderOrder = 31;

    const cavityGeo = new THREE.CircleGeometry(0.036, 14);
    cavityGeo.rotateY(-Math.PI / 2);
    cavityGeo.scale(1.0, 1.0, 0.48);
    const cavityMesh = new THREE.Mesh(cavityGeo, foilInnerMat);
    cavityMesh.position.set(0.005, 0, 0);
    cavityMesh.renderOrder = 31;

    // Authentic laminated satin Churu sachet body:
    // rotateY(PI) BEFORE rotateZ(-PI/2) centers u = 0.5 cleanly toward +Z (front camera, zero UV seam!).
    const bodyGeo = new THREE.CylinderGeometry(0.088, 0.070, 1.0, 24);
    bodyGeo.rotateY(Math.PI);
    bodyGeo.rotateZ(-Math.PI / 2);
    bodyGeo.translate(0.5, 0, 0);
    bodyGeo.scale(1.0, 1.0, 0.44);
    this.treatBodyMesh = new THREE.Mesh(bodyGeo, this.treatBodyMat);
    this.treatBodyMesh.position.set(0.076, 0, 0);
    this.treatBodyMesh.renderOrder = 30;

    // Ribbed metallic heat-seal / rolled foil tail that slides forward & thickens slightly as tube empties!
    const rolledGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.195, 16);
    this.treatRolledMesh = new THREE.Mesh(rolledGeo, crimpMat);
    this.treatRolledMesh.position.set(0.68, 0, 0);
    this.treatRolledMesh.renderOrder = 31;

    this.treatGroup.add(
      this.treatPureeMesh,
      cavityMesh,
      this.treatNozzleMesh,
      this.treatBodyMesh,
      this.treatRolledMesh,
    );
    this.treatGroup.visible = false;
    this.scene.add(this.treatGroup);
  }

  private applyTreatFlavorMaterials(): void {
    const spec = TREAT_FLAVORS[this.treatFlavor];
    if (!this.treatBodyMat) return;
    this.treatBodyMat.uniforms.uMap.value = this.getTreatPouchTexture(this.treatFlavor);
    (this.treatBodyMat.uniforms.uRim.value as THREE.Color).set(spec.pouchBase);
    this.treatPureeMat.uniforms.uMap.value = this.getTreatPureeTexture(this.treatFlavor);
    (this.treatPureeMat.uniforms.uRim.value as THREE.Color).set(spec.pureeHighlight);
  }

  private computeTreatMouthWorld(): void {
    this.headMount.updateMatrixWorld(false);
    const mz = this.surfaceZ(0, -0.105) + 0.06;
    this.treatMouthWorld.set(0, -0.105, mz).applyMatrix4(this.headMount.matrixWorld);
  }

  private updateTreatState3D(dt: number, t: number): void {
    if (!this.treatActive) {
      this.treatPopScale += (0 - this.treatPopScale) * approach(14, dt);
      if (this.treatPopScale < 0.005) this.treatPopScale = 0;
      this.treatLickAmt += (0 - this.treatLickAmt) * approach(14, dt);
      this.treatHugAmt += (0 - this.treatHugAmt) * approach(12, dt);
      this.treatBlissAmt += (0 - this.treatBlissAmt) * approach(9, dt);
      this.treatImpatientAmt += (0 - this.treatImpatientAmt) * approach(12, dt);
      if (this.treatPopScale <= 0.005) {
        this.treatGroup.visible = false;
      }
      return;
    }

    // Auto-cancel cleanly on privacy mode or edge-peek
    if (this.privacyMode || this.peekEdge !== 'none') {
      this.stopTreatMode();
      return;
    }

    this.lastInput = t;
    this.computeTreatMouthWorld();
    const feedZ = this.treatMouthWorld.z + 0.16;
    // Compensate for the 24.5° studio camera pitch so the puree dollop aligns flush with the pink tongue tip!
    const mouthTargetY = this.treatMouthWorld.y + 0.052;

    // 1) Resolve desired 3D treat tip position (either Auto-Demo choreography or live user pointer!)
    let squeezingNow = this.treatSqueezing;
    if (this.treatAutoDemo) {
      const autoSec = (performance.now() - this.treatAutoStartMs) / 1000;
      if (this.treatPhase === 'afterglow') {
        squeezingNow = false;
      } else if (autoSec < 0.85) {
        // Wave playfully outside the approach radius so tracking eyes & eager paw hops show cleanly
        const u = autoSec / 0.85;
        this.treatGoalPos.set(
          this.treatMouthWorld.x + (0.68 + Math.sin(u * Math.PI * 2) * 0.16),
          mouthTargetY + 0.08 + Math.cos(u * Math.PI * 2) * 0.12,
          feedZ + 0.05,
        );
        squeezingNow = false;
      } else if (autoSec < 1.25) {
        // Glide smoothly straight to the cat's mouth (approach / sniff beat)
        const u = smoothstep(0.85, 1.25, autoSec);
        this.treatGoalPos.set(
          mix(this.treatMouthWorld.x + 0.68, this.treatMouthWorld.x + 0.01, u),
          mix(mouthTargetY + 0.20, mouthTargetY, u),
          mix(feedZ + 0.05, feedZ, u),
        );
        squeezingNow = false;
      } else {
        // Hold right on the pink tongue & squeeze smoothly until empty!
        const sway = Math.sin(this.treatLickPhase * 0.25) * 0.016;
        this.treatGoalPos.set(
          this.treatMouthWorld.x + 0.01 + sway,
          mouthTargetY,
          feedZ,
        );
        squeezingNow = true;
      }
    } else if (this.treatHasPointer) {
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width > 4 && rect.height > 4) {
        const nx = clamp(((this.treatPointerClientX - rect.left) / rect.width) * 2 - 1, -1.05, 1.05);
        const ny = clamp(1 - ((this.treatPointerClientY - rect.top) / rect.height) * 2, -1.05, 1.05);
        this.treatNdc.set(nx, ny);
        this.camera.updateMatrixWorld(false);
        this.raycaster.setFromCamera(this.treatNdc, this.camera);
        this.treatPlane.constant = -feedZ;
        if (this.raycaster.ray.intersectPlane(this.treatPlane, this.treatHit)) {
          this.treatGoalPos.set(
            clamp(this.treatHit.x, this.treatMouthWorld.x - 1.55, this.treatMouthWorld.x + 1.55),
            clamp(this.treatHit.y, 0.32, this.treatMouthWorld.y + 0.72),
            feedZ,
          );
        }
      }
    }

    // 2) Phase transitions (afterglow > licking > impatient swat > approach > tracking)
    const prevPhase = this.treatPhase;
    const distToMouth = Math.hypot(
      this.treatGoalPos.x - this.treatMouthWorld.x,
      this.treatGoalPos.y - mouthTargetY,
    );
    const nearMouth = distToMouth < 0.62;

    if (this.treatPhase === 'afterglow') {
      if (t >= this.treatAfterglowUntil) {
        if (this.treatAutoDemo) {
          // Loop smoothly into a fresh Churu treat in auto-demo mode
          this.treatAmount = 1.0;
          this.treatPhase = 'tracking';
          this.treatAutoStartMs = performance.now();
          this.treatNearTime = 0;
        } else {
          this.stopTreatMode();
          return;
        }
      }
    } else if (nearMouth && squeezingNow && this.treatAmount > 0.001) {
      this.treatPhase = 'licking';
      this.treatNearTime = 0;
      this.treatSwatUntil = -100;
      // Gently magnetize the puree tip right onto the pink licking tongue!
      this.treatGoalPos.x = mix(this.treatGoalPos.x, this.treatMouthWorld.x + 0.01, 0.72);
      this.treatGoalPos.y = mix(this.treatGoalPos.y, mouthTargetY, 0.76);
      this.treatGoalPos.z = feedZ;

      this.treatAmount = Math.max(0, this.treatAmount - dt * 0.235);
      this.treatLickPhase = (this.treatLickPhase + dt * 15.8) % (Math.PI * 200);
      const lickCycle = Math.floor(this.treatLickPhase / (Math.PI * 2));
      if (lickCycle !== this.treatLastLickCycle) {
        this.treatLastLickCycle = lickCycle;
        catAudio.playTreatLick();
        this.sSquash.kick(0.14);
      }

      if (t >= this.treatNextHeartAt) {
        this.treatNextHeartAt = t + 0.36 + Math.random() * 0.20;
        const side = Math.random() < 0.5 ? -1 : 1;
        const hPos = new THREE.Vector3(
          this.treatMouthWorld.x + side * (0.34 + Math.random() * 0.16),
          this.treatMouthWorld.y + 0.18 + Math.random() * 0.12,
          this.treatMouthWorld.z + 0.14,
        );
        this.spawnFx('heart', hPos, new THREE.Vector3(side * 0.10, 0.46, 0.02), 0.22, 1.35);
      }

      if (this.treatAmount <= 0.001) {
        this.treatAmount = 0;
        this.treatPhase = 'afterglow';
        this.treatAfterglowUntil = t + 2.55;
        this.treatFedCount += 1;
        catAudio.playTreatFinish();
        this.sSquash.kick(-0.36);
        for (const side of [-1, 0, 1] as const) {
          this.spawnFx(
            side === 0 ? 'sparkle' : 'heart',
            new THREE.Vector3(
              this.treatMouthWorld.x + side * 0.34,
              this.treatMouthWorld.y + 0.24 + (side === 0 ? 0.14 : 0),
              this.treatMouthWorld.z + 0.16,
            ),
            new THREE.Vector3(side * 0.24, 0.54, 0.05),
            side === 0 ? 0.26 : 0.24,
            1.45,
          );
        }
        this.emitTreatStatus(true);
      }
    } else if (nearMouth) {
      this.treatNearTime += dt;
      if (this.treatNearTime > 3.0 && t > this.treatSwatUntil + 1.4) {
        // Tease Easter Egg: hovering near mouth >3s without squeezing triggers a cute playful paw swat!
        this.treatSwatUntil = t + 0.95;
        this.treatSwatSide = this.treatGoalPos.x < this.treatMouthWorld.x ? -1 : 1;
        this.treatNearTime = 1.2;
        catAudio.playTreatSwat();
        this.sSquash.kick(0.28);
        this.spawnFx(
          'sparkle',
          new THREE.Vector3(this.treatPos.x, this.treatPos.y + 0.12, this.treatPos.z + 0.06),
          new THREE.Vector3(this.treatSwatSide * 0.2, 0.28, 0.04),
          0.19,
          0.55,
        );
      }
      this.treatPhase = t < this.treatSwatUntil ? 'impatient' : 'approach';
    } else {
      this.treatNearTime = Math.max(0, this.treatNearTime - dt * 1.4);
      this.treatPhase = t < this.treatSwatUntil ? 'impatient' : 'tracking';
    }

    // 3) Smooth phase-accumulated oscillators (AGENTS.md: strictly incremental phase accumulation!)
    if (this.treatPhase === 'afterglow') {
      this.treatLickPhase = (this.treatLickPhase + dt * 7.8) % (Math.PI * 200);
    } else if (this.treatPhase !== 'licking') {
      this.treatPawBouncePhase = (this.treatPawBouncePhase + dt * (this.treatPhase === 'approach' ? 9.5 : 6.4)) % (Math.PI * 2);
      this.treatSniffPhase = (this.treatSniffPhase + dt * 13.0) % (Math.PI * 2);
    }

    // 4) Smooth spring-like envelopes for visual continuity
    const isLicking = this.treatPhase === 'licking';
    const isAfterglow = this.treatPhase === 'afterglow';
    const isImpatient = this.treatPhase === 'impatient';
    this.treatLickAmt += ((isLicking ? 1 : 0) - this.treatLickAmt) * approach(isLicking ? 18 : 12, dt);
    this.treatHugAmt += ((isLicking ? 1 : 0) - this.treatHugAmt) * approach(isLicking ? 14 : 10, dt);
    this.treatBlissAmt += ((isLicking || isAfterglow ? 1 : 0) - this.treatBlissAmt) * approach(12, dt);
    this.treatImpatientAmt += ((isImpatient ? 1 : 0) - this.treatImpatientAmt) * approach(16, dt);
    const wantPop = isAfterglow ? 0 : 1;
    this.treatPopScale += (wantPop - this.treatPopScale) * approach(wantPop ? 18 : 14, dt);

    // Move live 3D treat tip smoothly toward goal (with a gentle nudge back during swat!)
    this.treatPos.lerp(this.treatGoalPos, approach(isLicking ? 24 : 20, dt));
    if (isImpatient) {
      const swatWave = Math.sin(clamp((this.treatSwatUntil - t) / 0.95, 0, 1) * Math.PI);
      this.treatPos.x += this.treatSwatSide * swatWave * 0.04;
    }

    // Update live 3D orientation & tube roll-up geometry
    const sideSign = this.treatPos.x < this.treatMouthWorld.x - 0.14 ? -1 : 1;
    this.treatDirVec.set(sideSign * 0.80, -0.50, 0.32).normalize();
    // Compute clean left/right plush paw hug anchors flanking opposite sides of the Churu tube (zero clipping!)
    const perpX = -this.treatDirVec.y * sideSign;
    const perpY = this.treatDirVec.x * sideSign;
    const lickPulse = Math.sin(this.treatLickPhase) * 0.014;
    const nearAlong = 0.24;
    const farAlong = 0.36;
    if (sideSign > 0) {
      // Tube angles down-right: left paw clasps snugly onto underside/left of upper shaft, right paw hugs upper-right flank!
      this.treatGripL.set(
        this.treatPos.x + this.treatDirVec.x * nearAlong - perpX * 0.105 - 0.015,
        this.treatPos.y + this.treatDirVec.y * nearAlong - perpY * 0.105 + 0.02 + lickPulse,
        this.treatPos.z + this.treatDirVec.z * nearAlong + 0.075,
      );
      this.treatGripR.set(
        this.treatPos.x + this.treatDirVec.x * farAlong + perpX * 0.135 + 0.02,
        this.treatPos.y + this.treatDirVec.y * farAlong + perpY * 0.135 - lickPulse,
        this.treatPos.z + this.treatDirVec.z * farAlong + 0.075,
      );
    } else {
      // Tube angles down-left: mirrored symmetry
      this.treatGripL.set(
        this.treatPos.x + this.treatDirVec.x * farAlong - perpX * 0.135 - 0.02,
        this.treatPos.y + this.treatDirVec.y * farAlong - perpY * 0.135 + lickPulse,
        this.treatPos.z + this.treatDirVec.z * farAlong + 0.075,
      );
      this.treatGripR.set(
        this.treatPos.x + this.treatDirVec.x * nearAlong + perpX * 0.105 + 0.015,
        this.treatPos.y + this.treatDirVec.y * nearAlong + perpY * 0.105 + 0.02 - lickPulse,
        this.treatPos.z + this.treatDirVec.z * nearAlong + 0.075,
      );
    }

    if (prevPhase !== this.treatPhase || isLicking) {
      this.emitTreatStatus(prevPhase !== this.treatPhase);
    }
  }

  private syncTreatPropTransform(): void {
    if (this.treatPopScale <= 0.008) {
      this.treatGroup.visible = false;
      return;
    }
    this.treatGroup.visible = true;
    this.treatGroup.position.copy(this.treatPos);
    this.treatQuat.setFromUnitVectors(this.treatXAxis, this.treatDirVec);
    this.treatGroup.quaternion.copy(this.treatQuat);
    this.treatGroup.scale.setScalar(this.treatPopScale);

    // Visually squeeze/roll the Churu packet shorter from the back as treatAmount goes 1 -> 0!
    const rem = clamp(this.treatAmount, 0.12, 1.0);
    const bodyLen = 0.24 + rem * 0.52;
    this.treatBodyMesh.scale.set(bodyLen, 1.0, 1.0);
    this.treatRolledMesh.position.x = 0.076 + bodyLen + 0.014;
    const rollThick = 1.0 + (1 - rem) * 0.62;
    this.treatRolledMesh.scale.set(rollThick, 1.0, rollThick);

    // Plump creamy puree blob swells while squeezing & compresses subtly with each tongue lick!
    const isLicking = this.treatPhase === 'licking';
    const lickBite = isLicking ? 0.5 + 0.5 * Math.sin(this.treatLickPhase) : 0;
    const pureeS = this.treatAmount > 0.01
      ? (isLicking ? 1.08 + 0.24 * (1 - lickBite) : this.treatSqueezing ? 1.18 : 0.82)
      : 0.01;
    this.treatPureeMesh.scale.setScalar(pureeS);
    this.treatPureeMesh.visible = this.treatAmount > 0.01;
  }

  // ---- Internal helpers ----

  private wakeRendering(): void {
    // Only interrupt idle/sleep timers so active 60 FPS / 30 FPS pacing is never defeated by high-Hz mouse storms!
    if (this.idleTimer === null || !this.isIdlePacing) return;
    // While handover assets/stage are still preparing, ignore unrelated mouse wake storms so
    // CPU/GPU stay focused on preparation; `onReady` wakes immediately once `player.isReady` is true.
    if (this.film !== null && !this.film.visible && !this.film.player.isReady) return;
    window.clearTimeout(this.idleTimer);
    this.idleTimer = null;
    this.isIdlePacing = false;
    this.rafId = requestAnimationFrame(this.renderFrame);
  }

  private wake(mode: 'gentle' | 'abrupt' = 'gentle'): void {
    if (this.moyuForcedIdle) return;
    const t = this.elapsed;
    const wasAsleep = this.asleep;
    const wasKnitting = this.knittingActive;
    const recentlyWoken = wasAsleep || this.sleepAmt >= 0.45 || t - this.wakeAt < 1.2;
    this.lastInput = t;
    this.scruffDemoUntil = -100;
    this.yawnDoneThisIdle = false;
    this.dozeDoneThisIdle = false;
    this.knittingFinishedThisIdle = false;
    this.wakeRendering();
    if (wasKnitting) {
      this.stopKnittingInternal(mode === 'abrupt');
    }
    if (wasAsleep) {
      this.asleep = false;
      this.wakeAt = t;
      this.sSquash.kick(-1.1);
      this.sEars.kick(1.9);
      this.director.kickPawImpact(-1, 0.45);
      this.director.kickPawImpact(1, 0.45);
    }
    if (mode === 'abrupt' && recentlyWoken && !this.privacyMode && !this.petting && !this.isCross) {
      // Grumpy wake-up ("起床气"): ~3.2s airplane ears + 3-beat tail desk-thump when rudely jolted from sleep!
      this.isCross = true;
      this.crossSince = t;
      this.crossHuffDir = this.cursorNdc.x >= 0 ? -1 : 1;
      this.thumpPhase = 0;
      this.curiousUntil = -100;
      this.idleAct = null;
      this.annoy = Math.max(this.annoy, 0.44);
      this.lastPoke = t - 1.2;
      this.wakeAt = -100;
      this.triggerPetMonologue('boop');
    }
  }

  private releaseDeskInputActivity(): void {
    this.desk.releaseAllKeys();
    this.desk.setContacts([]);
    this.paws.L.down = false;
    this.paws.R.down = false;
    this.paws.L.keyId = null;
    this.paws.R.keyId = null;
    this.tailTap.down = false;
    this.tailTap.keyId = null;
    this.leftMouseDown = false;
    this.rightMouseDown = false;
    this.lastKey = -100;
    this.lastMouse = -100;
    this.pointerSamples = [];
    for (const popup of this.popups) {
      if (popup.upAt === null) popup.upAt = this.elapsed;
    }
  }

  private ignoreDeskInputWhileSleeping(mode: 'gentle' | 'abrupt'): boolean {
    if (!this.asleep && !this.moyuForcedIdle) return false;
    // The first real input may wake an ordinary nap, but must not also strike a key or move the mouse.
    this.wake(mode);
    return true;
  }

  private isMousing(): boolean {
    return (
      !this.privacyMode &&
      !this.asleep &&
      (this.leftMouseDown ||
        this.rightMouseDown ||
        (this.desk.pad.enabled && this.desk.pad.points.length > 0) ||
        this.elapsed - this.lastMouse < 1.35)
    );
  }

  private pokeAnnoy(amount: number): void {
    this.annoy = Math.min(1, this.annoy + amount);
    this.lastPoke = this.elapsed;
  }

  private triggerTailKey(keyId: string, bubbleLabel: string): void {
    this.tailTap.keyId = keyId;
    this.tailTap.from = this.tailTap.reach;
    this.tailTap.t0 = this.elapsed;
    this.tailTap.dur = 0.135;
    this.tailTap.down = true;
    this.tailTap.landAt = this.elapsed;
    this.desk.setKeyDown(keyId, true);
    this.sSquash.kick(0.24);
    if (this.showKeyBubbles) {
      this.spawnKeyPopup(keyId, bubbleLabel, 1);
    }
    window.setTimeout(() => {
      if (!this.tailTap.down) this.desk.setKeyDown(keyId, false);
    }, 170);
  }

  private spawnKeyPopup(keyId: string, label: string, side: -1 | 1): void {
    if (this.peekAmt > 0.35 || this.desk.isGamepadActive()) return;
    const clean = label.length > 6 ? label.slice(0, 6) : label;
    const { tex, aspect } = getPopupTexture(clean);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(mat);
    const baseH = 0.25;
    const baseW = baseH * aspect;
    sprite.scale.set(baseW, baseH, 1);
    sprite.renderOrder = 40;
    const kp = this.desk.keyTopWorld(keyId, this.tmpV2);
    sprite.position.set(kp.x, kp.y + 0.14, kp.z);
    this.scene.add(sprite);
    this.popups.push({
      keyId,
      sprite,
      baseW,
      baseH,
      t0: this.elapsed,
      upAt: null,
      side,
    });
    if (this.popups.length > 5) {
      const old = this.popups.shift()!;
      this.scene.remove(old.sprite);
      old.sprite.material.dispose();
    }
  }

  private spawnFx(
    kind: 'bang' | 'dust' | 'z' | 'heart' | 'sparkle' | 'sneeze' | 'clash' | 'sweat',
    pos: THREE.Vector3,
    vel: THREE.Vector3,
    size: number,
    dur: number,
  ): void {
    const mat = new THREE.SpriteMaterial({
      map: getFxTexture(kind),
      transparent: true,
      depthTest: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.copy(pos);
    sprite.scale.set(size, size, 1);
    sprite.renderOrder = 44;
    this.scene.add(sprite);
    this.fxList.push({ sprite, kind, vel, t0: this.elapsed, dur, size, baseX: pos.x });
  }

  private spawnSlamFx(): void {
    this.lastSlam = this.elapsed;
    this.sDeskHop.kick(0.70);
    this.sSquash.kick(0.32);
    const impact = this.tailCurve.points[this.tailCurve.points.length - 1];
    this.spawnFx('bang', new THREE.Vector3(impact.x, impact.y + 0.08, impact.z + 0.04), new THREE.Vector3(0, 0.08, 0), 0.34, 0.22);
    for (const side of [-1, 1] as const) {
      this.spawnFx(
        'dust',
        new THREE.Vector3(impact.x + side * 0.07, impact.y + 0.05, impact.z + 0.06),
        new THREE.Vector3(side * 0.45, 0.36, 0.16),
        0.13,
        0.38,
      );
    }
  }

  /**
   * Solves the exact world-space X coordinate that projects to `targetNdcX` (-1 = left canvas
   * border, +1 = right canvas border) at any given `(worldY, worldZ)` under the live perspective
   * camera (accounts automatically for FOV, aspect, 24.5° elevation, renderScale, 65%/108% & orbit).
   */
  private frustumEdgeX(targetNdcX: number, worldY: number, worldZ: number): number {
    this.tmpMat4.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    const e = this.tmpMat4.elements;
    const denom = e[0] - targetNdcX * e[3];
    if (Math.abs(denom) < 1e-6) return this.camAnchor.x;
    const num =
      (targetNdcX * e[7] - e[4]) * worldY +
      (targetNdcX * e[11] - e[8]) * worldZ +
      (targetNdcX * e[15] - e[12]);
    return num / denom;
  }

  private update(dt: number): void {
    this.elapsed += dt;
    const t = this.elapsed;

    // 1) Camera smooth 360° turntable framing (gently faces straight front during Edge-Peek so paws stay flush!)
    const az = (this.sOrbitAz.step(this.orbitAzimuthTarget, dt) * Math.PI) / 180;
    const el = (this.sOrbitEl.step(this.orbitElevTarget, dt) * Math.PI) / 180;
    const effAz = az * (1 - clamp(this.peekAmt, 0, 1));
    const layoutId = this.desk.getLayoutId();
    const tabletPad = this.desk.isTabletActive() ? 1 : 0;
    const padVisible = this.desk.pad.enabled && !this.desk.isTabletActive() && !this.desk.isGamepadActive();
    const stageGeom = this.desktopStage?.geometry;
    const wantBothRight =
      this.moyuPiggyState?.visible &&
      this.moyuTodoState?.visible &&
      !this.privacyMode &&
      !this.externalRenderHook
        ? 1
        : 0;
    this.bothRightCamAmt += (wantBothRight - this.bothRightCamAmt) * approach(8.5, dt);
    if (this.bothRightCamAmt < 0.003 && !wantBothRight) this.bothRightCamAmt = 0;
    if (this.bothRightCamAmt > 0.997 && wantBothRight) this.bothRightCamAmt = 1;
    this.camAnchor.x = 0.06 + this.bothRightCamAmt * 0.13;

    const nativeWindowScale = computeNativeWindowScale(
      layoutId,
      stageGeom ? stageGeom.baseWidth : (this.canvas.parentElement?.clientWidth ?? 420),
      stageGeom ? stageGeom.baseHeight : (this.canvas.parentElement?.clientHeight ?? 440),
    );
    const camKey = `${padVisible ? 1 : 0}|${effAz.toFixed(4)}|${el.toFixed(4)}|${layoutId}|${tabletPad}|${this.camera.aspect.toFixed(4)}|${this.renderScale.toFixed(3)}|${nativeWindowScale.toFixed(4)}|${this.bothRightCamAmt.toFixed(3)}`;
    if (camKey !== this.lastCamKey) {
      this.lastCamKey = camKey;
      const baseDist = layoutId === '108' ? 9.7 : layoutId === '98' ? 8.95 : 8.1;
      const reqHalfW =
        (layoutId === '108' ? 1.98 : layoutId === '98' ? 1.79 : 1.56) +
        tabletPad * 0.12 +
        this.bothRightCamAmt * 0.14;
      const tanHalfFov = Math.tan((this.camera.fov * Math.PI) / 360);
      const aspectFitDist = reqHalfW / (tanHalfFov * Math.max(0.55, this.camera.aspect));
      const dist = compute3DCameraDistance({
        baseDistance: baseDist,
        aspectFitDistance: aspectFitDist,
        renderScale: this.renderScale,
        nativeWindowScaleHandled: this.nativeWindowScaleHandled,
        nativeWindowScale,
      });
      this.camera.position.set(
        this.camAnchor.x + Math.sin(effAz) * Math.cos(el) * dist,
        this.camAnchor.y + Math.sin(el) * dist,
        this.camAnchor.z + Math.cos(effAz) * Math.cos(el) * dist,
      );
      this.camera.lookAt(this.camAnchor);
      // Extend the image on the left for the Magic Trackpad without moving the viewpoint.
      // Preserve desktopStage's extended right-hand frustum whenever a handover stage is open.
      if (!this.desktopStage?.geometry) {
        if (padVisible) {
          const aspect = this.camera.aspect;
          const margin = 0.20 / reqHalfW;
          this.camera.setViewOffset(
            aspect,
            1,
            -aspect * margin,
            -margin / 2,
            aspect * (1 + margin),
            1 + margin,
          );
        } else if (this.camera.view?.enabled) {
          this.camera.clearViewOffset();
        }
      }
      this.onCameraBoundsChanged?.();
    }

    // 1.5) "老吴换班" right-to-left 3D cast handover film playback
    if (this.film) {
      const film = this.film;
      const previousFilmTime = film.player.currentTime;
      const state = film.player.poll(this.gameActive || this.fpsCap === 30 ? 30 : 50);
      const filmTime = film.player.currentTime;
      if (this.handoverInterrupted()) {
        this.cancelHandover();
      } else if (state === 'failed' || !this.matchesCastView()) {
        this.finishCastHandover(false);
      } else if (state === 'ended') {
        // The recorded call has its own release envelope, which continues
        // briefly as the live cat resumes responding to the keyboard.
        this.finishCastHandover(true);
      } else if (state === 'playing') {
        if (!film.visible) {
          this.resetSeatedRestPose();
          film.visible = true;
          this.setSeatedCatVisible(false);
          film.player.mesh.visible = true;
        }
        this.desk.update(dt, this.leftMouseDown, this.rightMouseDown, this.sDeskHop.step(0, dt), 0, false);
        this.catShadow.visible = false;
        this.updateTransientFx(dt, t);
        this.updateMoyuFrame(dt, t);
        catAudio.setPurrIntensity(0);
        // A contact frame must already have reached the renderer before the call starts.
        if (!film.yowled && previousFilmTime >= castContact && filmTime >= siameseYowl.cueSeconds) {
          film.yowled = true;
          catAudio.playHandoverSquabble('cat', 'cat', 'short');
        }
        return;
      }
    }

    // 2) Emotional state machine (including doze, yawn, stretch, groom, knead + scruff, boop, chin scratch, tail poke!)
    this.strokes = this.strokes.filter((s) => t - s < 1.0);
    const cps = this.strokes.length;
    this.excite += (Math.min(1, cps / 7.5) - this.excite) * approach(7.5, dt);

    // Keep Edge-Peek docked during password privacy mode so the cat simply closes its eyes in place instead of jumping out to cover them.
    const previewWanted = this.peekPreviewEdge !== 'none';
    const scruffWanted = !this.privacyMode && !previewWanted && (this.isDragging || t < this.scruffDemoUntil);
    const peekWanted = previewWanted || (this.peekEdge !== 'none' && !scruffWanted);
    const peekGoal = previewWanted ? 0.90 : peekWanted ? 1.0 : 0.0;
    this.peekAmt = clamp(this.sPeek.step(peekGoal, dt), 0, 1.06);
    const peek = clamp(this.peekAmt, 0, 1);
    const peekHoverWanted =
      (peekWanted && !this.privacyMode && (this.peekHoveredNow || this.petting || t < this.chinUntil)) || previewWanted
        ? 1
        : 0;
    this.peekHover = clamp(this.sPeekHover.step(peekHoverWanted, dt), 0, 1);
    if (!this.isDragging && this.scruffDemoUntil > 0 && t >= this.scruffDemoUntil) {
      this.scruffDemoUntil = -100;
      if (this.scruffAmt > 0.25) {
        this.onScruffLand();
      }
    }
    this.scruffAmt = clamp(this.sScruff.step(scruffWanted ? 1 : 0, dt), 0, 1.12);
    const scruff = clamp(this.scruffAmt, 0, 1);
    const targetScruffSwing = scruffWanted
      ? clamp(-this.scruffDragVelX * 1.05 + Math.sin(t * 3.9) * (t < this.scruffDemoUntil ? 1.05 : 0.44), -2.0, 2.0)
      : 0;
    this.scruffSwing = clamp(this.sScruffSwing.step(targetScruffSwing, dt), -2.2, 2.2);
    this.scruffDragVelX *= Math.exp(-5.5 * dt);

    // Scruff-shake dizzy state (spinning spiral eyes + drunken sway + orbiting golden stars + recovery head-shake!)
    const dizzyActive = !this.privacyMode && t < this.dizzyUntil;
    this.dizzyAmt += ((dizzyActive ? 1 : 0) - this.dizzyAmt) * approach(dizzyActive ? 14 : 5.5, dt);
    if (this.dizzyAmt < 0.004 && !dizzyActive) this.dizzyAmt = 0;
    const dizzy = clamp(this.dizzyAmt, 0, 1);
    if (dizzy > 0.004) {
      this.dizzyPhase = (this.dizzyPhase + dt * (7.2 + dizzy * 3.6 + Math.abs(this.scruffSwing) * 2.1)) % (Math.PI * 2);
      this.dizzyWobblePhase = (this.dizzyWobblePhase + dt * 4.4) % (Math.PI * 2);
      this.dizzyStarPhase = (this.dizzyStarPhase + dt * 3.4) % (Math.PI * 2);
    }

    // Nose Boop cross-eyed recoil + tiny sneeze burst
    const boopActive = !this.privacyMode && !scruffWanted && t < this.boopUntil;
    const boopElapsed = boopActive ? t - this.boopStartAt : -1;
    this.boopAmt += ((boopActive ? 1 : 0) - this.boopAmt) * approach(boopActive ? 18 : 8, dt);
    if (this.boopAmt < 0.004 && !boopActive) this.boopAmt = 0;
    this.boopCrossEye =
      boopActive && boopElapsed >= 0 && boopElapsed < 1.62
        ? Math.sin(Math.min(1, boopElapsed / 0.08) * (Math.PI * 0.5)) * (1 - Math.max(0, (boopElapsed - 1.18) / 0.44))
        : 0;
    if (boopActive && boopElapsed >= 0.42 && !this.boopSneezeFired) {
      this.boopSneezeFired = true;
      this.sSquash.kick(0.85);
      this.sPitch.kick(1.2);
      this.headMount.updateMatrixWorld(false);
      for (const s of [-1, 0, 1] as const) {
        const spPos = this.tmpFxPos.set(s * 0.08, -0.05, 0.56).applyMatrix4(this.headMount.matrixWorld).clone();
        this.spawnFx(
          'sneeze',
          spPos,
          new THREE.Vector3(s * 0.45, -0.10 + Math.random() * 0.12, 0.42),
          0.16 - Math.abs(s) * 0.03,
          0.38,
        );
      }
    }
    this.boopShake =
      boopActive && boopElapsed >= 0.42 && boopElapsed < 0.84
        ? Math.sin((boopElapsed - 0.42) * 44) * 0.20 * (1 - (boopElapsed - 0.42) / 0.42)
        : 0;

    // Chin scratch bliss + rising warm hearts
    const chinActive = !this.privacyMode && !this.isCross && !scruffWanted && !boopActive && t < this.chinUntil;
    this.chinAmt += ((chinActive ? 1 : 0) - this.chinAmt) * approach(10, dt);
    if (this.chinAmt < 0.004 && !chinActive) this.chinAmt = 0;
    if (chinActive && this.chinAmt > 0.42 && t >= this.nextHeartAt) {
      this.nextHeartAt = t + 0.44 + Math.random() * 0.24;
      this.headMount.updateMatrixWorld(false);
      const side = Math.random() < 0.5 ? -1 : 1;
      const hPos = this.tmpFxPos
        .set(side * (0.42 + Math.random() * 0.14), 0.06 + Math.random() * 0.12, 0.26)
        .applyMatrix4(this.headMount.matrixWorld)
        .clone();
      this.spawnFx('heart', hPos, new THREE.Vector3(side * 0.08, 0.44, 0.02), 0.22, 1.45);
    }

    // Tail poke recoil + suspicious side glance + synced "老吴~" angry yowl mouth envelope
    this.tailRecoil = clamp(this.sTailRecoil.step(0, dt), 0, 1.2);
    const tailGlanceNow = !this.privacyMode && !this.isCross && !scruffWanted && t < this.tailGlanceUntil;
    this.tailGlanceAmt += ((tailGlanceNow ? 1 : 0) - this.tailGlanceAmt) * approach(12, dt);
    if (this.tailGlanceAmt < 0.004 && !tailGlanceNow) this.tailGlanceAmt = 0;
    const tailYowlSample =
      !this.privacyMode && !scruffWanted && !boopActive && !dizzyActive
        ? sampleTailYowlMouth(t - this.tailYowlStartAt)
        : { open: 0, width: 1 };
    this.tailYowlAmt += (tailYowlSample.open - this.tailYowlAmt) * approach(38, dt);
    if (this.tailYowlAmt < 0.004 && tailYowlSample.open <= 0) this.tailYowlAmt = 0;
    this.tailYowlWidth += (tailYowlSample.width - this.tailYowlWidth) * approach(28, dt);

    // Interactive "喂猫条" (Churu squeeze-tube treat) state machine
    this.updateTreatState3D(dt, t);

    const sleepAfterSec = this.embedded ? 20 : 28;
    const knitAfterSec = 10;
    const idleSec = t - this.lastInput;
    const blockingSleep =
      scruffWanted ||
      dizzyActive ||
      peekWanted ||
      boopActive ||
      chinActive ||
      this.treatActive ||
      this.petting ||
      (this.desk.pad.enabled && this.desk.pad.points.length > 0) ||
      (this.idleAct !== null && ['doze', 'yawn', 'stretch', 'groom', 'knead'].includes(this.idleAct.kind));
    const blockingKnit =
      blockingSleep ||
      this.privacyMode ||
      this.moyuForcedIdle ||
      !this.canActiveBreedKnit() ||
      Boolean(this.externalRenderHook);

    if (this.knittingActive && blockingKnit) {
      this.stopKnittingInternal(false);
    }

    if (!this.asleep && !this.moyuForcedIdle && !this.knittingActive && !this.privacyMode && !blockingSleep) {
      const unfinished = !this.knittingPersisted.santaHatUnlocked;
      const canKnit =
        this.knittingPersisted.enabled &&
        (unfinished || !this.knittingFinishedThisIdle) &&
        !blockingKnit;
      // Unfinished Santa Hat: start knitting after 10s of idle and NEVER fall asleep until done!
      if (unfinished && canKnit && idleSec > knitAfterSec) {
        this.beginKnittingSession();
      } else if (idleSec > sleepAfterSec) {
        // Post-unlock (or disabled): occasionally knit for fun (35%), otherwise fall asleep
        if (canKnit && Math.random() < 0.35) {
          this.beginKnittingSession();
        } else {
          this.asleep = true;
          this.releaseDeskInputActivity();
          this.isCross = false;
          this.idleAct = null;
          this.nextZ = t + 0.9;
        }
      }
    }

    if (this.knittingActive) {
      // Strictly incremental phase accumulation (never `Math.sin(elapsed * dynamicFreq)`)
      this.knitPhase = (this.knitPhase + dt * 3.15) % (Math.PI * 2);
      if (t >= this.knitNextGlanceAt) {
        this.knitGlanceUntil = t + 1.65;
        this.knitNextGlanceAt = t + 11.5 + Math.random() * 6.0;
      }
      if (this.knitAmt > 0.45) {
        this.knittingSessionSec += dt;
        const wasUnlocked = this.knittingPersisted.santaHatUnlocked;
        this.knittingPersisted.totalSeconds = Math.min(
          KNITTING_TARGET_SECONDS * 99,
          this.knittingPersisted.totalSeconds + dt * this.knittingTimeScale,
        );
        if (!wasUnlocked && this.knittingPersisted.totalSeconds >= KNITTING_TARGET_SECONDS) {
          this.triggerSantaHatUnlockCelebration();
        } else if (
          this.knittingPersisted.santaHatUnlocked &&
          this.knittingTimeScale === 1 &&
          this.knittingSessionSec >= this.knittingMaxSessionSec
        ) {
          // Post-unlock fun knitting caps at 18 min, then hands off to sleep.
          this.knittingFinishedThisIdle = true;
          this.stopKnittingInternal(false);
          this.asleep = true;
          this.releaseDeskInputActivity();
          this.nextZ = t + 0.9;
        } else {
          this.emitKnittingSnapshot('progress', false);
        }
      }
    }

    const wantKnit = this.knittingActive && !blockingKnit ? 1 : 0;
    this.knitAmt += (wantKnit - this.knitAmt) * approach(wantKnit ? 5.2 : 14.0, dt);
    if (this.knitAmt < 0.002 && !wantKnit) this.knitAmt = 0;

    const wantKnitGlance = this.knittingActive && t < this.knitGlanceUntil ? 1 : 0;
    this.knitGlanceAmt += ((wantKnitGlance ? 1 : 0) - this.knitGlanceAmt) * approach(wantKnitGlance ? 6.5 : 4.5, dt);
    if (this.knitGlanceAmt < 0.002 && !wantKnitGlance) this.knitGlanceAmt = 0;

    const wantSleep =
      (this.moyuForcedIdle || (this.asleep && !this.knittingActive)) &&
      !this.privacyMode &&
      !scruffWanted &&
      !dizzyActive &&
      !this.externalRenderHook
        ? 1
        : 0;
    this.sleepAmt += (wantSleep - this.sleepAmt) * approach(wantSleep ? 1.5 : 6.5, dt);
    if (this.sleepAmt < 0.002 && !wantSleep) this.sleepAmt = 0;

    // Moyu skits: doze / mask-lift boss peek / coffee sip / dream mumbling
    const skitActive =
      this.moyuActive &&
      !this.privacyMode &&
      !this.isDragging &&
      !this.externalRenderHook &&
      this.currentSkin?.id !== 'dafeiyu';
    const canSipCoffee =
      this.moyuWantCoffeeCup && this.coffeeCupAmt > 0.75 && this.desk.isCoffeeCupVisible();
    const skit = this.skitDirector.update(dt, skitActive, { allowSip: canSipCoffee });
    this.skitPeek = skit.peek;
    this.skitLook = skit.look;
    this.skitSip = skit.sip;
    this.skitSipGrip = skit.sipGrip;
    this.skitSipActive = skit.id === 'sip';
    this.skitSipTilt = skit.sipTilt;
    this.skitSatisfy = skit.satisfy;
    this.skitSuppressZzz = skit.suppressZzz;
    const skitDsKey = `${skit.id}|${this.skitSip >= 0.92 ? 1 : 0}|${this.skitSipTilt >= 0.85 ? 1 : 0}|${this.skitPeek >= 0.85 ? 1 : 0}`;
    if (skitDsKey !== this.lastMoyuSkitDatasetKey) {
      this.lastMoyuSkitDatasetKey = skitDsKey;
      this.canvas.dataset.moyuSkit = skit.id;
      this.canvas.dataset.moyuSipPeak = this.skitSip >= 0.92 && this.skitSipTilt >= 0.85 ? '1' : '0';
      this.canvas.dataset.moyuPeekPeak = this.skitPeek >= 0.85 ? '1' : '0';
    }
    if (skit.dream !== this.skitDream) {
      this.skitDream = skit.dream;
      this.syncMonologueOutput();
    }
    if (skit.id === 'peek') {
      if (!this.skitPeekMonologueFired && skit.peek >= 0.72) {
        this.skitPeekMonologueFired = true;
        this.triggerPetMonologue('peek');
      }
    } else {
      this.skitPeekMonologueFired = false;
    }
    if (skit.id === 'sip') {
      if (!this.skitSipMonologueFired && skit.satisfy >= 0.72) {
        this.skitSipMonologueFired = true;
        this.triggerPetMonologue('sip');
      }
    } else {
      this.skitSipMonologueFired = false;
    }

    const monologueSuppressed =
      this.monologueSuppressed ||
      this.privacyMode ||
      Boolean(this.externalRenderHook) ||
      this.treatActive ||
      this.currentSkin?.id === 'dafeiyu';
    const monologueRes = this.monologueDirector.update(dt, {
      suppressed: monologueSuppressed,
      sleeping: this.asleep || this.moyuActive || this.moyuForcedIdle || this.knittingActive,
      typingActive: t - this.lastKey < 3.5 && cps >= 1.5,
      idleSec,
    });
    if (monologueRes.changed) {
      this.syncMonologueOutput();
    }

    this.privacyClose += ((this.privacyMode ? 1 : 0) - this.privacyClose) * approach(14, dt);

    if (this.petting && t > this.petUntil) {
      this.petting = false;
      if (this.hadHeartyPet) {
        this.petEndedAt = t;
        this.triggerPetMonologue('pet');
      }
    }
    const petActive = this.petting && !this.privacyMode && !this.isCross && !scruffWanted && !boopActive && !dizzyActive;

    // Curious trigger from swift cursor sweep
    this.pointerSamples = this.pointerSamples.filter((s) => t - s.t <= 0.22);
    const pointerSpeed = this.pointerSamples.reduce((a, s) => a + s.dist, 0) / 0.22;
    const canCurious =
      !this.asleep && !this.privacyMode && !this.isCross && !scruffWanted && !boopActive && !dizzyActive && !chinActive && t - this.lastKey > 0.9;
    if (canCurious && this.pointerSamples.length >= 4 && pointerSpeed > 0.92) {
      this.curiousUntil = Math.max(this.curiousUntil, t + 2.2);
    }
    const curiousNow =
      !this.asleep &&
      !this.privacyMode &&
      !this.isCross &&
      !scruffWanted &&
      !boopActive &&
      !dizzyActive &&
      (t < this.curiousUntil || (this.treatActive && (this.treatPhase === 'tracking' || this.treatPhase === 'approach')));
    const curious = clamp(this.sCurious.step(curiousNow ? 1 : 0, dt), 0, 1);

    // Grumpy annoyance state
    if (!this.privacyMode && !this.asleep && !scruffWanted) {
      if (cps > 8.5) {
        this.pokeAnnoy((cps - 8.5) * 0.055 * dt);
      } else if (this.isCross && t - this.lastKey < 0.9 && cps >= 4) {
        this.lastPoke = t;
      }
      if (t - this.lastPoke > 2.2) {
        this.annoy = Math.max(0, this.annoy - 0.15 * dt);
      }
      if (!this.isCross && this.annoy >= 0.62) {
        this.isCross = true;
        this.crossSince = t;
        this.crossHuffDir = this.cursorNdc.x >= 0 ? -1 : 1;
        this.thumpPhase = 0;
        this.curiousUntil = -100;
        this.idleAct = null;
        this.triggerPetMonologue('boop');
      } else if (this.isCross && this.annoy < 0.26 && t - this.crossSince > 3.2) {
        this.isCross = false;
      }
    } else {
      this.isCross = false;
      this.annoy = Math.max(0, this.annoy - 0.35 * dt);
    }
    const cross = clamp(this.sCross.step(this.isCross ? 1 : 0, dt), 0, 1);

    // Calm idle fidgets & feline life vignettes (doze, yawn, stretch, groom, knead!)
    if (this.idleAct && t > this.idleAct.t0 + this.idleAct.dur) this.idleAct = null;
    if (
      !this.idleAct &&
      !this.asleep &&
      !this.knittingActive &&
      !this.privacyMode &&
      !scruffWanted &&
      !peekWanted &&
      !boopActive &&
      !dizzyActive &&
      !chinActive &&
      !petActive &&
      !this.treatActive &&
      !this.isCross &&
      !curiousNow
    ) {
      const hour = new Date().getHours();
      const isLateNight = hour >= 23 || hour < 5;
      const dozeStartSec = this.embedded ? 13.5 : isLateNight ? 16.0 : 20.5;
      const yawnStartSec = this.embedded ? 10.0 : isLateNight ? 11.5 : 14.5;

      if (this.hadHeartyPet && t - this.petEndedAt > 1.2 && t - this.petEndedAt < 6.0) {
        this.hadHeartyPet = false;
        this.kneadPhase = 0;
        if (this.isCapybara) {
          this.idleAct = { kind: 'zenChew', t0: t, dur: 3.4, side: 1 };
        } else if (this.isCaodiniu) {
          this.idleAct = { kind: 'ruminate', t0: t, dur: 3.2, side: 1 };
        } else {
          this.idleAct = { kind: 'knead', t0: t, dur: 3.8, side: 1 };
        }
        this.nextIdleAct = t + 5.6;
      } else if (!this.dozeDoneThisIdle && idleSec > dozeStartSec && idleSec < sleepAfterSec - 1.5) {
        this.dozeDoneThisIdle = true;
        this.dozeJoltFired = false;
        this.idleAct = { kind: 'doze', t0: t, dur: 3.5, side: Math.random() < 0.5 ? -1 : 1 };
        this.nextIdleAct = t + 4.8;
      } else if (!this.yawnDoneThisIdle && idleSec > yawnStartSec && idleSec < dozeStartSec) {
        this.yawnDoneThisIdle = true;
        this.idleAct = { kind: 'yawn', t0: t, dur: 2.5, side: Math.random() < 0.5 ? -1 : 1 };
        this.nextIdleAct = t + 4.2;
      } else if (t >= this.nextIdleAct && idleSec > 2.6) {
        const pool: readonly IdleAct3D['kind'][] = this.isCapybara
          ? getCapybaraIdlePool(idleSec)
          : this.isCaodiniu
            ? getCaodiniuIdlePool(idleSec)
            : idleSec > 7.5
              ? ['tilt', 'ear', 'slowBlink', 'look', 'tail', 'groom', 'groom', 'stretch', 'knead', 'yawn']
              : ['tilt', 'tilt', 'ear', 'slowBlink', 'look', 'tail'];
        const kind = pool[Math.floor(Math.random() * pool.length)];
        const durMap: Record<IdleAct3D['kind'], number> = {
          tilt: 1.9,
          ear: 0.46,
          slowBlink: 1.45,
          look: 2.1,
          tail: 1.1,
          doze: 3.5,
          yawn: 2.5,
          stretch: 2.7,
          groom: 3.4,
          knead: 3.8,
          zenChew: 3.4,
          earWiggle: 0.62,
          emoSigh: 3.0,
          sideGlare: 2.6,
          ruminate: 3.2,
        };
        this.dozeJoltFired = false;
        this.groomSparkleFired = false;
        this.kneadPhase = 0;
        this.idleAct = { kind, t0: t, dur: durMap[kind], side: Math.random() < 0.5 ? -1 : 1 };
        this.nextIdleAct = t + durMap[kind] + 3.2 + Math.random() * 4.2;
      }
    }
    const act = this.idleAct;
    const actU = act ? clamp((t - act.t0) / act.dur, 0, 1) : 0;
    const actEnv = act ? smoothstep(0, 0.25, actU) * (1 - smoothstep(0.7, 1, actU)) : 0;

    // Vignette continuous envelopes
    let targetDozeLid = 0;
    let targetDozeNod = 0;
    let targetYawn = 0;
    let targetStretch = 0;
    let targetGroom = 0;
    let targetGroomLick = 0;
    let targetEarPressL = 0;
    let targetEarPressR = 0;
    let targetKnead = 0;
    let groomPitch = 0;
    let groomRoll = 0;
    let dozeRoll = 0;

    if (act && act.kind === 'doze') {
      if (actU < 0.58) {
        const p = actU / 0.58;
        const nod3 = Math.max(0, Math.sin(p * Math.PI * 2.5));
        const deepSink = p < 0.52 ? nod3 * 0.42 : 0.42 + easeInOutCubic((p - 0.52) / 0.48) * 0.58;
        targetDozeLid = clamp(0.24 + deepSink * 0.68, 0, 0.88);
        targetDozeNod = deepSink;
        dozeRoll = act.side * (0.12 * deepSink + 0.035 * Math.sin(p * Math.PI * 5));
      } else {
        if (!this.dozeJoltFired) {
          this.dozeJoltFired = true;
          this.sSquash.kick(-0.68);
          this.sPitch.kick(-1.65);
          this.sEars.kick(2.5);
          this.director.kickPawImpact(-1, 0.42);
          this.director.kickPawImpact(1, 0.42);
        }
        const post = (actU - 0.58) / 0.42;
        targetDozeLid = post > 0.70 ? Math.sin(((post - 0.70) / 0.30) * Math.PI) * 0.76 : 0;
        const snap = easeOutBack(clamp(post / 0.42, 0, 1), 1.45);
        targetDozeNod = -0.18 * (1 - snap);
        dozeRoll = -act.side * 0.12 * Math.sin(clamp(post / 0.52, 0, 1) * Math.PI);
      }
    } else if (act && act.kind === 'yawn') {
      if (actU < 0.14) {
        targetYawn = easeInOutCubic(actU / 0.14) * 0.18;
      } else if (actU < 0.54) {
        targetYawn = 0.18 + easeInOutCubic((actU - 0.14) / 0.40) * 0.82;
      } else if (actU < 0.76) {
        targetYawn = 1.0 - easeInOutCubic((actU - 0.54) / 0.22) * 0.14;
        dozeRoll = Math.sin((actU - 0.54) * 44) * 0.045;
      } else {
        targetYawn = 0.86 * (1 - easeInOutCubic((actU - 0.76) / 0.24));
        if (actU < 0.94) {
          dozeRoll = Math.sin((actU - 0.76) * 56) * 0.08 * (1 - (actU - 0.76) / 0.18);
        }
      }
    } else if (act && act.kind === 'stretch') {
      if (actU < 0.18) {
        targetStretch = 0.16 * easeInOutCubic(actU / 0.18);
      } else if (actU < 0.58) {
        targetStretch = 0.16 + 0.84 * easeInOutCubic((actU - 0.18) / 0.40);
      } else if (actU < 0.78) {
        targetStretch = 1.0 - Math.max(0, Math.sin((actU - 0.58) * 68)) * 0.05;
      } else {
        targetStretch = Math.max(0, 1.0 - easeOutBack((actU - 0.78) / 0.22, 1.35));
      }
    } else if (act && act.kind === 'groom') {
      targetGroom = smoothstep(0.0, 0.14, actU) * (1 - smoothstep(0.86, 1.0, actU));
      if (actU >= 0.12 && actU < 0.44) {
        const lp = ((actU - 0.12) / 0.32) * 2;
        const beat = Math.sin((lp % 1) * Math.PI);
        targetGroomLick = beat;
        groomPitch = 0.16 * beat;
        groomRoll = act.side * 0.14;
      } else if (actU >= 0.44 && actU < 0.84) {
        const wp = ((actU - 0.44) / 0.40) * 2;
        const frac = wp % 1;
        const earContact = Math.sin(smoothstep(0.18, 0.78, frac) * Math.PI);
        if (act.side < 0) targetEarPressL = earContact;
        else targetEarPressR = earContact;
        groomRoll = act.side * (-0.12 + Math.sin(frac * Math.PI) * 0.18);
      } else if (actU >= 0.84 && !this.groomSparkleFired) {
        this.groomSparkleFired = true;
        this.headMount.updateMatrixWorld(false);
        for (const k of [0, 1]) {
          const sPos = this.tmpFxPos
            .set(act.side * (0.44 + k * 0.14), 0.16 - k * 0.16, 0.32)
            .applyMatrix4(this.headMount.matrixWorld)
            .clone();
          this.spawnFx('sparkle', sPos, new THREE.Vector3(act.side * 0.12, 0.26, 0.04), 0.22 - k * 0.04, 0.65);
        }
      }
    } else if (act && act.kind === 'knead') {
      targetKnead = smoothstep(0.0, 0.14, actU) * (1 - smoothstep(0.84, 1.0, actU));
      const prevKnead = this.kneadPhase;
      this.kneadPhase += dt * 4.4;
      if (Math.sin(prevKnead) > -0.45 && Math.sin(this.kneadPhase) <= -0.45) {
        this.director.kickPawImpact(-1, 0.62);
      }
      if (Math.sin(prevKnead + Math.PI) > -0.45 && Math.sin(this.kneadPhase + Math.PI) <= -0.45) {
        this.director.kickPawImpact(1, 0.62);
      }
    }

    let targetCapyChew = 0;
    let targetCapyChewPuff = 0;
    let targetCapyEarL = 0;
    let targetCapyEarR = 0;
    let targetCowSighSlump = 0;
    let targetCowSighFurrow = 0;
    let targetCowGlareFurrow = 0;
    let targetCowGlareAsym = 0;
    let targetCowGlareGazeX = 0;
    let targetCowGlareYaw = 0;
    let targetCowRuminate = 0;
    let targetCowRuminateX = 0;
    if (act && act.kind === 'zenChew') {
      const chew = sampleCapybaraZenChew(actU);
      targetCapyChew = chew.chewAmt;
      targetCapyChewPuff = chew.cheekPuff;
    } else if (act && act.kind === 'earWiggle') {
      const wig = sampleCapybaraEarWiggle(actU, act.side);
      targetCapyEarL = wig.leftFlutter;
      targetCapyEarR = wig.rightFlutter;
    } else if (act && act.kind === 'emoSigh') {
      const sigh = sampleCaodiniuSigh(actU);
      targetCowSighSlump = sigh.slump;
      targetCowSighFurrow = sigh.furrow;
    } else if (act && act.kind === 'sideGlare') {
      const glare = sampleCaodiniuGlare(actU, act.side);
      targetCowGlareFurrow = glare.furrow;
      targetCowGlareAsym = glare.asymBrow;
      targetCowGlareGazeX = glare.gazeX;
      targetCowGlareYaw = glare.headYaw;
    } else if (act && act.kind === 'ruminate') {
      const rum = sampleCaodiniuRuminate(actU);
      targetCowRuminate = rum.chewAmt;
      targetCowRuminateX = rum.jawShiftX;
    }

    this.dozeLidClose += (targetDozeLid - this.dozeLidClose) * approach(12, dt);
    this.dozeNod += (targetDozeNod - this.dozeNod) * approach(9, dt);
    this.yawnAmt += (targetYawn - this.yawnAmt) * approach(12, dt);
    this.stretchAmt += (targetStretch - this.stretchAmt) * approach(8, dt);
    this.groomAmt += (targetGroom - this.groomAmt) * approach(12, dt);
    this.groomLickAmt += (targetGroomLick - this.groomLickAmt) * approach(18, dt);
    this.groomEarPressL += (targetEarPressL - this.groomEarPressL) * approach(16, dt);
    this.groomEarPressR += (targetEarPressR - this.groomEarPressR) * approach(16, dt);
    this.kneadAmt += (targetKnead - this.kneadAmt) * approach(9, dt);
    this.capyChewAmt += (targetCapyChew - this.capyChewAmt) * approach(18, dt);
    this.capyChewPuff += (targetCapyChewPuff - this.capyChewPuff) * approach(12, dt);
    this.capyEarFlutterL += (targetCapyEarL - this.capyEarFlutterL) * approach(28, dt);
    this.capyEarFlutterR += (targetCapyEarR - this.capyEarFlutterR) * approach(28, dt);
    this.cowSighSlump += (targetCowSighSlump - this.cowSighSlump) * approach(10, dt);
    this.cowSighFurrow += (targetCowSighFurrow - this.cowSighFurrow) * approach(12, dt);
    this.cowGlareFurrow += (targetCowGlareFurrow - this.cowGlareFurrow) * approach(14, dt);
    this.cowGlareAsym += (targetCowGlareAsym - this.cowGlareAsym) * approach(14, dt);
    this.cowGlareGazeX += (targetCowGlareGazeX - this.cowGlareGazeX) * approach(16, dt);
    this.cowGlareYaw += (targetCowGlareYaw - this.cowGlareYaw) * approach(11, dt);
    this.cowRuminateAmt += (targetCowRuminate - this.cowRuminateAmt) * approach(18, dt);
    this.cowRuminateShiftX += (targetCowRuminateX - this.cowRuminateShiftX) * approach(14, dt);

    const anyCozySquint =
      (petActive || this.chinAmt > 0.25 || this.kneadAmt > 0.30 || this.capyChewPuff > 0.48) &&
      !this.privacyMode &&
      !this.isCross &&
      !scruffWanted &&
      !boopActive;
    this.squintAmt += ((anyCozySquint ? 1 : 0) - this.squintAmt) * approach(boopActive ? 32 : 12, dt);

    // 3) Keyboard & cordless mouse / drawing tablet update (smoothly slides away & hides in Edge Peek Mode!)
    const mousing = this.isMousing();
    const deskHopY = this.sDeskHop.step(0, dt);
    if (this.privacyClose > 0.01 || this.privacyMode) {
      this.desk.syncPrivacyLabel(this.currentSkin?.id === 'dafeiyu');
    }
    this.desk.update(dt, this.leftMouseDown, this.rightMouseDown, deskHopY, this.privacyClose, mousing, this.asleep || this.moyuForcedIdle);
    this.desk.deskGroup.position.y = -peek * 1.65;
    this.desk.deskGroup.visible = peek < 0.85;
    this.catShadow.visible = this.chromaKeyBg === null && peek < 0.35;

    // 4) Spine lean, hunch, squash & breathing on continuous one-piece body (+ scruff lift & pendulum!)
    const typingActive = t - this.lastKey < 0.65 || this.paws.L.down || this.paws.R.down;
    const striking =
      this.paws.L.down && (!this.paws.R.down || this.paws.L.t0 >= this.paws.R.t0)
        ? this.paws.L
        : this.paws.R.down
          ? this.paws.R
          : null;

    const peekCalm = 1 - peek;
    const gamepadHolding =
      this.desk.isGamepadActive() && !this.asleep && !this.privacyMode && scruff < 0.12 && peek < 0.25;
    let targetShift = 0;
    if (scruff > 0.08) targetShift = -this.scruffSwing * 0.19 * scruff;
    else if (peekWanted) targetShift = 0;
    else if (gamepadHolding) targetShift = clamp(this.gpStickX * 0.15, -0.18, 0.18);
    else if (mousing) targetShift = -0.24;
    else if (striking && striking.keyId) {
      const kt = this.desk.keyTopWorld(striking.keyId, this.tmpV1);
      targetShift = clamp((kt.x - 0.14) * 0.15, -0.22, 0.22);
    } else if (this.tailTap.reach > 0.1) {
      targetShift = 0.08 * this.tailTap.reach;
    } else if (this.kneadAmt > 0.05) {
      targetShift = Math.sin(this.kneadPhase) * 0.06 * this.kneadAmt;
    } else if (this.asleep && this.skitSip > 0.01) {
      targetShift = -0.08 * this.skitSip;
    }

    const targetHunch = scruff > 0.1
      ? -0.04 * scruff
      : peekWanted
        ? 0
        : gamepadHolding
          ? 0.08 + 0.07 * this.excite
          : typingActive
            ? 0.09 + 0.08 * this.excite
            : curious * 0.07 +
              this.stretchAmt * 0.16 +
              this.kneadAmt * 0.06 +
              (this.asleep ? 0.045 * this.skitSip : 0) +
              (petActive ? -0.05 : 0);
    const moyuActive = Boolean(this.moyuForcedIdle || this.moyuWantSleepMask || this.sleepMaskAmt > 0.1);
    const breath = this.director.sampleBreath(dt, this.sleepAmt, this.excite, moyuActive);
    const stretchPrepSquash = act && act.kind === 'stretch' && actU < 0.18 ? 0.07 * easeInOutCubic(actU / 0.18) : 0;
    const targetSquash =
      (this.sleepAmt * (0.20 - 0.09 * this.skitSip) +
        (petActive ? 0.06 : 0) +
        this.dozeNod * 0.07 -
        curious * 0.04 -
        this.yawnAmt * 0.06 -
        this.stretchAmt * 0.12 +
        stretchPrepSquash -
        scruff * 0.07) *
        peekCalm +
      (petActive ? 0.025 * peek : 0) +
      breath.squash;

    // Suppress lateral spine-lean (e.g. mousing -0.24) during sideways ±1.28 rad Edge-Peek so it NEVER
    // rotates into an asymmetric ±29px vertical head shift that strands one paw and buries the other!
    this.bend.x = this.sShift.step(targetShift * peekCalm, dt) * peekCalm;
    this.bend.z = this.sHunch.step(targetHunch * peekCalm, dt) * peekCalm;
    this.bend.squash = this.sSquash.step(targetSquash, dt);
    this.bend.bellySwell =
      (this.sleepAmt * 0.08 + (typingActive ? 0.032 : 0) - scruff * 0.16 - this.stretchAmt * 0.05) * peekCalm +
      breath.bellySwell * peekCalm;

    let celebrateTargetY = 0;
    let celebrateBouncePitch = 0;
    if (t < this.director.celebrateUntil) {
      const hopRem = clamp((this.director.celebrateUntil - t) / 1.15, 0, 1);
      const beat = ((1 - hopRem) * 3) % 1;
      const hopEnv = Math.sin(beat * Math.PI) * hopRem;
      celebrateTargetY = easeOutElasticSoft(hopEnv) * 0.16;
      celebrateBouncePitch = -hopEnv * 0.14;
    }
    const celebrateY = this.director.celebrateHop.step(celebrateTargetY, dt) * peekCalm;

    // Lift gently within top frustum headroom & true scruff-pivoted pendulum-swing when scruffed, OR dock head-only flush against screen edge when peeking!
    const baseRotZ = clamp(scruff * this.scruffSwing * 0.21, -0.38, 0.38);
    const baseRootX = this.homePos.x + Math.sin(baseRotZ) * 1.32;
    const baseRootY = this.homePos.y + scruff * 0.08 + (1 - Math.cos(baseRotZ)) * 0.55 + Math.max(-0.04, celebrateY);
    const baseRootZ = this.homePos.z;

    const peekEdgeSign = this.peekVisualEdge === 'left' ? -1 : 1;
    const peekInwardDir = -peekEdgeSign;
    const peekHeadY = this.camAnchor.y + 0.08;
    const peekZPlane = this.homePos.z + 0.35;

    if (peek > 0.004) {
      this.camera.updateMatrixWorld(false);
      // Use true scaled head height (`HEAD_CY * catRoot.scale.y`) and exact perspective frustum edge X at `(peekHeadY, peekZPlane)`!
      const hWorld = HEAD_CY * this.catRoot.scale.y;
      const extraPop = this.peekHover * 0.12;
      const headBorderX = this.frustumEdgeX(peekEdgeSign, peekHeadY, peekZPlane);
      const goalRotZ = peekEdgeSign * 1.28;
      const wantHeadX = headBorderX + peekInwardDir * (0.34 + extraPop);

      const goalRootX = wantHeadX + Math.sin(goalRotZ) * hWorld;
      const goalRootY = peekHeadY - Math.cos(goalRotZ) * hWorld;
      this.catRoot.position.set(
        mix(baseRootX, goalRootX, peek),
        mix(baseRootY, goalRootY, peek),
        mix(baseRootZ, peekZPlane, peek),
      );
      this.catRoot.rotation.z = mix(baseRotZ, goalRotZ, peek);
      this.catRoot.updateMatrixWorld(true);
    } else {
      this.catRoot.position.set(baseRootX, baseRootY, baseRootZ);
      this.catRoot.rotation.z = baseRotZ;
    }
    const scruffSwingClamped = clamp(this.scruffSwing, -1.6, 1.6);
    for (const hp of this.hindPaws) {
      hp.mesh.visible = peek < 0.30;
      hp.mesh.position.set(
        hp.baseX * (1 - scruff * 0.28) + scruff * scruffSwingClamped * 0.04,
        hp.baseY - scruff * 0.10 + Math.abs(scruffSwingClamped) * scruff * 0.015,
        hp.baseZ + scruff * 0.05,
      );
      hp.mesh.rotation.x = scruff * 0.45;
      hp.mesh.rotation.z = scruff * scruffSwingClamped * 0.14;
    }

    // 5) Head pose & silky eye tracking: project the cat's actual eye midpoint in canvas space
    //    so gaze always tracks the true physical cursor direction from wherever the pet sits on screen!
    this.catRoot.updateMatrixWorld(false);
    this.camera.updateMatrixWorld(false);
    const eyeWorldMid = this.tmpV1
      .set(0, HEAD_CY + 0.10 - this.currentContour.eyeOffsetY * 0.085, 0.15)
      .applyMatrix4(this.catRoot.matrixWorld)
      .project(this.camera);
    const eyeRefX = Number.isFinite(eyeWorldMid.x) ? eyeWorldMid.x * 0.5 + 0.5 : 0.49;
    const eyeRefY = Number.isFinite(eyeWorldMid.y) ? -eyeWorldMid.y * 0.5 + 0.5 : 0.37;
    let gx: number;
    let gy: number;
    if (
      this.eyeGazeMode === 'screen' &&
      this.hasGlobalScreenCursor &&
      !this.embedded &&
      this.screenGazeAnchor
    ) {
      // OBS/Live overlay: gaze pivots around the configured screen anchor (#218 port).
      const anchored = computeAnchoredScreenGaze(
        this.lastMouseNX,
        this.lastMouseNY,
        this.screenGazeAnchor,
      );
      gx = anchored.gx;
      gy = anchored.gyUp;
    } else {
      const gazeVec = computeEyeGaze({
        mode: this.eyeGazeMode,
        cursorRelX: this.lastCursorRelX,
        cursorRelY: this.lastCursorRelY,
        eyeRefX,
        eyeRefY,
        canvasW: this.canvas.clientWidth || 400,
        canvasH: this.canvas.clientHeight || 400,
        yUp: true,
        screenNX: this.lastMouseNX,
        screenNY: this.lastMouseNY,
        hasGlobalScreenCursor: this.hasGlobalScreenCursor,
        embedded: this.embedded,
        cursorOverCat: this.cursorOverCat,
      });
      gx = gazeVec.gx;
      gy = gazeVec.gy;
    }
    const lookCursor = t - this.cursorActiveAt < 2.5;

    let targetYaw = 0;
    let targetPitch = -0.03;
    let targetRoll = 0;
    let targetGazeX = 0;
    let targetGazeY = 0;

    if (this.privacyMode) {
      // Gentle shy head tilt while covering eyes with paws, or calm symmetric closed-eye dip while Edge-Peeking!
      targetPitch = mix(0.09, 0.05, peek);
      targetRoll = 0.05 * peekCalm;
    } else if (this.treatActive && this.treatPhase !== 'idle') {
      const dx = this.treatPos.x - this.treatMouthWorld.x;
      const dy = this.treatPos.y - this.treatMouthWorld.y;
      const lookX = Math.tanh(dx * 1.35);
      const lookY = Math.tanh(dy * 1.45);
      if (this.treatPhase === 'licking') {
        const bob = Math.sin(this.treatLickPhase) * 0.068;
        targetYaw = clamp(lookX * 0.16, -0.22, 0.22);
        targetPitch = 0.06 + bob;
        targetRoll = Math.sin(this.treatLickPhase * 0.5) * 0.09;
        targetGazeX = clamp(lookX * 0.6, -0.6, 0.6);
        targetGazeY = -0.35;
      } else if (this.treatPhase === 'afterglow') {
        targetYaw = Math.sin(this.treatLickPhase * 0.5) * 0.11;
        targetPitch = -0.05;
        targetRoll = Math.sin(this.treatLickPhase * 0.45) * 0.12;
        targetGazeX = 0;
        targetGazeY = 0;
      } else {
        targetYaw = clamp(lookX * 0.34, -0.38, 0.38);
        targetPitch = clamp(-0.04 - lookY * 0.22, -0.28, 0.20);
        targetRoll = clamp(lookX * 0.16, -0.20, 0.20);
        targetGazeX = clamp(lookX * 1.02, -1, 1);
        targetGazeY = clamp(lookY * 0.95, -1, 1);
      }
    } else if (this.asleep) {
      targetPitch = 0.16;
      targetRoll = 0.08;
      if (this.skitSipGrip > 0.005 || this.skitSip > 0.005 || this.skitSatisfy > 0.005) {
        // 3-beat coffee reaction: anticipate & sniff -> tilt chin UP to drink with gulp micro-bob -> happy sway!
        const anticipate = clamp(this.skitSipGrip * (1 - this.skitSip * 0.5), 0, 1);
        const gulp = Math.sin(t * 9.5) * 0.045 * this.skitSipTilt;
        const satisfySway =
          Math.sin(t * 4.2) * 0.11 * this.skitSatisfy * (1 - this.skitSipTilt * 0.65);
        const sipPitch = mix(0.05, -0.17 + gulp, this.skitSipTilt) - 0.06 * this.skitSatisfy;
        const sipYaw = mix(-0.14, -0.22, this.skitSip) + satisfySway * 0.35;
        const sipRoll = mix(-0.06, -0.13, this.skitSip) + satisfySway;
        const w = clamp(Math.max(this.skitSip, this.skitSipGrip * 0.45, this.skitSatisfy * 0.8), 0, 1);
        targetPitch = mix(targetPitch, sipPitch, w) - anticipate * 0.04;
        targetYaw = mix(targetYaw, sipYaw, w);
        targetRoll = mix(targetRoll, sipRoll, w);
      }
    } else if (scruff > 0.15) {
      targetPitch = -0.08;
      targetRoll = -this.scruffSwing * 0.10 * scruff;
      targetGazeX = clamp(this.scruffSwing * 0.45, -0.75, 0.75);
      targetGazeY = 0.15;
    } else if (this.chinAmt > 0.2) {
      this.rub += dt * 3.6;
      targetPitch = -0.22 * this.chinAmt;
      targetRoll = Math.sin(this.rub) * 0.11 * this.chinAmt;
    } else if (petActive) {
      this.rub += dt * 4.5;
      targetYaw = this.petX * 0.16;
      targetPitch = -0.10;
      targetRoll = Math.sin(this.rub) * 0.14;
    } else if (gamepadHolding && (this.gpInputLive || t - this.lastGamepadInput < 2.2)) {
      targetYaw = clamp(this.gpStickX * 0.16, -0.20, 0.20);
      targetPitch = 0.05 - this.gpStickY * 0.06;
      targetRoll = clamp(this.gpStickX * 0.11, -0.14, 0.14);
      targetGazeX = clamp(this.gpStickX * 0.62, -0.72, 0.72);
      targetGazeY = clamp(-0.34 + this.gpStickY * 0.22, -0.68, 0.25);
    } else if (lookCursor && (curiousNow || t - this.lastKey > 0.65)) {
      targetYaw = gx * (0.20 + curious * 0.14);
      targetPitch = -0.04 - gy * 0.14;
      targetRoll = gx * (0.05 + curious * 0.13);
      targetGazeX = gx;
      targetGazeY = gy;
    } else if (striking && striking.keyId) {
      const kt = this.desk.keyTopWorld(striking.keyId, this.tmpV1);
      const bias = clamp((kt.x - 0.12) * 0.42, -1, 1);
      targetYaw = bias * 0.18;
      targetPitch = 0.04;
      targetRoll = bias * 0.07;
      targetGazeX = bias * 0.68;
      targetGazeY = -0.52;
    }

    if (act) {
      if (act.kind === 'tilt') targetRoll += act.side * 0.19 * actEnv;
      if (act.kind === 'look') {
        targetYaw += act.side * 0.22 * actEnv;
        targetGazeX = mix(targetGazeX, act.side * 0.85, actEnv);
      }
      if (act.kind === 'doze') {
        targetPitch += this.dozeNod * 0.30;
        targetRoll += dozeRoll;
        if (actU >= 0.54) {
          const post = (actU - 0.54) / 0.46;
          targetGazeX = Math.sin(Math.min(1, post / 0.65) * Math.PI * 2) * 0.78;
          targetGazeY = 0.12;
        }
      }
      if (act.kind === 'yawn') {
        targetPitch -= this.yawnAmt * 0.22;
        targetRoll += dozeRoll;
      }
      if (act.kind === 'stretch') {
        targetPitch -= this.stretchAmt * 0.16;
      }
      if (act.kind === 'groom') {
        targetPitch += groomPitch;
        targetRoll += groomRoll;
      }
      if (act.kind === 'knead') {
        targetPitch += 0.06 * this.kneadAmt;
        targetRoll += Math.sin(this.kneadPhase) * 0.08 * this.kneadAmt;
      }
    }
    if (this.tailGlanceAmt > 0.05) {
      targetYaw = mix(targetYaw, 0.30, this.tailGlanceAmt * 0.82);
      targetGazeX = mix(targetGazeX, 0.90, this.tailGlanceAmt * 0.85);
      targetGazeY = mix(targetGazeY, -0.32, this.tailGlanceAmt * 0.6);
    }
    if (cross > 0.05) {
      targetYaw = mix(targetYaw, this.crossHuffDir * 0.20, cross * 0.65);
      targetGazeX = mix(targetGazeX, this.crossHuffDir * 0.72, cross * 0.65);
    }
    if (this.tailYowlAmt > 0.02) {
      targetPitch -= this.tailYowlAmt * 0.10;
    }
    if (this.knitAmt > 0.02) {
      const focus = this.knitAmt * (1 - this.knitGlanceAmt);
      targetPitch = mix(targetPitch, 0.155 + Math.sin(this.knitPhase) * 0.024, focus);
      targetRoll = mix(targetRoll, Math.sin(this.knitPhase * 0.5) * 0.055, focus);
      targetYaw = mix(targetYaw, Math.sin(this.knitPhase * 0.25) * 0.045, focus);
      targetGazeX = mix(targetGazeX, Math.sin(this.knitPhase * 0.5) * 0.14, focus * 0.85);
      targetGazeY = mix(targetGazeY, -0.62, focus * 0.88);
      if (this.knitGlanceAmt > 0.02) {
        const g = this.knitAmt * this.knitGlanceAmt;
        targetPitch = mix(targetPitch, -0.05, g * 0.72);
        targetRoll = mix(targetRoll, 0.06, g * 0.5);
        targetGazeY = mix(targetGazeY, 0.14, g * 0.75);
      }
    }
    targetPitch += celebrateBouncePitch;

    const calmIdle =
      !this.asleep &&
      !this.knittingActive &&
      !this.privacyMode &&
      !lookCursor &&
      !typingActive &&
      !mousing &&
      !this.treatActive &&
      scruff < 0.1 &&
      dizzy < 0.1;
    const saccade = this.director.sampleSaccade(dt, t, calmIdle);
    targetGazeX = clamp(targetGazeX + saccade.x, -1, 1);
    targetGazeY = clamp(targetGazeY + saccade.y, -1, 1);
    if (calmIdle) {
      targetYaw += saccade.x * 0.06;
    }

    const whiskerTarget =
      cross * 0.72 +
      curious * 0.58 +
      this.excite * 0.42 +
      scruff * 0.35 +
      (this.treatActive ? 0.48 : 0) +
      this.skitSip * 0.24 -
      this.sleepAmt * 0.28 * (1 - this.skitSip * 0.7);
    const wFan = this.director.stepWhiskerFan(dt, whiskerTarget);
    const whiskerBreath = breath.bellySwell * 0.45;
    this.whiskerMesh.scale.x = wFan.scaleX + whiskerBreath;
    this.whiskerMesh.scale.y = 1 + whiskerBreath * 0.5;
    this.whiskerMesh.rotation.z = wFan.rotZ + dozeRoll * 0.18 + breath.squash * 0.12;

    const wakeEl = t - this.wakeAt;
    const wakeShake = wakeEl >= 0 && wakeEl < 0.55 ? Math.sin(wakeEl * 36) * 0.20 * (1 - wakeEl / 0.55) : 0;

    const dizzyPost = dizzy * (1 - scruff * 0.55);
    if (dizzyPost > 0.01) {
      targetRoll += Math.sin(this.dizzyWobblePhase) * 0.20 * dizzyPost;
      targetYaw += Math.cos(this.dizzyWobblePhase * 0.5) * 0.14 * dizzyPost;
      targetPitch += (-0.04 + Math.sin(this.dizzyWobblePhase * 2) * 0.05) * dizzyPost;
    }
    const dizzyRem = this.dizzyUntil - t;
    const dizzyRecoveryShake =
      !scruffWanted && dizzy > 0.12 && dizzyRem > 0 && dizzyRem < 0.42
        ? Math.sin((1 - dizzyRem / 0.42) * Math.PI * 6) * 0.24 * (dizzyRem / 0.42)
        : 0;

    if (this.isCapybara) {
      const calmHead = shapeCapybaraHeadPose({
        yaw: targetYaw,
        pitch: targetPitch,
        roll: targetRoll,
        crossAmt: cross,
        petActive,
        sleepAmt: this.sleepAmt,
      });
      targetPitch = calmHead.pitch + this.capyChewAmt * 0.032;
      targetYaw = calmHead.yaw;
      targetRoll = calmHead.roll;
    } else if (this.isCaodiniu) {
      const cowHead = shapeCaodiniuHeadPose({
        yaw: targetYaw,
        pitch: targetPitch,
        roll: targetRoll,
        crossAmt: cross,
        petActive,
        sleepAmt: this.sleepAmt,
      });
      targetPitch = cowHead.pitch + this.cowSighSlump * 0.11 + this.cowRuminateAmt * 0.022;
      targetYaw = cowHead.yaw + this.cowGlareYaw;
      targetRoll = cowHead.roll;
    }

    this.headRot.pitch = this.sPitch.step(targetPitch, dt);
    this.headRot.yaw = this.sYaw.step(targetYaw, dt);
    this.headRot.roll = this.sRoll.step(targetRoll, dt) + wakeShake + this.boopShake + dizzyRecoveryShake;

    // Deform one-piece body+head smoothly & sync headMount + optional collar!
    this.deformCatBody();
    this.placeHeadAndCollar();
    const showSanta =
      !isNonCatBreedId(this.currentSkin?.id) &&
      this.knittingPersisted.santaHatUnlocked &&
      this.knittingPersisted.wearSantaHat &&
      !this.crownVisible;
    if (this.santaHat3d) {
      this.santaHat3d.update({
        dt,
        visible: showSanta,
        headsetOn: this.headsetOn,
        contour: this.currentContour,
        headRoll: this.headRot.roll,
        headPitch: this.headRot.pitch,
        headYaw: this.headRot.yaw,
        squash: this.bend.squash,
        scruffSwing: scruffSwingClamped,
        renderStyle: this.renderStyle,
        customMount: false,
      });
    }
    const showTangerine =
      this.isCapybara &&
      !this.crownVisible &&
      !(Boolean(this.santaHat3d) && showSanta) &&
      peek < 0.85;
    this.capybaraTangerine.update({
      dt,
      visible: showTangerine,
      crownY: 1.858 - HEAD_CY,
      crownZ: 0.022,
      headsetOn: this.headsetOn,
      headRoll: this.headRot.roll + (cross > 0.05 ? this.crossHuffDir * cross * 0.14 : 0),
      headPitch: this.headRot.pitch,
      headYaw: this.headRot.yaw,
      bounceImpulse: t < this.director.celebrateUntil ? 0.12 : 0,
      lateralAccel: scruffSwingClamped * 1.4,
      petting: petActive,
      crossAmt: cross,
      sleepAmt: Math.max(this.sleepAmt, this.dozeNod * 0.5),
      renderStyle: this.renderStyle,
    });
    const cowMaskCover = this.sleepMaskGroup.visible && !this.privacyMode && this.sleepMaskAmt > 0.35;
    this.caodiniuRig.update({
      visible: this.isCaodiniu && peek < 0.85,
      hideBrows: cowMaskCover,
      headsetOn: this.headsetOn,
      furrowAmt: clamp(
        Math.max(cross, this.cowSighFurrow, this.cowGlareFurrow, typingActive ? 0.36 : 0, this.boopCrossEye * 0.45),
        0,
        1,
      ),
      asymBrow: this.cowGlareAsym,
      softenAmt: clamp(Math.max(petActive ? 0.42 : 0, this.chinAmt * 0.55, this.sleepAmt * 0.50), 0, 1),
      elapsed: t,
      hideMeadow: scruff > 0.15 || peek > 0.15 || this.chromaKeyBg !== null,
      renderStyle: this.renderStyle,
    });
    if (!this.externalRenderHook || this.privacyMode || this.treatActive) {
      this.updateNameTag3D(dt);
    }

    // Sync 3D yawn & angry "老吴~" feline "ω"-lipped yowl mouth (wide open on "老", pursing into rounded "O" on "吴~").
    // Note: tailYowlAmt NEVER closes the eyes so angry V-eyes stay fierce & wide open.
    const mouthOpen = Math.max(this.yawnAmt, this.tailYowlAmt);
    if (mouthOpen > 0.04) {
      const y = Math.min(1, mouthOpen);
      const isYowl = this.tailYowlAmt > this.yawnAmt;
      if (isYowl) {
        this.yawnGroup.visible = false;
        this.yowlGroup.visible = true;
        const sx = (0.48 + 0.54 * y) * this.tailYowlWidth;
        const sy = 0.16 + 0.86 * y;
        this.yowlGroup.scale.set(sx, sy, 1);
      } else {
        this.yowlGroup.visible = false;
        this.yawnGroup.visible = true;
        this.yawnGroup.scale.set(0.45 + 0.55 * y, 0.14 + 0.86 * y, 1);
      }
      const showRestMouth = this.mouthEnabled && mouthOpen < 0.09;
      this.mouthTube.mesh.visible = showRestMouth;
      this.philtrumTube.mesh.visible =
        showRestMouth &&
        this.noseMesh.visible &&
        (this.currentContour.mouthShape === 'w' ||
          this.currentContour.mouthShape === 'blep' ||
          this.currentContour.mouthShape === 'capybara');
      this.blepMesh.visible = showRestMouth && this.currentContour.mouthShape === 'blep';
    } else {
      this.yawnGroup.visible = false;
      this.yowlGroup.visible = false;
      this.mouthTube.mesh.visible = this.mouthEnabled;
      this.philtrumTube.mesh.visible =
        this.mouthEnabled &&
        this.noseMesh.visible &&
        (this.currentContour.mouthShape === 'w' ||
          this.currentContour.mouthShape === 'blep' ||
          this.currentContour.mouthShape === 'capybara');
      this.blepMesh.visible = this.mouthEnabled && this.currentContour.mouthShape === 'blep';
    }
    // Rhythmic serene muzzle chew motion for Capybara zenChew & Caodiniu ruminate idle acts
    this.mouthTube.mesh.position.y = -(this.capyChewAmt * 0.014 + this.cowRuminateAmt * 0.012);
    this.mouthTube.mesh.position.x = this.cowRuminateShiftX * 0.014;
    this.philtrumTube.mesh.position.y = -this.capyChewAmt * 0.008;
    const treatTongueLick = this.treatPhase === 'licking' ? 0.52 + 0.48 * Math.sin(this.treatLickPhase) : 0;
    const treatAfterglowLip =
      this.treatPhase === 'afterglow' ? Math.max(0, Math.sin(this.treatLickPhase)) * 0.72 : 0;
    const treatTongueEff = Math.max(treatTongueLick * this.treatLickAmt, treatAfterglowLip);
    if (this.groomLickAmt > 0.08 || treatTongueEff > 0.08) {
      this.lickTongueMesh.visible = true;
      const baseZ = this.surfaceZ(0, -0.112) + 0.032;
      if (treatTongueEff >= this.groomLickAmt) {
        const ls = 0.58 + 0.62 * Math.min(1, treatTongueEff);
        const sweepX = this.treatPhase === 'afterglow' ? Math.sin(this.treatLickPhase * 0.5) * 0.036 : 0;
        const dropY = this.treatPhase === 'licking' ? -0.106 - treatTongueLick * 0.034 : -0.106;
        const pokeZ = this.treatPhase === 'licking' ? baseZ + 0.014 + treatTongueLick * 0.022 : baseZ + 0.012;
        this.lickTongueMesh.position.set(sweepX, dropY, pokeZ);
        this.lickTongueMesh.scale.set(0.95 * ls, 1.24 * ls, 1);
      } else {
        const ls = 0.4 + 0.65 * Math.min(1, this.groomLickAmt);
        this.lickTongueMesh.position.set(0, -0.112, baseZ);
        this.lickTongueMesh.scale.set(0.88 * ls, 1.08 * ls, 1);
      }
    } else {
      this.lickTongueMesh.visible = false;
    }
    if (this.noseMesh) {
      const treatSniff =
        this.treatPhase === 'approach'
          ? Math.sin(this.treatSniffPhase) * 0.011
          : this.treatPhase === 'licking'
            ? Math.sin(this.treatLickPhase) * 0.008
            : 0;
      const sipSniff =
        this.skitSip > 0.15 && this.skitSipTilt < 0.45
          ? Math.sin(t * 14) * 0.009 * this.skitSip * (1 - this.skitSipTilt)
          : 0;
      this.noseMesh.position.y =
        this.noseBaseY +
        this.boopCrossEye * 0.018 +
        Math.max(this.yawnAmt, this.tailYowlAmt * 0.85) * 0.014 +
        treatSniff +
        sipSniff +
        this.capyChewAmt * 0.006;
    }

    // 5b) Smooth drop-on gaming headset animation + reactive KuroCat-lime/cyan RGB earcup glow!
    const hsVal = clamp(this.sHeadset.step(this.headsetOn ? 1 : 0, dt), 0, 1.18);
    if (hsVal > 0.015) {
      this.headsetGroup.visible = true;
      const settled = Math.min(1, hsVal);
      const dropOffset = (1 - settled) * 0.42;
      const sc = mix(0.84, 1.0, settled) + Math.max(0, hsVal - 1) * 0.14;
      this.headsetGroup.position.set(0, dropOffset, 0);
      this.headsetGroup.scale.set(
        sc * (this.isCapybara ? 1.09 : 1.0),
        sc,
        sc * (this.isCapybara ? 1.05 : 1.0),
      );
      const rgbMix = 0.5 + 0.5 * Math.sin(t * 2.3 + this.excite * 2.0);
      // Smoothly breathe between KuroCat neon-lime (#d4f53d) and electric gaming cyan (#3df2e8)
      const pulse = 0.88 + 0.12 * Math.sin(t * 5.2) + this.excite * 0.16;
      const r = clamp(mix(0.83, 0.24, rgbMix * 0.58) * pulse, 0, 1);
      const g = clamp(mix(0.96, 0.95, rgbMix * 0.58) * pulse, 0, 1);
      const b = clamp(mix(0.24, 0.92, rgbMix * 0.58) * pulse, 0, 1);
      this.headsetLedMat.color.setRGB(r, g, b);
      const micPulse = 0.78 + 0.22 * Math.sin(t * 3.8);
      this.headsetMicLedMat.color.setRGB(0.22 * micPulse, 0.97 * micPulse, 0.82 * micPulse);
    } else {
      this.headsetGroup.visible = false;
    }
    this.updateMoyuFrame(dt, t);

    const gazeX = this.sGazeX.step(targetGazeX, dt);
    const gazeY = this.sGazeY.step(targetGazeY, dt);

    // 6) Compact ears: perk when curious, fold flat sideways into airplane ears when cross, press down when grooming!
    const earTarget =
      0.12 * this.excite * (1 - cross) +
      0.16 * curious +
      0.14 * peek * (0.4 + 0.6 * this.peekHover) * (1 - this.privacyClose) +
      (this.treatActive && (this.treatPhase === 'tracking' || this.treatPhase === 'approach') ? 0.16 : 0) -
      0.20 * this.treatBlissAmt -
      0.34 * this.treatImpatientAmt -
      (petActive ? 0.15 : 0) -
      0.56 * cross -
      0.22 * scruff -
      0.28 * dizzy -
      0.24 * this.yawnAmt -
      0.20 * this.stretchAmt -
      0.10 * this.sleepAmt +
      0.13 * this.skitSip * (1 - this.skitSipTilt) -
      0.22 * this.skitSatisfy;
    const earState = this.sEars.step(earTarget, dt);
    const earFlick = act && act.kind === 'ear' ? Math.sin(actU * Math.PI * 2) * 0.22 : 0;
    const earSec = this.director.stepEarSecondary(
      dt,
      t,
      this.headRot.pitch,
      this.headRot.yaw,
      this.headRot.roll,
      (!this.asleep || this.skitSip > 0.05 || this.skitPeek > 0.05) &&
        !this.privacyMode &&
        cross < 0.25 &&
        scruff < 0.15,
    );
    const isFloppyEar = this.currentContour.earShape === 'floppy';
    const isCapyEar = this.currentContour.earShape === 'capybara';
    const isCowEar = this.currentContour.earShape === 'caodiniu';
    for (const e of this.ears) {
      const flick = act && act.kind === 'ear' && act.side === e.s ? earFlick : 0;
      const capyFlutter = e.s < 0 ? this.capyEarFlutterL : this.capyEarFlutterR;
      const groomPress = e.s < 0 ? this.groomEarPressL : this.groomEarPressR;
      const lagRoll = e.s < 0 ? earSec.rollLagL : earSec.rollLagR;
      const lagPitch = e.s < 0 ? earSec.pitchLagL : earSec.pitchLagR;
      const airplaneFold = (isCapyEar || isCowEar ? cross * 0.24 : cross * 0.56) + scruff * 0.16 + groomPress * 0.52;
      const gazeEarSwivel = gazeX * (0.075 + curious * 0.055) * (1 - cross * 0.7) * (1 - this.sleepAmt);
      if (isFloppyEar) {
        // Hanging ears swing gently outward on excitement/wag/curiosity instead of clipping inward into cheeks!
        e.group.rotation.z = -e.s * (e.tilt - airplaneFold * 0.25 - earState * 0.24 + flick * 0.75) + lagRoll * 0.55;
        e.group.rotation.x = -0.02 + cross * 0.08 + curious * 0.06 + lagPitch * 0.55;
        e.group.rotation.y = gazeEarSwivel * 0.45;
        e.group.position.set(
          e.s * (this.earMountX + cross * 0.03),
          this.earMountY - cross * 0.02 - groomPress * 0.02,
          0.04,
        );
      } else if (isCapyEar) {
        // Small rounded Capybara side ears: sit further back on crown with crisp bilateral flutter wiggle!
        e.group.rotation.z =
          -e.s * (e.tilt + airplaneFold - earState * 0.16 + flick * 0.6 + capyFlutter * 0.9) + lagRoll * 0.35;
        e.group.rotation.x = -0.10 - cross * 0.08 - this.yawnAmt * 0.10 + curious * 0.08 + lagPitch * 0.35;
        e.group.rotation.y = gazeEarSwivel * 0.5 + e.s * (0.28 + capyFlutter * 0.65);
        e.group.position.set(
          e.s * (this.earMountX + cross * 0.02),
          this.earMountY - cross * 0.02,
          -0.075,
        );
      } else if (isCowEar) {
        // Iconic viral "草地牛" wide horizontal leaf-shaped cow ears angled gently outward & forward!
        e.group.rotation.z =
          -e.s * (e.tilt + airplaneFold * 0.65 - earState * 0.18 + flick * 0.55 + capyFlutter * 0.65) + lagRoll * 0.38;
        e.group.rotation.x = -0.06 - cross * 0.08 + curious * 0.08 + lagPitch * 0.32;
        e.group.rotation.y = gazeEarSwivel * 0.35 + e.s * (0.14 + capyFlutter * 0.45);
        e.group.position.set(
          e.s * (this.earMountX + cross * 0.015),
          this.earMountY - cross * 0.015 - this.cowSighSlump * 0.018,
          -0.03,
        );
      } else {
        // Living feline ear radar
        const gazePerk = Math.max(0, e.s * gazeX) * 0.045 * (1 - cross) * (1 - this.sleepAmt);
        e.group.rotation.z = -e.s * (e.tilt + airplaneFold - (earState + gazePerk) * 0.28 + flick) + lagRoll * 0.62;
        e.group.rotation.x = -0.06 - cross * 0.14 - this.yawnAmt * 0.16 + curious * 0.10 + lagPitch * 0.62;
        e.group.rotation.y = gazeEarSwivel;
        e.group.position.set(
          e.s * (this.earMountX + cross * 0.06 + scruff * 0.02),
          this.earMountY - cross * 0.045 - groomPress * 0.035,
          -0.015,
        );
      }
    }

    // 7) Iconic KuroCat Eyes: open / curious / scruff wide / boop cross-eye / dizzy spirals / grumpy / happy arcs / petting lazy slits / sleep arcs
    let blinkClose = this.director.sampleBlink(t, curiousNow || scruffWanted || boopActive || dizzyActive);
    if (act && act.kind === 'slowBlink') {
      blinkClose = Math.max(blinkClose, Math.sin(actU * Math.PI));
    }
    const maskLiftProgress = smoothstep(0.06, 0.42, this.skitPeek);
    const maskCoverAmt =
      this.sleepMaskGroup.visible && !this.privacyMode
        ? smoothstep(0.24, 0.76, this.sleepMaskAmt) * (1 - maskLiftProgress)
        : 0;
    const hideEyesUnderMask = maskCoverAmt > 0.68;
    blinkClose = Math.max(blinkClose, smoothstep(0.20, 0.62, maskCoverAmt));

    const dozeClose = this.dozeLidClose * (1 - this.skitPeek);
    const yawnClose = Math.min(1, this.yawnAmt * 1.45);
    const stretchClose = Math.min(1, this.stretchAmt * 1.25);
    const groomClose = Math.min(0.85, this.groomAmt * 0.95);

    const forceOpenEye = boopActive || dizzy > 0.05;
    const isSleepOrPrivacy =
      this.sleepAmt * (1 - this.skitPeek) > 0.45 ||
      maskCoverAmt > 0.48 ||
      this.privacyClose > 0.45;
    const isHappyArc =
      !isSleepOrPrivacy &&
      !forceOpenEye &&
      (yawnClose > 0.48 ||
        stretchClose > 0.52 ||
        this.treatBlissAmt > 0.36 ||
        this.skitSatisfy > 0.45 ||
        (this.chinAmt > 0.36 && blinkClose < 0.3));
    const isPetSquint = !isSleepOrPrivacy && !forceOpenEye && !isHappyArc && (this.squintAmt > 0.38 || groomClose > 0.48) && blinkClose < 0.3;
    const isBlinkClosed = !isSleepOrPrivacy && !forceOpenEye && !isHappyArc && !isPetSquint && blinkClose > 0.78;
    const showOpenEye = !hideEyesUnderMask && !isSleepOrPrivacy && !isHappyArc && !isPetSquint && !isBlinkClosed;

    const blushFloor = this.currentContour.blushAlways ? 0.38 : 0;
    const blushGoal = Math.max(
      blushFloor,
      this.treatBlissAmt * 0.66,
      this.privacyClose > 0.25
        ? 0.46 * this.privacyClose
        : this.chinAmt > 0.22
          ? 0.58
          : petActive
            ? 0.46
            : dizzy > 0.15
              ? 0.42 * dizzy
              : this.kneadAmt > 0.25
                ? 0.36
                : 0,
    );
    this.blushMat.opacity += (blushGoal - this.blushMat.opacity) * approach(8, dt);
    if (this.blushMat.opacity < 0.004 && blushGoal === 0) this.blushMat.opacity = 0;
    const showBlush = this.blushMat.opacity > 0.004;

    if (!this.privacyMode && !scruffWanted && !dizzyActive) {
      if (this.treatPhase === 'licking') {
        catAudio.setPurrIntensity(0.76, 'normal');
      } else if (this.chinAmt > 0.25) {
        catAudio.setPurrIntensity(this.chinAmt, 'chin');
      } else if (petActive) {
        catAudio.setPurrIntensity(0.85, 'normal');
      } else if (this.kneadAmt > 0.25) {
        catAudio.setPurrIntensity(this.kneadAmt * 0.72, 'knead');
      } else {
        catAudio.setPurrIntensity(0);
      }
    } else {
      catAudio.setPurrIntensity(0);
    }

    const pal = this.currentPalette;
    const sparkleBoost = Math.max(curious, scruff * 0.75, this.boopCrossEye * 0.65);
    const is3DStyle = this.renderStyle === '3d';
    const shineAmt = pal?.eyeCatchlight
      ? clamp((pal.isDarkFur && is3DStyle ? 0.88 : 1.02) + sparkleBoost * 0.25, 0.80, 1.26)
      : is3DStyle
        ? clamp(0.80 + sparkleBoost * 0.42, 0.80, 1.26)
        : Math.min(1.16, sparkleBoost * 1.25);

    for (const e of this.eyes) {
      e.blush.visible = showBlush;
      e.mesh.visible = showOpenEye;
      e.closedArc.visible = !hideEyesUnderMask && (isSleepOrPrivacy || isBlinkClosed);
      e.happyArc.visible = !hideEyesUnderMask && isHappyArc;
      e.squintSlit.visible = !hideEyesUnderMask && isPetSquint;

      if (showOpenEye) {
        const lidCurtain = dizzy > 0.05 ? 0 : clamp(Math.max(blinkClose, dozeClose * 0.78, Math.min(0.88, this.privacyClose * 1.85)), 0, 1);
        const eScale = this.currentContour.eyeScale;
        const eAspect = this.currentContour.eyeAspect;
        const irisRx = this.isCapybara
          ? 0.056 * (1 + curious * 0.08 + scruff * 0.10 + dizzy * 0.08)
          : this.isCaodiniu
            ? 0.120 * (1 + curious * 0.06 + scruff * 0.09 + dizzy * 0.06)
            : 0.156 * eScale * (1 + curious * 0.06 + scruff * 0.09 + dizzy * 0.05);
        // Keep iris round for cats; chill bean-slit for Capybara; brooding almond for 草地牛!
        const irisRy = this.isCapybara
          ? Math.max(0.015, 0.024 * (1 + curious * 0.16 + scruff * 0.18 + dizzy * 0.25) * (1 - lidCurtain * 0.48))
          : this.isCaodiniu
            ? Math.max(0.020, 0.052 * (1 + curious * 0.08 + scruff * 0.12 + dizzy * 0.08) * (1 - lidCurtain * 0.22))
            : Math.max(0.048, 0.138 * eScale * eAspect * (1 + curious * 0.09 + scruff * 0.13 + dizzy * 0.08) * (1 - lidCurtain * 0.16));

        const boopShrink = 1 - this.boopCrossEye * 0.26;
        const pMul = this.currentContour.pupilScale * eScale;
        const pShape = this.currentContour.pupilShape;
        let pRx: number;
        let pRy: number;
        if (pShape === 'round') {
          const rP = (0.076 + curious * 0.036 + scruff * 0.030 + this.excite * 0.006) * pMul * (1 - cross * 0.24) * boopShrink;
          pRx = clamp(rP, 0.028, irisRx - 0.016);
          pRy = clamp(rP, 0.028, irisRy - 0.008);
        } else if (pShape === 'slit') {
          pRx = clamp(
            (0.030 + curious * 0.048 + scruff * 0.040 + this.excite * 0.004) * pMul * (1 - cross * 0.35) * boopShrink,
            0.016,
            irisRx - 0.018,
          );
          pRy = clamp(
            (0.104 + curious * 0.016 + scruff * 0.018) * pMul * eAspect * boopShrink,
            0.036,
            irisRy - 0.006,
          );
        } else if (pShape === 'dot') {
          const rDot = (0.040 + curious * 0.018 + scruff * 0.016) * pMul * boopShrink;
          pRx = clamp(rDot, 0.018, irisRx - 0.018);
          pRy = clamp(rDot, 0.018, irisRy - 0.008);
        } else {
          pRx = clamp(
            (0.064 + curious * 0.048 + scruff * 0.036 + this.excite * 0.008) * pMul * (1 - cross * 0.32) * boopShrink,
            0.026,
            irisRx - 0.018,
          );
          pRy = clamp(
            (0.094 + curious * 0.020 + scruff * 0.022) * pMul * eAspect * (1 - cross * 0.08) * boopShrink,
            0.034,
            irisRy - 0.008,
          );
        }

        const maxTx = Math.max(0.020, irisRx - pRx - 0.012);
        const maxTy = Math.max(0.014, irisRy - pRy - 0.008);
        // Cross-eyed convergence on nose boop: left eye (s=-1) pulls +X right, right eye (s=+1) pulls -X left!
        const gazeXBase = this.isCaodiniu ? clamp(gazeX + this.cowGlareGazeX, -1, 1) : gazeX;
        const gazeXEff = mix(gazeXBase, -e.s * 1.0, this.boopCrossEye);
        const gazeYEff = mix(gazeY, -0.50, this.boopCrossEye);
        const px = clamp(gazeXEff * maxTx, -maxTx, maxTx);
        const py = clamp(gazeYEff * maxTy, -maxTy, maxTy);

        (e.mat.uniforms.uScale.value as THREE.Vector2).set(irisRx / this.eyePatchRx, irisRy / this.eyePatchRy);
        e.mat.uniforms.uTilt.value = this.isCapybara
          ? e.s * (0.14 - this.currentContour.eyeTilt)
          : this.isCaodiniu
            ? 0
            : e.s * -((0.06 + 0.06 * (typingActive ? 1 : 0)) * (1 - scruff * 0.8) + this.currentContour.eyeTilt);
        (e.mat.uniforms.uPupilCenter.value as THREE.Vector2).set(px / irisRx + this.skitLook * 0.38, py / irisRy);
        (e.mat.uniforms.uPupilRad.value as THREE.Vector2).set(pRx / irisRx, pRy / irisRy);
        e.mat.uniforms.uCross.value =
          dizzy > 0.2
            ? 0
            : Math.max(
                cross,
                this.tailGlanceAmt * 0.42,
                this.treatImpatientAmt * 0.62,
                this.isCaodiniu ? Math.max(this.cowSighFurrow * 0.55, this.cowGlareFurrow * 0.65) : 0,
              );
        e.mat.uniforms.uBlink.value = lidCurtain;
        e.mat.uniforms.uCurious.value = Math.max(curious, scruff * 0.55);
        e.mat.uniforms.uDizzy.value = dizzy;
        e.mat.uniforms.uDizzyPhase.value = this.dizzyPhase;
        e.mat.uniforms.uShineAmt.value = shineAmt;
      }
    }

    // 8) Graceful 3D KuroCat Tail (sway, sleep curl, stretch high curve, scruff dangle, tail poke recoil, tail key patting, 3-beat grumpy desk-thump)
    let targetThumpLift = 0;
    let targetThumpLash = 0;
    if (cross > 0.08 && this.tailTap.reach < 0.25 && !this.isCapybara && !this.isCaodiniu) {
      const prev = this.thumpPhase;
      this.thumpPhase += dt * 2.55;
      const beat = Math.floor(this.thumpPhase);
      const u = this.thumpPhase - beat;
      const restBeat = beat % 4 === 3;
      if (!restBeat) {
        targetThumpLift = u < 0.58 ? smoothstep(0, 0.58, u) : u < 0.72 ? 1 - ((u - 0.58) / 0.14) ** 2 : 0;
      }
      targetThumpLash = Math.sin(this.thumpPhase * Math.PI * 0.5);
      const slamAt = beat + 0.72;
      if (!restBeat && this.isCross && prev < slamAt && this.thumpPhase >= slamAt) {
        this.spawnSlamFx();
      }
    }
    this.thumpLift += (targetThumpLift - this.thumpLift) * approach(38, dt);
    this.thumpLash += (targetThumpLash - this.thumpLash) * approach(18, dt);

    const treatTailBoost = this.treatActive ? (this.treatPhase === 'licking' ? 2.1 : 1.75) : 0;
    const swayRate = (mix(1.0, 2.5, this.excite) + treatTailBoost) * (1 - 0.75 * this.sleepAmt);
    this.tailPhase = (this.tailPhase + dt * swayRate) % (Math.PI * 200);
    const tailSway =
      (1 - 0.7 * this.sleepAmt) * (1 + 0.42 * curious + (this.treatActive ? 0.55 : 0)) +
      (act && act.kind === 'tail' ? 1.35 * actEnv : 0);

    const attached = this.tmpTailAttached;
    const loose = this.tmpTailLoose;
    const tmpTail = this.tmpTailScratch;
    this.catRoot.updateMatrixWorld(false);
    for (let i = 0; i < this.tailRestPts.length; i++) {
      const w = i / (this.tailRestPts.length - 1);
      const pt = this.tailCurve.points[i].lerpVectors(this.tailRestPts[i], this.tailSleepPts[i], this.sleepAmt);
      if (this.sleepAmt > 0.01 && this.piggyBankAmt > 0.01 && i >= 1 && i <= 3) {
        const tuck = this.sleepAmt * this.piggyBankAmt;
        if (i === 1) {
          pt.x -= 0.10 * tuck;
        } else if (i === 2) {
          pt.x -= 0.24 * tuck;
          pt.z -= 0.04 * tuck;
        } else {
          pt.x -= 0.18 * tuck;
          pt.z -= 0.04 * tuck;
        }
      }
      if (this.stretchAmt > 0.01) {
        tmpTail.copy(this.tailStretchPts[i]);
        tmpTail.x += Math.sin(t * 18) * 0.05 * w * this.stretchAmt;
        pt.lerp(tmpTail, this.stretchAmt);
      }
      if (scruff > 0.01) {
        tmpTail.copy(this.tailScruffPts[i]);
        tmpTail.x += this.scruffSwing * 0.48 * w * scruff;
        pt.lerp(tmpTail, scruff);
      }
      if (this.tailRecoil > 0.01) {
        pt.lerp(this.tailRecoilPts[i], Math.min(1, this.tailRecoil));
      }
      if (cross > 0.01) {
        tmpTail.copy(this.tailThumpPts[i]);
        tmpTail.y += this.thumpLift * 1.02 * w ** 1.4;
        tmpTail.x -= this.thumpLift * 0.18 * w ** 2;
        tmpTail.z += this.thumpLash * 0.34 * w ** 1.5;
        pt.lerp(tmpTail, cross);
      }
      const waveX =
        Math.sin(this.tailPhase * 1.5 - w * 2.4) * 0.048 * w +
        Math.sin(this.tailPhase * 3.1 - w * 4.2) * 0.016 * w * w;
      const waveY =
        Math.sin(this.tailPhase * 1.25 - w * 2.8) * 0.050 * w * w +
        Math.cos(this.tailPhase * 2.4 - w * 3.6) * 0.012 * w * w;
      pt.x += waveX * tailSway;
      pt.y += waveY * tailSway;
      this.attachLocal(pt, attached);
      loose.copy(pt).add(this.catRoot.position);
      pt.lerpVectors(attached, loose, smoothstep(0.1, 0.7, w));
    }

    // 9) Compute Plan A Gamepad 3-limb targets (Left Paw + Right Paw + Signature Cat Tail 3rd hand!)
    let gpTailActive = false;
    if (gamepadHolding) {
      const gpRes = this.desk.gamepadLimbTargets(this.tmpGpL, this.tmpGpR, this.tmpGpTail);
      gpTailActive = gpRes.tailActive;
      if (gpTailActive) {
        if (!this.gpTailHasPos) {
          this.gpTailTipSmooth.copy(this.tmpGpTail);
          this.gpTailHasPos = true;
        } else {
          this.gpTailTipSmooth.lerp(this.tmpGpTail, approach(26, dt));
        }
      }
    } else {
      this.gpTailHasPos = false;
    }
    this.gpTailReach += ((gpTailActive ? 1 : 0) - this.gpTailReach) * approach(gpTailActive ? 22 : 9, dt);
    if (this.gpTailReach < 0.004 && !gpTailActive) {
      this.gpTailReach = 0;
      this.gpTailHasPos = false;
    }

    if (this.gpTailReach > 0.01 && this.gpTailHasPos) {
      const tipWorld = this.gpTailTipSmooth;
      const root = this.tailCurve.points[0];
      const isFrontEdge = tipWorld.z > this.homePos.z + 1.24;
      const swingOutX = Math.max(root.x + 0.44, tipWorld.x + 0.44, 0.84);
      const midZ = isFrontEdge ? Math.max(tipWorld.z - 0.14, 1.05) : Math.max(tipWorld.z - 0.06, 0.78);
      const archY = isFrontEdge ? Math.max(0.30, tipWorld.y + 0.16) : Math.max(0.48, tipWorld.y + 0.28);
      this.tmpTailPath[0].set(root.x + 0.42, 0.26, mix(root.z, midZ, 0.42));
      this.tmpTailPath[1].set(swingOutX, isFrontEdge ? 0.28 : 0.38, mix(root.z, midZ, 0.85));
      this.tmpTailPath[2].set(
        mix(swingOutX, tipWorld.x, 0.42),
        archY,
        isFrontEdge ? tipWorld.z + 0.14 : tipWorld.z + 0.06,
      );
      this.tmpTailPath[3].set(
        mix(swingOutX, tipWorld.x, 0.78),
        isFrontEdge ? tipWorld.y + 0.10 : tipWorld.y + 0.18,
        tipWorld.z + 0.04,
      );
      for (let i = 1; i < this.tailCurve.points.length; i++) {
        const dst = i - 1 < 4 ? this.tmpTailPath[i - 1] : tipWorld;
        this.tailCurve.points[i].lerp(dst, this.gpTailReach);
      }
    } else if (this.tailTap.reach > 0.01 && this.tailTap.keyId) {
      const tipWorld = this.desk.keyTopWorld(this.tailTap.keyId, this.tailTap.tip);
      tipWorld.y += this.tailTap.hover + 0.045;
      const root = this.tailCurve.points[0];
      this.tmpTailPath[0].set(root.x + 0.36, 0.28, root.z + 0.22);
      this.tmpTailPath[1].set(tipWorld.x + 0.36, 0.30, mix(root.z, tipWorld.z, 0.52));
      this.tmpTailPath[2].set(tipWorld.x + 0.26, 0.32, tipWorld.z - 0.06);
      this.tmpTailPath[3].set(tipWorld.x + 0.12, mix(0.32, tipWorld.y + 0.02, 0.5), tipWorld.z + 0.02);
      for (let i = 1; i < this.tailCurve.points.length; i++) {
        const dst = i - 1 < 4 ? this.tmpTailPath[i - 1] : tipWorld;
        this.tailCurve.points[i].lerp(dst, this.tailTap.reach);
      }
    }

    const tailActive = this.tailTap.down || t - this.tailTap.landAt < 0.28;
    this.tailTap.reach += ((tailActive ? 1 : 0) - this.tailTap.reach) * approach(tailActive ? 24 : 9, dt);
    const tailHoverTarget = this.tailTap.down ? 0 : 0.095;
    this.tailTap.hover += (tailHoverTarget - this.tailTap.hover) * approach(34, dt);

    if (this.isCaodiniu) {
      // 1:1 Reference: ALWAYS tuck the small dark-charcoal calf tail neatly behind lower center back (zero stray cat tail during typing!)
      const wagX = Math.sin(t * 2.2) * 0.032;
      for (let i = 0; i < this.tailCurve.points.length; i++) {
        const u = i / Math.max(1, this.tailCurve.points.length - 1);
        this.tmpV1.set(wagX * u, 0.19 - 0.08 * u, -0.46 - 0.12 * u);
        this.attachLocal(this.tmpV1, this.tailCurve.points[i]);
      }
    }

    const fluffyMul = this.tailFluffy ? 1.38 : 1.0;
    const showTail = peek < 0.50 && !this.isCapybara;
    this.tailLimb.fill.mesh.visible = showTail;
    for (const c of this.tailLimb.caps) c.visible = showTail;
    if (showTail) {
      this.tailLimb.update(
        (u, out) => this.tailCurve.getPoint(u, out),
        (u) => {
          if (this.isCaodiniu) {
            // 1:1 Reference short plush dark-espresso cow tail puff!
            return mix(0.046, 0.064, smoothstep(0.0, 0.72, u)) * (1 - 0.35 * smoothstep(0.75, 1.0, u));
          }
          // Velvety plush feline tail plume: gentle base taper -> soft plush fullness near tip -> rounded end
          const baseTaper = mix(0.072, 0.056, u);
          const plumeSwell = 1 + (this.tailFluffy ? 0.24 : 0.11) * Math.sin(smoothstep(0.32, 0.96, u) * Math.PI);
          const waist = 1 - 0.08 * Math.sin(clamp(u / 0.55, 0, 1) * Math.PI);
          const tipRound = 1 - 0.14 * smoothstep(0.86, 1.0, u);
          return baseTaper * fluffyMul * plumeSwell * waist * tipRound;
        },
      );
    }

    // 9) Sleek Unified KuroCat Arms + Cozy Tucked Idle Belly Paws + Privacy Eye-Cover / Gamepad / Scruff / Edge-Peek Grip / Groom / Stretch / Knead / Knitting!
    this.headMount.updateMatrixWorld(false);
    const privacyCover = smoothstep(0.05, 0.92, this.privacyClose) * peekCalm;
    const coffeeVisibleForKnit = this.coffeeCupAmt > 0.05 && this.desk.isCoffeeCupVisible();
    const knitPose =
      this.knitAmt > 0.004 || this.knittingProps3d
        ? computeKnittingPoseTargets(this.homePos, this.knitPhase, {
            coffeeCupVisible: coffeeVisibleForKnit,
          })
        : null;
    const updatePaw = (paw: PawTrack3D, isLeft: boolean) => {
      const activeForPrivacy = this.privacyClose > 0.05 && peek < 0.25;
      const activeForTreat =
        !activeForPrivacy &&
        scruff < 0.12 &&
        peek < 0.25 &&
        this.treatActive &&
        (this.treatPhase === 'licking' ||
          this.treatPhase === 'impatient' ||
          this.treatPhase === 'approach' ||
          this.treatPhase === 'tracking');
      const activeForMouse =
        !activeForPrivacy && !activeForTreat && !gamepadHolding && isLeft && mousing && scruff < 0.12 && peek < 0.25;
      const activeForKey =
        !activeForPrivacy &&
        !activeForTreat &&
        !gamepadHolding &&
        Boolean(paw.keyId && (paw.down || t - paw.t0 < 0.52)) &&
        !this.asleep &&
        !this.privacyMode &&
        scruff < 0.12 &&
        peek < 0.25;
      const activeForScruff = !activeForPrivacy && scruff > 0.14 && !this.privacyMode;
      const activeForPeek = !activeForPrivacy && !activeForScruff && peek > 0.22;
      const activeForGroom =
        !activeForPrivacy &&
        !activeForTreat &&
        !activeForScruff &&
        !activeForPeek &&
        !activeForKey &&
        act !== null &&
        act.kind === 'groom' &&
        ((act.side < 0 && isLeft) || (act.side > 0 && !isLeft)) &&
        this.groomAmt > 0.08;
      const activeForGamepad =
        !activeForPrivacy && !activeForTreat && !activeForScruff && !activeForPeek && !activeForGroom && gamepadHolding;
      const activeForSip =
        !activeForPrivacy &&
        !activeForTreat &&
        !activeForMouse &&
        !activeForKey &&
        !activeForScruff &&
        !activeForPeek &&
        !activeForGroom &&
        !activeForGamepad &&
        isLeft &&
        this.skitSipActive &&
        this.skitSipGrip > 0.02;
      const activeForStretch =
        !activeForPrivacy && !activeForTreat && !activeForScruff && !activeForPeek && !activeForKey && !activeForMouse && !activeForGamepad && this.stretchAmt > 0.10;
      const activeForKnead =
        !activeForPrivacy && !activeForTreat && !activeForScruff && !activeForPeek && !activeForKey && !activeForMouse && !activeForGamepad && this.kneadAmt > 0.10;
      const activeForKnit =
        !activeForPrivacy &&
        !activeForTreat &&
        !activeForMouse &&
        !activeForKey &&
        !activeForScruff &&
        !activeForPeek &&
        !activeForGroom &&
        !activeForGamepad &&
        !activeForSip &&
        !activeForStretch &&
        !activeForKnead &&
        this.knitAmt > 0.04;

      const wantTuck =
        !activeForPrivacy &&
        !activeForTreat &&
        !activeForMouse &&
        !activeForKey &&
        !activeForScruff &&
        !activeForPeek &&
        !activeForGroom &&
        !activeForGamepad &&
        !activeForSip &&
        !activeForStretch &&
        !activeForKnead &&
        !activeForKnit
          ? 1
          : 0;
      paw.tuckWeight += (wantTuck - paw.tuckWeight) * approach(wantTuck ? 6.5 : 20, dt);

      if (this.isCaodiniu) {
        // 1:1 Original 草地牛 chubby huddled "抱膝 / 抱手" resting pose wrapping around the squat round belly!
        const cowY = mix(0.26, 0.14, this.sleepAmt);
        const cowX = mix(0.15, 0.20, this.sleepAmt);
        const cowZ = mix(0.71, 0.60, this.sleepAmt);
        this.tmpPawLocal.set(paw.side * cowX, cowY, cowZ);
      } else {
        this.tmpPawLocal.set(paw.side * 0.24, 0.16 - this.sleepAmt * 0.06, 0.54);
      }
      const tuckHome = this.attachLocal(this.tmpPawLocal, this.tmpV3);

      if (activeForPrivacy) {
        // Lift both plush paws smoothly up over left & right eyes ("捂住眼睛不偷看"!)
        const eyeSpacing = this.currentContour.eyeSpacing;
        const eyeOffsetY = this.currentContour.eyeOffsetY;
        const ex = paw.side * 0.236 * eyeSpacing;
        const ey = 0.098 - eyeOffsetY * 0.085;
        const ez = this.surfaceZ(ex, ey) + 0.096;
        const shyPulse = clamp(1 - (t - this.privacyTypingAt) / 0.28, 0, 1);
        const shyBob = Math.sin(shyPulse * Math.PI) * 0.020;
        this.tmpV1.set(ex - paw.side * shyBob * 0.35, ey + shyBob, ez + shyBob * 0.25);
        this.tmpV1.applyMatrix4(this.headMount.matrixWorld);
        paw.pos.lerp(this.tmpV1, approach(20, dt));
        paw.spring.x.copy(paw.pos);
        paw.spring.v.set(0, 0, 0);
        paw.last.copy(paw.pos);
        return;
      }

      if (activeForTreat) {
        if (this.treatPhase === 'licking') {
          // Lift BOTH chubby plush paws smoothly up to hug/steady the Churu squeeze tube!
          const grip = isLeft ? this.treatGripL : this.treatGripR;
          paw.pos.lerp(grip, approach(18, dt));
          paw.spring.x.copy(paw.pos);
          paw.spring.v.set(0, 0, 0);
          paw.last.copy(paw.pos);
          return;
        }
        if (this.treatPhase === 'impatient' && ((this.treatSwatSide < 0 && isLeft) || (this.treatSwatSide > 0 && !isLeft))) {
          // Cute impatient paw bat toward the teasing Churu tip!
          const swatU = clamp(1 - (this.treatSwatUntil - t) / 0.95, 0, 1);
          const swatSwing = Math.sin(swatU * Math.PI * 2) * (1 - swatU * 0.35);
          this.tmpV1.set(
            mix(this.homePos.x + paw.side * 0.34, this.treatPos.x - paw.side * 0.04, Math.max(0, swatSwing)),
            mix(0.42, this.treatPos.y - 0.04, Math.abs(swatSwing)),
            mix(this.homePos.z + 0.62, this.treatPos.z + 0.05, Math.abs(swatSwing)),
          );
          paw.pos.lerp(this.tmpV1, approach(28, dt));
          paw.spring.x.copy(paw.pos);
          paw.spring.v.set(0, 0, 0);
          paw.last.copy(paw.pos);
          return;
        }
        // Excited alternating paw-hop anticipation while tracking/approaching the treat!
        const hopPhase = this.treatPawBouncePhase + (isLeft ? 0 : Math.PI);
        const hop = Math.max(0, Math.sin(hopPhase));
        const reachBias = this.treatPhase === 'approach' ? 0.14 : 0.07;
        this.tmpV1.set(
          this.homePos.x + paw.side * 0.30,
          0.24 + hop * reachBias,
          this.homePos.z + 0.68 + (this.treatPhase === 'approach' ? 0.08 : 0),
        );
        paw.pos.copy(paw.spring.step(this.tmpV1, dt));
        paw.last.copy(paw.pos);
        return;
      }

      if (activeForGamepad) {
        const gpTarget = isLeft ? this.tmpGpL : this.tmpGpR;
        // Snappy exponential tracking keeps paws physically glued to tilted thumbsticks & rapid ABXY combos
        paw.pos.lerp(gpTarget, approach(32, dt));
        paw.spring.x.copy(paw.pos);
        paw.spring.v.set(0, 0, 0);
        paw.last.copy(paw.pos);
        return;
      }

      if (activeForSip) {
        // Sip skit: cradle the outside handle/wall snugly with palm inward & rapid zero-lag tracking
        this.desk.getCoffeeCupGripWorld(this.tmpSipPawTarget, this.tmpSipNormal, 0.044);
        const gripRate = mix(18, 42, this.skitSip);
        paw.pos.lerp(this.tmpSipPawTarget, approach(gripRate, dt));
        paw.spring.x.copy(paw.pos);
        paw.spring.v.set(0, 0, 0);
        paw.last.copy(paw.pos);
        return;
      }

      if (activeForScruff) {
        // Keep front paws short, plush, and tucked naturally in front of the chest while scruffed
        // (body root already swings as a pendulum; clamped local sway prevents arms stretching like noodles!)
        const sway = scruffSwingClamped * 0.045 + Math.sin(t * 5.2 + paw.side * 0.7) * 0.020;
        const bobY = Math.abs(scruffSwingClamped) * 0.016 + Math.cos(t * 4.6 + paw.side) * 0.012;
        this.tmpPawLocal.set(paw.side * 0.31 + sway, 0.46 - scruff * 0.06 + bobY, 0.60);
        const dangleWorld = this.attachLocal(this.tmpPawLocal, this.tmpV1);
        paw.pos.copy(paw.spring.step(dangleWorld, dt));
        paw.last.copy(paw.pos);
        return;
      }

      if (activeForPeek) {
        // Two cute chubby paws gripping flush into EACH paw's exact perspective viewport border
        // (eliminating the 24.5° camera elevation Z-depth gap on both left & right edges across all scales/layouts!).
        const isUpper = this.peekVisualEdge === 'left' ? paw.side < 0 : paw.side > 0;
        const bob = Math.sin(t * 2.4 + (isUpper ? 0 : Math.PI)) * 0.008;
        const pawY = peekHeadY + (isUpper ? 0.64 : -0.55) + bob;
        const pawZ = peekZPlane + 0.34;
        const pawEdgeX = this.frustumEdgeX(peekEdgeSign, pawY, pawZ);
        // Paw back extends 0.142 * 0.48 = 0.068 outward (> 0.055 inset) AND horizontal wrist extends
        // 0.34 past the bezel so ZERO sliver of desktop wallpaper can ever show between paw and screen border.
        const pawInset = 0.055;
        this.tmpV1.set(pawEdgeX + peekInwardDir * pawInset, pawY, pawZ);
        paw.pos.copy(paw.spring.step(this.tmpV1, dt));
        paw.last.copy(paw.pos);
        return;
      }

      if (activeForGroom && act) {
        const s = paw.side;
        if (actU < 0.44) {
          const beat = actU > 0.12 ? Math.sin((((actU - 0.12) / 0.32) * 2 % 1) * Math.PI) : 0;
          this.tmpV1.set(s * 0.16, -0.11 + beat * 0.06, 0.56);
        } else {
          const wp = Math.min(1.999, ((actU - 0.44) / 0.40) * 2);
          const frac = wp % 1;
          if (frac < 0.35) {
            const u = frac / 0.35;
            this.tmpV1.set(s * mix(0.16, 0.44, u), mix(-0.10, 0.36, u), mix(0.56, 0.38, u));
          } else {
            const u = (frac - 0.35) / 0.65;
            this.tmpV1.set(s * mix(0.44, 0.24, u), mix(0.36, -0.06, u), mix(0.38, 0.56, u));
          }
        }
        this.tmpV1.applyMatrix4(this.headMount.matrixWorld);
        paw.pos.copy(paw.spring.step(this.tmpV1, dt));
        paw.last.copy(paw.pos);
        return;
      }

      if (activeForStretch) {
        const r = this.stretchAmt;
        this.tmpV1.set(
          this.homePos.x + paw.side * (0.28 + r * 0.26),
          0.18 + (1 - r) * 0.06,
          this.homePos.z + 0.54 + r * 0.62,
        );
        paw.pos.copy(paw.spring.step(this.tmpV1, dt));
        paw.last.copy(paw.pos);
        return;
      }

      if (activeForKnead) {
        const phase = this.kneadPhase + (isLeft ? 0 : Math.PI);
        const lift = Math.max(0, Math.sin(phase));
        const press = Math.max(0, -Math.sin(phase));
        const figX = Math.cos(phase * 0.5) * 0.026 * this.kneadAmt;
        const figZ = Math.cos(phase) * 0.032 * this.kneadAmt;
        this.tmpV1.set(
          this.homePos.x + paw.side * 0.30 + figX,
          0.19 + lift * 0.145 - press * 0.034,
          this.homePos.z + 0.86 + figZ,
        );
        paw.pos.copy(paw.spring.step(this.tmpV1, dt));
        paw.last.copy(paw.pos);
        return;
      }

      if (activeForKnit && knitPose) {
        // Lift BOTH paws in front of the chest above the keyboard and animate authentic knitting stitch motion!
        const kp = isLeft ? knitPose.pawL : knitPose.pawR;
        const liftEase = smoothstep(0.04, 0.92, this.knitAmt);
        this.tmpV1.set(
          mix(tuckHome.x, kp.x, liftEase),
          mix(tuckHome.y, kp.y, liftEase),
          mix(tuckHome.z, kp.z, liftEase),
        );
        paw.pos.lerp(this.tmpV1, approach(18, dt));
        paw.spring.x.copy(paw.pos);
        paw.spring.v.set(0, 0, 0);
        paw.last.copy(paw.pos);
        return;
      }

      if (activeForMouse) {
        const mt = this.desk.mouseTopWorld(this.tmpV1);
        paw.pos.copy(paw.spring.step(mt, dt));
        paw.last.copy(paw.pos);
        return;
      }
      if (activeForKey && paw.keyId) {
        const kt = this.desk.keyTopWorld(paw.keyId, this.tmpV1);
        if (paw.down) {
          const u = clamp((t - paw.t0) / paw.dur, 0, 1);
          const strikeT = u < 0.22 ? 0 : easeInOutCubic((u - 0.22) / 0.78);
          const antY = Math.sin(clamp(u / 0.22, 0, 1) * Math.PI) * 0.07 + anticipatePop(u, 0.22, 0.10) * 0.02 * (1 - u);
          const arcY = u >= 0.22 ? Math.sin(((u - 0.22) / 0.78) * Math.PI) * 0.23 : 0;
          paw.pos.lerpVectors(paw.from, kt, strikeT);
          paw.pos.y += Math.max(0, antY) + arcY;
          paw.spring.x.copy(paw.pos);
          paw.spring.v.set(0, 0, 0);
        } else {
          const hover = this.tmpV2.set(kt.x, kt.y + 0.14, kt.z - 0.05);
          paw.pos.copy(paw.spring.step(hover, dt));
        }
        paw.last.copy(paw.pos);
        return;
      }

      // Smoothly tuck sleek paws onto front tummy above the keyboard when calm/idle!
      paw.pos.copy(paw.spring.step(tuckHome, dt));
      paw.last.copy(paw.pos);
    };
    updatePaw(this.paws.L, true);
    updatePaw(this.paws.R, false);

    const scruffBlend = scruff * peekCalm;
    const pawSq = this.director.stepPawSquash(dt);
    for (const arm of this.arms) {
      const pawTrack = arm.s < 0 ? this.paws.L : this.paws.R;
      const sipArm = arm.s < 0 && this.skitSipActive ? this.skitSipGrip : 0;
      const knitArm =
        smoothstep(0.06, 0.88, this.knitAmt) *
        (1 - privacyCover) *
        (1 - sipArm) *
        (1 - scruffBlend) *
        peekCalm;
      this.attachLocal(arm.shoulderLocal, arm.shoulder);
      arm.shoulder.y += breath.shoulderLift * peekCalm * (1 - scruffBlend * 0.85);
      if (sipArm > 0.004) {
        // Tuck the shoulder root slightly inward/higher into the torso contour so no cylinder lip protrudes
        arm.shoulder.x += 0.085 * sipArm;
        arm.shoulder.y += 0.065 * sipArm;
        arm.shoulder.z -= 0.035 * sipArm;
      }
      arm.hand.copy(pawTrack.pos);

      const tuck = pawTrack.tuckWeight;
      const onMouse = arm.s < 0 && mousing;
      const reach = arm.shoulder.distanceTo(arm.hand);
      const flareScale = (1 - tuck * 0.85) * (1 - scruffBlend * 0.86);
      const lift =
        mix(0.24, 0.06, clamp((reach - 0.85) / 0.85, 0, 1)) *
        (1 - tuck * 0.65) *
        (1 - scruffBlend * 0.85) *
        peekCalm;

      this.tmpArmOff.set(
        arm.s * (onMouse ? 0.09 : mix(0.14 * flareScale, 0.20, privacyCover)) * peekCalm,
        ((-0.06 - 0.05 * scruffBlend) * (1 - privacyCover) - 0.04 * privacyCover) * peekCalm +
          lift * 0.32 * (1 - privacyCover),
        (mix(mix(0.18, 0.02, tuck) * (1 - scruffBlend * 0.65) + 0.05 * scruffBlend, 0.14, privacyCover)) *
          peekCalm,
      );
      arm.c1.copy(arm.shoulder).lerp(arm.hand, 0.36).add(this.tmpArmOff);

      this.tmpArmOff.set(
        arm.s * (onMouse ? 0.05 : mix(0.05 * (1 - tuck) * (1 - scruffBlend * 0.85), 0.10, privacyCover)) * peekCalm,
        (lift * 0.85 - 0.02 * scruffBlend) * (1 - privacyCover) * peekCalm - 0.07 * privacyCover * peekCalm,
        (mix(mix(0.12, 0.02, tuck) * (1 - scruffBlend * 0.65) + 0.03 * scruffBlend, 0.06, privacyCover)) *
          peekCalm,
      );
      arm.c2.copy(arm.shoulder).lerp(arm.hand, 0.72).add(this.tmpArmOff);

      const cowIdleStance = this.isCaodiniu
        ? tuck *
          (1 - privacyCover) *
          (1 - sipArm) *
          (1 - knitArm) *
          (1 - scruffBlend) *
          peekCalm
        : 0;
      if (cowIdleStance > 0.004) {
        // Chubby huddled "抱手/抱膝" wrap emerging cleanly from the rounded side silhouette (ZERO pointy front-belly seam!)
        this.tmpV1.set(arm.s * 0.76, 0.42, 0.36);
        this.attachLocal(this.tmpV1, this.tmpV2);
        arm.c1.lerp(this.tmpV2, cowIdleStance);
        this.tmpV1.set(arm.s * 0.46, 0.27, 0.68);
        this.attachLocal(this.tmpV1, this.tmpV2);
        arm.c2.lerp(this.tmpV2, cowIdleStance);
      }

      if (knitArm > 0.004) {
        // Soft, rounded elbow bend reaching forward toward the crossed bamboo knitting needles
        this.tmpArmOff.set(arm.s * 0.14, -0.07, 0.12);
        this.tmpV1.copy(arm.shoulder).lerp(arm.hand, 0.38).add(this.tmpArmOff);
        arm.c1.lerp(this.tmpV1, knitArm);

        this.tmpArmOff.set(arm.s * 0.06, -0.03, 0.06);
        this.tmpV2.copy(arm.shoulder).lerp(arm.hand, 0.72).add(this.tmpArmOff);
        arm.c2.lerp(this.tmpV2, knitArm);
      }

      if (sipArm > 0.004) {
        // Compute natural continuous wrist orientation & align forearm c2/wristEnd tangentially along -Z wrist axis
        this.tmpPawQuatPriv.setFromEuler(
          this.tmpPawEuler.set(
            mix(0.32, -0.22, this.skitSip) - 0.14 * this.skitSipTilt,
            mix(0.38, 0.56, this.skitSip),
            mix(Math.PI * 0.30, Math.PI * 0.36, this.skitSip),
          ),
        );
        this.tmpSipWristDir.set(0, 0, -1).applyQuaternion(this.tmpPawQuatPriv);
        this.tmpSipWristEnd.copy(arm.hand).addScaledVector(this.tmpSipWristDir, 0.062);

        this.tmpArmOff.set(-0.075, mix(0.06, -0.09, this.skitSip), 0.055);
        this.tmpV1.copy(arm.shoulder).lerp(this.tmpSipWristEnd, 0.42).add(this.tmpArmOff);
        arm.c1.lerp(this.tmpV1, sipArm);

        this.tmpV2.copy(this.tmpSipWristEnd).addScaledVector(this.tmpSipWristDir, 0.17);
        arm.c2.lerp(this.tmpV2, sipArm);
      }

      if (peek > 0.004) {
        // Route the wrist horizontally straight from behind the monitor bezel into the paw so the bezel
        // cleanly slices the plump wrist at full thickness with zero diagonal notch or floating gap.
        const armEdgeX = this.frustumEdgeX(peekEdgeSign, arm.hand.y, arm.hand.z);
        this.tmpPeekC1.set(armEdgeX + peekEdgeSign * 0.34, arm.hand.y, arm.hand.z - 0.02);
        this.tmpPeekC2.set(armEdgeX + peekEdgeSign * 0.12, arm.hand.y, arm.hand.z);
        arm.c1.lerp(this.tmpPeekC1, peek);
        arm.c2.lerp(this.tmpPeekC2, peek);
      }

      // Terminate forearm seamlessly at the lower wrist edge (privacy) or collinear wrist cuff (sip)
      const baseWristX = arm.hand.x + arm.s * 0.015 * privacyCover;
      const baseWristY = arm.hand.y - 0.055 * privacyCover;
      const baseWristZ = arm.hand.z - 0.025 * privacyCover;
      const wristEndX = sipArm > 0.004 ? mix(baseWristX, this.tmpSipWristEnd.x, sipArm) : baseWristX;
      const wristEndY = sipArm > 0.004 ? mix(baseWristY, this.tmpSipWristEnd.y, sipArm) : baseWristY;
      const wristEndZ = sipArm > 0.004 ? mix(baseWristZ, this.tmpSipWristEnd.z, sipArm) : baseWristZ;

      const capyPawBoost = this.isCapybara ? 1.08 : this.isCaodiniu ? 1.02 : 1.0;
      arm.limb.update(
        (u, out) => {
          const m = 1 - u;
          const m2 = m * m;
          const u2 = u * u;
          out.set(
            m2 * m * arm.shoulder.x + 3 * m2 * u * arm.c1.x + 3 * m * u2 * arm.c2.x + u2 * u * wristEndX,
            m2 * m * arm.shoulder.y + 3 * m2 * u * arm.c1.y + 3 * m * u2 * arm.c2.y + u2 * u * wristEndY,
            m2 * m * arm.shoulder.z + 3 * m2 * u * arm.c1.z + 3 * m * u2 * arm.c2.z + u2 * u * wristEndZ,
          );
        },
        // Cute chubby plush kitten arms (and plump baby-calf arms for 草地牛!)
        (u) =>
          (this.isCapybara
            ? mix(0.148, mix(0.094, 0.102, peek), smoothstep(0.0, 0.82, u)) *
              mix(1.0, 0.84, tuck * (1 - u * 0.4))
            : this.isCaodiniu
              ? mix(0.142, mix(0.098, 0.102, peek), smoothstep(0.0, 0.84, u))
              : mix(0.118, mix(0.082, 0.094, peek), smoothstep(0.0, 0.88, u)) *
                mix(1.0, 0.76, tuck * (1 - u * 0.4))) *
          mix(1.0, 0.88, scruffBlend * (1 - u * 0.35)) *
          mix(1.0, 0.90, sipArm * smoothstep(0.35, 1.0, u)) *
          mix(1.0, 0.96, peek),
      );

      // Soft sculpted plush paw resting cleanly right behind top edge of keyboard when calm,
      // lifted upright covering both eyes in privacy mode, drooping when scruffed, gripping screen border, cradling mug, or holding knitting needles!
      const pawScale = (this.isCaodiniu ? 1.0 : mix(1.0, 0.94, tuck)) * capyPawBoost;
      const sq = (arm.s < 0 ? pawSq.l : pawSq.r) * peekCalm * (1 - privacyCover) * (1 - sipArm) * (1 - knitArm);
      const sqXz = 1 + sq * 0.24;
      const sqY = Math.max(0.58, 1 - sq * 0.30);
      arm.paw.position.set(
        arm.hand.x,
        arm.hand.y - 0.010 * peekCalm * (1 - privacyCover) * (1 - sipArm) * (1 - knitArm) + 0.028 * privacyCover,
        arm.hand.z + 0.014 * peekCalm * (1 - privacyCover) * (1 - sipArm) * (1 - knitArm) + 0.024 * privacyCover,
      );
      arm.paw.scale.set(
        mix(mix(mix(mix(0.126, 0.114, scruffBlend), 0.102, peek), 0.168, privacyCover), 0.120, sipArm) *
          pawScale *
          sqXz,
        mix(mix(mix(mix(this.isCaodiniu ? 0.094 : 0.080, 0.094, scruffBlend), 0.142, peek), 0.084, privacyCover), 0.074, sipArm) *
          pawScale *
          sqY,
        mix(mix(mix(0.118, 0.112, scruffBlend), 0.158, privacyCover), 0.118, sipArm) * pawScale * sqXz,
      );
      const baseRx = scruffBlend * 0.64 + cowIdleStance * 0.12;
      const baseRy = mix(
        Math.atan2(arm.hand.x - arm.c2.x, Math.max(0.1, arm.hand.z - arm.c2.z)) *
          0.42 *
          peekCalm *
          (1 - scruffBlend * 0.65),
        -arm.s * 0.48,
        cowIdleStance,
      );
      const baseRz =
        peek > 0.01
          ? peekEdgeSign * Math.PI * 0.5 * peek
          : baseRotZ * 0.72 * scruffBlend + cowIdleStance * arm.s * 0.12;
      if (privacyCover > 0.005 || sipArm > 0.005 || knitArm > 0.005) {
        this.tmpPawQuatBase.setFromEuler(this.tmpPawEuler.set(baseRx, baseRy, baseRz));
        if (privacyCover > 0.005) {
          // Flat palm presses backward against closed eyes (-Z), rounded furry back + toes face forward (+Z) & upward (+Y)!
          this.tmpPawQuatPriv.setFromEuler(
            this.tmpPawEuler.set(Math.PI * 0.48, -arm.s * 0.14, Math.PI + arm.s * 0.22),
          );
          arm.paw.quaternion.copy(this.tmpPawQuatBase).slerp(this.tmpPawQuatPriv, privacyCover);
        } else if (sipArm > 0.005) {
          // Rotate -Y palm inward/under against the coffee handle/wall and wrap toes naturally around front
          arm.paw.quaternion.copy(this.tmpPawQuatBase).slerp(this.tmpPawQuatPriv, sipArm);
        } else {
          // Angle both paws gently inward & tilted around the bamboo knitting needle shafts with live stitch wrist flex
          const wristFlex = arm.s > 0 ? Math.sin(this.knitPhase) * 0.22 : Math.cos(this.knitPhase) * 0.08;
          this.tmpPawQuatPriv.setFromEuler(
            this.tmpPawEuler.set(0.36 + wristFlex * 0.45, -arm.s * 0.42, arm.s * 0.34 + wristFlex),
          );
          arm.paw.quaternion.copy(this.tmpPawQuatBase).slerp(this.tmpPawQuatPriv, knitArm);
        }
      } else {
        arm.paw.rotation.set(baseRx, baseRy, baseRz);
      }

      if (this.isCapybara || this.isCaodiniu) {
        const armOcc = peekCalm * (1 - scruff * 0.75);
        this.tmpV1.copy(arm.shoulder).lerp(arm.hand, 0.52);
        this.catRoot.worldToLocal(this.tmpV1);
        (arm.s < 0 ? this.tmpArmShadowL : this.tmpArmShadowR).set(this.tmpV1.x, this.tmpV1.y, this.tmpV1.z, armOcc);
      } else {
        (arm.s < 0 ? this.tmpArmShadowL : this.tmpArmShadowR).w = 0;
      }
    }
    this.furSystem.setArmShadows(this.tmpArmShadowL, this.tmpArmShadowR);

    this.syncTreatPropTransform();
    if (this.knittingProps3d && knitPose) {
      const progress = clamp(this.knittingPersisted.totalSeconds / KNITTING_TARGET_SECONDS, 0, 1);
      this.knitStitchCenter.set(knitPose.stitchCenter.x, knitPose.stitchCenter.y, knitPose.stitchCenter.z);
      this.knitYarnHome.set(knitPose.yarnHome.x, knitPose.yarnHome.y, knitPose.yarnHome.z);
      this.knitYarnCtrl.set(knitPose.yarnCtrl.x, knitPose.yarnCtrl.y, knitPose.yarnCtrl.z);
      this.knittingProps3d.update({
        dt,
        knitAmt: this.knitAmt,
        knitPhase: this.knitPhase,
        progress,
        pawL: this.paws.L.pos,
        pawR: this.paws.R.pos,
        stitchCenter: this.knitStitchCenter,
        yarnHome: this.knitYarnHome,
        yarnCtrl: this.knitYarnCtrl,
        renderStyle: this.renderStyle,
      });
    }
    this.updateScreenEffects(dt, t, cross, dizzy);
  }

  private updateScreenEffects(dt: number, t: number, cross: number, dizzy: number): void {
    if (cross > 0.25) {
      this.angerSprite.visible = true;
      const pulse = 1 + 0.10 * Math.sin(t * 14) + (t - this.lastSlam < 0.22 ? 0.16 : 0);
      this.headMount.updateMatrixWorld(false);
      this.tmpFxPos.set(-0.52, 0.44, 0.18).applyMatrix4(this.headMount.matrixWorld);
      this.angerSprite.position.copy(this.tmpFxPos);
      this.angerSprite.scale.setScalar(0.30 * pulse * smoothstep(0.25, 0.65, cross));
    } else {
      this.angerSprite.visible = false;
    }

    if (dizzy > 0.08 && !this.privacyMode) {
      this.headMount.updateMatrixWorld(false);
      const fade = smoothstep(0.08, 0.35, dizzy);
      for (let i = 0; i < this.dizzyStars.length; i++) {
        const star = this.dizzyStars[i];
        const ang = this.dizzyStarPhase + (i * Math.PI * 2) / this.dizzyStars.length;
        const depth = 0.5 + 0.5 * Math.sin(ang);
        this.tmpFxPos
          .set(Math.cos(ang) * 0.42, 0.50 + Math.sin(ang) * 0.055, Math.sin(ang) * 0.22)
          .applyMatrix4(this.headMount.matrixWorld);
        star.visible = true;
        star.position.copy(this.tmpFxPos);
        const sc = (0.175 + depth * 0.065) * (0.65 + 0.35 * fade);
        star.scale.setScalar(sc);
        star.material.opacity = fade * (0.56 + 0.44 * depth);
        star.material.rotation = this.dizzyStarPhase * 1.4 + i;
      }
    } else {
      for (const star of this.dizzyStars) {
        star.visible = false;
      }
    }

    if (this.sleepAmt > 0.65 && !this.skitSuppressZzz && t >= this.nextZ) {
      this.nextZ = t + 1.35;
      this.headMount.updateMatrixWorld(false);
      const zPos = this.tmpFxPos.set(0.46, 0.42, 0.16).applyMatrix4(this.headMount.matrixWorld);
      this.spawnFx('z', zPos, new THREE.Vector3(0.08, 0.36, 0), 0.22, 2.3);
    }

    this.updateTransientFx(dt, t);
  }

  private updateTransientFx(dt: number, t: number): void {
    // Floating key labels and transient effects share the same lifetime for both actors.
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      const age = t - p.t0;
      const tailAge = p.upAt !== null ? t - p.upAt : 0;
      if (age > 1.2 || tailAge > 0.55) {
        this.scene.remove(p.sprite);
        p.sprite.material.dispose();
        this.popups.splice(i, 1);
        continue;
      }
      const pop = smoothstep(0, 0.12, age);
      const fade = p.upAt !== null ? 1 - smoothstep(0.18, 0.55, tailAge) : 1;
      p.sprite.position.y += dt * 0.20;
      const s = 0.72 + 0.28 * pop;
      p.sprite.scale.set(p.baseW * s, p.baseH * s, 1);
      p.sprite.material.opacity = fade;
    }

    for (let i = this.fxList.length - 1; i >= 0; i--) {
      const fx = this.fxList[i];
      const u = (t - fx.t0) / fx.dur;
      if (u >= 1) {
        this.scene.remove(fx.sprite);
        fx.sprite.material.dispose();
        this.fxList.splice(i, 1);
        continue;
      }
      fx.sprite.position.addScaledVector(fx.vel, dt);
      if (fx.kind === 'z') {
        fx.sprite.position.x = fx.baseX + Math.sin(u * Math.PI * 2.2) * 0.08 + u * 0.14;
        const sc = fx.size * (0.65 + 0.65 * u);
        fx.sprite.scale.set(sc, sc, 1);
        fx.sprite.material.opacity = smoothstep(0, 0.18, u) * (1 - smoothstep(0.62, 1, u));
      } else if (fx.kind === 'heart') {
        fx.sprite.position.x = fx.baseX + Math.sin(u * Math.PI * 2.8) * 0.09;
        const pop = smoothstep(0, 0.18, u);
        const sc = fx.size * (0.65 + 0.45 * pop) * (1 - u * 0.15);
        fx.sprite.scale.set(sc, sc, 1);
        fx.sprite.material.opacity = pop * (1 - smoothstep(0.66, 1, u));
      } else if (fx.kind === 'sparkle') {
        const pop = Math.sin(u * Math.PI);
        const sc = fx.size * (0.45 + 0.75 * pop);
        fx.sprite.scale.set(sc, sc, 1);
        fx.sprite.material.opacity = pop;
      } else if (fx.kind === 'sneeze') {
        fx.vel.multiplyScalar(1 - approach(3.5, dt));
        const sc = fx.size * (0.6 + 0.8 * u);
        fx.sprite.scale.set(sc, sc, 1);
        fx.sprite.material.opacity = (1 - u) * 0.9;
      } else if (fx.kind === 'bang') {
        const sc = fx.size * (0.55 + 0.65 * smoothstep(0, 0.4, u));
        fx.sprite.scale.set(sc, sc, 1);
        fx.sprite.material.opacity = 1 - smoothstep(0.35, 1, u);
      } else if (fx.kind === 'clash') {
        const pop = Math.sin(u * Math.PI);
        const sc = fx.size * (0.65 + 0.55 * pop);
        fx.sprite.scale.set(sc, sc, 1);
        fx.sprite.material.opacity = clamp(pop * 1.4, 0, 1);
      } else if (fx.kind === 'sweat') {
        fx.vel.y -= 1.6 * dt;
        const sc = fx.size * (0.7 + 0.35 * (1 - u));
        fx.sprite.scale.set(sc, sc, 1);
        fx.sprite.material.opacity = 1 - smoothstep(0.55, 1, u);
      } else {
        fx.vel.multiplyScalar(1 - approach(3.2, dt));
        const sc = fx.size * (0.8 + 0.9 * u);
        fx.sprite.scale.set(sc, sc, 1);
        fx.sprite.material.opacity = (1 - u) * 0.85;
      }
    }
  }
}
