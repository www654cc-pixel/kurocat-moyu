import * as THREE from 'three';
import { createStudioToyMaterial, type StudioToyMaterial } from './designerMaterials3d';

export interface CaodiniuRigUpdateArgs {
  visible: boolean;
  /** Hides brow rig cleanly when sleep mask covers upper face. */
  hideBrows?: boolean;
  /** Shifts/tucks horns slightly if crown/hat/headset is active. */
  headsetOn: boolean;
  /** 0..1 dynamic furrow depth (0 = resting serious meme brow, 1 = intense focus/emo/cross). */
  furrowAmt: number;
  /** -1..1 subtle asymmetric skeptical brow raise ("谁在说我坏话 / 你看你又急"). */
  asymBrow: number;
  /** 0..1 gentle softening when happily petted or dozing. */
  softenAmt: number;
  /** Elapsed time for gentle meadow breeze sway. */
  elapsed: number;
  /** 0..1 hide meadow base when scruffed or peeking. */
  hideMeadow: boolean;
  renderStyle: '3d' | '2d';
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function makeHornGradientTexture(): THREE.CanvasTexture {
  const w = 32;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Pale warm ivory-putty baby calf horns matching original 草地牛
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, '#ddd5c7');
    grad.addColorStop(0.32, '#ece5d9');
    grad.addColorStop(0.75, '#f2ece2');
    grad.addColorStop(1.0, '#d6cdc0');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeMeadowPadTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Natural soft warm olive-sage meadow green matching original 草地牛 grass backdrop
    const grad = ctx.createRadialGradient(size * 0.5, size * 0.46, 8, size * 0.5, size * 0.5, size * 0.5);
    grad.addColorStop(0.0, '#6a822d');
    grad.addColorStop(0.50, '#849f3c');
    grad.addColorStop(0.84, '#92ac48');
    grad.addColorStop(1.0, '#6f8930');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Subtle painterly meadow speckles
    let seed = 88421;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0xffffffff;
    };
    for (let i = 0; i < 180; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 1.2 + rand() * 2.8;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(182, 204, 102, 0.22)' : 'rgba(64, 84, 24, 0.18)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds one cute, short, chubby rounded baby-calf nubbin horn (1:1 match to viral 草地牛).
 */
function buildBabyCalfHornGeometry(side: -1 | 1): THREE.LatheGeometry {
  const profilePts: Array<[number, number]> = [
    [0.0, -0.022],
    [0.056, -0.012],
    [0.055, 0.016],
    [0.048, 0.052],
    [0.039, 0.086],
    [0.028, 0.112],
    [0.016, 0.125],
    [0.0, 0.130],
  ];
  const spline = new THREE.SplineCurve(profilePts.map(([r, y]) => new THREE.Vector2(r, y)));
  const geo = new THREE.LatheGeometry(spline.getSpacedPoints(16), 20);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const u = clamp((y + 0.012) / 0.142, 0, 1);
    const bendX = side * (u * 0.028 - u * u * 0.012);
    const bendZ = u * 0.012 - u * u * 0.008;
    pos.setXYZ(i, x + bendX, y, z + bendZ);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds one thick, fuzzy, steeply angled dark-espresso eyebrow bar matching the 1:1 reference image.
 */
function buildSculptedBrowBarGeometry(
  side: -1 | 1,
  surfaceZ: (x: number, y: number) => number,
  eyeY: number,
): THREE.BufferGeometry {
  // 1:1 Original 草地牛 sleek sharp brooding V-brows hugging flush along the upper eye ridge
  // (spaced cleanly from center so inner tips never collide or jab into the forehead!)
  const xInner = side * 0.044;
  const xOuter = side * 0.254;
  const yInner = eyeY + 0.014;
  const yOuter = eyeY + 0.064;

  const segs = 18;
  const radial = 10;
  const verts: number[] = [];
  const indices: number[] = [];

  const getCenter = (t: number): [number, number, number] => {
    const x = xInner + (xOuter - xInner) * t;
    const y = yInner + (yOuter - yInner) * t + Math.sin(t * Math.PI) * 0.004;
    const z = surfaceZ(x, y) + 0.008;
    return [x, y, z];
  };

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const [cx, cy, cz] = getCenter(t);
    const [nx, ny, nz] = getCenter(Math.min(1, t + 0.02));
    const [px, py, pz] = getCenter(Math.max(0, t - 0.02));
    const tang = new THREE.Vector3(nx - px, ny - py, nz - pz).normalize();
    const fwd = new THREE.Vector3(0, 0, 1);
    const up = new THREE.Vector3().crossVectors(fwd, tang).normalize();
    if (up.y < 0) up.negate();
    const out = new THREE.Vector3().crossVectors(tang, up).normalize();
    if (out.z < 0) out.negate();

    // Sleek, flush, expressive brooding V-brow (never a fat protruding plastic bar)
    const endCap = Math.sin(clamp(t, 0, 1) * Math.PI);
    const endRound = Math.pow(Math.max(0.06, endCap), 0.24);
    const innerBulk = 1.0 + 0.12 * Math.exp(-Math.pow((t - 0.25) / 0.24, 2));
    const rUp = (0.033 - 0.010 * t) * innerBulk * endRound;
    const rDepth = (0.008 - 0.002 * t) * endRound;

    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const vx = cx + up.x * (sa * rUp) + out.x * (ca * rDepth);
      const vy = cy + up.y * (sa * rUp) + out.y * (ca * rDepth);
      const vz = cz + up.z * (sa * rUp) + out.z * (ca * rDepth);
      verts.push(vx, vy, vz);
    }
  }

  const stride = radial + 1;
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * stride + j;
      const b = a + stride;
      const c = b + 1;
      const d = a + 1;
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the signature single central vertical dark-charcoal glabella furrow wedge ("眉心竖纹")
 * rising cleanly between the inner tips of the angry V-eyebrows, seated flush into the brow-bone shadow.
 */
function buildCenterFurrowGeometry(
  surfaceZ: (x: number, y: number) => number,
  eyeY: number,
): THREE.BufferGeometry {
  const yBot = eyeY + 0.014;
  const yTop = eyeY + 0.146;

  const segs = 14;
  const radial = 8;
  const verts: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    // Signature vertical knitted-brow furrow wedge between the brows (slightly wider upward, flush against forehead)
    const x = 0;
    const y = yBot + (yTop - yBot) * t;
    const z = surfaceZ(x, y) + 0.0095;
    const bottomCap = Math.pow(clamp(t / 0.18, 0.14, 1), 0.36);
    const topCap = Math.pow(clamp((1 - t) / 0.16, 0.16, 1), 0.34);
    const widthProfile = 0.017 + 0.011 * t;
    const rx = widthProfile * bottomCap * topCap;
    const rz = 0.009 * bottomCap * topCap;

    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      verts.push(x + Math.cos(a) * rx, y, z + Math.sin(a) * rz);
    }
  }

  const stride = radial + 1;
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * stride + j;
      const b = a + stride;
      const c = b + 1;
      const d = a + 1;
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a single gracefully curved tapered meadow grass blade anchored at bottom center (y = 0).
 */
