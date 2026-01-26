
import React, { useState, useEffect, useMemo } from 'react';
import { Book, Trash2, RefreshCw, Bookmark, Sparkles, ChevronRight, Search, Download, SortAsc, SortDesc, Calendar, ArrowUpAZ } from 'lucide-react';
import { VocabItem } from '../types';

interface Props {
  vocabList: VocabItem[];
  onDelete: (id: string) => void;
}

type SortOption = 'date-desc' | 'date-asc' | 'alpha-asc' | 'alpha-desc';

const MyVocab: React.FC<Props> = ({ vocabList, onDelete }) => {
  const [reminders, setReminders] = useState<VocabItem[]>([]);
  const [selectedVocab, setSelectedVocab] = useState<VocabItem | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [sortOption, setSortOption] = useState<SortOption>('date-desc');
  const [showExportMenu, setShowExportMenu] = useState(false);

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

  // Filter and sort vocabulary list
  const filteredAndSortedList = useMemo(() => {
    let result = vocabList;

    // Filter by search term
    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase();
      result = result.filter(v =>
        v.word.toLowerCase().includes(term) ||
        v.meaning.toLowerCase().includes(term) ||
        v.exampleSentence?.toLowerCase().includes(term) ||
        v.idioms?.some(i => i.toLowerCase().includes(term)) ||
        v.collocations?.some(c => c.toLowerCase().includes(term)) ||
        v.pairings?.some(p => p.toLowerCase().includes(term))
      );
    }

    // Sort
    switch (sortOption) {
      case 'date-desc':
        result = [...result].sort((a, b) => b.addedAt - a.addedAt);
        break;
      case 'date-asc':
        result = [...result].sort((a, b) => a.addedAt - b.addedAt);
        break;
      case 'alpha-asc':
        result = [...result].sort((a, b) => a.word.localeCompare(b.word));
        break;
      case 'alpha-desc':
        result = [...result].sort((a, b) => b.word.localeCompare(a.word));
        break;
    }

    return result;
  }, [vocabList, searchTerm, sortOption]);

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

  // Export functions
  const exportToCSV = () => {
    const headers = ['Word', 'Meaning', 'Example Sentence', 'Idioms', 'Collocations', 'Pairings', 'Added At'];
    const rows = vocabList.map(v => [
      v.word,
      v.meaning,
      v.exampleSentence || '',
      (v.idioms || []).join('; '),
      (v.collocations || []).join('; '),
      (v.pairings || []).join('; '),
      new Date(v.addedAt).toLocaleDateString()
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${cell.replace(/"/g, '""')}"`).join(','))
    ].join('\n');

    downloadFile(csvContent, 'my-vocabulary.csv', 'text/csv');
    setShowExportMenu(false);
  };

  const exportToTXT = () => {
    const content = vocabList.map(v => {
      let entry = `${v.word}\n  Meaning: ${v.meaning}`;
      if (v.exampleSentence) entry += `\n  Example: ${v.exampleSentence}`;
      if (v.idioms?.length) entry += `\n  Idioms: ${v.idioms.join(', ')}`;
      if (v.collocations?.length) entry += `\n  Collocations: ${v.collocations.join(', ')}`;
      if (v.pairings?.length) entry += `\n  Pairings: ${v.pairings.join(', ')}`;
      return entry;
    }).join('\n\n---\n\n');

    downloadFile(content, 'my-vocabulary.txt', 'text/plain');
    setShowExportMenu(false);
  };

  const exportToJSON = () => {
    const content = JSON.stringify(vocabList, null, 2);
    downloadFile(content, 'my-vocabulary.json', 'application/json');
    setShowExportMenu(false);
  };

  const downloadFile = (content: string, filename: string, mimeType: string) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const getSortIcon = () => {
    switch (sortOption) {
      case 'date-desc':
      case 'alpha-desc':
        return <SortDesc className="w-4 h-4" />;
      default:
        return <SortAsc className="w-4 h-4" />;
    }
  };

  const cycleSortOption = () => {
    const options: SortOption[] = ['date-desc', 'date-asc', 'alpha-asc', 'alpha-desc'];
    const currentIdx = options.indexOf(sortOption);
    setSortOption(options[(currentIdx + 1) % options.length]);
  };

  const getSortLabel = () => {
    switch (sortOption) {
      case 'date-desc': return 'Newest';
      case 'date-asc': return 'Oldest';
      case 'alpha-asc': return 'A-Z';
      case 'alpha-desc': return 'Z-A';
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 animate-fadeIn">
      {/* Top Section: Controls */}
      <div className="flex flex-wrap justify-between items-center gap-4 px-2">
        <h3 className="text-lg font-bold text-slate-700 flex items-center gap-2">
          <Book className="w-5 h-5 text-indigo-500" />
          Saved Words: {vocabList.length}
        </h3>
        <div className="flex gap-2 flex-wrap">
          {/* Search */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search words..."
              className="pl-9 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-sm font-medium focus:outline-none focus:border-indigo-400 w-48"
            />
          </div>

          {/* Sort */}
          <button
            onClick={cycleSortOption}
            className="flex items-center gap-1.5 px-4 py-2 bg-white text-slate-600 rounded-xl border border-slate-200 hover:bg-slate-50 transition-all text-sm font-bold"
          >
            {getSortIcon()}
            {getSortLabel()}
          </button>

          {/* Export */}
          <div className="relative">
            <button
              onClick={() => setShowExportMenu(!showExportMenu)}
              disabled={vocabList.length === 0}
              className="flex items-center gap-1.5 px-4 py-2 bg-white text-indigo-600 rounded-xl border border-indigo-100 hover:bg-indigo-50 transition-all text-sm font-bold disabled:opacity-30"
            >
              <Download className="w-4 h-4" /> Export
            </button>
            {showExportMenu && (
              <div className="absolute right-0 top-full mt-2 bg-white rounded-xl shadow-lg border border-slate-200 py-2 z-10 w-36">
                <button onClick={exportToCSV} className="w-full px-4 py-2 text-left text-sm font-medium hover:bg-slate-50">CSV</button>
                <button onClick={exportToTXT} className="w-full px-4 py-2 text-left text-sm font-medium hover:bg-slate-50">TXT</button>
                <button onClick={exportToJSON} className="w-full px-4 py-2 text-left text-sm font-medium hover:bg-slate-50">JSON</button>
              </div>
            )}
          </div>

          <button
            onClick={refreshReminders}
            className="flex items-center gap-1.5 px-4 py-2 bg-white text-indigo-600 rounded-xl border border-indigo-100 hover:bg-indigo-50 transition-all text-sm font-bold shadow-sm"
          >
            <RefreshCw className="w-4 h-4" /> Random Remind
          </button>
        </div>
      </div>

      {reminders.length > 0 && (
        <div className="bg-gradient-to-r from-amber-50 to-orange-50 p-6 rounded-3xl border border-amber-100 shadow-sm animate-bounce-short">
          <div className="flex items-center gap-2 mb-4">
            <Sparkles className="w-5 h-5 text-amber-500" />
            <h4 className="text-amber-800 text-sm font-black uppercase tracking-widest">Today's Review Words</h4>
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
          {filteredAndSortedList.length > 0 ? (
            <ul className="divide-y divide-slate-50 overflow-y-auto">
              {filteredAndSortedList.map(v => (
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
              <p className="font-bold">
                {searchTerm ? 'No matching words found' : 'Vocabulary is empty'}
              </p>
              <p className="text-xs mt-1">
                {searchTerm ? 'Try a different search term' : 'Add words from the search tab'}
              </p>
            </div>
          )}
        </div>

        {/* Right: Detailed Info Area (Selected) */}
        <div className="h-[500px]">
          {selectedVocab ? (
            <div className="bg-white p-8 rounded-3xl shadow-sm border border-indigo-100 h-full overflow-y-auto space-y-6 animate-fadeIn">
              <div className="flex items-center gap-3 mb-2">
                <Bookmark className="w-6 h-6 text-indigo-600" />
                <h3 className="text-2xl font-black text-slate-800">Detailed Analysis</h3>
              </div>

              <div className="border-b border-slate-100 pb-4">
                <h4 className="text-4xl font-black text-indigo-700 lowercase tracking-tighter mb-1">{selectedVocab.word}</h4>
                <p className="text-xl text-slate-600 font-medium">{selectedVocab.meaning}</p>
                <p className="text-xs text-slate-400 mt-2">
                  Added: {new Date(selectedVocab.addedAt).toLocaleDateString()}
                </p>
              </div>

              <div className="space-y-6">
                <section>
                  <h5 className="text-xs font-black text-indigo-500 uppercase tracking-widest mb-3 flex items-center gap-2">
                    <div className="w-1.5 h-1.5 bg-indigo-500 rounded-full" />
                    TOEIC Idioms & Collocations
                  </h5>
                  <div className="grid gap-2">
                    {[...(selectedVocab.idioms || []), ...(selectedVocab.collocations || [])].map((item, i) => (
                      <div key={i} className="bg-indigo-50/50 p-3.5 rounded-2xl border border-indigo-100 text-sm text-slate-700 font-medium leading-relaxed">
                        {item}
                      </div>
                    ))}
                    {(!selectedVocab.idioms?.length && !selectedVocab.collocations?.length) && (
                      <p className="text-sm text-slate-400 italic">No idioms or collocations</p>
                    )}
                  </div>
                </section>

                {selectedVocab.pairings && selectedVocab.pairings.length > 0 && (
                  <section>
                    <h5 className="text-xs font-black text-emerald-600 uppercase tracking-widest mb-3 flex items-center gap-2">
                      <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full" />
                      Common Pairings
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
                    <h5 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Example Sentence</h5>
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
              <p className="font-bold">Details will appear here</p>
              <p className="text-xs">Select a word from the list</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default MyVocab;
