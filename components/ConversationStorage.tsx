
import React, { useState } from 'react';
import { BookOpen, Trash2, Calendar, ChevronRight, MessageSquare, Search, Clock, Edit2 } from 'lucide-react';
import { SavedConversation } from '../types';

interface Props {
  conversations: SavedConversation[];
  onDelete: (id: string) => void;
  onView: (conv: SavedConversation) => void;
  onRename?: (id: string, newTitle: string) => void;
}

const ConversationStorage: React.FC<Props> = ({ conversations, onDelete, onView, onRename }) => {
  const [searchTerm, setSearchTerm] = useState('');

  const formatDateTime = (timestamp: number) => {
    const date = new Date(timestamp);
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    const h = String(date.getHours()).padStart(2, '0');
    const min = String(date.getMinutes()).padStart(2, '0');
    return `${y}-${m}-${d} ${h}:${min}`;
  };

  const filtered = conversations.filter(c => {
    const term = searchTerm.toLowerCase();
    const titleMatch = c.title.toLowerCase().includes(term);
    const questionMatch = Array.isArray(c.question)
      ? c.question.some(q => q.text.toLowerCase().includes(term))
      : c.question.text.toLowerCase().includes(term);
    return titleMatch || questionMatch;
  });

  const handleRename = (id: string, currentTitle: string, e: React.MouseEvent) => {
    e.stopPropagation(); // 카드 보기 클릭 이벤트 전파 방지
    const newTitle = window.prompt("이 기록의 새로운 이름을 입력하세요:", currentTitle);
    if (newTitle !== null && newTitle.trim() !== "" && onRename) {
      onRename(id, newTitle.trim());
    }
  };

  const handleDelete = (id: string, e: React.MouseEvent) => {
    e.stopPropagation(); // 카드 보기 클릭 이벤트 전파 방지
    if (window.confirm("이 학습 기록을 영구적으로 삭제하시겠습니까?")) {
      onDelete(id);
    }
  };

  return (
    <div className="max-w-4xl mx-auto animate-fadeIn space-y-6">
      <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 flex flex-col md:flex-row gap-4 items-center">
        <div className="flex-1 relative w-full">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
          <input 
            type="text"
            placeholder="제목이나 문제 내용으로 검색..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-12 pr-4 py-3 bg-slate-50 rounded-2xl border-none focus:ring-2 focus:ring-blue-500 outline-none transition-all font-medium"
          />
        </div>
        <div className="text-sm font-bold text-slate-500 px-4 bg-slate-50 py-2 rounded-xl">
          총 <span className="text-blue-600">{conversations.length}</span>개의 기록
        </div>
      </div>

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
              </div>

              <div className="flex items-center gap-2 w-full md:w-auto justify-end">
                <button
                  onClick={(e) => handleRename(conv.id, conv.title, e)}
                  className="p-3 text-slate-300 hover:text-blue-600 hover:bg-blue-50 rounded-2xl transition-all active:scale-90"
                  title="이름 바꾸기"
                >
                  <Edit2 className="w-5 h-5" />
                </button>
                <button
                  onClick={(e) => handleDelete(conv.id, e)}
                  className="p-3 text-slate-300 hover:text-red-500 hover:bg-red-50 rounded-2xl transition-all active:scale-90"
                  title="삭제하기"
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
            <h3 className="text-2xl font-black text-slate-800 mb-2">저장된 기록이 없습니다</h3>
            <p className="text-slate-400 font-medium">AI 튜터와 학습을 마치고 기록을 남겨보세요.</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default ConversationStorage;
