import * as THREE from 'three';
import {
  createInitialTangerinePhysics,
  stepTangerinePhysics,
  type TangerinePhysicsInput,
  type TangerinePhysicsState,
} from './capybaraMotion';
import { createStudioToyMaterial, type StudioToyMaterial } from './designerMaterials3d';

export interface CapybaraTangerineUpdateArgs extends TangerinePhysicsInput {
  visible: boolean;
  /** Y coordinate of the top crown surface in headMount local space. */
  crownY: number;
  /** Z coordinate bias on the flat capybara crown shelf. */
  crownZ?: number;
  /** Shifts slightly forward/smaller when gaming headset arch is active. */
  headsetOn: boolean;
  renderStyle: '3d' | '2d';
}

function makeCitrusPeelTexture(): THREE.CanvasTexture {
  const size = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d');

  if (cCtx) {
    const grad = cCtx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0.0, '#ffba49');
    grad.addColorStop(0.28, '#fa9420');
    grad.addColorStop(0.74, '#ea7314');
    grad.addColorStop(1.0, '#cc550d');
    cCtx.fillStyle = grad;
    cCtx.fillRect(0, 0, size, size);
  }

  // Deterministic pseudo-random citrus peel oil-gland dimples with warm highlight/shadow micro-pairs
  let seed = 133742;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };
  if (cCtx) {
    for (let i = 0; i < 660; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 1.0 + rand() * 1.8;
      // Subtle dimple shadow
      cCtx.fillStyle = 'rgba(168, 62, 6, 0.17)';
      cCtx.beginPath();
      cCtx.arc(x, y, r, 0, Math.PI * 2);
      cCtx.fill();
      // Tiny rim micro-highlight on upper-left edge of dimple
      cCtx.fillStyle = 'rgba(255, 220, 128, 0.24)';
      cCtx.beginPath();
      cCtx.arc(x - r * 0.42, y - r * 0.42, r * 0.52, 0, Math.PI * 2);
      cCtx.fill();
    }
  }

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = THREE.RepeatWrapping;
  colorMap.wrapT = THREE.ClampToEdgeWrapping;
  colorMap.needsUpdate = true;

  return colorMap;
}

function makeContactShadowTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
    grad.addColorStop(0.0, 'rgba(38, 22, 12, 0.55)');
    grad.addColorStop(0.55, 'rgba(38, 22, 12, 0.26)');
    grad.addColorStop(1.0, 'rgba(38, 22, 12, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildSculptedTangerineGeometry(): THREE.SphereGeometry {
  const geo = new THREE.SphereGeometry(0.142, 32, 24);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const ang = Math.atan2(z, x);
    const rHoriz = Math.hypot(x, z);
    // Subtle 10-segment citrus lobe undulation
    const lobe = 1 + 0.022 * Math.cos(ang * 10) * Math.min(1, rHoriz / 0.10);
    x *= lobe * 1.07;
    z *= lobe * 1.07;
    // Classic oblate mandarin tangerine proportion with soft top dimple & slightly flattened resting bottom
    y *= 0.80;
    const poleDist = rHoriz / 0.142;
    if (y > 0.04) {
      const topIndent = Math.exp(-((poleDist / 0.38) ** 2)) * 0.018;
      y -= topIndent;
    } else if (y < -0.05) {
      // Slightly cushioned resting contact base
      y = -0.05 + (y + 0.05) * 0.84;
    }
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildCalyxGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const petals = 5;
  for (let i = 0; i < petals * 2; i++) {
    const a = (i / (petals * 2)) * Math.PI * 2;
    const r = i % 2 === 0 ? 0.036 : 0.015;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.008,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.003,
    bevelSegments: 2,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function buildCitrusLeafGeometry(len: number, width: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(width, len * 0.36, 0, len);
  shape.quadraticCurveTo(-width, len * 0.36, 0, 0);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.005,
    bevelEnabled: true,
    bevelThickness: 0.0022,
    bevelSize: 0.002,
    bevelSegments: 2,
    curveSegments: 10,
  });
  // Curve the leaf organically outward with a gentle cup arch
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const u = Math.max(0, Math.min(1, y / len));
    const archZ = Math.sin(u * Math.PI) * 0.024 - u * u * 0.014;
    const cupZ = Math.abs(x) * 0.16;
    pos.setXYZ(i, x, y, z + archZ + cupZ);
  }
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Signature 6-part sculpted 3D Tangerine / Yuzu perched on the Capybara's crown:
 * 1. Dimpled oblate mandarin fruit (procedural citrus peel texture + studio waxy gloss & SSS)
 * 2. 5-lobed star green calyx
 * 3. Curved woody twig stem
 * 4. Primary glossy citrus leaf (animated gentle flutter)
 * 5. Secondary smaller sprout leaf
 * 6. Soft grounded contact-shadow disc on the forehead crown
 */
