'use client';

import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  Flame,
  CheckCircle2,
  BookOpen,
  X,
  Zap,
  Sparkles,
} from 'lucide-react';
import { useI18n } from '@/lib/hooks/use-i18n';
import { useStudyCheckinStore } from '@/lib/store/study-checkin';
import { cn } from '@/lib/utils';

function getTodayStr(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatDateLabel(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00');
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  if (dateStr === getTodayStr()) return 'Today';
  if (dateStr === (() => {
    const y = new Date();
    y.setDate(y.getDate() - 1);
    return `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`;
  })()) return 'Yesterday';

  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function getLast7Days(): string[] {
  const days: string[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    days.push(
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
    );
  }
  return days;
}

const WEEKDAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export function StudyCheckinButton() {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const { todayRecord, history, load } = useStudyCheckinStore();

  useEffect(() => {
    load();
  }, [load]);

  const checkedIn = !!todayRecord;
  const streak = computeStreak(history);
  const showStreak = streak > 0;

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className={cn(
          'flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition-all',
          checkedIn
            ? 'bg-gradient-to-r from-amber-50 to-orange-50 dark:from-amber-950/30 dark:to-orange-950/30 text-amber-600 dark:text-amber-400 border border-amber-200/60 dark:border-amber-700/40 shadow-sm hover:shadow-md'
            : 'text-gray-400 dark:text-gray-500 hover:bg-white dark:hover:bg-gray-700 hover:text-gray-700 dark:hover:text-gray-300 hover:shadow-sm border border-transparent hover:border-gray-200/50 dark:hover:border-gray-600/50',
        )}
        title={checkedIn ? `${t('checkin.checkedIn')} · ${streak}-day streak` : t('checkin.checkIn')}
      >
        {showStreak ? (
          <>
            <Flame className="size-3.5 fill-amber-500/30 text-amber-500" />
            <span className="tabular-nums">{streak}</span>
          </>
        ) : (
          <BookOpen className="size-3.5" />
        )}
      </button>

      <StudyCheckinDialogPortal key="dialog" open={open} onClose={() => setOpen(false)} />
    </>
  );
}

function StudyCheckinDialogPortal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {open && <StudyCheckinDialog onClose={onClose} />}
    </AnimatePresence>,
    document.body,
  );
}

function computeStreak(history: { date: string }[]): number {
  if (history.length === 0) return 0;
  const dates = history.map((h) => h.date).sort().reverse();
  let streak = 0;
  const today = getTodayStr();
  const checkDate = new Date();

  // Start from today or yesterday
  let idx = 0;
  if (dates[0] === today) {
    idx = 0;
  } else {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yStr = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;
    if (dates[0] === yStr) {
      idx = 0;
    } else {
      return 0; // Streak broken
    }
  }

  for (let i = idx; i < dates.length; i++) {
    const expected = new Date(checkDate);
    expected.setDate(expected.getDate() - streak);
    const expectedStr = `${expected.getFullYear()}-${String(expected.getMonth() + 1).padStart(2, '0')}-${String(expected.getDate()).padStart(2, '0')}`;
    if (dates[i] === expectedStr) {
      streak++;
    } else {
      break;
    }
  }
  return streak;
}

