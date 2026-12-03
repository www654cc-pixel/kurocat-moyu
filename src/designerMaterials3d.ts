import * as THREE from 'three';

/**
 * Shared 3-Point Pop Mart Display-Case Studio Lighting Rig (GLSL ES 1.00 safe for WebGL1 & WebGL2).
 * Key:   warm overhead softbox (-0.34, 0.78, 0.54)
 * Fill:  cool studio sky fill  ( 0.76, 0.24, 0.50)
 * Rim:   crisp back-top rim    ( 0.16, 0.54,-0.82)
 */
export const STUDIO_KEY_DIR = 'normalize(vec3(-0.34, 0.78, 0.54))';
export const STUDIO_FILL_DIR = 'normalize(vec3(0.76, 0.24, 0.50))';
export const STUDIO_RIM_DIR = 'normalize(vec3(0.16, 0.54, -0.82))';

export const STUDIO_TONEMAP_GLSL = `
vec3 studioTone(vec3 x) {
  vec3 lo = max(x, vec3(0.0));
  vec3 knee = max(lo - 0.85, vec3(0.0));
  vec3 rolled = 0.85 + 0.15 * (knee / (vec3(0.15) + knee));
  return clamp(mix(lo, rolled, step(vec3(0.85), lo)), vec3(0.0), vec3(1.0));
}
`;

export interface StudioToyMaterialOptions {
  color: string;
  roughness?: number;
  metalness?: number;
  clearcoat?: number;
  velvet?: number;
  rimColor?: string;
  rimStrength?: number;
  sssColor?: string;
  sssStrength?: number;
  emissive?: string;
  emissiveStrength?: number;
  selfLit?: number;
  transparent?: boolean;
  opacity?: number;
  side?: THREE.Side;
  depthTest?: boolean;
  depthWrite?: boolean;
  polygonOffset?: boolean;
  polygonOffsetFactor?: number;
  polygonOffsetUnits?: number;
  towardEyeLift?: number;
  vertexColors?: boolean;
  instancedColor?: boolean;
  map?: THREE.Texture | null;
}

export interface StudioToyMaterial extends THREE.ShaderMaterial {
  color: THREE.Color;
  opacity: number;
  setIs3D(is3D: boolean): void;
  setUseVertexColors(enabled: boolean): void;
  setEmissive(color: string | THREE.Color, strength?: number): void;
  setMap(tex: THREE.Texture | null): void;
}

