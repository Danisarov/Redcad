import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  CAD_FONT_FAMILIES,
  ERA_PALETTES,
  FATHOM_TO_METERS,
  LINE_STYLES,
  LINE_WEIGHTS,
  getStrokeDash,
  type BlockKind,
  type CadEntity,
  type CadLayer,
  type CadTool,
  type HatchPatternType,
  type LineStyleType,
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
  BLUEPRINT_ORIGIN_X,
  BLUEPRINT_ORIGIN_Y,
  PX_PER_BZ_DEPTH,
  computePlanLayout,
  lerpBottomY,
  type ComputedBodyLayout,
} from '../utils/layout';
import {ColorPalettePicker} from './ColorPalettePicker';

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
  snapEnabled: boolean;
  osnapSettings: OsnapSettings;
  showTables: boolean;
  zoom: number;
  pan: Point2D;
  onChangeZoom: (z: number) => void;
  onChangePan: (p: Point2D) => void;
  onCursorMove: (world: Point2D) => void;
  onSelectBodies: (ids: string[]) => void;
  onSelectEntities: (ids: string[]) => void;
  onAddEntity: (entity: CadEntity) => void;
  onUpdateEntity: (id: string, patch: Partial<CadEntity>) => void;
  onMoveEntities: (ids: string[], dx: number, dy: number) => void;
  onDeleteEntities: (ids: string[]) => void;
  onDeleteBodiesAndEntities: (bodyIds: string[], entityIds: string[]) => void;
  onColorChange?: (color: string) => void;
  onLineWeightChange?: (w: number) => void;
  onLineStyleChange?: (s: LineStyleType) => void;
  readOnly?: boolean;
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