export class CapybaraTangerine3D {
  public readonly root = new THREE.Group();
  private readonly fruitPivot = new THREE.Group();
  private readonly leafMainPivot = new THREE.Group();
  private readonly leafSubPivot = new THREE.Group();
  private readonly shadowMesh: THREE.Mesh;

  private readonly peelMat: StudioToyMaterial;
  private readonly toyMats: StudioToyMaterial[] = [];
  private readonly shadowMat: THREE.MeshBasicMaterial;
  private readonly textures: THREE.Texture[] = [];
  private readonly geometries: THREE.BufferGeometry[] = [];

  private physics: TangerinePhysicsState = createInitialTangerinePhysics();
  private pendingBounce = 0;

  constructor() {
    this.root.name = 'capybara-tangerine-root';
    this.root.visible = false;

    // 1) Contact shadow disc right at y = 0 (crown surface)
    const shadowTex = makeContactShadowTexture();
    this.textures.push(shadowTex);
    const shadowGeo = new THREE.PlaneGeometry(0.32, 0.30);
    shadowGeo.rotateX(-Math.PI / 2);
    this.geometries.push(shadowGeo);
    this.shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.shadowMesh = new THREE.Mesh(shadowGeo, this.shadowMat);
    this.shadowMesh.position.set(0, 0.004, 0);
    this.root.add(this.shadowMesh);

    // Pivot sits at bottom-center of tangerine so tilt & hop feel grounded
    this.root.add(this.fruitPivot);

    // 2) Sculpted dimpled tangerine fruit shaded with MoyuBox's 3-point studio toy shader
    const colorMap = makeCitrusPeelTexture();
    this.textures.push(colorMap);
    const fruitGeo = buildSculptedTangerineGeometry();
    this.geometries.push(fruitGeo);
    this.peelMat = createStudioToyMaterial({
      color: '#ffffff',
      map: colorMap,
      roughness: 0.34,
      clearcoat: 0.42,
      sssColor: '#ff7018',
      sssStrength: 0.36,
      rimColor: '#fff2cc',
      rimStrength: 0.28,
    });
    this.toyMats.push(this.peelMat);
    const fruitMesh = new THREE.Mesh(fruitGeo, this.peelMat);
    fruitMesh.position.set(0, 0.106, 0);
    this.fruitPivot.add(fruitMesh);

    // 3) Green star calyx
    const calyxGeo = buildCalyxGeometry();
    this.geometries.push(calyxGeo);
    const calyxMat = createStudioToyMaterial({
      color: '#3f7c2b',
      roughness: 0.68,
      clearcoat: 0.14,
      rimStrength: 0.22,
    });
    this.toyMats.push(calyxMat);
    const calyxMesh = new THREE.Mesh(calyxGeo, calyxMat);
    calyxMesh.position.set(0, 0.202, 0);
    this.fruitPivot.add(calyxMesh);

    // 4) Curved woody twig stem
    const stemCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.204, 0),
      new THREE.Vector3(0.006, 0.236, -0.004),
      new THREE.Vector3(0.018, 0.264, -0.008),
    ]);
    const stemGeo = new THREE.TubeGeometry(stemCurve, 10, 0.0085, 7, false);
    this.geometries.push(stemGeo);
    const stemMat = createStudioToyMaterial({
      color: '#5a3f24',
      roughness: 0.88,
      clearcoat: 0.04,
      rimStrength: 0.12,
    });
    this.toyMats.push(stemMat);
    const stemMesh = new THREE.Mesh(stemGeo, stemMat);
    this.fruitPivot.add(stemMesh);

    // 5) Twin glossy citrus leaves (varied roughness vs woody stem)
    const leafMainGeo = buildCitrusLeafGeometry(0.118, 0.042);
    const leafSubGeo = buildCitrusLeafGeometry(0.076, 0.029);
    this.geometries.push(leafMainGeo, leafSubGeo);
    const leafMat = createStudioToyMaterial({
      color: '#4ea034',
      roughness: 0.42,
      clearcoat: 0.44,
      sssColor: '#8ae05a',
      sssStrength: 0.28,
      rimStrength: 0.28,
    });
    const leafSubMat = createStudioToyMaterial({
      color: '#63b444',
      roughness: 0.44,
      clearcoat: 0.40,
      sssColor: '#98e868',
      sssStrength: 0.26,
      rimStrength: 0.26,
    });
    this.toyMats.push(leafMat, leafSubMat);

    this.leafMainPivot.position.set(0.012, 0.242, -0.004);
    const leafMainMesh = new THREE.Mesh(leafMainGeo, leafMat);
    leafMainMesh.rotation.set(0.30, 0.65, -0.22);
    this.leafMainPivot.add(leafMainMesh);
    this.fruitPivot.add(this.leafMainPivot);

    this.leafSubPivot.position.set(0.008, 0.236, -0.002);
    const leafSubMesh = new THREE.Mesh(leafSubGeo, leafSubMat);
    leafSubMesh.rotation.set(0.42, -2.15, 0.18);
    this.leafSubPivot.add(leafSubMesh);
    this.fruitPivot.add(this.leafSubPivot);
  }

  public kickBounce(impulse: number): void {
    this.pendingBounce = Math.min(2.2, this.pendingBounce + Math.max(0, impulse));
  }

  public reset(): void {
    this.physics = createInitialTangerinePhysics();
    this.pendingBounce = 0;
  }

  public update(args: CapybaraTangerineUpdateArgs): void {
    this.root.visible = args.visible;
    if (!args.visible) {
      this.pendingBounce = 0;
      return;
    }

    const is3d = args.renderStyle === '3d';
    for (const m of this.toyMats) {
      m.setIs3D(is3d);
    }

    const impulse = this.pendingBounce + args.bounceImpulse;
    this.pendingBounce = 0;

    this.physics = stepTangerinePhysics(this.physics, {
      ...args,
      bounceImpulse: impulse,
    });

    const baseZ = (args.crownZ ?? 0.045) + (args.headsetOn ? 0.115 : 0);
    const scale = args.headsetOn ? 0.96 : 1.24;

    this.root.position.set(0, args.crownY, baseZ);
    this.root.scale.setScalar(scale);

    // Slight parabolic dip as the orange slides off crown center so it hugs the curved cranium
    const curveDrop = (this.physics.offsetX * this.physics.offsetX + this.physics.offsetZ * this.physics.offsetZ) * 0.55;
    this.fruitPivot.position.set(
      this.physics.offsetX,
      Math.max(0, this.physics.hopY) - curveDrop,
      this.physics.offsetZ,
    );
    this.fruitPivot.rotation.set(this.physics.tiltX, 0.16, this.physics.tiltZ);

    // Grounded contact shadow tracks X/Z and softens when orange hops upward
    const hopNorm = Math.min(1, this.physics.hopY / 0.12);
    this.shadowMesh.position.set(this.physics.offsetX, 0.004 - curveDrop * 0.5, this.physics.offsetZ);
    this.shadowMesh.scale.setScalar(1 + hopNorm * 0.18);
    this.shadowMat.opacity = 0.72 * (1 - hopNorm * 0.65);

    // Subtle organic leaf flutter
    const leafWave = Math.sin(this.physics.leafPhase) * 0.085;
    this.leafMainPivot.rotation.z = leafWave;
    this.leafMainPivot.rotation.x = Math.cos(this.physics.leafPhase * 0.7) * 0.045;
    this.leafSubPivot.rotation.z = -leafWave * 0.85;
  }

  public dispose(): void {
    this.root.removeFromParent();
    for (const g of this.geometries) g.dispose();
    this.shadowMat.dispose();
    for (const m of this.toyMats) m.dispose();
    for (const tex of this.textures) tex.dispose();
  }
}
