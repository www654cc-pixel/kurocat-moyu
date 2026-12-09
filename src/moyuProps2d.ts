import { traceRoundedRect2D } from './designerStyle2d';
import { formatPiggyScreenDisplay, formatTodoStandDisplay } from './moyuPropFormat';
import type {
  MoyuCoffeeCupStyle,
  MoyuPiggyBankStyle,
  MoyuPiggyDisplayState,
  MoyuTodoDisplayState,
  MoyuTodoStandStyle,
} from './moyuVisualTypes';

export interface MoyuCoffeeCup2DParams {
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  hot: number;
  hoverAmt: number;
  style: MoyuCoffeeCupStyle;
}

export interface MoyuPiggyBank2DParams {
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  hoverAmt: number;
  style: MoyuPiggyBankStyle;
  state: MoyuPiggyDisplayState;
  compact: boolean;
}

function drawMiniFishEmblem(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  fill: string,
  stroke: string,
  scale = 1,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.fillStyle = fill;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.ellipse(0.6, 0, 3.3, 1.9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-2.3, 0);
  ctx.lineTo(-4.5, -1.7);
  ctx.lineTo(-4.5, 1.7);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function paintMoyuCoffeeCup2D(
  ctx: CanvasRenderingContext2D,
  p: MoyuCoffeeCup2DParams,
): void {
  const hot = Math.max(0, Math.min(1, p.hot));
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(p.scaleX, p.scaleY);

  switch (p.style) {
    case 'iced':
      paintIcedTumbler2D(ctx, hot);
      break;
    case 'matcha':
      paintMatchaBowl2D(ctx, hot);
      break;
    case 'catmug':
      paintCatEarMug2D(ctx, hot);
      break;
    case 'thermos':
      paintThermosTumbler2D(ctx, hot);
      break;
    case 'classic':
    default:
      paintClassicCeramicMug2D(ctx, hot);
      break;
  }

  ctx.restore();
}

function paintClassicCeramicMug2D(ctx: CanvasRenderingContext2D, hot: number): void {
  // Cork coaster shadow + coaster disc
  ctx.fillStyle = 'rgba(22, 24, 31, 0.22)';
  ctx.beginPath();
  ctx.ellipse(0, 12, 16, 6.2, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#c5925d';
  ctx.strokeStyle = '#5c3c1d';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(0, 10, 14.5, 5.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(84, 52, 24, 0.35)';
  for (const [cx, cy] of [[-7, 9.5], [-2, 11.4], [5.5, 9.2], [8.5, 11.1]]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 0.7, 0, Math.PI * 2);
    ctx.fill();
  }

  // C-shaped left handle
  ctx.strokeStyle = '#332c28';
  ctx.lineWidth = 4.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(-10.5, -1, 5.4, Math.PI * 0.48, Math.PI * 1.52);
  ctx.stroke();
  ctx.strokeStyle = '#efe6d8';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(-10.5, -1, 5.4, Math.PI * 0.48, Math.PI * 1.52);
  ctx.stroke();

  // Glazed cream stoneware ceramic mug body
  const mugGrad = ctx.createLinearGradient(-10.5, 0, 10.5, 0);
  mugGrad.addColorStop(0.0, '#fbf8f2');
  mugGrad.addColorStop(0.28, '#fffcf7');
  mugGrad.addColorStop(0.70, '#efe6d8');
  mugGrad.addColorStop(1.0, '#d8ccbb');
  ctx.fillStyle = mugGrad;
  ctx.strokeStyle = '#36322f';
  ctx.lineWidth = 1.65;
  ctx.beginPath();
  ctx.moveTo(-10.5, -10.5);
  ctx.lineTo(-9.2, 8.2);
  ctx.quadraticCurveTo(0, 12.2, 9.2, 8.2);
  ctx.lineTo(10.5, -10.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Specular glaze streak
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.lineWidth = 2.0;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-6.2, -7.8);
  ctx.lineTo(-5.5, 5.8);
  ctx.stroke();

  // Rim + dark espresso
  ctx.fillStyle = '#faf6ee';
  ctx.beginPath();
  ctx.ellipse(0, -10.5, 10.5, 4.1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = hot > 0.4 ? '#3d2011' : '#2b170d';
  ctx.beginPath();
  ctx.ellipse(0, -10.2, 8.4, 2.9, 0, 0, Math.PI * 2);
  ctx.fill();

  if (hot > 0.04) {
    ctx.save();
    ctx.globalAlpha *= hot;
    ctx.fillStyle = '#f2dfc2';
    ctx.beginPath();
    ctx.moveTo(0, -8.5);
    ctx.bezierCurveTo(-3.6, -10.0, -3.2, -12.3, 0, -10.8);
    ctx.bezierCurveTo(3.2, -12.3, 3.6, -10.0, 0, -8.5);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 250, 240, 0.45)';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.arc(-1.8, -10.4, 4.8, 0.35, Math.PI * 0.95);
    ctx.stroke();
    ctx.restore();
  }

  drawMiniFishEmblem(
    ctx,
    0,
    0.2,
    hot > 0.4 ? '#ffd65c' : '#bfa678',
    hot > 0.4 ? '#9c6e18' : '#7a6342',
    1,
  );
}

function paintIcedTumbler2D(ctx: CanvasRenderingContext2D, hot: number): void {
  // Contact shadow + sleek slate coaster
  ctx.fillStyle = 'rgba(20, 24, 34, 0.24)';
  ctx.beginPath();
  ctx.ellipse(0, 12.6, 15.2, 5.6, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#3a4152';
  ctx.strokeStyle = '#1f232e';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.ellipse(0, 10.8, 13.4, 4.7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Clear tapered iced-coffee cup body with layered espresso + milk gradient
  const cupGrad = ctx.createLinearGradient(0, -12, 0, 10);
  cupGrad.addColorStop(0.0, '#d8b48c');
  cupGrad.addColorStop(0.32, '#8b5732');
  cupGrad.addColorStop(0.68, '#4a2613');
  cupGrad.addColorStop(1.0, '#2c150a');
  ctx.fillStyle = cupGrad;
  ctx.strokeStyle = '#2d292a';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-10.2, -11.4);
  ctx.lineTo(-7.6, 9.2);
  ctx.quadraticCurveTo(0, 12.6, 7.6, 9.2);
  ctx.lineTo(10.2, -11.4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Translucent ice cubes floating near upper cup
  ctx.fillStyle = 'rgba(235, 248, 255, 0.45)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.lineWidth = 0.8;
  for (const [ix, iy, rot] of [[-4.8, -8.4, -0.18], [3.6, -7.8, 0.22]] as const) {
    ctx.save();
    ctx.translate(ix, iy);
    ctx.rotate(rot);
    traceRoundedRect2D(ctx, -2.8, -2.2, 5.6, 4.4, 1.1);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Kraft cardboard grip sleeve wrapping the middle
  const sleeveGrad = ctx.createLinearGradient(-9.4, 0, 9.4, 0);
  sleeveGrad.addColorStop(0.0, '#d4a673');
  sleeveGrad.addColorStop(0.35, '#e2b98a');
  sleeveGrad.addColorStop(0.75, '#c89763');
  sleeveGrad.addColorStop(1.0, '#a87a49');
  ctx.fillStyle = sleeveGrad;
  ctx.strokeStyle = '#6b4723';
  ctx.lineWidth = 1.15;
  ctx.beginPath();
  ctx.moveTo(-9.3, -3.4);
  ctx.lineTo(-8.4, 4.8);
  ctx.quadraticCurveTo(0, 7.2, 8.4, 4.8);
  ctx.lineTo(9.3, -3.4);
  ctx.quadraticCurveTo(0, -1.2, -9.3, -3.4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  drawMiniFishEmblem(
    ctx,
    0,
    1.5,
    hot > 0.4 ? '#ffe082' : '#fff5e0',
    '#6b4723',
    0.85,
  );

  // Glass specular highlight along left side
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.58)';
  ctx.lineWidth = 1.7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-6.6, -9.2);
  ctx.lineTo(-5.0, 6.8);
  ctx.stroke();

  // Clear dome snap-on lid
  const domeGrad = ctx.createLinearGradient(-10, -17, 10, -10);
  domeGrad.addColorStop(0.0, 'rgba(244, 252, 255, 0.72)');
  domeGrad.addColorStop(0.55, 'rgba(218, 236, 248, 0.42)');
  domeGrad.addColorStop(1.0, 'rgba(182, 206, 224, 0.55)');
  ctx.fillStyle = domeGrad;
  ctx.strokeStyle = '#475468';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-10.8, -11.2);
  ctx.quadraticCurveTo(-9.4, -19.2, 0, -19.2);
  ctx.quadraticCurveTo(9.4, -19.2, 10.8, -11.2);
  ctx.quadraticCurveTo(0, -8.4, -10.8, -11.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Rim ring
  ctx.strokeStyle = '#f0f7fc';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(0, -11.2, 10.7, 3.2, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Mint green straw angled out top-right
  ctx.strokeStyle = '#1f5a4a';
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(1.2, -16.8);
  ctx.lineTo(6.2, -24.6);
  ctx.stroke();

  ctx.strokeStyle = hot > 0.4 ? '#6ef0c8' : '#4ec9a6';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(1.2, -16.8);
  ctx.lineTo(6.2, -24.6);
  ctx.stroke();
}

function paintMatchaBowl2D(ctx: CanvasRenderingContext2D, hot: number): void {
  // Shadow + warm bamboo slat coaster
  ctx.fillStyle = 'rgba(22, 24, 31, 0.22)';
  ctx.beginPath();
  ctx.ellipse(0, 12.2, 16.4, 6.0, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#d3b27c';
  ctx.strokeStyle = '#6c522a';
  ctx.lineWidth = 1.35;
  ctx.beginPath();
  ctx.ellipse(0, 10.2, 15.0, 5.1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = 'rgba(108, 82, 42, 0.35)';
  ctx.lineWidth = 0.8;
  for (const sy of [8.4, 10.4, 12.2]) {
    ctx.beginPath();
    ctx.moveTo(-11.5, sy);
    ctx.lineTo(11.5, sy);
    ctx.stroke();
  }

  // Raw stoneware foot ring
  ctx.fillStyle = '#8b6d54';
  ctx.strokeStyle = '#3f2e21';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.ellipse(0, 9.2, 8.2, 3.0, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Wide handleless celadon-jade Japanese Yunomi tea bowl
  const bowlGrad = ctx.createLinearGradient(-12, 0, 12, 0);
  bowlGrad.addColorStop(0.0, '#cfe0cf');
  bowlGrad.addColorStop(0.30, '#e3efe2');
  bowlGrad.addColorStop(0.72, '#a7c3a9');
  bowlGrad.addColorStop(1.0, '#7c9c80');
  ctx.fillStyle = bowlGrad;
  ctx.strokeStyle = '#2d3b31';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-11.8, -8.2);
  ctx.bezierCurveTo(-12.4, 2.8, -9.2, 9.8, 0, 10.0);
  ctx.bezierCurveTo(9.2, 9.8, 12.4, 2.8, 11.8, -8.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Subtle hand-thrown horizontal potter's wheel ribs
  ctx.strokeStyle = 'rgba(45, 59, 49, 0.16)';
  ctx.lineWidth = 0.9;
  for (const ry of [-2.4, 2.0, 5.4]) {
    ctx.beginPath();
    ctx.moveTo(-10.2, ry);
    ctx.quadraticCurveTo(0, ry + 2.2, 10.2, ry);
    ctx.stroke();
  }

  // Celadon specular highlight
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.lineWidth = 1.9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-7.6, -5.2);
  ctx.quadraticCurveTo(-7.8, 1.4, -5.4, 5.4);
  ctx.stroke();

  // Bowl rim + vibrant ceremonial Uji matcha top
  ctx.fillStyle = '#e7f2e6';
  ctx.strokeStyle = '#2d3b31';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(0, -8.2, 11.8, 4.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = hot > 0.4 ? '#5ea646' : '#4a8837';
  ctx.beginPath();
  ctx.ellipse(0, -8.0, 9.6, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Whisked matcha microfoam crescent
  ctx.fillStyle = hot > 0.4 ? '#a7df7c' : '#85bc64';
  ctx.beginPath();
  ctx.ellipse(-1.4, -8.2, 5.2, 1.8, -0.1, 0, Math.PI * 2);
  ctx.fill();

  // Gold sakura petal badge on front of bowl
  ctx.fillStyle = hot > 0.4 ? '#f6d56f' : '#cfb167';
  ctx.strokeStyle = '#7c6222';
  ctx.lineWidth = 0.7;
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
    ctx.beginPath();
    ctx.ellipse(Math.cos(a) * 2.2, 0.8 + Math.sin(a) * 2.0, 1.35, 0.9, a, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#fff5d1';
  ctx.beginPath();
  ctx.arc(0, 0.8, 0.9, 0, Math.PI * 2);
  ctx.fill();
}

function paintCatEarMug2D(ctx: CanvasRenderingContext2D, hot: number): void {
  // Soft cream-lavender coaster
  ctx.fillStyle = 'rgba(26, 22, 34, 0.22)';
  ctx.beginPath();
  ctx.ellipse(0, 12, 15.8, 6.0, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#f2e4ec';
  ctx.strokeStyle = '#7c556a';
  ctx.lineWidth = 1.35;
  ctx.beginPath();
  ctx.ellipse(0, 10, 14.2, 5.0, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Sakura pink handle
  ctx.strokeStyle = '#472c38';
  ctx.lineWidth = 4.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(-10.4, -0.8, 5.3, Math.PI * 0.48, Math.PI * 1.52);
  ctx.stroke();
  ctx.strokeStyle = '#f8c8d8';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(-10.4, -0.8, 5.3, Math.PI * 0.48, Math.PI * 1.52);
  ctx.stroke();

  // Pointed cat ears rising on left & right rim
  for (const side of [-1, 1] as const) {
    ctx.fillStyle = '#f9cede';
    ctx.strokeStyle = '#472c38';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(side * 4.0, -11.4);
    ctx.lineTo(side * 9.8, -18.2);
    ctx.lineTo(side * 10.6, -10.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fff4f7';
    ctx.beginPath();
    ctx.moveTo(side * 5.8, -11.8);
    ctx.lineTo(side * 9.1, -15.9);
    ctx.lineTo(side * 9.5, -11.2);
    ctx.closePath();
    ctx.fill();
  }

  // Sakura pink glazed mug body
  const bodyGrad = ctx.createLinearGradient(-10.5, 0, 10.5, 0);
  bodyGrad.addColorStop(0.0, '#fde2ec');
  bodyGrad.addColorStop(0.30, '#fff0f5');
  bodyGrad.addColorStop(0.72, '#f6bdd0');
  bodyGrad.addColorStop(1.0, '#df9bb3');
  ctx.fillStyle = bodyGrad;
  ctx.strokeStyle = '#472c38';
  ctx.lineWidth = 1.65;
  ctx.beginPath();
  ctx.moveTo(-10.4, -10.2);
  ctx.lineTo(-9.0, 8.2);
  ctx.quadraticCurveTo(0, 12.2, 9.0, 8.2);
  ctx.lineTo(10.4, -10.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Specular glaze streak
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.80)';
  ctx.lineWidth = 1.9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-6.2, -7.2);
  ctx.lineTo(-5.4, 5.6);
  ctx.stroke();

  // Rim + rich cocoa / rose latte top
  ctx.fillStyle = '#fff2f6';
  ctx.beginPath();
  ctx.ellipse(0, -10.2, 10.4, 3.9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = hot > 0.4 ? '#5a3222' : '#402216';
  ctx.beginPath();
  ctx.ellipse(0, -9.9, 8.3, 2.7, 0, 0, Math.PI * 2);
  ctx.fill();

  if (hot > 0.04) {
    ctx.save();
    ctx.globalAlpha *= hot;
    ctx.fillStyle = '#fce5d4';
    ctx.beginPath();
    ctx.ellipse(0, -9.9, 3.4, 1.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Cute gold cat-face charm on mug front
  ctx.fillStyle = hot > 0.4 ? '#ffd666' : '#d6b46e';
  ctx.strokeStyle = '#7e551f';
  ctx.lineWidth = 0.75;
  ctx.beginPath();
  ctx.arc(0, 0.8, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // tiny gold ears on charm
  for (const side of [-1, 1] as const) {
    ctx.beginPath();
    ctx.moveTo(side * 1.1, -1.8);
    ctx.lineTo(side * 2.9, -3.5);
    ctx.lineTo(side * 3.0, -0.7);
    ctx.closePath();
    ctx.fill();
  }
  // tiny smiling whiskers
  ctx.strokeStyle = '#7e551f';
  ctx.lineWidth = 0.75;
  ctx.beginPath();
  ctx.moveTo(-1.1, 0.7);
  ctx.lineTo(-1.1, 0.8);
  ctx.moveTo(1.1, 0.7);
  ctx.lineTo(1.1, 0.8);
  ctx.stroke();
}

function paintThermosTumbler2D(ctx: CanvasRenderingContext2D, hot: number): void {
  // Shadow + dark titanium coaster ring
  ctx.fillStyle = 'rgba(18, 22, 28, 0.25)';
  ctx.beginPath();
  ctx.ellipse(0, 12.4, 14.5, 5.2, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#252c36';
  ctx.strokeStyle = '#141920';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.ellipse(0, 10.6, 11.8, 4.1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Sleek tapered forest-teal anodized insulated tumbler body
  const bodyGrad = ctx.createLinearGradient(-10, 0, 10, 0);
  bodyGrad.addColorStop(0.0, '#1e4b4f');
  bodyGrad.addColorStop(0.28, '#347478');
  bodyGrad.addColorStop(0.62, '#22585c');
  bodyGrad.addColorStop(1.0, '#14363a');
  ctx.fillStyle = bodyGrad;
  ctx.strokeStyle = '#132126';
  ctx.lineWidth = 1.55;
  ctx.beginPath();
  ctx.moveTo(-9.6, -12.6);
  ctx.lineTo(-8.2, 9.2);
  ctx.quadraticCurveTo(0, 12.2, 8.2, 9.2);
  ctx.lineTo(9.6, -12.6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Brushed metallic vertical sheen
  ctx.strokeStyle = 'rgba(198, 245, 242, 0.48)';
  ctx.lineWidth = 2.0;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-5.0, -9.2);
  ctx.lineTo(-4.4, 7.2);
  ctx.stroke();

  // Titanium collar ring below lid
  const collarGrad = ctx.createLinearGradient(-9.8, 0, 9.8, 0);
  collarGrad.addColorStop(0.0, '#a6b1bc');
  collarGrad.addColorStop(0.35, '#eef3f7');
  collarGrad.addColorStop(0.75, '#96a2ae');
  collarGrad.addColorStop(1.0, '#6a7480');
  ctx.fillStyle = collarGrad;
  ctx.strokeStyle = '#252c36';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-9.7, -12.8);
  ctx.lineTo(-9.5, -9.8);
  ctx.quadraticCurveTo(0, -7.8, 9.5, -9.8);
  ctx.lineTo(9.7, -12.8);
  ctx.quadraticCurveTo(0, -10.8, -9.7, -12.8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Matte charcoal sip lid
  ctx.fillStyle = '#2a303a';
  ctx.strokeStyle = '#141820';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(0, -13.2, 9.8, 3.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Sip latch & warm indicator dot
  ctx.fillStyle = '#3f4856';
  traceRoundedRect2D(ctx, -4.4, -15.4, 8.8, 2.8, 1.3);
  ctx.fill();
  ctx.stroke();

  if (hot > 0.08) {
    ctx.fillStyle = '#6cf0cb';
    ctx.beginPath();
    ctx.arc(4.8, -13.1, 1.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Laser-etched silver fish emblem
  drawMiniFishEmblem(
    ctx,
    0,
    -0.6,
    hot > 0.4 ? '#9ef5e2' : '#d2dde4',
    '#14363a',
    0.9,
  );
}

export function paintMoyuPiggyBank2D(
  ctx: CanvasRenderingContext2D,
  p: MoyuPiggyBank2DParams,
): void {
  const display = formatPiggyScreenDisplay(p.state, p.compact);

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(p.scaleX, p.scaleY);

  // Contact shadow
  ctx.fillStyle = 'rgba(22, 24, 31, 0.22)';
  ctx.beginPath();
  ctx.ellipse(0, 24, 33, 8.5, 0, 0, Math.PI * 2);
  ctx.fill();

  if (p.style === 'cyber') {
    paintCyberVaultShell2D(ctx, p.hoverAmt);
  } else {
    paintOrganicPiggyShell2D(ctx, p.style, p.hoverAmt);
  }

  // Front recessed bezel + dark OLED readout screen
  const scrW = 48;
  const scrH = 26;
  const scrX = -scrW * 0.5;
  const scrY = -9;

  const bezelColors = getPiggyBezelTheme(p.style, p.hoverAmt);
  ctx.fillStyle = bezelColors.fill;
  ctx.strokeStyle = bezelColors.stroke;
  ctx.lineWidth = 1.25;
  traceRoundedRect2D(ctx, scrX - 2.6, scrY - 2.6, scrW + 5.2, scrH + 5.2, p.style === 'cyber' ? 4.6 : 6.2);
  ctx.fill();
  ctx.stroke();

  const screenGrad = ctx.createLinearGradient(0, scrY, 0, scrY + scrH);
  if (p.style === 'cyber') {
    screenGrad.addColorStop(0, '#09121a');
    screenGrad.addColorStop(1, '#0f1e2b');
  } else {
    screenGrad.addColorStop(0, '#0f1119');
    screenGrad.addColorStop(1, '#181c28');
  }
  ctx.fillStyle = screenGrad;
  traceRoundedRect2D(ctx, scrX, scrY, scrW, scrH, p.style === 'cyber' ? 3.2 : 4.4);
  ctx.fill();

  const isCyber = p.style === 'cyber';
  ctx.strokeStyle =
    display.mode === 'fishing' || display.mode === 'milestone'
      ? isCyber
        ? 'rgba(93, 242, 214, 0.80)'
        : 'rgba(245, 196, 81, 0.68)'
      : display.mode === 'setup'
        ? 'rgba(255, 214, 112, 0.62)'
        : isCyber
          ? 'rgba(93, 242, 214, 0.34)'
          : 'rgba(255, 248, 224, 0.18)';
  ctx.lineWidth = 0.85;
  traceRoundedRect2D(ctx, scrX + 0.6, scrY + 0.6, scrW - 1.2, scrH - 1.2, isCyber ? 2.6 : 3.8);
  ctx.stroke();

  if (!p.compact) {
    const dotColor =
      display.mode === 'fishing' || display.mode === 'milestone'
        ? isCyber
          ? '#5df2d6'
          : '#f5c451'
        : display.mode === 'working'
          ? isCyber
            ? '#64f5b4'
            : '#8fe06a'
          : display.mode === 'setup'
            ? '#ffcf66'
            : '#8f96a6';
    ctx.fillStyle = dotColor;
    ctx.beginPath();
    ctx.arc(scrX + 4.5, scrY + 4.6, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }

  const textColor =
    display.mode === 'fishing' || display.mode === 'milestone' || display.mode === 'setup'
      ? isCyber
        ? '#7fffe8'
        : '#ffe082'
      : display.mode === 'working'
        ? isCyber
          ? '#e4fff9'
          : '#fff7e6'
        : '#c7ccd8';
  ctx.fillStyle = textColor;
  let fontSize = p.compact ? 12.5 : display.mode === 'setup' ? 9.5 : 11;
  ctx.font = `800 ${fontSize}px "JetBrains Mono", ui-monospace, "SF Mono", system-ui, sans-serif`;
  const maxTextW = scrW - 6;
  while (fontSize > 6.5 && ctx.measureText(display.primary).width > maxTextW) {
    fontSize -= 0.5;
    ctx.font = `800 ${fontSize}px "JetBrains Mono", ui-monospace, "SF Mono", system-ui, sans-serif`;
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(display.primary, 0, scrY + scrH * 0.48, maxTextW);

  if (p.state.hasSalary && display.mode !== 'milestone') {
    const barX = scrX + 4;
    const barY = scrY + scrH - 4.2;
    const barW = scrW - 8;
    const barH = 2.0;
    ctx.fillStyle = isCyber ? 'rgba(93, 242, 214, 0.16)' : 'rgba(255, 248, 232, 0.16)';
    traceRoundedRect2D(ctx, barX, barY, barW, barH, 1);
    ctx.fill();
    const workW = (barW * display.workPct) / 100;
    const fishW = (barW * display.fishPct) / 100;
    if (workW > 0.3) {
      ctx.fillStyle = isCyber ? '#5df2d6' : '#8fe06a';
      ctx.fillRect(barX, barY, workW, barH);
    }
    if (fishW > 0.3) {
      ctx.fillStyle = '#f5c451';
      ctx.fillRect(barX + workW, barY, fishW, barH);
    }
  }

  // Front decorative overlays (Maneki collar bell, Sakura blush)
  if (p.style === 'maneki') {
    // Crimson silk collar arc below screen + golden bell
    ctx.strokeStyle = '#c82b2e';
    ctx.lineWidth = 3.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 4, 21.5, Math.PI * 0.28, Math.PI * 0.72);
    ctx.stroke();

    ctx.fillStyle = '#f6cc4d';
    ctx.strokeStyle = '#7e5614';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(0, 23.6, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#7e5614';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-3.2, 24.0);
    ctx.lineTo(3.2, 24.0);
    ctx.stroke();
  } else if (p.style === 'sakura') {
    // Soft rosy cheek blush beside bezel
    ctx.fillStyle = 'rgba(244, 118, 152, 0.34)';
    ctx.beginPath();
    ctx.ellipse(-28.6, 5.5, 3.6, 2.2, 0, 0, Math.PI * 2);
    ctx.ellipse(28.6, 5.5, 3.6, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function getPiggyBezelTheme(
  style: MoyuPiggyBankStyle,
  hoverAmt: number,
): { fill: string; stroke: string } {
  const hovered = hoverAmt > 0.2;
  switch (style) {
    case 'sakura':
      return { fill: hovered ? '#f6c3b6' : '#eaa999', stroke: '#7e4842' };
    case 'maneki':
      return { fill: hovered ? '#f7d164' : '#e6bc4e', stroke: '#7e5416' };
    case 'gold':
      return { fill: hovered ? '#cf3438' : '#b22528', stroke: '#ffd666' };
    case 'cyber':
      return { fill: hovered ? '#5df2d6' : '#3ebfb0', stroke: '#10242c' };
    case 'classic':
    default:
      return { fill: hovered ? '#f4cd68' : '#e6bc58', stroke: '#6f4f16' };
  }
}

function paintOrganicPiggyShell2D(
  ctx: CanvasRenderingContext2D,
  style: Exclude<MoyuPiggyBankStyle, 'cyber'>,
  _hoverAmt: number,
): void {
  const palette =
    style === 'sakura'
      ? {
          foot: '#f0b8ca',
          earOuter: '#fbd6e2',
          earInner: '#ee8aa9',
          body0: '#fff5f8',
          body1: '#f9ccd9',
          body2: '#e2a3b8',
          stroke: '#4e2e3b',
          slotFill: '#f1b2a1',
          slotStroke: '#7d4b42',
        }
      : style === 'maneki'
        ? {
            foot: '#e7eaf0',
            earOuter: '#ffffff',
            earInner: '#d9423a',
            body0: '#ffffff',
            body1: '#f4f6fa',
            body2: '#d9dfe8',
            stroke: '#30343f',
            slotFill: '#f2c852',
            slotStroke: '#805717',
          }
        : style === 'gold'
          ? {
              foot: '#d6a02c',
              earOuter: '#f8d568',
              earInner: '#ffe89c',
              body0: '#fff6c7',
              body1: '#f1c246',
              body2: '#c48a16',
              stroke: '#5a3b0c',
              slotFill: '#c92e32',
              slotStroke: '#5a1618',
            }
          : {
              foot: '#e5dac9',
              earOuter: '#f6efe4',
              earInner: '#f3bdb2',
              body0: '#fffcf7',
              body1: '#f3ebde',
              body2: '#dbd0be',
              stroke: '#36322f',
              slotFill: '#edc258',
              slotStroke: '#7c5a18',
            };

  // Stubby front & back feet
  ctx.fillStyle = palette.foot;
  ctx.strokeStyle = palette.stroke;
  ctx.lineWidth = 1.5;
  for (const fx of [-18, 18]) {
    ctx.beginPath();
    ctx.ellipse(fx, 21.5, 6.2, 4.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Ears on top (pointed cat ears for Maneki-Neko, rounded pig ears for others)
  for (const side of [-1, 1] as const) {
    ctx.save();
    if (style === 'maneki') {
      ctx.translate(side * 19.5, -18.0);
      ctx.rotate(side * 0.24);
      ctx.fillStyle = palette.earOuter;
      ctx.strokeStyle = palette.stroke;
      ctx.lineWidth = 1.55;
      ctx.beginPath();
      ctx.moveTo(-7.2, 6.5);
      ctx.lineTo(0, -11.5);
      ctx.lineTo(7.2, 6.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = palette.earInner;
      ctx.beginPath();
      ctx.moveTo(-3.8, 4.4);
      ctx.lineTo(0, -6.5);
      ctx.lineTo(3.8, 4.4);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.translate(side * 19.5, -18.5);
      ctx.rotate(side * 0.34);
      ctx.fillStyle = palette.earOuter;
      ctx.strokeStyle = palette.stroke;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, 6.8, 8.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = palette.earInner;
      ctx.beginPath();
      ctx.ellipse(0, 0.8, 3.8, 5.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Glazed ceramic / metallic body
  const bodyGrad = ctx.createRadialGradient(-10, -10, 4, 0, 2, 36);
  bodyGrad.addColorStop(0.0, palette.body0);
  bodyGrad.addColorStop(0.60, palette.body1);
  bodyGrad.addColorStop(1.0, palette.body2);
  ctx.fillStyle = bodyGrad;
  ctx.strokeStyle = palette.stroke;
  ctx.lineWidth = 1.75;
  ctx.beginPath();
  ctx.ellipse(0, 2, 33, 24, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Soft top-left ceramic sheen
  ctx.strokeStyle = style === 'gold' ? 'rgba(255, 252, 224, 0.88)' : 'rgba(255, 255, 255, 0.72)';
  ctx.lineWidth = 2.0;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(-8, -4, 18, Math.PI * 1.12, Math.PI * 1.46);
  ctx.stroke();

  // Coin slot collar on top crown
  ctx.fillStyle = palette.slotFill;
  ctx.strokeStyle = palette.slotStroke;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.ellipse(0, -21.2, 10.5, 3.3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#191411';
  traceRoundedRect2D(ctx, -6.4, -22.2, 12.8, 2.2, 1.1);
  ctx.fill();

  // Style-specific crown accessories
  if (style === 'sakura') {
    // 5-petal pearl blossom beside right ear
    ctx.save();
    ctx.translate(15.5, -17.0);
    ctx.fillStyle = '#fff5f8';
    ctx.strokeStyle = '#c97895';
    ctx.lineWidth = 0.75;
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5;
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * 3.2, Math.sin(a) * 3.2, 2.4, 1.7, a, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = '#f8c852';
    ctx.beginPath();
    ctx.arc(0, 0, 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (style === 'gold') {
    // Royal mini 3-point crown perched beside coin slot
    ctx.save();
    ctx.translate(14.5, -22.2);
    ctx.rotate(0.24);
    ctx.fillStyle = '#ffe066';
    ctx.strokeStyle = '#734b0c';
    ctx.lineWidth = 1.05;
    ctx.beginPath();
    ctx.moveTo(-6.2, 3.5);
    ctx.lineTo(-7.2, -4.2);
    ctx.lineTo(-2.8, -0.5);
    ctx.lineTo(0, -5.8);
    ctx.lineTo(2.8, -0.5);
    ctx.lineTo(7.2, -4.2);
    ctx.lineTo(6.2, 3.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#d93238';
    ctx.beginPath();
    ctx.arc(0, 0.8, 1.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (style === 'maneki') {
    // Subtle lucky calico ear-base dot accent
    ctx.fillStyle = '#f1b952';
    ctx.beginPath();
    ctx.ellipse(-18.5, -13.0, 3.8, 2.4, -0.35, 0, Math.PI * 2);
    ctx.fill();
  }
}

function paintCyberVaultShell2D(ctx: CanvasRenderingContext2D, hoverAmt: number): void {
  // Brushed titanium feet pads
  ctx.fillStyle = '#4e596e';
  ctx.strokeStyle = '#141822';
  ctx.lineWidth = 1.4;
  for (const fx of [-20, 20]) {
    traceRoundedRect2D(ctx, fx - 5.5, 19.5, 11, 5.2, 2.0);
    ctx.fill();
    ctx.stroke();
  }

  // Right-side rotary safe vault dial
  ctx.fillStyle = '#465266';
  ctx.strokeStyle = '#121620';
  ctx.lineWidth = 1.4;
  traceRoundedRect2D(ctx, 29.5, -5.5, 6.2, 13.0, 2.4);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#5df2d6';
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.moveTo(32.5, -3.0);
  ctx.lineTo(32.5, 5.0);
  ctx.stroke();

  // Beveled obsidian mini-safe chassis
  const bodyGrad = ctx.createLinearGradient(-32, -22, 32, 24);
  bodyGrad.addColorStop(0.0, '#3a4459');
  bodyGrad.addColorStop(0.42, '#252c3d');
  bodyGrad.addColorStop(1.0, '#141924');
  ctx.fillStyle = bodyGrad;
  ctx.strokeStyle = '#0c1018';
  ctx.lineWidth = 1.8;
  traceRoundedRect2D(ctx, -32, -21, 64, 44, 10.5);
  ctx.fill();
  ctx.stroke();

  // Subtle chamfer highlight along upper bevel
  ctx.strokeStyle = 'rgba(182, 212, 245, 0.28)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-22, -19.2);
  ctx.lineTo(22, -19.2);
  ctx.stroke();

  // Four corner hex bolts
  ctx.fillStyle = '#6f7d96';
  for (const [rx, ry] of [[-27.5, -15.5], [27.5, -15.5], [-27.5, 17.5], [27.5, 17.5]]) {
    ctx.beginPath();
    ctx.arc(rx, ry, 1.55, 0, Math.PI * 2);
    ctx.fill();
  }

  // Top cyan-mint LED coin slot module
  ctx.fillStyle = '#1a2230';
  ctx.strokeStyle = hoverAmt > 0.2 ? '#7fffe8' : '#4ad6be';
  ctx.lineWidth = 1.15;
  traceRoundedRect2D(ctx, -11.5, -24.0, 23, 5.2, 2.2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#080c12';
  traceRoundedRect2D(ctx, -7.2, -22.5, 14.4, 2.2, 1.0);
  ctx.fill();
}

export interface MoyuTodoStand2DParams {
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  hoverAmt: number;
  style: MoyuTodoStandStyle;
  state: MoyuTodoDisplayState;
  compact: boolean;
}

export function paintMoyuTodoStand2D(
  ctx: CanvasRenderingContext2D,
  p: MoyuTodoStand2DParams,
): void {
  const display = formatTodoStandDisplay(p.state, p.compact);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(p.scaleX, p.scaleY);

  // Contact shadow
  ctx.fillStyle = 'rgba(20, 24, 32, 0.22)';
  ctx.beginPath();
  ctx.ellipse(0, 22, 22, 6.2, 0, 0, Math.PI * 2);
  ctx.fill();

  const isCyber = p.style === 'cyber';
  const boardBg =
    p.style === 'wood'
      ? '#8d5b34'
      : p.style === 'sakura'
        ? '#f6cddb'
        : p.style === 'cat'
          ? '#efe1cc'
          : isCyber
            ? '#1d2534'
            : '#ece5d6';
  const boardStroke = isCyber ? '#5df2d6' : '#3d3328';

  // Angled easel backboard
  ctx.fillStyle = boardBg;
  ctx.strokeStyle = boardStroke;
  ctx.lineWidth = 1.5;
  traceRoundedRect2D(ctx, -18, -22, 36, 42, 4.5);
  ctx.fill();
  ctx.stroke();

  // Inner paper pad
  ctx.fillStyle = isCyber ? '#0b1420' : '#fffdf5';
  traceRoundedRect2D(ctx, -14.5, -17, 29, 32, 2.6);
  ctx.fill();

  // Top clip / cat ears
  if (p.style === 'cat') {
    ctx.fillStyle = '#efe1cc';
    ctx.strokeStyle = '#3d3328';
    ctx.lineWidth = 1.2;
    for (const side of [-1, 1] as const) {
      ctx.beginPath();
      ctx.moveTo(side * 6, -22);
      ctx.lineTo(side * 12, -30);
      ctx.lineTo(side * 14, -21);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = isCyber ? '#5df2d6' : '#e4be58';
    traceRoundedRect2D(ctx, -7, -25, 14, 5, 1.8);
    ctx.fill();
  }

  // Counter badge text
  ctx.fillStyle = display.mode === 'done' ? '#2c7a3f' : isCyber ? '#7fffe8' : '#3d3022';
  ctx.font = '800 10px "JetBrains Mono", ui-monospace, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(display.mode === 'done' ? '✓' : display.badge, 0, -2);

  ctx.restore();
}
