import * as THREE from 'three';
import type { CatSkinConfig, CatSpot } from './catSkins';
import { STUDIO_FILL_DIR, STUDIO_KEY_DIR, STUDIO_RIM_DIR, STUDIO_TONEMAP_GLSL } from './designerMaterials3d';

const MAX_CUSTOM_SPOTS = 16;

export type RenderStyle3D = '3d' | '2d';

/**
 * Push shoulder vertices slightly away from the camera along view ray
 * so sleek 3D arms emerge seamlessly from the continuous plush torso with zero seam.
 */
export const ARM_ROOT_PUSH_GLSL = `
  float rootK = 1.0 - smoothstep(0.0, 0.28, along);
  float rootPush = 0.34 * rootK * rootK;
  mv.xyz += normalize(mv.xyz) * rootPush;
`;

export function withArmRootPush<T extends THREE.Material>(mat: T): T {
  mat.onBeforeCompile = (s) => {
    s.vertexShader = 'attribute float along;\n' + s.vertexShader;
    s.vertexShader = s.vertexShader.replace(
      '#include <project_vertex>',
      `vec4 mvPosition = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        mvPosition = instanceMatrix * mvPosition;
      #endif
      mvPosition = modelViewMatrix * mvPosition;
      {
        vec4 mv = mvPosition;
        ${ARM_ROOT_PUSH_GLSL}
        mvPosition = mv;
      }
      gl_Position = projectionMatrix * mvPosition;`,
    );
  };
  return mat;
}

export interface FurPalette3D {
  id: string;
  fur: string;
  light: string;
  dark: string;
  patchA: string;
  patchB: string;
  point: string;
  earOuter: string | null;
  earTip?: string | null;
  earTuft?: string | null;
  tailBase: string | null;
  tailTip?: string | null;
  tailStripes?: number;
  armColor?: string | null;
  blush?: string | null;
  velvetSheen?: number;
  inner: string;
  stripes: number;
  muzzle: number;
  bib: number;
  calico: number;
  tuxedo: number;
  points: number;
  capybara?: number;
  caodiniu?: number;
  innerAmt: number;
  shade: number;
  paw: string;
  pawTuckLine: string | null;
  toe: string;
  whisker: string;
  whiskerOpacity: number;
  nose: string | null;
  mouth: string | null;
  eyebrow?: string;
  eyeTop: string;
  eyeBottom: string;
  rightEyeTop?: string;
  rightEyeBottom?: string;
  pupil: string;
  lid: string;
  squintLine: string;
  eyeCatchlight: boolean;
  isDarkFur: boolean;
  lightContour: string | null;
  accent: string;
  accentRight: string;
  accentSide: string;
}

