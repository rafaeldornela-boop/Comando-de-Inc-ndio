import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AudioSettings,
  loadAudioSettings,
  saveAudioSettings,
  soundEngine,
} from './audio/soundEngine';
import { OpsDrawerTab } from './components/CommandCenterDrawer';
import { CityDutyModal } from './components/CityDutyModal';
import { ConfirmActionDialog } from './components/ConfirmActionDialog';
import { DispatchPrepScreen } from './components/DispatchPrepScreen';
import { OutcomeModal, PauseModal } from './components/GameModals';
import { SettingsModal } from './components/SettingsModal';
import { StationScreen } from './components/StationScreen';
import { TacticalBottomDock, TacticalOverlays, TacticalTopBar } from './components/TacticalHUD';
import { TitleScreen } from './components/TitleScreen';
import { TrainingCenterModal } from './components/TrainingCenterModal';
import {
  GraphicsQualityPreference,
  GraphicsQualityTier,
  loadGraphicsQualityPreference,
  saveGraphicsQualityPreference,
} from './scene3d/graphicsQuality';
import {
  FloorViewFilter,
  SceneActionFx,
  SceneVisualOptions,
} from './scene3d/TacticalScene3D';
import { TacticalViewport3D } from './scene3d/TacticalViewport3D';
import { DEFAULT_SCENE_VISUAL_OPTIONS } from './scene3d/visualOptions';
import {
  getSelectedFirefighter,
  performBreach,
  performCallReinforcement,
  performCarryOrDrop,
  performDisconnectHoseLine,
  performFightFire,
  performFirstAid,
  performFoamAttack,
  performHoseLineAction,
  performInspect,
  performIsolate,
  performLadderAction,
  performMove,
  performPositionTruck,
  performProtect,
  performReconnectBestHoseLine,
  performRefillTruckFromHydrant,
  performResupply,
  performSupport,
  performThermalScan,
  performToggleEdge,
  performTradeEquipment,
  toggleFirefighterSquad,
  toggleScba,
} from './game/actions';
import {
  applyMissionOutcomeToCampaign,
  CampaignState,
  changeFirefighterClassAtStation,
  createInitialCampaignState,
  deductCampaignReputation,
  hasStationUpgrade,
  loadCampaignState,
  purchaseStationUpgrade,
  recruitReplacementForKia,
  resetCampaignState,
  STATION_UPGRADE_CATALOG,
  StationUpgradeId,
  toggleCampaignHardcore,
  trainFirefighterAtStation,
  treatFirefighterAtStation,
  unlockPerkForFirefighter,
} from './game/campaign';
import { applyProceduralVariationToBlueprint, CityDutyCall } from './game/cityDuty';
import {
  cancelOperationalOrder,
  issueOperationalOrder,
  setOperationalPriorities,
  updateOperationalOrder,
} from './game/command';
import {
  executeActiveOperationalOrdersBatch,
  executeOperationalOrderStep,
} from './game/commandExecution';
import { isHazardousDropTile, PendingConfirmation } from './game/contextualAdvisor';
import {
  clearActiveMissionAutosave,
  ErgonomicsSettings,
  getTurnAnimationDurationMs,
  loadActiveMissionAutosave,
  loadErgonomicsSettings,
  popUndoEntry,
  pushUndoEntry,
  saveActiveMissionAutosave,
  SavedMissionAutosave,
  saveErgonomicsSettings,
  UndoEntry,
} from './game/ergonomics';
import {
  createInitialMissionState,
  dismissFieldAlert,
  endPlayerTurn,
  evaluateMissionOutcome,
  selectFirefighter,
  setActionMode,
  setInspectedTile,
} from './game/engine';
import { posEqual } from './game/map';
import { getMissionById, MISSION_RESIDENCIA_ALMEIDA } from './game/missions';
import { resolveSmartClickAction } from './game/smartClick';
import {
  computeDispatchPrestigeCost,
  markAllRadioRead,
  performRequestSupport,
} from './game/operations';
import { loadMissionRecord, saveMissionVictory, SavedRecord } from './game/storage';
import {
  evaluateTutorialEvent,
  getContextualTutorialGuidance,
  loadTutorialProgress,
  restartTutorial,
  resumeTutorial,
  saveTutorialProgress,
  skipTutorial,
  toggleTutorialMinimized,
  TutorialEvent,
  TutorialProgress,
} from './game/tutorial';
import {
  ActionMode,
  ActionResult,
  FirefighterClassId,
  FirefighterPerkId,
  GridPos,
  MissionPreparationPlan,
  OperationalOrderKind,
  OperationalPriorityId,
  OrderScope,
  SupportResourceKind,
  TacticalGameState,
  TurnEvent,
} from './game/types';
import { getHydrantAt, isTruckAnchorTile } from './game/water';

const VISUAL_OPTIONS_STORAGE_KEY = 'comando_incendio_visual_options_v1';

function checkAutostart(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('autostart') === '1';
}

function getInitialMissionId(): string {
  if (typeof window === 'undefined') return MISSION_RESIDENCIA_ALMEIDA.config.id;
  const params = new URLSearchParams(window.location.search);
  const requested = params.get('mission');
  if (requested) {
    return getMissionById(requested).config.id;
  }
  return MISSION_RESIDENCIA_ALMEIDA.config.id;
}

function loadVisualOptions(): SceneVisualOptions {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ...DEFAULT_SCENE_VISUAL_OPTIONS };
    }
    const raw = window.localStorage.getItem(VISUAL_OPTIONS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SCENE_VISUAL_OPTIONS };
    const parsed = JSON.parse(raw) as Partial<SceneVisualOptions>;
    return {
      showThreatOverlay: Boolean(parsed.showThreatOverlay),
      colorblindMode: Boolean(parsed.colorblindMode),
    };
  } catch {
    return { ...DEFAULT_SCENE_VISUAL_OPTIONS };
  }
}

function saveVisualOptions(opts: SceneVisualOptions): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(VISUAL_OPTIONS_STORAGE_KEY, JSON.stringify(opts));
    }
  } catch {
    // Ignore storage quota / privacy errors
  }
}

interface PendingConfirmAction {
  dialog: PendingConfirmation;
  onConfirm: () => void;
  suppressKey?: 'end_turn';
}

