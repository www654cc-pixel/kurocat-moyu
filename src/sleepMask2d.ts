import type { MoyuSleepMaskStyle } from './moyuVisualTypes';

/**
 * Sleep mask styles, painted in the mask-local 2D frame:
 * origin = center between the eyes, +y down, mask spans roughly x∈[-49,49], y∈[-18,17].
 * The caller owns the slide-in / scale / alpha animation transform.
 */

/** Shared plush silhouette: two rounded eye domes with a pinched nose bridge. */
function maskBodyPath(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.moveTo(0, -12.5);
  ctx.bezierCurveTo(18, -17.5, 42, -13, 42, 0.5);
  ctx.bezierCurveTo(42, 13.5, 19, 16.5, 8.5, 9.5);
  ctx.quadraticCurveTo(0, 5.5, -8.5, 9.5);
  ctx.bezierCurveTo(-19, 16.5, -42, 13.5, -42, 0.5);
  ctx.bezierCurveTo(-42, -13, -18, -17.5, 0, -12.5);
  ctx.closePath();
}

/** Elastic band wrapping from the mask's sides all the way around the head. */
function drawStraps(ctx: CanvasRenderingContext2D, color: string, highlight: string, headHalfW: number): void {
  const w = 4.4;
  for (const side of [-1, 1] as const) {
    const x0 = side * 38; // tucked under the mask body
    const x1 = side * (headHalfW - 0.5); // disappears behind the head silhouette
    const endY = -4.5;
    const midX = side * headHalfW * 0.82;
    ctx.beginPath();
    ctx.moveTo(x0, -w / 2);
    ctx.quadraticCurveTo(midX, -2.6, x1, endY);
    ctx.lineTo(x1, endY + w * 0.86);
    ctx.quadraticCurveTo(midX, -2.6 + w, x0, w / 2);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    // Top stitched edge highlight
    ctx.beginPath();
    ctx.moveTo(x0, -w / 2 + 1.0);
    ctx.quadraticCurveTo(midX, -1.6, x1, endY + 1.0);
    ctx.strokeStyle = highlight;
    ctx.lineWidth = 0.9;
    ctx.stroke();
  }
}

function fillBody(ctx: CanvasRenderingContext2D, top: string, mid: string, bot: string): void {
  const vGrad = ctx.createLinearGradient(0, -15, 0, 15);
  vGrad.addColorStop(0.0, top);
  vGrad.addColorStop(0.5, mid);
  vGrad.addColorStop(1.0, bot);
  ctx.fillStyle = vGrad;
  ctx.fill();
}

