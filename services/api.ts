import { VocabItem, QuestionData, Message } from "../types";

const N8N_BASE_URL = import.meta.env.VITE_N8N_WEBHOOK_URL || 'http://localhost:5678/webhook';

/**
 * Generic API call helper for n8n webhooks
 */
async function apiCall<T>(endpoint: string, body: object): Promise<T> {
  const response = await fetch(`${N8N_BASE_URL}${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`API Error: ${response.status} - ${error}`);
  }

  return response.json();
}

/**
 * Searches for a word and returns TOEIC-specific context in Korean.
 */
export async function searchVocab(word: string): Promise<Partial<VocabItem>> {
  return apiCall<Partial<VocabItem>>('/vocab-search', { word });
}

/**
 * Extracts MULTIPLE TOEIC question texts AND OPTIONS from an image with high precision.
 */
export async function extractQuestionFromImage(base64Image: string): Promise<{ questions: QuestionData[] }> {
  return apiCall<{ questions: QuestionData[] }>('/extract-question', { base64Image });
}

/**
 * Extracts keywords including those to be mentioned in '주요 어휘 체크'.
 */
export async function getSuggestedVocabFromQuestion(
  question: QuestionData,
  excludeWords: string[] = []
): Promise<Partial<VocabItem>[]> {
  const result = await apiCall<Partial<VocabItem>[] | Partial<VocabItem>>('/suggested-vocab', { question, excludeWords });
  // Handle both array and single object responses from n8n
  if (Array.isArray(result)) {
    return result;
  }
  return result ? [result] : [];
}

/**
 * Core Tutoring logic enforcing the specific pedagogical loop.
 */
export async function getTutorResponse(
  history: Message[],
  question: QuestionData,
  systemInstruction: string
): Promise<string> {
  const result = await apiCall<{ response: string }>('/tutor', {
    history,
    question,
    systemInstruction
  });
  return result.response;
}

/**
 * Analyzes how the environment affected the student's performance.
 */
export async function analyzeEnvironmentImpact(
  scoreData: { correct: number; total: number },
  envData: { preset: string; intensity: number; noiseLevel: number },
  wrongAnswers: string[]
): Promise<string> {
  const result = await apiCall<{ analysis: string }>('/analyze-environment', {
    scoreData,
    envData,
    wrongAnswers
  });
  return result.analysis;
}
