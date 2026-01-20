
import React, { useState, useEffect } from 'react';
import { Book, Trash2, RefreshCw, Bookmark, Sparkles, ChevronRight } from 'lucide-react';
import { VocabItem } from '../types';

interface Props {
  vocabList: VocabItem[];
  onDelete: (id: string) => void;
}

const MyVocab: React.FC<Props> = ({ vocabList, onDelete }) => {
  const [reminders, setReminders] = useState<VocabItem[]>([]);
  const [selectedVocab, setSelectedVocab] = useState<VocabItem | null>(null);

  const refreshReminders = () => {
    if (vocabList.length === 0) return;
    const shuffled = [...vocabList].sort(() => 0.5 - Math.random());
    setReminders(shuffled.slice(0, 3));
  };

  // Auto-select first word or update selected if deleted
  useEffect(() => {
    if (vocabList.length > 0 && !selectedVocab) {
      setSelectedVocab(vocabList[0]);
    }
    if (selectedVocab && !vocabList.find(v => v.id === selectedVocab.id)) {
      setSelectedVocab(vocabList[0] || null);
    }
  }, [vocabList, selectedVocab]);

  // Helper to highlight the target word in text
  const highlightWord = (text: string, word: string) => {
    if (!word || !text) return text;
    const parts = text.split(new RegExp(`(${word})`, 'gi'));
    return parts.map((part, i) => 
      part.toLowerCase() === word.toLowerCase() 
        ? <span key={i} className="text-indigo-600 font-bold underline decoration-indigo-100">{part}</span> 
        : part
    );
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 animate-fadeIn">
      {/* Top Section: Reminders */}
      <div className="flex justify-between items-center px-2">
        <h3 className="text-lg font-bold text-slate-700 flex items-center gap-2">
          <Book className="w-5 h-5 text-indigo-500" />
          저장된 단어 {vocabList.length}개
        </h3>
        <button
          onClick={refreshReminders}
          className="flex items-center gap-1.5 px-4 py-2 bg-white text-indigo-600 rounded-xl border border-indigo-100 hover:bg-indigo-50 transition-all text-sm font-bold shadow-sm"
        >
          <RefreshCw className="w-4 h-4" /> 랜덤 리마인드
        </button>
      </div>

      {reminders.length > 0 && (
        <div className="bg-gradient-to-r from-amber-50 to-orange-50 p-6 rounded-3xl border border-amber-100 shadow-sm animate-bounce-short">
          <div className="flex items-center gap-2 mb-4">
            <Sparkles className="w-5 h-5 text-amber-500" />
            <h4 className="text-amber-800 text-sm font-black uppercase tracking-widest">오늘의 복습 단어</h4>
          </div>
          <div className="grid sm:grid-cols-3 gap-4">
            {reminders.map(r => (
              <div 
                key={r.id} 
                onClick={() => setSelectedVocab(r)}
                className="bg-white p-4 rounded-2xl shadow-sm border border-amber-200 cursor-pointer hover:shadow-md transition-all group"
              >
                <div className="text-lg font-black text-slate-800 group-hover:text-amber-600 lowercase">{r.word}</div>
                <div className="text-sm text-slate-500">{r.meaning}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid md:grid-cols-[1fr_1.5fr] gap-6">
        {/* Left: List */}
        <div className="bg-white rounded-3xl shadow-sm border border-slate-100 overflow-hidden flex flex-col h-[500px]">
          {vocabList.length > 0 ? (
            <ul className="divide-y divide-slate-50 overflow-y-auto">
              {vocabList.map(v => (
                <li 
                  key={v.id} 
                  onClick={() => setSelectedVocab(v)}
                  className={`p-4 cursor-pointer transition-all flex items-center justify-between group ${
                    selectedVocab?.id === v.id ? 'bg-indigo-50/80 border-l-4 border-indigo-500' : 'hover:bg-slate-50 border-l-4 border-transparent'
                  }`}
                >
                  <div className="flex-1">
                    <h4 className={`font-bold transition-colors lowercase ${selectedVocab?.id === v.id ? 'text-indigo-700' : 'text-slate-800 group-hover:text-indigo-600'}`}>
                      {v.word}
                    </h4>
                    <p className="text-xs text-slate-500 truncate">{v.meaning}</p>
                  </div>
                  <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onDelete(v.id);
                      }}
                      className="p-1.5 text-slate-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <ChevronRight className="w-4 h-4 text-slate-300" />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="p-16 text-center text-slate-400 h-full flex flex-col items-center justify-center">
              <Book className="w-12 h-12 mb-2 opacity-10" />
              <p className="font-bold">단어장이 비어 있습니다</p>
              <p className="text-xs mt-1">단어 분석 탭에서 단어를 추가해 보세요</p>
            </div>
          )}
        </div>

        {/* Right: Detailed Info Area (Selected) */}
        <div className="h-[500px]">
          {selectedVocab ? (
            <div className="bg-white p-8 rounded-3xl shadow-sm border border-indigo-100 h-full overflow-y-auto space-y-6 animate-fadeIn">
              <div className="flex items-center gap-3 mb-2">
                <Bookmark className="w-6 h-6 text-indigo-600" />
                <h3 className="text-2xl font-black text-slate-800">기출 상세 분석</h3>
              </div>
              
              <div className="border-b border-slate-100 pb-4">
                <h4 className="text-4xl font-black text-indigo-700 lowercase tracking-tighter mb-1">{selectedVocab.word}</h4>
                <p className="text-xl text-slate-600 font-medium">{selectedVocab.meaning}</p>
              </div>

              <div className="space-y-6">
                <section>
                  <h5 className="text-xs font-black text-indigo-500 uppercase tracking-widest mb-3 flex items-center gap-2">
                    <div className="w-1.5 h-1.5 bg-indigo-500 rounded-full" />
                    토익 기출 관용구 & 콜로케이션
                  </h5>
                  <div className="grid gap-2">
                    {[...(selectedVocab.idioms || []), ...(selectedVocab.collocations || [])].map((item, i) => (
                      <div key={i} className="bg-indigo-50/50 p-3.5 rounded-2xl border border-indigo-100 text-sm text-slate-700 font-medium leading-relaxed">
                        {item}
                      </div>
                    ))}
                  </div>
                </section>

                {selectedVocab.pairings && selectedVocab.pairings.length > 0 && (
                  <section>
                    <h5 className="text-xs font-black text-emerald-600 uppercase tracking-widest mb-3 flex items-center gap-2">
                      <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full" />
                      자주 결합하는 단어 (Pairing)
                    </h5>
                    <div className="flex flex-wrap gap-2">
                      {selectedVocab.pairings.map((p, i) => (
                        <span key={i} className="px-3 py-1.5 bg-emerald-50 text-emerald-700 border border-emerald-100 rounded-xl text-xs font-black shadow-sm lowercase">
                          {p}
                        </span>
                      ))}
                    </div>
                  </section>
                )}

                {selectedVocab.exampleSentence && (
                  <section className="bg-slate-50 p-5 rounded-2xl">
                     <h5 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-2">기출 스타일 예문</h5>
                     <p 
                       className="text-slate-700 leading-relaxed text-lg"
                       style={{ fontFamily: "'Times New Roman', Times, serif" }}
                     >
                       {highlightWord(selectedVocab.exampleSentence, selectedVocab.word)}
                     </p>
                  </section>
                )}
              </div>
            </div>
          ) : (
            <div className="bg-slate-50/50 rounded-3xl h-full border-2 border-dashed border-slate-200 flex flex-col items-center justify-center text-slate-300">
              <Sparkles className="w-12 h-12 mb-2 opacity-20" />
              <p className="font-bold">상세 정보가 이곳에 표시됩니다</p>
              <p className="text-xs">왼쪽 목록에서 단어를 선택해 주세요</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default MyVocab;
