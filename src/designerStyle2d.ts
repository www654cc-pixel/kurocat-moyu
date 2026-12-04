/**
 * Vinyl Designer-Toy 2D Rendering Helpers
 * Strictly Safari-13-compatible Canvas2D paths (no native ctx.roundRect).
 */

export function traceRoundedRect2D(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

export function paintToyContactShadow2D(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  alpha = 1,
): void {
  const a = Math.max(0, Math.min(1, alpha));
  if (a <= 0.01) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, ry / Math.max(1, rx));
  const grad = ctx.createRadialGradient(0, 0, rx * 0.14, 0, 0, rx);
  grad.addColorStop(0.0, `rgba(18, 14, 24, ${(0.44 * a).toFixed(3)})`);
  grad.addColorStop(0.45, `rgba(18, 14, 24, ${(0.22 * a).toFixed(3)})`);
  grad.addColorStop(0.78, `rgba(18, 14, 24, ${(0.07 * a).toFixed(3)})`);
  grad.addColorStop(1.0, 'rgba(18, 14, 24, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function paintVinylBodyShading2D(
  ctx: CanvasRenderingContext2D,
  opts: {
    hcx: number;
    hcy: number;
    neckY: number;
    baseX: number;
    baseY: number;
    headTilt: number;
    isDarkBase: boolean;
    faceTurnX?: number;
  },
): void {
  const { hcx, hcy, neckY, baseX, baseY, isDarkBase, faceTurnX = 0 } = opts;
  const shift = faceTurnX * 0.72;

  ctx.save();
  if (isDarkBase) {
    // Broad upper-left gallery softbox sheen over cranium & left cheek
    const keyDome = ctx.createRadialGradient(hcx - 24, hcy - 22, 6, hcx - 12, hcy - 4, 86);
    keyDome.addColorStop(0.0, 'rgba(124, 134, 174, 0.24)');
    keyDome.addColorStop(0.48, 'rgba(92, 102, 136, 0.08)');
    keyDome.addColorStop(1.0, 'rgba(92, 102, 136, 0.0)');
    ctx.fillStyle = keyDome;
    ctx.beginPath();
    ctx.arc(hcx - 12, hcy - 4, 86, 0, Math.PI * 2);
    ctx.fill();

    // Soft upper-right cool-pearl rim graze
    const rimGraze = ctx.createRadialGradient(hcx + 56, hcy - 8, 4, hcx + 48, hcy - 6, 46);
    rimGraze.addColorStop(0.0, 'rgba(170, 186, 224, 0.14)');
    rimGraze.addColorStop(1.0, 'rgba(170, 186, 224, 0.0)');
    ctx.fillStyle = rimGraze;
    ctx.beginPath();
    ctx.arc(hcx + 48, hcy - 6, 46, 0, Math.PI * 2);
    ctx.fill();

    // Subtle torso softbox drape
    const chestGrad = ctx.createRadialGradient(
      (hcx + baseX) * 0.5 - 22,
      (neckY + baseY) * 0.5 - 12,
      8,
      (hcx + baseX) * 0.5 - 12,
      (neckY + baseY) * 0.5,
      84,
    );
    chestGrad.addColorStop(0.0, 'rgba(116, 126, 168, 0.13)');
    chestGrad.addColorStop(1.0, 'rgba(116, 126, 168, 0.0)');
    ctx.fillStyle = chestGrad;
    ctx.beginPath();
    ctx.arc((hcx + baseX) * 0.5 - 12, (neckY + baseY) * 0.5, 84, 0, Math.PI * 2);
    ctx.fill();

    // Sculpted chibi chin-to-neck collar AO trough
    ctx.save();
    ctx.translate(hcx, neckY + 1);
    ctx.scale(1, 0.34);
    const neckAO = ctx.createRadialGradient(0, 0, 6, 0, 0, 56);
    neckAO.addColorStop(0.0, 'rgba(0, 0, 0, 0.36)');
    neckAO.addColorStop(0.65, 'rgba(0, 0, 0, 0.14)');
    neckAO.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
    ctx.fillStyle = neckAO;
    ctx.beginPath();
    ctx.arc(0, 0, 56, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Lower tabletop ambient occlusion
    const baseAO = ctx.createLinearGradient(0, baseY - 38, 0, baseY + 6);
    baseAO.addColorStop(0.0, 'rgba(0, 0, 0, 0.0)');
    baseAO.addColorStop(1.0, 'rgba(0, 0, 0, 0.38)');
    ctx.fillStyle = baseAO;
    ctx.fillRect(baseX - 96, baseY - 38, 192, 46);

    // Subtle twin vinyl peanut muzzle pillow highlights + soft chin pillow
    for (const side of [-1, 1] as const) {
      const mx = hcx + shift + side * 8.5;
      const my = hcy + 14;
      const muzGlow = ctx.createRadialGradient(mx, my, 1, mx, my, 11);
      muzGlow.addColorStop(0.0, 'rgba(124, 136, 178, 0.14)');
      muzGlow.addColorStop(1.0, 'rgba(124, 136, 178, 0.0)');
      ctx.fillStyle = muzGlow;
      ctx.beginPath();
      ctx.arc(mx, my, 11, 0, Math.PI * 2);
      ctx.fill();
    }
    const darkChinGlow = ctx.createRadialGradient(hcx + shift, hcy + 25.5, 1, hcx + shift, hcy + 25.5, 13);
    darkChinGlow.addColorStop(0.0, 'rgba(136, 148, 188, 0.10)');
    darkChinGlow.addColorStop(1.0, 'rgba(136, 148, 188, 0.0)');
    ctx.fillStyle = darkChinGlow;
    ctx.beginPath();
    ctx.arc(hcx + shift, hcy + 25.5, 13, 0, Math.PI * 2);
    ctx.fill();

    // Velvet crown silk highlight ribbon along upper-left cranium
    ctx.strokeStyle = 'rgba(182, 196, 238, 0.14)';
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.ellipse(hcx - 4, hcy - 2, 46, 36, -0.18, -Math.PI * 0.86, -Math.PI * 0.42);
    ctx.stroke();
  } else {
    // Warm-ivory gallery key dome at upper-left cranium/cheek
    const keyDome = ctx.createRadialGradient(hcx - 24, hcy - 22, 6, hcx - 14, hcy - 6, 82);
    keyDome.addColorStop(0.0, 'rgba(255, 253, 245, 0.30)');
    keyDome.addColorStop(0.55, 'rgba(255, 253, 245, 0.10)');
    keyDome.addColorStop(1.0, 'rgba(255, 253, 245, 0.0)');
    ctx.fillStyle = keyDome;
    ctx.beginPath();
    ctx.arc(hcx - 14, hcy - 6, 82, 0, Math.PI * 2);
    ctx.fill();

    // Cashmere crown silk highlight ribbon along upper-left cranium
    ctx.strokeStyle = 'rgba(255, 253, 246, 0.24)';
    ctx.lineWidth = 4.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.ellipse(hcx - 4, hcy - 2, 46, 36, -0.18, -Math.PI * 0.85, -Math.PI * 0.44);
    ctx.stroke();

    // Sculptural cool-lilac / warm-taupe wrap along lower-right flank & outer hips
    const wrapGrad = ctx.createLinearGradient(hcx - 55, hcy - 30, baseX + 68, baseY - 12);
    wrapGrad.addColorStop(0.0, 'rgba(255, 252, 244, 0.0)');
    wrapGrad.addColorStop(0.48, 'rgba(128, 112, 132, 0.03)');
    wrapGrad.addColorStop(0.82, 'rgba(88, 74, 98, 0.12)');
    wrapGrad.addColorStop(1.0, 'rgba(82, 68, 92, 0.19)');
    ctx.fillStyle = wrapGrad;
    ctx.fillRect(baseX - 110, hcy - 65, 220, baseY - hcy + 85);

    // Subtle twin cashmere muzzle pillow highlights + soft chin pillow
    for (const side of [-1, 1] as const) {
      const mx = hcx + shift + side * 8.5;
      const my = hcy + 14;
      const muzGlow = ctx.createRadialGradient(mx, my, 1, mx, my, 11);
      muzGlow.addColorStop(0.0, 'rgba(255, 252, 246, 0.18)');
      muzGlow.addColorStop(1.0, 'rgba(255, 252, 246, 0.0)');
      ctx.fillStyle = muzGlow;
      ctx.beginPath();
      ctx.arc(mx, my, 11, 0, Math.PI * 2);
      ctx.fill();
    }
    const lightChinGlow = ctx.createRadialGradient(hcx + shift, hcy + 25.5, 1, hcx + shift, hcy + 25.5, 13);
    lightChinGlow.addColorStop(0.0, 'rgba(255, 252, 246, 0.16)');
    lightChinGlow.addColorStop(1.0, 'rgba(255, 252, 246, 0.0)');
    ctx.fillStyle = lightChinGlow;
    ctx.beginPath();
    ctx.arc(hcx + shift, hcy + 25.5, 13, 0, Math.PI * 2);
    ctx.fill();

    // Sculpted chibi chin-neck shadow crescent right beneath jaw
    ctx.save();
    ctx.translate(hcx, neckY + 1);
    ctx.scale(1, 0.34);
    const chinShadow = ctx.createRadialGradient(0, 0, 6, 0, 0, 56);
    chinShadow.addColorStop(0.0, 'rgba(76, 58, 72, 0.14)');
    chinShadow.addColorStop(0.65, 'rgba(76, 58, 72, 0.06)');
    chinShadow.addColorStop(1.0, 'rgba(76, 58, 72, 0.0)');
    ctx.fillStyle = chinShadow;
    ctx.beginPath();
    ctx.arc(0, 0, 56, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Bottom tabletop ambient occlusion
    const baseAO = ctx.createLinearGradient(0, baseY - 34, 0, baseY + 6);
    baseAO.addColorStop(0.0, 'rgba(64, 52, 62, 0.0)');
    baseAO.addColorStop(1.0, 'rgba(64, 52, 62, 0.17)');
    ctx.fillStyle = baseAO;
    ctx.fillRect(baseX - 96, baseY - 34, 192, 42);
  }
  ctx.restore();
}

export function paintBlackCatButtonNoseAndSmile2D(
  ctx: CanvasRenderingContext2D,
  cx: number,
  noseY: number,
  mouthY: number,
  mouthOpen: number,
): void {
  ctx.save();
  // Glossy obsidian button nose shield
  ctx.fillStyle = '#262936';
  ctx.strokeStyle = 'rgba(130, 142, 178, 0.32)';
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.moveTo(cx - 4.0, noseY - 1.7);
  ctx.quadraticCurveTo(cx, noseY - 2.8, cx + 4.0, noseY - 1.7);
  ctx.quadraticCurveTo(cx + 3.1, noseY + 2.2, cx, noseY + 2.8);
  ctx.quadraticCurveTo(cx - 3.1, noseY + 2.2, cx - 4.0, noseY - 1.7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Crisp top-left glossy highlight speck
  ctx.fillStyle = 'rgba(218, 228, 252, 0.54)';
  ctx.beginPath();
  ctx.ellipse(cx - 1.2, noseY - 0.85, 1.4, 0.78, -0.25, 0, Math.PI * 2);
  ctx.fill();

  // Delicate matte-slate philtrum cleft + plush ":3" smile (fades when big yawn/yowl mouth opens)
  if (mouthOpen < 0.12) {
    ctx.globalAlpha *= 1 - mouthOpen / 0.12;
    ctx.strokeStyle = '#383d52';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Short vertical philtrum stem connecting nose tip to smile center
    ctx.lineWidth = 1.05;
    ctx.beginPath();
    ctx.moveTo(cx, noseY + 2.6);
    ctx.lineTo(cx, mouthY - 0.35);
    ctx.stroke();

    // Plush upturned kitten ":3" smile
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    ctx.moveTo(cx - 5.6, mouthY - 0.45);
    ctx.bezierCurveTo(cx - 4.4, mouthY + 2.7, cx - 1.3, mouthY + 2.4, cx, mouthY - 0.35);
    ctx.bezierCurveTo(cx + 1.3, mouthY + 2.4, cx + 4.4, mouthY + 2.7, cx + 5.6, mouthY - 0.45);
    ctx.stroke();
  }
  ctx.restore();
}

export function paintJewelCabochonEye2D(
  ctx: CanvasRenderingContext2D,
  opts: {
    rx: number;
    ry: number;
    topColor: string;
    midColor?: string;
    bottomColor: string;
    pupilColor: string;
    px: number;
    py: number;
    pupilRx: number;
    pupilRy: number;
    pupilShape: 'oval' | 'round' | 'slit' | 'dot' | 'star';
    sparkleBoost: number;
    isDarkFur: boolean;
    limbalColor?: string;
  },
): void {
  const { rx, ry, topColor, midColor, bottomColor, pupilColor, px, py, pupilRx, pupilRy, pupilShape, sparkleBoost } =
    opts;

  // 1) Subtle recessed socket outer bevel halo
  ctx.fillStyle = 'rgba(6, 10, 18, 0.24)';
  ctx.beginPath();
  ctx.ellipse(0, 0.5, rx + 1.0, ry + 1.0, 0, 0, Math.PI * 2);
  ctx.fill();

  // 2) Rich 3-stop jewel iris gradient
  const irisGrad = ctx.createLinearGradient(0, -ry, 0, ry);
  irisGrad.addColorStop(0.0, topColor);
  if (midColor) {
    irisGrad.addColorStop(0.52, midColor);
  }
  irisGrad.addColorStop(1.0, bottomColor);
  ctx.fillStyle = irisGrad;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();

  // 3) Clipped cabochon optical internals
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.clip();

  // Upper-lid translucent resin dome shadow
  const topShadow = ctx.createLinearGradient(0, -ry, 0, ry * 0.15);
  topShadow.addColorStop(0.0, 'rgba(8, 12, 22, 0.36)');
  topShadow.addColorStop(1.0, 'rgba(8, 12, 22, 0.0)');
  ctx.fillStyle = topShadow;
  ctx.fillRect(-rx - 2, -ry - 2, rx * 2 + 4, ry * 1.2 + 2);

  // Glowing lower caustic half-moon ("月牙折射光")
  const causticR = Math.max(rx, ry) * 0.72;
  const causticGrad = ctx.createRadialGradient(0, ry * 0.56, 1, 0, ry * 0.56, causticR);
  causticGrad.addColorStop(0.0, 'rgba(255, 255, 226, 0.56)');
  causticGrad.addColorStop(0.65, 'rgba(255, 255, 226, 0.18)');
  causticGrad.addColorStop(1.0, 'rgba(255, 255, 226, 0.0)');
  ctx.fillStyle = causticGrad;
  ctx.beginPath();
  ctx.arc(0, ry * 0.56, causticR, 0, Math.PI * 2);
  ctx.fill();

  if (ry > 3.0) {
    // Delicate radial iris silk striations + concentric stroma ring (mirrors 3D jewel iris)
    const maxR = Math.max(rx, ry);
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 236, 0.14)';
    ctx.lineWidth = 0.85;
    for (let rIdx = 0; rIdx < 14; rIdx++) {
      const ang = (rIdx / 14) * Math.PI * 2 + 0.18;
      const r0 = Math.max(2.2, Math.min(pupilRx, pupilRy) * 0.92);
      const r1 = maxR * (rIdx % 2 === 0 ? 0.90 : 0.76);
      ctx.beginPath();
      ctx.moveTo(px + Math.cos(ang) * r0, py + Math.sin(ang) * r0);
      ctx.lineTo(px + Math.cos(ang) * r1, py + Math.sin(ang) * r1);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255, 255, 240, 0.12)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(px * 0.45, py * 0.45, rx * 0.64, ry * 0.64, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Luminous collarette halo hugging pupil rim
    const colR = Math.max(4, Math.max(pupilRx, pupilRy) * 1.52);
    const colGrad = ctx.createRadialGradient(px, py, Math.min(pupilRx, pupilRy) * 0.65, px, py, colR);
    colGrad.addColorStop(0.0, 'rgba(255, 255, 234, 0.30)');
    colGrad.addColorStop(1.0, 'rgba(255, 255, 234, 0.0)');
    ctx.fillStyle = colGrad;
    ctx.beginPath();
    ctx.arc(px, py, colR, 0, Math.PI * 2);
    ctx.fill();

    // Analytical pupil
    ctx.fillStyle = pupilColor;
    ctx.beginPath();
    if (pupilShape === 'slit') {
      ctx.moveTo(px, py - pupilRy);
      ctx.quadraticCurveTo(px + pupilRx * 1.35, py, px, py + pupilRy);
      ctx.quadraticCurveTo(px - pupilRx * 1.35, py, px, py - pupilRy);
      ctx.closePath();
    } else {
      ctx.ellipse(px, py, pupilRx, pupilRy, 0, 0, Math.PI * 2);
    }
    ctx.fill();

    if (pupilShape === 'star') {
      const sr = Math.max(2.6, Math.min(pupilRx, pupilRy) * 0.82);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const ang = (k / 8) * Math.PI * 2 - Math.PI / 2;
        const rad = k % 2 === 0 ? sr : sr * 0.32;
        const sx = px + Math.cos(ang) * rad;
        const sy = py + Math.sin(ang) * rad;
        if (k === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.closePath();
      ctx.fill();
    }
  }

  // Deep inset limbal bevel stroke
  ctx.strokeStyle = opts.limbalColor || 'rgba(6, 10, 18, 0.62)';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.ellipse(0, 0, Math.max(1, rx - 0.5), Math.max(1, ry - 0.5), 0, 0, Math.PI * 2);
  ctx.stroke();

  if (ry > 3.2) {
    const sScale = 1 + Math.min(0.28, sparkleBoost * 0.24);
    const sx = -rx * 0.30 + px * 0.24;
    const sy = -ry * 0.34 + py * 0.24;
    const sw = Math.max(3.6, rx * 0.28 * sScale);
    const sh = Math.max(2.0, ry * 0.16 * sScale);

    // Curved glossy studio softbox window + soft bloom halo
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(-0.36);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    traceRoundedRect2D(ctx, -sw * 0.72, -sh * 0.82, sw * 1.44, sh * 1.64, sh * 0.75);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
    traceRoundedRect2D(ctx, -sw * 0.5, -sh * 0.5, sw, sh, sh * 0.48);
    ctx.fill();
    ctx.restore();

    // Crisp lower-right pearl pinpoint
    ctx.fillStyle = 'rgba(255, 255, 255, 0.90)';
    ctx.beginPath();
    ctx.arc(rx * 0.30 + px * 0.20, ry * 0.32 + py * 0.20, Math.max(1.1, rx * 0.085 * sScale), 0, Math.PI * 2);
    ctx.fill();

    // Tiny upper-right micro-sparkle
    ctx.fillStyle = 'rgba(255, 255, 255, 0.76)';
    ctx.beginPath();
    ctx.arc(rx * 0.22 + px * 0.18, -ry * 0.36 + py * 0.18, Math.max(0.8, rx * 0.042 * sScale), 0, Math.PI * 2);
    ctx.fill();

    // Extra curious sparkle dot
    if (sparkleBoost > 0.2) {
      ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.88, sparkleBoost).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(-rx * 0.38 + px * 0.18, ry * 0.16 + py * 0.18, Math.max(0.9, rx * 0.068 * sparkleBoost), 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle wet cornea Fresnel rim along upper-left edge
    ctx.strokeStyle = 'rgba(240, 248, 255, 0.36)';
    ctx.lineWidth = 1.15;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.ellipse(0, 0, Math.max(1, rx - 1.2), Math.max(1, ry - 1.2), 0, -Math.PI * 0.92, -Math.PI * 0.40);
    ctx.stroke();

    // Delicate wet lower tear-meniscus sheen arc
    ctx.strokeStyle = 'rgba(255, 255, 246, 0.34)';
    ctx.lineWidth = 0.95;
    ctx.beginPath();
    ctx.ellipse(0, 0, Math.max(1, rx - 1.35), Math.max(1, ry - 1.35), 0, Math.PI * 0.24, Math.PI * 0.76);
    ctx.stroke();
  }

  ctx.restore();

  // Delicate feline upper lash rim accent hugging top contour of cabochon eye
  if (ry > 3.2) {
    ctx.save();
    ctx.strokeStyle = opts.isDarkFur ? 'rgba(4, 6, 12, 0.74)' : 'rgba(22, 18, 26, 0.56)';
    ctx.lineWidth = 1.65;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.ellipse(0, -0.35, rx + 0.35, ry + 0.25, 0, -Math.PI * 0.92, -Math.PI * 0.08);
    ctx.stroke();
    ctx.restore();
  }
}

export function paintSculptedPaw2D(
  ctx: CanvasRenderingContext2D,
  opts: {
    x: number;
    y: number;
    rx: number;
    ry: number;
    rot?: number;
    fill: string;
    isDark: boolean;
    outlineColor?: string | null;
    drawOutlineArc?: [number, number] | null;
    showToeBeans?: boolean;
    toeBeanColor?: string;
    chromaKey?: boolean;
  },
): void {
  const { x, y, rx, ry, rot = 0, fill, isDark, outlineColor, drawOutlineArc, showToeBeans, toeBeanColor, chromaKey } =
    opts;
  ctx.save();
  ctx.translate(x, y);
  if (rot) ctx.rotate(rot);

  if (!chromaKey) {
    ctx.save();
    ctx.fillStyle = isDark ? 'rgba(0, 0, 0, 0.26)' : 'rgba(36, 30, 26, 0.20)';
    ctx.beginPath();
    ctx.ellipse(0, 1.8, rx * 0.98, ry * 0.92, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Base plush paw silhouette
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();

  // Studio volume shading clipped inside paw
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.clip();

  const sheen = ctx.createRadialGradient(-rx * 0.26, -ry * 0.34, 1, -rx * 0.16, -ry * 0.18, Math.max(rx, ry) * 1.15);
  if (isDark) {
    sheen.addColorStop(0.0, 'rgba(148, 160, 198, 0.24)');
    sheen.addColorStop(0.52, 'rgba(92, 102, 134, 0.06)');
    sheen.addColorStop(1.0, 'rgba(0, 0, 0, 0.24)');
  } else {
    sheen.addColorStop(0.0, 'rgba(255, 255, 255, 0.36)');
    sheen.addColorStop(0.58, 'rgba(255, 255, 255, 0.0)');
    sheen.addColorStop(1.0, 'rgba(72, 60, 56, 0.22)');
  }
  ctx.fillStyle = sheen;
  ctx.fillRect(-rx - 2, -ry - 2, rx * 2 + 4, ry * 2 + 4);

  if (showToeBeans) {
    const beanCol = toeBeanColor || (isDark ? 'rgba(138, 102, 122, 0.88)' : 'rgba(244, 152, 174, 0.92)');
    ctx.fillStyle = beanCol;
    // Trifoil heart-shaped main palm pad (matching 3D toe-bean anatomy)
    ctx.beginPath();
    ctx.ellipse(0, ry * 0.14, rx * 0.22, ry * 0.18, 0, 0, Math.PI * 2);
    ctx.ellipse(-rx * 0.17, ry * 0.27, rx * 0.16, ry * 0.14, -0.22, 0, Math.PI * 2);
    ctx.ellipse(rx * 0.17, ry * 0.27, rx * 0.16, ry * 0.14, 0.22, 0, Math.PI * 2);
    ctx.fill();
    // 4 cute arched toe beans
    const toeSpecs: Array<[number, number, number, number, number]> = [
      [-0.42, -0.06, 0.105, 0.125, -0.28],
      [-0.15, -0.24, 0.115, 0.135, -0.09],
      [0.15, -0.24, 0.115, 0.135, 0.09],
      [0.42, -0.06, 0.105, 0.125, 0.28],
    ];
    for (const [bx, by, brx, bry, brot] of toeSpecs) {
      ctx.beginPath();
      ctx.ellipse(bx * rx, by * ry, brx * rx, bry * ry, brot, 0, Math.PI * 2);
      ctx.fill();
    }
    // Tiny soft cushion sheen on main pad
    ctx.fillStyle = 'rgba(255, 245, 248, 0.24)';
    ctx.beginPath();
    ctx.ellipse(-rx * 0.05, ry * 0.11, rx * 0.09, ry * 0.05, -0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Outer outline or partial active arc
  if (outlineColor && outlineColor !== 'transparent') {
    ctx.strokeStyle = outlineColor;
    ctx.lineWidth = 1.65;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (drawOutlineArc) {
      ctx.ellipse(0, 0, rx, ry, 0, drawOutlineArc[0], drawOutlineArc[1]);
    } else {
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    }
    ctx.stroke();
  }

  // Two sculpted frontal 3-toe separation crease notches
  const grooveY0 = ry * 0.36;
  const grooveY1 = ry * 0.96;
  ctx.lineCap = 'round';
  for (const sgn of [-1, 1] as const) {
    const gx = sgn * rx * 0.33;
    if (isDark) {
      ctx.strokeStyle = 'rgba(176, 188, 224, 0.32)';
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.moveTo(gx - sgn * 0.8, grooveY0 + 0.4);
      ctx.quadraticCurveTo(gx + sgn * 0.4, (grooveY0 + grooveY1) * 0.5, gx + sgn * 0.7, grooveY1 - 0.3);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(0, 0, 0, 0.56)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(gx, grooveY0);
      ctx.quadraticCurveTo(gx + sgn * 0.9, (grooveY0 + grooveY1) * 0.5, gx + sgn * 1.1, grooveY1);
      ctx.stroke();
    } else {
      ctx.strokeStyle = outlineColor && outlineColor !== 'transparent' ? outlineColor : 'rgba(98, 84, 74, 0.58)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(gx, grooveY0);
      ctx.quadraticCurveTo(gx + sgn * 0.8, (grooveY0 + grooveY1) * 0.5, gx + sgn * 1.0, grooveY1);
      ctx.stroke();
    }
  }

  ctx.restore();
}

export function paintEnamelStar2D(
  ctx: CanvasRenderingContext2D,
  rOuter: number,
  rInner: number,
): void {
  ctx.beginPath();
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2 - Math.PI / 2;
    const rad = k % 2 === 0 ? rOuter : rInner;
    const px = Math.cos(a) * rad;
    const py = Math.sin(a) * rad;
    if (k === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();

  const grad = ctx.createRadialGradient(-rOuter * 0.25, -rOuter * 0.3, 1, 0, 0, rOuter);
  grad.addColorStop(0.0, '#fff7cc');
  grad.addColorStop(0.55, '#ffd94a');
  grad.addColorStop(1.0, '#d89b1e');
  ctx.fillStyle = grad;
  ctx.strokeStyle = '#6d4708';
  ctx.lineWidth = 1.6;
  ctx.lineJoin = 'round';
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
  ctx.beginPath();
  ctx.arc(-rOuter * 0.22, -rOuter * 0.26, Math.max(0.9, rOuter * 0.14), 0, Math.PI * 2);
  ctx.fill();
}

export function paintEnamelHeart2D(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.beginPath();
  ctx.moveTo(0, r * 0.9);
  ctx.bezierCurveTo(-r * 1.45, -r * 0.1, -r * 1.1, -r * 1.35, 0, -r * 0.45);
  ctx.bezierCurveTo(r * 1.1, -r * 1.35, r * 1.45, -r * 0.1, 0, r * 0.9);
  ctx.closePath();

  const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.5, 1, 0, 0, r * 1.25);
  grad.addColorStop(0.0, '#ffd4e0');
  grad.addColorStop(0.45, '#ff6e98');
  grad.addColorStop(1.0, '#d13364');
  ctx.fillStyle = grad;
  ctx.strokeStyle = '#fff5f8';
  ctx.lineWidth = 1.8;
  ctx.lineJoin = 'round';
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.42, -r * 0.48, r * 0.22, r * 0.12, -0.5, 0, Math.PI * 2);
  ctx.fill();
}

export function paintEnamelCoin2D(ctx: CanvasRenderingContext2D, r: number): void {
  const rimGrad = ctx.createRadialGradient(-r * 0.3, -r * 0.3, 1, 0, 0, r);
  rimGrad.addColorStop(0.0, '#fff7c2');
  rimGrad.addColorStop(0.58, '#f5c451');
  rimGrad.addColorStop(1.0, '#b87a14');
  ctx.fillStyle = rimGrad;
  ctx.strokeStyle = '#5c3c09';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 248, 200, 0.78)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(2, r - 2.3), 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#734406';
  ctx.font = '800 13px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('¥', 0, 1);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.32, -r * 0.36, r * 0.22, r * 0.11, -0.6, 0, Math.PI * 2);
  ctx.fill();
}

export function paintEnamelFish2D(ctx: CanvasRenderingContext2D, s: number): void {
  const fishGrad = ctx.createLinearGradient(-s, -s * 0.6, s, s * 0.6);
  fishGrad.addColorStop(0.0, '#ffd480');
  fishGrad.addColorStop(0.55, '#f5a642');
  fishGrad.addColorStop(1.0, '#cc761c');
  ctx.fillStyle = fishGrad;
  ctx.strokeStyle = '#5a320c';
  ctx.lineWidth = 1.8;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-s, 0);
  ctx.quadraticCurveTo(-s * 0.2, -s * 0.78, s * 0.55, -s * 0.12);
  ctx.lineTo(s * 1.05, -s * 0.52);
  ctx.lineTo(s * 0.85, 0);
  ctx.lineTo(s * 1.05, s * 0.52);
  ctx.lineTo(s * 0.55, s * 0.12);
  ctx.quadraticCurveTo(-s * 0.2, s * 0.78, -s, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#381f08';
  ctx.beginPath();
  ctx.arc(-s * 0.45, -s * 0.1, 1.8, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.beginPath();
  ctx.ellipse(-s * 0.22, -s * 0.28, s * 0.28, s * 0.08, -0.2, 0, Math.PI * 2);
  ctx.fill();
}

export function paintEnamelZ2D(ctx: CanvasRenderingContext2D): void {
  ctx.font = '900 18px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 4.2;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.strokeText('Z', 0, 0);

  const grad = ctx.createLinearGradient(0, -9, 0, 9);
  grad.addColorStop(0.0, '#9fc4ff');
  grad.addColorStop(1.0, '#5a78d8');
  ctx.fillStyle = grad;
  ctx.fillText('Z', 0, 0);
}

export function paintEnamelAnger2D(ctx: CanvasRenderingContext2D): void {
  ctx.lineCap = 'round';
  const drawVein = (color: string, width: number) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    const r = 5.2;
    const off = 6.0;
    ctx.beginPath();
    ctx.arc(-off, -off, r, 0.05 * Math.PI, 0.45 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(off, -off, r, 0.55 * Math.PI, 0.95 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(off, off, r, 1.05 * Math.PI, 1.45 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-off, off, r, 1.55 * Math.PI, 1.95 * Math.PI);
    ctx.stroke();
  };
  drawVein('#fffaf6', 5.6);
  drawVein('#e84644', 2.8);
}

export function paintFrostedKeyBubble2D(
  ctx: CanvasRenderingContext2D,
  label: string,
  isSpace: boolean,
  chromaKey: boolean,
): void {
  ctx.font = '800 12px "Segoe UI", system-ui, sans-serif';
  const textW = ctx.measureText(label).width;
  const boxW = isSpace ? 42 : Math.max(25, textW + 14);
  const boxH = 24;
  const bx = -boxW * 0.5;
  const by = -boxH * 0.5;

  if (!chromaKey) {
    ctx.fillStyle = 'rgba(24, 28, 42, 0.18)';
    traceRoundedRect2D(ctx, bx, by + 2.4, boxW, boxH, 6.2);
    ctx.fill();
  }

  const plateGrad = ctx.createLinearGradient(0, by, 0, by + boxH);
  plateGrad.addColorStop(0.0, '#ffffff');
  plateGrad.addColorStop(0.6, '#f6f8fc');
  plateGrad.addColorStop(1.0, '#e2e6f0');
  ctx.fillStyle = plateGrad;
  ctx.strokeStyle = 'rgba(130, 142, 174, 0.52)';
  ctx.lineWidth = 1.1;
  traceRoundedRect2D(ctx, bx, by, boxW, boxH - 1.2, 6.2);
  ctx.fill();
  ctx.stroke();

  // Frosted top pearl specular strip
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  traceRoundedRect2D(ctx, bx + 2, by + 1.4, boxW - 4, 4.5, 2.5);
  ctx.fill();

  if (isSpace) {
    ctx.strokeStyle = '#242938';
    ctx.lineWidth = 1.65;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-9, -1);
    ctx.lineTo(-9, 2.0);
    ctx.lineTo(9, 2.0);
    ctx.lineTo(9, -1);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#1f2432';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, -0.4);
  }
}

export function paintEnamelMouseBadge2D(
  ctx: CanvasRenderingContext2D,
  label: string,
  color: string,
  chromaKey: boolean,
): void {
  const boxW = 35;
  const boxH = 19;
  const bx = -boxW * 0.5;
  const by = -boxH * 0.5;

  if (!chromaKey) {
    ctx.fillStyle = 'rgba(20, 22, 30, 0.24)';
    traceRoundedRect2D(ctx, bx, by + 1.8, boxW, boxH, 5.5);
    ctx.fill();
  }

  ctx.fillStyle = color;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.lineWidth = 1.2;
  traceRoundedRect2D(ctx, bx, by, boxW, boxH - 1.0, 5.5);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
  traceRoundedRect2D(ctx, bx + 2, by + 1.2, boxW - 4, 3.8, 2.0);
  ctx.fill();

  ctx.font = '800 9.5px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = label === 'RMB' && color === '#ff7b3b' ? '#ffffff' : '#14161a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 0, -0.3);
}

/**
 * Paint feathered longitudinal cylindrical arm highlight & shadow bands inside an
 * already-clipped bowed arm path, starting away from the shoulder (`t >= 0.22`) so
 * the upper shoulder merges invisibly into the torso without a horizontal seam.
 */
export function paintFeatheredArmCylinder2D(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  midX: number,
  midY: number,
  wx: number,
  wy: number,
  nx: number,
  ny: number,
  rShoulder: number,
  rWrist: number,
  isDark: boolean,
): void {
  const armLen = Math.hypot(wx - sx, wy - sy);
  const lengthFade = Math.min(1, Math.max(0, (armLen - 28) / 32));
  if (lengthFade <= 0.02) return;

  const startFrac = 0.22;
  const bands = [
    {
      offset: -0.42,
      lineWidth: Math.max(4, rWrist * 0.92),
      rgb: isDark ? '164, 178, 222' : '255, 255, 255',
      midAlpha: (isDark ? 0.12 : 0.22) * lengthFade,
      wristAlpha: (isDark ? 0.08 : 0.14) * lengthFade,
    },
    {
      offset: 0.46,
      lineWidth: Math.max(4, rWrist * 0.88),
      rgb: isDark ? '6, 7, 12' : '72, 60, 56',
      midAlpha: (isDark ? 0.20 : 0.11) * lengthFade,
      wristAlpha: (isDark ? 0.15 : 0.08) * lengthFade,
    },
  ];

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const band of bands) {
    const p0x = sx + nx * (rShoulder * band.offset);
    const p0y = sy + ny * (rShoulder * band.offset);
    const p1x = midX + nx * (rShoulder * 0.86 * band.offset);
    const p1y = midY + ny * (rShoulder * 0.86 * band.offset);
    const p2x = wx + nx * (rWrist * band.offset);
    const p2y = wy + ny * (rWrist * band.offset);

    const q0x = p0x + (p1x - p0x) * startFrac;
    const q0y = p0y + (p1y - p0y) * startFrac;
    const q1x = p1x + (p2x - p1x) * startFrac;
    const q1y = p1y + (p2y - p1y) * startFrac;
    const esx = q0x + (q1x - q0x) * startFrac;
    const esy = q0y + (q1y - q0y) * startFrac;

    if (Math.hypot(p2x - esx, p2y - esy) < 0.5) continue;

    const grad = ctx.createLinearGradient(esx, esy, p2x, p2y);
    grad.addColorStop(0.0, `rgba(${band.rgb}, 0)`);
    grad.addColorStop(0.36, `rgba(${band.rgb}, ${band.midAlpha})`);
    grad.addColorStop(0.84, `rgba(${band.rgb}, ${band.wristAlpha})`);
    grad.addColorStop(1.0, `rgba(${band.rgb}, 0)`);

    ctx.strokeStyle = grad;
    ctx.lineWidth = band.lineWidth;
    ctx.beginPath();
    ctx.moveTo(esx, esy);
    ctx.quadraticCurveTo(q1x, q1y, p2x, p2y);
    ctx.stroke();
  }

  ctx.restore();
}

function parseColorRgb2D(color: string): [number, number, number] | null {
  const c = color.trim();
  if (c.startsWith('#')) {
    const hex = c.slice(1);
    if (hex.length === 3) {
      const r = parseInt(hex[0] + hex[0], 16);
      const g = parseInt(hex[1] + hex[1], 16);
      const b = parseInt(hex[2] + hex[2], 16);
      if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) return [r, g, b];
    } else if (hex.length === 6 || hex.length === 8) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) return [r, g, b];
    }
  }
  const m = c.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i);
  if (m) {
    return [
      Math.max(0, Math.min(255, Math.round(Number(m[1])))),
      Math.max(0, Math.min(255, Math.round(Number(m[2])))),
      Math.max(0, Math.min(255, Math.round(Number(m[3])))),
    ];
  }
  return null;
}

/**
 * Airbrushed radial-gradient cheek blush (Safari-13-safe) replacing flat hard-edged ovals.
 */
export function paintSoftCheekBlush2D(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string,
  alpha: number,
  tilt = 0,
): void {
  const a = Math.max(0, Math.min(1, alpha));
  if (a <= 0.005 || rx <= 0.2 || ry <= 0.2) return;
  const rgb = parseColorRgb2D(color);
  ctx.save();
  ctx.translate(cx, cy);
  if (tilt) ctx.rotate(tilt);
  ctx.scale(1, ry / rx);
  if (rgb) {
    const [r, g, b] = rgb;
    const grad = ctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx * 1.18);
    grad.addColorStop(0.0, `rgba(${r}, ${g}, ${b}, ${(a * 0.96).toFixed(3)})`);
    grad.addColorStop(0.55, `rgba(${r}, ${g}, ${b}, ${(a * 0.44).toFixed(3)})`);
    grad.addColorStop(1.0, `rgba(${r}, ${g}, ${b}, 0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, rx * 1.18, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.globalAlpha *= a * 0.72;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Expressive curved 3-whisker radiating feline fan (top gently arched up, middle longest, bottom soft droop).
 */
export function paintFelineWhiskers2D(
  ctx: CanvasRenderingContext2D,
  opts: {
    anchorX: number;
    shiftX: number;
    leftLen: number;
    rightLen: number;
    color: string;
    lineWidth: number;
    slantScale?: number;
  },
): void {
  const { anchorX, shiftX, leftLen, rightLen, color, lineWidth, slantScale = 1 } = opts;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';

  // [baseY, lenMult, tipDy, bowDy, widthMult]
  const rows: ReadonlyArray<[number, number, number, number, number]> = [
    [15.6, 0.90, -0.7 * slantScale, -1.55 * slantScale, 0.92],
    [20.6, 1.08, 1.4 * slantScale, -0.65 * slantScale, 1.0],
    [25.6, 0.88, 3.8 * slantScale, 0.55 * slantScale, 0.88],
  ];

  for (const [wy, lenMult, tipDy, bowDy, wMult] of rows) {
    const lLen = leftLen * lenMult;
    const rLen = rightLen * lenMult;
    ctx.lineWidth = lineWidth * wMult;

    // Left whisker
    const lx0 = -anchorX + shiftX;
    ctx.beginPath();
    ctx.moveTo(lx0, wy);
    ctx.quadraticCurveTo(lx0 - lLen * 0.52, wy + tipDy * 0.42 + bowDy, lx0 - lLen, wy + tipDy);
    ctx.stroke();

    // Right whisker
    const rx0 = anchorX + shiftX;
    ctx.beginPath();
    ctx.moveTo(rx0, wy);
    ctx.quadraticCurveTo(rx0 + rLen * 0.52, wy + tipDy * 0.42 + bowDy, rx0 + rLen, wy + tipDy);
    ctx.stroke();
  }

  ctx.restore();
}

