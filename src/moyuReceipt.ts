import { t } from './i18n';
import {
  formatDurationHm,
  formatYuanFromCents,
  rankBadgeUrl,
  rankLabelKey,
  rankQuoteKey,
  type MoyuDailyReport,
} from './moyuTypes';

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawReceiptLine(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  left: string,
  right: string,
  accentColor?: string,
  boldRight = false,
): void {
  ctx.fillStyle = '#5a5d66';
  ctx.font = '500 11px "Segoe UI", "PingFang SC", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(left, x, y);

  ctx.fillStyle = accentColor ?? '#181a22';
  ctx.font = `${boldRight ? '700' : '600'} 11.5px "SF Mono", "Consolas", "PingFang SC", monospace`;
  ctx.textAlign = 'right';
  ctx.fillText(right, x + w, y);
}

function wrapReceiptText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const ch of Array.from(text)) {
    const candidate = line + ch;
    if (ctx.measureText(candidate).width > maxW && line.length > 0) {
      const lastSpace = line.lastIndexOf(' ');
      if (lastSpace > 4 && ch !== ' ') {
        lines.push(line.slice(0, lastSpace));
        line = line.slice(lastSpace + 1) + ch;
      } else {
        lines.push(line);
        line = ch;
      }
    } else {
      line = candidate;
    }
  }
  if (line.trim()) lines.push(line.trim());
  return lines.slice(0, 3);
}

function traceReceiptPaperPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  toothW = 8,
  toothH = 5,
): void {
  const steps = Math.max(8, Math.floor(w / toothW));
  const stepW = w / steps;
  ctx.beginPath();
  ctx.moveTo(x, y + toothH);
  for (let i = 0; i < steps; i++) {
    const tx = x + (i + 0.5) * stepW;
    const nx = x + (i + 1) * stepW;
    ctx.lineTo(tx, y);
    ctx.lineTo(nx, y + toothH);
  }
  ctx.lineTo(x + w, y + h - toothH);
  for (let i = steps - 1; i >= 0; i--) {
    const tx = x + (i + 0.5) * stepW;
    const px = x + i * stepW;
    ctx.lineTo(tx, y + h);
    ctx.lineTo(px, y + h - toothH);
  }
  ctx.closePath();
}