function buildGrassBladeGeometry(height: number, baseHalfW: number, bendZ: number): THREE.BufferGeometry {
  const segs = 7;
  const verts: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const w = baseHalfW * Math.pow(1 - u, 0.78);
    const y = height * u - u * u * height * 0.14;
    const z = u * u * bendZ;
    // Slight V-fold along center spine gives real 3D specular highlight catch on blades
    verts.push(-w, y, z, 0, y, z + w * 0.34, w, y, z);
  }
  for (let i = 0; i < segs; i++) {
    const r0 = i * 3;
    const r1 = r0 + 3;
    indices.push(r0, r0 + 1, r1, r0 + 1, r1 + 1, r1);
    indices.push(r0 + 1, r0 + 2, r1 + 1, r0 + 2, r1 + 2, r1 + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Composite 3D bespoke rig for viral meme character **草地牛 (`caodiniu`)**:
 * 1. `headGroup` (mounted on `headMount`):
 *    - Twin stubby rounded ivory-cream baby-calf horns (`LatheGeometry` + gradient map)
 *    - Sculpted 3D bold slanted serious eyebrows (`\` `/`) with dynamic furrow & asymmetric glare
 *    - Twin crisp vertical glabella frown crease lines (`||`)
 * 2. `meadowGroup` (mounted on `catRoot` at `y = 0`):
 *    - Grounded soft oval meadow-turf cushion + 14 varied sculpted grass blades + tiny white daisy accent
 *      tucked cleanly around/behind the seated cow hips so it never clips keyboard or desk props.
 */
export class CaodiniuRig3D {
  public readonly headGroup = new THREE.Group();
  public readonly meadowGroup = new THREE.Group();

  private readonly hornsGroup = new THREE.Group();
  private readonly browsGroup = new THREE.Group();
  private readonly browLeftPivot = new THREE.Group();
  private readonly browRightPivot = new THREE.Group();
  private readonly frownGroup = new THREE.Group();
  private readonly bladesPivot = new THREE.Group();

  private browLeftMesh: THREE.Mesh | null = null;
  private browRightMesh: THREE.Mesh | null = null;
  private frownLeftMesh: THREE.Mesh | null = null;
  private frownRightMesh: THREE.Mesh | null = null;

  private readonly browMat: StudioToyMaterial;
  private readonly frownMat: StudioToyMaterial;
  private readonly toyMats: StudioToyMaterial[] = [];
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly textures: THREE.Texture[] = [];

  private readonly bladeEntries: Array<{ mesh: THREE.Mesh; baseRotX: number; baseRotZ: number; phase: number }> = [];

  constructor() {
    this.headGroup.name = 'caodiniu-head-rig';
    this.headGroup.visible = false;
    this.meadowGroup.name = 'caodiniu-meadow-base';
    this.meadowGroup.visible = false;

    // 1) Twin stubby rounded ivory baby-calf horns
    const hornTex = makeHornGradientTexture();
    this.textures.push(hornTex);
    const hornMat = createStudioToyMaterial({
      color: '#ffffff',
      map: hornTex,
      roughness: 0.44,
      clearcoat: 0.24,
      sssColor: '#ffe7c2',
      sssStrength: 0.16,
      rimColor: '#fff9eb',
      rimStrength: 0.26,
    });
    const hornSocketMat = createStudioToyMaterial({
      color: '#1b1b20',
      roughness: 0.78,
      clearcoat: 0.06,
      rimStrength: 0.08,
    });
    this.toyMats.push(hornMat, hornSocketMat);

    const socketGeo = new THREE.TorusGeometry(0.056, 0.012, 8, 18);
    socketGeo.rotateX(Math.PI / 2);
    this.geometries.push(socketGeo);

    for (const side of [-1, 1] as const) {
      const hornGeo = buildBabyCalfHornGeometry(side);
      this.geometries.push(hornGeo);

      const hPivot = new THREE.Group();
      // Perched cleanly on upper-left & upper-right black crown, just inside the horizontal cow ears!
      hPivot.position.set(side * 0.222, 0.332, 0.018);
      hPivot.rotation.set(0.06, side * 0.08, -side * 0.40);

      const hornMesh = new THREE.Mesh(hornGeo, hornMat);
      const socketMesh = new THREE.Mesh(socketGeo, hornSocketMat);
      socketMesh.position.y = 0.003;
      hPivot.add(hornMesh, socketMesh);
      this.hornsGroup.add(hPivot);
    }
    // 1:1 reference character has ZERO horns — smooth plush domed crown with crisp white inverted-V forehead blaze!
    this.hornsGroup.visible = false;
    this.headGroup.add(this.hornsGroup);

    // 2) Bold matte charcoal-black angry V-eyebrows + signature crisp vertical frown furrow bar
    this.browMat = createStudioToyMaterial({
      color: '#1e1c1b',
      roughness: 0.88,
      clearcoat: 0.04,
      velvet: 0.20,
      rimColor: '#484340',
      rimStrength: 0.12,
    });
    this.frownMat = createStudioToyMaterial({
      color: '#34302d',
      roughness: 0.90,
      clearcoat: 0.02,
      velvet: 0.18,
      rimColor: '#5c5550',
      rimStrength: 0.10,
    });
    this.toyMats.push(this.browMat, this.frownMat);

    this.browsGroup.add(this.browLeftPivot, this.browRightPivot, this.frownGroup);
    this.headGroup.add(this.browsGroup);

    // 3) Grounded compact natural olive-sage meadow turf cushion (matte, low-profile, tucked cleanly around seated hips!)
    const padTex = makeMeadowPadTexture();
    this.textures.push(padTex);
    const padMat = createStudioToyMaterial({
      color: '#ffffff',
      map: padTex,
      roughness: 0.94,
      clearcoat: 0.0,
      sssColor: '#9eb654',
      sssStrength: 0.08,
      rimColor: '#b8cc78',
      rimStrength: 0.06,
    });
    this.toyMats.push(padMat);

    const padGeo = new THREE.SphereGeometry(0.92, 32, 12, 0, Math.PI * 2, 0, Math.PI * 0.5);
    padGeo.scale(1.04, 0.062, 0.72);
    this.geometries.push(padGeo);
    const padMesh = new THREE.Mesh(padGeo, padMat);
    padMesh.position.set(0, 0.002, -0.09);
    this.meadowGroup.add(padMesh);

    // Shared grass blade materials (natural olive-meadow greens matching original 草地牛 grass!)
    const bladeColors = ['#7a9636', '#8fa844', '#637d29'];
    const bladeMats = bladeColors.map((col) => {
      const m = createStudioToyMaterial({
        color: col,
        roughness: 0.78,
        clearcoat: 0.04,
        sssColor: '#b0c95e',
        sssStrength: 0.14,
        rimColor: '#c9df82',
        rimStrength: 0.10,
        side: THREE.DoubleSide,
      });
      this.toyMats.push(m);
      return m;
    });

    const bladeGeoTall = buildGrassBladeGeometry(0.24, 0.036, 0.075);
    const bladeGeoMid = buildGrassBladeGeometry(0.18, 0.032, 0.058);
    const bladeGeoShort = buildGrassBladeGeometry(0.13, 0.028, 0.044);
    this.geometries.push(bladeGeoTall, bladeGeoMid, bladeGeoShort);
    const bladeGeos = [bladeGeoTall, bladeGeoMid, bladeGeoShort];

    // 14 grass blades fanning around the left, rear, and right perimeter (strictly z <= 0.30 to avoid keyboard!)
    const bladeSpecs: Array<[number, number, number, number, number, number]> = [
      // [x, z, rotY, rotX, scale, matIdx]
      [-0.86, 0.14, -1.35, 0.26, 1.08, 0],
      [-0.92, 0.02, -1.62, 0.34, 0.96, 1],
      [-0.82, 0.24, -1.08, 0.24, 0.86, 2],
      [-0.78, -0.18, -2.05, 0.22, 1.12, 0],
      [-0.64, -0.44, -2.45, 0.20, 1.04, 1],
      [-0.36, -0.58, -2.85, 0.18, 0.95, 2],
      [0.02, -0.62, Math.PI, 0.16, 1.02, 0],
      [0.38, -0.57, 2.82, 0.18, 0.94, 1],
      [0.66, -0.42, 2.42, 0.22, 1.08, 2],
      [0.80, -0.16, 2.02, 0.24, 1.10, 0],
      [0.91, 0.04, 1.58, 0.32, 0.98, 1],
      [0.85, 0.18, 1.24, 0.26, 0.88, 2],
      [-0.70, 0.26, -0.88, 0.28, 0.74, 1],
      [0.72, 0.25, 0.92, 0.28, 0.72, 0],
    ];

    for (let i = 0; i < bladeSpecs.length; i++) {
      const [bx, bz, rotY, rotX, sc, mIdx] = bladeSpecs[i];
      const geo = bladeGeos[i % bladeGeos.length];
      const mesh = new THREE.Mesh(geo, bladeMats[mIdx]);
      mesh.position.set(bx, 0.022, bz);
      mesh.rotation.set(rotX, rotY, 0);
      mesh.scale.setScalar(sc);
      this.bladesPivot.add(mesh);
      this.bladeEntries.push({ mesh, baseRotX: rotX, baseRotZ: 0, phase: i * 0.73 });
    }

    // Tiny white meadow daisy floret tucked neatly on the outer-left turf edge!
    const petalMat = createStudioToyMaterial({
      color: '#fffef8',
      roughness: 0.42,
      clearcoat: 0.18,
      rimStrength: 0.18,
    });
    const centerMat = createStudioToyMaterial({
      color: '#f7c93b',
      roughness: 0.38,
      clearcoat: 0.24,
      rimStrength: 0.20,
    });
    this.toyMats.push(petalMat, centerMat);
    const daisyGroup = new THREE.Group();
    daisyGroup.position.set(-0.77, 0.056, 0.20);
    daisyGroup.rotation.set(0.32, 0.42, 0.18);
    const petalGeo = new THREE.SphereGeometry(0.022, 8, 6);
    petalGeo.scale(1.35, 0.38, 0.72);
    const centerGeo = new THREE.SphereGeometry(0.021, 10, 8);
    centerGeo.scale(1, 0.55, 1);
    this.geometries.push(petalGeo, centerGeo);
    const centerMesh = new THREE.Mesh(centerGeo, centerMat);
    daisyGroup.add(centerMesh);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const pMesh = new THREE.Mesh(petalGeo, petalMat);
      pMesh.position.set(Math.cos(a) * 0.030, -0.002, Math.sin(a) * 0.030);
      pMesh.rotation.y = -a;
      daisyGroup.add(pMesh);
    }
    this.bladesPivot.add(daisyGroup);

    this.meadowGroup.add(this.bladesPivot);
  }

  /**
   * Re-conforms the 3D sculpted angry eyebrows & twin glabella frown creases cleanly onto
   * the current sculpted cow face contour.
   */
  public syncFaceContour(surfaceZ: (x: number, y: number) => number, eyeY: number): void {
    const disposeMesh = (mesh: THREE.Mesh | null) => {
      if (!mesh) return;
      mesh.removeFromParent();
      mesh.geometry.dispose();
    };
    disposeMesh(this.browLeftMesh);
    disposeMesh(this.browRightMesh);
    disposeMesh(this.frownLeftMesh);
    disposeMesh(this.frownRightMesh);

    const gL = buildSculptedBrowBarGeometry(-1, surfaceZ, eyeY);
    const gR = buildSculptedBrowBarGeometry(1, surfaceZ, eyeY);
    const fCenter = buildCenterFurrowGeometry(surfaceZ, eyeY);

    this.browLeftMesh = new THREE.Mesh(gL, this.browMat);
    this.browRightMesh = new THREE.Mesh(gR, this.browMat);
    this.browLeftMesh.renderOrder = 15;
    this.browRightMesh.renderOrder = 15;

    this.frownLeftMesh = new THREE.Mesh(fCenter, this.frownMat);
    this.frownRightMesh = null;
    this.frownLeftMesh.renderOrder = 14;
    // Glabella frown crease is painted flush in the face fur shader so no 3D black stick protrudes off the forehead!
    this.frownGroup.visible = false;

    this.browLeftPivot.add(this.browLeftMesh);
    this.browRightPivot.add(this.browRightMesh);
    this.frownGroup.add(this.frownLeftMesh);
  }

  public update(args: CaodiniuRigUpdateArgs): void {
    this.headGroup.visible = args.visible;
    // Keep 草地牛 seated cleanly on the desk without an artificial saucer plate glued underneath
    this.meadowGroup.visible = false;
    // Reference 草地牛 has smooth plush crown with zero horns
    this.hornsGroup.visible = false;
    if (!args.visible) return;

    const is3d = args.renderStyle === '3d';
    for (const m of this.toyMats) {
      m.setIs3D(is3d);
    }

    // Dynamic furrowed brows + central vertical furrow tuft
    const showBrows = !args.hideBrows;
    this.browsGroup.visible = showBrows;
    if (showBrows) {
      const f = clamp(args.furrowAmt, 0, 1);
      const soft = clamp(args.softenAmt, 0, 1);
      const asym = clamp(args.asymBrow, -1, 1);

      // Resting pose ALREADY carries the unmistakable 草地牛 furrowed glare; extra furrow presses slightly lower & steeper
      const dropY = -0.016 * f + 0.014 * soft;
      const tiltExtra = 0.095 * f - 0.065 * soft;

      this.browLeftPivot.position.set(0, dropY + Math.max(0, -asym) * 0.014, 0);
      this.browLeftPivot.rotation.z = -tiltExtra + Math.max(0, -asym) * 0.08;

      this.browRightPivot.position.set(0, dropY + Math.max(0, asym) * 0.014, 0);
      this.browRightPivot.rotation.z = tiltExtra - Math.max(0, asym) * 0.08;

      const frownScale = 1 + 0.16 * f - 0.18 * soft;
      this.frownGroup.scale.set(1, frownScale, 1);
      this.frownGroup.position.y = dropY * 0.65;
    }

    // Gentle living breeze sway on the meadow grass blades
    if (this.meadowGroup.visible) {
      const t = args.elapsed;
      for (const b of this.bladeEntries) {
        const sway = Math.sin(t * 1.9 + b.phase) * 0.055 + Math.cos(t * 1.15 - b.phase * 0.6) * 0.025;
        b.mesh.rotation.x = b.baseRotX + sway;
      }
    }
  }

  public dispose(): void {
    this.headGroup.removeFromParent();
    this.meadowGroup.removeFromParent();
    if (this.browLeftMesh) this.browLeftMesh.geometry.dispose();
    if (this.browRightMesh) this.browRightMesh.geometry.dispose();
    if (this.frownLeftMesh) this.frownLeftMesh.geometry.dispose();
    if (this.frownRightMesh) this.frownRightMesh.geometry.dispose();
    for (const g of this.geometries) g.dispose();
    for (const m of this.toyMats) m.dispose();
    for (const tex of this.textures) tex.dispose();
  }
}
