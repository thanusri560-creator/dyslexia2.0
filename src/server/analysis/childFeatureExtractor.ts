/**
 * Child Dyslexia Voice Feature Extractor Service
 *
 * Dynamically extracts 24 standardized reading, acoustic, and phonological features
 * for each child strictly from their actual measured vocal responses and latest analyses:
 *
 * - Zero fabricated default scores for unassessed tasks (returns null -> empty CSV cell)
 * - Deduplicates to the latest completed analysis per response and latest response per stimulus item
 * - Grade-normed WPM benchmarks (1st: 55 WPM, 2nd: 75 WPM, 3rd: 95 WPM)
 * - Dynamic weight renormalization across completed tasks for accurate partial & full profiles
 */

import { db } from '../db/database.ts';
import type { ChildDyslexiaVoiceFeatures } from '../../types/index.ts';

function getGradeWpmBenchmark(grade?: string): number {
  const g = (grade || '').toLowerCase();
  if (g.includes('1')) return 55;
  if (g.includes('2')) return 75;
  if (g.includes('3')) return 95;
  return 80;
}

export class ChildFeatureExtractorService {
  /**
   * Extract dynamic features for a single participant (optionally scoped to a single session)
   */
  public static extractFeaturesForParticipant(
    participantId: string,
    sessionId?: string
  ): ChildDyslexiaVoiceFeatures | null {
    const participant = db.queryOne<{
      id: string;
      participant_code: string;
      student_name?: string;
      age: number;
      grade: string;
      class_name: string;
      gender?: string;
    }>('SELECT * FROM participants WHERE id = ?', [participantId]);

    if (!participant) return null;

    // Fetch latest recording and latest completed analysis per response (prevents duplicate-row inflation)
    let sql = `
      SELECT
        r.id as response_id,
        r.session_id,
        r.participant_id,
        r.task_id,
        r.stimulus_item_id,
        r.response_status,
        r.accuracy_score,
        r.raw_response,
        r.researcher_verified_value,
        r.verification_status,
        r.response_latency_ms,
        r.updated_at,
        t.task_code,
        t.task_type,
        si.item_code,
        si.stimulus_content,
        si.expected_response,
        rec.id as recording_id,
        rec.duration_ms as recording_duration_ms,
        a.id as analysis_id,
        a.speech_duration_ms,
        a.pause_count,
        a.pause_duration_ms,
        a.estimated_words_per_minute,
        a.accuracy_percentage,
        a.correct_words_count,
        a.total_target_words,
        a.hesitation_count,
        a.detected_tokens_json,
        a.acoustic_features_json
      FROM responses r
      JOIN tasks t ON r.task_id = t.id
      JOIN stimulus_items si ON r.stimulus_item_id = si.id
      LEFT JOIN recordings rec ON rec.id = (
        SELECT rec2.id FROM recordings rec2
        WHERE rec2.response_id = r.id
        ORDER BY rec2.created_at DESC
        LIMIT 1
      )
      LEFT JOIN analyses a ON a.id = (
        SELECT a2.id FROM analyses a2
        WHERE a2.response_id = r.id AND a2.status = 'COMPLETED'
        ORDER BY a2.created_at DESC
        LIMIT 1
      )
      WHERE r.participant_id = ?
        AND r.response_status = 'RESPONDED'
    `;
    const params: any[] = [participantId];

    if (sessionId) {
      sql += ' AND r.session_id = ?';
      params.push(sessionId);
    }

    sql += ' ORDER BY r.updated_at DESC, t.order_index ASC, si.order_index ASC';

    const rawRows = db.query<any>(sql, params);

    // Deduplicate to latest response per stimulus_item_id so re-testing updates the profile cleanly
    const latestByItem = new Map<string, any>();
    for (const row of rawRows) {
      if (!latestByItem.has(row.stimulus_item_id)) {
        latestByItem.set(row.stimulus_item_id, row);
      }
    }
    const responseRows = Array.from(latestByItem.values());

    const parseAcoustic = (row: any): Record<string, any> => {
      if (!row || !row.acoustic_features_json) return {};
      try {
        return JSON.parse(row.acoustic_features_json);
      } catch {
        return {};
      }
    };

    const getRowAccuracy = (row: any, ac: Record<string, any>): number | null => {
      // Researcher-verified score takes precedence when present
      if (row.verification_status === 'RESEARCHER_VERIFIED' && typeof row.accuracy_score === 'number') {
        return row.accuracy_score;
      }
      if (typeof row.accuracy_percentage === 'number') return row.accuracy_percentage;
      if (typeof ac.accuracy_percentage === 'number') return ac.accuracy_percentage;
      if (typeof row.accuracy_score === 'number') return row.accuracy_score;
      return null;
    };

    const wordRows = responseRows.filter(r => r.task_code === 'T03' || r.task_type === 'word_reading');
    const pseudoRows = responseRows.filter(r => r.task_code === 'T04' || r.task_type === 'pseudoword_reading');
    const sentenceRows = responseRows.filter(r => r.task_code === 'T05' || r.task_type === 'sentence_reading');
    const passageRows = responseRows.filter(r => r.task_code === 'T06' || r.task_type === 'passage_reading');
    const phonologicalRows = responseRows.filter(r => r.task_code === 'T07' || r.task_type === 'phonological_awareness');
    const letterNamingRows = responseRows.filter(r => r.task_code === 'T01' || r.task_type === 'letter_naming');
    const letterSoundRows = responseRows.filter(r => r.task_code === 'T02' || r.task_type === 'letter_sounds');

    // 1. Word Reading Features (T03)
    let Word_Accuracy: number | null = null;
    let Word_Reading_Time: number | null = null;
    let Word_Substitution_Count: number | null = null;
    let Word_Omission_Count: number | null = null;

    if (wordRows.length > 0) {
      let accSum = 0;
      let accCount = 0;
      let timeSumMs = 0;
      let subs = 0;
      let omits = 0;
      for (const row of wordRows) {
        const ac = parseAcoustic(row);
        const itemAcc = getRowAccuracy(row, ac);
        if (itemAcc !== null) {
          accSum += itemAcc;
          accCount++;
        }
        timeSumMs += Number(row.speech_duration_ms || row.recording_duration_ms || 0);
        subs += Number(ac.word_substitution_count || 0);
        omits += Number(ac.word_omission_count || 0);
      }
      Word_Accuracy = accCount > 0 ? Math.round((accSum / accCount) * 10) / 10 : null;
      Word_Reading_Time = Math.round((timeSumMs / 1000) * 10) / 10;
      Word_Substitution_Count = subs;
      Word_Omission_Count = omits;
    }

    // 2. Pseudoword Reading Features (T04)
    let Pseudoword_Accuracy: number | null = null;
    let Pseudoword_Reading_Time: number | null = null;
    let Phoneme_Substitution_Count: number | null = null;

    if (pseudoRows.length > 0) {
      let accSum = 0;
      let accCount = 0;
      let timeSumMs = 0;
      let phonemeSubs = 0;
      for (const row of pseudoRows) {
        const ac = parseAcoustic(row);
        const itemAcc = getRowAccuracy(row, ac);
        if (itemAcc !== null) {
          accSum += itemAcc;
          accCount++;
        }
        timeSumMs += Number(row.speech_duration_ms || row.recording_duration_ms || 0);
        phonemeSubs += Number(ac.phoneme_substitution_count ?? (ac.word_substitution_count ? 1 : 0));
      }
      Pseudoword_Accuracy = accCount > 0 ? Math.round((accSum / accCount) * 10) / 10 : null;
      Pseudoword_Reading_Time = Math.round((timeSumMs / 1000) * 10) / 10;
      Phoneme_Substitution_Count = phonemeSubs;
    }

    // Include additional measured phoneme substitutions from word reading or letter sounds if any exist
    if (wordRows.length > 0 || letterSoundRows.length > 0) {
      let extraPhonemeSubs = 0;
      for (const row of [...wordRows, ...letterSoundRows]) {
        const ac = parseAcoustic(row);
        if (typeof ac.phoneme_substitution_count === 'number') {
          extraPhonemeSubs += ac.phoneme_substitution_count;
        }
      }
      if (extraPhonemeSubs > 0) {
        Phoneme_Substitution_Count = (Phoneme_Substitution_Count ?? 0) + extraPhonemeSubs;
      }
    }

    // 3. Sentence Reading Features (T05)
    let Sentence_Accuracy: number | null = null;
    let Sentence_Reading_Time: number | null = null;
    let Sentence_Pause_Count: number | null = null;

    if (sentenceRows.length > 0) {
      let accSum = 0;
      let accCount = 0;
      let timeSumMs = 0;
      let pauses = 0;
      for (const row of sentenceRows) {
        const ac = parseAcoustic(row);
        const itemAcc = getRowAccuracy(row, ac);
        if (itemAcc !== null) {
          accSum += itemAcc;
          accCount++;
        }
        timeSumMs += Number(row.speech_duration_ms || row.recording_duration_ms || 0);
        pauses += Number(row.pause_count ?? ac.pause_count ?? 0);
      }
      Sentence_Accuracy = accCount > 0 ? Math.round((accSum / accCount) * 10) / 10 : null;
      Sentence_Reading_Time = Math.round((timeSumMs / 1000) * 10) / 10;
      Sentence_Pause_Count = pauses;
    }

    // 4. Passage Reading Features (T06)
    let Passage_Accuracy: number | null = null;
    let Passage_WPM: number | null = null;
    let Passage_Pause_Count: number | null = null;
    let Average_Pause_Duration: number | null = null;
    let Passage_Repetition_Count: number | null = null;
    let Passage_Self_Correction_Count: number | null = null;

    if (passageRows.length > 0) {
      let accSum = 0;
      let accCount = 0;
      let wpmSum = 0;
      let wpmCount = 0;
      let pauseSum = 0;
      let pauseDurationMsTotal = 0;
      let reps = 0;
      let selfCorrs = 0;

      for (const row of passageRows) {
        const ac = parseAcoustic(row);
        const itemAcc = getRowAccuracy(row, ac);
        if (itemAcc !== null) {
          accSum += itemAcc;
          accCount++;
        }
        const wpm = row.estimated_words_per_minute ?? ac.wpm;
        if (typeof wpm === 'number' && !isNaN(wpm)) {
          wpmSum += wpm;
          wpmCount++;
        }
        const pCount = Number(row.pause_count ?? ac.pause_count ?? 0);
        pauseSum += pCount;
        pauseDurationMsTotal += Number(row.pause_duration_ms ?? ac.pause_duration_ms ?? 0);
        reps += Number(ac.repetition_count || 0);
        selfCorrs += Number(ac.self_correction_count || 0);
      }

      Passage_Accuracy = accCount > 0 ? Math.round((accSum / accCount) * 10) / 10 : null;
      Passage_WPM = wpmCount > 0 ? Math.round((wpmSum / wpmCount) * 10) / 10 : null;
      Passage_Pause_Count = pauseSum;
      Passage_Repetition_Count = reps;
      Passage_Self_Correction_Count = selfCorrs;
      Average_Pause_Duration = pauseSum > 0
        ? Math.round(((pauseDurationMsTotal / 1000) / pauseSum) * 100) / 100
        : 0;
    } else if (sentenceRows.length > 0 && (Sentence_Pause_Count ?? 0) > 0) {
      let totalSentencePauseMs = 0;
      for (const row of sentenceRows) {
        totalSentencePauseMs += Number(row.pause_duration_ms || 0);
      }
      if (totalSentencePauseMs > 0) {
        Average_Pause_Duration = Math.round(((totalSentencePauseMs / 1000) / Sentence_Pause_Count!) * 100) / 100;
      }
    }

    // 5. Phonological Awareness (T07)
    let Phonological_Awareness_Score: number | null = null;
    if (phonologicalRows.length > 0) {
      let accSum = 0;
      let accCount = 0;
      for (const row of phonologicalRows) {
        const ac = parseAcoustic(row);
        const itemAcc = getRowAccuracy(row, ac);
        if (itemAcc !== null) {
          accSum += itemAcc;
          accCount++;
        }
      }
      Phonological_Awareness_Score = accCount > 0 ? Math.round((accSum / accCount) * 10) / 10 : null;
    }

    // 6. Letter Naming (T01)
    let Letter_Naming_Accuracy: number | null = null;
    if (letterNamingRows.length > 0) {
      let accSum = 0;
      let accCount = 0;
      for (const row of letterNamingRows) {
        const ac = parseAcoustic(row);
        const itemAcc = getRowAccuracy(row, ac);
        if (itemAcc !== null) {
          accSum += itemAcc;
          accCount++;
        }
      }
      Letter_Naming_Accuracy = accCount > 0 ? Math.round((accSum / accCount) * 10) / 10 : null;
    }

    // 7. Letter Sounds (T02)
    let Letter_Sound_Accuracy: number | null = null;
    if (letterSoundRows.length > 0) {
      let accSum = 0;
      let accCount = 0;
      for (const row of letterSoundRows) {
        const ac = parseAcoustic(row);
        const itemAcc = getRowAccuracy(row, ac);
        if (itemAcc !== null) {
          accSum += itemAcc;
          accCount++;
        }
      }
      Letter_Sound_Accuracy = accCount > 0 ? Math.round((accSum / accCount) * 10) / 10 : null;
    }

    // Count distinct completed literacy domains
    const taskPresence = [
      letterNamingRows.length > 0,
      letterSoundRows.length > 0,
      wordRows.length > 0,
      pseudoRows.length > 0,
      sentenceRows.length > 0,
      passageRows.length > 0,
      phonologicalRows.length > 0
    ];
    const tasksCompleted = taskPresence.filter(Boolean).length;
    const gradeWpmBenchmark = getGradeWpmBenchmark(participant.grade);

    // 8. Dynamically Weighted Composite Assessment Score (re-normalized across only observed tasks!)
    const weightedComponents: Array<{ value: number | null; weight: number }> = [
      { value: Pseudoword_Accuracy, weight: 0.25 },
      { value: Word_Accuracy, weight: 0.20 },
      { value: Passage_WPM !== null ? Math.min(100, (Passage_WPM / gradeWpmBenchmark) * 100) : Passage_Accuracy, weight: 0.15 },
      { value: Phonological_Awareness_Score, weight: 0.15 },
      { value: Letter_Sound_Accuracy, weight: 0.10 },
      { value: Sentence_Accuracy, weight: 0.10 },
      { value: Letter_Naming_Accuracy, weight: 0.05 }
    ];

    let weightedSum = 0;
    let activeWeight = 0;
    for (const comp of weightedComponents) {
      if (comp.value !== null && !isNaN(comp.value)) {
        weightedSum += comp.value * comp.weight;
        activeWeight += comp.weight;
      }
    }

    let Dyslexia_Assessment_Score: number | null = null;
    let Dyslexia_Label: ChildDyslexiaVoiceFeatures['Dyslexia_Label'] = 'Insufficient Data';

    if (activeWeight > 0) {
      const baseScore = weightedSum / activeWeight;

      let penalties = 0;
      if (Average_Pause_Duration !== null && Average_Pause_Duration > 0.8) {
        penalties += Math.min(8, (Average_Pause_Duration - 0.8) * 8);
      }
      const totalErrors =
        (Word_Substitution_Count ?? 0) +
        (Word_Omission_Count ?? 0) +
        (Phoneme_Substitution_Count ?? 0);
      if (totalErrors > 3) {
        penalties += Math.min(10, (totalErrors - 3) * 1.2);
      }
      if (Passage_Pause_Count !== null && Passage_Pause_Count > 6) {
        penalties += Math.min(6, (Passage_Pause_Count - 6) * 0.8);
      }

      let bonus = 0;
      if ((Passage_Self_Correction_Count ?? 0) > 0 && baseScore < 85) {
        bonus = Math.min(3, (Passage_Self_Correction_Count ?? 0) * 1.0);
      }

      Dyslexia_Assessment_Score = Math.max(
        0,
        Math.min(100, Math.round((baseScore - penalties + bonus) * 10) / 10)
      );

      // Grade-normed classification thresholds
      const highRiskWpmThreshold = Math.round(gradeWpmBenchmark * 0.45);
      const modRiskWpmThreshold = Math.round(gradeWpmBenchmark * 0.72);

      if (
        Dyslexia_Assessment_Score < 55 ||
        (Pseudoword_Accuracy !== null &&
          Pseudoword_Accuracy < 50 &&
          Passage_WPM !== null &&
          Passage_WPM < highRiskWpmThreshold)
      ) {
        Dyslexia_Label = 'High Risk';
      } else if (
        Dyslexia_Assessment_Score < 73 ||
        (Pseudoword_Accuracy !== null && Pseudoword_Accuracy < 75) ||
        (Passage_WPM !== null && Passage_WPM < modRiskWpmThreshold)
      ) {
        Dyslexia_Label = 'Moderate Risk';
      } else {
        Dyslexia_Label = 'Low Risk';
      }
    }

    return {
      Child_ID: participant.participant_code,
      Age: participant.age,
      Grade: participant.grade,
      Word_Accuracy,
      Word_Reading_Time,
      Word_Substitution_Count,
      Word_Omission_Count,
      Pseudoword_Accuracy,
      Pseudoword_Reading_Time,
      Phoneme_Substitution_Count,
      Sentence_Accuracy,
      Sentence_Reading_Time,
      Sentence_Pause_Count,
      Passage_Accuracy,
      Passage_WPM,
      Passage_Pause_Count,
      Average_Pause_Duration,
      Passage_Repetition_Count,
      Passage_Self_Correction_Count,
      Phonological_Awareness_Score,
      Letter_Naming_Accuracy,
      Letter_Sound_Accuracy,
      Dyslexia_Assessment_Score,
      Dyslexia_Label,
      student_name: participant.student_name,
      class_name: participant.class_name,
      gender: participant.gender,
      tasks_completed: tasksCompleted,
      total_tasks: 7,
      total_trials_analyzed: responseRows.length,
      grade_wpm_benchmark: gradeWpmBenchmark
    };
  }

