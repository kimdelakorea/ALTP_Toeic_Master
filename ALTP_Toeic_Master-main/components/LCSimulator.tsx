
import React, { useState, useRef, useEffect, useCallback } from 'react';
import YouTube, { YouTubePlayer, YouTubeEvent } from 'react-youtube';
import {
  Volume2, Play, Pause, Radio, Mic, Info, Upload, RotateCcw,
  PencilLine, Trash2, Video, Headphones, ListVideo,
  Clapperboard, Music, Plus, GripVertical, ChevronLeft, ChevronRight,
  FastForward, Rewind, Sparkles, SlidersHorizontal, Settings2,
  Repeat, Bookmark, BookmarkPlus, Save, FolderOpen, Link, FileText,
  VolumeX, Volume1, X, Clock, Youtube, Subtitles, Loader2
} from 'lucide-react';
import { Bookmark as BookmarkType, SubtitleCue, MediaFile, SavedPlaylist, MediaFileMetadata } from '../types';
import { useSubtitleSync } from '../hooks/useSubtitleSync';

// Extend MediaFile with local definition
interface MediaFileLocal {
  id: string;
  file?: File;
  url: string;
  name: string;
  type: 'audio' | 'video' | 'youtube';
  youtubeId?: string;
  duration?: number;
}

// Speed options
const SPEED_OPTIONS = [0.5, 0.7, 0.8, 1.0, 1.2, 1.4, 1.5, 1.75, 2.0];

// SRT Parser
const parseSRT = (srt: string): SubtitleCue[] => {
  const blocks = srt.trim().split(/\n\n+/);
  return blocks.map((block, i) => {
    const lines = block.split('\n');
    const timeMatch = lines[1]?.match(
      /(\d{2}):(\d{2}):(\d{2}),(\d{3})\s*-->\s*(\d{2}):(\d{2}):(\d{2}),(\d{3})/
    );
    if (!timeMatch) return null;

    const start = +timeMatch[1] * 3600 + +timeMatch[2] * 60 + +timeMatch[3] + +timeMatch[4] / 1000;
    const end = +timeMatch[5] * 3600 + +timeMatch[6] * 60 + +timeMatch[7] + +timeMatch[8] / 1000;
    const text = lines.slice(2).join('\n');

    return { id: `cue-${i}`, start, end, text };
  }).filter(Boolean) as SubtitleCue[];
};

// VTT Parser
const parseVTT = (vtt: string): SubtitleCue[] => {
  const lines = vtt.split('\n');
  const cues: SubtitleCue[] = [];
  let i = 0;

  // Skip WEBVTT header
  while (i < lines.length && !lines[i].includes('-->')) i++;

  while (i < lines.length) {
    const timeMatch = lines[i]?.match(
      /(\d{2}):(\d{2}):(\d{2})\.(\d{3})\s*-->\s*(\d{2}):(\d{2}):(\d{2})\.(\d{3})/
    ) || lines[i]?.match(
      /(\d{2}):(\d{2})\.(\d{3})\s*-->\s*(\d{2}):(\d{2})\.(\d{3})/
    );

    if (timeMatch) {
      let start: number, end: number;
      if (timeMatch.length === 9) {
        start = +timeMatch[1] * 3600 + +timeMatch[2] * 60 + +timeMatch[3] + +timeMatch[4] / 1000;
        end = +timeMatch[5] * 3600 + +timeMatch[6] * 60 + +timeMatch[7] + +timeMatch[8] / 1000;
      } else {
        start = +timeMatch[1] * 60 + +timeMatch[2] + +timeMatch[3] / 1000;
        end = +timeMatch[4] * 60 + +timeMatch[5] + +timeMatch[6] / 1000;
      }

      i++;
      let text = '';
      while (i < lines.length && lines[i].trim() !== '' && !lines[i].includes('-->')) {
        text += (text ? '\n' : '') + lines[i];
        i++;
      }

      cues.push({ id: `cue-${cues.length}`, start, end, text });
    } else {
      i++;
    }
  }

  return cues;
};

// Extract YouTube ID from URL
const extractYoutubeId = (url: string): string | null => {
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/,
    /^([a-zA-Z0-9_-]{11})$/
  ];

  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match) return match[1];
  }
  return null;
};