export async function renderMoyuReceiptPngDataUrl(report: MoyuDailyReport): Promise<string> {
  const logicalW = 360;
  const logicalH = 540;
  const canvas = document.createElement('canvas');
  canvas.width = logicalW * 2;
  canvas.height = logicalH * 2;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to create 2D canvas context');
  }
  ctx.scale(2, 2);

  const badgeImg = await loadImage(rankBadgeUrl(report.rankId));

  // Obsidian backdrop matching KuroCat desktop styling
  const bg = ctx.createLinearGradient(0, 0, logicalW, logicalH);
  bg.addColorStop(0, '#181a24');
  bg.addColorStop(1, '#101219');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, logicalW, logicalH);

  // Subtle top ambient gold/lime corner glow
  const glow = ctx.createRadialGradient(logicalW * 0.5, 45, 10, logicalW * 0.5, 45, 220);
  glow.addColorStop(0, 'rgba(245, 196, 81, 0.16)');
  glow.addColorStop(1, 'rgba(245, 196, 81, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, logicalW, logicalH);

  // Cream thermal paper card with serrated zig-zag top & bottom
  const cardX = 24;
  const cardY = 18;
  const cardW = logicalW - 48;
  const cardH = logicalH - 36;
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 8;
  traceReceiptPaperPath(ctx, cardX, cardY, cardW, cardH);
  ctx.fillStyle = '#fbf8ef';
  ctx.fill();
  ctx.restore();

  const innerX = cardX + 20;
  const innerW = cardW - 40;
  const centerX = logicalW * 0.5;

  // Brand + title header
  ctx.fillStyle = '#8b6a24';
  ctx.font = '700 9.5px "SF Mono", "Consolas", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('KUROCAT · MOYU LEDGER', centerX, cardY + 26);

  ctx.fillStyle = '#181a22';
  ctx.font = '800 16px "Segoe UI", "PingFang SC", system-ui, sans-serif';
  ctx.fillText(t('moyu.report_title'), centerX, cardY + 48);

  const receiptCode = `#MC-${report.date.replace(/-/g, '')}`;
  ctx.fillStyle = '#6c707a';
  ctx.font = '600 10.5px "SF Mono", "Consolas", monospace';
  ctx.fillText(`${receiptCode} · ${report.date}`, centerX, cardY + 67);

  // Dashed divider
  const drawDashed = (y: number) => {
    ctx.save();
    ctx.strokeStyle = '#d8d2c1';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(innerX, y);
    ctx.lineTo(innerX + innerW, y);
    ctx.stroke();
    ctx.restore();
  };

  drawDashed(cardY + 83);

  // Hero earned total callout
  ctx.fillStyle = '#686c76';
  ctx.font = '600 10.5px "Segoe UI", "PingFang SC", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(t('moyu.report_earned_total'), centerX, cardY + 101);

  ctx.fillStyle = '#181a22';
  ctx.font = '800 28px "SF Mono", "Consolas", system-ui, sans-serif';
  ctx.fillText(`¥${formatYuanFromCents(report.earnedTotalCents)}`, centerX, cardY + 127);

  // Dual segment progress bar
  const barX = innerX;
  const barY = cardY + 149;
  const barW = innerW;
  const barH = 9;
  const stdSecs = Math.max(1, report.dailyStandardSeconds);
  const workFrac = Math.min(1, report.workSeconds / stdSecs);
  const fishFrac = Math.min(1 - workFrac, report.fishSeconds / stdSecs);

  ctx.fillStyle = '#ece6d5';
  ctx.beginPath();
  ctx.roundRect(barX, barY, barW, barH, 4.5);
  ctx.fill();

  const workW = Math.round(barW * workFrac);
  const fishW = Math.round(barW * fishFrac);
  if (workW > 0) {
    ctx.fillStyle = '#88bf37';
    ctx.beginPath();
    ctx.roundRect(barX, barY, Math.max(4, workW), barH, fishW > 0 ? [4.5, 0, 0, 4.5] : 4.5);
    ctx.fill();
  }
  if (fishW > 0) {
    ctx.fillStyle = '#df9c1e';
    ctx.beginPath();
    ctx.roundRect(
      barX + workW,
      barY,
      Math.max(4, fishW),
      barH,
      workW > 0 ? [0, 4.5, 4.5, 0] : 4.5,
    );
    ctx.fill();
  }

  drawDashed(cardY + 170);

  // Itemized breakdown rows
  let rowY = cardY + 190;
  const stepY = 23;
  drawReceiptLine(
    ctx,
    innerX,
    rowY,
    innerW,
    t('moyu.report_work_part'),
    `¥${formatYuanFromCents(report.workEarnedCents)} (${formatDurationHm(report.workSeconds)})`,
    '#3e7a19',
  );
  rowY += stepY;
  drawReceiptLine(
    ctx,
    innerX,
    rowY,
    innerW,
    t('moyu.report_fish_part'),
    `¥${formatYuanFromCents(report.fishEarnedCents)} (${formatDurationHm(report.fishSeconds)})`,
    '#b56e08',
    true,
  );
  rowY += stepY;
  drawReceiptLine(
    ctx,
    innerX,
    rowY,
    innerW,
    t('moyu.report_daily_salary'),
    `¥${formatYuanFromCents(report.dailySalaryCents)}`,
  );
  rowY += stepY;
  drawReceiptLine(
    ctx,
    innerX,
    rowY,
    innerW,
    t('moyu.report_fish_ratio'),
    `${report.fishRatioPct.toFixed(1)}%`,
    '#9a5e06',
    true,
  );
  if (report.unloggedSeconds > 0) {
    rowY += stepY;
    drawReceiptLine(
      ctx,
      innerX,
      rowY,
      innerW,
      t('moyu.report_unlogged'),
      formatDurationHm(report.unloggedSeconds),
      '#686c76',
    );
  }

  const div2Y = Math.max(cardY + 292, rowY + 17);
  drawDashed(div2Y);

  // Rank badge PNG + Stamp pill
  const badgeCenterY = div2Y + 56;
  const badgeSize = 84;
  if (badgeImg) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(centerX, badgeCenterY, badgeSize * 0.5, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(
      badgeImg,
      centerX - badgeSize * 0.5,
      badgeCenterY - badgeSize * 0.5,
      badgeSize,
      badgeSize,
    );
    ctx.restore();
  }

  // Tilted ink stamp label
  ctx.save();
  ctx.translate(centerX + 54, badgeCenterY + 24);
  ctx.rotate(-0.14);
  const rankText = t(rankLabelKey(report.rankId));
  ctx.font = '800 10.5px "Segoe UI", "PingFang SC", system-ui, sans-serif';
  const tw = Math.min(118, Math.max(66, ctx.measureText(rankText).width + 18));
  ctx.fillStyle = 'rgba(201, 59, 43, 0.10)';
  ctx.strokeStyle = 'rgba(186, 48, 34, 0.85)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(-tw * 0.5, -11, tw, 22, 4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#b12d1e';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(rankText, 0, 0.5);
  ctx.restore();

  // Rank quote
  const quoteY = badgeCenterY + 58;
  ctx.fillStyle = '#474a54';
  ctx.font = '500 10.5px "Segoe UI", "PingFang SC", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const quoteLines = wrapReceiptText(ctx, t(rankQuoteKey(report.rankId)), innerW - 8);
  quoteLines.forEach((line, idx) => {
    ctx.fillText(line, centerX, quoteY + idx * 14);
  });

  // Decorative faux barcode + local footer near bottom
  const bcY = cardY + cardH - 54;
  drawDashed(bcY - 12);
  let bx = innerX + 8;
  const barWidths = [2, 1, 3, 1, 2, 2, 1, 3, 1, 1, 2, 3, 1, 2, 1, 2, 1, 3, 2, 1, 2, 1, 3, 2, 1, 2, 2, 1, 3, 1];
  ctx.fillStyle = '#24262e';
  for (let i = 0; bx < innerX + innerW - 10; i++) {
    const bw = barWidths[i % barWidths.length];
    if (i % 2 === 0) {
      ctx.fillRect(bx, bcY - 4, bw, 18);
    }
    bx += bw + 1.4;
  }

  ctx.fillStyle = '#7d7f88';
  ctx.font = '600 8.5px "SF Mono", "Consolas", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(t('moyu.report_subtitle'), centerX, cardY + cardH - 18);

  return canvas.toDataURL('image/png');
}
