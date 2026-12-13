import React from 'react';
import {
  AlertTriangle,
  Eye,
  Gauge,
  Monitor,
  MousePointerClick,
  RotateCcw,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AudioSettings, DEFAULT_AUDIO_SETTINGS } from '../audio/soundEngine';
import {
  DEFAULT_ERGONOMICS_SETTINGS,
  ErgonomicsSettings,
  TURN_SPEED_OPTIONS,
} from '../game/ergonomics';
import {
  GRAPHICS_QUALITY_PRESETS,
  GraphicsQualityPreference,
  GraphicsQualityTier,
} from '../scene3d/graphicsQuality';
import { DEFAULT_SCENE_VISUAL_OPTIONS, SceneVisualOptions } from '../scene3d/visualOptions';

interface SettingsModalProps {
  audioSettings: AudioSettings;
  visualOptions: SceneVisualOptions;
  qualityPreference: GraphicsQualityPreference;
  activeQualityTier: GraphicsQualityTier;
  ergonomicsSettings: ErgonomicsSettings;
  onChangeAudioSettings: (next: AudioSettings) => void;
  onChangeVisualOptions: (next: SceneVisualOptions) => void;
  onChangeQualityPreference: (pref: GraphicsQualityPreference) => void;
  onChangeErgonomicsSettings: (next: ErgonomicsSettings) => void;
  onClose: () => void;
}

