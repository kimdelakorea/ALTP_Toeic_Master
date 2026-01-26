
import React, { useState, useRef, useEffect } from 'react';
import {
  Play, Pause, MapPin, Clock, Wind, Car, Users,
  Timer, AlertCircle, Sparkles, Upload, RotateCcw,
  ShieldAlert, Activity, ChevronRight, CheckCircle2, Check,
  GraduationCap, MessageSquare, Camera, Scan, HelpCircle,
  Volume2, Info, ArrowRight, Save, Trash2, StopCircle, Mic, MicOff, BookOpen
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
      {/* 시계 숫자 */}
      {[12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((n, i) => (
        <span
          key={n}
          className="absolute font-black text-slate-300 text-[11px]"
          style={{
            transform: `rotate(${i * 30}deg) translateY(-70px)`,
            transformOrigin: 'center center'
          }}
        >
          <span style={{ transform: `rotate(${-i * 30}deg)`, display: 'block' }}>{n}</span>
        </span>
      ))}

      {/* 시침 (Hour hand) - 짧고 두꺼움 */}
      <div
        className="absolute bg-slate-900 rounded-full"
        style={{
          width: '6px',
          height: '40px',
          bottom: '50%',
          left: '50%',
          marginLeft: '-3px',  // width의 절반
          transformOrigin: 'center bottom',
          transform: `rotate(${hoursAngle}deg)`,
        }}
      />

      {/* 분침 (Minute hand) - 길고 중간 두께 */}
      <div
        className="absolute bg-slate-600 rounded-full"
        style={{
          width: '4px',
          height: '56px',
          bottom: '50%',
          left: '50%',
          marginLeft: '-2px',  // width의 절반
          transformOrigin: 'center bottom',
          transform: `rotate(${minutesAngle}deg)`,
        }}
      />

      {/* 초침 (Second hand) - 가장 길고 얇음 */}
      <div
        className="absolute bg-red-500 rounded-full"
        style={{
          width: '2px',
          height: '64px',
          bottom: '50%',
          left: '50%',
          marginLeft: '-1px',  // width의 절반
          transformOrigin: 'center bottom',
          transform: `rotate(${secondsAngle}deg)`,
        }}
      />

      {/* 중심점 */}
      <div className="absolute w-4 h-4 bg-slate-900 rounded-full z-10" />
      <div className="absolute w-2 h-2 bg-red-500 rounded-full z-20" />
    </div>
  );
};

interface ExamHallSimulatorProps {
  onSave?: (conversation: SavedConversation) => void;
}

