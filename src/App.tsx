import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Loader2} from 'lucide-react';
import {AboutModal} from './components/AboutModal';
import {AutoCadRibbon, type RibbonModifyAction} from './components/AutoCadRibbon';
import {BodyInspector} from './components/BodyInspector';
import {Cad3DWorkspace} from './components/Cad3DWorkspace';
import {CadCanvas, type LiveMeasureInfo} from './components/CadCanvas';
import {CadSettingsModal} from './components/CadSettingsModal';
import type {ContextMenuAction} from './components/CanvasContextMenu';
import {CommandLine, type CommandEntry} from './components/CommandLine';
import {DrawingTabsBar} from './components/DrawingTabsBar';
import {HistoryView} from './components/HistoryView';
import {LoginScreen} from './components/LoginScreen';
import {MaterialsView} from './components/MaterialsView';
import {PlansView} from './components/PlansView';
import {PlotModal} from './components/PlotModal';
import {LayersManagerModal, QuickCalcModal} from './components/QuickToolsModal';
import {StatusBar} from './components/StatusBar';
import {TopBar, type WorkspaceView} from './components/TopBar';
import {TutorialModal} from './components/TutorialModal';
import {UsersView} from './components/UsersView';
import {useAuth} from './contexts/AuthContext';
import {
  createBlankPlan,
  createEmptyDrawing,
  createNewBodyTemplate,
  createVichuquenTemplate,
} from './data/defaultPlans';
import {useOnlineStatus} from './hooks/useOnlineStatus';
import {usePlansStorage} from './hooks/usePlansStorage';
import type {Cad3DObject} from './types/cad3d';
import {
  DEFAULT_LAYERS,
  DEFAULT_OSNAP_SETTINGS,
  isNetPlan,
  type BlockKind,
  type CadEntity,
  type CadLayer,
  type CadLayout,
  type CadTool,
  type HatchPatternType,
  type IsoPlane,
  type LineStyleType,
  type MeasureUnit,
  type NetBody,
  type OsnapMode,
  type OsnapSettings,
  type Point2D,
} from './types/net';
import {measureEntity} from './utils/cadGeometry';
import {explodeEntity} from './utils/cadModify';
import {exportSvgToRaster, type RasterExportMode} from './utils/imageExport';
import {computePlanLayout} from './utils/layout';
import {calculateBillOfMaterials} from './utils/materials';
import {convertBodiesToEditableEntities} from './utils/netToEntities';
import {exportPlanToPDF} from './utils/pdfExport';
import {exportPlanToDXF} from './utils/dxfExport';
import {importDwgOrDxfToPlan, type DwgImportProgress} from './utils/dwgImport';
import {importPdfToPlan} from './utils/pdfImport';
import {computeDimensionGeometry, formatDimensionLabel} from './utils/dimGeometry';
import {printPlanWithPlotSettings} from './utils/plotPrint';
import {UNIT_SHORT, formatArea, formatLength, getMetersPerPx, unitToPx} from './utils/units';
import {
  loadCadSettings,
  saveCadSettings,
  type CadSettings,
} from './types/cadSettings';
import type {PlotSettings} from './types/plot';

