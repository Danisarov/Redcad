import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Loader2} from 'lucide-react';
import {AboutModal} from './components/AboutModal';
import {AutoCadRibbon, type RibbonModifyAction} from './components/AutoCadRibbon';
import {BodyInspector} from './components/BodyInspector';
import {Cad3DWorkspace} from './components/Cad3DWorkspace';
import {CadCanvas, type LiveMeasureInfo} from './components/CadCanvas';
import {CadSettingsModal} from './components/CadSettingsModal';
import type {ContextMenuAction} from './components/CanvasContextMenu';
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
import {importDwgOrDxfToPlan, type DwgImportProgress} from './utils/dwgImport';
import {importPdfToPlan} from './utils/pdfImport';
import {computeDimensionGeometry, formatDimensionLabel} from './utils/dimGeometry';
import {printPlanWithPlotSettings} from './utils/plotPrint';
import {getMetersPerPx} from './utils/units';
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
  const effectivePlan = useMemo(() => {
    if (activeLayoutId === 'model' || !activePlan.layouts?.length) return activePlan;
    const found = activePlan.layouts.find((l) => l.id === activeLayoutId);
    if (!found) return activePlan;
    return {
      ...activePlan,
      bodies: [],
      entities: found.entities,
      bodiesConvertedToEntities: true,
    };
  }, [activePlan, activeLayoutId]);

  const handleSelectLayout = useCallback(
    (layoutId: string) => {
      updateActivePlan((prev) => ({...prev, activeLayoutId: layoutId}), false);
      setSelectedEntityIds([]);
      setSelectedBodyIds([]);
    },
    [updateActivePlan]
  );

  const fitView = useCallback(() => {
    const el = canvasWrapRef.current;
    const vw = el?.clientWidth || window.innerWidth - 360;
    const vh = el?.clientHeight || window.innerHeight - 200;

    if (effectivePlan.bodies.length === 0 && effectivePlan.entities.length === 0) {
      setZoom(1);
      setPan({x: Math.round(vw / 2), y: Math.round(vh / 2)});
      return;
    }

    // Exact entity bounding box for imported DWGs, DXFs, PDFs, blank drawings, and Paper Space layouts
    if (effectivePlan.bodies.length === 0 || effectivePlan.bodiesConvertedToEntities) {
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const ent of effectivePlan.entities) {
        for (const p of ent.points) {
          if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
          if (p.x < minX) minX = p.x;
          if (p.y < minY) minY = p.y;
          if (p.x > maxX) maxX = p.x;
          if (p.y > maxY) maxY = p.y;
        }
      }
      if (Number.isFinite(minX) && Number.isFinite(maxX)) {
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
    effectivePlan.bodies.length,
    effectivePlan.entities,
    effectivePlan.bodiesConvertedToEntities,
    layout.canvasWidth,
    layout.canvasHeight,
  ]);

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
        if (res.blockExpandedCount > 0) parts.push(`${res.blockExpandedCount} bloques`);
        const truncNote = res.truncated ? ' (plano muy denso, limitado a 32.000 trazos)' : '';
        showToast(
          `${res.format} cargado: ${parts.join(', ')} · Escala: ${res.unitLabel}${truncNote}.`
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
            onZoomIn={() => setZoom((z) => Math.min(20, z * 1.25))}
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
                readOnly={isViewer}
              />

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

          <DrawingTabsBar
            plans={plans}
            activePlanId={activePlanId}
            onSelectPlan={selectPlan}
            onNewBlankDrawing={handleNewBlankDrawing}
            onClosePlan={deletePlan}
            layouts={activePlan.layouts}
            activeLayoutId={activeLayoutId}
            onSelectLayout={handleSelectLayout}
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
