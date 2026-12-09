import { Router } from 'express';
import type { Request, Response } from 'express';
import crypto from 'crypto';
import { Type } from '@google/genai';
import { db } from '../db/database.ts';
import { requireAuth } from '../auth/middleware.ts';
import type { StimulusPack, StimulusItem } from '../../types/index.ts';
import { TtsService } from '../services/ttsService.ts';
import { ai, hasGeminiApiKey } from '../services/geminiClient.ts';

const uuidv4 = () => crypto.randomUUID();

export const stimulusRouter = Router();

/**
 * Text-to-speech endpoint for child stimulus read-aloud
 * Supports authentic Indian English accent (en-IN) as well as US/UK accents
 */
stimulusRouter.post('/speak', async (req: Request, res: Response): Promise<void> => {
  const { text, accent = 'en-IN', voice, speed } = req.body;
  if (!text || typeof text !== 'string') {
    res.status(400).json({ error: 'INVALID_INPUT', message: 'Field "text" is required.' });
    return;
  }

  try {
    const audioBuffer = await TtsService.synthesizeAudio({
      text,
      accent: accent as any,
      voice,
      speed: typeof speed === 'number' ? speed : undefined
    });

    if (!audioBuffer) {
      res.status(503).json({
        error: 'TTS_UNAVAILABLE',
        message: 'Could not generate speech audio. Client Web Speech will fallback.'
      });
      return;
    }

    const base64 = audioBuffer.toString('base64');
    res.json({
      success: true,
      accent,
      mimeType: 'audio/wav',
      audioDataUrl: `data:audio/wav;base64,${base64}`
    });
  } catch (err: any) {
    console.error('Error generating stimulus speech:', err);
    res.status(500).json({ error: 'TTS_ERROR', message: err.message || 'TTS generation failed' });
  }
});

stimulusRouter.get('/tts-audio', async (req: Request, res: Response): Promise<void> => {
  const text = req.query.text as string;
  const accent = (req.query.accent as any) || 'en-IN';
  const voice = req.query.voice as string;

  if (!text) {
    res.status(400).send('Text parameter is required.');
    return;
  }

  try {
    const audioBuffer = await TtsService.synthesizeAudio({ text, accent, voice });
    if (!audioBuffer) {
      res.status(503).send('TTS service unavailable');
      return;
    }

    res.setHeader('Content-Type', 'audio/wav');
    res.setHeader('Content-Length', audioBuffer.length);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(audioBuffer);
  } catch {
    res.status(500).send('Error streaming TTS');
  }
});

// Require authentication for stimulus pack management and curriculum administrative endpoints
stimulusRouter.use(requireAuth);

stimulusRouter.get('/packs', (req: Request, res: Response): void => {
  const packs = db.query<StimulusPack>(`
    SELECT
      sp.*,
      (SELECT COUNT(*) FROM stimulus_items si WHERE si.stimulus_pack_id = sp.id AND si.is_active = 1) as item_count
    FROM stimulus_packs sp
    ORDER BY sp.created_at DESC
  `);
  res.json({ packs });
});

stimulusRouter.get('/packs/:id', (req: Request, res: Response): void => {
  const { id } = req.params;
  const pack = db.queryOne<StimulusPack>(`SELECT * FROM stimulus_packs WHERE id = ?`, [id]);
  if (!pack) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Stimulus pack not found' });
    return;
  }

  const items = db.query<StimulusItem>(`
    SELECT si.*, t.task_code, t.task_name, t.response_mode
    FROM stimulus_items si
    JOIN tasks t ON si.task_id = t.id
    WHERE si.stimulus_pack_id = ? AND si.is_active = 1
    ORDER BY t.order_index ASC, si.order_index ASC
  `, [id]);

  res.json({ pack, items });
});

