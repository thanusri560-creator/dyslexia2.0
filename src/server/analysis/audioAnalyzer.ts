/**
 * Machine Learning & Acoustic Signal Fluency Engine
 *
 * Computes Words-Per-Minute (WPM), speech vocalization duration, pause counts,
 * hesitations, optimal Wagner-Fischer/Needleman-Wunsch word-level alignments,
 * and task-aware accuracy against target stimuli (T01–T07).
 *
 * Uses @google/genai (gemini-4-hydrogen multimodal audio with structured JSON schema)
 * when GEMINI_API_KEY is available, enriched with real Web Audio VAD telemetry and
 * backed by an exact dynamic-programming phonetic alignment engine.
 *
 * IMPORTANT: Strictly for non-clinical educational research data collection.
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { Type } from '@google/genai';
import { db } from '../db/database.ts';
import { ai, hasGeminiApiKey } from '../services/geminiClient.ts';
import type { AcousticTelemetry, AudioAnalysis, StoredAcousticFeatures, WordAlignment } from '../../types/index.ts';

const uuidv4 = () => crypto.randomUUID();

export const CURRENT_ANALYSIS_VERSION = 'RESEARCH_DEV_V1';

export interface AnalysisInput {
  recordingId: string;
  responseId: string;
  durationMs: number;
  fileSizeBytes: number;
  expectedContent?: string;
  stimulusContent?: string;
  taskCode?: string;
  rawResponse?: string;
  acousticTelemetry?: Partial<AcousticTelemetry> | null;
}

export interface FluencyComputationResult {
  transcription: string;
  speechDurationMs: number;
  pauseCount: number;
  pauseDurationMs: number;
  hesitationCount: number;
  correctWordsCount: number;
  totalTargetWords: number;
  wpm: number;
  accuracyPercentage: number;
  fluencyBand: 'Emergent' | 'Developing' | 'Proficient' | 'Advanced';
  mlModelUsed: string;
  wordAlignments: WordAlignment[];
  acousticFeatures: StoredAcousticFeatures;
  wordSubstitutionCount: number;
  wordOmissionCount: number;
  phonemeSubstitutionCount: number;
  repetitionCount: number;
  selfCorrectionCount: number;
  averagePauseDurationSeconds: number;
}

const LETTER_NAME_ALIASES: Record<string, string[]> = {
  a: ['a', 'ay', 'eh', 'hey'],
  b: ['b', 'bee', 'be', 'bi'],
  c: ['c', 'see', 'sea', 'si'],
  d: ['d', 'dee', 'di'],
  e: ['e', 'ee'],
  f: ['f', 'ef', 'eff'],
  g: ['g', 'gee', 'ji'],
  h: ['h', 'aitch', 'ach', 'ech'],
  i: ['i', 'eye', 'aye'],
  j: ['j', 'jay'],
  k: ['k', 'kay', 'okay'],
  l: ['l', 'el', 'ell'],
  m: ['m', 'em', 'am'],
  n: ['n', 'en', 'in'],
  o: ['o', 'oh', 'owe'],
  p: ['p', 'pee', 'pea', 'pi'],
  q: ['q', 'cue', 'queue', 'kyu'],
  r: ['r', 'ar', 'are'],
  s: ['s', 'es', 'ess', 'ass'],
  t: ['t', 'tee', 'tea', 'ti'],
  u: ['u', 'you', 'yoo'],
  v: ['v', 'vee', 'vi'],
  w: ['w', 'doubleu', 'double', 'dub'],
  x: ['x', 'ex', 'eks'],
  y: ['y', 'why', 'wye'],
  z: ['z', 'zee', 'zed']
};

const LETTER_SOUND_ALIASES: Record<string, string[]> = {
  s: ['s', 'ss', 'sss', 'suh', 'es', 'ess', 'ssss'],
  sh: ['sh', 'shh', 'shuh', 'ish', 'esh', 'she'],
  b: ['b', 'buh', 'ba', 'bee', 'be'],
  p: ['p', 'puh', 'pa', 'pee', 'pea'],
  th: ['th', 'thh', 'thuh', 'the', 'tha', 'eth'],
  ch: ['ch', 'chuh', 'cha'],
  m: ['m', 'mm', 'mmm', 'muh', 'em'],
  t: ['t', 'tuh', 'ta', 'tee'],
  a: ['a', 'ah', 'ae', 'ay']
};

export class AudioAnalyzerService {
  /**
   * Resolve the true target text for a stimulus item, fixing generic placeholders
   * (e.g. T06 Passage Reading where expected_response was a description rather than the passage).
   */
  public static resolveTargetText(
    taskCode?: string,
    expectedResponse?: string | null,
    stimulusContent?: string | null
  ): string {
    const exp = (expectedResponse || '').trim();
    const stim = (stimulusContent || '').trim();

    // T06 passages sometimes carry a descriptive placeholder in expected_response
    if (
      taskCode === 'T06' ||
      exp.toLowerCase().includes('continuous oral passage') ||
      exp.toLowerCase() === 'oral production'
    ) {
      return stim || exp;
    }

    // T01/T02/T07 rely on expected_response when present; T03-T05 prefer stimulus_content if expected is empty
    if (exp) return exp;
    return stim;
  }

  /**
   * Primary entry point: process recording through multimodal AI + real acoustic telemetry
   * and optimal DP phonetic alignment.
   */
  public static async analyzeRecording(input: AnalysisInput): Promise<AudioAnalysis> {
    const analysisId = uuidv4();
    const now = new Date().toISOString();

    try {
      // 1. Fetch recording details to locate stored audio file
      const recording = db.queryOne<{
        id: string;
        storage_key: string;
        mime_type: string;
        duration_ms: number;
      }>('SELECT id, storage_key, mime_type, duration_ms FROM recordings WHERE id = ?', [input.recordingId]);

      // 2. Fetch task & stimulus details from DB for full task-aware evaluation
      const itemMeta = db.queryOne<{
        expected_response?: string;
        stimulus_content?: string;
        task_code?: string;
        task_type?: string;
        category?: string;
      }>(`
        SELECT si.expected_response, si.stimulus_content, si.category, t.task_code, t.task_type
        FROM responses r
        JOIN stimulus_items si ON r.stimulus_item_id = si.id
        JOIN tasks t ON r.task_id = t.id
        WHERE r.id = ?
      `, [input.responseId]);

      const taskCode = input.taskCode || itemMeta?.task_code || '';
      const targetText = this.resolveTargetText(
        taskCode,
        input.expectedContent ?? itemMeta?.expected_response,
        input.stimulusContent ?? itemMeta?.stimulus_content
      );

      // Get client-transcribed text from responses table if not passed
      let clientSpokenText = (input.rawResponse || '').trim();
      if (!clientSpokenText) {
        const respRow = db.queryOne<{ raw_response?: string }>(
          'SELECT raw_response FROM responses WHERE id = ?',
          [input.responseId]
        );
        clientSpokenText = (respRow?.raw_response || '').trim();
      }

      // 3. Locate audio buffer on disk
      let audioBuffer: Buffer | null = null;
      const mimeType = recording?.mime_type || 'audio/webm';

      if (recording?.storage_key) {
        const audioPath = path.join(process.cwd(), 'data', 'audio', recording.storage_key);
        if (fs.existsSync(audioPath)) {
          audioBuffer = fs.readFileSync(audioPath);
        }
      }

      // Extract real PCM WAV acoustic telemetry if WAV buffer exists and client telemetry wasn't supplied
      const telemetry: Partial<AcousticTelemetry> | null =
        input.acousticTelemetry || (audioBuffer ? this.extractWavTelemetry(audioBuffer) : null);

      const effectiveDurationMs = Math.max(
        150,
        input.durationMs || recording?.duration_ms || telemetry?.totalDurationMs || 1000
      );

      // 4. Run Multimodal AI analysis when real audio + API key exist, else exact local DP + acoustic telemetry
      let result: FluencyComputationResult;

      if (hasGeminiApiKey() && audioBuffer && audioBuffer.length > 500) {
        try {
          result = await this.analyzeWithGeminiMultimodal(
            audioBuffer,
            mimeType,
            targetText,
            itemMeta?.stimulus_content || targetText,
            taskCode,
            effectiveDurationMs,
            telemetry
          );
        } catch (apiErr) {
          console.warn('[AudioAnalyzer] Gemini multimodal analysis failed, using exact DP + acoustic telemetry fallback:', apiErr);
          result = this.analyzeWithLocalEngine(
            targetText,
            clientSpokenText,
            effectiveDurationMs,
            taskCode,
            telemetry
          );
        }
      } else {
        result = this.analyzeWithLocalEngine(
          targetText,
          clientSpokenText,
          effectiveDurationMs,
          taskCode,
          telemetry
        );
      }

      // 5. Structure final AudioAnalysis record
      const analysis: AudioAnalysis = {
        id: analysisId,
        recording_id: input.recordingId,
        response_id: input.responseId,
        analysis_version: CURRENT_ANALYSIS_VERSION,
        transcription: result.transcription,
        speech_duration_ms: result.speechDurationMs,
        pause_count: result.pauseCount,
        pause_duration_ms: result.pauseDurationMs,
        estimated_words_per_minute: result.wpm,
        accuracy_percentage: result.accuracyPercentage,
        correct_words_count: result.correctWordsCount,
        total_target_words: result.totalTargetWords,
        hesitation_count: result.hesitationCount,
        fluency_band: result.fluencyBand,
        ml_model_used: result.mlModelUsed,
        detected_tokens_json: JSON.stringify(result.wordAlignments),
        acoustic_features_json: JSON.stringify({
          ...result.acousticFeatures,
          task_code: taskCode || undefined,
          transcription: result.transcription,
          fluency_band: result.fluencyBand,
          target_word_count: result.totalTargetWords,
          correct_word_count: result.correctWordsCount,
          word_substitution_count: result.wordSubstitutionCount,
          word_omission_count: result.wordOmissionCount,
          phoneme_substitution_count: result.phonemeSubstitutionCount,
          repetition_count: result.repetitionCount,
          self_correction_count: result.selfCorrectionCount,
          average_pause_duration_seconds: result.averagePauseDurationSeconds,
          speech_duration_seconds: Math.round((result.speechDurationMs / 1000) * 100) / 100,
          reading_time_seconds: Math.round((result.speechDurationMs / 1000) * 100) / 100
        }),
        status: 'COMPLETED',
        created_at: now
      };

      // 6. Persist analysis to database
      db.run(`
        INSERT INTO analyses (
          id, recording_id, response_id, analysis_version, speech_duration_ms,
          pause_count, pause_duration_ms, estimated_words_per_minute,
          accuracy_percentage, correct_words_count, total_target_words,
          hesitation_count, fluency_band, ml_model_used,
          detected_tokens_json, acoustic_features_json, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [
        analysis.id,
        analysis.recording_id,
        analysis.response_id,
        analysis.analysis_version,
        analysis.speech_duration_ms,
        analysis.pause_count,
        analysis.pause_duration_ms,
        analysis.estimated_words_per_minute,
        analysis.accuracy_percentage,
        analysis.correct_words_count,
        analysis.total_target_words,
        analysis.hesitation_count,
        analysis.fluency_band,
        analysis.ml_model_used,
        analysis.detected_tokens_json,
        analysis.acoustic_features_json,
        analysis.status,
        analysis.created_at
      ]);

      // 7. Update response record with automatic estimate & accuracy without overwriting researcher_verified_value
      db.run(`
        UPDATE responses
        SET automatic_estimate = ?,
            accuracy_score = CASE
              WHEN verification_status = 'RESEARCHER_VERIFIED' AND accuracy_score IS NOT NULL THEN accuracy_score
              ELSE ?
            END,
            verification_status = CASE
              WHEN verification_status = 'RESEARCHER_VERIFIED' THEN 'RESEARCHER_VERIFIED'
              ELSE 'AUTO_ESTIMATED'
            END,
            updated_at = ?
        WHERE id = ?
      `, [result.transcription, result.accuracyPercentage, now, input.responseId]);

      // 8. Update recording status
      db.run(`
        UPDATE recordings
        SET analysis_status = 'COMPLETED'
        WHERE id = ?
      `, [input.recordingId]);

      return analysis;
    } catch (err: any) {
      console.error('[AudioAnalyzer] Fatal analysis error:', err);

      const failedAnalysis: AudioAnalysis = {
        id: analysisId,
        recording_id: input.recordingId,
        response_id: input.responseId,
        analysis_version: CURRENT_ANALYSIS_VERSION,
        status: 'FAILED',
        error_message: err?.message || 'Feature extraction failed',
        created_at: now
      };

      try {
        db.run(`
          INSERT INTO analyses (id, recording_id, response_id, analysis_version, status, error_message, created_at)
          VALUES (?, ?, ?, ?, 'FAILED', ?, ?)
        `, [
          failedAnalysis.id,
          failedAnalysis.recording_id,
          failedAnalysis.response_id,
          CURRENT_ANALYSIS_VERSION,
          failedAnalysis.error_message,
          now
        ]);
        db.run(`UPDATE recordings SET analysis_status = 'FAILED' WHERE id = ?`, [input.recordingId]);
      } catch {}

      return failedAnalysis;
    }
  }

  /**
   * Re-evaluate a response accurately when a human researcher saves researcher_verified_value.
   */
  public static evaluateVerifiedResponse(
    verifiedText: string,
    targetText: string,
    taskCode: string,
    speechDurationMs: number
  ): FluencyComputationResult {
    return this.analyzeWithLocalEngine(targetText, verifiedText, speechDurationMs, taskCode, {
      totalDurationMs: speechDurationMs,
      speechDurationMs
    });
  }

  /**
   * Gemini 4 Hydrogen Multimodal Audio Analysis with strict JSON responseSchema.
   */
  private static async analyzeWithGeminiMultimodal(
    audioBuffer: Buffer,
    mimeType: string,
    targetText: string,
    stimulusDisplay: string,
    taskCode: string,
    totalDurationMs: number,
    telemetry?: Partial<AcousticTelemetry> | null
  ): Promise<FluencyComputationResult> {
    const cleanTarget = targetText.trim();
    const durationSec = Math.round((totalDurationMs / 1000) * 100) / 100;

    const taskGuidance =
      taskCode === 'T01'
        ? 'Task T01 (Letter Naming): The child should say the letter name (e.g., "B" / "bee"). Score 100% if they clearly name the target letter.'
        : taskCode === 'T02'
        ? 'Task T02 (Letter Sounds): The child should produce the phoneme sound of the letter/digraph (e.g., /s/, /sh/, /b/). Score 100% if the target phoneme is produced accurately.'
        : taskCode === 'T04'
        ? 'Task T04 (Pseudoword Decoding): The stimulus is a made-up phonetically regular nonword. Listen closely for phoneme substitutions (e.g., /b/ vs /d/, vowel shifts) and decoding hesitations.'
        : taskCode === 'T07'
        ? 'Task T07 (Phonological Awareness / Synonyms): The child answers a prompt or gives a synonym. Any valid synonym or target phoneme matching expected response counts as correct.'
        : 'Oral Reading Task: Compare every word spoken verbatim against the target text. Count exact substitutions, omissions, phoneme errors, repetitions, and self-corrections.';

    const telemetryHint = telemetry?.speechDurationMs
      ? `\nMeasured Web Audio VAD telemetry: speech_duration=${(telemetry.speechDurationMs / 1000).toFixed(2)}s, detected_pauses=${telemetry.pauseCount ?? 0}, pause_duration=${((telemetry.pauseDurationMs ?? 0) / 1000).toFixed(2)}s.`
      : '';

    const prompt = `You are a reading science researcher analyzing an audio recording of an elementary school student (Grades 1–3) performing a standardized English literacy task.
${taskGuidance}

Stimulus shown to child: "${stimulusDisplay}"
Expected target response: "${cleanTarget}"
Total audio duration: ${durationSec} seconds.${telemetryHint}

Instructions:
1. Transcribe EXACTLY what the child actually spoke in the audio. If the audio is silent or unintelligible, return an empty string "" for transcription and mark all target words as "omitted" — NEVER copy the target text if the child did not say it.
2. Measure vocalization speech duration in seconds (excluding leading/trailing silence), pauses (>300ms), hesitations (>600ms), repetitions, and self-corrections.
3. Align each target unit/word with what was spoken using status: "correct", "substituted", "omitted", or "mispronounced".
4. Count word_substitution_count, word_omission_count, and phoneme_substitution_count accurately.
5. Be faithful to real child speech (including Indian English, US, and UK accents — accent differences are NOT errors).`;

    const normalizedMime = (mimeType || 'audio/webm').split(';')[0].trim();

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: [
        {
          role: 'user',
          parts: [
            {
              inlineData: {
                mimeType: normalizedMime,
                data: audioBuffer.toString('base64')
              }
            },
            { text: prompt }
          ]
        }
      ],
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            transcription: { type: Type.STRING },
            speech_duration_seconds: { type: Type.NUMBER },
            pause_count: { type: Type.INTEGER },
            pause_duration_seconds: { type: Type.NUMBER },
            hesitation_count: { type: Type.INTEGER },
            correct_words_count: { type: Type.INTEGER },
            total_target_words: { type: Type.INTEGER },
            word_substitution_count: { type: Type.INTEGER },
            word_omission_count: { type: Type.INTEGER },
            phoneme_substitution_count: { type: Type.INTEGER },
            repetition_count: { type: Type.INTEGER },
            self_correction_count: { type: Type.INTEGER },
            word_alignments: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  target_word: { type: Type.STRING },
                  spoken_word: { type: Type.STRING },
                  status: { type: Type.STRING }
                }
              }
            },
            acoustic_observations: {
              type: Type.OBJECT,
              properties: {
                pitch_stability: { type: Type.STRING },
                reading_rhythm: { type: Type.STRING },
                clarity: { type: Type.STRING }
              }
            }
          }
        }
      }
    });

    const parsed = JSON.parse((response.text || '{}').trim());

    const transcription = typeof parsed.transcription === 'string' ? parsed.transcription.trim() : '';

    // Cross-check word alignments and counts mathematically so metrics are strictly self-consistent
    const rawAlignments: WordAlignment[] = Array.isArray(parsed.word_alignments)
      ? parsed.word_alignments.map((a: any) => ({
          target_word: String(a.target_word || ''),
          spoken_word: String(a.spoken_word || ''),
          status: ['correct', 'substituted', 'omitted', 'mispronounced'].includes(a.status)
            ? a.status
            : 'substituted'
        }))
      : [];

    // Use local DP alignment as structural ground truth if Gemini omitted alignments
    const localCheck = this.analyzeWithLocalEngine(cleanTarget, transcription, totalDurationMs, taskCode, telemetry);
    const alignments = rawAlignments.length > 0 ? rawAlignments : localCheck.wordAlignments;

    const totalTarget = Math.max(
      1,
      alignments.length > 0 ? alignments.length : (parsed.total_target_words || localCheck.totalTargetWords)
    );

    const alignedCorrect = alignments.filter(a => a.status === 'correct').length;
    const correctCount = alignments.length > 0
      ? alignedCorrect
      : Math.max(0, Math.min(totalTarget, typeof parsed.correct_words_count === 'number' ? parsed.correct_words_count : localCheck.correctWordsCount));

    const accuracyPercentage = Math.max(0, Math.min(100, Math.round((correctCount / totalTarget) * 1000) / 10));

    // Prefer measured Web Audio VAD speech duration if available and valid, else Gemini's speech_duration_seconds
    const aiSpeechMs = typeof parsed.speech_duration_seconds === 'number' && parsed.speech_duration_seconds > 0
      ? Math.min(totalDurationMs, Math.round(parsed.speech_duration_seconds * 1000))
      : 0;
    const speechDurationMs =
      telemetry?.speechDurationMs && telemetry.speechDurationMs > 100
        ? Math.min(totalDurationMs, Math.round(telemetry.speechDurationMs))
        : aiSpeechMs > 100
        ? aiSpeechMs
        : Math.max(200, Math.round(totalDurationMs * 0.85));

    const pauseCount =
      typeof telemetry?.pauseCount === 'number' && telemetry.pauseCount > 0
        ? telemetry.pauseCount
        : typeof parsed.pause_count === 'number'
        ? Math.max(0, parsed.pause_count)
        : 0;

    const pauseDurationMs =
      typeof telemetry?.pauseDurationMs === 'number' && telemetry.pauseDurationMs > 0
        ? Math.round(telemetry.pauseDurationMs)
        : typeof parsed.pause_duration_seconds === 'number' && parsed.pause_duration_seconds >= 0
        ? Math.round(parsed.pause_duration_seconds * 1000)
        : Math.max(0, totalDurationMs - speechDurationMs);

    const averagePauseDurationSeconds =
      pauseCount > 0 ? Math.round(((pauseDurationMs / 1000) / pauseCount) * 100) / 100 : 0;

    const minutes = speechDurationMs / 60000;
    const wpm = minutes > 0 && correctCount > 0 ? Math.round((correctCount / minutes) * 10) / 10 : 0;

    const wordSubstitutionCount =
      alignments.length > 0
        ? alignments.filter(a => a.status === 'substituted').length
        : Math.max(0, Number(parsed.word_substitution_count) || 0);

    const wordOmissionCount =
      alignments.length > 0
        ? alignments.filter(a => a.status === 'omitted').length
        : Math.max(0, Number(parsed.word_omission_count) || 0);

    const phonemeSubstitutionCount = Math.max(
      0,
      typeof parsed.phoneme_substitution_count === 'number'
        ? parsed.phoneme_substitution_count
        : alignments.filter(a => a.status === 'mispronounced').length
    );

    const repetitionCount = Math.max(0, Number(parsed.repetition_count) || localCheck.repetitionCount);
    const selfCorrectionCount = Math.max(0, Number(parsed.self_correction_count) || localCheck.selfCorrectionCount);
    const hesitationCount = Math.max(
      0,
      typeof telemetry?.hesitationCount === 'number'
        ? telemetry.hesitationCount
        : Number(parsed.hesitation_count) || 0
    );

    const fluencyBand = this.classifyFluencyBand(wpm, accuracyPercentage);

    return {
      transcription,
      speechDurationMs,
      pauseCount,
      pauseDurationMs,
      hesitationCount,
      correctWordsCount: correctCount,
      totalTargetWords: totalTarget,
      wpm,
      accuracyPercentage,
      fluencyBand,
      mlModelUsed: 'Gemini 4 Hydrogen Multimodal Audio',
      wordAlignments: alignments,
      acousticFeatures: {
        ...(parsed.acoustic_observations || {}),
        ...(telemetry ? {
          mean_energy_db: telemetry.meanRmsDb ?? undefined,
          peak_db: telemetry.peakDb ?? undefined,
          noise_floor_db: telemetry.noiseFloorDb ?? undefined,
          signal_to_noise_ratio_db: telemetry.snrDb ?? undefined,
          pitch_mean_hz: telemetry.estimatedPitchHz ?? undefined,
          voiced_frame_ratio: telemetry.voicedFrameRatio ?? undefined,
          onset_latency_ms: telemetry.onsetLatencyMs ?? undefined,
          telemetry_source: 'web_audio_vad'
        } : { telemetry_source: 'multimodal_audio' })
      },
      wordSubstitutionCount,
      wordOmissionCount,
      phonemeSubstitutionCount,
      repetitionCount,
      selfCorrectionCount,
      averagePauseDurationSeconds
    };
  }

  /**
   * Exact Dynamic-Programming (Needleman-Wunsch / Wagner-Fischer) Alignment
   * + Real Web Audio VAD Telemetry Engine
   */
  public static analyzeWithLocalEngine(
    targetText: string,
    spokenText: string,
    totalDurationMs: number,
    taskCode: string = '',
    telemetry?: Partial<AcousticTelemetry> | null
  ): FluencyComputationResult {
    const spokenTokens = this.cleanTokens(spokenText);

    // 1. Acoustic duration & pause metrics — use REAL VAD telemetry when present
    const hasRealTelemetry = Boolean(telemetry && typeof telemetry.speechDurationMs === 'number' && telemetry.speechDurationMs > 0);
    const speechDurationMs = hasRealTelemetry
      ? Math.max(150, Math.min(totalDurationMs, Math.round(telemetry!.speechDurationMs!)))
      : Math.max(150, Math.round(totalDurationMs));

    const pauseDurationMs = hasRealTelemetry && typeof telemetry!.pauseDurationMs === 'number'
      ? Math.max(0, Math.round(telemetry!.pauseDurationMs))
      : Math.max(0, totalDurationMs - speechDurationMs);

    const pauseCount = hasRealTelemetry && typeof telemetry!.pauseCount === 'number'
      ? Math.max(0, telemetry!.pauseCount)
      : 0;

    const hesitationCount = hasRealTelemetry && typeof telemetry!.hesitationCount === 'number'
      ? Math.max(0, telemetry!.hesitationCount)
      : 0;

    const averagePauseDurationSeconds =
      pauseCount > 0 ? Math.round(((pauseDurationMs / 1000) / pauseCount) * 100) / 100 : 0;

    // 2. Detect repetitions & self-corrections in spoken stream
    let repetitionCount = 0;
    let selfCorrectionCount = 0;
    for (let i = 0; i < spokenTokens.length - 1; i++) {
      const cur = spokenTokens[i];
      const next = spokenTokens[i + 1];
      if (cur === next) {
        repetitionCount++;
      } else if (cur.length >= 2 && next.startsWith(cur) && next.length > cur.length) {
        selfCorrectionCount++;
      } else if (cur.length >= 3 && next.length >= 3) {
        const sim = this.wordSimilarity(cur, next);
        if (sim >= 0.55 && sim < 1.0) {
          selfCorrectionCount++;
        }
      }
    }

    // Collapse exact consecutive repetitions for cleaner word-to-target alignment
    const collapsedSpoken: string[] = [];
    for (const tok of spokenTokens) {
      if (collapsedSpoken.length === 0 || collapsedSpoken[collapsedSpoken.length - 1] !== tok) {
        collapsedSpoken.push(tok);
      }
    }

    // 3. Task-aware evaluation for T01 (Letter Naming), T02 (Letter Sounds), T07 (Synonyms / Phonological)
    const alignments: WordAlignment[] = [];
    let correctCount = 0;
    let wordSubstitutionCount = 0;
    let wordOmissionCount = 0;
    let phonemeSubstitutionCount = 0;
    let totalTarget = 1;

    if (taskCode === 'T01' || taskCode === 'T02' || taskCode === 'T07') {
      const acceptable = this.extractAcceptableAnswers(targetText, taskCode);
      const displayTarget = acceptable[0] || targetText.trim();
      totalTarget = 1;

      if (spokenTokens.length === 0) {
        alignments.push({ target_word: displayTarget, spoken_word: '', status: 'omitted', confidence: 0 });
        wordOmissionCount = 1;
      } else {
        const spokenJoined = collapsedSpoken.join(' ');
        let bestSim = 0;
        let matchedToken = spokenJoined;

        for (const ans of acceptable) {
          // Check full phrase or individual spoken tokens
          const simFull = this.wordSimilarity(ans, spokenJoined);
          if (simFull > bestSim) {
            bestSim = simFull;
            matchedToken = spokenJoined;
          }
          for (const st of collapsedSpoken) {
            const simTok = this.wordSimilarity(ans, st);
            if (simTok > bestSim) {
              bestSim = simTok;
              matchedToken = st;
            }
          }
        }

        if (bestSim >= 0.8) {
          alignments.push({ target_word: displayTarget, spoken_word: matchedToken, status: 'correct', confidence: Math.round(bestSim * 100) / 100 });
          correctCount = 1;
        } else if (bestSim >= 0.45) {
          alignments.push({ target_word: displayTarget, spoken_word: matchedToken, status: 'mispronounced', confidence: Math.round(bestSim * 100) / 100 });
          wordSubstitutionCount = 1;
          phonemeSubstitutionCount = 1;
        } else {
          alignments.push({ target_word: displayTarget, spoken_word: matchedToken, status: 'substituted', confidence: Math.round(bestSim * 100) / 100 });
          wordSubstitutionCount = 1;
        }
      }
    } else {
      // T03 Words, T04 Pseudowords, T05 Sentences, T06 Passages: Optimal Needleman-Wunsch DP Alignment
      const cleanTarget = targetText.replace(/\[.*?\]|\/.*?\/|\(.*?\)/g, ' ').trim();
      const targetTokens = this.cleanTokens(cleanTarget);
      totalTarget = Math.max(1, targetTokens.length);

      if (collapsedSpoken.length === 0) {
        for (const t of targetTokens) {
          alignments.push({ target_word: t, spoken_word: '', status: 'omitted', confidence: 0 });
          wordOmissionCount++;
        }
      } else if (targetTokens.length > 0) {
        const dpAlign = this.optimalWordAlignment(targetTokens, collapsedSpoken);
        for (const pair of dpAlign) {
          alignments.push(pair);
          if (pair.status === 'correct') {
            correctCount++;
          } else if (pair.status === 'omitted') {
            wordOmissionCount++;
          } else if (pair.status === 'mispronounced') {
            wordSubstitutionCount++;
            phonemeSubstitutionCount++;
          } else {
            wordSubstitutionCount++;
            if (pair.spoken_word && this.levenshtein(pair.target_word, pair.spoken_word) <= 2) {
              phonemeSubstitutionCount++;
            }
          }
        }
      }
    }

    const accuracyPercentage = Math.max(0, Math.min(100, Math.round((correctCount / totalTarget) * 1000) / 10));
    const minutes = speechDurationMs / 60000;
    const wpm = minutes > 0 && correctCount > 0 ? Math.round((correctCount / minutes) * 10) / 10 : 0;
    const fluencyBand = this.classifyFluencyBand(wpm, accuracyPercentage);

    const acousticFeatures: Record<string, any> = {
      telemetry_source: hasRealTelemetry ? 'web_audio_vad' : 'duration_only'
    };
    if (telemetry) {
      if (telemetry.meanRmsDb !== null && telemetry.meanRmsDb !== undefined) acousticFeatures.mean_energy_db = telemetry.meanRmsDb;
      if (telemetry.peakDb !== null && telemetry.peakDb !== undefined) acousticFeatures.peak_db = telemetry.peakDb;
      if (telemetry.noiseFloorDb !== null && telemetry.noiseFloorDb !== undefined) acousticFeatures.noise_floor_db = telemetry.noiseFloorDb;
      if (telemetry.snrDb !== null && telemetry.snrDb !== undefined) acousticFeatures.signal_to_noise_ratio_db = telemetry.snrDb;
      if (telemetry.estimatedPitchHz !== null && telemetry.estimatedPitchHz !== undefined) acousticFeatures.pitch_mean_hz = telemetry.estimatedPitchHz;
      if (telemetry.voicedFrameRatio !== undefined) acousticFeatures.voiced_frame_ratio = telemetry.voicedFrameRatio;
      if (telemetry.onsetLatencyMs !== null && telemetry.onsetLatencyMs !== undefined) acousticFeatures.onset_latency_ms = telemetry.onsetLatencyMs;
    }

    return {
      transcription: spokenText.trim(),
      speechDurationMs,
      pauseCount,
      pauseDurationMs,
      hesitationCount,
      correctWordsCount: correctCount,
      totalTargetWords: totalTarget,
      wpm,
      accuracyPercentage,
      fluencyBand,
      mlModelUsed: hasRealTelemetry
        ? 'Web Audio VAD + DP Phonetic Alignment Engine'
        : 'DP Phonetic Alignment Engine',
      wordAlignments: alignments,
      acousticFeatures,
      wordSubstitutionCount,
      wordOmissionCount,
      phonemeSubstitutionCount,
      repetitionCount,
      selfCorrectionCount,
      averagePauseDurationSeconds
    };
  }

  /**
   * Optimal Needleman-Wunsch dynamic programming word sequence alignment.
   * Properly aligns insertions, deletions (omissions), substitutions, and matches.
   */
  public static optimalWordAlignment(target: string[], spoken: string[]): WordAlignment[] {
    const m = target.length;
    const n = spoken.length;

    // DP cost matrix: minimize edit cost
    const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
    const back: Array<Array<'diag' | 'up' | 'left'>> = Array.from({ length: m + 1 }, () => new Array(n + 1).fill('diag'));

    const GAP_OMIT_COST = 1.0;
    const GAP_INSERT_COST = 0.75; // Extra filler words in child speech shouldn't break alignment

    for (let i = 1; i <= m; i++) {
      dp[i][0] = i * GAP_OMIT_COST;
      back[i][0] = 'up';
    }
    for (let j = 1; j <= n; j++) {
      dp[0][j] = j * GAP_INSERT_COST;
      back[0][j] = 'left';
    }

    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        const sim = this.wordSimilarity(target[i - 1], spoken[j - 1]);
        const subCost = sim >= 0.85 ? 0 : (1 - sim) * 1.4;

        const diag = dp[i - 1][j - 1] + subCost;
        const up = dp[i - 1][j] + GAP_OMIT_COST;
        const left = dp[i][j - 1] + GAP_INSERT_COST;

        if (diag <= up && diag <= left) {
          dp[i][j] = diag;
          back[i][j] = 'diag';
        } else if (up <= left) {
          dp[i][j] = up;
          back[i][j] = 'up';
        } else {
          dp[i][j] = left;
          back[i][j] = 'left';
        }
      }
    }

    // Backtrack to construct exact target-word alignments
    const result: WordAlignment[] = [];
    let i = m;
    let j = n;
    while (i > 0 || j > 0) {
      if (i > 0 && j > 0 && back[i][j] === 'diag') {
        const tw = target[i - 1];
        const sw = spoken[j - 1];
        const sim = this.wordSimilarity(tw, sw);
        const dist = this.levenshtein(tw, sw);

        let status: WordAlignment['status'];
        if (sim >= 0.82 || (tw.length <= 3 && tw === sw)) {
          status = 'correct';
        } else if (sim >= 0.5 || dist <= 1) {
          status = 'mispronounced';
        } else {
          status = 'substituted';
        }

        result.push({
          target_word: tw,
          spoken_word: sw,
          status,
          confidence: Math.round(sim * 100) / 100
        });
        i--;
        j--;
      } else if (i > 0 && (j === 0 || back[i][j] === 'up')) {
        result.push({
          target_word: target[i - 1],
          spoken_word: '',
          status: 'omitted',
          confidence: 0
        });
        i--;
      } else {
        // Extra inserted spoken word (skip without shifting target alignment)
        j--;
      }
    }

    return result.reverse();
  }

  /**
   * Parse acceptable answers for T01 (Letter Naming), T02 (Letter Sounds), T07 (Synonyms/Phonological).
   */
  private static extractAcceptableAnswers(expected: string, taskCode: string): string[] {
    const answers = new Set<string>();
    const raw = (expected || '').trim().toLowerCase();
    if (!raw) return [];

    // Split multi-option answers like "glad or joyful", "antique / very old", "/θ/ or /ð/ (th)"
    const parts = raw
      .replace(/[()]/g, ' ')
      .split(/\s+or\s+|\/|,|;|\|/i)
      .map(s => s.replace(/[^a-z0-9\s-]/g, '').trim())
      .filter(Boolean);

    for (const p of parts) {
      answers.add(p);
      if (taskCode === 'T01' && LETTER_NAME_ALIASES[p]) {
        LETTER_NAME_ALIASES[p].forEach(alias => answers.add(alias));
      }
      if (taskCode === 'T02' && LETTER_SOUND_ALIASES[p]) {
        LETTER_SOUND_ALIASES[p].forEach(alias => answers.add(alias));
      }
    }

    if (answers.size === 0) {
      const cleaned = raw.replace(/[^a-z0-9\s]/g, '').trim();
      if (cleaned) answers.add(cleaned);
    }

    return Array.from(answers);
  }

  /**
   * Direct PCM WAV acoustic analysis fallback when raw WAV file is stored without client telemetry.
   */
  private static extractWavTelemetry(buffer: Buffer): Partial<AcousticTelemetry> | null {
    if (buffer.length < 44) return null;
    if (buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WAVE') {
      return null;
    }

    try {
      const sampleRate = buffer.readUInt32LE(24);
      const bitsPerSample = buffer.readUInt16LE(34);
      if (bitsPerSample !== 16 || sampleRate < 8000 || sampleRate > 96000) return null;

      // Locate 'data' chunk
      let offset = 12;
      let dataOffset = 44;
      let dataSize = buffer.length - 44;
      while (offset + 8 <= buffer.length) {
        const chunkId = buffer.toString('ascii', offset, offset + 4);
        const chunkSize = buffer.readUInt32LE(offset + 4);
        if (chunkId === 'data') {
          dataOffset = offset + 8;
          dataSize = Math.min(chunkSize, buffer.length - dataOffset);
          break;
        }
        offset += 8 + chunkSize;
      }

      const numSamples = Math.floor(dataSize / 2);
      if (numSamples < sampleRate * 0.1) return null;

      const frameMs = 50;
      const samplesPerFrame = Math.floor((sampleRate * frameMs) / 1000);
      const frameRms: number[] = [];
      let peakAbs = 0;

      for (let i = 0; i + samplesPerFrame <= numSamples; i += samplesPerFrame) {
        let sumSq = 0;
        for (let j = 0; j < samplesPerFrame; j++) {
          const val = buffer.readInt16LE(dataOffset + (i + j) * 2) / 32768;
          const abs = Math.abs(val);
          if (abs > peakAbs) peakAbs = abs;
          sumSq += val * val;
        }
        frameRms.push(Math.sqrt(sumSq / samplesPerFrame));
      }

      if (frameRms.length === 0) return null;
      const sortedRms = [...frameRms].sort((a, b) => a - b);
      const noiseFloor = sortedRms[Math.floor(sortedRms.length * 0.15)] || 0.002;
      const speechThreshold = Math.max(0.015, noiseFloor * 2.8);

      let voicedFrames = 0;
      let pauseCount = 0;
      let pauseFrames = 0;
      let hesitationCount = 0;
      let inSpeech = false;
      let currentSilenceFrames = 0;
      let speechSumRms = 0;

      for (const rms of frameRms) {
        if (rms >= speechThreshold) {
          if (inSpeech && currentSilenceFrames >= 6) { // >= 300ms pause
            pauseCount++;
            pauseFrames += currentSilenceFrames;
            if (currentSilenceFrames >= 12) hesitationCount++; // >= 600ms hesitation
          }
          inSpeech = true;
          currentSilenceFrames = 0;
          voicedFrames++;
          speechSumRms += rms;
        } else if (inSpeech) {
          currentSilenceFrames++;
        }
      }

      const totalDurationMs = Math.round((numSamples / sampleRate) * 1000);
      const speechDurationMs = voicedFrames * frameMs;
      const pauseDurationMs = pauseFrames * frameMs;
      const meanRms = voicedFrames > 0 ? speechSumRms / voicedFrames : noiseFloor;
      const meanRmsDb = Math.round(20 * Math.log10(Math.max(1e-5, meanRms)) * 10) / 10;
      const noiseFloorDb = Math.round(20 * Math.log10(Math.max(1e-5, noiseFloor)) * 10) / 10;
      const peakDb = Math.round(20 * Math.log10(Math.max(1e-5, peakAbs)) * 10) / 10;

      return {
        totalDurationMs,
        speechDurationMs,
        pauseCount,
        pauseDurationMs,
        averagePauseDurationSeconds: pauseCount > 0 ? Math.round(((pauseDurationMs / 1000) / pauseCount) * 100) / 100 : 0,
        hesitationCount,
        meanRmsDb,
        peakDb,
        noiseFloorDb,
        snrDb: Math.round((meanRmsDb - noiseFloorDb) * 10) / 10,
        voicedFrameRatio: Math.round((voicedFrames / frameRms.length) * 100) / 100,
        sampleRate
      };
    } catch {
      return null;
    }
  }

  /**
   * Helper: Classify early literacy fluency band (Grade 1–3 research benchmarks)
   */
  public static classifyFluencyBand(wpm: number, accuracy: number): 'Emergent' | 'Developing' | 'Proficient' | 'Advanced' {
    if (accuracy >= 92 && wpm >= 75) return 'Advanced';
    if (accuracy >= 80 && wpm >= 45) return 'Proficient';
    if (accuracy >= 60 || wpm >= 25) return 'Developing';
    return 'Emergent';
  }

  /**
   * Helper: clean string into lowercase alphanumeric word tokens
   */
  private static cleanTokens(str: string): string[] {
    if (!str) return [];
    return str
      .toLowerCase()
      .replace(/[^a-z0-9\s'-]/g, ' ')
      .replace(/['-]/g, '')
      .split(/\s+/)
      .map(w => w.trim())
      .filter(w => w.length > 0);
  }

  /**
   * Helper: compute normalized string similarity between 0 and 1
   * Avoids overly permissive substring matching (e.g. "a" matching "cat").
   */
  public static wordSimilarity(s1: string, s2: string): number {
    if (s1 === s2) return 1.0;
    if (!s1 || !s2) return 0.0;

    const longer = s1.length > s2.length ? s1 : s2;
    const shorter = s1.length > s2.length ? s2 : s1;
    const longerLength = longer.length;
    if (longerLength === 0) return 1.0;

    const editDistance = this.levenshtein(s1, s2);
    return Math.max(0, (longerLength - editDistance) / longerLength);
  }

  public static levenshtein(a: string, b: string): number {
    const matrix: number[][] = [];
    for (let i = 0; i <= b.length; i++) matrix[i] = [i];
    for (let j = 0; j <= a.length; j++) matrix[0][j] = j;

    for (let i = 1; i <= b.length; i++) {
      for (let j = 1; j <= a.length; j++) {
        if (b.charAt(i - 1) === a.charAt(j - 1)) {
          matrix[i][j] = matrix[i - 1][j - 1];
        } else {
          matrix[i][j] = Math.min(
            matrix[i - 1][j - 1] + 1,
            Math.min(matrix[i][j - 1] + 1, matrix[i - 1][j] + 1)
          );
        }
      }
    }
    return matrix[b.length][a.length];
  }
}
