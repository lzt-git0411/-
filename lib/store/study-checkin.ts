/**
 * Study Check-in Store
 *
 * Manages daily study check-in records, persisted in IndexedDB.
 * Tracks what the user learned each day with a simple text entry.
 */

import { create } from 'zustand';
import { db, type StudyCheckinRecord } from '@/lib/utils/database';
import { createLogger } from '@/lib/logger';

const log = createLogger('StudyCheckin');

export interface CheckinState {
  /** Today's check-in record (null if not yet checked in today) */
  todayRecord: StudyCheckinRecord | null;
  /** All historical check-in records, sorted by date descending */
  history: StudyCheckinRecord[];
  /** Whether data is still loading */
  loading: boolean;

  /** Load today's record and history from IndexedDB */
  load: () => Promise<void>;
  /** Check in for today with the given content */
  checkIn: (content: string) => Promise<void>;
  /** Update today's check-in content */
  updateTodayContent: (content: string) => Promise<void>;
}

function getTodayDate(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const useStudyCheckinStore = create<CheckinState>((set, get) => ({
  todayRecord: null,
  history: [],
  loading: true,

  load: async () => {
    try {
      set({ loading: true });
      const today = getTodayDate();
      const todayRecord = await db.studyCheckins.get(today) || null;
      const allRecords = await db.studyCheckins
        .orderBy('date')
        .reverse()
        .toArray();
      set({ todayRecord, history: allRecords, loading: false });
    } catch (error) {
      log.error('Failed to load check-in records:', error);
      set({ loading: false });
    }
  },

  checkIn: async (content: string) => {
    try {
      const today = getTodayDate();
      const now = Date.now();
      const record: StudyCheckinRecord = {
        date: today,
        content,
        createdAt: now,
        updatedAt: now,
      };
      await db.studyCheckins.put(record);
      set({ todayRecord: record });
      const history = await db.studyCheckins
        .orderBy('date')
        .reverse()
        .toArray();
      set({ history });
      log.info(`Checked in for ${today}`);
    } catch (error) {
      log.error('Failed to check in:', error);
      throw error;
    }
  },

  updateTodayContent: async (content: string) => {
    const { todayRecord } = get();
    if (!todayRecord) return;
    try {
      const updated: StudyCheckinRecord = {
        ...todayRecord,
        content,
        updatedAt: Date.now(),
      };
      await db.studyCheckins.put(updated);
      set({ todayRecord: updated });
      const history = await db.studyCheckins
        .orderBy('date')
        .reverse()
        .toArray();
      set({ history });
    } catch (error) {
      log.error('Failed to update check-in:', error);
      throw error;
    }
  },
}));
