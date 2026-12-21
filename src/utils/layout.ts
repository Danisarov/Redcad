import type {NetBody, NetPlan} from '../types/net';

export const PX_PER_WIDTH_UNIT = 4.2; // horizontal pixels per visual width unit
export const PX_PER_BZ_DEPTH = 3.2; // vertical pixels per braza depth (110 bz => 352 px)
export const TOP_TABLE_HEIGHT = 186;
export const BOTTOM_TABLE_HEIGHT = 114;
export const BLUEPRINT_ORIGIN_X = 240; // space on left for row headers & era legend
export const BLUEPRINT_ORIGIN_Y = 60 + TOP_TABLE_HEIGHT; // top edge of the net body (cork line)

export interface ComputedBodyLayout {
  body: NetBody;
  index: number;
  x: number;
  width: number;
  topY: number;
  bottomStartY: number; // left bottom edge
  bottomEndY: number; // right bottom edge
  reinetaTopH: number;
  refuerzoTopH: number;
  reinetaBottomH: number;
  refuerzoBottomH: number;
}

export interface PlanLayout {
  bodies: ComputedBodyLayout[];
  totalWidth: number;
  netRightX: number;
  maxDepthBz: number;
  maxBottomY: number;
  canvasWidth: number;
  canvasHeight: number;
}

export function computePlanLayout(plan: NetPlan): PlanLayout {
  const maxDepthBz = Math.max(
    110,
    ...plan.bodies.map((b) => Math.max(b.depthStartBz, b.depthEndBz))
  );

  let cursorX = BLUEPRINT_ORIGIN_X;
  const bodies: ComputedBodyLayout[] = plan.bodies.map((body, index) => {
    const width = Math.max(60, body.widthUnits * PX_PER_WIDTH_UNIT);
    const topY = BLUEPRINT_ORIGIN_Y;
    const bottomStartY = topY + Math.max(12, body.depthStartBz) * PX_PER_BZ_DEPTH;
    const bottomEndY = topY + Math.max(12, body.depthEndBz) * PX_PER_BZ_DEPTH;

    const reinetaTopH = body.reinetaTop?.trim() ? 30 : 0;
    const refuerzoTopH = body.refuerzoTop?.trim() ? (body.refuerzoTopRows ?? 1) * 18 : 0;
    const reinetaBottomH = body.reinetaBottom?.trim() ? 28 : 0;
    const refuerzoBottomH = body.refuerzoBottom?.trim()
      ? body.refuerzoBottomExtra?.trim()
        ? 36
        : 22
      : 0;

    const computed: ComputedBodyLayout = {
      body,
      index,
      x: cursorX,
      width,
      topY,
      bottomStartY,
      bottomEndY,
      reinetaTopH,
      refuerzoTopH,
      reinetaBottomH,
      refuerzoBottomH,
    };

    cursorX += width;
    return computed;
  });

  const maxBottomY = BLUEPRINT_ORIGIN_Y + maxDepthBz * PX_PER_BZ_DEPTH;

  return {
    bodies,
    totalWidth: cursorX - BLUEPRINT_ORIGIN_X,
    netRightX: cursorX,
    maxDepthBz,
    maxBottomY,
    canvasWidth: cursorX + 180,
    canvasHeight: maxBottomY + 42 + BOTTOM_TABLE_HEIGHT + 70,
  };
}

export function lerpBottomY(layout: ComputedBodyLayout, x: number): number {
  const t = layout.width === 0 ? 0 : (x - layout.x) / layout.width;
  const clamped = Math.max(0, Math.min(1, t));
  return layout.bottomStartY + (layout.bottomEndY - layout.bottomStartY) * clamped;
}
