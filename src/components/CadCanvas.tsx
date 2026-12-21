import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ERA_PALETTES,
  FATHOM_TO_METERS,
  getStrokeDash,
  type BlockKind,
  type CadEntity,
  type CadLayer,
  type CadTool,
  type LineStyleType,
  type NetPlan,
  type Point2D,
} from '../types/net';
import {
  BLUEPRINT_ORIGIN_X,
  BLUEPRINT_ORIGIN_Y,
  PX_PER_BZ_DEPTH,
  computePlanLayout,
  lerpBottomY,
  type ComputedBodyLayout,
} from '../utils/layout';

interface CadCanvasProps {
  plan: NetPlan;
  layers: CadLayer[];
  activeLayerId: string;
  activeTool: CadTool;
  activeColor: string;
  activeLineWeight: number;
  activeLineStyle: LineStyleType;
  selectedBlockKind: BlockKind;
  selectedBodyId: string | null;
  selectedEntityId: string | null;
  showGrid: boolean;
  orthoMode: boolean;
  snapEnabled: boolean;
  showTables: boolean;
  zoom: number;
  pan: Point2D;
  onChangeZoom: (z: number) => void;
  onChangePan: (p: Point2D) => void;
  onCursorMove: (world: Point2D) => void;
  onSelectBody: (id: string | null) => void;
  onSelectEntity: (id: string | null) => void;
  onAddEntity: (entity: CadEntity) => void;
  onUpdateEntity: (id: string, patch: Partial<CadEntity>) => void;
  onDeleteEntity: (id: string) => void;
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

export const CadCanvas: React.FC<CadCanvasProps> = ({
  plan,
  layers,
  activeLayerId,
  activeTool,
  activeColor,
  activeLineWeight,
  activeLineStyle,
  selectedBlockKind,
  selectedBodyId,
  selectedEntityId,
  showGrid,
  orthoMode,
  snapEnabled,
  showTables,
  zoom,
  pan,
  onChangeZoom,
  onChangePan,
  onCursorMove,
  onSelectBody,
  onSelectEntity,
  onAddEntity,
  onUpdateEntity,
  onDeleteEntity,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [spacePressed, setSpacePressed] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef<{mx: number; my: number; px: number; py: number} | null>(null);

  const [draftPoints, setDraftPoints] = useState<Point2D[]>([]);
  const [pointerWorld, setPointerWorld] = useState<Point2D>({x: 0, y: 0});
  const [snapPoint, setSnapPoint] = useState<Point2D | null>(null);
  const [measureResult, setMeasureResult] = useState<{bz: number; m: number} | null>(null);

  // Inline modal dialog for text, leader, and table creation (no window.prompt)
  const [dialogMode, setDialogMode] = useState<'text' | 'leader' | 'table' | null>(null);
  const [dialogPoints, setDialogPoints] = useState<Point2D[]>([]);
  const [dialogText, setDialogText] = useState('');

  const layout = useMemo(() => computePlanLayout(plan), [plan]);

  const layerMap = useMemo(() => {
    const m = new Map<string, CadLayer>();
    for (const l of layers) m.set(l.id, l);
    return m;
  }, [layers]);

  const snapVertices = useMemo(() => {
    const pts: Point2D[] = [];
    for (const cb of layout.bodies) {
      pts.push(
        {x: cb.x, y: cb.topY},
        {x: cb.x + cb.width, y: cb.topY},
        {x: cb.x, y: cb.bottomStartY},
        {x: cb.x + cb.width, y: cb.bottomEndY},
        {x: cb.x + cb.width / 2, y: cb.topY}
      );
    }
    return pts;
  }, [layout]);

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
    (raw: Point2D, anchor?: Point2D): {point: Point2D; snapped: Point2D | null} => {
      let target = raw;
      let snapped: Point2D | null = null;
      if (snapEnabled) {
        const threshold = 10 / zoom;
        let bestDist = threshold;
        for (const v of snapVertices) {
          const d = Math.hypot(raw.x - v.x, raw.y - v.y);
          if (d < bestDist) {
            bestDist = d;
            target = v;
            snapped = v;
          }
        }
        if (!snapped) {
          const gridStep = PX_PER_BZ_DEPTH * 5;
          const gx = Math.round(raw.x / gridStep) * gridStep;
          const gy = Math.round(raw.y / gridStep) * gridStep;
          if (Math.hypot(raw.x - gx, raw.y - gy) < threshold * 0.8) {
            target = {x: gx, y: gy};
          }
        }
      }
      if (orthoMode && anchor) {
        if (Math.abs(target.x - anchor.x) >= Math.abs(target.y - anchor.y)) {
          target = {x: target.x, y: anchor.y};
        } else {
          target = {x: anchor.x, y: target.y};
        }
      }
      return {point: target, snapped};
    },
    [snapEnabled, snapVertices, orthoMode, zoom]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (e.code === 'Space') setSpacePressed(true);
      else if (e.key === 'Escape') {
        setDraftPoints([]);
        setDialogMode(null);
        setMeasureResult(null);
      } else if (e.key === 'Enter' && activeTool === 'polyline' && draftPoints.length >= 2) {
        onAddEntity({
          id: `ent-${Date.now()}`,
          type: 'polyline',
          color: activeColor,
          strokeWidth: activeLineWeight,
          lineStyle: activeLineStyle,
          layer: activeLayerId,
          points: draftPoints,
        });
        setDraftPoints([]);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [activeTool, draftPoints, activeColor, activeLineWeight, activeLineStyle, activeLayerId, onAddEntity]);

  useEffect(() => {
    setDraftPoints([]);
    setMeasureResult(null);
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

    // Move / Copy selected entity directly to clicked destination
    if ((activeTool === 'move' || activeTool === 'copy') && selectedEntityId) {
      const ent = plan.entities.find((item) => item.id === selectedEntityId);
      if (ent && ent.points.length > 0) {
        const layer = layerMap.get(ent.layer);
        if (layer?.locked && activeTool === 'move') return;
        const orig = getEntityAnchor(ent);
        const dx = point.x - orig.x;
        const dy = point.y - orig.y;
        const movedPts = ent.points.map((p) => ({x: p.x + dx, y: p.y + dy}));
        if (activeTool === 'move') {
          onUpdateEntity(ent.id, {points: movedPts});
        } else {
          onAddEntity({
            ...JSON.parse(JSON.stringify(ent)),
            id: `ent-${Date.now()}`,
            points: movedPts,
          });
        }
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
        layer: activeLayerId,
        points: [point],
        rotation: 0,
      });
      return;
    }

    if (activeTool === 'line') {
      if (draftPoints.length === 0) setDraftPoints([point]);
      else {
        onAddEntity({
          id: `ent-${Date.now()}`,
          type: 'line',
          color: activeColor,
          strokeWidth: activeLineWeight,
          lineStyle: activeLineStyle,
          layer: activeLayerId,
          points: [draftPoints[0], point],
        });
        setDraftPoints([]);
      }
    } else if (activeTool === 'polyline') {
      setDraftPoints((prev) => [...prev, point]);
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
          color: activeColor === '#f1f5f9' ? '#38bdf8' : activeColor,
          strokeWidth: activeLineWeight,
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

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isPanning && panStartRef.current) {
      onChangePan({
        x: panStartRef.current.px + (e.clientX - panStartRef.current.mx),
        y: panStartRef.current.py + (e.clientY - panStartRef.current.my),
      });
      return;
    }
    const raw = toWorld(e.clientX, e.clientY);
    const anchor = draftPoints.length > 0 ? draftPoints[draftPoints.length - 1] : undefined;
    const {point, snapped} = applySnapAndOrtho(raw, anchor);
    setPointerWorld(point);
    setSnapPoint(snapped);
    onCursorMove(point);
  };

  const handlePointerUp = () => {
    setIsPanning(false);
    panStartRef.current = null;
  };

  const handleDoubleClick = () => {
    if (activeTool === 'polyline' && draftPoints.length >= 2) {
      onAddEntity({
        id: `ent-${Date.now()}`,
        type: 'polyline',
        color: activeColor,
        strokeWidth: activeLineWeight,
        lineStyle: activeLineStyle,
        layer: activeLayerId,
        points: draftPoints,
      });
      setDraftPoints([]);
    }
  };

  const handleDialogSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (dialogMode === 'text' && dialogText.trim() && dialogPoints[0]) {
      onAddEntity({
        id: `ent-${Date.now()}`,
        type: 'text',
        color: activeColor,
        strokeWidth: 1,
        layer: activeLayerId,
        points: [dialogPoints[0]],
        text: dialogText.trim(),
        fontSize: 13,
      });
    } else if (dialogMode === 'leader' && dialogText.trim() && dialogPoints.length >= 2) {
      onAddEntity({
        id: `ent-${Date.now()}`,
        type: 'leader',
        color: activeColor,
        strokeWidth: activeLineWeight,
        layer: activeLayerId,
        points: [dialogPoints[0], dialogPoints[1]],
        text: dialogText.trim(),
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
        strokeWidth: 1,
        layer: activeLayerId,
        points: [dialogPoints[0]],
        text: rows[0] || 'Cuadro técnico',
        tableRows: rows.length > 0 ? rows : ['Cuadro técnico', 'Sin detalle'],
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
      : activeTool === 'select'
        ? 'cursor-default'
        : 'cursor-crosshair';

  const botTableY = layout.maxBottomY + 42;

  const renderBody = (cb: ComputedBodyLayout) => {
    const b = cb.body;
    const pal = ERA_PALETTES[b.era];
    const isSelected = selectedBodyId === b.id;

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
          if (activeTool !== 'select') return;
          e.stopPropagation();
          onSelectEntity(null);
          onSelectBody(b.id);
        }}
        className={activeTool === 'select' ? 'cursor-pointer' : ''}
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
          <g pointerEvents="none">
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

    const isSelected = selectedEntityId === ent.id;
    const strokeColor = isSelected ? '#ffffff' : ent.color;
    const dash = getStrokeDash(ent);
    const anchor = getEntityAnchor(ent);
    const rotationTransform = ent.rotation
      ? `rotate(${ent.rotation} ${anchor.x} ${anchor.y})`
      : undefined;

    const commonHandlers = {
      onClick: (e: React.MouseEvent) => {
        if (layer?.locked && activeTool === 'erase') return;
        if (activeTool === 'erase') {
          e.stopPropagation();
          onDeleteEntity(ent.id);
        } else if (activeTool === 'select' || activeTool === 'move' || activeTool === 'copy') {
          e.stopPropagation();
          onSelectBody(null);
          onSelectEntity(ent.id);
        }
      },
      className:
        activeTool === 'erase' || activeTool === 'select' || activeTool === 'move' || activeTool === 'copy'
          ? 'cursor-pointer'
          : '',
    };

    const wrap = (content: React.ReactNode) => (
      <g key={ent.id} transform={rotationTransform} {...commonHandlers}>
        {content}
        {isSelected && (
          <circle cx={anchor.x} cy={anchor.y} r={4} fill="#000" stroke="#38bdf8" strokeWidth={1.5} pointerEvents="none" />
        )}
      </g>
    );

    if (ent.type === 'line' && ent.points.length >= 2) {
      return wrap(
        <>
          <line x1={ent.points[0].x} y1={ent.points[0].y} x2={ent.points[1].x} y2={ent.points[1].y} stroke="transparent" strokeWidth={10} />
          <line x1={ent.points[0].x} y1={ent.points[0].y} x2={ent.points[1].x} y2={ent.points[1].y} stroke={strokeColor} strokeWidth={ent.strokeWidth} strokeDasharray={dash} />
        </>
      );
    }

    if (ent.type === 'polyline' && ent.points.length >= 2) {
      const pts = ent.points.map((p) => `${p.x},${p.y}`).join(' ');
      return wrap(
        <>
          <polyline points={pts} fill="none" stroke="transparent" strokeWidth={10} />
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
          <path d={`M ${p1.x} ${p1.y} Q ${ctrl.x} ${ctrl.y} ${p2.x} ${p2.y}`} fill="none" stroke="transparent" strokeWidth={10} />
          <path d={`M ${p1.x} ${p1.y} Q ${ctrl.x} ${ctrl.y} ${p2.x} ${p2.y}`} fill="none" stroke={strokeColor} strokeWidth={ent.strokeWidth} strokeDasharray={dash} />
        </>
      );
    }

    if ((ent.type === 'rect' || ent.type === 'hatch') && ent.points.length >= 2) {
      const x = Math.min(ent.points[0].x, ent.points[1].x);
      const y = Math.min(ent.points[0].y, ent.points[1].y);
      const w = Math.abs(ent.points[1].x - ent.points[0].x);
      const h = Math.abs(ent.points[1].y - ent.points[0].y);
      return wrap(
        <rect
          x={x}
          y={y}
          width={w}
          height={h}
          rx={ent.cornerRadius ?? 0}
          fill={ent.type === 'hatch' ? 'url(#cad-hatch)' : ent.color}
          fillOpacity={ent.type === 'hatch' ? 0.6 : 0.12}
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
          <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke={strokeColor} strokeWidth={ent.strokeWidth} />
          <circle cx={p1.x} cy={p1.y} r={3} fill={strokeColor} />
          <circle cx={p2.x} cy={p2.y} r={3} fill={strokeColor} />
          <rect x={mx - 28} y={my - 15} width={56} height={14} rx={2} fill="#000000" stroke={strokeColor} strokeWidth={0.8} />
          <text x={mx} y={my - 5} textAnchor="middle" fill={strokeColor} fontSize={9} fontWeight={600} fontFamily="IBM Plex Mono, monospace">
            {label}
          </text>
        </>
      );
    }

    if (ent.type === 'leader' && ent.points.length >= 2) {
      const [tip, end] = ent.points;
      const ang = Math.atan2(tip.y - end.y, tip.x - end.x);
      const ax1 = tip.x - 8 * Math.cos(ang - 0.4);
      const ay1 = tip.y - 8 * Math.sin(ang - 0.4);
      const ax2 = tip.x - 8 * Math.cos(ang + 0.4);
      const ay2 = tip.y - 8 * Math.sin(ang + 0.4);
      return wrap(
        <>
          <line x1={tip.x} y1={tip.y} x2={end.x} y2={end.y} stroke={strokeColor} strokeWidth={ent.strokeWidth} />
          <polygon points={`${tip.x},${tip.y} ${ax1},${ay1} ${ax2},${ay2}`} fill={strokeColor} />
          <line x1={end.x} y1={end.y} x2={end.x + 18} y2={end.y} stroke={strokeColor} strokeWidth={ent.strokeWidth} />
          <text x={end.x + 22} y={end.y + 4} fill={strokeColor} fontSize={10.5} fontWeight={600}>
            {ent.text}
          </text>
        </>
      );
    }

    if (ent.type === 'table' && ent.points.length >= 1) {
      const rows = ent.tableRows ?? [ent.text || 'Nota'];
      const p = ent.points[0];
      const w = 136;
      const rh = 18;
      return wrap(
        <>
          <rect x={p.x} y={p.y} width={w} height={rows.length * rh} fill="#0a0e14" stroke={strokeColor} strokeWidth={1.1} />
          {rows.map((r, i) => (
            <g key={i}>
              {i > 0 && <line x1={p.x} y1={p.y + i * rh} x2={p.x + w} y2={p.y + i * rh} stroke={strokeColor} strokeOpacity={0.5} strokeWidth={0.6} />}
              <text x={p.x + 6} y={p.y + i * rh + 12} fill={i === 0 ? strokeColor : '#e5e7eb'} fontSize={8.5} fontWeight={i === 0 ? 700 : 400} fontFamily="IBM Plex Mono, monospace">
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
      return wrap(
        <text x={ent.points[0].x} y={ent.points[0].y} fill={strokeColor} fontSize={ent.fontSize ?? 13} fontWeight={600}>
          {ent.text}
        </text>
      );
    }

    return null;
  };

  const renderDraftPreview = () => {
    if (draftPoints.length === 0) return null;
    const first = draftPoints[0];
    const last = draftPoints[draftPoints.length - 1];

    if (activeTool === 'line' || activeTool === 'leader') {
      return <line x1={last.x} y1={last.y} x2={pointerWorld.x} y2={pointerWorld.y} stroke={activeColor} strokeWidth={1.5} strokeDasharray="4 4" />;
    }
    if (activeTool === 'polyline') {
      return <polyline points={[...draftPoints, pointerWorld].map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke={activeColor} strokeWidth={1.5} strokeDasharray="4 4" />;
    }
    if (activeTool === 'circle') {
      const r = Math.hypot(pointerWorld.x - first.x, pointerWorld.y - first.y);
      return <circle cx={first.x} cy={first.y} r={r} fill="none" stroke={activeColor} strokeWidth={1.4} strokeDasharray="4 4" />;
    }
    if (activeTool === 'polygon') {
      return <polygon points={regularPolygonPoints(first, pointerWorld, 6)} fill="none" stroke={activeColor} strokeWidth={1.4} strokeDasharray="4 4" />;
    }
    if (activeTool === 'ellipse') {
      const cx = (first.x + pointerWorld.x) / 2;
      const cy = (first.y + pointerWorld.y) / 2;
      return <ellipse cx={cx} cy={cy} rx={Math.abs(pointerWorld.x - first.x) / 2} ry={Math.abs(pointerWorld.y - first.y) / 2} fill="none" stroke={activeColor} strokeWidth={1.4} strokeDasharray="4 4" />;
    }
    if (activeTool === 'arc') {
      if (draftPoints.length === 1) {
        return <line x1={first.x} y1={first.y} x2={pointerWorld.x} y2={pointerWorld.y} stroke={activeColor} strokeWidth={1.4} strokeDasharray="4 4" />;
      }
      return <path d={`M ${draftPoints[0].x} ${draftPoints[0].y} Q ${pointerWorld.x} ${pointerWorld.y} ${draftPoints[1].x} ${draftPoints[1].y}`} fill="none" stroke={activeColor} strokeWidth={1.4} strokeDasharray="4 4" />;
    }
    if (activeTool === 'rect' || activeTool === 'hatch') {
      const x = Math.min(first.x, pointerWorld.x);
      const y = Math.min(first.y, pointerWorld.y);
      return <rect x={x} y={y} width={Math.abs(pointerWorld.x - first.x)} height={Math.abs(pointerWorld.y - first.y)} fill={activeColor} fillOpacity={0.1} stroke={activeColor} strokeWidth={1.4} strokeDasharray="4 4" />;
    }
    if (activeTool === 'dimension' || activeTool === 'measure') {
      const distBz = Math.hypot(pointerWorld.x - first.x, pointerWorld.y - first.y) / PX_PER_BZ_DEPTH;
      const mx = (first.x + pointerWorld.x) / 2;
      const my = (first.y + pointerWorld.y) / 2;
      return (
        <g pointerEvents="none">
          <line x1={first.x} y1={first.y} x2={pointerWorld.x} y2={pointerWorld.y} stroke="#38bdf8" strokeWidth={1.3} strokeDasharray="3 3" />
          <rect x={mx - 34} y={my - 15} width={68} height={14} rx={2} fill="#000" stroke="#38bdf8" strokeWidth={0.8} />
          <text x={mx} y={my - 5} textAnchor="middle" fill="#7dd3fc" fontSize={8.5} fontFamily="IBM Plex Mono">
            {distBz.toFixed(1)} Bz
          </text>
        </g>
      );
    }
    return null;
  };

  return (
    <div
      ref={containerRef}
      onWheel={handleWheel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onDoubleClick={handleDoubleClick}
      onClick={() => {
        if (activeTool === 'select') onSelectEntity(null);
      }}
      className={`relative flex-1 bg-black overflow-hidden select-none touch-none ${cursorClass}`}
    >
      <svg className="w-full h-full block">
        <defs>
          <pattern id="cad-grid-minor" width={PX_PER_BZ_DEPTH * 5} height={PX_PER_BZ_DEPTH * 5} patternUnits="userSpaceOnUse">
            <path d={`M ${PX_PER_BZ_DEPTH * 5} 0 L 0 0 0 ${PX_PER_BZ_DEPTH * 5}`} fill="none" stroke="#12161d" strokeWidth={0.6 / Math.max(0.5, zoom)} />
          </pattern>
          <pattern id="cad-grid-major" width={PX_PER_BZ_DEPTH * 25} height={PX_PER_BZ_DEPTH * 25} patternUnits="userSpaceOnUse">
            <rect width={PX_PER_BZ_DEPTH * 25} height={PX_PER_BZ_DEPTH * 25} fill="url(#cad-grid-minor)" />
            <path d={`M ${PX_PER_BZ_DEPTH * 25} 0 L 0 0 0 ${PX_PER_BZ_DEPTH * 25}`} fill="none" stroke="#1c232f" strokeWidth={1 / Math.max(0.5, zoom)} />
          </pattern>
          <pattern id="cad-hatch" width={8} height={8} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1={0} y1={0} x2={0} y2={8} stroke="#38bdf8" strokeWidth={1.6} />
          </pattern>
        </defs>

        <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
          {showGrid && (
            <rect x={-2000} y={-2000} width={layout.canvasWidth + 4000} height={layout.canvasHeight + 4000} fill="url(#cad-grid-major)" />
          )}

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

          {layout.bodies.length > 0 && (
            <g>
              <line x1={BLUEPRINT_ORIGIN_X - 18} y1={BLUEPRINT_ORIGIN_Y} x2={BLUEPRINT_ORIGIN_X - 18} y2={layout.maxBottomY} stroke="#f87171" strokeWidth={1.1} />
              <text x={BLUEPRINT_ORIGIN_X - 24} y={(BLUEPRINT_ORIGIN_Y + layout.maxBottomY) / 2} textAnchor="end" fill="#f87171" fontSize={10} fontWeight={600} fontFamily="IBM Plex Mono, monospace">
                {layout.maxDepthBz}
              </text>
            </g>
          )}

          {layout.bodies.map(renderBody)}

          {layout.bodies.length > 0 && (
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
          )}

          {plan.entities.map(renderEntity)}
          {renderDraftPreview()}

          {snapPoint && activeTool !== 'select' && activeTool !== 'pan' && (
            <rect x={snapPoint.x - 5} y={snapPoint.y - 5} width={10} height={10} fill="none" stroke="#38bdf8" strokeWidth={1.6} pointerEvents="none" />
          )}
        </g>
      </svg>

      {measureResult && (
        <div className="absolute top-3 left-3 px-3 py-1.5 rounded bg-[#0c1420] border border-sky-400/50 text-xs font-mono text-sky-200 flex items-center gap-3">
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
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/65 p-4">
          <form onSubmit={handleDialogSubmit} className="w-full max-w-xs bg-[#0d1117] border border-[#2a3444] rounded-md p-4">
            <label className="block text-xs font-medium text-neutral-200 mb-2">
              {dialogMode === 'text' && 'Texto / Nota en el plano'}
              {dialogMode === 'leader' && 'Texto de directriz (con flecha)'}
              {dialogMode === 'table' && 'Filas de la tabla (separadas por |)'}
            </label>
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
            <div className="flex justify-end gap-2 mt-3">
              <button type="button" onClick={() => setDialogMode(null)} className="px-3 py-1 text-xs text-neutral-400 hover:text-neutral-100 cursor-pointer">
                Cancelar
              </button>
              <button type="submit" className="px-3 py-1 text-xs font-semibold bg-sky-400 text-neutral-950 rounded hover:bg-sky-300 cursor-pointer">
                Colocar
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