stimulusRouter.post('/packs/import', (req: Request, res: Response): void => {
  const { pack_code, name, version, language, description, is_development, items } = req.body;

  if (!pack_code || !name || !version || !Array.isArray(items) || items.length === 0) {
    res.status(400).json({
      error: 'INVALID_PACK_FORMAT',
      message: 'Stimulus pack must include pack_code, name, version, and a non-empty array of items.'
    });
    return;
  }

  const existing = db.queryOne('SELECT id FROM stimulus_packs WHERE pack_code = ?', [pack_code.trim().toUpperCase()]);
  if (existing) {
    res.status(409).json({ error: 'DUPLICATE_PACK_CODE', message: `Stimulus pack ${pack_code} already exists.` });
    return;
  }

  const activeTasks = db.query<{ id: string; task_code: string }>('SELECT id, task_code FROM tasks');
  const taskMap = new Map(activeTasks.map(t => [t.task_code, t.id]));

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (!item.task_code || !taskMap.has(item.task_code)) {
      res.status(400).json({
        error: 'INVALID_TASK_REFERENCE',
        message: `Item #${i + 1} references unknown task_code "${item.task_code}". Allowed task codes: ${Array.from(taskMap.keys()).join(', ')}`
      });
      return;
    }
    if (!item.stimulus_content || typeof item.stimulus_content !== 'string') {
      res.status(400).json({
        error: 'INVALID_ITEM_CONTENT',
        message: `Item #${i + 1} must provide valid stimulus_content string.`
      });
      return;
    }
  }

  const packId = uuidv4();
  const now = new Date().toISOString();

  db.transaction(() => {
    db.run(`
      INSERT INTO stimulus_packs (id, pack_code, name, version, language, description, status, is_development, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?, ?)
    `, [
      packId,
      pack_code.trim().toUpperCase(),
      name.trim(),
      version.trim(),
      language || 'en-US',
      description || '',
      is_development ? 1 : 0,
      now,
      now
    ]);

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const taskId = taskMap.get(item.task_code)!;
      const itemId = uuidv4();
      db.run(`
        INSERT INTO stimulus_items (id, stimulus_pack_id, task_id, item_code, order_index, stimulus_content, instruction, expected_response, scoring_metadata, category, is_active)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
      `, [
        itemId,
        packId,
        taskId,
        item.item_code || `${item.task_code}-${String(i + 1).padStart(2, '0')}`,
        item.order_index || (i + 1),
        item.stimulus_content,
        item.instruction || 'Look at the stimulus and respond.',
        item.expected_response || null,
        item.scoring_metadata ? JSON.stringify(item.scoring_metadata) : null,
        item.category || 'imported'
      ]);
    }

    db.run(`
      INSERT INTO audit_logs (id, entity_type, entity_id, action, changed_by, new_value_json, created_at)
      VALUES (?, 'STIMULUS_PACK', ?, 'IMPORT_PACK', ?, ?, ?)
    `, [uuidv4(), packId, req.user?.username || 'researcher', JSON.stringify({ pack_code, version, item_count: items.length }), now]);
  });

  const created = db.queryOne<StimulusPack>('SELECT * FROM stimulus_packs WHERE id = ?', [packId]);
  res.status(201).json({ stimulus_pack: created, imported_items_count: items.length });
});

stimulusRouter.get('/packs/:id/export', (req: Request, res: Response): void => {
  const { id } = req.params;
  const pack = db.queryOne<StimulusPack>('SELECT * FROM stimulus_packs WHERE id = ?', [id]);
  if (!pack) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Stimulus pack not found' });
    return;
  }

  const items = db.query(`
    SELECT si.item_code, si.order_index, si.stimulus_content, si.instruction, si.expected_response, si.scoring_metadata, si.category, t.task_code
    FROM stimulus_items si
    JOIN tasks t ON si.task_id = t.id
    WHERE si.stimulus_pack_id = ? AND si.is_active = 1
    ORDER BY t.order_index ASC, si.order_index ASC
  `, [id]);

  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition', `attachment; filename="${pack.pack_code}_v${pack.version}.json"`);
  res.json({
    pack_code: pack.pack_code,
    name: pack.name,
    version: pack.version,
    language: pack.language,
    description: pack.description,
    is_development: pack.is_development,
    exported_at: new Date().toISOString(),
    items
  });
});

/**
 * Admin Curriculum Studio: Get active Words, Pseudowords, Sentences, Paragraphs, Synonyms & Task Counts
 */
stimulusRouter.get('/admin/curriculum', (req: Request, res: Response): void => {
  const activePack = db.queryOne<{ id: string; pack_code: string; name: string; version: string }>(
    'SELECT id, pack_code, name, version FROM stimulus_packs WHERE status = "ACTIVE" LIMIT 1'
  );
  const packId = activePack?.id || 'pack-dev-v1';

  const items = db.query(`
    SELECT si.*, t.task_code
    FROM stimulus_items si
    JOIN tasks t ON si.task_id = t.id
    WHERE si.stimulus_pack_id = ? AND si.is_active = 1
    ORDER BY t.order_index ASC, si.order_index ASC
  `, [packId]);

  const words = items.filter(it => it.task_code === 'T03').map(it => it.stimulus_content);
  const pseudowords = items.filter(it => it.task_code === 'T04').map(it => it.stimulus_content);
  const sentences = items.filter(it => it.task_code === 'T05').map(it => it.stimulus_content);
  const paragraphs = items.filter(it => it.task_code === 'T06').map(it => it.stimulus_content);
  const synonyms = items
    .filter(it => it.task_code === 'T07' && (it.category === 'synonym' || it.stimulus_content.toLowerCase().includes('synonym')))
    .map(it => {
      const match = it.stimulus_content.match(/'([^']+)'/);
      const target = match ? match[1] : it.stimulus_content;
      return { word: target, synonym: it.expected_response || '' };
    });

  const taskItemCounts: Record<string, number> = {};
  for (const it of items) {
    taskItemCounts[it.task_code] = (taskItemCounts[it.task_code] || 0) + 1;
  }

  res.json({
    pack_id: packId,
    pack_code: activePack?.pack_code || 'PACK-DEV-001',
    pack_version: activePack?.version || '1.0.0',
    words,
    pseudowords,
    sentences,
    paragraphs,
    synonyms,
    task_item_counts: taskItemCounts
  });
});

