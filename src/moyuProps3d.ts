import * as THREE from 'three';
import type { StudioToyMaterial, StudioToyMaterialOptions } from './designerMaterials3d';
import { formatPiggyScreenDisplay, formatTodoStandDisplay } from './moyuPropFormat';
import { computeSipLiftArc, getCoffeeCupSipProfile } from './moyuSkits';
import {
  normalizeCoffeeCupStyle,
  normalizePiggyBankStyle,
  normalizeTodoStandStyle,
  type MoyuCoffeeCupStyle,
  type MoyuPiggyBankStyle,
  type MoyuPiggyDisplayState,
  type MoyuTodoDisplayState,
  type MoyuTodoStandStyle,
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

const DEFAULT_TODO_DISPLAY: MoyuTodoDisplayState = {
  visible: true,
  totalCount: 0,
  doneCount: 0,
  pendingCount: 0,
  allDone: false,
  topLines: [],
  hiddenPendingCount: 0,
  isEnglish: false,
};

interface TodoStylePalette {
  boardColor: string;
  boardRoughness: number;
  boardMetalness: number;
  boardClearcoat: number;
  ledgeColor: string;
  strutColor: string;
  paperEdgeColor: string;
  pencilColor: string;
  accentEmissive: string;
  paperBgTop: string;
  paperBgBottom: string;
  paperBorder: string;
  headerBg: string;
  headerText: string;
  badgeBg: string;
  badgeText: string;
  ruleColor: string;
  lineText: string;
  pinTint: string;
  doneBg: string;
  doneText: string;
  progressTrack: string;
  progressFill: string;
}

const TODO_STYLE_PALETTES: Record<MoyuTodoStandStyle, TodoStylePalette> = {
  classic: {
    boardColor: '#ece5d6',
    boardRoughness: 0.44,
    boardMetalness: 0.08,
    boardClearcoat: 0.36,
    ledgeColor: '#d9ceb8',
    strutColor: '#b7a98d',
    paperEdgeColor: '#f7f1df',
    pencilColor: '#f4b942',
    accentEmissive: '#f5c451',
    paperBgTop: '#fffdf4',
    paperBgBottom: '#fbf4de',
    paperBorder: '#e2d7b8',
    headerBg: '#f4ecd4',
    headerText: '#51412b',
    badgeBg: '#e4c36a',
    badgeText: '#3b2b10',
    ruleColor: 'rgba(148, 128, 92, 0.20)',
    lineText: '#3a3022',
    pinTint: '#d4741c',
    doneBg: '#e9f6e8',
    doneText: '#2c7a3f',
    progressTrack: 'rgba(130, 110, 74, 0.16)',
    progressFill: '#4fa866',
  },
  wood: {
    boardColor: '#8d5b34',
    boardRoughness: 0.68,
    boardMetalness: 0.04,
    boardClearcoat: 0.18,
    ledgeColor: '#754927',
    strutColor: '#5c371c',
    paperEdgeColor: '#f5ebd6',
    pencilColor: '#d87a4a',
    accentEmissive: '#e8a866',
    paperBgTop: '#fdf7eb',
    paperBgBottom: '#f4e8d1',
    paperBorder: '#d6be96',
    headerBg: '#ead8b8',
    headerText: '#4c3018',
    badgeBg: '#9a6234',
    badgeText: '#fff8ec',
    ruleColor: 'rgba(122, 82, 42, 0.22)',
    lineText: '#3b2615',
    pinTint: '#c85224',
    doneBg: '#ebf5e4',
    doneText: '#356d34',
    progressTrack: 'rgba(105, 68, 32, 0.18)',
    progressFill: '#5a9c52',
  },
  sakura: {
    boardColor: '#f6cddb',
    boardRoughness: 0.26,
    boardMetalness: 0.05,
    boardClearcoat: 0.72,
    ledgeColor: '#eab6c8',
    strutColor: '#cf95aa',
    paperEdgeColor: '#fff5f8',
    pencilColor: '#f58cae',
    accentEmissive: '#ff9ec2',
    paperBgTop: '#fffafc',
    paperBgBottom: '#fceef3',
    paperBorder: '#f0cad7',
    headerBg: '#fbe3ec',
    headerText: '#6f324b',
    badgeBg: '#ec7ba3',
    badgeText: '#ffffff',
    ruleColor: 'rgba(204, 118, 152, 0.22)',
    lineText: '#4d2738',
    pinTint: '#df4a80',
    doneBg: '#edf9f0',
    doneText: '#2f7d4b',
    progressTrack: 'rgba(216, 128, 162, 0.20)',
    progressFill: '#ea6c99',
  },
  cat: {
    boardColor: '#efe1cc',
    boardRoughness: 0.34,
    boardMetalness: 0.06,
    boardClearcoat: 0.56,
    ledgeColor: '#dfccb2',
    strutColor: '#bfa98d',
    paperEdgeColor: '#fff9ef',
    pencilColor: '#e29d62',
    accentEmissive: '#ffd27a',
    paperBgTop: '#fffdf7',
    paperBgBottom: '#faf0de',
    paperBorder: '#e6d3b5',
    headerBg: '#f6e7ce',
    headerText: '#583f26',
    badgeBg: '#e2a34b',
    badgeText: '#3d2508',
    ruleColor: 'rgba(164, 128, 86, 0.20)',
    lineText: '#3e2d1b',
    pinTint: '#d66828',
    doneBg: '#eaf6ea',
    doneText: '#327844',
    progressTrack: 'rgba(156, 120, 82, 0.18)',
    progressFill: '#54a46a',
  },
  cyber: {
    boardColor: '#1d2534',
    boardRoughness: 0.32,
    boardMetalness: 0.72,
    boardClearcoat: 0.44,
    ledgeColor: '#263246',
    strutColor: '#151c28',
    paperEdgeColor: '#12202d',
    pencilColor: '#5df2d6',
    accentEmissive: '#5df2d6',
    paperBgTop: '#0b1420',
    paperBgBottom: '#102030',
    paperBorder: '#2f8c82',
    headerBg: '#122838',
    headerText: '#7fffe8',
    badgeBg: '#3cd8be',
    badgeText: '#07151a',
    ruleColor: 'rgba(93, 242, 214, 0.16)',
    lineText: '#d9faf3',
    pinTint: '#ffd36b',
    doneBg: '#102e2b',
    doneText: '#6ef7c8',
    progressTrack: 'rgba(93, 242, 214, 0.16)',
    progressFill: '#5df2d6',
  },
};

export class TodoStand3D {
  public readonly group = new THREE.Group();
  public readonly visual = new THREE.Group();
  public readonly hitMeshes: THREE.Object3D[] = [];

  private readonly easelGroup = new THREE.Group();
  private readonly boardMat: StudioToyMaterial;
  private readonly ledgeMat: StudioToyMaterial;
  private readonly strutMat: StudioToyMaterial;
  private readonly paperEdgeMat: StudioToyMaterial;
  private readonly pencilBodyMat: StudioToyMaterial;
  private readonly crownLayer = new THREE.Group();
  private readonly crowns: Record<MoyuTodoStandStyle, THREE.Group>;
  private readonly cyberTrimMat: StudioToyMaterial;

  private readonly noteCanvas: HTMLCanvasElement;
  private readonly noteCtx: CanvasRenderingContext2D;
  private readonly noteTex: THREE.CanvasTexture;
  private readonly noteMat: THREE.MeshBasicMaterial;
  private readonly topLocal = new THREE.Vector3(0, 0.42, 0.04);
  private readonly tmpCorner = new THREE.Vector3();
  private readonly tmpWorldOrigin = new THREE.Vector3();

  private currentStyle: MoyuTodoStandStyle = 'classic';
  private lastDisplay: MoyuTodoDisplayState = DEFAULT_TODO_DISPLAY;
  private lastCompact = false;
  private lastHoverAmt = 0;
  private lastRenderKey = '';

  constructor(
    mkToyMat: (opts: StudioToyMaterialOptions) => StudioToyMaterial,
    shadowTex: THREE.Texture,
  ) {
    // Grounded radial contact shadow (y <= 0.01, rotation.x = -PI/2)
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(0.46, 0.38),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.54,
      }),
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.set(0, 0.002, 0.015);
    this.group.add(shadowPlane);

    const initPal = TODO_STYLE_PALETTES.classic;
    this.boardMat = mkToyMat({
      color: initPal.boardColor,
      roughness: initPal.boardRoughness,
      metalness: initPal.boardMetalness,
      clearcoat: initPal.boardClearcoat,
      rimColor: '#ffffff',
      rimStrength: 0.22,
    });
    this.ledgeMat = mkToyMat({
      color: initPal.ledgeColor,
      roughness: 0.48,
      metalness: 0.10,
      clearcoat: 0.24,
    });
    this.strutMat = mkToyMat({
      color: initPal.strutColor,
      roughness: 0.60,
      metalness: 0.16,
    });
    this.paperEdgeMat = mkToyMat({
      color: initPal.paperEdgeColor,
      roughness: 0.78,
      clearcoat: 0.06,
    });
    this.pencilBodyMat = mkToyMat({
      color: initPal.pencilColor,
      roughness: 0.42,
      clearcoat: 0.32,
    });

    // Rear A-frame kickstand strut anchored cleanly on desk at y=0.005
    const strutGeo = new THREE.BoxGeometry(0.056, 0.255, 0.018);
    const strut = new THREE.Mesh(strutGeo, this.strutMat);
    strut.position.set(0, 0.125, -0.072);
    strut.rotation.x = 0.38;
    const strutFoot = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.016, 0.036), this.strutMat);
    strutFoot.position.set(0, 0.009, -0.114);
    this.visual.add(strut, strutFoot);

    // Tilted easel board assembly (leans back ~19 deg for natural front readability)
    this.easelGroup.position.set(0, 0.188, 0.018);
    this.easelGroup.rotation.x = -0.33;

    const boardShape = makeRoundedRectShape(0.328, 0.368, 0.032);
    const boardGeo = new THREE.ExtrudeGeometry(boardShape, {
      depth: 0.016,
      bevelEnabled: true,
      bevelThickness: 0.005,
      bevelSize: 0.005,
      bevelSegments: 2,
      curveSegments: 8,
    });
    const boardMesh = new THREE.Mesh(boardGeo, this.boardMat);
    boardMesh.position.z = -0.008;
    this.easelGroup.add(boardMesh);

    // Bottom tray ledge supporting the memo stack
    const ledgeShape = makeRoundedRectShape(0.340, 0.026, 0.010);
    const ledgeGeo = new THREE.ExtrudeGeometry(ledgeShape, {
      depth: 0.044,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.003,
      bevelSegments: 2,
      curveSegments: 6,
    });
    const ledgeMesh = new THREE.Mesh(ledgeGeo, this.ledgeMat);
    ledgeMesh.position.set(0, -0.178, -0.006);
    this.easelGroup.add(ledgeMesh);

    // Sculpted resting mini pencil sitting along the tray ledge
    const miniPencil = new THREE.Group();
    miniPencil.position.set(0.058, -0.158, 0.030);
    miniPencil.rotation.set(0, 0, Math.PI / 2 - 0.03);
    const pencilBarrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.009, 0.009, 0.118, 10),
      this.pencilBodyMat,
    );
    const brassFerrule = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0095, 0.0095, 0.015, 10),
      mkToyMat({ color: '#e4be58', metalness: 0.85, roughness: 0.22 }),
    );
    brassFerrule.position.y = 0.066;
    const eraserTip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.009, 0.009, 0.012, 10),
      mkToyMat({ color: '#f298a8', roughness: 0.68 }),
    );
    eraserTip.position.y = 0.078;
    const woodCone = new THREE.Mesh(
      new THREE.ConeGeometry(0.009, 0.022, 10),
      mkToyMat({ color: '#e8c49a', roughness: 0.72 }),
    );
    woodCone.rotation.x = Math.PI;
    woodCone.position.y = -0.070;
    const leadTip = new THREE.Mesh(
      new THREE.ConeGeometry(0.0035, 0.009, 8),
      mkToyMat({ color: '#2a2a32', roughness: 0.55 }),
    );
    leadTip.rotation.x = Math.PI;
    leadTip.position.y = -0.080;
    miniPencil.add(pencilBarrel, brassFerrule, eraserTip, woodCone, leadTip);
    this.easelGroup.add(miniPencil);

    // Stacked paper pad block (gives realistic paper thickness behind the CanvasTexture face)
    const padShape = makeRoundedRectShape(0.288, 0.312, 0.016);
    const padGeo = new THREE.ExtrudeGeometry(padShape, {
      depth: 0.012,
      bevelEnabled: false,
      curveSegments: 6,
    });
    const padBlock = new THREE.Mesh(padGeo, this.paperEdgeMat);
    padBlock.position.set(0, -0.008, 0.011);
    this.easelGroup.add(padBlock);

    // Dynamic 512x580 CanvasTexture displaying Today's Todo list
    this.noteCanvas = document.createElement('canvas');
    this.noteCanvas.width = 512;
    this.noteCanvas.height = 580;
    const ctx = this.noteCanvas.getContext('2d');
    if (!ctx) {
      throw new Error('Failed to create TodoStand3D 2D context');
    }
    this.noteCtx = ctx;
    this.noteTex = new THREE.CanvasTexture(this.noteCanvas);
    this.noteTex.colorSpace = THREE.SRGBColorSpace;
    this.noteTex.minFilter = THREE.LinearMipmapLinearFilter;
    this.noteTex.magFilter = THREE.LinearFilter;
    this.noteTex.anisotropy = 4;

    this.noteMat = new THREE.MeshBasicMaterial({
      map: this.noteTex,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const noteFace = new THREE.Mesh(new THREE.PlaneGeometry(0.282, 0.306), this.noteMat);
    noteFace.position.set(0, -0.008, 0.0245);
    this.easelGroup.add(noteFace);

    // ─── Style-Specific Crown / Frame Ornaments ───
    const brassClipMat = mkToyMat({
      color: '#e5be58',
      metalness: 0.84,
      roughness: 0.22,
      clearcoat: 0.56,
    });
    const darkMetalMat = mkToyMat({ color: '#383d48', metalness: 0.65, roughness: 0.38 });

    // 1) Classic: Brass bulldog binder clip + twin wire handles
    const classicCrown = new THREE.Group();
    const clipBar = new THREE.Mesh(new THREE.BoxGeometry(0.112, 0.028, 0.032), brassClipMat);
    clipBar.position.set(0, 0.172, 0.012);
    const clipLoopGeo = new THREE.TorusGeometry(0.022, 0.0045, 8, 18, Math.PI * 1.15);
    for (const side of [-1, 1] as const) {
      const wire = new THREE.Mesh(clipLoopGeo, brassClipMat);
      wire.position.set(side * 0.024, 0.194, 0.006);
      wire.rotation.z = -0.15;
      classicCrown.add(wire);
    }
    classicCrown.add(clipBar);

    // 2) Wood: Twin antique copper spiral binding rings + walnut header bar
    const woodCrown = new THREE.Group();
    const copperMat = mkToyMat({ color: '#c87a42', metalness: 0.82, roughness: 0.28, clearcoat: 0.48 });
    const clipStrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.140, 0.022, 0.028),
      mkToyMat({ color: '#5c381e', roughness: 0.62 }),
    );
    clipStrip.position.set(0, 0.168, 0.012);
    woodCrown.add(clipStrip);
    const ringGeo = new THREE.TorusGeometry(0.020, 0.0045, 8, 18);
    for (const rx of [-0.075, -0.025, 0.025, 0.075]) {
      const ring = new THREE.Mesh(ringGeo, copperMat);
      ring.rotation.y = Math.PI / 2;
      ring.position.set(rx, 0.184, 0.014);
      woodCrown.add(ring);
    }

    // 3) Sakura: Enamel header clasp + 5-petal sakura blossom charm
    const sakuraCrown = new THREE.Group();
    const sakuraClasp = new THREE.Mesh(
      new THREE.BoxGeometry(0.124, 0.024, 0.028),
      mkToyMat({ color: '#ec7ba3', roughness: 0.28, clearcoat: 0.68 }),
    );
    sakuraClasp.position.set(0, 0.170, 0.012);
    const blossom = new THREE.Group();
    blossom.position.set(0.105, 0.154, 0.026);
    const petalMat = mkToyMat({ color: '#fff3f7', roughness: 0.26, clearcoat: 0.60 });
    const petalGeo = new THREE.SphereGeometry(0.018, 10, 8);
    petalGeo.scale(1.15, 0.72, 0.45);
    for (let i = 0; i < 5; i += 1) {
      const a = (i * Math.PI * 2) / 5;
      const p = new THREE.Mesh(petalGeo, petalMat);
      p.position.set(Math.cos(a) * 0.020, Math.sin(a) * 0.020, 0);
      p.rotation.z = a;
      blossom.add(p);
    }
    const stamen = new THREE.Mesh(
      new THREE.SphereGeometry(0.010, 10, 8),
      mkToyMat({ color: '#f7c84d', roughness: 0.30, clearcoat: 0.55 }),
    );
    stamen.position.z = 0.008;
    blossom.add(stamen);
    sakuraCrown.add(sakuraClasp, blossom);

    // 4) Cat: Sculpted top kitty ears + gold bell pin
    const catCrown = new THREE.Group();
    const catOuterEarMat = mkToyMat({ color: '#efe1cc', roughness: 0.34, clearcoat: 0.54 });
    const catInnerEarMat = mkToyMat({ color: '#f4b8c4', roughness: 0.46 });
    const catEarOuterGeo = new THREE.ConeGeometry(0.044, 0.088, 12);
    const catEarInnerGeo = new THREE.ConeGeometry(0.026, 0.056, 10);
    for (const side of [-1, 1] as const) {
      const ear = new THREE.Group();
      ear.position.set(side * 0.104, 0.204, 0.002);
      ear.rotation.z = -side * 0.24;
      const eo = new THREE.Mesh(catEarOuterGeo, catOuterEarMat);
      eo.scale.set(1.0, 1.0, 0.48);
      const ei = new THREE.Mesh(catEarInnerGeo, catInnerEarMat);
      ei.scale.set(0.9, 0.9, 0.36);
      ei.position.set(0, -0.006, 0.012);
      ear.add(eo, ei);
      catCrown.add(ear);
    }
    const goldBell = new THREE.Mesh(new THREE.SphereGeometry(0.016, 12, 10), brassClipMat);
    goldBell.position.set(0, 0.172, 0.022);
    catCrown.add(goldBell);

    // 5) Cyber: Anodized HUD bezel header bar + corner hex studs
    const cyberCrown = new THREE.Group();
    this.cyberTrimMat = mkToyMat({
      color: '#5df2d6',
      roughness: 0.22,
      metalness: 0.35,
      clearcoat: 0.72,
    });
    const hudBar = new THREE.Mesh(new THREE.BoxGeometry(0.175, 0.014, 0.024), this.cyberTrimMat);
    hudBar.position.set(0, 0.172, 0.016);
    cyberCrown.add(hudBar);
    const studGeo = new THREE.CylinderGeometry(0.010, 0.010, 0.014, 6);
    for (const [sx, sy] of [
      [-0.144, 0.162],
      [0.144, 0.162],
      [-0.144, -0.152],
      [0.144, -0.152],
    ] as const) {
      const stud = new THREE.Mesh(studGeo, darkMetalMat);
      stud.rotation.x = Math.PI / 2;
      stud.position.set(sx, sy, 0.014);
      cyberCrown.add(stud);
    }

    this.crowns = {
      classic: classicCrown,
      wood: woodCrown,
      sakura: sakuraCrown,
      cat: catCrown,
      cyber: cyberCrown,
    };
    for (const key of Object.keys(this.crowns) as MoyuTodoStandStyle[]) {
      const cr = this.crowns[key];
      cr.visible = key === this.currentStyle;
      this.crownLayer.add(cr);
    }
    this.easelGroup.add(this.crownLayer);

    this.visual.add(this.easelGroup);
    this.visual.rotation.y = -0.26;
    this.group.add(this.visual);

    // Invisible generous collider box so clicks and hover over the stand respond reliably
    const hitCollider = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.48, 0.36),
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
        colorWrite: false,
      }),
    );
    hitCollider.position.set(0, 0.23, 0.01);
    hitCollider.renderOrder = -1;
    this.group.add(hitCollider);
    this.hitMeshes.push(hitCollider);

    this.group.scale.setScalar(0);
    this.group.visible = false;
    this.setStyle('classic');
    this.updateDisplay(DEFAULT_TODO_DISPLAY, false, 0);
  }

  public setStyle(style: MoyuTodoStandStyle): void {
    const next = normalizeTodoStandStyle(style);
    const changed = next !== this.currentStyle;
    this.currentStyle = next;
    for (const key of Object.keys(this.crowns) as MoyuTodoStandStyle[]) {
      this.crowns[key].visible = key === next;
    }
    const pal = TODO_STYLE_PALETTES[next];
    this.boardMat.color.set(pal.boardColor);
    if (this.boardMat.uniforms.uRoughness) {
      this.boardMat.uniforms.uRoughness.value = pal.boardRoughness;
    }
    if (this.boardMat.uniforms.uMetalness) {
      this.boardMat.uniforms.uMetalness.value = pal.boardMetalness;
    }
    if (this.boardMat.uniforms.uClearcoat) {
      this.boardMat.uniforms.uClearcoat.value = pal.boardClearcoat;
    }
    this.ledgeMat.color.set(pal.ledgeColor);
    this.strutMat.color.set(pal.strutColor);
    this.paperEdgeMat.color.set(pal.paperEdgeColor);
    this.pencilBodyMat.color.set(pal.pencilColor);
    if (changed) {
      this.lastRenderKey = '';
      this.updateDisplay(this.lastDisplay, this.lastCompact, this.lastHoverAmt);
    }
  }

  public updateDisplay(state: MoyuTodoDisplayState, compact: boolean, hoverAmt: number): void {
    this.lastDisplay = state;
    this.lastCompact = compact;
    this.lastHoverAmt = hoverAmt;
    const display = formatTodoStandDisplay(state, compact);
    const hoverFlag = hoverAmt > 0.2 ? 1 : 0;
    const linesKey = display.lines.map((l) => `${l.pinned ? '!' : ''}${l.text}`).join('\u001f');
    const key = `${this.currentStyle}|${display.mode}|${display.badge}|${display.footer}|${display.progressPct}|${compact ? 1 : 0}|${hoverFlag}|${linesKey}`;
    if (key === this.lastRenderKey) return;
    this.lastRenderKey = key;

    const pal = TODO_STYLE_PALETTES[this.currentStyle];
    const ctx = this.noteCtx;
    const w = this.noteCanvas.width;
    const h = this.noteCanvas.height;
    ctx.clearRect(0, 0, w, h);

    // Stationery paper / Cyber e-ink sheet
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, pal.paperBgTop);
    bgGrad.addColorStop(1, pal.paperBgBottom);
    ctx.fillStyle = bgGrad;
    drawRoundedRectPath(ctx, 6, 6, w - 12, h - 12, 22);
    ctx.fill();

    ctx.strokeStyle = hoverFlag ? pal.badgeBg : pal.paperBorder;
    ctx.lineWidth = hoverFlag ? 6 : 4;
    drawRoundedRectPath(ctx, 8, 8, w - 16, h - 16, 20);
    ctx.stroke();

    if (compact) {
      // Compact tiny-dock mode: large header strip + crisp oversized count
      ctx.fillStyle = pal.headerBg;
      drawRoundedRectPath(ctx, 20, 20, w - 40, 88, 16);
      ctx.fill();

      ctx.fillStyle = pal.headerText;
      ctx.font = '800 38px "PingFang SC", "Microsoft YaHei UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(display.header, w * 0.5, 65, w - 64);

      ctx.fillStyle = display.mode === 'done' ? pal.doneText : pal.lineText;
      ctx.font = '900 176px "JetBrains Mono", ui-monospace, "PingFang SC", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(display.compactText, w * 0.5, h * 0.56, w - 56);

      if (state.totalCount > 0) {
        const barX = 44;
        const barY = h - 52;
        const barW = w - 88;
        ctx.fillStyle = pal.progressTrack;
        drawRoundedRectPath(ctx, barX, barY, barW, 18, 9);
        ctx.fill();
        if (display.progressPct > 0) {
          ctx.fillStyle = pal.progressFill;
          drawRoundedRectPath(ctx, barX, barY, Math.max(18, (barW * display.progressPct) / 100), 18, 9);
          ctx.fill();
        }
      }
      this.noteTex.needsUpdate = true;
      return;
    }

    // Header band with title + tabular counter badge
    ctx.fillStyle = pal.headerBg;
    drawRoundedRectPath(ctx, 20, 20, w - 40, 82, 14);
    ctx.fill();

    ctx.fillStyle = pal.headerText;
    ctx.font = '800 34px "PingFang SC", "Microsoft YaHei UI", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(display.header, 38, 62, 270);

    // Pill counter badge on header right
    ctx.font = '800 28px "JetBrains Mono", ui-monospace, "SF Mono", system-ui, sans-serif';
    const badgeW = Math.max(82, Math.min(168, ctx.measureText(display.badge).width + 36));
    const badgeX = w - 34 - badgeW;
    ctx.fillStyle = display.mode === 'done' ? pal.doneText : pal.badgeBg;
    drawRoundedRectPath(ctx, badgeX, 36, badgeW, 50, 25);
    ctx.fill();

    ctx.fillStyle = display.mode === 'done' ? '#ffffff' : pal.badgeText;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(display.badge, badgeX + badgeW * 0.5, 62, badgeW - 14);

    // Subtle ruled lines across note body
    ctx.strokeStyle = pal.ruleColor;
    ctx.lineWidth = 2;
    for (let row = 0; row < 4; row += 1) {
      const ly = 218 + row * 82;
      ctx.beginPath();
      ctx.moveTo(34, ly);
      ctx.lineTo(w - 34, ly);
      ctx.stroke();
    }

    if (display.mode === 'empty') {
      ctx.fillStyle = pal.headerText;
      ctx.globalAlpha = 0.72;
      ctx.font = '700 36px "PingFang SC", "Microsoft YaHei UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(display.footer, w * 0.5, h * 0.52, w - 72);
      ctx.globalAlpha = 1;
    } else if (display.mode === 'done') {
      ctx.fillStyle = pal.doneBg;
      drawRoundedRectPath(ctx, 40, 176, w - 80, 224, 24);
      ctx.fill();

      ctx.fillStyle = pal.doneText;
      ctx.font = '900 84px "PingFang SC", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('✓', w * 0.5, 252);

      ctx.font = '800 36px "PingFang SC", "Microsoft YaHei UI", system-ui, sans-serif';
      ctx.fillText(display.footer, w * 0.5, 344, w - 104);
    } else {
      const rowStartY = 166;
      const rowStep = 82;
      ctx.font = '700 31px "PingFang SC", "Microsoft YaHei UI", system-ui, sans-serif';
      for (let i = 0; i < display.lines.length; i += 1) {
        const line = display.lines[i];
        const cy = rowStartY + i * rowStep;

        if (line.pinned) {
          ctx.fillStyle = pal.pinTint;
          ctx.font = '800 28px "PingFang SC", system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('★', 54, cy + 1);
        } else {
          ctx.strokeStyle = pal.headerText;
          ctx.lineWidth = 3.5;
          drawRoundedRectPath(ctx, 40, cy - 14, 28, 28, 7);
          ctx.stroke();
        }

        ctx.fillStyle = pal.lineText;
        ctx.font = '700 31px "PingFang SC", "Microsoft YaHei UI", system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        const maxTextW = w - 116;
        let label = line.text;
        while (label.length > 1 && ctx.measureText(label).width > maxTextW) {
          label = `${label.slice(0, -2)}…`;
        }
        ctx.fillText(label, 84, cy, maxTextW);
      }

      if (display.footer) {
        ctx.fillStyle = pal.headerText;
        ctx.globalAlpha = 0.78;
        ctx.font = '700 25px "PingFang SC", "Microsoft YaHei UI", system-ui, sans-serif';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(display.footer, w - 38, h - 78, w - 80);
        ctx.globalAlpha = 1;
      }
    }

    // Bottom completion progress bar
    if (state.totalCount > 0) {
      const barX = 34;
      const barY = h - 42;
      const barW = w - 68;
      const barH = 14;
      ctx.fillStyle = pal.progressTrack;
      drawRoundedRectPath(ctx, barX, barY, barW, barH, 7);
      ctx.fill();
      if (display.progressPct > 0) {
        ctx.fillStyle = pal.progressFill;
        drawRoundedRectPath(ctx, barX, barY, Math.max(14, (barW * display.progressPct) / 100), barH, 7);
        ctx.fill();
      }
    }

    this.noteTex.needsUpdate = true;

    const glowStrength =
      this.currentStyle === 'cyber'
        ? hoverFlag
          ? 0.42
          : 0.24
        : hoverFlag
          ? 0.16
          : 0;
    this.boardMat.setEmissive(pal.accentEmissive, glowStrength * 0.55);
    this.cyberTrimMat.setEmissive('#5df2d6', this.currentStyle === 'cyber' ? (hoverFlag ? 0.65 : 0.35) : 0);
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
    const hoverScale = 1 + hoverAmt * 0.075;
    const squashY = Math.max(0.76, Math.min(1.26, 1 + bounceOffset * 0.16));
    const squashXZ = Math.max(0.84, Math.min(1.20, 1 - bounceOffset * 0.10));
    const sy = s * (1 + pop) * hoverScale * squashY;
    const sxz = s * (1 + pop * 0.65) * hoverScale * squashXZ;
    this.group.scale.set(sxz, sy, sxz);
    this.visual.position.y = hoverAmt * 0.024;
    this.visual.rotation.y = -0.26 + hoverAmt * 0.07;
    this.easelGroup.rotation.x = -0.33 + hoverAmt * 0.06;
  }

  public getTopWorld(out: THREE.Vector3): THREE.Vector3 {
    this.group.updateMatrixWorld(true);
    out.copy(this.topLocal);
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
    for (const lx of [-0.21, 0.21]) {
      for (const ly of [0.0, 0.46]) {
        for (const lz of [-0.18, 0.18]) {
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
