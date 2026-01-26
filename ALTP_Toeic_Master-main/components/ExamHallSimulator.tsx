
import React, { useState, useRef, useEffect } from 'react';
import {
  Play, Pause, MapPin, Clock, Wind, Car, Users,
  Timer, AlertCircle, Sparkles, Upload, RotateCcw,
  ShieldAlert, Activity, ChevronRight, CheckCircle2,
  GraduationCap, MessageSquare, Camera, Scan, HelpCircle,
  Volume2, Info, ArrowRight, Save, Trash2, StopCircle, Mic, MicOff
} from 'lucide-react';
import { extractQuestionFromImage, getTutorResponse } from '../services/api';
import { QuestionData, Message, SavedConversation } from '../types';
import { findAnnouncement, speakAnnouncement, stopAnnouncement } from '../data/examAnnouncements';

// --- Types ---
type ExamStep = 'setup' | 'lc_sim' | 'rc_solve' | 'grading' | 'review';

interface ScheduleItem {
  time: string;
  label: string;
  seconds: number;
}

// --- Helpers ---
const formatTimeSeconds = (totalSeconds: number) => {
  const h = Math.floor(totalSeconds / 3600) % 24;
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

const AnalogueClock: React.FC<{ simulatedSeconds: number }> = ({ simulatedSeconds }) => {
  const minutesAngle = (simulatedSeconds / 60) * 6;
  const hoursAngle = (simulatedSeconds / 3600) * 30 + (minutesAngle / 12);
  const secondsAngle = (simulatedSeconds % 60) * 6;

  return (
    <div className="relative w-48 h-48 rounded-full border-[8px] border-slate-900 bg-white shadow-xl flex items-center justify-center">
      {[12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((n, i) => (
        <span key={n} className="absolute font-black text-slate-200 text-[10px]" style={{ transform: `rotate(${i * 30}deg) translateY(-70px)` }}>
          <span style={{ transform: `rotate(${-i * 30}deg)`, display: 'block' }}>{n}</span>
        </span>
      ))}
      <div className="absolute w-1.5 h-10 bg-slate-900 rounded-full origin-bottom" style={{ transform: `rotate(${hoursAngle}deg) translateY(-20px)` }}></div>
      <div className="absolute w-1 h-16 bg-slate-600 rounded-full origin-bottom" style={{ transform: `rotate(${minutesAngle}deg) translateY(-32px)` }}></div>
      <div className="absolute w-0.5 h-18 bg-red-500 rounded-full origin-bottom" style={{ transform: `rotate(${secondsAngle}deg) translateY(-36px)` }}></div>
      <div className="absolute w-3 h-3 bg-slate-900 rounded-full"></div>
    </div>
  );
};

const ExamHallSimulator: React.FC = () => {
  // --- Simulation State ---
  const [step, setStep] = useState<ExamStep>('setup');
  const [sessionType, setSessionType] = useState<'morning' | 'afternoon'>('morning');
  const [simSeconds, setSimSeconds] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isAudioConfirmed, setIsAudioConfirmed] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState<string | null>(null);
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);
  const [isVoiceAnnouncementEnabled, setIsVoiceAnnouncementEnabled] = useState(true);

  // --- Environment Controls ---
  const [effectIntensity, setEffectIntensity] = useState(40);
  const [noiseLevel, setNoiseLevel] = useState(30);
  const [writingLevel, setWritingLevel] = useState(15);
  const [activePreset, setActivePreset] = useState<string | null>(null);

  // --- AI Tutor State (Review Phase) ---
  const [reviewMessages, setReviewMessages] = useState<Message[]>([]);
  const [isTutorLoading, setIsTutorLoading] = useState(false);
  const [currentReviewQuestion, setCurrentReviewQuestion] = useState<QuestionData | null>(null);
  const [userInput, setUserInput] = useState('');

  // --- Refs ---
  const audioContextRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<AudioBufferSourceNode | null>(null);
  const audioBufferRef = useRef<AudioBuffer | null>(null);
  const timerIntervalRef = useRef<number | null>(null);

  // Audio Component Refs
  const writingGainRef = useRef<GainNode | null>(null);
  const winterGainRef = useRef<GainNode | null>(null);
  const roadsideGainRef = useRef<GainNode | null>(null);
  const nervousGainRef = useRef<GainNode | null>(null); // Added for nervous villain

  // 3D Audio Panner Refs
  const writingPannerRef = useRef<PannerNode | null>(null);
  const winterPannerRef = useRef<PannerNode | null>(null);
  const roadsidePannerRef = useRef<PannerNode | null>(null);
  const nervousPannerRef = useRef<PannerNode | null>(null);

  const reverbNodeRef = useRef<ConvolverNode | null>(null);
  const dryGainRef = useRef<GainNode | null>(null);
  const wetGainRef = useRef<GainNode | null>(null);
  const reverbSendGainRef = useRef<GainNode | null>(null); // LC 음원용 리버브 센드
  const bgNoiseGainRef = useRef<GainNode | null>(null);
  const bgNoiseSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const previewSourceRef = useRef<AudioBufferSourceNode | null>(null);

  // --- Schedule Setup ---
  const morningSchedule: ScheduleItem[] = [
    { time: "09:20", label: "입실 완료", seconds: 9 * 3600 + 20 * 60 },
    { time: "09:50", label: "OT 시작", seconds: 9 * 3600 + 50 * 60 },
    { time: "10:05", label: "문제지 배부 및 파본 확인", seconds: 10 * 3600 + 5 * 60 },
    { time: "10:10", label: "LC 시작", seconds: 10 * 3600 + 10 * 60 },
    { time: "10:55", label: "RC 시작", seconds: 10 * 3600 + 55 * 60 },
    { time: "12:10", label: "시험 종료", seconds: 12 * 3600 + 10 * 60 },
  ];

  const afternoonSchedule: ScheduleItem[] = [
    { time: "14:20", label: "입실 완료", seconds: 14 * 3600 + 20 * 60 },
    { time: "14:50", label: "OT 시작", seconds: 14 * 3600 + 50 * 60 },
    { time: "15:05", label: "문제지 배부 및 파본 확인", seconds: 15 * 3600 + 5 * 60 },
    { time: "15:10", label: "LC 시작", seconds: 15 * 3600 + 10 * 60 },
    { time: "15:55", label: "RC 시작", seconds: 15 * 3600 + 55 * 60 },
    { time: "17:10", label: "시험 종료", seconds: 17 * 3600 + 10 * 60 },
  ];

  const currentSchedule = sessionType === 'morning' ? morningSchedule : afternoonSchedule;

  const updateReverbImpulse = () => {
    if (!reverbNodeRef.current || !audioContextRef.current) return;
    const ctx = audioContextRef.current;

    // 잔향 길이: effectIntensity에 따라 1.5초 ~ 4초
    const reverbTime = 1.5 + (effectIntensity / 100) * 2.5;
    const length = Math.floor(ctx.sampleRate * reverbTime);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);

    // Decay 계수: effectIntensity가 높을수록 느리게 감쇠 (더 긴 잔향)
    // decay가 낮을수록 잔향이 오래 지속됨
    const decay = Math.max(0.5, (100 - effectIntensity) / 25);

    for (let i = 0; i < 2; i++) {
      const channelData = impulse.getChannelData(i);
      for (let j = 0; j < length; j++) {
        // 초기 반사음 시뮬레이션 (처음 50ms에 강한 반사)
        const earlyReflection = j < ctx.sampleRate * 0.05 ? 1.2 : 1.0;
        // 지수 감쇠 + 랜덤 노이즈로 자연스러운 잔향
        const amplitude = Math.pow(1 - j / length, decay) * earlyReflection;
        // 스테레오 채널 간 약간의 차이로 공간감 부여
        const stereoOffset = i === 0 ? 1.0 : 0.95;
        channelData[j] = (Math.random() * 2 - 1) * amplitude * stereoOffset;
      }
    }
    reverbNodeRef.current.buffer = impulse;
    console.log(`[Reverb] Updated impulse: intensity=${effectIntensity}%, reverbTime=${reverbTime.toFixed(1)}s, decay=${decay.toFixed(2)}`);
  };

  // --- Audio Engine ---
  const initAudio = async () => {
    if (!audioContextRef.current) {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      audioContextRef.current = ctx;

      // 1. Reverb & Mix
      reverbNodeRef.current = ctx.createConvolver();
      dryGainRef.current = ctx.createGain();
      wetGainRef.current = ctx.createGain();
      reverbSendGainRef.current = ctx.createGain(); // LC 음원 리버브 센드 게인

      // 리버브 체인: Source -> reverbSendGain -> Convolver -> wetGain -> destination
      reverbSendGainRef.current.connect(reverbNodeRef.current);
      reverbNodeRef.current.connect(wetGainRef.current);
      dryGainRef.current.connect(ctx.destination);
      wetGainRef.current.connect(ctx.destination);

      // 초기 게인 설정
      reverbSendGainRef.current.gain.value = 1.0;
      wetGainRef.current.gain.value = 0.5; // 기본 리버브 믹스
      dryGainRef.current.gain.value = 1.0;

      updateReverbImpulse();

      // Helper to create 3D source
      const createSource = (bufferGen: () => AudioBuffer, x: number, y: number, z: number) => {
        const source = ctx.createBufferSource();
        source.buffer = bufferGen();
        source.loop = true;

        const panner = ctx.createPanner();
        panner.panningModel = 'HRTF';
        panner.distanceModel = 'linear';
        panner.positionX.value = x;
        panner.positionY.value = y;
        panner.positionZ.value = z;

        const gain = ctx.createGain();
        gain.gain.value = 0;

        source.connect(panner);
        panner.connect(gain);
        gain.connect(ctx.destination); // Direct output (dry)
        gain.connect(reverbNodeRef.current!); // Reverb send

        source.start();
        return { source, panner, gain };
      };

      // 2. Realistic Marking/Writing (Left-Front)
      const wBufGen = () => {
        const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < buf.length; i++) {
          if (Math.random() > 0.9995) { // Frequent small scratches
            const len = Math.floor(Math.random() * 500);
            for (let j = 0; j < len && i + j < buf.length; j++) data[i + j] = (Math.random() * 2 - 1) * 0.5;
          }
        }
        return buf;
      };
      const wObj = createSource(wBufGen, -2, 0, 1);
      writingPannerRef.current = wObj.panner;
      writingGainRef.current = wObj.gain;

      // 3. Winter Coughing (Right-Back)
      const cBufGen = () => {
        const buf = ctx.createBuffer(1, ctx.sampleRate * 5, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < buf.length; i++) {
          if (Math.random() > 0.9999) { // Rare coughs
            const len = 3000;
            for (let j = 0; j < len && i + j < buf.length; j++) data[i + j] = (Math.random() * 2 - 1) * Math.exp(-j / 500);
          }
        }
        return buf;
      };
      const cObj = createSource(cBufGen, 3, 0, -2);
      winterPannerRef.current = cObj.panner;
      winterGainRef.current = cObj.gain;

      // 4. Roadside (Far Right Window)
      const rBufGen = () => {
        const buf = ctx.createBuffer(1, ctx.sampleRate * 5, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < buf.length; i++) data[i] = (Math.random() * 0.1); // Low rumble
        return buf;
      };
      const rObj = createSource(rBufGen, 10, 0, 0);
      roadsidePannerRef.current = rObj.panner;
      roadsideGainRef.current = rObj.gain;

      // 5. Nervous Villain (Moving/Fidgeting)
      const nBufGen = () => {
        const buf = ctx.createBuffer(1, ctx.sampleRate * 1, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < buf.length; i++) {
          if (i % 5000 < 50) data[i] = (Math.random() * 2 - 1) * 0.8; // Tapping
        }
        return buf;
      };
      const nObj = createSource(nBufGen, 0, -1, 1); // Starts front-center
      nervousPannerRef.current = nObj.panner;
      nervousGainRef.current = nObj.gain;


      // 6. General Background Noise (Omni-present)
      bgNoiseGainRef.current = ctx.createGain();
      const bgFilter = ctx.createBiquadFilter();
      bgFilter.type = 'lowpass';
      bgFilter.frequency.value = 600;
      bgFilter.connect(bgNoiseGainRef.current);
      bgNoiseGainRef.current.connect(ctx.destination);

      const bgBuf = ctx.createBuffer(2, ctx.sampleRate * 4, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const bgData = bgBuf.getChannelData(ch);
        for (let i = 0; i < bgBuf.length; i++) bgData[i] = (Math.random() * 2 - 1) * 0.05;
      }
      const bgSrc = ctx.createBufferSource();
      bgSrc.buffer = bgBuf;
      bgSrc.loop = true;
      bgSrc.connect(bgFilter);
      bgSrc.start();
      bgNoiseSourceRef.current = bgSrc;
    }
    if (audioContextRef.current.state === 'suspended') await audioContextRef.current.resume();
  };

  // effectIntensity 변경 시 리버브 임펄스 업데이트
  useEffect(() => {
    if (audioContextRef.current && reverbNodeRef.current) {
      updateReverbImpulse();
    }
  }, [effectIntensity]);

  useEffect(() => {
    if (!audioContextRef.current) return;
    const ctx = audioContextRef.current;
    const isActuallyPlaying = isPlaying && (step === 'lc_sim' || step === 'rc_solve');

    // Adjust levels based on controls and active preset
    writingGainRef.current?.gain.setTargetAtTime(isActuallyPlaying ? (writingLevel / 100) * 0.6 : 0, ctx.currentTime, 0.5);
    winterGainRef.current?.gain.setTargetAtTime(isActuallyPlaying && activePreset === 'winter' ? 0.6 : 0, ctx.currentTime, 0.5);
    roadsideGainRef.current?.gain.setTargetAtTime(isActuallyPlaying && activePreset === 'roadside' ? 0.6 : 0, ctx.currentTime, 0.5);
    nervousGainRef.current?.gain.setTargetAtTime(isActuallyPlaying && activePreset === 'nervous' ? 0.8 : 0, ctx.currentTime, 0.5);

    bgNoiseGainRef.current?.gain.setTargetAtTime(isActuallyPlaying ? (noiseLevel / 100) * 0.4 : 0, ctx.currentTime, 0.5);

    // 잔향 Wet/Dry 믹스 개선: effectIntensity에 따라 0.3 ~ 1.2 범위로 조절
    // 높은 강도에서 더 뚜렷한 잔향 효과
    const wetLevel = isActuallyPlaying ? 0.3 + (effectIntensity / 100) * 0.9 : 0;
    const dryLevel = isActuallyPlaying ? 1.0 - (effectIntensity / 100) * 0.3 : 0; // Dry는 약간 줄여서 Wet 비중 증가

    wetGainRef.current?.gain.setTargetAtTime(wetLevel, ctx.currentTime, 0.3);
    dryGainRef.current?.gain.setTargetAtTime(dryLevel, ctx.currentTime, 0.1);

    // 리버브 센드 게인도 조절 (더 많은 신호를 리버브로)
    reverbSendGainRef.current?.gain.setTargetAtTime(isActuallyPlaying ? 0.8 + (effectIntensity / 100) * 0.4 : 0, ctx.currentTime, 0.3);

    // Dynamic 3D positioning for Nervous Villain (Fidgeting effect)
    if (isActuallyPlaying && activePreset === 'nervous' && nervousPannerRef.current) {
      // Simple oscillation to simulate movement
      const time = ctx.currentTime;
      nervousPannerRef.current.positionX.value = Math.sin(time) * 1.5; // Moving left/right
    }

  }, [isPlaying, step, writingLevel, activePreset, effectIntensity, noiseLevel, simSeconds]); // Added simSeconds to trigger updates for nervous panner

  // --- Exam Logic ---
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Stop any current preview
    stopPreview();

    setFileName(file.name);
    setIsAudioConfirmed(false); // Reset confirmation for new file

    try {
      const arrayBuffer = await file.arrayBuffer();
      // Initialize audio context for decoding
      await initAudio();
      const ctx = audioContextRef.current!;
      const buffer = await ctx.decodeAudioData(arrayBuffer);
      audioBufferRef.current = buffer;
    } catch (error) {
      console.error('Audio decode error:', error);
      alert('오디오 파일을 읽을 수 없습니다. 올바른 오디오 파일인지 확인해주세요.');
      setFileName(null);
    }
  };

  // Start LC audio playback with proper audio graph connection
  const startLCAudio = () => {
    if (!audioBufferRef.current || !audioContextRef.current) return;

    const ctx = audioContextRef.current;

    // Clean up previous source if any
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.stop();
        sourceNodeRef.current.disconnect();
      } catch (e) { }
    }

    // Create new source and connect to audio graph
    const source = ctx.createBufferSource();
    source.buffer = audioBufferRef.current;

    // Connect to both dry and reverb paths for LC audio
    // Dry path: 직접 출력 (선명한 음성)
    if (dryGainRef.current) {
      source.connect(dryGainRef.current);
    }
    // Wet path: 리버브 센드를 통해 잔향 추가 (고사장 울림)
    if (reverbSendGainRef.current) {
      source.connect(reverbSendGainRef.current);
      console.log('[LC Audio] Connected to reverb send gain for hall reverb effect');
    } else if (reverbNodeRef.current) {
      // Fallback: reverbSendGain이 없으면 직접 연결
      source.connect(reverbNodeRef.current);
    }

    source.onended = () => {
      setStep('rc_solve');
      const rcStartMessage = "LC가 종료되었습니다. RC 시험을 시작합니다.";
      setAnnouncement(rcStartMessage);

      // 음성 안내 재생 (활성화된 경우)
      if (isVoiceAnnouncementEnabled) {
        speakAnnouncement({
          id: 'rc-start-transition',
          triggerLabel: 'RC 시작',
          text: '듣기 평가가 종료되었습니다. 지금부터 읽기 평가 시간입니다. 75분 안에 100문제를 풀어주십시오.',
          style: 'authoritative',
          rate: 0.95,
          pitch: 0.95,
        });
      }
    };

    source.start(0);
    sourceNodeRef.current = source;
  };

  // Preview/Test audio playback
  const togglePreview = async () => {
    if (!audioBufferRef.current) return;

    await initAudio();
    const ctx = audioContextRef.current!;

    if (isPreviewPlaying) {
      // Stop preview
      if (previewSourceRef.current) {
        try {
          previewSourceRef.current.stop();
          previewSourceRef.current.disconnect();
        } catch (e) { }
        previewSourceRef.current = null;
      }
      setIsPreviewPlaying(false);
    } else {
      // Start preview
      const source = ctx.createBufferSource();
      source.buffer = audioBufferRef.current;
      source.connect(ctx.destination);

      source.onended = () => {
        setIsPreviewPlaying(false);
        previewSourceRef.current = null;
      };

      source.start(0);
      previewSourceRef.current = source;
      setIsPreviewPlaying(true);
    }
  };

  // Stop preview when leaving setup or starting simulation
  const stopPreview = () => {
    if (previewSourceRef.current) {
      try {
        previewSourceRef.current.stop();
        previewSourceRef.current.disconnect();
      } catch (e) { }
      previewSourceRef.current = null;
    }
    setIsPreviewPlaying(false);
  };

  const startSimulation = (startSeconds: number) => {
    stopPreview(); // Stop any preview before starting simulation
    setSimSeconds(startSeconds);
    setStep('lc_sim');
    setIsPlaying(true);
    initAudio();
  };

  useEffect(() => {
    if (isPlaying) {
      timerIntervalRef.current = window.setInterval(() => {
        setSimSeconds(prev => {
          const next = prev + 1;
          const matched = currentSchedule.find(s => s.seconds === next);
          if (matched) {
            // 안내 메시지 설정
            if (matched.label === "시험 종료") {
              setIsPlaying(false);
              setStep('grading');
            }
            setAnnouncement(`${matched.label} 시간입니다.`);

            // 음성 안내 재생
            if (isVoiceAnnouncementEnabled) {
              const announcementData = findAnnouncement(matched.label, sessionType === 'afternoon');
              if (announcementData) {
                // 음성 안내 종료 후 LC 음원 재생 (playLCAfter가 true인 경우)
                speakAnnouncement(announcementData, () => {
                  if (announcementData.playLCAfter) {
                    startLCAudio();
                  }
                });
              }
            } else {
              // 음성 안내 비활성화 시 LC 시작 레이블에서 바로 음원 재생
              if (matched.label === "LC 시작") {
                startLCAudio();
              }
            }
          }
          return next;
        });
      }, 1000);
    } else {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    }
    return () => {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
      stopAnnouncement(); // 컴포넌트 언마운트 시 음성 중지
    };
  }, [isPlaying, sessionType, currentSchedule, isVoiceAnnouncementEnabled]);

  // AI Tutor Review Logic
  const handleImageOCR = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsTutorLoading(true);
    try {
      const reader = new FileReader();
      reader.onloadend = async () => {
        const base64 = (reader.result as string).split(',')[1];
        const result = await extractQuestionFromImage(base64);
        if (result.questions.length > 0) {
          setCurrentReviewQuestion(result.questions[0]);
          setReviewMessages([{
            role: 'assistant',
            content: `[문제 분석 완료] 문제 ${result.questions[0].questionNumber || 1}번에 대해 어떤 점이 궁금하신가요? 틀린 이유나 헷갈렸던 청취 지점을 말씀해 주세요.`
          }]);
        }
      };
      reader.readAsDataURL(file);
    } finally { setIsTutorLoading(false); }
  };

  const sendTutorMessage = async () => {
    if (!userInput.trim() || !currentReviewQuestion) return;
    const newMsg: Message = { role: 'user', content: userInput };
    const history = [...reviewMessages, newMsg];
    setReviewMessages(history);
    setUserInput('');
    setIsTutorLoading(true);
    try {
      const res = await getTutorResponse(history, currentReviewQuestion, "당신은 실시간 고사장 시뮬레이터 전용 오답 분석 튜터입니다. 청취 시의 심리적 함정과 발음 주의점을 중심으로 설명하세요.");
      setReviewMessages(prev => [...prev, { role: 'assistant', content: res }]);
    } finally { setIsTutorLoading(false); }
  };

  const applyPreset = (id: string) => {
    setActivePreset(prev => prev === id ? null : id); // Toggle preset
    if (id === 'rural') { setEffectIntensity(80); setNoiseLevel(20); setWritingLevel(15); }
    if (id === 'winter') { setEffectIntensity(35); setNoiseLevel(50); setWritingLevel(40); }
    if (id === 'roadside') { setEffectIntensity(25); setNoiseLevel(70); setWritingLevel(30); }
    if (id === 'nervous') { setEffectIntensity(15); setNoiseLevel(25); setWritingLevel(95); }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-8 animate-fadeIn">
      {/* --- Step 1: Setup --- */}
      {step === 'setup' && (
        <div className="grid lg:grid-cols-2 gap-10">
          <div className="bg-white rounded-[3rem] p-10 shadow-xl border border-slate-100 flex flex-col justify-between">
            <div className="space-y-8">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 bg-indigo-600 rounded-2xl flex items-center justify-center shadow-lg"><Upload className="text-white w-7 h-7" /></div>
                <div>
                  <h2 className="text-3xl font-black text-slate-800 tracking-tighter">LC 음원 업로드</h2>
                  <p className="text-slate-400 font-bold text-xs mt-1">High-Fidelity 실전 환경 구축</p>
                </div>
              </div>

              <div className="p-10 bg-slate-50 rounded-[3rem] border-2 border-dashed border-slate-200 text-center space-y-5">
                {fileName ? (
                  // Audio uploaded - show playable icon
                  <button
                    onClick={togglePreview}
                    className={`w-20 h-20 rounded-2xl flex items-center justify-center mx-auto shadow-lg transition-all active:scale-95 ${isPreviewPlaying
                      ? 'bg-amber-500 text-white animate-pulse shadow-amber-200'
                      : 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-indigo-200'
                      }`}
                  >
                    {isPreviewPlaying ? (
                      <StopCircle className="w-10 h-10" />
                    ) : (
                      <Play className="w-10 h-10 ml-1" />
                    )}
                  </button>
                ) : (
                  // No audio - show static icon
                  <div className="w-16 h-16 bg-white rounded-2xl flex items-center justify-center mx-auto shadow-sm">
                    <Volume2 className="w-8 h-8 text-indigo-500" />
                  </div>
                )}
                <p className="text-slate-600 font-bold leading-relaxed">
                  {fileName
                    ? (isPreviewPlaying ? '재생 중... 클릭하여 정지' : '클릭하여 음원 미리듣기')
                    : '시험에 사용할 LC 음원 파일을 업로드하세요.'
                  }
                </p>
                <label className="inline-flex px-10 py-4 bg-white border border-slate-200 rounded-2xl font-black text-sm cursor-pointer hover:bg-indigo-50 hover:border-indigo-300 transition-all shadow-sm">
                  {fileName ? '다른 파일 선택' : '파일 탐색기 열기'} <input type="file" accept="audio/*" className="hidden" onChange={handleFileUpload} />
                </label>
                {fileName && (
                  <div className="text-indigo-600 font-black text-xs flex items-center justify-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5" /> {fileName}
                  </div>
                )}
              </div>

              {fileName && !isAudioConfirmed && (
                <div className="p-6 bg-amber-50 rounded-[2rem] border border-amber-100 flex items-start gap-4 animate-pop">
                  <AlertCircle className="w-6 h-6 text-amber-500 shrink-0" />
                  <div className="space-y-2">
                    <p className="text-sm font-bold text-amber-800">이 음원이 실제 토익 듣기 평가용 음원이 맞습니까?</p>
                    <button onClick={() => setIsAudioConfirmed(true)} className="px-6 py-2.5 bg-amber-500 text-white rounded-xl text-xs font-black shadow-md hover:bg-amber-600 transition-all active:scale-95">예, 확인했습니다</button>
                  </div>
                </div>
              )}
            </div>

            <div className="mt-12 space-y-8">
              <div className="flex bg-slate-100 p-1.5 rounded-2xl gap-2 w-fit">
                <button onClick={() => setSessionType('morning')} className={`px-8 py-3 rounded-xl text-xs font-black transition-all ${sessionType === 'morning' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-400'}`}>오전 시험</button>
                <button onClick={() => setSessionType('afternoon')} className={`px-8 py-3 rounded-xl text-xs font-black transition-all ${sessionType === 'afternoon' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-400'}`}>오후 시험</button>
              </div>

              <div className="space-y-4">
                <h4 className="text-[11px] font-black text-slate-400 uppercase tracking-widest px-2 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-indigo-500" /> 시작 지점 설정 (일정 클릭)
                </h4>
                <div className="grid gap-2">
                  {currentSchedule.map((s, i) => (
                    <button key={i} onClick={() => startSimulation(s.seconds)} disabled={!isAudioConfirmed} className="group p-5 bg-white border border-slate-100 rounded-2xl flex items-center justify-between hover:border-indigo-600 hover:shadow-xl transition-all disabled:opacity-30 disabled:cursor-not-allowed">
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 bg-slate-50 rounded-xl flex items-center justify-center font-black text-xs group-hover:bg-indigo-600 group-hover:text-white transition-colors">{s.time}</div>
                        <span className="font-bold text-slate-700 tracking-tight">{s.label}</span>
                      </div>
                      <ChevronRight className="w-5 h-5 text-slate-200 group-hover:text-indigo-600 transition-all group-hover:translate-x-1" />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="bg-slate-900 rounded-[3rem] p-12 text-white space-y-12 shadow-2xl relative overflow-hidden">
            <div className="absolute top-0 right-0 p-12 opacity-10"><ShieldAlert className="w-40 h-40" /></div>
            <div className="flex items-center gap-4 relative z-10">
              <div className="w-14 h-14 bg-indigo-500 rounded-2xl flex items-center justify-center shadow-lg shadow-indigo-500/30"><Activity className="w-8 h-8" /></div>
              <h3 className="text-2xl font-black tracking-tighter">인지 부하 제어 알고리즘</h3>
            </div>

            <div className="space-y-10 relative z-10">
              <div className="grid gap-6">
                <div className="space-y-3">
                  <div className="flex justify-between text-[10px] font-black uppercase tracking-widest text-indigo-300">
                    <label>고사장 잔향 (Reverb Intensity)</label>
                    <span>{effectIntensity}%</span>
                  </div>
                  <input type="range" min="0" max="100" value={effectIntensity} onChange={(e) => setEffectIntensity(parseInt(e.target.value))} className="w-full h-1.5 bg-white/10 rounded-full appearance-none accent-indigo-400 cursor-pointer" />
                  <p className="text-[9px] text-slate-500 italic">높을수록 넓은 공간감 (지방 강당 등)</p>
                </div>
                <div className="space-y-3">
                  <div className="flex justify-between text-[10px] font-black uppercase tracking-widest text-amber-300">
                    <label>배경 소음 (Background Noise)</label>
                    <span>{noiseLevel}%</span>
                  </div>
                  <input type="range" min="0" max="100" value={noiseLevel} onChange={(e) => setNoiseLevel(parseInt(e.target.value))} className="w-full h-1.5 bg-white/10 rounded-full appearance-none accent-amber-400 cursor-pointer" />
                  <p className="text-[9px] text-slate-500 italic">환기 소리, 웅성거림 등 전반적 소음</p>
                </div>
                <div className="space-y-3">
                  <div className="flex justify-between text-[10px] font-black uppercase tracking-widest text-emerald-300">
                    <label>주변 필기/마킹 소음 (Writing Scritch)</label>
                    <span>{writingLevel}%</span>
                  </div>
                  <input type="range" min="0" max="100" value={writingLevel} onChange={(e) => setWritingLevel(parseInt(e.target.value))} className="w-full h-1.5 bg-white/10 rounded-full appearance-none accent-emerald-400 cursor-pointer" />
                  <p className="text-[9px] text-slate-500 italic">연필 긁는 소리, OMR 마킹 등</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                {[
                  { id: 'rural', label: 'Rural School', icon: <Wind />, desc: '지방 고사장 / 높은 잔향' },
                  { id: 'winter', label: 'Winter Cold', icon: <Users />, desc: '겨울 수험장 / 기침 소음' },
                  { id: 'roadside', label: 'Roadside Hub', icon: <Car />, desc: '도심 고사장 / 도로 소음' },
                  { id: 'nervous', label: 'Nervous Villain', icon: <Activity />, desc: '필기 및 다리 떨기 빌런' },
                ].map(p => (
                  <button key={p.id} onClick={() => applyPreset(p.id)} className={`p-6 rounded-[2rem] border-2 text-left space-y-3 transition-all ${activePreset === p.id ? 'bg-indigo-600 border-white shadow-xl scale-[1.02]' : 'bg-white/5 border-transparent hover:bg-white/10'}`}>
                    <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${activePreset === p.id ? 'bg-white text-indigo-600' : 'bg-white/10 text-white'}`}>{p.icon}</div>
                    <div>
                      <div className="font-black text-sm">{p.label}</div>
                      <div className="text-[10px] opacity-50 font-bold">{p.desc}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* 음성 안내 토글 */}
            <div className="p-6 bg-white/5 rounded-[2rem] border border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${isVoiceAnnouncementEnabled ? 'bg-emerald-500 text-white' : 'bg-white/10 text-slate-400'}`}>
                  {isVoiceAnnouncementEnabled ? <Mic className="w-6 h-6" /> : <MicOff className="w-6 h-6" />}
                </div>
                <div>
                  <div className="font-black text-sm">음성 안내 방송</div>
                  <div className="text-[10px] opacity-50 font-bold">시험 일정에 맞춰 TTS 안내</div>
                </div>
              </div>
              <button
                onClick={() => setIsVoiceAnnouncementEnabled(!isVoiceAnnouncementEnabled)}
                className={`px-6 py-2.5 rounded-xl text-xs font-black transition-all ${isVoiceAnnouncementEnabled ? 'bg-emerald-500 text-white' : 'bg-white/10 text-slate-400'}`}
              >
                {isVoiceAnnouncementEnabled ? 'ON' : 'OFF'}
              </button>
            </div>

            <div className="p-8 bg-indigo-500/20 rounded-[2.5rem] border border-indigo-500/30 flex items-start gap-5">
              <Sparkles className="w-6 h-6 text-indigo-400 shrink-0" />
              <p className="text-xs font-bold text-indigo-200 leading-relaxed italic">
                "Desirable Difficulties" - 고의로 조성된 열악한 환경은 실전에서의 인지적 여유(Cognitive Margin)를 확보해 줍니다.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* --- Step 2 & 3: LC/RC Simulation --- */}
      {(step === 'lc_sim' || step === 'rc_solve') && (
        <div className="grid lg:grid-cols-[1fr_380px] gap-10">
          <div className="space-y-8">
            <div className="bg-white p-12 rounded-[4rem] shadow-xl border border-slate-100 flex flex-col items-center gap-12 relative overflow-hidden">
              <div className="absolute top-0 left-0 w-full h-2 bg-slate-100 overflow-hidden">
                <div className="h-full bg-indigo-600 transition-all duration-1000" style={{ width: `${(simSeconds % 3600) / 3600 * 100}%` }}></div>
              </div>
              <AnalogueClock simulatedSeconds={simSeconds} />
              <div className="text-center space-y-2">
                <div className="text-6xl font-mono font-black text-slate-900 tracking-tighter tabular-nums">{formatTimeSeconds(simSeconds)}</div>
                <div className="flex items-center justify-center gap-2">
                  <div className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse"></div>
                  <p className="text-slate-400 font-black uppercase tracking-widest text-[11px]">{step === 'lc_sim' ? 'LC EVALUATION PHASE' : 'RC EVALUATION PHASE'}</p>
                </div>
              </div>

              <div className="flex gap-5">
                <button onClick={() => setIsPlaying(!isPlaying)} className={`w-24 h-24 rounded-[2.5rem] flex items-center justify-center transition-all shadow-2xl active:scale-90 ${isPlaying ? 'bg-amber-500 text-white shadow-amber-200' : 'bg-indigo-600 text-white shadow-indigo-200'}`}>
                  {isPlaying ? <Pause className="w-12 h-12" /> : <Play className="w-12 h-12 ml-1" />}
                </button>
                <button onClick={() => { setIsPlaying(false); setStep('grading'); }} className="px-12 py-6 bg-slate-900 text-white rounded-[2.5rem] font-black hover:bg-slate-800 active:scale-95 transition-all shadow-xl">시험 종료</button>
              </div>
            </div>


          </div>



          <div className="bg-white p-8 rounded-[3rem] shadow-sm border border-slate-100">
            <div className="flex items-center gap-3 mb-4">
              <ShieldAlert className="w-5 h-5 text-indigo-600" />
              <h4 className="font-black text-slate-800 text-sm">유의 사항</h4>
            </div>
            <p className="text-xs text-slate-500 font-bold leading-relaxed">
              10:05분부터 문제지 파본 확인 및 수험번호 마킹 점검 시간이니 안내에 따르십시오.
            </p>
          </div>
        </div>
      )
      }

      {/* --- Step 4: Grading --- */}
      {
        step === 'grading' && (
          <div className="max-w-2xl mx-auto bg-white p-16 rounded-[4rem] shadow-2xl border border-slate-100 text-center space-y-12 animate-pop">
            <div className="w-28 h-28 bg-emerald-50 text-emerald-600 rounded-[2.5rem] flex items-center justify-center mx-auto shadow-lg shadow-emerald-100"><CheckCircle2 className="w-16 h-16" /></div>
            <div className="space-y-4">
              <h2 className="text-4xl font-black text-slate-800 tracking-tighter">수고하셨습니다!</h2>
              <p className="text-slate-500 font-bold leading-relaxed text-lg">실제 고사장과 동일한 긴장감 속에서 완주하셨습니다.<br />이제 채점 후 틀린 문제를 튜터와 함께 분석해 보세요.</p>
            </div>
            <div className="grid gap-4">
              <button onClick={() => setStep('review')} className="w-full py-6 bg-indigo-600 text-white rounded-[2rem] font-black text-xl hover:bg-indigo-700 hover:-translate-y-1 transition-all shadow-xl shadow-indigo-100 active:scale-95">심층 오답 분석 (AI 튜터)</button>
              <button onClick={() => setStep('setup')} className="w-full py-5 bg-slate-50 text-slate-500 rounded-[2rem] font-black hover:bg-slate-100 transition-all active:scale-95">시뮬레이션 종료</button>
            </div>
          </div>
        )
      }

      {/* --- Step 5: Review Phase --- */}
      {
        step === 'review' && (
          <div className="max-w-6xl mx-auto grid lg:grid-cols-[1.3fr_0.7fr] gap-10 h-[750px] animate-fadeIn">
            <div className="bg-white rounded-[3rem] shadow-xl border border-slate-100 overflow-hidden flex flex-col">
              <div className="bg-slate-900 p-8 flex justify-between items-center">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-indigo-500 rounded-2xl flex items-center justify-center shadow-lg"><GraduationCap className="text-white w-7 h-7" /></div>
                  <div>
                    <h3 className="font-black text-white text-lg tracking-tight">AI 1:1 청취 오답 코칭</h3>
                    <div className="text-[10px] text-indigo-300 font-black uppercase tracking-widest mt-0.5">listening strategy mode</div>
                  </div>
                </div>
                <button onClick={() => setStep('setup')} className="text-xs font-black text-slate-400 hover:text-white transition-colors flex items-center gap-2 px-5 py-2.5 bg-white/5 rounded-xl border border-white/10"><RotateCcw className="w-3.5 h-3.5" /> 시뮬레이션 초기화</button>
              </div>

              <div className="flex-1 overflow-y-auto p-10 space-y-8 bg-slate-50/30">
                {reviewMessages.map((m, i) => (
                  <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[85%] p-6 rounded-3xl shadow-sm text-sm md:text-base font-bold leading-relaxed ${m.role === 'user' ? 'bg-indigo-600 text-white rounded-tr-none shadow-indigo-100' : 'bg-white border border-slate-200 text-slate-700 rounded-tl-none'}`}>
                      <div className="whitespace-pre-wrap">{m.content}</div>
                    </div>
                  </div>
                ))}
                {isTutorLoading && (
                  <div className="p-6 bg-white rounded-3xl border border-slate-100 w-fit flex gap-2 shadow-sm">
                    <div className="w-2 h-2 bg-indigo-600 rounded-full animate-bounce"></div>
                    <div className="w-2 h-2 bg-indigo-600 rounded-full animate-bounce [animation-delay:-0.15s]"></div>
                    <div className="w-2 h-2 bg-indigo-600 rounded-full animate-bounce [animation-delay:-0.3s]"></div>
                  </div>
                )}
              </div>

              <div className="p-10 bg-white border-t border-slate-100 flex gap-4 shadow-[0_-10px_40px_rgba(0,0,0,0.02)]">
                <input
                  type="text"
                  value={userInput}
                  onChange={e => setUserInput(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && sendTutorMessage()}
                  placeholder="어떤 문장이 안 들렸나요? 혹은 왜 헷갈렸는지 물어보세요..."
                  className="flex-1 bg-slate-50 p-5 rounded-[2rem] outline-none font-bold text-slate-700 border-2 border-transparent focus:border-indigo-600/20 focus:bg-white transition-all"
                />
                <button onClick={sendTutorMessage} className="bg-indigo-600 text-white px-10 py-5 rounded-[2rem] font-black shadow-xl shadow-indigo-200 hover:bg-indigo-700 active:scale-95 transition-all">질문 전송</button>
              </div>
            </div>

            <div className="space-y-6">
              <div className="bg-white p-10 rounded-[3rem] shadow-xl border border-slate-100 space-y-8">
                <div className="flex items-center gap-3">
                  <HelpCircle className="w-5 h-5 text-indigo-600" />
                  <h3 className="text-sm font-black text-slate-800 uppercase tracking-widest">분석 대상 문제 인식</h3>
                </div>

                <label className="w-full h-48 bg-slate-50 rounded-[3rem] border-2 border-dashed border-slate-200 flex flex-col items-center justify-center cursor-pointer hover:bg-indigo-50 hover:border-indigo-300 transition-all group p-6 text-center">
                  <div className="w-14 h-14 bg-white rounded-2xl flex items-center justify-center mb-4 shadow-sm group-hover:scale-110 transition-transform">
                    <Camera className="w-7 h-7 text-slate-300 group-hover:text-indigo-600" />
                  </div>
                  <p className="text-[11px] font-black text-slate-400 uppercase tracking-widest group-hover:text-indigo-600">틀린 문제 촬영 / 이미지 업로드</p>
                  <input type="file" className="hidden" onChange={handleImageOCR} />
                </label>

                {currentReviewQuestion && (
                  <div className="p-6 bg-indigo-50 rounded-[2.5rem] border border-indigo-100 animate-pop space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="text-[10px] font-black text-indigo-600 uppercase tracking-widest">CURRENT FOCUS</div>
                      <span className="px-2 py-0.5 bg-indigo-600 text-white text-[9px] font-black rounded-md uppercase">Part {currentReviewQuestion.part}</span>
                    </div>
                    <div className="text-sm font-bold text-slate-800 leading-relaxed italic line-clamp-3">"{currentReviewQuestion.text}"</div>
                  </div>
                )}
              </div>

              <div className="bg-slate-900 p-8 rounded-[3rem] text-white space-y-4">
                <div className="flex items-center gap-3 mb-2">
                  <Activity className="w-5 h-5 text-indigo-400" />
                  <h4 className="text-xs font-black uppercase tracking-widest">청취 오답 분석 규칙</h4>
                </div>
                <ul className="space-y-3 text-[11px] font-bold text-slate-400 leading-relaxed">
                  <li className="flex gap-2"><div className="w-1 h-1 bg-indigo-400 rounded-full mt-1.5"></div>음원 상의 혼동 유발 함정(Trap) 분석</li>
                  <li className="flex gap-2"><div className="w-1 h-1 bg-indigo-400 rounded-full mt-1.5"></div>한국인 기준 고난도 발음(연음/축약) 집중</li>
                  <li className="flex gap-2"><div className="w-1 h-1 bg-indigo-400 rounded-full mt-1.5"></div>심리적 원인 및 정답 단서 논리 도출</li>
                </ul>
              </div>
            </div>
          </div>
        )
      }
    </div >
  );
};

export default ExamHallSimulator;
