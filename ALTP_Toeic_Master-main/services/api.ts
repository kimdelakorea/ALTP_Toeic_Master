import { VocabItem, QuestionData, Message } from "../types";

const N8N_BASE_URL = import.meta.env.VITE_N8N_WEBHOOK_URL || 'http://localhost:5678/webhook';

// ========================
// 에러 타입 및 메시지 정의
// ========================

export enum ApiErrorType {
  NETWORK_ERROR = 'NETWORK_ERROR',
  TIMEOUT = 'TIMEOUT',
  SERVER_ERROR = 'SERVER_ERROR',
  RATE_LIMIT = 'RATE_LIMIT',
  OCR_FAILED = 'OCR_FAILED',
  EMPTY_RESULT = 'EMPTY_RESULT',
  INVALID_IMAGE = 'INVALID_IMAGE',
  UNKNOWN = 'UNKNOWN',
}

export const ERROR_MESSAGES: Record<ApiErrorType, string> = {
  [ApiErrorType.NETWORK_ERROR]: '네트워크 연결을 확인해 주세요.',
  [ApiErrorType.TIMEOUT]: '서버 응답이 지연되고 있습니다. 잠시 후 다시 시도해 주세요.',
  [ApiErrorType.SERVER_ERROR]: '서버에서 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.',
  [ApiErrorType.RATE_LIMIT]: '요청이 너무 많습니다. 1분 후 다시 시도해 주세요.',
  [ApiErrorType.OCR_FAILED]: '이미지 인식에 실패했습니다. 더 선명한 사진으로 다시 시도해 주세요.',
  [ApiErrorType.EMPTY_RESULT]: '이미지에서 문제를 찾을 수 없습니다. TOEIC 문제 이미지인지 확인해 주세요.',
  [ApiErrorType.INVALID_IMAGE]: '지원하지 않는 이미지 형식입니다.',
  [ApiErrorType.UNKNOWN]: '알 수 없는 오류가 발생했습니다. 다시 시도해 주세요.',
};

// API 에러 클래스
export class ApiError extends Error {
  constructor(
    public type: ApiErrorType,
    public userMessage: string,
    public originalError?: Error
  ) {
    super(userMessage);
    this.name = 'ApiError';
  }
}

// ========================
// 유틸리티 함수
// ========================

/**
 * 타임아웃이 있는 fetch 래퍼
 */
async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs: number = 30000
): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
    });
    return response;
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * 재시도 로직이 포함된 fetch
 */
async function fetchWithRetry<T>(
  url: string,
  options: RequestInit,
  maxRetries: number = 3,
  timeoutMs: number = 30000
): Promise<T> {
  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const response = await fetchWithTimeout(url, options, timeoutMs);

      // HTTP 상태 코드별 처리
      if (!response.ok) {
        if (response.status === 429) {
          throw new ApiError(ApiErrorType.RATE_LIMIT, ERROR_MESSAGES.RATE_LIMIT);
        }
        if (response.status >= 500) {
          // 서버 에러는 재시도
          if (attempt < maxRetries) {
            console.log(`[API] 서버 에러 (${response.status}) - 재시도 ${attempt}/${maxRetries}`);
            await new Promise(r => setTimeout(r, 1000 * attempt));
            continue;
          }
          throw new ApiError(ApiErrorType.SERVER_ERROR, ERROR_MESSAGES.SERVER_ERROR);
        }
        const errorText = await response.text();
        throw new ApiError(ApiErrorType.UNKNOWN, `HTTP ${response.status}: ${errorText}`);
      }

      return await response.json();
    } catch (error: any) {
      lastError = error;

      // AbortError = 타임아웃
      if (error.name === 'AbortError') {
        if (attempt < maxRetries) {
          console.log(`[API] 타임아웃 - 재시도 ${attempt}/${maxRetries}`);
          continue;
        }
        throw new ApiError(ApiErrorType.TIMEOUT, ERROR_MESSAGES.TIMEOUT);
      }

      // 네트워크 에러 (fetch 실패)
      if (error.name === 'TypeError' || error.message?.includes('fetch')) {
        if (attempt < maxRetries) {
          console.log(`[API] 네트워크 에러 - 재시도 ${attempt}/${maxRetries}`);
          await new Promise(r => setTimeout(r, 1000 * attempt)); // 점진적 대기
          continue;
        }
        throw new ApiError(ApiErrorType.NETWORK_ERROR, ERROR_MESSAGES.NETWORK_ERROR, error);
      }

      // 이미 ApiError면 그대로 throw
      if (error instanceof ApiError) throw error;
    }
  }

  throw new ApiError(ApiErrorType.UNKNOWN, ERROR_MESSAGES.UNKNOWN, lastError || undefined);
}

