import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  CAD_FONT_FAMILIES,
  ERA_PALETTES,
  LINE_STYLES,
  LINE_WEIGHTS,
  getStrokeDash,
  type BlockKind,
  type CadEntity,
  type CadLayer,
  type CadModelTransform,
  type CadTool,
  type CadViewport,
  type HatchPatternType,
  type IsoPlane,
  type LineStyleType,
  type MeasureUnit,
  type NetPlan,
  type OsnapSettings,
  type Point2D,
  type TextDecorationMode,
} from '../types/net';
import {
  bodyMatchesSelectionBox,
  entityMatchesSelectionBox,
  findOsnapPoint,
  normalizeBox,
  type SnapResult,
} from '../utils/cadGeometry';
import {
  breakEntityAtPoint,
  computeAxisLockedStretchPoint,
  createRegionFromConnectedLines,
  findClosedBoundaryAtPoint,
  findExtendTarget,
  findTrimmedLine,
  mirrorEntity,
  offsetEntity,
  polygonAreaPx2,
  polygonPerimeterPx,
  rotateEntity,
  trimEntitiesByBox,
  type ExactHatchBoundary,
} from '../utils/cadModify';
import {
  computeDimOffsetFromPoint,
  computeDimensionGeometry,
  formatDimensionLabel,
} from '../utils/dimGeometry';
import {
  BLUEPRINT_ORIGIN_X,
  BLUEPRINT_ORIGIN_Y,
  PX_PER_BZ_DEPTH,
  computePlanLayout,
  lerpBottomY,
  type ComputedBodyLayout,
} from '../utils/layout';
import {UNIT_SHORT, formatArea, formatLength, getMetersPerPx, unitToPx} from '../utils/units';
import {DEFAULT_CAD_SETTINGS, type CadSettings} from '../types/cadSettings';
import {ColorPalettePicker} from './ColorPalettePicker';
import {
  CanvasContextMenu,
  type ContextMenuAction,
  type ContextMenuState,
} from './CanvasContextMenu';

export interface LiveMeasureInfo {
  label?: string;
  lengthPx?: number;
  areaPx2?: number;
  radiusPx?: number;
  diameterPx?: number;
  angleDeg?: number;
}

interface CadCanvasProps {
  svgRef?: React.RefObject<SVGSVGElement | null>;
  plan: NetPlan;
  layers: CadLayer[];
  activeLayerId: string;
  activeTool: CadTool;
  activeColor: string;
  activeLineWeight: number;
  activeLineStyle: LineStyleType;
  activeHatchPattern: HatchPatternType;
  selectedBlockKind: BlockKind;
  selectedBodyIds: string[];
  selectedEntityIds: string[];
  showGrid: boolean;
  orthoMode: boolean;
  isoPlane?: IsoPlane;
  snapEnabled: boolean;
  osnapSettings: OsnapSettings;
  showTables: boolean;
  showLineWeights: boolean;
  measureUnit: MeasureUnit;
  zoom: number;
  pan: Point2D;
  onChangeZoom: (z: number) => void;
  onChangePan: (p: Point2D) => void;
  onCursorMove: (world: Point2D) => void;
  onSelectBodies: (ids: string[]) => void;
  onSelectEntities: (ids: string[]) => void;
  onAddEntity: (entity: CadEntity) => void;
  onAddMultipleEntities?: (entities: CadEntity[], summary?: string) => void;
  onUpdateEntity: (id: string, patch: Partial<CadEntity>) => void;
  onReplaceEntities?: (entities: CadEntity[], summary?: string) => void;
  onMoveEntities: (ids: string[], dx: number, dy: number) => void;
  onDeleteEntities: (ids: string[]) => void;
  onDeleteBodiesAndEntities: (bodyIds: string[], entityIds: string[]) => void;
  onColorChange?: (color: string) => void;
  onLineWeightChange?: (w: number) => void;
  onLineStyleChange?: (s: LineStyleType) => void;
  onLiveMeasureChange?: (info: LiveMeasureInfo | null) => void;
  onSelectTool?: (tool: CadTool) => void;
  cadSettings?: CadSettings;
  lastTool?: CadTool | null;
  hasClipboard?: boolean;
  onContextAction?: (action: ContextMenuAction) => void;
  onOpenSettings?: () => void;
  onFitView?: () => void;
  onCycleIsoPlane?: () => void;
  onOpenStudio3d?: () => void;
  readOnly?: boolean;
  /** Optional Model Space entities & transform for rendering live Paper Space viewports */
  modelEntities?: CadEntity[];
  modelTransform?: CadModelTransform;
  /** Active Paper Space layout viewports */
  activeViewports?: CadViewport[];
  /** True when active tab is an AutoCAD Paper Space printable sheet */
  isPaperSheet?: boolean;
  /** Printable white sheet rectangle in layout canvas coords */
  paperSheetBounds?: {x: number; y: number; w: number; h: number};
}

function mapColorForPaperSheet(hex: string, isPaper: boolean, isFill = false): string {
  if (!isPaper || !hex) return hex;
  const low = hex.trim().toLowerCase();
  if (
    low === '#f8fafc' ||
    low === '#ffffff' ||
    low === '#fff' ||
    low === '#f1f5f9' ||
    low === '#e2e8f0'
  ) {
    return '#0f172a';
  }
  if (isFill && (low === '#000000' || low === '#000' || low === '#0b1017')) {
    return '#ffffff';
  }
  return hex;
}

const TOP_TABLE_ROWS = [
  {label: 'N° Cuerpo', h: 20, isHeader: true},
  {label: 'Fecha Armado', h: 18, isHeader: true},
  {label: 'Fecha Reparación', h: 18, isHeader: true},
  {label: 'N° Flotadores', h: 16},
  {label: 'Tipo Flotador', h: 16},
  {label: 'Cabo Encorchado', h: 16},
  {label: 'Cabo Principal', h: 18},
  {label: 'Medida C. Princ. (Bz)', h: 16},
  {label: 'LTE', h: 16},
  {label: 'Embande', h: 16},
];

const BOT_TABLE_ROWS = [
  {label: 'N° Plomos (1 k)', h: 18},
  {label: 'Cabo Principal', h: 18},
  {label: 'Cabo Portaplomos', h: 18},
  {label: 'Medida C. Princ. (Bz)', h: 18},
  {label: 'Kilo/braza', h: 18},
  {label: 'D.V', h: 18},
];

function getEntityAnchor(ent: CadEntity): Point2D {
  if (ent.points.length === 0) return {x: 0, y: 0};
  const sx = ent.points.reduce((a, p) => a + p.x, 0);
  const sy = ent.points.reduce((a, p) => a + p.y, 0);
  return {x: sx / ent.points.length, y: sy / ent.points.length};
}

function regularPolygonPoints(center: Point2D, edge: Point2D, sides = 6): string {
  const r = Math.hypot(edge.x - center.x, edge.y - center.y);
  const startAngle = Math.atan2(edge.y - center.y, edge.x - center.x);
  return Array.from({length: sides}, (_, i) => {
    const a = startAngle + (i * Math.PI * 2) / sides;
    return `${center.x + r * Math.cos(a)},${center.y + r * Math.sin(a)}`;
  }).join(' ');
}

function hatchPatternId(pattern: HatchPatternType, color: string, scale = 1, angle = 0): string {
  const s = Math.round(scale * 10);
  const a = Math.round(angle);
  return `hatch-${pattern}-${color.replace(/[^a-zA-Z0-9]/g, '')}-${s}-${a}`;
}

function svgTextDecoration(mode?: TextDecorationMode): string | undefined {
  if (!mode || mode === 'none') return undefined;
  if (mode === 'both') return 'underline overline';
  return mode;
}

function renderBlockSymbol(kind: BlockKind, color: string) {
  switch (kind) {
    case 'flotador':
      return (
        <g>
          <ellipse cx={0} cy={0} rx={12} ry={6} fill="#0c4a6e" stroke={color} strokeWidth={1.6} />
          <line x1={-12} y1={0} x2={12} y2={0} stroke={color} strokeWidth={1} />
        </g>
      );
    case 'plomo':
      return (
        <g>
          <rect x={-9} y={-6} width={18} height={12} rx={2} fill="#451a03" stroke={color} strokeWidth={1.6} />
          <text x={0} y={3} textAnchor="middle" fill="#fde68a" fontSize={7} fontFamily="IBM Plex Mono">
            Pb
          </text>
        </g>
      );
    case 'anilla':
      return (
        <g>
          <circle cx={0} cy={0} r={9} fill="none" stroke={color} strokeWidth={2.2} />
          <circle cx={0} cy={0} r={4} fill="none" stroke={color} strokeWidth={1} />
        </g>
      );
    case 'grillete':
      return (
        <g>
          <path d="M -6 -8 L -6 2 A 6 6 0 0 0 6 2 L 6 -8" fill="none" stroke={color} strokeWidth={2} />
          <line x1={-9} y1={-6} x2={9} y2={-6} stroke={color} strokeWidth={2} />
        </g>
      );
    case 'costura':
      return (
        <g>
          <line x1={-14} y1={0} x2={14} y2={0} stroke={color} strokeWidth={1.5} />
          <path d="M -9 -5 L -5 5 M -3 -5 L 1 5 M 3 -5 L 7 5" stroke={color} strokeWidth={1.3} />
        </g>
      );
    case 'parche':
      return (
        <g>
          <rect x={-14} y={-10} width={28} height={20} fill={color} fillOpacity={0.2} stroke={color} strokeWidth={1.5} strokeDasharray="3 2" />
          <line x1={-14} y1={-10} x2={14} y2={10} stroke={color} strokeWidth={0.9} />
          <line x1={14} y1={-10} x2={-14} y2={10} stroke={color} strokeWidth={0.9} />
        </g>
      );
  }
}

function renderOsnapMarker(
  snap: SnapResult,
  zoom: number,
  markerSize = 8,
  markerColor = '#00ff88',
  showTooltip = true
) {
  const s = Math.max(4, markerSize) / Math.max(0.35, Math.min(2.2, zoom));
  const sw = 1.9 / Math.max(0.35, Math.min(2.2, zoom));
  const {x, y} = snap.point;
  const color = snap.mode === 'nearest' ? '#38bdf8' : snap.mode === 'grid' ? '#94a3b8' : markerColor;

  return (
    <g data-cad-overlay="true" pointerEvents="none">
      {snap.mode === 'endpoint' && (
        <rect x={x - s} y={y - s} width={s * 2} height={s * 2} fill="none" stroke={color} strokeWidth={sw} />
      )}
      {snap.mode === 'midpoint' && (
        <polygon
          points={`${x},${y - s * 1.15} ${x - s * 1.1},${y + s} ${x + s * 1.1},${y + s}`}
          fill="none"
          stroke={color}
          strokeWidth={sw}
        />
      )}
      {snap.mode === 'center' && (
        <circle cx={x} cy={y} r={s * 1.1} fill="none" stroke={color} strokeWidth={sw} />
      )}
      {snap.mode === 'intersection' && (
        <path
          d={`M ${x - s} ${y - s} L ${x + s} ${y + s} M ${x + s} ${y - s} L ${x - s} ${y + s}`}
          stroke={color}
          strokeWidth={sw * 1.2}
        />
      )}
      {snap.mode === 'perpendicular' && (
        <path
          d={`M ${x - s} ${y - s} L ${x - s} ${y + s} L ${x + s} ${y + s} M ${x - s} ${y} L ${x} ${y} L ${x} ${y + s}`}
          fill="none"
          stroke={color}
          strokeWidth={sw}
        />
      )}
      {snap.mode === 'quadrant' && (
        <polygon
          points={`${x},${y - s * 1.25} ${x + s * 1.25},${y} ${x},${y + s * 1.25} ${x - s * 1.25},${y}`}
          fill="none"
          stroke={color}
          strokeWidth={sw}
        />
      )}
      {snap.mode === 'nearest' && (
        <path
          d={`M ${x - s} ${y - s} L ${x + s} ${y - s} L ${x - s} ${y + s} L ${x + s} ${y + s} Z`}
          fill="none"
          stroke={color}
          strokeWidth={sw}
        />
      )}
      {snap.mode === 'grid' && (
        <path
          d={`M ${x - s * 0.7} ${y} L ${x + s * 0.7} ${y} M ${x} ${y - s * 0.7} L ${x} ${y + s * 0.7}`}
          stroke={color}
          strokeWidth={sw}
        />
      )}

      {showTooltip && snap.mode !== 'grid' && (
        <g transform={`translate(${x + s * 1.8}, ${y - s * 1.6})`}>
          <rect
            x={-2}
            y={-s * 1.8}
            width={snap.label.length * s * 0.88 + 8}
            height={s * 2.2}
            rx={2}
            fill="#070a0f"
            fillOpacity={0.92}
            stroke={color}
            strokeWidth={sw * 0.55}
          />
          <text
            x={2}
            y={-s * 0.25}
            fill={color}
            fontSize={s * 1.5}
            fontFamily="IBM Plex Mono, monospace"
            fontWeight={600}
          >
            {snap.label}
          </text>
        </g>
      )}
    </g>
  );
}

interface InlineTextState {
  entityId?: string;
  point: Point2D;
  text: string;
  multiline: boolean;
  fontSize: number;
  fontFamily: string;
  bold: boolean;
  italic: boolean;
  decoration: TextDecorationMode;
  color: string;
}

