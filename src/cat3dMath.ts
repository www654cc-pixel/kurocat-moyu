export interface CameraDistanceParams {
  baseDistance: number;
  aspectFitDistance: number;
  renderScale: number;
  /** The native desktop window already applies renderScale to its dimensions. */
  nativeWindowScaleHandled: boolean;
  /** Actual native-window scale relative to the current keyboard layout. */
  nativeWindowScale?: number;
}

export function computeNativeWindowScale(layoutId: string, width: number, height: number): number {
  const [baseW, baseH] = layoutId === '108' ? [540, 456] : layoutId === '98' ? [480, 450] : [420, 440];
  const safeW = Number.isFinite(width) && width > 0 ? width : baseW;
  const safeH = Number.isFinite(height) && height > 0 ? height : baseH;
  return Math.max(0.01, Math.min(safeW / baseW, safeH / baseH));
}

/**
 * Keeps desktop 3D scaling linear with the native window, while preserving the
 * independent camera zoom used by OBS and other fixed-viewport renderers.
 */
export function compute3DCameraDistance(params: CameraDistanceParams): number {
  const base = Number.isFinite(params.baseDistance) ? Math.max(0.001, params.baseDistance) : 0.001;
  const aspectFit = Number.isFinite(params.aspectFitDistance)
    ? Math.max(0.001, params.aspectFitDistance)
    : 0.001;
  const rawScale = Number.isFinite(params.renderScale) ? params.renderScale : 1;
  const nativeScale = params.nativeWindowScale && params.nativeWindowScale > 0
    ? params.nativeWindowScale
    : 1;
  const scale = params.nativeWindowScaleHandled
    ? Math.max(0.05, Math.min(2, rawScale / nativeScale))
    : Math.max(0.25, Math.min(2, rawScale));
  return Math.max(base, aspectFit) / scale;
}
