
export interface VocabItem {
  id: string;
  word: string;
  meaning: string;
  exampleSentence?: string;
  idioms?: string[];
  collocations?: string[];
  pairings?: string[];
  addedAt: number;
}

export interface QuestionData {
  id?: string;
  questionNumber?: string;
  text: string;
  passage?: string; 
  options: {
    A: string;
    B: string;
    C: string;
    D: string;
  };
  part: 5 | 6 | 7;
}

export type TutorState = 'idle' | 'analyzing' | 'asking_reason' | 'correcting' | 'feedback' | 'done';

export interface Message {
  role: 'user' | 'assistant';
  content: string;
}

export interface SavedConversation {
  id: string;
  title: string;
  timestamp: number;
  question: QuestionData | QuestionData[]; 
  messages: Message[];
  isIntegrated?: boolean; 
}

// 신규 추가 타입
export type ExamPreset = 'rural' | 'winter' | 'roadside' | 'nervous' | 'custom';

export interface ExamSession {
  type: 'morning' | 'afternoon';
  startTime: number;
  status: 'entry' | 'ot' | 'break' | 'check' | 'lc' | 'rc' | 'finished';
}

// A-B Loop Region
export interface LoopRegion {
  start: number;
  end: number;
}

// Bookmark for media timestamps
export interface Bookmark {
  id: string;
  time: number;
  label: string;
  mediaId: string;
  createdAt: number;
}

// Subtitle Cue for SRT/VTT
export interface SubtitleCue {
  id: string;
  start: number;
  end: number;
  text: string;
}

// Media file metadata (File object excluded for localStorage)
export interface MediaFileMetadata {
  id: string;
  name: string;
  type: 'audio' | 'video' | 'youtube';
  youtubeId?: string;
  duration?: number;
}

// Saved playlist
export interface SavedPlaylist {
  id: string;
  name: string;
  items: MediaFileMetadata[];
  createdAt: number;
}

// Extended MediaFile interface with YouTube support
export interface MediaFile {
  id: string;
  url: string;
  name: string;
  type: 'audio' | 'video' | 'youtube';
  file?: File;
  youtubeId?: string;
  thumbnail?: string;
  duration?: number;
}