  /**
   * Extract features for all participants (optionally filtered by study, grade, or participant_id)
   */
  public static extractAllChildFeatures(filters?: {
    study_id?: string;
    grade?: string;
    participant_id?: string;
    session_id?: string;
  }): ChildDyslexiaVoiceFeatures[] {
    let sql = 'SELECT id FROM participants WHERE 1=1';
    const params: any[] = [];

    if (filters?.study_id) {
      sql += ' AND study_id = ?';
      params.push(filters.study_id);
    }
    if (filters?.grade) {
      sql += ' AND grade = ?';
      params.push(filters.grade);
    }
    if (filters?.participant_id) {
      sql += ' AND id = ?';
      params.push(filters.participant_id);
    }

    sql += ' ORDER BY participant_code ASC';

    const participants = db.query<{ id: string }>(sql, params);
    const results: ChildDyslexiaVoiceFeatures[] = [];

    for (const p of participants) {
      const feat = this.extractFeaturesForParticipant(p.id, filters?.session_id);
      if (feat) {
        results.push(feat);
      }
    }

    return results;
  }

  /**
   * Generate RFC 4180 CSV containing the exact 24 standardized features for all children
   */
  public static generateChildFeaturesCsv(filters?: {
    study_id?: string;
    grade?: string;
    participant_id?: string;
    session_id?: string;
  }): string {
    const featuresList = this.extractAllChildFeatures(filters);

    const headers = [
      'Child_ID',
      'Age',
      'Grade',
      'Word_Accuracy',
      'Word_Reading_Time',
      'Word_Substitution_Count',
      'Word_Omission_Count',
      'Pseudoword_Accuracy',
      'Pseudoword_Reading_Time',
      'Phoneme_Substitution_Count',
      'Sentence_Accuracy',
      'Sentence_Reading_Time',
      'Sentence_Pause_Count',
      'Passage_Accuracy',
      'Passage_WPM',
      'Passage_Pause_Count',
      'Average_Pause_Duration',
      'Passage_Repetition_Count',
      'Passage_Self_Correction_Count',
      'Phonological_Awareness_Score',
      'Letter_Naming_Accuracy',
      'Letter_Sound_Accuracy',
      'Dyslexia_Assessment_Score',
      'Dyslexia_Label'
    ];

    const lines = [headers.join(',')];

    for (const item of featuresList) {
      const row = [
        this.escapeCsv(item.Child_ID),
        this.escapeCsv(item.Age),
        this.escapeCsv(item.Grade),
        this.escapeCsv(item.Word_Accuracy),
        this.escapeCsv(item.Word_Reading_Time),
        this.escapeCsv(item.Word_Substitution_Count),
        this.escapeCsv(item.Word_Omission_Count),
        this.escapeCsv(item.Pseudoword_Accuracy),
        this.escapeCsv(item.Pseudoword_Reading_Time),
        this.escapeCsv(item.Phoneme_Substitution_Count),
        this.escapeCsv(item.Sentence_Accuracy),
        this.escapeCsv(item.Sentence_Reading_Time),
        this.escapeCsv(item.Sentence_Pause_Count),
        this.escapeCsv(item.Passage_Accuracy),
        this.escapeCsv(item.Passage_WPM),
        this.escapeCsv(item.Passage_Pause_Count),
        this.escapeCsv(item.Average_Pause_Duration),
        this.escapeCsv(item.Passage_Repetition_Count),
        this.escapeCsv(item.Passage_Self_Correction_Count),
        this.escapeCsv(item.Phonological_Awareness_Score),
        this.escapeCsv(item.Letter_Naming_Accuracy),
        this.escapeCsv(item.Letter_Sound_Accuracy),
        this.escapeCsv(item.Dyslexia_Assessment_Score),
        this.escapeCsv(item.Dyslexia_Label)
      ];
      lines.push(row.join(','));
    }

    return lines.join('\n');
  }

  private static escapeCsv(value: any): string {
    if (value === null || value === undefined) return '';
    const str = String(value);
    if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }
}
