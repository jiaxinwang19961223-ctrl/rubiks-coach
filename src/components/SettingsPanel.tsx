import { useCubeStore } from '../stores/cubeStore';
import { useTranslation } from '../hooks/useTranslation';
import { LANG_NAMES, type Lang } from '../i18n/translations';

interface SettingsPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function SettingsPanel({ isOpen, onClose }: SettingsPanelProps) {
  const language = useCubeStore((s) => s.language);
  const teachingMethod = useCubeStore((s) => s.teachingMethod);
  const voiceEnabled = useCubeStore((s) => s.voiceEnabled);
  const autoPlaySpeed = useCubeStore((s) => s.autoPlaySpeed);
  const setLanguage = useCubeStore((s) => s.setLanguage);
  const setTeachingMethod = useCubeStore((s) => s.setTeachingMethod);
  const setVoiceEnabled = useCubeStore((s) => s.setVoiceEnabled);
  const setAutoPlaySpeed = useCubeStore((s) => s.setAutoPlaySpeed);
  const { t } = useTranslation();

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-end" onClick={onClose}>
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" />

      {/* Panel */}
      <div
        className="relative w-80 max-w-[85vw] h-full bg-slate-800 border-l border-slate-700
                   shadow-2xl p-6 overflow-y-auto animate-slideInRight"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-bold text-white">{t('settings.title')}</h2>
          <button
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-lg
                       bg-slate-700 hover:bg-slate-600 text-slate-300 transition-colors"
          >
            ✕
          </button>
        </div>

        <div className="space-y-5">
          {/* Voice Toggle */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="text-sm font-medium text-white">{t('settings.voice')}</span>
              <button
                onClick={() => setVoiceEnabled(!voiceEnabled)}
                className={`relative w-11 h-6 rounded-full transition-colors duration-200
                  ${voiceEnabled ? 'bg-blue-600' : 'bg-slate-600'}`}
              >
                <span
                  className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform duration-200
                    ${voiceEnabled ? 'translate-x-5.5' : 'translate-x-0.5'}`}
                />
              </button>
            </div>
            <p className="text-xs text-slate-500">{t('settings.voiceDesc')}</p>
          </div>

          {/* Animation Speed */}
          <div>
            <div className="text-sm font-medium text-white mb-2">{t('settings.animationSpeed')}</div>
            <div className="flex gap-1 bg-slate-700 rounded-lg p-0.5">
              {[0.5, 1, 2].map((s) => (
                <button
                  key={s}
                  onClick={() => setAutoPlaySpeed(s)}
                  className={`flex-1 py-1.5 rounded text-xs font-bold transition-all duration-200
                    ${autoPlaySpeed === s
                      ? 'bg-slate-500 text-white'
                      : 'text-slate-400 hover:text-white'
                    }`}
                >
                  {s}x
                </button>
              ))}
            </div>
          </div>

          {/* Teaching Method */}
          <div>
            <div className="text-sm font-medium text-white mb-2">{t('settings.teachingMethod')}</div>
            <div className="space-y-1">
              {(['cfop', 'beginner'] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => setTeachingMethod(m)}
                  className={`w-full text-left px-3 py-2 rounded-lg text-sm transition-all duration-200
                    ${teachingMethod === m
                      ? 'bg-blue-600/20 border border-blue-500/40 text-white'
                      : 'bg-slate-700/50 border border-transparent text-slate-400 hover:bg-slate-700'
                    }`}
                >
                  {m === 'cfop' ? t('settings.methodCfop') : t('settings.methodBeginner')}
                </button>
              ))}
            </div>
          </div>

          {/* Language */}
          <div>
            <div className="text-sm font-medium text-white mb-2">{t('settings.language')}</div>
            <div className="flex gap-1 bg-slate-700 rounded-lg p-0.5">
              {(Object.keys(LANG_NAMES) as Lang[]).map((l) => (
                <button
                  key={l}
                  onClick={() => setLanguage(l)}
                  className={`flex-1 py-1.5 rounded text-xs font-bold transition-all duration-200
                    ${language === l
                      ? 'bg-slate-500 text-white'
                      : 'text-slate-400 hover:text-white'
                    }`}
                >
                  {LANG_NAMES[l]}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
