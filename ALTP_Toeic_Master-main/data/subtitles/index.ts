import { SubtitleCue } from '../../types';

// 자막 데이터 저장소 타입
export interface SubtitleDataStore {
    [mediaId: string]: SubtitleCue[];
}

// 샘플 토익 LC 자막 데이터
const sampleSubtitles: SubtitleDataStore = {
    // 기본 샘플 자막 (모든 미디어에 적용 가능)
    'default': [
        { id: 'cue-1', start: 0, end: 3, text: 'Welcome to the TOEIC Listening Test.' },
        { id: 'cue-2', start: 3.5, end: 6.5, text: 'This is Part 1. Photographs.' },
        { id: 'cue-3', start: 7, end: 11, text: 'For each question, you will see a picture.' },
        { id: 'cue-4', start: 11.5, end: 16, text: 'You will hear four statements about the picture.' },
        { id: 'cue-5', start: 16.5, end: 21, text: 'Choose the statement that best describes the picture.' },
        { id: 'cue-6', start: 22, end: 25, text: 'Number 1. Look at the picture.' },
        { id: 'cue-7', start: 26, end: 28.5, text: '(A) The woman is reading a book.' },
        { id: 'cue-8', start: 29, end: 31.5, text: '(B) The woman is typing on a keyboard.' },
        { id: 'cue-9', start: 32, end: 34.5, text: '(C) The woman is talking on the phone.' },
        { id: 'cue-10', start: 35, end: 37.5, text: '(D) The woman is writing on a whiteboard.' },
        { id: 'cue-11', start: 40, end: 43, text: 'Number 2. Look at the picture.' },
        { id: 'cue-12', start: 44, end: 46.5, text: '(A) They are shaking hands.' },
        { id: 'cue-13', start: 47, end: 49.5, text: '(B) They are having a meeting.' },
        { id: 'cue-14', start: 50, end: 52.5, text: '(C) They are walking outside.' },
        { id: 'cue-15', start: 53, end: 55.5, text: '(D) They are eating lunch together.' },
    ],
};

// 로컬 스토리지에서 사용자 정의 자막 불러오기
const loadCustomSubtitles = (): SubtitleDataStore => {
    try {
        const saved = localStorage.getItem('custom_subtitles');
        return saved ? JSON.parse(saved) : {};
    } catch {
        return {};
    }
};

// 사용자 정의 자막 저장
export const saveCustomSubtitles = (mediaId: string, subtitles: SubtitleCue[]): void => {
    const custom = loadCustomSubtitles();
    custom[mediaId] = subtitles;
    localStorage.setItem('custom_subtitles', JSON.stringify(custom));
};

// 자막 데이터 비동기 로딩 함수
export const loadSubtitles = async (mediaId: string): Promise<SubtitleCue[]> => {
    // 시뮬레이션된 네트워크 지연
    await new Promise(resolve => setTimeout(resolve, 100));

    // 1. 사용자 정의 자막 확인
    const customSubtitles = loadCustomSubtitles();
    if (customSubtitles[mediaId]) {
        return customSubtitles[mediaId];
    }

    // 2. 샘플 자막에서 확인 (미디어 ID가 정확히 일치하는 경우만)
    if (sampleSubtitles[mediaId]) {
        return sampleSubtitles[mediaId];
    }

    // 3. 기본 자막 반환하지 않음 (빈 배열 반환)
    // 사용자가 수동으로 자막을 업로드하거나 YouTube 자막을 사용해야 함
    return [];
};

// 모든 사용 가능한 자막 목록
export const getAvailableSubtitles = (): string[] => {
    const custom = loadCustomSubtitles();
    return [...Object.keys(sampleSubtitles), ...Object.keys(custom)];
};

export default loadSubtitles;