function StudyCheckinDialog({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const { todayRecord, history, checkIn, updateTodayContent, load } =
    useStudyCheckinStore();
  const [content, setContent] = useState('');
  const [saving, setSaving] = useState(false);
  const [justCheckedIn, setJustCheckedIn] = useState(false);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (todayRecord && !justCheckedIn) {
      setContent(todayRecord.content);
    }
  }, [todayRecord, justCheckedIn]);

  const checkedIn = !!todayRecord || justCheckedIn;
  const streak = computeStreak(
    justCheckedIn && todayRecord
      ? history
      : justCheckedIn
        ? [...history, { date: getTodayStr() }]
        : history,
  );
  const last7 = getLast7Days();
  const checkedDates = new Set(
    justCheckedIn && todayRecord
      ? history.map((h) => h.date)
      : justCheckedIn
        ? [...history.map((h) => h.date), getTodayStr()]
        : history.map((h) => h.date),
  );

  const handleSave = async () => {
    if (!content.trim() || saving) return;
    setSaving(true);
    try {
      if (todayRecord && !justCheckedIn) {
        await updateTodayContent(content.trim());
      } else {
        await checkIn(content.trim());
        setJustCheckedIn(true);
      }
    } catch {
      /* error handled in store */
    } finally {
      setSaving(false);
    }
  };

  return (
    <motion.div
      className="fixed inset-0 z-[200] flex items-center justify-center overflow-hidden"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.15 } }}
    >
      <div
        className="absolute inset-0 bg-black/15 backdrop-blur-sm"
        onClick={onClose}
      />

      <motion.div
        initial={{ opacity: 0, scale: 0.92, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.92, y: 20 }}
        transition={{ type: 'spring', stiffness: 350, damping: 28 }}
        className="relative z-10 w-full max-w-sm mx-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl border border-gray-100 dark:border-gray-800 overflow-hidden">
          {/* ── Gradient Header ── */}
          <div className={cn(
            'relative px-5 pt-5 pb-8',
            checkedIn
              ? 'bg-gradient-to-br from-emerald-500 via-emerald-400 to-teal-400 dark:from-emerald-600 dark:via-emerald-500 dark:to-teal-500'
              : 'bg-gradient-to-br from-gray-100 to-gray-50 dark:from-gray-800 dark:to-gray-850',
          )}>
            {/* Decorative dots */}
            <div className="absolute inset-0 overflow-hidden pointer-events-none">
              <div className={cn(
                'absolute -top-6 -right-6 size-24 rounded-full opacity-20',
                checkedIn ? 'bg-white/20' : 'bg-gray-300/30 dark:bg-gray-700/30',
              )} />
              <div className={cn(
                'absolute -bottom-4 -left-4 size-16 rounded-full opacity-10',
                checkedIn ? 'bg-white/20' : 'bg-gray-300/20 dark:bg-gray-700/20',
              )} />
            </div>

            <div className="relative flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className={cn(
                  'size-10 rounded-2xl flex items-center justify-center shadow-lg',
                  checkedIn
                    ? 'bg-white/25 text-white'
                    : 'bg-gray-200 dark:bg-gray-700 text-gray-500 dark:text-gray-400',
                )}>
                  {checkedIn ? (
                    <CheckCircle2 className="size-5" />
                  ) : (
                    <BookOpen className="size-5" />
                  )}
                </div>
                <div>
                  <h2 className={cn(
                    'text-base font-semibold',
                    checkedIn ? 'text-white' : 'text-gray-800 dark:text-gray-200',
                  )}>
                    {checkedIn ? t('checkin.checkedIn') : t('checkin.title')}
                  </h2>
                  <p className={cn(
                    'text-[11px] mt-0.5',
                    checkedIn ? 'text-white/80' : 'text-gray-500 dark:text-gray-400',
                  )}>
                    {new Date().toLocaleDateString(undefined, {
                      weekday: 'long',
                      month: 'long',
                      day: 'numeric',
                    })}
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                className={cn(
                  'size-7 rounded-full flex items-center justify-center transition-colors',
                  checkedIn
                    ? 'text-white/70 hover:bg-white/15 hover:text-white'
                    : 'text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700 hover:text-gray-600 dark:hover:text-gray-300',
                )}
              >
                <X className="size-4" />
              </button>
            </div>

            {/* Streak badge */}
            {streak > 0 && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.15 }}
                className="relative mt-3 flex items-center gap-2"
              >
                <div className="inline-flex items-center gap-1.5 rounded-full bg-white/20 backdrop-blur-sm px-3 py-1">
                  <Flame className="size-3.5 text-white fill-white/60" />
                  <span className="text-xs font-bold text-white tabular-nums">
                    {streak}-day streak
                  </span>
                </div>
                {streak >= 3 && (
                  <div className="inline-flex items-center gap-1 rounded-full bg-amber-400/30 backdrop-blur-sm px-2.5 py-1">
                    <Zap className="size-3 text-amber-200" />
                    <span className="text-[10px] font-semibold text-amber-100">On fire!</span>
                  </div>
                )}
              </motion.div>
            )}
          </div>

          {/* ── Weekly Calendar ── */}
          <div className="px-5 -mt-4">
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-3">
              <div className="flex items-center justify-between gap-1">
                {last7.map((dateStr, i) => {
                  const isChecked = checkedDates.has(dateStr);
                  const isToday = dateStr === getTodayStr();
                  return (
                    <div key={dateStr} className="flex flex-col items-center gap-1 flex-1">
                      <span className="text-[10px] font-medium text-gray-400 dark:text-gray-500">
                        {WEEKDAY_LABELS[i]}
                      </span>
                      <div
                        className={cn(
                          'size-7 rounded-full flex items-center justify-center text-[11px] font-semibold transition-all',
                          isChecked
                            ? 'bg-emerald-500 text-white shadow-sm shadow-emerald-200 dark:shadow-emerald-900/30'
                            : isToday
                              ? 'bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400 ring-1 ring-gray-200 dark:ring-gray-600'
                              : 'bg-gray-50 dark:bg-gray-800/50 text-gray-400 dark:text-gray-500',
                        )}
                      >
                        {isChecked ? (
                          <CheckCircle2 className="size-3.5" />
                        ) : (
                          new Date(dateStr + 'T00:00:00').getDate()
                        )}
                      </div>
                      {isToday && (
                        <span className="text-[8px] font-semibold text-emerald-500 dark:text-emerald-400 uppercase tracking-wider">
                          Today
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* ── Content Area ── */}
          <div className="px-5 pt-4 pb-3">
            <div className="flex items-center gap-2 mb-2.5">
              <div className={cn(
                'size-4 rounded-md flex items-center justify-center',
                checkedIn ? 'bg-emerald-100 dark:bg-emerald-900/30' : 'bg-gray-100 dark:bg-gray-800',
              )}>
                <Sparkles className={cn(
                  'size-2.5',
                  checkedIn ? 'text-emerald-600 dark:text-emerald-400' : 'text-gray-400 dark:text-gray-500',
                )} />
              </div>
              <span className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                {t('checkin.whatLearned')}
              </span>
            </div>

            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder={t('checkin.contentPlaceholder')}
              disabled={checkedIn && !justCheckedIn}
              className={cn(
                'w-full resize-none rounded-xl border px-3.5 py-2.5 text-sm leading-relaxed transition-all',
                'placeholder:text-gray-400 dark:placeholder:text-gray-500',
                'focus:outline-none focus:ring-2',
                checkedIn && !justCheckedIn
                  ? 'border-emerald-200 dark:border-emerald-800/50 bg-emerald-50/50 dark:bg-emerald-950/20 text-gray-600 dark:text-gray-400 cursor-not-allowed'
                  : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-800 dark:text-gray-200 focus:ring-emerald-400/40 dark:focus:ring-emerald-500/40 focus:border-emerald-300 dark:focus:border-emerald-700',
              )}
              rows={3}
              autoFocus={!checkedIn}
            />

            <div className="flex items-center justify-between mt-3">
              <span className="text-[11px] text-gray-400 dark:text-gray-500">
                {content.trim().length > 0
                  ? `${content.trim().length} chars`
                  : t('checkin.writeReflection')}
              </span>
              <div className="flex items-center gap-2">
                {checkedIn && !justCheckedIn ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-1.5 rounded-full">
                    <CheckCircle2 className="size-3.5" />
                    {t('checkin.done')}
                  </span>
                ) : (
                  <button
                    onClick={handleSave}
                    disabled={!content.trim() || saving}
                    className={cn(
                      'inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold transition-all',
                      'bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900',
                      'hover:bg-gray-800 dark:hover:bg-gray-200',
                      'disabled:opacity-40 disabled:cursor-not-allowed',
                      'shadow-sm',
                      content.trim() && 'hover:shadow-md',
                    )}
                  >
                    {saving ? (
                      <>
                        <div className="size-3 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        {t('checkin.saving')}
                      </>
                    ) : (
                      <>
                        <Zap className="size-3" />
                        {t('checkin.checkInNow')}
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* ── History ── */}
          {history.length > 0 && (
            <div className="border-t border-gray-100 dark:border-gray-800 mx-5" />
          )}
          {history.length > 0 && (
            <div className="px-5 py-3 max-h-[180px] overflow-y-auto">
              <h4 className="text-[11px] font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider mb-2">
                {t('checkin.history')}
                <span className="ml-1.5 font-normal normal-case text-gray-300 dark:text-gray-600">
                  · {history.length} days
                </span>
              </h4>
              <div className="space-y-1">
                {history.slice(0, 10).map((record, idx) => (
                  <motion.div
                    key={record.date}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: idx * 0.03 }}
                    className={cn(
                      'flex items-start gap-3 rounded-lg px-3 py-2.5 transition-colors group',
                      record.date === getTodayStr()
                        ? 'bg-emerald-50/80 dark:bg-emerald-950/15'
                        : 'hover:bg-gray-50 dark:hover:bg-gray-800/40',
                    )}
                  >
                    <div className="shrink-0 flex flex-col items-center gap-0.5 mt-0.5">
                      <div className={cn(
                        'size-2 rounded-full',
                        record.date === getTodayStr()
                          ? 'bg-emerald-400 dark:bg-emerald-500'
                          : 'bg-gray-300 dark:bg-gray-600',
                      )} />
                      <span className="text-[9px] font-medium text-gray-400 dark:text-gray-500 whitespace-nowrap">
                        {formatDateLabel(record.date)}
                      </span>
                    </div>
                    <p className="text-xs text-gray-600 dark:text-gray-400 leading-relaxed line-clamp-2 group-hover:text-gray-800 dark:group-hover:text-gray-200 transition-colors">
                      {record.content}
                    </p>
                  </motion.div>
                ))}
              </div>
              {history.length > 10 && (
                <div className="mt-1 text-center">
                  <span className="text-[10px] text-gray-400 dark:text-gray-500">
                    + {history.length - 10} more days
                  </span>
                </div>
              )}
            </div>
          )}

          {/* ── Footer ── */}
          <div className="px-5 pb-4 pt-1">
            <button
              onClick={onClose}
              className="w-full text-[11px] text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-400 py-1.5 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors"
            >
              {t('checkin.close')}
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