const QUALITY_OPTIONS: Array<{ id: GraphicsQualityPreference; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'low', label: 'Baixa' },
  { id: 'medium', label: 'Média' },
  { id: 'high', label: 'Alta' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  audioSettings,
  visualOptions,
  qualityPreference,
  activeQualityTier,
  ergonomicsSettings,
  onChangeAudioSettings,
  onChangeVisualOptions,
  onChangeQualityPreference,
  onChangeErgonomicsSettings,
  onClose,
}) => {
  const handleResetDefaults = () => {
    onChangeAudioSettings({ ...DEFAULT_AUDIO_SETTINGS });
    onChangeVisualOptions({ ...DEFAULT_SCENE_VISUAL_OPTIONS });
    onChangeQualityPreference('auto');
    onChangeErgonomicsSettings({ ...DEFAULT_ERGONOMICS_SETTINGS });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      data-testid="settings-modal"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4 animate-panel-in overflow-y-auto"
    >
      <div className="w-full max-w-lg bg-[#131A24] border border-slate-700 rounded-lg shadow-2xl my-auto flex flex-col max-h-[90dvh]">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <SlidersHorizontal className="w-5 h-5 text-sky-400 shrink-0" />
            <div>
              <h2
                id="settings-modal-title"
                className="font-display text-2xl font-extrabold tracking-tight text-slate-100 leading-none"
              >
                Configurações
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Áudio, gráficos 3D, acessibilidade e ritmo de turno
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="settings-close-btn"
            onClick={onClose}
            aria-label="Fechar configurações"
            className="w-10 h-10 rounded-md hover:bg-slate-800 flex items-center justify-center text-slate-400 hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto tactical-scroll p-5 space-y-5">
          {/* 1. Audio Volumes */}
          <section aria-labelledby="settings-audio-heading" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3
                id="settings-audio-heading"
                className="text-xs font-semibold text-slate-200 flex items-center gap-2"
              >
                {audioSettings.muted ? (
                  <VolumeX className="w-4 h-4 text-slate-400" />
                ) : (
                  <Volume2 className="w-4 h-4 text-sky-400" />
                )}
                <span>Volumes de Áudio</span>
              </h3>
              <button
                type="button"
                data-testid="settings-mute-toggle"
                onClick={() =>
                  onChangeAudioSettings({ ...audioSettings, muted: !audioSettings.muted })
                }
                className={`px-2.5 py-1 rounded border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  audioSettings.muted
                    ? 'bg-red-500/15 border-red-500/50 text-red-200'
                    : 'bg-[#17212E] border-slate-700 text-sky-300 hover:border-slate-500'
                }`}
              >
                {audioSettings.muted ? 'Som Silenciado' : 'Silenciar Tudo'}
              </button>
            </div>

            <div className="bg-[#0E141D] border border-slate-800 rounded-md p-3.5 space-y-2.5">
              {(
                [
                  { key: 'masterVolume', testKey: 'master', label: 'Geral' },
                  { key: 'sfxVolume', testKey: 'sfx', label: 'Efeitos' },
                  { key: 'ambienceVolume', testKey: 'ambience', label: 'Ambiente' },
                  { key: 'radioVolume', testKey: 'radio', label: 'Rádio' },
                ] as const
              ).map(({ key, testKey, label }) => {
                const pct = Math.round(audioSettings[key] * 100);
                return (
                  <label
                    key={key}
                    className="flex items-center gap-3 text-xs text-slate-300"
                  >
                    <span className="w-20 shrink-0 font-medium">{label}</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={pct}
                      data-testid={`settings-volume-${testKey}`}
                      aria-label={`Volume ${label}`}
                      onChange={(e) =>
                        onChangeAudioSettings({
                          ...audioSettings,
                          muted: false,
                          [key]: Number(e.target.value) / 100,
                        })
                      }
                      className="flex-1 accent-sky-400 cursor-pointer h-1.5"
                    />
                    <span className="w-10 text-right font-mono-tabular text-slate-300">
                      {pct}%
                    </span>
                  </label>
                );
              })}
            </div>
          </section>

          {/* 2. Graphics Quality */}
          <section aria-labelledby="settings-quality-heading" className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3
                id="settings-quality-heading"
                className="text-xs font-semibold text-slate-200 flex items-center gap-2"
              >
                <Monitor className="w-4 h-4 text-sky-400" />
                <span>Qualidade Gráfica 3D</span>
              </h3>
              <span className="font-mono-tabular text-xs text-sky-300">
                Ativa: {GRAPHICS_QUALITY_PRESETS[activeQualityTier].label}
              </span>
            </div>

            <div
              className="grid grid-cols-4 gap-1.5"
              role="group"
              aria-label="Qualidade gráfica 3D"
            >
              {QUALITY_OPTIONS.map((opt) => {
                const selected = qualityPreference === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`settings-quality-${opt.id}`}
                    aria-pressed={selected}
                    onClick={() => onChangeQualityPreference(opt.id)}
                    className={`min-h-[42px] px-2 rounded-md border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      selected
                        ? 'bg-sky-500/20 border-sky-400 text-sky-100'
                        : 'bg-[#0E141D] border-slate-700/80 text-slate-400 hover:text-slate-200 hover:border-slate-600'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* 3. Turn Speed */}
          <section aria-labelledby="settings-speed-heading" className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3
                id="settings-speed-heading"
                className="text-xs font-semibold text-slate-200 flex items-center gap-2"
              >
                <Gauge className="w-4 h-4 text-amber-400" />
                <span>Velocidade de Turno</span>
              </h3>
              <span className="text-xs text-slate-400">
                {
                  TURN_SPEED_OPTIONS.find((o) => o.id === ergonomicsSettings.turnSpeed)
                    ?.description
                }
              </span>
            </div>

            <div
              className="grid grid-cols-3 gap-1.5"
              role="group"
              aria-label="Velocidade de turno"
            >
              {TURN_SPEED_OPTIONS.map((opt) => {
                const selected = ergonomicsSettings.turnSpeed === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`settings-turn-speed-${opt.id}`}
                    aria-pressed={selected}
                    onClick={() =>
                      onChangeErgonomicsSettings({
                        ...ergonomicsSettings,
                        turnSpeed: opt.id,
                      })
                    }
                    className={`min-h-[42px] px-2.5 rounded-md border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      selected
                        ? 'bg-amber-500/20 border-amber-400 text-amber-100'
                        : 'bg-[#0E141D] border-slate-700/80 text-slate-400 hover:text-slate-200 hover:border-slate-600'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* 4. Colorblind Accessibility, Threat Overlay & Smart Click */}
          <section aria-labelledby="settings-accessibility-heading" className="space-y-2.5">
            <h3
              id="settings-accessibility-heading"
              className="text-xs font-semibold text-slate-200 flex items-center gap-2"
            >
              <Eye className="w-4 h-4 text-emerald-400" />
              <span>Acessibilidade &amp; Ergonomia Tática</span>
            </h3>

            <div className="space-y-2">
              <button
                type="button"
                data-testid="settings-colorblind-toggle"
                aria-pressed={visualOptions.colorblindMode}
                onClick={() =>
                  onChangeVisualOptions({
                    ...visualOptions,
                    colorblindMode: !visualOptions.colorblindMode,
                  })
                }
                className={`w-full text-left p-3 rounded-md border flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                  visualOptions.colorblindMode
                    ? 'bg-sky-500/15 border-sky-400 text-slate-100'
                    : 'bg-[#0E141D] border-slate-800 text-slate-300 hover:border-slate-700'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-100">
                    Modo Daltonismo (Paleta Okabe-Ito)
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Substitui contrastes vermelho/verde por azul-celeste, âmbar e vermelhão no mapa e replay.
                  </div>
                </div>
                <span
                  className={`font-mono-tabular text-xs font-bold shrink-0 ${
                    visualOptions.colorblindMode ? 'text-sky-300' : 'text-slate-500'
                  }`}
                >
                  {visualOptions.colorblindMode ? 'ATIVADO' : 'DESATIVADO'}
                </span>
              </button>

              <button
                type="button"
                data-testid="settings-threats-toggle"
                aria-pressed={visualOptions.showThreatOverlay}
                onClick={() =>
                  onChangeVisualOptions({
                    ...visualOptions,
                    showThreatOverlay: !visualOptions.showThreatOverlay,
                  })
                }
                className={`w-full text-left p-3 rounded-md border flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                  visualOptions.showThreatOverlay
                    ? 'bg-orange-500/15 border-orange-400 text-slate-100'
                    : 'bg-[#0E141D] border-slate-800 text-slate-300 hover:border-slate-700'
                }`}
              >
                <div className="min-w-0 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-orange-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-semibold text-slate-100">
                      Sobreposição de Ameaças 3D
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      Destaca calor radiante, vazamentos de gás, risco elétrico e colapso estrutural.
                    </div>
                  </div>
                </div>
                <span
                  className={`font-mono-tabular text-xs font-bold shrink-0 ${
                    visualOptions.showThreatOverlay ? 'text-orange-300' : 'text-slate-500'
                  }`}
                >
                  {visualOptions.showThreatOverlay ? 'ATIVADO' : 'DESATIVADO'}
                </span>
              </button>

              <button
                type="button"
                data-testid="settings-smartclick-toggle"
                aria-pressed={ergonomicsSettings.smartClickEnabled}
                onClick={() =>
                  onChangeErgonomicsSettings({
                    ...ergonomicsSettings,
                    smartClickEnabled: !ergonomicsSettings.smartClickEnabled,
                  })
                }
                className={`w-full text-left p-3 rounded-md border flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                  ergonomicsSettings.smartClickEnabled
                    ? 'bg-emerald-500/15 border-emerald-400/80 text-slate-100'
                    : 'bg-[#0E141D] border-slate-800 text-slate-300 hover:border-slate-700'
                }`}
              >
                <div className="min-w-0 flex items-start gap-2">
                  <MousePointerClick className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-semibold text-slate-100">
                      Smart Click no Mapa
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      No modo Mover, clicar diretamente em portas, focos, riscos, hidrantes ou vítimas executa a ação mais adequada automaticamente.
                    </div>
                  </div>
                </div>
                <span
                  className={`font-mono-tabular text-xs font-bold shrink-0 ${
                    ergonomicsSettings.smartClickEnabled ? 'text-emerald-300' : 'text-slate-500'
                  }`}
                >
                  {ergonomicsSettings.smartClickEnabled ? 'ATIVADO' : 'DESATIVADO'}
                </span>
              </button>
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-t border-slate-800 bg-[#10161F] rounded-b-lg shrink-0">
          <button
            type="button"
            data-testid="settings-reset-btn"
            onClick={handleResetDefaults}
            className="px-3 py-2 rounded-md border border-slate-700 bg-[#17212E] hover:bg-[#1F2C3D] text-slate-300 hover:text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap min-h-[40px]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restaurar Padrões</span>
          </button>

          <button
            type="button"
            data-testid="settings-done-btn"
            onClick={onClose}
            className="px-5 py-2 rounded-md bg-[#E5482E] hover:bg-[#DC3A20] text-white font-display text-base font-bold tracking-wide transition-colors cursor-pointer whitespace-nowrap min-h-[40px]"
          >
            Concluir
          </button>
        </div>
      </div>
    </div>
  );
};
