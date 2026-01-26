import React, { createContext, useContext, useState, useCallback, ReactNode } from 'react';
import { QuestionData, Message, VocabItem } from '../types';

// ========================
// 타입 정의
// ========================

export type LearningPhase = 'idle' | 'upload' | 'selection' | 'tutoring' | 'vocab' | 'review' | 'complete';

export interface SessionAnalytics {
    correctCount: number;
    totalAttempts: number;
    wrongPatterns: string[];
    weakAreas: string[];
    timeSpent: number; // seconds
}

export interface LearningSession {
    id: string;
    startedAt: number;
    currentPhase: LearningPhase;

    // 문제 데이터
    questions: QuestionData[];
    currentQuestionIdx: number;
    completedQuestionIds: Set<string>;

    // 튜터링 히스토리
    tutoringHistory: Message[];
    allHistory: Message[]; // 전체 대화 기록

    // 분석 데이터
    analytics: SessionAnalytics;

    // 어휘 데이터
    extractedVocab: Partial<VocabItem>[];
    addedToNotebook: Set<string>;
}

export interface SessionContextType {
    session: LearningSession | null;
    isSessionActive: boolean;

    // 세션 관리
    startSession: () => void;
    endSession: () => void;
    resetSession: () => void;

    // 단계 관리
    setPhase: (phase: LearningPhase) => void;

    // 문제 관리
    setQuestions: (questions: QuestionData[]) => void;
    setCurrentQuestionIdx: (idx: number) => void;
    markQuestionComplete: (questionId: string) => void;

    // 히스토리 관리
    addMessage: (message: Message) => void;
    addToAllHistory: (messages: Message[]) => void;
    clearCurrentHistory: () => void;

    // 분석 업데이트
    updateAnalytics: (partial: Partial<SessionAnalytics>) => void;
    recordCorrectAnswer: () => void;
    recordWrongPattern: (pattern: string) => void;

    // 어휘 관리
    addExtractedVocab: (vocab: Partial<VocabItem>[]) => void;
    markVocabAsAdded: (word: string) => void;

    // 유틸리티
    getSessionDuration: () => number;
    getProgress: () => { current: number; total: number; percentage: number };
}

// ========================
// 기본값 및 Context 생성
// ========================

