import { useState, useEffect, useCallback, useRef } from 'react';
import { SubtitleCue } from '../types';
import { loadSubtitles, saveCustomSubtitles } from '../data/subtitles';

interface UseSubtitleSyncOptions {
    mediaId: string | null;
    currentTime: number;
    autoLoad?: boolean;
}

interface UseSubtitleSyncReturn {
    // State
    subtitles: SubtitleCue[];
    currentCue: SubtitleCue | null;
    isSubtitleVisible: boolean;
    isLoading: boolean;

    // Actions
    setSubtitles: (cues: SubtitleCue[]) => void;
    toggleSubtitleVisibility: () => void;
    setSubtitleVisible: (visible: boolean) => void;
    refreshSubtitles: () => Promise<void>;
    addManualSubtitles: (cues: SubtitleCue[]) => void;
    clearSubtitles: () => void;
}

export const useSubtitleSync = ({
    mediaId,
    currentTime,
    autoLoad = true,
}: UseSubtitleSyncOptions): UseSubtitleSyncReturn => {
    const [subtitles, setSubtitles] = useState<SubtitleCue[]>([]);
    const [isSubtitleVisible, setIsSubtitleVisible] = useState(true);
    const [isLoading, setIsLoading] = useState(false);
    const [currentCue, setCurrentCue] = useState<SubtitleCue | null>(null);

    const previousMediaIdRef = useRef<string | null>(null);

    // 현재 시간에 맞는 자막 큐 찾기
    useEffect(() => {
        if (!isSubtitleVisible || subtitles.length === 0) {
            setCurrentCue(null);
            return;
        }

        const cue = subtitles.find(c => currentTime >= c.start && currentTime <= c.end);
        setCurrentCue(cue || null);
    }, [currentTime, subtitles, isSubtitleVisible]);

    // 미디어 변경 시 자막 자동 로드
    const loadSubtitlesForMedia = useCallback(async () => {
        if (!mediaId || !autoLoad) return;

        setIsLoading(true);
        try {
            const cues = await loadSubtitles(mediaId);
            setSubtitles(cues);
        } catch (error) {
            console.error('Failed to load subtitles:', error);
            setSubtitles([]);
        } finally {
            setIsLoading(false);
        }
    }, [mediaId, autoLoad]);

    useEffect(() => {
        if (mediaId !== previousMediaIdRef.current) {
            previousMediaIdRef.current = mediaId;
            loadSubtitlesForMedia();
        }
    }, [mediaId, loadSubtitlesForMedia]);

    // 토글 기능
    const toggleSubtitleVisibility = useCallback(() => {
        setIsSubtitleVisible(prev => !prev);
    }, []);

    const setSubtitleVisible = useCallback((visible: boolean) => {
        setIsSubtitleVisible(visible);
    }, []);

    // 수동 자막 추가 (기존 자막과 병합)
    const addManualSubtitles = useCallback((cues: SubtitleCue[]) => {
        setSubtitles(prev => {
            // 중복 제거하고 시간순 정렬
            const merged = [...prev, ...cues];
            const unique = merged.reduce((acc, cue) => {
                if (!acc.find(c => c.start === cue.start && c.end === cue.end)) {
                    acc.push(cue);
                }
                return acc;
            }, [] as SubtitleCue[]);
            return unique.sort((a, b) => a.start - b.start);
        });

        // 사용자 정의 자막으로 저장
        if (mediaId) {
            saveCustomSubtitles(mediaId, cues);
        }
    }, [mediaId]);

    // 자막 새로고침
    const refreshSubtitles = useCallback(async () => {
        await loadSubtitlesForMedia();
    }, [loadSubtitlesForMedia]);

    // 자막 초기화
    const clearSubtitles = useCallback(() => {
        setSubtitles([]);
        setCurrentCue(null);
    }, []);

    return {
        subtitles,
        currentCue,
        isSubtitleVisible,
        isLoading,
        setSubtitles,
        toggleSubtitleVisibility,
        setSubtitleVisible,
        refreshSubtitles,
        addManualSubtitles,
        clearSubtitles,
    };
};

export default useSubtitleSync;