function parseRgbOrHexColor(raw: string | undefined | null, fallbackHex: string): { hex: string; opacity?: number } {
  if (!raw) return { hex: fallbackHex };
  const s = raw.trim();
  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(s)) {
    return { hex: s };
  }
  const m = s.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([0-9.]+))?\s*\)$/i);
  if (m) {
    const r = Math.min(255, parseInt(m[1], 10));
    const g = Math.min(255, parseInt(m[2], 10));
    const b = Math.min(255, parseInt(m[3], 10));
    const hex = `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
    const opacity = m[4] !== undefined ? Math.max(0.15, Math.min(1, parseFloat(m[4]))) : undefined;
    return { hex, opacity };
  }
  return { hex: fallbackHex };
}

export function resolveFurPalette3D(skin: CatSkinConfig, style: RenderStyle3D): FurPalette3D {
  const is3D = style === '3d';
  const accent = skin.accentColor || '#d4f044';
  const accentSide = skin.accentSideColor || '#92ba12';
  const isWarmAccent = /^#(f[a-f0-9][89a-c]|ff[789a-c]|e[89a-f][789a])/i.test(accent);
  const accentRight = isWarmAccent ? '#58c7ff' : '#ff7b3b';

  // Only untouched built-in skins use hand-tuned presets; customized built-ins (`builtin === false`)
  // fall through to the dynamic custom palette so MCP overrides take effect immediately in 3D!
  if (skin.builtin !== false) switch (skin.id) {
    case 'black':
      return {
        id: 'black',
        // Deep obsidian velvet designer-vinyl black (reads with sculptural volume & collectible polish)
        fur: '#0f1016',
        light: '#0f1016',
        dark: '#0f1016',
        patchA: '#0f1016',
        patchB: '#0f1016',
        point: '#0f1016',
        earOuter: null,
        tailBase: null,
        inner: '#2e273a',
        stripes: 0,
        muzzle: 0,
        bib: 0,
        calico: 0,
        tuxedo: 0,
        points: 0,
        // Subtle plum-charcoal inner ear scoop in 3D designer-vinyl mode, pure flat black in 2D flat mode
        innerAmt: is3D ? 0.72 : 0,
        shade: is3D ? 1.0 : 0,
        paw: '#0f1016',
        pawTuckLine: null,
        toe: '#2d2b36',
        whisker: '#d4d8e0',
        whiskerOpacity: 0.56,
        nose: is3D ? '#242630' : null,
        mouth: is3D ? '#2c2f3c' : null,
        eyeTop: '#7fd126',
        eyeBottom: '#e5ff56',
        pupil: '#0c0d0f',
        lid: '#c9ee38',
        squintLine: '#c9ee38',
        eyeCatchlight: true,
        isDarkFur: true,
        lightContour: null,
        accent,
        accentRight,
        accentSide,
      };
    case 'ragdoll':
      return {
        id: 'ragdoll',
        fur: '#f7f3ea',
        light: '#fdfbf7',
        dark: '#7e6c5e',
        patchA: '#f7f3ea',
        patchB: '#f7f3ea',
        point: '#8a786a',
        earOuter: '#847466',
        earTip: '#4d3f36',
        earTuft: '#fcf9f2',
        tailBase: null,
        velvetSheen: 1.24,
        inner: '#e2c5bf',
        stripes: 0,
        muzzle: 1,
        bib: 1,
        calico: 0,
        tuxedo: 1,
        points: 1,
        innerAmt: 0.94,
        shade: is3D ? 1.0 : 0,
        paw: '#fdfbf7',
        pawTuckLine: 'rgba(116, 102, 90, 0.28)',
        toe: '#d4c8bc',
        whisker: '#7e6f64',
        whiskerOpacity: 0.56,
        nose: '#ee8e9e',
        mouth: '#5c524c',
        eyeTop: '#1e4282',
        eyeBottom: '#9be2ff',
        pupil: '#101624',
        lid: '#222736',
        squintLine: '#222736',
        eyeCatchlight: true,
        isDarkFur: false,
        lightContour: '#685b50',
        accent,
        accentRight,
        accentSide,
      };
    case 'orange-tabby':
      return {
        id: 'orange-tabby',
        fur: '#ef9e4b',
        light: '#fff4e0',
        dark: '#b75816',
        patchA: '#ef9e4b',
        patchB: '#ef9e4b',
        point: '#ef9e4b',
        earOuter: null,
        earTip: '#cf7426',
        earTuft: '#fff4e0',
        tailBase: null,
        velvetSheen: 1.12,
        inner: '#f4b8ae',
        stripes: 1,
        muzzle: 1,
        bib: 1,
        calico: 0,
        tuxedo: 0,
        points: 0,
        innerAmt: 0.95,
        shade: is3D ? 1.0 : 0,
        paw: '#fff5e4',
        pawTuckLine: 'rgba(155, 84, 30, 0.26)',
        toe: '#d8ad84',
        whisker: '#fff9ee',
        whiskerOpacity: 0.68,
        nose: '#ee8d98',
        mouth: '#86502d',
        eyeTop: '#b96c14',
        eyeBottom: '#ffd66b',
        pupil: '#15120e',
        lid: '#6b3b15',
        squintLine: '#6b3b15',
        eyeCatchlight: true,
        isDarkFur: false,
        lightContour: '#a65c20',
        accent,
        accentRight,
        accentSide,
      };
    case 'calico':
      return {
        id: 'calico',
        fur: '#fcfaf4',
        light: '#fcfaf4',
        dark: '#35302d',
        patchA: '#ea9445',
        patchB: '#262324',
        point: '#fcfaf4',
        earOuter: null,
        earTuft: '#fcfaf4',
        tailBase: null,
        velvetSheen: 1.14,
        inner: '#f2bcc1',
        stripes: 0,
        muzzle: 0,
        bib: 1,
        calico: 1,
        tuxedo: 0,
        points: 0,
        innerAmt: 0.95,
        shade: is3D ? 1.0 : 0,
        paw: '#fcfaf4',
        pawTuckLine: 'rgba(110, 98, 90, 0.28)',
        toe: '#d8c5be',
        whisker: '#85786f',
        whiskerOpacity: 0.56,
        nose: '#ef95a2',
        mouth: '#6b5e57',
        eyeTop: '#568d3a',
        eyeBottom: '#cbe87a',
        pupil: '#101412',
        lid: '#403632',
        squintLine: '#403632',
        eyeCatchlight: true,
        isDarkFur: false,
        lightContour: '#7c7067',
        accent,
        accentRight,
        accentSide,
      };
    case 'tuxedo':
      return {
        id: 'tuxedo',
        fur: '#191a1f',
        light: '#faf9f5',
        dark: '#191a1f',
        patchA: '#191a1f',
        patchB: '#191a1f',
        point: '#191a1f',
        earOuter: null,
        earTuft: '#eceae4',
        tailBase: null,
        velvetSheen: 1.12,
        inner: '#dfb1b8',
        stripes: 0,
        muzzle: 1,
        bib: 1,
        calico: 0,
        tuxedo: 1,
        points: 0,
        innerAmt: 0.84,
        shade: is3D ? 1.0 : 0,
        paw: '#faf9f5',
        pawTuckLine: 'rgba(92, 96, 108, 0.28)',
        toe: '#c7c5bd',
        whisker: '#e6e9f0',
        whiskerOpacity: 0.64,
        nose: '#ee9aa6',
        mouth: '#6b6f7a',
        eyeTop: '#6ab83d',
        eyeBottom: '#daf66a',
        pupil: '#0d1014',
        lid: '#c8f052',
        squintLine: '#c8f052',
        eyeCatchlight: true,
        isDarkFur: true,
        lightContour: null,
        accent,
        accentRight,
        accentSide,
      };
    case 'siamese':
      return {
        id: 'siamese',
        fur: '#efe3cf',
        light: '#f7efe0',
        dark: '#3b2c23',
        patchA: '#efe3cf',
        patchB: '#efe3cf',
        point: '#3d2c22',
        earOuter: '#423026',
        earTip: '#271c15',
        earTuft: '#d4c3b2',
        tailBase: null,
        velvetSheen: 1.16,
        inner: '#866c5f',
        stripes: 0,
        muzzle: 0,
        bib: 0,
        calico: 0,
        tuxedo: 0,
        points: 1,
        innerAmt: 0.66,
        shade: is3D ? 1.0 : 0,
        paw: '#3d2c22',
        pawTuckLine: 'rgba(180, 158, 140, 0.30)',
        toe: '#695244',
        whisker: '#6c5a4f',
        whiskerOpacity: 0.56,
        nose: '#2d201a',
        mouth: '#5b453a',
        eyeTop: '#2462be',
        eyeBottom: '#8ed6ff',
        pupil: '#0c1220',
        lid: '#2c2019',
        squintLine: '#2c2019',
        eyeCatchlight: true,
        isDarkFur: false,
        lightContour: '#6d5848',
        accent,
        accentRight,
        accentSide,
      };
    case 'british-blue':
      return {
        id: 'british-blue',
        fur: '#6e7a8a',
        light: '#8c96a4',
        dark: '#4a5360',
        patchA: '#6e7a8a',
        patchB: '#6e7a8a',
        point: '#5a6473',
        earOuter: null,
        earTip: '#566070',
        earTuft: '#98a3b2',
        tailBase: null,
        velvetSheen: 1.38,
        inner: '#c2acb5',
        stripes: 0,
        muzzle: 0,
        bib: 0,
        calico: 0,
        tuxedo: 0,
        points: 0,
        innerAmt: 0.82,
        shade: is3D ? 1.0 : 0,
        paw: '#6c7888',
        pawTuckLine: 'rgba(42, 48, 58, 0.36)',
        toe: '#4e5766',
        whisker: '#d5dce6',
        whiskerOpacity: 0.62,
        nose: '#444b57',
        mouth: '#3b424d',
        eyeTop: '#b86310',
        eyeBottom: '#ffcf54',
        pupil: '#121110',
        lid: '#3c434f',
        squintLine: '#3c434f',
        eyeCatchlight: true,
        isDarkFur: false,
        lightContour: '#3f4754',
        accent,
        accentRight,
        accentSide,
      };
    case 'capybara':
      return {
        id: 'capybara',
        fur: '#e2b77d',
        light: '#f0cfa0',
        dark: '#795240',
        patchA: '#e2b77d',
        patchB: '#e2b77d',
        point: '#634131',
        earOuter: '#7f5743',
        earTip: '#634131',
        tailBase: null,
        armColor: '#e2b77d',
        blush: '#eb8d7a',
        velvetSheen: 1.24,
        inner: '#5c362c',
        stripes: 0,
        muzzle: 0,
        bib: 0,
        calico: 0,
        tuxedo: 0,
        points: 0,
        capybara: 1,
        innerAmt: 0.78,
        shade: is3D ? 1.0 : 0,
        paw: '#705143',
        pawTuckLine: 'rgba(66, 44, 34, 0.24)',
        toe: '#4b342a',
        whisker: '#8c6244',
        whiskerOpacity: 0,
        nose: '#23140e',
        mouth: '#2a1811',
        eyeTop: '#1c100a',
        eyeBottom: '#2d1a11',
        pupil: '#0c0603',
        lid: '#26160e',
        squintLine: '#26160e',
        eyeCatchlight: true,
        isDarkFur: false,
        lightContour: '#684433',
        accent,
        accentRight,
        accentSide,
      };
    case 'caodiniu':
      return {
        id: 'caodiniu',
        fur: '#f5f3ee',
        light: '#f1e4d9',
        dark: '#232120',
        patchA: '#f5f3ee',
        patchB: '#232120',
        point: '#232120',
        earOuter: '#232120',
        earTip: '#1a1817',
        tailBase: '#f5f3ee',
        tailTip: '#1e1c1b',
        armColor: '#f5f3ee',
        blush: '#eccbc0',
        velvetSheen: 0.72,
        inner: '#e2cfb9',
        stripes: 0,
        muzzle: 0,
        bib: 0,
        calico: 0,
        tuxedo: 0,
        points: 0,
        capybara: 0,
        caodiniu: 1,
        innerAmt: 0.92,
        shade: is3D ? 1.0 : 0,
        paw: '#201e1d',
        pawTuckLine: 'rgba(42, 38, 36, 0.18)',
        toe: '#141212',
        whisker: '#232120',
        whiskerOpacity: 0,
        nose: '#3a2c26',
        mouth: '#281814',
        eyebrow: '#1e1c1b',
        eyeTop: '#fcfbf9',
        eyeBottom: '#eeece8',
        pupil: '#121010',
        lid: '#1e1c1b',
        squintLine: '#1e1c1b',
        eyeCatchlight: true,
        isDarkFur: false,
        lightContour: '#3a3840',
        accent,
        accentRight,
        accentSide,
      };
  }
  {
      const pat = skin.pattern || 'solid';
      const furHex = parseRgbOrHexColor(skin.furColor, '#f2a452').hex;
      const c = new THREE.Color(furHex);
      const isDark = 0.299 * c.r + 0.587 * c.g + 0.114 * c.b < 0.16;
      const whiskerParsed = parseRgbOrHexColor(skin.whiskerColor, isDark ? '#d8dce4' : '#7f7268');
      const blushParsed = skin.blushColor ? parseRgbOrHexColor(skin.blushColor, '#f4889e').hex : null;
      return {
        id: skin.id || 'custom',
        fur: furHex,
        light: parseRgbOrHexColor(skin.bellyBibColor, '#faf8f2').hex,
        dark: parseRgbOrHexColor(skin.stripeColor || skin.furSecondaryColor || furHex, '#664422').hex,
        patchA: parseRgbOrHexColor(skin.maskColor, '#ea9445').hex,
        patchB: parseRgbOrHexColor(skin.calicoPatchColor, '#2e2927').hex,
        point: parseRgbOrHexColor(skin.maskColor || skin.earOuterColor, '#5a4436').hex,
        earOuter:
          skin.earOuterColor && skin.earOuterColor.toLowerCase() !== furHex.toLowerCase()
            ? parseRgbOrHexColor(skin.earOuterColor, furHex).hex
            : null,
        earTip:
          skin.earTipColor && skin.earTipColor.toLowerCase() !== (skin.earOuterColor || furHex).toLowerCase()
            ? parseRgbOrHexColor(skin.earTipColor, furHex).hex
            : null,
        earTuft: skin.earTuftColor ? parseRgbOrHexColor(skin.earTuftColor, '#fcf9f2').hex : null,
        tailBase:
          skin.tailColor && skin.tailColor.toLowerCase() !== furHex.toLowerCase()
            ? parseRgbOrHexColor(skin.tailColor, furHex).hex
            : null,
        tailTip:
          skin.tailTipColor && skin.tailTipColor.toLowerCase() !== furHex.toLowerCase()
            ? parseRgbOrHexColor(skin.tailTipColor, furHex).hex
            : null,
        tailStripes: skin.tailStripes || pat === 'tabby' ? 1 : 0,
        armColor:
          skin.armColor && skin.armColor.toLowerCase() !== furHex.toLowerCase()
            ? parseRgbOrHexColor(skin.armColor, furHex).hex
            : null,
        blush: blushParsed,
        velvetSheen: 1.12,
        inner: parseRgbOrHexColor(skin.earInnerColor, '#f0bcc0').hex,
        stripes: pat === 'tabby' ? 1 : 0,
        muzzle: pat === 'tabby' || pat === 'bicolor' || pat === 'tuxedo' ? 1 : 0,
        bib: skin.bellyBibColor || pat === 'bicolor' || pat === 'tuxedo' ? 1 : 0,
        calico: pat === 'calico' ? 1 : 0,
        tuxedo: pat === 'tuxedo' || pat === 'bicolor' ? 1 : 0,
        points: pat === 'siamese' || pat === 'bicolor' ? 1 : 0,
        innerAmt: skin.earInnerColor ? 0.9 : 0,
        shade: is3D ? 1.0 : 0,
        paw: parseRgbOrHexColor(skin.pawColor || furHex, '#faf8f2').hex,
        pawTuckLine: isDark ? 'rgba(182, 188, 198, 0.34)' : 'rgba(110, 98, 90, 0.28)',
        toe: '#bdb5aa',
        whisker: whiskerParsed.hex,
        whiskerOpacity: whiskerParsed.opacity ?? 0.6,
        nose: skin.noseColor ? parseRgbOrHexColor(skin.noseColor, '#ee8e9e').hex : (isDark ? null : '#ee8e9e'),
        mouth: skin.mouthColor ? parseRgbOrHexColor(skin.mouthColor, '#5e5550').hex : (isDark ? null : '#5e5550'),
        eyebrow: parseRgbOrHexColor(skin.eyebrowColor, isDark ? '#e8e2d4' : (skin.outlineColor || '#4a3d35')).hex,
        eyeTop: parseRgbOrHexColor(skin.eyeColorTop, '#4a88d8').hex,
        eyeBottom: parseRgbOrHexColor(skin.eyeColorBottom || skin.eyeColorTop, '#a3d2f2').hex,
        rightEyeTop: skin.rightEyeColorTop
          ? parseRgbOrHexColor(skin.rightEyeColorTop, '#4a88d8').hex
          : undefined,
        rightEyeBottom: skin.rightEyeColorBottom || skin.rightEyeColorTop
          ? parseRgbOrHexColor(skin.rightEyeColorBottom || skin.rightEyeColorTop, '#a3d2f2').hex
          : undefined,
        pupil: parseRgbOrHexColor(skin.pupilColor, '#10141c').hex,
        lid: parseRgbOrHexColor(skin.squintColor, '#282c36').hex,
        squintLine: parseRgbOrHexColor(skin.squintColor, '#282c36').hex,
        eyeCatchlight: skin.eyeCatchlight !== false,
        isDarkFur: isDark,
        lightContour: isDark ? null : parseRgbOrHexColor(skin.outlineColor, '#6b5e54').hex,
        accent,
        accentRight,
        accentSide,
      };
  }
}

export type FurPart = 'CAT_BODY' | 'QUADRUPED' | 'EAR' | 'TAIL' | 'ARM' | 'PAW';

/**
 * Unified rest-space GLSL fur shader crafted specifically for MoyuBox's
 * continuous one-piece mochi-pear silhouette & soft designer-vinyl studio lighting (NO KeyCat white sticker rim!).
 */
export class FurShaderSystem {
  public readonly uniforms: Record<string, THREE.IUniform>;

  constructor() {
    this.uniforms = {
      uFur: { value: new THREE.Color('#141315') },
      uLight: { value: new THREE.Color('#f7f5ee') },
      uDark: { value: new THREE.Color('#141315') },
      uPatchA: { value: new THREE.Color('#141315') },
      uPatchB: { value: new THREE.Color('#141315') },
      uPoint: { value: new THREE.Color('#141315') },
      uInner: { value: new THREE.Color('#272931') },
      uStripes: { value: 0 },
      uMuzzle: { value: 0 },
      uBib: { value: 0 },
      uCalico: { value: 0 },
      uTuxedo: { value: 0 },
      uPoints: { value: 0 },
      uCapybara: { value: 0 },
      uCaodiniu: { value: 0 },
      uInnerAmt: { value: 0.5 },
      uShade: { value: 1.0 },
      uIsDarkFur: { value: 1.0 },
      uSssColor: { value: new THREE.Color('#4a2838') },
      uFlockAmt: { value: 1.0 },
      uVelvetSheen: { value: 1.0 },
      uPawColor: { value: new THREE.Color('#151417') },
      uEarOuter: { value: new THREE.Color('#141315') },
      uEarOuterAmt: { value: 0 },
      uEarTip: { value: new THREE.Color('#141315') },
      uEarTipAmt: { value: 0 },
      uEarTuft: { value: new THREE.Color('#fcf9f2') },
      uEarTuftAmt: { value: 0 },
      uArmColor: { value: new THREE.Color('#141315') },
      uArmColorAmt: { value: 0 },
      uTailBase: { value: new THREE.Color('#141315') },
      uTailBaseAmt: { value: 0 },
      uTailTip: { value: new THREE.Color('#141315') },
      uTailTipAmt: { value: 0 },
      uTailStripes: { value: 0 },
      uSpotCount: { value: 0 },
      uSpotPos: { value: Array.from({ length: MAX_CUSTOM_SPOTS }, () => new THREE.Vector4()) },
      uSpotCol: { value: Array.from({ length: MAX_CUSTOM_SPOTS }, () => new THREE.Vector4()) },
      uSpotMeta: { value: Array.from({ length: MAX_CUSTOM_SPOTS }, () => new THREE.Vector4()) },
      // GPU body+head deformation uniforms (eliminates 4,745-vert CPU deformation + computeVertexNormals + PCIe upload every frame!)
      uBend: { value: new THREE.Vector4(0, 0, 0, 0) }, // (x, z, squash, bellySwell)
      uHeadRot: { value: new THREE.Vector3(-0.04, 0, 0) }, // (pitch, yaw, roll) Euler YXZ
      // Real-time arm-to-torso proximity shadow spheres in catRoot-local space (x, y, z, strength)
      uArmShadowL: { value: new THREE.Vector4(-0.42, 0.45, 0.48, 0.0) },
      uArmShadowR: { value: new THREE.Vector4(0.42, 0.45, 0.48, 0.0) },
    };
  }

  public setBodyDeform(
    bx: number,
    bz: number,
    squash: number,
    bellySwell: number,
    pitch: number,
    yaw: number,
    roll: number,
    armShadowL?: THREE.Vector4,
    armShadowR?: THREE.Vector4,
  ): void {
    (this.uniforms.uBend.value as THREE.Vector4).set(bx, bz, squash, bellySwell);
    (this.uniforms.uHeadRot.value as THREE.Vector3).set(pitch, yaw, roll);
    if (armShadowL) (this.uniforms.uArmShadowL.value as THREE.Vector4).copy(armShadowL);
    if (armShadowR) (this.uniforms.uArmShadowR.value as THREE.Vector4).copy(armShadowR);
  }

  public setArmShadows(armShadowL: THREE.Vector4, armShadowR: THREE.Vector4): void {
    (this.uniforms.uArmShadowL.value as THREE.Vector4).copy(armShadowL);
    (this.uniforms.uArmShadowR.value as THREE.Vector4).copy(armShadowR);
  }

  public createMaterial(part: FurPart, side = 0): THREE.ShaderMaterial {
    const defines: Record<string, number> = { [part]: 1 };
    if (side < 0) defines.LEFT = 1;

    const vertexShader = `
      #include <morphtarget_pars_vertex>
      #include <skinning_pars_vertex>
      attribute vec3 rest;
      attribute float along;
      #ifdef QUADRUPED
        attribute vec4 quadPart;
        varying vec4 vQuadPart;
      #endif
      #ifdef CAT_BODY
        uniform vec4 uBend;
        uniform vec3 uHeadRot;
        varying vec3 vBodyPos;
      #endif
      varying vec3 vRest;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying float vAlong;
      void main() {
        #if defined(CAT_BODY) || defined(QUADRUPED) || defined(EAR)
          vRest = rest;
        #else
          vRest = position;
        #endif
        vAlong = along;
        #ifdef QUADRUPED
          vQuadPart = quadPart;
        #endif

        vec3 transformed = position;
        vec3 objectNormal = normal;

        #include <morphnormal_vertex>
        #include <morphtarget_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <skinning_vertex>

        vec3 localPos = transformed;
        vec3 localNrm = objectNormal;

        #ifdef CAT_BODY
          const float HEAD_CY = 1.56;
          const float BODY_H = 1.98;
          const float W_HEAD = 0.9446710; // pow(smoothstep(0.14, 1.75, 1.56), 1.45) — exact match to catEngine3d.spineWeight(HEAD_CY)
          const float S_HEAD = 0.8620741; // smoothstep(0.18, 1.98, 1.56) — exact match to catEngine3d.sinkWeight(HEAD_CY)

          float x0 = position.x;
          float y0 = position.y;
          float z0 = position.z;

          float headW = smoothstep(1.14, 1.44, y0);
          float sSpine = smoothstep(0.14, 1.75, y0);
          float wTorso = pow(max(0.0, sSpine), 1.45);
          float w = mix(wTorso, W_HEAD, headW);
          float sw = smoothstep(0.18, BODY_H, y0);
          float headSinkY = HEAD_CY * (1.0 - uBend.z * S_HEAD);
          float swell = 1.0 + uBend.w * (1.0 - smoothstep(0.65, 1.30, y0)) * smoothstep(0.0, 0.25, y0);
          float volExpand = 1.0 + uBend.z * 0.24 * (1.0 - headW) * smoothstep(0.0, 0.25, y0);

          vec3 pDef = vec3(x0 * swell * volExpand, y0, z0 * swell * volExpand);

          if (headW > 0.001) {
            float ax = uHeadRot.x * headW;
            float ay = uHeadRot.y * headW;
            float az = uHeadRot.z * headW;
            float cx = cos(ax), sx = sin(ax);
            float cy = cos(ay), sy = sin(ay);
            float cz = cos(az), sz = sin(az);
            // Exact column-major R = Ry(ay) * Rx(ax) * Rz(az) matching THREE.Euler(..., 'YXZ')
            mat3 rot = mat3(
              cy * cz + sy * sx * sz,   cx * sz,   -sy * cz + cy * sx * sz,
              -cy * sz + sy * sx * cz,  cx * cz,    sy * sz + cy * sx * cz,
              sy * cx,                 -sx,         cy * cx
            );
            vec3 rel = vec3(pDef.x, pDef.y - HEAD_CY, pDef.z);
            rel = rot * rel;
            pDef = vec3(rel.x, rel.y + HEAD_CY, rel.z);
            localNrm = rot * localNrm;
          }

          // Subtle analytical normal tilt for torso spine shear + squash
          float torsoFactor = 1.0 - headW;
          if (torsoFactor > 0.001) {
            float dwApprox = 0.68 * torsoFactor;
            localNrm.y -= (uBend.x * localNrm.x + uBend.y * localNrm.z) * dwApprox;
            localNrm.y /= max(0.75, 1.0 - uBend.z * sw * torsoFactor);
          }

          float torsoY = pDef.y * (1.0 - uBend.z * sw);
          float headRigidY = pDef.y - HEAD_CY + headSinkY;
          localPos = vec3(pDef.x + uBend.x * w, mix(torsoY, headRigidY, headW), pDef.z + uBend.y * w);
          vBodyPos = localPos;
        #endif

        vNormal = normalize(normalMatrix * localNrm);
        vec4 mv = modelViewMatrix * vec4(localPos, 1.0);
        #ifdef ARM
          ${ARM_ROOT_PUSH_GLSL}
        #endif
        vViewDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `;

    const fragmentShader = `
      uniform vec3 uFur, uLight, uDark, uPatchA, uPatchB, uPoint, uInner, uPawColor, uEarOuter, uEarTip, uEarTuft, uArmColor, uTailBase, uTailTip;
      uniform float uStripes, uMuzzle, uBib, uCalico, uTuxedo, uPoints, uCapybara, uCaodiniu, uInnerAmt, uShade, uIsDarkFur, uFlockAmt, uVelvetSheen, uEarOuterAmt, uEarTipAmt, uEarTuftAmt, uArmColorAmt, uTailBaseAmt, uTailTipAmt, uTailStripes;
      uniform vec3 uSssColor;
      uniform int uSpotCount;
      uniform vec4 uSpotPos[${MAX_CUSTOM_SPOTS}];
      uniform vec4 uSpotCol[${MAX_CUSTOM_SPOTS}];
      uniform vec4 uSpotMeta[${MAX_CUSTOM_SPOTS}];
      uniform vec4 uArmShadowL;
      uniform vec4 uArmShadowR;
      varying vec3 vRest;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying float vAlong;
      #ifdef CAT_BODY
        varying vec3 vBodyPos;
      #endif
      #ifdef QUADRUPED
        varying vec4 vQuadPart;
      #endif

      ${STUDIO_TONEMAP_GLSL}

      float blob(vec2 p, vec2 c, vec2 r) {
        return 1.0 - smoothstep(0.92, 1.0, length((p - c) / r));
      }
      float blob3(vec3 p, vec3 c, float r) {
        return 1.0 - smoothstep(r * 0.92, r, length(p - c));
      }
      float stroke(vec2 p, vec2 a, vec2 b, float w, float taper) {
        vec2 ab = b - a;
        float h = clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0);
        float r = w * mix(1.0, taper, h);
        return 1.0 - smoothstep(r * 0.84, r, length(p - a - ab * h));
      }
      float rings(float x, float n, float fill) {
        float f = fract(x * n);
        float d = abs(f - 0.5);
        return 1.0 - smoothstep(fill * 0.5 - 0.03, fill * 0.5, d);
      }

      void main() {
        vec3 col = uFur;
        vec3 p = vRest;
        float light = 0.0, dark = 0.0, inner = 0.0, point = 0.0;
        float pa = 0.0, pb = 0.0;
        float capySnoutMask = 0.0;
        float cowSnoutMask = 0.0;

        #if defined(CAT_BODY) || defined(QUADRUPED)
          // Unified one-piece MoyuBox body+head rest coordinates (y: 0.0 desk -> 1.98 crown, head center at y=1.56)
          vec3 hp = vec3(p.x / 0.62, (p.y - 1.56) / 0.44, p.z / 0.50);
          float headZone = smoothstep(1.22, 1.42, p.y);
          float torsoZone = 1.0 - smoothstep(1.18, 1.42, p.y);
          // Soft organic fur-boundary feather warp (breaks rigid geometric contours into natural fur edges)
          float furEdge = 0.026 * sin(p.x * 18.0 + cos(p.y * 15.0 + p.z * 14.0))
                        + 0.014 * cos(p.y * 34.0 - p.x * 26.0);

          // Uniform-coherent early skips: solid Black Cat skips 100% of procedural pattern ALU ops!
          float hasHeadMark = uPoints + uMuzzle + uTuxedo + uStripes;
          if (hasHeadMark > 0.01 && hp.z > -0.10) {
            vec2 q = hp.xy;
            if (uPoints > 0.01) {
              // Soft airbrushed colourpoint face mask (Siamese toasted gradient & Ragdoll upper cap/temples)
              float maskDist = length((q - vec2(0.0, 0.06)) / vec2(0.96, 0.88)) + furEdge * 1.15;
              float coreMask = 1.0 - smoothstep(0.46, 0.96, maskDist);
              float softHalo = (1.0 - smoothstep(0.68, 1.14, maskDist)) * 0.42;
              float facePoint = max(coreMask, softHalo) * smoothstep(-0.40, 0.06, q.y) * smoothstep(-0.08, 0.25, hp.z);
              point = max(point, facePoint * headZone);
            }

            if (uMuzzle > 0.01 || uTuxedo > 0.01) {
              // Soft pale cat muzzle pads & plush chin pillow
              vec2 qm = q + vec2(0.0, furEdge * 0.45);
              float m = max(
                max(blob(qm, vec2(-0.18, -0.34), vec2(0.29, 0.25)), blob(qm, vec2(0.18, -0.34), vec2(0.29, 0.25))),
                blob(qm, vec2(0.0, -0.54), vec2(0.34, 0.25))
              );
              light = max(light, m * uMuzzle * headZone);

              if (uTuxedo > 0.01) {
                // Wide fluffy inverted-V Ragdoll / Tuxedo white blaze flowing smoothly down into the chest bib!
                float blazeEdge = abs(q.x) + furEdge * 0.65 - max(0.0, (0.35 - q.y) * 0.72);
                float blazePeak = (1.0 - smoothstep(-0.02, 0.16, blazeEdge))
                                * smoothstep(-0.76, -0.24, q.y)
                                * (1.0 - smoothstep(0.26, 0.44, q.y))
                                * smoothstep(0.10, 0.36, hp.z);
                light = max(light, max(m, blazePeak) * uTuxedo * headZone);
              }
            }

            if (uStripes > 0.01) {
              // Graceful organic tabby forehead "M" + soft curved cheek-whisker streaks
              vec2 aq = vec2(abs(q.x), q.y);
              float mk = stroke(q, vec2(0.0, 0.34), vec2(0.0, 0.80), 0.068, 0.42);
              mk = max(mk, stroke(aq, vec2(0.14, 0.32), vec2(0.26, 0.76), 0.060, 0.40));
              mk = max(mk, stroke(aq, vec2(0.24, 0.42), vec2(0.42, 0.68), 0.048, 0.36));
              // Soft curved feline cheek mascara lines
              vec2 cq = vec2(aq.x, aq.y - 0.05 * sin(aq.x * 3.4));
              mk = max(mk, stroke(cq, vec2(0.62, 0.02), vec2(0.95, 0.10), 0.054, 0.36));
              mk = max(mk, stroke(cq, vec2(0.64, -0.18), vec2(0.94, -0.14), 0.048, 0.36));
              dark = max(dark, mk * 0.86 * uStripes * headZone * smoothstep(0.05, 0.30, hp.z));
            }
          }

          // 2) Seamless chest bib & lower torso markings (skip atan() entirely on solid breeds!)
          float bib = 0.0;
          if (uBib > 0.01 || uTuxedo > 0.01 || uStripes > 0.01 || uCalico > 0.01 || (uPoints > 0.5 && uTuxedo > 0.5)) {
            float ang = abs(atan(p.x, p.z));
            if (uBib > 0.01 || uTuxedo > 0.01 || uCalico > 0.01) {
              float bibW = mix(0.46, 0.74, smoothstep(0.45, 1.35, p.y)) + furEdge * 1.6;
              bib = (1.0 - smoothstep(bibW * 0.82, bibW, ang)) * (1.0 - smoothstep(1.28, 1.48, p.y));
              light = max(light, bib * max(uBib, uTuxedo));
            }

            // Ragdoll soft warm taupe flanks along outer thighs
            if (uPoints > 0.5 && uTuxedo > 0.5) {
              float flank = smoothstep(0.72, 1.36, ang + furEdge * 1.8) * smoothstep(0.08, 0.46, p.y) * (1.0 - smoothstep(0.84, 1.26, p.y));
              point = max(point, flank * 0.64);
            }

            if (uStripes > 0.01) {
              // Organic mackerel tabby flank rings curving gracefully toward the belly
              float wave = p.y * 0.86 + 0.075 * sin(ang * 2.6) + furEdge * 0.55;
              float reach = smoothstep(0.54, 1.12, ang);
              float band = rings(wave, 5.0, 0.34 * reach) * step(0.16, p.y) * torsoZone;
              dark = max(dark, band * 0.88 * uStripes);
            }
          }

          if (uCalico > 0.01) {
            // Calico organic head + side flank patches with soft fur-warped boundaries
            vec3 pw = p + vec3(furEdge * 1.6, furEdge * 1.2, furEdge * 1.1);
            pa = max(
              blob3(pw, vec3(-0.38, 1.82, 0.14), 0.45),
              blob3(pw, vec3(-0.54, 0.76, 0.08), 0.63) * (1.0 - bib * 0.85)
            );
            pb = max(
              blob3(pw, vec3(0.44, 1.76, 0.06), 0.41),
              blob3(pw, vec3(0.56, 0.72, 0.06), 0.63) * (1.0 - bib * 0.85)
            );
          }

          if (uCapybara > 0.5) {
            // Iconic BIG vertical-oval dark cocoa-brown Capybara snout muzzle in exact body-rest coordinates (frames nostrils + philtrum + mouth!)
            vec2 sn = vec2(p.x / 0.214, (p.y - 1.545) / 0.192);
            float snTopTap = mix(1.06, 0.90, smoothstep(-0.6, 0.8, sn.y));
            float snR = pow(pow(abs(sn.x * snTopTap), 2.45) + pow(abs(sn.y), 2.45), 1.0 / 2.45);
            float snoutFront = smoothstep(0.20, 0.44, p.z);
            float snoutPatch = (1.0 - smoothstep(0.80, 1.06, snR + furEdge * 0.20)) * snoutFront * headZone;
            capySnoutMask = snoutPatch;
            // Rich warm cocoa-brown snout oval with subtle lighter bridge & deeper lower rim (matching reference!)
            float snoutShade = mix(0.84, 1.0, smoothstep(0.55, -0.70, sn.y));
            dark = max(dark, snoutPatch * snoutShade);

            // Subtle warm toasted-honey contour shading under chin & outer lower hips (uniform golden-wheat body!)
            float underChinWarm = smoothstep(1.38, 1.12, p.y) * smoothstep(0.86, 1.18, p.y) * smoothstep(0.08, 0.55, p.z) * 0.22;
            float sideWarm = smoothstep(0.32, 0.85, abs(p.x)) * smoothstep(0.85, 0.20, p.y) * 0.20;
            dark = max(dark, max(underChinWarm, sideWarm));

            // Gentle creamy-gold studio sheen across forehead crown & round belly
            float crownGlow = smoothstep(1.56, 1.87, p.y) * (1.0 - snoutPatch) * 0.22;
            float chestGlow = (1.0 - smoothstep(0.14, 0.64, length(vec2(p.x / 0.58, (p.y - 0.66) / 0.46)))) * smoothstep(0.18, 0.62, p.z) * 0.18;
            light = max(light, max(crownGlow, chestGlow));
          }

          if (uCaodiniu > 0.5) {
            // 1) Original viral 草地牛 asymmetric Holstein head patches with an OPEN-TOP white forehead blaze
            //    breaking cleanly ALL THE WAY over the crown peak (crisp velvety Holstein edges, ZERO black swimming-cap!)
            float headTop = smoothstep(1.32, 1.40, p.y);
            // Left crown-temple-ear black patch (viewer's left, p.x < 0): broader & sweeps cleanly down left side of face
            float leftArcX = -0.060 - smoothstep(1.78, 1.44, p.y) * 0.44 + furEdge * 0.05;
            float leftCrownPatch = smoothstep(leftArcX + 0.013, leftArcX - 0.013, p.x) * smoothstep(1.42, 1.50, p.y);
            float leftSideSweep = (1.0 - smoothstep(0.25, 0.285, length(vec2((p.x + 0.58) / 1.05, (p.y - 1.48) / 1.25))))
                                * smoothstep(0.28, 0.02, p.z);
            // Right ear-temple black patch (viewer's right, p.x > 0): noticeably smaller & tighter around right ear
            float rightArcX = 0.145 + smoothstep(1.76, 1.54, p.y) * 0.36 + furEdge * 0.05;
            float rightCrownPatch = smoothstep(rightArcX - 0.013, rightArcX + 0.013, p.x) * smoothstep(1.54, 1.61, p.y);
            // Keep the center white blaze cleanly open all the way across the front & top crown!
            float blazeClear = (1.0 - smoothstep(0.065, 0.095, abs(p.x - 0.042))) * smoothstep(-0.18, 0.06, p.z);
            float crownBlack = max(max(leftCrownPatch, leftSideSweep), rightCrownPatch) * headTop * (1.0 - blazeClear * 0.98);
            dark = max(dark, crownBlack);

            // 2) Iconic Holstein black cow spots on the side flank, lower hip & rear back (keeping front chest/belly spotless creamy-white!)
            float flankPatchL = (1.0 - smoothstep(0.30, 0.36, length(vec2((p.x + 0.72) / 1.05, (p.y - 0.44) / 1.40))))
                              * smoothstep(0.50, 0.14, p.z)
                              * smoothstep(0.08, 0.20, p.y)
                              * (1.0 - smoothstep(0.84, 0.98, p.y));
            float hipDotL = (1.0 - smoothstep(0.052, 0.072, length(vec2(p.x + 0.58, (p.y - 0.21) * 1.15))))
                          * smoothstep(0.14, 0.42, p.z);
            float backPatchR = (1.0 - smoothstep(0.28, 0.35, length(vec2((p.x - 0.66) / 1.10, (p.y - 0.58) / 1.25))))
                             * smoothstep(0.12, -0.22, p.z)
                             * smoothstep(0.16, 0.30, p.y)
                             * (1.0 - smoothstep(0.92, 1.06, p.y));
            dark = max(dark, max(flankPatchL, max(hipDotL, backPatchR)));

            // 3) Signature flush vertical glabella frown crease painted smoothly between the brows (NO protruding 3D black sausage!)
            float frontMask = smoothstep(0.26, 0.48, p.z);
            float glabellaU = clamp((p.y - 1.635) / 0.112, 0.0, 1.0);
            float glabellaW = mix(0.013, 0.025, glabellaU);
            float glabellaCore = exp(-pow(p.x / glabellaW, 2.2))
                               * smoothstep(1.622, 1.648, p.y)
                               * (1.0 - smoothstep(1.718, 1.758, p.y))
                               * frontMask * (1.0 - dark);
            dark = max(dark, glabellaCore * 0.68);

            // 4) Subtle warm creamy-ivory lower muzzle glow seamlessly blended into the plump white face
            float cowHeadZone = smoothstep(1.00, 1.12, p.y);
            vec2 csn = vec2(p.x / 0.44, (p.y - 1.33) / 0.22);
            float csnR = length(csn);
            float csnFront = smoothstep(0.12, 0.36, p.z);
            float csnPatch = (1.0 - smoothstep(0.42, 1.08, csnR)) * csnFront * cowHeadZone * (1.0 - dark) * 0.54;
            cowSnoutMask = csnPatch;
            light = max(light, csnPatch);
          }
        #endif

        #ifdef EAR
          float earAbsY = abs(p.y);
          point = uCaodiniu > 0.5 ? 1.0 : smoothstep(0.01, 0.16, earAbsY);
          float rMax = uCaodiniu > 0.5
            ? mix(0.165, 0.0, clamp((earAbsY + 0.02) / 0.42, 0.0, 1.0))
            : mix(0.24, 0.0, clamp((earAbsY + 0.05) / 0.36, 0.0, 1.0));
          float earXRatio = abs(p.x) / max(rMax, 0.001);
          inner = uCaodiniu > 0.5
            ? (1.0 - smoothstep(0.50, 0.76, earXRatio))
              * smoothstep(0.02, 0.075, p.y)
              * (1.0 - smoothstep(0.29, 0.36, p.y))
              * smoothstep(-0.02, 0.032, p.z)
            : (1.0 - smoothstep(0.40, 0.60, earXRatio))
              * smoothstep(0.03, 0.09, p.y)
              * (1.0 - smoothstep(0.21, 0.26, p.y))
              * smoothstep(-0.02, 0.045, p.z);
          // Delicate feathery inner-ear furnishing wisps sweeping from the lower inner ear edge
          #ifdef LEFT
            float earInEdge = p.x;
            pa = 1.0; pb = 0.0;
          #else
            float earInEdge = -p.x;
            pa = 0.0; pb = 1.0;
          #endif
          float tuftWisp = 0.5 + 0.5 * sin(p.y * 92.0 - earInEdge * 28.0);
          float earTuftMask = inner * smoothstep(-0.02, 0.10, earInEdge)
                            * (1.0 - smoothstep(0.11, 0.21, p.y))
                            * smoothstep(0.18, 0.78, tuftWisp) * 0.72;
        #endif

        #ifdef TAIL
          float tStrip = max(uStripes, uTailStripes);
          dark = max(dark, rings(vAlong, 5.0, 0.40) * step(0.16, vAlong) * tStrip);
          dark = max(dark, smoothstep(0.88, 0.91, vAlong) * tStrip);
          pa = rings(vAlong + 0.14, 1.0, 0.32);
          pb = 1.0 - pa;
          point = smoothstep(0.0, 0.34, vAlong);
          light = max(light, smoothstep(0.85, 0.90, vAlong) * uTuxedo * (1.0 - uPoints));
        #endif

        #ifdef ARM
          dark = max(dark, rings(vAlong, 3.0, 0.34) * step(0.32, vAlong) * uStripes);
          // Calico: upper shoulder flows seamlessly out of left orange / right charcoal flank patch into snow-white kitten mittens!
          #ifdef LEFT
            pa = (1.0 - smoothstep(0.24, 0.48, vAlong));
          #else
            pb = (1.0 - smoothstep(0.24, 0.48, vAlong));
          #endif
          // Siamese (uPoints && !uTuxedo): smooth toasted-cream flank -> chocolate stockings;
          // Ragdoll (uPoints && uTuxedo): snow-white mitten arms + signature warm taupe oval spot on viewer's RIGHT forearm!
          if (uPoints > 0.5 && uTuxedo < 0.5) {
            point = smoothstep(0.20, 0.78, vAlong);
          } else if (uPoints > 0.5 && uTuxedo > 0.5) {
            light = smoothstep(0.18, 0.48, vAlong);
            #ifndef LEFT
              float spotBand = 1.0 - smoothstep(0.05, 0.14, abs(vAlong - 0.62));
              float frontFace = smoothstep(-0.15, 0.45, normalize(vNormal).z);
              point = spotBand * frontFace * 0.82;
              light *= (1.0 - point);
            #endif
          }
        #endif

        #ifdef QUADRUPED
          // Smooth unified quadruped zone blending (legM = x, pawM = y, tailM = z, partAlong = w)
          float qLeg = vQuadPart.x;
          float qPaw = vQuadPart.y;
          float qTail = vQuadPart.z;
          float qAlong = vQuadPart.w;
          if (qLeg > 0.005) {
            float legStripe = rings(qAlong, 3.0, 0.34) * step(0.24, qAlong) * uStripes;
            dark = mix(dark, legStripe, qLeg);
            if (uPoints > 0.5 && uTuxedo < 0.5) {
              // Siamese chocolate stockings
              point = mix(point, smoothstep(0.18, 0.72, qAlong), qLeg);
            } else if (uPoints > 0.5 && uTuxedo > 0.5) {
              // Ragdoll pure snow-white plush legs & mittens
              light = mix(light, smoothstep(0.06, 0.36, qAlong), qLeg);
              point *= (1.0 - qLeg * smoothstep(0.04, 0.30, qAlong));
            }
          }
          if (qTail > 0.005) {
            float tStrip = max(uStripes, uTailStripes);
            float tDark = max(rings(qAlong, 5.0, 0.40) * step(0.16, qAlong) * tStrip, smoothstep(0.88, 0.91, qAlong) * tStrip);
            dark = mix(dark, tDark, qTail);
            pa = mix(pa, rings(qAlong + 0.14, 1.0, 0.32), qTail);
            pb = mix(pb, 1.0 - rings(qAlong + 0.14, 1.0, 0.32), qTail);
            point = mix(point, smoothstep(0.0, 0.34, qAlong), qTail);
            light = mix(light, smoothstep(0.85, 0.90, qAlong) * uTuxedo * (1.0 - uPoints), qTail);
          }
        #endif

        #ifdef PAW
          col = uPawColor;
        #else
          #ifdef EAR
            float earOuterMix = uCaodiniu > 0.5 ? 1.0 : smoothstep(0.0, 0.12, abs(p.y));
            col = mix(col, uEarOuter, uEarOuterAmt * earOuterMix);
            col = mix(col, uEarTip, uEarTipAmt * smoothstep(0.16, 0.38, abs(p.y)));
          #endif
          #ifdef ARM
            col = mix(col, uArmColor, uArmColorAmt * smoothstep(0.04, 0.28, vAlong));
          #endif
          #ifdef TAIL
            col = mix(col, uTailBase, uTailBaseAmt * smoothstep(0.0, 0.24, vAlong));
          #endif
          #ifdef QUADRUPED
            col = mix(col, uArmColor, uArmColorAmt * vQuadPart.x * smoothstep(0.04, 0.28, vQuadPart.w));
            col = mix(col, uTailBase, uTailBaseAmt * vQuadPart.z * smoothstep(0.0, 0.24, vQuadPart.w));
          #endif
          col = mix(col, uPatchA, pa * uCalico);
          col = mix(col, uPatchB, pb * uCalico);
          col = mix(col, uPoint, point * uPoints);
          col = mix(col, uDark, dark);
          col = mix(col, uLight, light);
          #ifdef EAR
            // Deepen inner ear recess slightly toward the lower canal for sculpted bowl volume
            float earBowlDepth = 1.0 - 0.18 * (1.0 - smoothstep(0.04, 0.18, p.y)) * (1.0 - smoothstep(0.0, 0.12, abs(p.x)));
            vec3 earInnerCol = uInner * earBowlDepth;
            col = mix(col, earInnerCol, inner * uInnerAmt);
            col = mix(col, uEarTuft, earTuftMask * uEarTuftAmt);
          #else
            col = mix(col, uInner, inner * uInnerAmt);
          #endif
          #ifdef QUADRUPED
            col = mix(col, uTailTip, smoothstep(0.70, 0.90, vQuadPart.w) * uTailTipAmt * vQuadPart.z);
            col = mix(col, uPawColor, vQuadPart.y);
          #endif

          // Full MCP custom spots/birthmarks support on head, body, leftArm, and rightArm!
          if (uSpotCount > 0) {
            for (int si = 0; si < ${MAX_CUSTOM_SPOTS}; si++) {
              if (si >= uSpotCount) break;
              vec4 spPos = uSpotPos[si];
              vec4 spCol = uSpotCol[si];
              vec4 spMeta = uSpotMeta[si];
              float partCode = spMeta.x;
              float rot = spMeta.y;
              float smask = 0.0;

              #if defined(CAT_BODY) || defined(QUADRUPED)
                if (partCode < 0.5) {
                  // Head spot (matches 2D head spot coordinates: +x right, -y up in 3D)
                  vec2 d = vec2(hp.x - spPos.x, hp.y - spPos.y);
                  float ca = cos(rot), sa = sin(rot);
                  vec2 rd = vec2(d.x * ca - d.y * sa, d.x * sa + d.y * ca);
                  float dist = length(rd / max(spPos.zw, vec2(0.04)));
                  smask = (1.0 - smoothstep(0.84, 1.0, dist)) * headZone * smoothstep(-0.05, 0.25, hp.z);
                } else if (partCode < 1.5) {
                  // Body spot (front torso)
                  vec2 bp = vec2(p.x / 0.68, (p.y - 0.66) / 0.56);
                  vec2 d = vec2(bp.x - spPos.x, bp.y - spPos.y);
                  float ca = cos(rot), sa = sin(rot);
                  vec2 rd = vec2(d.x * ca - d.y * sa, d.x * sa + d.y * ca);
                  float dist = length(rd / max(spPos.zw, vec2(0.04)));
                  smask = (1.0 - smoothstep(0.84, 1.0, dist)) * torsoZone * smoothstep(-0.05, 0.22, p.z);
                }
              #endif

              #ifdef ARM
                #ifdef LEFT
                  if (partCode > 1.5 && partCode < 2.5) {
                    float dAlong = abs(vAlong - spPos.x) / max(spPos.z, 0.05);
                    float fFace = smoothstep(-0.20, 0.35, normalize(vNormal).z);
                    smask = (1.0 - smoothstep(0.75, 1.0, dAlong)) * fFace;
                  }
                #else
                  if (partCode > 2.5) {
                    float dAlong = abs(vAlong - spPos.x) / max(spPos.z, 0.05);
                    float fFace = smoothstep(-0.20, 0.35, normalize(vNormal).z);
                    smask = (1.0 - smoothstep(0.75, 1.0, dAlong)) * fFace;
                  }
                #endif
              #endif

              if (smask > 0.001) {
                col = mix(col, spCol.rgb, clamp(smask * spCol.a, 0.0, 1.0));
              }
            }
          }
        #endif

        #ifdef TAIL
          // Fluffy tail tip colour (vAlong: 0 at root -> 1 at tip), feathered over the last stretch
          col = mix(col, uTailTip, smoothstep(0.70, 0.90, vAlong) * uTailTipAmt);
        #endif

        // Flocked matte-vinyl 3-point studio lighting + sculpted crease AO
        vec3 n = normalize(vNormal);
        vec3 v = normalize(vViewDir);
        float ndv = clamp(dot(n, v), 0.0, 1.0);
        vec3 Lkey = ${STUDIO_KEY_DIR};
        vec3 Lfill = ${STUDIO_FILL_DIR};
        vec3 Lrim = ${STUDIO_RIM_DIR};
        float keyLit = dot(n, Lkey);
        float fillLit = dot(n, Lfill);
        float rimLit = max(dot(n, Lrim), 0.0);

        // Directional rest-space velvet micro-fur fibers (zero swimming during squash/head turn)
        #if defined(ARM) || defined(TAIL)
          float f1 = sin(vAlong * 56.0 + cos(p.x * 92.0 + p.z * 88.0) * 1.4);
          float f2 = cos(p.x * 136.0 + p.z * 124.0 - vAlong * 38.0);
        #else
          float f1 = sin(p.x * 78.0 + cos(p.y * 26.0 + p.z * 62.0) * 1.35);
          float f2 = cos(p.x * 142.0 - sin(p.y * 42.0 + p.z * 116.0));
        #endif
        float flockNoise = (f1 * 0.58 + f2 * 0.42) * uFlockAmt * uShade;

        if ((uCapybara > 0.5 || uCaodiniu > 0.5) && uShade > 0.5) {
          // Fine isotropic plush fleece micro-fuzz for 草地牛 (soft short-pile plush) & matte micro-grain for Capybara
          float gA = sin(p.x * 165.0 + p.y * 145.0 + p.z * 155.0);
          float gB = cos(p.x * 150.0 - p.y * 170.0 + p.z * 135.0);
          float gC = sin(p.x * 260.0 - p.y * 230.0 + p.z * 210.0);
          flockNoise = uCaodiniu > 0.5
            ? (gA * gB * 0.65 + gC * 0.35) * 0.52 * uFlockAmt * uShade
            : (gA * gB) * 0.35 * uFlockAmt * uShade;
          float grainScale = uCaodiniu > 0.5
            ? 0.0028
            : mix(0.0045, 0.003, capySnoutMask);
          n = normalize(n + vec3(gA * gB, gB - gA, gC * 0.5) * grainScale);
          ndv = clamp(dot(n, v), 0.0, 1.0);
          keyLit = dot(n, Lkey);
          fillLit = dot(n, Lfill);
          rimLit = max(dot(n, Lrim), 0.0);
        }

        // Analytical sculpted crease AO & unified crown-to-ear illumination
        #if defined(CAT_BODY) || defined(QUADRUPED)
          float sculptAO = 1.0;
          if (uCapybara > 0.5) {
            float baseAO = mix(0.54, 1.0, smoothstep(0.0, 0.34, p.y));
            // Deep under-snout overhang cast shadow onto upper chest so the snout physically pops forward in 3D!
            float underSnoutAO = 1.0 - 0.38 * exp(-pow(p.x / 0.24, 2.0)) * exp(-pow((p.y - 1.31) / 0.075, 2.0)) * smoothstep(0.22, 0.48, p.z);
            // Crisp eye-socket concave shade around wide-set chill Capybara eyes
            float cEyeD = length(vec2((abs(p.x) - 0.328) / 0.105, (p.y - 1.725) / 0.075));
            float cSocketAO = 1.0 - 0.24 * (1.0 - smoothstep(0.25, 1.10, cEyeD)) * smoothstep(0.14, 0.32, p.z);
            // Snout perimeter bevel crease + nostril/philtrum micro-depth
            float snoutRing = exp(-pow(abs(length(vec2(p.x / 0.214, (p.y - 1.545) / 0.192)) - 0.98) / 0.15, 2.0)) * smoothstep(0.26, 0.52, p.z);
            float nostrilShade = (exp(-pow((abs(p.x) - 0.068) / 0.036, 2.0)) * exp(-pow((p.y - 1.652) / 0.026, 2.0))) * smoothstep(0.45, 0.72, p.z);
            float philShade = exp(-pow(p.x / 0.024, 2.0)) * smoothstep(1.43, 1.48, p.y) * (1.0 - smoothstep(1.61, 1.66, p.y)) * smoothstep(0.45, 0.72, p.z);
            // Real-time chubby arm/paw proximity shadow cast onto chest & belly
            float armCastAO = 1.0;
            #ifdef CAT_BODY
              float dArmL = length((vBodyPos - uArmShadowL.xyz) / vec3(0.30, 0.26, 0.34));
              float dArmR = length((vBodyPos - uArmShadowR.xyz) / vec3(0.30, 0.26, 0.34));
              float occL = (1.0 - smoothstep(0.32, 1.15, dArmL)) * uArmShadowL.w;
              float occR = (1.0 - smoothstep(0.32, 1.15, dArmR)) * uArmShadowR.w;
              armCastAO = 1.0 - 0.36 * clamp(occL + occR, 0.0, 1.0);
            #endif
            sculptAO = baseAO * underSnoutAO * cSocketAO * (1.0 - 0.13 * snoutRing) * (1.0 - 0.18 * nostrilShade - 0.14 * philShade) * armCastAO;
          } else if (uCaodiniu > 0.5) {
            float baseAO = mix(0.68, 1.0, smoothstep(0.0, 0.26, p.y));
            // Soft chin-underneath grounding right above the tucked arms
            float underChinAO = 1.0 - 0.18 * exp(-pow(p.x / 0.48, 2.0)) * exp(-pow((p.y - 0.98) / 0.090, 2.0)) * smoothstep(0.10, 0.48, p.z);
            // Semi-realistic brooding anime eye-socket & brow-bone AO aligned to lower squat calf face (y ≈ 1.628)
            float frontFace = smoothstep(0.22, 0.46, p.z);
            float cowEyeD = length(vec2((abs(p.x) - 0.175) / 0.150, (p.y - 1.628) / 0.082));
            float cowSocketAO = 1.0 - 0.24 * (1.0 - smoothstep(0.18, 1.12, cowEyeD)) * frontFace;
            // Smoky brow-ridge & inner brow-bone shadow sloping inward along the sleek V-brows
            float cowBrowY = 1.640 + clamp(abs(p.x) / 0.25, 0.0, 1.0) * 0.050;
            float cowBrowAO = 1.0 - 0.22 * exp(-pow((p.y - cowBrowY) / 0.034, 2.0)) * (1.0 - smoothstep(0.22, 0.29, abs(p.x))) * frontFace;
            // Soft smoky glabella brow-knit shadow halo around the painted vertical furrow
            float cowGlabellaAO = 1.0 - 0.24 * exp(-pow(p.x / 0.045, 2.0)) * exp(-pow((p.y - 1.690) / 0.062, 2.0)) * frontFace;
            // Iconic tiny horizontal lower-lip / chin-dimple shadow right under the serious pout mouth ("委屈嘴硬")
            float cowChinDimple = 1.0 - 0.30 * exp(-pow(p.x / 0.068, 2.0)) * exp(-pow((p.y - 1.242) / 0.018, 2.0)) * frontFace;
            // Soft subtle arm contact grounding onto lower belly
            float armCastAO = 1.0;
            #ifdef CAT_BODY
              float dArmL = length((vBodyPos - uArmShadowL.xyz) / vec3(0.28, 0.24, 0.32));
              float dArmR = length((vBodyPos - uArmShadowR.xyz) / vec3(0.28, 0.24, 0.32));
              float occL = (1.0 - smoothstep(0.32, 1.12, dArmL)) * uArmShadowL.w;
              float occR = (1.0 - smoothstep(0.32, 1.12, dArmR)) * uArmShadowR.w;
              armCastAO = 1.0 - 0.20 * clamp(occL + occR, 0.0, 1.0);
            #endif
            sculptAO = baseAO * underChinAO * cowSocketAO * cowBrowAO * cowGlabellaAO * cowChinDimple * armCastAO;
          } else {
            float earJoin = smoothstep(1.66, 1.94, p.y);
            keyLit = mix(keyLit, max(keyLit, 0.56), earJoin * 0.55);
            float baseAO = mix(0.68, 1.0, smoothstep(0.0, 0.28, p.y));
            float neckBand = exp(-pow((p.y - 1.26) / 0.085, 2.0));
            float chinFront = smoothstep(0.05, 0.40, p.z);
            float neckAO = 1.0 - neckBand * mix(0.08, 0.28, chinFront);
            float eyeDistL = length(vec2((abs(p.x) - 0.232) / 0.16, (p.y - 1.665) / 0.14));
            float socketAO = 1.0 - 0.19 * (1.0 - smoothstep(0.32, 1.15, eyeDistL)) * smoothstep(0.18, 0.34, p.z);
            // Subtle warm under-muzzle & chin-pillow dimple grounding
            float muzzleShadow = exp(-pow(p.x / 0.16, 2.0)) * exp(-pow((p.y - 1.41) / 0.055, 2.0)) * smoothstep(0.24, 0.42, p.z);
            sculptAO = baseAO * neckAO * socketAO * (1.0 - 0.07 * muzzleShadow);
          }
        #else
          float sculptAO = 1.0;
        #endif
        #ifdef PAW
          float frontPaw = smoothstep(0.18, 0.68, p.z) * smoothstep(-0.28, 0.20, p.y);
          if (uCaodiniu > 0.5) {
            // Single clean central cow-hoof cleft groove (no feline 3-toe grooves!)
            float hoofCleft = exp(-pow(p.x / 0.085, 2.0));
            sculptAO *= (1.0 - hoofCleft * frontPaw * 0.48);
          } else {
            float toeGroove = exp(-pow((abs(p.x) - 0.31) / 0.082, 2.0));
            sculptAO *= (1.0 - toeGroove * frontPaw * (uCapybara > 0.5 ? 0.42 : 0.30));
          }
        #endif
        #ifdef EAR
          if (uCapybara > 0.5 || uCaodiniu > 0.5) {
            float earBaseJoin = mix(0.68, 1.0, smoothstep(-0.04, 0.07, p.y));
            float earCupAO = 1.0 - inner * (1.0 - smoothstep(0.03, 0.18, p.y)) * 0.24;
            sculptAO *= earBaseJoin * earCupAO;
          } else {
            keyLit = mix(keyLit, 0.56, 0.40);
            float earBaseJoin = mix(0.84, 1.0, smoothstep(-0.04, 0.06, p.y));
            float earCupAO = 1.0 - inner * (1.0 - smoothstep(0.05, 0.22, p.y)) * 0.14;
            sculptAO *= earBaseJoin * earCupAO;
          }
        #endif

        #ifdef ARM
          if (uCapybara > 0.5 || uCaodiniu > 0.5) {
            sculptAO *= mix(0.78, 1.0, smoothstep(0.0, 0.24, vAlong));
          }
        #endif

        vec3 flatCol = col;
        vec3 litCol = col * (1.0 + flockNoise * ((uCapybara > 0.5 || uCaodiniu > 0.5) ? 0.006 : 0.026));

        // Inner-ear backlit subsurface translucency + thin upper ear-rim warm glow + paw velvet softness
        #ifdef EAR
          float thinRim = smoothstep(0.08, 0.28, abs(p.y)) * pow(1.0 - ndv, 1.85);
          litCol += uSssColor * inner * uInnerAmt * (0.24 + 0.38 * (1.0 - ndv)) * (uCapybara > 0.5 ? 0.24 : 0.50);
          litCol += uSssColor * thinRim * (0.20 + 0.45 * rimLit) * (uIsDarkFur > 0.5 ? 0.14 : 0.24);
        #endif
        #ifdef PAW
          litCol += uSssColor * pow(1.0 - ndv, 2.2) * (uCapybara > 0.5 ? 0.06 : 0.11);
          litCol += vec3(0.022, 0.019, 0.017) * max(0.0, -n.y);
        #endif

        vec3 Hkey = normalize(Lkey + v);
        vec3 Hfill = normalize(Lfill + v);
        // Kajiya-Kay-inspired anisotropic fur silk band across curved crown, cheeks & flanks
        vec3 furT = normalize(vec3(n.y * 0.28, -max(0.25, abs(n.x) + abs(n.z)), n.y * 0.12));
        float tdh = dot(furT, Hkey);
        float anisoSilk = pow(sqrt(max(0.0, 1.0 - tdh * tdh)), 14.0) * smoothstep(-0.25, 0.85, keyLit);
        float velvetSpec = pow(max(dot(n, Hkey), 0.0), 18.0);
        float flockVelvet = pow(1.0 - ndv, 1.95) * (1.0 + flockNoise * 0.09) * uVelvetSheen;

        if (uIsDarkFur > 0.5) {
          // Obsidian velvet designer vinyl: silky anisotropic crown sheen, cool-indigo softbox & crisp silver-fuzz rim
          float velvetKey = pow(smoothstep(-0.35, 0.95, keyLit), 1.50);
          float velvetFill = smoothstep(-0.20, 0.85, fillLit) * 0.32;
          float softboxSpec = pow(max(dot(n, Hkey), 0.0), 9.0);
          float satinSpec = pow(max(dot(n, Hkey), 0.0), 36.0);
          vec3 sheen = vec3(0.016, 0.018, 0.028) * velvetKey
                     + vec3(0.009, 0.012, 0.020) * velvetFill
                     + vec3(0.036, 0.039, 0.052) * softboxSpec * (1.0 + flockNoise * 0.07)
                     + vec3(0.026, 0.028, 0.040) * anisoSilk * uVelvetSheen
                     + vec3(0.034, 0.036, 0.046) * satinSpec;
          float rimMask = pow(1.0 - ndv, 2.25) * (0.42 + 0.58 * rimLit);
          vec3 rimGlow = vec3(0.072, 0.080, 0.110) * rimMask * (1.0 + flockNoise * 0.09) * uVelvetSheen;
          float microSSS = max(0.0, 1.0 - abs(keyLit)) * (1.0 - ndv * 0.65);
          vec3 darkSSS = uSssColor * microSSS * 0.16;
          litCol = (litCol + sheen + darkSSS) * sculptAO + rimGlow;
        } else if (uCapybara > 0.5) {
          // Sculpted Vinyl Blind-Box Toy Studio Shading: rich caramel shadow falloff + wide softbox specular + satin nose gloss!
          float wrap = smoothstep(-0.24, 0.92, keyLit);
          vec3 shadowTint = vec3(0.46, 0.36, 0.33);
          vec3 keyLight = mix(shadowTint, vec3(1.10, 1.04, 0.95), wrap);
          vec3 fillLight = vec3(0.76, 0.86, 1.04) * max(0.0, fillLit * 0.55 + 0.35) * 0.14;
          vec3 bounceLight = vec3(1.02, 0.90, 0.78) * max(0.0, -n.y) * 0.11;
          litCol = litCol * (keyLight + fillLight + bounceLight) * sculptAO;

          #if defined(ARM) || defined(PAW) || defined(TAIL)
            float limbCyl = mix(0.66, 1.06, smoothstep(-0.55, 0.62, n.y));
            float limbContour = 1.0 - 0.16 * pow(1.0 - ndv, 1.8) * (1.0 - rimLit);
            litCol *= limbCyl * limbContour;
          #endif

          // Warm creamy subsurface wrap along shadow terminator
          float termSSS = max(0.0, 1.0 - abs(keyLit * 1.10)) * (1.0 - ndv * 0.50);
          litCol += vec3(1.0, 0.72, 0.54) * flatCol * termSSS * 0.22;

          // Broad studio softbox highlight across forehead crown, snout bridge, cheeks, shoulders & tummy
          float broadToySpec = pow(max(dot(n, Hkey), 0.0), 10.0) * 0.155
                             + pow(max(dot(n, Hfill), 0.0), 8.0) * 0.048;
          // Crisp satin-vinyl clearcoat glint (extra creamy satin shine on paws & snout dome!)
          float satinCoat = pow(max(dot(n, Hkey), 0.0), 42.0) * mix(0.11, 0.24, capySnoutMask);
          #ifdef PAW
            satinCoat = pow(max(dot(n, Hkey), 0.0), 34.0) * 0.20;
          #endif
          litCol += vec3(1.0, 0.97, 0.91) * (broadToySpec + satinCoat) * (0.45 + 0.55 * sculptAO);

          // Crisp back-top studio rim separating the silhouette cleanly on both dark & white backgrounds
          float rimFres = pow(1.0 - ndv, 2.30) * (0.28 + 0.72 * smoothstep(0.05, 0.90, rimLit));
          litCol += vec3(1.0, 0.95, 0.88) * rimFres * 0.175;
        } else if (uCaodiniu > 0.5) {
          // 1:1 Original viral 草地牛 clean smooth matte-satin 3D cartoon render shading:
          // creamy-white studio wrap, soft cool-neutral shadows, gentle satin rolloff!
          float wrap = smoothstep(-0.34, 0.90, keyLit);
          vec3 shadowTint = vec3(0.64, 0.62, 0.60);
          vec3 keyLight = mix(shadowTint, vec3(1.06, 1.04, 1.01), wrap);
          vec3 fillLight = vec3(0.86, 0.90, 0.96) * max(0.0, fillLit * 0.52 + 0.38) * 0.15;
          vec3 bounceLight = vec3(0.95, 0.93, 0.89) * max(0.0, -n.y) * 0.10;
          litCol = litCol * (keyLight + fillLight + bounceLight) * sculptAO;

          #if defined(ARM) || defined(PAW) || defined(TAIL)
            float limbCyl = mix(0.76, 1.04, smoothstep(-0.55, 0.62, n.y));
            float limbContour = 1.0 - 0.10 * pow(1.0 - ndv, 1.8) * (1.0 - rimLit);
            litCol *= limbCyl * limbContour;
          #endif

          // Soft warm creamy wrap along shadow terminator
          float termSSS = max(0.0, 1.0 - abs(keyLit * 1.10)) * (1.0 - ndv * 0.52);
          litCol += vec3(0.96, 0.92, 0.88) * flatCol * termSSS * 0.14;

          // Subtle clean matte-satin toy highlight (zero rough noise, zero harsh pec glare)
          float fuzzSpec = pow(max(dot(n, Hkey), 0.0), 10.0) * 0.075;
          #ifdef PAW
            fuzzSpec += pow(max(dot(n, Hkey), 0.0), 22.0) * 0.10;
          #endif
          litCol += vec3(1.0, 0.97, 0.93) * fuzzSpec * (0.45 + 0.55 * sculptAO);

          // Signature plush peach-fuzz grazing rim halo (creamy-white on fur, warm mocha on dark espresso hair & ears!)
          float plushRim = pow(1.0 - ndv, 1.95) * (0.36 + 0.64 * smoothstep(-0.05, 0.90, rimLit));
          vec3 rimTint = mix(vec3(0.99, 0.97, 0.94), vec3(0.58, 0.46, 0.39), dark);
          litCol += rimTint * plushRim * (0.20 + flockNoise * 0.06);
        } else {
          // Creamy cashmere-flocked designer toy: gallery wrap + silky double-coat fur sheen + warm bounce
          float wrap = smoothstep(-0.34, 0.92, keyLit);
          vec3 shadowTint = vec3(0.71, 0.68, 0.76);
          vec3 keyLight = mix(shadowTint, vec3(1.04, 1.01, 0.96), wrap);
          vec3 fillLight = vec3(0.76, 0.86, 1.04) * max(0.0, fillLit) * 0.12;
          vec3 bounceLight = vec3(1.00, 0.92, 0.84) * max(0.0, -n.y) * 0.08;
          litCol = litCol * (keyLight + fillLight + bounceLight) * sculptAO;

          #if defined(ARM) || defined(PAW) || defined(TAIL)
            float limbCyl = mix(0.82, 1.02, smoothstep(-0.65, 0.50, n.y));
            float limbContour = 1.0 - 0.12 * pow(1.0 - ndv, 1.8) * (1.0 - rimLit);
            litCol *= limbCyl * limbContour;
          #endif

          float termSSS = max(0.0, 1.0 - abs(keyLit * 1.15)) * (1.0 - ndv * 0.55);
          litCol += uSssColor * flatCol * termSSS * 0.17;
          // Silky anisotropic cashmere luster + grazing peach-fuzz velvet halo (shines on British Blue & Ragdoll!)
          litCol += mix(flatCol, vec3(0.98, 0.97, 0.95), 0.36) * anisoSilk * 0.036 * uVelvetSheen;
          litCol += mix(flatCol, vec3(0.96, 0.97, 1.0), 0.34) * flockVelvet * 0.056;
          litCol += vec3(0.028, 0.026, 0.024) * velvetSpec * 0.45;
          float rimFres = pow(1.0 - ndv, 2.45) * smoothstep(0.10, 0.92, rimLit);
          litCol += vec3(0.94, 0.97, 1.0) * rimFres * 0.125 * uVelvetSheen;
        }

        col = mix(flatCol, litCol, uShade);
        col = studioTone(col);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `;

    return new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader,
      fragmentShader,
      defines,
    });
  }

  public applyPalette(p: FurPalette3D, spots: CatSpot[] = []): void {
    const setColor = (key: string, hex: string) => {
      (this.uniforms[key].value as THREE.Color).set(hex);
    };
    setColor('uFur', p.fur);
    setColor('uLight', p.light);
    setColor('uDark', p.dark);
    setColor('uPatchA', p.patchA);
    setColor('uPatchB', p.patchB);
    setColor('uPoint', p.point);
    setColor('uInner', p.inner);
    setColor('uPawColor', p.paw);
    this.uniforms.uStripes.value = p.stripes;
    this.uniforms.uMuzzle.value = p.muzzle;
    this.uniforms.uBib.value = p.bib;
    this.uniforms.uCalico.value = p.calico;
    this.uniforms.uTuxedo.value = p.tuxedo;
    this.uniforms.uPoints.value = p.points;
    this.uniforms.uCapybara.value = p.capybara ?? 0;
    this.uniforms.uCaodiniu.value = p.caodiniu ?? 0;
    this.uniforms.uInnerAmt.value = p.innerAmt;
    this.uniforms.uShade.value = p.shade;
    this.uniforms.uIsDarkFur.value = p.isDarkFur ? 1.0 : 0.0;
    this.uniforms.uFlockAmt.value = p.shade > 0.01 ? 1.0 : 0.0;
    this.uniforms.uVelvetSheen.value = p.velvetSheen ?? 1.0;
    setColor('uSssColor', p.isDarkFur ? '#4a2838' : '#ff9e8e');
    if (p.earOuter) {
      setColor('uEarOuter', p.earOuter);
      this.uniforms.uEarOuterAmt.value = 1.0;
    } else {
      this.uniforms.uEarOuterAmt.value = 0.0;
    }
    if (p.earTip) {
      setColor('uEarTip', p.earTip);
      this.uniforms.uEarTipAmt.value = 1.0;
    } else {
      this.uniforms.uEarTipAmt.value = 0.0;
    }
    if (p.earTuft) {
      setColor('uEarTuft', p.earTuft);
      this.uniforms.uEarTuftAmt.value = 1.0;
    } else {
      this.uniforms.uEarTuftAmt.value = 0.0;
    }
    if (p.armColor) {
      setColor('uArmColor', p.armColor);
      this.uniforms.uArmColorAmt.value = 1.0;
    } else {
      this.uniforms.uArmColorAmt.value = 0.0;
    }
    if (p.tailBase) {
      setColor('uTailBase', p.tailBase);
      this.uniforms.uTailBaseAmt.value = 1.0;
    } else {
      this.uniforms.uTailBaseAmt.value = 0.0;
    }
    if (p.tailTip) {
      setColor('uTailTip', p.tailTip);
      this.uniforms.uTailTipAmt.value = 1.0;
    } else {
      this.uniforms.uTailTipAmt.value = 0.0;
    }
    this.uniforms.uTailStripes.value = p.tailStripes ?? p.stripes;

    const list = Array.isArray(spots) ? spots.slice(0, MAX_CUSTOM_SPOTS) : [];
    const posArr = this.uniforms.uSpotPos.value as THREE.Vector4[];
    const colArr = this.uniforms.uSpotCol.value as THREE.Vector4[];
    const metaArr = this.uniforms.uSpotMeta.value as THREE.Vector4[];
    const tmpCol = new THREE.Color();
    this.uniforms.uSpotCount.value = list.length;

    for (let i = 0; i < list.length; i++) {
      const sp = list[i];
      const partCode =
        sp.part === 'head' ? 0 : sp.part === 'body' ? 1 : sp.part === 'leftArm' ? 2 : 3;
      if (partCode === 0) {
        posArr[i].set(sp.x, -sp.y, Math.max(0.06, sp.rx / 55), Math.max(0.06, sp.ry / 45));
      } else if (partCode === 1) {
        posArr[i].set(sp.x, -sp.y, Math.max(0.06, sp.rx / 65), Math.max(0.06, sp.ry / 65));
      } else {
        posArr[i].set(
          Math.max(0.08, Math.min(0.92, sp.x)),
          sp.y || 0,
          Math.max(0.06, sp.rx / 95),
          Math.max(0.06, sp.ry / 30),
        );
      }
      try {
        tmpCol.set(sp.color || '#3c3634');
      } catch {
        tmpCol.set('#3c3634');
      }
      colArr[i].set(tmpCol.r, tmpCol.g, tmpCol.b, sp.opacity ?? 0.85);
      metaArr[i].set(partCode, -(sp.rotation || 0), 0, 0);
    }
  }
}