const createEmptySession = (): LearningSession => ({
    id: `session-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
    startedAt: Date.now(),
    currentPhase: 'idle',
    questions: [],
    currentQuestionIdx: 0,
    completedQuestionIds: new Set(),
    tutoringHistory: [],
    allHistory: [],
    analytics: {
        correctCount: 0,
        totalAttempts: 0,
        wrongPatterns: [],
        weakAreas: [],
        timeSpent: 0,
    },
    extractedVocab: [],
    addedToNotebook: new Set(),
});

const SessionContext = createContext<SessionContextType | null>(null);

// ========================
// Provider 컴포넌트
// ========================

interface SessionProviderProps {
    children: ReactNode;
}

export const SessionProvider: React.FC<SessionProviderProps> = ({ children }) => {
    const [session, setSession] = useState<LearningSession | null>(null);

    // 세션 관리
    const startSession = useCallback(() => {
        setSession(createEmptySession());
        console.log('[Session] 새 세션 시작');
    }, []);

    const endSession = useCallback(() => {
        if (session) {
            const duration = Math.floor((Date.now() - session.startedAt) / 1000);
            console.log(`[Session] 세션 종료 - 총 ${duration}초, ${session.questions.length}문제 학습`);

            // localStorage에 학습 통계 저장
            const today = new Date().toISOString().split('T')[0];
            const savedStats = localStorage.getItem('toeic_learning_stats');
            const stats = savedStats ? JSON.parse(savedStats) : [];

            // 오늘 날짜 데이터 찾기 또는 생성
            const todayIdx = stats.findIndex((s: { date: string }) => s.date === today);
            const todayData = todayIdx >= 0 ? stats[todayIdx] : {
                date: today,
                questionsCompleted: 0,
                vocabAdded: 0,
                timeSpent: 0,
            };

            // 통계 업데이트
            todayData.questionsCompleted += session.questions.length;
            // todayData.vocabAdded += session.addedToNotebook.size; // App.tsx에서 이미 처리하므로 중복 방지
            // todayData.timeSpent += Math.floor(duration / 60); // App.tsx에서 전역 타이머로 처리하므로 중복 방지

            // 배열 업데이트
            if (todayIdx >= 0) {
                stats[todayIdx] = todayData;
            } else {
                stats.push(todayData);
            }

            // 최근 30일만 유지
            const recent30Days = stats.slice(-30);
            localStorage.setItem('toeic_learning_stats', JSON.stringify(recent30Days));
            console.log('[Session] 학습 통계 저장 완료', todayData);
        }
        setSession(null);
    }, [session]);

    const resetSession = useCallback(() => {
        setSession(createEmptySession());
        console.log('[Session] 세션 초기화');
    }, []);

    // 단계 관리
    const setPhase = useCallback((phase: LearningPhase) => {
        setSession(prev => prev ? { ...prev, currentPhase: phase } : null);
    }, []);

    // 문제 관리
    const setQuestions = useCallback((questions: QuestionData[]) => {
        setSession(prev => prev ? {
            ...prev,
            questions,
            currentPhase: questions.length > 0 ? 'selection' : prev.currentPhase
        } : null);
    }, []);

    const setCurrentQuestionIdx = useCallback((idx: number) => {
        setSession(prev => prev ? { ...prev, currentQuestionIdx: idx } : null);
    }, []);

    const markQuestionComplete = useCallback((questionId: string) => {
        setSession(prev => {
            if (!prev) return null;
            const newCompleted = new Set(prev.completedQuestionIds);
            newCompleted.add(questionId);
            return {
                ...prev,
                completedQuestionIds: newCompleted,
                analytics: {
                    ...prev.analytics,
                    totalAttempts: prev.analytics.totalAttempts + 1
                }
            };
        });
    }, []);

    // 히스토리 관리
    const addMessage = useCallback((message: Message) => {
        setSession(prev => prev ? {
            ...prev,
            tutoringHistory: [...prev.tutoringHistory, message]
        } : null);
    }, []);

    const addToAllHistory = useCallback((messages: Message[]) => {
        setSession(prev => prev ? {
            ...prev,
            allHistory: [...prev.allHistory, ...messages]
        } : null);
    }, []);

    const clearCurrentHistory = useCallback(() => {
        setSession(prev => prev ? { ...prev, tutoringHistory: [] } : null);
    }, []);

    // 분석 업데이트
    const updateAnalytics = useCallback((partial: Partial<SessionAnalytics>) => {
        setSession(prev => prev ? {
            ...prev,
            analytics: { ...prev.analytics, ...partial }
        } : null);
    }, []);

    const recordCorrectAnswer = useCallback(() => {
        setSession(prev => prev ? {
            ...prev,
            analytics: {
                ...prev.analytics,
                correctCount: prev.analytics.correctCount + 1
            }
        } : null);
    }, []);

    const recordWrongPattern = useCallback((pattern: string) => {
        setSession(prev => {
            if (!prev) return null;
            const patterns = prev.analytics.wrongPatterns;
            if (!patterns.includes(pattern)) {
                return {
                    ...prev,
                    analytics: {
                        ...prev.analytics,
                        wrongPatterns: [...patterns, pattern]
                    }
                };
            }
            return prev;
        });
    }, []);

    // 어휘 관리
    const addExtractedVocab = useCallback((vocab: Partial<VocabItem>[]) => {
        setSession(prev => {
            if (!prev) return null;
            const existingWords = new Set(prev.extractedVocab.map(v => v.word));
            const newVocab = vocab.filter(v => v.word && !existingWords.has(v.word));
            return {
                ...prev,
                extractedVocab: [...prev.extractedVocab, ...newVocab]
            };
        });
    }, []);

    const markVocabAsAdded = useCallback((word: string) => {
        setSession(prev => {
            if (!prev) return null;
            const newAdded = new Set(prev.addedToNotebook);
            newAdded.add(word);
            return { ...prev, addedToNotebook: newAdded };
        });
    }, []);

    // 유틸리티
    const getSessionDuration = useCallback(() => {
        if (!session) return 0;
        return Math.floor((Date.now() - session.startedAt) / 1000);
    }, [session]);

    const getProgress = useCallback(() => {
        if (!session || session.questions.length === 0) {
            return { current: 0, total: 0, percentage: 0 };
        }
        const current = session.completedQuestionIds.size;
        const total = session.questions.length;
        const percentage = Math.round((current / total) * 100);
        return { current, total, percentage };
    }, [session]);

    const value: SessionContextType = {
        session,
        isSessionActive: session !== null,
        startSession,
        endSession,
        resetSession,
        setPhase,
        setQuestions,
        setCurrentQuestionIdx,
        markQuestionComplete,
        addMessage,
        addToAllHistory,
        clearCurrentHistory,
        updateAnalytics,
        recordCorrectAnswer,
        recordWrongPattern,
        addExtractedVocab,
        markVocabAsAdded,
        getSessionDuration,
        getProgress,
    };

    return (
        <SessionContext.Provider value={value}>
            {children}
        </SessionContext.Provider>
    );
};

// ========================
// Custom Hook
// ========================

export const useSession = (): SessionContextType => {
    const context = useContext(SessionContext);
    if (!context) {
        throw new Error('useSession must be used within a SessionProvider');
    }
    return context;
};

// 선택적 사용을 위한 안전한 훅
export const useSessionOptional = (): SessionContextType | null => {
    return useContext(SessionContext);
};

export default SessionContext;
