import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Cpu,
  Loader2,
  Mic,
  RotateCcw,
  Send,
  Trash2,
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
  composer?: {
    text: string;
    hint: string;
    onChange: (text: string, recorded?: boolean) => void;
    onLanguage: (language: LanguageCode) => void;
    manual: () => void;
  };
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
  composer,
}) => {
  const { t } = useTranslation();
  const [voiceLang, setVoiceLang] = useState<LanguageCode>(defaultLanguage);
  const [isStarting, setIsStarting] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [pendingAudio, setPendingAudio] = useState<Blob | null>(null);
  const [localTranscript, setTranscript] = useState(initialTranscript);
  const transcript = composer?.text ?? localTranscript;
  const [applied, setApplied] = useState(false);
  const [extractedApplied, setExtractedApplied] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadConfirmation, setUploadConfirmation] = useState('');
  const [isExtracting, setIsExtracting] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState('');

  const cached = useRef<{
    transcript: string;
    language: LanguageCode;
    result: VoiceExtractResult;
    context: string;
  } | null>(null);
  const contextKey = JSON.stringify(extractionContext ?? {});
  const latestContext = useRef(contextKey);
  useEffect(() => { latestContext.current = contextKey; }, [contextKey]);

  const startRequest = useRef<symbol | null>(null);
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
      startRequest.current = null;
      if (mediaRecorderRef.current) {
        mediaRecorderRef.current.onstop = null;
        mediaRecorderRef.current.onerror = null;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  useEffect(() => {
    return () => {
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

  const recordingFailed = () => {
    const recorder = mediaRecorderRef.current;
    if (recorder) {
      recorder.onstop = null;
      recorder.onerror = null;
      recorder.ondataavailable = null;
    }
    mediaRecorderRef.current = null;
    stopMediaTracks();
    setIsRecording(false);
    setVoiceNotice(t('common.errorTitle'));
  };

  const handleStart = async () => {
    if (startRequest.current || mediaRecorderRef.current) return;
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

    const request = Symbol();
    startRequest.current = request;
    setIsStarting(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (startRequest.current !== request) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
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

      recorder.onerror = recordingFailed;
      recorder.onstop = () => {
        recorder.onerror = null;
        stopMediaTracks();
        setIsRecording(false);
        mediaRecorderRef.current = null;
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        chunksRef.current = [];
        if (!blob.size) {
          setVoiceNotice(t('voice.emptyRecording'));
          return;
        }
        setPendingAudio(blob);
        setAudioUrl(URL.createObjectURL(blob));
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setSeconds(0);
      setIsRecording(true);
    } catch {
      if (startRequest.current !== request) return;
      if (streamRef.current) recordingFailed();
      else setVoiceNotice(t('voice.micPermissionError'));
    } finally {
      if (startRequest.current === request) {
        startRequest.current = null;
        setIsStarting(false);
      }
    }
  };

  const handleSend = async () => {
    if (!pendingAudio || isUploading || isRecording || isExtracting) return;
    setIsUploading(true);
    setVoiceNotice('');
    setUploadConfirmation('');
    try {
      const response = await voiceService.transcribeVoiceAudio(pendingAudio, voiceLang, extractionContext);
      const text = response.transcript.trim();
      cached.current = response.extraction
        ? { transcript: text, language: voiceLang, result: response.extraction, context: contextKey }
        : null;
      setPendingAudio(null);
      if (composer) composer.onChange([transcript.trimEnd(), text].filter(Boolean).join('\n'), true);
      else setTranscript(text);
      setUploadConfirmation(t('voice.uploadSuccess'));
      if (response.extraction?.securityNotice) {
        setVoiceNotice(t(response.extraction.securityNotice === 'review' ? 'guard.check' : 'guard.notice'));
      }
    } catch (err) {
      if (err instanceof VoiceApiError) {
        setVoiceNotice(err.validationMessages.includes('GRIEVANCE_DETAILS_REQUIRED') ? t('guard.details')
          : err.isNetworkError || err.status === 503 ? t('voice.aiUnavailable') : err.message);
      } else {
        setVoiceNotice(t('voice.uploadFailed'));
      }
    } finally {
      setIsUploading(false);
    }
  };

  const handleStop = () => {
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== 'inactive'
    ) {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        recordingFailed();
      }
    } else {
      setIsRecording(false);
      stopMediaTracks();
    }
  };

  const handleDeleteRecording = () => {
    setPendingAudio(null);
    setAudioUrl(null);
    setSeconds(0);
    setUploadConfirmation('');
    setVoiceNotice('');
  };

  const handleReset = () => {
    cached.current = null;
    if (composer) composer.onChange('');
    else setTranscript('');
    setApplied(false);
    setExtractedApplied(false);
    setVoiceNotice('');
  };

  const transcriptTooLong = () => {
    const previous = extractionContext?.previousText;
    const text = transcript.trim();
    const combined = previous && previous !== text ? previous + '\n' + text : text;
    if (combined.length <= 3000) return false;
    setVoiceNotice(t('voice.tooLong'));
    return true;
  };

  const handleApply = () => {
    if (transcriptTooLong()) return;
    if (!transcript.trim() || !onApplyTranscript) return;
    onApplyTranscript(transcript.trim(), voiceLang);
    setApplied(true);
  };

  const handleExtractFields = async () => {
    if (!onApplyExtractedFields || transcriptTooLong()) return;
    if (transcript.trim().length < 3) {
      setVoiceNotice(t('voice.emptyTranscriptError'));
      return;
    }

    setIsExtracting(true);
    setVoiceNotice('');
    try {
      const text = transcript.trim();
      const saved = cached.current;
      const unchanged = saved?.transcript === text && saved.language === voiceLang;
      if (unchanged && saved.context !== contextKey) {
        setVoiceNotice(t('voice.formChanged'));
        return;
      }
      const extracted = unchanged
        ? saved.result
        : await voiceService.extractVoiceDetails(text, voiceLang, extractionContext);
      if (latestContext.current !== contextKey) {
        setVoiceNotice(t('voice.formChanged'));
        return;
      }
      cached.current = { transcript: text, language: voiceLang, result: extracted, context: contextKey };
      onApplyExtractedFields(extracted, transcript.trim(), voiceLang);
      setExtractedApplied(true);
      setApplied(true);
    } catch (err) {
      if (err instanceof VoiceApiError) {
        setVoiceNotice(
          err.validationMessages.includes('GRIEVANCE_DETAILS_REQUIRED') ? t('guard.details') :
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
        <div hidden={!!composer}>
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
              {t(composer ? 'complaintForm.complaintInputLanguage' : 'voice.mockLanguageLabel')}:
            </label>
            <select
              id="voice-sim-lang"
              disabled={isStarting || isRecording || isUploading || isExtracting}
              value={voiceLang}
              onChange={(e) => {
                const next = e.target.value as LanguageCode;
                setVoiceLang(next);
                composer?.onLanguage(next);
              }}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800"
            >
              <option value="en">English</option>
              <option value="hi">हिंदी</option>
              <option value="mr">मराठी</option>
            </select>
          </div>
        )}
      </div>

      {composer && (
        <div className="mt-4">
          <label htmlFor="complaint-draft" className="font-semibold text-[#0F2942]">
            {t('complaintForm.complaintDescription')}
          </label>
          <p id="draft-guide" className="mt-1 text-sm text-slate-600">{composer.hint}</p>
          <textarea
            id="complaint-draft"
            aria-describedby="draft-guide"
            lang={voiceLang}
            rows={6}
            value={transcript}
            disabled={isStarting || isRecording || isUploading || isExtracting}
            onChange={e => composer.onChange(e.target.value)}
            placeholder={t('complaintForm.draftPlaceholder')}
            className="mt-3 block w-full rounded-t-xl border border-b-0 border-slate-300 bg-white px-4 py-3 text-base focus:outline-teal-700"
          />
        </div>
      )}

      {/* Controls */}
      {/* Keep both buttons mounted so switching icons never relies on a translated text node. */}
      <div translate="no" className={composer
        ? 'flex flex-wrap items-center justify-end gap-2 rounded-b-xl border border-t-0 border-slate-300 bg-white p-2'
        : 'mt-4 flex flex-wrap items-center gap-3'}>
        <div hidden={isRecording} className={isRecording ? 'hidden' : 'contents'}>
          <button
            type="button"
            disabled={isStarting || isUploading || isExtracting}
            onClick={handleStart}
            title={t('voice.startRecording')}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0D7A6F] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#095c54] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Mic className="h-4 w-4" aria-hidden="true" />
            <span className={composer && !audioUrl ? 'sr-only' : undefined}>{audioUrl ? t('voice.reRecord') : t('voice.startRecording')}</span>
          </button>
        </div>
        <div hidden={!isRecording} className={isRecording ? 'contents' : 'hidden'}>
          <button
            type="button"
            onClick={handleStop}
            className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-rose-700"
          >
            <Square className="h-4 w-4 fill-current" aria-hidden="true" />
            <span>{t('voice.stopRecording')}</span>
          </button>
        </div>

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
            disabled={isStarting || isUploading || isExtracting}
            onClick={audioUrl ? handleDeleteRecording : handleReset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            {audioUrl ? (
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {audioUrl ? t('voice.deleteRecording') : t('common.clearFilters')}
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
          {pendingAudio && !isUploading && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-600">{t('voice.recordingLocal')}</p>
              <button
                type="button"
                onClick={handleSend}
                disabled={isStarting || isExtracting}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0F2942] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#173d61] disabled:opacity-60"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                {t('voice.sendForTranscription')}
              </button>
            </div>
          )}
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
        {!composer && <>
        <label
          htmlFor="voice-transcript-box"
          className="block text-xs font-semibold text-slate-700"
        >
          {t('voice.transcriptLabel')}
        </label>
        <textarea
          id="voice-transcript-box"
          rows={compact ? 3 : 4}
          disabled={isStarting || isRecording || isUploading || isExtracting}
          value={transcript}
          onChange={(e) => {
            setTranscript(e.target.value);
            setApplied(false);
            setExtractedApplied(false);
          }}
          placeholder={t('voice.transcriptPlaceholder')}
          className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0D7A6F] focus:outline-none"
        />

        </>}
        {(onApplyTranscript || onApplyExtractedFields) && (
          <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
            {onApplyExtractedFields && (
              <button
                translate="no"
                type="button"
                disabled={isStarting || !!(composer && pendingAudio) || !transcript.trim() || isExtracting || isUploading || isRecording}
                onClick={handleExtractFields}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D7A6F] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#095d54] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Loader2 className={isExtracting ? "h-3.5 w-3.5 animate-spin" : "hidden"} aria-hidden="true" />
                <Sparkles className={isExtracting ? "hidden" : "h-3.5 w-3.5"} aria-hidden="true" />
                <span>{isExtracting ? t('voice.extracting') : t('voice.extractDetails')}</span>
              </button>
            )}

            {composer && (
              <button type="button" onClick={composer.manual}
                disabled={isStarting || isRecording || isUploading || isExtracting || !!pendingAudio}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-[#0F2942] disabled:opacity-50">
                {t('complaintForm.skipClassification')}
              </button>
            )}
            {onApplyTranscript && (
              <button
                type="button"
                disabled={isStarting || !transcript.trim() || isExtracting || isUploading || isRecording}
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

      {!composer && (
      <div className="mt-3 flex items-start gap-2 rounded-lg border border-slate-200 bg-white/80 px-3 py-2 text-xs text-slate-600">
        <Cpu className="mt-0.5 h-4 w-4 shrink-0 text-[#0F2942]" aria-hidden="true" />
        <span>{t('voice.futurePipelineNote')}</span>
      </div>
      )}
    </div>
  );
};
