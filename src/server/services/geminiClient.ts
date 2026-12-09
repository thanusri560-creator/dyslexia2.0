import { GoogleGenAI } from '@google/genai';

export function hasGeminiApiKey(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key !== 'MY_GEMINI_API_KEY');
}

/**
 * Shared server-side Gemini client for multimodal audio analysis,
 * transcription, and dynamic curriculum generation.
 */
export const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build'
    }
  }
});

/**
 * Dedicated v1beta Gemini client for Text-to-Speech (gemini-3.8-flash-lite-tts).
 * speechMetadata and speechConfig require v1beta in @google/genai >= 3.0.0.
 */
export const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build'
    }
  }
});
