import * as THREE from 'three';
import type { StudioToyMaterial, StudioToyMaterialOptions } from './designerMaterials3d';
import { formatPiggyScreenDisplay } from './moyuPropFormat';
import type { MoyuPiggyDisplayState } from './moyuVisualTypes';

function makeRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const cr = Math.min(r, hw * 0.45, hh * 0.45);
  const s = new THREE.Shape();
  s.moveTo(-hw + cr, -hh);
  s.lineTo(hw - cr, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + cr);
  s.lineTo(hw, hh - cr);
  s.quadraticCurveTo(hw, hh, hw - cr, hh);
  s.lineTo(-hw + cr, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - cr);
  s.lineTo(-hw, -hh + cr);
  s.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);
  s.closePath();
  return s;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const cr = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + cr, y);
  ctx.lineTo(x + w - cr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + cr);
  ctx.lineTo(x + w, y + h - cr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - cr, y + h);
  ctx.lineTo(x + cr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - cr);
  ctx.lineTo(x, y + cr);
  ctx.quadraticCurveTo(x, y, x + cr, y);
  ctx.closePath();
}

const DEFAULT_DISPLAY_STATE: MoyuPiggyDisplayState = {
  visible: false,
  hasSalary: false,
  isFishing: false,
  inPaidWindow: false,
  earnedTotalCents: 0,
  fishEarnedCents: 0,
  progressWorkPct: 0,
  progressFishPct: 0,
};

export class PiggyBank3D {
  public readonly group = new THREE.Group();
  public readonly visual = new THREE.Group();
  public readonly hitMeshes: THREE.Object3D[] = [];

  private readonly coinSlotLocal = new THREE.Vector3(0, 0.475, 0);
  private readonly screenCanvas: HTMLCanvasElement;
  private readonly screenCtx: CanvasRenderingContext2D;
  private readonly screenTex: THREE.CanvasTexture;
  private readonly screenMat: THREE.MeshBasicMaterial;
  private readonly slotCollarMat: StudioToyMaterial;
  private readonly bezelMat: StudioToyMaterial;
  private readonly tmpCorner = new THREE.Vector3();
  private readonly tmpWorldOrigin = new THREE.Vector3();
  private lastScreenKey = '';