export default function App() {
  const {user, authReady, isAdmin, canEdit, isViewer, recordAuditEvent} = useAuth();
  const isOnline = useOnlineStatus();
  const {
    plans,
    activePlan,
    activePlanId,
    canUndo,
    canRedo,
    selectPlan,
    updateActivePlan,
    undo,
    redo,
    addPlan,
    duplicatePlan,
    deletePlan,
    saveNow,
    resetToDefault,
    exportPlanJson,
    importPlanJson,
  } = usePlansStorage();

  const [activeView, setActiveView] = useState<WorkspaceView>('canvas');
  const [activeTool, setActiveTool] = useState<CadTool>('select');
  const [activeColor, setActiveColor] = useState('#38bdf8');
  const [activeLineWeight, setActiveLineWeight] = useState(1.5);
  const [activeLineStyle, setActiveLineStyle] = useState<LineStyleType>('solid');
  const [activeHatchPattern, setActiveHatchPattern] = useState<HatchPatternType>('diag45');
  const [selectedBlockKind, setSelectedBlockKind] = useState<BlockKind>('flotador');
  const [activeLayerId, setActiveLayerId] = useState<string>('Anotaciones');
  const [clipboardEntities, setClipboardEntities] = useState<CadEntity[]>([]);
  const [showLayersModal, setShowLayersModal] = useState(false);
  const [showCalcModal, setShowCalcModal] = useState(false);
  const [showPlotModal, setShowPlotModal] = useState(false);
  const [showAboutModal, setShowAboutModal] = useState(false);
  const [showTutorialModal, setShowTutorialModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [cadSettings, setCadSettings] = useState<CadSettings>(() => loadCadSettings());
  const [lastTool, setLastTool] = useState<CadTool | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [dwgProgress, setDwgProgress] = useState<DwgImportProgress | null>(null);
  const [dwgError, setDwgError] = useState<string | null>(null);
  const [cmdHistory, setCmdHistory] = useState<CommandEntry[]>([
    {
      id: 1,
      text: 'RedCAD listo — escribe un comando (ej: L, PL, C, EQ, DI, LI, LA, PLOT) o usa Ctrl+1 / F2.',
      kind: 'info',
      timestamp: new Date().toLocaleTimeString('es-CL', {hour12: false}),
    },
  ]);
  const [cmdExpanded, setCmdExpanded] = useState(false);
  const cmdInputRef = useRef<HTMLInputElement | null>(null);
  const lastCoordPtRef = useRef<Point2D>({x: 0, y: 0});
  const cmdSeqRef = useRef(2);

  const logCmd = useCallback((text: string, kind: 'cmd' | 'info' | 'error' = 'info') => {
    const entry: CommandEntry = {
      id: cmdSeqRef.current++,
      text,
      kind,
      timestamp: new Date().toLocaleTimeString('es-CL', {hour12: false}),
    };
    setCmdHistory((prev) => [...prev.slice(-119), entry]);
  }, []);

  const [selectedBodyIds, setSelectedBodyIds] = useState<string[]>([]);
  const selectedBodyId = selectedBodyIds[0] ?? null;
  const setSelectedBodyId = useCallback((id: string | null) => {
    setSelectedBodyIds(id ? [id] : []);
  }, []);
  const [selectedEntityIds, setSelectedEntityIds] = useState<string[]>([]);
  const [inspectorCollapsed, setInspectorCollapsed] = useState(false);

  const [showGrid, setShowGrid] = useState(true);
  const [orthoMode, setOrthoMode] = useState(false);
  const [isoPlane, setIsoPlane] = useState<IsoPlane>('off');
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [showLineWeights, setShowLineWeights] = useState(true);
  const [osnapSettings, setOsnapSettings] = useState<OsnapSettings>(DEFAULT_OSNAP_SETTINGS);
  const [showTables, setShowTables] = useState(true);
  const [zoom, setZoom] = useState(0.9);
  const [pan, setPan] = useState<Point2D>({x: 120, y: 120});
  const [cursorWorld, setCursorWorld] = useState<Point2D>({x: 0, y: 0});
  const [canvasLiveMeasure, setCanvasLiveMeasure] = useState<LiveMeasureInfo | null>(null);
  const canvasWrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((curr) => (curr === msg ? null : curr));
    }, 4500);
  }, []);

  const layers: CadLayer[] =
    activePlan.layers && activePlan.layers.length > 0
      ? activePlan.layers
      : DEFAULT_LAYERS;

  const activeLayer = layers.find((l) => l.id === activeLayerId) ?? layers[0];

  const isNetDrawing = isNetPlan(activePlan);
  const measureUnit: MeasureUnit = activePlan.measureUnit ?? 'm';
  const metersPerPx = getMetersPerPx(activePlan);
  const needsTemplateExplode = isNetDrawing && !activePlan.bodiesConvertedToEntities;

  const bom = useMemo(() => calculateBillOfMaterials(activePlan), [activePlan]);
  const layout = useMemo(() => computePlanLayout(activePlan), [activePlan]);

  const selectedBodyIndex = activePlan.bodies.findIndex((b) => b.id === selectedBodyId);
  const selectedBody =
    selectedBodyIndex >= 0 ? activePlan.bodies[selectedBodyIndex] : null;
  const selectedEntities = useMemo(
    () => activePlan.entities.filter((e) => selectedEntityIds.includes(e.id)),
    [activePlan.entities, selectedEntityIds]
  );
  const selectedEntity = selectedEntities[0] ?? null;

  // Derive live measurement from selection when canvas isn't broadcasting an active tool measurement
  const selectionLiveMeasure = useMemo<LiveMeasureInfo | null>(() => {
    if (selectedEntities.length === 0) return null;
    const totalLengthPx = selectedEntities.reduce((acc, e) => acc + measureEntity(e).lengthPx, 0);
    if (selectedEntities.length === 1) {
      const m = measureEntity(selectedEntities[0]);
      return {
        label: selectedEntities[0].type.toUpperCase(),
        lengthPx: m.lengthPx > 0 ? m.lengthPx : undefined,
        areaPx2: m.areaPx2,
        radiusPx: m.radiusPx,
        diameterPx: m.diameterPx,
        angleDeg: m.angleDeg,
      };
    }
    return {
      label: `${selectedEntities.length} obj.`,
      lengthPx: totalLengthPx > 0 ? totalLengthPx : undefined,
    };
  }, [selectedEntities]);

  const liveMeasure = canvasLiveMeasure ?? selectionLiveMeasure;

  // AutoCAD Model Space vs Paper Space Layout (Plot viewer)
  const activeLayoutId = activePlan.activeLayoutId ?? 'model';
  const activeLayout = useMemo(() => {
    if (activeLayoutId === 'model' || !activePlan.layouts?.length) return null;
    return activePlan.layouts.find((l) => l.id === activeLayoutId) ?? null;
  }, [activePlan.layouts, activeLayoutId]);
  const effectivePlan = useMemo(() => {
    if (!activeLayout) return activePlan;
    return {
      ...activePlan,
      bodies: [],
      entities: activeLayout.entities,
      bodiesConvertedToEntities: true,
    };
  }, [activePlan, activeLayout]);

  // All viewports defined across the DWG's Paper Space layouts (for 1-click navigation in both Plantas & Modelo)
  const primaryPaperLayout = useMemo(() => {
    const list = activePlan.layouts ?? [];
    return list.find((l) => l.viewports && l.viewports.length > 0) ?? null;
  }, [activePlan.layouts]);
  const quickViewports = activeLayout?.viewports ?? primaryPaperLayout?.viewports ?? [];

  const handleSelectLayout = useCallback(
    (layoutId: string) => {
      updateActivePlan((prev) => ({...prev, activeLayoutId: layoutId}), false);
      setSelectedEntityIds([]);
      setSelectedBodyIds([]);
      logCmd(
        layoutId === 'model' ? 'Espacio activo: MODELO' : 'Espacio activo: PRESENTACIÓN',
        'info'
      );
    },
    [updateActivePlan, logCmd]
  );

  const handleCreateLayout = useCallback(() => {
    if (!canEdit) return;
    const existing = activePlan.layouts ?? [];
    const idx = existing.length + 1;
    const newId = `layout-${Date.now()}`;
    // Seed a clean ISO A3 frame with title block box in Paper Space (mm)
    const frameW = 420;
    const frameH = 297;
    const margin = 12;
    const layEntities: CadEntity[] = [
      {
        id: `${newId}-border`,
        type: 'rect',
        color: '#f1f5f9',
        strokeWidth: 1.4,
        lineStyle: 'solid',
        layer: activeLayerId,
        points: [
          {x: margin, y: margin},
          {x: frameW - margin, y: frameH - margin},
        ],
      },
      {
        id: `${newId}-titlebox`,
        type: 'rect',
        color: '#38bdf8',
        strokeWidth: 1,
        lineStyle: 'solid',
        layer: activeLayerId,
        points: [
          {x: frameW - margin - 135, y: frameH - margin - 42},
          {x: frameW - margin, y: frameH - margin},
        ],
      },
      {
        id: `${newId}-title`,
        type: 'text',
        color: '#f1f5f9',
        strokeWidth: 1,
        layer: activeLayerId,
        points: [{x: frameW - margin - 128, y: frameH - margin - 24}],
        text: `${activePlan.name} · Hoja ${idx}`,
        fontSize: 9,
        fontWeight: 'bold',
      },
      {
        id: `${newId}-meta`,
        type: 'text',
        color: '#94a3b8',
        strokeWidth: 1,
        layer: activeLayerId,
        points: [{x: frameW - margin - 128, y: frameH - margin - 10}],
        text: `Escala: Ajustada · A3 (420×297 mm)`,
        fontSize: 6.5,
      },
    ];
    const newLayout: CadLayout = {
      id: newId,
      name: `Presentación ${idx}`,
      paperWidth: frameW,
      paperHeight: frameH,
      entities: layEntities,
    };
    updateActivePlan(
      (prev) => ({
        ...prev,
        layouts: [...(prev.layouts ?? []), newLayout],
        activeLayoutId: newId,
      }),
      true,
      {action: 'plan_update', summary: `Creó presentación "${newLayout.name}"`}
    );
    logCmd(`Presentación creada: ${newLayout.name} (A3)`, 'info');
  }, [canEdit, activePlan.layouts, activePlan.name, activeLayerId, updateActivePlan, logCmd]);

  const handleDeleteLayout = useCallback(
    (layoutId: string) => {
      if (!canEdit) return;
      updateActivePlan(
        (prev) => {
          const next = (prev.layouts ?? []).filter((l) => l.id !== layoutId);
          return {
            ...prev,
            layouts: next,
            activeLayoutId: prev.activeLayoutId === layoutId ? 'model' : prev.activeLayoutId,
          };
        },
        true,
        {action: 'plan_update', summary: 'Eliminó una presentación'}
      );
      logCmd('Presentación eliminada.', 'info');
    },
    [canEdit, updateActivePlan, logCmd]
  );

  const fitView = useCallback(() => {
    const el = canvasWrapRef.current;
    const vw = el?.clientWidth || window.innerWidth - 360;
    const vh = el?.clientHeight || window.innerHeight - 200;

    // Fit Paper Space white sheet bounds cleanly when viewing a DWG layout like "Plantas"
    if (activeLayout?.isPaperSheet && activeLayout.sheetBounds) {
      const sb = activeLayout.sheetBounds;
      const bw = Math.max(40, sb.w);
      const bh = Math.max(40, sb.h);
      const nextZoom = Math.min(8, Math.max(0.02, Math.min((vw - 44) / bw, (vh - 44) / bh)));
      setZoom(nextZoom);
      setPan({
        x: Math.round((vw - bw * nextZoom) / 2 - sb.x * nextZoom),
        y: Math.round((vh - bh * nextZoom) / 2 - sb.y * nextZoom),
      });
      return;
    }

    if (effectivePlan.bodies.length === 0 && effectivePlan.entities.length === 0) {
      setZoom(1);
      setPan({x: Math.round(vw / 2), y: Math.round(vh / 2)});
      return;
    }

    // Exact entity bounding box for imported DWGs, DXFs, PDFs, blank drawings, and Paper Space layouts
    if (effectivePlan.bodies.length === 0 || effectivePlan.bodiesConvertedToEntities) {
      const xs: number[] = [];
      const ys: number[] = [];
      const visibleLayers = new Set(
        (effectivePlan.layers ?? []).filter((l) => l.visible).map((l) => l.id)
      );
      for (const ent of effectivePlan.entities) {
        if (visibleLayers.size > 0 && ent.layer && !visibleLayers.has(ent.layer)) continue;
        for (const p of ent.points) {
          if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
          xs.push(p.x);
          ys.push(p.y);
        }
      }
      if (xs.length === 0) {
        for (const ent of effectivePlan.entities) {
          for (const p of ent.points) {
            if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
            xs.push(p.x);
            ys.push(p.y);
          }
        }
      }
      if (xs.length > 0) {
        let minX: number;
        let maxX: number;
        let minY: number;
        let maxY: number;
        if (xs.length > 150) {
          const sxs = [...xs].sort((a, b) => a - b);
          const sys = [...ys].sort((a, b) => a - b);
          const q = (arr: number[], f: number) => arr[Math.min(arr.length - 1, Math.max(0, Math.floor((arr.length - 1) * f)))];
          const qMinX = q(sxs, 0.002);
          const qMaxX = q(sxs, 0.998);
          const qMinY = q(sys, 0.002);
          const qMaxY = q(sys, 0.998);
          const fullSpanX = Math.max(1e-6, sxs[sxs.length - 1] - sxs[0]);
          const fullSpanY = Math.max(1e-6, sys[sys.length - 1] - sys[0]);
          const qSpanX = Math.max(1e-6, qMaxX - qMinX);
          const qSpanY = Math.max(1e-6, qMaxY - qMinY);
          // Only discard extreme corrupt outliers so far-apart drawings (Emplazamiento / Bahía de Lota) stay visible!
          if (fullSpanX > qSpanX * 50 || fullSpanY > qSpanY * 50) {
            minX = qMinX;
            maxX = qMaxX;
            minY = qMinY;
            maxY = qMaxY;
          } else {
            minX = sxs[0];
            maxX = sxs[sxs.length - 1];
            minY = sys[0];
            maxY = sys[sys.length - 1];
          }
        } else {
          minX = Math.min(...xs);
          maxX = Math.max(...xs);
          minY = Math.min(...ys);
          maxY = Math.max(...ys);
        }
        const bw = Math.max(40, maxX - minX);
        const bh = Math.max(40, maxY - minY);
        const zx = (vw - 56) / bw;
        const zy = (vh - 56) / bh;
        const nextZoom = Math.min(4, Math.max(0.02, Math.min(zx, zy)));
        setZoom(nextZoom);
        setPan({
          x: Math.round((vw - bw * nextZoom) / 2 - minX * nextZoom),
          y: Math.round((vh - bh * nextZoom) / 2 - minY * nextZoom),
        });
        return;
      }
    }

    const zx = (vw - 48) / Math.max(layout.canvasWidth, 400);
    const zy = (vh - 48) / Math.max(layout.canvasHeight, 300);
    const nextZoom = Math.min(1.6, Math.max(0.05, Math.min(zx, zy)));
    setZoom(nextZoom);
    setPan({
      x: Math.round((vw - layout.canvasWidth * nextZoom) / 2),
      y: Math.round((vh - layout.canvasHeight * nextZoom) / 2),
    });
  }, [
    activeLayout,
    effectivePlan.bodies.length,
    effectivePlan.entities,
    effectivePlan.bodiesConvertedToEntities,
    effectivePlan.layers,
    layout.canvasWidth,
    layout.canvasHeight,
  ]);

  const handleFocusViewport = useCallback(
    (vp: NonNullable<typeof quickViewports>[number]) => {
      const el = canvasWrapRef.current;
      const vw = el?.clientWidth || window.innerWidth - 360;
      const vh = el?.clientHeight || window.innerHeight - 200;

      if (activeLayout?.isPaperSheet) {
        const bw = Math.max(10, vp.w);
        const bh = Math.max(10, vp.h);
        const nextZoom = Math.min(250, Math.max(0.02, Math.min((vw - 48) / bw, (vh - 48) / bh)));
        setZoom(nextZoom);
        setPan({
          x: Math.round((vw - bw * nextZoom) / 2 - vp.x * nextZoom),
          y: Math.round((vh - bh * nextZoom) / 2 - vp.y * nextZoom),
        });
        return;
      }

      // In Model Space, jump directly onto the exact Model region shown inside that Paper Space viewport!
      const mt = activePlan.modelTransform;
      if (!mt || mt.scale <= 0) return;
      const mcPx = mt.pad + (vp.modelCenterX - mt.minX) * mt.scale;
      const mcPy = mt.pad + (mt.maxY - vp.modelCenterY) * mt.scale;
      const viewW = vp.viewHeight * (vp.w / Math.max(1e-4, vp.h));
      const bwPx = Math.max(10, viewW * mt.scale);
      const bhPx = Math.max(10, vp.viewHeight * mt.scale);
      const nextZoom = Math.min(250, Math.max(0.02, Math.min((vw - 48) / bwPx, (vh - 48) / bhPx)));
      setZoom(nextZoom);
      setPan({
        x: Math.round(vw / 2 - mcPx * nextZoom),
        y: Math.round(vh / 2 - mcPy * nextZoom),
      });
    },
    [activeLayout, activePlan.modelTransform]
  );

  useEffect(() => {
    if (!user) return;
    const id = requestAnimationFrame(fitView);
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePlanId, activeLayoutId, user]);

  useEffect(() => {
    setSelectedBodyIds((prev) => {
      const valid = prev.filter((id) => activePlan.bodies.some((b) => b.id === id));
      return valid.length === prev.length ? prev : valid;
    });
    setSelectedEntityIds((prev) => {
      const valid = prev.filter((id) => activePlan.entities.some((e) => e.id === id));
      return valid.length === prev.length ? prev : valid;
    });
  }, [activePlan]);

  // Keep viewers on read-only tools & out of admin-only views; hide Materials on non-net drawings
  useEffect(() => {
    if (
      isViewer &&
      activeTool !== 'select' &&
      activeTool !== 'pan' &&
      activeTool !== 'measure' &&
      activeTool !== 'area' &&
      activeTool !== 'zoom_window'
    ) {
      setActiveTool('select');
    }
    if (!isAdmin && activeView === 'users') {
      setActiveView('canvas');
    }
    if (!isNetDrawing && activeView === 'materials') {
      setActiveView('canvas');
    }
  }, [isViewer, isAdmin, isNetDrawing, activeTool, activeView]);

  const handleSelectTool = useCallback(
    (tool: CadTool) => {
      if (
        isViewer &&
        tool !== 'select' &&
        tool !== 'pan' &&
        tool !== 'measure' &&
        tool !== 'area' &&
        tool !== 'zoom_window'
      ) {
        return;
      }
      if (tool !== 'select' && tool !== 'pan') {
        setLastTool(tool);
      }
      setActiveTool(tool);
    },
    [isViewer]
  );

  const handleUpdateCadSettings = useCallback((next: CadSettings) => {
    setCadSettings(next);
    saveCadSettings(next);
    setShowLineWeights(next.showLineWeights);
    setShowTables(next.showNetworkTables);
  }, []);

  const handleChangeMetersPerPx = useCallback(
    (val: number) => {
      if (!Number.isFinite(val) || val <= 0) return;
      updateActivePlan((prev) => ({...prev, metersPerPx: val}), false);
    },
    [updateActivePlan]
  );

  const handleChangeIsoPlane = useCallback((plane: IsoPlane) => {
    setIsoPlane(plane);
    if (plane !== 'off') {
      setOrthoMode(true);
    }
  }, []);

  const handleCycleIsoPlane = useCallback(() => {
    setIsoPlane((prev) => {
      const order: IsoPlane[] = ['off', 'left', 'top', 'right'];
      const next = order[(order.indexOf(prev) + 1) % order.length];
      if (next !== 'off') setOrthoMode(true);
      logCmd(next === 'off' ? 'ISODRAFT: Desactivado' : `ISODRAFT: Isoplano ${next}`, 'info');
      return next;
    });
  }, [logCmd]);

  // Periodic autosave obeying AutoCAD Options interval
  useEffect(() => {
    if (!user || !canEdit || !cadSettings.autoSaveEnabled) return;
    const ms = Math.max(1, cadSettings.autoSaveMinutes) * 60_000;
    const id = window.setInterval(() => {
      saveNow();
    }, ms);
    return () => window.clearInterval(id);
  }, [user, canEdit, cadSettings.autoSaveEnabled, cadSettings.autoSaveMinutes, saveNow]);

  // Body CRUD handlers
  const handleUpdateBody = useCallback(
    (id: string, patch: Partial<NetBody>) => {
      if (!canEdit) return;
      const target = activePlan.bodies.find((b) => b.id === id);
      updateActivePlan(
        (prev) => ({
          ...prev,
          bodies: prev.bodies.map((b) => (b.id === id ? {...b, ...patch} : b)),
        }),
        false,
        {
          action: 'body_edit',
          summary: `Editó cuerpo ${target?.code ?? id} (${target?.name ?? ''})`,
        }
      );
    },
    [activePlan.bodies, updateActivePlan]
  );

  const handleInsertBody = useCallback(
    (side: 'left' | 'right') => {
      if (!canEdit) return;
      const idx = activePlan.bodies.findIndex((b) => b.id === selectedBodyId);
      const refBody =
        idx >= 0 ? activePlan.bodies[idx] : activePlan.bodies[activePlan.bodies.length - 1];
      const newBody = createNewBodyTemplate(side, refBody);
      updateActivePlan(
        (prev) => {
          const list = [...prev.bodies];
          if (idx < 0) list.push(newBody);
          else list.splice(side === 'left' ? idx : idx + 1, 0, newBody);
          return {...prev, bodies: list};
        },
        true,
        {action: 'body_edit', summary: `Agregó nuevo cuerpo ${newBody.code} (${newBody.name})`}
      );
      setSelectedBodyId(newBody.id);
    },
    [activePlan.bodies, selectedBodyId, updateActivePlan]
  );

  const handleDuplicateBody = useCallback(
    (id: string) => {
      if (!canEdit) return;
      const idx = activePlan.bodies.findIndex((b) => b.id === id);
      if (idx < 0) return;
      const src = activePlan.bodies[idx];
      const copy: NetBody = {
        ...JSON.parse(JSON.stringify(src)),
        id: `c-${Date.now()}`,
        code: `${src.code}B`,
      };
      updateActivePlan(
        (prev) => {
          const list = [...prev.bodies];
          list.splice(idx + 1, 0, copy);
          return {...prev, bodies: list};
        },
        true,
        {action: 'body_edit', summary: `Duplicó cuerpo ${src.code} como ${copy.code}`}
      );
      setSelectedBodyId(copy.id);
    },
    [activePlan.bodies, updateActivePlan]
  );

  const handleMoveBody = useCallback(
    (id: string, dir: -1 | 1) => {
      if (!canEdit) return;
      const src = activePlan.bodies.find((b) => b.id === id);
      updateActivePlan(
        (prev) => {
          const idx = prev.bodies.findIndex((b) => b.id === id);
          const targetIdx = idx + dir;
          if (idx < 0 || targetIdx < 0 || targetIdx >= prev.bodies.length) return prev;
          const list = [...prev.bodies];
          const [item] = list.splice(idx, 1);
          list.splice(targetIdx, 0, item);
          return {...prev, bodies: list};
        },
        true,
        {action: 'body_edit', summary: `Movió posición de cuerpo ${src?.code ?? ''}`}
      );
    },
    [activePlan.bodies, updateActivePlan]
  );

  const handleDeleteBody = useCallback(
    (id: string) => {
      if (!canEdit) return;
      const src = activePlan.bodies.find((b) => b.id === id);
      updateActivePlan(
        (prev) => ({
          ...prev,
          bodies: prev.bodies.filter((b) => b.id !== id),
        }),
        true,
        {action: 'body_edit', summary: `Eliminó cuerpo ${src?.code ?? ''}`}
      );
      setSelectedBodyId(activePlan.bodies.find((b) => b.id !== id)?.id ?? null);
    },
    [activePlan.bodies, updateActivePlan]
  );

  // CAD entity CRUD handlers (multi-selection aware)
  const handleAddEntity = useCallback(
    (entity: CadEntity) => {
      if (!canEdit) return;
      updateActivePlan(
        (prev) => ({
          ...prev,
          entities: [...prev.entities, entity],
        }),
        true,
        {action: 'cad_edit', summary: `Dibujó ${entity.type} en capa ${entity.layer}`}
      );
      setSelectedEntityIds([entity.id]);
    },
    [canEdit, updateActivePlan]
  );

  const handleAddMultipleEntities = useCallback(
    (entities: CadEntity[], summary?: string) => {
      if (!canEdit || entities.length === 0) return;
      updateActivePlan(
        (prev) => ({
          ...prev,
          entities: [...prev.entities, ...entities],
        }),
        true,
        {action: 'cad_edit', summary: summary ?? `Agregó ${entities.length} elemento(s)`}
      );
      setSelectedEntityIds(entities.map((e) => e.id));
    },
    [canEdit, updateActivePlan]
  );

  const handleReplaceEntities = useCallback(
    (entities: CadEntity[], summary?: string) => {
      if (!canEdit) return;
      updateActivePlan(
        (prev) => ({
          ...prev,
          entities,
        }),
        true,
        {action: 'cad_edit', summary: summary ?? 'Modificó geometría del plano'}
      );
    },
    [canEdit, updateActivePlan]
  );

  const handleUpdateObjects3D = useCallback(
    (objects3d: Cad3DObject[], summary: string) => {
      if (!canEdit) return;
      updateActivePlan(
        (prev) => ({
          ...prev,
          objects3d,
        }),
        true,
        {action: 'cad_edit', summary}
      );
    },
    [canEdit, updateActivePlan]
  );

  const handleUpdateEntities = useCallback(
    (ids: string[], patch: Partial<CadEntity>) => {
      if (!canEdit || ids.length === 0) return;
      const set = new Set(ids);
      updateActivePlan(
        (prev) => ({
          ...prev,
          entities: prev.entities.map((e) => (set.has(e.id) ? {...e, ...patch} : e)),
        }),
        true,
        {action: 'cad_edit', summary: `Modificó ${ids.length} trazo(s) CAD`}
      );
    },
    [canEdit, updateActivePlan]
  );

  const handleMoveEntities = useCallback(
    (ids: string[], dx: number, dy: number) => {
      if (!canEdit || ids.length === 0) return;
      const set = new Set(ids);
      updateActivePlan(
        (prev) => ({
          ...prev,
          entities: prev.entities.map((e) =>
            set.has(e.id)
              ? {...e, points: e.points.map((p) => ({x: p.x + dx, y: p.y + dy}))}
              : e
          ),
        }),
        true,
        {action: 'cad_edit', summary: `Movió ${ids.length} elemento(s)`}
      );
    },
    [canEdit, updateActivePlan]
  );

  const handleDeleteEntities = useCallback(
    (ids: string[]) => {
      if (!canEdit || ids.length === 0) return;
      const set = new Set(ids);
      updateActivePlan(
        (prev) => ({
          ...prev,
          entities: prev.entities.filter((e) => !set.has(e.id)),
        }),
        true,
        {action: 'cad_edit', summary: `Eliminó ${ids.length} elemento(s) CAD`}
      );
      setSelectedEntityIds((prev) => prev.filter((id) => !set.has(id)));
    },
    [canEdit, updateActivePlan]
  );

  const handleDeleteBodiesAndEntities = useCallback(
    (bodyIds: string[], entityIds: string[]) => {
      if (!canEdit || (bodyIds.length === 0 && entityIds.length === 0)) return;
      const bodySet = new Set(bodyIds);
      const entSet = new Set(entityIds);
      const parts: string[] = [];
      if (bodyIds.length > 0) parts.push(`${bodyIds.length} cuerpo(s)`);
      if (entityIds.length > 0) parts.push(`${entityIds.length} trazo(s) CAD`);
      updateActivePlan(
        (prev) => ({
          ...prev,
          bodies: bodyIds.length > 0 ? prev.bodies.filter((b) => !bodySet.has(b.id)) : prev.bodies,
          entities:
            entityIds.length > 0 ? prev.entities.filter((e) => !entSet.has(e.id)) : prev.entities,
        }),
        true,
        {action: 'plan_update', summary: `Eliminó ${parts.join(' y ')}`}
      );
      if (bodyIds.length > 0) {
        setSelectedBodyIds((prev) => prev.filter((id) => !bodySet.has(id)));
      }
      if (entityIds.length > 0) {
        setSelectedEntityIds((prev) => prev.filter((id) => !entSet.has(id)));
      }
    },
    [updateActivePlan]
  );

  // Changing Ribbon properties updates BOTH defaults AND any currently selected objects
  const handleSelectColor = useCallback(
    (color: string) => {
      setActiveColor(color);
      if (selectedEntityIds.length > 0) {
        handleUpdateEntities(selectedEntityIds, {color});
      }
    },
    [selectedEntityIds, handleUpdateEntities]
  );

  const handleSelectLineWeight = useCallback(
    (strokeWidth: number) => {
      setActiveLineWeight(strokeWidth);
      if (selectedEntityIds.length > 0) {
        handleUpdateEntities(selectedEntityIds, {strokeWidth});
      }
    },
    [selectedEntityIds, handleUpdateEntities]
  );

  const handleSelectLineStyle = useCallback(
    (lineStyle: LineStyleType) => {
      setActiveLineStyle(lineStyle);
      if (selectedEntityIds.length > 0) {
        handleUpdateEntities(selectedEntityIds, {lineStyle});
      }
    },
    [selectedEntityIds, handleUpdateEntities]
  );

  const handleSelectHatchPattern = useCallback(
    (hatchPattern: HatchPatternType) => {
      setActiveHatchPattern(hatchPattern);
      const hatchIds = selectedEntities.filter((e) => e.type === 'hatch').map((e) => e.id);
      if (hatchIds.length > 0) {
        handleUpdateEntities(hatchIds, {hatchPattern});
      }
    },
    [selectedEntities, handleUpdateEntities]
  );

  const handleExplodeSelected = useCallback(() => {
    if (!canEdit || selectedEntities.length === 0) return;
    const selSet = new Set(selectedEntityIds);
    const created: CadEntity[] = [];
    const remaining: CadEntity[] = [];
    for (const ent of activePlan.entities) {
      if (selSet.has(ent.id)) {
        const parts = explodeEntity(ent);
        if (parts && parts.length > 0) {
          created.push(...parts);
        } else {
          remaining.push(ent);
        }
      } else {
        remaining.push(ent);
      }
    }
    if (created.length === 0) return;
    updateActivePlan(
      (prev) => ({...prev, entities: [...remaining, ...created]}),
      true,
      {action: 'cad_edit', summary: `Descompuso ${selectedEntities.length} objeto(s) en ${created.length} líneas`}
    );
    setSelectedEntityIds(created.map((c) => c.id));
  }, [canEdit, selectedEntities.length, selectedEntityIds, activePlan.entities, updateActivePlan]);

  // AutoCAD Modify / Groups / Clipboard actions (interactive Rotate/Mirror/Offset/Stretch/Extend/Trim/Break/Chamfer/Fillet live on CadCanvas)
  const handleModifyAction = useCallback(
    (action: RibbonModifyAction) => {
      if (!canEdit && action !== 'clip_copy') return;
      if (action === 'clip_paste') {
        if (clipboardEntities.length === 0) return;
        const pasted: CadEntity[] = clipboardEntities.map((c, idx) => ({
          ...JSON.parse(JSON.stringify(c)),
          id: `ent-${Date.now()}-${idx}`,
          points: c.points.map((p) => ({x: p.x + 24, y: p.y + 24})),
        }));
        updateActivePlan(
          (prev) => ({...prev, entities: [...prev.entities, ...pasted]}),
          true,
          {action: 'cad_edit', summary: `Pegó ${pasted.length} elemento(s)`}
        );
        setSelectedEntityIds(pasted.map((p) => p.id));
        return;
      }

      if (selectedEntities.length === 0) return;

      if (action === 'clip_copy') {
        setClipboardEntities(JSON.parse(JSON.stringify(selectedEntities)));
        return;
      }
      if (action === 'clip_cut') {
        setClipboardEntities(JSON.parse(JSON.stringify(selectedEntities)));
        handleDeleteEntities(selectedEntityIds);
        return;
      }
      if (action === 'explode') {
        handleExplodeSelected();
        return;
      }
      if ((action === 'scale_up' || action === 'scale_down') && selectedEntities.length > 0) {
        const factor = action === 'scale_up' ? 1.2 : 0.85;
        const allPts = selectedEntities.flatMap((e) => e.points);
        const cx = allPts.reduce((a, p) => a + p.x, 0) / Math.max(1, allPts.length);
        const cy = allPts.reduce((a, p) => a + p.y, 0) / Math.max(1, allPts.length);
        const set = new Set(selectedEntityIds);
        updateActivePlan(
          (prev) => ({
            ...prev,
            entities: prev.entities.map((e) =>
              set.has(e.id)
                ? {
                    ...e,
                    points: e.points.map((p) => ({
                      x: cx + (p.x - cx) * factor,
                      y: cy + (p.y - cy) * factor,
                    })),
                  }
                : e
            ),
          }),
          true,
          {action: 'cad_edit', summary: `Escaló ${selectedEntities.length} objeto(s) (${Math.round(factor * 100)}%)`}
        );
        return;
      }
      if (action === 'array' && selectedEntity) {
        const copies: CadEntity[] = [1, 2].map((step) => ({
          ...JSON.parse(JSON.stringify(selectedEntity)),
          id: `ent-${Date.now()}-${step}`,
          points: selectedEntity.points.map((p) => ({x: p.x + step * 52, y: p.y})),
        }));
        updateActivePlan(
          (prev) => ({...prev, entities: [...prev.entities, ...copies]}),
          true,
          {action: 'cad_edit', summary: 'Creó matriz lineal 3×1'}
        );
        return;
      }
      if (action === 'group') {
        handleUpdateEntities(selectedEntityIds, {groupId: `grp-${Date.now()}`});
        return;
      }
      if (action === 'ungroup') {
        handleUpdateEntities(selectedEntityIds, {groupId: undefined});
      }
    },
    [
      canEdit,
      clipboardEntities,
      selectedEntities,
      selectedEntity,
      selectedEntityIds,
      handleDeleteEntities,
      handleExplodeSelected,
      handleUpdateEntities,
      updateActivePlan,
    ]
  );

  const handleContextAction = useCallback(
    (action: ContextMenuAction) => {
      switch (action) {
        case 'repeat_last':
          if (lastTool) handleSelectTool(lastTool);
          break;
        case 'cut':
          handleModifyAction('clip_cut');
          break;
        case 'copy':
          handleModifyAction('clip_copy');
          break;
        case 'copy_base':
          handleSelectTool('copy');
          break;
        case 'paste':
          handleModifyAction('clip_paste');
          break;
        case 'delete':
          if (canEdit && (selectedBodyIds.length > 0 || selectedEntityIds.length > 0)) {
            handleDeleteBodiesAndEntities(selectedBodyIds, selectedEntityIds);
          }
          break;
        case 'move':
          handleSelectTool('move');
          break;
        case 'rotate':
          handleSelectTool('rotate');
          break;
        case 'mirror':
          handleSelectTool('mirror');
          break;
        case 'offset':
          handleSelectTool('offset');
          break;
        case 'stretch':
          handleSelectTool('stretch');
          break;
        case 'extend':
          handleSelectTool('extend');
          break;
        case 'scale_up':
          handleModifyAction('scale_up');
          break;
        case 'scale_down':
          handleModifyAction('scale_down');
          break;
        case 'explode':
          handleExplodeSelected();
          break;
        case 'hatch':
          handleSelectTool('hatch');
          break;
        case 'match_props':
          if (selectedEntity) {
            setActiveColor(selectedEntity.color);
            setActiveLineWeight(selectedEntity.strokeWidth);
            if (selectedEntity.lineStyle) setActiveLineStyle(selectedEntity.lineStyle);
            if (selectedEntity.hatchPattern) setActiveHatchPattern(selectedEntity.hatchPattern);
            showToast('Propiedades copiadas del objeto seleccionado.');
          }
          break;
        case 'group':
          handleModifyAction('group');
          break;
        case 'ungroup':
          handleModifyAction('ungroup');
          break;
        case 'bring_front':
          if (canEdit && selectedEntityIds.length > 0) {
            const set = new Set(selectedEntityIds);
            const rest = activePlan.entities.filter((e) => !set.has(e.id));
            const top = activePlan.entities.filter((e) => set.has(e.id));
            handleReplaceEntities([...rest, ...top], 'Trajo selección al frente');
          }
          break;
        case 'send_back':
          if (canEdit && selectedEntityIds.length > 0) {
            const set = new Set(selectedEntityIds);
            const back = activePlan.entities.filter((e) => set.has(e.id));
            const rest = activePlan.entities.filter((e) => !set.has(e.id));
            handleReplaceEntities([...back, ...rest], 'Envió selección al fondo');
          }
          break;
        case 'select_all':
          setSelectedEntityIds(activePlan.entities.map((e) => e.id));
          setSelectedBodyIds(activePlan.bodies.map((b) => b.id));
          break;
        case 'deselect':
          setSelectedEntityIds([]);
          setSelectedBodyIds([]);
          break;
        case 'pan':
          handleSelectTool('pan');
          break;
        case 'zoom_extents':
          fitView();
          break;
        case 'properties':
          setInspectorCollapsed(false);
          break;
        case 'settings':
          setShowSettingsModal(true);
          break;
        default:
          break;
      }
    },
    [
      lastTool,
      canEdit,
      selectedBodyIds,
      selectedEntityIds,
      selectedEntity,
      activePlan.entities,
      activePlan.bodies,
      handleSelectTool,
      handleModifyAction,
      handleDeleteBodiesAndEntities,
      handleExplodeSelected,
      handleReplaceEntities,
      fitView,
      showToast,
    ]
  );

  // Layer handlers
  const handleToggleLayerVisible = (id: string) => {
    updateActivePlan(
      (prev) => ({
        ...prev,
        layers: (prev.layers ?? DEFAULT_LAYERS).map((l) =>
          l.id === id ? {...l, visible: !l.visible} : l
        ),
      }),
      false
    );
  };

  const handleToggleLayerLock = (id: string) => {
    if (!canEdit) return;
    updateActivePlan(
      (prev) => ({
        ...prev,
        layers: (prev.layers ?? DEFAULT_LAYERS).map((l) =>
          l.id === id ? {...l, locked: !l.locked} : l
        ),
      }),
      false
    );
  };

  const handleAddLayer = (name: string, color: string) => {
    if (!canEdit) return;
    const id = name.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 30) || `Capa${Date.now()}`;
    updateActivePlan(
      (prev) => ({
        ...prev,
        layers: [...(prev.layers ?? DEFAULT_LAYERS), {id, name, color, visible: true, locked: false}],
      }),
      false,
      {action: 'cad_edit', summary: `Creó capa "${name}"`}
    );
    setActiveLayerId(id);
  };

  const handleDeleteLayer = (id: string) => {
    if (!canEdit || layers.length <= 1) return;
    updateActivePlan(
      (prev) => ({
        ...prev,
        layers: (prev.layers ?? DEFAULT_LAYERS).filter((l) => l.id !== id),
      }),
      false
    );
    if (activeLayerId === id) {
      setActiveLayerId(layers.find((l) => l.id !== id)?.id ?? 'Anotaciones');
    }
  };

  // File / Export actions
  const handleNewBlankDrawing = useCallback(() => {
    if (!canEdit) return;
    const nextNum = plans.length + 1;
    addPlan(createEmptyDrawing(`Dibujo ${nextNum}`));
    setSelectedEntityIds([]);
    setSelectedBodyId(null);
    setActiveView('canvas');
  }, [canEdit, plans.length, addPlan, setSelectedBodyId]);

  const handleNewBasicNet = useCallback(() => {
    if (!canEdit) return;
    addPlan(createBlankPlan(`Nueva Red ${plans.length + 1}`, 'PAM NUEVO'));
    setActiveView('canvas');
  }, [canEdit, plans.length, addPlan]);

  const handleLoadVichuquenTemplate = useCallback(() => {
    if (!canEdit) return;
    addPlan(createVichuquenTemplate());
    setActiveView('canvas');
  }, [canEdit, addPlan]);

  const handleSaveAsCopy = useCallback(
    (newName: string) => {
      if (!canEdit) return;
      const copy = {
        ...JSON.parse(JSON.stringify(activePlan)),
        id: `plan-${Date.now()}`,
        name: newName,
        updatedAt: new Date().toISOString(),
      };
      addPlan(copy);
    },
    [canEdit, activePlan, addPlan]
  );

  const handleClearCanvas = useCallback(() => {
    if (!canEdit) return;
    updateActivePlan(
      (prev) => ({
        ...prev,
        bodies: [],
        entities: [],
        pdfBackgroundDataUrl: undefined,
        sourcePdfName: undefined,
      }),
      true,
      {action: 'plan_update', summary: 'Limpió el contenido del lienzo'}
    );
    setSelectedEntityIds([]);
    setSelectedBodyId(null);
  }, [canEdit, updateActivePlan, setSelectedBodyId]);

  const handleImportPdf = useCallback(
    async (file: File) => {
      if (!canEdit) {
        showToast('Tu cuenta está en modo Lector. No puedes importar planos editables.');
        return;
      }
      try {
        showToast(`Importando "${file.name}"...`);
        const res = await importPdfToPlan(file);
        addPlan(res.plan);
        setSelectedEntityIds([]);
        setSelectedBodyId(null);
        setActiveView('canvas');
        if (res.vectorCount > 0 || res.textCount > 0) {
          showToast(
            `PDF importado: ${res.vectorCount} trazos y ${res.textCount} textos editables${
              res.hasRasterFallback ? ' (con fondo de referencia)' : ''
            }.`
          );
        } else {
          showToast(
            'PDF escaneado importado como fondo de referencia. Ya puedes dibujar y medir encima.'
          );
        }
      } catch (err) {
        console.error(err);
        showToast('No se pudo leer el archivo PDF. Verifica que no esté dañado o protegido.');
      }
    },
    [canEdit, addPlan, setSelectedBodyId, showToast]
  );

  const handleImportDwg = useCallback(
    async (file: File) => {
      if (!canEdit) {
        showToast('Tu cuenta está en modo Lector. No puedes importar archivos DWG/DXF.');
        return;
      }
      setDwgError(null);
      setDwgProgress({percent: 1, message: `Preparando "${file.name}"…`});
      try {
        const res = await importDwgOrDxfToPlan(file, (progress) => {
          setDwgProgress(progress);
        });
        addPlan(res.plan);
        setSelectedEntityIds([]);
        setSelectedBodyId(null);
        setActiveView('canvas');
        const parts: string[] = [
          `${res.entityCount.toLocaleString('es-CL')} entidades`,
          `${res.layerCount} capas`,
        ];
        if (res.layoutCount > 0) parts.push(`${res.layoutCount} presentación(es)`);
        if (res.viewportCount > 0) parts.push(`${res.viewportCount} ventanas de vista`);
        if (res.blockExpandedCount > 0) parts.push(`${res.blockExpandedCount} bloques`);
        if (res.dimensionBlockCount > 0) parts.push(`${res.dimensionBlockCount} cotas exactas`);
        const xrefNote =
          res.externalImageCount > 0
            ? ` · ${res.externalImageCount} imagen(es) externa(s) xref (mostradas como marco)`
            : '';
        const truncNote = res.truncated ? ' (plano muy denso, limitado a 600.000 trazos)' : '';
        showToast(
          `${res.format} cargado: ${parts.join(', ')} · Escala: ${res.unitLabel}${xrefNote}${truncNote}.`
        );
      } catch (err) {
        console.error(err);
        const msg = err instanceof Error ? err.message : 'No se pudo leer el archivo DWG/DXF.';
        setDwgError(msg);
        showToast(msg);
      } finally {
        setDwgProgress(null);
      }
    },
    [canEdit, addPlan, setSelectedBodyId, showToast]
  );

  const handleQuickDimensionEntity = useCallback(
    (entity: CadEntity) => {
      if (!canEdit) return;
      let p1: Point2D | null = null;
      let p2: Point2D | null = null;
      if ((entity.type === 'line' || entity.type === 'polyline') && entity.points.length >= 2) {
        p1 = entity.points[0];
        p2 = entity.points[1];
      } else if (entity.type === 'rect' && entity.points.length >= 2) {
        const [a, b] = entity.points;
        p1 = {x: Math.min(a.x, b.x), y: Math.min(a.y, b.y)};
        p2 = {x: Math.max(a.x, b.x), y: Math.min(a.y, b.y)};
      }
      if (!p1 || !p2) return;
      const g = computeDimensionGeometry(p1, p2, {
        mode: cadSettings.dimMode,
        offset: cadSettings.dimDefaultOffset,
        extGap: cadSettings.dimExtGap,
        extOvershoot: cadSettings.dimExtOvershoot,
        textPos: cadSettings.dimTextPos,
        fontSize: cadSettings.dimFontSize,
      });
      handleAddEntity({
        id: `dim-${Date.now()}`,
        type: 'dimension',
        color: '#38bdf8',
        strokeWidth: 1,
        lineStyle: 'solid',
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
    },
    [canEdit, cadSettings, activeLayerId, measureUnit, metersPerPx, handleAddEntity]
  );

  const handleExplodeLegacyTemplate = useCallback(() => {
    if (!canEdit || !needsTemplateExplode) return;
    updateActivePlan(
      (prev) => {
        const converted = convertBodiesToEditableEntities(prev);
        return {
          ...prev,
          entities: [...prev.entities, ...converted],
          bodiesConvertedToEntities: true,
        };
      },
      true,
      {action: 'cad_edit', summary: 'Convirtió plantilla de red en trazos y textos editables'}
    );
    setSelectedBodyId(null);
    showToast('Plantilla convertida: cada línea, celda, color y texto ya es editable.');
  }, [canEdit, needsTemplateExplode, updateActivePlan, setSelectedBodyId, showToast]);

  const handleChangeMeasureUnit = useCallback(
    (unit: MeasureUnit) => {
      updateActivePlan((prev) => ({...prev, measureUnit: unit}), false);
    },
    [updateActivePlan]
  );

  const handleTogglePdfBackground = useCallback(() => {
    updateActivePlan(
      (prev) => ({
        ...prev,
        showPdfBackground: prev.showPdfBackground === false ? true : false,
      }),
      false
    );
  }, [updateActivePlan]);

  const handleExportPdf = useCallback(
    async (settings?: PlotSettings) => {
      await exportPlanToPDF(effectivePlan, settings);
      await recordAuditEvent({
        action: 'pdf_export',
        planId: activePlan.id,
        planName: activePlan.name,
        summary: `Exportó plano PDF (${settings?.paperSize?.toUpperCase() ?? 'A3'}) "${activePlan.name}"`,
      });
    },
    [effectivePlan, activePlan.id, activePlan.name, recordAuditEvent]
  );

  const handlePlotPrint = useCallback(
    async (settings: PlotSettings) => {
      await printPlanWithPlotSettings(svgRef.current, effectivePlan, settings);
      await recordAuditEvent({
        action: 'pdf_export',
        planId: activePlan.id,
        planName: activePlan.name,
        summary: `Ploteó/imprimió plano (${settings.paperSize.toUpperCase()}, ${settings.orientation}) "${activePlan.name}"`,
      });
    },
    [effectivePlan, activePlan.id, activePlan.name, recordAuditEvent]
  );

  const handleExportRaster = useCallback(
    async (mode: RasterExportMode) => {
      await exportSvgToRaster(svgRef.current, effectivePlan, mode);
    },
    [effectivePlan]
  );

  const handleExportDxf = useCallback(async () => {
    exportPlanToDXF(effectivePlan);
    logCmd(`Exportado archivo DXF: "${effectivePlan.name}.dxf"`, 'info');
    showToast(`DXF exportado: "${effectivePlan.name}.dxf" (compatible con AutoCAD).`);
    await recordAuditEvent({
      action: 'pdf_export',
      planId: activePlan.id,
      planName: activePlan.name,
      summary: `Exportó plano DXF "${activePlan.name}.dxf"`,
    });
  }, [effectivePlan, activePlan.id, activePlan.name, logCmd, showToast, recordAuditEvent]);

  // Real AutoCAD Command Line dispatcher (Spanish + English aliases + coordinates + LIST)
  const handleExecuteCommand = useCallback(
    (rawInput: string) => {
      const trimmed = rawInput.trim();
      if (!trimmed) {
        if (lastTool) {
          handleSelectTool(lastTool);
          logCmd(`Repitiendo: ${lastTool.toUpperCase()}`, 'cmd');
        }
        return;
      }

      logCmd(`Comando: ${trimmed}`, 'cmd');

      // Direct coordinate input: x,y | @dx,dy | @dist<angle
      const polarMatch = trimmed.match(/^@(-?\d+(?:[.,]\d+)?)<(-?\d+(?:[.,]\d+)?)$/);
      const relMatch = trimmed.match(/^@(-?\d+(?:[.,]\d+)?),(-?\d+(?:[.,]\d+)?)$/);
      const absMatch = trimmed.match(/^(-?\d+(?:[.,]\d+)?),(-?\d+(?:[.,]\d+)?)$/);

      if (polarMatch || relMatch || absMatch) {
        if (!canEdit) {
          logCmd('Modo Lector: no puedes dibujar por coordenadas.', 'error');
          return;
        }
        let target: Point2D;
        if (polarMatch) {
          const distU = parseFloat(polarMatch[1].replace(',', '.'));
          const deg = parseFloat(polarMatch[2].replace(',', '.'));
          const distPx = unitToPx(distU, measureUnit, metersPerPx);
          const rad = (deg * Math.PI) / 180;
          target = {
            x: lastCoordPtRef.current.x + Math.cos(rad) * distPx,
            y: lastCoordPtRef.current.y - Math.sin(rad) * distPx,
          };
        } else if (relMatch) {
          const dxPx = unitToPx(parseFloat(relMatch[1].replace(',', '.')), measureUnit, metersPerPx);
          const dyPx = unitToPx(parseFloat(relMatch[2].replace(',', '.')), measureUnit, metersPerPx);
          target = {
            x: lastCoordPtRef.current.x + dxPx,
            y: lastCoordPtRef.current.y - dyPx,
          };
        } else {
          const xPx = unitToPx(parseFloat(absMatch![1].replace(',', '.')), measureUnit, metersPerPx);
          const yPx = unitToPx(parseFloat(absMatch![2].replace(',', '.')), measureUnit, metersPerPx);
          target = {x: xPx, y: -yPx};
        }
        const from = lastCoordPtRef.current;
        if (Math.hypot(target.x - from.x, target.y - from.y) > 0.5) {
          handleAddEntity({
            id: `ent-${Date.now()}-cmd`,
            type: 'line',
            color: activeColor,
            strokeWidth: activeLineWeight,
            lineStyle: activeLineStyle,
            layer: activeLayerId,
            points: [from, target],
          });
          lastCoordPtRef.current = target;
          const lenPx = Math.hypot(target.x - from.x, target.y - from.y);
          logCmd(
            `Línea creada (${formatLength(lenPx, measureUnit, metersPerPx)}) → (${formatLength(target.x, measureUnit, metersPerPx)}, ${formatLength(-target.y, measureUnit, metersPerPx)})`,
            'info'
          );
        } else {
          lastCoordPtRef.current = target;
          logCmd(`Punto base fijado en ${trimmed} (${UNIT_SHORT[measureUnit]})`, 'info');
        }
        return;
      }

      const cmd = trimmed.toUpperCase();
      switch (cmd) {
        case 'L': case 'LINE': case 'LINEA':
          handleSelectTool('line'); logCmd('LÍNEA: Haz clic en puntos o escribe @dx,dy / @d<ang', 'info'); break;
        case 'PL': case 'PLINE': case 'POLILINEA':
          handleSelectTool('polyline'); logCmd('POLILÍNEA: Clic en vértices (C cerrar, Enter fin)', 'info'); break;
        case 'REC': case 'RECT': case 'RECTANG': case 'RECTANGLE':
          handleSelectTool('rect'); break;
        case 'C': case 'CIRCLE': case 'CIRCULO':
          handleSelectTool('circle'); break;
        case 'A': case 'ARC': case 'ARCO':
          handleSelectTool('arc'); break;
        case 'POL': case 'POLYGON': case 'POLIGONO':
          handleSelectTool('polygon'); break;
        case 'EL': case 'ELLIPSE': case 'ELIPSE':
          handleSelectTool('ellipse'); break;
        case 'SMB': case 'H': case 'HATCH': case 'BHATCH': case 'SOMBREADO':
          handleSelectTool('hatch'); break;
        case 'REG': case 'REGION':
          handleSelectTool('region'); break;
        case 'T': case 'DT': case 'TEXT': case 'TEXTO':
          handleSelectTool('text'); break;
        case 'TXM': case 'MT': case 'MTEXT': case 'TEXTOMULT':
          handleSelectTool('mtext'); break;
        case 'COTA': case 'DIM': case 'DLI': case 'DAL': case 'ACOTAR':
          handleSelectTool('dimension'); break;
        case 'DIR': case 'LE': case 'LEADER': case 'DIRECTRIZ':
          handleSelectTool('leader'); break;
        case 'TB': case 'TABLE': case 'TABLA':
          handleSelectTool('table'); break;
        case 'IN': case 'BQ': case 'INSERT': case 'BLOQUE':
          handleSelectTool('block'); break;
        case 'V': case 'SEL': case 'SELECT': case 'SELECCIONAR':
          handleSelectTool('select'); break;
        case 'SA': case 'SELECTALL': case 'TODO': case 'SELECCIONARTODO':
          setSelectedEntityIds(effectivePlan.entities.map((e) => e.id));
          setSelectedBodyIds(effectivePlan.bodies.map((b) => b.id));
          logCmd(`${effectivePlan.entities.length} objeto(s) seleccionados.`, 'info');
          break;
        case 'B': case 'E': case 'ERASE': case 'BORRAR': case 'SUPR':
          if (selectedEntityIds.length > 0 || selectedBodyIds.length > 0) {
            handleDeleteBodiesAndEntities(selectedBodyIds, selectedEntityIds);
            logCmd('Objetos seleccionados eliminados.', 'info');
          } else {
            handleSelectTool('erase');
          }
          break;
        case 'D': case 'M': case 'MOVE': case 'MOVER': case 'DESPLAZA':
          handleSelectTool('move'); break;
        case 'CO': case 'CP': case 'COPY': case 'COPIAR': case 'COPIA':
          handleSelectTool('copy'); break;
        case 'EQ': case 'O': case 'OFFSET': case 'DESFASE':
          handleSelectTool('offset'); break;
        case 'GI': case 'RO': case 'ROTATE': case 'ROTAR': case 'ROTA':
          handleSelectTool('rotate'); break;
        case 'SI': case 'MI': case 'MIRROR': case 'ESPEJO': case 'SIMETRIA':
          handleSelectTool('mirror'); break;
        case 'EI': case 'S': case 'STRETCH': case 'ESTIRAR': case 'ESTIRA':
          handleSelectTool('stretch'); break;
        case 'AL': case 'EX': case 'EXTEND': case 'ALARGAR': case 'ALARGA':
          handleSelectTool('extend'); break;
        case 'RR': case 'TR': case 'TRIM': case 'RECORTAR': case 'RECORTA':
          handleSelectTool('trim'); break;
        case 'CHA': case 'CHAMFER': case 'CHAFLAN':
          handleSelectTool('chamfer'); break;
        case 'MP': case 'F': case 'FILLET': case 'EMPALME':
          handleSelectTool('fillet'); break;
        case 'BR': case 'BREAK': case 'SEPARAR':
          handleSelectTool('break'); break;
        case 'DP': case 'X': case 'EXPLODE': case 'DESCOMP':
          handleModifyAction('explode'); break;
        case 'ES': case 'SC': case 'SCALE': case 'ESCALA': case 'ESCALA+':
          handleModifyAction('scale_up'); break;
        case 'ES-': case 'SC-': case 'ESCALA-':
          handleModifyAction('scale_down'); break;
        case 'MA': case 'AR': case 'ARRAY': case 'MATRIZ':
          handleModifyAction('array'); break;
        case 'IP': case 'MATCHPROP': case 'IGUALAR':
          if (selectedEntity) {
            setActiveColor(selectedEntity.color);
            setActiveLineWeight(selectedEntity.strokeWidth);
            if (selectedEntity.lineStyle) setActiveLineStyle(selectedEntity.lineStyle);
            logCmd('Propiedades igualadas desde el objeto seleccionado.', 'info');
          } else {
            logCmd('Selecciona un objeto primero para igualar propiedades.', 'error');
          }
          break;
        case 'DI': case 'DIST': case 'DISTANCIA':
          handleSelectTool('measure'); break;
        case 'AA': case 'AREA':
          handleSelectTool('area'); break;
        case 'LI': case 'LIST': case 'LISTAR':
          setCmdExpanded(true);
          if (selectedEntities.length === 0) {
            logCmd('LIST: No hay objetos seleccionados.', 'error');
          } else {
            selectedEntities.slice(0, 8).forEach((ent) => {
              const m = measureEntity(ent);
              const details: string[] = [
                `${ent.type.toUpperCase()}`,
                `Capa=${ent.layer}`,
                `Color=${ent.color}`,
              ];
              if (m.lengthPx > 0) details.push(`Long=${formatLength(m.lengthPx, measureUnit, metersPerPx)}`);
              if (m.areaPx2 && m.areaPx2 > 0) details.push(`Área=${formatArea(m.areaPx2, measureUnit, metersPerPx)}`);
              if (m.radiusPx) details.push(`R=${formatLength(m.radiusPx, measureUnit, metersPerPx)}`);
              if (m.angleDeg !== undefined) details.push(`∠=${m.angleDeg.toFixed(1)}°`);
              logCmd(`  · ${details.join(' | ')}`, 'info');
            });
            if (selectedEntities.length > 8) {
              logCmd(`  … y ${selectedEntities.length - 8} objeto(s) más.`, 'info');
            }
          }
          break;
        case 'Z': case 'ZE': case 'ZOOM': case 'ZOOMEXT':
          fitView(); logCmd('Zoom extensión aplicado.', 'info'); break;
        case 'ZW': case 'ZV': case 'ZOOMVENT':
          handleSelectTool('zoom_window'); break;
        case 'P': case 'PAN': case 'ENC': case 'ENCUADRE':
          handleSelectTool('pan'); break;
        case 'LA': case 'LAYER': case 'CAPA': case 'CAPAS':
          setShowLayersModal(true); break;
        case 'PR': case 'PROP': case 'PROPERTIES': case 'CH': case 'PROPIEDADES':
          setInspectorCollapsed((c) => !c); break;
        case 'OP': case 'OPTIONS': case 'CONFIG': case 'OPCIONES':
          setShowSettingsModal(true); break;
        case 'CAL': case 'QC': case 'QUICKCALC': case 'CALCULADORA':
          setShowCalcModal(true); break;
        case 'PLOT': case 'PRINT': case 'IMPRIMIR': case 'PLOTEAR':
          setShowPlotModal(true); break;
        case 'DXF': case 'DXFOUT': case 'EXPORTDXF':
          void handleExportDxf(); break;
        case 'PDF': case 'PDFOUT': case 'EXPORTPDF':
          void handleExportPdf(); break;
        case 'U': case 'UNDO': case 'DESHACER':
          undo(); logCmd('Acción deshecha.', 'info'); break;
        case 'REDO': case 'REHACER':
          redo(); logCmd('Acción rehecha.', 'info'); break;
        case 'SAVE': case 'QSAVE': case 'QS': case 'GUARDAR':
          saveNow(); logCmd('Plano guardado.', 'info'); break;
        case 'NEW': case 'QNEW': case 'NUEVO':
          handleNewBlankDrawing(); break;
        case 'MODEL': case 'MODELO':
          handleSelectLayout('model'); break;
        case 'LAYOUT': case 'HOJA': case 'PRESENTACION':
          handleCreateLayout(); break;
        case '3D': case '3DORBIT': case 'ESTUDIO3D':
          setActiveView('studio3d'); break;
        case 'GRID': case 'F7': case 'REJILLA':
          setShowGrid((g) => !g); break;
        case 'ORTHO': case 'F8': case 'ORTO':
          setOrthoMode((o) => !o); break;
        case 'OS': case 'F9': case 'OSNAP':
          setSnapEnabled((s) => !s); break;
        case 'ISO': case 'F5': case 'ISODRAFT':
          handleCycleIsoPlane(); break;
        case 'LWT': case 'ESPESOR':
          setShowLineWeights((v) => !v); break;
        case 'HELP': case '?': case 'AYUDA':
          setShowTutorialModal(true); break;
        default:
          logCmd(`Comando desconocido: "${trimmed}". Escribe AYUDA o L, PL, C, EQ, DI, LI, LA, PLOT.`, 'error');
          break;
      }
    },
    [
      lastTool,
      handleSelectTool,
      logCmd,
      canEdit,
      measureUnit,
      metersPerPx,
      handleAddEntity,
      activeColor,
      activeLineWeight,
      activeLineStyle,
      activeLayerId,
      effectivePlan.entities,
      effectivePlan.bodies,
      selectedEntityIds,
      selectedBodyIds,
      selectedEntities,
      selectedEntity,
      handleDeleteBodiesAndEntities,
      handleModifyAction,
      fitView,
      handleExportDxf,
      handleExportPdf,
      undo,
      redo,
      saveNow,
      handleNewBlankDrawing,
      handleSelectLayout,
      handleCreateLayout,
      handleCycleIsoPlane,
    ]
  );

  const handleToggleOsnapMode = useCallback((mode: OsnapMode) => {
    setOsnapSettings((prev) => ({...prev, [mode]: !prev[mode]}));
  }, []);

  // Global keyboard shortcuts (including Delete/Supr for ANY selection)
  useEffect(() => {
    if (!user) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing =
        target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (canEdit) saveNow();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        setShowPlotModal(true);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (!canEdit) return;
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        if (canEdit) redo();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'c' && !typing && selectedEntities.length > 0) {
        e.preventDefault();
        handleModifyAction('clip_copy');
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'v' && !typing && clipboardEntities.length > 0) {
        e.preventDefault();
        if (canEdit) handleModifyAction('clip_paste');
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'x' && !typing && selectedEntities.length > 0) {
        e.preventDefault();
        if (canEdit) handleModifyAction('clip_cut');
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'a' && !typing && activeView === 'canvas') {
        e.preventDefault();
        setSelectedEntityIds(activePlan.entities.map((ent) => ent.id));
        setSelectedBodyIds(activePlan.bodies.map((b) => b.id));
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key === '1') {
        e.preventDefault();
        setInspectorCollapsed((c) => !c);
        return;
      }
      if (e.key === 'F2') {
        e.preventDefault();
        setCmdExpanded((v) => !v);
        return;
      }
      if (e.key === 'F5') {
        e.preventDefault();
        setIsoPlane((prev) => {
          const order: IsoPlane[] = ['off', 'left', 'top', 'right'];
          const next = order[(order.indexOf(prev) + 1) % order.length];
          if (next !== 'off') setOrthoMode(true);
          return next;
        });
        return;
      }
      if (e.key === 'F7') {
        e.preventDefault();
        setShowGrid((g) => !g);
        return;
      }
      if (e.key === 'F8') {
        e.preventDefault();
        setOrthoMode((o) => !o);
        return;
      }
      if (e.key === 'F9') {
        e.preventDefault();
        setSnapEnabled((s) => !s);
        return;
      }

      if (typing || activeView !== 'canvas') return;
      const k = e.key.toLowerCase();
      if (k === 'delete' || k === 'backspace') {
        e.preventDefault();
        if (canEdit && (selectedBodyIds.length > 0 || selectedEntityIds.length > 0)) {
          handleDeleteBodiesAndEntities(selectedBodyIds, selectedEntityIds);
        }
        return;
      }
      if (k === 'v') handleSelectTool('select');
      else if (k === 'h') handleSelectTool('pan');
      else if (k === 'l') handleSelectTool('line');
      else if (k === 'p') handleSelectTool('polyline');
      else if (k === 'c') handleSelectTool('circle');
      else if (k === 'a') handleSelectTool('arc');
      else if (k === 'r') handleSelectTool('rect');
      else if (k === 'd') handleSelectTool('move');
      else if (k === 't') handleSelectTool('text');
      else if (k === 'm') handleSelectTool('move');
      else if (k === 'e' || k === 'b') handleSelectTool('erase');
      else if (k === 'o') handleSelectTool('offset');
      else if (k === 'g') handleSelectTool('rotate');
      else if (k === 'i') handleSelectTool('mirror');
      else if (k === 's') handleSelectTool('stretch');
      else if (k === 'x') handleSelectTool('extend');
      else if (k === 'f') fitView();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    user,
    canEdit,
    activeView,
    activePlan.entities,
    activePlan.bodies,
    fitView,
    undo,
    redo,
    saveNow,
    selectedEntities.length,
    selectedEntityIds,
    selectedBodyIds,
    clipboardEntities.length,
    handleModifyAction,
    handleDeleteBodiesAndEntities,
    handleSelectTool,
  ]);

  if (!authReady) {
    return (
      <div className="h-screen w-screen bg-black text-neutral-300 flex items-center justify-center gap-2 text-xs">
        <Loader2 className="w-4 h-4 animate-spin text-sky-400" />
        Verificando acceso laboral...
      </div>
    );
  }

  if (!user) {
    return <LoginScreen />;
  }

  return (
    <div className="h-screen w-screen flex flex-col bg-black text-neutral-100 overflow-hidden">
      <TopBar
        activeView={activeView}
        onChangeView={setActiveView}
        planName={activePlan.name}
        isNetDrawing={isNetDrawing}
        onNewBlankDrawing={handleNewBlankDrawing}
        onNewBasicNet={handleNewBasicNet}
        onLoadVichuquenTemplate={handleLoadVichuquenTemplate}
        onSaveNow={saveNow}
        onSaveAsCopy={handleSaveAsCopy}
        onExportJson={() => exportPlanJson(activePlan)}
        onImportJson={importPlanJson}
        onImportPdf={handleImportPdf}
        onImportDwg={handleImportDwg}
        onClearCanvas={handleClearCanvas}
        onExportPdf={() => handleExportPdf()}
        onExportDxf={handleExportDxf}
        onExportRaster={handleExportRaster}
        onPrint={() => setShowPlotModal(true)}
        onOpenAbout={() => setShowAboutModal(true)}
        onOpenTutorial={() => setShowTutorialModal(true)}
        onOpenSettings={() => setShowSettingsModal(true)}
      />

      {activeView === 'canvas' && (
        <>
          <AutoCadRibbon
            activeTool={activeTool}
            onSelectTool={handleSelectTool}
            activeColor={activeColor}
            onSelectColor={handleSelectColor}
            activeLineWeight={activeLineWeight}
            onSelectLineWeight={handleSelectLineWeight}
            activeLineStyle={activeLineStyle}
            onSelectLineStyle={handleSelectLineStyle}
            activeHatchPattern={activeHatchPattern}
            onSelectHatchPattern={handleSelectHatchPattern}
            layers={layers}
            activeLayerId={activeLayerId}
            onSelectLayer={setActiveLayerId}
            onToggleLayerVisible={handleToggleLayerVisible}
            onToggleLayerLock={handleToggleLayerLock}
            onOpenLayersManager={() => setShowLayersModal(true)}
            onMatchLayer={() => {
              if (selectedEntityIds.length > 0) {
                handleUpdateEntities(selectedEntityIds, {layer: activeLayerId});
              }
            }}
            onMatchProperties={() => {
              if (selectedEntity) {
                setActiveColor(selectedEntity.color);
                setActiveLineWeight(selectedEntity.strokeWidth);
                if (selectedEntity.lineStyle) setActiveLineStyle(selectedEntity.lineStyle);
                if (selectedEntity.hatchPattern) setActiveHatchPattern(selectedEntity.hatchPattern);
              }
            }}
            selectedBlockKind={selectedBlockKind}
            onSelectBlockKind={setSelectedBlockKind}
            hasSelectedEntity={selectedEntityIds.length > 0}
            selectedCount={selectedEntityIds.length}
            hasClipboard={clipboardEntities.length > 0}
            canUndo={canUndo}
            canRedo={canRedo}
            onUndo={undo}
            onRedo={redo}
            onModifyAction={handleModifyAction}
            onOpenCalculator={() => setShowCalcModal(true)}
            onImportPdf={canEdit ? handleImportPdf : undefined}
            onImportDwg={canEdit ? handleImportDwg : undefined}
            onExportDxf={handleExportDxf}
            onExportPdf={() => handleExportPdf()}
            onExportRaster={handleExportRaster}
            onExportJson={() => exportPlanJson(activePlan)}
            onOpenPlot={() => setShowPlotModal(true)}
            onOpenSettings={() => setShowSettingsModal(true)}
            onOpenStudio3d={() => setActiveView('studio3d')}
            onOpenTutorial={() => setShowTutorialModal(true)}
            onToggleInspector={() => setInspectorCollapsed((c) => !c)}
            onToggleGrid={() => setShowGrid((g) => !g)}
            showGrid={showGrid}
            onToggleLineWeights={() => setShowLineWeights((v) => !v)}
            showLineWeights={showLineWeights}
            isoPlane={isoPlane}
            onCycleIsoPlane={handleCycleIsoPlane}
            onToggleCommandHistory={() => setCmdExpanded((v) => !v)}
            onCreateLayout={canEdit ? handleCreateLayout : undefined}
            onZoomIn={() => setZoom((z) => Math.min(250, z * 1.25))}
            onZoomOut={() => setZoom((z) => Math.max(0.02, z / 1.25))}
            onFitView={fitView}
            isNetDrawing={isNetDrawing}
          />

          <div className="flex-1 flex min-h-0 overflow-hidden">
            <div ref={canvasWrapRef} className="flex-1 flex flex-col min-w-0 min-h-0 relative">
              <CadCanvas
                svgRef={svgRef}
                plan={effectivePlan}
                layers={layers}
                activeLayerId={activeLayerId}
                activeTool={activeTool}
                activeColor={activeColor}
                activeLineWeight={activeLineWeight}
                activeLineStyle={activeLineStyle}
                activeHatchPattern={activeHatchPattern}
                selectedBlockKind={selectedBlockKind}
                selectedBodyIds={selectedBodyIds}
                selectedEntityIds={selectedEntityIds}
                showGrid={showGrid}
                orthoMode={orthoMode}
                isoPlane={isoPlane}
                snapEnabled={snapEnabled}
                osnapSettings={osnapSettings}
                showTables={showTables}
                showLineWeights={showLineWeights}
                measureUnit={measureUnit}
                zoom={zoom}
                pan={pan}
                onChangeZoom={setZoom}
                onChangePan={setPan}
                onCursorMove={setCursorWorld}
                onSelectBodies={setSelectedBodyIds}
                onSelectEntities={setSelectedEntityIds}
                onAddEntity={handleAddEntity}
                onAddMultipleEntities={handleAddMultipleEntities}
                onUpdateEntity={(id, patch) => handleUpdateEntities([id], patch)}
                onReplaceEntities={handleReplaceEntities}
                onMoveEntities={handleMoveEntities}
                onDeleteEntities={handleDeleteEntities}
                onDeleteBodiesAndEntities={handleDeleteBodiesAndEntities}
                onColorChange={handleSelectColor}
                onLineWeightChange={handleSelectLineWeight}
                onLineStyleChange={handleSelectLineStyle}
                onLiveMeasureChange={setCanvasLiveMeasure}
                onSelectTool={handleSelectTool}
                cadSettings={cadSettings}
                lastTool={lastTool}
                hasClipboard={clipboardEntities.length > 0}
                onContextAction={handleContextAction}
                onOpenSettings={() => setShowSettingsModal(true)}
                onFitView={fitView}
                onCycleIsoPlane={handleCycleIsoPlane}
                onOpenStudio3d={() => setActiveView('studio3d')}
                readOnly={isViewer}
                modelEntities={activePlan.entities}
                modelTransform={activePlan.modelTransform}
                activeViewports={activeLayout?.viewports}
                isPaperSheet={Boolean(activeLayout?.isPaperSheet)}
                paperSheetBounds={activeLayout?.sheetBounds}
              />

              {/* Compact AutoCAD Viewport Quick-Jump bar (Plantas / Model Space views) */}
              {quickViewports.length > 0 && (
                <div className="absolute top-2.5 left-2.5 z-20 flex items-center gap-1 bg-[#0b1018]/90 border border-[#2a3444] rounded px-1.5 py-1 shadow-lg backdrop-blur-sm max-w-[85%] overflow-x-auto print:hidden">
                  <button
                    type="button"
                    onClick={fitView}
                    className="px-2 py-0.5 rounded text-[10.5px] font-medium text-neutral-200 hover:bg-[#1b2434] whitespace-nowrap cursor-pointer"
                    title="Ver todo el plano"
                  >
                    Todo
                  </button>
                  {primaryPaperLayout && activeLayoutId === 'model' && (
                    <button
                      type="button"
                      onClick={() => handleSelectLayout(primaryPaperLayout.id)}
                      className="px-2 py-0.5 rounded text-[10.5px] font-medium bg-amber-500/20 text-amber-200 border border-amber-400/40 hover:bg-amber-500/30 whitespace-nowrap cursor-pointer"
                      title={`Abrir hoja de presentación "${primaryPaperLayout.name}"`}
                    >
                      Ver hoja: {primaryPaperLayout.name}
                    </button>
                  )}
                  {quickViewports.map((vp, idx) => (
                    <button
                      key={vp.id}
                      type="button"
                      onClick={() => handleFocusViewport(vp)}
                      className="px-2 py-0.5 rounded text-[10.5px] font-medium text-sky-200 hover:bg-sky-500/20 border border-sky-400/25 whitespace-nowrap cursor-pointer"
                      title={`Acercar a ${vp.name || `Vista ${idx + 1}`}`}
                    >
                      {vp.name || `Vista ${idx + 1}`}
                    </button>
                  ))}
                </div>
              )}

              {toastMsg && (
                <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 px-3.5 py-2 rounded bg-[#0c1522]/95 border border-sky-400/50 text-sky-100 text-xs shadow-xl pointer-events-none print:hidden">
                  {toastMsg}
                </div>
              )}

              {isViewer && (
                <div className="absolute bottom-3 right-3 px-2.5 py-1 rounded bg-sky-500/15 border border-sky-400/40 text-sky-200 text-[11px] pointer-events-none print:hidden">
                  Modo Lector · Solo visualización, medición y exportación
                </div>
              )}

              {!isOnline && (
                <div className="absolute bottom-3 left-3 px-2.5 py-1 rounded bg-amber-500/15 border border-amber-500/40 text-amber-300 text-[11px] pointer-events-none print:hidden">
                  Modo sin conexión activo · Cambios guardados en caché local
                </div>
              )}
            </div>

            <BodyInspector
              collapsed={inspectorCollapsed}
              onToggleCollapse={() => setInspectorCollapsed((c) => !c)}
              selectedBody={selectedBody}
              selectedBodyIds={selectedBodyIds}
              selectedBodyIndex={selectedBodyIndex}
              totalBodies={activePlan.bodies.length}
              selectedEntities={selectedEntities}
              layers={layers}
              bom={bom}
              onUpdateBody={handleUpdateBody}
              onInsertBody={handleInsertBody}
              onDuplicateBody={handleDuplicateBody}
              onMoveBody={handleMoveBody}
              onDeleteBody={handleDeleteBody}
              onDeleteEntities={handleDeleteEntities}
              onDeleteSelection={handleDeleteBodiesAndEntities}
              onUpdateEntities={handleUpdateEntities}
              onOpenMaterialsView={() => setActiveView('materials')}
              isNetDrawing={isNetDrawing}
              measureUnit={measureUnit}
              metersPerPx={metersPerPx}
              needsTemplateExplode={needsTemplateExplode}
              onExplodeTemplate={handleExplodeLegacyTemplate}
              onExplodeSelected={handleExplodeSelected}
              onQuickDimensionEntity={handleQuickDimensionEntity}
            />
          </div>

          <CommandLine
            history={cmdHistory}
            expanded={cmdExpanded}
            onToggleExpanded={() => setCmdExpanded((v) => !v)}
            onExecute={handleExecuteCommand}
            activePrompt={activeTool !== 'select' ? activeTool.toUpperCase() : undefined}
            inputRef={cmdInputRef}
          />

          <DrawingTabsBar
            plans={plans}
            activePlanId={activePlanId}
            onSelectPlan={selectPlan}
            onNewBlankDrawing={handleNewBlankDrawing}
            onClosePlan={deletePlan}
            layouts={activePlan.layouts}
            activeLayoutId={activeLayoutId}
            onSelectLayout={handleSelectLayout}
            onCreateLayout={canEdit ? handleCreateLayout : undefined}
            onDeleteLayout={canEdit ? handleDeleteLayout : undefined}
            readOnly={isViewer}
          />

          {dwgProgress && (
            <div className="h-[3px] w-full bg-[#111824] shrink-0 overflow-hidden print:hidden">
              <div
                className="h-full bg-sky-400 transition-all duration-150 ease-out"
                style={{width: `${Math.max(0, Math.min(100, Math.round(dwgProgress.percent)))}%`}}
              />
            </div>
          )}

          <StatusBar
            cursorWorld={cursorWorld}
            zoom={zoom}
            activeTool={activeTool}
            activeLayerName={activeLayer.name}
            showGrid={showGrid}
            onToggleGrid={() => setShowGrid((g) => !g)}
            orthoMode={orthoMode}
            onToggleOrtho={() => setOrthoMode((o) => !o)}
            isoPlane={isoPlane}
            onChangeIsoPlane={handleChangeIsoPlane}
            snapEnabled={snapEnabled}
            onToggleSnap={() => setSnapEnabled((s) => !s)}
            osnapSettings={osnapSettings}
            onToggleOsnapMode={handleToggleOsnapMode}
            showTables={showTables}
            onToggleTables={() => setShowTables((t) => !t)}
            showLineWeights={showLineWeights}
            onToggleLineWeights={() => setShowLineWeights((v) => !v)}
            activeLineWeight={activeLineWeight}
            onChangeActiveLineWeight={handleSelectLineWeight}
            measureUnit={measureUnit}
            onChangeMeasureUnit={handleChangeMeasureUnit}
            metersPerPx={metersPerPx}
            liveMeasure={liveMeasure}
            isNetDrawing={isNetDrawing}
            hasPdfBackground={Boolean(activePlan.pdfBackgroundDataUrl)}
            showPdfBackground={activePlan.showPdfBackground !== false}
            onTogglePdfBackground={handleTogglePdfBackground}
            bodyCount={bom.totalBodies}
            entityCount={effectivePlan.entities.length}
            selectedCount={selectedEntityIds.length + (isNetDrawing ? selectedBodyIds.length : 0)}
            importProgress={dwgProgress}
            importError={dwgError}
            onDismissImportError={() => setDwgError(null)}
          />
        </>
      )}

      {activeView === 'studio3d' && (
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          <Cad3DWorkspace
            plan={activePlan}
            onUpdateObjects3D={handleUpdateObjects3D}
            readOnly={isViewer}
          />
        </div>
      )}

      {activeView === 'materials' && isNetDrawing && (
        <MaterialsView
          plan={activePlan}
          bom={bom}
          onExportPdf={handleExportPdf}
          onJumpToBody={(id) => {
            setSelectedBodyId(id);
            setInspectorCollapsed(false);
            setActiveView('canvas');
          }}
        />
      )}

      {activeView === 'plans' && (
        <PlansView
          plans={plans}
          activePlanId={activePlanId}
          onSelectPlan={(id) => {
            selectPlan(id);
            setActiveView('canvas');
          }}
          onUpdatePlanMeta={(patch) =>
            updateActivePlan((prev) => ({...prev, ...patch}), false, {
              action: 'plan_update',
              summary: 'Actualizó datos generales del plano',
            })
          }
          onCreatePlan={(newPlan) => {
            addPlan(newPlan);
            setActiveView('canvas');
          }}
          onDuplicatePlan={duplicatePlan}
          onDeletePlan={deletePlan}
          onExportJson={exportPlanJson}
          onImportJson={importPlanJson}
          onImportPdf={handleImportPdf}
          onImportDwg={handleImportDwg}
          onResetDefault={resetToDefault}
        />
      )}

      {activeView === 'history' && <HistoryView />}

      {activeView === 'users' && isAdmin && <UsersView />}

      {showLayersModal && (
        <LayersManagerModal
          layers={layers}
          activeLayerId={activeLayerId}
          onClose={() => setShowLayersModal(false)}
          onSelectActive={setActiveLayerId}
          onAddLayer={handleAddLayer}
          onToggleVisible={handleToggleLayerVisible}
          onToggleLock={handleToggleLayerLock}
          onDeleteLayer={handleDeleteLayer}
        />
      )}

      {showCalcModal && (
        <QuickCalcModal
          onClose={() => setShowCalcModal(false)}
          measureUnit={measureUnit}
          metersPerPx={metersPerPx}
          liveMeasure={liveMeasure}
          isNetDrawing={isNetDrawing}
        />
      )}

      {showPlotModal && (
        <PlotModal
          plan={effectivePlan}
          onClose={() => setShowPlotModal(false)}
          onPrint={handlePlotPrint}
          onExportPdf={handleExportPdf}
        />
      )}

      {showAboutModal && (
        <AboutModal onClose={() => setShowAboutModal(false)} />
      )}

      {showTutorialModal && (
        <TutorialModal onClose={() => setShowTutorialModal(false)} />
      )}

      {showSettingsModal && (
        <CadSettingsModal
          settings={cadSettings}
          onChangeSettings={handleUpdateCadSettings}
          showGrid={showGrid}
          onToggleGrid={() => setShowGrid((g) => !g)}
          orthoMode={orthoMode}
          onToggleOrtho={() => setOrthoMode((o) => !o)}
          snapEnabled={snapEnabled}
          onToggleSnap={() => setSnapEnabled((s) => !s)}
          osnapSettings={osnapSettings}
          onToggleOsnapMode={handleToggleOsnapMode}
          measureUnit={measureUnit}
          onChangeMeasureUnit={handleChangeMeasureUnit}
          metersPerPx={metersPerPx}
          onChangeMetersPerPx={handleChangeMetersPerPx}
          onClose={() => setShowSettingsModal(false)}
        />
      )}

      {dwgProgress && activeView !== 'canvas' && (
        <div className="fixed bottom-0 inset-x-0 z-50 bg-[#0b0e13] border-t border-sky-400/40 px-4 py-1.5 flex items-center gap-3 text-xs text-sky-100 print:hidden">
          <span className="truncate flex-1">{dwgProgress.message}</span>
          <div className="w-40 h-1.5 rounded-full bg-[#1a2230] overflow-hidden shrink-0">
            <div
              className="h-full bg-sky-400 transition-all duration-150 ease-out"
              style={{width: `${Math.max(0, Math.min(100, Math.round(dwgProgress.percent)))}%`}}
            />
          </div>
          <span className="font-mono font-semibold text-sky-300 tabular-nums w-9 text-right">
            {Math.max(0, Math.min(100, Math.round(dwgProgress.percent)))}%
          </span>
        </div>
      )}
    </div>
  );
}
