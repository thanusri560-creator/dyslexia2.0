/**
 * Database Seed Data for English Dyslexia Research Platform
 * 
 * IMPORTANT: All stimulus data here is explicitly labeled as:
 * DEVELOPMENT DATA — NOT VALIDATED RESEARCH MATERIAL
 */

import crypto from 'crypto';

const uuidv4 = () => crypto.randomUUID();

export function hashPassword(password: string): string {
  const salt = 'dyslexia_research_salt_2026';
  return crypto.pbkdf2Sync(password, salt, 1000, 64, 'sha512').toString('hex');
}

export function seedDatabase(db: any) {
  // Check if researcher exists
  const existingResearchers = db.exec("SELECT COUNT(*) as cnt FROM researchers");
  const count = existingResearchers[0]?.values[0][0] || 0;
  if (count > 0) {
    return; // Already seeded
  }

  const now = new Date().toISOString();

  // 1. Seed Researchers
  const adminId = 'res-admin-001';
  const defaultPassHash = hashPassword('ResearchPass123!');
  db.run(`
    INSERT INTO researchers (id, username, password_hash, full_name, role, created_at, last_login_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `, [adminId, 'researcher@school.edu', defaultPassHash, 'Dr. Emily Vance (Lead Researcher)', 'ADMIN', now, now]);

  // 2. Seed Standard Tasks (T01 - T07)
  const tasks = [
    {
      id: 'task-t01',
      task_code: 'T01',
      task_name: 'Letter Naming',
      description: 'Presentation of uppercase and lowercase letters. Child provides spoken letter names.',
      task_type: 'letter_naming',
      order_index: 1,
      response_mode: 'spoken',
      instructions: 'Look at each letter shown on the screen and say its letter name aloud clearly.',
    },
    {
      id: 'task-t02',
      task_code: 'T02',
      task_name: 'Letter Sounds',
      description: 'Presentation of single letters and digraphs. Child produces the associated spoken sound.',
      task_type: 'letter_sounds',
      order_index: 2,
      response_mode: 'spoken',
      instructions: 'Look at each letter or letter combination and produce the sound it makes.',
    },
    {
      id: 'task-t03',
      task_code: 'T03',
      task_name: 'Word Reading',
      description: 'Presentation of graded real words. Child reads each word aloud.',
      task_type: 'word_reading',
      order_index: 3,
      response_mode: 'spoken',
      instructions: 'Read each word aloud as accurately and naturally as you can.',
    },
    {
      id: 'task-t04',
      task_code: 'T04',
      task_name: 'Pseudoword Reading',
      description: 'Presentation of phonologically regular nonwords. Child decodes and reads aloud.',
      task_type: 'pseudoword_reading',
      order_index: 4,
      response_mode: 'spoken',
      instructions: 'These are made-up words. Read each made-up word aloud using its sounds.',
    },
    {
      id: 'task-t05',
      task_code: 'T05',
      task_name: 'Sentence Reading',
      description: 'Presentation of individual complete sentences. Child reads each aloud.',
      task_type: 'sentence_reading',
      order_index: 5,
      response_mode: 'spoken',
      instructions: 'Read the complete sentence aloud from left to right.',
    },
    {
      id: 'task-t06',
      task_code: 'T06',
      task_name: 'Passage Reading',
      description: 'Continuous connected narrative text. Child reads aloud continuously with continuous audio capture.',
      task_type: 'passage_reading',
      order_index: 6,
      response_mode: 'spoken_continuous',
      instructions: 'Read this short story aloud from the beginning to the end.',
    },
    {
      id: 'task-t07',
      task_code: 'T07',
      task_name: 'Phonological Awareness',
      description: 'Auditory and visual prompt items covering initial sound identification, rhyming, blending, and phoneme deletion.',
      task_type: 'phonological_awareness',
      order_index: 7,
      response_mode: 'prompt_response',
      instructions: 'Listen to each question carefully and give your answer aloud.',
    }
  ];

  for (const t of tasks) {
    db.run(`
      INSERT INTO tasks (id, task_code, task_name, description, task_type, order_index, is_active, version, response_mode, audio_required, instructions)
      VALUES (?, ?, ?, ?, ?, ?, 1, '1.0.0', ?, 1, ?)
    `, [t.id, t.task_code, t.task_name, t.description, t.task_type, t.order_index, t.response_mode, t.instructions]);
  }

  // 3. Seed Development Stimulus Pack
  const packId = 'pack-dev-v1';
  db.run(`
    INSERT INTO stimulus_packs (id, pack_code, name, version, language, description, status, is_development, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `, [
    packId,
    'PACK-DEV-001',
    'English Literacy Tasks Stimulus Pack (Development v1.0.0)',
    '1.0.0',
    'en-US',
    'DEVELOPMENT DATA — NOT VALIDATED RESEARCH MATERIAL. For testing and data collection platform verification.',
    'ACTIVE',
    1,
    now,
    now
  ]);

  // 4. Seed Stimulus Items for all 7 tasks
  const items = [
    // T01 Letter Naming
    { id: 'item-t01-01', task_id: 'task-t01', code: 'T01-01', order: 1, content: 'B', prompt: 'Say the name of this letter.', expected: 'B /bee/' },
    { id: 'item-t01-02', task_id: 'task-t01', code: 'T01-02', order: 2, content: 'm', prompt: 'Say the name of this letter.', expected: 'm /em/' },
    { id: 'item-t01-03', task_id: 'task-t01', code: 'T01-03', order: 3, content: 'S', prompt: 'Say the name of this letter.', expected: 'S /es/' },
    { id: 'item-t01-04', task_id: 'task-t01', code: 'T01-04', order: 4, content: 'a', prompt: 'Say the name of this letter.', expected: 'a /ay/' },
    { id: 'item-t01-05', task_id: 'task-t01', code: 'T01-05', order: 5, content: 'T', prompt: 'Say the name of this letter.', expected: 'T /tee/' },

    // T02 Letter Sounds
    { id: 'item-t02-01', task_id: 'task-t02', code: 'T02-01', order: 1, content: 's', prompt: 'What sound does this letter make?', expected: '/s/' },
    { id: 'item-t02-02', task_id: 'task-t02', code: 'T02-02', order: 2, content: 'sh', prompt: 'What sound do these letters make together?', expected: '/ʃ/ (sh)' },
    { id: 'item-t02-03', task_id: 'task-t02', code: 'T02-03', order: 3, content: 'b', prompt: 'What sound does this letter make?', expected: '/b/' },
    { id: 'item-t02-04', task_id: 'task-t02', code: 'T02-04', order: 4, content: 'p', prompt: 'What sound does this letter make?', expected: '/p/' },
    { id: 'item-t02-05', task_id: 'task-t02', code: 'T02-05', order: 5, content: 'th', prompt: 'What sound do these letters make together?', expected: '/θ/ or /ð/ (th)' },

    // T03 Word Reading
    { id: 'item-t03-01', task_id: 'task-t03', code: 'T03-01', order: 1, content: 'cat', prompt: 'Read this word aloud.', expected: 'cat' },
    { id: 'item-t03-02', task_id: 'task-t03', code: 'T03-02', order: 2, content: 'stop', prompt: 'Read this word aloud.', expected: 'stop' },
    { id: 'item-t03-03', task_id: 'task-t03', code: 'T03-03', order: 3, content: 'jump', prompt: 'Read this word aloud.', expected: 'jump' },
    { id: 'item-t03-04', task_id: 'task-t03', code: 'T03-04', order: 4, content: 'bright', prompt: 'Read this word aloud.', expected: 'bright' },
    { id: 'item-t03-05', task_id: 'task-t03', code: 'T03-05', order: 5, content: 'friend', prompt: 'Read this word aloud.', expected: 'friend' },

    // T04 Pseudoword Reading
    { id: 'item-t04-01', task_id: 'task-t04', code: 'T04-01', order: 1, content: 'mip', prompt: 'Read this made-up word aloud.', expected: 'mip' },
    { id: 'item-t04-02', task_id: 'task-t04', code: 'T04-02', order: 2, content: 'dost', prompt: 'Read this made-up word aloud.', expected: 'dost' },
    { id: 'item-t04-03', task_id: 'task-t04', code: 'T04-03', order: 3, content: 'plen', prompt: 'Read this made-up word aloud.', expected: 'plen' },
    { id: 'item-t04-04', task_id: 'task-t04', code: 'T04-04', order: 4, content: 'shump', prompt: 'Read this made-up word aloud.', expected: 'shump' },

    // T05 Sentence Reading (Graded Sentences for Class 1-3)
    { id: 'item-t05-01', task_id: 'task-t05', code: 'T05-01', order: 1, content: 'The friendly dog ran across the sunny park.', prompt: 'Read the complete sentence aloud from left to right.', expected: 'The friendly dog ran across the sunny park.' },
    { id: 'item-t05-02', task_id: 'task-t05', code: 'T05-02', order: 2, content: 'A small yellow bird sang high in the maple tree.', prompt: 'Read the complete sentence aloud from left to right.', expected: 'A small yellow bird sang high in the maple tree.' },
    { id: 'item-t05-03', task_id: 'task-t05', code: 'T05-03', order: 3, content: 'The children planted sweet peas and bright sunflowers in the school garden.', prompt: 'Read the complete sentence aloud from left to right.', expected: 'The children planted sweet peas and bright sunflowers in the school garden.' },
    { id: 'item-t05-04', task_id: 'task-t05', code: 'T05-04', order: 4, content: 'Two playful kittens chased a purple butterfly through the tall green grass.', prompt: 'Read the complete sentence aloud from left to right.', expected: 'Two playful kittens chased a purple butterfly through the tall green grass.' },
    { id: 'item-t05-05', task_id: 'task-t05', code: 'T05-05', order: 5, content: 'The friendly brown horse drank cold water from the wooden trough.', prompt: 'Read the complete sentence aloud from left to right.', expected: 'The friendly brown horse drank cold water from the wooden trough.' },
    { id: 'item-t05-06', task_id: 'task-t05', code: 'T05-06', order: 6, content: 'Oliver packed his backpack and walked along the quiet country road.', prompt: 'Read the complete sentence aloud from left to right.', expected: 'Oliver packed his backpack and walked along the quiet country road.' },

    // T06 Passage Reading (Connected Stories for Continuous Oral Reading)
    {
      id: 'item-t06-01',
      task_id: 'task-t06',
      code: 'T06-01',
      order: 1,
      content: 'The Sunny Farm Adventure: A gentle morning breeze blew across the green hillside as Leo and his sister Maya walked along the quiet gravel path to the old red barn. In the warm golden light, two friendly horses drank quietly from a clear wooden water trough. A fluffy grey rabbit hopped quickly past the garden fence. Leo smiled happily because today was their first day helping pick ripe red apples in the orchard.',
      prompt: 'Read this complete passage aloud continuously from beginning to end.',
      expected: 'Continuous oral passage reading text'
    },
    {
      id: 'item-t06-02',
      task_id: 'task-t06',
      code: 'T06-02',
      order: 2,
      content: 'The Secret Forest Garden: Deep inside the whisper woods, Oliver discovered a hidden garden full of purple and golden flowers. A gentle stream bubbled peacefully over smooth white stones. Friendly hummingbirds fluttered among the sweet blossoms. Oliver sat on a mossy log and smiled as the warm morning sunshine danced through the tall branches.',
      prompt: 'Read this complete passage aloud continuously from beginning to end.',
      expected: 'Continuous oral passage reading text'
    },
    {
      id: 'item-t06-03',
      task_id: 'task-t06',
      code: 'T06-03',
      order: 3,
      content: 'The Island of Flying Kites: High upon the breezy coastal cliffs of Windward Bay, students gathered for the annual kite festival. Clara had constructed an eagle kite with iridescent turquoise feathers painted on silk. As the gusty ocean breeze caught the wings, her kite soared triumphantly above the rolling whitecaps, dancing gracefully beside the seagulls in the morning light.',
      prompt: 'Read this complete passage aloud continuously from beginning to end.',
      expected: 'Continuous oral passage reading text'
    },

    // T07 Phonological Awareness
    { id: 'item-t07-01', task_id: 'task-t07', code: 'T07-01', order: 1, content: "First Sound: What is the first sound you hear in the word 'sun'?", prompt: "Say the first sound in 'sun'.", expected: '/s/' },
    { id: 'item-t07-02', task_id: 'task-t07', code: 'T07-02', order: 2, content: "Last Sound: What is the last sound you hear in the word 'boat'?", prompt: "Say the last sound in 'boat'.", expected: '/t/' },
    { id: 'item-t07-03', task_id: 'task-t07', code: 'T07-03', order: 3, content: "Synonym: What is a word that means the same as 'happy'?", prompt: "Say a word with the same meaning as 'happy'.", expected: 'glad or joyful' },
    { id: 'item-t07-04', task_id: 'task-t07', code: 'T07-04', order: 4, content: "Synonym: What is a word that means the same as 'fast'?", prompt: "Say a word with the same meaning as 'fast'.", expected: 'quick or speedy' },
    { id: 'item-t07-05', task_id: 'task-t07', code: 'T07-05', order: 5, content: "Blending: What word do these sounds make: /k/ - /æ/ - /t/?", prompt: "Blend the sounds: /k/ /æ/ /t/.", expected: 'cat' },
    { id: 'item-t07-06', task_id: 'task-t07', code: 'T07-06', order: 6, content: "Phoneme Deletion: Say 'stand' without the /s/ sound.", prompt: "Say 'stand' without the /s/ sound.", expected: 'tand' }
  ];

  for (const item of items) {
    db.run(`
      INSERT INTO stimulus_items (id, stimulus_pack_id, task_id, item_code, order_index, stimulus_content, instruction, expected_response, scoring_metadata, category, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'standard', 1)
    `, [item.id, packId, item.task_id, item.code, item.order, item.content, item.prompt, item.expected, JSON.stringify({ item_type: 'dev_stimulus' })]);
  }

  // 5. Seed Primary Study
  const studyId = 'study-demo-01';
  db.run(`
    INSERT INTO studies (id, study_code, study_name, description, status, stimulus_pack_id, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `, [
    studyId,
    'STUDY-2026-01',
    'School Literacy & Reading Fluency Research Study',
    'Multi-task research protocol investigating phonological awareness, decoding, and oral reading fluency in primary elementary students. For research only.',
    'ACTIVE',
    packId,
    now,
    now
  ]);

  // 6. Seed Participants (with Student Name and Coded ID)
  const participants = [
    { id: 'part-c001', code: 'C001', name: 'Emma Davis', age: 8, grade: '3rd', class: 'Grade-3A', gender: 'F' },
    { id: 'part-c002', code: 'C002', name: 'Liam Chen', age: 8, grade: '3rd', class: 'Grade-3B', gender: 'M' },
    { id: 'part-c003', code: 'C003', name: 'Sophia Patel', age: 7, grade: '2nd', class: 'Grade-2A', gender: 'F' },
    { id: 'part-c004', code: 'C004', name: 'Noah Miller', age: 6, grade: '1st', class: 'Grade-1A', gender: 'M' }
  ];

  for (const p of participants) {
    db.run(`
      INSERT INTO participants (id, study_id, participant_code, student_name, age, grade, class_name, gender, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [p.id, studyId, p.code, p.name, p.age, p.grade, p.class, p.gender, now, now]);

    // Record institutional protocol authorization
    db.run(`
      INSERT INTO authorizations (id, study_id, participant_id, researcher_id, confirmed_at, protocol_reference, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `, [
      uuidv4(),
      studyId,
      p.id,
      adminId,
      now,
      'IRB-2026-LIT-084-PARENTAL-CONSENT',
      'Institutional Ethics Committee approval confirmed; signed parental/guardian research authorization verified on paper files.'
    ]);
  }

  // 7. Seed Sample Completed Session (SES-C001-01) for participant C001
  const sessionId = 'ses-c001-01';
  db.run(`
    INSERT INTO sessions (id, study_id, participant_id, session_code, started_at, completed_at, status, stimulus_pack_id, stimulus_pack_version, application_version, authorization_confirmed, notes, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, 'COMPLETED', ?, '1.0.0', '1.0.0', 1, 'Development verification session completed smoothly.', ?, ?)
  `, [sessionId, studyId, 'part-c001', 'SES-C001-01', now, now, packId, now, now]);

  // Seed sample responses & recordings for SES-C001-01
  const sampleResponses = [
    {
      id: 'resp-001',
      task_id: 'task-t01',
      stim_id: 'item-t01-01',
      latency: 480,
      raw: 'B',
      auto: 'B (confidence: 0.98)',
      verified: 'B',
      v_status: 'RESEARCHER_VERIFIED',
      notes: 'Clear vocal articulation.'
    },
    {
      id: 'resp-002',
      task_id: 'task-t01',
      stim_id: 'item-t01-02',
      latency: 510,
      raw: 'm',
      auto: 'm (confidence: 0.94)',
      verified: 'm',
      v_status: 'RESEARCHER_VERIFIED',
      notes: 'Spoken immediately.'
    },
    {
      id: 'resp-003',
      task_id: 'task-t02',
      stim_id: 'item-t02-01',
      latency: 620,
      raw: '/s/',
      auto: '/s/ (confidence: 0.91)',
      verified: '/s/',
      v_status: 'RESEARCHER_VERIFIED',
      notes: 'Clean sibilant sound.'
    },
    {
      id: 'resp-004',
      task_id: 'task-t03',
      stim_id: 'item-t03-01',
      latency: 530,
      raw: 'cat',
      auto: 'cat (confidence: 0.99)',
      verified: 'cat',
      v_status: 'AUTO_ESTIMATED',
      notes: 'Automatic estimate generated.'
    },
    {
      id: 'resp-005',
      task_id: 'task-t04',
      stim_id: 'item-t04-01',
      latency: 980,
      raw: 'mip',
      auto: 'mip (confidence: 0.88)',
      verified: '',
      v_status: 'REQUIRES_REVIEW',
      notes: 'Slight initial hesitation before onset.'
    }
  ];

  for (const r of sampleResponses) {
    db.run(`
      INSERT INTO responses (id, session_id, participant_id, task_id, stimulus_item_id, presented_at, response_started_at, response_completed_at, response_latency_ms, response_status, raw_response, automatic_estimate, researcher_verified_value, verification_status, notes, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'RESPONDED', ?, ?, ?, ?, ?, ?, ?)
    `, [
      r.id,
      sessionId,
      'part-c001',
      r.task_id,
      r.stim_id,
      now,
      now,
      now,
      r.latency,
      r.raw,
      r.auto,
      r.verified,
      r.v_status,
      r.notes,
      now,
      now
    ]);

    const recId = `rec-${r.id}`;
    db.run(`
      INSERT INTO recordings (id, response_id, session_id, participant_id, task_id, stimulus_item_id, storage_key, original_filename, mime_type, file_extension, file_size_bytes, duration_ms, sample_rate, channel_count, checksum_sha256, recording_status, analysis_status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'audio/webm', 'webm', 18450, 1420, 48000, 1, 'dev-sample-checksum-mock', 'STORED', 'COMPLETED', ?)
    `, [
      recId,
      r.id,
      sessionId,
      'part-c001',
      r.task_id,
      r.stim_id,
      `demo/${recId}.webm`,
      `${recId}.webm`,
      now
    ]);

    // Sample audio analysis record
    db.run(`
      INSERT INTO analyses (id, recording_id, response_id, analysis_version, speech_duration_ms, pause_count, pause_duration_ms, estimated_words_per_minute, detected_tokens_json, acoustic_features_json, status, created_at)
      VALUES (?, ?, ?, 'RESEARCH_DEV_V1', 1100, 1, 320, 115.0, ?, ?, 'COMPLETED', ?)
    `, [
      uuidv4(),
      recId,
      r.id,
      JSON.stringify([{ token: r.raw, confidence: 0.95 }]),
      JSON.stringify({ zero_crossing_rate: 0.045, spectral_centroid_hz: 1850 }),
      now
    ]);
  }

  // 8. Seed Audit Log for initial setup
  db.run(`
    INSERT INTO audit_logs (id, entity_type, entity_id, action, changed_by, old_value_json, new_value_json, created_at)
    VALUES (?, 'SYSTEM', 'INIT', 'SYSTEM_BOOTSTRAP', 'SYSTEM', NULL, '{"status":"Initialized development study and stimuli"}', ?)
  `, [uuidv4(), now]);

  // 9. Seed full trial responses and voice analyses for all 4 children
  seedAllChildrenTrialData(db);
}

/**
 * Seed full battery trial data and voice analyses across all 7 tasks
 * for all 4 research participants (C001, C002, C003, C004)
 */
export function seedAllChildrenTrialData(db: any) {
  const now = new Date().toISOString();
  const studyId = 'study-demo-01';
  const packId = 'pack-dev-v1';

  const childProfiles = [
    {
      partId: 'part-c001',
      code: 'C001',
      name: 'Emma Davis',
      age: 8,
      grade: '3rd',
      // Profile: Low Risk / Proficient
      t01_acc: [100, 100, 95, 100, 95],
      t02_acc: [95, 100, 95, 95, 95],
      t03_acc: [100, 95, 95, 90, 92],
      t03_time: [2100, 2200, 2300, 2400, 2200],
      t03_subs: [0, 0, 0, 1, 0],
      t03_omits: [0, 0, 0, 0, 0],
      t04_acc: [95, 90, 92, 91],
      t04_time: [2900, 3100, 3200, 3300],
      t04_phoneme_subs: [0, 0, 1, 0],
      t05_acc: [96, 96],
      t05_time: [7800, 8400],
      t05_pauses: [1, 1],
      t06_acc: 94,
      t06_wpm: 84.5,
      t06_time: 28500,
      t06_pauses: 3,
      t06_pause_ms: 1440,
      t06_reps: 1,
      t06_self_corrs: 1,
      t07_acc: [95, 90, 95, 90, 95, 90]
    },
    {
      partId: 'part-c002',
      code: 'C002',
      name: 'Liam Chen',
      age: 8,
      grade: '3rd',
      // Profile: Moderate Risk / Mild decoding hesitation
      t01_acc: [95, 90, 95, 90, 90],
      t02_acc: [90, 85, 90, 85, 80],
      t03_acc: [90, 85, 80, 75, 80],
      t03_time: [3100, 3400, 3200, 3600, 3500],
      t03_subs: [1, 0, 1, 1, 0],
      t03_omits: [0, 1, 0, 0, 1],
      t04_acc: [80, 75, 70, 71],
      t04_time: [4200, 4600, 4800, 4800],
      t04_phoneme_subs: [1, 1, 1, 0],
      t05_acc: [85, 83],
      t05_time: [10500, 11500],
      t05_pauses: [2, 3],
      t06_acc: 78.5,
      t06_wpm: 56.2,
      t06_time: 42800,
      t06_pauses: 6,
      t06_pause_ms: 4920,
      t06_reps: 2,
      t06_self_corrs: 2,
      t07_acc: [85, 80, 75, 75, 80, 75]
    },
    {
      partId: 'part-c003',
      code: 'C003',
      name: 'Sophia Patel',
      age: 7,
      grade: '2nd',
      // Profile: High Risk / Phonological dyslexia indicators
      t01_acc: [90, 85, 85, 80, 80],
      t02_acc: [75, 65, 70, 65, 65],
      t03_acc: [70, 65, 60, 55, 60],
      t03_time: [4500, 4900, 5100, 5200, 4800],
      t03_subs: [1, 1, 2, 1, 1],
      t03_omits: [1, 1, 1, 1, 1],
      t04_acc: [45, 40, 42, 41],
      t04_time: [6800, 7100, 7000, 7100],
      t04_phoneme_subs: [2, 2, 2, 2],
      t05_acc: [65, 63],
      t05_time: [15200, 16000],
      t05_pauses: [4, 5],
      t06_acc: 58.0,
      t06_wpm: 29.5,
      t06_time: 78000,
      t06_pauses: 12,
      t06_pause_ms: 16080,
      t06_reps: 5,
      t06_self_corrs: 4,
      t07_acc: [60, 55, 50, 45, 45, 45]
    },
    {
      partId: 'part-c004',
      code: 'C004',
      name: 'Noah Miller',
      age: 6,
      grade: '1st',
      // Profile: Moderate Risk / Early 1st grade emergent reader
      t01_acc: [95, 90, 90, 90, 85],
      t02_acc: [85, 80, 75, 75, 75],
      t03_acc: [80, 75, 70, 65, 70],
      t03_time: [3600, 3900, 4100, 4000, 3800],
      t03_subs: [1, 1, 1, 1, 0],
      t03_omits: [1, 0, 1, 0, 1],
      t04_acc: [65, 60, 60, 59],
      t04_time: [5200, 5500, 5600, 5500],
      t04_phoneme_subs: [1, 1, 1, 1],
      t05_acc: [75, 73],
      t05_time: [12400, 13200],
      t05_pauses: [3, 3],
      t06_acc: 67.5,
      t06_wpm: 38.0,
      t06_time: 58000,
      t06_pauses: 8,
      t06_pause_ms: 7680,
      t06_reps: 3,
      t06_self_corrs: 2,
      t07_acc: [75, 70, 65, 60, 65, 60]
    }
  ];

  const t01_items = ['item-t01-01', 'item-t01-02', 'item-t01-03', 'item-t01-04', 'item-t01-05'];
  const t02_items = ['item-t02-01', 'item-t02-02', 'item-t02-03', 'item-t02-04', 'item-t02-05'];
  const t03_items = ['item-t03-01', 'item-t03-02', 'item-t03-03', 'item-t03-04', 'item-t03-05'];
  const t04_items = ['item-t04-01', 'item-t04-02', 'item-t04-03', 'item-t04-04'];
  const t05_items = ['item-t05-01', 'item-t05-02'];
  const t06_items = ['item-t06-01'];
  const t07_items = ['item-t07-01', 'item-t07-02', 'item-t07-03', 'item-t07-04', 'item-t07-05', 'item-t07-06'];

  for (const child of childProfiles) {
    const sessId = `ses-${child.code.toLowerCase()}-full`;
    const sessionCode = `SES-${child.code}-FULL`;

    // Ensure session exists
    try {
      db.run(`
        INSERT OR IGNORE INTO sessions (id, study_id, participant_id, session_code, started_at, completed_at, status, stimulus_pack_id, stimulus_pack_version, application_version, authorization_confirmed, notes, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, 'COMPLETED', ?, '1.0.0', '1.0.0', 1, ?, ?, ?)
      `, [sessId, studyId, child.partId, sessionCode, now, now, packId, `Research trial battery for ${child.name}`, now, now]);
    } catch {}

    // Helper to insert trial response + recording + analysis
    const insertTrial = (taskId: string, itemId: string, acc: number, durationMs: number, acousticData: any) => {
      const respId = `resp-${child.code.toLowerCase()}-${itemId}`;
      const recId = `rec-${respId}`;
      const analysisId = `ana-${respId}`;

      try {
        db.run(`
          INSERT OR REPLACE INTO responses (
            id, session_id, participant_id, task_id, stimulus_item_id,
            presented_at, response_started_at, response_completed_at,
            response_latency_ms, response_status, raw_response, accuracy_score,
            verification_status, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 650, 'RESPONDED', ?, ?, 'AUTO_ESTIMATED', ?, ?)
        `, [respId, sessId, child.partId, taskId, itemId, now, now, now, acousticData.transcription || 'vocal_production', acc, now, now]);

        db.run(`
          INSERT OR REPLACE INTO recordings (
            id, response_id, session_id, participant_id, task_id, stimulus_item_id,
            storage_key, original_filename, mime_type, file_extension,
            file_size_bytes, duration_ms, sample_rate, channel_count,
            checksum_sha256, recording_status, analysis_status, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'audio/webm', 'webm', 19200, ?, 48000, 1, 'dev-checksum-sample', 'STORED', 'COMPLETED', ?)
        `, [recId, respId, sessId, child.partId, taskId, itemId, `demo/${recId}.webm`, `${recId}.webm`, durationMs, now]);

        const pauseCount = acousticData.pause_count || 0;
        const pauseMs = acousticData.pause_duration_ms || 0;
        const wpm = acousticData.wpm || (durationMs > 0 ? (acc / (durationMs / 60000)) : 60);

        db.run(`
          INSERT OR REPLACE INTO analyses (
            id, recording_id, response_id, analysis_version, speech_duration_ms,
            pause_count, pause_duration_ms, estimated_words_per_minute,
            accuracy_percentage, correct_words_count, total_target_words,
            hesitation_count, fluency_band, ml_model_used,
            detected_tokens_json, acoustic_features_json, status, created_at
          ) VALUES (?, ?, ?, 'RESEARCH_DEV_V1', ?, ?, ?, ?, ?, 1, 1, 0, 'Developing', 'Acoustic VAD & Levenshtein Phonetic Engine', ?, ?, 'COMPLETED', ?)
        `, [
          analysisId, recId, respId, durationMs, pauseCount, pauseMs, wpm, acc,
          JSON.stringify([{ token: acousticData.transcription, confidence: 0.95 }]),
          JSON.stringify({
            ...acousticData,
            accuracy_percentage: acc,
            reading_time_seconds: Math.round((durationMs / 1000) * 10) / 10
          }),
          now
        ]);
      } catch (err) {
        console.warn(`Trial seed note for ${child.code} ${itemId}:`, err);
      }
    };

    // 1. T01 Letter Naming
    t01_items.forEach((itemId, idx) => {
      const acc = child.t01_acc[idx] || 90;
      insertTrial('task-t01', itemId, acc, 1200, { transcription: 'letter_name' });
    });

    // 2. T02 Letter Sounds
    t02_items.forEach((itemId, idx) => {
      const acc = child.t02_acc[idx] || 85;
      insertTrial('task-t02', itemId, acc, 1300, { transcription: 'letter_sound' });
    });

    // 3. T03 Word Reading
    t03_items.forEach((itemId, idx) => {
      const acc = child.t03_acc[idx] || 80;
      const dur = child.t03_time[idx] || 2500;
      const sub = child.t03_subs[idx] || 0;
      const omit = child.t03_omits[idx] || 0;
      insertTrial('task-t03', itemId, acc, dur, {
        transcription: 'word_reading',
        word_substitution_count: sub,
        word_omission_count: omit
      });
    });

    // 4. T04 Pseudowords
    t04_items.forEach((itemId, idx) => {
      const acc = child.t04_acc[idx] || 75;
      const dur = child.t04_time[idx] || 3500;
      const phonemeSub = child.t04_phoneme_subs[idx] || 0;
      insertTrial('task-t04', itemId, acc, dur, {
        transcription: 'pseudoword_decoding',
        phoneme_substitution_count: phonemeSub,
        word_substitution_count: phonemeSub > 0 ? 1 : 0
      });
    });

    // 5. T05 Sentence Reading
    t05_items.forEach((itemId, idx) => {
      const acc = child.t05_acc[idx] || 85;
      const dur = child.t05_time[idx] || 8000;
      const pCount = child.t05_pauses[idx] || 1;
      insertTrial('task-t05', itemId, acc, dur, {
        transcription: 'sentence_reading',
        pause_count: pCount,
        pause_duration_ms: pCount * 650
      });
    });

    // 6. T06 Passage Reading
    t06_items.forEach((itemId) => {
      insertTrial('task-t06', itemId, child.t06_acc, child.t06_time, {
        transcription: 'oral_passage_reading',
        wpm: child.t06_wpm,
        pause_count: child.t06_pauses,
        pause_duration_ms: child.t06_pause_ms,
        average_pause_duration_seconds: Math.round(((child.t06_pause_ms / 1000) / child.t06_pauses) * 100) / 100,
        repetition_count: child.t06_reps,
        self_correction_count: child.t06_self_corrs
      });
    });

    // 7. T07 Phonological Awareness
    t07_items.forEach((itemId, idx) => {
      const acc = child.t07_acc[idx] || 80;
      insertTrial('task-t07', itemId, acc, 1800, { transcription: 'phonological_response' });
    });
  }
}

