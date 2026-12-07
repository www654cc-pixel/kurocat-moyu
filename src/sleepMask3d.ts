import * as THREE from 'three';
import { TaperTube3D, mix } from './keyboard3d';
import type { StudioToyMaterial, StudioToyMaterialOptions } from './designerMaterials3d';
import type { MoyuSleepMaskStyle } from './moyuVisualTypes';

/**
 * 3D sleep mask styles. All five style groups are prebuilt once and share a single
 * face-hugging body geometry; switching styles only toggles group visibility, and
 * contour switches update geometry in-place with zero extra material allocations.
 */

export interface SleepMask3DHost {
  surfaceZ: (x: number, y: number) => number;
  registerToyMat: (opts: StudioToyMaterialOptions) => StudioToyMaterial;
  /** Head cross-section radius at a mask-local height (for wrapping straps). */
  headRadiusAt: (y: number) => number;
  /** Head cross-section depth ratio (z = radius * zScale * cosθ). */
  zScale: number;
  /** Optional eye vertical offset (-0.5..0.5) so the mask centers on tall/low-eyed cat breeds. */
  eyeOffsetY?: number;
  /** Optional eye horizontal spacing multiplier (default 1.0). */
  eyeSpacing?: number;
}

export interface SleepMaskStyleRig {
  group: THREE.Group;
  updateContour: (bodyGeo: THREE.BufferGeometry, host: SleepMask3DHost) => void;
}

type ContourUpdater = (host: SleepMask3DHost) => void;

const getMaskOffsets = (host?: Pick<SleepMask3DHost, 'eyeOffsetY' | 'eyeSpacing'>) => {
  const yShift = -(host?.eyeOffsetY ?? 0) * 0.085;
  const xScale = 0.85 + 0.15 * (host?.eyeSpacing ?? 1);
  return { yShift, xScale };
};

const maskYCenter = (u: number, yShift = 0): number =>
  0.114 + yShift + 0.01 * Math.cos(u * Math.PI * 0.5);

const maskHalfH = (u: number): number => {
  const pinch = 0.102 - 0.030 * Math.exp(-u * u * 18.0);
  return pinch * Math.pow(Math.max(0.0001, 1 - u * u), 0.36);
};

