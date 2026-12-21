import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Loader2} from 'lucide-react';
import {AboutModal} from './components/AboutModal';
import {AutoCadRibbon} from './components/AutoCadRibbon';
import {BodyInspector} from './components/BodyInspector';
import {CadCanvas} from './components/CadCanvas';
import {DrawingTabsBar} from './components/DrawingTabsBar';
import {HistoryView} from './components/HistoryView';
import {LoginScreen} from './components/LoginScreen';
import {MaterialsView} from './components/MaterialsView';
import {PlansView} from './components/PlansView';
import {PlotModal} from './components/PlotModal';
import {LayersManagerModal, QuickCalcModal} from './components/QuickToolsModal';
import {StatusBar} from './components/StatusBar';
import {TopBar, type WorkspaceView} from './components/TopBar';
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
import {
  DEFAULT_LAYERS,
  DEFAULT_OSNAP_SETTINGS,
  type BlockKind,
  type CadEntity,
  type CadLayer,
  type CadTool,
  type HatchPatternType,
  type LineStyleType,
  type NetBody,
  type OsnapMode,
  type OsnapSettings,
  type Point2D,
} from './types/net';
import {exportSvgToRaster, type RasterExportMode} from './utils/imageExport';
import {computePlanLayout} from './utils/layout';
import {calculateBillOfMaterials} from './utils/materials';
import {exportPlanToPDF} from './utils/pdfExport';
import {printPlanWithPlotSettings} from './utils/plotPrint';
import type {PlotSettings} from './types/plot';

