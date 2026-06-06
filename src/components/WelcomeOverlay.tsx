import { useState } from 'react';
import { useCubeStore } from '../stores/cubeStore';
import { useTranslation } from '../hooks/useTranslation';

interface WelcomeOverlayProps {
  onStartScan: () => void;
  onStartLearn: () => void;
}

export default function WelcomeOverlay({ onStartScan, onStartLearn }: WelcomeOverlayProps) {
  const [dontShow, setDontShow] = useState(false);
  const setShowWelcome = useCubeStore((s) => s.setShowWelcome);
  const { t } = useTranslation();

  const handleDismiss = (action?: () => void) => {
    if (dontShow) setShowWelcome(false);
    action?.();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm animate-fadeIn">
      <div className="bg-slate-800 border border-slate-600 rounded-2xl shadow-2xl max-w-md w-full mx-4 overflow-hidden animate-scaleIn">
        {/* Header */}
        <div className="bg-gradient-to-r from-blue-600 to-purple-600 p-6 text-center">
          <div className="text-5xl mb-3">🧊</div>
          <h2 className="text-2xl font-bold text-white">{t('welcome.title')}</h2>
        </div>

        {/* Steps */}
        <div className="p-6 space-y-4">
          {[1, 2, 3].map((step) => (
            <div key={step} className="flex items-start gap-3 animate-slideUp" style={{ animationDelay: `${step * 150}ms` }}>
              <div className="flex-shrink-0 w-8 h-8 rounded-full bg-blue-600 flex items-center justify-center text-white text-sm font-bold">
                {step}
              </div>
              <div>
                <div className="text-white font-medium text-sm">
                  {t(`welcome.step${step}Title` as any)}
                </div>
                <div className="text-slate-400 text-xs mt-0.5">
                  {t(`welcome.step${step}Desc` as any)}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Actions */}
        <div className="px-6 pb-6 space-y-3">
          <button
            onClick={() => handleDismiss(onStartScan)}
            className="w-full px-4 py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-xl
                       font-medium transition-all duration-200 active:scale-95"
          >
            {t('welcome.startScan')}
          </button>
          <button
            onClick={() => handleDismiss(onStartLearn)}
            className="w-full px-4 py-3 bg-slate-700 hover:bg-slate-600 text-slate-200
                       rounded-xl font-medium transition-all duration-200 active:scale-95"
          >
            {t('welcome.startLearn')}
          </button>

          {/* Don't show again */}
          <label className="flex items-center gap-2 cursor-pointer text-slate-400 text-xs">
            <input
              type="checkbox"
              checked={dontShow}
              onChange={(e) => setDontShow(e.target.checked)}
              className="rounded border-slate-600 bg-slate-700 accent-blue-500"
            />
            {t('welcome.dontShow')}
          </label>
        </div>
      </div>
    </div>
  );
}
