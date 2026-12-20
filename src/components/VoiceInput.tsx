import React, { useEffect, useState } from 'react';
import {
  Check,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Square,
  Volume2,
  Cpu,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { LanguageCode } from '../types/common';

const MOCK_TRANSCRIPTS: Record<LanguageCode, string> = {
  en: 'There has been a major drinking water pipeline leak near the main gate of Sahyadri Colony, Ward 12, for the past three days. Water is wasting continuously on the road and causing inconvenience to elderly citizens and school children.',
  hi: 'वार्ड 12 में सह्याद्री कॉलोनी के मुख्य द्वार के पास पिछले तीन दिनों से पीने के पानी की मुख्य पाइपलाइन से लगातार पानी बह रहा है। सड़क पर जलभराव होने से बुजुर्गों और स्कूली बच्चों को आने-जाने में भारी परेशानी हो रही है।',
  mr: 'प्रभाग १२ मधील सह्याद्री कॉलनीच्या मुख्य प्रवेशद्वाराजवळ गेल्या तीन दिवसांपासून पिण्याच्या पाण्याच्या मुख्य पाइपलाइनमधून सतत पाणी गळती होत आहे. रस्त्यावर पाणी साचल्यामुळे ज्येष्ठ नागरिक आणि शालेय विद्यार्थ्यांना चालणे कठीण झाले आहे.',
};

interface VoiceInputProps {
  defaultLanguage?: LanguageCode;
  initialTranscript?: string;
  onApplyTranscript?: (transcript: string, voiceLanguage: LanguageCode) => void;
  compact?: boolean;
}

export const VoiceInput: React.FC<VoiceInputProps> = ({
  defaultLanguage = 'en',
  initialTranscript = '',
  onApplyTranscript,
  compact = false,
}) => {
  const { t } = useTranslation();
  const [voiceLang, setVoiceLang] = useState<LanguageCode>(defaultLanguage);
  const [isRecording, setIsRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [hasRecording, setHasRecording] = useState(Boolean(initialTranscript));
  const [isPlayingPreview, setIsPlayingPreview] = useState(false);
  const [transcript, setTranscript] = useState(initialTranscript);
  const [applied, setApplied] = useState(false);

  useEffect(() => {
    setVoiceLang(defaultLanguage);
  }, [defaultLanguage]);

  useEffect(() => {
    if (!isRecording) return;
    const timer = window.setInterval(() => {
      setSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isRecording]);

  useEffect(() => {
    if (!isPlayingPreview) return;
    const timer = window.setTimeout(() => {
      setIsPlayingPreview(false);
    }, 3500);
    return () => window.clearTimeout(timer);
  }, [isPlayingPreview]);

  const formatDuration = (totalSec: number) => {
    const mins = String(Math.floor(totalSec / 60)).padStart(2, '0');
    const secs = String(totalSec % 60).padStart(2, '0');
    return `${mins}:${secs}`;
  };

  const handleStart = () => {
    setIsRecording(true);
    setHasRecording(false);
    setSeconds(0);
    setApplied(false);
  };

  const handleStop = () => {
    setIsRecording(false);
    setHasRecording(true);
    if (!transcript.trim()) {
      setTranscript(MOCK_TRANSCRIPTS[voiceLang]);
    }
  };

  const handleReset = () => {
    setIsRecording(false);
    setHasRecording(false);
    setIsPlayingPreview(false);
    setSeconds(0);
    setTranscript('');
    setApplied(false);
  };

  const handleLoadSampleForLanguage = (lang: LanguageCode) => {
    setVoiceLang(lang);
    if (hasRecording) {
      setTranscript(MOCK_TRANSCRIPTS[lang]);
      setApplied(false);
    }
  };

  const handleApply = () => {
    if (!transcript.trim() || !onApplyTranscript) return;
    onApplyTranscript(transcript.trim(), voiceLang);
    setApplied(true);
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-[#0F2942]">
            {t('voice.title')}
          </h3>
          {!compact && (
            <p className="mt-0.5 text-sm text-slate-600">{t('voice.subtitle')}</p>
          )}
        </div>

        <div className="flex items-center gap-2">
          <label
            htmlFor="voice-sim-lang"
            className="text-xs font-medium text-slate-600"
          >
            {t('voice.mockLanguageLabel')}:
          </label>
          <select
            id="voice-sim-lang"
            value={voiceLang}
            onChange={(e) => handleLoadSampleForLanguage(e.target.value as LanguageCode)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800"
          >
            <option value="en">English</option>
            <option value="hi">हिंदी</option>
            <option value="mr">मराठी</option>
          </select>
        </div>
      </div>

      {/* Controls */}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {!isRecording ? (
          <button
            type="button"
            onClick={handleStart}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0D7A6F] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#095c54]"
          >
            <Mic className="h-4 w-4" aria-hidden="true" />
            {hasRecording ? t('voice.reRecord') : t('voice.startRecording')}
          </button>
        ) : (
          <button
            type="button"
            onClick={handleStop}
            className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-rose-700"
          >
            <Square className="h-4 w-4 fill-current" aria-hidden="true" />
            {t('voice.stopRecording')}
          </button>
        )}

        {isRecording && (
          <div className="flex items-center gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-600 animate-gentle-pulse" />
            <span>{t('voice.recordingActive')}</span>
            <span className="font-mono text-rose-900">
              {formatDuration(seconds)}
            </span>
          </div>
        )}

        {hasRecording && !isRecording && (
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            {t('common.clearFilters')}
          </button>
        )}
      </div>

      {/* Simulated Audio Preview */}
      {hasRecording && !isRecording && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setIsPlayingPreview((prev) => !prev)}
              aria-label={t('voice.audioPreview')}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0F2942] text-white hover:bg-[#173d61]"
            >
              {isPlayingPreview ? (
                <Pause className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Play className="ml-0.5 h-4 w-4" aria-hidden="true" />
              )}
            </button>
            <div>
              <p className="text-xs font-semibold text-slate-800">
                {t('voice.audioPreview')}
              </p>
              <p className="text-[11px] text-slate-500">
                {formatDuration(Math.max(seconds, 6))} · Mock Audio Stream
              </p>
            </div>
          </div>

          <div className="flex flex-1 items-center gap-1 px-2 min-w-32 max-w-xs" aria-hidden="true">
            {[28, 46, 70, 35, 85, 60, 42, 78, 52, 65, 38, 72, 48, 30].map(
              (height, idx) => (
                <span
                  key={idx}
                  className={`w-1.5 rounded-full transition-all ${
                    isPlayingPreview ? 'bg-[#0D7A6F]' : 'bg-slate-300'
                  }`}
                  style={{ height: `${Math.round(height * 0.28)}px` }}
                />
              )
            )}
          </div>

          <Volume2 className="h-4 w-4 text-slate-400" aria-hidden="true" />
        </div>
      )}

      {/* Editable Transcript Preview */}
      <div className="mt-4">
        <label
          htmlFor="voice-transcript-box"
          className="block text-xs font-semibold text-slate-700"
        >
          {t('voice.transcriptLabel')}
        </label>
        <textarea
          id="voice-transcript-box"
          rows={compact ? 3 : 4}
          value={transcript}
          onChange={(e) => {
            setTranscript(e.target.value);
            setApplied(false);
          }}
          placeholder={t('voice.transcriptPlaceholder')}
          className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0D7A6F] focus:outline-none"
        />

        {onApplyTranscript && (
          <div className="mt-2.5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={!transcript.trim()}
              onClick={handleApply}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2942] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#173d61] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              {t('voice.applyTranscript')}
            </button>

            {applied && (
              <span className="text-xs font-semibold text-emerald-700">
                ✓ {t('voice.appliedBadge')}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Future AI Pipeline Transparency Note */}
      <div className="mt-3 flex items-start gap-2 rounded-lg border border-slate-200 bg-white/80 px-3 py-2 text-xs text-slate-600">
        <Cpu className="mt-0.5 h-4 w-4 shrink-0 text-[#0F2942]" aria-hidden="true" />
        <span>{t('voice.futurePipelineNote')}</span>
      </div>
    </div>
  );
};