/** Quilted pillow body hugging the sculpted face, shared by every style. */
export function buildSleepMaskBodyGeometry(
  surfaceZ: (x: number, y: number) => number,
  eyeOffsetY = 0,
  eyeSpacing = 1,
): THREE.BufferGeometry {
  const cols = 32;
  const rows = 12;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const { yShift, xScale } = getMaskOffsets({ eyeOffsetY, eyeSpacing });

  for (let r = 0; r <= rows; r++) {
    const v = (r / rows) * 2 - 1;
    for (let c = 0; c <= cols; c++) {
      const u = (c / cols) * 2 - 1;
      const x = u * 0.425 * xScale;
      const y = maskYCenter(u, yShift) + v * maskHalfH(u);
      const pillow = 0.013 * (1 - u * u * 0.45) * (1 - v * v);
      const quilt = 0.003 * Math.cos(u * Math.PI * 3.0) * (1 - v * v);
      // Clear +0.060 above sculpted face surface so convex glass eye cabochons & closed arcs never poke through
      const z = surfaceZ(x, y) + 0.060 + pillow + quilt;
      positions.push(x, y, z);
      uvs.push(c / cols, r / rows);
    }
  }
  const stride = cols + 1;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i0 = r * stride + c;
      const i1 = i0 + 1;
      const i2 = i0 + stride;
      const i3 = i2 + 1;
      indices.push(i0, i1, i2, i1, i3, i2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function addBody(
  group: THREE.Group,
  geo: THREE.BufferGeometry,
  mat: StudioToyMaterial,
): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 22;
  group.add(mesh);
  return mesh;
}

/** Top & bottom contour piping tubes. */
function addPiping(
  group: THREE.Group,
  host: SleepMask3DHost,
  mat: StudioToyMaterial,
  updaters: ContourUpdater[],
): void {
  for (const vSign of [-1, 1] as const) {
    const rim = new TaperTube3D(30, 6, mat, 23);
    const sync = (h: SleepMask3DHost) => {
      const { yShift, xScale } = getMaskOffsets(h);
      rim.update(
        (t, out) => {
          const u = t * 2 - 1;
          const x = u * 0.425 * xScale;
          const y = maskYCenter(u, yShift) + vSign * maskHalfH(u);
          out.set(x, y, h.surfaceZ(x, y) + 0.061);
        },
        (t) => 0.0085 + 0.002 * Math.sin(t * Math.PI),
      );
    };
    sync(host);
    updaters.push(sync);
    group.add(rim.mesh);
  }
}

/** Embroidered closed happy eyelashes (∪ ∪) on the mask front. */
function addClosedEyes(
  group: THREE.Group,
  host: SleepMask3DHost,
  mat: StudioToyMaterial,
  updaters: ContourUpdater[],
): void {
  for (const side of [-1, 1] as const) {
    const lash = new TaperTube3D(14, 6, mat, 24);
    const sync = (h: SleepMask3DHost) => {
      const { yShift, xScale } = getMaskOffsets(h);
      lash.update(
        (t, out) => {
          const x = side * 0.215 * xScale + mix(-0.088, 0.088, t);
          const y = 0.11 + yShift - 0.026 * Math.sin(t * Math.PI);
          out.set(x, y, h.surfaceZ(x, y) + 0.075);
        },
        (t) => 0.0065 + 0.0025 * Math.sin(t * Math.PI),
      );
    };
    sync(host);
    updaters.push(sync);
    group.add(lash.mesh);
  }
}

/** Elastic band hugging the head's horizontal cross-section, wrapping cleanly from the mask edge past the ears. */
function addStraps(
  group: THREE.Group,
  host: SleepMask3DHost,
  mat: StudioToyMaterial,
  updaters: ContourUpdater[],
  stitchMat?: StudioToyMaterial,
): void {
  for (const side of [-1, 1] as const) {
    const band = new TaperTube3D(30, 6, mat, 21);
    const seam = stitchMat ? new TaperTube3D(30, 5, stitchMat, 22) : null;

    const sync = (h: SleepMask3DHost) => {
      const { yShift, xScale } = getMaskOffsets(h);
      const edgeX = 0.410 * xScale;
      const y0 = 0.112 + yShift;
      const rHead = Math.max(0.45, h.headRadiusAt(y0));
      const theta0 = Math.asin(Math.min(0.94, edgeX / rHead));
      const anchorZ = h.surfaceZ(side * edgeX, y0) + 0.056;

      band.update(
        (t, out) => {
          const th = mix(theta0, 2.35, t);
          const y = y0 - 0.03 * t;
          const rr = h.headRadiusAt(y) + 0.016;
          const xCurve = side * rr * Math.sin(th);
          const zCurve = rr * h.zScale * Math.cos(th);
          // Blend Z smoothly at t=0..0.28 so the band anchors flush into the piping seam without gaps or pokes
          const blendStart = Math.max(0, 1 - t / 0.28);
          const z = zCurve * (1 - blendStart) + anchorZ * blendStart;
          out.set(t < 0.05 ? mix(side * edgeX, xCurve, t / 0.05) : xCurve, y, z);
        },
        () => 0.021,
      );

      if (seam) {
        seam.update(
          (t, out) => {
            const th = mix(theta0, 2.35, t);
            const y = y0 - 0.03 * t + 0.015;
            const rr = h.headRadiusAt(y) + 0.018;
            const xCurve = side * rr * Math.sin(th);
            const zCurve = rr * h.zScale * Math.cos(th);
            const blendStart = Math.max(0, 1 - t / 0.28);
            const z = zCurve * (1 - blendStart) + (anchorZ + 0.002) * blendStart;
            out.set(t < 0.05 ? mix(side * edgeX, xCurve, t / 0.05) : xCurve, y, z);
          },
          () => 0.0042,
        );
      }
    };

    sync(host);
    updaters.push(sync);
    group.add(band.mesh);
    if (seam) group.add(seam.mesh);
  }
}

/** Small raised emblem (moon / heart / cloud / bolt) centered on the nose bridge. */
function addEmblem(
  group: THREE.Group,
  host: SleepMask3DHost,
  shape: THREE.Shape,
  mat: StudioToyMaterial,
  updaters: ContourUpdater[],
  scale = 1,
): void {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.005,
    bevelEnabled: true,
    bevelThickness: 0.002,
    bevelSize: 0.002,
    bevelSegments: 2,
    curveSegments: 10,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.scale.setScalar(scale);
  mesh.renderOrder = 25;
  const sync = (h: SleepMask3DHost) => {
    const { yShift } = getMaskOffsets(h);
    const ey = 0.126 + yShift;
    mesh.position.set(0, ey, h.surfaceZ(0, ey) + 0.072);
  };
  sync(host);
  updaters.push(sync);
  group.add(mesh);
}

function crescentShape(): THREE.Shape {
  const s = new THREE.Shape();
  s.absarc(0, 0, 0.022, Math.PI * 0.28, Math.PI * 1.72, false);
  s.absarc(0.011, 0.002, 0.018, Math.PI * 1.65, Math.PI * 0.35, true);
  s.closePath();
  return s;
}

function heartShape(): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(0, -0.03);
  s.bezierCurveTo(-0.0625, 0.015, -0.03, 0.06, 0, 0.0275);
  s.bezierCurveTo(0.03, 0.06, 0.0625, 0.015, 0, -0.03);
  s.closePath();
  return s;
}

