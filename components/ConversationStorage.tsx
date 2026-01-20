
import React, { useState, useMemo } from 'react';
import { BookOpen, Trash2, Calendar, ChevronRight, MessageSquare, Search, Clock, Edit2, Download, Filter, X } from 'lucide-react';
import { SavedConversation } from '../types';

interface Props {
  conversations: SavedConversation[];
  onDelete: (id: string) => void;
  onView: (conv: SavedConversation) => void;
  onRename?: (id: string, newTitle: string) => void;
}

const ConversationStorage: React.FC<Props> = ({ conversations, onDelete, onView, onRename }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [showDateFilter, setShowDateFilter] = useState(false);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const formatDateTime = (timestamp: number) => {
    const date = new Date(timestamp);
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    const h = String(date.getHours()).padStart(2, '0');
    const min = String(date.getMinutes()).padStart(2, '0');
    return `${y}-${m}-${d} ${h}:${min}`;
  };

  const filtered = useMemo(() => {
    let result = conversations;

    // Text search filter
    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase();
      result = result.filter(c => {
        const titleMatch = c.title.toLowerCase().includes(term);
        const questionMatch = Array.isArray(c.question)
          ? c.question.some(q => q.text.toLowerCase().includes(term))
          : c.question.text.toLowerCase().includes(term);
        const messageMatch = c.messages.some(m => m.content.toLowerCase().includes(term));
        return titleMatch || questionMatch || messageMatch;
      });
    }

    // Date filter
    if (dateFrom) {
      const fromDate = new Date(dateFrom).getTime();
      result = result.filter(c => c.timestamp >= fromDate);
    }
    if (dateTo) {
      const toDate = new Date(dateTo).getTime() + 24 * 60 * 60 * 1000; // Include the whole day
      result = result.filter(c => c.timestamp <= toDate);
    }

    return result;
  }, [conversations, searchTerm, dateFrom, dateTo]);

  const clearDateFilter = () => {
    setDateFrom('');
    setDateTo('');
  };

  const handleRename = (id: string, currentTitle: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const newTitle = window.prompt("Enter new name for this record:", currentTitle);
    if (newTitle !== null && newTitle.trim() !== "" && onRename) {
      onRename(id, newTitle.trim());
    }
  };

  const handleDelete = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (window.confirm("Are you sure you want to permanently delete this record?")) {
      onDelete(id);
    }
  };

  // Export functions
  const exportToJSON = () => {
    const content = JSON.stringify(filtered, null, 2);
    downloadFile(content, 'study-conversations.json', 'application/json');
    setShowExportMenu(false);
  };

  const exportToTXT = () => {
    const content = filtered.map(conv => {
      let entry = `Title: ${conv.title}\n`;
      entry += `Date: ${formatDateTime(conv.timestamp)}\n`;
      entry += `Type: ${conv.isIntegrated ? 'Integrated Review' : 'Individual Review'}\n\n`;

      // Questions
      entry += '--- QUESTIONS ---\n';
      if (Array.isArray(conv.question)) {
        conv.question.forEach((q, i) => {
          entry += `\nQuestion ${i + 1} (Part ${q.part}):\n`;
          if (q.passage) entry += `Passage: ${q.passage}\n`;
          entry += `${q.text}\n`;
          entry += `(A) ${q.options.A}\n`;
          entry += `(B) ${q.options.B}\n`;
          entry += `(C) ${q.options.C}\n`;
          entry += `(D) ${q.options.D}\n`;
        });
      } else {
        entry += `Part ${conv.question.part}:\n`;
        if (conv.question.passage) entry += `Passage: ${conv.question.passage}\n`;
        entry += `${conv.question.text}\n`;
        entry += `(A) ${conv.question.options.A}\n`;
        entry += `(B) ${conv.question.options.B}\n`;
        entry += `(C) ${conv.question.options.C}\n`;
        entry += `(D) ${conv.question.options.D}\n`;
      }

      // Conversation
      entry += '\n--- CONVERSATION ---\n\n';
      conv.messages.forEach(m => {
        entry += `[${m.role.toUpperCase()}]\n${m.content}\n\n`;
      });

      return entry;
    }).join('\n\n========================================\n\n');

    downloadFile(content, 'study-conversations.txt', 'text/plain');
    setShowExportMenu(false);
  };

  const exportToMarkdown = () => {
    const content = filtered.map(conv => {
      let entry = `# ${conv.title}\n\n`;
      entry += `**Date:** ${formatDateTime(conv.timestamp)}\n`;
      entry += `**Type:** ${conv.isIntegrated ? 'Integrated Review' : 'Individual Review'}\n\n`;

      // Questions
      entry += '## Questions\n\n';
      if (Array.isArray(conv.question)) {
        conv.question.forEach((q, i) => {
          entry += `### Question ${i + 1} (Part ${q.part})\n\n`;
          if (q.passage) entry += `> ${q.passage}\n\n`;
          entry += `${q.text}\n\n`;
          entry += `- (A) ${q.options.A}\n`;
          entry += `- (B) ${q.options.B}\n`;
          entry += `- (C) ${q.options.C}\n`;
          entry += `- (D) ${q.options.D}\n\n`;
        });
      } else {
        entry += `### Part ${conv.question.part}\n\n`;
        if (conv.question.passage) entry += `> ${conv.question.passage}\n\n`;
        entry += `${conv.question.text}\n\n`;
        entry += `- (A) ${conv.question.options.A}\n`;
        entry += `- (B) ${conv.question.options.B}\n`;
        entry += `- (C) ${conv.question.options.C}\n`;
        entry += `- (D) ${conv.question.options.D}\n\n`;
      }

      // Conversation
      entry += '## Conversation\n\n';
      conv.messages.forEach(m => {
        if (m.role === 'user') {
          entry += `**User:** ${m.content}\n\n`;
        } else {
          entry += `**Tutor:** ${m.content}\n\n`;
        }
      });

      return entry;
    }).join('\n\n---\n\n');

    downloadFile(content, 'study-conversations.md', 'text/markdown');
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

  const hasActiveFilters = dateFrom || dateTo;

  return (
    <div className="max-w-4xl mx-auto animate-fadeIn space-y-6">
      {/* Control Bar */}
      <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 space-y-4">
        <div className="flex flex-col md:flex-row gap-4 items-center">
          {/* Search */}
          <div className="flex-1 relative w-full">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
            <input
              type="text"
              placeholder="Search by title, question, or messages..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-12 pr-4 py-3 bg-slate-50 rounded-2xl border-none focus:ring-2 focus:ring-blue-500 outline-none transition-all font-medium"
            />
          </div>

          {/* Filter and Export buttons */}
          <div className="flex gap-2">
            <button
              onClick={() => setShowDateFilter(!showDateFilter)}
              className={`flex items-center gap-1.5 px-4 py-3 rounded-xl text-sm font-bold transition-all ${
                hasActiveFilters
                  ? 'bg-blue-100 text-blue-600 border border-blue-200'
                  : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Filter className="w-4 h-4" />
              {hasActiveFilters ? 'Filtered' : 'Date Filter'}
            </button>

            <div className="relative">
              <button
                onClick={() => setShowExportMenu(!showExportMenu)}
                disabled={conversations.length === 0}
                className="flex items-center gap-1.5 px-4 py-3 bg-blue-600 text-white rounded-xl text-sm font-bold hover:bg-blue-700 transition-all disabled:opacity-30"
              >
                <Download className="w-4 h-4" /> Export
              </button>
              {showExportMenu && (
                <div className="absolute right-0 top-full mt-2 bg-white rounded-xl shadow-lg border border-slate-200 py-2 z-10 w-40">
                  <button onClick={exportToJSON} className="w-full px-4 py-2 text-left text-sm font-medium hover:bg-slate-50">JSON</button>
                  <button onClick={exportToTXT} className="w-full px-4 py-2 text-left text-sm font-medium hover:bg-slate-50">TXT</button>
                  <button onClick={exportToMarkdown} className="w-full px-4 py-2 text-left text-sm font-medium hover:bg-slate-50">Markdown</button>
                </div>
              )}
            </div>
          </div>

          <div className="text-sm font-bold text-slate-500 px-4 bg-slate-50 py-2 rounded-xl whitespace-nowrap">
            <span className="text-blue-600">{filtered.length}</span> / {conversations.length}
          </div>
        </div>

        {/* Date Filter Panel */}
        {showDateFilter && (
          <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-slate-100">
            <span className="text-xs font-bold text-slate-500 uppercase">Date Range:</span>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-medium focus:outline-none focus:border-blue-400"
            />
            <span className="text-slate-400">to</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-medium focus:outline-none focus:border-blue-400"
            />
            {hasActiveFilters && (
              <button
                onClick={clearDateFilter}
                className="flex items-center gap-1 px-3 py-2 text-red-500 hover:bg-red-50 rounded-lg text-sm font-medium"
              >
                <X className="w-3 h-3" /> Clear
              </button>
            )}
          </div>
        )}
      </div>

      {/* Conversation List */}
      <div className="grid gap-4">
        {filtered.length > 0 ? (
          filtered.map((conv) => (
            <div
              key={conv.id}
              onClick={() => onView(conv)}
              className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 hover:shadow-lg hover:border-blue-100 transition-all cursor-pointer group flex flex-col md:flex-row gap-6 items-start md:items-center relative overflow-hidden"
            >
              <div className="absolute top-0 left-0 w-1.5 h-full bg-blue-500 opacity-0 group-hover:opacity-100 transition-opacity"></div>

              <div className="w-12 h-12 bg-blue-50 rounded-2xl flex items-center justify-center shrink-0 group-hover:bg-blue-600 group-hover:rotate-6 transition-all">
                <MessageSquare className="w-6 h-6 text-blue-600 group-hover:text-white" />
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-3 mb-2">
                  <span className="px-2.5 py-0.5 bg-blue-100 text-blue-600 text-[10px] font-black rounded-lg uppercase">
                    Part {Array.isArray(conv.question) ? conv.question[0]?.part : conv.question.part}
                  </span>
                  {conv.isIntegrated && (
                    <span className="px-2.5 py-0.5 bg-purple-100 text-purple-600 text-[10px] font-black rounded-lg uppercase">
                      Integrated
                    </span>
                  )}
                  <span className="text-[11px] text-slate-400 font-bold flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    {formatDateTime(conv.timestamp)}
                  </span>
                </div>
                <h4 className="text-xl font-black text-slate-800 truncate mb-1 group-hover:text-blue-600 transition-colors">
                  {conv.title}
                </h4>
                <p className="text-sm text-slate-500 line-clamp-1 font-medium italic">
                  "{Array.isArray(conv.question) ? (conv.question[0]?.text || '') : conv.question.text}"
                </p>
                <div className="mt-2 text-xs text-slate-400 font-medium">
                  {conv.messages.length} messages
                </div>
              </div>

              <div className="flex items-center gap-2 w-full md:w-auto justify-end">
                <button
                  onClick={(e) => handleRename(conv.id, conv.title, e)}
                  className="p-3 text-slate-300 hover:text-blue-600 hover:bg-blue-50 rounded-2xl transition-all active:scale-90"
                  title="Rename"
                >
                  <Edit2 className="w-5 h-5" />
                </button>
                <button
                  onClick={(e) => handleDelete(conv.id, e)}
                  className="p-3 text-slate-300 hover:text-red-500 hover:bg-red-50 rounded-2xl transition-all active:scale-90"
                  title="Delete"
                >
                  <Trash2 className="w-5 h-5" />
                </button>
                <ChevronRight className="w-6 h-6 text-slate-300 group-hover:text-blue-500 group-hover:translate-x-1.5 transition-all" />
              </div>
            </div>
          ))
        ) : (
          <div className="bg-white rounded-[2.5rem] p-24 text-center border-2 border-dashed border-slate-100">
            <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-6">
              <BookOpen className="w-10 h-10 text-slate-200" />
            </div>
            <h3 className="text-2xl font-black text-slate-800 mb-2">
              {searchTerm || hasActiveFilters ? 'No matching records' : 'No saved records'}
            </h3>
            <p className="text-slate-400 font-medium">
              {searchTerm || hasActiveFilters
                ? 'Try adjusting your search or filter criteria'
                : 'Complete a tutoring session and save it to see your records here.'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default ConversationStorage;
