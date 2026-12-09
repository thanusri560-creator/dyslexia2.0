import { ttsAi, hasGeminiApiKey } from './geminiClient.ts';

export interface TtsOptions {
  text: string;
  accent?: 'en-IN' | 'en-US' | 'en-GB';
  voice?: string;
  speed?: number;
}

// Memory cache for synthesized audio to make repeats instantaneous
const ttsCache = new Map<string, Buffer>();

export class TtsService {
  /**
   * Synthesize audio with Indian accent (or US/UK) using Gemini 3.8 Flash-Lite TTS (v1beta).
   * Unary generateContent returns a complete WAV Buffer (24kHz, mono, 16-bit) ready for playback.
   */
  public static async synthesizeAudio(options: TtsOptions): Promise<Buffer | null> {
    const text = options.text.trim();
    if (!text) return null;

    const accent = options.accent || 'en-IN';
    const voiceName = options.voice || (accent === 'en-IN' ? 'Kore' : accent === 'en-GB' ? 'Charon' : 'Puck');
    const paceLabel = options.speed && options.speed < 0.85 ? 'slow' : 'normal';
    const cacheKey = `${accent}:${voiceName}:${paceLabel}:${text}`;

    if (ttsCache.has(cacheKey)) {
      return ttsCache.get(cacheKey)!;
    }

    if (!hasGeminiApiKey()) {
      return null;
    }

    try {
      const paceInstruction = paceLabel === 'slow'
        ? 'Speak slowly and distinctly with clear syllable pauses for an early reader.'
        : 'Speak at a gentle, clear classroom reading pace suitable for ages 6 to 9.';

      const stylePrompt = accent === 'en-IN'
        ? `Clear, warm, articulate Indian English elementary school reading teacher. Authentic Indian English accent and crisp phonics pronunciation. ${paceInstruction}`
        : accent === 'en-GB'
        ? `Clear, warm British English elementary reading teacher with crisp phonics articulation. ${paceInstruction}`
        : `Clear, warm American English elementary reading teacher with crisp phonics articulation. ${paceInstruction}`;

      const response = await ttsAi.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text,
                speechMetadata: {
                  style: stylePrompt
                }
              }
            ]
          }
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName
              }
            }
          }
        }
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        return null;
      }

      const audioBuffer = Buffer.from(base64Audio, 'base64');
      // Bounded cache (max 250 clips)
      if (ttsCache.size >= 250) {
        const firstKey = ttsCache.keys().next().value;
        if (firstKey) ttsCache.delete(firstKey);
      }
      ttsCache.set(cacheKey, audioBuffer);

      return audioBuffer;
    } catch (err: any) {
      console.error('[TtsService] Gemini TTS synthesis error:', err?.message || err);
      return null;
    }
  }
}
