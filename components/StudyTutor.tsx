
import React, { useState, useRef, useEffect } from 'react';
import { 
  Camera, Send, Loader2, Image as ImageIcon, CheckCircle2, 
  RefreshCcw, Sparkles, X, ChevronLeft, Lightbulb, Scan, BrainCircuit, FileWarning,
  GraduationCap, ListChecks, ArrowRight, BookmarkPlus, Check, Plus, Bookmark,
  StopCircle, Layers, FileStack, LayoutGrid, MessageCircleQuestion, HelpCircle,
  RotateCw, MessageSquare, Undo2, BookOpen
} from 'lucide-react';
import { extractQuestionFromImage, getTutorResponse, getSuggestedVocabFromQuestion } from '../services/api';
import { QuestionData, Message, SavedConversation, VocabItem } from '../types';

interface Props {
  onSave: (conv: SavedConversation) => void;
  onAddVocab: (item: VocabItem) => void;
}

const StudyTutor: React.FC<Props> = ({ onSave, onAddVocab }) => {
  const [isProcessingImage, setIsProcessingImage] = useState(false);
  const [detectedQuestions, setDetectedQuestions] = useState<QuestionData[]>([]);
  const [selectedIndices, setSelectedIndices] = useState<Set<number>>(new Set());
  const [showSelectionScreen, setShowSelectionScreen] = useState(false);
  
  const [tutoringQueue, setTutoringQueue] = useState<QuestionData[]>([]);
  const [currentQueueIdx, setCurrentQueueIdx] = useState(0);
  const [allHistory, setAllHistory] = useState<Message[]>([]); 
  const [currentQuestionMessages, setCurrentQuestionMessages] = useState<Message[]>([]); 

  const [userInput, setUserInput] = useState('');
  const [isWaitingForAI, setIsWaitingForAI] = useState(false);
  
  const [saveStage, setSaveStage] = useState<'save_method' | 'closed'>('closed');
  const [suggestedVocab, setSuggestedVocab] = useState<Partial<VocabItem>[]>([]);
  const [isFetchingVocab, setIsFetchingVocab] = useState(false);
  const [addedVocabIds, setAddedVocabIds] = useState<Set<string>>(new Set());
  const [isLogicalAnalysisComplete, setIsLogicalAnalysisComplete] = useState(false);

  const stopGenerationRef = useRef(false);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const currentQuestion = tutoringQueue[currentQueueIdx] || null;

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [currentQuestionMessages, isWaitingForAI, suggestedVocab]);

  const toggleSelection = (idx: number) => {
    const next = new Set(selectedIndices);
    if (next.has(idx)) next.delete(idx);
    else next.add(idx);
    setSelectedIndices(next);
  };

  const startTutoringSequence = () => {
    const queue = Array.from(selectedIndices)
      .sort((a: number, b: number) => a - b)
      .map(i => detectedQuestions[i]);

    if (queue.length === 0) return;

    setTutoringQueue(queue);
    setCurrentQueueIdx(0);
    setShowSelectionScreen(false);
    initiateTutoringForQuestion(queue[0]);
  };

  const initiateTutoringForQuestion = async (q: QuestionData) => {
    setIsFetchingVocab(true);
    setSuggestedVocab([]);
    setIsLogicalAnalysisComplete(false);
    
    try {
      const vocab = await getSuggestedVocabFromQuestion(q);
      setSuggestedVocab(vocab);
    } catch (e) { console.error(e); } finally { setIsFetchingVocab(false); }

    const msg = `[문제 ${q.questionNumber || currentQueueIdx + 1} 정밀 코칭]
학습자님, 이 문제에서 몇 번을 정답으로 고르셨나요? 그리고 그렇게 생각하신 논리적 근거도 함께 말씀해주세요!`;
    
    const newMsg: Message = { role: 'assistant', content: msg };
    setCurrentQuestionMessages([newMsg]);
    setAllHistory(prev => [...prev, newMsg]);
  };

  const sendMessage = async (forcedInput?: string) => {
    const input = forcedInput || userInput;
    if (!input.trim() || !currentQuestion || isWaitingForAI) return;

    const userMsg: Message = { role: 'user', content: input };
    const updatedMessages = [...currentQuestionMessages, userMsg];
    
    setCurrentQuestionMessages(updatedMessages);
    setAllHistory(prev => [...prev, userMsg]);
    setUserInput('');
    setIsWaitingForAI(true);
    stopGenerationRef.current = false;

    try {
      const systemPrompt = `당신은 실시간으로 학습자의 사고 과정을 정교하게 교정하는 1:1 토익 튜터입니다.
      - 학습자가 선택한 특정 번호의 오답 논리를 먼저 정확히 짚어주세요.
      - 오답 분석 후 정답을 알려주고, 반드시 "왜 이게 정답인지 스스로 설명해보세요"라고 물어 정답 논리를 유도하세요.
      - 만약 학습자가 정답과 해설을 즉시 요청하면, 모든 유도 과정을 생략하고 가장 명쾌한 해설을 제공하세요.
      - 대화 마무리 섹션은 "주요 어휘 체크"라는 제목으로 대화 중 나온 핵심 단어 2-3개를 명시하세요.`;
      
      const response = await getTutorResponse(updatedMessages, currentQuestion, systemPrompt);
      
      if (!stopGenerationRef.current) {
        const assistantMsg: Message = { role: 'assistant', content: response };
        setCurrentQuestionMessages(prev => [...prev, assistantMsg]);
        setAllHistory(prev => [...prev, assistantMsg]);

        // 대화 마무리 상태 감지
        if (
          response.includes("주요 어휘 체크") || 
          response.includes("논리입니다") || 
          response.includes("마치겠습니다") ||
          input.includes("즉시 확인") ||
          input.includes("바로 알려주세요")
        ) {
          setIsLogicalAnalysisComplete(true);
        }
      }
    } catch (err) {
      setCurrentQuestionMessages(prev => [...prev, { role: 'assistant', content: "죄송합니다. 오류가 발생했습니다." }]);
    } finally {
      setIsWaitingForAI(false);
    }
  };

  const refreshVocabSuggestions = async () => {
    if (!currentQuestion || isFetchingVocab) return;
    setIsFetchingVocab(true);
    const currentWords = suggestedVocab.map(v => v.word || '').filter(w => w !== '');
    try {
      const newVocab = await getSuggestedVocabFromQuestion(currentQuestion, currentWords);
      setSuggestedVocab(newVocab);
    } catch (e) { console.error(e); } finally { setIsFetchingVocab(false); }
  };

  const handleImmediateSolution = () => {
    sendMessage("정답과 해설 논리를 바로 알려주세요!");
  };

  const moveToNextQuestion = () => {
    if (currentQueueIdx < tutoringQueue.length - 1) {
      const nextIdx = currentQueueIdx + 1;
      setCurrentQueueIdx(nextIdx);
      initiateTutoringForQuestion(tutoringQueue[nextIdx]);
    } else {
      setSaveStage('save_method');
    }
  };

  const finalizeIntegratedSave = () => {
    onSave({
      id: Date.now().toString(),
      title: `${tutoringQueue.length}개 문제 통합 복습`,
      timestamp: Date.now(),
      question: tutoringQueue,
      messages: allHistory,
      isIntegrated: true
    });
    resetTutor();
  };

  const finalizeIndividualSave = () => {
    // Track message indices for each question based on assistant greetings
    let questionStartIndices: number[] = [];
    allHistory.forEach((msg, idx) => {
      if (msg.role === 'assistant' && msg.content.includes('[문제') && msg.content.includes('정밀 코칭]')) {
        questionStartIndices.push(idx);
      }
    });

    tutoringQueue.forEach((q, i) => {
      const startIdx = questionStartIndices[i] || 0;
      const endIdx = questionStartIndices[i + 1] || allHistory.length;
      const questionMessages = allHistory.slice(startIdx, endIdx);

      onSave({
        id: `${Date.now()}-${i}`,
        title: `문제 ${q.questionNumber || i+1} 개별 분석`,
        timestamp: Date.now(),
        question: q,
        messages: questionMessages,
      });
    });
    resetTutor();
  };

  const resetTutor = () => {
    setDetectedQuestions([]);
    setSelectedIndices(new Set());
    setShowSelectionScreen(false);
    setTutoringQueue([]);
    setCurrentQueueIdx(0);
    setCurrentQuestionMessages([]);
    setAllHistory([]);
    setSaveStage('closed');
  };

  const [imageError, setImageError] = useState<string | null>(null);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsProcessingImage(true);
    setImageError(null);

    try {
      const reader = new FileReader();
      reader.onloadend = async () => {
        try {
          const base64 = (reader.result as string).split(',')[1];
          console.log('=== [DEBUG] 이미지 Base64 길이 ===', base64?.length);

          const result = await extractQuestionFromImage(base64);

          // 디버깅 로그
          console.log('=== [DEBUG] API 응답 전체 ===', JSON.stringify(result, null, 2));
          console.log('=== [DEBUG] result 존재 여부 ===', !!result);
          console.log('=== [DEBUG] questions 배열 ===', result?.questions);
          console.log('=== [DEBUG] questions 길이 ===', result?.questions?.length);

          if (!result || !result.questions || result.questions.length === 0) {
            setImageError("이미지에서 문제를 인식하지 못했습니다. 문제와 선택지가 명확하게 보이는 이미지를 업로드해주세요.");
            setIsProcessingImage(false);
            return;
          }

          setDetectedQuestions(result.questions);
          setShowSelectionScreen(true);
          setIsProcessingImage(false);
        } catch (apiError: any) {
          console.error('API Error:', apiError);

          // Provide specific error messages based on the error type
          if (apiError.message?.includes('404')) {
            setImageError("AI 서버 연결에 실패했습니다. n8n 워크플로우가 활성화되어 있는지 확인해주세요.");
          } else if (apiError.message?.includes('Failed to fetch') || apiError.message?.includes('NetworkError')) {
            setImageError("네트워크 오류가 발생했습니다. 인터넷 연결을 확인해주세요.");
          } else if (apiError.message?.includes('500')) {
            setImageError("AI 서버에서 오류가 발생했습니다. 잠시 후 다시 시도해주세요.");
          } else {
            setImageError(`이미지 분석 중 오류가 발생했습니다: ${apiError.message || '알 수 없는 오류'}`);
          }
          setIsProcessingImage(false);
        }
      };
      reader.readAsDataURL(file);
    } catch (e: any) {
      console.error('File read error:', e);
      setImageError("파일을 읽는 중 오류가 발생했습니다.");
      setIsProcessingImage(false);
    }
  };

  const handleAddVocab = (item: Partial<VocabItem>) => {
    const newItem: VocabItem = {
      id: `tutor-${Date.now()}-${item.word}`,
      word: item.word || '',
      meaning: item.meaning || '',
      exampleSentence: item.exampleSentence,
      idioms: item.idioms,
      collocations: item.collocations,
      pairings: item.pairings,
      addedAt: Date.now()
    };
    onAddVocab(newItem);
    if (item.word) setAddedVocabIds(prev => new Set(prev).add(item.word!));
  };

  return (
    <div className="max-w-4xl mx-auto h-[780px] flex flex-col bg-white rounded-[3rem] shadow-2xl overflow-hidden border border-slate-100 animate-fadeIn relative">
      <div className="bg-white border-b border-slate-100 p-6 flex justify-between items-center z-10 shadow-sm">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-blue-600 rounded-2xl flex items-center justify-center shadow-lg">
            <GraduationCap className="text-white w-7 h-7" />
          </div>
          <div>
            <h2 className="text-xl font-black text-slate-800 tracking-tight">AI 사고 과정 정밀 코칭</h2>
            {tutoringQueue.length > 0 && (
              <div className="flex items-center gap-2 mt-1">
                <div className="h-1.5 w-24 bg-slate-100 rounded-full overflow-hidden">
                  <div className="h-full bg-blue-500 transition-all duration-500" style={{ width: `${((currentQueueIdx + 1) / tutoringQueue.length) * 100}%` }}></div>
                </div>
                <span className="text-[10px] font-black text-blue-600 uppercase tracking-widest">{currentQueueIdx + 1} / {tutoringQueue.length} 문제</span>
              </div>
            )}
          </div>
        </div>
        
        {(tutoringQueue.length > 0 || showSelectionScreen) && (
          <button onClick={resetTutor} className="px-5 py-2.5 bg-slate-50 text-slate-500 font-bold rounded-2xl hover:bg-slate-100 transition-colors flex items-center gap-2">
            <StopCircle className="w-4 h-4" /> 학습 종료
          </button>
        )}
      </div>

      {!showSelectionScreen && tutoringQueue.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center p-12 text-center bg-white">
          {isProcessingImage ? (
            <div className="space-y-10 animate-pulse">
              <div className="w-32 h-32 bg-slate-50 rounded-full border-4 border-blue-100 flex items-center justify-center mx-auto"><Scan className="w-16 h-16 text-blue-600" /></div>
              <h3 className="text-3xl font-black text-slate-800 tracking-tighter">이미지 속 보기를 분석 중입니다...</h3>
            </div>
          ) : (
            <div className="space-y-10">
              <div className="w-28 h-28 bg-slate-50 rounded-[2.5rem] flex items-center justify-center mx-auto"><ImageIcon className="w-12 h-12 text-slate-300" /></div>
              <h3 className="text-4xl font-black text-slate-800 tracking-tighter">오답의 함정을 파악하고<br/>정답 논리를 본인의 것으로</h3>
              <label className="bg-blue-600 text-white px-12 py-5 rounded-[2rem] hover:bg-blue-700 transition-all cursor-pointer shadow-2xl flex items-center gap-4 font-black text-lg mx-auto active:scale-95">
                <Camera className="w-7 h-7" /> 문제 사진 업로드
                <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
              </label>
              {imageError ? (
                <div className="max-w-md mx-auto p-6 bg-red-50 border border-red-200 rounded-2xl">
                  <div className="flex items-start gap-3">
                    <FileWarning className="w-6 h-6 text-red-500 shrink-0 mt-0.5" />
                    <div className="space-y-2">
                      <p className="text-red-700 font-bold text-sm">{imageError}</p>
                      <button
                        onClick={() => setImageError(null)}
                        className="text-xs font-bold text-red-500 hover:text-red-700 underline"
                      >
                        다시 시도하기
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-slate-400 font-bold text-sm">인식된 문제는 선택지까지 정확히 분석됩니다.</p>
              )}
            </div>
          )}
        </div>
      ) : showSelectionScreen ? (
        <div className="flex-1 flex flex-col p-10 bg-white overflow-hidden">
          <div className="flex items-center justify-between mb-10">
            <h3 className="text-3xl font-black text-slate-800 tracking-tighter">학습할 문제 선택 <span className="text-blue-600">{selectedIndices.size}개</span></h3>
            <div className="flex gap-4">
              <button onClick={resetTutor} className="px-6 py-4 bg-slate-100 text-slate-500 rounded-2xl font-black hover:bg-slate-200 transition-all flex items-center gap-2 active:scale-95">
                <Undo2 className="w-5 h-5" /> 인식 취소
              </button>
              <button onClick={startTutoringSequence} disabled={selectedIndices.size === 0} className="px-8 py-4 bg-slate-900 text-white rounded-2xl font-black disabled:opacity-20 hover:bg-slate-800 transition-all flex items-center gap-3 active:scale-95 shadow-xl">
                코칭 세션 시작 <ArrowRight className="w-5 h-5" />
              </button>
            </div>
          </div>
          <div className="flex-1 overflow-y-auto pr-4 space-y-6">
            {detectedQuestions.map((q, idx) => (
              <div key={idx} onClick={() => toggleSelection(idx)} className={`p-8 bg-white border-2 rounded-[2.5rem] cursor-pointer transition-all flex flex-col gap-6 group ${selectedIndices.has(idx) ? 'border-blue-600 bg-blue-50/30 shadow-lg' : 'border-slate-100 hover:border-blue-200'}`}>
                <div className="flex items-start gap-6">
                  <div className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 font-black text-xl transition-all ${selectedIndices.has(idx) ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-400'}`}>
                    {q.questionNumber || idx + 1}
                  </div>
                  <div className="flex-1 space-y-3">
                    {/* [수정] 코칭 세션 시작 전 문제 선택 화면에서는 지문(passage)을 표시하지 않음 */}
                    <p className="font-bold text-slate-800 text-lg leading-relaxed">{q.text}</p>
                    <div className="flex gap-2 text-[10px] font-black text-slate-400 tracking-widest bg-slate-50 w-fit px-2 py-1 rounded-lg">PART {q.part}</div>
                  </div>
                  <div className={`w-8 h-8 rounded-full border-2 flex items-center justify-center transition-all ${selectedIndices.has(idx) ? 'bg-blue-600 border-blue-600 text-white' : 'border-slate-200'}`}>
                    {selectedIndices.has(idx) && <Check className="w-5 h-5" />}
                  </div>
                </div>
                {/* 인식된 선택지(A~D) 가시화 */}
                <div className="grid grid-cols-2 gap-3 pl-20">
                  {Object.entries(q.options).map(([key, val]) => (
                    <div key={key} className="text-sm font-bold text-slate-500 bg-white/60 p-3 rounded-2xl border border-slate-100 truncate shadow-sm">
                      <span className="text-blue-600 mr-2">({key})</span> {val}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col overflow-hidden bg-slate-50/30">
          <div className="flex-1 overflow-y-auto p-8 space-y-8">
            {/* [수정] 코칭 세션 진행 중에는 지문, 문제, ABCD 선지를 모두 보여주는 상세 카드 표시 */}
            {currentQuestion && (
              <div className="bg-white p-6 rounded-3xl border border-blue-100 shadow-sm mb-4 space-y-4">
                 {currentQuestion.passage && (
                   <div className="animate-fadeIn">
                     <h4 className="text-[10px] font-black text-blue-500 uppercase tracking-widest mb-2 flex items-center gap-1"><BookOpen className="w-3.5 h-3.5" /> 지문 분석 영역</h4>
                     <div className="text-sm text-slate-600 font-bold leading-relaxed italic bg-blue-50/30 p-4 rounded-2xl border border-blue-50">"{currentQuestion.passage}"</div>
                   </div>
                 )}
                 <div className="animate-fadeIn">
                   <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 flex items-center gap-1"><HelpCircle className="w-3.5 h-3.5" /> 문제 내용</h4>
                   <p className="font-bold text-slate-800 text-base leading-relaxed">{currentQuestion.text}</p>
                 </div>
                 <div className="grid grid-cols-2 gap-2 animate-fadeIn">
                   {Object.entries(currentQuestion.options).map(([key, val]) => (
                     <div key={key} className="text-sm font-bold text-slate-500 bg-slate-50 p-3 rounded-xl border border-slate-100 truncate">
                       <span className="text-blue-600 mr-2">({key})</span> {val}
                     </div>
                   ))}
                 </div>
              </div>
            )}

            {currentQuestionMessages.map((m, i) => (
              <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[85%] p-6 rounded-[2rem] shadow-sm ${m.role === 'user' ? 'bg-blue-600 text-white rounded-tr-none shadow-blue-100 shadow-lg' : 'bg-white text-slate-700 rounded-tl-none border border-slate-200'}`}>
                  <div className="whitespace-pre-wrap font-bold text-sm md:text-base leading-relaxed">{m.content}</div>
                </div>
              </div>
            ))}
            
            {isLogicalAnalysisComplete && suggestedVocab.length > 0 && (
              <div className="space-y-4 animate-fadeIn">
                <div className="flex items-center justify-between px-4">
                  <div className="flex items-center gap-2 text-xs font-black text-blue-600 uppercase tracking-widest">
                    <Sparkles className="w-4 h-4" /> AI 연계 어휘 분석
                  </div>
                  <button onClick={refreshVocabSuggestions} disabled={isFetchingVocab} className="flex items-center gap-1.5 text-[11px] font-black text-slate-400 hover:text-blue-600 transition-colors">
                    {isFetchingVocab ? <RotateCw className="w-3.5 h-3.5 animate-spin" /> : <RotateCw className="w-3.5 h-3.5" />} 다른 단어 추천받기
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {suggestedVocab.map((v, i) => (
                    <div key={i} className="bg-white p-4 rounded-2xl shadow-sm border border-blue-100 flex flex-col justify-between group hover:shadow-md transition-all">
                      <div>
                        <div className="text-sm font-black text-slate-800 mb-1">{v.word}</div>
                        <div className="text-xs text-slate-500 line-clamp-1">{v.meaning}</div>
                      </div>
                      <button onClick={() => handleAddVocab(v)} disabled={addedVocabIds.has(v.word || '')} className={`mt-3 w-full py-2 rounded-xl text-[10px] font-black transition-all ${addedVocabIds.has(v.word || '') ? 'bg-emerald-50 text-emerald-600 border border-emerald-100' : 'bg-slate-50 text-slate-500 hover:bg-blue-600 hover:text-white border border-transparent'}`}>
                        {addedVocabIds.has(v.word || '') ? '저장됨' : '단어장 추가'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {isWaitingForAI && (
              <div className="flex gap-2 p-6 bg-white rounded-[2rem] border border-slate-100 w-fit shadow-sm">
                <div className="w-2.5 h-2.5 bg-blue-500 rounded-full animate-bounce"></div>
                <div className="w-2.5 h-2.5 bg-blue-500 rounded-full animate-bounce [animation-delay:-0.15s]"></div>
                <div className="w-2.5 h-2.5 bg-blue-500 rounded-full animate-bounce [animation-delay:-0.3s]"></div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          <div className="p-8 bg-white border-t border-slate-100 space-y-5 shadow-[0_-10px_40px_rgba(0,0,0,0.03)]">
            <div className="flex gap-3 justify-center">
              {!isLogicalAnalysisComplete && (
                <button onClick={handleImmediateSolution} className="px-6 py-3 bg-indigo-50 text-indigo-600 text-xs font-black rounded-2xl border border-indigo-100 hover:bg-indigo-100 transition-all flex items-center gap-2 active:scale-95 shadow-sm">
                  <Lightbulb className="w-4 h-4" /> 정답/해설 논리 바로 확인
                </button>
              )}
              <button onClick={moveToNextQuestion} className="px-6 py-3 bg-slate-900 text-white text-xs font-black rounded-2xl hover:bg-slate-800 transition-all flex items-center gap-2 active:scale-95 shadow-xl">
                {currentQueueIdx === tutoringQueue.length - 1 ? "학습 결과 저장 및 종료" : "다음 문제로 이동"}
              </button>
            </div>
            <div className="flex gap-4 items-end">
              <textarea
                ref={inputRef}
                rows={1}
                value={userInput}
                onChange={(e) => setUserInput(e.target.value)}
                onKeyDown={(e) => { if(e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); } }}
                placeholder="답변이나 근거를 입력하세요..."
                className="flex-1 p-5 rounded-[2rem] bg-slate-50 border-2 border-transparent focus:border-blue-600/20 focus:outline-none focus:bg-white text-base transition-all font-bold placeholder:text-slate-300 resize-none max-h-40 overflow-hidden"
              />
              <button onClick={() => sendMessage()} disabled={isWaitingForAI || !userInput.trim()} className="w-16 h-16 bg-blue-600 text-white rounded-[2rem] flex items-center justify-center hover:bg-blue-700 transition-all shadow-xl shadow-blue-500/30 active:scale-95 shrink-0">
                <Send className="w-7 h-7" />
              </button>
            </div>
          </div>
        </div>
      )}

      {saveStage === 'save_method' && (
        <div className="absolute inset-0 z-[110] bg-white/95 backdrop-blur-md flex items-center justify-center p-8">
          <div className="bg-white w-full max-lg rounded-[3rem] p-12 shadow-2xl border border-slate-100 text-center space-y-8 animate-pop">
            <div className="w-20 h-20 bg-blue-50 text-blue-600 rounded-3xl flex items-center justify-center mx-auto mb-4">
              <FileStack className="w-10 h-10" />
            </div>
            <div className="space-y-3">
              <h3 className="text-3xl font-black text-slate-800 tracking-tighter">코칭 완료!</h3>
              <p className="text-slate-500 font-bold leading-relaxed">학습한 기록을 어떻게 보관할까요?</p>
            </div>
            <div className="grid gap-4">
              <button onClick={finalizeIntegratedSave} className="w-full p-6 bg-slate-900 text-white rounded-[2rem] font-black text-lg hover:bg-slate-800 transition-all">통합 리포트로 저장</button>
              <button onClick={finalizeIndividualSave} className="w-full p-6 bg-white border-2 border-slate-100 rounded-[2rem] font-black text-lg hover:border-blue-500 transition-all">문제별로 나누어 저장</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default StudyTutor;