export const CadCanvas: React.FC<CadCanvasProps> = ({
  svgRef,
  plan,
  layers,
  activeLayerId,
  activeTool,
  activeColor,
  activeLineWeight,
  activeLineStyle,
  activeHatchPattern,
  selectedBlockKind,
  selectedBodyIds,
  selectedEntityIds,
  showGrid,
  orthoMode,
  isoPlane = 'off',
  snapEnabled,
  osnapSettings,
  showTables,
  showLineWeights,
  measureUnit,
  zoom,
  pan,
  onChangeZoom,
  onChangePan,
  onCursorMove,
  onSelectBodies,
  onSelectEntities,
  onAddEntity,
  onAddMultipleEntities,
  onUpdateEntity,
  onReplaceEntities,
  onMoveEntities,
  onDeleteEntities,
  onDeleteBodiesAndEntities,
  onColorChange,
  onLineWeightChange,
  onLineStyleChange,
  onLiveMeasureChange,
  onSelectTool,
  cadSettings = DEFAULT_CAD_SETTINGS,
  lastTool = null,
  hasClipboard = false,
  onContextAction,
  onOpenSettings,
  onFitView,
  onCycleIsoPlane,
  onOpenStudio3d,
  readOnly = false,
  modelEntities,
  modelTransform,
  activeViewports,
  isPaperSheet = false,
  paperSheetBounds,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const justBoxDraggedRef = useRef(false);
  const [spacePressed, setSpacePressed] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef<{mx: number; my: number; px: number; py: number} | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);

  const metersPerPx = useMemo(() => getMetersPerPx(plan), [plan]);

  // Box selection / Erase box / Zoom Window / Offset / Trim box selection state
  const [boxSelect, setBoxSelect] = useState<{
    start: Point2D;
    current: Point2D;
    mode: 'select' | 'erase' | 'zoom_window' | 'offset' | 'trim';
  } | null>(null);
  const [pointerInCanvas, setPointerInCanvas] = useState(false);

  // Drag-to-move state (holding left mouse button on selected items)
  const [dragMove, setDragMove] = useState<{
    ids: string[];
    startWorld: Point2D;
    dx: number;
    dy: number;
  } | null>(null);

  // Axis-locked Stretch dragging state (AutoCAD ESTIRAR — NEVER rotates line!)
  const [stretchDrag, setStretchDrag] = useState<{
    entityId: string;
    endIndex: number;
    anchor: Point2D;
    movingOrig: Point2D;
    currentPt: Point2D;
  } | null>(null);

  // Copy interactive workflow state: base point -> live ghost preview -> click destination(s)
  const [copyBasePoint, setCopyBasePoint] = useState<Point2D | null>(null);

  // Rotate interactive workflow state: pivot -> live angle follow mouse (or type angle + Enter)
  const [rotatePivot, setRotatePivot] = useState<Point2D | null>(null);
  const [rotateRefAngle, setRotateRefAngle] = useState<number>(0);
  const [rotateAngleInput, setRotateAngleInput] = useState('');

  // Mirror interactive workflow state: axis p1 -> p2 -> inline confirm delete originals?
  const [mirrorAxisStart, setMirrorAxisStart] = useState<Point2D | null>(null);
  const [mirrorPending, setMirrorPending] = useState<{
    originalIds: string[];
    mirrored: CadEntity[];
  } | null>(null);

  // Offset interactive workflow state: distance input (in active unit) -> box/click select source(s) -> side click
  const [offsetDistInput, setOffsetDistInput] = useState('1');
  const [offsetSourceIds, setOffsetSourceIds] = useState<string[]>([]);

  // Extend preview state (shows green dashed projection straight along line axis to intersection!)
  const [extendPreview, setExtendPreview] = useState<{
    entityId: string;
    endIndex: number;
    fromPt: Point2D;
    targetPt: Point2D;
  } | null>(null);

  // Live exact AutoCAD BHATCH boundary preview before clicking
  const [hatchPreview, setHatchPreview] = useState<ExactHatchBoundary | null>(null);

  // Transient inline status feedback
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((prev) => (prev === msg ? null : prev)), 2600);
  }, []);

  const [draftPoints, setDraftPoints] = useState<Point2D[]>([]);
  const [pointerWorld, setPointerWorld] = useState<Point2D>({x: 0, y: 0});
  const [activeSnap, setActiveSnap] = useState<SnapResult | null>(null);
  const [measureResult, setMeasureResult] = useState<{px: number; angleDeg: number} | null>(null);
  const [areaResult, setAreaResult] = useState<{areaPx2: number; perimPx: number} | null>(null);
  const [lengthInput, setLengthInput] = useState('');
  const [hoveringPolyStart, setHoveringPolyStart] = useState(false);

  // Direct on-canvas inline Text / MText editor (AutoCAD exact!)
  const [inlineText, setInlineText] = useState<InlineTextState | null>(null);

  // Dialog for Leader & Table creation
  const [dialogMode, setDialogMode] = useState<'leader' | 'table' | null>(null);
  const [dialogPoints, setDialogPoints] = useState<Point2D[]>([]);
  const [dialogText, setDialogText] = useState('');
  const [dialogFontSize, setDialogFontSize] = useState(14);
  const [dialogFontFamily, setDialogFontFamily] = useState('Arial');
  const [dialogBold, setDialogBold] = useState(false);
  const [dialogItalic, setDialogItalic] = useState(false);
  const [dialogDecoration, setDialogDecoration] = useState<TextDecorationMode>('none');

  const layout = useMemo(() => computePlanLayout(plan), [plan]);

  const layerMap = useMemo(() => {
    const m = new Map<string, CadLayer>();
    for (const l of layers) m.set(l.id, l);
    return m;
  }, [layers]);

  const selectedSet = useMemo(() => new Set(selectedEntityIds), [selectedEntityIds]);
  const selectedBodySet = useMemo(() => new Set(selectedBodyIds), [selectedBodyIds]);

  const visibleEntities = useMemo(
    () =>
      plan.entities.filter((e) => {
        const l = layerMap.get(e.layer);
        return !l || l.visible;
      }),
    [plan.entities, layerMap]
  );

  // Whether to render legacy programmatic bodies overlay (false when converted to editable entities!)
  const hasBodies = layout.bodies.length > 0 && !plan.bodiesConvertedToEntities;

  const hatchDefs = useMemo(() => {
    const seen = new Map<
      string,
      {id: string; pattern: HatchPatternType; color: string; scale: number; angle: number}
    >();
    const add = (pattern: HatchPatternType, color: string, scale = 1, angle = 0) => {
      const id = hatchPatternId(pattern, color, scale, angle);
      if (!seen.has(id)) seen.set(id, {id, pattern, color, scale, angle});
    };
    add(activeHatchPattern, activeColor, 1, 0);
    for (const e of plan.entities) {
      if (e.hatchPattern && e.hatchPattern !== 'solid') {
        add(e.hatchPattern, e.color, e.hatchScale ?? 1, e.hatchAngle ?? 0);
      }
    }
    return Array.from(seen.values());
  }, [plan.entities, activeHatchPattern, activeColor]);

  // Display stroke width obeying AutoCAD LWT (Lineweight Viewer) toggle & scale
  const getDisplayStrokeWidth = useCallback(
    (rawWidth: number): number => {
      if (showLineWeights) return rawWidth * Math.max(0.5, Math.min(3, cadSettings.lineWeightScale));
      return Math.max(0.55, 1.05 / Math.max(0.45, Math.min(2.2, zoom)));
    },
    [showLineWeights, zoom, cadSettings.lineWeightScale]
  );

  const toWorld = useCallback(
    (clientX: number, clientY: number): Point2D => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return {x: 0, y: 0};
      return {
        x: (clientX - rect.left - pan.x) / zoom,
        y: (clientY - rect.top - pan.y) / zoom,
      };
    },
    [pan, zoom]
  );

  const applySnapAndOrtho = useCallback(
    (raw: Point2D, anchor?: Point2D): {point: Point2D; snap: SnapResult | null} => {
      let target = raw;
      let snap: SnapResult | null = null;

      if (snapEnabled) {
        const snapLayout = hasBodies ? layout : {...layout, bodies: []};
        snap = findOsnapPoint(raw, visibleEntities, snapLayout, osnapSettings, zoom, anchor);
        if (snap) {
          target = snap.point;
        }
      }
      if (!snap && cadSettings.snapToGridStep && cadSettings.snapStepPx > 0) {
        const step = cadSettings.snapStepPx;
        target = {
          x: Math.round(target.x / step) * step,
          y: Math.round(target.y / step) * step,
        };
      }
      if (orthoMode && anchor) {
        if (isoPlane !== 'off') {
          const cos30 = Math.sqrt(3) / 2;
          const sin30 = 0.5;
          const axes: Point2D[] =
            isoPlane === 'left'
              ? [{x: 0, y: 1}, {x: -cos30, y: -sin30}]
              : isoPlane === 'top'
                ? [{x: cos30, y: -sin30}, {x: -cos30, y: -sin30}]
                : [{x: 0, y: 1}, {x: cos30, y: -sin30}];
          const dx = target.x - anchor.x;
          const dy = target.y - anchor.y;
          let bestProj = 0;
          let bestAxis = axes[0];
          for (const ax of axes) {
            const p = dx * ax.x + dy * ax.y;
            if (Math.abs(p) >= Math.abs(bestProj)) {
              bestProj = p;
              bestAxis = ax;
            }
          }
          target = {
            x: anchor.x + bestAxis.x * bestProj,
            y: anchor.y + bestAxis.y * bestProj,
          };
        } else if (Math.abs(target.x - anchor.x) >= Math.abs(target.y - anchor.y)) {
          target = {x: target.x, y: anchor.y};
        } else {
          target = {x: anchor.x, y: target.y};
        }
      } else if (!snap && cadSettings.polarEnabled && anchor) {
        const dx = target.x - anchor.x;
        const dy = target.y - anchor.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 4) {
          const stepRad = (cadSettings.polarAngleDeg * Math.PI) / 180;
          const ang = Math.atan2(dy, dx);
          const nearest = Math.round(ang / stepRad) * stepRad;
          if (Math.abs(ang - nearest) <= (4.5 * Math.PI) / 180) {
            target = {
              x: anchor.x + dist * Math.cos(nearest),
              y: anchor.y + dist * Math.sin(nearest),
            };
          }
        }
      }
      return {point: target, snap};
    },
    [
      snapEnabled,
      hasBodies,
      visibleEntities,
      layout,
      osnapSettings,
      zoom,
      orthoMode,
      isoPlane,
      cadSettings.snapToGridStep,
      cadSettings.snapStepPx,
      cadSettings.polarEnabled,
      cadSettings.polarAngleDeg,
    ]
  );

  const commitPolyline = useCallback(
    (pts: Point2D[], close = false) => {
      if (pts.length < 2) {
        setDraftPoints([]);
        setLengthInput('');
        setHoveringPolyStart(false);
        return;
      }
      onAddEntity({
        id: `ent-${Date.now()}`,
        type: 'polyline',
        color: activeColor,
        strokeWidth: activeLineWeight,
        lineStyle: activeLineStyle,
        layer: activeLayerId,
        closed: close,
        points: pts,
      });
      setDraftPoints([]);
      setLengthInput('');
      setHoveringPolyStart(false);
    },
    [activeColor, activeLineWeight, activeLineStyle, activeLayerId, onAddEntity]
  );

  const commitDynamicLengthPoint = useCallback(
    (rawLen: string): boolean => {
      const normalized = rawLen.replace(',', '.').trim();
      const val = parseFloat(normalized);
      if (!Number.isFinite(val) || val <= 0 || draftPoints.length === 0) return false;
      const anchor = draftPoints[draftPoints.length - 1];
      let dx = pointerWorld.x - anchor.x;
      let dy = pointerWorld.y - anchor.y;
      if (orthoMode) {
        if (Math.abs(dx) >= Math.abs(dy)) dy = 0;
        else dx = 0;
      }
      const dist = Math.hypot(dx, dy);
      const ux = dist > 1e-4 ? dx / dist : 1;
      const uy = dist > 1e-4 ? dy / dist : 0;
      const lenPx = unitToPx(val, measureUnit, metersPerPx);
      const nextPt: Point2D = {x: anchor.x + ux * lenPx, y: anchor.y + uy * lenPx};
      setLengthInput('');

      if (activeTool === 'line') {
        onAddEntity({
          id: `ent-${Date.now()}`,
          type: 'line',
          color: activeColor,
          strokeWidth: activeLineWeight,
          lineStyle: activeLineStyle,
          layer: activeLayerId,
          points: [anchor, nextPt],
        });
        setDraftPoints([nextPt]);
        return true;
      }
      if (activeTool === 'polyline') {
        setDraftPoints((prev) => [...prev, nextPt]);
        return true;
      }
      if (activeTool === 'dimension') {
        setDraftPoints([anchor, nextPt]);
        return true;
      }
      return false;
    },
    [
      draftPoints,
      pointerWorld,
      orthoMode,
      measureUnit,
      metersPerPx,
      activeTool,
      activeColor,
      activeLineWeight,
      activeLineStyle,
      activeLayerId,
      onAddEntity,
    ]
  );

  const commitInlineText = useCallback(() => {
    if (!inlineText) return;
    const trimmed = inlineText.text.trim();
    if (!trimmed) {
      setInlineText(null);
      return;
    }
    if (inlineText.entityId) {
      onUpdateEntity(inlineText.entityId, {
        text: trimmed,
        multiline: inlineText.multiline || trimmed.includes('\n'),
        fontSize: inlineText.fontSize,
        fontFamily: inlineText.fontFamily,
        fontWeight: inlineText.bold ? 'bold' : 'normal',
        fontStyle: inlineText.italic ? 'italic' : 'normal',
        textDecoration: inlineText.decoration,
        color: inlineText.color,
      });
    } else {
      onAddEntity({
        id: `ent-${Date.now()}`,
        type: 'text',
        color: inlineText.color,
        strokeWidth: activeLineWeight,
        lineStyle: activeLineStyle,
        layer: activeLayerId,
        points: [inlineText.point],
        text: trimmed,
        multiline: inlineText.multiline || trimmed.includes('\n'),
        fontSize: inlineText.fontSize,
        fontFamily: inlineText.fontFamily,
        fontWeight: inlineText.bold ? 'bold' : 'normal',
        fontStyle: inlineText.italic ? 'italic' : 'normal',
        textDecoration: inlineText.decoration,
      });
    }
    setInlineText(null);
  }, [inlineText, activeLineWeight, activeLineStyle, activeLayerId, onAddEntity, onUpdateEntity]);

  // Commit interactive rotation angle by typed degrees
  const commitRotateByDegrees = useCallback(
    (deg: number) => {
      if (!rotatePivot || selectedEntityIds.length === 0 || !onReplaceEntities) return;
      const rad = (deg * Math.PI) / 180;
      const set = new Set(selectedEntityIds);
      const nextList = plan.entities.map((ent) =>
        set.has(ent.id) ? rotateEntity(ent, rotatePivot, rad) : ent
      );
      onReplaceEntities(nextList, `Rotó ${selectedEntityIds.length} objeto(s) ${deg.toFixed(1)}°`);
      setRotatePivot(null);
      setRotateAngleInput('');
    },
    [rotatePivot, selectedEntityIds, plan.entities, onReplaceEntities]
  );

  // Reset transient state on tool switch (pre-seed offset sources from active selection if allowed)
  useEffect(() => {
    setDraftPoints([]);
    setBoxSelect(null);
    setDragMove(null);
    setStretchDrag(null);
    setCopyBasePoint(null);
    setRotatePivot(null);
    setRotateAngleInput('');
    setMirrorAxisStart(null);
    setMirrorPending(null);
    setContextMenu(null);
    if (activeTool === 'offset' && cadSettings.allowPreselection && selectedEntityIds.length > 0) {
      setOffsetSourceIds(selectedEntityIds.filter((id) => {
        const ent = plan.entities.find((x) => x.id === id);
        return ent && !layerMap.get(ent.layer)?.locked;
      }));
    } else {
      setOffsetSourceIds([]);
    }
    setExtendPreview(null);
    setHatchPreview(null);
    setMeasureResult(null);
    setAreaResult(null);
    setLengthInput('');
    setHoveringPolyStart(false);
    if (activeTool !== 'text' && activeTool !== 'mtext') {
      setInlineText(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTool]);

  // Keyboard listener (capture phase so Escape clears selection/cancels command properly!)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing = target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);

      if (typing) return;

      if (e.code === 'Space') {
        setSpacePressed(true);
        return;
      }

      if (e.key === 'Escape') {
        // Cancel any active draft/command first AND clear selection (just like AutoCAD!)
        setDraftPoints([]);
        setBoxSelect(null);
        setDragMove(null);
        setStretchDrag(null);
        setCopyBasePoint(null);
        setRotatePivot(null);
        setRotateAngleInput('');
        setMirrorAxisStart(null);
        setMirrorPending(null);
        setOffsetSourceIds([]);
        setContextMenu(null);
        setExtendPreview(null);
        setHatchPreview(null);
        setDialogMode(null);
        setInlineText(null);
        setMeasureResult(null);
        setAreaResult(null);
        setLengthInput('');
        setHoveringPolyStart(false);
        onLiveMeasureChange?.(null);
        onSelectEntities([]);
        onSelectBodies([]);
        return;
      }

      // Interactive Rotate angle typing
      if (activeTool === 'rotate' && rotatePivot && !readOnly) {
        if (/^[0-9.,-]$/.test(e.key) && !e.ctrlKey && !e.metaKey) {
          e.preventDefault();
          e.stopPropagation();
          setRotateAngleInput((prev) => (prev.length < 8 ? prev + e.key : prev));
          return;
        }
        if (e.key === 'Backspace') {
          e.preventDefault();
          e.stopPropagation();
          setRotateAngleInput((prev) => prev.slice(0, -1));
          return;
        }
        if (e.key === 'Enter' && rotateAngleInput.trim()) {
          e.preventDefault();
          e.stopPropagation();
          const deg = parseFloat(rotateAngleInput.replace(',', '.'));
          if (Number.isFinite(deg)) commitRotateByDegrees(deg);
          return;
        }
      }

      // Area polygon finalize with Enter
      if (activeTool === 'area' && draftPoints.length >= 3 && e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        const areaPx2 = polygonAreaPx2(draftPoints);
        const perimPx = polygonPerimeterPx(draftPoints, true);
        setAreaResult({areaPx2, perimPx});
        onLiveMeasureChange?.({label: 'Área', areaPx2, lengthPx: perimPx});
        setDraftPoints([]);
        return;
      }

      const isDrawingLineLike =
        (activeTool === 'line' || activeTool === 'polyline' || activeTool === 'dimension') &&
        draftPoints.length > 0;

      if (isDrawingLineLike && !readOnly) {
        const k = e.key.toLowerCase();
        if (/^[0-9.,]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          e.stopPropagation();
          setLengthInput((prev) => (prev.length < 10 ? prev + e.key : prev));
          return;
        }
        if (e.key === 'Backspace') {
          e.preventDefault();
          e.stopPropagation();
          if (lengthInput.length > 0) setLengthInput((prev) => prev.slice(0, -1));
          else setDraftPoints((prev) => prev.slice(0, -1));
          return;
        }
        if (k === 'u' && !e.ctrlKey && !e.metaKey) {
          e.preventDefault();
          e.stopPropagation();
          setLengthInput('');
          setDraftPoints((prev) => prev.slice(0, -1));
          return;
        }
        if (
          k === 'c' &&
          activeTool === 'polyline' &&
          draftPoints.length >= 2 &&
          !e.ctrlKey &&
          !e.metaKey
        ) {
          e.preventDefault();
          e.stopPropagation();
          commitPolyline(draftPoints, true);
          return;
        }
        if (e.key === 'Enter') {
          e.preventDefault();
          e.stopPropagation();
          if (lengthInput.trim().length > 0) {
            commitDynamicLengthPoint(lengthInput);
          } else if (activeTool === 'polyline' && draftPoints.length >= 2) {
            commitPolyline(draftPoints, false);
          } else if (activeTool === 'dimension' && draftPoints.length >= 2) {
            const [p1, p2] = draftPoints;
            const g = computeDimensionGeometry(p1, p2, {
              mode: cadSettings.dimMode,
              offset: cadSettings.dimDefaultOffset,
              extGap: cadSettings.dimExtGap,
              extOvershoot: cadSettings.dimExtOvershoot,
              textPos: cadSettings.dimTextPos,
              fontSize: cadSettings.dimFontSize,
            });
            onAddEntity({
              id: `ent-${Date.now()}`,
              type: 'dimension',
              color: activeColor,
              strokeWidth: activeLineWeight,
              lineStyle: activeLineStyle,
              layer: activeLayerId,
              points: [p1, p2],
              dimMode: cadSettings.dimMode,
              dimOffset: cadSettings.dimDefaultOffset,
              dimArrowStyle: cadSettings.dimArrowStyle,
              dimArrowSize: cadSettings.dimArrowSize,
              dimFontSize: cadSettings.dimFontSize,
              dimTextPos: cadSettings.dimTextPos,
              dimExtOvershoot: cadSettings.dimExtOvershoot,
              dimExtGap: cadSettings.dimExtGap,
              dimPrecision: cadSettings.dimPrecision,
              dimAutoText: true,
              text: formatDimensionLabel(
                g.measuredPx,
                measureUnit,
                metersPerPx,
                {dimPrecision: cadSettings.dimPrecision},
                cadSettings.dimPrecision,
                cadSettings.dimShowUnit
              ),
            });
            setDraftPoints([]);
          } else {
            setDraftPoints([]);
            setLengthInput('');
          }
          return;
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
    };
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    activeTool,
    draftPoints,
    lengthInput,
    rotatePivot,
    rotateAngleInput,
    readOnly,
    commitPolyline,
    commitDynamicLengthPoint,
    commitRotateByDegrees,
    onSelectEntities,
    onSelectBodies,
    onLiveMeasureChange,
    cadSettings,
    activeColor,
    activeLineWeight,
    activeLineStyle,
    activeLayerId,
    measureUnit,
    metersPerPx,
    onAddEntity,
  ]);

  const handleWheel = useCallback(
    (e: React.WheelEvent<HTMLDivElement>) => {
      e.preventDefault();
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const step = Math.max(1.05, Math.min(1.35, cadSettings.zoomSpeed));
      const zoomIn = cadSettings.reverseZoomWheel ? e.deltaY > 0 : e.deltaY < 0;
      const factor = zoomIn ? step : 1 / step;
      const nextZoom = Math.min(250, Math.max(0.02, zoom * factor));
      const worldX = (sx - pan.x) / zoom;
      const worldY = (sy - pan.y) / zoom;
      onChangeZoom(nextZoom);
      onChangePan({x: sx - worldX * nextZoom, y: sy - worldY * nextZoom});
    },
    [zoom, pan, onChangeZoom, onChangePan, cadSettings.zoomSpeed, cadSettings.reverseZoomWheel]
  );

  // Pick entity closest to cursor helper for modify tools
  const commitMirrorKeepOrDelete = (deleteOriginals: boolean) => {
    if (!mirrorPending) return;
    const origSet = new Set(mirrorPending.originalIds);
    if (deleteOriginals && onReplaceEntities) {
      const remaining = plan.entities.filter((e) => !origSet.has(e.id));
      onReplaceEntities([...remaining, ...mirrorPending.mirrored], `Aplicó simetría (reemplazó ${mirrorPending.originalIds.length} objeto(s))`);
    } else if (onAddMultipleEntities) {
      onAddMultipleEntities(mirrorPending.mirrored, `Creó simetría de ${mirrorPending.mirrored.length} objeto(s)`);
    } else {
      mirrorPending.mirrored.forEach((m) => onAddEntity(m));
    }
    onSelectEntities(mirrorPending.mirrored.map((m) => m.id));
    setMirrorPending(null);
    setMirrorAxisStart(null);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (inlineText) {
      // Clicking outside inline text commits it
      return;
    }

    if (e.button === 1 || activeTool === 'pan' || spacePressed) {
      e.preventDefault();
      setIsPanning(true);
      panStartRef.current = {mx: e.clientX, my: e.clientY, px: pan.x, py: pan.y};
      (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
      return;
    }
    if (e.button !== 0) return;
    if (contextMenu) setContextMenu(null);

    const raw = toWorld(e.clientX, e.clientY);
    const anchor = draftPoints.length > 0 ? draftPoints[draftPoints.length - 1] : undefined;
    const {point} = applySnapAndOrtho(raw, anchor);

    // Box selection / Erase / Zoom Window / Trim box
    if (
      activeTool === 'select' ||
      activeTool === 'zoom_window' ||
      ((activeTool === 'erase' || activeTool === 'trim') && !readOnly)
    ) {
      if (activeTool === 'select' && !cadSettings.enableBoxSelect) return;
      setBoxSelect({start: raw, current: raw, mode: activeTool});
      (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
      return;
    }

    // Viewers may only use select, pan, zoom_window, measure, area
    if (readOnly && activeTool !== 'measure' && activeTool !== 'area') {
      return;
    }

    // --- Interactive COPY (CO): select -> click base point -> click destinations (chains!) ---
    if (activeTool === 'copy') {
      if (selectedEntityIds.length === 0) {
        showToast('Selecciona primero el objeto que deseas copiar.');
        return;
      }
      if (!copyBasePoint) {
        setCopyBasePoint(point);
        showToast('Ahora haz clic en el destino para colocar la copia (Esc para terminar).');
        return;
      }
      const dx = point.x - copyBasePoint.x;
      const dy = point.y - copyBasePoint.y;
      const copies: CadEntity[] = selectedEntityIds
        .map((id, idx) => {
          const ent = plan.entities.find((it) => it.id === id);
          if (!ent) return null;
          return {
            ...JSON.parse(JSON.stringify(ent)),
            id: `ent-${Date.now()}-${idx}-${Math.floor(Math.random() * 999)}`,
            points: ent.points.map((p) => ({x: p.x + dx, y: p.y + dy})),
          } as CadEntity;
        })
        .filter((x): x is CadEntity => x !== null);
      if (copies.length > 0) {
        if (onAddMultipleEntities) {
          onAddMultipleEntities(copies, `Copió ${copies.length} objeto(s)`);
        } else {
          copies.forEach((c) => onAddEntity(c));
        }
      }
      return;
    }

    // --- Interactive ROTATE (GI): select -> click pivot -> move mouse -> click to commit ---
    if (activeTool === 'rotate') {
      if (selectedEntityIds.length === 0) {
        showToast('Selecciona primero el objeto que deseas rotar.');
        return;
      }
      if (!rotatePivot) {
        setRotatePivot(point);
        setRotateRefAngle(0);
        setRotateAngleInput('');
        showToast('Mueve el mouse para rotar o escribe el ángulo y presiona Enter.');
        return;
      }
      const angleRad = Math.atan2(point.y - rotatePivot.y, point.x - rotatePivot.x) - rotateRefAngle;
      if (onReplaceEntities) {
        const set = new Set(selectedEntityIds);
        const nextList = plan.entities.map((ent) =>
          set.has(ent.id) ? rotateEntity(ent, rotatePivot, angleRad) : ent
        );
        onReplaceEntities(
          nextList,
          `Rotó ${selectedEntityIds.length} objeto(s) ${((angleRad * 180) / Math.PI).toFixed(1)}°`
        );
      }
      setRotatePivot(null);
      setRotateAngleInput('');
      return;
    }

    // --- Interactive MIRROR (SI): select -> axis p1 -> axis p2 -> confirm keep/delete ---
    if (activeTool === 'mirror') {
      if (selectedEntityIds.length === 0) {
        showToast('Selecciona primero el objeto para aplicar simetría.');
        return;
      }
      if (!mirrorAxisStart) {
        setMirrorAxisStart(point);
        showToast('Marca el segundo punto del eje de simetría.');
        return;
      }
      const mirrored = selectedEntityIds
        .map((id, idx) => {
          const ent = plan.entities.find((it) => it.id === id);
          if (!ent) return null;
          const m = mirrorEntity(ent, mirrorAxisStart, point);
          m.id = `ent-${Date.now()}-mir-${idx}`;
          return m;
        })
        .filter((x): x is CadEntity => x !== null);
      if (mirrored.length > 0) {
        setMirrorPending({originalIds: [...selectedEntityIds], mirrored});
      }
      return;
    }

    // --- Interactive OFFSET (EQ): distance -> box/click select 1+ objects -> click side ---
    if (activeTool === 'offset') {
      if (offsetSourceIds.length > 0) {
        const distVal = parseFloat(offsetDistInput.replace(',', '.'));
        const distPx = unitToPx(
          Number.isFinite(distVal) && distVal > 0 ? distVal : 1,
          measureUnit,
          metersPerPx
        );
        const stamp = Date.now();
        const createdList: CadEntity[] = [];
        offsetSourceIds.forEach((id, idx) => {
          const src = plan.entities.find((it) => it.id === id);
          if (!src) return;
          const off = offsetEntity(src, distPx, point);
          if (off) {
            off.id = `ent-${stamp}-off-${idx}`;
            createdList.push(off);
          }
        });
        if (createdList.length > 0) {
          if (onAddMultipleEntities) {
            onAddMultipleEntities(
              createdList,
              `Creó ${createdList.length} desfase(s) a ${offsetDistInput} ${UNIT_SHORT[measureUnit]}`
            );
          } else {
            createdList.forEach((c) => onAddEntity(c));
          }
          showToast(
            `${createdList.length} desfase(s) creados a ${offsetDistInput} ${UNIT_SHORT[measureUnit]}.`
          );
        } else {
          showToast('No se pudo calcular el desfase para los objetos seleccionados.');
        }
        setOffsetSourceIds([]);
        return;
      }
      // Start box selection (drag window/crossing OR click a single object)
      setBoxSelect({start: raw, current: raw, mode: 'offset'});
      (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
      return;
    }

    // --- Move tool: drag selected entities from anywhere on canvas ---
    if (activeTool === 'move' && selectedEntityIds.length > 0) {
      const unlocked = selectedEntityIds.filter((id) => {
        const ent = plan.entities.find((it) => it.id === id);
        if (!ent) return false;
        return !layerMap.get(ent.layer)?.locked;
      });
      if (unlocked.length > 0) {
        setDragMove({ids: unlocked, startWorld: point, dx: 0, dy: 0});
        (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
      }
      return;
    }

    // --- Block insertion ---
    if (activeTool === 'block') {
      onAddEntity({
        id: `ent-${Date.now()}`,
        type: 'block',
        blockKind: selectedBlockKind,
        color: activeColor,
        strokeWidth: activeLineWeight,
        lineStyle: activeLineStyle,
        layer: activeLayerId,
        points: [point],
        rotation: 0,
      });
      return;
    }

    // --- AutoCAD HATCH (SMB): exact adaptive shape of ANY closed element or intersecting lines face ---
    if (activeTool === 'hatch') {
      if (draftPoints.length === 0) {
        const boundary = hatchPreview ?? findClosedBoundaryAtPoint(raw, visibleEntities);
        if (boundary) {
          onAddEntity({
            id: `ent-${Date.now()}-ht`,
            type: 'hatch',
            color: activeColor,
            strokeWidth: Math.min(1, activeLineWeight),
            lineStyle: activeLineStyle,
            hatchPattern: activeHatchPattern,
            hatchScale: 1,
            hatchAngle: 0,
            hatchOpacity: activeHatchPattern === 'solid' ? 0.3 : 0.78,
            hatchShape: boundary.hatchShape,
            hatchCenter: boundary.hatchCenter,
            hatchRx: boundary.hatchRx,
            hatchRy: boundary.hatchRy,
            layer: activeLayerId,
            points: boundary.points,
          });
          setHatchPreview(null);
          showToast(
            boundary.sourceEntityId
              ? 'Achurado exacto aplicado a la figura cerrada.'
              : 'Achurado exacto adaptado al contorno cerrado.'
          );
          return;
        }
        // No fake bounding-box fallback: notify user and allow deliberate freehand rectangle hatch
        showToast(
          'No se detectó un área cerrada exacta. Cierra las líneas o haz otro clic para sombreado rectangular libre.'
        );
        setDraftPoints([point]);
      } else {
        if (
          Math.abs(point.x - draftPoints[0].x) > 4 ||
          Math.abs(point.y - draftPoints[0].y) > 4
        ) {
          onAddEntity({
            id: `ent-${Date.now()}-ht`,
            type: 'hatch',
            color: activeColor,
            strokeWidth: Math.min(1, activeLineWeight),
            lineStyle: activeLineStyle,
            hatchPattern: activeHatchPattern,
            hatchScale: 1,
            hatchAngle: 0,
            hatchOpacity: activeHatchPattern === 'solid' ? 0.3 : 0.78,
            hatchShape: 'rect',
            layer: activeLayerId,
            points: [draftPoints[0], point],
          });
        }
        setDraftPoints([]);
      }
      return;
    }

    // --- Line & Polyline (exact AutoCAD chaining & closure) ---
    if (activeTool === 'line') {
      if (draftPoints.length === 0) {
        setDraftPoints([point]);
        setLengthInput('');
      } else {
        const startPt = draftPoints[draftPoints.length - 1];
        if (Math.hypot(point.x - startPt.x, point.y - startPt.y) > 0.5) {
          onAddEntity({
            id: `ent-${Date.now()}`,
            type: 'line',
            color: activeColor,
            strokeWidth: activeLineWeight,
            lineStyle: activeLineStyle,
            layer: activeLayerId,
            points: [startPt, point],
          });
          setDraftPoints([point]);
          setLengthInput('');
        }
      }
      return;
    }

    if (activeTool === 'polyline') {
      if (draftPoints.length >= 2) {
        const firstPt = draftPoints[0];
        const closeDist = Math.hypot(point.x - firstPt.x, point.y - firstPt.y);
        if (closeDist <= 14 / Math.max(0.25, zoom)) {
          commitPolyline(draftPoints, true);
          return;
        }
      }
      setDraftPoints((prev) => [...prev, point]);
      setLengthInput('');
      return;
    }

    if (activeTool === 'circle' || activeTool === 'polygon') {
      if (draftPoints.length === 0) setDraftPoints([point]);
      else {
        onAddEntity({
          id: `ent-${Date.now()}`,
          type: activeTool,
          polygonSides: 6,
          color: activeColor,
          strokeWidth: activeLineWeight,
          lineStyle: activeLineStyle,
          layer: activeLayerId,
          points: [draftPoints[0], point],
        });
        setDraftPoints([]);
      }
      return;
    }

    if (activeTool === 'arc') {
      if (draftPoints.length < 2) setDraftPoints((prev) => [...prev, point]);
      else {
        onAddEntity({
          id: `ent-${Date.now()}`,
          type: 'arc',
          color: activeColor,
          strokeWidth: activeLineWeight,
          lineStyle: activeLineStyle,
          layer: activeLayerId,
          points: [draftPoints[0], draftPoints[1], point],
        });
        setDraftPoints([]);
      }
      return;
    }

    if (activeTool === 'rect' || activeTool === 'ellipse') {
      if (draftPoints.length === 0) setDraftPoints([point]);
      else {
        onAddEntity({
          id: `ent-${Date.now()}`,
          type: activeTool,
          color: activeColor,
          strokeWidth: activeLineWeight,
          lineStyle: activeLineStyle,
          layer: activeLayerId,
          points: [draftPoints[0], point],
        });
        setDraftPoints([]);
      }
      return;
    }

    if (activeTool === 'dimension') {
      if (draftPoints.length === 0) {
        setDraftPoints([point]);
      } else if (draftPoints.length === 1) {
        setDraftPoints([draftPoints[0], point]);
      } else {
        const [p1, p2] = draftPoints;
        const mode = cadSettings.dimMode;
        const rawOff = computeDimOffsetFromPoint(p1, p2, point, mode);
        const offset = Math.abs(rawOff) < 4 ? cadSettings.dimDefaultOffset : rawOff;
        const geom = computeDimensionGeometry(p1, p2, {
          mode,
          offset,
          extGap: cadSettings.dimExtGap,
          extOvershoot: cadSettings.dimExtOvershoot,
          textPos: cadSettings.dimTextPos,
          fontSize: cadSettings.dimFontSize,
        });
        onAddEntity({
          id: `ent-${Date.now()}`,
          type: 'dimension',
          color: activeColor,
          strokeWidth: activeLineWeight,
          lineStyle: activeLineStyle,
          layer: activeLayerId,
          points: [p1, p2],
          dimMode: mode,
          dimOffset: offset,
          dimArrowStyle: cadSettings.dimArrowStyle,
          dimArrowSize: cadSettings.dimArrowSize,
          dimFontSize: cadSettings.dimFontSize,
          dimTextPos: cadSettings.dimTextPos,
          dimExtOvershoot: cadSettings.dimExtOvershoot,
          dimExtGap: cadSettings.dimExtGap,
          dimPrecision: cadSettings.dimPrecision,
          dimAutoText: true,
          text: formatDimensionLabel(
            geom.measuredPx,
            measureUnit,
            metersPerPx,
            {dimPrecision: cadSettings.dimPrecision},
            cadSettings.dimPrecision,
            cadSettings.dimShowUnit
          ),
        });
        setDraftPoints([]);
      }
      return;
    }

    if (activeTool === 'measure') {
      if (draftPoints.length === 0) {
        setMeasureResult(null);
        setDraftPoints([point]);
      } else {
        const p1 = draftPoints[0];
        const dx = point.x - p1.x;
        const dy = point.y - p1.y;
        const px = Math.hypot(dx, dy);
        const angleDeg = ((-Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
        setMeasureResult({px, angleDeg});
        onLiveMeasureChange?.({label: 'Medición', lengthPx: px, angleDeg});
        setDraftPoints([]);
      }
      return;
    }

    if (activeTool === 'area') {
      if (draftPoints.length >= 3) {
        const dStart = Math.hypot(point.x - draftPoints[0].x, point.y - draftPoints[0].y);
        if (dStart <= 14 / Math.max(0.25, zoom)) {
          const areaPx2 = polygonAreaPx2(draftPoints);
          const perimPx = polygonPerimeterPx(draftPoints, true);
          setAreaResult({areaPx2, perimPx});
          onLiveMeasureChange?.({label: 'Área', areaPx2, lengthPx: perimPx});
          setDraftPoints([]);
          return;
        }
      }
      setDraftPoints((prev) => [...prev, point]);
      return;
    }

    if (activeTool === 'leader') {
      if (draftPoints.length === 0) setDraftPoints([point]);
      else {
        setDialogPoints([draftPoints[0], point]);
        setDialogText('');
        setDialogMode('leader');
        setDraftPoints([]);
      }
      return;
    }

    // --- Direct on-canvas TEXT (T) & MTEXT (TXM) ---
    if (activeTool === 'text' || activeTool === 'mtext') {
      setInlineText({
        point,
        text: '',
        multiline: activeTool === 'mtext',
        fontSize: activeTool === 'mtext' ? 13 : 14,
        fontFamily: 'Arial',
        bold: false,
        italic: false,
        decoration: 'none',
        color: activeColor,
      });
      return;
    }

    if (activeTool === 'table') {
      setDialogPoints([point]);
      setDialogText('Título | Fila 1 | Fila 2');
      setDialogMode('table');
    }
  };

  const handleEntityPointerDown = (e: React.PointerEvent, ent: CadEntity) => {
    if (e.button !== 0 || spacePressed || activeTool === 'pan') return;

    const raw = toWorld(e.clientX, e.clientY);
    const layer = layerMap.get(ent.layer);

    // Allow snapping to vertices while actively drawing geometry
    if (
      activeTool === 'line' ||
      activeTool === 'polyline' ||
      activeTool === 'circle' ||
      activeTool === 'polygon' ||
      activeTool === 'ellipse' ||
      activeTool === 'arc' ||
      activeTool === 'rect' ||
      activeTool === 'hatch' ||
      activeTool === 'dimension' ||
      activeTool === 'measure' ||
      activeTool === 'area' ||
      activeTool === 'leader' ||
      activeTool === 'zoom_window'
    ) {
      return;
    }

    // --- ERASE ---
    if (activeTool === 'erase') {
      if (readOnly || layer?.locked) return;
      e.stopPropagation();
      onDeleteEntities([ent.id]);
      return;
    }

    // --- OFFSET: let container handle box selection drag OR single-click pick seamlessly ---
    if (activeTool === 'offset' && !readOnly) {
      return;
    }

    // --- EXTEND (AL): extend ONLY length along exact axis (ZERO rotation!) ---
    if (activeTool === 'extend' && !readOnly && !layer?.locked) {
      e.stopPropagation();
      const hit = findExtendTarget(ent, raw, visibleEntities);
      if (hit && onReplaceEntities) {
        const nextPts = [...ent.points];
        nextPts[hit.endIndex] = hit.targetPt;
        const nextList = plan.entities.map((item) =>
          item.id === ent.id ? {...item, points: nextPts} : item
        );
        onReplaceEntities(nextList, 'Alargó línea hasta intersección');
        setExtendPreview(null);
      } else {
        showToast('No hay ninguna línea que intersecte la proyección de este extremo.');
      }
      return;
    }

    // --- STRETCH (EI): axis-locked endpoint drag (NEVER rotates!) ---
    if (activeTool === 'stretch' && !readOnly && !layer?.locked) {
      if ((ent.type === 'line' || ent.type === 'polyline') && ent.points.length >= 2) {
        e.stopPropagation();
        onSelectEntities([ent.id]);
        const lastIdx = ent.points.length - 1;
        const d0 = Math.hypot(raw.x - ent.points[0].x, raw.y - ent.points[0].y);
        const dLast = Math.hypot(raw.x - ent.points[lastIdx].x, raw.y - ent.points[lastIdx].y);
        const endIndex = d0 < dLast ? 0 : lastIdx;
        const anchor = endIndex === 0 ? ent.points[1] : ent.points[lastIdx - 1];
        const movingOrig = ent.points[endIndex];
        setStretchDrag({entityId: ent.id, endIndex, anchor, movingOrig, currentPt: movingOrig});
        containerRef.current?.setPointerCapture(e.pointerId);
        return;
      }
    }

    // --- TRIM (RR): let container handle box-select drag OR single-click seamlessly ---
    if (activeTool === 'trim' && !readOnly) {
      return;
    }

    // --- BREAK (SEPARAR) ---
    if (activeTool === 'break' && !readOnly && !layer?.locked) {
      e.stopPropagation();
      const res = breakEntityAtPoint(ent, raw);
      if (res && onReplaceEntities) {
        const nextList = plan.entities.flatMap((it) => (it.id === ent.id ? res : [it]));
        onReplaceEntities(nextList, 'Separó objeto en dos tramos');
      } else {
        showToast('Separar funciona sobre líneas y polilíneas.');
      }
      return;
    }

    // --- FILLET (MP) & CHAMFER (CHA) ---
    if ((activeTool === 'fillet' || activeTool === 'chamfer') && !readOnly && !layer?.locked) {
      e.stopPropagation();
      if (ent.type === 'rect') {
        const nextR =
          activeTool === 'fillet'
            ? ((ent.cornerRadius ?? 0) + 8) % 36
            : ((ent.cornerRadius ?? 0) === 6 ? 12 : 6);
        onUpdateEntity(ent.id, {cornerRadius: nextR});
        showToast(
          activeTool === 'fillet'
            ? `Empalme aplicado (radio ${nextR} px).`
            : `Chaflán aplicado (${nextR} px).`
        );
      } else {
        showToast('Selecciona un rectángulo para empalme/chaflán.');
      }
      return;
    }

    // --- REGION (REG) ---
    if (activeTool === 'region' && !readOnly && !layer?.locked) {
      e.stopPropagation();
      const res = createRegionFromConnectedLines(ent, visibleEntities);
      if (res && onReplaceEntities) {
        const drop = new Set(res.consumedIds);
        const nextList = plan.entities.filter((it) => !drop.has(it.id));
        nextList.push(res.region);
        onReplaceEntities(nextList, `Creó región cerrada (${res.consumedIds.length} líneas)`);
        onSelectEntities([res.region.id]);
      } else {
        showToast('Haz clic sobre un contorno cerrado de 3 o más líneas conectadas.');
      }
      return;
    }

    // --- COPY / ROTATE / MIRROR: clicking an object when none selected selects it! ---
    if (
      (activeTool === 'copy' || activeTool === 'rotate' || activeTool === 'mirror') &&
      !readOnly
    ) {
      if (selectedEntityIds.length === 0) {
        e.stopPropagation();
        onSelectBodies([]);
        onSelectEntities([ent.id]);
        showToast(
          activeTool === 'copy'
            ? 'Ahora haz clic en el punto base para copiar.'
            : activeTool === 'rotate'
              ? 'Ahora haz clic en el punto pivote de giro.'
              : 'Ahora marca el primer punto del eje de simetría.'
        );
        return;
      }
      return;
    }

    // --- SELECT / MOVE ---
    if (activeTool === 'select' || (activeTool === 'move' && !readOnly)) {
      e.stopPropagation();
      onSelectBodies([]);
      let nextIds: string[];
      if (e.shiftKey && activeTool === 'select') {
        nextIds = selectedSet.has(ent.id)
          ? selectedEntityIds.filter((id) => id !== ent.id)
          : [...selectedEntityIds, ent.id];
      } else if (selectedSet.has(ent.id)) {
        nextIds = selectedEntityIds;
      } else {
        nextIds = [ent.id];
      }
      onSelectEntities(nextIds);

      if (!readOnly && !e.shiftKey) {
        const movable = nextIds.filter((id) => {
          const item = plan.entities.find((x) => x.id === id);
          return item && !layerMap.get(item.layer)?.locked;
        });
        if (movable.length > 0) {
          const {point} = applySnapAndOrtho(raw);
          setDragMove({ids: movable, startWorld: point, dx: 0, dy: 0});
          containerRef.current?.setPointerCapture(e.pointerId);
        }
      }
    }
  };

  const handleEntityDoubleClick = (e: React.MouseEvent, ent: CadEntity) => {
    if (readOnly) return;
    if (ent.type === 'text') {
      e.stopPropagation();
      if (layerMap.get(ent.layer)?.locked) return;
      setInlineText({
        entityId: ent.id,
        point: ent.points[0],
        text: ent.text ?? '',
        multiline: !!ent.multiline || (ent.text?.includes('\n') ?? false),
        fontSize: ent.fontSize ?? 14,
        fontFamily: ent.fontFamily ?? 'Arial',
        bold: ent.fontWeight === 'bold',
        italic: ent.fontStyle === 'italic',
        decoration: ent.textDecoration ?? 'none',
        color: ent.color,
      });
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isPanning && panStartRef.current) {
      onChangePan({
        x: panStartRef.current.px + (e.clientX - panStartRef.current.mx),
        y: panStartRef.current.py + (e.clientY - panStartRef.current.my),
      });
      return;
    }

    const raw = toWorld(e.clientX, e.clientY);

    // Axis-locked Stretch live update
    if (stretchDrag) {
      const snapThresh = 16 / Math.max(0.25, zoom);
      const nextPt = computeAxisLockedStretchPoint(
        stretchDrag.anchor,
        stretchDrag.movingOrig,
        raw,
        visibleEntities,
        stretchDrag.entityId,
        snapThresh
      );
      setStretchDrag((prev) => (prev ? {...prev, currentPt: nextPt} : null));
      onCursorMove(nextPt);
      onLiveMeasureChange?.({
        label: 'Largo',
        lengthPx: Math.hypot(nextPt.x - stretchDrag.anchor.x, nextPt.y - stretchDrag.anchor.y),
      });
      return;
    }

    if (dragMove) {
      const {point, snap} = applySnapAndOrtho(raw, dragMove.startWorld);
      setActiveSnap(snap);
      setDragMove((prev) =>
        prev
          ? {
              ...prev,
              dx: point.x - prev.startWorld.x,
              dy: point.y - prev.startWorld.y,
            }
          : null
      );
      onCursorMove(point);
      return;
    }

    if (boxSelect) {
      setBoxSelect((prev) => (prev ? {...prev, current: raw} : null));
      onCursorMove(raw);
      return;
    }

    const anchor =
      draftPoints.length > 0
        ? draftPoints[draftPoints.length - 1]
        : copyBasePoint ?? rotatePivot ?? mirrorAxisStart ?? undefined;
    const {point, snap} = applySnapAndOrtho(raw, anchor);
    setPointerWorld(point);
    setActiveSnap(snap);

    // Extend hover preview (strict axial ray!)
    if (activeTool === 'extend') {
      const thresh = 14 / Math.max(0.25, zoom);
      let found: typeof extendPreview = null;
      for (const ent of visibleEntities) {
        if ((ent.type !== 'line' && ent.type !== 'polyline') || ent.points.length < 2) continue;
        const last = ent.points[ent.points.length - 1];
        const first = ent.points[0];
        if (Math.hypot(raw.x - first.x, raw.y - first.y) <= thresh || Math.hypot(raw.x - last.x, raw.y - last.y) <= thresh) {
          const hit = findExtendTarget(ent, raw, visibleEntities);
          if (hit) {
            found = {entityId: ent.id, endIndex: hit.endIndex, fromPt: hit.fromPt, targetPt: hit.targetPt};
            break;
          }
        }
      }
      setExtendPreview(found);
    } else if (extendPreview) {
      setExtendPreview(null);
    }

    // Live AutoCAD HATCH boundary preview before clicking
    if (activeTool === 'hatch' && draftPoints.length === 0) {
      setHatchPreview(findClosedBoundaryAtPoint(raw, visibleEntities));
    } else if (hatchPreview) {
      setHatchPreview(null);
    }

    if (activeTool === 'polyline' && draftPoints.length >= 2) {
      const dStart = Math.hypot(point.x - draftPoints[0].x, point.y - draftPoints[0].y);
      setHoveringPolyStart(dStart <= 14 / Math.max(0.25, zoom));
    } else if (hoveringPolyStart) {
      setHoveringPolyStart(false);
    }

    // Live measurement strip update while drawing
    if (activeTool === 'line' || activeTool === 'polyline' || activeTool === 'dimension' || activeTool === 'measure') {
      if (draftPoints.length > 0) {
        const last = draftPoints[draftPoints.length - 1];
        const dx = point.x - last.x;
        const dy = point.y - last.y;
        onLiveMeasureChange?.({
          lengthPx: Math.hypot(dx, dy),
          angleDeg: ((-Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360,
        });
      }
    } else if (activeTool === 'circle' && draftPoints.length === 1) {
      const r = Math.hypot(point.x - draftPoints[0].x, point.y - draftPoints[0].y);
      onLiveMeasureChange?.({radiusPx: r, diameterPx: r * 2, lengthPx: 2 * Math.PI * r, areaPx2: Math.PI * r * r});
    } else if (activeTool === 'rect' && draftPoints.length === 1) {
      const w = Math.abs(point.x - draftPoints[0].x);
      const h = Math.abs(point.y - draftPoints[0].y);
      onLiveMeasureChange?.({lengthPx: 2 * (w + h), areaPx2: w * h});
    } else if (activeTool === 'area' && draftPoints.length >= 2) {
      const pts = [...draftPoints, point];
      onLiveMeasureChange?.({
        areaPx2: polygonAreaPx2(pts),
        lengthPx: polygonPerimeterPx(pts, true),
      });
    }

    onCursorMove(point);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isPanning) {
      setIsPanning(false);
      panStartRef.current = null;
      return;
    }

    if (stretchDrag && onReplaceEntities) {
      const nextList = plan.entities.map((ent) => {
        if (ent.id !== stretchDrag.entityId) return ent;
        const nextPts = [...ent.points];
        nextPts[stretchDrag.endIndex] = stretchDrag.currentPt;
        return {...ent, points: nextPts};
      });
      onReplaceEntities(nextList, 'Estiró línea sobre su eje');
      setStretchDrag(null);
      return;
    }

    if (dragMove) {
      if (Math.hypot(dragMove.dx, dragMove.dy) > 1.2) {
        onMoveEntities(dragMove.ids, dragMove.dx, dragMove.dy);
      }
      setDragMove(null);
      return;
    }

    if (boxSelect) {
      const wPx = Math.abs(boxSelect.current.x - boxSelect.start.x) * zoom;
      const hPx = Math.abs(boxSelect.current.y - boxSelect.start.y) * zoom;
      const box = normalizeBox(boxSelect.start, boxSelect.current);

      if (boxSelect.mode === 'zoom_window' && wPx > 12 && hPx > 12) {
        const el = containerRef.current;
        const vw = el?.clientWidth || 900;
        const vh = el?.clientHeight || 600;
        const bw = Math.max(10, box.maxX - box.minX);
        const bh = Math.max(10, box.maxY - box.minY);
        const nextZoom = Math.min(250, Math.max(0.02, Math.min((vw - 40) / bw, (vh - 40) / bh)));
        onChangeZoom(nextZoom);
        onChangePan({
          x: Math.round((vw - bw * nextZoom) / 2 - box.minX * nextZoom),
          y: Math.round((vh - bh * nextZoom) / 2 - box.minY * nextZoom),
        });
        onSelectTool?.('select');
      } else if (boxSelect.mode === 'offset') {
        const tol = 8 / Math.max(0.25, zoom);
        const pickBox =
          wPx > 5 || hPx > 5
            ? box
            : {
                minX: boxSelect.start.x - tol,
                minY: boxSelect.start.y - tol,
                maxX: boxSelect.start.x + tol,
                maxY: boxSelect.start.y + tol,
              };
        const crossing = wPx > 5 || hPx > 5 ? boxSelect.current.x < boxSelect.start.x : true;
        const matchedEntities = visibleEntities
          .filter((ent) => !layerMap.get(ent.layer)?.locked)
          .filter((ent) => entityMatchesSelectionBox(ent, pickBox, crossing))
          .map((ent) => ent.id);
        if (matchedEntities.length > 0) {
          setOffsetSourceIds(matchedEntities);
          onSelectEntities(matchedEntities);
          showToast(
            `${matchedEntities.length} objeto(s) listos. Mueve el mouse hacia el lado del desfase y haz clic.`
          );
        } else {
          showToast('Arrastra un recuadro o haz clic sobre uno o más objetos para desfasar.');
        }
      } else if (boxSelect.mode === 'trim') {
        if (onReplaceEntities) {
          if (wPx > 5 || hPx > 5) {
            const lockedIds = new Set(
              layers.filter((l) => l.locked).map((l) => l.id)
            );
            const {nextEntities, trimmedCount} = trimEntitiesByBox(
              plan.entities,
              box,
              lockedIds
            );
            if (trimmedCount > 0) {
              onReplaceEntities(
                nextEntities,
                `Recortó ${trimmedCount} objeto(s) con recuadro`
              );
              showToast(`Recortados ${trimmedCount} trazo(s) dentro del recuadro.`);
            } else {
              showToast('No hay líneas ni figuras dentro del recuadro para recortar.');
            }
          } else {
            // Single-click trim at nearest intersection
            const tol = 10 / Math.max(0.25, zoom);
            const clickBox = {
              minX: boxSelect.start.x - tol,
              minY: boxSelect.start.y - tol,
              maxX: boxSelect.start.x + tol,
              maxY: boxSelect.start.y + tol,
            };
            const hitEnt = visibleEntities.find(
              (ent) =>
                !layerMap.get(ent.layer)?.locked &&
                ent.type === 'line' &&
                entityMatchesSelectionBox(ent, clickBox, true)
            );
            if (hitEnt) {
              const res = findTrimmedLine(hitEnt, boxSelect.start, visibleEntities);
              if (res) {
                const nextList = plan.entities.flatMap((it) =>
                  it.id === hitEnt.id ? res : [it]
                );
                onReplaceEntities(nextList, 'Recortó línea');
              }
            } else {
              showToast('Haz clic sobre una línea o arrastra un recuadro para recortar.');
            }
          }
        }
      } else if (wPx > 5 || hPx > 5) {
        justBoxDraggedRef.current = true;
        setTimeout(() => {
          justBoxDraggedRef.current = false;
        }, 0);
        const crossing = boxSelect.current.x < boxSelect.start.x;
        const matchedEntities = visibleEntities
          .filter((ent) => entityMatchesSelectionBox(ent, box, crossing))
          .filter((ent) => boxSelect.mode !== 'erase' || !layerMap.get(ent.layer)?.locked)
          .map((ent) => ent.id);
        const matchedBodies = hasBodies
          ? layout.bodies
              .filter((cb) => bodyMatchesSelectionBox(cb, box, crossing, showTables, layout.maxBottomY + 42))
              .map((cb) => cb.body.id)
          : [];

        if (boxSelect.mode === 'erase') {
          if (matchedBodies.length > 0 || matchedEntities.length > 0) {
            onDeleteBodiesAndEntities(matchedBodies, matchedEntities);
          }
        } else {
          if (e.shiftKey) {
            onSelectEntities(Array.from(new Set([...selectedEntityIds, ...matchedEntities])));
            onSelectBodies(Array.from(new Set([...selectedBodyIds, ...matchedBodies])));
          } else {
            onSelectEntities(matchedEntities);
            onSelectBodies(matchedBodies);
          }
        }
      } else if (boxSelect.mode === 'select' && !e.shiftKey) {
        onSelectEntities([]);
        onSelectBodies([]);
      }
      setBoxSelect(null);
    }
  };

  const handleDoubleClick = () => {
    if (activeTool === 'polyline' && draftPoints.length >= 2) {
      commitPolyline(draftPoints, false);
    } else if (activeTool === 'line' && draftPoints.length > 0) {
      setDraftPoints([]);
      setLengthInput('');
    } else if (activeTool === 'area' && draftPoints.length >= 3) {
      const areaPx2 = polygonAreaPx2(draftPoints);
      const perimPx = polygonPerimeterPx(draftPoints, true);
      setAreaResult({areaPx2, perimPx});
      onLiveMeasureChange?.({label: 'Área', areaPx2, lengthPx: perimPx});
      setDraftPoints([]);
    }
  };

  const handleContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    const inCmd =
      draftPoints.length > 0 ||
      Boolean(copyBasePoint) ||
      Boolean(rotatePivot) ||
      Boolean(mirrorAxisStart) ||
      Boolean(mirrorPending) ||
      offsetSourceIds.length > 0 ||
      (activeTool !== 'select' && activeTool !== 'pan');

    if (inCmd) {
      const canFinish =
        (activeTool === 'polyline' && draftPoints.length >= 2) ||
        (activeTool === 'area' && draftPoints.length >= 3) ||
        (activeTool === 'line' && draftPoints.length > 0);
      setContextMenu({
        x: e.clientX,
        y: e.clientY,
        inActiveCommand: true,
        canFinishCommand: canFinish,
        canClosePolyline: activeTool === 'polyline' && draftPoints.length >= 3,
      });
      return;
    }

    if (cadSettings.rightClickMenuInIdle) {
      setContextMenu({
        x: e.clientX,
        y: e.clientY,
        inActiveCommand: false,
      });
    }
  };

  const handleCanvasContextAction = (action: ContextMenuAction) => {
    if (action === 'finish_command') {
      if (activeTool === 'polyline' && draftPoints.length >= 2) {
        commitPolyline(draftPoints, false);
      } else if (activeTool === 'area' && draftPoints.length >= 3) {
        const areaPx2 = polygonAreaPx2(draftPoints);
        const perimPx = polygonPerimeterPx(draftPoints, true);
        setAreaResult({areaPx2, perimPx});
        onLiveMeasureChange?.({label: 'Área', areaPx2, lengthPx: perimPx});
        setDraftPoints([]);
      } else {
        setDraftPoints([]);
        setLengthInput('');
      }
      return;
    }
    if (action === 'close_polyline') {
      if (activeTool === 'polyline' && draftPoints.length >= 3) {
        commitPolyline(draftPoints, true);
      }
      return;
    }
    if (action === 'cancel_command') {
      setDraftPoints([]);
      setLengthInput('');
      setHoveringPolyStart(false);
      setCopyBasePoint(null);
      setRotatePivot(null);
      setMirrorAxisStart(null);
      setMirrorPending(null);
      setOffsetSourceIds([]);
      setExtendPreview(null);
      setHatchPreview(null);
      onSelectTool?.('select');
      return;
    }
    if (action === 'settings') {
      onOpenSettings?.();
      return;
    }
    onContextAction?.(action);
  };

  const handleDialogSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (dialogMode === 'leader' && dialogText.trim() && dialogPoints.length >= 2) {
      onAddEntity({
        id: `ent-${Date.now()}`,
        type: 'leader',
        color: activeColor,
        strokeWidth: activeLineWeight,
        lineStyle: activeLineStyle,
        layer: activeLayerId,
        points: [dialogPoints[0], dialogPoints[1]],
        text: dialogText.trim(),
        fontSize: dialogFontSize,
        fontFamily: dialogFontFamily,
        fontWeight: dialogBold ? 'bold' : 'normal',
        fontStyle: dialogItalic ? 'italic' : 'normal',
        textDecoration: dialogDecoration,
      });
    } else if (dialogMode === 'table' && dialogPoints[0]) {
      const rows = dialogText
        .split('|')
        .map((s) => s.trim())
        .filter(Boolean);
      onAddEntity({
        id: `ent-${Date.now()}`,
        type: 'table',
        color: activeColor,
        strokeWidth: activeLineWeight,
        lineStyle: activeLineStyle,
        layer: activeLayerId,
        points: [dialogPoints[0]],
        text: rows[0] || 'Cuadro técnico',
        tableRows: rows.length > 0 ? rows : ['Cuadro técnico', 'Sin detalle'],
        fontSize: Math.max(8, Math.min(14, dialogFontSize - 3)),
        fontFamily: dialogFontFamily,
      });
    }
    setDialogMode(null);
    setDialogPoints([]);
    setDialogText('');
  };

  const showCadCrosshair =
    pointerInCanvas &&
    !isPanning &&
    !spacePressed &&
    activeTool !== 'pan' &&
    !contextMenu &&
    !inlineText &&
    !dialogMode &&
    !dragMove;

  const cursorClass =
    isPanning || spacePressed || activeTool === 'pan'
      ? isPanning
        ? 'cursor-grabbing'
        : 'cursor-grab'
      : dragMove
        ? 'cursor-move'
        : showCadCrosshair
          ? 'cursor-none'
          : 'cursor-crosshair';

  const botTableY = layout.maxBottomY + 42;

  const renderLegacyBody = (cb: ComputedBodyLayout) => {
    const b = cb.body;
    const pal = ERA_PALETTES[b.era];
    const isSelected = selectedBodySet.has(b.id);
    const polyPoints = `${cb.x},${cb.topY} ${cb.x + cb.width},${cb.topY} ${cb.x + cb.width},${cb.bottomEndY} ${cb.x},${cb.bottomStartY}`;
    const innerTop = cb.topY + cb.reinetaTopH + cb.refuerzoTopH;
    const innerBotStart = cb.bottomStartY - cb.reinetaBottomH - cb.refuerzoBottomH;
    const innerBotEnd = cb.bottomEndY - cb.reinetaBottomH - cb.refuerzoBottomH;
    const n = Math.max(1, b.stripCount);
    const topVals = [
      b.code,
      b.armingDate || '-',
      b.repairDate || '-',
      String(b.floatCount),
      b.floatType,
      b.corkLine,
      b.topMainCable,
      String(b.topCableBz).replace('.', ','),
      String(b.lte).replace('.', ','),
      b.embandePct,
    ];
    const botVals = [
      String(b.leadCount),
      b.bottomMainCable,
      b.leadLine,
      String(b.bottomCableBz).replace('.', ','),
      String(b.kgPerFathom),
      b.dvPct,
    ];

    return (
      <g
        key={b.id}
        onClick={(e) => {
          if (justBoxDraggedRef.current) return;
          if (activeTool === 'erase') {
            if (readOnly) return;
            e.stopPropagation();
            onDeleteBodiesAndEntities([b.id], []);
            return;
          }
          if (activeTool !== 'select') return;
          e.stopPropagation();
          if (e.shiftKey) {
            onSelectBodies(
              selectedBodySet.has(b.id)
                ? selectedBodyIds.filter((id) => id !== b.id)
                : [...selectedBodyIds, b.id]
            );
          } else {
            onSelectEntities([]);
            onSelectBodies([b.id]);
          }
        }}
        className={activeTool === 'select' || activeTool === 'erase' ? 'cursor-pointer' : ''}
      >
        {showTables &&
          (() => {
            let cy = 60;
            return TOP_TABLE_ROWS.map((row, idx) => {
              const rectY = cy;
              cy += row.h;
              return (
                <g key={row.label}>
                  <rect
                    x={cb.x}
                    y={rectY}
                    width={cb.width}
                    height={row.h}
                    fill={row.isHeader ? (isSelected ? '#133b6e' : '#0d1c33') : isSelected ? '#0f1621' : '#070a0f'}
                    stroke={isSelected ? '#38bdf8' : '#252e3c'}
                    strokeWidth={getDisplayStrokeWidth(isSelected ? 0.9 : 0.6)}
                  />
                  <text
                    x={cb.x + cb.width / 2}
                    y={rectY + row.h * 0.68}
                    textAnchor="middle"
                    fill={row.isHeader ? '#e2e8f0' : '#cbd5e1'}
                    fontSize={idx === 6 ? 7.4 : row.isHeader ? 9.5 : 8.5}
                    fontWeight={row.isHeader ? 600 : 400}
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    {topVals[idx]}
                  </text>
                </g>
              );
            });
          })()}
        <text x={cb.x + cb.width / 2} y={cb.topY - 6} textAnchor="middle" fill={isSelected ? '#7dd3fc' : '#e5e7eb'} fontSize={8.8} fontWeight={600}>
          {b.name}
        </text>
        <polygon points={polyPoints} fill={pal.fill} stroke={isSelected ? '#38bdf8' : pal.stroke} strokeWidth={getDisplayStrokeWidth(isSelected ? 2.2 : 1.1)} />
        {b.orientation === 'vertical'
          ? Array.from({length: n}, (_, i) => {
              const x1 = cb.x + (cb.width * i) / n;
              const yBot = lerpBottomY(cb, x1) - cb.reinetaBottomH - cb.refuerzoBottomH;
              return i > 0 ? <line key={i} x1={x1} y1={innerTop} x2={x1} y2={yBot} stroke={pal.stroke} strokeOpacity={0.45} strokeWidth={0.7} /> : null;
            })
          : (() => {
              const flatBot = Math.min(innerBotStart, innerBotEnd);
              const spanH = Math.max(20, flatBot - innerTop);
              const step = spanH / n;
              return Array.from({length: n}, (_, i) =>
                i > 0 ? <line key={i} x1={cb.x} y1={innerTop + i * step} x2={cb.x + cb.width} y2={innerTop + i * step} stroke={pal.stroke} strokeOpacity={0.35} strokeWidth={0.6} /> : null
              );
            })()}
        {showTables &&
          (() => {
            let cy = botTableY;
            return BOT_TABLE_ROWS.map((row, idx) => {
              const rectY = cy;
              cy += row.h;
              return (
                <g key={row.label}>
                  <rect x={cb.x} y={rectY} width={cb.width} height={row.h} fill={isSelected ? '#0f1621' : '#070a0f'} stroke={isSelected ? '#38bdf8' : '#252e3c'} strokeWidth={0.6} />
                  <text x={cb.x + cb.width / 2} y={rectY + row.h * 0.68} textAnchor="middle" fill="#cbd5e1" fontSize={idx === 1 ? 7.2 : 8.5} fontFamily="IBM Plex Mono, monospace">
                    {botVals[idx]}
                  </text>
                </g>
              );
            });
          })()}
      </g>
    );
  };

  const renderSingleEntity = (ent: CadEntity, overrideStroke?: string, overrideOpacity?: number, isGhost = false) => {
    const baseStroke =
      overrideStroke ??
      (selectedSet.has(ent.id) && !isGhost ? cadSettings.selectionHighlightColor : ent.color);
    const strokeColor =
      selectedSet.has(ent.id) && !isGhost
        ? baseStroke
        : mapColorForPaperSheet(baseStroke, isPaperSheet, false);
    const sw = ent.strokeWidth <= 0 ? 0 : getDisplayStrokeWidth(ent.strokeWidth);
    const dash = sw > 0 ? getStrokeDash(ent) : undefined;
    const pat = ent.hatchPattern;
    const hasHatch = !!pat;
    const hatchBaseColor = mapColorForPaperSheet(ent.color, isPaperSheet, true);
    const hatchFill =
      pat === 'solid'
        ? hatchBaseColor
        : pat
          ? `url(#${hatchPatternId(pat, hatchBaseColor, ent.hatchScale ?? 1, ent.hatchAngle ?? 0)})`
          : undefined;
    const fillVal = hasHatch
      ? hatchFill
      : ent.fillColor
        ? mapColorForPaperSheet(ent.fillColor, isPaperSheet, true)
        : 'none';
    const fillOp = hasHatch
      ? ent.hatchOpacity ?? (pat === 'solid' ? 0.28 : 0.72)
      : ent.fillColor
        ? ent.fillOpacity ?? 0.22
        : 0;
    const anchor = getEntityAnchor(ent);
    const rotTransform = ent.rotation ? `rotate(${ent.rotation} ${anchor.x} ${anchor.y})` : undefined;

    const pts =
      stretchDrag && stretchDrag.entityId === ent.id && !isGhost
        ? ent.points.map((p, i) => (i === stretchDrag.endIndex ? stretchDrag.currentPt : p))
        : ent.points;

    let body: React.ReactNode = null;

    if (ent.type === 'line' && pts.length >= 2) {
      body = (
        <>
          {!isGhost && <line x1={pts[0].x} y1={pts[0].y} x2={pts[1].x} y2={pts[1].y} stroke="transparent" strokeWidth={12 / Math.max(0.4, Math.min(2, zoom))} />}
          <line x1={pts[0].x} y1={pts[0].y} x2={pts[1].x} y2={pts[1].y} stroke={strokeColor} strokeWidth={sw} strokeDasharray={dash} />
        </>
      );
    } else if (ent.type === 'polyline' && pts.length >= 2) {
      const pStr = pts.map((p) => `${p.x},${p.y}`).join(' ');
      body = ent.closed ? (
        <>
          {!isGhost && <polygon points={pStr} fill="transparent" stroke="transparent" strokeWidth={10 / Math.max(0.4, Math.min(2, zoom))} />}
          <polygon points={pStr} fill={fillVal} fillOpacity={fillOp} stroke={strokeColor} strokeWidth={sw} strokeDasharray={dash} strokeLinejoin="round" />
        </>
      ) : (
        <>
          {!isGhost && <polyline points={pStr} fill="none" stroke="transparent" strokeWidth={12 / Math.max(0.4, Math.min(2, zoom))} />}
          <polyline points={pStr} fill={fillVal} fillOpacity={fillOp} stroke={strokeColor} strokeWidth={sw} strokeDasharray={dash} strokeLinejoin="round" />
        </>
      );
    } else if (ent.type === 'circle' && pts.length >= 2) {
      const r = Math.max(2, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      body = <circle cx={pts[0].x} cy={pts[0].y} r={r} fill={fillVal} fillOpacity={fillOp} stroke={strokeColor} strokeWidth={sw} strokeDasharray={dash} />;
    } else if (ent.type === 'polygon' && pts.length >= 2) {
      body = <polygon points={regularPolygonPoints(pts[0], pts[1], ent.polygonSides ?? 6)} fill={fillVal} fillOpacity={fillOp} stroke={strokeColor} strokeWidth={sw} strokeDasharray={dash} />;
    } else if (ent.type === 'ellipse' && pts.length >= 2) {
      const cx = (pts[0].x + pts[1].x) / 2;
      const cy = (pts[0].y + pts[1].y) / 2;
      const rx = Math.max(2, Math.abs(pts[1].x - pts[0].x) / 2);
      const ry = Math.max(2, Math.abs(pts[1].y - pts[0].y) / 2);
      body = <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={fillVal} fillOpacity={fillOp} stroke={strokeColor} strokeWidth={sw} strokeDasharray={dash} />;
    } else if (ent.type === 'arc' && pts.length >= 3) {
      const [p1, p2, ctrl] = pts;
      body = (
        <>
          {!isGhost && <path d={`M ${p1.x} ${p1.y} Q ${ctrl.x} ${ctrl.y} ${p2.x} ${p2.y}`} fill="none" stroke="transparent" strokeWidth={12} />}
          <path d={`M ${p1.x} ${p1.y} Q ${ctrl.x} ${ctrl.y} ${p2.x} ${p2.y}`} fill="none" stroke={strokeColor} strokeWidth={sw} strokeDasharray={dash} />
        </>
      );
    } else if (ent.type === 'hatch') {
      const hPat = ent.hatchPattern ?? 'diag45';
      const hFill =
        hPat === 'solid'
          ? ent.color
          : `url(#${hatchPatternId(hPat, ent.color, ent.hatchScale ?? 1, ent.hatchAngle ?? 0)})`;
      const hOp = ent.hatchOpacity ?? (hPat === 'solid' ? 0.28 : 0.78);
      const hShape = ent.hatchShape ?? 'rect';
      const isHatchSelected = selectedSet.has(ent.id) && !isGhost;
      const strokeForHatch = isHatchSelected
        ? cadSettings.selectionHighlightColor
        : overrideStroke
          ? overrideStroke
          : 'none';
      const hatchDash = isHatchSelected
        ? `${6 / Math.max(0.35, zoom)} ${3 / Math.max(0.35, zoom)}`
        : dash;
      if (hShape === 'circle' && ent.hatchCenter && ent.hatchRx) {
        body = (
          <circle
            cx={ent.hatchCenter.x}
            cy={ent.hatchCenter.y}
            r={Math.max(2, ent.hatchRx)}
            fill={hFill}
            fillOpacity={hOp}
            stroke={strokeForHatch}
            strokeWidth={isHatchSelected ? Math.max(1.2, sw) : sw}
            strokeDasharray={hatchDash}
          />
        );
      } else if (hShape === 'ellipse' && ent.hatchCenter && ent.hatchRx && ent.hatchRy) {
        body = (
          <ellipse
            cx={ent.hatchCenter.x}
            cy={ent.hatchCenter.y}
            rx={Math.max(2, ent.hatchRx)}
            ry={Math.max(2, ent.hatchRy)}
            fill={hFill}
            fillOpacity={hOp}
            stroke={strokeForHatch}
            strokeWidth={isHatchSelected ? Math.max(1.2, sw) : sw}
            strokeDasharray={hatchDash}
          />
        );
      } else if (hShape === 'polygon' && pts.length >= 3) {
        const pStr = pts.map((p) => `${p.x},${p.y}`).join(' ');
        body = (
          <polygon
            points={pStr}
            fill={hFill}
            fillOpacity={hOp}
            stroke={strokeForHatch}
            strokeWidth={isHatchSelected ? Math.max(1.2, sw) : sw}
            strokeDasharray={hatchDash}
            strokeLinejoin="round"
          />
        );
      } else if (pts.length >= 2) {
        const x = Math.min(pts[0].x, pts[1].x);
        const y = Math.min(pts[0].y, pts[1].y);
        const w = Math.abs(pts[1].x - pts[0].x);
        const h = Math.abs(pts[1].y - pts[0].y);
        body = (
          <rect
            x={x}
            y={y}
            width={w}
            height={h}
            rx={ent.cornerRadius ?? 0}
            fill={hFill}
            fillOpacity={hOp}
            stroke={strokeForHatch}
            strokeWidth={isHatchSelected ? Math.max(1.2, sw) : sw}
            strokeDasharray={hatchDash}
          />
        );
      }
    } else if (ent.type === 'rect' && pts.length >= 2) {
      const x = Math.min(pts[0].x, pts[1].x);
      const y = Math.min(pts[0].y, pts[1].y);
      const w = Math.abs(pts[1].x - pts[0].x);
      const h = Math.abs(pts[1].y - pts[0].y);
      body = (
        <rect
          x={x}
          y={y}
          width={w}
          height={h}
          rx={ent.cornerRadius ?? 0}
          fill={fillVal}
          fillOpacity={fillOp}
          stroke={strokeColor}
          strokeWidth={sw}
          strokeDasharray={dash}
        />
      );
    } else if (ent.type === 'dimension' && pts.length >= 2) {
      const [p1, p2] = pts;
      const dimMode = ent.dimMode ?? cadSettings.dimMode;
      const dimOffset = ent.dimOffset ?? cadSettings.dimDefaultOffset;
      const arrowStyle = ent.dimArrowStyle ?? cadSettings.dimArrowStyle;
      const arrowSize = ent.dimArrowSize ?? cadSettings.dimArrowSize;
      const fontSize = ent.dimFontSize ?? cadSettings.dimFontSize;
      const textPosition = ent.dimTextPos ?? cadSettings.dimTextPos;
      const extOvershoot = ent.dimExtOvershoot ?? cadSettings.dimExtOvershoot;
      const extGap = ent.dimExtGap ?? cadSettings.dimExtGap;

      const g = computeDimensionGeometry(p1, p2, {
        mode: dimMode,
        offset: dimOffset,
        extGap,
        extOvershoot,
        textPos: textPosition,
        fontSize,
      });

      const label = formatDimensionLabel(
        g.measuredPx,
        measureUnit,
        metersPerPx,
        ent,
        cadSettings.dimPrecision,
        cadSettings.dimShowUnit
      );

      const renderTerminator = (tip: Point2D, towards: Point2D, key: string) => {
        if (arrowStyle === 'none') return null;
        if (arrowStyle === 'dot') {
          return <circle key={key} cx={tip.x} cy={tip.y} r={arrowSize * 0.36} fill={strokeColor} />;
        }
        const ang = Math.atan2(towards.y - tip.y, towards.x - tip.x);
        if (arrowStyle === 'tick') {
          const tLen = arrowSize * 0.72;
          const ta = ang + Math.PI / 4;
          return (
            <line
              key={key}
              x1={tip.x - Math.cos(ta) * tLen}
              y1={tip.y - Math.sin(ta) * tLen}
              x2={tip.x + Math.cos(ta) * tLen}
              y2={tip.y + Math.sin(ta) * tLen}
              stroke={strokeColor}
              strokeWidth={Math.max(1.2, sw * 1.2)}
            />
          );
        }
        // Classic AutoCAD closed filled arrow
        const aw = arrowSize * 0.34;
        const bx = tip.x + Math.cos(ang) * arrowSize;
        const by = tip.y + Math.sin(ang) * arrowSize;
        const nx = -Math.sin(ang) * aw;
        const ny = Math.cos(ang) * aw;
        return (
          <polygon
            key={key}
            points={`${tip.x},${tip.y} ${bx + nx},${by + ny} ${bx - nx},${by - ny}`}
            fill={strokeColor}
          />
        );
      };

      const isCompactImportedDim = ent.id.startsWith('mod-dim-') || ent.id.startsWith('lay') || fontSize < 7;
      const estW = isCompactImportedDim
        ? Math.max(fontSize * 1.4, label.length * fontSize * 0.58 + 2)
        : Math.max(38, label.length * fontSize * 0.62 + 10);
      const pillH = isCompactImportedDim ? fontSize + 1.5 : fontSize + 5;
      const thinSw = Math.max(0.5, sw * 0.78);

      body = (
        <>
          {/* Generous invisible hit lines */}
          <line x1={g.d1.x} y1={g.d1.y} x2={g.d2.x} y2={g.d2.y} stroke="transparent" strokeWidth={14} />
          <line x1={g.ext1Start.x} y1={g.ext1Start.y} x2={g.ext1End.x} y2={g.ext1End.y} stroke="transparent" strokeWidth={10} />
          <line x1={g.ext2Start.x} y1={g.ext2Start.y} x2={g.ext2End.x} y2={g.ext2End.y} stroke="transparent" strokeWidth={10} />
          {/* Extension lines */}
          <line x1={g.ext1Start.x} y1={g.ext1Start.y} x2={g.ext1End.x} y2={g.ext1End.y} stroke={strokeColor} strokeOpacity={0.85} strokeWidth={thinSw} />
          <line x1={g.ext2Start.x} y1={g.ext2Start.y} x2={g.ext2End.x} y2={g.ext2End.y} stroke={strokeColor} strokeOpacity={0.85} strokeWidth={thinSw} />
          {/* Main dimension line */}
          <line x1={g.d1.x} y1={g.d1.y} x2={g.d2.x} y2={g.d2.y} stroke={strokeColor} strokeWidth={sw} strokeDasharray={dash} />
          {renderTerminator(g.d1, g.d2, 'arr1')}
          {renderTerminator(g.d2, g.d1, 'arr2')}
          {/* Rotated measurement label with tight AutoCAD mask */}
          <g transform={`translate(${g.textPos.x}, ${g.textPos.y}) rotate(${g.textAngleDeg})`}>
            {!isCompactImportedDim && (
              <rect
                x={-estW / 2}
                y={-pillH / 2}
                width={estW}
                height={pillH}
                rx={2}
                fill={cadSettings.canvasBg || '#000000'}
                fillOpacity={0.92}
                stroke={selectedSet.has(ent.id) ? '#38bdf8' : strokeColor}
                strokeOpacity={selectedSet.has(ent.id) ? 0.9 : 0.35}
                strokeWidth={Math.max(0.5, thinSw * 0.7)}
              />
            )}
            <text
              x={0}
              y={fontSize * 0.34}
              textAnchor="middle"
              fill={strokeColor}
              stroke={isCompactImportedDim ? cadSettings.canvasBg || '#000000' : undefined}
              strokeWidth={isCompactImportedDim ? Math.max(0.4, fontSize * 0.24) : undefined}
              strokeLinejoin="round"
              paintOrder={isCompactImportedDim ? 'stroke fill' : undefined}
              fontSize={fontSize}
              fontWeight={isCompactImportedDim ? 500 : 600}
              fontFamily="IBM Plex Mono, monospace"
            >
              {label}
            </text>
          </g>
        </>
      );
    } else if (ent.type === 'leader' && pts.length >= 2) {
      const [tip, end] = pts;
      const ang = Math.atan2(tip.y - end.y, tip.x - end.x);
      const ax1 = tip.x - 9 * Math.cos(ang - 0.38);
      const ay1 = tip.y - 9 * Math.sin(ang - 0.38);
      const ax2 = tip.x - 9 * Math.cos(ang + 0.38);
      const ay2 = tip.y - 9 * Math.sin(ang + 0.38);
      const fontMeta = CAD_FONT_FAMILIES.find((f) => f.id === ent.fontFamily);
      body = (
        <>
          <line x1={tip.x} y1={tip.y} x2={end.x} y2={end.y} stroke="transparent" strokeWidth={12} />
          <line x1={tip.x} y1={tip.y} x2={end.x} y2={end.y} stroke={strokeColor} strokeWidth={sw} strokeDasharray={dash} />
          <polygon points={`${tip.x},${tip.y} ${ax1},${ay1} ${ax2},${ay2}`} fill={strokeColor} />
          <line x1={end.x} y1={end.y} x2={end.x + 20} y2={end.y} stroke={strokeColor} strokeWidth={sw} strokeDasharray={dash} />
          <text
            x={end.x + 24}
            y={end.y + 4}
            fill={strokeColor}
            fontSize={ent.fontSize ?? 11}
            fontFamily={fontMeta?.css ?? ent.fontFamily ?? 'Arial, sans-serif'}
            fontWeight={ent.fontWeight ?? 'bold'}
            fontStyle={ent.fontStyle ?? 'normal'}
            textDecoration={svgTextDecoration(ent.textDecoration)}
          >
            {ent.text}
          </text>
        </>
      );
    } else if (ent.type === 'table' && pts.length >= 1) {
      const rows = ent.tableRows ?? [ent.text || 'Nota'];
      const p = pts[0];
      const w = 148;
      const rh = 20;
      const fontMeta = CAD_FONT_FAMILIES.find((f) => f.id === ent.fontFamily);
      body = (
        <>
          <rect x={p.x} y={p.y} width={w} height={rows.length * rh} fill={ent.fillColor ?? '#0a0e14'} stroke={strokeColor} strokeWidth={sw} strokeDasharray={dash} />
          {rows.map((r, i) => (
            <g key={i}>
              {i > 0 && <line x1={p.x} y1={p.y + i * rh} x2={p.x + w} y2={p.y + i * rh} stroke={strokeColor} strokeOpacity={0.55} strokeWidth={Math.max(0.6, sw * 0.6)} strokeDasharray={dash} />}
              <text x={p.x + 6} y={p.y + i * rh + 13} fill={i === 0 ? strokeColor : '#e5e7eb'} fontSize={ent.fontSize ?? 9} fontWeight={i === 0 ? 700 : 400} fontFamily={fontMeta?.css ?? 'IBM Plex Mono, monospace'}>
                {r}
              </text>
            </g>
          ))}
        </>
      );
    } else if (ent.type === 'block' && pts.length >= 1) {
      const p = pts[0];
      body = (
        <g transform={`translate(${p.x}, ${p.y})`}>
          {renderBlockSymbol(ent.blockKind ?? 'flotador', strokeColor)}
        </g>
      );
    } else if (ent.type === 'text' && pts.length >= 1) {
      if (inlineText?.entityId === ent.id && !isGhost) return null;
      const fontMeta = CAD_FONT_FAMILIES.find((f) => f.id === ent.fontFamily);
      const fs = ent.fontSize ?? 14;
      const txt = ent.text ?? '';
      const lines = txt.split('\n');
      const anchorAttr =
        ent.align === 'center' ? 'middle' : ent.align === 'right' ? 'end' : 'start';
      const maxLen = Math.max(4, ...lines.map((l) => l.length));
      const boxW = maxLen * fs * 0.62;
      const hitX =
        ent.align === 'center'
          ? pts[0].x - boxW / 2
          : ent.align === 'right'
            ? pts[0].x - boxW
            : pts[0].x;
      body = (
        <>
          {!isGhost && (
            <rect
              x={hitX - 3}
              y={pts[0].y - fs}
              width={boxW + 6}
              height={lines.length * fs * 1.25 + 4}
              fill="transparent"
            />
          )}
          <text
            x={pts[0].x}
            y={pts[0].y}
            textAnchor={anchorAttr}
            fill={strokeColor}
            fontSize={fs}
            fontFamily={fontMeta?.css ?? ent.fontFamily ?? 'Arial, sans-serif'}
            fontWeight={ent.fontWeight ?? 'normal'}
            fontStyle={ent.fontStyle ?? 'normal'}
            style={{textDecoration: svgTextDecoration(ent.textDecoration)}}
          >
            {lines.length === 1
              ? txt
              : lines.map((line, idx) => (
                  <tspan key={idx} x={pts[0].x} dy={idx === 0 ? 0 : fs * 1.22}>
                    {line || ' '}
                  </tspan>
                ))}
          </text>
        </>
      );
    }

    if (!body) return null;
    if (isGhost) {
      return (
        <g key={`ghost-${ent.id}`} opacity={overrideOpacity ?? 0.6} pointerEvents="none" transform={rotTransform}>
          {body}
        </g>
      );
    }
    return <g transform={rotTransform}>{body}</g>;
  };

  const renderEntity = (ent: CadEntity) => {
    const layer = layerMap.get(ent.layer);
    if (layer && !layer.visible) return null;

    const isSelected = selectedSet.has(ent.id);
    const isDraggingThis = !!dragMove && dragMove.ids.includes(ent.id);
    const translateAttr =
      isDraggingThis && dragMove ? `translate(${dragMove.dx}, ${dragMove.dy})` : undefined;

    return (
      <g
        key={ent.id}
        transform={translateAttr}
        onPointerDown={(e) => handleEntityPointerDown(e, ent)}
        onDoubleClick={(e) => handleEntityDoubleClick(e, ent)}
        className={
          showCadCrosshair
            ? ''
            : activeTool === 'move'
              ? 'cursor-move'
              : activeTool === 'select' ||
                  activeTool === 'erase' ||
                  activeTool === 'copy' ||
                  activeTool === 'rotate' ||
                  activeTool === 'mirror' ||
                  activeTool === 'offset' ||
                  activeTool === 'extend' ||
                  activeTool === 'stretch' ||
                  activeTool === 'trim' ||
                  activeTool === 'break' ||
                  activeTool === 'fillet' ||
                  activeTool === 'chamfer' ||
                  activeTool === 'region'
                ? 'cursor-pointer'
                : ''
        }
      >
        {renderSingleEntity(ent)}
        {isSelected && ent.points.length > 0 && (
          <g data-cad-overlay="true" pointerEvents="none">
            {ent.points.map((pt, idx) => (
              <rect
                key={idx}
                x={pt.x - 3.2 / Math.max(0.4, Math.min(2, zoom))}
                y={pt.y - 3.2 / Math.max(0.4, Math.min(2, zoom))}
                width={6.4 / Math.max(0.4, Math.min(2, zoom))}
                height={6.4 / Math.max(0.4, Math.min(2, zoom))}
                fill="#000"
                stroke="#38bdf8"
                strokeWidth={1.3 / Math.max(0.4, Math.min(2, zoom))}
              />
            ))}
            {/* AutoCAD-style dynamic length badge on selected segment(s) */}
            {selectedEntityIds.length <= 3 &&
              cadSettings.showDimLabels &&
              (() => {
                const invZ = 1 / Math.max(0.35, Math.min(2.2, zoom));
                const fs = 9.5 * invZ;
                const badge = (cx: number, cy: number, txt: string, k: string) => {
                  const bw = Math.max(40 * invZ, txt.length * fs * 0.63 + 10 * invZ);
                  const bh = 15 * invZ;
                  return (
                    <g key={k} transform={`translate(${cx}, ${cy})`}>
                      <rect
                        x={-bw / 2}
                        y={-bh / 2}
                        width={bw}
                        height={bh}
                        rx={2.5 * invZ}
                        fill="#050b14"
                        fillOpacity={0.94}
                        stroke="#38bdf8"
                        strokeWidth={0.9 * invZ}
                      />
                      <text
                        x={0}
                        y={fs * 0.34}
                        textAnchor="middle"
                        fill="#7dd3fc"
                        fontSize={fs}
                        fontWeight={600}
                        fontFamily="IBM Plex Mono, monospace"
                      >
                        {txt}
                      </text>
                    </g>
                  );
                };

                if (ent.type === 'line' && ent.points.length >= 2) {
                  const [a, b] = ent.points;
                  const len = Math.hypot(b.x - a.x, b.y - a.y);
                  if (len < 1) return null;
                  const nx = -(b.y - a.y) / len;
                  const ny = (b.x - a.x) / len;
                  return badge(
                    (a.x + b.x) / 2 + nx * 14 * invZ,
                    (a.y + b.y) / 2 + ny * 14 * invZ,
                    formatLength(len, measureUnit, metersPerPx),
                    'seg-ln'
                  );
                }
                if (ent.type === 'polyline' && ent.points.length >= 2) {
                  const segs: React.ReactNode[] = [];
                  const count = ent.closed ? ent.points.length : ent.points.length - 1;
                  const limit = Math.min(count, 10);
                  for (let i = 0; i < limit; i++) {
                    const a = ent.points[i];
                    const b = ent.points[(i + 1) % ent.points.length];
                    const len = Math.hypot(b.x - a.x, b.y - a.y);
                    if (len < 18 * invZ) continue;
                    segs.push(
                      badge(
                        (a.x + b.x) / 2,
                        (a.y + b.y) / 2 - 11 * invZ,
                        formatLength(len, measureUnit, metersPerPx),
                        `pl-${i}`
                      )
                    );
                  }
                  return segs;
                }
                if (ent.type === 'rect' && ent.points.length >= 2) {
                  const [a, b] = ent.points;
                  const w = Math.abs(b.x - a.x);
                  const h = Math.abs(b.y - a.y);
                  return (
                    <>
                      {badge((a.x + b.x) / 2, Math.min(a.y, b.y) - 12 * invZ, formatLength(w, measureUnit, metersPerPx), 'rw')}
                      {badge(Math.max(a.x, b.x) + 32 * invZ, (a.y + b.y) / 2, formatLength(h, measureUnit, metersPerPx), 'rh')}
                    </>
                  );
                }
                if (ent.type === 'circle' && ent.points.length >= 2) {
                  const [c, rim] = ent.points;
                  const r = Math.hypot(rim.x - c.x, rim.y - c.y);
                  return badge(
                    c.x,
                    c.y - r - 12 * invZ,
                    `R ${formatLength(r, measureUnit, metersPerPx)} · Ø ${formatLength(r * 2, measureUnit, metersPerPx)}`,
                    'cir-r'
                  );
                }
                return null;
              })()}
          </g>
        )}
      </g>
    );
  };

  // Live ghost previews for Copy / Rotate / Mirror / Offset / Extend / Area / Draw
  const renderInteractivePreviews = () => {
    const invZ = 1 / Math.max(0.35, Math.min(2.5, zoom));
    const dash = getStrokeDash({lineStyle: activeLineStyle}) ?? '4 4';
    const previews: React.ReactNode[] = [];

    // COPY ghost preview
    if (activeTool === 'copy' && copyBasePoint && selectedEntityIds.length > 0) {
      const dx = pointerWorld.x - copyBasePoint.x;
      const dy = pointerWorld.y - copyBasePoint.y;
      previews.push(
        <g key="copy-prev" data-cad-overlay="true" pointerEvents="none">
          <line x1={copyBasePoint.x} y1={copyBasePoint.y} x2={pointerWorld.x} y2={pointerWorld.y} stroke="#22c55e" strokeWidth={1.2 * invZ} strokeDasharray={`${5 * invZ} ${4 * invZ}`} />
          <circle cx={copyBasePoint.x} cy={copyBasePoint.y} r={4 * invZ} fill="#22c55e" />
          <g transform={`translate(${dx}, ${dy})`}>
            {plan.entities
              .filter((e) => selectedSet.has(e.id))
              .map((e) => renderSingleEntity(e, '#22c55e', 0.65, true))}
          </g>
        </g>
      );
    }

    // ROTATE ghost preview
    if (activeTool === 'rotate' && rotatePivot && selectedEntityIds.length > 0) {
      const angRad = Math.atan2(pointerWorld.y - rotatePivot.y, pointerWorld.x - rotatePivot.x) - rotateRefAngle;
      const angDeg = ((angRad * 180) / Math.PI + 360) % 360;
      const shownDeg = rotateAngleInput.trim() ? `${rotateAngleInput}_°` : `${angDeg.toFixed(1)}°`;
      previews.push(
        <g key="rot-prev" data-cad-overlay="true" pointerEvents="none">
          <line x1={rotatePivot.x} y1={rotatePivot.y} x2={pointerWorld.x} y2={pointerWorld.y} stroke="#eab308" strokeWidth={1.2 * invZ} strokeDasharray={`${5 * invZ} ${4 * invZ}`} />
          <circle cx={rotatePivot.x} cy={rotatePivot.y} r={5 * invZ} fill="none" stroke="#eab308" strokeWidth={1.6 * invZ} />
          {plan.entities
            .filter((e) => selectedSet.has(e.id))
            .map((e) => renderSingleEntity(rotateEntity(e, rotatePivot, angRad), '#eab308', 0.68, true))}
          <text x={pointerWorld.x + 12 * invZ} y={pointerWorld.y - 10 * invZ} fill="#fde047" fontSize={11 * invZ} fontFamily="IBM Plex Mono, monospace" fontWeight={700}>
            ∠ {shownDeg}
          </text>
        </g>
      );
    }

    // MIRROR ghost preview
    if (activeTool === 'mirror' && mirrorAxisStart && !mirrorPending) {
      previews.push(
        <g key="mir-prev" data-cad-overlay="true" pointerEvents="none">
          <line x1={mirrorAxisStart.x} y1={mirrorAxisStart.y} x2={pointerWorld.x} y2={pointerWorld.y} stroke="#38bdf8" strokeWidth={1.4 * invZ} strokeDasharray={`${7 * invZ} ${4 * invZ}`} />
          <circle cx={mirrorAxisStart.x} cy={mirrorAxisStart.y} r={4 * invZ} fill="#38bdf8" />
          {plan.entities
            .filter((e) => selectedSet.has(e.id))
            .map((e) => renderSingleEntity(mirrorEntity(e, mirrorAxisStart, pointerWorld), '#38bdf8', 0.68, true))}
        </g>
      );
    }
    if (mirrorPending) {
      previews.push(
        <g key="mir-pending" data-cad-overlay="true" pointerEvents="none">
          {mirrorPending.mirrored.map((e) => renderSingleEntity(e, '#22c55e', 0.8, true))}
        </g>
      );
    }

    // OFFSET live preview (multi-object!)
    if (activeTool === 'offset' && offsetSourceIds.length > 0) {
      const distVal = parseFloat(offsetDistInput.replace(',', '.'));
      const distPx = unitToPx(
        Number.isFinite(distVal) && distVal > 0 ? distVal : 1,
        measureUnit,
        metersPerPx
      );
      const ghostNodes: React.ReactNode[] = [];
      offsetSourceIds.forEach((id, idx) => {
        const src = plan.entities.find((it) => it.id === id);
        if (!src) return;
        const preview = offsetEntity(src, distPx, pointerWorld);
        if (preview) {
          ghostNodes.push(
            <g key={`off-p-${idx}`}>
              {renderSingleEntity(preview, '#22c55e', 0.82, true)}
            </g>
          );
        }
      });
      if (ghostNodes.length > 0) {
        previews.push(
          <g key="off-prev" data-cad-overlay="true" pointerEvents="none">
            {ghostNodes}
          </g>
        );
      }
    }

    // EXTEND exact axial projection preview (ZERO rotation!)
    if (activeTool === 'extend' && extendPreview) {
      previews.push(
        <g key="ext-prev" data-cad-overlay="true" pointerEvents="none">
          <line
            x1={extendPreview.fromPt.x}
            y1={extendPreview.fromPt.y}
            x2={extendPreview.targetPt.x}
            y2={extendPreview.targetPt.y}
            stroke="#22c55e"
            strokeWidth={2 * invZ}
            strokeDasharray={`${6 * invZ} ${3 * invZ}`}
          />
          <circle cx={extendPreview.targetPt.x} cy={extendPreview.targetPt.y} r={5 * invZ} fill="none" stroke="#22c55e" strokeWidth={2 * invZ} />
        </g>
      );
    }

    // HATCH exact adaptive live hover preview
    if (activeTool === 'hatch' && hatchPreview && draftPoints.length === 0) {
      const hpFill =
        activeHatchPattern === 'solid'
          ? activeColor
          : `url(#${hatchPatternId(activeHatchPattern, activeColor, 1, 0)})`;
      const hpOp = activeHatchPattern === 'solid' ? 0.25 : 0.62;
      const hpDash = `${6 * invZ} ${3 * invZ}`;
      if (hatchPreview.hatchShape === 'circle' && hatchPreview.hatchCenter && hatchPreview.hatchRx) {
        previews.push(
          <circle
            key="ht-prev"
            data-cad-overlay="true"
            pointerEvents="none"
            cx={hatchPreview.hatchCenter.x}
            cy={hatchPreview.hatchCenter.y}
            r={Math.max(2, hatchPreview.hatchRx)}
            fill={hpFill}
            fillOpacity={hpOp}
            stroke="#22c55e"
            strokeWidth={1.6 * invZ}
            strokeDasharray={hpDash}
          />
        );
      } else if (
        hatchPreview.hatchShape === 'ellipse' &&
        hatchPreview.hatchCenter &&
        hatchPreview.hatchRx &&
        hatchPreview.hatchRy
      ) {
        previews.push(
          <ellipse
            key="ht-prev"
            data-cad-overlay="true"
            pointerEvents="none"
            cx={hatchPreview.hatchCenter.x}
            cy={hatchPreview.hatchCenter.y}
            rx={Math.max(2, hatchPreview.hatchRx)}
            ry={Math.max(2, hatchPreview.hatchRy)}
            fill={hpFill}
            fillOpacity={hpOp}
            stroke="#22c55e"
            strokeWidth={1.6 * invZ}
            strokeDasharray={hpDash}
          />
        );
      } else if (hatchPreview.hatchShape === 'polygon' && hatchPreview.points.length >= 3) {
        previews.push(
          <polygon
            key="ht-prev"
            data-cad-overlay="true"
            pointerEvents="none"
            points={hatchPreview.points.map((p) => `${p.x},${p.y}`).join(' ')}
            fill={hpFill}
            fillOpacity={hpOp}
            stroke="#22c55e"
            strokeWidth={1.6 * invZ}
            strokeDasharray={hpDash}
            strokeLinejoin="round"
          />
        );
      } else if (hatchPreview.points.length >= 2) {
        const x = Math.min(hatchPreview.points[0].x, hatchPreview.points[1].x);
        const y = Math.min(hatchPreview.points[0].y, hatchPreview.points[1].y);
        const w = Math.abs(hatchPreview.points[1].x - hatchPreview.points[0].x);
        const h = Math.abs(hatchPreview.points[1].y - hatchPreview.points[0].y);
        previews.push(
          <rect
            key="ht-prev"
            data-cad-overlay="true"
            pointerEvents="none"
            x={x}
            y={y}
            width={w}
            height={h}
            fill={hpFill}
            fillOpacity={hpOp}
            stroke="#22c55e"
            strokeWidth={1.6 * invZ}
            strokeDasharray={hpDash}
          />
        );
      }
    }

    // Draft drawing previews
    if (draftPoints.length > 0) {
      const first = draftPoints[0];
      const last = draftPoints[draftPoints.length - 1];

      const renderDynamicReadout = (a: Point2D, b: Point2D) => {
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const px = Math.hypot(dx, dy);
        const rawDeg = (-Math.atan2(dy, dx) * 180) / Math.PI;
        const deg = ((rawDeg % 360) + 360) % 360;
        const isoTag =
          isoPlane === 'left'
            ? ' · ISO IZQ'
            : isoPlane === 'top'
              ? ' · ISO SUP'
              : isoPlane === 'right'
                ? ' · ISO DER'
                : '';
        const label =
          (lengthInput.length > 0
            ? `Long: ${lengthInput}_ ${UNIT_SHORT[measureUnit]} · ∠ ${deg.toFixed(0)}°`
            : `${formatLength(px, measureUnit, metersPerPx)} · ∠ ${deg.toFixed(0)}°`) + isoTag;
        const tx = b.x + 14 * invZ;
        const ty = b.y + 18 * invZ;
        const boxW = Math.max(94, label.length * 6.5) * invZ;
        const boxH = 18 * invZ;
        return (
          <g data-cad-overlay="true" pointerEvents="none">
            <rect x={tx} y={ty - boxH * 0.78} width={boxW} height={boxH} rx={3 * invZ} fill="#070b12" fillOpacity={0.94} stroke={lengthInput.length > 0 ? '#38bdf8' : '#334155'} strokeWidth={1.1 * invZ} />
            <text x={tx + 6 * invZ} y={ty} fill={lengthInput.length > 0 ? '#7dd3fc' : '#f1f5f9'} fontSize={10.5 * invZ} fontFamily="IBM Plex Mono, monospace" fontWeight={600}>
              {label}
            </text>
          </g>
        );
      };

      if (activeTool === 'line' || activeTool === 'leader') {
        previews.push(
          <g key="dr-line" data-cad-overlay="true" pointerEvents="none">
            <line x1={last.x} y1={last.y} x2={pointerWorld.x} y2={pointerWorld.y} stroke={activeColor} strokeWidth={getDisplayStrokeWidth(activeLineWeight)} strokeDasharray={dash} />
            <circle cx={last.x} cy={last.y} r={3.8 * invZ} fill="#00ff88" />
            {activeTool === 'line' && renderDynamicReadout(last, pointerWorld)}
          </g>
        );
      } else if (activeTool === 'polyline') {
        previews.push(
          <g key="dr-pl" data-cad-overlay="true" pointerEvents="none">
            <polyline points={[...draftPoints, pointerWorld].map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke={activeColor} strokeWidth={getDisplayStrokeWidth(activeLineWeight)} strokeDasharray={dash} strokeLinejoin="round" />
            {hoveringPolyStart && draftPoints.length >= 2 && (
              <circle cx={first.x} cy={first.y} r={10 * invZ} fill="none" stroke="#00ff88" strokeWidth={2 * invZ} />
            )}
            {renderDynamicReadout(last, pointerWorld)}
          </g>
        );
      } else if (activeTool === 'area') {
        const polyPts = [...draftPoints, pointerWorld];
        previews.push(
          <g key="dr-area" data-cad-overlay="true" pointerEvents="none">
            <polygon points={polyPts.map((p) => `${p.x},${p.y}`).join(' ')} fill="#22c55e" fillOpacity={0.18} stroke="#22c55e" strokeWidth={1.5 * invZ} strokeDasharray={`${5 * invZ} ${3 * invZ}`} />
            {draftPoints.map((pt, i) => (
              <circle key={i} cx={pt.x} cy={pt.y} r={3.5 * invZ} fill="#22c55e" />
            ))}
          </g>
        );
      } else if (activeTool === 'circle') {
        const r = Math.hypot(pointerWorld.x - first.x, pointerWorld.y - first.y);
        previews.push(<circle key="dr-c" cx={first.x} cy={first.y} r={r} fill="none" stroke={activeColor} strokeWidth={getDisplayStrokeWidth(activeLineWeight)} strokeDasharray={dash} />);
      } else if (activeTool === 'polygon') {
        previews.push(<polygon key="dr-pol" points={regularPolygonPoints(first, pointerWorld, 6)} fill="none" stroke={activeColor} strokeWidth={getDisplayStrokeWidth(activeLineWeight)} strokeDasharray={dash} />);
      } else if (activeTool === 'ellipse') {
        const cx = (first.x + pointerWorld.x) / 2;
        const cy = (first.y + pointerWorld.y) / 2;
        previews.push(<ellipse key="dr-el" cx={cx} cy={cy} rx={Math.abs(pointerWorld.x - first.x) / 2} ry={Math.abs(pointerWorld.y - first.y) / 2} fill="none" stroke={activeColor} strokeWidth={getDisplayStrokeWidth(activeLineWeight)} strokeDasharray={dash} />);
      } else if (activeTool === 'arc') {
        previews.push(
          draftPoints.length === 1 ? (
            <line key="dr-a1" x1={first.x} y1={first.y} x2={pointerWorld.x} y2={pointerWorld.y} stroke={activeColor} strokeWidth={getDisplayStrokeWidth(activeLineWeight)} strokeDasharray={dash} />
          ) : (
            <path key="dr-a2" d={`M ${draftPoints[0].x} ${draftPoints[0].y} Q ${pointerWorld.x} ${pointerWorld.y} ${draftPoints[1].x} ${draftPoints[1].y}`} fill="none" stroke={activeColor} strokeWidth={getDisplayStrokeWidth(activeLineWeight)} strokeDasharray={dash} />
          )
        );
      } else if (activeTool === 'rect' || activeTool === 'hatch') {
        const x = Math.min(first.x, pointerWorld.x);
        const y = Math.min(first.y, pointerWorld.y);
        previews.push(
          <rect
            key="dr-rc"
            x={x}
            y={y}
            width={Math.abs(pointerWorld.x - first.x)}
            height={Math.abs(pointerWorld.y - first.y)}
            fill={activeTool === 'hatch' ? (activeHatchPattern === 'solid' ? activeColor : `url(#${hatchPatternId(activeHatchPattern, activeColor)})`) : activeColor}
            fillOpacity={activeTool === 'hatch' ? 0.55 : 0.1}
            stroke={activeColor}
            strokeWidth={getDisplayStrokeWidth(activeLineWeight)}
            strokeDasharray={dash}
          />
        );
      } else if (activeTool === 'dimension') {
        if (draftPoints.length === 1) {
          const px = Math.hypot(pointerWorld.x - first.x, pointerWorld.y - first.y);
          const mx = (first.x + pointerWorld.x) / 2;
          const my = (first.y + pointerWorld.y) / 2;
          previews.push(
            <g key="dr-dim-1" pointerEvents="none">
              <line x1={first.x} y1={first.y} x2={pointerWorld.x} y2={pointerWorld.y} stroke={activeColor} strokeWidth={getDisplayStrokeWidth(activeLineWeight)} strokeDasharray={dash} />
              <circle cx={first.x} cy={first.y} r={3 * invZ} fill={activeColor} />
              <rect x={mx - 38 * invZ} y={my - 17 * invZ} width={76 * invZ} height={15 * invZ} rx={2 * invZ} fill="#000" stroke={activeColor} strokeWidth={0.8 * invZ} />
              <text x={mx} y={my - 6 * invZ} textAnchor="middle" fill={activeColor} fontSize={8.8 * invZ} fontFamily="IBM Plex Mono">
                {formatLength(px, measureUnit, metersPerPx)}
              </text>
            </g>
          );
        } else if (draftPoints.length >= 2) {
          const [dp1, dp2] = draftPoints;
          const off = computeDimOffsetFromPoint(dp1, dp2, pointerWorld, cadSettings.dimMode);
          const g = computeDimensionGeometry(dp1, dp2, {
            mode: cadSettings.dimMode,
            offset: off,
            extGap: cadSettings.dimExtGap,
            extOvershoot: cadSettings.dimExtOvershoot,
            textPos: cadSettings.dimTextPos,
            fontSize: cadSettings.dimFontSize,
          });
          const lbl = formatDimensionLabel(
            g.measuredPx,
            measureUnit,
            metersPerPx,
            {dimPrecision: cadSettings.dimPrecision},
            cadSettings.dimPrecision,
            cadSettings.dimShowUnit
          );
          previews.push(
            <g key="dr-dim-2" pointerEvents="none" opacity={0.9}>
              <line x1={g.ext1Start.x} y1={g.ext1Start.y} x2={g.ext1End.x} y2={g.ext1End.y} stroke={activeColor} strokeWidth={0.9 * invZ} strokeDasharray={`${4 * invZ} ${3 * invZ}`} />
              <line x1={g.ext2Start.x} y1={g.ext2Start.y} x2={g.ext2End.x} y2={g.ext2End.y} stroke={activeColor} strokeWidth={0.9 * invZ} strokeDasharray={`${4 * invZ} ${3 * invZ}`} />
              <line x1={g.d1.x} y1={g.d1.y} x2={g.d2.x} y2={g.d2.y} stroke={activeColor} strokeWidth={1.3 * invZ} />
              <circle cx={g.d1.x} cy={g.d1.y} r={2.8 * invZ} fill={activeColor} />
              <circle cx={g.d2.x} cy={g.d2.y} r={2.8 * invZ} fill={activeColor} />
              <g transform={`translate(${g.textPos.x}, ${g.textPos.y}) rotate(${g.textAngleDeg})`}>
                <rect x={-38 * invZ} y={-8 * invZ} width={76 * invZ} height={16 * invZ} rx={2 * invZ} fill="#000" stroke={activeColor} strokeWidth={0.8 * invZ} />
                <text x={0} y={3.2 * invZ} textAnchor="middle" fill={activeColor} fontSize={9.5 * invZ} fontWeight={600} fontFamily="IBM Plex Mono">
                  {lbl}
                </text>
              </g>
            </g>
          );
        }
      } else if (activeTool === 'measure') {
        const px = Math.hypot(pointerWorld.x - first.x, pointerWorld.y - first.y);
        const mx = (first.x + pointerWorld.x) / 2;
        const my = (first.y + pointerWorld.y) / 2;
        previews.push(
          <g key="dr-meas" pointerEvents="none">
            <line x1={first.x} y1={first.y} x2={pointerWorld.x} y2={pointerWorld.y} stroke="#38bdf8" strokeWidth={1.2 * invZ} strokeDasharray={dash} />
            <rect x={mx - 36 * invZ} y={my - 15 * invZ} width={72 * invZ} height={14 * invZ} rx={2 * invZ} fill="#000" stroke="#38bdf8" strokeWidth={0.8 * invZ} />
            <text x={mx} y={my - 4.5 * invZ} textAnchor="middle" fill="#38bdf8" fontSize={8.5 * invZ} fontFamily="IBM Plex Mono">
              {formatLength(px, measureUnit, metersPerPx)}
            </text>
          </g>
        );
      }
    }

    return previews;
  };

  const renderHatchDef = (id: string, pattern: HatchPatternType, color: string, scale = 1, angle = 0) => {
    const s = Math.max(0.4, Math.min(4, scale));
    const step = 10 * s;
    const tr = (baseAngle: number) => `rotate(${baseAngle + angle})`;
    switch (pattern) {
      case 'diag45':
        return (
          <pattern key={id} id={id} width={step} height={step} patternUnits="userSpaceOnUse" patternTransform={tr(45)}>
            <line x1={0} y1={0} x2={0} y2={step} stroke={color} strokeWidth={1.3} />
          </pattern>
        );
      case 'diag135':
        return (
          <pattern key={id} id={id} width={step} height={step} patternUnits="userSpaceOnUse" patternTransform={tr(-45)}>
            <line x1={0} y1={0} x2={0} y2={step} stroke={color} strokeWidth={1.3} />
          </pattern>
        );
      case 'cross':
        return (
          <pattern key={id} id={id} width={step} height={step} patternUnits="userSpaceOnUse" patternTransform={angle ? tr(0) : undefined}>
            <path d={`M ${step} 0 L 0 0 0 ${step}`} fill="none" stroke={color} strokeWidth={1.2} />
          </pattern>
        );
      case 'horizontal':
        return (
          <pattern key={id} id={id} width={step} height={8 * s} patternUnits="userSpaceOnUse" patternTransform={angle ? tr(0) : undefined}>
            <line x1={0} y1={0} x2={step} y2={0} stroke={color} strokeWidth={1.3} />
          </pattern>
        );
      case 'vertical':
        return (
          <pattern key={id} id={id} width={8 * s} height={step} patternUnits="userSpaceOnUse" patternTransform={angle ? tr(0) : undefined}>
            <line x1={0} y1={0} x2={0} y2={step} stroke={color} strokeWidth={1.3} />
          </pattern>
        );
      case 'dots':
        return (
          <pattern key={id} id={id} width={step} height={step} patternUnits="userSpaceOnUse" patternTransform={angle ? tr(0) : undefined}>
            <circle cx={step * 0.25} cy={step * 0.25} r={1.2} fill={color} />
            <circle cx={step * 0.75} cy={step * 0.75} r={1.2} fill={color} />
          </pattern>
        );
      case 'mesh':
        return (
          <pattern key={id} id={id} width={12 * s} height={12 * s} patternUnits="userSpaceOnUse" patternTransform={tr(45)}>
            <path d={`M ${12 * s} 0 L 0 0 0 ${12 * s}`} fill="none" stroke={color} strokeWidth={1.1} />
          </pattern>
        );
      case 'ansi32':
        return (
          <pattern key={id} id={id} width={14 * s} height={14 * s} patternUnits="userSpaceOnUse" patternTransform={tr(45)}>
            <line x1={0} y1={0} x2={0} y2={14 * s} stroke={color} strokeWidth={1.2} />
            <line x1={4 * s} y1={0} x2={4 * s} y2={14 * s} stroke={color} strokeWidth={1.2} />
          </pattern>
        );
      case 'brick':
        return (
          <pattern key={id} id={id} width={20 * s} height={12 * s} patternUnits="userSpaceOnUse" patternTransform={angle ? tr(0) : undefined}>
            <rect x={0} y={0} width={20 * s} height={6 * s} fill="none" stroke={color} strokeWidth={0.95} />
            <line x1={10 * s} y1={0} x2={10 * s} y2={6 * s} stroke={color} strokeWidth={0.95} />
            <line x1={0} y1={6 * s} x2={0} y2={12 * s} stroke={color} strokeWidth={0.95} />
            <line x1={0} y1={12 * s} x2={20 * s} y2={12 * s} stroke={color} strokeWidth={0.95} />
            <line x1={20 * s} y1={6 * s} x2={20 * s} y2={12 * s} stroke={color} strokeWidth={0.95} />
          </pattern>
        );
      case 'concrete':
        return (
          <pattern key={id} id={id} width={22 * s} height={22 * s} patternUnits="userSpaceOnUse" patternTransform={angle ? tr(0) : undefined}>
            <polygon points={`${4 * s},${5 * s} ${8 * s},${4 * s} ${6 * s},${8 * s}`} fill="none" stroke={color} strokeWidth={0.85} />
            <polygon points={`${14 * s},${13 * s} ${19 * s},${15 * s} ${15 * s},${18 * s}`} fill="none" stroke={color} strokeWidth={0.85} />
            <circle cx={16 * s} cy={5 * s} r={1} fill={color} />
            <circle cx={5 * s} cy={16 * s} r={0.9} fill={color} />
            <circle cx={11 * s} cy={11 * s} r={0.75} fill={color} />
          </pattern>
        );
      case 'hex':
        return (
          <pattern key={id} id={id} width={18 * s} height={16 * s} patternUnits="userSpaceOnUse" patternTransform={angle ? tr(0) : undefined}>
            <path
              d={`M ${4.5 * s} 0 L ${13.5 * s} 0 L ${18 * s} ${8 * s} L ${13.5 * s} ${16 * s} L ${4.5 * s} ${16 * s} L 0 ${8 * s} Z`}
              fill="none"
              stroke={color}
              strokeWidth={0.95}
            />
          </pattern>
        );
      case 'wood':
        return (
          <pattern key={id} id={id} width={28 * s} height={18 * s} patternUnits="userSpaceOnUse" patternTransform={angle ? tr(0) : undefined}>
            <path
              d={`M 0 ${4 * s} Q ${7 * s} ${1 * s} ${14 * s} ${4 * s} T ${28 * s} ${4 * s} M 0 ${11 * s} Q ${7 * s} ${14 * s} ${14 * s} ${11 * s} T ${28 * s} ${11 * s} M 0 ${17 * s} Q ${7 * s} ${15.5 * s} ${14 * s} ${17 * s} T ${28 * s} ${17 * s}`}
              fill="none"
              stroke={color}
              strokeWidth={1}
            />
          </pattern>
        );
      case 'steel':
        return (
          <pattern key={id} id={id} width={14 * s} height={14 * s} patternUnits="userSpaceOnUse" patternTransform={tr(45)}>
            <line x1={0} y1={0} x2={0} y2={14 * s} stroke={color} strokeWidth={1.3} />
            <line x1={7 * s} y1={0} x2={7 * s} y2={14 * s} stroke={color} strokeWidth={1} strokeDasharray={`${4 * s} ${2.5 * s}`} />
          </pattern>
        );
      case 'gravel':
        return (
          <pattern key={id} id={id} width={24 * s} height={24 * s} patternUnits="userSpaceOnUse" patternTransform={angle ? tr(0) : undefined}>
            <path
              d={`M ${2 * s} ${8 * s} L ${6 * s} ${4 * s} L ${10 * s} ${6 * s} L ${8 * s} ${10 * s} Z M ${14 * s} ${4 * s} L ${20 * s} ${2 * s} L ${22 * s} ${8 * s} L ${16 * s} ${10 * s} Z M ${4 * s} ${18 * s} L ${10 * s} ${14 * s} L ${14 * s} ${20 * s} L ${8 * s} ${22 * s} Z M ${16 * s} ${16 * s} L ${22 * s} ${14 * s} L ${20 * s} ${22 * s} L ${14 * s} ${20 * s} Z`}
              fill="none"
              stroke={color}
              strokeWidth={0.9}
            />
          </pattern>
        );
      case 'waves':
        return (
          <pattern key={id} id={id} width={22 * s} height={12 * s} patternUnits="userSpaceOnUse" patternTransform={angle ? tr(0) : undefined}>
            <path
              d={`M 0 ${6 * s} Q ${5.5 * s} ${1.5 * s} ${11 * s} ${6 * s} T ${22 * s} ${6 * s}`}
              fill="none"
              stroke={color}
              strokeWidth={1.15}
            />
          </pattern>
        );
      case 'tiles':
        return (
          <pattern key={id} id={id} width={16 * s} height={16 * s} patternUnits="userSpaceOnUse" patternTransform={angle ? tr(0) : undefined}>
            <rect x={0.5 * s} y={0.5 * s} width={15 * s} height={15 * s} fill="none" stroke={color} strokeWidth={1} />
            <rect x={4 * s} y={4 * s} width={8 * s} height={8 * s} fill={color} fillOpacity={0.22} />
          </pattern>
        );
      case 'grass':
        return (
          <pattern key={id} id={id} width={20 * s} height={18 * s} patternUnits="userSpaceOnUse" patternTransform={angle ? tr(0) : undefined}>
            <path
              d={`M ${4 * s} ${15 * s} L ${4 * s} ${7 * s} M ${4 * s} ${11 * s} L ${1.5 * s} ${8 * s} M ${4 * s} ${11 * s} L ${6.5 * s} ${8 * s} M ${14 * s} ${15 * s} L ${14 * s} ${7 * s} M ${14 * s} ${11 * s} L ${11.5 * s} ${8 * s} M ${14 * s} ${11 * s} L ${16.5 * s} ${8 * s}`}
              fill="none"
              stroke={color}
              strokeWidth={1}
              strokeLinecap="round"
            />
          </pattern>
        );
      case 'chevron':
        return (
          <pattern key={id} id={id} width={18 * s} height={12 * s} patternUnits="userSpaceOnUse" patternTransform={angle ? tr(0) : undefined}>
            <path
              d={`M 0 ${9 * s} L ${9 * s} ${2.5 * s} L ${18 * s} ${9 * s}`}
              fill="none"
              stroke={color}
              strokeWidth={1.15}
            />
          </pattern>
        );
      case 'stars':
        return (
          <pattern key={id} id={id} width={18 * s} height={18 * s} patternUnits="userSpaceOnUse" patternTransform={angle ? tr(0) : undefined}>
            <path
              d={`M ${9 * s} ${3 * s} L ${9 * s} ${15 * s} M ${3 * s} ${9 * s} L ${15 * s} ${9 * s} M ${4.8 * s} ${4.8 * s} L ${13.2 * s} ${13.2 * s} M ${13.2 * s} ${4.8 * s} L ${4.8 * s} ${13.2 * s}`}
              fill="none"
              stroke={color}
              strokeWidth={0.85}
            />
          </pattern>
        );
      case 'solid':
        return null;
    }
  };

  const renderedEntities = useMemo(() => {
    const useBatch = plan.entities.length > 1500;
    if (!useBatch) {
      return plan.entities.map(renderEntity);
    }

    const dragSet = dragMove ? new Set(dragMove.ids) : null;
    const fillBatches = new Map<
      string,
      {
        color: string;
        fillColor: string;
        fillOpacity: number;
        sw: number;
        dash?: string;
        dParts: string[];
      }
    >();
    const batches = new Map<
      string,
      {color: string; sw: number; dash?: string; dParts: string[]}
    >();
    const individual: React.ReactNode[] = [];

    for (const ent of plan.entities) {
      const layer = layerMap.get(ent.layer);
      if (layer && !layer.visible) continue;

      const isUnselectedInteractive =
        !selectedSet.has(ent.id) &&
        !(dragSet && dragSet.has(ent.id)) &&
        !(stretchDrag && stretchDrag.entityId === ent.id);

      const canBatchFill =
        isUnselectedInteractive &&
        ent.type === 'polyline' &&
        ent.closed &&
        ent.points.length >= 3 &&
        Boolean(ent.fillColor) &&
        !ent.hatchPattern &&
        !ent.rotation;

      if (canBatchFill) {
        const sw = ent.strokeWidth <= 0 ? 0 : getDisplayStrokeWidth(ent.strokeWidth);
        const dash = sw > 0 ? getStrokeDash(ent) : undefined;
        const fc = mapColorForPaperSheet(ent.fillColor as string, isPaperSheet, true);
        const sc = mapColorForPaperSheet(ent.color, isPaperSheet, false);
        const fo = ent.fillOpacity ?? 0.92;
        const key = `${sc}|${fc}|${fo.toFixed(2)}|${sw.toFixed(2)}|${dash ?? ''}`;
        let fBucket = fillBatches.get(key);
        if (!fBucket) {
          fBucket = {color: sc, fillColor: fc, fillOpacity: fo, sw, dash, dParts: []};
          fillBatches.set(key, fBucket);
        }
        const pts = ent.points;
        let seg = `M${pts[0].x.toFixed(2)},${pts[0].y.toFixed(2)}`;
        for (let i = 1; i < pts.length; i++) {
          seg += `L${pts[i].x.toFixed(2)},${pts[i].y.toFixed(2)}`;
        }
        seg += 'Z';
        fBucket.dParts.push(seg);
        continue;
      }

      const canBatch =
        isUnselectedInteractive &&
        (ent.type === 'line' || ent.type === 'polyline') &&
        ent.points.length >= 2 &&
        !ent.fillColor &&
        !ent.hatchPattern &&
        !ent.rotation;

      if (!canBatch) {
        individual.push(renderEntity(ent));
        continue;
      }

      const sw = getDisplayStrokeWidth(ent.strokeWidth);
      const dash = getStrokeDash(ent);
      const sc = mapColorForPaperSheet(ent.color, isPaperSheet, false);
      const key = `${sc}|${sw.toFixed(2)}|${dash ?? ''}`;
      let bucket = batches.get(key);
      if (!bucket) {
        bucket = {color: sc, sw, dash, dParts: []};
        batches.set(key, bucket);
      }

      const pts = ent.points;
      if (ent.type === 'line') {
        bucket.dParts.push(`M${pts[0].x.toFixed(2)},${pts[0].y.toFixed(2)}L${pts[1].x.toFixed(2)},${pts[1].y.toFixed(2)}`);
      } else {
        let seg = `M${pts[0].x.toFixed(2)},${pts[0].y.toFixed(2)}`;
        for (let i = 1; i < pts.length; i++) {
          seg += `L${pts[i].x.toFixed(2)},${pts[i].y.toFixed(2)}`;
        }
        if (ent.closed) seg += 'Z';
        bucket.dParts.push(seg);
      }
    }

    const batchedFillNodes: React.ReactNode[] = [];
    let fIdx = 0;
    for (const fBucket of fillBatches.values()) {
      batchedFillNodes.push(
        <path
          key={`fbatch-${fIdx++}`}
          d={fBucket.dParts.join('')}
          fill={fBucket.fillColor}
          fillOpacity={fBucket.fillOpacity}
          fillRule="evenodd"
          stroke={fBucket.sw > 0 ? fBucket.color : 'none'}
          strokeWidth={fBucket.sw > 0 ? fBucket.sw : undefined}
          strokeDasharray={fBucket.dash}
          strokeLinejoin="round"
          vectorEffect={showLineWeights || fBucket.sw <= 0 ? undefined : 'non-scaling-stroke'}
        />
      );
    }

    const batchedNodes: React.ReactNode[] = [];
    let bIdx = 0;
    for (const bucket of batches.values()) {
      batchedNodes.push(
        <path
          key={`batch-${bIdx++}`}
          d={bucket.dParts.join('')}
          fill="none"
          stroke={bucket.color}
          strokeWidth={bucket.sw}
          strokeDasharray={bucket.dash}
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect={showLineWeights ? undefined : 'non-scaling-stroke'}
        />
      );
    }

    return [...batchedFillNodes, ...batchedNodes, ...individual];
    // Exclude pointerWorld so crosshair movement stays smooth on large DWGs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    plan.entities,
    layerMap,
    selectedSet,
    selectedEntityIds.length,
    dragMove,
    stretchDrag,
    zoom,
    activeTool,
    showCadCrosshair,
    showLineWeights,
    measureUnit,
    metersPerPx,
    cadSettings,
    isPaperSheet,
  ]);

  // Paper Space printable white sheet bounds (matches AutoCAD / DWG TrueView)
  const paperSheetFrame = useMemo(() => {
    if (!plan.activeLayoutId || plan.activeLayoutId === 'model') return null;
    if (paperSheetBounds && paperSheetBounds.w > 0 && paperSheetBounds.h > 0) {
      return paperSheetBounds;
    }
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const ent of plan.entities) {
      for (const p of ent.points) {
        if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }
    }
    if (activeViewports) {
      for (const vp of activeViewports) {
        if (vp.x < minX) minX = vp.x;
        if (vp.y < minY) minY = vp.y;
        if (vp.x + vp.w > maxX) maxX = vp.x + vp.w;
        if (vp.y + vp.h > maxY) maxY = vp.y + vp.h;
      }
    }
    if (!Number.isFinite(minX)) return null;
    const pad = Math.max(12, Math.max(maxX - minX, maxY - minY) * 0.025);
    return {
      x: minX - pad,
      y: minY - pad,
      w: maxX - minX + pad * 2,
      h: maxY - minY + pad * 2,
    };
  }, [plan.activeLayoutId, plan.entities, paperSheetBounds, activeViewports]);

  // Live clipped Model Space viewports rendered directly inside Paper Space sheets (Plantas!)
  const paperViewportsRendered = useMemo(() => {
    if (
      !isPaperSheet ||
      !activeViewports?.length ||
      !modelEntities?.length ||
      !modelTransform ||
      modelTransform.scale <= 0
    ) {
      return {clipDefs: null as React.ReactNode, nodes: null as React.ReactNode};
    }

    const buildModelGroupForFrozen = (frozenSet: Set<string> | null) => {
      const fills = new Map<string, {fc: string; fo: number; dParts: string[]}>();
      const lines = new Map<string, {sc: string; dash?: string; dParts: string[]}>();
      const circles: React.ReactNode[] = [];
      const texts: React.ReactNode[] = [];

      for (const ent of modelEntities) {
        const layer = layerMap.get(ent.layer);
        if (layer && !layer.visible) continue;
        if (frozenSet && frozenSet.has(ent.layer)) continue;

        if (ent.type === 'circle' && ent.points.length >= 2) {
          const r = Math.hypot(ent.points[1].x - ent.points[0].x, ent.points[1].y - ent.points[0].y);
          const sc = mapColorForPaperSheet(ent.color, true, false);
          circles.push(
            <circle
              key={`vpc-${ent.id}`}
              cx={ent.points[0].x}
              cy={ent.points[0].y}
              r={r}
              fill="none"
              stroke={sc}
              strokeWidth={0.85}
              strokeDasharray={getStrokeDash(ent)}
              vectorEffect="non-scaling-stroke"
            />
          );
          continue;
        }

        if (ent.type === 'text' && ent.points.length >= 1 && ent.text) {
          const p = ent.points[0];
          const tc = mapColorForPaperSheet(ent.color, true, false);
          const fs = Math.max(0.3, ent.fontSize ?? 2);
          const anchor =
            ent.align === 'center' ? 'middle' : ent.align === 'right' ? 'end' : 'start';
          const rot = ent.rotation ? `rotate(${ent.rotation.toFixed(2)}, ${p.x.toFixed(2)}, ${p.y.toFixed(2)})` : undefined;
          const linesTxt = ent.text.includes('\n') ? ent.text.split('\n') : [ent.text];
          texts.push(
            <text
              key={`vpt-${ent.id}`}
              x={p.x}
              y={p.y}
              fill={tc}
              fontSize={fs}
              textAnchor={anchor}
              fontFamily="Inter, Arial, sans-serif"
              transform={rot}
            >
              {linesTxt.length === 1
                ? linesTxt[0]
                : linesTxt.map((ln, li) => (
                    <tspan key={li} x={p.x} dy={li === 0 ? 0 : fs * 1.25}>
                      {ln}
                    </tspan>
                  ))}
            </text>
          );
          continue;
        }

        if ((ent.type === 'polyline' || ent.type === 'line') && ent.points.length >= 2) {
          const pts = ent.points;
          if (ent.type === 'polyline' && ent.closed && pts.length >= 3 && ent.fillColor) {
            const fc = mapColorForPaperSheet(ent.fillColor, true, true);
            const fo = ent.fillOpacity ?? 0.95;
            const fKey = `${fc}|${fo.toFixed(2)}`;
            let b = fills.get(fKey);
            if (!b) {
              b = {fc, fo, dParts: []};
              fills.set(fKey, b);
            }
            let seg = `M${pts[0].x.toFixed(2)},${pts[0].y.toFixed(2)}`;
            for (let i = 1; i < pts.length; i++) {
              seg += `L${pts[i].x.toFixed(2)},${pts[i].y.toFixed(2)}`;
            }
            seg += 'Z';
            b.dParts.push(seg);
            continue;
          }

          const sc = mapColorForPaperSheet(ent.color, true, false);
          const dash = getStrokeDash(ent);
          const lKey = `${sc}|${dash ?? ''}`;
          let lb = lines.get(lKey);
          if (!lb) {
            lb = {sc, dash, dParts: []};
            lines.set(lKey, lb);
          }
          if (ent.type === 'line') {
            lb.dParts.push(`M${pts[0].x.toFixed(2)},${pts[0].y.toFixed(2)}L${pts[1].x.toFixed(2)},${pts[1].y.toFixed(2)}`);
          } else {
            let seg = `M${pts[0].x.toFixed(2)},${pts[0].y.toFixed(2)}`;
            for (let i = 1; i < pts.length; i++) {
              seg += `L${pts[i].x.toFixed(2)},${pts[i].y.toFixed(2)}`;
            }
            if (ent.closed) seg += 'Z';
            lb.dParts.push(seg);
          }
        }
      }

      const nodes: React.ReactNode[] = [];
      let idx = 0;
      for (const b of fills.values()) {
        nodes.push(
          <path
            key={`vpf-${idx++}`}
            d={b.dParts.join('')}
            fill={b.fc}
            fillOpacity={b.fo}
            fillRule="evenodd"
            stroke="none"
          />
        );
      }
      for (const lb of lines.values()) {
        nodes.push(
          <path
            key={`vpl-${idx++}`}
            d={lb.dParts.join('')}
            fill="none"
            stroke={lb.sc}
            strokeWidth={0.85}
            strokeDasharray={lb.dash}
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        );
      }
      return [...nodes, ...circles, ...texts];
    };

    const cachedBase = buildModelGroupForFrozen(null);
    const clipDefs: React.ReactNode[] = [];
    const vpNodes: React.ReactNode[] = [];

    for (const vp of activeViewports) {
      const clipId = `vpclip-${vp.id}`;
      clipDefs.push(
        <clipPath key={clipId} id={clipId}>
          <rect x={vp.x} y={vp.y} width={vp.w} height={vp.h} />
        </clipPath>
      );

      // Compute exact SVG matrix mapping Model canvas coords -> Paper Space viewport rectangle
      const vpScale = vp.h / Math.max(1e-6, vp.viewHeight);
      const k = vpScale / modelTransform.scale;
      const mcPx = modelTransform.pad + (vp.modelCenterX - modelTransform.minX) * modelTransform.scale;
      const mcPy = modelTransform.pad + (modelTransform.maxY - vp.modelCenterY) * modelTransform.scale;
      const vcx = vp.x + vp.w / 2;
      const vcy = vp.y + vp.h / 2;
      const ct = Math.cos(vp.viewTwistRad || 0);
      const st = Math.sin(vp.viewTwistRad || 0);
      const a = k * ct;
      const b = -k * st;
      const c = k * st;
      const d = k * ct;
      const e = vcx - a * mcPx - c * mcPy;
      const f = vcy - b * mcPx - d * mcPy;

      const content =
        vp.frozenLayerIds && vp.frozenLayerIds.length > 0
          ? buildModelGroupForFrozen(new Set(vp.frozenLayerIds))
          : cachedBase;

      vpNodes.push(
        <g key={`vpwrap-${vp.id}`} pointerEvents="none">
          <g clipPath={`url(#${clipId})`}>
            <g transform={`matrix(${a.toFixed(6)},${b.toFixed(6)},${c.toFixed(6)},${d.toFixed(6)},${e.toFixed(4)},${f.toFixed(4)})`}>
              {content}
            </g>
          </g>
          <rect
            x={vp.x}
            y={vp.y}
            width={vp.w}
            height={vp.h}
            fill="none"
            stroke="#334155"
            strokeWidth={0.85}
            vectorEffect="non-scaling-stroke"
          />
        </g>
      );
    }

    return {clipDefs, nodes: vpNodes};
  }, [isPaperSheet, activeViewports, modelEntities, modelTransform, layerMap]);

  const selBoxNode = boxSelect
    ? (() => {
        const b = normalizeBox(boxSelect.start, boxSelect.current);
        const w = b.maxX - b.minX;
        const h = b.maxY - b.minY;
        if (w < 2 && h < 2) return null;
        const isErase = boxSelect.mode === 'erase';
        const isTrim = boxSelect.mode === 'trim';
        const isZoom = boxSelect.mode === 'zoom_window';
        const crossing = boxSelect.current.x < boxSelect.start.x;
        const stroke = isErase
          ? '#ef4444'
          : isTrim
            ? '#f97316'
            : isZoom
              ? '#eab308'
              : crossing
                ? cadSettings.crossingSelectColor
                : cadSettings.windowSelectColor;
        const invZ = 1 / Math.max(0.35, zoom);
        return (
          <g data-cad-overlay="true" pointerEvents="none">
            <rect
              x={b.minX}
              y={b.minY}
              width={w}
              height={h}
              fill={stroke}
              fillOpacity={isTrim ? 0.16 : 0.14}
              stroke={stroke}
              strokeWidth={1.4 * invZ}
              strokeDasharray={isErase || isTrim || crossing || isZoom ? `${6 * invZ} ${4 * invZ}` : undefined}
            />
            {isTrim && w * zoom > 46 && (
              <text
                x={b.minX + 5 * invZ}
                y={b.minY - 5 * invZ}
                fill="#fdba74"
                fontSize={10 * invZ}
                fontFamily="IBM Plex Mono, monospace"
                fontWeight={700}
              >
                RECORTAR
              </text>
            )}
          </g>
        );
      })()
    : null;

  const hasPdfBg = !!plan.pdfBackgroundDataUrl && plan.showPdfBackground !== false;
  const minorGrid = Math.max(8, cadSettings.gridSpacing || PX_PER_BZ_DEPTH * 5);
  const majorGrid = minorGrid * Math.max(2, cadSettings.gridMajorEvery || 5);

  return (
    <div
      ref={containerRef}
      onWheel={handleWheel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerEnter={() => setPointerInCanvas(true)}
      onPointerLeave={() => setPointerInCanvas(false)}
      onDoubleClick={handleDoubleClick}
      onContextMenu={handleContextMenu}
      style={{backgroundColor: isPaperSheet ? '#5f6368' : cadSettings.canvasBg}}
      className={`relative flex-1 overflow-hidden select-none touch-none ${cursorClass}`}
    >
      <svg
        ref={svgRef}
        className="w-full h-full block"
        shapeRendering={cadSettings.smoothRendering ? 'geometricPrecision' : 'crispEdges'}
      >
        <defs>
          <pattern id="cad-grid-minor" width={minorGrid} height={minorGrid} patternUnits="userSpaceOnUse">
            {cadSettings.gridStyle === 'dots' ? (
              <circle cx={minorGrid} cy={minorGrid} r={0.9 / Math.max(0.5, zoom)} fill={cadSettings.gridColorMinor} />
            ) : (
              <path d={`M ${minorGrid} 0 L 0 0 0 ${minorGrid}`} fill="none" stroke={cadSettings.gridColorMinor} strokeWidth={0.6 / Math.max(0.5, zoom)} />
            )}
          </pattern>
          <pattern id="cad-grid-major" width={majorGrid} height={majorGrid} patternUnits="userSpaceOnUse">
            <rect width={majorGrid} height={majorGrid} fill="url(#cad-grid-minor)" />
            {cadSettings.gridStyle === 'dots' ? (
              <circle cx={majorGrid} cy={majorGrid} r={1.45 / Math.max(0.5, zoom)} fill={cadSettings.gridColorMajor} />
            ) : (
              <path d={`M ${majorGrid} 0 L 0 0 0 ${majorGrid}`} fill="none" stroke={cadSettings.gridColorMajor} strokeWidth={1 / Math.max(0.5, zoom)} />
            )}
          </pattern>
          {(() => {
            const isoW = minorGrid * (Math.sqrt(3) / 2);
            const isoH = minorGrid * 0.5;
            const swIso = 0.72 / Math.max(0.5, zoom);
            return (
              <pattern
                id="cad-grid-iso"
                width={isoW * 2}
                height={isoH * 2}
                patternUnits="userSpaceOnUse"
              >
                <path
                  d={`M 0 ${isoH} L ${isoW} 0 L ${isoW * 2} ${isoH} L ${isoW} ${isoH * 2} Z M 0 0 L 0 ${isoH * 2} M ${isoW} 0 L ${isoW} ${isoH * 2}`}
                  fill="none"
                  stroke={cadSettings.gridColorMajor}
                  strokeWidth={swIso}
                  strokeOpacity={0.85}
                />
              </pattern>
            );
          })()}
          {hatchDefs.map((d) => renderHatchDef(d.id, d.pattern, d.color, d.scale, d.angle))}
          {paperViewportsRendered.clipDefs}
        </defs>

        <g data-cad-viewport="true" transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
          {showGrid && !isPaperSheet && (
            <rect
              data-cad-grid="true"
              x={-6000}
              y={-6000}
              width={layout.canvasWidth + 12000}
              height={layout.canvasHeight + 12000}
              fill={isoPlane !== 'off' ? 'url(#cad-grid-iso)' : 'url(#cad-grid-major)'}
            />
          )}

          {/* Optional scanned PDF raster background layer */}
          {hasPdfBg && (
            <image
              href={plan.pdfBackgroundDataUrl}
              x={0}
              y={0}
              width={plan.pdfBackgroundWidth ?? 900}
              height={plan.pdfBackgroundHeight ?? 650}
              opacity={0.92}
              pointerEvents="none"
            />
          )}

          {/* Legacy un-exploded net bodies (only for old saved plans before decomposition) */}
          {hasBodies && (
            <>
              <text x={BLUEPRINT_ORIGIN_X} y={36} fill="#e2e8f0" fontSize={16} fontWeight={700}>
                {plan.name.toUpperCase()} — {plan.season}
              </text>
              {layout.bodies.map(renderLegacyBody)}
            </>
          )}

          {/* Origin UCS crosshair at (0,0) with Red X, Green Y, AND diagonal Blue/Indigo Z axis */}
          {!hasBodies && showGrid && cadSettings.showOriginUcs && (
            isoPlane !== 'off' ? (
              <g data-cad-grid="true" pointerEvents="none">
                <line x1={-32 * (Math.sqrt(3) / 2)} y1={32 * 0.5} x2={46 * (Math.sqrt(3) / 2)} y2={-46 * 0.5} stroke="#ef4444" strokeWidth={1.3 / Math.max(0.4, zoom)} strokeOpacity={0.92} />
                <line x1={32 * (Math.sqrt(3) / 2)} y1={32 * 0.5} x2={-46 * (Math.sqrt(3) / 2)} y2={-46 * 0.5} stroke="#22c55e" strokeWidth={1.3 / Math.max(0.4, zoom)} strokeOpacity={0.92} />
                <line x1={0} y1={28} x2={0} y2={-48} stroke="#6366f1" strokeWidth={1.3 / Math.max(0.4, zoom)} strokeOpacity={0.95} />
                <text x={48 * (Math.sqrt(3) / 2)} y={-48 * 0.5} fill="#ef4444" fontSize={9 / Math.max(0.5, zoom)} fontFamily="IBM Plex Mono, monospace" fontWeight={700}>X</text>
                <text x={-52 * (Math.sqrt(3) / 2)} y={-48 * 0.5} fill="#22c55e" fontSize={9 / Math.max(0.5, zoom)} fontFamily="IBM Plex Mono, monospace" fontWeight={700}>Y</text>
                <text x={-3} y={-52} fill="#818cf8" fontSize={9 / Math.max(0.5, zoom)} fontFamily="IBM Plex Mono, monospace" fontWeight={700}>Z</text>
              </g>
            ) : (
              <g data-cad-grid="true" pointerEvents="none">
                {/* Diagonal Z axis (blue/indigo) through center (0,0) */}
                <line x1={-30} y1={30} x2={30} y2={-30} stroke="#6366f1" strokeWidth={1.15 / Math.max(0.4, zoom)} strokeOpacity={0.88} />
                {/* Horizontal X axis (red) */}
                <line x1={-40} y1={0} x2={40} y2={0} stroke="#ef4444" strokeWidth={1.15 / Math.max(0.4, zoom)} strokeOpacity={0.88} />
                {/* Vertical Y axis (green) */}
                <line x1={0} y1={-40} x2={0} y2={40} stroke="#22c55e" strokeWidth={1.15 / Math.max(0.4, zoom)} strokeOpacity={0.88} />
                <text x={7} y={-7} fill="#94a3b8" fontSize={9 / Math.max(0.5, zoom)} fontFamily="IBM Plex Mono, monospace">
                  0,0
                </text>
              </g>
            )
          )}

          {/* Paper Space Printable White Sheet Frame + Live Clipped Viewports */}
          {paperSheetFrame && (
            <g data-cad-grid="true" pointerEvents="none">
              <rect
                x={paperSheetFrame.x + 8 / Math.max(0.05, zoom)}
                y={paperSheetFrame.y + 8 / Math.max(0.05, zoom)}
                width={paperSheetFrame.w}
                height={paperSheetFrame.h}
                fill={isPaperSheet ? '#1f242b' : '#000000'}
                fillOpacity={0.45}
              />
              <rect
                x={paperSheetFrame.x}
                y={paperSheetFrame.y}
                width={paperSheetFrame.w}
                height={paperSheetFrame.h}
                fill={isPaperSheet ? '#ffffff' : '#0b1017'}
                stroke={isPaperSheet ? '#1e293b' : '#475569'}
                strokeWidth={1.5 / Math.max(0.05, zoom)}
              />
            </g>
          )}
          {paperViewportsRendered.nodes}

          {renderedEntities}
          {renderInteractivePreviews()}
          {selBoxNode}

          {/* Classic AutoCAD 2D White Crosshair Cursor with Hollow Pickbox (exact match to screenshot) */}
          {showCadCrosshair && !boxSelect && (() => {
            const invZ = 1 / Math.max(0.2, zoom);
            const armPx = Math.max(36, Math.min(260, cadSettings.crosshairSize * 3.8));
            const len = armPx * invZ;
            const pick = Math.max(8, Math.min(20, cadSettings.pickboxSize + 4)) * invZ;
            const sw = 1.15 * invZ;
            const cx = pointerWorld.x;
            const cy = pointerWorld.y;
            const crossColor = cadSettings.crosshairColor || '#e2e8f0';

            return (
              <g data-cad-overlay="true" pointerEvents="none">
                {/* Horizontal & vertical crisp white lines passing STRAIGHT THROUGH the center pickbox */}
                <line x1={cx - len} y1={cy} x2={cx + len} y2={cy} stroke={crossColor} strokeWidth={sw} strokeOpacity={0.95} />
                <line x1={cx} y1={cy - len} x2={cx} y2={cy + len} stroke={crossColor} strokeWidth={sw} strokeOpacity={0.95} />
                {/* Hollow centered AutoCAD Pickbox */}
                <rect
                  x={cx - pick / 2}
                  y={cy - pick / 2}
                  width={pick}
                  height={pick}
                  fill="none"
                  stroke="#f8fafc"
                  strokeWidth={1.25 * invZ}
                />
              </g>
            );
          })()}

          {activeSnap &&
            snapEnabled &&
            activeTool !== 'pan' &&
            !boxSelect &&
            renderOsnapMarker(
              activeSnap,
              zoom,
              cadSettings.autoSnapMarkerSize,
              cadSettings.autoSnapMarkerColor,
              cadSettings.showAutoSnapTooltip
            )}
        </g>
      </svg>

      {/* Clean blank canvas prompt */}
      {!hasBodies && plan.entities.length === 0 && !hasPdfBg && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="text-center space-y-1.5 opacity-65">
            <div className="text-sm font-medium text-neutral-300">Lienzo limpio listo para dibujar</div>
            <div className="text-xs text-neutral-500">
              Dibuja con las herramientas AutoCAD, importa un <span className="text-sky-400">PDF</span> desde <span className="text-sky-400">Archivo</span> o abre la plantilla de ejemplo editable
            </div>
          </div>
        </div>
      )}

      {/* --- Direct On-Canvas Inline Text / MText Editor (AutoCAD exact!) --- */}
      {inlineText && (
        <div
          className="absolute z-40 print:hidden"
          style={{
            left: Math.max(8, Math.min((containerRef.current?.clientWidth || 900) - 340, inlineText.point.x * zoom + pan.x)),
            top: Math.max(46, Math.min((containerRef.current?.clientHeight || 600) - 140, inlineText.point.y * zoom + pan.y - inlineText.fontSize * zoom)),
          }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          {/* Floating compact formatting toolbar */}
          <div className="mb-1 flex items-center gap-1 px-1.5 py-1 rounded bg-[#0c1118]/95 border border-sky-400/50 shadow-xl text-[10.5px]">
            <select
              value={inlineText.fontFamily}
              onChange={(e) => setInlineText({...inlineText, fontFamily: e.target.value})}
              className="h-6 px-1 bg-black border border-[#2a3444] rounded text-neutral-100 outline-none"
            >
              {CAD_FONT_FAMILIES.map((f) => (
                <option key={f.id} value={f.id}>{f.label}</option>
              ))}
            </select>
            <input
              type="number"
              min={7}
              max={96}
              value={inlineText.fontSize}
              onChange={(e) => setInlineText({...inlineText, fontSize: Math.max(7, Number(e.target.value) || 14)})}
              className="w-11 h-6 px-1 bg-black border border-[#2a3444] rounded text-neutral-100 font-mono outline-none"
              title="Tamaño de fuente"
            />
            <button
              type="button"
              onClick={() => setInlineText({...inlineText, bold: !inlineText.bold})}
              className={`w-6 h-6 rounded font-bold cursor-pointer ${inlineText.bold ? 'bg-sky-500 text-black' : 'bg-black text-neutral-300 border border-[#2a3444]'}`}
            >
              N
            </button>
            <button
              type="button"
              onClick={() => setInlineText({...inlineText, italic: !inlineText.italic})}
              className={`w-6 h-6 rounded italic cursor-pointer ${inlineText.italic ? 'bg-sky-500 text-black' : 'bg-black text-neutral-300 border border-[#2a3444]'}`}
            >
              K
            </button>
            <select
              value={inlineText.decoration}
              onChange={(e) => setInlineText({...inlineText, decoration: e.target.value as TextDecorationMode})}
              className="h-6 px-1 bg-black border border-[#2a3444] rounded text-neutral-100 outline-none"
              title="Subrayado"
            >
              <option value="none">Normal</option>
              <option value="underline">Sub. abajo</option>
              <option value="overline">Sub. arriba</option>
              <option value="both">Arriba+abajo</option>
            </select>
            <input
              type="color"
              value={inlineText.color}
              onChange={(e) => setInlineText({...inlineText, color: e.target.value})}
              className="w-6 h-6 p-0 bg-transparent border border-[#2a3444] rounded cursor-pointer"
              title="Color de texto"
            />
            <button
              type="button"
              onClick={commitInlineText}
              className="px-2 h-6 rounded bg-emerald-500 hover:bg-emerald-400 text-black font-semibold cursor-pointer"
            >
              ✓
            </button>
            <button
              type="button"
              onClick={() => setInlineText(null)}
              className="px-1.5 h-6 rounded bg-[#1b222e] hover:bg-[#2a3444] text-neutral-300 cursor-pointer"
            >
              ×
            </button>
          </div>
          {inlineText.multiline ? (
            <textarea
              autoFocus
              rows={3}
              value={inlineText.text}
              onChange={(e) => setInlineText({...inlineText, text: e.target.value})}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setInlineText(null);
                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault();
                  commitInlineText();
                }
              }}
              placeholder="Escribe el texto... (Ctrl+Enter guarda)"
              className="min-w-[240px] px-2 py-1 bg-[#05080d]/90 border border-sky-400 rounded outline-none shadow-lg"
              style={{
                color: inlineText.color,
                fontSize: `${Math.max(12, Math.min(28, inlineText.fontSize))}px`,
                fontFamily: CAD_FONT_FAMILIES.find((f) => f.id === inlineText.fontFamily)?.css,
                fontWeight: inlineText.bold ? 'bold' : 'normal',
                fontStyle: inlineText.italic ? 'italic' : 'normal',
                textDecoration: svgTextDecoration(inlineText.decoration),
              }}
            />
          ) : (
            <input
              type="text"
              autoFocus
              value={inlineText.text}
              onChange={(e) => setInlineText({...inlineText, text: e.target.value})}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setInlineText(null);
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commitInlineText();
                }
              }}
              placeholder="Escribe y pulsa Enter..."
              className="min-w-[200px] px-2 py-1 bg-[#05080d]/90 border border-sky-400 rounded outline-none shadow-lg"
              style={{
                color: inlineText.color,
                fontSize: `${Math.max(12, Math.min(28, inlineText.fontSize))}px`,
                fontFamily: CAD_FONT_FAMILIES.find((f) => f.id === inlineText.fontFamily)?.css,
                fontWeight: inlineText.bold ? 'bold' : 'normal',
                fontStyle: inlineText.italic ? 'italic' : 'normal',
                textDecoration: svgTextDecoration(inlineText.decoration),
              }}
            />
          )}
        </div>
      )}

      {/* --- Interactive Tool Prompts Bar --- */}
      {activeTool === 'offset' && !readOnly && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute top-3 left-3 px-3 py-1.5 rounded bg-[#070b12]/95 border border-emerald-400/50 text-[11px] font-mono text-neutral-100 flex items-center gap-2.5 shadow-xl print:hidden"
        >
          <span className="text-emerald-400 font-semibold">DESFASE (EQ)</span>
          <label className="flex items-center gap-1.5">
            Distancia:
            <input
              type="number"
              step="0.1"
              min="0.05"
              value={offsetDistInput}
              onChange={(e) => setOffsetDistInput(e.target.value)}
              className="w-20 px-1.5 py-0.5 bg-black border border-[#2a3444] rounded text-sky-300 text-right outline-none focus:border-sky-400"
            />
            <span className="text-neutral-400">{UNIT_SHORT[measureUnit]}</span>
          </label>
          <span className="text-neutral-300">
            {offsetSourceIds.length > 0
              ? `→ ${offsetSourceIds.length} obj. · Clic al lado deseado`
              : '→ Arrastra recuadro o clic en objeto(s)'}
          </span>
          {offsetSourceIds.length > 0 && (
            <button
              type="button"
              onClick={() => setOffsetSourceIds([])}
              className="px-2 py-0.5 rounded bg-[#16202e] hover:bg-[#1f2c3f] border border-[#2f3d52] text-[10px] text-neutral-200 cursor-pointer"
            >
              Cambiar selección
            </button>
          )}
        </div>
      )}

      {mirrorPending && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute top-3 left-3 px-3.5 py-2 rounded bg-[#070b12]/95 border border-sky-400/60 text-xs text-neutral-100 flex items-center gap-3 shadow-xl print:hidden"
        >
          <span className="font-semibold text-sky-300">SIMETRÍA:</span>
          <span>¿Borrar objetos originales?</span>
          <button
            onClick={() => commitMirrorKeepOrDelete(false)}
            className="px-2.5 py-1 rounded bg-emerald-500 hover:bg-emerald-400 text-black font-semibold text-[11px] cursor-pointer"
          >
            No (Mantener)
          </button>
          <button
            onClick={() => commitMirrorKeepOrDelete(true)}
            className="px-2.5 py-1 rounded bg-red-500/85 hover:bg-red-400 text-white font-semibold text-[11px] cursor-pointer"
          >
            Sí (Borrar)
          </button>
        </div>
      )}

      {!mirrorPending && activeTool === 'copy' && copyBasePoint && (
        <div className="absolute top-3 left-3 px-3 py-1.5 rounded bg-[#070b12]/95 border border-emerald-400/50 text-[11px] font-mono text-neutral-200 pointer-events-none print:hidden">
          <span className="text-emerald-400 font-semibold">COPIAR (CO)</span> · Clic para colocar copia · Esc para terminar
        </div>
      )}

      {activeTool === 'rotate' && rotatePivot && (
        <div className="absolute top-3 left-3 px-3 py-1.5 rounded bg-[#070b12]/95 border border-amber-400/50 text-[11px] font-mono text-neutral-200 pointer-events-none print:hidden">
          <span className="text-amber-300 font-semibold">ROTAR (GI)</span> · Mueve el mouse o escribe ángulo + Enter · Esc cancela
        </div>
      )}

      {activeTool === 'mirror' && mirrorAxisStart && !mirrorPending && (
        <div className="absolute top-3 left-3 px-3 py-1.5 rounded bg-[#070b12]/95 border border-sky-400/50 text-[11px] font-mono text-neutral-200 pointer-events-none print:hidden">
          <span className="text-sky-300 font-semibold">SIMETRÍA (SI)</span> · Clic en el 2° punto del eje espejo
        </div>
      )}

      {activeTool === 'extend' && !readOnly && (
        <div className="absolute top-3 left-3 px-3 py-1.5 rounded bg-[#070b12]/95 border border-emerald-400/50 text-[11px] font-mono text-neutral-200 pointer-events-none print:hidden">
          <span className="text-emerald-400 font-semibold">ALARGAR (AL)</span> · Acerca el cursor al extremo de una línea y haz clic (solo cambia largo, sin rotar)
        </div>
      )}

      {activeTool === 'stretch' && !readOnly && (
        <div className="absolute top-3 left-3 px-3 py-1.5 rounded bg-[#070b12]/95 border border-sky-400/50 text-[11px] font-mono text-neutral-200 pointer-events-none print:hidden">
          <span className="text-sky-300 font-semibold">ESTIRAR (EI)</span> · Arrastra un extremo de la línea (se bloquea a su propio eje sin rotar)
        </div>
      )}

      {activeTool === 'hatch' && !readOnly && (
        <div className="absolute top-3 left-3 px-3 py-1.5 rounded bg-[#070b12]/95 border border-sky-400/50 text-[11px] font-mono text-neutral-200 pointer-events-none print:hidden">
          <span className="text-sky-300 font-semibold">SOMBREADO (SMB)</span> · Clic dentro de cualquier forma cerrada o arrastra un recuadro
        </div>
      )}

      {draftPoints.length > 0 && (activeTool === 'line' || activeTool === 'polyline') && (
        <div className="absolute top-3 left-3 px-3 py-1.5 rounded bg-[#070b12]/95 border border-emerald-400/40 text-[11px] font-mono text-neutral-200 pointer-events-none print:hidden">
          <span className="text-emerald-400 font-semibold">{activeTool === 'line' ? 'LÍNEA' : 'POLILÍNEA'}</span> · Clic: siguiente · Número+Enter: largo ({UNIT_SHORT[measureUnit]}) · {activeTool === 'polyline' && 'C: cerrar · '}U: deshacer · Esc: finalizar
        </div>
      )}

      {activeTool === 'area' && (
        <div className="absolute top-3 left-3 px-3 py-1.5 rounded bg-[#070b12]/95 border border-emerald-400/50 text-[11px] font-mono text-neutral-200 pointer-events-none print:hidden">
          <span className="text-emerald-400 font-semibold">ÁREA</span> · Marca los vértices del contorno · Clic en inicio o Enter para calcular
        </div>
      )}

      {measureResult && (
        <div className="absolute top-3 right-3 px-3 py-1.5 rounded bg-[#0c1420] border border-sky-400/50 text-xs font-mono text-sky-200 flex items-center gap-3 print:hidden">
          <span>
            Dist: <strong className="text-white">{formatLength(measureResult.px, measureUnit, metersPerPx)}</strong> · ∠ {measureResult.angleDeg.toFixed(1)}°
          </span>
          <button onClick={() => setMeasureResult(null)} className="text-neutral-400 hover:text-white cursor-pointer">×</button>
        </div>
      )}

      {areaResult && (
        <div className="absolute top-3 right-3 px-3 py-1.5 rounded bg-[#0c1a14] border border-emerald-400/50 text-xs font-mono text-emerald-200 flex items-center gap-3 print:hidden">
          <span>
            Área: <strong className="text-white">{formatArea(areaResult.areaPx2, measureUnit, metersPerPx)}</strong> · Perím: {formatLength(areaResult.perimPx, measureUnit, metersPerPx)}
          </span>
          <button onClick={() => setAreaResult(null)} className="text-neutral-400 hover:text-white cursor-pointer">×</button>
        </div>
      )}

      {toastMsg && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded bg-[#0d1420]/95 border border-sky-400/45 text-xs text-sky-100 shadow-2xl pointer-events-none print:hidden">
          {toastMsg}
        </div>
      )}

      {/* Leader / Table dialog */}
      {dialogMode && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/70 p-4 print:hidden">
          <form onSubmit={handleDialogSubmit} className="w-full max-w-sm bg-[#0d1117] border border-[#2a3444] rounded-md p-4 space-y-3 shadow-2xl">
            <h4 className="text-xs font-semibold text-neutral-100">
              {dialogMode === 'leader' ? 'Crear directriz con flecha' : 'Crear tabla técnica (filas separadas por |)'}
            </h4>
            <div>
              <label className="block text-[10.5px] text-neutral-400 mb-1">Contenido</label>
              <input
                type="text"
                autoFocus
                value={dialogText}
                onChange={(e) => setDialogText(e.target.value)}
                placeholder={dialogMode === 'table' ? 'Título | Dato 1 | Dato 2' : 'Nota técnica'}
                className="w-full px-2.5 py-1.5 text-xs bg-black border border-[#2a3444] rounded text-neutral-100 focus:border-sky-400 outline-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="col-span-2">
                <label className="block text-[10.5px] text-neutral-400 mb-1">Color (ACI / HEX)</label>
                <ColorPalettePicker value={activeColor} onChange={(c) => onColorChange?.(c)} compact fullWidth />
              </div>
              <div>
                <label className="block text-[10.5px] text-neutral-400 mb-1">Espesor</label>
                <select value={activeLineWeight} onChange={(e) => onLineWeightChange?.(Number(e.target.value))} className="w-full h-7 px-1.5 text-[11px] bg-black border border-[#2a3444] rounded text-neutral-100 font-mono outline-none">
                  {LINE_WEIGHTS.map((w) => (
                    <option key={w} value={w}>{w.toFixed(1)} px</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10.5px] text-neutral-400 mb-1">Tipo línea</label>
                <select value={activeLineStyle} onChange={(e) => onLineStyleChange?.(e.target.value as LineStyleType)} className="w-full h-7 px-1.5 text-[11px] bg-black border border-[#2a3444] rounded text-neutral-100 outline-none">
                  {LINE_STYLES.map((s) => (
                    <option key={s.id} value={s.id}>{s.label}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <select value={dialogFontFamily} onChange={(e) => setDialogFontFamily(e.target.value)} className="w-full h-7 px-1.5 text-[11px] bg-black border border-[#2a3444] rounded text-neutral-100 outline-none">
                  {CAD_FONT_FAMILIES.map((f) => (
                    <option key={f.id} value={f.id}>{f.label}</option>
                  ))}
                </select>
              </div>
              <input type="number" min={7} max={72} value={dialogFontSize} onChange={(e) => setDialogFontSize(Math.max(7, Number(e.target.value) || 14))} className="w-full h-7 px-2 text-[11px] bg-black border border-[#2a3444] rounded text-neutral-100 font-mono outline-none" />
            </div>
            {dialogMode === 'leader' && (
              <div className="flex items-center gap-1.5">
                <button type="button" onClick={() => setDialogBold((b) => !b)} className={`px-2 py-1 rounded text-[11px] font-bold border cursor-pointer ${dialogBold ? 'bg-sky-500/20 text-sky-300 border-sky-400/50' : 'bg-black text-neutral-400 border-[#2a3444]'}`}>N</button>
                <button type="button" onClick={() => setDialogItalic((i) => !i)} className={`px-2 py-1 rounded text-[11px] italic border cursor-pointer ${dialogItalic ? 'bg-sky-500/20 text-sky-300 border-sky-400/50' : 'bg-black text-neutral-400 border-[#2a3444]'}`}>K</button>
                <select value={dialogDecoration} onChange={(e) => setDialogDecoration(e.target.value as TextDecorationMode)} className="flex-1 h-7 px-1.5 text-[11px] bg-black border border-[#2a3444] rounded text-neutral-100 outline-none">
                  <option value="none">Sin subrayado</option>
                  <option value="underline">Subrayado abajo</option>
                  <option value="overline">Subrayado arriba</option>
                  <option value="both">Arriba y abajo</option>
                </select>
              </div>
            )}
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setDialogMode(null)} className="px-3 py-1.5 text-xs text-neutral-400 hover:text-neutral-100 cursor-pointer">Cancelar</button>
              <button type="submit" className="px-3.5 py-1.5 text-xs font-semibold bg-sky-400 text-neutral-950 rounded hover:bg-sky-300 cursor-pointer">Colocar</button>
            </div>
          </form>
        </div>
      )}

      {/* AutoCAD ViewCube / Compass widget (top-right corner) */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className={`absolute right-3 ${measureResult || areaResult ? 'top-12' : 'top-3'} z-20 flex flex-col items-center gap-1 select-none print:hidden opacity-85 hover:opacity-100 transition-opacity`}
      >
        <div className="relative w-16 h-16 flex items-center justify-center">
          <svg viewBox="0 0 64 64" className="w-16 h-16 pointer-events-none" aria-hidden="true">
            <circle cx="32" cy="32" r="27" fill="#070a0f" fillOpacity="0.6" stroke="#2d3b4f" strokeWidth="1.2" />
            <text x="32" y="10" textAnchor="middle" fill="#94a3b8" fontSize="7" fontFamily="IBM Plex Mono, monospace" fontWeight="700">N</text>
            <text x="32" y="58.5" textAnchor="middle" fill="#64748b" fontSize="7" fontFamily="IBM Plex Mono, monospace">S</text>
            <text x="58" y="34.5" textAnchor="middle" fill="#64748b" fontSize="7" fontFamily="IBM Plex Mono, monospace">E</text>
            <text x="6.5" y="34.5" textAnchor="middle" fill="#64748b" fontSize="7" fontFamily="IBM Plex Mono, monospace">O</text>
          </svg>
          <button
            type="button"
            onClick={() => onFitView?.()}
            title="Vista Superior — Clic para Zoom Extensión (ZE)"
            className={`w-9 h-9 rounded-[3px] border text-[9px] font-mono font-bold flex items-center justify-center cursor-pointer transition-colors shadow-inner ${
              isoPlane !== 'off'
                ? 'bg-violet-500/20 border-violet-400/70 text-violet-200 hover:bg-violet-500/30'
                : 'bg-[#121926]/90 border-[#41536e] text-neutral-100 hover:bg-[#1b273a] hover:border-sky-400'
            }`}
          >
            {isoPlane === 'off' ? 'SUP' : isoPlane === 'top' ? 'ISO-S' : isoPlane === 'left' ? 'ISO-I' : 'ISO-D'}
          </button>
        </div>
        <div className="flex items-center gap-0.5">
          {onCycleIsoPlane && (
            <button
              type="button"
              onClick={onCycleIsoPlane}
              title="Cambiar plano isométrico (F5)"
              className={`px-1.5 py-0.5 rounded text-[9px] font-mono border cursor-pointer ${
                isoPlane !== 'off'
                  ? 'bg-violet-500/25 border-violet-400/60 text-violet-200'
                  : 'bg-[#0b1018]/85 border-[#263244] text-neutral-400 hover:text-neutral-100'
              }`}
            >
              ISO
            </button>
          )}
          {onOpenStudio3d && (
            <button
              type="button"
              onClick={onOpenStudio3d}
              title="Cambiar a Estudio 3D (3D)"
              className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-[#0b1018]/85 border border-[#263244] text-sky-300 hover:border-sky-400 cursor-pointer"
            >
              3D
            </button>
          )}
        </div>
      </div>

      {/* AutoCAD Right-Click Context Menu */}
      {contextMenu && (
        <CanvasContextMenu
          menu={contextMenu}
          lastTool={lastTool}
          hasSelection={selectedEntityIds.length > 0 || selectedBodyIds.length > 0}
          selectedCount={selectedEntityIds.length + selectedBodyIds.length}
          hasClipboard={hasClipboard}
          readOnly={readOnly}
          onAction={handleCanvasContextAction}
          onClose={() => setContextMenu(null)}
        />
      )}
    </div>
  );
};