const ExamHallSimulator: React.FC<ExamHallSimulatorProps> = ({ onSave }) => {
  // --- Simulation State ---
  const [step, setStep] = useState<ExamStep>('setup');
  const [sessionType, setSessionType] = useState<'morning' | 'afternoon'>('morning');
  const [simSeconds, setSimSeconds] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isAudioConfirmed, setIsAudioConfirmed] = useState(false);
  const [isAudioLoaded, setIsAudioLoaded] = useState(false); // 오디오 버퍼 로드 완료 여부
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
  const [selectedQuestions, setSelectedQuestions] = useState<QuestionData[]>([]); // 선택된 문제들 (복수 선택 지원)
  const [extractedQuestions, setExtractedQuestions] = useState<QuestionData[]>([]); // OCR로 추출된 모든 문제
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
  const initAudio = async (waitForResume = true) => {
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

    if (waitForResume && audioContextRef.current.state === 'suspended') {
      try {
        await audioContextRef.current.resume();
      } catch (e) {
        console.warn('AudioContext resume failed (likely needs user gesture):', e);
      }
    }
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
    setIsAudioLoaded(false); // Reset load status

    try {
      const arrayBuffer = await file.arrayBuffer();
      // Initialize audio context for decoding (without waiting for resume)
      await initAudio(false);
      const ctx = audioContextRef.current!;
      const buffer = await ctx.decodeAudioData(arrayBuffer);
      audioBufferRef.current = buffer;
      setIsAudioLoaded(true); // 로드 성공
      console.log('[Audio Upload] Successfully loaded audio buffer');
    } catch (error) {
      console.error('[Audio Upload] Decode error:', error);
      alert('오디오 파일을 읽을 수 없습니다. 올바른 오디오 파일인지 확인해주세요.');
      setFileName(null);
      setIsAudioLoaded(false);
      audioBufferRef.current = null;
    }
  };

  // Start LC audio playback with proper audio graph connection
  const startLCAudio = async () => {
    // 오디오 버퍼가 없으면 재생 불가
    if (!audioBufferRef.current) {
      console.warn('[LC Audio] No audio buffer loaded');
      return;
    }

    // 오디오 컨텍스트가 없으면 초기화
    if (!audioContextRef.current) {
      console.log('[LC Audio] Initializing audio context...');
      await initAudio();
    }

    const ctx = audioContextRef.current;
    if (!ctx) {
      console.error('[LC Audio] Failed to initialize audio context');
      return;
    }

    // 오디오 컨텍스트가 suspended 상태면 resume
    if (ctx.state === 'suspended') {
      console.log('[LC Audio] Resuming suspended audio context...');
      await ctx.resume();
    }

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
      // LC 단계에서 음원이 끝났을 때만 RC로 전환
      // 이미 RC 단계이거나, 시뮬레이션이 중지된 경우에는 무시
      if (step !== 'lc_sim') {
        console.log('[LC Audio] onended ignored - not in lc_sim step');
        return;
      }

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

  const startSimulation = async (startSeconds: number) => {
    stopPreview(); // Stop any preview before starting simulation

    // LC 음원 파일 존재 여부만 체크
    if (!audioBufferRef.current) {
      alert('오디오 파일이 없습니다. LC 음원 파일을 먼저 업로드해주세요.');
      return;
    }

    // 이전 LC 오디오 소스 정리 (같은 파일 재사용 시 처음부터 재생되도록)
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.stop();
        sourceNodeRef.current.disconnect();
      } catch (e) { }
      sourceNodeRef.current = null;
    }

    setSimSeconds(startSeconds);
    setIsPlaying(true);
    await initAudio();

    // 오디오 컨텍스트가 suspended 상태면 resume
    if (audioContextRef.current?.state === 'suspended') {
      console.log('[Simulation] Resuming suspended audio context...');
      await audioContextRef.current.resume();
    }

    // 시작 시점이 스케줄 이벤트와 일치하면 즉시 해당 이벤트 처리
    const matchedSchedule = currentSchedule.find(s => s.seconds === startSeconds);

    // 시작 시점에 따라 적절한 step 설정
    const lcStartTime = currentSchedule.find(s => s.label === "LC 시작")?.seconds || 0;
    const rcStartTime = currentSchedule.find(s => s.label === "RC 시작")?.seconds || 0;

    if (startSeconds >= rcStartTime) {
      // RC 시작 시간 이후에 시작하면 RC 단계로 설정
      setStep('rc_solve');
    } else {
      // LC 시작 시간 이후이면 LC 단계
      setStep('lc_sim');
    }

    if (matchedSchedule) {
      setAnnouncement(`${matchedSchedule.label} 시간입니다.`);

      // LC 시작 시점에서 시뮬레이션을 시작한 경우에만 LC 음원 재생
      if (matchedSchedule.label === "LC 시작") {
        if (isVoiceAnnouncementEnabled) {
          const announcementData = findAnnouncement(matchedSchedule.label, sessionType === 'afternoon');
          if (announcementData) {
            speakAnnouncement(announcementData, () => {
              if (announcementData.playLCAfter) {
                startLCAudio();
              }
            });
          }
        } else {
          // 음성 안내가 꺼져있으면 바로 LC 음원 재생
          setTimeout(() => startLCAudio(), 500); // 약간의 딜레이 후 재생
        }
      }
      // RC 시작 시점이면 음성 안내만 (LC 음원 재생 안함)
      else if (matchedSchedule.label === "RC 시작") {
        if (isVoiceAnnouncementEnabled) {
          const announcementData = findAnnouncement(matchedSchedule.label, sessionType === 'afternoon');
          if (announcementData) {
            speakAnnouncement(announcementData);
          }
        }
      }
      // 시험 종료 시점이면 바로 grading으로
      else if (matchedSchedule.label === "시험 종료") {
        setIsPlaying(false);
        setStep('grading');
      }
    }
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

  // Part에 따른 메시지 생성 헬퍼 함수
  const isListeningPart = (part: number | undefined) => part !== undefined && part >= 1 && part <= 4;
  const getPartTypeLabel = (part: number | undefined) => isListeningPart(part) ? '듣기(LC)' : '독해(RC)';

  const getInitialMessage = (questions: QuestionData[]) => {
    if (questions.length === 0) return '';

    const parts = questions.map(q => q.part);
    const hasLC = parts.some(p => isListeningPart(p));
    const hasRC = parts.some(p => !isListeningPart(p));

    const questionNumbers = questions.map(q => q.questionNumber || '').filter(Boolean).join(', ');
    const partType = hasLC && hasRC ? 'LC/RC 혼합' : hasLC ? '듣기(LC)' : '독해(RC)';

    if (hasLC && !hasRC) {
      // LC 문제 - 청취 중심 분석
      return `[${partType} 문제 ${questionNumbers || questions.length + '개'} 분석 준비 완료]\n\n선택하신 문제에 대해 어떤 점이 궁금하신가요?\n• 어떤 발음/표현이 잘 안 들렸나요?\n• 어떤 보기 때문에 헷갈렸나요?\n• 왜 이 정답이라고 생각했나요?`;
    } else if (hasRC && !hasLC) {
      // RC 문제 - 소크라테스식 논법 (AI 튜터와 동일)
      return `[${partType} 문제 ${questionNumbers || questions.length + '개'} 정밀 코칭 시작]\n\n학습자님, 이 문제에서 **몇 번을 정답으로 고르셨나요?**\n그리고 그렇게 생각하신 **논리적 근거**도 함께 말씀해주세요!\n\n(예: "3번을 골랐어요. 지문에서 ~라고 했기 때문이에요.")`;
    } else {
      // 혼합
      return `[${partType} 문제 ${questionNumbers || questions.length + '개'} 분석 준비 완료]\n\n선택하신 문제들에 대해 어떤 점이 궁금하신가요?\nLC 문제는 청취 포인트를, RC 문제는 선택한 답과 논리적 근거를 말씀해 주세요.`;
    }
  };

  const getSystemPrompt = (questions: QuestionData[]) => {
    const parts = questions.map(q => q.part);
    const hasLC = parts.some(p => isListeningPart(p));
    const hasRC = parts.some(p => !isListeningPart(p));
    const hasPart5 = parts.some(p => p === 5);
    const hasPart6 = parts.some(p => p === 6);
    const hasPart7 = parts.some(p => p === 7);

    if (hasLC && !hasRC) {
      // LC 문제 - 청취 중심 분석
      return "당신은 TOEIC 고사장 시뮬레이터 전용 LC(듣기) 오답 분석 튜터입니다. 청취 시의 심리적 함정, 발음 주의점(연음, 축약, 강세), 선택지 혼동 요소를 중심으로 설명하세요. 한국어로 친절하게 답변하세요.";
    } else if (hasRC && !hasLC) {
      // RC 문제 - Part별 세분화된 분석
      let partSpecificGuide = '';

      if (hasPart5 && !hasPart6 && !hasPart7) {
        partSpecificGuide = `[Part 5 문법/어휘 문제]
- 빈칸에 들어갈 품사(명사/동사/형용사/부사)를 먼저 파악하게 하세요.
- 문법 포인트(시제, 수일치, 관계사, 접속사 등)를 명확히 짚어주세요.
- 비슷한 보기들 간의 미묘한 차이(어휘 뉘앙스)를 설명하세요.`;
      } else if (hasPart6 && !hasPart5 && !hasPart7) {
        partSpecificGuide = `[Part 6 빈칸 채우기 문제]
- 지문 전체의 맥락(흐름, 논리)을 먼저 파악하게 하세요.
- 빈칸 앞뒤 문장의 연결 관계(순접/역접/인과)를 분석하세요.
- 문장 삽입 문제는 지시어(this, that, such)와 연결어 단서를 찾게 유도하세요.
- 문법 + 문맥 두 가지 관점에서 정답 근거를 설명하세요.`;
      } else if (hasPart7 && !hasPart5 && !hasPart6) {
        partSpecificGuide = `[Part 7 독해 문제]
- 지문 유형(이메일, 공고, 기사, 채팅 등)에 따른 핵심 정보 위치를 안내하세요.
- NOT/EXCEPT 문제는 소거법 사용을 유도하세요.
- 추론 문제는 지문의 직접 근거와 논리적 연결을 명확히 하세요.
- 이중/삼중 지문은 정보 교차 확인 방법을 설명하세요.`;
      } else {
        partSpecificGuide = `[RC 복합 유형 분석]
- Part 5: 문법/어휘 포인트 중심
- Part 6: 지문 맥락과 연결어 분석
- Part 7: 지문 유형별 핵심 정보 파악`;
      }

      return `당신은 실시간으로 학습자의 사고 과정을 정교하게 교정하는 1:1 토익 RC 튜터입니다.

${partSpecificGuide}

[공통 교수법]
- 학습자가 선택한 특정 번호의 오답 논리를 먼저 정확히 짚어주세요.
- 오답 분석 후 정답을 알려주고, 반드시 "왜 이게 정답인지 스스로 설명해보세요"라고 물어 정답 논리를 유도하세요.
- 학습자가 정답 논리를 설명하면, 논리가 맞는지 검토하고 보완점을 짚어주세요.
- 만약 학습자가 정답과 해설을 즉시 요청하면, 모든 유도 과정을 생략하고 가장 명쾌한 해설을 제공하세요.
- 대화 마무리 섹션은 "주요 어휘 체크"라는 제목으로 대화 중 나온 핵심 단어 2-3개를 명시하세요.
- 한국어로 친절하게 답변하세요.`;
    } else {
      // 혼합
      return `당신은 TOEIC 고사장 시뮬레이터 전용 오답 분석 튜터입니다.
- LC 문제는 청취 함정, 발음 주의점을 중심으로 분석하세요.
- RC 문제는 학습자의 오답 논리를 먼저 파악하고, 정답 논리를 스스로 설명하도록 유도하세요.
- Part 6 빈칸 채우기는 지문 맥락과 연결어 단서를 중점적으로 분석하세요.
- 한국어로 친절하게 답변하세요.`;
    }
  };

  // AI Tutor Review Logic
  const handleImageOCR = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsTutorLoading(true);
    setExtractedQuestions([]); // 이전 추출 결과 초기화
    setSelectedQuestions([]);

    try {
      const reader = new FileReader();
      reader.onloadend = async () => {
        const base64 = (reader.result as string).split(',')[1];
        const result = await extractQuestionFromImage(base64);

        // Part 추정 로직 (OCR 오인식 보정)
        const correctedQuestions = result.questions.map((q, idx, arr) => {
          // Part가 명시되어 있으면 우선 사용
          if (q.part && q.part >= 1 && q.part <= 7) {
            return q;
          }

          // Part 추정 로직
          let estimatedPart = q.part || 5; // 기본값 Part 5

          // 지문(passage)이 있으면 Part 6 또는 7
          if (q.passage) {
            const passageLength = q.passage.length;

            // 연속된 문제 번호 확인 (Part 6은 보통 4개 문제가 연속)
            const consecutiveCount = arr.filter((other, otherIdx) => {
              const thisNum = Number(q.questionNumber) || idx;
              const otherNum = Number(other.questionNumber) || otherIdx;
              return Math.abs(otherNum - thisNum) <= 3 &&
                other.passage === q.passage;
            }).length;

            if (consecutiveCount >= 2 && passageLength < 500) {
              // 짧은 지문 + 문제 여러 개 = Part 6
              estimatedPart = 6;
            } else if (passageLength >= 500 || q.text.includes('NOT') || q.text.includes('EXCEPT')) {
              // 긴 지문 또는 NOT/EXCEPT 문제 = Part 7
              estimatedPart = 7;
            } else {
              // 중간 길이 지문 + 문제 1-2개 = Part 6 가능성 높음
              estimatedPart = 6;
            }
          } else {
            // 지문이 없으면 Part 5
            estimatedPart = 5;
          }

          return { ...q, part: estimatedPart };
        });

        if (correctedQuestions.length === 0) {
          setReviewMessages([{
            role: 'assistant',
            content: '문제를 인식하지 못했습니다. 다른 이미지를 업로드해 주세요.'
          }]);
        } else if (correctedQuestions.length === 1) {
          // 문제가 1개면 바로 선택
          const q = correctedQuestions[0];
          setSelectedQuestions([q]);
          setExtractedQuestions(correctedQuestions);
          setReviewMessages([{
            role: 'assistant',
            content: getInitialMessage([q])
          }]);
        } else {
          // 문제가 여러 개면 선택하도록 안내 (복수 선택 가능)
          setExtractedQuestions(correctedQuestions);
          const questionList = correctedQuestions.map((q, i) =>
            `• 문제 ${q.questionNumber || i + 1}번 (Part ${q.part || '?'}): "${q.text?.slice(0, 40) || '내용 확인'}..."`
          ).join('\n');

          setReviewMessages([{
            role: 'assistant',
            content: `[${correctedQuestions.length}개 문제 감지됨]\n\n${questionList}\n\n아래에서 분석할 문제를 선택해 주세요. (한 번에 하나의 문제만 분석 가능)`
          }]);
        }
        setIsTutorLoading(false);
      };
      reader.readAsDataURL(file);
    } catch (error) {
      setIsTutorLoading(false);
      setReviewMessages([{
        role: 'assistant',
        content: '이미지 분석 중 오류가 발생했습니다. 다시 시도해 주세요.'
      }]);
    }
  };

  // 문제 토글 선택 함수 (단일 선택으로 변경)
  const toggleQuestionSelection = (question: QuestionData) => {
    setSelectedQuestions(prev => {
      const isSelected = prev.some(q => q.questionNumber === question.questionNumber);
      if (isSelected) {
        return [];
      } else {
        return [question];
      }
    });
  };

  // 선택 완료 후 분석 시작
  const startAnalysis = () => {
    if (selectedQuestions.length === 0) return;
    setReviewMessages([{
      role: 'assistant',
      content: getInitialMessage(selectedQuestions)
    }]);
  };

  const sendTutorMessage = async () => {
    if (!userInput.trim() || selectedQuestions.length === 0) return;
    const newMsg: Message = { role: 'user', content: userInput };
    const history = [...reviewMessages, newMsg];
    setReviewMessages(history);
    setUserInput('');
    setIsTutorLoading(true);
    try {
      // 첫 번째 선택된 문제를 기준으로 튜터 응답 (또는 모든 문제 컨텍스트 전달)
      const systemPrompt = getSystemPrompt(selectedQuestions);
      const questionContext = selectedQuestions.length === 1
        ? selectedQuestions[0]
        : { ...selectedQuestions[0], text: selectedQuestions.map(q => `[문제 ${q.questionNumber}] ${q.text}`).join('\n\n') };

      const res = await getTutorResponse(history, questionContext, systemPrompt);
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

  const handleSaveConversation = () => {
    if (selectedQuestions.length === 0 || reviewMessages.length === 0 || !onSave) return;

    const conversation: SavedConversation = {
      id: crypto.randomUUID(),
      title: `[Simulator] ${selectedQuestions[0].part ? `Part ${selectedQuestions[0].part}` : 'Exam'} Review - ${new Date().toLocaleTimeString()}`,
      timestamp: Date.now(),
      question: selectedQuestions,
      messages: reviewMessages,
      isIntegrated: selectedQuestions.length > 1,
    };

    onSave(conversation);
    alert('대화가 저장소에 저장되었습니다.');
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
                    <button key={i} onClick={() => startSimulation(s.seconds)} className="group p-5 bg-white border border-slate-100 rounded-2xl flex items-center justify-between hover:border-indigo-600 hover:shadow-xl transition-all disabled:opacity-30 disabled:cursor-not-allowed">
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
                    <h3 className="font-black text-white text-lg tracking-tight">AI 1:1 실전 오답 분석 코칭</h3>
                    <div className="text-[10px] text-indigo-300 font-black uppercase tracking-widest mt-0.5">
                      {selectedQuestions.length > 0
                        ? `${selectedQuestions.some(q => q.part && q.part <= 4) ? 'LC' : 'RC'} ANALYSIS MODE`
                        : 'EXAM REVIEW MODE'}
                    </div>
                  </div>
                </div>
                <div className="flex gap-2">
                  {onSave && (
                    <button
                      onClick={handleSaveConversation}
                      disabled={selectedQuestions.length === 0 || reviewMessages.length === 0}
                      className="text-xs font-black text-emerald-400 hover:text-white transition-colors flex items-center gap-2 px-5 py-2.5 bg-emerald-500/10 rounded-xl border border-emerald-500/20 disabled:opacity-30 disabled:cursor-not-allowed"
                    >
                      <Save className="w-3.5 h-3.5" /> 대화 저장
                    </button>
                  )}
                  <button onClick={() => setStep('setup')} className="text-xs font-black text-slate-400 hover:text-white transition-colors flex items-center gap-2 px-5 py-2.5 bg-white/5 rounded-xl border border-white/10"><RotateCcw className="w-3.5 h-3.5" /> 시뮬레이션 초기화</button>
                </div>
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

              <div className="p-10 bg-white border-t border-slate-100 space-y-4 shadow-[0_-10px_40px_rgba(0,0,0,0.02)]">
                {/* 빠른 액션 버튼 */}
                {selectedQuestions.length > 0 && (
                  <div className="flex gap-2">
                    <button
                      onClick={() => {
                        const msg = "정답과 상세한 해설을 바로 알려주세요. 유도 과정 없이 명쾌하게 설명해 주세요.";
                        setUserInput(msg);
                        setTimeout(() => sendTutorMessage(), 100);
                      }}
                      disabled={isTutorLoading}
                      className="px-4 py-2 bg-amber-100 text-amber-700 text-xs font-black rounded-xl hover:bg-amber-200 transition-all active:scale-95 flex items-center gap-2 disabled:opacity-50"
                    >
                      <Sparkles className="w-4 h-4" />
                      정답 바로 보기
                    </button>
                    <button
                      onClick={() => {
                        const msg = "이 문제의 핵심 어휘와 표현을 정리해 주세요.";
                        setUserInput(msg);
                        setTimeout(() => sendTutorMessage(), 100);
                      }}
                      disabled={isTutorLoading}
                      className="px-4 py-2 bg-emerald-100 text-emerald-700 text-xs font-black rounded-xl hover:bg-emerald-200 transition-all active:scale-95 flex items-center gap-2 disabled:opacity-50"
                    >
                      <BookOpen className="w-4 h-4" />
                      핵심 어휘 정리
                    </button>
                  </div>
                )}

                {/* 입력창 */}
                <div className="flex gap-4">
                  <input
                    type="text"
                    value={userInput}
                    onChange={e => setUserInput(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && sendTutorMessage()}
                    placeholder="어떤 부분이 헷갈렸는지 질문해 보세요..."
                    className="flex-1 bg-slate-50 p-5 rounded-[2rem] outline-none font-bold text-slate-700 border-2 border-transparent focus:border-indigo-600/20 focus:bg-white transition-all"
                  />
                  <button onClick={sendTutorMessage} disabled={isTutorLoading} className="bg-indigo-600 text-white px-10 py-5 rounded-[2rem] font-black shadow-xl shadow-indigo-200 hover:bg-indigo-700 active:scale-95 transition-all disabled:opacity-50">질문 전송</button>
                </div>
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
                  <input type="file" accept="image/*" className="hidden" onChange={handleImageOCR} />
                </label>

                {/* 여러 문제가 감지된 경우 선택 UI (복수 선택 지원) */}
                {extractedQuestions.length > 1 && (
                  <div className="space-y-4 animate-fadeIn">
                    <div className="flex items-center justify-between">
                      <div className="text-[10px] font-black text-amber-600 uppercase tracking-widest">
                        {extractedQuestions.length}개 문제 감지됨 - 분석할 문제를 선택하세요 (한 번에 하나씩 선택)
                      </div>
                      {selectedQuestions.length > 0 && (
                        <button
                          onClick={startAnalysis}
                          className="px-4 py-2 bg-indigo-600 text-white text-xs font-black rounded-xl hover:bg-indigo-700 transition-all active:scale-95"
                        >
                          {selectedQuestions.length}개 문제 분석 시작
                        </button>
                      )}
                    </div>
                    <div className="grid gap-2">
                      {extractedQuestions.map((q, i) => {
                        const isSelected = selectedQuestions.some(sq => sq.questionNumber === q.questionNumber);
                        return (
                          <button
                            key={i}
                            onClick={() => toggleQuestionSelection(q)}
                            className={`w-full p-4 rounded-2xl border-2 transition-all text-left group ${isSelected
                              ? 'border-indigo-500 bg-indigo-50'
                              : 'border-slate-200 bg-white hover:border-indigo-300 hover:bg-indigo-50/50'
                              }`}
                          >
                            <div className="flex items-center gap-3">
                              <div className={`w-5 h-5 rounded-md border-2 flex items-center justify-center transition-all ${isSelected ? 'border-indigo-600 bg-indigo-600' : 'border-slate-300 bg-white'
                                }`}>
                                {isSelected && <Check className="w-3 h-3 text-white" />}
                              </div>
                              <div className="flex-1">
                                <div className="flex items-center gap-2 mb-1">
                                  <span className={`px-2 py-0.5 text-[10px] font-black rounded ${isSelected ? 'bg-indigo-100 text-indigo-600' : 'bg-slate-100 text-slate-600'}`}>
                                    문제 {q.questionNumber || i + 1}
                                  </span>
                                  <span className={`text-[10px] font-bold ${isListeningPart(q.part) ? 'text-purple-500' : 'text-emerald-500'}`}>
                                    Part {q.part || '?'} ({isListeningPart(q.part) ? 'LC' : 'RC'})
                                  </span>
                                </div>
                                <div className="text-xs font-bold text-slate-600 line-clamp-1">
                                  {q.text?.slice(0, 60) || '문제 내용 확인'}...
                                </div>
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 선택된 문제 상세 표시 */}
                {selectedQuestions.length > 0 && (
                  <div className="bg-indigo-50 rounded-[2rem] border border-indigo-100 animate-pop overflow-hidden">
                    {/* 헤더 */}
                    <div className="p-4 bg-indigo-100/50 flex items-center justify-between">
                      <div className="text-[10px] font-black text-indigo-600 uppercase tracking-widest">
                        {selectedQuestions.length === 1 ? 'CURRENT FOCUS' : `${selectedQuestions.length}개 문제 선택됨`}
                      </div>
                      <div className="flex items-center gap-2">
                        {selectedQuestions.map((q, i) => (
                          <span key={i} className={`px-2 py-0.5 text-[9px] font-black rounded-md uppercase ${isListeningPart(q.part) ? 'bg-purple-600 text-white' : 'bg-emerald-600 text-white'}`}>
                            {q.questionNumber ? `#${q.questionNumber}` : `문제${i + 1}`}
                          </span>
                        ))}
                        {extractedQuestions.length > 1 && (
                          <button
                            onClick={() => setSelectedQuestions([])}
                            className="px-2 py-0.5 bg-slate-200 text-slate-600 text-[9px] font-black rounded-md hover:bg-slate-300 transition-colors"
                          >
                            초기화
                          </button>
                        )}
                      </div>
                    </div>

                    {/* 문제 상세 내용 - 스크롤 가능 */}
                    <div className="p-5 space-y-4 max-h-[350px] overflow-y-auto">
                      {selectedQuestions.map((q, qIdx) => (
                        <div key={qIdx} className={`space-y-3 ${qIdx > 0 ? 'pt-4 border-t border-indigo-200' : ''}`}>
                          {/* 문제 번호 & 질문 */}
                          <div>
                            <div className="flex items-center gap-2 mb-2">
                              <span className={`px-2 py-1 text-xs font-black rounded ${isListeningPart(q.part) ? 'bg-purple-100 text-purple-600' : 'bg-emerald-100 text-emerald-600'}`}>
                                Q{q.questionNumber || qIdx + 1}
                              </span>
                              <span className="text-[10px] text-slate-400 font-bold">Part {q.part}</span>
                            </div>
                            <p className="text-sm font-bold text-slate-800 leading-relaxed">{q.text}</p>
                          </div>

                          {/* 선지 (options) */}
                          {q.options && q.options.length > 0 && (
                            <div className="space-y-2">
                              <div className="text-[10px] font-black text-slate-400 uppercase">선지</div>
                              <div className="grid gap-1.5">
                                {q.options.map((opt, optIdx) => (
                                  <div key={optIdx} className="flex items-start gap-2 p-2 bg-white rounded-xl text-xs font-medium text-slate-600">
                                    <span className="text-indigo-500 font-black">({String.fromCharCode(65 + optIdx)})</span>
                                    <span>{opt}</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* 지문 (passage) */}
                          {q.passage && (
                            <div className="space-y-2">
                              <div className="text-[10px] font-black text-slate-400 uppercase">지문</div>
                              <div className="p-3 bg-white rounded-xl text-xs text-slate-600 leading-relaxed max-h-[120px] overflow-y-auto border border-slate-200">
                                <p className="whitespace-pre-wrap">{q.passage}</p>
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="bg-slate-900 p-8 rounded-[3rem] text-white space-y-4">
                <div className="flex items-center gap-3 mb-2">
                  <Activity className="w-5 h-5 text-indigo-400" />
                  <h4 className="text-xs font-black uppercase tracking-widest">실전 오답 분석 가이드</h4>
                </div>
                <ul className="space-y-3 text-[11px] font-bold text-slate-400 leading-relaxed">
                  <li className="flex gap-2"><div className="w-1 h-1 bg-purple-400 rounded-full mt-1.5"></div><span className="text-purple-300">[LC]</span> 발음 함정, 유사 표현, 청취 집중력 분석</li>
                  <li className="flex gap-2"><div className="w-1 h-1 bg-emerald-400 rounded-full mt-1.5"></div><span className="text-emerald-300">[RC]</span> 지문 구조, 핵심 단어, 시간 배분 전략</li>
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
