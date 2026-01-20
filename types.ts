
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
