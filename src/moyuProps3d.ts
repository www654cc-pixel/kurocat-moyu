import * as THREE from 'three';
import type { StudioToyMaterial, StudioToyMaterialOptions } from './designerMaterials3d';
import { formatPiggyScreenDisplay } from './moyuPropFormat';
import { computeSipLiftArc, getCoffeeCupSipProfile } from './moyuSkits';
import {
  normalizeCoffeeCupStyle,
  normalizePiggyBankStyle,
  type MoyuCoffeeCupStyle,
  type MoyuPiggyBankStyle,
  type MoyuPiggyDisplayState,
} from './moyuVisualTypes';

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

interface PiggyStyleMeta {
  shell: THREE.Group;
  bezelColor: THREE.Color;
  bezelMetalness: number;
  bezelRoughness: number;
  bezelEmissive: string;
  slotCollarMat: StudioToyMaterial;
  slotEmissive: string;
}

export class PiggyBank3D {
  public readonly group = new THREE.Group();
  public readonly visual = new THREE.Group();
  public readonly hitMeshes: THREE.Object3D[] = [];

  private readonly coinSlotLocal = new THREE.Vector3(0, 0.475, 0);
  private readonly screenCanvas: HTMLCanvasElement;
  private readonly screenCtx: CanvasRenderingContext2D;
  private readonly screenTex: THREE.CanvasTexture;
  private readonly screenMat: THREE.MeshBasicMaterial;
  private readonly bezelMat: StudioToyMaterial;
  private readonly styles: Record<MoyuPiggyBankStyle, PiggyStyleMeta>;
  private currentStyle: MoyuPiggyBankStyle = 'classic';
  private lastDisplayState: MoyuPiggyDisplayState = DEFAULT_DISPLAY_STATE;
  private lastCompact = false;
  private lastHoverAmt = 0;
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

    const darkSlotMat = mkToyMat({
      color: '#171311',
      roughness: 0.78,
      rimStrength: 0.04,
    });

    this.bezelMat = mkToyMat({
      color: '#e6bc58',
      metalness: 0.80,
      roughness: 0.22,
      clearcoat: 0.58,
      rimColor: '#fff4cf',
      rimStrength: 0.28,
    });