const LCSimulator: React.FC = () => {
  const [playlist, setPlaylist] = useState<MediaFileLocal[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1.0);
  const [volume, setVolume] = useState(1.0);
  const [showVolumeSlider, setShowVolumeSlider] = useState(false);

  // Audio effects
  const [reverbIntensity, setReverbIntensity] = useState(30);
  const [noiseIntensity, setNoiseIntensity] = useState(10);

  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  // A-B Loop
  const [loopStart, setLoopStart] = useState<number | null>(null);
  const [loopEnd, setLoopEnd] = useState<number | null>(null);
  const [isLooping, setIsLooping] = useState(false);

  // Bookmarks
  const [bookmarks, setBookmarks] = useState<BookmarkType[]>([]);
  const [showBookmarks, setShowBookmarks] = useState(false);

  // Current media (moved before subtitle hook for proper initialization)
  const currentMedia = playlist[currentIdx];

  // Subtitles - using custom hook for auto-sync
  const {
    subtitles,
    currentCue,
    isSubtitleVisible: showSubtitles,
    isLoading: isSubtitleLoading,
    setSubtitles,
    toggleSubtitleVisibility,
    setSubtitleVisible: setShowSubtitles,
    addManualSubtitles,
  } = useSubtitleSync({
    mediaId: currentMedia?.id || null,
    currentTime,
    autoLoad: true,
  });

  // YouTube URL input
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [showYoutubeInput, setShowYoutubeInput] = useState(false);

  // YouTube native captions toggle
  const [useYoutubeCaptions, setUseYoutubeCaptions] = useState(true);
  const savedTimeRef = useRef<number>(0);
  const wasPlayingRef = useRef<boolean>(false);

  // Saved Playlists
  const [savedPlaylists, setSavedPlaylists] = useState<SavedPlaylist[]>([]);
  const [showPlaylistManager, setShowPlaylistManager] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');

  // Drag and drop
  const [draggedIdx, setDraggedIdx] = useState<number | null>(null);

  // Player controls visibility (auto-hide)
  const [showControls, setShowControls] = useState(true);
  const controlsTimeoutRef = useRef<number | null>(null);

  // Refs
  const videoRef = useRef<HTMLVideoElement>(null);
  const youtubePlayerRef = useRef<YouTubePlayer | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<MediaElementAudioSourceNode | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const reverbNodeRef = useRef<ConvolverNode | null>(null);
  const dryGainRef = useRef<GainNode | null>(null);
  const wetGainRef = useRef<GainNode | null>(null);
  const noiseSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const noiseGainRef = useRef<GainNode | null>(null);
  const timeUpdateIntervalRef = useRef<number | null>(null);

  // Load bookmarks and playlists from localStorage
  useEffect(() => {
    const savedBookmarks = localStorage.getItem('lc_simulator_bookmarks');
    if (savedBookmarks) setBookmarks(JSON.parse(savedBookmarks));

    const savedPlaylistsData = localStorage.getItem('lc_simulator_playlists');
    if (savedPlaylistsData) setSavedPlaylists(JSON.parse(savedPlaylistsData));
  }, []);

  // Save bookmarks to localStorage
  useEffect(() => {
    localStorage.setItem('lc_simulator_bookmarks', JSON.stringify(bookmarks));
  }, [bookmarks]);

  // Save playlists to localStorage
  useEffect(() => {
    localStorage.setItem('lc_simulator_playlists', JSON.stringify(savedPlaylists));
  }, [savedPlaylists]);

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
      // Reverb only works for local media (not YouTube due to CORS)
      const wetVal = currentMedia?.type !== 'youtube' ? (reverbIntensity / 100) * 0.8 : 0;
      // Background noise works for all media types
      const noiseVal = (noiseIntensity / 100) * 0.15;
      wetGainRef.current?.gain.setTargetAtTime(wetVal, audioContextRef.current.currentTime, 0.1);
      noiseGainRef.current?.gain.setTargetAtTime(noiseVal, audioContextRef.current.currentTime, 0.1);

      // Update reverb impulse for better effect
      if (currentMedia?.type !== 'youtube') {
        updateReverbImpulse(reverbIntensity);
      }
    }
  }, [reverbIntensity, noiseIntensity, currentMedia?.type]);

  // A-B Loop handling in timeupdate
  const handleTimeUpdate = useCallback(() => {
    if (!currentMedia) return;

    if (currentMedia.type === 'youtube' && youtubePlayerRef.current) {
      const time = youtubePlayerRef.current.getCurrentTime();
      setCurrentTime(time);

      // A-B Loop for YouTube
      if (isLooping && loopEnd !== null && time >= loopEnd) {
        youtubePlayerRef.current.seekTo(loopStart || 0, true);
      }
    } else if (videoRef.current) {
      const time = videoRef.current.currentTime;
      setCurrentTime(time);

      // A-B Loop for local media
      if (isLooping && loopEnd !== null && time >= loopEnd) {
        videoRef.current.currentTime = loopStart || 0;
      }
    }

    // Note: currentCue is now handled by useSubtitleSync hook automatically
  }, [isLooping, loopStart, loopEnd, currentMedia]);

  // Setup time update interval for YouTube
  useEffect(() => {
    if (currentMedia?.type === 'youtube' && isPlaying) {
      timeUpdateIntervalRef.current = window.setInterval(handleTimeUpdate, 100);
    }
    return () => {
      if (timeUpdateIntervalRef.current) {
        clearInterval(timeUpdateIntervalRef.current);
      }
    };
  }, [currentMedia?.type, isPlaying, handleTimeUpdate]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []) as File[];
    const newMedia: MediaFileLocal[] = files.map((file: File) => ({
      id: Math.random().toString(36).substr(2, 9),
      file,
      url: URL.createObjectURL(file),
      name: file.name,
      type: file.type.startsWith('video') ? 'video' : 'audio'
    }));
    setPlaylist(prev => [...prev, ...newMedia]);
    if (playlist.length === 0) setCurrentIdx(0);
  };

  const handleSubtitleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      let parsedCues: SubtitleCue[] = [];
      if (file.name.endsWith('.srt')) {
        parsedCues = parseSRT(content);
      } else if (file.name.endsWith('.vtt')) {
        parsedCues = parseVTT(content);
      }
      // 수동 업로드 시 기존 자막과 병합
      if (parsedCues.length > 0) {
        addManualSubtitles(parsedCues);
      }
    };
    reader.readAsText(file);
  };

  const addYoutubeVideo = () => {
    const videoId = extractYoutubeId(youtubeUrl);
    if (!videoId) {
      alert('Invalid YouTube URL');
      return;
    }

    const newMedia: MediaFileLocal = {
      id: Math.random().toString(36).substr(2, 9),
      url: `https://www.youtube.com/watch?v=${videoId}`,
      name: `YouTube: ${videoId}`,
      type: 'youtube',
      youtubeId: videoId
    };

    setPlaylist(prev => [...prev, newMedia]);
    setYoutubeUrl('');
    setShowYoutubeInput(false);
    if (playlist.length === 0) setCurrentIdx(0);
  };

  const togglePlay = () => {
    if (!currentMedia) return;

    // Always initialize audio system for background noise (works for all media types)
    initAudioSystem();

    if (currentMedia.type === 'youtube') {
      if (isPlaying) {
        youtubePlayerRef.current?.pauseVideo();
      } else {
        youtubePlayerRef.current?.playVideo();
      }
    } else {
      if (isPlaying) {
        videoRef.current?.pause();
      } else {
        videoRef.current?.play();
      }
    }
    setIsPlaying(!isPlaying);
  };

  const onMediaEnd = () => {
    if (currentIdx < playlist.length - 1) {
      setCurrentIdx(currentIdx + 1);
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
    if (currentMedia?.type === 'youtube') {
      youtubePlayerRef.current?.seekTo(time, true);
    } else if (videoRef.current) {
      videoRef.current.currentTime = time;
    }
    setCurrentTime(time);
  };

  const seekToTime = (time: number) => {
    if (currentMedia?.type === 'youtube') {
      youtubePlayerRef.current?.seekTo(time, true);
    } else if (videoRef.current) {
      videoRef.current.currentTime = time;
    }
    setCurrentTime(time);
  };

  // A-B Loop controls
  const setLoopPointA = () => {
    setLoopStart(currentTime);
    if (loopEnd !== null && currentTime >= loopEnd) {
      setLoopEnd(null);
    }
  };

  const setLoopPointB = () => {
    if (loopStart !== null && currentTime > loopStart) {
      setLoopEnd(currentTime);
      setIsLooping(true);
    }
  };

  const clearLoop = () => {
    setLoopStart(null);
    setLoopEnd(null);
    setIsLooping(false);
  };

  // Bookmark controls
  const addBookmark = () => {
    if (!currentMedia) return;

    const label = prompt('Enter bookmark label:', `Bookmark at ${formatTime(currentTime)}`);
    if (!label) return;

    const newBookmark: BookmarkType = {
      id: Math.random().toString(36).substr(2, 9),
      time: currentTime,
      label,
      mediaId: currentMedia.id,
      createdAt: Date.now()
    };

    setBookmarks(prev => [...prev, newBookmark]);
  };

  const deleteBookmark = (id: string) => {
    setBookmarks(prev => prev.filter(b => b.id !== id));
  };

  const currentMediaBookmarks = bookmarks.filter(b => b.mediaId === currentMedia?.id);

  // Playlist management
  const saveCurrentPlaylist = () => {
    if (!newPlaylistName.trim() || playlist.length === 0) return;

    const playlistMeta: SavedPlaylist = {
      id: Math.random().toString(36).substr(2, 9),
      name: newPlaylistName,
      items: playlist.map(m => ({
        id: m.id,
        name: m.name,
        type: m.type,
        youtubeId: m.youtubeId,
        duration: m.duration
      })),
      createdAt: Date.now()
    };

    setSavedPlaylists(prev => [...prev, playlistMeta]);
    setNewPlaylistName('');
  };

  const loadPlaylist = (savedPlaylist: SavedPlaylist) => {
    // Only load YouTube items (can't restore local files)
    const youtubeItems = savedPlaylist.items.filter(i => i.type === 'youtube');
    const restoredMedia: MediaFileLocal[] = youtubeItems.map(item => ({
      id: item.id,
      url: `https://www.youtube.com/watch?v=${item.youtubeId}`,
      name: item.name,
      type: 'youtube' as const,
      youtubeId: item.youtubeId,
      duration: item.duration
    }));

    if (restoredMedia.length > 0) {
      setPlaylist(restoredMedia);
      setCurrentIdx(0);
      setShowPlaylistManager(false);
    } else {
      alert('This playlist only contains local files which cannot be restored.');
    }
  };

  const deletePlaylist = (id: string) => {
    setSavedPlaylists(prev => prev.filter(p => p.id !== id));
  };

  // Drag and drop handlers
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

  // YouTube event handlers
  const onYoutubeReady = (event: YouTubeEvent) => {
    youtubePlayerRef.current = event.target;
    setDuration(event.target.getDuration());
    event.target.setPlaybackRate(playbackRate);
    event.target.setVolume(volume * 100);

    // Restore saved position after caption toggle
    if (savedTimeRef.current > 0) {
      event.target.seekTo(savedTimeRef.current, true);
      setCurrentTime(savedTimeRef.current);
      if (wasPlayingRef.current) {
        event.target.playVideo();
      }
      savedTimeRef.current = 0;
      wasPlayingRef.current = false;
    }
  };

  // Toggle YouTube captions while preserving playback position
  const toggleYoutubeCaptions = () => {
    savedTimeRef.current = currentTime;
    wasPlayingRef.current = isPlaying;
    setUseYoutubeCaptions(!useYoutubeCaptions);
  };

  const onYoutubeStateChange = (event: YouTubeEvent) => {
    if (event.data === 0) { // ended
      onMediaEnd();
    }
    setIsPlaying(event.data === 1); // playing
  };

  // Media change effect
  useEffect(() => {
    if (currentMedia?.type !== 'youtube' && videoRef.current && currentMedia) {
      initAudioSystem();
      const ctx = audioContextRef.current!;
      if (!sourceNodeRef.current) {
        sourceNodeRef.current = ctx.createMediaElementSource(videoRef.current);
        sourceNodeRef.current.connect(gainNodeRef.current!);
      }
      videoRef.current.playbackRate = playbackRate;
      videoRef.current.volume = volume;

      if (isPlaying) {
        videoRef.current.play().catch(e => console.error("Auto-play blocked:", e));
      }
    }
  }, [currentIdx, currentMedia, playbackRate, volume]);

  // Update playback rate for YouTube
  useEffect(() => {
    if (currentMedia?.type === 'youtube' && youtubePlayerRef.current) {
      youtubePlayerRef.current.setPlaybackRate(playbackRate);
    }
  }, [playbackRate, currentMedia?.type]);

  // Update volume for YouTube
  useEffect(() => {
    if (currentMedia?.type === 'youtube' && youtubePlayerRef.current) {
      youtubePlayerRef.current.setVolume(volume * 100);
    }
  }, [volume, currentMedia?.type]);

  // Reset loop when media changes (subtitles are handled by hook)
  useEffect(() => {
    setLoopStart(null);
    setLoopEnd(null);
    setIsLooping(false);
  }, [currentIdx]);

  const VolumeIcon = volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;

  // Show controls and reset auto-hide timer
  const handlePlayerInteraction = useCallback(() => {
    setShowControls(true);

    // Clear existing timeout
    if (controlsTimeoutRef.current) {
      clearTimeout(controlsTimeoutRef.current);
    }

    // Hide controls after 3 seconds of inactivity
    controlsTimeoutRef.current = window.setTimeout(() => {
      if (isPlaying) {
        setShowControls(false);
      }
    }, 3000);
  }, [isPlaying]);

  // Always show controls when paused
  useEffect(() => {
    if (!isPlaying) {
      setShowControls(true);
      if (controlsTimeoutRef.current) {
        clearTimeout(controlsTimeoutRef.current);
      }
    } else {
      // Start auto-hide timer when playback starts
      handlePlayerInteraction();
    }
  }, [isPlaying, handlePlayerInteraction]);

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (controlsTimeoutRef.current) {
        clearTimeout(controlsTimeoutRef.current);
      }
    };
  }, []);

  return (
    <div className="max-w-7xl mx-auto grid lg:grid-cols-[1fr_400px] gap-8 animate-fadeIn">
      <div className="space-y-6">
        {/* Main Player */}
        <div
          className="bg-slate-900 rounded-[3rem] shadow-2xl overflow-hidden aspect-video relative flex items-center justify-center border-8 border-white cursor-pointer"
          onMouseMove={handlePlayerInteraction}
          onMouseEnter={handlePlayerInteraction}
          onClick={handlePlayerInteraction}
        >
          {currentMedia ? (
            currentMedia.type === 'youtube' ? (
              <div className="w-full h-full relative">
                <YouTube
                  key={`${currentMedia.youtubeId}-${useYoutubeCaptions}`}
                  videoId={currentMedia.youtubeId}
                  className="w-full h-full"
                  iframeClassName="w-full h-full"
                  opts={{
                    height: '100%',
                    width: '100%',
                    playerVars: {
                      controls: 0,
                      autoplay: isPlaying ? 1 : 0,
                      modestbranding: 1,
                      rel: 0,
                      cc_load_policy: useYoutubeCaptions ? 1 : 0,
                      cc_lang_pref: 'ko',
                      hl: 'ko',
                    },
                  }}
                  onReady={onYoutubeReady}
                  onStateChange={onYoutubeStateChange}
                />
                {/* Transparent overlay to capture mouse events over YouTube iframe */}
                <div
                  className="absolute inset-0 z-10 cursor-pointer"
                  onMouseMove={handlePlayerInteraction}
                  onMouseEnter={handlePlayerInteraction}
                  onClick={(e) => {
                    handlePlayerInteraction();
                    togglePlay();
                  }}
                />
              </div>
            ) : currentMedia.type === 'video' ? (
              <div className="w-full h-full relative">
                <video
                  ref={videoRef}
                  src={currentMedia.url}
                  className="w-full h-full object-contain"
                  onTimeUpdate={() => {
                    handleTimeUpdate();
                    if (videoRef.current) setCurrentTime(videoRef.current.currentTime);
                  }}
                  onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
                  onEnded={onMediaEnd}
                  playsInline
                />
                {/* Click overlay for local video */}
                <div
                  className="absolute inset-0 z-10 cursor-pointer"
                  onMouseMove={handlePlayerInteraction}
                  onMouseEnter={handlePlayerInteraction}
                  onClick={() => {
                    handlePlayerInteraction();
                    togglePlay();
                  }}
                />
              </div>
            ) : (
              <div className="flex flex-col items-center gap-8">
                <div className="w-32 h-32 bg-white/10 rounded-full flex items-center justify-center animate-pulse">
                  <Headphones className="w-16 h-16 text-indigo-400" />
                </div>
                <audio
                  ref={videoRef as any}
                  src={currentMedia.url}
                  onTimeUpdate={() => {
                    handleTimeUpdate();
                    if (videoRef.current) setCurrentTime((videoRef.current as HTMLAudioElement).currentTime);
                  }}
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
              <p className="text-slate-500 font-bold">Upload media or add YouTube URL</p>
            </div>
          )}

          {/* Subtitle display - only show for video, not audio */}
          {showSubtitles && currentCue && currentMedia?.type !== 'audio' && (
            <div className="absolute bottom-32 left-4 right-4 text-center z-20 pointer-events-none">
              <div className="inline-block bg-black/80 text-white px-6 py-3 rounded-2xl text-lg font-bold">
                {currentCue.text}
              </div>
            </div>
          )}

          {/* Player Controls Overlay */}
          <div className={`absolute bottom-0 left-0 right-0 p-8 bg-gradient-to-t from-black/80 via-black/40 to-transparent transition-opacity duration-300 z-20 ${showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
            <div className="flex flex-col gap-4">
              {/* Progress bar with loop markers */}
              <div className="relative">
                {loopStart !== null && (
                  <div
                    className="absolute top-0 h-full bg-indigo-500/30 pointer-events-none"
                    style={{
                      left: `${(loopStart / duration) * 100}%`,
                      width: loopEnd !== null ? `${((loopEnd - loopStart) / duration) * 100}%` : '2px'
                    }}
                  />
                )}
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
              </div>

              {/* Main controls */}
              <div className="flex justify-between items-center">
                <div className="flex items-center gap-4">
                  <button onClick={() => seekToTime(Math.max(0, currentTime - 5))} className="text-white/60 hover:text-white transition-colors">
                    <Rewind className="w-6 h-6" />
                  </button>
                  <button onClick={togglePlay} className="w-16 h-16 bg-white text-slate-900 rounded-full flex items-center justify-center hover:scale-105 active:scale-95 transition-all">
                    {isPlaying ? <Pause className="w-8 h-8" /> : <Play className="w-8 h-8 ml-1" />}
                  </button>
                  <button onClick={() => seekToTime(Math.min(duration, currentTime + 5))} className="text-white/60 hover:text-white transition-colors">
                    <FastForward className="w-6 h-6" />
                  </button>

                  {/* Volume control */}
                  <div className="relative flex items-center">
                    <button
                      onClick={() => setShowVolumeSlider(!showVolumeSlider)}
                      className="text-white/60 hover:text-white transition-colors p-2"
                    >
                      <VolumeIcon className="w-5 h-5" />
                    </button>
                    {showVolumeSlider && (
                      <div className="absolute bottom-full left-0 mb-2 bg-slate-800 p-3 rounded-xl">
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.01}
                          value={volume}
                          onChange={(e) => setVolume(parseFloat(e.target.value))}
                          className="w-24 h-1 bg-white/20 rounded-full appearance-none accent-indigo-500"
                        />
                      </div>
                    )}
                  </div>
                </div>

                {/* Speed options */}
                <div className="flex gap-1.5 flex-wrap justify-end">
                  {SPEED_OPTIONS.map(r => (
                    <button
                      key={r}
                      onClick={() => setPlaybackRate(r)}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-black transition-all ${playbackRate === r ? 'bg-indigo-600 text-white' : 'bg-white/10 text-white/40 hover:bg-white/20'}`}
                    >
                      {r}x
                    </button>
                  ))}
                </div>
              </div>

              {/* A-B Loop and Bookmark controls */}
              <div className="flex justify-between items-center">
                <div className="flex gap-2">
                  <button
                    onClick={setLoopPointA}
                    className={`px-3 py-1.5 rounded-lg text-[10px] font-black transition-all flex items-center gap-1.5 ${loopStart !== null ? 'bg-amber-500 text-white' : 'bg-white/10 text-white/60 hover:bg-white/20'}`}
                  >
                    <span className="w-4 h-4 rounded border-2 border-current flex items-center justify-center text-[8px]">A</span>
                    {loopStart !== null && formatTime(loopStart)}
                  </button>
                  <button
                    onClick={setLoopPointB}
                    disabled={loopStart === null}
                    className={`px-3 py-1.5 rounded-lg text-[10px] font-black transition-all flex items-center gap-1.5 disabled:opacity-30 ${loopEnd !== null ? 'bg-amber-500 text-white' : 'bg-white/10 text-white/60 hover:bg-white/20'}`}
                  >
                    <span className="w-4 h-4 rounded border-2 border-current flex items-center justify-center text-[8px]">B</span>
                    {loopEnd !== null && formatTime(loopEnd)}
                  </button>
                  {isLooping && (
                    <button onClick={clearLoop} className="px-3 py-1.5 bg-red-500/80 text-white rounded-lg text-[10px] font-black flex items-center gap-1.5">
                      <X className="w-3 h-3" /> Clear
                    </button>
                  )}
                  {isLooping && (
                    <div className="flex items-center gap-1.5 text-amber-400 text-[10px] font-black">
                      <Repeat className="w-4 h-4 animate-pulse" /> Loop Active
                    </div>
                  )}
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={addBookmark}
                    className="px-3 py-1.5 bg-white/10 text-white/60 hover:bg-white/20 rounded-lg text-[10px] font-black flex items-center gap-1.5"
                  >
                    <BookmarkPlus className="w-4 h-4" /> Bookmark
                  </button>
                  <button
                    onClick={() => setShowBookmarks(!showBookmarks)}
                    className={`px-3 py-1.5 rounded-lg text-[10px] font-black flex items-center gap-1.5 ${showBookmarks ? 'bg-indigo-600 text-white' : 'bg-white/10 text-white/60 hover:bg-white/20'}`}
                  >
                    <Bookmark className="w-4 h-4" /> {currentMediaBookmarks.length}
                  </button>
                </div>
              </div>

              {/* Bookmarks list */}
              {showBookmarks && currentMediaBookmarks.length > 0 && (
                <div className="bg-slate-800/90 rounded-xl p-3 space-y-2 max-h-32 overflow-y-auto">
                  {currentMediaBookmarks.map(b => (
                    <div key={b.id} className="flex items-center justify-between gap-2">
                      <button
                        onClick={() => seekToTime(b.time)}
                        className="flex-1 text-left px-3 py-2 bg-white/5 hover:bg-white/10 rounded-lg text-xs text-white font-bold truncate"
                      >
                        <Clock className="w-3 h-3 inline mr-2" />
                        {formatTime(b.time)} - {b.label}
                      </button>
                      <button onClick={() => deleteBookmark(b.id)} className="p-1.5 text-red-400 hover:bg-red-500/20 rounded">
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Audio Tuning and Subtitle Controls */}
        <div className="bg-white p-8 rounded-[3rem] shadow-sm border border-slate-100 grid md:grid-cols-2 gap-10">
          <div className="space-y-6">
            <h4 className="text-xs font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-indigo-500" /> Audio Fine-tuning
            </h4>
            <div className="space-y-6">
              <div className="space-y-3">
                <div className="flex justify-between text-[10px] font-black uppercase text-slate-500">
                  <span>Reverb Intensity</span>
                  <span className="text-indigo-600">{reverbIntensity}%</span>
                </div>
                <input
                  type="range"
                  value={reverbIntensity}
                  onChange={(e) => setReverbIntensity(parseInt(e.target.value))}
                  disabled={currentMedia?.type === 'youtube'}
                  className="w-full h-1.5 bg-slate-100 rounded-full appearance-none accent-indigo-500 disabled:opacity-30 disabled:cursor-not-allowed"
                />
                {currentMedia?.type === 'youtube' && (
                  <p className="text-[9px] text-amber-600 font-bold">⚠️ YouTube는 브라우저 보안 정책으로 잔향 효과 불가</p>
                )}
              </div>
              <div className="space-y-3">
                <div className="flex justify-between text-[10px] font-black uppercase text-slate-500">
                  <span>Background Noise</span>
                  <span className="text-indigo-600">{noiseIntensity}%</span>
                </div>
                <input type="range" value={noiseIntensity} onChange={(e) => setNoiseIntensity(parseInt(e.target.value))} className="w-full h-1.5 bg-slate-100 rounded-full appearance-none accent-indigo-500" />
                <p className="text-[9px] text-slate-400">고사장 배경 소음 (모든 미디어 적용 가능)</p>
              </div>
            </div>

            {/* Subtitle upload and toggle */}
            <div className="pt-4 border-t border-slate-100">
              <h4 className="text-xs font-black text-slate-400 uppercase tracking-widest flex items-center gap-2 mb-3">
                <Subtitles className="w-4 h-4 text-indigo-500" />
                자막 설정
                {isSubtitleLoading && <Loader2 className="w-3 h-3 animate-spin text-indigo-400" />}
              </h4>

              {/* YouTube native captions toggle */}
              {currentMedia?.type === 'youtube' && (
                <div className="flex items-center justify-between p-3 bg-red-50 rounded-xl mb-3 border border-red-100">
                  <div className="flex items-center gap-2">
                    <Youtube className="w-4 h-4 text-red-500" />
                    <span className="text-xs font-bold text-red-700">YouTube 자막 사용</span>
                  </div>
                  <button
                    onClick={toggleYoutubeCaptions}
                    className={`px-3 py-1.5 rounded-lg text-[10px] font-black transition-all ${useYoutubeCaptions ? 'bg-red-500 text-white' : 'bg-white text-red-500 border border-red-200'}`}
                  >
                    {useYoutubeCaptions ? 'ON' : 'OFF'}
                  </button>
                </div>
              )}

              {/* 수동 자막 업로드 - 로컬 영상용 또는 YouTube 추가 자막 */}
              {(currentMedia?.type !== 'youtube' || subtitles.length > 0) && (
                <div className="flex gap-2 mb-3">
                  <label className="flex-1 cursor-pointer">
                    <div className="px-4 py-2.5 bg-slate-50 hover:bg-indigo-50 border border-slate-200 hover:border-indigo-300 rounded-xl text-xs font-bold text-center transition-all">
                      {subtitles.length > 0 ? `${subtitles.length}개 자막 로드됨` : '자막 파일 업로드 (SRT/VTT)'}
                    </div>
                    <input type="file" accept=".srt,.vtt" className="hidden" onChange={handleSubtitleUpload} />
                  </label>
                  <button
                    onClick={toggleSubtitleVisibility}
                    className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${showSubtitles ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-500'}`}
                  >
                    <Subtitles className="w-4 h-4" />
                    {showSubtitles ? '자막 ON' : '자막 OFF'}
                  </button>
                </div>
              )}

              {/* YouTube 영상에서 수동 자막 업로드 옵션 */}
              {currentMedia?.type === 'youtube' && subtitles.length === 0 && (
                <label className="block cursor-pointer mb-3">
                  <div className="px-4 py-2.5 bg-slate-50 hover:bg-indigo-50 border border-slate-200 hover:border-indigo-300 rounded-xl text-xs font-bold text-center transition-all text-slate-500">
                    + 수동 자막 파일 추가 (SRT/VTT)
                  </div>
                  <input type="file" accept=".srt,.vtt" className="hidden" onChange={handleSubtitleUpload} />
                </label>
              )}

              {currentMedia?.type === 'youtube' && (
                <p className="text-[9px] text-slate-500 font-medium mb-2">
                  {useYoutubeCaptions
                    ? '✓ YouTube 내장 자막이 활성화되었습니다.'
                    : 'ⓘ YouTube 내장 자막이 비활성화되었습니다.'}
                </p>
              )}
              {subtitles.length > 0 && (
                <p className="text-[9px] text-emerald-600 font-bold flex items-center gap-1">
                  ✓ 수동 자막 {subtitles.length}개 로드됨 - 자막 ON/OFF로 표시 제어
                </p>
              )}
            </div>
          </div>

          <div className="bg-indigo-50 p-6 rounded-[2.5rem] flex flex-col justify-center">
            <div className="flex items-center gap-3 mb-3">
              <Sparkles className="w-5 h-5 text-indigo-600" />
              <h5 className="font-black text-indigo-900 text-sm">Learning Features</h5>
            </div>
            <ul className="text-xs text-indigo-700/70 font-bold leading-relaxed space-y-2">
              <li className="flex items-start gap-2">
                <span className="w-1.5 h-1.5 bg-indigo-400 rounded-full mt-1.5" />
                A-B loop for repeated listening practice
              </li>
              <li className="flex items-start gap-2">
                <span className="w-1.5 h-1.5 bg-indigo-400 rounded-full mt-1.5" />
                Bookmark key timestamps for review
              </li>
              <li className="flex items-start gap-2">
                <span className="w-1.5 h-1.5 bg-indigo-400 rounded-full mt-1.5" />
                YouTube support for online resources
              </li>
              <li className="flex items-start gap-2">
                <span className="w-1.5 h-1.5 bg-indigo-400 rounded-full mt-1.5" />
                SRT/VTT subtitles with click-to-seek
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* Playlist Panel */}
      <div className="bg-white rounded-[3rem] shadow-sm border border-slate-100 flex flex-col overflow-hidden">
        <div className="p-8 border-b border-slate-50 flex justify-between items-center">
          <h3 className="font-black text-slate-800 text-lg flex items-center gap-3">
            <ListVideo className="w-6 h-6 text-indigo-500" /> Playlist
          </h3>
          <div className="flex gap-2">
            <button
              onClick={() => setShowYoutubeInput(!showYoutubeInput)}
              className={`p-2 rounded-xl transition-all ${showYoutubeInput ? 'bg-red-100 text-red-600' : 'bg-slate-50 hover:bg-indigo-600 hover:text-white'}`}
            >
              <Youtube className="w-5 h-5" />
            </button>
            <button
              onClick={() => setShowPlaylistManager(!showPlaylistManager)}
              className={`p-2 rounded-xl transition-all ${showPlaylistManager ? 'bg-indigo-600 text-white' : 'bg-slate-50 hover:bg-indigo-600 hover:text-white'}`}
            >
              <FolderOpen className="w-5 h-5" />
            </button>
            <label className="cursor-pointer group">
              <div className="p-2 bg-slate-50 rounded-xl group-hover:bg-indigo-600 group-hover:text-white transition-all">
                <Plus className="w-5 h-5" />
              </div>
              <input type="file" multiple accept="audio/*,video/*" className="hidden" onChange={handleFileUpload} />
            </label>
          </div>
        </div>

        {/* YouTube URL Input */}
        {showYoutubeInput && (
          <div className="p-4 bg-red-50 border-b border-red-100">
            <div className="flex gap-2">
              <input
                type="text"
                value={youtubeUrl}
                onChange={(e) => setYoutubeUrl(e.target.value)}
                placeholder="Paste YouTube URL..."
                className="flex-1 px-4 py-2.5 bg-white border border-red-200 rounded-xl text-sm font-medium focus:outline-none focus:border-red-400"
              />
              <button
                onClick={addYoutubeVideo}
                className="px-4 py-2.5 bg-red-600 text-white rounded-xl text-xs font-black hover:bg-red-700 transition-all"
              >
                Add
              </button>
            </div>
          </div>
        )}

        {/* Playlist Manager */}
        {showPlaylistManager && (
          <div className="p-4 bg-indigo-50 border-b border-indigo-100 space-y-3">
            <div className="flex gap-2">
              <input
                type="text"
                value={newPlaylistName}
                onChange={(e) => setNewPlaylistName(e.target.value)}
                placeholder="Playlist name..."
                className="flex-1 px-4 py-2.5 bg-white border border-indigo-200 rounded-xl text-sm font-medium focus:outline-none focus:border-indigo-400"
              />
              <button
                onClick={saveCurrentPlaylist}
                disabled={!newPlaylistName.trim() || playlist.length === 0}
                className="px-4 py-2.5 bg-indigo-600 text-white rounded-xl text-xs font-black hover:bg-indigo-700 transition-all disabled:opacity-30"
              >
                <Save className="w-4 h-4" />
              </button>
            </div>
            {savedPlaylists.length > 0 && (
              <div className="space-y-2 max-h-32 overflow-y-auto">
                {savedPlaylists.map(p => (
                  <div key={p.id} className="flex items-center justify-between bg-white px-3 py-2 rounded-lg">
                    <button onClick={() => loadPlaylist(p)} className="flex-1 text-left text-sm font-bold text-slate-700 hover:text-indigo-600">
                      {p.name} ({p.items.length} items)
                    </button>
                    <button onClick={() => deletePlaylist(p.id)} className="p-1 text-red-400 hover:bg-red-50 rounded">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Playlist Items */}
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
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${item.type === 'youtube' ? 'bg-red-100 text-red-600' :
                  item.type === 'video' ? 'bg-purple-100 text-purple-600' :
                    'bg-blue-100 text-blue-600'
                  }`}>
                  {item.type === 'youtube' ? <Youtube className="w-5 h-5" /> :
                    item.type === 'video' ? <Clapperboard className="w-5 h-5" /> :
                      <Music className="w-5 h-5" />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className={`text-xs font-black truncate ${currentIdx === idx ? 'text-indigo-900' : 'text-slate-700'}`}>{item.name}</div>
                  <div className="text-[9px] text-slate-400 font-bold uppercase tracking-widest mt-0.5">
                    {item.type} {item.file && `• ${item.file.size > 1024 * 1024 ? (item.file.size / (1024 * 1024)).toFixed(1) + 'MB' : (item.file.size / 1024).toFixed(0) + 'KB'}`}
                  </div>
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
              <p className="text-sm font-bold">Add files or YouTube URLs<br />to build your playlist</p>
            </div>
          )}
        </div>

        {/* Subtitle Cues List (if subtitles loaded) */}
        {subtitles.length > 0 && (
          <div className="border-t border-slate-100 p-4 max-h-48 overflow-y-auto">
            <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 flex items-center gap-2">
              <FileText className="w-3.5 h-3.5" /> Subtitle Cues
            </h4>
            <div className="space-y-1">
              {subtitles.map(cue => (
                <button
                  key={cue.id}
                  onClick={() => seekToTime(cue.start)}
                  className={`w-full text-left px-3 py-2 rounded-lg text-xs transition-all ${currentCue?.id === cue.id
                    ? 'bg-indigo-100 text-indigo-700 font-bold'
                    : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
                    }`}
                >
                  <span className="text-[10px] text-slate-400 mr-2">{formatTime(cue.start)}</span>
                  {cue.text.substring(0, 50)}{cue.text.length > 50 ? '...' : ''}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default LCSimulator;
