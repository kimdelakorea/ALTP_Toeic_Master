// 고사장 안내 방송 데이터
// Web Speech API를 사용하여 실감나는 음성 안내 제공

export interface AnnouncementData {
    id: string;
    triggerLabel: string; // 스케줄 label과 매칭
    text: string; // 안내 방송 내용
    style: 'formal' | 'authoritative' | 'chime';
    rate?: number; // 말하기 속도 (0.1 ~ 2.0, default: 1.0)
    pitch?: number; // 음높이 (0 ~ 2, default: 1.0)
    delay?: number; // 재생 전 딜레이 (ms)
    playLCAfter?: boolean; // 안내 후 LC 음원 재생 여부
}

// 오전 시험 안내 방송
export const morningAnnouncements: AnnouncementData[] = [
    {
        id: 'entry-complete',
        triggerLabel: '입실 완료',
        text: '잠시 후 시험이 시작될 예정입니다. 수험생 여러분은 답안지 인적 사항을 다시 한번 확인해 주시기 바랍니다.',
        style: 'formal',
        rate: 0.9,
        pitch: 1.0,
    },
    {
        id: 'ot-start',
        triggerLabel: 'OT 시작',
        text: '지금부터 오리엔테이션을 시작하겠습니다. 핸드폰 및 전자기기를 앞으로 제출해 주십시오. 시험 중 부정행위가 적발될 경우 해당 시험은 무효 처리되며, 향후 2년간 시험 응시가 제한됩니다.',
        style: 'authoritative',
        rate: 0.95,
        pitch: 0.95,
    },
    {
        id: 'paper-distribute',
        triggerLabel: '문제지 배부 및 파본 확인',
        text: '문제지를 배부합니다. 문제지 파본 여부와 수험번호 마킹을 확인해 주십시오. 파본이 있는 수험생은 손을 들어 알려주시기 바랍니다.',
        style: 'formal',
        rate: 0.9,
        pitch: 1.0,
    },
    {
        id: 'lc-start',
        triggerLabel: 'LC 시작',
        text: '지금부터 토익 정기시험을 시작합니다. 듣기 평가입니다. 문제지의 지시에 따라 정답을 마킹해 주십시오.',
        style: 'authoritative',
        rate: 0.9,
        pitch: 0.95,
        playLCAfter: true, // 이 안내 후 LC 음원 재생
    },
    {
        id: 'rc-start',
        triggerLabel: 'RC 시작',
        text: '듣기 평가가 종료되었습니다. 지금부터 읽기 평가 시간입니다. 75분 안에 100문제를 풀어주십시오.',
        style: 'authoritative',
        rate: 0.95,
        pitch: 0.95,
    },
    {
        id: 'exam-end',
        triggerLabel: '시험 종료',
        text: '시험이 종료 되었습니다. 모든 필기도구를 내려놓으시고 답안지를 엎어 주십시오. 감독관의 지시가 있을 때까지 자리에서 일어나지 마십시오.',
        style: 'authoritative',
        rate: 0.85,
        pitch: 0.9,
    },
];

// 오후 시험 안내 방송 (오전과 동일한 내용)
export const afternoonAnnouncements: AnnouncementData[] = morningAnnouncements.map(a => ({
    ...a,
    id: `afternoon-${a.id}`,
}));

// Web Speech API를 사용한 음성 합성 함수
export const speakAnnouncement = (
    announcement: AnnouncementData,
    onEnd?: () => void
): SpeechSynthesisUtterance | null => {
    if (!('speechSynthesis' in window)) {
        console.warn('Web Speech API not supported');
        onEnd?.();
        return null;
    }

    const utterance = new SpeechSynthesisUtterance(announcement.text);

    // 한국어 음성 설정
    const voices = speechSynthesis.getVoices();
    const koreanVoice = voices.find(v => v.lang.startsWith('ko')) || voices[0];
    if (koreanVoice) {
        utterance.voice = koreanVoice;
    }

    utterance.lang = 'ko-KR';
    utterance.rate = announcement.rate || 1.0;
    utterance.pitch = announcement.pitch || 1.0;
    utterance.volume = 1.0;

    utterance.onend = () => {
        onEnd?.();
    };

    utterance.onerror = (event) => {
        console.error('Speech synthesis error:', event);
        onEnd?.();
    };

    // 딜레이가 있으면 대기 후 재생
    if (announcement.delay && announcement.delay > 0) {
        setTimeout(() => {
            speechSynthesis.speak(utterance);
        }, announcement.delay);
    } else {
        speechSynthesis.speak(utterance);
    }

    return utterance;
};

// 음성 재생 중지
export const stopAnnouncement = (): void => {
    if ('speechSynthesis' in window) {
        speechSynthesis.cancel();
    }
};

// 안내 방송 찾기 (트리거 레이블로)
export const findAnnouncement = (
    label: string,
    isAfternoon: boolean = false
): AnnouncementData | undefined => {
    const announcements = isAfternoon ? afternoonAnnouncements : morningAnnouncements;
    return announcements.find(a => a.triggerLabel === label);
};

export default {
    morningAnnouncements,
    afternoonAnnouncements,
    speakAnnouncement,
    stopAnnouncement,
    findAnnouncement,
};
