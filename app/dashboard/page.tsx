'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'motion/react';
import {
  BarChart3,
  BookOpen,
  MessageSquare,
  CalendarDays,
  Bot,
  ArrowLeft,
  Sparkles,
  Layers,
  TrendingUp,
  Activity,
} from 'lucide-react';
import { loadDashboardData, type DashboardData } from '@/lib/analytics';
import { StatsCard } from '@/components/dashboard/stats-card';
import { useI18n } from '@/lib/hooks/use-i18n';

const SCENE_LABELS: Record<string, string> = {
  slide: 'dashboard.sceneSlide',
  quiz: 'dashboard.sceneQuiz',
  interactive: 'dashboard.sceneInteractive',
  pbl: 'dashboard.scenePbl',
};

const SCENE_COLORS: Record<string, string> = {
  slide: '#3b82f6',
  quiz: '#10b981',
  interactive: '#f59e0b',
  pbl: '#8b5cf6',
};

const BAR_COLOR = '#3b82f6';

function SimpleBarChart({
  data,
  color = BAR_COLOR,
  height = 180,
}: {
  data: { label: string; value: number }[];
  color?: string;
  height?: number;
}) {
  const maxVal = Math.max(...data.map((d) => d.value), 1);
  const w = Math.max(40, Math.min(60, 520 / Math.max(data.length, 1)));

  return (
    <div className="flex items-end justify-between gap-1.5" style={{ height }}>
      {data.map((d, i) => {
        const pct = (d.value / maxVal) * 100;
        return (
          <div key={i} className="flex flex-col items-center flex-1 min-w-0 h-full justify-end">
            <motion.div
              initial={{ height: 0 }}
              animate={{ height: `${Math.max(pct, 2)}%` }}
              transition={{ delay: i * 0.04, type: 'spring', stiffness: 200, damping: 20 }}
              className="w-full rounded-t-md"
              style={{ backgroundColor: color, maxWidth: w }}
            />
            <span className="text-[10px] text-gray-400 dark:text-gray-500 mt-1.5 truncate w-full text-center">
              {d.label}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function DonutChart({
  data,
  size = 140,
}: {
  data: { label: string; value: number; color: string }[];
  size?: number;
}) {
  const total = data.reduce((s, d) => s + d.value, 0) || 1;
  const cx = size / 2;
  const cy = size / 2;
  const r = size / 2 - 8;
  const strokeW = 22;

  let cumulative = 0;
  const arcs = data.map((d) => {
    const pct = d.value / total;
    const startAngle = cumulative * 360;
    cumulative += pct;
    const endAngle = cumulative * 360;
    return { ...d, startAngle, endAngle, pct };
  });

  function polarToCartesian(
    cx: number,
    cy: number,
    r: number,
    angleDeg: number,
  ): { x: number; y: number } {
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  }

  function describeArc(
    cx: number,
    cy: number,
    r: number,
    startAngle: number,
    endAngle: number,
  ): string {
    if (endAngle - startAngle >= 360) {
      return describeArc(cx, cy, r, 0, 359.9);
    }
    const start = polarToCartesian(cx, cy, r, endAngle);
    const end = polarToCartesian(cx, cy, r, startAngle);
    const largeArc = endAngle - startAngle > 180 ? 1 : 0;
    return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y}`;
  }

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0">
      {arcs.map((d, i) => (
        <motion.path
          key={i}
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ delay: i * 0.1, duration: 0.6 }}
          d={describeArc(cx, cy, r, d.startAngle, d.endAngle)}
          fill="none"
          stroke={d.color}
          strokeWidth={strokeW}
          strokeLinecap="butt"
        />
      ))}
      <circle cx={cx} cy={cy} r={r - strokeW / 2} fill="white" className="dark:fill-gray-900" />
      <text
        x={cx}
        y={cy - 4}
        textAnchor="middle"
        className="fill-gray-800 dark:fill-gray-200 text-xs font-bold"
      >
        {total}
      </text>
      <text x={cx} y={cy + 10} textAnchor="middle" className="fill-gray-400 text-[9px]">
        —
      </text>
    </svg>
  );
}

export default function DashboardPage() {
  const router = useRouter();
  const { t } = useI18n();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadDashboardData().then((d) => {
      setData(d);
      setLoading(false);
    });
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-950 flex items-center justify-center">
        <div className="flex items-center gap-3 text-gray-400">
          <div className="size-4 border-2 border-gray-300 dark:border-gray-600 border-t-blue-500 rounded-full animate-spin" />
          <span className="text-sm">{t('common.loading')}</span>
        </div>
      </div>
    );
  }

  const scenePieDataRaw = (data?.sceneTypeDistribution ?? []).map((d) => ({
    label: t(SCENE_LABELS[d.type] || d.type),
    value: d.count,
    color: SCENE_COLORS[d.type] || '#6b7280',
  }));
  const scenePieTotal = scenePieDataRaw.reduce((s, d) => s + d.value, 0) || 1;
  const scenePieData = scenePieDataRaw.map((d) => ({ ...d, pct: d.value / scenePieTotal }));

  const trendData = (data?.courseTrend ?? []).map((d) => ({
    label: d.month.slice(5),
    value: d.count,
  }));

  const chatData = (data?.chatMessagesByCourse ?? []).slice(0, 6).map((d) => ({
    label: d.courseName.length > 12 ? d.courseName.slice(0, 12) + '..' : d.courseName,
    value: d.messageCount,
  }));

  const topChatCourse = chatData.length > 0 ? Math.max(...chatData.map((d) => d.value)) : 0;

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-50 to-gray-100 dark:from-gray-950 dark:to-gray-900">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-white/70 dark:bg-gray-900/70 backdrop-blur-md border-b border-gray-100 dark:border-gray-800">
        <div className="max-w-6xl mx-auto px-4 h-14 flex items-center gap-3">
          <button
            onClick={() => router.push('/')}
            className="p-2 rounded-full text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 hover:text-gray-600 dark:hover:text-gray-300 transition-all"
          >
            <ArrowLeft className="size-4" />
          </button>
          <div className="flex items-center gap-2.5">
            <div className="size-8 rounded-xl bg-gradient-to-br from-blue-500 to-violet-500 flex items-center justify-center shadow-sm">
              <BarChart3 className="size-4 text-white" />
            </div>
            <div>
              <h1 className="text-sm font-semibold text-gray-800 dark:text-gray-200">
                {t('dashboard.title')}
              </h1>
              <p className="text-[10px] text-gray-400 dark:text-gray-500">
                {t('dashboard.subtitle')}
              </p>
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-4 py-6 pb-20 space-y-6">
        {/* Overview Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <StatsCard
            icon={<BookOpen className="size-5" />}
            label={t('dashboard.totalCourses')}
            value={data?.totalCourses ?? 0}
            color="blue"
            delay={0}
          />
          <StatsCard
            icon={<Layers className="size-5" />}
            label={t('dashboard.totalScenes')}
            value={data?.totalScenes ?? 0}
            color="emerald"
            delay={0.05}
          />
          <StatsCard
            icon={<MessageSquare className="size-5" />}
            label={t('dashboard.chatMessages')}
            value={data?.totalMessages ?? 0}
            color="violet"
            delay={0.1}
            sub={`${data?.totalChatSessions ?? 0} ${t('dashboard.sessions')}`}
          />
          <StatsCard
            icon={<CalendarDays className="size-5" />}
            label={t('dashboard.studyDays')}
            value={data?.totalStudyDays ?? 0}
            color="amber"
            delay={0.15}
            sub={
              data?.currentStreak && data.currentStreak > 0
                ? `${data.currentStreak}${t('dashboard.dayStreak')}`
                : undefined
            }
          />
          <StatsCard
            icon={<Bot className="size-5" />}
            label={t('dashboard.aiAgents')}
            value={data?.totalAgents ?? 0}
            color="rose"
            delay={0.2}
          />
        </div>

        {/* Charts Row */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Course Generation Trend */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="rounded-2xl border border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 p-5 shadow-sm"
          >
            <div className="flex items-center gap-2 mb-4">
              <div className="size-7 rounded-lg bg-blue-50 dark:bg-blue-950/30 flex items-center justify-center">
                <TrendingUp className="size-3.5 text-blue-600 dark:text-blue-400" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-gray-800 dark:text-gray-200">
                  {t('dashboard.courseTrend')}
                </h2>
                <p className="text-[10px] text-gray-400 dark:text-gray-500">
                  {t('dashboard.courseTrendDesc')}
                </p>
              </div>
            </div>
            {trendData.length === 0 ? (
              <div className="h-[180px] flex items-center justify-center text-xs text-gray-400">
                {t('dashboard.noTrendData')}
              </div>
            ) : (
              <SimpleBarChart data={trendData} />
            )}
          </motion.div>

          {/* Scene Type Distribution */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 }}
            className="rounded-2xl border border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 p-5 shadow-sm"
          >
            <div className="flex items-center gap-2 mb-4">
              <div className="size-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 flex items-center justify-center">
                <Activity className="size-3.5 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-gray-800 dark:text-gray-200">
                  {t('dashboard.sceneDistribution')}
                </h2>
                <p className="text-[10px] text-gray-400 dark:text-gray-500">
                  {t('dashboard.sceneDistributionDesc')}
                </p>
              </div>
            </div>
            {scenePieData.length === 0 ? (
              <div className="h-[180px] flex items-center justify-center text-xs text-gray-400">
                {t('dashboard.noSceneData')}
              </div>
            ) : (
              <div className="flex items-center gap-6">
                <DonutChart data={scenePieData} />
                <div className="flex-1 space-y-2 min-w-0">
                  {scenePieData.map((d) => (
                    <div key={d.label} className="flex items-center gap-2">
                      <div
                        className="size-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: d.color }}
                      />
                      <span className="text-xs text-gray-600 dark:text-gray-400 flex-1 min-w-0 truncate">
                        {d.label}
                      </span>
                      <span className="text-xs font-semibold text-gray-800 dark:text-gray-200 tabular-nums">
                        {d.value}
                      </span>
                      <span className="text-[10px] text-gray-400 w-8 text-right">
                        {Math.round(d.pct * 100)}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </motion.div>
        </div>

        {/* Bottom Row: Chat Activity + Recent Courses */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Chat Activity by Course */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="rounded-2xl border border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 p-5 shadow-sm"
          >
            <div className="flex items-center gap-2 mb-4">
              <div className="size-7 rounded-lg bg-violet-50 dark:bg-violet-950/30 flex items-center justify-center">
                <MessageSquare className="size-3.5 text-violet-600 dark:text-violet-400" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-gray-800 dark:text-gray-200">
                  {t('dashboard.chatActivity')}
                </h2>
                <p className="text-[10px] text-gray-400 dark:text-gray-500">
                  {t('dashboard.chatActivityDesc')}
                </p>
              </div>
            </div>
            {chatData.length === 0 ? (
              <div className="h-[180px] flex items-center justify-center text-xs text-gray-400">
                {t('dashboard.noChatData')}
              </div>
            ) : (
              <div className="space-y-2.5">
                {chatData.map((d, i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.05 }}
                    className="flex items-center gap-3"
                  >
                    <span className="text-xs text-gray-500 dark:text-gray-400 w-24 truncate text-right shrink-0">
                      {d.label}
                    </span>
                    <div className="flex-1 h-5 rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${(d.value / Math.max(topChatCourse, 1)) * 100}%` }}
                        transition={{ delay: i * 0.05 + 0.3, duration: 0.5 }}
                        className="h-full rounded-full bg-gradient-to-r from-violet-400 to-violet-500"
                      />
                    </div>
                    <span className="text-xs font-semibold text-gray-600 dark:text-gray-400 w-8 tabular-nums">
                      {d.value}
                    </span>
                  </motion.div>
                ))}
              </div>
            )}
          </motion.div>

          {/* Recent Courses */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.25 }}
            className="rounded-2xl border border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 p-5 shadow-sm"
          >
            <div className="flex items-center gap-2 mb-4">
              <div className="size-7 rounded-lg bg-amber-50 dark:bg-amber-950/30 flex items-center justify-center">
                <Sparkles className="size-3.5 text-amber-600 dark:text-amber-400" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-gray-800 dark:text-gray-200">
                  {t('dashboard.recentCourses')}
                </h2>
                <p className="text-[10px] text-gray-400 dark:text-gray-500">
                  {t('dashboard.recentCoursesDesc')}
                </p>
              </div>
            </div>
            {data?.recentCourses && data.recentCourses.length > 0 ? (
              <div className="divide-y divide-gray-50 dark:divide-gray-800">
                {data.recentCourses.map((course, i) => (
                  <motion.div
                    key={course.id}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.04 }}
                    className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0"
                  >
                    <div className="size-7 rounded-lg bg-gray-100 dark:bg-gray-800 flex items-center justify-center shrink-0">
                      <BookOpen className="size-3.5 text-gray-400" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium text-gray-700 dark:text-gray-300 truncate">
                        {course.name}
                      </p>
                      <p className="text-[10px] text-gray-400">
                        {course.sceneCount} {t('dashboard.scenes')} · {course.chatCount}{' '}
                        {t('dashboard.chats')}
                      </p>
                    </div>
                    <span className="text-[10px] text-gray-400 dark:text-gray-500 shrink-0">
                      {new Date(course.createdAt).toLocaleDateString()}
                    </span>
                  </motion.div>
                ))}
              </div>
            ) : (
              <div className="h-[180px] flex items-center justify-center text-xs text-gray-400">
                {t('dashboard.noCourses')}
              </div>
            )}
          </motion.div>
        </div>

        {/* Study History */}
        {data?.studyHistory && data.studyHistory.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="rounded-2xl border border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 p-5 shadow-sm"
          >
            <div className="flex items-center gap-2 mb-4">
              <div className="size-7 rounded-lg bg-rose-50 dark:bg-rose-950/30 flex items-center justify-center">
                <CalendarDays className="size-3.5 text-rose-600 dark:text-rose-400" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-gray-800 dark:text-gray-200">
                  {t('dashboard.studyActivity')}
                </h2>
                <p className="text-[10px] text-gray-400 dark:text-gray-500">
                  {t('dashboard.studyActivityDesc')}
                </p>
              </div>
            </div>
            <div className="space-y-2 max-h-[240px] overflow-y-auto pr-1">
              {data.studyHistory.slice(0, 15).map((record, i) => (
                <motion.div
                  key={record.date}
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.03 }}
                  className="flex items-start gap-3 rounded-lg px-3 py-2 hover:bg-gray-50 dark:hover:bg-gray-800/40 transition-colors"
                >
                  <div className="flex flex-col items-center gap-0.5 shrink-0 mt-0.5">
                    <div className="size-2 rounded-full bg-emerald-400 dark:bg-emerald-500" />
                    <span className="text-[9px] font-medium text-gray-400 whitespace-nowrap">
                      {record.date.slice(5)}
                    </span>
                  </div>
                  <p className="text-xs text-gray-600 dark:text-gray-400 leading-relaxed line-clamp-2">
                    {record.content}
                  </p>
                </motion.div>
              ))}
            </div>
          </motion.div>
        )}

        {data &&
          data.totalCourses === 0 &&
          data.totalStudyDays === 0 &&
          data.totalMessages === 0 && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.4 }}
              className="text-center py-16"
            >
              <div className="size-16 rounded-full bg-gray-100 dark:bg-gray-800 flex items-center justify-center mx-auto mb-4">
                <BarChart3 className="size-8 text-gray-300 dark:text-gray-600" />
              </div>
              <h3 className="text-sm font-semibold text-gray-500 dark:text-gray-400">
                {t('dashboard.noDataTitle')}
              </h3>
              <p className="text-xs text-gray-400 dark:text-gray-500 mt-1 max-w-sm mx-auto">
                {t('dashboard.noDataDesc')}
              </p>
              <button
                onClick={() => router.push('/')}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900 hover:bg-gray-800 dark:hover:bg-gray-200 transition-all shadow-sm"
              >
                <Sparkles className="size-3.5" />
                {t('dashboard.createClassroom')}
              </button>
            </motion.div>
          )}
      </div>
    </div>
  );
}
