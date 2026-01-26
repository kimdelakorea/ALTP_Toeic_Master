
import React, { useState, useEffect } from 'react';
import VocabSearch from './components/VocabSearch';
import MyVocab from './components/MyVocab';
import LCSimulator from './components/LCSimulator';
import StudyTutor from './components/StudyTutor';
import ConversationStorage from './components/ConversationStorage';
import LearningDashboard from './components/LearningDashboard';
import { SessionProvider } from './contexts/SessionContext';
import { Search, BookMarked, Headphones, GraduationCap, Archive, X, Calendar, MessageCircle, BarChart3, Timer } from 'lucide-react';
import { VocabItem, SavedConversation } from './types';

import ExamHallSimulator from './components/ExamHallSimulator';

const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'search' | 'vocab' | 'lc' | 'tutor' | 'storage' | 'dashboard' | 'exam'>('search');
  const [myVocab, setMyVocab] = useState<VocabItem[]>([]);
  const [savedConversations, setSavedConversations] = useState<SavedConversation[]>([]);

  const [selectedSavedConv, setSelectedSavedConv] = useState<SavedConversation | null>(null);
  const [lastSearchResult, setLastSearchResult] = useState<Partial<VocabItem> | null>(null);
  const [searchHistory, setSearchHistory] = useState<string[]>([]);

  useEffect(() => {
    const savedVocab = localStorage.getItem('toeic_my_vocab');
    if (savedVocab) setMyVocab(JSON.parse(savedVocab));

    const savedHistory = localStorage.getItem('toeic_search_history');
    if (savedHistory) setSearchHistory(JSON.parse(savedHistory));

    const savedLastResult = localStorage.getItem('toeic_last_search');
    if (savedLastResult) setLastSearchResult(JSON.parse(savedLastResult));

    const savedChats = localStorage.getItem('toeic_saved_chats');
    if (savedChats) setSavedConversations(JSON.parse(savedChats));
  }, []);

  useEffect(() => {
    localStorage.setItem('toeic_my_vocab', JSON.stringify(myVocab));
  }, [myVocab]);

  useEffect(() => {
    localStorage.setItem('toeic_search_history', JSON.stringify(searchHistory));
  }, [searchHistory]);

  // 대화 목록 변경 시 로컬 스토리지 자동 저장
  useEffect(() => {
    localStorage.setItem('toeic_saved_chats', JSON.stringify(savedConversations));
  }, [savedConversations]);

  // [New] 전역 학습 시간 추적 (대시보드 제외 모든 탭 사용 시간 기록)
  useEffect(() => {
    const timer = setInterval(() => {
      if (activeTab === 'dashboard') return; // 대시보드는 학습 시간에서 제외

      const now = new Date();
      const today = now.toISOString().split('T')[0];
      const currentHour = now.getHours();
      const savedStats = localStorage.getItem('toeic_learning_stats');
      const stats = savedStats ? JSON.parse(savedStats) : [];

      const todayIdx = stats.findIndex((s: { date: string }) => s.date === today);
      if (todayIdx >= 0) {
        stats[todayIdx].timeSpent = (stats[todayIdx].timeSpent || 0) + 1; // 1분 추가
        // 시간대별 학습 시간 기록
        if (!stats[todayIdx].hourlyData) {
          stats[todayIdx].hourlyData = {};
        }
        stats[todayIdx].hourlyData[currentHour] = (stats[todayIdx].hourlyData[currentHour] || 0) + 1;
      } else {
        stats.push({
          date: today,
          questionsCompleted: 0,
          vocabAdded: 0,
          timeSpent: 1,
          hourlyData: { [currentHour]: 1 },
        });
      }

      localStorage.setItem('toeic_learning_stats', JSON.stringify(stats.slice(-30)));
    }, 60000); // 1분마다 저장

    return () => clearInterval(timer);
  }, [activeTab]);

  const addToVocab = (item: VocabItem) => {
    // 중복 체크 (상태 의존)
    if (myVocab.some(v => v.word.toLowerCase() === item.word.toLowerCase())) return;

    // [Side Effect] 일일 학습 통계에 어휘 추가 기록 (Updater 밖에서 실행)
    const today = new Date().toISOString().split('T')[0];
    const savedStats = localStorage.getItem('toeic_learning_stats');
    const stats = savedStats ? JSON.parse(savedStats) : [];

    const todayIdx = stats.findIndex((s: { date: string }) => s.date === today);
    if (todayIdx >= 0) {
      stats[todayIdx].vocabAdded = (stats[todayIdx].vocabAdded || 0) + 1;
    } else {
      stats.push({
        date: today,
        questionsCompleted: 0,
        vocabAdded: 1,
        timeSpent: 0,
      });
    }

    localStorage.setItem('toeic_learning_stats', JSON.stringify(stats.slice(-30)));

    // 상태 업데이트
    setMyVocab(prev => [item, ...prev]);
  };

  const deleteFromVocab = (id: string) => {
    // [Side Effect] 삭제 대상 찾기 및 통계 업데이트 (Updater 밖에서 실행)
    const target = myVocab.find(v => v.id === id);

    if (target) {
      const addedDate = new Date(target.addedAt).toISOString().split('T')[0];
      const savedStats = localStorage.getItem('toeic_learning_stats');

      if (savedStats) {
        try {
          const stats = JSON.parse(savedStats);
          const targetStatIdx = stats.findIndex((s: any) => s.date === addedDate);

          if (targetStatIdx >= 0) {
            const currentVal = stats[targetStatIdx].vocabAdded || 0;
            if (currentVal > 0) {
              stats[targetStatIdx].vocabAdded = currentVal - 1;
              localStorage.setItem('toeic_learning_stats', JSON.stringify(stats));
            }
          }
        } catch (e) {
          console.error("Failed to update stats on delete", e);
        }
      }
    }

    // 상태 업데이트
    setMyVocab(prev => prev.filter(v => v.id !== id));
  };

  const updateHistory = (word: string) => {
    setSearchHistory(prev => {
      const filtered = prev.filter(w => w.toLowerCase() !== word.toLowerCase());
      const updated = [word, ...filtered].slice(0, 10);
      return updated;
    });
  };

  const saveConversation = (conv: SavedConversation) => {
    setSavedConversations(prev => [conv, ...prev]);
    setActiveTab('storage');
  };

  const deleteSavedConv = (id: string) => {
    setSavedConversations(prev => prev.filter(c => c.id !== id));
  };

  const renameConversation = (id: string, newTitle: string) => {
    setSavedConversations(prev => prev.map(c => c.id === id ? { ...c, title: newTitle } : c));
  };
  return (
    <SessionProvider>
      <div className="min-h-screen pb-20 bg-slate-50 font-sans selection:bg-blue-100 selection:text-blue-900">
        {selectedSavedConv && (
          <div className="fixed inset-0 z-[100] bg-slate-900/80 backdrop-blur-md flex items-center justify-center p-4">
            <div className="bg-white w-full max-w-4xl h-[85vh] rounded-[3rem] flex flex-col overflow-hidden shadow-2xl animate-pop">
              <div className="p-8 bg-slate-50 border-b flex justify-between items-center">
                <div>
                  <h3 className="text-2xl font-black text-slate-800 mb-1">{selectedSavedConv.title}</h3>
                  <div className="flex items-center gap-3 text-xs text-slate-400 font-bold uppercase tracking-widest">
                    <span className="flex items-center gap-1"><Calendar className="w-3.5 h-3.5" /> {new Date(selectedSavedConv.timestamp).toLocaleString()}</span>
                    <span className="w-1 h-1 bg-slate-300 rounded-full"></span>
                    <span className="flex items-center gap-1 text-blue-500"><MessageCircle className="w-3.5 h-3.5" /> {selectedSavedConv.isIntegrated ? '다중 문제 통합 복기' : '개별 문제 복기'}</span>
                  </div>
                </div>
                <button onClick={() => setSelectedSavedConv(null)} className="p-4 hover:bg-white rounded-2xl transition-all"><X className="w-6 h-6 text-slate-400" /></button>
              </div>
              <div className="flex-1 overflow-y-auto p-10 space-y-8">
                {/* 복기 상세에서 지문 및 문제 표시 */}
                <div className="bg-blue-50/50 p-6 rounded-3xl border border-blue-100 mb-6">
                  <h4 className="text-xs font-black text-blue-600 uppercase tracking-widest mb-4 flex items-center gap-2">
                    <Search className="w-4 h-4" /> 복기 대상 문제 정보
                  </h4>
                  {Array.isArray(selectedSavedConv.question) ? (
                    <div className="space-y-4">
                      {selectedSavedConv.question.map((q, idx) => (
                        <div key={idx} className="bg-white p-4 rounded-2xl shadow-sm border border-slate-100">
                          <div className="text-xs font-black text-slate-400 mb-2">문제 {q.questionNumber || idx + 1}</div>
                          {q.passage && <div className="text-sm text-slate-600 bg-slate-50 p-3 rounded-xl mb-2 italic">"{q.passage}"</div>}
                          <div className="font-bold text-slate-800">{q.text}</div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-100">
                      {selectedSavedConv.question.passage && <div className="text-sm text-slate-600 bg-slate-50 p-3 rounded-xl mb-2 italic">"{selectedSavedConv.question.passage}"</div>}
                      <div className="font-bold text-slate-800">{selectedSavedConv.question.text}</div>
                    </div>
                  )}
                </div>

                <div className="space-y-6">
                  {selectedSavedConv.messages.map((m, i) => (
                    <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                      <div className={`max-w-[85%] p-6 rounded-3xl text-sm leading-relaxed shadow-sm ${m.role === 'user' ? 'bg-blue-600 text-white rounded-tr-none' : 'bg-white text-slate-700 rounded-tl-none border border-slate-100'}`}>
                        <div className="whitespace-pre-wrap font-bold">{m.content}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        <header className="bg-white/80 backdrop-blur-lg border-b border-slate-200 sticky top-0 z-50 shadow-sm">
          <div className="max-w-7xl mx-auto px-6 h-20 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center shadow-lg"><span className="text-white font-black text-xl">T</span></div>
              <h1 className="text-xl font-black bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent">토익 마스터</h1>
            </div>
            <nav className="flex items-center gap-1.5 md:gap-3 overflow-x-auto">
              <button onClick={() => setActiveTab('search')} className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-black transition-all ${activeTab === 'search' ? 'bg-blue-600 text-white shadow-lg' : 'text-slate-500 hover:bg-slate-50'}`}><Search className="w-4 h-4" /><span className="hidden lg:inline">단어 분석</span></button>
              <button onClick={() => setActiveTab('vocab')} className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-black transition-all ${activeTab === 'vocab' ? 'bg-indigo-600 text-white shadow-lg' : 'text-slate-500 hover:bg-slate-50'}`}><BookMarked className="w-4 h-4" /><span className="hidden lg:inline">단어장</span></button>
              <button onClick={() => setActiveTab('lc')} className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-black transition-all ${activeTab === 'lc' ? 'bg-purple-600 text-white shadow-lg' : 'text-slate-500 hover:bg-slate-50'}`}><Headphones className="w-4 h-4" /><span className="hidden lg:inline">청취 플레이어</span></button>
              <button onClick={() => setActiveTab('exam')} className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-black transition-all ${activeTab === 'exam' ? 'bg-rose-600 text-white shadow-lg' : 'text-slate-500 hover:bg-slate-50'}`}><Timer className="w-4 h-4" /><span className="hidden lg:inline">고사장 시뮬레이터</span></button>
              <button onClick={() => setActiveTab('tutor')} className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-black transition-all ${activeTab === 'tutor' ? 'bg-emerald-600 text-white shadow-lg' : 'text-slate-500 hover:bg-slate-50'}`}><GraduationCap className="w-4 h-4" /><span className="hidden lg:inline">AI 튜터</span></button>
              <button onClick={() => setActiveTab('dashboard')} className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-black transition-all ${activeTab === 'dashboard' ? 'bg-pink-600 text-white shadow-lg' : 'text-slate-500 hover:bg-slate-50'}`}><BarChart3 className="w-4 h-4" /><span className="hidden lg:inline">학습 분석</span></button>
              <button onClick={() => setActiveTab('storage')} className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-black transition-all ${activeTab === 'storage' ? 'bg-amber-600 text-white shadow-lg' : 'text-slate-500 hover:bg-slate-50'}`}><Archive className="w-4 h-4" /><span className="hidden lg:inline">저장소</span></button>
            </nav>
          </div>
        </header>

        <main className="max-w-7xl mx-auto px-6 py-12">
          <div className="mb-12">
            <h2 className="text-4xl font-black text-slate-900 tracking-tighter">
              {activeTab === 'search' && '토익 단어 정밀 분석'}
              {activeTab === 'vocab' && '나만의 단어장'}
              {activeTab === 'lc' && '청취 학습 플레이어'}
              {activeTab === 'exam' && '고사장 소음 시뮬레이터'}
              {activeTab === 'tutor' && 'AI 1:1 순차 오답 코칭'}
              {activeTab === 'dashboard' && '학습 분석 대시보드'}
              {activeTab === 'storage' && '학습 복기 저장소'}
            </h2>
            <p className="text-slate-500 font-bold mt-2">최첨단 AI 기술로 토익 정복을 지원합니다.</p>
          </div>

          <div className={activeTab === 'search' ? 'block' : 'hidden'}>
            <VocabSearch onAdd={addToVocab} onDelete={deleteFromVocab} vocabList={myVocab} lastResult={lastSearchResult} setLastResult={setLastSearchResult} history={searchHistory} updateHistory={updateHistory} />
          </div>
          <div className={activeTab === 'vocab' ? 'block' : 'hidden'}>
            <MyVocab vocabList={myVocab} onDelete={deleteFromVocab} />
          </div>
          <div className={activeTab === 'lc' ? 'block' : 'hidden'}>
            <LCSimulator />
          </div>
          <div className={activeTab === 'exam' ? 'block' : 'hidden'}>
            <ExamHallSimulator onSave={saveConversation} />
          </div>
          <div className={activeTab === 'tutor' ? 'block' : 'hidden'}>
            <StudyTutor onSave={saveConversation} onAddVocab={addToVocab} />
          </div>
          <div className={activeTab === 'dashboard' ? 'block' : 'hidden'}>
            <LearningDashboard
              vocabCount={myVocab.length}
              onResetData={() => {
                // localStorage에서 다시 읽어서 상태 갱신  
                const savedVocab = localStorage.getItem('toeic_my_vocab');
                setMyVocab(savedVocab ? JSON.parse(savedVocab) : []);

                const savedChats = localStorage.getItem('toeic_saved_chats');
                setSavedConversations(savedChats ? JSON.parse(savedChats) : []);

                const savedHistory = localStorage.getItem('toeic_search_history');
                setSearchHistory(savedHistory ? JSON.parse(savedHistory) : []);
              }}
            />
          </div>
          <div className={activeTab === 'storage' ? 'block' : 'hidden'}>
            <ConversationStorage conversations={savedConversations} onDelete={deleteSavedConv} onView={setSelectedSavedConv} onRename={renameConversation} />
          </div>
        </main>

        <div className="fixed bottom-0 left-0 right-0 bg-white/60 backdrop-blur-md border-t border-slate-200 p-4 text-center text-[10px] text-slate-400 font-bold tracking-widest uppercase">
          UPSTAGE SOLAR API • MULTIMEDIA AI TUTOR INTERFACE
        </div>
      </div >
    </SessionProvider >
  );
};

export default App;