/**
 * Dynamically generate a fresh, grade-calibrated English literacy curriculum using Gemini 4 Hydrogen.
 */
stimulusRouter.post('/admin/generate', async (req: Request, res: Response): Promise<void> => {
  const { grade_level = 'grade2', theme = 'Everyday School & Nature' } = req.body;

  if (!hasGeminiApiKey()) {
    res.status(503).json({
      error: 'AI_UNAVAILABLE',
      message: 'Gemini API key is not configured on the server. Please configure GEMINI_API_KEY in Settings > Secrets.'
    });
    return;
  }

  const gradeDesc =
    grade_level === 'grade1'
      ? '1st Grade (ages 6-7): CVC/CVCC words, simple short sentences (6-9 words), 45-65 word story passage, everyday concrete synonyms.'
      : grade_level === 'grade3'
      ? '3rd Grade (ages 8-9): multisyllabic words with blends/prefixes/suffixes, rich sentences (11-16 words), 75-100 word story passage, academic synonyms.'
      : '2nd Grade (ages 7-8): consonant blends & digraph words, clear sentences (8-12 words), 60-80 word story passage, grade-2 vocabulary synonyms.';

  const prompt = `Create a fresh, child-friendly English reading research curriculum for ${gradeDesc}
Theme: "${String(theme).trim() || 'Everyday School & Nature'}".

Return strictly valid JSON containing:
- words: 8 real English words appropriate for the grade level (single lowercase words)
- pseudowords: 5 phonetically regular, pronounceable English nonwords (e.g. "flim", "brast", "plend") matching the grade's phonics complexity (never real words)
- sentences: 4 complete, natural sentences matching the theme and grade reading level
- paragraphs: 1 engaging connected narrative passage (with a short title followed by a colon) suitable for continuous oral reading fluency measurement
- synonyms: 5 pairs of { word, synonym } appropriate for the grade level`;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            words: { type: Type.ARRAY, items: { type: Type.STRING } },
            pseudowords: { type: Type.ARRAY, items: { type: Type.STRING } },
            sentences: { type: Type.ARRAY, items: { type: Type.STRING } },
            paragraphs: { type: Type.ARRAY, items: { type: Type.STRING } },
            synonyms: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  word: { type: Type.STRING },
                  synonym: { type: Type.STRING }
                }
              }
            }
          }
        }
      }
    });

    const generated = JSON.parse((response.text || '{}').trim());
    const curriculum = {
      words: Array.isArray(generated.words) ? generated.words.map((w: string) => w.trim().toLowerCase()).filter(Boolean) : [],
      pseudowords: Array.isArray(generated.pseudowords) ? generated.pseudowords.map((w: string) => w.trim().toLowerCase()).filter(Boolean) : [],
      sentences: Array.isArray(generated.sentences) ? generated.sentences.map((s: string) => s.trim()).filter(Boolean) : [],
      paragraphs: Array.isArray(generated.paragraphs) ? generated.paragraphs.map((p: string) => p.trim()).filter(Boolean) : [],
      synonyms: Array.isArray(generated.synonyms)
        ? generated.synonyms
            .filter((s: any) => s?.word && s?.synonym)
            .map((s: any) => ({ word: String(s.word).trim().toLowerCase(), synonym: String(s.synonym).trim().toLowerCase() }))
        : []
    };
    res.json({
      success: true,
      grade_level,
      theme,
      model: 'gemini-4-hydrogen',
      curriculum,
      ...curriculum
    });
  } catch (err: any) {
    console.error('[StimulusRoutes] Dynamic curriculum generation failed:', err);
    res.status(502).json({
      error: 'AI_GENERATION_FAILED',
      message: err?.message || 'Failed to generate dynamic curriculum items.'
    });
  }
});

/**
 * Admin Curriculum Studio: Non-destructive update of Words, Pseudowords, Sentences, Paragraphs, and Synonyms.
 * Soft-deactivates previous items instead of deleting them so historical responses & foreign keys stay 100% intact.
 */