  constructor(
    mkToyMat: (opts: StudioToyMaterialOptions) => StudioToyMaterial,
    shadowTex: THREE.Texture,
  ) {
    // Grounded contact shadow (matches syncDeskFloorShadows predicate: renderOrder=0, rotX=-PI/2, y<=0.01)
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(0.64, 0.50),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.56,
      }),
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.set(0, 0.002, 0.015);
    this.group.add(shadowPlane);

    const ceramicMat = mkToyMat({
      color: '#f6efe4',
      roughness: 0.24,
      clearcoat: 0.74,
      rimColor: '#fff9ed',
      rimStrength: 0.28,
    });
    const innerEarMat = mkToyMat({
      color: '#f3bdb2',
      roughness: 0.42,
      clearcoat: 0.22,
      sssColor: '#ff9c8a',
      sssStrength: 0.24,
    });
    const goldMat = mkToyMat({
      color: '#edc258',
      metalness: 0.82,
      roughness: 0.21,
      clearcoat: 0.60,
      rimColor: '#fff5d4',
      rimStrength: 0.30,
    });
    this.slotCollarMat = goldMat;
    this.bezelMat = mkToyMat({
      color: '#e6bc58',
      metalness: 0.80,
      roughness: 0.22,
      clearcoat: 0.58,
      rimColor: '#fff4cf',
      rimStrength: 0.28,
    });
    const darkSlotMat = mkToyMat({
      color: '#171311',
      roughness: 0.78,
      rimStrength: 0.04,
    });

    // Plump rounded designer-toy piggy body
    const bodyMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), ceramicMat);
    bodyMesh.scale.set(0.26, 0.215, 0.195);
    bodyMesh.position.set(0, 0.235, 0);
    this.visual.add(bodyMesh);

    // 4 cute rounded stubby feet
    const footGeo = new THREE.SphereGeometry(0.048, 14, 12);
    for (const sx of [-1, 1] as const) {
      for (const sz of [-1, 1] as const) {
        const foot = new THREE.Mesh(footGeo, ceramicMat);
        foot.scale.set(1.0, 0.72, 1.12);
        foot.position.set(sx * 0.125, 0.032, sz * 0.082);
        this.visual.add(foot);
      }
    }

    // Rounded piggy/cat ears on top-left and top-right
    const earGeo = new THREE.SphereGeometry(0.056, 16, 12);
    const innerEarGeo = new THREE.SphereGeometry(0.036, 14, 10);
    for (const side of [-1, 1] as const) {
      const earGroup = new THREE.Group();
      earGroup.position.set(side * 0.145, 0.415, 0.012);
      earGroup.rotation.set(0.06, 0, -side * 0.38);
      const outer = new THREE.Mesh(earGeo, ceramicMat);
      outer.scale.set(0.95, 1.14, 0.45);
      const inner = new THREE.Mesh(innerEarGeo, innerEarMat);
      inner.scale.set(0.86, 1.0, 0.30);
      inner.position.set(0, -0.004, 0.016);
      earGroup.add(outer, inner);
      this.visual.add(earGroup);
    }

    // Curled tail nub on the back
    const tailMesh = new THREE.Mesh(
      new THREE.TorusGeometry(0.032, 0.010, 8, 16, Math.PI * 1.45),
      ceramicMat,
    );
    tailMesh.position.set(0, 0.215, -0.192);
    tailMesh.rotation.set(0.22, Math.PI * 0.5, 0.4);
    this.visual.add(tailMesh);

    // Top brushed-gold coin slot collar & recessed dark slot
    const slotCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.072, 0.076, 0.016, 22),
      this.slotCollarMat,
    );
    slotCollar.scale.set(1.18, 1.0, 0.46);
    slotCollar.position.set(0, 0.448, 0.0);
    const slotGap = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.016, 0.020), darkSlotMat);
    slotGap.position.set(0, 0.453, 0.0);
    this.visual.add(slotCollar, slotGap);

    // Front recessed OLED Display Panel
    const screenMount = new THREE.Group();
    screenMount.position.set(0, 0.235, 0.178);
    screenMount.rotation.x = -0.16;

    const bezelShape = makeRoundedRectShape(0.415, 0.228, 0.044);
    const bezelGeo = new THREE.ExtrudeGeometry(bezelShape, {
      depth: 0.018,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 2,
      curveSegments: 10,
    });
    const bezelMesh = new THREE.Mesh(bezelGeo, this.bezelMat);
    bezelMesh.position.z = -0.004;

    this.screenCanvas = document.createElement('canvas');
    this.screenCanvas.width = 512;
    this.screenCanvas.height = 270;
    const ctx = this.screenCanvas.getContext('2d');
    if (!ctx) {
      throw new Error('Failed to create PiggyBank3D OLED 2D context');
    }
    this.screenCtx = ctx;
    this.screenTex = new THREE.CanvasTexture(this.screenCanvas);
    this.screenTex.colorSpace = THREE.SRGBColorSpace;
    this.screenTex.minFilter = THREE.LinearMipmapLinearFilter;
    this.screenTex.magFilter = THREE.LinearFilter;
    this.screenTex.anisotropy = 4;

    this.screenMat = new THREE.MeshBasicMaterial({
      map: this.screenTex,
      toneMapped: false,
    });
    const screenPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.382, 0.198), this.screenMat);
    screenPlane.position.z = 0.0195;

    screenMount.add(bezelMesh, screenPlane);
    this.visual.add(screenMount);
    this.visual.rotation.y = -0.22;
    this.group.add(this.visual);

    // Invisible generous bounding collider so clicks anywhere on the piggy bank register reliably
    const hitCollider = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.48, 0.44),
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
        colorWrite: false,
      }),
    );
    hitCollider.position.set(0, 0.24, 0.01);
    hitCollider.renderOrder = -1;
    this.group.add(hitCollider);
    this.hitMeshes.push(hitCollider);

    this.group.scale.setScalar(0);
    this.group.visible = false;
    this.updateDisplay(DEFAULT_DISPLAY_STATE, false, 0);
  }

  public updateDisplay(state: MoyuPiggyDisplayState, compact: boolean, hoverAmt: number): void {
    const display = formatPiggyScreenDisplay(state, compact);
    const hoverFlag = hoverAmt > 0.2 ? 1 : 0;
    const workBucket = Math.round(display.workPct / 2);
    const fishBucket = Math.round(display.fishPct / 2);
    const key = `${display.mode}|${display.primary}|${display.sub}|${workBucket}|${fishBucket}|${compact ? 1 : 0}|${hoverFlag}`;
    if (key === this.lastScreenKey) return;
    this.lastScreenKey = key;

    const ctx = this.screenCtx;
    const w = this.screenCanvas.width;
    const h = this.screenCanvas.height;
    ctx.clearRect(0, 0, w, h);

    // Dark obsidian OLED backdrop
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, '#0e1018');
    bgGrad.addColorStop(1, '#171b27');
    ctx.fillStyle = bgGrad;
    drawRoundedRectPath(ctx, 4, 4, w - 8, h - 8, 36);
    ctx.fill();

    // Subtle glass reflection sheen across upper-left corner
    const sheenGrad = ctx.createLinearGradient(0, 0, w * 0.72, h * 0.65);
    sheenGrad.addColorStop(0, 'rgba(255, 252, 240, 0.10)');
    sheenGrad.addColorStop(0.5, 'rgba(255, 252, 240, 0.02)');
    sheenGrad.addColorStop(1, 'rgba(255, 252, 240, 0)');
    ctx.fillStyle = sheenGrad;
    drawRoundedRectPath(ctx, 8, 8, w - 16, h * 0.56, 30);
    ctx.fill();

    // Inner glow rim
    const glowActive =
      display.mode === 'fishing' ||
      display.mode === 'milestone' ||
      display.mode === 'setup' ||
      hoverFlag === 1;
    ctx.strokeStyle =
      display.mode === 'fishing' || display.mode === 'milestone'
        ? 'rgba(245, 196, 81, 0.65)'
        : display.mode === 'setup'
          ? 'rgba(255, 214, 112, 0.58)'
          : hoverFlag === 1
            ? 'rgba(255, 232, 174, 0.55)'
            : 'rgba(255, 248, 224, 0.16)';
    ctx.lineWidth = glowActive ? 5 : 3;
    drawRoundedRectPath(ctx, 8, 8, w - 16, h - 16, 32);
    ctx.stroke();

    // Top micro status row (only in full mode)
    if (!compact) {
      const dotColor =
        display.mode === 'fishing' || display.mode === 'milestone'
          ? '#f5c451'
          : display.mode === 'working'
            ? '#8fe06a'
            : display.mode === 'setup'
              ? '#ffcf66'
              : '#8f96a6';
      ctx.save();
      ctx.fillStyle = dotColor;
      ctx.shadowColor = dotColor;
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(42, 42, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      if (display.sub) {
        ctx.fillStyle = '#ffd97d';
        ctx.font =
          '700 30px "JetBrains Mono", ui-monospace, "SF Mono", "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(display.sub, w - 34, 43, w - 104);
      }
    }

    // Centered bold OLED primary amount readout
    const primaryColor =
      display.mode === 'fishing' || display.mode === 'milestone' || display.mode === 'setup'
        ? '#ffe082'
        : display.mode === 'working'
          ? '#fff7e6'
          : '#c7ccd8';
    const maxTextW = w - 44;
    let fontSize = compact ? 116 : display.mode === 'setup' ? 74 : 96;
    const minFontSize = 36;
    const fontFamily =
      '"JetBrains Mono", ui-monospace, "SF Mono", "PingFang SC", "Microsoft YaHei UI", system-ui, sans-serif';
    ctx.font = `800 ${fontSize}px ${fontFamily}`;
    while (fontSize > minFontSize && ctx.measureText(display.primary).width > maxTextW) {
      fontSize -= 4;
      ctx.font = `800 ${fontSize}px ${fontFamily}`;
    }

    const textY = compact ? h * 0.48 : display.sub ? h * 0.54 : h * 0.51;
    ctx.save();
    ctx.fillStyle = primaryColor;
    ctx.shadowColor =
      display.mode === 'fishing' || display.mode === 'milestone'
        ? 'rgba(245, 196, 81, 0.42)'
        : 'rgba(255, 246, 224, 0.24)';
    ctx.shadowBlur = 16;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(display.primary, w * 0.5, textY, maxTextW);
    ctx.restore();

    // Bottom micro progress bar
    if (state.hasSalary && display.mode !== 'milestone') {
      const barX = 36;
      const barY = h - 32;
      const barW = w - 72;
      const barH = 12;
      ctx.fillStyle = 'rgba(255, 248, 232, 0.14)';
      drawRoundedRectPath(ctx, barX, barY, barW, barH, 6);
      ctx.fill();

      const workW = (barW * display.workPct) / 100;
      const fishW = (barW * display.fishPct) / 100;
      ctx.save();
      drawRoundedRectPath(ctx, barX, barY, barW, barH, 6);
      ctx.clip();
      if (workW > 0.5) {
        ctx.fillStyle = '#8fe06a';
        ctx.fillRect(barX, barY, workW, barH);
      }
      if (fishW > 0.5) {
        ctx.fillStyle = '#f5c451';
        ctx.fillRect(barX + workW, barY, fishW, barH);
      }
      ctx.restore();
    }

    this.screenTex.needsUpdate = true;

    const glowStrength = display.mode === 'milestone' ? 0.35 : hoverFlag ? 0.18 : 0;
    this.bezelMat.setEmissive('#f5c451', glowStrength);
    this.slotCollarMat.setEmissive('#f5c451', display.mode === 'milestone' ? 0.42 : 0);
  }

  public setState(scale: number, hoverAmt: number, bounceOffset: number): void {
    const s = Math.max(0, scale);
    if (s <= 0.005) {
      this.group.visible = false;
      this.group.scale.setScalar(0);
      return;
    }
    this.group.visible = true;
    const t = Math.min(1, s);
    const pop = t < 1 ? Math.sin(t * Math.PI) * 0.12 : 0;
    const hoverScale = 1 + hoverAmt * 0.065;
    const squashY = Math.max(0.76, Math.min(1.26, 1 + bounceOffset * 0.16));
    const squashXZ = Math.max(0.84, Math.min(1.20, 1 - bounceOffset * 0.10));
    const sy = s * (1 + pop) * hoverScale * squashY;
    const sxz = s * (1 + pop * 0.65) * hoverScale * squashXZ;
    this.group.scale.set(sxz, sy, sxz);
    this.visual.position.y = hoverAmt * 0.024;
    this.visual.rotation.y = -0.22 + hoverAmt * 0.06;
  }

  public getCoinSlotWorld(out: THREE.Vector3): THREE.Vector3 {
    this.group.updateMatrixWorld(true);
    out.copy(this.coinSlotLocal);
    return this.group.localToWorld(out);
  }

  public projectClientRect(camera: THREE.Camera, canvasRect: DOMRect): DOMRect | null {
    if (!this.group.visible || canvasRect.width < 4 || canvasRect.height < 4) {
      return null;
    }
    this.group.updateMatrixWorld(true);
    this.group.getWorldPosition(this.tmpWorldOrigin);
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const lx of [-0.28, 0.28]) {
      for (const ly of [0.0, 0.48]) {
        for (const lz of [-0.22, 0.22]) {
          this.tmpCorner
            .set(
              this.tmpWorldOrigin.x + lx,
              this.tmpWorldOrigin.y + ly,
              this.tmpWorldOrigin.z + lz,
            )
            .project(camera);
          if (!Number.isFinite(this.tmpCorner.x) || !Number.isFinite(this.tmpCorner.y)) continue;
          const cx = canvasRect.left + (this.tmpCorner.x * 0.5 + 0.5) * canvasRect.width;
          const cy = canvasRect.top + (-this.tmpCorner.y * 0.5 + 0.5) * canvasRect.height;
          if (cx < minX) minX = cx;
          if (cx > maxX) maxX = cx;
          if (cy < minY) minY = cy;
          if (cy > maxY) maxY = cy;
        }
      }
    }
    if (!Number.isFinite(minX) || maxX <= minX || maxY <= minY) return null;
    return new DOMRect(minX, minY, maxX - minX, maxY - minY);
  }

  public dispose(): void {
    this.group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const mat = mesh.material;
      if (Array.isArray(mat)) {
        for (const m of mat) m.dispose();
      } else if (mat) {
        mat.dispose();
      }
    });
    this.screenTex.dispose();
  }
}