    const buildOrganicPiggy = (opts: {
      bodyMat: StudioToyMaterial;
      innerEarMat: StudioToyMaterial;
      slotCollarMat: StudioToyMaterial;
      pointedCatEars?: boolean;
      hasCurlyTail?: boolean;
    }): THREE.Group => {
      const g = new THREE.Group();

      // Plump rounded designer-toy body
      const bodyMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), opts.bodyMat);
      bodyMesh.scale.set(0.26, 0.215, 0.195);
      bodyMesh.position.set(0, 0.235, 0);
      g.add(bodyMesh);

      // 4 cute rounded stubby feet
      const footGeo = new THREE.SphereGeometry(0.048, 14, 12);
      for (const sx of [-1, 1] as const) {
        for (const sz of [-1, 1] as const) {
          const foot = new THREE.Mesh(footGeo, opts.bodyMat);
          foot.scale.set(1.0, 0.72, 1.12);
          foot.position.set(sx * 0.125, 0.032, sz * 0.082);
          g.add(foot);
        }
      }

      if (opts.pointedCatEars) {
        const earOuterGeo = new THREE.ConeGeometry(0.056, 0.135, 16);
        const earInnerGeo = new THREE.ConeGeometry(0.034, 0.088, 12);
        for (const side of [-1, 1] as const) {
          const earGroup = new THREE.Group();
          earGroup.position.set(side * 0.145, 0.435, 0.014);
          earGroup.rotation.set(0.06, 0, -side * 0.28);
          const outer = new THREE.Mesh(earOuterGeo, opts.bodyMat);
          outer.scale.set(1.0, 1.0, 0.58);
          const inner = new THREE.Mesh(earInnerGeo, opts.innerEarMat);
          inner.scale.set(0.92, 0.92, 0.42);
          inner.position.set(0, -0.008, 0.018);
          earGroup.add(outer, inner);
          g.add(earGroup);
        }
      } else {
        const earGeo = new THREE.SphereGeometry(0.056, 16, 12);
        const innerEarGeo = new THREE.SphereGeometry(0.036, 14, 10);
        for (const side of [-1, 1] as const) {
          const earGroup = new THREE.Group();
          earGroup.position.set(side * 0.145, 0.415, 0.012);
          earGroup.rotation.set(0.06, 0, -side * 0.38);
          const outer = new THREE.Mesh(earGeo, opts.bodyMat);
          outer.scale.set(0.95, 1.14, 0.45);
          const inner = new THREE.Mesh(innerEarGeo, opts.innerEarMat);
          inner.scale.set(0.86, 1.0, 0.30);
          inner.position.set(0, -0.004, 0.016);
          earGroup.add(outer, inner);
          g.add(earGroup);
        }
      }

      if (opts.hasCurlyTail !== false) {
        const tailMesh = new THREE.Mesh(
          new THREE.TorusGeometry(0.032, 0.010, 8, 16, Math.PI * 1.45),
          opts.bodyMat,
        );
        tailMesh.position.set(0, 0.215, -0.192);
        tailMesh.rotation.set(0.22, Math.PI * 0.5, 0.4);
        g.add(tailMesh);
      }

      // Top coin slot collar & recessed dark slot
      const slotCollar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.072, 0.076, 0.016, 22),
        opts.slotCollarMat,
      );
      slotCollar.scale.set(1.18, 1.0, 0.46);
      slotCollar.position.set(0, 0.448, 0.0);
      const slotGap = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.016, 0.020), darkSlotMat);
      slotGap.position.set(0, 0.453, 0.0);
      g.add(slotCollar, slotGap);

      return g;
    };

    // 1. Classic — 奶油萌猪
    const classicSlotMat = mkToyMat({
      color: '#edc258',
      metalness: 0.82,
      roughness: 0.21,
      clearcoat: 0.60,
      rimColor: '#fff5d4',
      rimStrength: 0.30,
    });
    const classicShell = buildOrganicPiggy({
      bodyMat: mkToyMat({
        color: '#f6efe4',
        roughness: 0.24,
        clearcoat: 0.74,
        rimColor: '#fff9ed',
        rimStrength: 0.28,
      }),
      innerEarMat: mkToyMat({
        color: '#f3bdb2',
        roughness: 0.42,
        clearcoat: 0.22,
        sssColor: '#ff9c8a',
        sssStrength: 0.24,
      }),
      slotCollarMat: classicSlotMat,
    });

    // 2. Sakura — 樱花粉猪 (blush ceramic + pearl cherry blossom + rose gold)
    const sakuraSlotMat = mkToyMat({
      color: '#ebb09e',
      metalness: 0.78,
      roughness: 0.22,
      clearcoat: 0.62,
      rimColor: '#ffe7dc',
      rimStrength: 0.30,
    });
    const sakuraShell = buildOrganicPiggy({
      bodyMat: mkToyMat({
        color: '#f8c8d8',
        roughness: 0.22,
        clearcoat: 0.78,
        rimColor: '#fff0f6',
        rimStrength: 0.30,
        sssColor: '#ff94b8',
        sssStrength: 0.22,
      }),
      innerEarMat: mkToyMat({
        color: '#ec89aa',
        roughness: 0.38,
        clearcoat: 0.24,
        sssColor: '#ff6f9c',
        sssStrength: 0.28,
      }),
      slotCollarMat: sakuraSlotMat,
    });
    // 5-petal pearl blossom beside right ear
    const flowerGroup = new THREE.Group();
    flowerGroup.position.set(0.115, 0.422, 0.088);
    flowerGroup.rotation.set(0.18, 0.26, -0.25);
    const petalMat = mkToyMat({
      color: '#fff6f9',
      roughness: 0.20,
      clearcoat: 0.85,
      rimColor: '#ffd4e4',
      rimStrength: 0.32,
    });
    const petalGeo = new THREE.SphereGeometry(0.022, 10, 8);
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5;
      const p = new THREE.Mesh(petalGeo, petalMat);
      p.scale.set(1.15, 0.78, 0.45);
      p.position.set(Math.cos(a) * 0.024, Math.sin(a) * 0.024, 0);
      p.rotation.z = a;
      flowerGroup.add(p);
    }
    const pistil = new THREE.Mesh(
      new THREE.SphereGeometry(0.013, 10, 8),
      mkToyMat({ color: '#f8cb56', roughness: 0.30, clearcoat: 0.50 }),
    );
    pistil.position.z = 0.008;
    flowerGroup.add(pistil);
    // Soft blush cheek dimples
    const blushMat = mkToyMat({
      color: '#f27ea3',
      roughness: 0.55,
      sssColor: '#ff7098',
      sssStrength: 0.30,
    });
    for (const side of [-1, 1] as const) {
      const blush = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 10), blushMat);
      blush.scale.set(1.25, 0.72, 0.42);
      blush.position.set(side * 0.228, 0.195, 0.115);
      blush.rotation.y = side * 0.65;
      sakuraShell.add(blush);
    }
    sakuraShell.add(flowerGroup);

    // 3. Maneki — 招财猫罐 (white porcelain + crimson inner ears + silk collar & gold bell)
    const manekiSlotMat = mkToyMat({
      color: '#f2c752',
      metalness: 0.84,
      roughness: 0.20,
      clearcoat: 0.64,
      rimColor: '#fff6d4',
      rimStrength: 0.32,
    });
    const manekiShell = buildOrganicPiggy({
      bodyMat: mkToyMat({
        color: '#f8f9fc',
        roughness: 0.16,
        clearcoat: 0.88,
        rimColor: '#ffffff',
        rimStrength: 0.30,
      }),
      innerEarMat: mkToyMat({
        color: '#d93d38',
        roughness: 0.35,
        clearcoat: 0.35,
      }),
      slotCollarMat: manekiSlotMat,
      pointedCatEars: true,
      hasCurlyTail: false,
    });
    // Cute curved porcelain cat tail on back
    const catTail = new THREE.Mesh(
      new THREE.TorusGeometry(0.055, 0.015, 10, 18, Math.PI * 1.1),
      mkToyMat({ color: '#f4f6fa', roughness: 0.18, clearcoat: 0.84 }),
    );
    catTail.position.set(0.05, 0.19, -0.188);
    catTail.rotation.set(0.15, Math.PI * 0.45, 0.3);
    manekiShell.add(catTail);
    // Crimson collar band framing bottom front + golden jingle bell
    const collarMat = mkToyMat({ color: '#c82b2e', roughness: 0.48, velvet: 0.28, rimStrength: 0.16 });
    const collarArc = new THREE.Mesh(
      new THREE.TorusGeometry(0.205, 0.018, 10, 26, Math.PI * 0.72),
      collarMat,
    );
    collarArc.position.set(0, 0.145, 0.055);
    collarArc.rotation.set(Math.PI * 0.56, 0, Math.PI * 0.14);
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.032, 16, 12), manekiSlotMat);
    bell.position.set(0, 0.078, 0.185);
    const bellGroove = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.008, 0.012), darkSlotMat);
    bellGroove.position.set(0, 0.074, 0.212);
    manekiShell.add(collarArc, bell, bellGroove);

    // 4. Gold — 鎏金招财 (24K metallic gold + mini royal crown + crimson enamel bezel)
    const goldSlotMat = mkToyMat({
      color: '#c62a2e',
      roughness: 0.24,
      clearcoat: 0.76,
      rimColor: '#ff9688',
      rimStrength: 0.24,
    });
    const goldBodyMat = mkToyMat({
      color: '#f2c448',
      metalness: 0.88,
      roughness: 0.19,
      clearcoat: 0.72,
      rimColor: '#fff7d0',
      rimStrength: 0.36,
    });
    const goldShell = buildOrganicPiggy({
      bodyMat: goldBodyMat,
      innerEarMat: mkToyMat({
        color: '#ffe594',
        metalness: 0.72,
        roughness: 0.26,
        clearcoat: 0.52,
      }),
      slotCollarMat: goldSlotMat,
    });
    // Royal miniature crown tilted playfully near top-right
    const crownGroup = new THREE.Group();
    crownGroup.position.set(0.108, 0.448, 0.052);
    crownGroup.rotation.set(0.14, 0.12, -0.28);
    const crownBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.040, 0.032, 16),
      mkToyMat({ color: '#ffdd68', metalness: 0.90, roughness: 0.16, clearcoat: 0.76 }),
    );
    crownGroup.add(crownBase);
    const spikeGeo = new THREE.ConeGeometry(0.013, 0.032, 8);
    const jewelMat = mkToyMat({ color: '#d82832', roughness: 0.14, clearcoat: 0.92, rimStrength: 0.35 });
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5;
      const spike = new THREE.Mesh(spikeGeo, goldBodyMat);
      spike.position.set(Math.cos(a) * 0.036, 0.026, Math.sin(a) * 0.036);
      crownGroup.add(spike);
    }
    const ruby = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), jewelMat);
    ruby.position.set(0, 0.002, 0.045);
    crownGroup.add(ruby);
    goldShell.add(crownGroup);

    // 5. Cyber — 赛博金库 (beveled obsidian mini-safe vault + rotary dial + cyan-mint LED)
    const cyberSlotMat = mkToyMat({
      color: '#4de5cb',
      metalness: 0.55,
      roughness: 0.24,
      clearcoat: 0.65,
      rimColor: '#a6fff0',
      rimStrength: 0.38,
    });
    const cyberShell = new THREE.Group();
    const vaultBodyMat = mkToyMat({
      color: '#252c3b',
      metalness: 0.58,
      roughness: 0.34,
      clearcoat: 0.42,
      rimColor: '#8cd8e6',
      rimStrength: 0.26,
    });
    const vaultTrimMat = mkToyMat({
      color: '#637189',
      metalness: 0.78,
      roughness: 0.26,
      clearcoat: 0.48,
      rimColor: '#d0e6ff',
      rimStrength: 0.24,
    });
    const vaultShape = makeRoundedRectShape(0.49, 0.375, 0.068);
    const vaultGeo = new THREE.ExtrudeGeometry(vaultShape, {
      depth: 0.30,
      bevelEnabled: true,
      bevelThickness: 0.024,
      bevelSize: 0.022,
      bevelSegments: 3,
      curveSegments: 10,
    });
    vaultGeo.center();
    const vaultBody = new THREE.Mesh(vaultGeo, vaultBodyMat);
    vaultBody.position.set(0, 0.238, 0.0);
    cyberShell.add(vaultBody);
    // 4 machined metal feet pads
    const padGeo = new THREE.CylinderGeometry(0.042, 0.046, 0.032, 14);
    for (const sx of [-1, 1] as const) {
      for (const sz of [-1, 1] as const) {
        const pad = new THREE.Mesh(padGeo, vaultTrimMat);
        pad.position.set(sx * 0.165, 0.018, sz * 0.105);
        cyberShell.add(pad);
      }
    }
    // 4 front corner rivets
    const rivetGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.014, 6);
    for (const sx of [-1, 1] as const) {
      for (const sy of [-1, 1] as const) {
        const rivet = new THREE.Mesh(rivetGeo, vaultTrimMat);
        rivet.rotation.x = Math.PI / 2;
        rivet.position.set(sx * 0.215, 0.238 + sy * 0.145, 0.174);
        cyberShell.add(rivet);
      }
    }
    // Right-side tactile rotary vault dial
    const dialBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.072, 0.078, 0.042, 22),
      vaultTrimMat,
    );
    dialBase.rotation.z = -Math.PI / 2;
    dialBase.position.set(0.278, 0.238, 0.01);
    const dialRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.056, 0.008, 8, 20),
      cyberSlotMat,
    );
    dialRing.rotation.y = Math.PI / 2;
    dialRing.position.set(0.298, 0.238, 0.01);
    const dialKnob = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.028, 0.028, 12),
      vaultBodyMat,
    );
    dialKnob.rotation.z = -Math.PI / 2;
    dialKnob.position.set(0.305, 0.238, 0.01);
    cyberShell.add(dialBase, dialRing, dialKnob);
    // Top glowing cyan-mint LED coin slot bar
    const cyberSlotBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.185, 0.024, 0.054),
      cyberSlotMat,
    );
    cyberSlotBar.position.set(0, 0.456, 0.0);
    const cyberSlotGap = new THREE.Mesh(
      new THREE.BoxGeometry(0.125, 0.020, 0.020),
      darkSlotMat,
    );
    cyberSlotGap.position.set(0, 0.464, 0.0);
    cyberShell.add(cyberSlotBar, cyberSlotGap);

    this.styles = {
      classic: {
        shell: classicShell,
        bezelColor: new THREE.Color('#e6bc58'),
        bezelMetalness: 0.80,
        bezelRoughness: 0.22,
        bezelEmissive: '#f5c451',
        slotCollarMat: classicSlotMat,
        slotEmissive: '#f5c451',
      },
      sakura: {
        shell: sakuraShell,
        bezelColor: new THREE.Color('#eaa897'),
        bezelMetalness: 0.76,
        bezelRoughness: 0.22,
        bezelEmissive: '#ffb8a8',
        slotCollarMat: sakuraSlotMat,
        slotEmissive: '#ffb8a8',
      },
      maneki: {
        shell: manekiShell,
        bezelColor: new THREE.Color('#ecc252'),
        bezelMetalness: 0.84,
        bezelRoughness: 0.20,
        bezelEmissive: '#f5c451',
        slotCollarMat: manekiSlotMat,
        slotEmissive: '#f5c451',
      },
      gold: {
        shell: goldShell,
        bezelColor: new THREE.Color('#c2282c'),
        bezelMetalness: 0.25,
        bezelRoughness: 0.24,
        bezelEmissive: '#ff6658',
        slotCollarMat: goldSlotMat,
        slotEmissive: '#ff6658',
      },
      cyber: {
        shell: cyberShell,
        bezelColor: new THREE.Color('#42d2ba'),
        bezelMetalness: 0.62,
        bezelRoughness: 0.24,
        bezelEmissive: '#5df2d6',
        slotCollarMat: cyberSlotMat,
        slotEmissive: '#5df2d6',
      },
    };

    for (const key of Object.keys(this.styles) as MoyuPiggyBankStyle[]) {
      const sh = this.styles[key].shell;
      sh.visible = key === this.currentStyle;
      this.visual.add(sh);
    }

    // Front recessed OLED Display Panel (shared across all 5 styles)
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
      new THREE.BoxGeometry(0.58, 0.50, 0.46),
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
    this.setStyle('classic');
    this.updateDisplay(DEFAULT_DISPLAY_STATE, false, 0);
  }

  public setStyle(style: MoyuPiggyBankStyle): void {
    const next = normalizePiggyBankStyle(style);
    const changed = next !== this.currentStyle;
    this.currentStyle = next;
    for (const key of Object.keys(this.styles) as MoyuPiggyBankStyle[]) {
      this.styles[key].shell.visible = key === next;
    }
    const meta = this.styles[next];
    this.bezelMat.color.copy(meta.bezelColor);
    if (this.bezelMat.uniforms.uMetalness) {
      this.bezelMat.uniforms.uMetalness.value = meta.bezelMetalness;
    }
    if (this.bezelMat.uniforms.uRoughness) {
      this.bezelMat.uniforms.uRoughness.value = meta.bezelRoughness;
    }
    if (changed) {
      this.lastScreenKey = '';
      this.updateDisplay(this.lastDisplayState, this.lastCompact, this.lastHoverAmt);
    }
  }

  public updateDisplay(state: MoyuPiggyDisplayState, compact: boolean, hoverAmt: number): void {
    this.lastDisplayState = state;
    this.lastCompact = compact;
    this.lastHoverAmt = hoverAmt;
    const display = formatPiggyScreenDisplay(state, compact);
    const hoverFlag = hoverAmt > 0.2 ? 1 : 0;
    const workBucket = Math.round(display.workPct / 2);
    const fishBucket = Math.round(display.fishPct / 2);
    const key = `${this.currentStyle}|${display.mode}|${display.primary}|${display.sub}|${workBucket}|${fishBucket}|${compact ? 1 : 0}|${hoverFlag}`;
    if (key === this.lastScreenKey) return;
    this.lastScreenKey = key;

    const isCyber = this.currentStyle === 'cyber';
    const ctx = this.screenCtx;
    const w = this.screenCanvas.width;
    const h = this.screenCanvas.height;
    ctx.clearRect(0, 0, w, h);

    // Dark obsidian / cyber-slate OLED backdrop
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    if (isCyber) {
      bgGrad.addColorStop(0, '#07111a');
      bgGrad.addColorStop(1, '#0e1e2b');
    } else {
      bgGrad.addColorStop(0, '#0e1018');
      bgGrad.addColorStop(1, '#171b27');
    }
    ctx.fillStyle = bgGrad;
    drawRoundedRectPath(ctx, 4, 4, w - 8, h - 8, 36);
    ctx.fill();

    // Subtle glass reflection sheen across upper-left corner
    const sheenGrad = ctx.createLinearGradient(0, 0, w * 0.72, h * 0.65);
    sheenGrad.addColorStop(0, isCyber ? 'rgba(130, 255, 236, 0.12)' : 'rgba(255, 252, 240, 0.10)');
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
        ? isCyber
          ? 'rgba(93, 242, 214, 0.78)'
          : 'rgba(245, 196, 81, 0.65)'
        : display.mode === 'setup'
          ? 'rgba(255, 214, 112, 0.58)'
          : hoverFlag === 1
            ? isCyber
              ? 'rgba(130, 255, 236, 0.65)'
              : 'rgba(255, 232, 174, 0.55)'
            : isCyber
              ? 'rgba(93, 242, 214, 0.30)'
              : 'rgba(255, 248, 224, 0.16)';
    ctx.lineWidth = glowActive ? 5 : 3;
    drawRoundedRectPath(ctx, 8, 8, w - 16, h - 16, 32);
    ctx.stroke();

    // Top micro status row (only in full mode)
    if (!compact) {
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
      ctx.save();
      ctx.fillStyle = dotColor;
      ctx.shadowColor = dotColor;
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(42, 42, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      if (display.sub) {
        ctx.fillStyle = isCyber ? '#7fffe8' : '#ffd97d';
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
        ? isCyber
          ? '#7fffe8'
          : '#ffe082'
        : display.mode === 'working'
          ? isCyber
            ? '#e4fff9'
            : '#fff7e6'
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
        ? isCyber
          ? 'rgba(93, 242, 214, 0.45)'
          : 'rgba(245, 196, 81, 0.42)'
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
      ctx.fillStyle = isCyber ? 'rgba(93, 242, 214, 0.16)' : 'rgba(255, 248, 232, 0.14)';
      drawRoundedRectPath(ctx, barX, barY, barW, barH, 6);
      ctx.fill();

      const workW = (barW * display.workPct) / 100;
      const fishW = (barW * display.fishPct) / 100;
      ctx.save();
      drawRoundedRectPath(ctx, barX, barY, barW, barH, 6);
      ctx.clip();
      if (workW > 0.5) {
        ctx.fillStyle = isCyber ? '#5df2d6' : '#8fe06a';
        ctx.fillRect(barX, barY, workW, barH);
      }
      if (fishW > 0.5) {
        ctx.fillStyle = '#f5c451';
        ctx.fillRect(barX + workW, barY, fishW, barH);
      }
      ctx.restore();
    }

    this.screenTex.needsUpdate = true;

    const meta = this.styles[this.currentStyle];
    const glowStrength = display.mode === 'milestone' ? 0.35 : hoverFlag ? 0.18 : isCyber ? 0.10 : 0;
    this.bezelMat.setEmissive(meta.bezelEmissive, glowStrength);
    meta.slotCollarMat.setEmissive(
      meta.slotEmissive,
      display.mode === 'milestone' ? 0.42 : isCyber ? 0.16 : 0,
    );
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

export class CoffeeCup3D {
  public readonly group = new THREE.Group();
  public readonly vessel = new THREE.Group();
  public readonly visual = new THREE.Group();
  public readonly hitMesh: THREE.Mesh;

  private readonly coasterLayer = new THREE.Group();
  private readonly coasters: Partial<Record<MoyuCoffeeCupStyle, THREE.Mesh>> = {};
  private readonly mugShadowMat: THREE.MeshBasicMaterial;
  private readonly topLocal = new THREE.Vector3(0, 0.255, 0);
  private readonly shells: Record<MoyuCoffeeCupStyle, THREE.Group>;
  private readonly topYByStyle: Record<MoyuCoffeeCupStyle, number> = {
    classic: 0.255,
    iced: 0.345,
    matcha: 0.225,
    catmug: 0.258,
    thermos: 0.305,
  };
  private currentStyle: MoyuCoffeeCupStyle = 'classic';

  // Animated hot/hover accents per style
  private readonly classicLatteHeart: THREE.Mesh;
  private readonly classicCrema: THREE.Mesh;
  private readonly classicLiquidMat: StudioToyMaterial;
  private readonly classicEmblemMat: StudioToyMaterial;
  private readonly classicLiquidCalm = new THREE.Color('#2b170d');
  private readonly classicLiquidHot = new THREE.Color('#3d2011');
  private readonly emblemCalm = new THREE.Color('#bfa678');
  private readonly emblemHot = new THREE.Color('#ffd65c');

  private readonly icedEmblemMat: StudioToyMaterial;
  private readonly icedStrawMat: StudioToyMaterial;
  private readonly icedStrawCalm = new THREE.Color('#47c29e');
  private readonly icedStrawHot = new THREE.Color('#6cf2ca');

  private readonly matchaFoam: THREE.Mesh;
  private readonly matchaLiquidMat: StudioToyMaterial;
  private readonly matchaEmblemMat: StudioToyMaterial;
  private readonly matchaCalm = new THREE.Color('#4a8737');
  private readonly matchaHot = new THREE.Color('#62ad48');

  private readonly catmugFoam: THREE.Mesh;
  private readonly catmugEmblemMat: StudioToyMaterial;

  private readonly thermosLedMat: StudioToyMaterial;
  private readonly thermosEmblemMat: StudioToyMaterial;

  private readonly tmpCorner = new THREE.Vector3();
  private readonly tmpWorldOrigin = new THREE.Vector3();
  private readonly tmpMouthLocal = new THREE.Vector3();
  private readonly tmpDrinkOff = new THREE.Vector3();
  private readonly tmpGripNormLocal = new THREE.Vector3();
  private readonly tmpSipEuler = new THREE.Euler();
  private readonly upAxis = new THREE.Vector3(0, 1, 0);

  constructor(
    mkToyMat: (opts: StudioToyMaterialOptions) => StudioToyMaterial,
    shadowTex: THREE.Texture,
  ) {
    // Grounded contact shadow (matches syncDeskFloorShadows predicate)
    this.mugShadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.56,
    });
    const mugShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.36, 0.36),
      this.mugShadowMat,
    );
    mugShadow.rotation.x = -Math.PI / 2;
    mugShadow.position.set(0, 0.002, 0.01);
    this.coasterLayer.rotation.y = 0.26;

    const buildFishEmblem = (mat: StudioToyMaterial, y: number, z: number, scale = 1): THREE.Group => {
      const g = new THREE.Group();
      const fish = new THREE.Mesh(new THREE.CircleGeometry(0.022, 12), mat);
      fish.scale.set(1.45 * scale, 0.82 * scale, 1);
      fish.position.set(0.025 * scale, y, z);
      fish.rotation.y = 0.22;
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.016 * scale, 0.022 * scale, 3), mat);
      tail.rotation.z = Math.PI / 2;
      tail.rotation.y = 0.22;
      tail.position.set(-0.008 * scale, y, z + 0.005);
      g.add(fish, tail);
      return g;
    };

    // ─── 1. Classic — 奶油陶杯 ───
    const classicGroup = new THREE.Group();
    const corkCoaster = new THREE.Mesh(
      new THREE.CylinderGeometry(0.145, 0.15, 0.014, 24),
      mkToyMat({ color: '#b88856', roughness: 0.86, velvet: 0.16, rimStrength: 0.10 }),
    );
    corkCoaster.position.y = 0.008;
    const creamCeramicMat = mkToyMat({
      color: '#f6efe2',
      roughness: 0.22,
      clearcoat: 0.76,
      rimColor: '#fff9ed',
      rimStrength: 0.26,
      side: THREE.DoubleSide,
    });
    const classicBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.118, 0.104, 0.228, 28, 1, true),
      creamCeramicMat,
    );
    classicBody.position.y = 0.128;
    const classicBottom = new THREE.Mesh(
      new THREE.CircleGeometry(0.104, 24),
      mkToyMat({ color: '#dfd6c7', roughness: 0.35, clearcoat: 0.42 }),
    );
    classicBottom.rotation.x = Math.PI / 2;
    classicBottom.position.y = 0.014;
    const classicRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.112, 0.010, 10, 28),
      mkToyMat({
        color: '#faf6ee',
        roughness: 0.20,
        clearcoat: 0.82,
        rimColor: '#fff9ed',
        rimStrength: 0.28,
      }),
    );
    classicRim.rotation.x = Math.PI / 2;
    classicRim.position.y = 0.242;
    this.classicLiquidMat = mkToyMat({
      color: '#361c0f',
      roughness: 0.10,
      clearcoat: 0.94,
      rimStrength: 0.24,
    });
    const classicLiquid = new THREE.Mesh(new THREE.CircleGeometry(0.107, 28), this.classicLiquidMat);
    classicLiquid.rotation.x = -Math.PI / 2;
    classicLiquid.position.y = 0.224;
    const heartShape = new THREE.Shape();
    heartShape.moveTo(0, -0.036);
    heartShape.bezierCurveTo(-0.046, -0.006, -0.044, 0.036, 0, 0.016);
    heartShape.bezierCurveTo(0.044, 0.036, 0.046, -0.006, 0, -0.036);
    heartShape.closePath();
    const latteMat = mkToyMat({
      color: '#efe1cc',
      roughness: 0.32,
      clearcoat: 0.48,
      rimStrength: 0.14,
      side: THREE.DoubleSide,
    });
    this.classicLatteHeart = new THREE.Mesh(new THREE.ShapeGeometry(heartShape, 12), latteMat);
    this.classicLatteHeart.rotation.x = -Math.PI / 2;
    this.classicLatteHeart.rotation.z = -0.22;
    this.classicLatteHeart.position.set(0.004, 0.2258, 0.004);
    this.classicCrema = new THREE.Mesh(
      new THREE.RingGeometry(0.072, 0.098, 22, 1, 0.35, Math.PI * 1.1),
      mkToyMat({ color: '#a36d44', roughness: 0.36, clearcoat: 0.40, side: THREE.DoubleSide }),
    );
    this.classicCrema.rotation.x = -Math.PI / 2;
    this.classicCrema.position.y = 0.2252;
    const classicHandle = new THREE.Mesh(
      new THREE.TorusGeometry(0.064, 0.015, 10, 22, Math.PI * 1.12),
      mkToyMat({
        color: '#efe5d6',
        roughness: 0.22,
        clearcoat: 0.72,
        rimColor: '#fff9ed',
        rimStrength: 0.24,
      }),
    );
    classicHandle.position.set(-0.112, 0.132, 0);
    classicHandle.rotation.z = Math.PI * 0.44;
    this.classicEmblemMat = mkToyMat({
      color: '#bfa678',
      metalness: 0.82,
      roughness: 0.22,
      clearcoat: 0.60,
      rimColor: '#fff5d4',
      rimStrength: 0.30,
    });
    classicGroup.add(
      classicBody,
      classicBottom,
      classicRim,
      classicLiquid,
      this.classicLatteHeart,
      this.classicCrema,
      classicHandle,
      buildFishEmblem(this.classicEmblemMat, 0.132, 0.114),
    );
    this.coasters.classic = corkCoaster;
    this.coasterLayer.add(corkCoaster);

    // ─── 2. Iced — 冰美式 ───
    const icedGroup = new THREE.Group();
    const slateCoaster = new THREE.Mesh(
      new THREE.CylinderGeometry(0.136, 0.140, 0.012, 24),
      mkToyMat({ color: '#394050', roughness: 0.62, clearcoat: 0.22 }),
    );
    slateCoaster.position.y = 0.007;
    // Layered dark cold brew bottom + creamy oat-milk upper layer inside clear tumbler
    const darkCoffeeLayer = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095, 0.078, 0.125, 24),
      mkToyMat({ color: '#3b1e0e', roughness: 0.16, clearcoat: 0.84 }),
    );
    darkCoffeeLayer.position.y = 0.078;
    const milkCoffeeLayer = new THREE.Mesh(
      new THREE.CylinderGeometry(0.106, 0.095, 0.095, 24),
      mkToyMat({ color: '#c89b6e', roughness: 0.22, clearcoat: 0.72 }),
    );
    milkCoffeeLayer.position.y = 0.186;
    // Translucent ice cubes floating on top
    const iceMat = new THREE.MeshBasicMaterial({
      color: '#eaf8ff',
      transparent: true,
      opacity: 0.56,
    });
    const iceGeo = new THREE.BoxGeometry(0.042, 0.036, 0.042);
    for (const [ix, iy, iz, rx, ry] of [
      [-0.036, 0.228, 0.022, 0.24, 0.4],
      [0.034, 0.232, -0.016, -0.18, 0.85],
      [0.006, 0.230, 0.040, 0.14, 0.2],
    ] as const) {
      const cube = new THREE.Mesh(iceGeo, iceMat);
      cube.position.set(ix, iy, iz);
      cube.rotation.set(rx, ry, 0.12);
      icedGroup.add(cube);
    }
    // Kraft cardboard sleeve wrapping center
    const sleeveMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.105, 0.094, 0.092, 26, 1, true),
      mkToyMat({ color: '#d5a774', roughness: 0.82, velvet: 0.18, side: THREE.DoubleSide }),
    );
    sleeveMesh.position.y = 0.132;
    this.icedEmblemMat = mkToyMat({
      color: '#fff4de',
      metalness: 0.35,
      roughness: 0.34,
      clearcoat: 0.42,
    });
    // Translucent clear dome lid + white snap rim
    const domeMat = new THREE.MeshBasicMaterial({
      color: '#e5f4ff',
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    const domeLid = new THREE.Mesh(
      new THREE.SphereGeometry(0.112, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.52),
      domeMat,
    );
    domeLid.position.y = 0.238;
    const domeRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.112, 0.009, 8, 26),
      mkToyMat({ color: '#edf6fc', roughness: 0.18, clearcoat: 0.88 }),
    );
    domeRim.rotation.x = Math.PI / 2;
    domeRim.position.y = 0.238;
    // Mint-green straw angled out top
    this.icedStrawMat = mkToyMat({
      color: '#47c29e',
      roughness: 0.26,
      clearcoat: 0.70,
      rimColor: '#c2ffea',
      rimStrength: 0.26,
    });
    const straw = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 0.22, 12),
      this.icedStrawMat,
    );
    straw.position.set(0.032, 0.332, 0.0);
    straw.rotation.z = -0.26;
    icedGroup.add(
      darkCoffeeLayer,
      milkCoffeeLayer,
      sleeveMesh,
      buildFishEmblem(this.icedEmblemMat, 0.134, 0.104, 0.88),
      domeLid,
      domeRim,
      straw,
    );
    this.coasters.iced = slateCoaster;
    this.coasterLayer.add(slateCoaster);

    // ─── 3. Matcha — 抹茶茶碗 ───
    const matchaGroup = new THREE.Group();
    const bambooCoaster = new THREE.Mesh(
      new THREE.CylinderGeometry(0.148, 0.152, 0.014, 24),
      mkToyMat({ color: '#d2b079', roughness: 0.72, velvet: 0.14 }),
    );
    bambooCoaster.position.y = 0.008;
    const stonewareFoot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.084, 0.076, 0.022, 22),
      mkToyMat({ color: '#8d6e54', roughness: 0.86 }),
    );
    stonewareFoot.position.y = 0.024;
    // Organic curved Japanese Yunomi bowl via LatheGeometry
    const bowlPts = [
      new THREE.Vector2(0.078, 0.028),
      new THREE.Vector2(0.114, 0.056),
      new THREE.Vector2(0.134, 0.118),
      new THREE.Vector2(0.136, 0.184),
      new THREE.Vector2(0.130, 0.208),
      new THREE.Vector2(0.120, 0.208),
      new THREE.Vector2(0.116, 0.175),
    ];
    const celadonMat = mkToyMat({
      color: '#bdd4bc',
      roughness: 0.24,
      clearcoat: 0.76,
      rimColor: '#eef8ed',
      rimStrength: 0.28,
      side: THREE.DoubleSide,
    });
    const matchaBowl = new THREE.Mesh(new THREE.LatheGeometry(bowlPts, 30), celadonMat);
    this.matchaLiquidMat = mkToyMat({
      color: '#52933c',
      roughness: 0.28,
      clearcoat: 0.60,
      rimColor: '#b7f09a',
      rimStrength: 0.24,
    });
    const matchaSurface = new THREE.Mesh(new THREE.CircleGeometry(0.118, 28), this.matchaLiquidMat);
    matchaSurface.rotation.x = -Math.PI / 2;
    matchaSurface.position.y = 0.190;
    this.matchaFoam = new THREE.Mesh(
      new THREE.CircleGeometry(0.068, 20),
      mkToyMat({ color: '#a5df7a', roughness: 0.45, clearcoat: 0.28, side: THREE.DoubleSide }),
    );
    this.matchaFoam.rotation.x = -Math.PI / 2;
    this.matchaFoam.position.set(-0.016, 0.192, 0.008);
    this.matchaFoam.scale.set(1.25, 0.72, 1);
    // Gold sakura petal emblem on front of bowl
    this.matchaEmblemMat = mkToyMat({
      color: '#dfbe67',
      metalness: 0.80,
      roughness: 0.22,
      clearcoat: 0.60,
      rimColor: '#fff5d1',
      rimStrength: 0.28,
    });
    const petalBadge = new THREE.Group();
    petalBadge.position.set(0.016, 0.118, 0.134);
    petalBadge.rotation.y = 0.16;
    const miniPetalGeo = new THREE.CircleGeometry(0.011, 10);
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5;
      const mp = new THREE.Mesh(miniPetalGeo, this.matchaEmblemMat);
      mp.position.set(Math.cos(a) * 0.015, Math.sin(a) * 0.015, 0);
      petalBadge.add(mp);
    }
    matchaGroup.add(
      stonewareFoot,
      matchaBowl,
      matchaSurface,
      this.matchaFoam,
      petalBadge,
    );
    this.coasters.matcha = bambooCoaster;
    this.coasterLayer.add(bambooCoaster);

    // ─── 4. Cat-Ear Mug — 猫耳萌杯 ───
    const catmugGroup = new THREE.Group();
    const pastelCoaster = new THREE.Mesh(
      new THREE.CylinderGeometry(0.142, 0.146, 0.013, 24),
      mkToyMat({ color: '#f0e0ea', roughness: 0.56, clearcoat: 0.24 }),
    );
    pastelCoaster.position.y = 0.007;
    const pinkMugMat = mkToyMat({
      color: '#f8c6d8',
      roughness: 0.20,
      clearcoat: 0.82,
      rimColor: '#fff2f7',
      rimStrength: 0.30,
      side: THREE.DoubleSide,
    });
    const catmugBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.115, 0.102, 0.222, 28, 1, true),
      pinkMugMat,
    );
    catmugBody.position.y = 0.125;
    const catmugBottom = new THREE.Mesh(
      new THREE.CircleGeometry(0.102, 24),
      mkToyMat({ color: '#e6b2c5', roughness: 0.34, clearcoat: 0.44 }),
    );
    catmugBottom.rotation.x = Math.PI / 2;
    catmugBottom.position.y = 0.014;
    const catmugRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.110, 0.010, 10, 28),
      mkToyMat({ color: '#ffeef4', roughness: 0.18, clearcoat: 0.86 }),
    );
    catmugRim.rotation.x = Math.PI / 2;
    catmugRim.position.y = 0.236;
    // Pointed cat ears rising on rim
    const mugEarOuterGeo = new THREE.ConeGeometry(0.032, 0.072, 12);
    const mugEarInnerGeo = new THREE.ConeGeometry(0.018, 0.044, 10);
    const mugEarInnerMat = mkToyMat({ color: '#fff5f8', roughness: 0.30, clearcoat: 0.52 });
    for (const side of [-1, 1] as const) {
      const ear = new THREE.Group();
      ear.position.set(side * 0.088, 0.264, 0.008);
      ear.rotation.set(0.04, 0, -side * 0.26);
      const eo = new THREE.Mesh(mugEarOuterGeo, pinkMugMat);
      eo.scale.set(1.0, 1.0, 0.52);
      const ei = new THREE.Mesh(mugEarInnerGeo, mugEarInnerMat);
      ei.scale.set(0.9, 0.9, 0.4);
      ei.position.set(0, -0.005, 0.010);
      ear.add(eo, ei);
      catmugGroup.add(ear);
    }
    const catmugHandle = new THREE.Mesh(
      new THREE.TorusGeometry(0.062, 0.015, 10, 22, Math.PI * 1.12),
      pinkMugMat,
    );
    catmugHandle.position.set(-0.110, 0.128, 0);
    catmugHandle.rotation.z = Math.PI * 0.44;
    const cocoaLiquid = new THREE.Mesh(
      new THREE.CircleGeometry(0.104, 24),
      mkToyMat({ color: '#4f2a1b', roughness: 0.14, clearcoat: 0.88 }),
    );
    cocoaLiquid.rotation.x = -Math.PI / 2;
    cocoaLiquid.position.y = 0.218;
    this.catmugFoam = new THREE.Mesh(
      new THREE.CircleGeometry(0.044, 16),
      mkToyMat({ color: '#fce6d6', roughness: 0.38, clearcoat: 0.35, side: THREE.DoubleSide }),
    );
    this.catmugFoam.rotation.x = -Math.PI / 2;
    this.catmugFoam.position.y = 0.220;
    this.catmugEmblemMat = mkToyMat({
      color: '#e6c26e',
      metalness: 0.82,
      roughness: 0.20,
      clearcoat: 0.64,
      rimColor: '#fff6d6',
      rimStrength: 0.32,
    });
    const catCharm = new THREE.Group();
    catCharm.position.set(0.018, 0.124, 0.112);
    catCharm.rotation.y = 0.18;
    const charmFace = new THREE.Mesh(new THREE.CircleGeometry(0.026, 16), this.catmugEmblemMat);
    catCharm.add(charmFace);
    const charmEarGeo = new THREE.ConeGeometry(0.010, 0.018, 3);
    for (const side of [-1, 1] as const) {
      const ce = new THREE.Mesh(charmEarGeo, this.catmugEmblemMat);
      ce.position.set(side * 0.017, 0.021, 0.001);
      ce.rotation.z = -side * 0.3;
      catCharm.add(ce);
    }
    catmugGroup.add(
      catmugBody,
      catmugBottom,
      catmugRim,
      catmugHandle,
      cocoaLiquid,
      this.catmugFoam,
      catCharm,
    );
    this.coasters.catmug = pastelCoaster;
    this.coasterLayer.add(pastelCoaster);

    // ─── 5. Thermos — 极客保温杯 ───
    const thermosGroup = new THREE.Group();
    const darkBaseRing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.114, 0.118, 0.014, 24),
      mkToyMat({ color: '#222832', roughness: 0.56, metalness: 0.35 }),
    );
    darkBaseRing.position.y = 0.008;
    const tealAnodizedMat = mkToyMat({
      color: '#256166',
      metalness: 0.66,
      roughness: 0.28,
      clearcoat: 0.54,
      rimColor: '#9af2ec',
      rimStrength: 0.30,
    });
    const thermosBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.106, 0.090, 0.238, 28),
      tealAnodizedMat,
    );
    thermosBody.position.y = 0.132;
    const titaniumCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.108, 0.106, 0.026, 28),
      mkToyMat({
        color: '#c9d3dc',
        metalness: 0.88,
        roughness: 0.18,
        clearcoat: 0.68,
        rimColor: '#ffffff',
        rimStrength: 0.30,
      }),
    );
    titaniumCollar.position.y = 0.254;
    const sipLid = new THREE.Mesh(
      new THREE.CylinderGeometry(0.104, 0.107, 0.026, 28),
      mkToyMat({ color: '#262c36', roughness: 0.52, clearcoat: 0.26 }),
    );
    sipLid.position.y = 0.278;
    const sipLatch = new THREE.Mesh(
      new THREE.BoxGeometry(0.072, 0.016, 0.036),
      mkToyMat({ color: '#3b4452', roughness: 0.42, clearcoat: 0.32 }),
    );
    sipLatch.position.set(0, 0.296, 0.026);
    this.thermosLedMat = mkToyMat({
      color: '#4de5cb',
      roughness: 0.18,
      clearcoat: 0.80,
    });
    const thermosLed = new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 8), this.thermosLedMat);
    thermosLed.position.set(0.056, 0.292, 0.036);
    this.thermosEmblemMat = mkToyMat({
      color: '#d6e2ea',
      metalness: 0.84,
      roughness: 0.20,
      clearcoat: 0.60,
    });
    thermosGroup.add(
      darkBaseRing,
      thermosBody,
      titaniumCollar,
      sipLid,
      sipLatch,
      thermosLed,
      buildFishEmblem(this.thermosEmblemMat, 0.136, 0.103, 0.90),
    );

    this.shells = {
      classic: classicGroup,
      iced: icedGroup,
      matcha: matchaGroup,
      catmug: catmugGroup,
      thermos: thermosGroup,
    };

    for (const key of Object.keys(this.shells) as MoyuCoffeeCupStyle[]) {
      const sh = this.shells[key];
      sh.visible = key === this.currentStyle;
      this.visual.add(sh);
      const coaster = this.coasters[key];
      if (coaster) coaster.visible = key === this.currentStyle;
    }

    this.visual.rotation.y = 0.26;

    this.hitMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 0.34, 12),
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
        colorWrite: false,
      }),
    );
    this.hitMesh.position.set(0, 0.17, 0);
    this.hitMesh.renderOrder = -1;

    this.vessel.add(this.visual, this.hitMesh);
    this.group.add(mugShadow, this.coasterLayer, this.vessel);
    this.group.scale.setScalar(0);
    this.group.visible = false;
  }

  public setStyle(style: MoyuCoffeeCupStyle): void {
    const next = normalizeCoffeeCupStyle(style);
    this.currentStyle = next;
    for (const key of Object.keys(this.shells) as MoyuCoffeeCupStyle[]) {
      this.shells[key].visible = key === next;
      const coaster = this.coasters[key];
      if (coaster) coaster.visible = key === next;
    }
    this.topLocal.y = this.topYByStyle[next];
  }

  public setState(
    scale: number,
    steamingAmt: number,
    hoverAmt = 0,
    bounceOffset = 0,
  ): void {
    const s = Math.max(0, scale);
    if (s <= 0.005) {
      this.group.visible = false;
      this.group.scale.setScalar(0);
      return;
    }
    this.group.visible = true;
    const t = Math.min(1, s);
    const pop = t < 1 ? Math.sin(t * Math.PI) * 0.12 : 0;
    const hoverScale = 1 + hoverAmt * 0.07;
    const squashY = Math.max(0.78, Math.min(1.24, 1 + bounceOffset * 0.16));
    const squashXZ = Math.max(0.85, Math.min(1.18, 1 - bounceOffset * 0.10));
    const sy = s * (1 + pop) * hoverScale * squashY;
    const sxz = s * (1 + pop * 0.65) * hoverScale * squashXZ;
    this.group.scale.set(sxz, sy, sxz);
    this.visual.position.y = hoverAmt * 0.022;
    this.visual.rotation.z = hoverAmt * 0.045;

    const hot = Math.max(0, Math.min(1, steamingAmt));
    const showLatte = hot > 0.04;

    // Classic latte heart + emblem glow
    this.classicLatteHeart.visible = showLatte;
    this.classicCrema.visible = showLatte;
    if (showLatte) {
      const ls = 0.35 + 0.65 * hot;
      this.classicLatteHeart.scale.set(ls, ls, 1);
      this.classicCrema.scale.set(ls, ls, 1);
    }
    this.classicLiquidMat.color.copy(this.classicLiquidCalm).lerp(this.classicLiquidHot, hot);
    this.classicEmblemMat.color.copy(this.emblemCalm).lerp(this.emblemHot, hot);
    this.classicEmblemMat.setEmissive('#f5c451', hot * 0.34 + hoverAmt * 0.18);

    // Iced straw & emblem glow
    this.icedStrawMat.color.copy(this.icedStrawCalm).lerp(this.icedStrawHot, hot);
    this.icedEmblemMat.setEmissive('#ffe082', hot * 0.28 + hoverAmt * 0.18);

    // Matcha foam & badge glow
    this.matchaLiquidMat.color.copy(this.matchaCalm).lerp(this.matchaHot, hot);
    const foamScale = 0.68 + 0.32 * hot;
    this.matchaFoam.scale.set(1.25 * foamScale, 0.72 * foamScale, 1);
    this.matchaEmblemMat.setEmissive('#f5d068', hot * 0.30 + hoverAmt * 0.18);

    // Cat-ear mug foam & charm glow
    this.catmugFoam.visible = showLatte;
    if (showLatte) {
      const cs = 0.45 + 0.55 * hot;
      this.catmugFoam.scale.set(cs, cs, 1);
    }
    this.catmugEmblemMat.setEmissive('#ffd666', hot * 0.32 + hoverAmt * 0.18);

    // Thermos LED & etched fish glow
    this.thermosLedMat.setEmissive('#5df2d6', hot * 0.65 + hoverAmt * 0.25);
    this.thermosEmblemMat.setEmissive('#7fffe8', hot * 0.26 + hoverAmt * 0.20);
  }

  /**
   * Lift and tilt ONLY the cup vessel toward `mouthWorld`, leaving the desk coaster & grounded shadow stationary.
   */
  public setSipTransform(sip: number, tilt: number, mouthWorld: THREE.Vector3 | null): void {
    const s = Math.max(0, Math.min(1, sip));
    this.mugShadowMat.opacity = 0.56 * (1 - 0.72 * s);
    if (s <= 0.001 || !mouthWorld) {
      this.vessel.position.set(0, 0, 0);
      this.vessel.rotation.set(0, 0, 0);
      return;
    }

    // Damp hover bounce cleanly once the cat grabs and lifts the mug
    this.visual.position.y *= 1 - s;
    this.visual.rotation.z *= 1 - s;

    const profile = getCoffeeCupSipProfile(this.currentStyle);
    const tTilt = Math.max(0, Math.min(1, tilt));
    this.tmpSipEuler.set(
      profile.tiltEuler[0] * tTilt,
      profile.tiltEuler[1] * s,
      profile.tiltEuler[2] * tTilt,
      'YXZ',
    );

    this.group.updateMatrixWorld(true);
    this.group.worldToLocal(this.tmpMouthLocal.copy(mouthWorld));
    this.tmpDrinkOff
      .set(profile.drinkLocal[0], profile.drinkLocal[1], profile.drinkLocal[2])
      .applyAxisAngle(this.upAxis, this.visual.rotation.y)
      .applyEuler(this.tmpSipEuler);

    this.vessel.position.copy(this.tmpMouthLocal).sub(this.tmpDrinkOff).multiplyScalar(s);
    this.vessel.position.y += computeSipLiftArc(s);
    this.vessel.rotation.copy(this.tmpSipEuler);
  }

  /** World-space position & outward surface normal on the cup handle/wall for the left paw to cradle cleanly. */
  public getGripWorld(
    outPos: THREE.Vector3,
    outNormal: THREE.Vector3,
    padOffset = 0.066,
  ): THREE.Vector3 {
    const profile = getCoffeeCupSipProfile(this.currentStyle);
    this.visual.updateMatrixWorld(true);
    this.tmpGripNormLocal.set(
      profile.gripNormal[0],
      profile.gripNormal[1],
      profile.gripNormal[2],
    );
    outNormal.copy(this.tmpGripNormLocal).transformDirection(this.visual.matrixWorld).normalize();
    outPos
      .set(profile.gripLocal[0], profile.gripLocal[1], profile.gripLocal[2])
      .addScaledVector(this.tmpGripNormLocal, padOffset);
    return this.visual.localToWorld(outPos);
  }

  public getTopWorld(out: THREE.Vector3): THREE.Vector3 {
    this.visual.updateMatrixWorld(true);
    out.copy(this.topLocal);
    return this.visual.localToWorld(out);
  }

  public projectClientRect(camera: THREE.Camera, canvasRect: DOMRect): DOMRect | null {
    if (!this.group.visible || canvasRect.width < 4 || canvasRect.height < 4) {
      return null;
    }
    this.vessel.updateMatrixWorld(true);
    this.vessel.getWorldPosition(this.tmpWorldOrigin);
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    const maxYLocal = Math.max(0.28, this.topLocal.y + 0.04);
    for (const lx of [-0.17, 0.16]) {
      for (const ly of [0.0, maxYLocal]) {
        for (const lz of [-0.16, 0.16]) {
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
  }
}