stimulusRouter.post('/admin/curriculum', (req: Request, res: Response): void => {
  const { pack_id, words, pseudowords, sentences, paragraphs, synonyms, grade_level } = req.body;

  let packId = pack_id;
  if (!packId) {
    const activePack = db.queryOne<{ id: string }>('SELECT id FROM stimulus_packs WHERE status = "ACTIVE" LIMIT 1');
    packId = activePack?.id || 'pack-dev-v1';
  }

  const tasks = db.query<{ id: string; task_code: string }>('SELECT id, task_code FROM tasks');
  const taskMap = new Map(tasks.map(t => [t.task_code, t.id]));

  const now = new Date().toISOString();
  const revTag = Date.now().toString(36).slice(-4).toUpperCase();

  db.transaction(() => {
    const replaceActiveTaskItems = (
      taskCode: string,
      entries: Array<{ content: string; instruction: string; expected: string; category: string; orderOffset?: number }>,
      categoryFilter?: string
    ) => {
      if (!taskMap.has(taskCode) || entries.length === 0) return;
      const taskId = taskMap.get(taskCode)!;

      // Soft-deactivate old items to preserve historical response foreign-key provenance
      if (categoryFilter) {
        db.run(
          'UPDATE stimulus_items SET is_active = 0 WHERE stimulus_pack_id = ? AND task_id = ? AND (category = ? OR LOWER(stimulus_content) LIKE ?)',
          [packId, taskId, categoryFilter, `%${categoryFilter}%`]
        );
      } else {
        db.run(
          'UPDATE stimulus_items SET is_active = 0 WHERE stimulus_pack_id = ? AND task_id = ?',
          [packId, taskId]
        );
      }

      entries.forEach((entry, idx) => {
        const itemId = uuidv4();
        const code = `${taskCode}-${revTag}-${String(idx + 1).padStart(2, '0')}`;
        db.run(`
          INSERT INTO stimulus_items (id, stimulus_pack_id, task_id, item_code, order_index, stimulus_content, instruction, expected_response, category, is_active)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
        `, [
          itemId,
          packId,
          taskId,
          code,
          (entry.orderOffset ?? 0) + idx + 1,
          entry.content,
          entry.instruction,
          entry.expected,
          entry.category
        ]);
      });
    };

    if (Array.isArray(words) && words.length > 0) {
      replaceActiveTaskItems(
        'T03',
        words
          .map((w: string) => w.trim())
          .filter(Boolean)
          .map(w => ({
            content: w,
            instruction: 'Read this word aloud.',
            expected: w,
            category: 'word'
          }))
      );
    }

    if (Array.isArray(pseudowords) && pseudowords.length > 0) {
      replaceActiveTaskItems(
        'T04',
        pseudowords
          .map((w: string) => w.trim())
          .filter(Boolean)
          .map(w => ({
            content: w,
            instruction: 'Read this made-up word aloud using its sounds.',
            expected: w,
            category: 'pseudoword'
          }))
      );
    }

    if (Array.isArray(sentences) && sentences.length > 0) {
      replaceActiveTaskItems(
        'T05',
        sentences
          .map((s: string) => s.trim())
          .filter(Boolean)
          .map(s => ({
            content: s,
            instruction: 'Read the complete sentence aloud from left to right.',
            expected: s,
            category: 'sentence'
          }))
      );
    }

    if (Array.isArray(paragraphs) && paragraphs.length > 0) {
      replaceActiveTaskItems(
        'T06',
        paragraphs
          .map((p: string) => p.trim())
          .filter(Boolean)
          .map(p => ({
            content: p,
            instruction: 'Read this entire story passage aloud continuously.',
            expected: p,
            category: 'paragraph'
          }))
      );
    }

    if (Array.isArray(synonyms) && synonyms.length > 0) {
      replaceActiveTaskItems(
        'T07',
        synonyms
          .filter((syn: any) => syn?.word?.trim())
          .map((syn: any) => {
            const target = syn.word.trim();
            const match = (syn.synonym || '').trim();
            return {
              content: `Synonym Challenge: What is another word that means the same as '${target}'?`,
              instruction: `Say a word that means the same as '${target}'.`,
              expected: match,
              category: 'synonym',
              orderOffset: 10
            };
          }),
        'synonym'
      );
    }

    db.run('UPDATE stimulus_packs SET updated_at = ? WHERE id = ?', [now, packId]);

    db.run(`
      INSERT INTO audit_logs (id, entity_type, entity_id, action, changed_by, new_value_json, created_at)
      VALUES (?, 'STIMULUS_PACK', ?, 'UPDATE_CURRICULUM_ADMIN', ?, ?, ?)
    `, [
      uuidv4(),
      packId,
      req.user?.username || 'admin',
      JSON.stringify({
        grade_level,
        words_count: words?.length,
        pseudowords_count: pseudowords?.length,
        sentences_count: sentences?.length,
        paragraphs_count: paragraphs?.length,
        synonyms_count: synonyms?.length
      }),
      now
    ]);
  });

  res.json({ success: true, message: 'Curriculum stimuli updated and activated without disturbing historical records!' });
});