function cloudShape(): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(-0.0495, -0.022);
  s.lineTo(0.0495, -0.022);
  s.bezierCurveTo(0.077, -0.022, 0.077, 0.0088, 0.0528, 0.011);
  s.bezierCurveTo(0.055, 0.0396, 0.0176, 0.0484, 0.0044, 0.0286);
  s.bezierCurveTo(-0.0088, 0.0506, -0.0506, 0.044, -0.0484, 0.0154);
  s.bezierCurveTo(-0.0792, 0.0132, -0.077, -0.022, -0.0495, -0.022);
  s.closePath();
  return s;
}

function boltShape(): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(0.0187, 0.0506);
  s.lineTo(-0.0264, -0.0055);
  s.lineTo(0.0011, -0.0055);
  s.lineTo(-0.0165, -0.0484);
  s.lineTo(0.0319, 0.0099);
  s.lineTo(0.0055, 0.0099);
  s.closePath();
  return s;
}

export function buildSleepMaskStyleRig(
  style: MoyuSleepMaskStyle,
  bodyGeo: THREE.BufferGeometry,
  host: SleepMask3DHost,
): SleepMaskStyleRig {
  const group = new THREE.Group();
  const updaters: ContourUpdater[] = [];
  const mat = (opts: StudioToyMaterialOptions) => host.registerToyMat(opts);
  let bodyMesh: THREE.Mesh;

  if (style === 'sakura') {
    bodyMesh = addBody(group, bodyGeo, mat({ color: '#eba7bd', roughness: 0.78, velvet: 0.6, rimColor: '#ffd9e4', rimStrength: 0.3 }));
    const trim = mat({ color: '#c9718f', roughness: 0.5, clearcoat: 0.3, rimColor: '#ffd9e4', rimStrength: 0.25 });
    addPiping(group, host, trim, updaters);
    addStraps(group, host, mat({ color: '#7c4a58', roughness: 0.86, velvet: 0.28, rimColor: '#c98a9c', rimStrength: 0.14 }), updaters, mat({ color: '#ffd9e4', roughness: 0.5, selfLit: 0.35 }));
    addClosedEyes(group, host, mat({ color: '#a24e68', roughness: 0.55, rimColor: '#e8a9bf', rimStrength: 0.2 }), updaters);
    addEmblem(group, host, heartShape(), mat({ color: '#c9567b', roughness: 0.4, clearcoat: 0.5, rimColor: '#ffd9e4', rimStrength: 0.3 }), updaters);

    // Two little triangular cat ears peeking above the mask's top edge
    const earMat = mat({ color: '#eba7bd', roughness: 0.78, velvet: 0.55, rimColor: '#ffd9e4', rimStrength: 0.3 });
    const innerMat = mat({ color: '#f9dce6', roughness: 0.7, velvet: 0.4 });
    for (const side of [-1, 1] as const) {
      const earShape = new THREE.Shape();
      earShape.moveTo(-0.052, 0);
      earShape.quadraticCurveTo(-0.02, 0.045, 0, 0.088);
      earShape.quadraticCurveTo(0.02, 0.045, 0.052, 0);
      earShape.quadraticCurveTo(0, -0.018, -0.052, 0);
      earShape.closePath();
      const earGeo = new THREE.ExtrudeGeometry(earShape, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2, curveSegments: 8 });
      const ear = new THREE.Mesh(earGeo, earMat);
      ear.rotation.z = side * -0.16;
      ear.renderOrder = 23;
      group.add(ear);

      const innerShape = new THREE.Shape();
      innerShape.moveTo(-0.026, 0.006);
      innerShape.quadraticCurveTo(-0.01, 0.032, 0, 0.058);
      innerShape.quadraticCurveTo(0.01, 0.032, 0.026, 0.006);
      innerShape.closePath();
      const inner = new THREE.Mesh(new THREE.ShapeGeometry(innerShape, 8), innerMat);
      inner.rotation.z = side * -0.16;
      inner.renderOrder = 24;
      group.add(inner);

      const syncEar = (h: SleepMask3DHost) => {
        const { yShift, xScale } = getMaskOffsets(h);
        const x = side * 0.26 * xScale;
        const y = 0.208 + yShift;
        const z = h.surfaceZ(x, y) + 0.042;
        ear.position.set(x, y, z);
        inner.position.set(x, y + 0.004, z + 0.017);
      };
      syncEar(host);
      updaters.push(syncEar);
    }
  } else if (style === 'cloud') {
    bodyMesh = addBody(group, bodyGeo, mat({ color: '#f3e6cd', roughness: 0.82, velvet: 0.55, rimColor: '#fff4dc', rimStrength: 0.3 }));
    addPiping(group, host, mat({ color: '#c9a06b', metalness: 0.35, roughness: 0.4, clearcoat: 0.4, rimColor: '#ffe9bd', rimStrength: 0.3 }), updaters);
    addStraps(group, host, mat({ color: '#8a7a5e', roughness: 0.86, velvet: 0.28, rimColor: '#c9b48c', rimStrength: 0.14 }), updaters, mat({ color: '#fff4dc', roughness: 0.5, selfLit: 0.35 }));
    addClosedEyes(group, host, mat({ color: '#a0875c', roughness: 0.55, rimColor: '#e0cda6', rimStrength: 0.2 }), updaters);
    addEmblem(group, host, cloudShape(), mat({ color: '#ffffff', roughness: 0.6, clearcoat: 0.25, rimColor: '#fff4dc', rimStrength: 0.25 }), updaters, 0.78);
  } else if (style === 'frog') {
    bodyMesh = addBody(group, bodyGeo, mat({ color: '#5da24a', roughness: 0.72, velvet: 0.5, rimColor: '#b9e79b', rimStrength: 0.3 }));
    addPiping(group, host, mat({ color: '#2f6b2a', roughness: 0.5, clearcoat: 0.35, rimColor: '#9bd47e', rimStrength: 0.25 }), updaters);
    addStraps(group, host, mat({ color: '#2f5c26', roughness: 0.86, velvet: 0.28, rimColor: '#6b9c56', rimStrength: 0.14 }), updaters, mat({ color: '#b9e79b', roughness: 0.5, selfLit: 0.3 }));

    const stalkMat = mat({ color: '#5da24a', roughness: 0.6, clearcoat: 0.4, rimColor: '#b9e79b', rimStrength: 0.3 });
    const whiteMat = mat({ color: '#f6fbf2', roughness: 0.3, clearcoat: 0.6 });
    const pupilMat = mat({ color: '#20261e', roughness: 0.22, clearcoat: 0.8 });
    const glintMat = mat({ color: '#ffffff', selfLit: 1 });
    for (const side of [-1, 1] as const) {
      const stalk = new THREE.Mesh(new THREE.SphereGeometry(0.05, 20, 14), stalkMat);
      stalk.renderOrder = 23;
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.037, 20, 14), whiteMat);
      eye.renderOrder = 24;
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.0165, 14, 10), pupilMat);
      pupil.renderOrder = 25;
      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.006, 8, 6), glintMat);
      glint.renderOrder = 26;
      group.add(stalk, eye, pupil, glint);

      const syncFrogEye = (h: SleepMask3DHost) => {
        const { yShift, xScale } = getMaskOffsets(h);
        const x = side * 0.21 * xScale;
        const y = 0.228 + yShift;
        const z = h.surfaceZ(x, 0.2 + yShift) + 0.034;
        stalk.position.set(x, y, z);
        eye.position.set(x, y + 0.004, z + 0.03);
        pupil.position.set(x, y + 0.002, z + 0.06);
        glint.position.set(x - 0.007, y + 0.01, z + 0.07);
      };
      syncFrogEye(host);
      updaters.push(syncFrogEye);
    }

    const smileMat = mat({ color: '#2f6b2a', roughness: 0.5, rimColor: '#9bd47e', rimStrength: 0.2 });
    const smile = new TaperTube3D(14, 6, smileMat, 24);
    const syncSmile = (h: SleepMask3DHost) => {
      const { yShift } = getMaskOffsets(h);
      smile.update(
        (t, out) => {
          const x = mix(-0.075, 0.075, t);
          const y = 0.062 + yShift - 0.024 * Math.sin(t * Math.PI);
          out.set(x, y, h.surfaceZ(x, y) + 0.074);
        },
        (t) => 0.0055 + 0.002 * Math.sin(t * Math.PI),
      );
    };
    syncSmile(host);
    updaters.push(syncSmile);
    group.add(smile.mesh);
  } else if (style === 'cyber') {
    bodyMesh = addBody(group, bodyGeo, mat({ color: '#121627', roughness: 0.6, velvet: 0.3, rimColor: '#3fe3ff', rimStrength: 0.5 }));
    addPiping(group, host, mat({ color: '#1c4b5c', roughness: 0.35, emissive: '#3fe3ff', emissiveStrength: 0.9, rimColor: '#b46bff', rimStrength: 0.4 }), updaters);
    addStraps(group, host, mat({ color: '#101321', roughness: 0.86, velvet: 0.28, rimColor: '#2b3552', rimStrength: 0.14 }), updaters, mat({ color: '#3fe3ff', roughness: 0.4, emissive: '#3fe3ff', emissiveStrength: 0.6 }));
    addClosedEyes(group, host, mat({ color: '#3fe3ff', roughness: 0.35, emissive: '#3fe3ff', emissiveStrength: 0.85, rimColor: '#b46bff', rimStrength: 0.3 }), updaters);
    addEmblem(group, host, boltShape(), mat({ color: '#b46bff', roughness: 0.35, emissive: '#b46bff', emissiveStrength: 0.8, rimColor: '#3fe3ff', rimStrength: 0.3 }), updaters, 0.85);
  } else {
    // classic — plush twilight-navy velvet, brushed-gold piping, crescent moon
    bodyMesh = addBody(group, bodyGeo, mat({ color: '#26213d', roughness: 0.8, velvet: 0.68, rimColor: '#a696e0', rimStrength: 0.34 }));
    const goldMat = mat({ color: '#ecc264', metalness: 0.82, roughness: 0.24, clearcoat: 0.6, rimColor: '#fff1bc', rimStrength: 0.34 });
    addPiping(group, host, goldMat, updaters);
    addClosedEyes(group, host, goldMat, updaters);
    addStraps(group, host, mat({ color: '#1b192a', roughness: 0.86, velvet: 0.28, rimColor: '#564c78', rimStrength: 0.14 }), updaters, goldMat);
    addEmblem(group, host, crescentShape(), goldMat, updaters);
  }

  return {
    group,
    updateContour: (nextBodyGeo: THREE.BufferGeometry, nextHost: SleepMask3DHost) => {
      bodyMesh.geometry = nextBodyGeo;
      for (const fn of updaters) fn(nextHost);
    },
  };
}

export function buildSleepMaskStyleGroup(
  style: MoyuSleepMaskStyle,
  bodyGeo: THREE.BufferGeometry,
  host: SleepMask3DHost,
): THREE.Group {
  return buildSleepMaskStyleRig(style, bodyGeo, host).group;
}
