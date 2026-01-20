
import React, { useState, useRef, useEffect } from 'react';
import { 
  Volume2, Play, Pause, Radio, Mic, Info, Upload, RotateCcw, 
  PencilLine, Trash2, Video, Headphones, ListVideo, 
  Clapperboard, Music, Plus, GripVertical, ChevronLeft, ChevronRight,
  FastForward, Rewind, Sparkles, SlidersHorizontal, Settings2
} from 'lucide-react';

interface MediaFile {
  id: string;
  file: File;
  url: string;
  name: string;
  type: 'audio' | 'video';
}

const LCSimulator: React.FC = () => {
  const [playlist, setPlaylist] = useState<MediaFile[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1.0);
  const [volume, setVolume] = useState(1.0);
  
  // 오디오 효과 설정
  const [reverbIntensity, setReverbIntensity] = useState(30);
  const [noiseIntensity, setNoiseIntensity] = useState(10);
  
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  // 드래그 앤 드롭 상태
  const [draggedIdx, setDraggedIdx] = useState<number | null>(null);

  // Refs
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<MediaElementAudioSourceNode | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const reverbNodeRef = useRef<ConvolverNode | null>(null);
  const dryGainRef = useRef<GainNode | null>(null);
  const wetGainRef = useRef<GainNode | null>(null);
  const noiseSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const noiseGainRef = useRef<GainNode | null>(null);

  const currentMedia = playlist[currentIdx];

  const initAudioSystem = () => {
    if (!audioContextRef.current) {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      audioContextRef.current = ctx;

      const bufferSize = 2 * ctx.sampleRate;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuffer;
      noise.loop = true;
      const noiseGain = ctx.createGain();
      noiseGain.gain.value = 0;
      noise.connect(noiseGain);
      noiseGain.connect(ctx.destination);
      noise.start();
      noiseSourceRef.current = noise;
      noiseGainRef.current = noiseGain;

      gainNodeRef.current = ctx.createGain();
      dryGainRef.current = ctx.createGain();
      wetGainRef.current = ctx.createGain();
      reverbNodeRef.current = ctx.createConvolver();
      
      updateReverbImpulse(30);

      gainNodeRef.current.connect(dryGainRef.current);
      gainNodeRef.current.connect(reverbNodeRef.current);
      reverbNodeRef.current.connect(wetGainRef.current);
      
      dryGainRef.current.connect(ctx.destination);
      wetGainRef.current.connect(ctx.destination);
    }
  };

  const updateReverbImpulse = (intensity: number) => {
    if (!audioContextRef.current || !reverbNodeRef.current) return;
    const ctx = audioContextRef.current;
    const length = ctx.sampleRate * 2;
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    const decay = (100 - intensity) / 20;
    
    for (let i = 0; i < 2; i++) {
      const channelData = impulse.getChannelData(i);
      for (let j = 0; j < length; j++) {
        channelData[j] = (Math.random() * 2 - 1) * Math.pow(1 - j / length, decay);
      }
    }
    reverbNodeRef.current.buffer = impulse;
  };

  useEffect(() => {
    if (audioContextRef.current) {
      const wetVal = (reverbIntensity / 100) * 0.8;
      const noiseVal = (noiseIntensity / 100) * 0.05;
      wetGainRef.current?.gain.setTargetAtTime(wetVal, audioContextRef.current.currentTime, 0.1);
      noiseGainRef.current?.gain.setTargetAtTime(noiseVal, audioContextRef.current.currentTime, 0.1);
    }
  }, [reverbIntensity, noiseIntensity]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []) as File[];
    const newMedia: MediaFile[] = files.map((file: File) => ({
      id: Math.random().toString(36).substr(2, 9),
      file,
      url: URL.createObjectURL(file),
      name: file.name,
      type: file.type.startsWith('video') ? 'video' : 'audio'
    }));
    setPlaylist(prev => [...prev, ...newMedia]);
    if (playlist.length === 0) setCurrentIdx(0);
  };

  const togglePlay = () => {
    if (!currentMedia) return;
    initAudioSystem();
    if (isPlaying) videoRef.current?.pause();
    else videoRef.current?.play();
    setIsPlaying(!isPlaying);
  };

  // 오디오/비디오 종료 시 다음 파일로 자동 이동 및 재생
  const onMediaEnd = () => {
    if (currentIdx < playlist.length - 1) {
      const nextIdx = currentIdx + 1;
      setCurrentIdx(nextIdx);
      // isPlaying 상태를 유지하여 useEffect에서 다음 곡을 자동 재생하도록 유도
    } else {
      setIsPlaying(false);
    }
  };

  const formatTime = (time: number) => {
    const min = Math.floor(time / 60);
    const sec = Math.floor(time % 60);
    return `${min}:${sec.toString().padStart(2, '0')}`;
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const time = parseFloat(e.target.value);
    if (videoRef.current) {
      videoRef.current.currentTime = time;
    }
    setCurrentTime(time);
  };

  const handleDragStart = (idx: number) => {
    setDraggedIdx(idx);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (targetIdx: number) => {
    if (draggedIdx === null) return;
    const newPlaylist = [...playlist];
    const [draggedItem] = newPlaylist.splice(draggedIdx, 1);
    newPlaylist.splice(targetIdx, 0, draggedItem);
    
    // 현재 재생 중인 인덱스 보정
    if (currentIdx === draggedIdx) {
      setCurrentIdx(targetIdx);
    } else if (currentIdx > draggedIdx && currentIdx <= targetIdx) {
      setCurrentIdx(currentIdx - 1);
    } else if (currentIdx < draggedIdx && currentIdx >= targetIdx) {
      setCurrentIdx(currentIdx + 1);
    }

    setPlaylist(newPlaylist);
    setDraggedIdx(null);
  };

  // 미디어 변경 시 자동 재생 로직 강화
  useEffect(() => {
    if (videoRef.current && currentMedia) {
      initAudioSystem();
      const ctx = audioContextRef.current!;
      if (!sourceNodeRef.current) {
        sourceNodeRef.current = ctx.createMediaElementSource(videoRef.current);
        sourceNodeRef.current.connect(gainNodeRef.current!);
      }
      videoRef.current.playbackRate = playbackRate;
      videoRef.current.volume = volume;

      // isPlaying 상태면 파일이 바뀌었을 때 자동 재생
      if (isPlaying) {
        videoRef.current.play().catch(e => console.error("Auto-play blocked:", e));
      }
    }
  }, [currentIdx, currentMedia, playbackRate, volume]);

  return (
    <div className="max-w-7xl mx-auto grid lg:grid-cols-[1fr_400px] gap-8 animate-fadeIn">
      <div className="space-y-6">
        <div className="bg-slate-900 rounded-[3rem] shadow-2xl overflow-hidden aspect-video relative flex items-center justify-center border-8 border-white">
          {currentMedia ? (
            currentMedia.type === 'video' ? (
              <video 
                ref={videoRef}
                src={currentMedia.url}
                className="w-full h-full object-contain"
                onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
                onEnded={onMediaEnd}
                playsInline
              />
            ) : (
              <div className="flex flex-col items-center gap-8">
                <div className="w-32 h-32 bg-white/10 rounded-full flex items-center justify-center animate-pulse">
                  <Headphones className="w-16 h-16 text-indigo-400" />
                </div>
                <audio 
                  ref={videoRef as any}
                  src={currentMedia.url}
                  onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                  onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
                  onEnded={onMediaEnd}
                />
                <div className="text-center px-10">
                  <h3 className="text-2xl font-black text-white mb-2">{currentMedia.name}</h3>
                  <p className="text-indigo-300 font-bold uppercase tracking-widest text-[10px]">Audio Analysis Mode</p>
                </div>
              </div>
            )
          ) : (
            <div className="text-center space-y-4">
              <div className="w-20 h-20 bg-white/5 rounded-3xl flex items-center justify-center mx-auto">
                <ListVideo className="w-10 h-10 text-slate-600" />
              </div>
              <p className="text-slate-500 font-bold">학습할 음원이나 영상을 추가하세요</p>
            </div>
          )}

          <div className="absolute bottom-0 left-0 right-0 p-8 bg-gradient-to-t from-black/80 via-black/40 to-transparent">
            <div className="flex flex-col gap-4">
              <div className="flex items-center gap-4 text-white/80 text-[10px] font-black">
                <span>{formatTime(currentTime)}</span>
                <input 
                  type="range"
                  min={0}
                  max={duration || 0}
                  step={0.1}
                  value={currentTime}
                  onChange={handleSeek}
                  className="flex-1 h-1 bg-white/20 rounded-full appearance-none accent-indigo-500 cursor-pointer"
                />
                <span>{formatTime(duration)}</span>
              </div>
              <div className="flex justify-between items-center">
                <div className="flex items-center gap-6">
                  <button onClick={() => { if(videoRef.current) videoRef.current.currentTime -= 5 }} className="text-white/60 hover:text-white transition-colors"><Rewind className="w-6 h-6" /></button>
                  <button onClick={togglePlay} className="w-16 h-16 bg-white text-slate-900 rounded-full flex items-center justify-center hover:scale-105 active:scale-95 transition-all">
                    {isPlaying ? <Pause className="w-8 h-8" /> : <Play className="w-8 h-8 ml-1" />}
                  </button>
                  <button onClick={() => { if(videoRef.current) videoRef.current.currentTime += 5 }} className="text-white/60 hover:text-white transition-colors"><FastForward className="w-6 h-6" /></button>
                </div>
                <div className="flex gap-2">
                  {[0.8, 1.0, 1.2, 1.4].map(r => (
                    <button key={r} onClick={() => setPlaybackRate(r)} className={`px-3 py-1.5 rounded-lg text-[10px] font-black transition-all ${playbackRate === r ? 'bg-indigo-600 text-white' : 'bg-white/10 text-white/40 hover:bg-white/20'}`}>{r}x</button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white p-8 rounded-[3rem] shadow-sm border border-slate-100 grid md:grid-cols-2 gap-10">
           <div className="space-y-6">
             <h4 className="text-xs font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
               <SlidersHorizontal className="w-4 h-4 text-indigo-500" /> 오디오 정밀 튜닝
             </h4>
             <div className="space-y-6">
                <div className="space-y-3">
                  <div className="flex justify-between text-[10px] font-black uppercase text-slate-500">
                    <span>잔향 강도 (REVERB)</span>
                    <span className="text-indigo-600">{reverbIntensity}%</span>
                  </div>
                  <input type="range" value={reverbIntensity} onChange={(e) => setReverbIntensity(parseInt(e.target.value))} className="w-full h-1.5 bg-slate-100 rounded-full appearance-none accent-indigo-500" />
                </div>
                <div className="space-y-3">
                  <div className="flex justify-between text-[10px] font-black uppercase text-slate-500">
                    <span>배경 소음 (NOISE)</span>
                    <span className="text-indigo-600">{noiseIntensity}%</span>
                  </div>
                  <input type="range" value={noiseIntensity} onChange={(e) => setNoiseIntensity(parseInt(e.target.value))} className="w-full h-1.5 bg-slate-100 rounded-full appearance-none accent-indigo-500" />
                </div>
             </div>
           </div>
           <div className="bg-indigo-50 p-6 rounded-[2.5rem] flex flex-col justify-center">
              <div className="flex items-center gap-3 mb-3">
                <Sparkles className="w-5 h-5 text-indigo-600" />
                <h5 className="font-black text-indigo-900 text-sm">멀티미디어 학습 효과</h5>
              </div>
              <p className="text-xs text-indigo-700/70 font-bold leading-relaxed">
                속도를 조절하며 안 들리는 연음을 파악하고, 의도적으로 노이즈를 섞어 실전 청취 내성을 기르세요. 영상 지문 분석에도 최적화되어 있습니다.
              </p>
           </div>
        </div>
      </div>

      <div className="bg-white rounded-[3rem] shadow-sm border border-slate-100 flex flex-col overflow-hidden">
        <div className="p-8 border-b border-slate-50 flex justify-between items-center">
          <h3 className="font-black text-slate-800 text-lg flex items-center gap-3">
            <ListVideo className="w-6 h-6 text-indigo-500" /> 학습 큐
          </h3>
          <label className="cursor-pointer group">
            <div className="p-2 bg-slate-50 rounded-xl group-hover:bg-indigo-600 group-hover:text-white transition-all">
              <Plus className="w-5 h-5" />
            </div>
            <input type="file" multiple accept="audio/*,video/*" className="hidden" onChange={handleFileUpload} />
          </label>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {playlist.length > 0 ? (
            playlist.map((item, idx) => (
              <div 
                key={item.id}
                draggable
                onDragStart={() => handleDragStart(idx)}
                onDragOver={handleDragOver}
                onDrop={() => handleDrop(idx)}
                onClick={() => { setCurrentIdx(idx); setIsPlaying(false); }}
                className={`p-4 rounded-2xl flex items-center gap-4 cursor-pointer transition-all border-2 group relative ${currentIdx === idx ? 'bg-indigo-50 border-indigo-200 shadow-sm' : 'bg-white border-transparent hover:bg-slate-50'} ${draggedIdx === idx ? 'opacity-40 grayscale scale-95' : 'opacity-100'}`}
              >
                <div className="cursor-grab active:cursor-grabbing p-1 text-slate-300 hover:text-indigo-400 transition-colors">
                  <GripVertical className="w-4 h-4" />
                </div>
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${item.type === 'video' ? 'bg-purple-100 text-purple-600' : 'bg-blue-100 text-blue-600'}`}>
                  {item.type === 'video' ? <Clapperboard className="w-5 h-5" /> : <Music className="w-5 h-5" />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className={`text-xs font-black truncate ${currentIdx === idx ? 'text-indigo-900' : 'text-slate-700'}`}>{item.name}</div>
                  <div className="text-[9px] text-slate-400 font-bold uppercase tracking-widest mt-0.5">{item.type} • {item.file.size > 1024*1024 ? (item.file.size/(1024*1024)).toFixed(1)+'MB' : (item.file.size/1024).toFixed(0)+'KB'}</div>
                </div>
                <button 
                  onClick={(e) => {
                    e.stopPropagation();
                    setPlaylist(prev => prev.filter(m => m.id !== item.id));
                    if (currentIdx >= idx && currentIdx > 0) setCurrentIdx(currentIdx - 1);
                  }}
                  className="p-2 text-slate-300 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-all"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-slate-300 p-10 text-center">
              <Settings2 className="w-12 h-12 mb-4 opacity-10" />
              <p className="text-sm font-bold">파일을 추가하여<br/>학습 플레이리스트를 구성하세요</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default LCSimulator;
