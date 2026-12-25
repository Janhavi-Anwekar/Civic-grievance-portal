import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Cpu,
  Loader2,
  Mic,
  RotateCcw,
  Sparkles,
  Square,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  VoiceApiError,
  voiceService,
  type VoiceExtractionContext,
  type VoiceExtractResult,
} from '../services/voiceService';
import type { LanguageCode } from '../types/common';

interface VoiceInputProps {
  defaultLanguage?: LanguageCode;
  initialTranscript?: string;
  onApplyTranscript?: (transcript: string, voiceLanguage: LanguageCode) => void;
  onApplyExtractedFields?: (
    extracted: VoiceExtractResult,
    transcript: string,
    voiceLanguage: LanguageCode
  ) => void;
  extractionContext?: VoiceExtractionContext;
  hideLanguageSelector?: boolean;
  titleOverride?: string;
  subtitleOverride?: string;
  compact?: boolean;
}

export const VoiceInput: React.FC<VoiceInputProps> = ({
  defaultLanguage = 'en',
  initialTranscript = '',
  onApplyTranscript,
  onApplyExtractedFields,
  extractionContext,
  hideLanguageSelector = false,
  titleOverride,
  subtitleOverride,
  compact = false,
}) => {
  const { t } = useTranslation();
  const [voiceLang, setVoiceLang] = useState<LanguageCode>(defaultLanguage);
  const [isRecording, setIsRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [transcript, setTranscript] = useState(initialTranscript);
  const [applied, setApplied] = useState(false);
  const [extractedApplied, setExtractedApplied] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadConfirmation, setUploadConfirmation] = useState('');
  const [isExtracting, setIsExtracting] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState('');

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);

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
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
      if (audioUrl) {
        URL.revokeObjectURL(audioUrl);
      }
    };
  }, [audioUrl]);

  const formatDuration = (totalSec: number) => {
    const mins = String(Math.floor(totalSec / 60)).padStart(2, '0');
    const secs = String(totalSec % 60).padStart(2, '0');
    return `${mins}:${secs}`;
  };

  const stopMediaTracks = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  };

  const handleStart = async () => {
    setVoiceNotice('');
    setUploadConfirmation('');
    setApplied(false);
    setExtractedApplied(false);

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function' ||
      typeof MediaRecorder === 'undefined'
    ) {
      setVoiceNotice(t('voice.micUnsupported'));
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const mimeType = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : '';
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        stopMediaTracks();
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        if (audioUrl) {
          URL.revokeObjectURL(audioUrl);
        }
        const nextUrl = URL.createObjectURL(blob);
        setAudioUrl(nextUrl);

        if (blob.size === 0) return;

        const mime = recorder.mimeType || blob.type || 'audio/webm';
        const ext = mime.includes('ogg')
          ? 'ogg'
          : mime.includes('mp4')
            ? 'mp4'
            : 'webm';
        const audioFile = new File([blob], `complaint-${Date.now()}.${ext}`, {
          type: mime,
        });

        setIsUploading(true);
        setVoiceNotice('');
        setUploadConfirmation('');
        try {
          const uploaded = await voiceService.uploadVoiceAudio(audioFile, voiceLang);
          const kb = Math.max(1, Math.round(uploaded.sizeBytes / 1024));
          setUploadConfirmation(
            `${t('voice.uploadSuccess')} (${uploaded.filename}, ${kb} KB)`
          );
        } catch (err) {
          if (err instanceof VoiceApiError) {
            setVoiceNotice(`${t('voice.uploadFailed')}: ${err.message}`);
          } else {
            setVoiceNotice(t('voice.uploadFailed'));
          }
        } finally {
          setIsUploading(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setSeconds(0);
      setIsRecording(true);
    } catch {
      stopMediaTracks();
      setVoiceNotice(t('voice.micPermissionError'));
    }
  };

  const handleStop = () => {
    setIsRecording(false);
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== 'inactive'
    ) {
      mediaRecorderRef.current.stop();
    } else {
      stopMediaTracks();
    }
  };

  const handleReset = () => {
    if (isRecording) {
      handleStop();
    }
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
      setAudioUrl(null);
    }
    setSeconds(0);
    setTranscript('');
    setApplied(false);
    setExtractedApplied(false);
    setUploadConfirmation('');
    setVoiceNotice('');
  };

  const handleApply = () => {
    if (!transcript.trim() || !onApplyTranscript) return;
    onApplyTranscript(transcript.trim(), voiceLang);
    setApplied(true);
  };

  const handleExtractFields = async () => {
    if (!onApplyExtractedFields) return;
    if (transcript.trim().length < 3) {
      setVoiceNotice(t('voice.emptyTranscriptError'));
      return;
    }

    setIsExtracting(true);
    setVoiceNotice('');
    try {
      const extracted = await voiceService.extractVoiceDetails(
        transcript.trim(),
        voiceLang,
        extractionContext
      );
      onApplyExtractedFields(extracted, transcript.trim(), voiceLang);
      setExtractedApplied(true);
      setApplied(true);
    } catch (err) {
      if (err instanceof VoiceApiError) {
        setVoiceNotice(
          err.status === 503 || err.isNetworkError
            ? `${t('voice.aiUnavailable')} (${err.message})`
            : err.message
        );
      } else {
        setVoiceNotice(t('voice.aiUnavailable'));
      }
    } finally {
      setIsExtracting(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-[#0F2942]">
            {titleOverride ?? t('voice.title')}
          </h3>
          {!compact && (
            <p className="mt-0.5 text-sm text-slate-600">
              {subtitleOverride ?? t('voice.subtitle')}
            </p>
          )}
        </div>

        {!hideLanguageSelector && (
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
              onChange={(e) => setVoiceLang(e.target.value as LanguageCode)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800"
            >
              <option value="en">English</option>
              <option value="hi">हिंदी</option>
              <option value="mr">मराठी</option>
            </select>
          </div>
        )}
      </div>

      {/* Controls */}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {!isRecording ? (
          <button
            type="button"
            disabled={isUploading}
            onClick={handleStart}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0D7A6F] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#095c54] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Mic className="h-4 w-4" aria-hidden="true" />
            {audioUrl ? t('voice.reRecord') : t('voice.startRecording')}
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

        {isUploading && (
          <div className="flex items-center gap-2 rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-800">
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            <span>{t('voice.uploading')}</span>
          </div>
        )}

        {(audioUrl || transcript) && !isRecording && (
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

      {/* Recorded Audio Preview */}
      {audioUrl && !isRecording && (
        <div className="mt-4 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5">
          <p className="mb-1.5 text-xs font-semibold text-slate-800">
            {t('voice.audioPreview')} ({formatDuration(seconds)})
          </p>
          <audio controls src={audioUrl} className="w-full h-9" />
        </div>
      )}

      {uploadConfirmation && !isRecording && (
        <div className="mt-3 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
          <Check className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
          <span>{uploadConfirmation}</span>
        </div>
      )}

      {voiceNotice && (
        <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
          <span>{voiceNotice}</span>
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
            setExtractedApplied(false);
          }}
          placeholder={t('voice.transcriptPlaceholder')}
          className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0D7A6F] focus:outline-none"
        />

        {(onApplyTranscript || onApplyExtractedFields) && (
          <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
            {onApplyExtractedFields && (
              <button
                type="button"
                disabled={!transcript.trim() || isExtracting}
                onClick={handleExtractFields}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D7A6F] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#095d54] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isExtracting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {isExtracting ? t('voice.extracting') : t('voice.extractDetails')}
              </button>
            )}

            {onApplyTranscript && (
              <button
                type="button"
                disabled={!transcript.trim()}
                onClick={handleApply}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2942] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#173d61] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                {t('voice.applyTranscript')}
              </button>
            )}

            {extractedApplied ? (
              <span className="text-xs font-semibold text-emerald-700">
                ✓ {t('voice.extractedBadge')}
              </span>
            ) : (
              applied && (
                <span className="text-xs font-semibold text-emerald-700">
                  ✓ {t('voice.appliedBadge')}
                </span>
              )
            )}
          </div>
        )}
      </div>

      {/* Remote AI Pipeline Transparency Note */}
      <div className="mt-3 flex items-start gap-2 rounded-lg border border-slate-200 bg-white/80 px-3 py-2 text-xs text-slate-600">
        <Cpu className="mt-0.5 h-4 w-4 shrink-0 text-[#0F2942]" aria-hidden="true" />
        <span>{t('voice.futurePipelineNote')}</span>
      </div>
    </div>
  );
};