// ========================
// API 함수들
// ========================

/**
 * Searches for a word and returns TOEIC-specific context in Korean.
 */
export async function searchVocab(word: string): Promise<Partial<VocabItem>> {
  try {
    const result = await fetchWithRetry<Partial<VocabItem>>(
      `${N8N_BASE_URL}/vocab-search`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ word }),
      },
      3, // 재시도 3회
      30000 // 30초 타임아웃
    );

    // 디버그 로깅 - API 응답 구조 확인
    console.log('=== [DEBUG] searchVocab API 응답 ===');
    console.log('원본 응답:', JSON.stringify(result, null, 2));
    console.log('idioms:', result.idioms);
    console.log('collocations:', result.collocations);
    console.log('pairings:', result.pairings);
    console.log('exampleSentence:', result.exampleSentence);

    return result;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(ApiErrorType.UNKNOWN, ERROR_MESSAGES.UNKNOWN, error as Error);
  }
}

/**
 * Extracts MULTIPLE TOEIC question texts AND OPTIONS from an image with high precision.
 * 이미지 크기 검증 및 OCR 특화 에러 처리 포함
 */
export async function extractQuestionFromImage(base64Image: string): Promise<{ questions: QuestionData[] }> {
  // 이미지 크기 검증 (Base64 → 대략적인 바이트 계산)
  const approximateSize = (base64Image.length * 3) / 4;
  if (approximateSize > 10 * 1024 * 1024) { // 10MB 제한
    throw new ApiError(ApiErrorType.INVALID_IMAGE, '이미지 크기가 너무 큽니다. 10MB 이하로 줄여주세요.');
  }

  try {
    const result = await fetchWithRetry<{ questions: QuestionData[] }>(
      `${N8N_BASE_URL}/extract-question`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ base64Image }),
      },
      2, // 재시도 2회 (OCR은 무거운 작업)
      60000 // 60초 타임아웃 (OCR은 시간이 더 걸림)
    );

    // 디버그 로깅
    console.log('=== [DEBUG] API 응답 전체 ===', result);
    console.log('=== [DEBUG] result 존재 여부 ===', !!result);
    console.log('=== [DEBUG] questions 배열 ===', result?.questions);
    console.log('=== [DEBUG] questions 길이 ===', result?.questions?.length);

    // 빈 결과 검증
    if (!result.questions || result.questions.length === 0) {
      throw new ApiError(ApiErrorType.EMPTY_RESULT, ERROR_MESSAGES.EMPTY_RESULT);
    }

    return result;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(ApiErrorType.OCR_FAILED, ERROR_MESSAGES.OCR_FAILED, error as Error);
  }
}

/**
 * Extracts keywords including those to be mentioned in '주요 어휘 체크'.
 */
export async function getSuggestedVocabFromQuestion(
  question: QuestionData,
  excludeWords: string[] = []
): Promise<Partial<VocabItem>[]> {
  try {
    const result = await fetchWithRetry<Partial<VocabItem>[] | Partial<VocabItem>>(
      `${N8N_BASE_URL}/suggested-vocab`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question, excludeWords }),
      },
      3,
      30000
    );
    // Handle both array and single object responses from n8n
    if (Array.isArray(result)) {
      return result;
    }
    return result ? [result] : [];
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(ApiErrorType.UNKNOWN, ERROR_MESSAGES.UNKNOWN, error as Error);
  }
}

/**
 * Core Tutoring logic enforcing the specific pedagogical loop.
 */
export async function getTutorResponse(
  history: Message[],
  question: QuestionData,
  systemInstruction: string
): Promise<string> {
  try {
    const result = await fetchWithRetry<{ response: string }>(
      `${N8N_BASE_URL}/tutor`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ history, question, systemInstruction }),
      },
      2,
      60000 // 튜터 응답은 시간이 걸릴 수 있음
    );
    return result.response;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(ApiErrorType.UNKNOWN, ERROR_MESSAGES.UNKNOWN, error as Error);
  }
}

/**
 * Analyzes how the environment affected the student's performance.
 */
export async function analyzeEnvironmentImpact(
  scoreData: { correct: number; total: number },
  envData: { preset: string; intensity: number; noiseLevel: number },
  wrongAnswers: string[]
): Promise<string> {
  try {
    const result = await fetchWithRetry<{ analysis: string }>(
      `${N8N_BASE_URL}/analyze-environment`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scoreData, envData, wrongAnswers }),
      },
      2,
      60000
    );
    return result.analysis;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(ApiErrorType.UNKNOWN, ERROR_MESSAGES.UNKNOWN, error as Error);
  }
}
