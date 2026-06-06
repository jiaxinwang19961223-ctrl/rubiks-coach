import { useState, useCallback, useRef } from 'react';
import { useCubeStore } from '../stores/cubeStore';

export interface VoiceNarrationHandle {
  speak: (text: string) => Promise<void>;
  stopSpeaking: () => void;
  isSpeaking: boolean;
  toggle: () => void;
}

export function useVoiceNarration(): VoiceNarrationHandle {
  const voiceEnabled = useCubeStore((s) => s.voiceEnabled);
  const setVoiceEnabled = useCubeStore((s) => s.setVoiceEnabled);

  const [isSpeaking, setIsSpeaking] = useState(false);
  const uttRef = useRef<SpeechSynthesisUtterance | null>(null);

  const getChineseVoice = useCallback((): SpeechSynthesisVoice | null => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return null;
    const voices = window.speechSynthesis.getVoices();
    return (
      voices.find((v) => v.lang === 'zh-CN') ??
      voices.find((v) => v.lang.startsWith('zh')) ??
      null
    );
  }, []);

  const speak = useCallback(
    (text: string): Promise<void> => {
      if (!voiceEnabled) return Promise.resolve();
      if (typeof window === 'undefined' || !window.speechSynthesis) {
        return Promise.resolve();
      }

      return new Promise((resolve) => {
        const synth = window.speechSynthesis;
        synth.cancel();

        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'zh-CN';
        utterance.rate = 1.0;
        utterance.pitch = 1.0;

        const voice = getChineseVoice();
        if (voice) utterance.voice = voice;

        utterance.onend = () => {
          setIsSpeaking(false);
          resolve();
        };
        utterance.onerror = () => {
          setIsSpeaking(false);
          resolve();
        };

        setIsSpeaking(true);
        uttRef.current = utterance;
        synth.speak(utterance);
      });
    },
    [voiceEnabled, getChineseVoice],
  );

  const stopSpeaking = useCallback(() => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    setIsSpeaking(false);
  }, []);

  const toggle = useCallback(() => {
    setVoiceEnabled(!voiceEnabled);
  }, [voiceEnabled, setVoiceEnabled]);

  return {
    speak,
    stopSpeaking,
    isSpeaking,
    toggle,
  };
}