function hatchPatternId(pattern: HatchPatternType, color: string): string {
  return `hatch-${pattern}-${color.replace(/[^a-zA-Z0-9]/g, '')}`;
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

function renderOsnapMarker(snap: SnapResult, zoom: number) {
  const s = 7.5 / Math.max(0.35, Math.min(2.2, zoom));
  const sw = 1.9 / Math.max(0.35, Math.min(2.2, zoom));
  const {x, y} = snap.point;
  const color = snap.mode === 'nearest' ? '#38bdf8' : snap.mode === 'grid' ? '#94a3b8' : '#00ff88';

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

      {snap.mode !== 'grid' && (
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
  snapEnabled,
  osnapSettings,
  showTables,
  zoom,
  pan,
  onChangeZoom,
  onChangePan,
  onCursorMove,
  onSelectBodies,
  onSelectEntities,
  onAddEntity,
  onMoveEntities,
  onDeleteEntities,
  onDeleteBodiesAndEntities,
  onColorChange,
  onLineWeightChange,
  onLineStyleChange,
  readOnly = false,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const justBoxDraggedRef = useRef(false);
  const [spacePressed, setSpacePressed] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef<{mx: number; my: number; px: number; py: number} | null>(null);

  // Box selection state (for both Select and Erase tools)
  const [boxSelect, setBoxSelect] = useState<{start: Point2D; current: Point2D; mode: 'select' | 'erase'} | null>(null);

  // Drag-to-move state (holding left mouse button on selected items)
  const [dragMove, setDragMove] = useState<{
    ids: string[];
    startWorld: Point2D;
    dx: number;
    dy: number;
  } | null>(null);

  const [draftPoints, setDraftPoints] = useState<Point2D[]>([]);
  const [pointerWorld, setPointerWorld] = useState<Point2D>({x: 0, y: 0});
  const [activeSnap, setActiveSnap] = useState<SnapResult | null>(null);
  const [measureResult, setMeasureResult] = useState<{bz: number; m: number} | null>(null);
  const [lengthInput, setLengthInput] = useState('');
  const [hoveringPolyStart, setHoveringPolyStart] = useState(false);

  // Annotation creation dialog (supports rich text formatting + color/weight/style)
  const [dialogMode, setDialogMode] = useState<'text' | 'leader' | 'table' | null>(null);
  const [dialogPoints, setDialogPoints] = useState<Point2D[]>([]);
  const [dialogText, setDialogText] = useState('');
  const [dialogFontSize, setDialogFontSize] = useState(14);
  const [dialogFontFamily, setDialogFontFamily] = useState('Plus Jakarta Sans');
  const [dialogBold, setDialogBold] = useState(true);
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

  // Collect all unique (hatchPattern, color) combos for SVG <pattern> defs
  const hatchDefs = useMemo(() => {
    const seen = new Map<string, {id: string; pattern: HatchPatternType; color: string}>();
    const add = (pattern: HatchPatternType, color: string) => {
      const id = hatchPatternId(pattern, color);
      if (!seen.has(id)) seen.set(id, {id, pattern, color});
    };
    add(activeHatchPattern, activeColor);
    for (const e of plan.entities) {
      if (e.type === 'hatch') {
        add(e.hatchPattern ?? 'diag45', e.color);
      }
    }
    return Array.from(seen.values());
  }, [plan.entities, activeHatchPattern, activeColor]);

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
        snap = findOsnapPoint(raw, visibleEntities, layout, osnapSettings, zoom, anchor);
        if (snap) {
          target = snap.point;
        }
      }
      if (orthoMode && anchor) {
        if (Math.abs(target.x - anchor.x) >= Math.abs(target.y - anchor.y)) {
          target = {x: target.x, y: anchor.y};
        } else {
          target = {x: anchor.x, y: target.y};
        }
      }
      return {point: target, snap};
    },
    [snapEnabled, visibleEntities, layout, osnapSettings, zoom, orthoMode]
  );

  const commitPolyline = useCallback(
    (pts: Point2D[], close = false) => {
      if (pts.length < 2) {
        setDraftPoints([]);
        setLengthInput('');
        setHoveringPolyStart(false);
        return;
      }
      const finalPts = close ? [...pts, pts[0]] : pts;
      onAddEntity({
        id: `ent-${Date.now()}`,
        type: 'polyline',
        color: activeColor,
        strokeWidth: activeLineWeight,
        lineStyle: activeLineStyle,
        layer: activeLayerId,
        points: finalPts,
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
      const bz = parseFloat(normalized);
      if (!Number.isFinite(bz) || bz <= 0 || draftPoints.length === 0) return false;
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
      const lenPx = bz * PX_PER_BZ_DEPTH;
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
        onAddEntity({
          id: `ent-${Date.now()}`,
          type: 'dimension',
          color: activeColor,
          strokeWidth: activeLineWeight,
          lineStyle: activeLineStyle,
          layer: activeLayerId,
          points: [anchor, nextPt],
          text: `${bz.toFixed(1).replace('.', ',')} Bz`,
        });
        setDraftPoints([]);
        return true;
      }
      return false;
    },
    [
      draftPoints,
      pointerWorld,
      orthoMode,
      activeTool,
      activeColor,
      activeLineWeight,
      activeLineStyle,
      activeLayerId,
      onAddEntity,
    ]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (e.code === 'Space') {
        setSpacePressed(true);
        return;
      }

      const isDrawingLineLike =
        (activeTool === 'line' || activeTool === 'polyline') && draftPoints.length > 0;

      if (e.key === 'Escape') {
        setDraftPoints([]);
        setBoxSelect(null);
        setDragMove(null);
        setDialogMode(null);
        setMeasureResult(null);
        setLengthInput('');
        setHoveringPolyStart(false);
        return;
      }

      if (isDrawingLineLike && !readOnly) {
        const k = e.key.toLowerCase();
        // Numeric dynamic length typing (AutoCAD Dynamic Input)
        if (/^[0-9.,]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          e.stopPropagation();
          setLengthInput((prev) => (prev.length < 10 ? prev + e.key : prev));
          return;
        }
        if (e.key === 'Backspace') {
          e.preventDefault();
          e.stopPropagation();
          if (lengthInput.length > 0) {
            setLengthInput((prev) => prev.slice(0, -1));
          } else {
            setDraftPoints((prev) => prev.slice(0, -1));
          }
          return;
        }
        if (k === 'u' && !e.ctrlKey && !e.metaKey) {
          e.preventDefault();
          e.stopPropagation();
          setLengthInput('');
          setDraftPoints((prev) => prev.slice(0, -1));
          return;
        }
        if (k === 'c' && activeTool === 'polyline' && draftPoints.length >= 2 && !e.ctrlKey && !e.metaKey) {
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
    // Capture phase so drawing keys (C, U, Backspace, digits, Enter) beat App global shortcuts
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
    readOnly,
    commitPolyline,
    commitDynamicLengthPoint,
  ]);

  useEffect(() => {
    setDraftPoints([]);
    setBoxSelect(null);
    setDragMove(null);
    setMeasureResult(null);
    setLengthInput('');
    setHoveringPolyStart(false);
  }, [activeTool]);

  const handleWheel = useCallback(
    (e: React.WheelEvent<HTMLDivElement>) => {
      e.preventDefault();
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      const nextZoom = Math.min(4.5, Math.max(0.22, zoom * factor));
      const worldX = (sx - pan.x) / zoom;
      const worldY = (sy - pan.y) / zoom;
      onChangeZoom(nextZoom);
      onChangePan({x: sx - worldX * nextZoom, y: sy - worldY * nextZoom});
    },
    [zoom, pan, onChangeZoom, onChangePan]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button === 1 || activeTool === 'pan' || spacePressed) {
      e.preventDefault();
      setIsPanning(true);
      panStartRef.current = {mx: e.clientX, my: e.clientY, px: pan.x, py: pan.y};
      (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
      return;
    }
    if (e.button !== 0) return;

    const raw = toWorld(e.clientX, e.clientY);
    const anchor = draftPoints.length > 0 ? draftPoints[draftPoints.length - 1] : undefined;
    const {point} = applySnapAndOrtho(raw, anchor);

    // Start box selection on empty canvas when using SELECT or ERASE
    if (activeTool === 'select' || (activeTool === 'erase' && !readOnly)) {
      setBoxSelect({start: raw, current: raw, mode: activeTool});
      (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
      return;
    }

    // Viewers may only use select, pan, and measure
    if (readOnly && activeTool !== 'measure') {
      return;
    }

    // Move tool: drag currently selected entities from anywhere on canvas
    if (activeTool === 'move' && selectedEntityIds.length > 0) {
      const unlocked = selectedEntityIds.filter((id) => {
        const ent = plan.entities.find((it) => it.id === id);
        if (!ent) return false;
        const l = layerMap.get(ent.layer);
        return !l?.locked;
      });
      if (unlocked.length > 0) {
        setDragMove({ids: unlocked, startWorld: point, dx: 0, dy: 0});
        (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
      }
      return;
    }

    // Copy selected entities to clicked destination
    if (activeTool === 'copy' && selectedEntityIds.length > 0) {
      const firstEnt = plan.entities.find((it) => it.id === selectedEntityIds[0]);
      if (firstEnt && firstEnt.points.length > 0) {
        const orig = getEntityAnchor(firstEnt);
        const dx = point.x - orig.x;
        const dy = point.y - orig.y;
        selectedEntityIds.forEach((id, idx) => {
          const ent = plan.entities.find((it) => it.id === id);
          if (!ent) return;
          onAddEntity({
            ...JSON.parse(JSON.stringify(ent)),
            id: `ent-${Date.now()}-${idx}`,
            points: ent.points.map((p) => ({x: p.x + dx, y: p.y + dy})),
          });
        });
      }
      return;
    }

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
          // AutoCAD LINE chaining: next segment starts at the exact endpoint just placed
          setDraftPoints([point]);
          setLengthInput('');
        }
      }
    } else if (activeTool === 'polyline') {
      // Close polyline when clicking start vertex with at least 2 segments placed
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
    } else if (activeTool === 'circle' || activeTool === 'polygon') {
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
    } else if (activeTool === 'arc') {
      if (draftPoints.length < 2) {
        setDraftPoints((prev) => [...prev, point]);
      } else {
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
    } else if (activeTool === 'rect' || activeTool === 'ellipse' || activeTool === 'hatch') {
      if (draftPoints.length === 0) setDraftPoints([point]);
      else {
        onAddEntity({
          id: `ent-${Date.now()}`,
          type: activeTool,
          color: activeColor,
          strokeWidth: activeLineWeight,
          lineStyle: activeLineStyle,
          hatchPattern: activeTool === 'hatch' ? activeHatchPattern : undefined,
          layer: activeLayerId,
          points: [draftPoints[0], point],
        });
        setDraftPoints([]);
      }
    } else if (activeTool === 'dimension') {
      if (draftPoints.length === 0) setDraftPoints([point]);
      else {
        const p1 = draftPoints[0];
        const distBz = Math.hypot(point.x - p1.x, point.y - p1.y) / PX_PER_BZ_DEPTH;
        onAddEntity({
          id: `ent-${Date.now()}`,
          type: 'dimension',
          color: activeColor,
          strokeWidth: activeLineWeight,
          lineStyle: activeLineStyle,
          layer: activeLayerId,
          points: [p1, point],
          text: `${distBz.toFixed(1).replace('.', ',')} Bz`,
        });
        setDraftPoints([]);
      }
    } else if (activeTool === 'measure') {
      if (draftPoints.length === 0) {
        setMeasureResult(null);
        setDraftPoints([point]);
      } else {
        const p1 = draftPoints[0];
        const bz = Math.hypot(point.x - p1.x, point.y - p1.y) / PX_PER_BZ_DEPTH;
        setMeasureResult({bz, m: bz * FATHOM_TO_METERS});
        setDraftPoints([]);
      }
    } else if (activeTool === 'leader') {
      if (draftPoints.length === 0) setDraftPoints([point]);
      else {
        setDialogPoints([draftPoints[0], point]);
        setDialogText('');
        setDialogMode('leader');
        setDraftPoints([]);
      }
    } else if (activeTool === 'text') {
      setDialogPoints([point]);
      setDialogText('');
      setDialogMode('text');
    } else if (activeTool === 'table') {
      setDialogPoints([point]);
      setDialogText('Nota técnica | Rev. 1');
      setDialogMode('table');
    }
  };

  const handleEntityPointerDown = (e: React.PointerEvent, ent: CadEntity) => {
    if (e.button !== 0 || spacePressed || activeTool === 'pan') return;
    // Allow snapping to vertices while actively drawing geometry!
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
      activeTool === 'leader'
    ) {
      return;
    }

    const layer = layerMap.get(ent.layer);

    if (activeTool === 'erase') {
      if (readOnly || layer?.locked) return;
      e.stopPropagation();
      onDeleteEntities([ent.id]);
      return;
    }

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

      // Start immediate left-button drag-to-move for unlocked items (editors/admins only)
      if (!readOnly && !e.shiftKey) {
        const movable = nextIds.filter((id) => {
          const item = plan.entities.find((x) => x.id === id);
          if (!item) return false;
          return !layerMap.get(item.layer)?.locked;
        });
        if (movable.length > 0) {
          const raw = toWorld(e.clientX, e.clientY);
          const {point} = applySnapAndOrtho(raw);
          setDragMove({ids: movable, startWorld: point, dx: 0, dy: 0});
          containerRef.current?.setPointerCapture(e.pointerId);
        }
      }
      return;
    }

    if (activeTool === 'copy' && !readOnly) {
      e.stopPropagation();
      onSelectBodies([]);
      if (!selectedSet.has(ent.id)) {
        onSelectEntities([ent.id]);
      }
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

    const anchor = draftPoints.length > 0 ? draftPoints[draftPoints.length - 1] : undefined;
    const {point, snap} = applySnapAndOrtho(raw, anchor);
    setPointerWorld(point);
    setActiveSnap(snap);
    if (activeTool === 'polyline' && draftPoints.length >= 2) {
      const dStart = Math.hypot(point.x - draftPoints[0].x, point.y - draftPoints[0].y);
      setHoveringPolyStart(dStart <= 14 / Math.max(0.25, zoom));
    } else if (hoveringPolyStart) {
      setHoveringPolyStart(false);
    }
    onCursorMove(point);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isPanning) {
      setIsPanning(false);
      panStartRef.current = null;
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
      if (wPx > 5 || hPx > 5) {
        justBoxDraggedRef.current = true;
        setTimeout(() => {
          justBoxDraggedRef.current = false;
        }, 0);
        const box = normalizeBox(boxSelect.start, boxSelect.current);
        const crossing = boxSelect.current.x < boxSelect.start.x;
        const matchedEntities = visibleEntities
          .filter((ent) => entityMatchesSelectionBox(ent, box, crossing))
          .filter((ent) => boxSelect.mode !== 'erase' || !layerMap.get(ent.layer)?.locked)
          .map((ent) => ent.id);
        const matchedBodies = layout.bodies
          .filter((cb) => bodyMatchesSelectionBox(cb, box, crossing, showTables, layout.maxBottomY + 42))
          .map((cb) => cb.body.id);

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
    }
  };

  const handleContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    if (draftPoints.length > 0) {
      e.preventDefault();
      if (activeTool === 'polyline' && draftPoints.length >= 2) {
        commitPolyline(draftPoints, false);
      } else {
        setDraftPoints([]);
        setLengthInput('');
        setHoveringPolyStart(false);
      }
    }
  };

  const handleDialogSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (dialogMode === 'text' && dialogText.trim() && dialogPoints[0]) {
      onAddEntity({
        id: `ent-${Date.now()}`,
        type: 'text',
        color: activeColor,
        strokeWidth: activeLineWeight,
        lineStyle: activeLineStyle,
        layer: activeLayerId,
        points: [dialogPoints[0]],
        text: dialogText.trim(),
        fontSize: dialogFontSize,
        fontFamily: dialogFontFamily,
        fontWeight: dialogBold ? 'bold' : 'normal',
        fontStyle: dialogItalic ? 'italic' : 'normal',
        textDecoration: dialogDecoration,
      });
    } else if (dialogMode === 'leader' && dialogText.trim() && dialogPoints.length >= 2) {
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

  const cursorClass =
    isPanning || spacePressed || activeTool === 'pan'
      ? isPanning
        ? 'cursor-grabbing'
        : 'cursor-grab'
      : dragMove
        ? 'cursor-move'
        : activeTool === 'select'
          ? 'cursor-default'
          : 'cursor-crosshair';

  const botTableY = layout.maxBottomY + 42;
  const hasBodies = layout.bodies.length > 0;

  const renderBody = (cb: ComputedBodyLayout) => {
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
        {showTables && (
          <g>
            {(() => {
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
                      fill={
                        row.isHeader
                          ? isSelected
                            ? '#133b6e'
                            : '#0d1c33'
                          : isSelected
                            ? '#0f1621'
                            : '#070a0f'
                      }
                      stroke={isSelected ? '#38bdf8' : '#252e3c'}
                      strokeWidth={isSelected ? 0.9 : 0.6}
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
          </g>
        )}

        <text
          x={cb.x + cb.width / 2}
          y={cb.topY - 6}
          textAnchor="middle"
          fill={isSelected ? '#7dd3fc' : '#e5e7eb'}
          fontSize={8.8}
          fontWeight={600}
          fontFamily="Plus Jakarta Sans, sans-serif"
        >
          {b.name}
        </text>

        <polygon
          points={polyPoints}
          fill={pal.fill}
          stroke={isSelected ? '#38bdf8' : pal.stroke}
          strokeWidth={isSelected ? 2.2 : 1.1}
        />

        {cb.reinetaTopH > 0 && (
          <g>
            <rect x={cb.x} y={cb.topY} width={cb.width} height={cb.reinetaTopH} fill="#28313f" stroke="#475569" strokeWidth={0.7} />
            <text x={cb.x + cb.width / 2} y={cb.topY + 12} textAnchor="middle" fill="#94a3b8" fontSize={6.8} fontWeight={600}>
              Reineta:
            </text>
            <text x={cb.x + cb.width / 2} y={cb.topY + 22} textAnchor="middle" fill="#e2e8f0" fontSize={6.3} fontFamily="IBM Plex Mono, monospace">
              {b.reinetaTop}
            </text>
          </g>
        )}

        {cb.refuerzoTopH > 0 && (
          <g>
            <rect x={cb.x} y={cb.topY + cb.reinetaTopH} width={cb.width} height={cb.refuerzoTopH} fill="#172f54" stroke="#3b82f6" strokeWidth={0.7} />
            <text x={cb.x + cb.width / 2} y={cb.topY + cb.reinetaTopH + cb.refuerzoTopH / 2 + 2} textAnchor="middle" fill="#bfdbfe" fontSize={6.2} fontFamily="IBM Plex Mono, monospace">
              {b.refuerzoTop}
            </text>
          </g>
        )}

        {b.orientation === 'vertical' ? (
          <g>
            {Array.from({length: n}, (_, i) => {
              const x1 = cb.x + (cb.width * i) / n;
              const midX = x1 + cb.width / (n * 2);
              const yBot = lerpBottomY(cb, x1) - cb.reinetaBottomH - cb.refuerzoBottomH;
              return (
                <g key={i}>
                  {i > 0 && (
                    <line x1={x1} y1={innerTop} x2={x1} y2={yBot} stroke={pal.stroke} strokeOpacity={0.45} strokeWidth={0.7} />
                  )}
                  <text x={midX} y={innerTop + 9} textAnchor="middle" fill={pal.text} fontSize={6.5} fontFamily="IBM Plex Mono, monospace">
                    {i + 1}
                  </text>
                </g>
              );
            })}
            <text
              transform={`translate(${cb.x + cb.width * 0.28}, ${(innerTop + innerBotStart) / 2 + 8}) rotate(-90)`}
              textAnchor="middle"
              fill={pal.text}
              fontSize={6.8}
              fontFamily="IBM Plex Mono, monospace"
            >
              {b.mainMeshLabel}
            </text>
            <text
              x={cb.x + cb.width * 0.68}
              y={(innerTop + (innerBotStart + innerBotEnd) / 2) / 2 + 6}
              textAnchor="middle"
              fill={pal.text}
              fontSize={10.5}
              fontWeight={600}
            >
              {b.mainMeshShort}
            </text>
          </g>
        ) : (
          <g>
            {(() => {
              const flatBot = Math.min(innerBotStart, innerBotEnd);
              const spanH = Math.max(20, flatBot - innerTop);
              const step = spanH / n;
              return (
                <>
                  {Array.from({length: n}, (_, i) => {
                    const y = innerTop + i * step;
                    return (
                      <g key={i}>
                        {i > 0 && (
                          <line x1={cb.x} y1={y} x2={cb.x + cb.width} y2={y} stroke={pal.stroke} strokeOpacity={0.35} strokeWidth={0.6} />
                        )}
                        {(n <= 24 || i % 2 === 0) && (
                          <text x={cb.x + 3} y={y + step * 0.72} fill={pal.text} fillOpacity={0.75} fontSize={5.4} fontFamily="IBM Plex Mono, monospace">
                            {i + 1}
                          </text>
                        )}
                      </g>
                    );
                  })}
                  <rect x={cb.x + cb.width * 0.14} y={innerTop + spanH / 2 - 20} width={cb.width * 0.72} height={38} rx={2} fill={pal.fill} fillOpacity={0.92} />
                  <text x={cb.x + cb.width / 2} y={innerTop + spanH / 2 - 4} textAnchor="middle" fill="#f8fafc" fontSize={7.2} fontWeight={500} fontFamily="IBM Plex Mono, monospace">
                    {b.mainMeshLabel}
                  </text>
                  <text x={cb.x + cb.width / 2} y={innerTop + spanH / 2 + 12} textAnchor="middle" fill={pal.text} fontSize={10.5} fontWeight={700}>
                    {b.mainMeshShort}
                  </text>
                </>
              );
            })()}
          </g>
        )}

        {cb.refuerzoBottomH > 0 && (
          <g>
            <polygon
              points={`${cb.x},${cb.bottomStartY - cb.reinetaBottomH - cb.refuerzoBottomH} ${cb.x + cb.width},${cb.bottomEndY - cb.reinetaBottomH - cb.refuerzoBottomH} ${cb.x + cb.width},${cb.bottomEndY - cb.reinetaBottomH} ${cb.x},${cb.bottomStartY - cb.reinetaBottomH}`}
              fill="#172f54"
              stroke="#3b82f6"
              strokeWidth={0.7}
            />
            <text
              x={cb.x + cb.width / 2}
              y={(cb.bottomStartY + cb.bottomEndY) / 2 - cb.reinetaBottomH - cb.refuerzoBottomH / 2 + 2.5}
              textAnchor="middle"
              fill="#bfdbfe"
              fontSize={6.2}
              fontFamily="IBM Plex Mono, monospace"
            >
              {b.refuerzoBottom}
            </text>
          </g>
        )}

        {cb.reinetaBottomH > 0 && (
          <g>
            <polygon
              points={`${cb.x},${cb.bottomStartY - cb.reinetaBottomH} ${cb.x + cb.width},${cb.bottomEndY - cb.reinetaBottomH} ${cb.x + cb.width},${cb.bottomEndY} ${cb.x},${cb.bottomStartY}`}
              fill="#28313f"
              stroke="#475569"
              strokeWidth={0.7}
            />
            <text
              transform={`translate(${cb.x + cb.width / 2}, ${(cb.bottomStartY + cb.bottomEndY) / 2 - cb.reinetaBottomH / 2 + 2}) rotate(${(Math.atan2(cb.bottomEndY - cb.bottomStartY, cb.width) * 180) / Math.PI})`}
              textAnchor="middle"
              fill="#e2e8f0"
              fontSize={6.0}
              fontFamily="IBM Plex Mono, monospace"
            >
              {b.reinetaBottom}
            </text>
          </g>
        )}

        <line x1={cb.x} y1={cb.bottomStartY} x2={cb.x} y2={layout.maxBottomY + 26} stroke="#ef4444" strokeOpacity={0.35} strokeDasharray="3 3" strokeWidth={0.7} />
        <text x={cb.x + 3} y={layout.maxBottomY + 24} fill="#f87171" fontSize={9.5} fontWeight={600} fontFamily="IBM Plex Mono, monospace">
          {b.depthStartBz}
        </text>

        {showTables && (
          <g>
            {(() => {
              let cy = botTableY;
              return BOT_TABLE_ROWS.map((row, idx) => {
                const rectY = cy;
                cy += row.h;
                return (
                  <g key={row.label}>
                    <rect x={cb.x} y={rectY} width={cb.width} height={row.h} fill={isSelected ? '#0f1621' : '#070a0f'} stroke={isSelected ? '#38bdf8' : '#252e3c'} strokeWidth={isSelected ? 0.9 : 0.6} />
                    <text x={cb.x + cb.width / 2} y={rectY + row.h * 0.68} textAnchor="middle" fill="#cbd5e1" fontSize={idx === 1 ? 7.2 : 8.5} fontFamily="IBM Plex Mono, monospace">
                      {botVals[idx]}
                    </text>
                  </g>
                );
              });
            })()}
          </g>
        )}

        {isSelected && (
          <g data-cad-overlay="true" pointerEvents="none">
            {[
              {x: cb.x, y: cb.topY},
              {x: cb.x + cb.width, y: cb.topY},
              {x: cb.x, y: cb.bottomStartY},
              {x: cb.x + cb.width, y: cb.bottomEndY},
            ].map((pt, idx) => (
              <rect key={idx} x={pt.x - 3.5} y={pt.y - 3.5} width={7} height={7} fill="#000000" stroke="#38bdf8" strokeWidth={1.6} />
            ))}
          </g>
        )}
      </g>
    );
  };

  const renderEntity = (ent: CadEntity) => {
    const layer = layerMap.get(ent.layer);
    if (layer && !layer.visible) return null;

    const isSelected = selectedSet.has(ent.id);
    const isDraggingThis = !!dragMove && dragMove.ids.includes(ent.id);
    const strokeColor = isSelected ? '#ffffff' : ent.color;
    const dash = getStrokeDash(ent);
    const anchor = getEntityAnchor(ent);

    const transforms: string[] = [];
    if (isDraggingThis && dragMove) {
      transforms.push(`translate(${dragMove.dx}, ${dragMove.dy})`);
    }
    if (ent.rotation) {
      transforms.push(`rotate(${ent.rotation} ${anchor.x} ${anchor.y})`);
    }
    const transformAttr = transforms.length > 0 ? transforms.join(' ') : undefined;

    const wrap = (content: React.ReactNode) => (
      <g
        key={ent.id}
        transform={transformAttr}
        onPointerDown={(e) => handleEntityPointerDown(e, ent)}
        className={
          activeTool === 'erase' || activeTool === 'select' || activeTool === 'move' || activeTool === 'copy'
            ? activeTool === 'move'
              ? 'cursor-move'
              : 'cursor-pointer'
            : ''
        }
      >
        {content}
        {isSelected && (
          <circle
            data-cad-overlay="true"
            cx={anchor.x}
            cy={anchor.y}
            r={4 / Math.max(0.5, Math.min(1.8, zoom))}
            fill="#000"
            stroke="#38bdf8"
            strokeWidth={1.6}
            pointerEvents="none"
          />
        )}
      </g>
    );

    if (ent.type === 'line' && ent.points.length >= 2) {
      return wrap(
        <>
          <line x1={ent.points[0].x} y1={ent.points[0].y} x2={ent.points[1].x} y2={ent.points[1].y} stroke="transparent" strokeWidth={12} />
          <line x1={ent.points[0].x} y1={ent.points[0].y} x2={ent.points[1].x} y2={ent.points[1].y} stroke={strokeColor} strokeWidth={ent.strokeWidth} strokeDasharray={dash} />
        </>
      );
    }

    if (ent.type === 'polyline' && ent.points.length >= 2) {
      const pts = ent.points.map((p) => `${p.x},${p.y}`).join(' ');
      return wrap(
        <>
          <polyline points={pts} fill="none" stroke="transparent" strokeWidth={12} />
          <polyline points={pts} fill="none" stroke={strokeColor} strokeWidth={ent.strokeWidth} strokeDasharray={dash} strokeLinejoin="round" />
        </>
      );
    }

    if (ent.type === 'circle' && ent.points.length >= 2) {
      const r = Math.hypot(ent.points[1].x - ent.points[0].x, ent.points[1].y - ent.points[0].y);
      return wrap(
        <circle cx={ent.points[0].x} cy={ent.points[0].y} r={Math.max(4, r)} fill={ent.color} fillOpacity={0.08} stroke={strokeColor} strokeWidth={ent.strokeWidth} strokeDasharray={dash} />
      );
    }

    if (ent.type === 'polygon' && ent.points.length >= 2) {
      return wrap(
        <polygon points={regularPolygonPoints(ent.points[0], ent.points[1], ent.polygonSides ?? 6)} fill={ent.color} fillOpacity={0.08} stroke={strokeColor} strokeWidth={ent.strokeWidth} strokeDasharray={dash} />
      );
    }

    if (ent.type === 'ellipse' && ent.points.length >= 2) {
      const cx = (ent.points[0].x + ent.points[1].x) / 2;
      const cy = (ent.points[0].y + ent.points[1].y) / 2;
      const rx = Math.max(4, Math.abs(ent.points[1].x - ent.points[0].x) / 2);
      const ry = Math.max(4, Math.abs(ent.points[1].y - ent.points[0].y) / 2);
      return wrap(
        <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={ent.color} fillOpacity={0.08} stroke={strokeColor} strokeWidth={ent.strokeWidth} strokeDasharray={dash} />
      );
    }

    if (ent.type === 'arc' && ent.points.length >= 3) {
      const [p1, p2, ctrl] = ent.points;
      return wrap(
        <>
          <path d={`M ${p1.x} ${p1.y} Q ${ctrl.x} ${ctrl.y} ${p2.x} ${p2.y}`} fill="none" stroke="transparent" strokeWidth={12} />
          <path d={`M ${p1.x} ${p1.y} Q ${ctrl.x} ${ctrl.y} ${p2.x} ${p2.y}`} fill="none" stroke={strokeColor} strokeWidth={ent.strokeWidth} strokeDasharray={dash} />
        </>
      );
    }

    if ((ent.type === 'rect' || ent.type === 'hatch') && ent.points.length >= 2) {
      const x = Math.min(ent.points[0].x, ent.points[1].x);
      const y = Math.min(ent.points[0].y, ent.points[1].y);
      const w = Math.abs(ent.points[1].x - ent.points[0].x);
      const h = Math.abs(ent.points[1].y - ent.points[0].y);
      const pat = ent.hatchPattern ?? 'diag45';
      const fillVal =
        ent.type === 'hatch'
          ? pat === 'solid'
            ? ent.color
            : `url(#${hatchPatternId(pat, ent.color)})`
          : ent.color;
      return wrap(
        <rect
          x={x}
          y={y}
          width={w}
          height={h}
          rx={ent.cornerRadius ?? 0}
          fill={fillVal}
          fillOpacity={ent.type === 'hatch' ? (pat === 'solid' ? 0.28 : 0.85) : 0.12}
          stroke={strokeColor}
          strokeWidth={ent.strokeWidth}
          strokeDasharray={dash}
        />
      );
    }

    if (ent.type === 'dimension' && ent.points.length >= 2) {
      const [p1, p2] = ent.points;
      const mx = (p1.x + p2.x) / 2;
      const my = (p1.y + p2.y) / 2;
      const label = ent.text ?? `${(Math.hypot(p2.x - p1.x, p2.y - p1.y) / PX_PER_BZ_DEPTH).toFixed(1).replace('.', ',')} Bz`;
      return wrap(
        <>
          <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke="transparent" strokeWidth={12} />
          <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke={strokeColor} strokeWidth={ent.strokeWidth} strokeDasharray={dash} />
          <circle cx={p1.x} cy={p1.y} r={3} fill={strokeColor} />
          <circle cx={p2.x} cy={p2.y} r={3} fill={strokeColor} />
          <rect x={mx - 30} y={my - 16} width={60} height={15} rx={2} fill="#000000" stroke={strokeColor} strokeWidth={Math.max(0.8, ent.strokeWidth * 0.6)} strokeDasharray={dash} />
          <text x={mx} y={my - 5} textAnchor="middle" fill={strokeColor} fontSize={9.5} fontWeight={600} fontFamily="IBM Plex Mono, monospace">
            {label}
          </text>
        </>
      );
    }

    if (ent.type === 'leader' && ent.points.length >= 2) {
      const [tip, end] = ent.points;
      const ang = Math.atan2(tip.y - end.y, tip.x - end.x);
      const ax1 = tip.x - 9 * Math.cos(ang - 0.38);
      const ay1 = tip.y - 9 * Math.sin(ang - 0.38);
      const ax2 = tip.x - 9 * Math.cos(ang + 0.38);
      const ay2 = tip.y - 9 * Math.sin(ang + 0.38);
      const fontMeta = CAD_FONT_FAMILIES.find((f) => f.id === ent.fontFamily);
      return wrap(
        <>
          <line x1={tip.x} y1={tip.y} x2={end.x} y2={end.y} stroke="transparent" strokeWidth={12} />
          <line x1={tip.x} y1={tip.y} x2={end.x} y2={end.y} stroke={strokeColor} strokeWidth={ent.strokeWidth} strokeDasharray={dash} />
          <polygon points={`${tip.x},${tip.y} ${ax1},${ay1} ${ax2},${ay2}`} fill={strokeColor} />
          <line x1={end.x} y1={end.y} x2={end.x + 20} y2={end.y} stroke={strokeColor} strokeWidth={ent.strokeWidth} strokeDasharray={dash} />
          <text
            x={end.x + 24}
            y={end.y + 4}
            fill={strokeColor}
            fontSize={ent.fontSize ?? 11}
            fontFamily={fontMeta?.css ?? ent.fontFamily ?? 'Plus Jakarta Sans, sans-serif'}
            fontWeight={ent.fontWeight ?? 'bold'}
            fontStyle={ent.fontStyle ?? 'normal'}
            textDecoration={svgTextDecoration(ent.textDecoration)}
          >
            {ent.text}
          </text>
        </>
      );
    }

    if (ent.type === 'table' && ent.points.length >= 1) {
      const rows = ent.tableRows ?? [ent.text || 'Nota'];
      const p = ent.points[0];
      const w = 148;
      const rh = 20;
      const fontMeta = CAD_FONT_FAMILIES.find((f) => f.id === ent.fontFamily);
      return wrap(
        <>
          <rect x={p.x} y={p.y} width={w} height={rows.length * rh} fill="#0a0e14" stroke={strokeColor} strokeWidth={Math.max(0.8, ent.strokeWidth)} strokeDasharray={dash} />
          {rows.map((r, i) => (
            <g key={i}>
              {i > 0 && <line x1={p.x} y1={p.y + i * rh} x2={p.x + w} y2={p.y + i * rh} stroke={strokeColor} strokeOpacity={0.55} strokeWidth={Math.max(0.6, ent.strokeWidth * 0.6)} strokeDasharray={dash} />}
              <text
                x={p.x + 6}
                y={p.y + i * rh + 13}
                fill={i === 0 ? strokeColor : '#e5e7eb'}
                fontSize={ent.fontSize ?? 9}
                fontWeight={i === 0 ? 700 : 400}
                fontFamily={fontMeta?.css ?? 'IBM Plex Mono, monospace'}
              >
                {r}
              </text>
            </g>
          ))}
        </>
      );
    }

    if (ent.type === 'block' && ent.points.length >= 1) {
      const p = ent.points[0];
      return wrap(
        <g transform={`translate(${p.x}, ${p.y})`}>
          {renderBlockSymbol(ent.blockKind ?? 'flotador', strokeColor)}
        </g>
      );
    }

    if (ent.type === 'text' && ent.points.length >= 1) {
      const fontMeta = CAD_FONT_FAMILIES.find((f) => f.id === ent.fontFamily);
      const fs = ent.fontSize ?? 14;
      const txt = ent.text ?? '';
      return wrap(
        <>
          <rect
            x={ent.points[0].x - 3}
            y={ent.points[0].y - fs}
            width={Math.max(20, txt.length * fs * 0.62)}
            height={fs + 6}
            fill="transparent"
          />
          <text
            x={ent.points[0].x}
            y={ent.points[0].y}
            fill={strokeColor}
            fontSize={fs}
            fontFamily={fontMeta?.css ?? ent.fontFamily ?? 'Plus Jakarta Sans, sans-serif'}
            fontWeight={ent.fontWeight ?? 'bold'}
            fontStyle={ent.fontStyle ?? 'normal'}
            style={{
              textDecoration: svgTextDecoration(ent.textDecoration),
            }}
          >
            {txt}
          </text>
        </>
      );
    }

    return null;
  };

  const renderDraftPreview = () => {
    if (draftPoints.length === 0) return null;
    const first = draftPoints[0];
    const last = draftPoints[draftPoints.length - 1];
    const dash = getStrokeDash({lineStyle: activeLineStyle}) ?? '4 4';

    const invZ = 1 / Math.max(0.35, Math.min(2.2, zoom));

    const renderDynamicReadout = (a: Point2D, b: Point2D) => {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const distBz = Math.hypot(dx, dy) / PX_PER_BZ_DEPTH;
      const rawDeg = (-Math.atan2(dy, dx) * 180) / Math.PI;
      const deg = ((rawDeg % 360) + 360) % 360;
      const label =
        lengthInput.length > 0
          ? `Long: ${lengthInput}_ Bz · ∠ ${deg.toFixed(0)}°`
          : `${distBz.toFixed(2).replace('.', ',')} Bz · ∠ ${deg.toFixed(0)}°`;
      const tx = b.x + 14 * invZ;
      const ty = b.y + 18 * invZ;
      const boxW = Math.max(88, label.length * 6.4) * invZ;
      const boxH = 18 * invZ;
      return (
        <g data-cad-overlay="true" pointerEvents="none">
          <rect
            x={tx}
            y={ty - boxH * 0.78}
            width={boxW}
            height={boxH}
            rx={3 * invZ}
            fill="#070b12"
            fillOpacity={0.94}
            stroke={lengthInput.length > 0 ? '#38bdf8' : '#334155'}
            strokeWidth={1.1 * invZ}
          />
          <text
            x={tx + 6 * invZ}
            y={ty}
            fill={lengthInput.length > 0 ? '#7dd3fc' : '#f1f5f9'}
            fontSize={10.5 * invZ}
            fontFamily="IBM Plex Mono, monospace"
            fontWeight={600}
          >
            {label}
          </text>
        </g>
      );
    };

    if (activeTool === 'line' || activeTool === 'leader') {
      return (
        <g data-cad-overlay="true" pointerEvents="none">
          <line x1={last.x} y1={last.y} x2={pointerWorld.x} y2={pointerWorld.y} stroke={activeColor} strokeWidth={activeLineWeight} strokeDasharray={dash} />
          <circle cx={last.x} cy={last.y} r={3.8 * invZ} fill="#00ff88" />
          {activeTool === 'line' && renderDynamicReadout(last, pointerWorld)}
        </g>
      );
    }
    if (activeTool === 'polyline') {
      return (
        <g data-cad-overlay="true" pointerEvents="none">
          <polyline points={[...draftPoints, pointerWorld].map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke={activeColor} strokeWidth={activeLineWeight} strokeDasharray={dash} strokeLinejoin="round" />
          {draftPoints.map((pt, i) => (
            <rect
              key={i}
              x={pt.x - 3 * invZ}
              y={pt.y - 3 * invZ}
              width={6 * invZ}
              height={6 * invZ}
              fill={i === 0 ? '#00ff88' : '#0b1220'}
              stroke={i === 0 ? '#00ff88' : activeColor}
              strokeWidth={1.2 * invZ}
            />
          ))}
          {hoveringPolyStart && draftPoints.length >= 2 && (
            <circle
              cx={first.x}
              cy={first.y}
              r={10 * invZ}
              fill="none"
              stroke="#00ff88"
              strokeWidth={2 * invZ}
            />
          )}
          {renderDynamicReadout(last, pointerWorld)}
        </g>
      );
    }
    if (activeTool === 'circle') {
      const r = Math.hypot(pointerWorld.x - first.x, pointerWorld.y - first.y);
      return <circle cx={first.x} cy={first.y} r={r} fill="none" stroke={activeColor} strokeWidth={activeLineWeight} strokeDasharray={dash} />;
    }
    if (activeTool === 'polygon') {
      return <polygon points={regularPolygonPoints(first, pointerWorld, 6)} fill="none" stroke={activeColor} strokeWidth={activeLineWeight} strokeDasharray={dash} />;
    }
    if (activeTool === 'ellipse') {
      const cx = (first.x + pointerWorld.x) / 2;
      const cy = (first.y + pointerWorld.y) / 2;
      return <ellipse cx={cx} cy={cy} rx={Math.abs(pointerWorld.x - first.x) / 2} ry={Math.abs(pointerWorld.y - first.y) / 2} fill="none" stroke={activeColor} strokeWidth={activeLineWeight} strokeDasharray={dash} />;
    }
    if (activeTool === 'arc') {
      if (draftPoints.length === 1) {
        return <line x1={first.x} y1={first.y} x2={pointerWorld.x} y2={pointerWorld.y} stroke={activeColor} strokeWidth={activeLineWeight} strokeDasharray={dash} />;
      }
      return <path d={`M ${draftPoints[0].x} ${draftPoints[0].y} Q ${pointerWorld.x} ${pointerWorld.y} ${draftPoints[1].x} ${draftPoints[1].y}`} fill="none" stroke={activeColor} strokeWidth={activeLineWeight} strokeDasharray={dash} />;
    }
    if (activeTool === 'rect' || activeTool === 'hatch') {
      const x = Math.min(first.x, pointerWorld.x);
      const y = Math.min(first.y, pointerWorld.y);
      const fillVal =
        activeTool === 'hatch'
          ? activeHatchPattern === 'solid'
            ? activeColor
            : `url(#${hatchPatternId(activeHatchPattern, activeColor)})`
          : activeColor;
      return <rect x={x} y={y} width={Math.abs(pointerWorld.x - first.x)} height={Math.abs(pointerWorld.y - first.y)} fill={fillVal} fillOpacity={activeTool === 'hatch' ? 0.55 : 0.1} stroke={activeColor} strokeWidth={activeLineWeight} strokeDasharray={dash} />;
    }
    if (activeTool === 'dimension' || activeTool === 'measure') {
      const distBz = Math.hypot(pointerWorld.x - first.x, pointerWorld.y - first.y) / PX_PER_BZ_DEPTH;
      const mx = (first.x + pointerWorld.x) / 2;
      const my = (first.y + pointerWorld.y) / 2;
      return (
        <g pointerEvents="none">
          <line x1={first.x} y1={first.y} x2={pointerWorld.x} y2={pointerWorld.y} stroke={activeColor} strokeWidth={activeLineWeight} strokeDasharray={dash} />
          <rect x={mx - 34} y={my - 15} width={68} height={14} rx={2} fill="#000" stroke={activeColor} strokeWidth={0.8} />
          <text x={mx} y={my - 5} textAnchor="middle" fill={activeColor} fontSize={8.5} fontFamily="IBM Plex Mono">
            {distBz.toFixed(1)} Bz
          </text>
        </g>
      );
    }
    return null;
  };

  const renderHatchDef = (id: string, pattern: HatchPatternType, color: string) => {
    switch (pattern) {
      case 'diag45':
        return (
          <pattern key={id} id={id} width={10} height={10} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1={0} y1={0} x2={0} y2={10} stroke={color} strokeWidth={1.5} />
          </pattern>
        );
      case 'diag135':
        return (
          <pattern key={id} id={id} width={10} height={10} patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
            <line x1={0} y1={0} x2={0} y2={10} stroke={color} strokeWidth={1.5} />
          </pattern>
        );
      case 'cross':
        return (
          <pattern key={id} id={id} width={10} height={10} patternUnits="userSpaceOnUse">
            <path d="M 10 0 L 0 0 0 10" fill="none" stroke={color} strokeWidth={1.2} />
          </pattern>
        );
      case 'horizontal':
        return (
          <pattern key={id} id={id} width={10} height={8} patternUnits="userSpaceOnUse">
            <line x1={0} y1={0} x2={10} y2={0} stroke={color} strokeWidth={1.4} />
          </pattern>
        );
      case 'vertical':
        return (
          <pattern key={id} id={id} width={8} height={10} patternUnits="userSpaceOnUse">
            <line x1={0} y1={0} x2={0} y2={10} stroke={color} strokeWidth={1.4} />
          </pattern>
        );
      case 'dots':
        return (
          <pattern key={id} id={id} width={10} height={10} patternUnits="userSpaceOnUse">
            <circle cx={2.5} cy={2.5} r={1.3} fill={color} />
            <circle cx={7.5} cy={7.5} r={1.3} fill={color} />
          </pattern>
        );
      case 'mesh':
        return (
          <pattern key={id} id={id} width={12} height={12} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <path d="M 12 0 L 0 0 0 12" fill="none" stroke={color} strokeWidth={1.2} />
          </pattern>
        );
      case 'solid':
        return null;
    }
  };

  // Selection box preview geometry
  const selBoxNode = boxSelect
    ? (() => {
        const b = normalizeBox(boxSelect.start, boxSelect.current);
        const w = b.maxX - b.minX;
        const h = b.maxY - b.minY;
        if (w < 2 && h < 2) return null;
        const isErase = boxSelect.mode === 'erase';
        const crossing = boxSelect.current.x < boxSelect.start.x;
        const stroke = isErase ? '#ef4444' : crossing ? '#22c55e' : '#38bdf8';
        const fill = isErase ? '#ef4444' : crossing ? '#22c55e' : '#38bdf8';
        return (
          <rect
            data-cad-overlay="true"
            x={b.minX}
            y={b.minY}
            width={w}
            height={h}
            fill={fill}
            fillOpacity={0.14}
            stroke={stroke}
            strokeWidth={1.4 / Math.max(0.35, zoom)}
            strokeDasharray={isErase || crossing ? `${6 / Math.max(0.35, zoom)} ${4 / Math.max(0.35, zoom)}` : undefined}
            pointerEvents="none"
          />
        );
      })()
    : null;

  return (
    <div
      ref={containerRef}
      onWheel={handleWheel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onDoubleClick={handleDoubleClick}
      onContextMenu={handleContextMenu}
      className={`relative flex-1 bg-black overflow-hidden select-none touch-none ${cursorClass}`}
    >
      <svg ref={svgRef} className="w-full h-full block">
        <defs>
          <pattern id="cad-grid-minor" width={PX_PER_BZ_DEPTH * 5} height={PX_PER_BZ_DEPTH * 5} patternUnits="userSpaceOnUse">
            <path d={`M ${PX_PER_BZ_DEPTH * 5} 0 L 0 0 0 ${PX_PER_BZ_DEPTH * 5}`} fill="none" stroke="#12161d" strokeWidth={0.6 / Math.max(0.5, zoom)} />
          </pattern>
          <pattern id="cad-grid-major" width={PX_PER_BZ_DEPTH * 25} height={PX_PER_BZ_DEPTH * 25} patternUnits="userSpaceOnUse">
            <rect width={PX_PER_BZ_DEPTH * 25} height={PX_PER_BZ_DEPTH * 25} fill="url(#cad-grid-minor)" />
            <path d={`M ${PX_PER_BZ_DEPTH * 25} 0 L 0 0 0 ${PX_PER_BZ_DEPTH * 25}`} fill="none" stroke="#1c232f" strokeWidth={1 / Math.max(0.5, zoom)} />
          </pattern>
          {hatchDefs.map((d) => renderHatchDef(d.id, d.pattern, d.color))}
        </defs>

        <g data-cad-viewport="true" transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
          {showGrid && (
            <rect
              data-cad-grid="true"
              x={-4000}
              y={-4000}
              width={layout.canvasWidth + 8000}
              height={layout.canvasHeight + 8000}
              fill="url(#cad-grid-major)"
            />
          )}

          {hasBodies && (
            <>
              <g>
                <text x={BLUEPRINT_ORIGIN_X} y={36} fill="#e2e8f0" fontSize={16} fontWeight={700}>
                  {plan.name.toUpperCase()} — {plan.season}
                </text>
                <text x={BLUEPRINT_ORIGIN_X} y={50} fill="#64748b" fontSize={9.5} fontFamily="IBM Plex Mono, monospace">
                  {plan.department} · {plan.vessel} · PESO EMBARQUE: {plan.shipmentWeightKg.toLocaleString('es-CL')} KG · FECHA: {plan.shipmentDate || '-'}
                </text>
              </g>

              <g>
                {(
                  [
                    {key: '2025-2023' as const, y: 295},
                    {key: '2022-2020' as const, y: 360},
                    {key: 'antiguo' as const, y: 425},
                  ] as const
                ).map((item) => {
                  const pal = ERA_PALETTES[item.key];
                  return (
                    <g key={item.key}>
                      <rect x={32} y={item.y} width={168} height={44} rx={2} fill={pal.fill} stroke={pal.stroke} strokeWidth={1.1} />
                      <text x={116} y={item.y + 26} textAnchor="middle" fill={pal.text} fontSize={9} fontWeight={600}>
                        {pal.label}
                      </text>
                    </g>
                  );
                })}
              </g>

              {showTables && (
                <g>
                  {(() => {
                    let ry = 60;
                    return TOP_TABLE_ROWS.map((row) => {
                      const y = ry;
                      ry += row.h;
                      return (
                        <g key={row.label}>
                          <rect x={32} y={y} width={BLUEPRINT_ORIGIN_X - 32} height={row.h} fill={row.isHeader ? '#0d1c33' : '#090d14'} stroke="#252e3c" strokeWidth={0.7} />
                          <text x={42} y={y + row.h * 0.68} fill={row.isHeader ? '#f1f5f9' : '#94a3b8'} fontSize={9} fontWeight={row.isHeader ? 600 : 400}>
                            {row.label}
                          </text>
                        </g>
                      );
                    });
                  })()}
                  {(() => {
                    let ry = botTableY;
                    return BOT_TABLE_ROWS.map((row) => {
                      const y = ry;
                      ry += row.h;
                      return (
                        <g key={row.label}>
                          <rect x={32} y={y} width={BLUEPRINT_ORIGIN_X - 32} height={row.h} fill="#090d14" stroke="#252e3c" strokeWidth={0.7} />
                          <text x={42} y={y + row.h * 0.68} fill="#94a3b8" fontSize={9}>
                            {row.label}
                          </text>
                        </g>
                      );
                    });
                  })()}
                </g>
              )}

              <g>
                <line x1={BLUEPRINT_ORIGIN_X - 18} y1={BLUEPRINT_ORIGIN_Y} x2={BLUEPRINT_ORIGIN_X - 18} y2={layout.maxBottomY} stroke="#f87171" strokeWidth={1.1} />
                <text x={BLUEPRINT_ORIGIN_X - 24} y={(BLUEPRINT_ORIGIN_Y + layout.maxBottomY) / 2} textAnchor="end" fill="#f87171" fontSize={10} fontWeight={600} fontFamily="IBM Plex Mono, monospace">
                  {layout.maxDepthBz}
                </text>
              </g>

              {layout.bodies.map(renderBody)}

              <g>
                <text x={layout.netRightX + 10} y={layout.bodies[layout.bodies.length - 1].bottomEndY + 4} fill="#f87171" fontSize={10} fontWeight={600} fontFamily="IBM Plex Mono, monospace">
                  {layout.bodies[layout.bodies.length - 1].body.depthEndBz}
                </text>
                <text x={layout.netRightX + 10} y={layout.maxBottomY + 24} fill="#f87171" fontSize={10} fontWeight={600} fontFamily="IBM Plex Mono, monospace">
                  {layout.maxDepthBz}
                </text>
                <text
                  transform={`translate(${layout.netRightX + 58}, ${(BLUEPRINT_ORIGIN_Y + layout.maxBottomY) / 2}) rotate(90)`}
                  textAnchor="middle"
                  fill="#f87171"
                  fontSize={22}
                  fontWeight={700}
                  letterSpacing={10}
                >
                  {plan.planCode}
                </text>
              </g>
            </>
          )}

          {/* Origin crosshair for blank drawings */}
          {!hasBodies && showGrid && (
            <g data-cad-grid="true" pointerEvents="none">
              <line x1={-36} y1={0} x2={36} y2={0} stroke="#ef4444" strokeWidth={1.1 / Math.max(0.4, zoom)} strokeOpacity={0.7} />
              <line x1={0} y1={-36} x2={0} y2={36} stroke="#22c55e" strokeWidth={1.1 / Math.max(0.4, zoom)} strokeOpacity={0.7} />
              <text x={6} y={-6} fill="#64748b" fontSize={9 / Math.max(0.5, zoom)} fontFamily="IBM Plex Mono, monospace">
                0,0
              </text>
            </g>
          )}

          {plan.entities.map(renderEntity)}
          {renderDraftPreview()}
          {selBoxNode}

          {activeSnap &&
            snapEnabled &&
            activeTool !== 'pan' &&
            !boxSelect &&
            renderOsnapMarker(activeSnap, zoom)}
        </g>
      </svg>

      {!hasBodies && plan.entities.length === 0 && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="text-center space-y-1.5 opacity-65">
            <div className="text-sm font-medium text-neutral-300">Lienzo limpio listo para dibujar</div>
            <div className="text-xs text-neutral-500">
              Usa las herramientas superiores o abre <span className="text-sky-400">Archivo → Plantilla: PAM Vichuquén II</span> para ver el ejemplo
            </div>
          </div>
        </div>
      )}

      {draftPoints.length > 0 && (activeTool === 'line' || activeTool === 'polyline') && (
        <div className="absolute top-3 left-3 px-3 py-1.5 rounded bg-[#070b12]/95 border border-emerald-400/40 text-[11px] font-mono text-neutral-200 flex items-center gap-2.5 print:hidden pointer-events-none">
          <span className="text-emerald-400 font-semibold">
            {activeTool === 'line' ? 'LÍNEA' : 'POLILÍNEA'}
          </span>
          <span className="text-neutral-400">
            Clic: siguiente punto · Escribe número + Enter: largo (Bz) ·{' '}
            {activeTool === 'polyline' && 'C: cerrar · '}U/Retroceso: deshacer · Clic der. / Esc: finalizar
          </span>
        </div>
      )}

      {measureResult && (
        <div className="absolute top-3 left-3 px-3 py-1.5 rounded bg-[#0c1420] border border-sky-400/50 text-xs font-mono text-sky-200 flex items-center gap-3 print:hidden">
          <span>
            Distancia: <strong className="text-white">{measureResult.bz.toFixed(2)} Bz</strong> ({measureResult.m.toFixed(2)} m)
          </span>
          <button
            onClick={() => setMeasureResult(null)}
            className="text-neutral-400 hover:text-white cursor-pointer"
          >
            ×
          </button>
        </div>
      )}

      {dialogMode && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/70 p-4 print:hidden">
          <form onSubmit={handleDialogSubmit} className="w-full max-w-sm bg-[#0d1117] border border-[#2a3444] rounded-md p-4 space-y-3 shadow-2xl">
            <h4 className="text-xs font-semibold text-neutral-100">
              {dialogMode === 'text' && 'Crear texto / nota editable'}
              {dialogMode === 'leader' && 'Crear directriz con flecha'}
              {dialogMode === 'table' && 'Crear tabla técnica (filas separadas por |)'}
            </h4>

            <div>
              <label className="block text-[10.5px] text-neutral-400 mb-1">Contenido</label>
              <input
                type="text"
                autoFocus
                value={dialogText}
                onChange={(e) => setDialogText(e.target.value)}
                placeholder={
                  dialogMode === 'table'
                    ? 'Título | Paño TSN | 20 unid.'
                    : 'Ej: Reemplazar paño 14'
                }
                className="w-full px-2.5 py-1.5 text-xs bg-black border border-[#2a3444] rounded text-neutral-100 focus:border-sky-400 outline-none"
              />
            </div>

            {/* Color, Line Weight & Line Style for annotations */}
            <div className="grid grid-cols-2 gap-2">
              <div className="col-span-2">
                <label className="block text-[10.5px] text-neutral-400 mb-1">Color (código ACI / HEX)</label>
                <ColorPalettePicker
                  value={activeColor}
                  onChange={(c) => onColorChange?.(c)}
                  compact
                  fullWidth
                />
              </div>
              <div>
                <label className="block text-[10.5px] text-neutral-400 mb-1">Espesor línea</label>
                <select
                  value={activeLineWeight}
                  onChange={(e) => onLineWeightChange?.(Number(e.target.value))}
                  className="w-full h-7 px-1.5 text-[11px] bg-black border border-[#2a3444] rounded text-neutral-100 font-mono outline-none"
                >
                  {LINE_WEIGHTS.map((w) => (
                    <option key={w} value={w}>{w.toFixed(1)} px</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10.5px] text-neutral-400 mb-1">Tipo de línea</label>
                <select
                  value={activeLineStyle}
                  onChange={(e) => onLineStyleChange?.(e.target.value as LineStyleType)}
                  className="w-full h-7 px-1.5 text-[11px] bg-black border border-[#2a3444] rounded text-neutral-100 outline-none"
                >
                  {LINE_STYLES.map((s) => (
                    <option key={s.id} value={s.id}>{s.label}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Text formatting options */}
            <div className="pt-2 border-t border-[#1e2736] space-y-2">
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="block text-[10.5px] text-neutral-400 mb-1">Tipo de fuente</label>
                  <select
                    value={dialogFontFamily}
                    onChange={(e) => setDialogFontFamily(e.target.value)}
                    className="w-full h-7 px-1.5 text-[11px] bg-black border border-[#2a3444] rounded text-neutral-100 outline-none"
                  >
                    {CAD_FONT_FAMILIES.map((f) => (
                      <option key={f.id} value={f.id}>{f.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10.5px] text-neutral-400 mb-1">Tamaño</label>
                  <input
                    type="number"
                    min={7}
                    max={72}
                    value={dialogFontSize}
                    onChange={(e) => setDialogFontSize(Math.max(7, Number(e.target.value) || 14))}
                    className="w-full h-7 px-2 text-[11px] bg-black border border-[#2a3444] rounded text-neutral-100 font-mono outline-none"
                  />
                </div>
              </div>

              {dialogMode !== 'table' && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setDialogBold((b) => !b)}
                    className={`px-2 py-1 rounded text-[11px] font-bold border cursor-pointer ${dialogBold ? 'bg-sky-500/20 text-sky-300 border-sky-400/50' : 'bg-black text-neutral-400 border-[#2a3444]'}`}
                  >
                    N
                  </button>
                  <button
                    type="button"
                    onClick={() => setDialogItalic((it) => !it)}
                    className={`px-2 py-1 rounded text-[11px] italic border cursor-pointer ${dialogItalic ? 'bg-sky-500/20 text-sky-300 border-sky-400/50' : 'bg-black text-neutral-400 border-[#2a3444]'}`}
                  >
                    K
                  </button>
                  <select
                    value={dialogDecoration}
                    onChange={(e) => setDialogDecoration(e.target.value as TextDecorationMode)}
                    className="flex-1 h-7 px-1.5 text-[11px] bg-black border border-[#2a3444] rounded text-neutral-100 outline-none"
                  >
                    <option value="none">Sin subrayado</option>
                    <option value="underline">Subrayado abajo</option>
                    <option value="overline">Subrayado arriba</option>
                    <option value="both">Subrayado arriba y abajo</option>
                  </select>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setDialogMode(null)} className="px-3 py-1.5 text-xs text-neutral-400 hover:text-neutral-100 cursor-pointer">
                Cancelar
              </button>
              <button type="submit" className="px-3.5 py-1.5 text-xs font-semibold bg-sky-400 text-neutral-950 rounded hover:bg-sky-300 cursor-pointer">
                Colocar
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