function drawPuffHighlights(ctx: CanvasRenderingContext2D, rgba: string, rgbaClear: string): void {
  for (const s of [-1, 1] as const) {
    const puffGrad = ctx.createRadialGradient(s * 22, -4, 2, s * 22, 0, 14);
    puffGrad.addColorStop(0.0, rgba);
    puffGrad.addColorStop(1.0, rgbaClear);
    ctx.fillStyle = puffGrad;
    ctx.beginPath();
    ctx.ellipse(s * 22, 0, 15, 10, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPiping(ctx: CanvasRenderingContext2D, style: string | CanvasGradient, width = 1.9): void {
  maskBodyPath(ctx);
  ctx.strokeStyle = style;
  ctx.lineWidth = width;
  ctx.stroke();
}

/** Embroidered sleeping curves (∪ ∪) over each eye dome. */
function drawClosedEyes(ctx: CanvasRenderingContext2D, color: string, glow = false): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.1;
  ctx.lineCap = 'round';
  if (glow) {
    ctx.shadowColor = color;
    ctx.shadowBlur = 5;
  }
  for (const side of [-1, 1] as const) {
    ctx.beginPath();
    ctx.moveTo(side * 22 - 8.5, -1);
    ctx.quadraticCurveTo(side * 22, 5.0, side * 22 + 8.5, -1);
    ctx.stroke();
  }
  ctx.restore();
}

function paintClassic(ctx: CanvasRenderingContext2D, headHalfW: number): void {
  drawStraps(ctx, '#1a1828', 'rgba(235, 196, 107, 0.55)', headHalfW);
  maskBodyPath(ctx);
  fillBody(ctx, '#342f54', '#201c38', '#161326');
  drawPuffHighlights(ctx, 'rgba(130, 122, 188, 0.28)', 'rgba(130, 122, 188, 0.0)');
  drawPiping(ctx, '#ebc46b');

  // Brushed-gold crescent moon on the nose bridge
  ctx.save();
  ctx.fillStyle = '#f2cc70';
  ctx.beginPath();
  ctx.arc(0, -1.6, 3.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#241f3e';
  ctx.beginPath();
  ctx.arc(1.2, -2.0, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  drawClosedEyes(ctx, '#f2cc70');
}

function paintSakura(ctx: CanvasRenderingContext2D, headHalfW: number): void {
  drawStraps(ctx, '#7c4a58', 'rgba(255, 255, 255, 0.4)', headHalfW);

  // Two little cat ears peeking above the mask's top edge
  for (const side of [-1, 1] as const) {
    ctx.save();
    ctx.translate(side * 27, -11.5);
    ctx.rotate(side * 0.16);
    ctx.beginPath();
    ctx.moveTo(-8.6, 0);
    ctx.quadraticCurveTo(-3.4, -6.0, 0, -13.0);
    ctx.quadraticCurveTo(3.4, -6.0, 8.6, 0);
    ctx.quadraticCurveTo(0, 3.0, -8.6, 0);
    ctx.closePath();
    ctx.fillStyle = '#eba7bd';
    ctx.fill();
    ctx.strokeStyle = '#b95c7c';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-4.2, -0.8);
    ctx.quadraticCurveTo(-1.6, -4.6, 0, -8.6);
    ctx.quadraticCurveTo(1.6, -4.6, 4.2, -0.8);
    ctx.closePath();
    ctx.fillStyle = '#f9dce6';
    ctx.fill();
    ctx.restore();
  }

  maskBodyPath(ctx);
  fillBody(ctx, '#f6c3d2', '#eba7bd', '#d98aa4');
  drawPuffHighlights(ctx, 'rgba(255, 255, 255, 0.34)', 'rgba(255, 255, 255, 0.0)');
  drawPiping(ctx, '#b95c7c');

  // Tiny embroidered heart on the nose bridge
  ctx.save();
  ctx.translate(0, -0.6);
  ctx.fillStyle = '#b95c7c';
  ctx.beginPath();
  ctx.moveTo(0, 2.4);
  ctx.bezierCurveTo(-5.0, -1.2, -2.4, -4.8, 0, -2.2);
  ctx.bezierCurveTo(2.4, -4.8, 5.0, -1.2, 0, 2.4);
  ctx.fill();
  ctx.restore();

  drawClosedEyes(ctx, '#a24e68');
}

function paintCloud(ctx: CanvasRenderingContext2D, headHalfW: number): void {
  drawStraps(ctx, '#8a7a5e', 'rgba(255, 255, 255, 0.5)', headHalfW);
  maskBodyPath(ctx);
  fillBody(ctx, '#fff6e8', '#f3e6cd', '#e6d3b2');
  drawPuffHighlights(ctx, 'rgba(255, 255, 255, 0.5)', 'rgba(255, 255, 255, 0.0)');
  drawPiping(ctx, '#c9a06b');

  // Puffy little cloud embroidered on the nose bridge
  ctx.save();
  ctx.translate(0, 0.4);
  ctx.scale(0.8, 0.8);
  ctx.beginPath();
  ctx.moveTo(-4.5, 2);
  ctx.lineTo(4.5, 2);
  ctx.bezierCurveTo(7, 2, 7, -0.8, 4.8, -1.0);
  ctx.bezierCurveTo(5.0, -3.6, 1.6, -4.4, 0.4, -2.6);
  ctx.bezierCurveTo(-0.8, -4.6, -4.6, -4.0, -4.4, -1.4);
  ctx.bezierCurveTo(-7.2, -1.2, -7.0, 2, -4.5, 2);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#c9a06b';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();

  drawClosedEyes(ctx, '#a0875c');
}

function paintFrog(ctx: CanvasRenderingContext2D, headHalfW: number): void {
  drawStraps(ctx, '#2f5c26', 'rgba(220, 255, 200, 0.35)', headHalfW);
  maskBodyPath(ctx);
  fillBody(ctx, '#86c96e', '#5da24a', '#3f7c36');
  drawPuffHighlights(ctx, 'rgba(220, 255, 200, 0.25)', 'rgba(220, 255, 200, 0.0)');
  drawPiping(ctx, '#2f6b2a');

  // Wide-awake googly frog eyes popping above the top edge — sleeping in disguise!
  for (const side of [-1, 1] as const) {
    const ex = side * 22;
    ctx.beginPath();
    ctx.arc(ex, -12.5, 9.4, 0, Math.PI * 2);
    ctx.fillStyle = '#5da24a';
    ctx.fill();
    ctx.strokeStyle = '#2f6b2a';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(ex, -13.5, 6.6, 0, Math.PI * 2);
    ctx.fillStyle = '#f6fbf2';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(ex, -13.0, 3.0, 0, Math.PI * 2);
    ctx.fillStyle = '#20261e';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(ex - 1.4, -15.0, 1.15, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  }

  // Big content frog smile across the lower mask
  ctx.strokeStyle = '#2f6b2a';
  ctx.lineWidth = 2.0;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-8, 3.6);
  ctx.quadraticCurveTo(0, 9.6, 8, 3.6);
  ctx.stroke();
}

function paintCyber(ctx: CanvasRenderingContext2D, headHalfW: number): void {
  drawStraps(ctx, '#101321', 'rgba(63, 227, 255, 0.55)', headHalfW);
  maskBodyPath(ctx);
  fillBody(ctx, '#1b2033', '#121627', '#0a0d18');
  drawPuffHighlights(ctx, 'rgba(80, 220, 255, 0.12)', 'rgba(80, 220, 255, 0.0)');

  // Neon cyan → violet gradient piping
  const neon = ctx.createLinearGradient(-42, 0, 42, 0);
  neon.addColorStop(0, '#3fe3ff');
  neon.addColorStop(1, '#b46bff');
  ctx.save();
  ctx.shadowColor = '#3fe3ff';
  ctx.shadowBlur = 5;
  drawPiping(ctx, neon);
  ctx.restore();

  // Glowing lightning bolt on the nose bridge
  ctx.save();
  ctx.translate(0, -0.6);
  ctx.fillStyle = '#c98bff';
  ctx.shadowColor = '#b46bff';
  ctx.shadowBlur = 6;
  ctx.beginPath();
  ctx.moveTo(1.7, -4.6);
  ctx.lineTo(-2.4, 0.5);
  ctx.lineTo(0.1, 0.5);
  ctx.lineTo(-1.5, 4.4);
  ctx.lineTo(2.9, -0.9);
  ctx.lineTo(0.5, -0.9);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  drawClosedEyes(ctx, '#3fe3ff', true);
}

export function paintSleepMask2D(
  ctx: CanvasRenderingContext2D,
  style: MoyuSleepMaskStyle,
  headHalfW = 59,
): void {
  switch (style) {
    case 'sakura':
      paintSakura(ctx, headHalfW);
      break;
    case 'cloud':
      paintCloud(ctx, headHalfW);
      break;
    case 'frog':
      paintFrog(ctx, headHalfW);
      break;
    case 'cyber':
      paintCyber(ctx, headHalfW);
      break;
    case 'classic':
    default:
      paintClassic(ctx, headHalfW);
      break;
  }
}