export default function App() {
  const {user, authReady, isAdmin, canEdit, isViewer, recordAuditEvent} = useAuth();
  const isOnline = useOnlineStatus();
  const {
    plans,
    activePlan,
    activePlanId,
    lastSavedAt,
    syncStatus,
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

  const [selectedBodyIds, setSelectedBodyIds] = useState<string[]>(() =>
    activePlan.bodies[0]?.id ? [activePlan.bodies[0].id] : []
  );
  const selectedBodyId = selectedBodyIds[0] ?? null;
  const setSelectedBodyId = useCallback((id: string | null) => {
    setSelectedBodyIds(id ? [id] : []);
  }, []);
  const [selectedEntityIds, setSelectedEntityIds] = useState<string[]>([]);
  const [inspectorCollapsed, setInspectorCollapsed] = useState(false);

  const [showGrid, setShowGrid] = useState(true);
  const [orthoMode, setOrthoMode] = useState(false);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [osnapSettings, setOsnapSettings] = useState<OsnapSettings>(DEFAULT_OSNAP_SETTINGS);
  const [showTables, setShowTables] = useState(true);
  const [zoom, setZoom] = useState(0.9);
  const [pan, setPan] = useState<Point2D>({x: 120, y: 120});
  const [cursorWorld, setCursorWorld] = useState<Point2D>({x: 0, y: 0});
  const canvasWrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const layers: CadLayer[] =
    activePlan.layers && activePlan.layers.length > 0
      ? activePlan.layers
      : DEFAULT_LAYERS;

  const activeLayer = layers.find((l) => l.id === activeLayerId) ?? layers[0];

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

  const fitView = useCallback(() => {
    const el = canvasWrapRef.current;
    const vw = el?.clientWidth || window.innerWidth - 360;
    const vh = el?.clientHeight || window.innerHeight - 200;
    if (activePlan.bodies.length === 0 && activePlan.entities.length === 0) {
      setZoom(1);
      setPan({x: Math.round(vw / 2), y: Math.round(vh / 2)});
      return;
    }
    const zx = (vw - 48) / Math.max(layout.canvasWidth, 400);
    const zy = (vh - 48) / Math.max(layout.canvasHeight, 300);
    const nextZoom = Math.min(1.6, Math.max(0.22, Math.min(zx, zy)));
    setZoom(nextZoom);
    setPan({
      x: Math.round((vw - layout.canvasWidth * nextZoom) / 2),
      y: Math.round((vh - layout.canvasHeight * nextZoom) / 2),
    });
  }, [activePlan.bodies.length, activePlan.entities.length, layout.canvasWidth, layout.canvasHeight]);

  useEffect(() => {
    if (!user) return;
    const id = requestAnimationFrame(fitView);
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePlanId, user]);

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

  // Keep viewers on read-only tools & out of admin-only views
  useEffect(() => {
    if (isViewer && activeTool !== 'select' && activeTool !== 'pan' && activeTool !== 'measure') {
      setActiveTool('select');
    }
    if (!isAdmin && activeView === 'users') {
      setActiveView('canvas');
    }
  }, [isViewer, isAdmin, activeTool, activeView]);

  const handleSelectTool = useCallback(
    (tool: CadTool) => {
      if (isViewer && tool !== 'select' && tool !== 'pan' && tool !== 'measure') {
        return;
      }
      setActiveTool(tool);
    },
    [isViewer]
  );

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

  // AutoCAD Modify / Groups / Clipboard actions
  const handleModifyAction = useCallback(
    (
      action:
        | 'rotate'
        | 'mirror'
        | 'scale_up'
        | 'scale_down'
        | 'offset'
        | 'array'
        | 'fillet'
        | 'trim'
        | 'stretch'
        | 'group'
        | 'ungroup'
        | 'clip_copy'
        | 'clip_cut'
        | 'clip_paste'
    ) => {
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
      if (action === 'rotate') {
        handleUpdateEntities(selectedEntityIds, {
          rotation: ((selectedEntity?.rotation ?? 0) + 15) % 360,
        });
        return;
      }
      if (action === 'mirror' && selectedEntity) {
        const cx =
          selectedEntity.points.reduce((a, p) => a + p.x, 0) /
          Math.max(1, selectedEntity.points.length);
        handleUpdateEntities([selectedEntity.id], {
          points: selectedEntity.points.map((p) => ({x: cx - (p.x - cx), y: p.y})),
        });
        return;
      }
      if ((action === 'scale_up' || action === 'scale_down') && selectedEntity) {
        const factor = action === 'scale_up' ? 1.2 : 0.85;
        const cx =
          selectedEntity.points.reduce((a, p) => a + p.x, 0) /
          Math.max(1, selectedEntity.points.length);
        const cy =
          selectedEntity.points.reduce((a, p) => a + p.y, 0) /
          Math.max(1, selectedEntity.points.length);
        handleUpdateEntities([selectedEntity.id], {
          points: selectedEntity.points.map((p) => ({
            x: cx + (p.x - cx) * factor,
            y: cy + (p.y - cy) * factor,
          })),
        });
        return;
      }
      if (action === 'stretch' && selectedEntity) {
        const cx =
          selectedEntity.points.reduce((a, p) => a + p.x, 0) /
          Math.max(1, selectedEntity.points.length);
        handleUpdateEntities([selectedEntity.id], {
          points: selectedEntity.points.map((p) => ({
            x: cx + (p.x - cx) * 1.25,
            y: p.y,
          })),
        });
        return;
      }
      if (action === 'offset' && selectedEntity) {
        const clone: CadEntity = {
          ...JSON.parse(JSON.stringify(selectedEntity)),
          id: `ent-${Date.now()}`,
          points: selectedEntity.points.map((p) => ({x: p.x + 18, y: p.y + 18})),
        };
        handleAddEntity(clone);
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
      if (action === 'fillet' && selectedEntity) {
        handleUpdateEntities([selectedEntity.id], {
          cornerRadius: ((selectedEntity.cornerRadius ?? 0) + 8) % 32,
        });
        return;
      }
      if (action === 'trim' && selectedEntity && selectedEntity.points.length >= 2) {
        const [p1, p2] = selectedEntity.points;
        handleUpdateEntities([selectedEntity.id], {
          points: [p1, {x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2}],
        });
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
      clipboardEntities,
      selectedEntities,
      selectedEntity,
      selectedEntityIds,
      handleAddEntity,
      handleDeleteEntities,
      handleUpdateEntities,
      updateActivePlan,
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
      (prev) => ({...prev, bodies: [], entities: []}),
      true,
      {action: 'plan_update', summary: 'Limpió el contenido del lienzo'}
    );
    setSelectedEntityIds([]);
    setSelectedBodyId(null);
  }, [canEdit, updateActivePlan, setSelectedBodyId]);

  const handleExportPdf = useCallback(
    async (settings?: PlotSettings) => {
      await exportPlanToPDF(activePlan, settings);
      await recordAuditEvent({
        action: 'pdf_export',
        planId: activePlan.id,
        planName: activePlan.name,
        summary: `Exportó plano PDF (${settings?.paperSize?.toUpperCase() ?? 'A3'}) "${activePlan.name}"`,
      });
    },
    [activePlan, recordAuditEvent]
  );

  const handlePlotPrint = useCallback(
    async (settings: PlotSettings) => {
      await printPlanWithPlotSettings(svgRef.current, activePlan, settings);
      await recordAuditEvent({
        action: 'pdf_export',
        planId: activePlan.id,
        planName: activePlan.name,
        summary: `Ploteó/imprimió plano (${settings.paperSize.toUpperCase()}, ${settings.orientation}) "${activePlan.name}"`,
      });
    },
    [activePlan, recordAuditEvent]
  );

  const handleExportRaster = useCallback(
    async (mode: RasterExportMode) => {
      await exportSvgToRaster(svgRef.current, activePlan, mode);
    },
    [activePlan]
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
      else if (k === 'd') handleSelectTool('dimension');
      else if (k === 't') handleSelectTool('text');
      else if (k === 'm') handleSelectTool('move');
      else if (k === 'e') handleSelectTool('erase');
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
        onNewBlankDrawing={handleNewBlankDrawing}
        onNewBasicNet={handleNewBasicNet}
        onLoadVichuquenTemplate={handleLoadVichuquenTemplate}
        onSaveNow={saveNow}
        onSaveAsCopy={handleSaveAsCopy}
        onExportJson={() => exportPlanJson(activePlan)}
        onImportJson={importPlanJson}
        onClearCanvas={handleClearCanvas}
        onExportPdf={() => handleExportPdf()}
        onExportRaster={handleExportRaster}
        onPrint={() => setShowPlotModal(true)}
        onOpenAbout={() => setShowAboutModal(true)}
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
            onZoomIn={() => setZoom((z) => Math.min(4.5, z * 1.2))}
            onZoomOut={() => setZoom((z) => Math.max(0.22, z / 1.2))}
            onFitView={fitView}
          />

          <div className="flex-1 flex min-h-0 overflow-hidden">
            <div ref={canvasWrapRef} className="flex-1 flex flex-col min-w-0 min-h-0 relative">
              <CadCanvas
                svgRef={svgRef}
                plan={activePlan}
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
                snapEnabled={snapEnabled}
                osnapSettings={osnapSettings}
                showTables={showTables}
                zoom={zoom}
                pan={pan}
                onChangeZoom={setZoom}
                onChangePan={setPan}
                onCursorMove={setCursorWorld}
                onSelectBodies={setSelectedBodyIds}
                onSelectEntities={setSelectedEntityIds}
                onAddEntity={handleAddEntity}
                onUpdateEntity={(id, patch) => handleUpdateEntities([id], patch)}
                onMoveEntities={handleMoveEntities}
                onDeleteEntities={handleDeleteEntities}
                onDeleteBodiesAndEntities={handleDeleteBodiesAndEntities}
                onColorChange={handleSelectColor}
                onLineWeightChange={handleSelectLineWeight}
                onLineStyleChange={handleSelectLineStyle}
                readOnly={isViewer}
              />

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
            />
          </div>

          <DrawingTabsBar
            plans={plans}
            activePlanId={activePlanId}
            onSelectPlan={selectPlan}
            onNewBlankDrawing={handleNewBlankDrawing}
            onClosePlan={deletePlan}
            readOnly={isViewer}
          />

          <StatusBar
            cursorWorld={cursorWorld}
            zoom={zoom}
            activeTool={activeTool}
            activeLayerName={activeLayer.name}
            showGrid={showGrid}
            onToggleGrid={() => setShowGrid((g) => !g)}
            orthoMode={orthoMode}
            onToggleOrtho={() => setOrthoMode((o) => !o)}
            snapEnabled={snapEnabled}
            onToggleSnap={() => setSnapEnabled((s) => !s)}
            osnapSettings={osnapSettings}
            onToggleOsnapMode={handleToggleOsnapMode}
            showTables={showTables}
            onToggleTables={() => setShowTables((t) => !t)}
            lastSavedAt={lastSavedAt}
            syncStatus={syncStatus}
            bodyCount={bom.totalBodies}
            entityCount={activePlan.entities.length}
            selectedCount={selectedEntityIds.length + selectedBodyIds.length}
          />
        </>
      )}

      {activeView === 'materials' && (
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

      {showCalcModal && <QuickCalcModal onClose={() => setShowCalcModal(false)} />}

      {showPlotModal && (
        <PlotModal
          plan={activePlan}
          onClose={() => setShowPlotModal(false)}
          onPrint={handlePlotPrint}
          onExportPdf={handleExportPdf}
        />
      )}

      {showAboutModal && (
        <AboutModal onClose={() => setShowAboutModal(false)} />
      )}
    </div>
  );
}