export function createStudioToyMaterial(opts: StudioToyMaterialOptions): StudioToyMaterial {
  const defines: Record<string, number> = {};
  if (opts.instancedColor) defines.USE_STUDIO_INSTANCING_COLOR = 1;
  if (opts.map) defines.USE_STUDIO_MAP = 1;

  const initOpacity = opts.opacity ?? 1.0;

  const mat = new THREE.ShaderMaterial({
    defines,
    uniforms: {
      uBase: { value: new THREE.Color(opts.color) },
      uOpacity: { value: initOpacity },
      uRoughness: { value: THREE.MathUtils.clamp(opts.roughness ?? 0.48, 0.04, 1.0) },
      uMetalness: { value: THREE.MathUtils.clamp(opts.metalness ?? 0.0, 0.0, 1.0) },
      uClearcoat: { value: THREE.MathUtils.clamp(opts.clearcoat ?? 0.0, 0.0, 1.5) },
      uVelvet: { value: THREE.MathUtils.clamp(opts.velvet ?? 0.0, 0.0, 1.5) },
      uRimCol: { value: new THREE.Color(opts.rimColor ?? '#e4eeff') },
      uRimStrength: { value: opts.rimStrength ?? 0.24 },
      uSssCol: { value: new THREE.Color(opts.sssColor ?? '#ff9d8c') },
      uSssStrength: { value: opts.sssStrength ?? 0.0 },
      uEmissive: { value: new THREE.Color(opts.emissive ?? '#000000') },
      uEmissiveStrength: { value: opts.emissiveStrength ?? 0.0 },
      uSelfLit: { value: opts.selfLit ?? 0.0 },
      uTowardEyeLift: { value: opts.towardEyeLift ?? 0.0 },
      uVColorMix: { value: opts.vertexColors ? 1.0 : 0.0 },
      uMap: { value: opts.map ?? null },
      uIs3D: { value: 1.0 },
    },
    transparent: Boolean(opts.transparent),
    side: opts.side ?? THREE.FrontSide,
    depthTest: opts.depthTest ?? true,
    depthWrite: opts.depthWrite ?? !opts.transparent,
    polygonOffset: Boolean(opts.polygonOffset),
    polygonOffsetFactor: opts.polygonOffsetFactor ?? 0,
    polygonOffsetUnits: opts.polygonOffsetUnits ?? 0,
    vertexColors: Boolean(opts.vertexColors),
    vertexShader: `
      uniform float uTowardEyeLift;
      uniform float uVColorMix;
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      varying vec3 vStudioVColor;
      varying vec2 vUv;

      void main() {
        vUv = uv;
        vStudioVColor = vec3(1.0);
        #ifdef USE_COLOR
          vStudioVColor *= mix(vec3(1.0), color.rgb, uVColorMix);
        #endif
        #ifdef USE_INSTANCING_COLOR
          vStudioVColor *= instanceColor.rgb;
        #endif

        vec3 objNormal = normal;
        vec4 mvPosition = vec4(position, 1.0);

        #ifdef USE_INSTANCING
          mvPosition = instanceMatrix * mvPosition;
          mat3 instMat = mat3(instanceMatrix);
          objNormal /= max(vec3(1e-5), vec3(dot(instMat[0], instMat[0]), dot(instMat[1], instMat[1]), dot(instMat[2], instMat[2])));
          objNormal = instMat * objNormal;
        #endif

        mvPosition = modelViewMatrix * mvPosition;
        if (uTowardEyeLift > 0.0001) {
          mvPosition.xyz -= normalize(mvPosition.xyz) * uTowardEyeLift;
        }

        vViewPos = -mvPosition.xyz;
        vNormalV = normalize(normalMatrix * objNormal);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform vec3 uBase;
      uniform float uOpacity;
      uniform float uRoughness;
      uniform float uMetalness;
      uniform float uClearcoat;
      uniform float uVelvet;
      uniform vec3 uRimCol;
      uniform float uRimStrength;
      uniform vec3 uSssCol;
      uniform float uSssStrength;
      uniform vec3 uEmissive;
      uniform float uEmissiveStrength;
      uniform float uSelfLit;
      uniform float uIs3D;
      #ifdef USE_STUDIO_MAP
        uniform sampler2D uMap;
      #endif

      varying vec3 vNormalV;
      varying vec3 vViewPos;
      varying vec3 vStudioVColor;
      varying vec2 vUv;

      ${STUDIO_TONEMAP_GLSL}

      void main() {
        vec3 baseCol = uBase * vStudioVColor;
        float outAlpha = uOpacity;

        #ifdef USE_STUDIO_MAP
          vec4 texel = texture2D(uMap, vUv);
          baseCol *= texel.rgb;
          outAlpha *= texel.a;
        #endif

        if (outAlpha < 0.004) discard;

        vec3 col = baseCol + uEmissive * uEmissiveStrength;
        if (uIs3D > 0.5) {
          vec3 N = normalize(vNormalV);
          if (!gl_FrontFacing) N = -N;
          vec3 V = normalize(vViewPos);

          vec3 Lkey = ${STUDIO_KEY_DIR};
          vec3 Lfill = ${STUDIO_FILL_DIR};
          vec3 Lrim = ${STUDIO_RIM_DIR};

          float ndv = clamp(dot(N, V), 0.0, 1.0);
          float ndlKey = dot(N, Lkey);
          float ndlFill = dot(N, Lfill);
          float ndlRim = max(dot(N, Lrim), 0.0);

          // Soft wrap studio diffuse: warm softbox key + cool studio sky fill + subtle desk bounce
          float wrapKey = smoothstep(-0.35, 0.95, ndlKey * 0.5 + 0.5);
          float fillAmt = max(0.0, ndlFill * 0.55 + 0.45);
          float bounceAmt = max(0.0, -N.y) * 0.12;

          vec3 diffuseTerm = baseCol * (
            vec3(1.03, 0.99, 0.94) * mix(0.46, 1.06, wrapKey) * (1.0 - 0.55 * uMetalness)
            + vec3(0.76, 0.86, 1.02) * (fillAmt * 0.20) * (1.0 - 0.60 * uMetalness)
            + vec3(0.95, 0.92, 0.88) * bounceAmt * (1.0 - 0.50 * uMetalness)
          );

          // Primary roughness-controlled specular lobe (vinyl satin -> brushed champagne metal)
          vec3 Hkey = normalize(Lkey + V);
          vec3 Hfill = normalize(Lfill + V);
          float specExp = mix(110.0, 10.0, pow(uRoughness, 0.85));
          float specNorm = mix(0.28, 0.09, uRoughness);
          float rawSpec = pow(max(dot(N, Hkey), 0.0), specExp) * specNorm
                        + pow(max(dot(N, Hfill), 0.0), specExp * 0.72) * specNorm * 0.35;
          vec3 specTint = mix(vec3(1.0, 0.98, 0.95), max(baseCol * 1.18, vec3(0.22)), uMetalness);
          vec3 specTerm = specTint * rawSpec * mix(0.32, 1.15, max(1.0 - uRoughness * 0.75, uMetalness));

          // Secondary sharp clearcoat resin/ceramic gloss lobe
          float coatSpec = pow(max(dot(N, Hkey), 0.0), 96.0) * 0.52
                         + pow(max(dot(N, Hfill), 0.0), 64.0) * 0.16;
          float coatFres = pow(1.0 - ndv, 3.2) * 0.24;
          vec3 coatTerm = vec3(1.0, 0.99, 0.97) * (coatSpec + coatFres) * uClearcoat;

          // Velvet grazing fabric sheen (Charlie-inspired silhouette lift)
          float velvetTermAmt = pow(1.0 - ndv, 1.9) * (0.45 + 0.55 * max(0.0, ndlKey * 0.5 + 0.5)) * uVelvet;
          vec3 velvetTerm = mix(baseCol, uRimCol, 0.42) * velvetTermAmt * 0.48;

          // Warm SSS wrap glow in shadow terminator
          float sssWrap = max(0.0, 1.0 - abs(ndlKey)) * pow(1.0 - ndv * 0.65, 1.5);
          vec3 sssTerm = uSssCol * baseCol * sssWrap * uSssStrength * 0.85;

          // Back-top studio rim + gentle viewing-angle Fresnel
          float rimMask = pow(1.0 - ndv, 2.35) * (0.35 + 0.65 * pow(max(0.0, ndlRim * 0.5 + 0.5), 1.3));
          vec3 metalRefl = baseCol * pow(1.0 - ndv, 2.2) * uMetalness * 0.55;
          vec3 rimTerm = uRimCol * rimMask * (uRimStrength + uMetalness * 0.28) + metalRefl;

          vec3 litCol = diffuseTerm + specTerm + coatTerm + velvetTerm + sssTerm + rimTerm;
          col = mix(litCol, baseCol, clamp(uSelfLit, 0.0, 1.0))
              + (specTerm * 0.55 + coatTerm * 0.65) * clamp(uSelfLit, 0.0, 1.0)
              + uEmissive * uEmissiveStrength;
          col = studioTone(col);
        }

        gl_FragColor = vec4(col, outAlpha);
        #include <colorspace_fragment>
      }
    `,
  }) as unknown as StudioToyMaterial;

  Object.defineProperty(mat, 'color', {
    get: () => mat.uniforms.uBase.value as THREE.Color,
    set: (v: THREE.Color | string | number) => {
      if (v instanceof THREE.Color) {
        (mat.uniforms.uBase.value as THREE.Color).copy(v);
      } else {
        (mat.uniforms.uBase.value as THREE.Color).set(v);
      }
    },
    enumerable: true,
    configurable: true,
  });

  Object.defineProperty(mat, 'opacity', {
    get: () => mat.uniforms.uOpacity.value as number,
    set: (v: number) => {
      mat.uniforms.uOpacity.value = v;
    },
    enumerable: true,
    configurable: true,
  });

  mat.setIs3D = (is3D: boolean) => {
    mat.uniforms.uIs3D.value = is3D ? 1.0 : 0.0;
  };

  mat.setUseVertexColors = (enabled: boolean) => {
    mat.uniforms.uVColorMix.value = enabled ? 1.0 : 0.0;
  };

  mat.setEmissive = (color: string | THREE.Color, strength?: number) => {
    if (color instanceof THREE.Color) {
      (mat.uniforms.uEmissive.value as THREE.Color).copy(color);
    } else {
      (mat.uniforms.uEmissive.value as THREE.Color).set(color);
    }
    if (strength !== undefined) {
      mat.uniforms.uEmissiveStrength.value = strength;
    }
  };

  mat.setMap = (tex: THREE.Texture | null) => {
    mat.uniforms.uMap.value = tex;
  };

  return mat;
}
