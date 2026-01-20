
import React, { useState, useCallback, useEffect } from 'react';
import { Search, Plus, Loader2, Sparkles, Minus, History, X } from 'lucide-react';
import { VocabItem } from '../types';
import { searchVocab } from '../services/api';

interface Props {
  onAdd: (item: VocabItem) => void;
  onDelete: (id: string) => void;
  vocabList: VocabItem[];
  lastResult: Partial<VocabItem> | null;
  setLastResult: (result: Partial<VocabItem> | null) => void;
  history: string[];
  updateHistory: (word: string) => void;
}

const VocabSearch: React.FC<Props> = ({ 
  onAdd, 
  onDelete, 
  vocabList, 
  lastResult, 
  setLastResult,
  history,
  updateHistory 
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [isSearching, setIsSearching] = useState(false);

  const handleSearch = useCallback(async (wordToSearch?: string) => {
    const target = (wordToSearch || searchTerm).trim().toLowerCase();
    if (!target) return;
    
    setIsSearching(true);
    try {
      const result = await searchVocab(target);
      const finalResult = { ...result, word: target };
      setLastResult(finalResult);
      updateHistory(target);
      setSearchTerm(target);
    } catch (error) {
      console.error(error);
      alert("검색에 실패했습니다. 다시 시도해주세요.");
    } finally {
      setIsSearching(false);
    }
  }, [searchTerm, setLastResult, updateHistory]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleSearch();
    }
  };

  const existingItem = lastResult?.word 
    ? vocabList.find(v => v.word.toLowerCase() === lastResult.word?.toLowerCase())
    : null;

  const handleToggleVocab = () => {
    if (!lastResult || !lastResult.word) return;
    
    if (existingItem) {
      onDelete(existingItem.id);
    } else {
      const newItem: VocabItem = {
        id: Date.now().toString(),
        word: lastResult.word.toLowerCase(),
        meaning: lastResult.meaning || '',
        exampleSentence: lastResult.exampleSentence,
        idioms: lastResult.idioms,
        collocations: lastResult.collocations,
        pairings: lastResult.pairings,
        addedAt: Date.now(),
      };
      onAdd(newItem);
    }
  };

  // Helper to highlight the target word in text
  const highlightWord = (text: string, word: string) => {
    if (!word || !text) return text;
    const parts = text.split(new RegExp(`(${word})`, 'gi'));
    return parts.map((part, i) => 
      part.toLowerCase() === word.toLowerCase() 
        ? <span key={i} className="text-blue-600 font-bold underline decoration-blue-200">{part}</span> 
        : part
    );
  };

  return (
    <div className="max-w-4xl mx-auto grid md:grid-cols-[1.2fr_0.8fr] gap-8 animate-fadeIn">
      {/* Search & Result Section */}
      <div className="space-y-6">
        {/* Search Bar */}
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
          <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
            <Search className="w-5 h-5 text-blue-500" />
            단어 정밀 분석기
          </h2>
          <div className="flex gap-2">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="분석할 단어 입력 (예: implementation)"
              className="flex-1 p-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-blue-500 outline-none transition-all"
            />
            <button
              onClick={() => handleSearch()}
              disabled={isSearching}
              className="bg-blue-600 text-white px-6 py-3 rounded-xl hover:bg-blue-700 transition-colors disabled:opacity-50 flex items-center gap-2"
            >
              {isSearching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              분석
            </button>
          </div>
        </div>

        {/* Analysis Result */}
        <div className="space-y-4">
          {lastResult ? (
            <div className="bg-white p-8 rounded-3xl shadow-lg border-t-4 border-t-blue-500 space-y-6 relative overflow-hidden">
              <div className="flex flex-col sm:flex-row justify-between items-start gap-4">
                <div>
                  <h4 className="text-4xl font-black text-slate-800 lowercase tracking-tight mb-2">
                    {lastResult.word}
                  </h4>
                  <p className="text-xl text-slate-600 font-medium">{lastResult.meaning}</p>
                </div>
                <button
                  onClick={handleToggleVocab}
                  className={`flex items-center gap-2 px-5 py-2.5 rounded-2xl font-bold transition-all shadow-md shrink-0 w-full sm:w-auto justify-center ${
                    existingItem 
                    ? 'bg-emerald-600 text-white hover:bg-emerald-700 hover:-translate-y-0.5 shadow-emerald-100' 
                    : 'bg-blue-600 text-white hover:bg-blue-700 hover:-translate-y-0.5 shadow-blue-100'
                  }`}
                >
                  {existingItem ? <Minus className="w-5 h-5" /> : <Plus className="w-5 h-5" />}
                  {existingItem ? '단어장에서 삭제' : '단어장에 추가'}
                </button>
              </div>

              <div 
                className="p-4 bg-slate-50 rounded-2xl border-l-4 border-l-slate-300 text-slate-700 leading-relaxed text-lg"
                style={{ fontFamily: "'Times New Roman', Times, serif" }}
              >
                {highlightWord(lastResult.exampleSentence || '', lastResult.word || '')}
              </div>

              <div className="grid gap-6">
                <section className="bg-blue-50/50 p-5 rounded-2xl border border-blue-100/50">
                  <h5 className="text-sm font-bold text-blue-700 mb-3 flex items-center gap-2 uppercase tracking-wider">
                    기출 관용구 & 콜로케이션
                  </h5>
                  <ul className="space-y-2">
                    {[...(lastResult.idioms || []), ...(lastResult.collocations || [])].map((item, i) => (
                      <li key={i} className="text-sm text-slate-700 flex gap-2">
                        <span className="text-blue-300 font-bold">•</span>
                        {item}
                      </li>
                    ))}
                  </ul>
                </section>

                <section className="bg-emerald-50/50 p-5 rounded-2xl border border-emerald-100/50">
                  <h5 className="text-sm font-bold text-emerald-700 mb-3 flex items-center gap-2 uppercase tracking-wider">
                    주요 결합 단어 (Pairings)
                  </h5>
                  <div className="flex flex-wrap gap-2">
                    {lastResult.pairings?.map((p, i) => (
                      <span key={i} className="px-3 py-1.5 bg-white text-emerald-700 rounded-xl text-xs font-bold border border-emerald-100 shadow-sm">
                        {p}
                      </span>
                    ))}
                  </div>
                </section>
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-3xl p-16 flex flex-col items-center justify-center text-slate-400 border-2 border-dashed border-slate-100">
              <Sparkles className="w-16 h-16 mb-4 text-blue-100" />
              <h3 className="text-lg font-bold text-slate-300">토익 기출 데이터를 분석해 드립니다</h3>
              <p className="text-sm">단어를 입력하고 기출 패턴을 확인하세요</p>
            </div>
          )}
        </div>
      </div>

      {/* History Section */}
      <div className="space-y-4">
        <h3 className="text-sm font-bold text-slate-500 flex items-center gap-2 uppercase tracking-widest px-2">
          <History className="w-4 h-4" /> 최근 검색 기록
        </h3>
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden divide-y divide-slate-50">
          {history.length > 0 ? (
            history.map((word, idx) => (
              <div 
                key={idx}
                onClick={() => handleSearch(word)}
                className="p-4 flex items-center justify-between hover:bg-slate-50 cursor-pointer transition-colors group"
              >
                <span className="font-semibold text-slate-700 group-hover:text-blue-600 lowercase">{word}</span>
                <div className="flex items-center gap-2">
                   {vocabList.some(v => v.word.toLowerCase() === word.toLowerCase()) && (
                     <span className="w-2 h-2 bg-emerald-500 rounded-full" title="저장됨" />
                   )}
                   <Search className="w-4 h-4 text-slate-300 group-hover:text-blue-400 opacity-0 group-hover:opacity-100 transition-all" />
                </div>
              </div>
            ))
          ) : (
            <div className="p-12 text-center text-slate-300 italic text-sm">
              검색 기록이 없습니다
            </div>
          )}
        </div>
        {history.length > 0 && (
          <p className="text-[10px] text-slate-400 text-center">최근 10개의 검색 기록만 표시됩니다</p>
        )}
      </div>
    </div>
  );
};

export default VocabSearch;
