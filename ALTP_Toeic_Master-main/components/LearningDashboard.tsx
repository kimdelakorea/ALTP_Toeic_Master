import React, { useState, useEffect } from 'react';
import {
    BarChart3, Clock, BookOpen, Target, TrendingUp,
    Award, Brain, Zap, Calendar, ChevronRight, Sparkles,
    CheckCircle2, XCircle, BookmarkPlus, Trash2, AlertTriangle, RotateCcw, Info,
    X, ChevronLeft
} from 'lucide-react';
import { useSession } from '../contexts/SessionContext';

interface DailyStats {
    date: string;
    questionsCompleted: number;
    vocabAdded: number;
    timeSpent: number; // minutes
    hourlyData?: { [hour: number]: number }; // 시간대별 학습 시간 (분)
}

interface Props {
    vocabCount: number;
    onResetData?: () => void; // 상위 컴포넌트에 초기화 알림
}

const LearningDashboard: React.FC<Props> = ({ vocabCount, onResetData }) => {
    const { session, isSessionActive, getProgress, getSessionDuration } = useSession();

    // 로컬 스토리지에서 과거 학습 기록 불러오기
    const [historicalStats, setHistoricalStats] = useState<DailyStats[]>([]);
    const [totalStats, setTotalStats] = useState({
        totalQuestions: 0,
        totalVocab: 0,
        totalTime: 0,
        streak: 0,
    });

    // 초기화 모달 상태
    const [showResetModal, setShowResetModal] = useState(false);
    const [resetType, setResetType] = useState<'stats' | 'all'>('stats');

    // 캘린더 모달 상태
    const [showCalendarModal, setShowCalendarModal] = useState(false);
    const [calendarMonth, setCalendarMonth] = useState(new Date());

    // 학습 시간 그래프 모달 상태
    const [showTimeGraphModal, setShowTimeGraphModal] = useState(false);
    const [selectedGraphDate, setSelectedGraphDate] = useState(new Date().toISOString().split('T')[0]);

    // 학습 데이터 초기화 함수
    const resetLearningData = (type: 'stats' | 'all') => {
        if (type === 'stats') {
            // 학습 통계만 초기화
            localStorage.removeItem('toeic_learning_stats');
        } else {
            // 모든 데이터 초기화
            localStorage.removeItem('toeic_learning_stats');
            localStorage.removeItem('toeic_my_vocab');
            localStorage.removeItem('toeic_search_history');
            localStorage.removeItem('toeic_last_search');
            localStorage.removeItem('toeic_saved_chats');
            localStorage.removeItem('lc_simulator_bookmarks');
            localStorage.removeItem('lc_simulator_playlists');
            localStorage.removeItem('custom_subtitles');
        }

        // 상태 초기화
        setHistoricalStats([]);
        setTotalStats({ totalQuestions: 0, totalVocab: 0, totalTime: 0, streak: 0 });
        setShowResetModal(false);

        // 상위 컴포넌트에 알림 (어휘 목록 등 갱신용)
        onResetData?.();
    };

    useEffect(() => {

        const savedStats = localStorage.getItem('toeic_learning_stats');
        if (savedStats) {
            const parsed = JSON.parse(savedStats) as DailyStats[];
            setHistoricalStats(parsed);

            // 총합 계산
            const totals = parsed.reduce((acc, day) => ({
                totalQuestions: acc.totalQuestions + day.questionsCompleted,
                totalVocab: acc.totalVocab + day.vocabAdded,
                totalTime: acc.totalTime + day.timeSpent,
                streak: acc.streak,
            }), { totalQuestions: 0, totalVocab: 0, totalTime: 0, streak: 0 });

            // 연속 학습일 계산
            let streak = 0;
            const today = new Date().toISOString().split('T')[0];
            const sortedDates = parsed.map(d => d.date).sort().reverse();

            for (let i = 0; i < sortedDates.length; i++) {
                const expectedDate = new Date();
                expectedDate.setDate(expectedDate.getDate() - i);
                const expected = expectedDate.toISOString().split('T')[0];

                if (sortedDates[i] === expected) {
                    streak++;
                } else {
                    break;
                }
            }

            setTotalStats({ ...totals, streak });
        }
    }, [isSessionActive, vocabCount]); // 세션 상태 또는 어휘 수 변경 시 데이터 갱신

    // 데이터 실시간 동기화 (1초마다 로컬 스토리지 읽기)
    const [, setTick] = useState(0);
    useEffect(() => {
        const interval = setInterval(() => {
            // Force re-render to update stats and timer
            setTick(prev => prev + 1);

            // Re-fetch stats from localStorage to reflect global timer updates
            const savedStats = localStorage.getItem('toeic_learning_stats');
            if (savedStats) {
                const parsed = JSON.parse(savedStats) as DailyStats[];
                setHistoricalStats(parsed);

                // 총합 재계산
                const totals = parsed.reduce((acc, day) => ({
                    totalQuestions: acc.totalQuestions + day.questionsCompleted,
                    totalVocab: acc.totalVocab + day.vocabAdded,
                    totalTime: acc.totalTime + day.timeSpent,
                    streak: acc.streak,
                }), { totalQuestions: 0, totalVocab: 0, totalTime: 0, streak: 0 });

                // 연속 학습일 재계산
                let streak = 0;
                const sortedDates = parsed.map(d => d.date).sort().reverse();
                for (let i = 0; i < sortedDates.length; i++) {
                    const expectedDate = new Date();
                    expectedDate.setDate(expectedDate.getDate() - i);
                    const expected = expectedDate.toISOString().split('T')[0];
                    if (sortedDates[i] === expected) streak++;
                    else break;
                }
                setTotalStats({ ...totals, streak });
            } else {
                // localStorage가 비어있으면 상태도 초기화
                setHistoricalStats([]);
                setTotalStats({ totalQuestions: 0, totalVocab: 0, totalTime: 0, streak: 0 });
            }
        }, 1000);
        return () => clearInterval(interval);
    }, []); // Run constantly to sync with App.tsx timer

    // 현재 세션 정보
    const progress = getProgress();
    const duration = getSessionDuration();
    const durationMinutes = Math.floor(duration / 60);
    const durationSeconds = duration % 60;

    // 최근 7일 데이터 (차트용)
    const last7Days = [...Array(7)].map((_, i) => {
        const date = new Date();
        date.setDate(date.getDate() - (6 - i));
        const dateStr = date.toISOString().split('T')[0];
        const dayData = historicalStats.find(d => d.date === dateStr);
        return {
            day: ['일', '월', '화', '수', '목', '금', '토'][date.getDay()],
            date: dateStr,
            questions: dayData?.questionsCompleted || 0,
            vocab: dayData?.vocabAdded || 0,
            time: dayData?.timeSpent || 0, // 분 단위
        };
    });

    const maxQuestions = Math.max(...last7Days.map(d => d.questions), 1);
    const maxTime = Math.max(...last7Days.map(d => d.time), 1);

    // 시간 포맷팅 함수 (Xh Ymin)
    const formatTime = (minutes: number) => {
        const h = Math.floor(minutes / 60);
        const m = minutes % 60;
        if (h === 0) return `${m}min`;
        if (m === 0) return `${h}h`;
        return `${h}h ${m}min`;
    };

    return (
        <div className="max-w-4xl mx-auto space-y-8 animate-fadeIn">
            {/* 헤더 */}
            <div className="bg-gradient-to-br from-indigo-600 via-purple-600 to-pink-500 rounded-[3rem] p-10 text-white relative overflow-hidden">
                <div className="absolute top-0 right-0 opacity-10">
                    <BarChart3 className="w-64 h-64 -mr-16 -mt-16" />
                </div>

                <div className="relative z-10">
                    <div className="flex items-center justify-between mb-6">
                        <div className="flex items-center gap-4">
                            <div className="w-16 h-16 bg-white/20 backdrop-blur-sm rounded-2xl flex items-center justify-center">
                                <TrendingUp className="w-9 h-9" />
                            </div>
                            <div>
                                <h1 className="text-3xl font-black tracking-tight">학습 분석 대시보드</h1>
                                <p className="text-white/70 font-bold">나의 TOEIC 학습 여정을 한눈에</p>
                            </div>
                        </div>

                        {/* 초기화 버튼 */}
                        <button
                            onClick={() => setShowResetModal(true)}
                            className="flex items-center gap-2 px-5 py-3 bg-white/10 hover:bg-white/20 backdrop-blur-sm rounded-xl border border-white/20 text-white/80 hover:text-white font-bold text-sm transition-all active:scale-95"
                        >
                            <RotateCcw className="w-4 h-4" />
                            <span>데이터 초기화</span>
                        </button>
                    </div>

                    {/* 현재 세션 상태 */}
                    {isSessionActive && (
                        <div className="bg-white/10 backdrop-blur-sm rounded-2xl p-6 border border-white/20">
                            <div className="flex items-center gap-3 mb-4">
                                <div className="w-3 h-3 bg-emerald-400 rounded-full animate-pulse"></div>
                                <span className="font-bold text-sm uppercase tracking-widest text-emerald-300">세션 진행 중</span>
                            </div>
                            <div className="grid grid-cols-3 gap-6">
                                <div>
                                    <div className="text-3xl font-black">{progress.current}/{progress.total}</div>
                                    <div className="text-sm text-white/60 font-bold">문제 진행</div>
                                </div>
                                <div>
                                    <div className="text-3xl font-black">{session?.addedToNotebook.size || 0}</div>
                                    <div className="text-sm text-white/60 font-bold">추가한 어휘</div>
                                </div>
                                <div>
                                    <div className="text-3xl font-black">{durationMinutes}:{durationSeconds.toString().padStart(2, '0')}</div>
                                    <div className="text-sm text-white/60 font-bold">진행 시간</div>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* 통계 카드들 */}
            <div className="grid grid-cols-4 gap-6">
                {[
                    { icon: <Target className="w-7 h-7" />, value: totalStats.totalQuestions, label: '총 풀이 문제', color: 'bg-blue-500', textColor: 'text-blue-600', clickable: false },
                    { icon: <BookmarkPlus className="w-7 h-7" />, value: vocabCount, label: '저장한 어휘', color: 'bg-emerald-500', textColor: 'text-emerald-600', clickable: false },
                    { icon: <Clock className="w-7 h-7" />, value: formatTime(totalStats.totalTime), label: '총 학습 시간', color: 'bg-amber-500', textColor: 'text-amber-600', clickable: true, onClick: () => setShowTimeGraphModal(true) },
                    { icon: <Zap className="w-7 h-7" />, value: `${totalStats.streak}일`, label: '연속 학습', color: 'bg-purple-500', textColor: 'text-purple-600', clickable: false },
                ].map((stat, i) => (
                    <div
                        key={i}
                        onClick={stat.clickable ? stat.onClick : undefined}
                        className={`bg-white rounded-[2rem] p-8 shadow-xl border border-slate-100 hover:shadow-2xl transition-all hover:-translate-y-1 ${stat.clickable ? 'cursor-pointer ring-2 ring-transparent hover:ring-amber-300' : ''}`}
                    >
                        <div className={`w-14 h-14 ${stat.color} rounded-2xl flex items-center justify-center text-white mb-6 shadow-lg`}>
                            {stat.icon}
                        </div>
                        <div className={`text-4xl font-black ${stat.textColor} mb-2`}>{stat.value}</div>
                        <div className="text-sm text-slate-400 font-bold uppercase tracking-widest">
                            {stat.label}
                            {stat.clickable && <span className="text-amber-500 text-[10px] ml-1">(클릭)</span>}
                        </div>
                    </div>
                ))}
            </div>

            {/* 주간 활동 표 */}
            <div className="bg-white rounded-[3rem] p-10 shadow-xl border border-slate-100">
                <div className="flex items-center gap-4 mb-8">
                    <button
                        onClick={() => {
                            setCalendarMonth(new Date());
                            setShowCalendarModal(true);
                        }}
                        className="w-12 h-12 bg-indigo-100 rounded-2xl flex items-center justify-center hover:bg-indigo-200 transition-all active:scale-95 cursor-pointer"
                        title="월간 캘린더 보기"
                    >
                        <Calendar className="w-6 h-6 text-indigo-600" />
                    </button>
                    <div>
                        <h2 className="text-xl font-black text-slate-800">주간 학습 활동</h2>
                        <p className="text-sm text-slate-400 font-bold">최근 7일간 학습 현황 <span className="text-indigo-500">(캘린더 아이콘 클릭)</span></p>
                    </div>
                </div>

                <div className="overflow-hidden rounded-2xl border border-slate-200">
                    <table className="w-full">
                        <thead className="bg-slate-50">
                            <tr>
                                <th className="px-6 py-4 text-left text-xs font-black text-slate-500 uppercase tracking-wider">요일</th>
                                <th className="px-6 py-4 text-left text-xs font-black text-slate-500 uppercase tracking-wider">날짜</th>
                                <th className="px-6 py-4 text-center text-xs font-black text-indigo-600 uppercase tracking-wider">문제</th>
                                <th className="px-6 py-4 text-center text-xs font-black text-emerald-600 uppercase tracking-wider">어휘</th>
                                <th className="px-6 py-4 text-center text-xs font-black text-amber-600 uppercase tracking-wider">학습 시간</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {last7Days.map((day, i) => (
                                <tr key={i} className={`${i === 6 ? 'bg-indigo-50/50' : 'hover:bg-slate-50'} transition-colors`}>
                                    <td className={`px-6 py-4 text-sm font-black ${i === 6 ? 'text-indigo-600' : 'text-slate-600'}`}>
                                        {day.day}{i === 6 && <span className="ml-2 text-[10px] bg-indigo-100 text-indigo-600 px-2 py-0.5 rounded-full">오늘</span>}
                                    </td>
                                    <td className="px-6 py-4 text-sm text-slate-400 font-medium">{day.date.slice(5).replace('-', '/')}</td>
                                    <td className="px-6 py-4 text-center">
                                        <span className={`inline-flex items-center justify-center min-w-[2rem] px-2 py-1 rounded-lg text-sm font-black ${day.questions > 0 ? 'bg-indigo-100 text-indigo-700' : 'text-slate-300'}`}>
                                            {day.questions}
                                        </span>
                                    </td>
                                    <td className="px-6 py-4 text-center">
                                        <span className={`inline-flex items-center justify-center min-w-[2rem] px-2 py-1 rounded-lg text-sm font-black ${day.vocab > 0 ? 'bg-emerald-100 text-emerald-700' : 'text-slate-300'}`}>
                                            {day.vocab}
                                        </span>
                                    </td>
                                    <td className="px-6 py-4 text-center">
                                        <span className={`inline-flex items-center justify-center px-3 py-1 rounded-lg text-sm font-bold ${day.time > 0 ? 'bg-amber-100 text-amber-700' : 'text-slate-300'}`}>
                                            {day.time > 0 ? formatTime(day.time) : '-'}
                                        </span>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* 학습 팁 */}
            <div className="bg-gradient-to-r from-amber-50 to-orange-50 rounded-[2.5rem] p-8 border border-amber-100">
                <div className="flex items-start gap-5">
                    <div className="w-14 h-14 bg-amber-400 rounded-2xl flex items-center justify-center shadow-lg">
                        <Sparkles className="w-7 h-7 text-white" />
                    </div>
                    <div>
                        <h3 className="text-lg font-black text-amber-800 mb-2">오늘의 학습 팁</h3>
                        <p className="text-amber-700 font-medium leading-relaxed">
                            {totalStats.streak === 0
                                ? "오늘 첫 학습을 시작해보세요! 매일 조금씩 꾸준히 하는 것이 실력 향상의 비결입니다."
                                : totalStats.streak >= 7
                                    ? `🔥 ${totalStats.streak}일 연속 학습 중! 대단해요! 이 페이스를 유지하면 목표 점수에 빠르게 도달할 수 있습니다.`
                                    : `${totalStats.streak}일 연속 학습 중입니다. 7일 연속 달성까지 ${7 - totalStats.streak}일 남았어요!`
                            }
                        </p>
                    </div>
                </div>
            </div>

            {/* 학습 시간 측정 안내 */}
            <div className="bg-gradient-to-r from-slate-50 to-slate-100 rounded-[2rem] p-6 border border-slate-200">
                <div className="flex items-start gap-4">
                    <div className="w-10 h-10 bg-slate-200 rounded-xl flex items-center justify-center shrink-0">
                        <Info className="w-5 h-5 text-slate-500" />
                    </div>
                    <div className="space-y-2">
                        <h4 className="text-sm font-black text-slate-600">학습 시간 측정 방식</h4>
                        <div className="text-xs text-slate-500 font-medium leading-relaxed space-y-1">
                            <p>• 앱을 사용 중일 때 <span className="font-bold text-slate-600">1분마다</span> 학습 시간이 자동으로 기록됩니다.</p>
                            <p>• <span className="font-bold text-indigo-600">학습 분석 대시보드</span> 탭은 통계 확인 용도이므로 학습 시간에서 <span className="font-bold text-rose-500">제외</span>됩니다.</p>
                            <p>• 기록은 <span className="font-bold text-slate-600">최근 30일간</span> 보관되며, 브라우저를 닫으면 타이머가 일시 정지됩니다.</p>
                        </div>
                    </div>
                </div>
            </div>

            {/* 데이터 없음 안내 */}
            {historicalStats.length === 0 && !isSessionActive && (
                <div className="text-center py-16">
                    <div className="w-24 h-24 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-6">
                        <Brain className="w-12 h-12 text-slate-300" />
                    </div>
                    <h3 className="text-xl font-black text-slate-400 mb-2">아직 학습 기록이 없습니다</h3>
                    <p className="text-slate-400 font-medium">AI 튜터 탭에서 첫 번째 문제를 풀어보세요!</p>
                </div>
            )}

            {/* 캘린더 모달 */}
            {showCalendarModal && (
                <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 animate-fadeIn">
                    <div className="bg-white rounded-[2.5rem] p-8 max-w-lg w-full mx-4 shadow-2xl animate-pop">
                        {/* 모달 헤더 */}
                        <div className="flex items-center justify-between mb-6">
                            <div className="flex items-center gap-3">
                                <button
                                    onClick={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1))}
                                    className="p-2 hover:bg-slate-100 rounded-xl transition-all"
                                >
                                    <ChevronLeft className="w-5 h-5 text-slate-600" />
                                </button>
                                <h2 className="text-xl font-black text-slate-800">
                                    {calendarMonth.getFullYear()}년 {calendarMonth.getMonth() + 1}월
                                </h2>
                                <button
                                    onClick={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1))}
                                    className="p-2 hover:bg-slate-100 rounded-xl transition-all"
                                >
                                    <ChevronRight className="w-5 h-5 text-slate-600" />
                                </button>
                            </div>
                            <button
                                onClick={() => setShowCalendarModal(false)}
                                className="p-2 hover:bg-slate-100 rounded-xl transition-all"
                            >
                                <X className="w-6 h-6 text-slate-400" />
                            </button>
                        </div>

                        {/* 요일 헤더 */}
                        <div className="grid grid-cols-7 gap-1 mb-2">
                            {['일', '월', '화', '수', '목', '금', '토'].map(day => (
                                <div key={day} className="text-center text-xs font-bold text-slate-400 py-2">
                                    {day}
                                </div>
                            ))}
                        </div>

                        {/* 달력 그리드 */}
                        <div className="grid grid-cols-7 gap-1">
                            {(() => {
                                const year = calendarMonth.getFullYear();
                                const month = calendarMonth.getMonth();
                                const firstDay = new Date(year, month, 1).getDay();
                                const daysInMonth = new Date(year, month + 1, 0).getDate();
                                const today = new Date().toISOString().split('T')[0];

                                const cells = [];

                                // 빈 셀 (이전 달)
                                for (let i = 0; i < firstDay; i++) {
                                    cells.push(<div key={`empty-${i}`} className="h-20"></div>);
                                }

                                // 날짜 셀
                                for (let day = 1; day <= daysInMonth; day++) {
                                    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                                    const dayData = historicalStats.find(d => d.date === dateStr);
                                    const isToday = dateStr === today;

                                    cells.push(
                                        <div
                                            key={day}
                                            className={`h-20 p-1.5 rounded-xl border transition-all ${isToday ? 'bg-indigo-50 border-indigo-200' : 'border-slate-100 hover:border-slate-200'}`}
                                        >
                                            <div className={`text-xs font-bold mb-1 ${isToday ? 'text-indigo-600' : 'text-slate-500'}`}>
                                                {day}
                                            </div>
                                            {dayData && (dayData.questionsCompleted > 0 || dayData.vocabAdded > 0 || dayData.timeSpent > 0) && (
                                                <div className="space-y-0.5">
                                                    {dayData.questionsCompleted > 0 && (
                                                        <div className="text-[9px] font-bold text-indigo-600 bg-indigo-100 rounded px-1 py-0.5 truncate">
                                                            문제 {dayData.questionsCompleted}
                                                        </div>
                                                    )}
                                                    {dayData.vocabAdded > 0 && (
                                                        <div className="text-[9px] font-bold text-emerald-600 bg-emerald-100 rounded px-1 py-0.5 truncate">
                                                            어휘 {dayData.vocabAdded}
                                                        </div>
                                                    )}
                                                    {dayData.timeSpent > 0 && (
                                                        <div className="text-[9px] font-bold text-amber-600 bg-amber-100 rounded px-1 py-0.5 truncate">
                                                            {formatTime(dayData.timeSpent)}
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    );
                                }

                                return cells;
                            })()}
                        </div>

                        {/* 범례 */}
                        <div className="flex items-center justify-center gap-6 mt-6 pt-4 border-t border-slate-100">
                            <div className="flex items-center gap-2">
                                <div className="w-3 h-3 bg-indigo-500 rounded"></div>
                                <span className="text-xs font-bold text-slate-500">문제</span>
                            </div>
                            <div className="flex items-center gap-2">
                                <div className="w-3 h-3 bg-emerald-500 rounded"></div>
                                <span className="text-xs font-bold text-slate-500">어휘</span>
                            </div>
                            <div className="flex items-center gap-2">
                                <div className="w-3 h-3 bg-amber-500 rounded"></div>
                                <span className="text-xs font-bold text-slate-500">학습시간</span>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* 시간대별 학습 시간 그래프 모달 */}
            {showTimeGraphModal && (
                <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 animate-fadeIn">
                    <div className="bg-white rounded-[2.5rem] p-8 max-w-2xl w-full mx-4 shadow-2xl animate-pop">
                        {/* 모달 헤더 */}
                        <div className="flex items-center justify-between mb-6">
                            <div className="flex items-center gap-4">
                                <div className="w-12 h-12 bg-amber-100 rounded-2xl flex items-center justify-center">
                                    <Clock className="w-6 h-6 text-amber-600" />
                                </div>
                                <div>
                                    <h2 className="text-xl font-black text-slate-800">시간대별 학습량</h2>
                                    <p className="text-sm text-slate-400 font-bold">24시간 학습 패턴 분석</p>
                                </div>
                            </div>
                            <button
                                onClick={() => setShowTimeGraphModal(false)}
                                className="p-2 hover:bg-slate-100 rounded-xl transition-all"
                            >
                                <X className="w-6 h-6 text-slate-400" />
                            </button>
                        </div>

                        {/* 날짜 선택 */}
                        <div className="flex items-center gap-3 mb-6">
                            <button
                                onClick={() => {
                                    const date = new Date(selectedGraphDate);
                                    date.setDate(date.getDate() - 1);
                                    setSelectedGraphDate(date.toISOString().split('T')[0]);
                                }}
                                className="p-2 hover:bg-slate-100 rounded-xl transition-all"
                            >
                                <ChevronLeft className="w-5 h-5 text-slate-600" />
                            </button>
                            <div className="flex-1 text-center">
                                <select
                                    value={selectedGraphDate}
                                    onChange={(e) => setSelectedGraphDate(e.target.value)}
                                    className="px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-700 cursor-pointer"
                                >
                                    {historicalStats.map(stat => (
                                        <option key={stat.date} value={stat.date}>
                                            {stat.date} {stat.date === new Date().toISOString().split('T')[0] ? '(오늘)' : ''}
                                        </option>
                                    ))}
                                    {!historicalStats.find(s => s.date === selectedGraphDate) && (
                                        <option value={selectedGraphDate}>{selectedGraphDate} (데이터 없음)</option>
                                    )}
                                </select>
                            </div>
                            <button
                                onClick={() => {
                                    const date = new Date(selectedGraphDate);
                                    date.setDate(date.getDate() + 1);
                                    const newDate = date.toISOString().split('T')[0];
                                    if (newDate <= new Date().toISOString().split('T')[0]) {
                                        setSelectedGraphDate(newDate);
                                    }
                                }}
                                className="p-2 hover:bg-slate-100 rounded-xl transition-all"
                            >
                                <ChevronRight className="w-5 h-5 text-slate-600" />
                            </button>
                        </div>

                        {/* 24시간 꺾은선 그래프 */}
                        <div className="bg-slate-50 rounded-2xl p-6">
                            {(() => {
                                const selectedData = historicalStats.find(d => d.date === selectedGraphDate);
                                const hourlyData = selectedData?.hourlyData || {};

                                // 24시간 데이터 배열 생성
                                const hours = [...Array(24)].map((_, hour) => ({
                                    hour,
                                    time: hourlyData[hour] || 0,
                                }));

                                const maxTimeValue = Math.max(...hours.map(h => h.time), 10);
                                const graphHeight = 200;

                                // SVG 포인트 생성
                                const points = hours.map((h, i) => {
                                    const x = (i / 23) * 100;
                                    const y = 100 - (h.time / maxTimeValue) * 100;
                                    return `${x},${y}`;
                                }).join(' ');

                                // 영역 채우기용 포인트
                                const areaPoints = `0,100 ${points} 100,100`;

                                const totalDayTime = hours.reduce((sum, h) => sum + h.time, 0);
                                const peakHour = hours.reduce((max, h) => h.time > max.time ? h : max, { hour: 0, time: 0 });

                                return (
                                    <div>
                                        <div className="relative">
                                            {/* Y축 라벨 */}
                                            <div className="absolute -left-2 top-0 bottom-8 flex flex-col justify-between text-[10px] font-bold text-slate-400">
                                                <span>{maxTimeValue}분</span>
                                                <span>{Math.floor(maxTimeValue / 2)}분</span>
                                                <span>0</span>
                                            </div>

                                            {/* 그래프 영역 */}
                                            <div className="ml-10">
                                                <svg viewBox="0 0 100 100" className="w-full" style={{ height: graphHeight }} preserveAspectRatio="none">
                                                    {/* 그리드 라인 */}
                                                    <line x1="0" y1="50" x2="100" y2="50" stroke="#e2e8f0" strokeWidth="0.5" strokeDasharray="2,2" />
                                                    <line x1="0" y1="0" x2="100" y2="0" stroke="#e2e8f0" strokeWidth="0.5" />
                                                    <line x1="0" y1="100" x2="100" y2="100" stroke="#e2e8f0" strokeWidth="0.5" />

                                                    {/* 영역 채우기 */}
                                                    <polygon
                                                        points={areaPoints}
                                                        fill="url(#hourlyGradient)"
                                                        opacity="0.3"
                                                    />

                                                    {/* 꺾은선 */}
                                                    <polyline
                                                        points={points}
                                                        fill="none"
                                                        stroke="#f59e0b"
                                                        strokeWidth="2"
                                                        strokeLinecap="round"
                                                        strokeLinejoin="round"
                                                        vectorEffect="non-scaling-stroke"
                                                    />

                                                    {/* 포인트들 */}
                                                    {hours.map((h, i) => {
                                                        const x = (i / 23) * 100;
                                                        const y = 100 - (h.time / maxTimeValue) * 100;
                                                        return h.time > 0 ? (
                                                            <circle
                                                                key={i}
                                                                cx={x}
                                                                cy={y}
                                                                r="1.5"
                                                                fill="#f59e0b"
                                                                vectorEffect="non-scaling-stroke"
                                                            />
                                                        ) : null;
                                                    })}

                                                    {/* 그라데이션 정의 */}
                                                    <defs>
                                                        <linearGradient id="hourlyGradient" x1="0%" y1="0%" x2="0%" y2="100%">
                                                            <stop offset="0%" stopColor="#f59e0b" />
                                                            <stop offset="100%" stopColor="#fef3c7" />
                                                        </linearGradient>
                                                    </defs>
                                                </svg>

                                                {/* X축 라벨 */}
                                                <div className="flex justify-between mt-2 text-[10px] font-bold text-slate-400">
                                                    <span>0시</span>
                                                    <span>6시</span>
                                                    <span>12시</span>
                                                    <span>18시</span>
                                                    <span>24시</span>
                                                </div>
                                            </div>
                                        </div>

                                        {/* 시간대 막대 그래프 (추가 시각화) */}
                                        <div className="mt-6 pt-4 border-t border-slate-200">
                                            <div className="text-xs font-bold text-slate-500 mb-3">시간대별 상세</div>
                                            <div className="flex gap-0.5 h-12">
                                                {hours.map((h, i) => (
                                                    <div
                                                        key={i}
                                                        className="flex-1 flex flex-col justify-end group relative"
                                                    >
                                                        <div
                                                            className={`w-full rounded-t transition-all ${h.time > 0 ? 'bg-amber-400 hover:bg-amber-500' : 'bg-slate-200'}`}
                                                            style={{ height: `${(h.time / maxTimeValue) * 100}%`, minHeight: h.time > 0 ? '4px' : '2px' }}
                                                        />
                                                        {/* 툴팁 */}
                                                        <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2 py-1 bg-slate-800 text-white text-[10px] font-bold rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none z-10">
                                                            {i}시: {h.time}분
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>

                                        {/* 통계 요약 */}
                                        <div className="grid grid-cols-3 gap-4 mt-6">
                                            <div className="bg-amber-50 rounded-xl p-4 text-center">
                                                <div className="text-2xl font-black text-amber-600">{formatTime(totalDayTime)}</div>
                                                <div className="text-xs font-bold text-amber-500">해당일 총 학습</div>
                                            </div>
                                            <div className="bg-slate-100 rounded-xl p-4 text-center">
                                                <div className="text-2xl font-black text-slate-600">{peakHour.time > 0 ? `${peakHour.hour}시` : '-'}</div>
                                                <div className="text-xs font-bold text-slate-400">가장 많이 학습한 시간</div>
                                            </div>
                                            <div className="bg-slate-100 rounded-xl p-4 text-center">
                                                <div className="text-2xl font-black text-slate-600">{peakHour.time > 0 ? `${peakHour.time}분` : '-'}</div>
                                                <div className="text-xs font-bold text-slate-400">최대 시간대 학습량</div>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })()}
                        </div>

                        {/* 안내 메시지 */}
                        {!historicalStats.find(d => d.date === selectedGraphDate)?.hourlyData && (
                            <div className="mt-4 p-4 bg-amber-50 rounded-xl border border-amber-100">
                                <div className="flex items-start gap-3">
                                    <Info className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                                    <p className="text-sm text-amber-700 font-medium">
                                        이 날짜에는 시간대별 데이터가 없습니다. 시간대별 기록은 업데이트 이후부터 저장됩니다.
                                    </p>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* 초기화 확인 모달 */}
            {showResetModal && (
                <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 animate-fadeIn">
                    <div className="bg-white rounded-[2.5rem] p-10 max-w-lg w-full mx-4 shadow-2xl animate-pop">
                        {/* 모달 헤더 */}
                        <div className="flex items-center gap-4 mb-8">
                            <div className="w-16 h-16 bg-red-100 rounded-2xl flex items-center justify-center">
                                <AlertTriangle className="w-9 h-9 text-red-500" />
                            </div>
                            <div>
                                <h2 className="text-2xl font-black text-slate-800">데이터 초기화</h2>
                                <p className="text-slate-500 font-medium">이 작업은 되돌릴 수 없습니다</p>
                            </div>
                        </div>

                        {/* 초기화 옵션 */}
                        <div className="space-y-4 mb-8">
                            <button
                                onClick={() => setResetType('stats')}
                                className={`w-full p-5 rounded-2xl border-2 text-left transition-all ${resetType === 'stats'
                                    ? 'border-red-500 bg-red-50'
                                    : 'border-slate-200 hover:border-slate-300 bg-white'
                                    }`}
                            >
                                <div className="flex items-center gap-4">
                                    <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${resetType === 'stats' ? 'border-red-500' : 'border-slate-300'
                                        }`}>
                                        {resetType === 'stats' && <div className="w-2.5 h-2.5 bg-red-500 rounded-full" />}
                                    </div>
                                    <div>
                                        <div className="font-bold text-slate-800">학습 통계만 초기화</div>
                                        <div className="text-sm text-slate-500">문제 풀이 기록, 학습 시간, 연속 학습일 초기화</div>
                                    </div>
                                </div>
                            </button>

                            <button
                                onClick={() => setResetType('all')}
                                className={`w-full p-5 rounded-2xl border-2 text-left transition-all ${resetType === 'all'
                                    ? 'border-red-500 bg-red-50'
                                    : 'border-slate-200 hover:border-slate-300 bg-white'
                                    }`}
                            >
                                <div className="flex items-center gap-4">
                                    <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${resetType === 'all' ? 'border-red-500' : 'border-slate-300'
                                        }`}>
                                        {resetType === 'all' && <div className="w-2.5 h-2.5 bg-red-500 rounded-full" />}
                                    </div>
                                    <div>
                                        <div className="font-bold text-slate-800">모든 데이터 초기화</div>
                                        <div className="text-sm text-slate-500">통계 + 저장된 어휘, 대화 기록, 북마크 등 전부 삭제</div>
                                    </div>
                                </div>
                            </button>
                        </div>

                        {/* 경고 메시지 */}
                        <div className="p-4 bg-amber-50 rounded-xl border border-amber-100 mb-8">
                            <div className="flex items-start gap-3">
                                <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                                <p className="text-sm text-amber-700 font-medium">
                                    {resetType === 'stats'
                                        ? '풀이한 문제 수, 학습 시간, 연속 학습일 기록이 삭제됩니다. 저장한 어휘와 대화는 유지됩니다.'
                                        : '모든 학습 기록, 저장된 어휘, 검색 기록, AI 대화 기록이 영구 삭제됩니다.'
                                    }
                                </p>
                            </div>
                        </div>

                        {/* 버튼들 */}
                        <div className="flex gap-4">
                            <button
                                onClick={() => setShowResetModal(false)}
                                className="flex-1 py-4 bg-slate-100 text-slate-600 rounded-2xl font-bold hover:bg-slate-200 transition-all active:scale-95"
                            >
                                취소
                            </button>
                            <button
                                onClick={() => resetLearningData(resetType)}
                                className="flex-1 py-4 bg-red-500 text-white rounded-2xl font-bold hover:bg-red-600 transition-all active:scale-95 flex items-center justify-center gap-2"
                            >
                                <Trash2 className="w-5 h-5" />
                                초기화 실행
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default LearningDashboard;
