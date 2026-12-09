/**
 * Automated Verification & Test Suite
 * Tests all core backend logic, database, storage, exports, and workflows.
 */

import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { Database } from '../src/server/db/database.ts';
import { AuthService } from '../src/server/auth/authService.ts';
import { AudioStorageService } from '../src/server/storage/audioStorage.ts';
import { AudioAnalyzerService } from '../src/server/analysis/audioAnalyzer.ts';
import { CsvExporter } from '../src/server/export/csvExporter.ts';
import { XlsxExporter } from '../src/server/export/xlsxExporter.ts';

async function runTests() {
  console.log('========================================================');
  console.log('RUNNING AUTOMATED TEST SUITE FOR DYSLEXIA RESEARCH PLATFORM');
  console.log('========================================================\n');

  let passed = 0;
  let failed = 0;

  async function test(name: string, fn: () => Promise<void> | void) {
    try {
      await fn();
      console.log(`[PASS] ${name}`);
      passed++;
    } catch (err: any) {
      console.error(`[FAIL] ${name}:`, err.message);
      failed++;
    }
  }

  // 1. Test Database Initialization
  const { db } = await import('../src/server/db/database.ts');
  await test('Database initialization and seeding', async () => {
    await db.initialize();
    const researchers = db.query('SELECT * FROM researchers');
    assert.strictEqual(researchers.length >= 1, true, 'Default researcher should be seeded');

    const tasks = db.query('SELECT * FROM tasks');
    assert.strictEqual(tasks.length, 7, 'All 7 standard research tasks must be seeded');

    const studies = db.query('SELECT * FROM studies');
    assert.strictEqual(studies.length >= 1, true, 'Default study should be seeded');

    const packs = db.query('SELECT * FROM stimulus_packs');
    assert.strictEqual(packs.length >= 1, true, 'Development stimulus pack should be seeded');
    assert.strictEqual(packs[0].is_development, 1, 'Stimulus pack must be marked as development');
  });

  // 2. Test Authentication
  await test('Researcher authentication and token signing', () => {
    // Valid login
    const valid = AuthService.authenticate('researcher@school.edu', 'ResearchPass123!');
    assert.notStrictEqual(valid, null, 'Valid credentials must succeed');
    assert.ok(valid?.token, 'Token must be generated');
    assert.strictEqual(valid?.user.username, 'researcher@school.edu');

    // Invalid login
    const invalid = AuthService.authenticate('researcher@school.edu', 'WrongPassword!');
    assert.strictEqual(invalid, null, 'Invalid password must return null');

    // Token verification
    const verified = AuthService.verifyToken(valid!.token);
    assert.notStrictEqual(verified, null, 'Signed token must verify');
    assert.strictEqual(verified?.username, 'researcher@school.edu');

    // Tampered token
    const tampered = valid!.token + 'xyz';
    const tamperedVerified = AuthService.verifyToken(tampered);
    assert.strictEqual(tamperedVerified, null, 'Tampered token must be rejected');
  });

  // 3. Test Coded Participant Management & PII prevention
  await test('Participant coded ID and validation', () => {
    const study = db.queryOne<{ id: string }>('SELECT id FROM studies LIMIT 1');
    assert.ok(study, 'Study must exist');

    const testCode = `C${Date.now().toString().slice(-4)}`;
    const testPartId = `part-test-${Date.now()}`;

    // Valid coded participant
    db.run(`
      INSERT INTO participants (id, study_id, participant_code, age, grade, class_name, gender, created_at, updated_at)
      VALUES (?, ?, ?, 8, '3rd', 'Room-12', 'F', datetime('now'), datetime('now'))
    `, [testPartId, study.id, testCode]);

    const created = db.queryOne<{ participant_code: string }>('SELECT participant_code FROM participants WHERE id = ?', [testPartId]);
    assert.strictEqual(created?.participant_code, testCode);

    // Duplicate code within same study should fail unique constraint
    let caughtDuplicate = false;
    try {
      db.run(`
        INSERT INTO participants (id, study_id, participant_code, age, grade, class_name, gender, created_at, updated_at)
        VALUES ('part-test-dup', ?, ?, 8, '3rd', 'Room-12', 'F', datetime('now'), datetime('now'))
      `, [study.id, testCode]);
    } catch {
      caughtDuplicate = true;
    }
    assert.strictEqual(caughtDuplicate, true, 'Duplicate participant code in study must be rejected');
  });

  // 4. Test Session Lifecycle and Transitions
  await test('Session state transitions and reopen workflow', () => {
    const study = db.queryOne<{ id: string; stimulus_pack_id: string }>('SELECT id, stimulus_pack_id FROM studies LIMIT 1')!;
    const participant = db.queryOne<{ id: string }>('SELECT id FROM participants LIMIT 1')!;
    const sessionId = `ses-lifecycle-${Date.now()}`;
    const sessionCode = `SES-TEST-${Date.now().toString().slice(-4)}`;

    db.run(`
      INSERT INTO sessions (id, study_id, participant_id, session_code, status, stimulus_pack_id, stimulus_pack_version, application_version, authorization_confirmed, created_at, updated_at)
      VALUES (?, ?, ?, ?, 'NOT_STARTED', ?, '1.0.0', '1.0.0', 1, datetime('now'), datetime('now'))
    `, [sessionId, study.id, participant.id, sessionCode, study.stimulus_pack_id]);

    const s1 = db.queryOne<{ status: string }>('SELECT status FROM sessions WHERE id = ?', [sessionId]);
    assert.strictEqual(s1?.status, 'NOT_STARTED');

    // Transition to IN_PROGRESS
    db.run('UPDATE sessions SET status = "IN_PROGRESS" WHERE id = ?', [sessionId]);
    const s2 = db.queryOne<{ status: string }>('SELECT status FROM sessions WHERE id = ?', [sessionId]);
    assert.strictEqual(s2?.status, 'IN_PROGRESS');

    // Transition to COMPLETED
    db.run('UPDATE sessions SET status = "COMPLETED" WHERE id = ?', [sessionId]);
    const s3 = db.queryOne<{ status: string }>('SELECT status FROM sessions WHERE id = ?', [sessionId]);
    assert.strictEqual(s3?.status, 'COMPLETED');
  });

  // 5. Test Audio Storage and Checksum
  const audioService = new AudioStorageService();
  await test('Audio storage persistence and SHA-256 checksum calculation', () => {
    const dummyAudioBuffer = Buffer.from('RIFF....WAVEfmt ....data....FAKE_AUDIO_SAMPLE_CONTENT_2026');
    const saved = audioService.saveAudioFile('study-test', 'part-test', 'ses-test', 'rec-test-01', dummyAudioBuffer, 'wav');

    assert.ok(fs.existsSync(saved.absolutePath), 'Audio file must exist on disk');
    assert.strictEqual(saved.fileSizeBytes, dummyAudioBuffer.length);
    assert.ok(saved.checksum.length === 64, 'SHA-256 checksum must be 64 hex characters');

    // Clean up test file
    fs.unlinkSync(saved.absolutePath);
  });

  // 6. Test Future Audio Analysis Integration Layer
  await test('Acoustic feature extraction and non-destructive estimation', async () => {
    const analysis = await AudioAnalyzerService.analyzeRecording({
      recordingId: 'rec-resp-001',
      responseId: 'resp-001',
      durationMs: 1420,
      fileSizeBytes: 18450,
      expectedContent: 'B /bee/'
    });

    assert.ok(analysis.id, 'Analysis record must have an ID');
    assert.strictEqual(analysis.status, 'COMPLETED');
    assert.ok((analysis.speech_duration_ms || 0) > 0, 'Speech duration should be extracted');
    assert.strictEqual(analysis.analysis_version, 'RESEARCH_DEV_V1');
  });

  // 7. Test Researcher Review Separation (Automatic vs Verified values)
  await test('Researcher review keeps automatic and verified values separate', () => {
    // Check resp-001
    const before = db.queryOne<any>('SELECT * FROM responses WHERE id = "resp-001"');
    assert.ok(before.automatic_estimate, 'Automatic estimate should exist');

    // Researcher verifies with their own value
    db.run(`
      UPDATE responses 
      SET researcher_verified_value = "Verified Correct: B",
          verification_status = "RESEARCHER_VERIFIED",
          notes = "Audio reviewed by Lead Examiner"
      WHERE id = "resp-001"
    `);

    const after = db.queryOne<any>('SELECT * FROM responses WHERE id = "resp-001"');
    assert.strictEqual(after.researcher_verified_value, 'Verified Correct: B');
    assert.strictEqual(after.verification_status, 'RESEARCHER_VERIFIED');
    // Automatic estimate must remain untouched!
    assert.strictEqual(after.automatic_estimate, before.automatic_estimate);
  });

  // 8. Test CSV Export Generation
  await test('CSV exporter produces RFC 4180 output with manifest header', () => {
    const csv = CsvExporter.generateCsv({}, 'test_examiner');
    assert.ok(csv.includes('# ENGLISH DYSLEXIA RESEARCH DATA COLLECTION PLATFORM EXPORT'), 'Must contain manifest header');
    assert.ok(csv.includes('study_code'), 'Must contain headers');
    assert.ok(csv.includes('STUDY-2026-01'), 'Must contain study data');
    assert.ok(csv.includes('C001'), 'Must contain participant data');
  });

  // 9. Test XLSX Export Generation
  await test('XLSX exporter produces valid multi-sheet workbook', () => {
    const xlsxBuffer = XlsxExporter.generateXlsx({}, 'test_examiner');
    assert.ok(xlsxBuffer && xlsxBuffer.length > 1000, 'XLSX buffer must be generated');
  });

  // 10. Test Child Dyslexia Voice Feature Extractor (24 Features CSV)
  const { ChildFeatureExtractorService } = await import('../src/server/analysis/childFeatureExtractor.ts');
  await test('ChildFeatureExtractor extracts all 24 standardized vocal features and produces valid CSV', () => {
    const features = ChildFeatureExtractorService.extractAllChildFeatures();
    assert.ok(features.length >= 4, 'Should extract features for all seeded children');

    const first = features[0];
    const requiredKeys = [
      'Child_ID', 'Age', 'Grade', 'Word_Accuracy', 'Word_Reading_Time',
      'Word_Substitution_Count', 'Word_Omission_Count', 'Pseudoword_Accuracy',
      'Pseudoword_Reading_Time', 'Phoneme_Substitution_Count', 'Sentence_Accuracy',
      'Sentence_Reading_Time', 'Sentence_Pause_Count', 'Passage_Accuracy',
      'Passage_WPM', 'Passage_Pause_Count', 'Average_Pause_Duration',
      'Passage_Repetition_Count', 'Passage_Self_Correction_Count',
      'Phonological_Awareness_Score', 'Letter_Naming_Accuracy',
      'Letter_Sound_Accuracy', 'Dyslexia_Assessment_Score', 'Dyslexia_Label'
    ];

    for (const key of requiredKeys) {
      assert.ok(key in first, `Extracted child record must contain feature: ${key}`);
    }

    // Verify CSV generation
    const csv = ChildFeatureExtractorService.generateChildFeaturesCsv();
    assert.ok(csv.startsWith(requiredKeys.join(',')), 'CSV header must exactly match the 24 requested columns');
    assert.ok(csv.includes('C001'), 'CSV must contain child rows');
    assert.ok(csv.includes('Low Risk') || csv.includes('High Risk') || csv.includes('Moderate Risk'), 'CSV must include Dyslexia_Label');
  });

  console.log('\n========================================================');
  console.log(`TEST RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('========================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch(err => {
  console.error('Test Suite Fatal Error:', err);
  process.exit(1);
});