export function App() {
  const [campaign, setCampaign] = useState<CampaignState>(() => loadCampaignState());
  const [activeMissionId, setActiveMissionId] = useState<string>(() => getInitialMissionId());
  const [gameState, setGameState] = useState<TacticalGameState>(() => {
    const bp = getMissionById(getInitialMissionId());
    return createInitialMissionState(
      bp,
      checkAutostart() ? 'playing' : 'title',
      loadCampaignState(),
    );
  });
  const [record, setRecord] = useState<SavedRecord>(() =>
    loadMissionRecord(getInitialMissionId()),
  );
  const [audioSettings, setAudioSettings] = useState<AudioSettings>(() => loadAudioSettings());
  const muted = audioSettings.muted;
  const [visualOptions, setVisualOptions] = useState<SceneVisualOptions>(() => loadVisualOptions());
  const [floorView, setFloorView] = useState<FloorViewFilter>('all');
  const [showLogDrawer, setShowLogDrawer] = useState(false);
  const [opsDrawerTab, setOpsDrawerTab] = useState<OpsDrawerTab>('command');
  const [qualityPreference, setQualityPreference] = useState<GraphicsQualityPreference>(() =>
    loadGraphicsQualityPreference(),
  );
  const [activeQualityTier, setActiveQualityTier] = useState<GraphicsQualityTier>('high');
  const [ergonomicsSettings, setErgonomicsSettings] = useState<ErgonomicsSettings>(() =>
    loadErgonomicsSettings(),
  );
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [undoStack, setUndoStack] = useState<UndoEntry[]>([]);
  const [activeAutosave, setActiveAutosave] = useState<SavedMissionAutosave | null>(() =>
    loadActiveMissionAutosave(),
  );
  const [feedbackText, setFeedbackText] = useState(
    'Selecione um bombeiro (1–4) ou toque no mapa para movimentar e executar ações.',
  );

  const turnAnimDurationMs = getTurnAnimationDurationMs(ergonomicsSettings.turnSpeed);

  // Progressive Tutorial & Training Center State (persisted independently of campaign saves)
  const [tutorialProgress, setTutorialProgress] = useState<TutorialProgress>(() =>
    loadTutorialProgress(),
  );
  const [trainingModalOpen, setTrainingModalOpen] = useState(false);
  const [trainingModuleId, setTrainingModuleId] = useState<string | undefined>(undefined);

  // Pillar 3: City Duty Map & Procedural Mission Variation State
  const [cityDutyModalOpen, setCityDutyModalOpen] = useState(false);
  const [cityDutyShiftSeed, setCityDutyShiftSeed] = useState<number>(1);
  const [proceduralVariantEnabled, setProceduralVariantEnabled] = useState<boolean>(false);
  const [proceduralSeed, setProceduralSeed] = useState<number>(2047);
  const [dispatchProceduralSeed, setDispatchProceduralSeed] = useState<number | undefined>(
    undefined,
  );

  // High-consequence confirmation dialog state
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmAction | null>(null);
  const [suppressEndTurnConfirm, setSuppressEndTurnConfirm] = useState(false);

  // Visual 3D FX & turn-evolution animation state
  const [latestFx, setLatestFx] = useState<SceneActionFx | null>(null);
  const [turnAnimEvents, setTurnAnimEvents] = useState<TurnEvent[]>([]);
  const [turnAnimNonce, setTurnAnimNonce] = useState(0);
  const [isTurnAnimating, setIsTurnAnimating] = useState(false);
  const turnTimerRef = useRef<number | null>(null);
  const outcomeAppliedRef = useRef<boolean>(false);
  const prevRadioCountRef = useRef<number>(gameState.operations?.radioMessages.length ?? 0);

  // Apply & persist Audio Mixer settings immediately
  useEffect(() => {
    soundEngine.applySettings(audioSettings);
    saveAudioSettings(audioSettings);
  }, [audioSettings]);

  // Persist 3D visual options
  useEffect(() => {
    saveVisualOptions(visualOptions);
  }, [visualOptions]);

  // Persist ergonomics settings (turn speed, smart click)
  useEffect(() => {
    saveErgonomicsSettings(ergonomicsSettings);
  }, [ergonomicsSettings]);

  // Autosave active mission state on every turn/action while playing
  useEffect(() => {
    if (gameState.phase === 'playing') {
      const saved = saveActiveMissionAutosave(gameState);
      if (saved) {
        setActiveAutosave(saved);
      }
    }
  }, [gameState]);

  // Reset floor selector to 'all' whenever mission changes
  useEffect(() => {
    setFloorView('all');
  }, [gameState.mission.id]);

  // Drive continuous procedural fire/smoke ambience from live game state
  useEffect(() => {
    let activeFires = 0;
    let maxFireLevel = 0;
    let smokeCount = 0;
    for (let y = 0; y < gameState.height; y++) {
      for (let x = 0; x < gameState.width; x++) {
        const t = gameState.tiles[y]?.[x];
        if (!t) continue;
        if (t.fire > 0) {
          activeFires += 1;
          if (t.fire > maxFireLevel) maxFireLevel = t.fire;
        }
        if (t.smoke > 0) smokeCount += 1;
      }
    }
    soundEngine.updateAmbience({
      activeFires,
      maxFireLevel,
      smokeCount,
      active: gameState.phase === 'playing',
    });
  }, [gameState]);

  // Play tactical radio chirp whenever a new incoming radio transmission arrives during active play
  useEffect(() => {
    const count = gameState.operations?.radioMessages.length ?? 0;
    if (gameState.phase === 'playing' && count > prevRadioCountRef.current) {
      soundEngine.play('radio_chirp');
    }
    prevRadioCountRef.current = count;
  }, [gameState.phase, gameState.operations?.radioMessages.length]);

  // Persist tutorial progress on every change
  useEffect(() => {
    saveTutorialProgress(tutorialProgress);
  }, [tutorialProgress]);

  const recordTutorialEvent = useCallback((event: TutorialEvent, nextState?: TacticalGameState) => {
    setTutorialProgress((prev) => evaluateTutorialEvent(prev, event, nextState));
  }, []);

  // Sync body[data-state] for accessibility & deterministic state tracking
  useEffect(() => {
    const bodyState =
      gameState.phase === 'victory' || gameState.phase === 'defeat'
        ? 'gameover'
        : gameState.phase;
    document.body.dataset.state = bodyState;
  }, [gameState.phase]);

  // Cleanup timer on unmount
  useEffect(() => {
    return () => {
      if (turnTimerRef.current !== null) {
        window.clearTimeout(turnTimerRef.current);
      }
    };
  }, []);

  const finalizeMissionOutcome = useCallback(
    (evaluated: TacticalGameState) => {
      if (outcomeAppliedRef.current) return;
      if ((evaluated.phase === 'victory' || evaluated.phase === 'defeat') && evaluated.outcome) {
        outcomeAppliedRef.current = true;
        clearActiveMissionAutosave();
        setActiveAutosave(null);
        setUndoStack([]);
        if (evaluated.phase === 'victory') {
          soundEngine.play('victory');
          setRecord(saveMissionVictory(evaluated.mission.id, evaluated.outcome));
        } else {
          soundEngine.play('defeat');
        }
        setCampaign((prev) => applyMissionOutcomeToCampaign(prev, evaluated));
        recordTutorialEvent({ kind: 'mission_completed', ok: true }, evaluated);
      }
    },
    [recordTutorialEvent],
  );

  const pushFx = useCallback(
    (kind: SceneActionFx['kind'], from: GridPos, to: GridPos, durationMs = 480) => {
      const id = `${Date.now()}_${Math.random()}`;
      setLatestFx({ id, kind, from, to, startedAt: performance.now(), durationMs });
    },
    [],
  );

  const executeStartMission = useCallback(
    (
      missionIdOverride?: string,
      campaignOverride?: CampaignState,
      preparationPlan?: MissionPreparationPlan,
    ) => {
      if (turnTimerRef.current !== null) {
        window.clearTimeout(turnTimerRef.current);
        turnTimerRef.current = null;
      }
      const targetId = missionIdOverride ?? activeMissionId;
      const baseBlueprint = getMissionById(targetId);
      const effectiveSeed =
        preparationPlan?.proceduralSeed ??
        (proceduralVariantEnabled ? proceduralSeed : undefined);
      const blueprint =
        effectiveSeed !== undefined
          ? applyProceduralVariationToBlueprint(baseBlueprint, effectiveSeed)
          : baseBlueprint;

      let effectiveCampaign = campaignOverride ?? campaign;
      if (preparationPlan) {
        const cost = computeDispatchPrestigeCost(
          preparationPlan,
          blueprint.config,
          effectiveCampaign,
        );
        if (
          preparationPlan.purchaseAbtLockerPlus &&
          !hasStationUpgrade(effectiveCampaign, 'abt_locker_plus')
        ) {
          effectiveCampaign = purchaseStationUpgrade(effectiveCampaign, 'abt_locker_plus');
        }
        const remainingDispatchCost = Math.max(
          0,
          cost.totalCost -
            (cost.includesLockerPlusUpgrade
              ? STATION_UPGRADE_CATALOG.abt_locker_plus.cost
              : 0),
        );
        if (remainingDispatchCost > 0) {
          effectiveCampaign = deductCampaignReputation(
            effectiveCampaign,
            remainingDispatchCost,
            `Despacho ampliado para ${blueprint.config.title}`,
          );
        }
        if (effectiveCampaign !== (campaignOverride ?? campaign)) {
          setCampaign(effectiveCampaign);
        }
      }

      setActiveMissionId(baseBlueprint.config.id);
      setRecord(loadMissionRecord(baseBlueprint.config.id));
      outcomeAppliedRef.current = false;
      setUndoStack([]);
      setIsTurnAnimating(false);
      setTurnAnimEvents([]);
      setTurnAnimNonce(0);
      setLatestFx(null);
      setShowLogDrawer(false);
      setPendingConfirm(null);
      setSuppressEndTurnConfirm(false);
      const fresh = createInitialMissionState(
        blueprint,
        'playing',
        effectiveCampaign,
        preparationPlan,
      );
      setGameState(fresh);
      setFeedbackText(
        `[${blueprint.config.occurrenceCode ?? 'OC'}] ${blueprint.config.title}: chegada ao local. Realize o reconhecimento inicial e coordene a guarnição.`,
      );
      soundEngine.play('select');
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    },
    [activeMissionId, campaign, proceduralVariantEnabled, proceduralSeed],
  );

  const handleResumeMission = useCallback(() => {
    const saved = activeAutosave ?? loadActiveMissionAutosave();
    if (!saved) {
      soundEngine.play('error');
      return;
    }
    if (turnTimerRef.current !== null) {
      window.clearTimeout(turnTimerRef.current);
      turnTimerRef.current = null;
    }
    outcomeAppliedRef.current = false;
    setActiveMissionId(saved.missionId);
    setRecord(loadMissionRecord(saved.missionId));
    setUndoStack([]);
    setIsTurnAnimating(false);
    setTurnAnimEvents([]);
    setTurnAnimNonce(0);
    setLatestFx(null);
    setShowLogDrawer(false);
    setPendingConfirm(null);
    setSettingsModalOpen(false);
    setGameState({
      ...saved.state,
      phase: 'playing',
      activeMode: 'move',
    });
    setFeedbackText(
      `Missão retomada: ${saved.missionTitle} (Turno ${String(saved.turn).padStart(2, '0')}).`,
    );
    soundEngine.play('select');
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }, [activeAutosave]);

  const openDispatch = useCallback(
    (missionIdOverride?: string, proceduralSeedOverride?: number) => {
      if (turnTimerRef.current !== null) {
        window.clearTimeout(turnTimerRef.current);
        turnTimerRef.current = null;
      }
      const targetId = missionIdOverride ?? activeMissionId;
      const baseBlueprint = getMissionById(targetId);
      const effectiveSeed =
        proceduralSeedOverride ?? (proceduralVariantEnabled ? proceduralSeed : undefined);
      const blueprint =
        effectiveSeed !== undefined
          ? applyProceduralVariationToBlueprint(baseBlueprint, effectiveSeed)
          : baseBlueprint;
      setDispatchProceduralSeed(effectiveSeed);
      setActiveMissionId(baseBlueprint.config.id);
      setRecord(loadMissionRecord(baseBlueprint.config.id));
      setCityDutyModalOpen(false);
      setIsTurnAnimating(false);
      setShowLogDrawer(false);
      setPendingConfirm(null);
      soundEngine.play('select');
      setGameState(createInitialMissionState(blueprint, 'dispatch', campaign));
    },
    [activeMissionId, campaign, proceduralVariantEnabled, proceduralSeed],
  );

  const startMission = useCallback(
    (missionIdOverride?: string, skipConfirm = false) => {
      const isActiveInProgress =
        !skipConfirm &&
        !missionIdOverride &&
        gameState.phase === 'playing' &&
        (gameState.turn > 1 || gameState.firefighters.some((f) => f.ap < f.maxAp));

      if (isActiveInProgress) {
        setPendingConfirm({
          dialog: {
            id: 'restart_mission',
            title: 'Reiniciar ocorrência?',
            message: `Você está no Turno ${String(gameState.turn).padStart(2, '0')} de ${gameState.mission.title}.`,
            consequence: 'Todo o progresso tático desta ocorrência será perdido e recomeçará do Turno 01.',
            confirmLabel: 'Reiniciar Missão',
            severity: 'warning',
          },
          onConfirm: () => executeStartMission(),
        });
        return;
      }
      executeStartMission(missionIdOverride);
    },
    [gameState.phase, gameState.turn, gameState.mission.title, gameState.firefighters, executeStartMission],
  );

  const handleStartGuidedMission = useCallback(() => {
    setTrainingModalOpen(false);
    setTutorialProgress((prev) => resumeTutorial(prev));
    const hasCombatente = campaign.roster.some((r) => !r.kia && r.classId === 'combatente');
    executeStartMission(
      MISSION_RESIDENCIA_ALMEIDA.config.id,
      hasCombatente ? undefined : createInitialCampaignState(),
    );
  }, [campaign.roster, executeStartMission]);

  const handleRestartTutorial = useCallback(() => {
    setTrainingModalOpen(false);
    setTutorialProgress(restartTutorial());
    const hasCombatente = campaign.roster.some((r) => !r.kia && r.classId === 'combatente');
    executeStartMission(
      MISSION_RESIDENCIA_ALMEIDA.config.id,
      hasCombatente ? undefined : createInitialCampaignState(),
    );
  }, [campaign.roster, executeStartMission]);

  const handleSkipTutorial = useCallback(() => {
    setTutorialProgress((prev) => skipTutorial(prev));
    setFeedbackText(
      'Tutorial ocultado. Você pode reativá-lo ou consultar as regras na Central de Treinamento a qualquer momento.',
    );
  }, []);

  const handleOpenTrainingCenter = useCallback((moduleId?: string) => {
    setTrainingModuleId(moduleId);
    setTrainingModalOpen(true);
    soundEngine.play('select');
  }, []);

  const openStation = useCallback(() => {
    if (turnTimerRef.current !== null) {
      window.clearTimeout(turnTimerRef.current);
      turnTimerRef.current = null;
    }
    setIsTurnAnimating(false);
    setShowLogDrawer(false);
    setPendingConfirm(null);
    soundEngine.play('select');
    recordTutorialEvent({ kind: 'opened_station', ok: true });
    setGameState((prev) => ({ ...prev, phase: 'station' }));
  }, [recordTutorialEvent]);

  const returnToTitle = useCallback(() => {
    if (turnTimerRef.current !== null) {
      window.clearTimeout(turnTimerRef.current);
      turnTimerRef.current = null;
    }
    setIsTurnAnimating(false);
    setPendingConfirm(null);
    setUndoStack([]);
    setActiveAutosave(loadActiveMissionAutosave());
    const blueprint = getMissionById(activeMissionId);
    setGameState(createInitialMissionState(blueprint, 'title', campaign));
  }, [activeMissionId, campaign]);

  const handleTogglePause = useCallback(() => {
    setGameState((prev) => {
      if (prev.phase === 'playing') return { ...prev, phase: 'paused' };
      if (prev.phase === 'paused') return { ...prev, phase: 'playing' };
      return prev;
    });
  }, []);

  const handleToggleMute = useCallback(() => {
    setAudioSettings((prev) => {
      const next = { ...prev, muted: !prev.muted };
      soundEngine.applySettings(next);
      return next;
    });
  }, []);

  const handleChangeAudioSettings = useCallback((next: AudioSettings) => {
    setAudioSettings(next);
    soundEngine.applySettings(next);
  }, []);

  const handleChangeQualityPreference = useCallback((pref: GraphicsQualityPreference) => {
    setQualityPreference(pref);
    saveGraphicsQualityPreference(pref);
    soundEngine.play('select');
  }, []);

  const applyActionResult = useCallback(
    (
      res: ActionResult,
      fromPos: GridPos,
      fxKind?: SceneActionFx['kind'],
      undoInfo?: { prevState: TacticalGameState; label: string },
    ) => {
      setFeedbackText(res.message);
      if (res.sound) soundEngine.play(res.sound);
      if (res.ok && res.fxPos && fxKind) {
        pushFx(fxKind, fromPos, res.fxPos, fxKind === 'thermal' ? 1150 : 420);
      }
      if (res.ok) {
        const evaluated = evaluateMissionOutcome(res.state);
        if (undoInfo && evaluated.phase === 'playing') {
          setUndoStack((stack) => pushUndoEntry(stack, undoInfo.prevState, undoInfo.label));
        }
        setGameState(evaluated);
        finalizeMissionOutcome(evaluated);
      }
    },
    [pushFx, finalizeMissionOutcome],
  );

  const handleUndo = useCallback(() => {
    if (gameState.phase !== 'playing' || isTurnAnimating) return;
    const { entry, remaining } = popUndoEntry(undoStack);
    if (!entry) {
      soundEngine.play('error');
      setFeedbackText('Nenhuma ação disponível para desfazer neste turno.');
      return;
    }
    setUndoStack(remaining);
    setLatestFx(null);
    setGameState(entry.state);
    soundEngine.play('undo');
    setFeedbackText(`Desfeito: ${entry.label} (Ctrl+Z).`);
  }, [gameState.phase, isTurnAnimating, undoStack]);

  const handleSelectFirefighter = useCallback(
    (id: string) => {
      soundEngine.play('select');
      setGameState((prev) => {
        const ff = prev.firefighters.find((f) => f.id === id);
        if (ff) {
          setFeedbackText(
            `${ff.name} (${ff.squad === 'bravo' ? 'Eq. Bravo' : 'Eq. Alfa'} · ${ff.ap}/${ff.maxAp} PA · ${ff.archetype ?? ff.specialtyLabel}).`,
          );
        }
        return selectFirefighter(prev, id);
      });
      if (id !== gameState.selectedFirefighterId) {
        recordTutorialEvent({ kind: 'select_firefighter', ok: true });
      }
    },
    [gameState.selectedFirefighterId, recordTutorialEvent],
  );

  const handleQuickReconnectHose = useCallback(() => {
    if (gameState.phase !== 'playing' || isTurnAnimating) return;
    const ff = getSelectedFirefighter(gameState);
    if (!ff) return;
    const res = performReconnectBestHoseLine(gameState, ff.id);
    applyActionResult(
      res.ok ? { ...res, sound: 'hose_connect' } : res,
      ff.pos,
      res.ok ? 'water' : undefined,
      { prevState: gameState, label: `Reconectar mangueira (${ff.callsign})` },
    );
    if (res.ok) {
      recordTutorialEvent({ kind: 'hose_line', ok: true }, res.state);
    }
  }, [gameState, isTurnAnimating, applyActionResult, recordTutorialEvent]);

  const handleSelectMode = useCallback((mode: ActionMode) => {
    // Clicking "Reconectar / Linha [H]" a second time while already in hose_line mode immediately reconnects to best reachable source!
    if (mode === 'hose_line' && gameState.activeMode === 'hose_line') {
      handleQuickReconnectHose();
      return;
    }
    soundEngine.play('select');
    setGameState((prev) => setActionMode(prev, mode));
    const hints: Record<ActionMode, string> = {
      move: 'Clique em uma célula destacada em azul para deslocar o bombeiro.',
      hose: 'Clique em um foco de incêndio ou brasa em linha reta (requer linha pressurizada).',
      foam: 'Clique em um foco Classe A/B ou combustível em linha reta para aplicar manta de Espuma LGE (bloqueado em área energizada).',
      hose_line: 'Clique na Viatura ABT, em um Hidrante ou no próprio bombeiro para conectar/reconectar a linha (máx. 8 células).',
      truck_pos: 'Clique na faixa viária destacada em âmbar (coluna esquerda) para reposicionar a Viatura ABT-04 (0 PA).',
      extinguisher: 'Clique em um foco adjacente ou na sua própria célula para usar o extintor (independente de água).',
      protect: 'Clique em uma célula ou passagem adjacente para criar linha de contenção úmida (bloqueia avanço do fogo).',
      isolate: 'Clique em quadro elétrico, registro de gás ou inflamável adjacente/local para isolar o risco.',
      door: 'Clique no cômodo através de uma porta ou janela adjacente para abrir ou fechar.',
      ladder: 'Clique na sacada/escada ABT (2º andar) para subir ou descer, ou em janela externa adjacente para abrir acesso.',
      breach: 'Clique em uma porta trancada, janela, parede interna, escombros ou vítima presa.',
      inspect: 'Clique em um ponto suspeito (?) ou cômodo adjacente para investigar.',
      thermal: 'Clique na posição atual ou direção adjacente para varredura térmica através da fumaça.',
      first_aid: 'Clique em uma vítima revelada ou colega ferido adjacente para triagem e atendimento APH.',
      carry: 'Clique em uma vítima revelada para conduzi-la a pé ou carregar (se incapacitada), ou em si mesmo para concluir.',
      trade: 'Clique em um bombeiro adjacente para transferir sua ferramenta principal.',
      support: 'Clique em um aliado até 3 células para conceder +1 PA neste turno.',
    };
    setFeedbackText(hints[mode]);
  }, [gameState.activeMode, handleQuickReconnectHose]);

  const executeTileAction = useCallback(
    (pos: GridPos, modeOverride?: ActionMode) => {
      const activeMode = modeOverride ?? gameState.activeMode;
      const selectedFf = getSelectedFirefighter(gameState);
      if (!selectedFf) return;

      const prevHydrantsConnected = gameState.waterSystem.hydrants.filter((h) => h.connected).length;
      const prevRescued = gameState.pois.filter((p) => p.kind === 'victim' && p.rescued).length;
      const prevRevealed = gameState.pois.filter((p) => p.revealed).length;

      let res: ActionResult;
      let fxKind: SceneActionFx['kind'] | undefined;

      switch (activeMode) {
        case 'move':
          res = performMove(gameState, selectedFf.id, pos);
          break;
        case 'hose':
          res = performFightFire(gameState, selectedFf.id, pos, 'hose');
          fxKind = 'water';
          break;
        case 'foam':
          res = performFoamAttack(gameState, selectedFf.id, pos);
          fxKind = 'water';
          break;
        case 'hose_line':
          res = performHoseLineAction(gameState, selectedFf.id, pos);
          fxKind = 'water';
          break;
        case 'extinguisher':
          res = performFightFire(gameState, selectedFf.id, pos, 'extinguisher');
          fxKind = 'water';
          break;
        case 'protect':
          res = performProtect(gameState, selectedFf.id, pos);
          fxKind = 'water';
          break;
        case 'isolate':
          res = performIsolate(gameState, selectedFf.id, pos);
          fxKind = 'support';
          break;
        case 'door':
          res = performToggleEdge(gameState, selectedFf.id, pos);
          break;
        case 'ladder':
          res = performLadderAction(gameState, selectedFf.id, pos);
          fxKind = 'support';
          break;
        case 'breach':
          res = performBreach(gameState, selectedFf.id, pos);
          fxKind = 'breach';
          break;
        case 'inspect':
          res = performInspect(gameState, selectedFf.id, pos);
          fxKind = 'aid';
          break;
        case 'thermal':
          res = performThermalScan(gameState, selectedFf.id, pos);
          fxKind = 'thermal';
          break;
        case 'first_aid':
          res = performFirstAid(gameState, selectedFf.id, pos);
          fxKind = 'aid';
          break;
        case 'carry':
          res = performCarryOrDrop(gameState, selectedFf.id, pos);
          fxKind = 'aid';
          break;
        case 'trade':
          res = performTradeEquipment(gameState, selectedFf.id, pos);
          fxKind = 'support';
          break;
        case 'support':
          res = performSupport(gameState, selectedFf.id, pos);
          fxKind = 'support';
          break;
        default:
          return;
      }

      if (res.ok) {
        if (activeMode === 'hose_line') {
          res = { ...res, sound: 'hose_connect' };
        } else if (activeMode === 'ladder') {
          res = { ...res, sound: 'ladder' };
        } else if (activeMode === 'move') {
          const destTile = res.state.tiles[pos.y]?.[pos.x];
          const fromTile = gameState.tiles[selectedFf.pos.y]?.[selectedFf.pos.x];
          if (
            destTile?.isLadderAccess ||
            fromTile?.isLadderAccess ||
            (destTile?.floor && fromTile?.floor && destTile.floor !== fromTile.floor)
          ) {
            res = { ...res, sound: 'ladder' };
          }
        }
      }

      if (res.ok && (activeMode === 'inspect' || activeMode === 'first_aid')) {
        const hasVictimAtPos = res.state.pois.some(
          (p) => p.kind === 'victim' && p.revealed && !p.rescued && !p.lost && posEqual(p.pos, pos),
        );
        if (hasVictimAtPos) {
          res = { ...res, state: setInspectedTile(res.state, pos) };
        }
      }

      const actionLabels: Record<ActionMode, string> = {
        move: 'Deslocamento',
        hose: 'Combate com mangueira',
        foam: 'Aplicação de Espuma LGE',
        hose_line: 'Conexão de linha/hidrante',
        truck_pos: 'Posicionamento ABT-04',
        extinguisher: 'Combate com extintor',
        protect: 'Linha de contenção',
        isolate: 'Isolamento de risco',
        door: 'Porta/janela',
        ladder: 'Escada ABT',
        breach: 'Arrombamento/desobstrução',
        inspect: 'Busca/inspeção',
        thermal: 'Varredura térmica',
        first_aid: 'Atendimento APH',
        carry: 'Resgate/condução de vítima',
        trade: 'Troca de equipamento',
        support: 'Apoio tático',
      };

      applyActionResult(res, selectedFf.pos, fxKind, {
        prevState: gameState,
        label: `${actionLabels[activeMode]} (${selectedFf.callsign})`,
      });

      // Emit real tutorial progress events matching verified game state transitions
      if (!res.ok) {
        recordTutorialEvent({ kind: 'move', ok: false, reason: res.message });
        return;
      }

      const nextHydrantsConnected = res.state.waterSystem.hydrants.filter((h) => h.connected).length;
      const nextRescued = res.state.pois.filter((p) => p.kind === 'victim' && p.rescued).length;
      const nextRevealed = res.state.pois.filter((p) => p.revealed).length;

      if (activeMode === 'move') {
        recordTutorialEvent({ kind: 'move', ok: true }, res.state);
        if (nextRevealed > prevRevealed) {
          recordTutorialEvent({ kind: 'inspect_victim', ok: true }, res.state);
        }
      } else if (activeMode === 'extinguisher') {
        recordTutorialEvent({ kind: 'extinguisher', ok: true }, res.state);
      } else if (activeMode === 'hose_line') {
        recordTutorialEvent({ kind: 'hose_line', ok: true }, res.state);
        if (nextHydrantsConnected > prevHydrantsConnected) {
          recordTutorialEvent({ kind: 'hydrant_connected', ok: true }, res.state);
        }
      } else if (activeMode === 'hose') {
        recordTutorialEvent({ kind: 'hose', ok: true }, res.state);
      } else if (activeMode === 'isolate') {
        recordTutorialEvent({ kind: 'isolate', ok: true }, res.state);
      } else if (activeMode === 'protect') {
        recordTutorialEvent({ kind: 'protect', ok: true }, res.state);
      } else if (activeMode === 'inspect') {
        recordTutorialEvent({ kind: 'inspect_victim', ok: true }, res.state);
      } else if (activeMode === 'thermal') {
        recordTutorialEvent({ kind: 'thermal_victim', ok: true }, res.state);
      } else if (activeMode === 'first_aid') {
        recordTutorialEvent({ kind: 'first_aid', ok: true }, res.state);
      } else if (activeMode === 'carry') {
        recordTutorialEvent({ kind: 'carry_or_escort', ok: true }, res.state);
      }

      if (nextRescued > prevRescued) {
        recordTutorialEvent({ kind: 'victim_rescued', ok: true }, res.state);
      }
    },
    [gameState, applyActionResult, recordTutorialEvent],
  );

  const handleResupply = useCallback(() => {
    if (gameState.phase !== 'playing' || isTurnAnimating) return;
    const ff = getSelectedFirefighter(gameState);
    if (!ff) return;
    const res = performResupply(gameState, ff.id);
    applyActionResult(res, ff.pos, 'aid', {
      prevState: gameState,
      label: `Reabastecimento (${ff.callsign})`,
    });
  }, [gameState, isTurnAnimating, applyActionResult]);

  const handleRefillTruck = useCallback(() => {
    if (gameState.phase !== 'playing' || isTurnAnimating) return;
    const ff = getSelectedFirefighter(gameState);
    if (!ff) return;
    const res = performRefillTruckFromHydrant(gameState, ff.id);
    applyActionResult(res, ff.pos, 'water', {
      prevState: gameState,
      label: `Abastecer ABT (${ff.callsign})`,
    });
    if (res.ok) {
      recordTutorialEvent({ kind: 'truck_refilled', ok: true }, res.state);
    }
  }, [gameState, isTurnAnimating, applyActionResult, recordTutorialEvent]);

  const handleTileClick = useCallback(
    (pos: GridPos) => {
      if (gameState.phase !== 'playing' || isTurnAnimating) return;
      if (gameState.activeMode === 'truck_pos') {
        const res = performPositionTruck(gameState, pos);
        applyActionResult(res, gameState.waterSystem.truckPos, 'support', {
          prevState: gameState,
          label: 'Reposicionar ABT-04',
        });
        if (res.ok) {
          setGameState((prev) => setActionMode(prev, 'move'));
        }
        return;
      }

      const selectedFf = getSelectedFirefighter(gameState);
      if (!selectedFf) return;

      // Smart Click: automatically picks the most logical contextual action in default 'move' mode
      if (gameState.activeMode === 'move' && ergonomicsSettings.smartClickEnabled) {
        const intent = resolveSmartClickAction(gameState, pos);
        if (intent.kind === 'select_firefighter') {
          handleSelectFirefighter(intent.firefighterId);
          return;
        }
        if (intent.kind === 'resupply') {
          handleResupply();
          return;
        }
        if (intent.kind === 'refill_truck') {
          handleRefillTruck();
          return;
        }
        if (intent.kind === 'inspect_tile') {
          setGameState((prev) => setInspectedTile(prev, intent.pos));
          setFeedbackText(intent.reasonLabel);
          soundEngine.play('select');
          return;
        }
        if (intent.kind === 'mode_action') {
          if (
            intent.mode === 'carry' &&
            (selectedFf.carryingId || selectedFf.escortingVictimId) &&
            posEqual(selectedFf.pos, intent.pos) &&
            isHazardousDropTile(gameState, intent.pos)
          ) {
            setPendingConfirm({
              dialog: {
                id: 'drop_victim_hazard',
                title: 'Deixar vítima em área de risco?',
                message:
                  'Este setor possui fogo ativo, fumaça densa, gás ou risco elétrico.',
                consequence:
                  'Abandonar uma vítima em ambiente perigoso agrava rapidamente sua condição clínica e reduz a avaliação operacional.',
                confirmLabel: 'Confirmar e deixar aqui',
                severity: 'danger',
              },
              onConfirm: () => executeTileAction(intent.pos, 'carry'),
            });
            return;
          }
          executeTileAction(intent.pos, intent.mode);
          return;
        }
      }

      // Classic Move mode (when Smart Click is disabled)
      if (gameState.activeMode === 'move') {
        const clickedFf = gameState.firefighters.find(
          (f) => posEqual(f.pos, pos) && f.id !== selectedFf.id && f.status !== 'incapacitated',
        );
        if (clickedFf) {
          handleSelectFirefighter(clickedFf.id);
          return;
        }
        const clickedVictim = gameState.pois.find(
          (p) => p.kind === 'victim' && p.revealed && !p.rescued && !p.lost && !p.carriedBy && posEqual(p.pos, pos),
        );
        if (clickedVictim) {
          setGameState((prev) => setInspectedTile(prev, pos));
          setFeedbackText(`Vítima selecionada: ${clickedVictim.name}. Confira as ações compatíveis no painel contextual.`);
          soundEngine.play('select');
          return;
        }
        const clickedHydrant = getHydrantAt(gameState, pos);
        if (clickedHydrant && posEqual(pos, clickedHydrant.pos) && !posEqual(selectedFf.pos, pos)) {
          const tileWalkable = !gameState.tiles[pos.y]?.[pos.x]?.rubble;
          if (!tileWalkable || selectedFf.ap <= 0) {
            setGameState((prev) => setInspectedTile(prev, pos));
            setFeedbackText(`${clickedHydrant.name} inspecionado. Use Linha/Hidrante [H] próximo a ele para conectar.`);
            soundEngine.play('select');
            return;
          }
        }
        if (isTruckAnchorTile(gameState, pos) && posEqual(pos, gameState.waterSystem.truckPos)) {
          setGameState((prev) => setInspectedTile(prev, pos));
          setFeedbackText('Viatura ABT-04 selecionada. Confira reservatório e ações de mangueira/reabastecimento.');
          soundEngine.play('select');
          return;
        }
      }

      // Confirmation check: dropping a carried/escorted victim inside active fire/dense smoke/gas!
      if (
        gameState.activeMode === 'carry' &&
        (selectedFf.carryingId || selectedFf.escortingVictimId) &&
        posEqual(selectedFf.pos, pos) &&
        isHazardousDropTile(gameState, pos)
      ) {
        setPendingConfirm({
          dialog: {
            id: 'drop_victim_hazard',
            title: 'Deixar vítima em área de risco?',
            message:
              'Este setor possui fogo ativo, fumaça densa, gás ou risco elétrico.',
            consequence:
              'Abandonar uma vítima em ambiente perigoso agrava rapidamente sua condição clínica e reduz a avaliação operacional.',
            confirmLabel: 'Confirmar e deixar aqui',
            severity: 'danger',
          },
          onConfirm: () => executeTileAction(pos, 'carry'),
        });
        return;
      }

      executeTileAction(pos);
    },
    [
      gameState,
      isTurnAnimating,
      ergonomicsSettings.smartClickEnabled,
      handleSelectFirefighter,
      handleResupply,
      handleRefillTruck,
      applyActionResult,
      executeTileAction,
    ],
  );

  const handleTileRightClick = useCallback((pos: GridPos) => {
    setGameState((prev) => setInspectedTile(prev, pos));
  }, []);

  const handleDisconnectHose = useCallback(() => {
    if (gameState.phase !== 'playing' || isTurnAnimating) return;
    const ff = getSelectedFirefighter(gameState);
    if (!ff) return;
    const res = performDisconnectHoseLine(gameState, ff.id);
    applyActionResult(res, ff.pos, undefined, {
      prevState: gameState,
      label: `Desconectar linha (${ff.callsign})`,
    });
  }, [gameState, isTurnAnimating, applyActionResult]);

  const handleTogglePositionTruck = useCallback(() => {
    if (gameState.phase !== 'playing' || isTurnAnimating) return;
    handleSelectMode(gameState.activeMode === 'truck_pos' ? 'move' : 'truck_pos');
  }, [gameState.phase, gameState.activeMode, isTurnAnimating, handleSelectMode]);

  const handleToggleScba = useCallback(() => {
    if (gameState.phase !== 'playing' || isTurnAnimating) return;
    const ff = getSelectedFirefighter(gameState);
    if (!ff) return;
    const res = toggleScba(gameState, ff.id);
    applyActionResult(res, ff.pos, undefined, {
      prevState: gameState,
      label: `Alternar EPR (${ff.callsign})`,
    });
    if (res.ok) {
      recordTutorialEvent({ kind: 'toggle_scba', ok: true }, res.state);
    }
  }, [gameState, isTurnAnimating, applyActionResult, recordTutorialEvent]);

  const handleToggleSquad = useCallback(() => {
    if (gameState.phase !== 'playing' || isTurnAnimating) return;
    const ff = getSelectedFirefighter(gameState);
    if (!ff) return;
    const res = toggleFirefighterSquad(gameState, ff.id);
    applyActionResult(res, ff.pos, undefined, {
      prevState: gameState,
      label: `Alterar equipe (${ff.callsign})`,
    });
  }, [gameState, isTurnAnimating, applyActionResult]);

  const handleRequestSupport = useCallback(
    (kind: SupportResourceKind) => {
      if (gameState.phase !== 'playing' || isTurnAnimating) return;
      const res = performRequestSupport(gameState, kind);
      applyActionResult(
        res.ok ? { ...res, sound: 'radio_chirp' } : res,
        { x: 0, y: 2 },
        res.ok ? 'support' : undefined,
        { prevState: gameState, label: `Solicitar apoio (${kind})` },
      );
    },
    [gameState, isTurnAnimating, applyActionResult],
  );

  const handleCallReinforcement = useCallback(() => {
    if (gameState.phase !== 'playing' || isTurnAnimating) return;
    const res = gameState.operations
      ? performRequestSupport(gameState, 'bombeiros')
      : performCallReinforcement(gameState);
    const spawnPos = res.fxPos ?? { x: 0, y: 2 };
    applyActionResult(
      res.ok ? { ...res, sound: 'radio_chirp' } : res,
      spawnPos,
      res.ok ? 'support' : undefined,
      { prevState: gameState, label: 'Acionar reforço' },
    );
  }, [gameState, isTurnAnimating, applyActionResult]);

  const handleToggleLogDrawer = useCallback(() => {
    setShowLogDrawer((prev) => {
      const nextOpen = !prev;
      if (nextOpen) {
        setOpsDrawerTab('radio');
        setGameState((gs) => markAllRadioRead(gs));
      }
      return nextOpen;
    });
  }, []);

  const handleOpenCommandCenter = useCallback(() => {
    setOpsDrawerTab('command');
    setShowLogDrawer((prev) => {
      if (prev && opsDrawerTab === 'command') {
        return false;
      }
      setGameState((gs) => markAllRadioRead(gs));
      return true;
    });
  }, [opsDrawerTab]);

  const handleSetPriorities = useCallback(
    (priorities: OperationalPriorityId[]) => {
      if (gameState.phase !== 'playing' || isTurnAnimating) return;
      const res = setOperationalPriorities(gameState, priorities);
      const ff = getSelectedFirefighter(gameState);
      applyActionResult(res, ff?.pos ?? { x: 0, y: 2 }, undefined, {
        prevState: gameState,
        label: 'Definir prioridades operacionais',
      });
    },
    [gameState, isTurnAnimating, applyActionResult],
  );

  const handleIssueOrder = useCallback(
    (params: {
      kind: OperationalOrderKind;
      scope: OrderScope;
      assigneeId?: string;
      targetPos?: GridPos;
      targetLabel?: string;
    }) => {
      if (gameState.phase !== 'playing' || isTurnAnimating) return;
      const res = issueOperationalOrder(gameState, params);
      const ff = getSelectedFirefighter(gameState);
      applyActionResult(
        res.ok ? { ...res, sound: 'radio_chirp' } : res,
        res.fxPos ?? ff?.pos ?? { x: 0, y: 2 },
        res.ok ? 'support' : undefined,
        { prevState: gameState, label: 'Emitir ordem operacional' },
      );
    },
    [gameState, isTurnAnimating, applyActionResult],
  );

  const handleUpdateOrder = useCallback(
    (orderId: string, kind: OperationalOrderKind, targetPos?: GridPos) => {
      if (gameState.phase !== 'playing' || isTurnAnimating) return;
      const res = updateOperationalOrder(gameState, orderId, { kind, targetPos });
      const ff = getSelectedFirefighter(gameState);
      applyActionResult(res, res.fxPos ?? ff?.pos ?? { x: 0, y: 2 }, undefined, {
        prevState: gameState,
        label: 'Alterar ordem operacional',
      });
    },
    [gameState, isTurnAnimating, applyActionResult],
  );

  const handleCancelOrder = useCallback(
    (orderId: string) => {
      if (gameState.phase !== 'playing' || isTurnAnimating) return;
      const res = cancelOperationalOrder(gameState, orderId);
      const ff = getSelectedFirefighter(gameState);
      applyActionResult(
        res.ok ? { ...res, sound: 'undo' } : res,
        ff?.pos ?? { x: 0, y: 2 },
        undefined,
        { prevState: gameState, label: 'Cancelar ordem operacional' },
      );
    },
    [gameState, isTurnAnimating, applyActionResult],
  );

  const handleExecuteOrderStep = useCallback(
    (orderId: string) => {
      if (gameState.phase !== 'playing' || isTurnAnimating) return;
      const res = executeOperationalOrderStep(gameState, orderId);
      const ff = getSelectedFirefighter(gameState);
      applyActionResult(
        res,
        res.fxPos ?? ff?.pos ?? { x: 0, y: 2 },
        res.ok ? 'support' : undefined,
        { prevState: gameState, label: 'Executar passo de ordem' },
      );
    },
    [gameState, isTurnAnimating, applyActionResult],
  );

  const handleExecuteOrdersBatch = useCallback(() => {
    if (gameState.phase !== 'playing' || isTurnAnimating) return;
    const batch = executeActiveOperationalOrdersBatch(gameState);
    const ff = getSelectedFirefighter(gameState);
    applyActionResult(
      {
        state: batch.state,
        ok: batch.ok,
        message: batch.message,
        fxPos: batch.fxPos,
        sound: batch.ok ? 'support' : 'error',
      },
      batch.fxPos ?? ff?.pos ?? { x: 0, y: 2 },
      batch.ok ? 'support' : undefined,
      batch.ok
        ? {
            prevState: gameState,
            label: `Lote de ordens (${batch.executedCount})`,
          }
        : undefined,
    );
  }, [gameState, isTurnAnimating, applyActionResult]);

  const handleDismissFieldAlert = useCallback(() => {
    setGameState((prev) => dismissFieldAlert(prev));
  }, []);

  const executeEndTurn = useCallback(() => {
    if (gameState.phase !== 'playing' || isTurnAnimating) return;

    soundEngine.play('turn_end');
    setIsTurnAnimating(true);
    setUndoStack([]);

    const nextState = endPlayerTurn(gameState);
    setGameState(nextState);
    setTurnAnimEvents(nextState.lastTurnEvents);
    setTurnAnimNonce((n) => n + 1);

    const hasExplosion = nextState.lastTurnEvents.some((e) => e.kind === 'gas_explosion');
    const hasCollapse = nextState.lastTurnEvents.some(
      (e) => e.kind === 'rubble_fall' || e.kind === 'structure_damage'
    );
    const hasFlashover = nextState.lastTurnEvents.some((e) => e.kind === 'flashover');
    const hasCritical = nextState.lastTurnEvents.some((e) => e.severity === 'critical');

    if (hasExplosion) {
      soundEngine.play('explosion');
    } else if (hasCollapse) {
      soundEngine.play('collapse');
    } else if (hasFlashover) {
      soundEngine.play('flashover');
    } else if (hasCritical) {
      soundEngine.play('alarm');
    } else if (nextState.lastTurnEvents.length > 0) {
      soundEngine.play('fire_spread');
    }

    if (nextState.lastTurnEvents.length > 0) {
      const top = nextState.lastTurnEvents[0];
      setFeedbackText(
        `Turno ${nextState.turn}: ${top.label} — ${top.detail} (${nextState.lastTurnEvents.length} evento(s) no ambiente).`,
      );
    } else {
      setFeedbackText(`Turno ${nextState.turn} iniciado. Ambiente estabilizado neste ciclo.`);
    }

    recordTutorialEvent({ kind: 'end_turn', ok: true }, nextState);
    finalizeMissionOutcome(nextState);

    turnTimerRef.current = window.setTimeout(() => {
      setIsTurnAnimating(false);
    }, turnAnimDurationMs);
  }, [gameState, isTurnAnimating, turnAnimDurationMs, recordTutorialEvent, finalizeMissionOutcome]);

  const handleEndTurn = useCallback(() => {
    if (gameState.phase !== 'playing' || isTurnAnimating) return;
    const totalRemainingAp = gameState.firefighters.reduce(
      (sum, ff) => sum + (ff.status === 'incapacitated' ? 0 : ff.ap),
      0,
    );
    const onEndTurnTutorialStep =
      tutorialProgress.active && tutorialProgress.currentStepId === 'end_turn';

    if (totalRemainingAp >= 4 && !suppressEndTurnConfirm && !onEndTurnTutorialStep) {
      setPendingConfirm({
        dialog: {
          id: 'end_turn_unused_ap',
          title: 'Encerrar turno com PA disponíveis?',
          message: `A guarnição ainda possui ${totalRemainingAp} Pontos de Ação não utilizados neste turno.`,
          consequence:
            'Encerrar agora fará chamas, fumaça, calor e vítimas evoluírem antes de toda a equipe agir.',
          confirmLabel: 'Encerrar Turno Mesmo Assim',
          severity: 'warning',
          allowSuppressForMission: true,
        },
        suppressKey: 'end_turn',
        onConfirm: executeEndTurn,
      });
      return;
    }

    executeEndTurn();
  }, [
    gameState.phase,
    gameState.firefighters,
    isTurnAnimating,
    suppressEndTurnConfirm,
    tutorialProgress.active,
    tutorialProgress.currentStepId,
    executeEndTurn,
  ]);

  const handleNotifyDisabledAction = useCallback((reason: string) => {
    soundEngine.play('error');
    setFeedbackText(`Indisponível: ${reason}`);
  }, []);

  // Station HQ Campaign Handlers
  const handleToggleHardcore = useCallback(() => {
    soundEngine.play('select');
    setCampaign((prev) => toggleCampaignHardcore(prev));
  }, []);

  const handleTreat = useCallback((ffId: string) => {
    soundEngine.play('medkit');
    setCampaign((prev) => treatFirefighterAtStation(prev, ffId));
  }, []);

  const handleTrain = useCallback((ffId: string) => {
    soundEngine.play('support');
    setCampaign((prev) => trainFirefighterAtStation(prev, ffId));
  }, []);

  const handleUnlockPerk = useCallback((ffId: string, perkId: FirefighterPerkId) => {
    soundEngine.play('victory');
    setCampaign((prev) => unlockPerkForFirefighter(prev, ffId, perkId));
  }, []);

  const handleChangeClass = useCallback((ffId: string, classId: FirefighterClassId) => {
    soundEngine.play('select');
    setCampaign((prev) => changeFirefighterClassAtStation(prev, ffId, classId));
  }, []);

  const handleRecruitKia = useCallback((ffId: string) => {
    soundEngine.play('select');
    setCampaign((prev) => recruitReplacementForKia(prev, ffId));
  }, []);

  const handlePurchaseStationUpgrade = useCallback((upgradeId: StationUpgradeId) => {
    soundEngine.play('victory');
    setCampaign((prev) => purchaseStationUpgrade(prev, upgradeId));
  }, []);

  const handleSelectCityDutyCall = useCallback(
    (call: CityDutyCall) => {
      openDispatch(call.missionId, call.proceduralSeed);
    },
    [openDispatch],
  );

  const handleResetCampaign = useCallback(() => {
    setPendingConfirm({
      dialog: {
        id: 'reset_campaign',
        title: 'Restaurar guarnição e campanha padrão?',
        message:
          'Os 4 bombeiros retornarão às classes originais: Sgt. Marcos (Combatente), Cb. Helena (Busca e Salvamento), Sd. Rafael (Salvamento Técnico) e Sd. Beatriz (APH).',
        consequence:
          'O histórico da campanha atual (dias, prestígio, XP e classes personalizadas) será restaurado para o Dia 01.',
        confirmLabel: 'Restaurar Padrão',
        severity: 'warning',
      },
      onConfirm: () => {
        soundEngine.play('select');
        setCampaign(resetCampaignState());
      },
    });
  }, []);

  // Global Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const key = e.key.toLowerCase();

      if (settingsModalOpen) {
        if (e.key === 'Escape') {
          e.preventDefault();
          soundEngine.play('undo');
          setSettingsModalOpen(false);
        }
        return;
      }

      if (cityDutyModalOpen) {
        if (e.key === 'Escape') {
          e.preventDefault();
          soundEngine.play('undo');
          setCityDutyModalOpen(false);
        }
        return;
      }

      if (trainingModalOpen) {
        if (e.key === 'Escape') {
          e.preventDefault();
          setTrainingModalOpen(false);
        }
        return;
      }

      if (pendingConfirm) {
        if (e.key === 'Escape') {
          e.preventDefault();
          soundEngine.play('undo');
          setPendingConfirm(null);
        }
        return;
      }

      if (gameState.phase === 'title') {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openDispatch(activeMissionId);
        }
        return;
      }

      if (gameState.phase === 'dispatch') {
        if (e.key === 'Escape') {
          e.preventDefault();
          soundEngine.play('undo');
          openStation();
        }
        return;
      }

      if (gameState.phase === 'station') {
        if (e.key === 'Escape') {
          e.preventDefault();
          soundEngine.play('undo');
          returnToTitle();
        }
        return;
      }

      // Ctrl+Z / Cmd+Z Undo (must run before single-letter modeHotkeys because 'z' maps to 'protect')
      if (
        (e.ctrlKey || e.metaKey) &&
        !e.shiftKey &&
        !e.altKey &&
        key === 'z' &&
        gameState.phase === 'playing' &&
        !isTurnAnimating
      ) {
        e.preventDefault();
        handleUndo();
        return;
      }

      // Ignore other modifier combinations so browser/system shortcuts don't trigger tactical hotkeys
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (key === 'm') {
        e.preventDefault();
        handleToggleMute();
        return;
      }

      if (e.key === 'Escape' && gameState.phase === 'playing' && gameState.activeMode !== 'move') {
        e.preventDefault();
        soundEngine.play('undo');
        setGameState((prev) => setActionMode(prev, 'move'));
        setFeedbackText('Modo de ação cancelado. Retornando para deslocamento.');
        return;
      }

      if (key === 'p' || e.key === 'Escape') {
        if (gameState.phase === 'playing' || gameState.phase === 'paused') {
          e.preventDefault();
          handleTogglePause();
        }
        return;
      }

      if (gameState.phase !== 'playing' || isTurnAnimating) return;

      if (key === 'r') {
        e.preventDefault();
        startMission();
        return;
      }
      if (key === 'l') {
        e.preventDefault();
        handleToggleLogDrawer();
        return;
      }
      if (e.key === ' ') {
        e.preventDefault();
        handleEndTurn();
        return;
      }

      if (['1', '2', '3', '4', '5', '6', '7', '8'].includes(key)) {
        const idx = Number(key) - 1;
        const ff = gameState.firefighters[idx];
        if (ff) handleSelectFirefighter(ff.id);
        return;
      }

      const modeHotkeys: Record<string, ActionMode> = {
        q: 'move',
        w: 'hose',
        y: 'foam',
        h: 'hose_line',
        k: 'truck_pos',
        e: 'extinguisher',
        z: 'protect',
        j: 'isolate',
        d: 'door',
        g: 'ladder',
        b: 'breach',
        i: 'inspect',
        t: 'thermal',
        f: 'first_aid',
        c: 'carry',
        x: 'trade',
        o: 'support',
      };
      if (modeHotkeys[key]) {
        e.preventDefault();
        handleSelectMode(modeHotkeys[key]);
      } else if (key === 'u') {
        e.preventDefault();
        handleResupply();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    settingsModalOpen,
    cityDutyModalOpen,
    trainingModalOpen,
    pendingConfirm,
    gameState.phase,
    gameState.activeMode,
    gameState.firefighters,
    isTurnAnimating,
    activeMissionId,
    openDispatch,
    openStation,
    startMission,
    returnToTitle,
    handleUndo,
    handleToggleMute,
    handleTogglePause,
    handleToggleLogDrawer,
    handleEndTurn,
    handleSelectFirefighter,
    handleSelectMode,
    handleResupply,
  ]);

  const handleInspectCurrentTile = useCallback(() => {
    setGameState((prev) => {
      if (prev.inspectedTile) return setInspectedTile(prev, null);
      const ff = getSelectedFirefighter(prev);
      return ff ? setInspectedTile(prev, ff.pos) : prev;
    });
  }, []);

  const isTitle = gameState.phase === 'title';
  const isStation = gameState.phase === 'station';
  const isDispatch = gameState.phase === 'dispatch';
  const showTacticalHud = !isTitle && !isStation && !isDispatch;
  const victimCount = gameState.pois.filter((p) => p.kind === 'victim').length;

  const tutorialGuidance = useMemo(
    () => (showTacticalHud ? getContextualTutorialGuidance(tutorialProgress, gameState) : null),
    [showTacticalHud, tutorialProgress, gameState],
  );

  return (
    <div className="relative w-full h-full min-h-0 bg-[#0D1218] overflow-hidden select-none flex flex-col">
      {showTacticalHud && (
        <TacticalTopBar
          state={gameState}
          muted={muted}
          audioSettings={audioSettings}
          visualOptions={visualOptions}
          isTurnAnimating={isTurnAnimating}
          showLogDrawer={showLogDrawer}
          tutorialActive={Boolean(tutorialGuidance)}
          qualityPreference={qualityPreference}
          activeQualityTier={activeQualityTier}
          canUndo={undoStack.length > 0}
          undoCount={undoStack.length}
          onUndo={handleUndo}
          onOpenSettings={() => {
            soundEngine.play('select');
            setSettingsModalOpen(true);
          }}
          onChangeAudioSettings={handleChangeAudioSettings}
          onChangeVisualOptions={setVisualOptions}
          onChangeQualityPreference={handleChangeQualityPreference}
          onCallReinforcement={handleCallReinforcement}
          onTogglePositionTruck={handleTogglePositionTruck}
          onOpenTrainingCenter={() => handleOpenTrainingCenter(tutorialGuidance?.step.moduleId)}
          onToggleMute={handleToggleMute}
          onTogglePause={handleTogglePause}
          onRestart={() => startMission()}
          onToggleLogDrawer={handleToggleLogDrawer}
          onOpenCommandCenter={handleOpenCommandCenter}
          onInspectCurrentTile={handleInspectCurrentTile}
        />
      )}

      {/* Live 3D Tactical Viewport — automatically fills 100% of remaining viewport height */}
      <div className="relative flex-1 min-h-0 w-full overflow-hidden">
        <TacticalViewport3D
          state={gameState}
          latestFx={latestFx}
          turnAnimEvents={turnAnimEvents}
          turnAnimNonce={turnAnimNonce}
          turnAnimDurationMs={turnAnimDurationMs}
          isTitleShowcase={isTitle || isStation || isDispatch}
          qualityPreference={qualityPreference}
          floorView={floorView}
          visualOptions={visualOptions}
          onChangeFloorView={setFloorView}
          onChangeVisualOptions={setVisualOptions}
          onActiveQualityTierChange={setActiveQualityTier}
          onTileClick={handleTileClick}
          onTileRightClick={handleTileRightClick}
        />

        {showTacticalHud && (
          <TacticalOverlays
            state={gameState}
            isTurnAnimating={isTurnAnimating}
            showLogDrawer={showLogDrawer}
            opsTab={opsDrawerTab}
            onChangeOpsTab={(tab) => {
              setOpsDrawerTab(tab);
              if (tab === 'radio') {
                setGameState((gs) => markAllRadioRead(gs));
              }
            }}
            tutorialProgress={tutorialProgress}
            tutorialGuidance={tutorialGuidance}
            onToggleLogDrawer={handleToggleLogDrawer}
            onCloseInspector={() => setGameState((prev) => setInspectedTile(prev, null))}
            onDismissFieldAlert={handleDismissFieldAlert}
            onSelectFirefighter={handleSelectFirefighter}
            onSelectMode={handleSelectMode}
            onRefillTruck={handleRefillTruck}
            onResupply={handleResupply}
            onSkipTutorial={handleSkipTutorial}
            onToggleTutorialMinimize={() =>
              setTutorialProgress((prev) => toggleTutorialMinimized(prev))
            }
            onOpenTrainingModule={(moduleId) => handleOpenTrainingCenter(moduleId)}
            onRequestSupport={handleRequestSupport}
            onSetPriorities={handleSetPriorities}
            onIssueOrder={handleIssueOrder}
            onUpdateOrder={handleUpdateOrder}
            onCancelOrder={handleCancelOrder}
            onExecuteOrderStep={handleExecuteOrderStep}
            onExecuteOrdersBatch={handleExecuteOrdersBatch}
          />
        )}
      </div>

      {/* Title Screen Overlay */}
      {isTitle && (
        <TitleScreen
          mission={gameState.mission}
          record={record}
          victimCount={victimCount}
          campaignDay={campaign.day}
          tutorialProgress={tutorialProgress}
          activeAutosave={activeAutosave}
          onStart={() => openDispatch(activeMissionId)}
          onResumeMission={handleResumeMission}
          onStartGuided={handleStartGuidedMission}
          onOpenStation={openStation}
          onOpenTrainingCenter={() => handleOpenTrainingCenter()}
          onOpenSettings={() => {
            soundEngine.play('select');
            setSettingsModalOpen(true);
          }}
        />
      )}

      {/* Quartel / Estação 01 Campaign HQ Overlay */}
      {isStation && (
        <StationScreen
          campaign={campaign}
          activeMissionId={activeMissionId}
          proceduralVariantEnabled={proceduralVariantEnabled}
          proceduralSeed={proceduralSeed}
          onDispatchMission={(id) => openDispatch(id)}
          onOpenCityDuty={() => {
            soundEngine.play('select');
            setCityDutyModalOpen(true);
          }}
          onToggleProceduralVariant={() => {
            soundEngine.play('select');
            setProceduralVariantEnabled((v) => !v);
          }}
          onRerollProceduralSeed={() => {
            soundEngine.play('select');
            setProceduralSeed((prev) => ((prev * 1103 + 317) % 8999) + 1000);
          }}
          onPurchaseUpgrade={handlePurchaseStationUpgrade}
          onToggleHardcore={handleToggleHardcore}
          onTreat={handleTreat}
          onTrain={handleTrain}
          onChangeClass={handleChangeClass}
          onUnlockPerk={handleUnlockPerk}
          onRecruitKia={handleRecruitKia}
          onOpenTrainingCenter={() => handleOpenTrainingCenter()}
          onResetCampaign={handleResetCampaign}
          onReturnTitle={returnToTitle}
        />
      )}

      {/* City Duty Map Modal */}
      {cityDutyModalOpen && (
        <CityDutyModal
          campaign={campaign}
          shiftSeed={cityDutyShiftSeed}
          hasUnfilledKia={campaign.roster.some((m) => m.kia)}
          onRerollShift={() => {
            soundEngine.play('select');
            setCityDutyShiftSeed((s) => s + 1);
          }}
          onSelectCall={handleSelectCityDutyCall}
          onClose={() => {
            soundEngine.play('undo');
            setCityDutyModalOpen(false);
          }}
        />
      )}

      {/* Dispatch & Team Preparation Overlay */}
      {isDispatch && (
        <DispatchPrepScreen
          mission={gameState.mission}
          campaign={campaign}
          proceduralSeed={dispatchProceduralSeed}
          onStartOperation={(plan) => executeStartMission(gameState.mission.id, undefined, plan)}
          onBackToStation={openStation}
        />
      )}

      {/* Bottom Adaptive Command Dock */}
      {showTacticalHud && (
        <TacticalBottomDock
          state={gameState}
          isTurnAnimating={isTurnAnimating}
          feedbackText={feedbackText}
          tutorialGuidance={tutorialGuidance}
          onSelectFirefighter={handleSelectFirefighter}
          onSelectMode={handleSelectMode}
          onNotifyDisabledAction={handleNotifyDisabledAction}
          onResupply={handleResupply}
          onRefillTruck={handleRefillTruck}
          onQuickReconnectHose={handleQuickReconnectHose}
          onDisconnectHose={handleDisconnectHose}
          onToggleScba={handleToggleScba}
          onToggleSquad={handleToggleSquad}
          onEndTurn={handleEndTurn}
        />
      )}

      {/* Pause Modal */}
      {gameState.phase === 'paused' && (
        <PauseModal
          onResume={handleTogglePause}
          onOpenSettings={() => {
            soundEngine.play('select');
            setSettingsModalOpen(true);
          }}
          onRestart={() => startMission(undefined, true)}
          onOpenTrainingCenter={() => {
            handleTogglePause();
            handleOpenTrainingCenter(tutorialGuidance?.step.moduleId);
          }}
          onRestartTutorial={handleRestartTutorial}
          onReturnStation={openStation}
          onReturnTitle={returnToTitle}
        />
      )}

      {/* Victory / Defeat Outcome Modal */}
      {(gameState.phase === 'victory' || gameState.phase === 'defeat') && gameState.outcome && (
        <OutcomeModal
          outcome={gameState.outcome}
          colorblindMode={visualOptions.colorblindMode}
          highlightStationForTutorial={
            tutorialProgress.active && tutorialProgress.currentStepId === 'campaign_report'
          }
          onPlayAgain={() => startMission(undefined, true)}
          onReturnStation={openStation}
          onReturnTitle={returnToTitle}
        />
      )}

      {/* Unified Settings Modal (Audio, Quality, Colorblind, Turn Speed, Smart Click) */}
      {settingsModalOpen && (
        <SettingsModal
          audioSettings={audioSettings}
          visualOptions={visualOptions}
          qualityPreference={qualityPreference}
          activeQualityTier={activeQualityTier}
          ergonomicsSettings={ergonomicsSettings}
          onChangeAudioSettings={handleChangeAudioSettings}
          onChangeVisualOptions={setVisualOptions}
          onChangeQualityPreference={handleChangeQualityPreference}
          onChangeErgonomicsSettings={(next) => {
            setErgonomicsSettings(next);
            soundEngine.play('select');
          }}
          onClose={() => {
            soundEngine.play('undo');
            setSettingsModalOpen(false);
          }}
        />
      )}

      {/* Interactive Training Center Modal ("Central de Treinamento") */}
      {trainingModalOpen && (
        <TrainingCenterModal
          initialModuleId={trainingModuleId}
          tutorialProgress={tutorialProgress}
          onClose={() => setTrainingModalOpen(false)}
          onStartGuidedMission={handleStartGuidedMission}
          onRestartTutorial={handleRestartTutorial}
        />
      )}

      {/* Confirmation Dialog for High-Consequence / Irreversible Actions */}
      {pendingConfirm && (
        <ConfirmActionDialog
          confirmation={pendingConfirm.dialog}
          onCancel={() => {
            soundEngine.play('undo');
            setPendingConfirm(null);
          }}
          onConfirm={(suppress) => {
            if (suppress && pendingConfirm.suppressKey === 'end_turn') {
              setSuppressEndTurnConfirm(true);
            }
            const action = pendingConfirm.onConfirm;
            setPendingConfirm(null);
            action();
          }}
        />
      )}
    </div>
  );
}

export default App;
