import { db } from '@/lib/utils/database';
import { createLogger } from '@/lib/logger';

const log = createLogger('Analytics');

export interface DashboardData {
  totalCourses: number;
  totalScenes: number;
  totalChatSessions: number;
  totalMessages: number;
  totalStudyDays: number;
  currentStreak: number;
  totalAgents: number;
  courseTrend: { month: string; count: number }[];
  sceneTypeDistribution: { type: string; count: number }[];
  studyHistory: { date: string; content: string }[];
  recentCourses: {
    id: string;
    name: string;
    sceneCount: number;
    chatCount: number;
    createdAt: number;
  }[];
  chatMessagesByCourse: { courseName: string; messageCount: number }[];
}

function getTodayStr(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatMonth(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export async function loadDashboardData(): Promise<DashboardData> {
  try {
    const stages = await db.stages.toArray();
    const scenes = await db.scenes.toArray();
    const chatSessions = await db.chatSessions.toArray();
    const checkins = await db.studyCheckins.orderBy('date').toArray();
    const agents = await db.generatedAgents.toArray();

    const totalCourses = stages.length;
    const totalScenes = scenes.length;
    const totalChatSessions = chatSessions.length;
    const totalAgents = agents.length;

    let totalMessages = 0;
    const chatMessagesByCourseMap = new Map<string, { courseName: string; messageCount: number }>();
    for (const session of chatSessions) {
      const msgCount = session.messages?.length || 0;
      totalMessages += msgCount;
      const stage = stages.find((s) => s.id === session.stageId);
      const name = stage?.name || session.stageId.slice(0, 8);
      const existing = chatMessagesByCourseMap.get(session.stageId);
      if (existing) {
        existing.messageCount += msgCount;
      } else {
        chatMessagesByCourseMap.set(session.stageId, { courseName: name, messageCount: msgCount });
      }
    }

    const today = getTodayStr();
    const totalStudyDays = checkins.length;
    const sortedCheckins = [...checkins].sort((a, b) => a.date.localeCompare(b.date));

    let currentStreak = 0;
    if (sortedCheckins.length > 0) {
      const checkinDates = new Set(sortedCheckins.map((c) => c.date));
      const cursor = new Date();
      while (checkinDates.has(getTodayStr())) {
        currentStreak++;
        cursor.setDate(cursor.getDate() - 1);
        const y = cursor.getFullYear();
        const m = String(cursor.getMonth() + 1).padStart(2, '0');
        const d = String(cursor.getDate()).padStart(2, '0');
        const dateStr = `${y}-${m}-${d}`;
        if (!checkinDates.has(dateStr)) break;
      }
    }

    const courseTrendMap = new Map<string, number>();
    for (const stage of stages) {
      const month = formatMonth(stage.createdAt);
      courseTrendMap.set(month, (courseTrendMap.get(month) || 0) + 1);
    }
    const courseTrend = Array.from(courseTrendMap.entries())
      .map(([month, count]) => ({ month, count }))
      .sort((a, b) => a.month.localeCompare(b.month));

    const sceneTypeMap = new Map<string, number>();
    for (const scene of scenes) {
      sceneTypeMap.set(scene.type, (sceneTypeMap.get(scene.type) || 0) + 1);
    }
    const sceneTypeDistribution = Array.from(sceneTypeMap.entries())
      .map(([type, count]) => ({ type, count }))
      .sort((a, b) => b.count - a.count);

    const courseSceneMap = new Map<string, number>();
    const courseChatMap = new Map<string, number>();
    for (const scene of scenes) {
      courseSceneMap.set(scene.stageId, (courseSceneMap.get(scene.stageId) || 0) + 1);
    }
    for (const session of chatSessions) {
      courseChatMap.set(session.stageId, (courseChatMap.get(session.stageId) || 0) + 1);
    }

    const recentCourses = stages
      .map((s) => ({
        id: s.id,
        name: s.name || s.id.slice(0, 8),
        sceneCount: courseSceneMap.get(s.id) || 0,
        chatCount: courseChatMap.get(s.id) || 0,
        createdAt: s.createdAt,
      }))
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 10);

    return {
      totalCourses,
      totalScenes,
      totalChatSessions,
      totalMessages,
      totalStudyDays,
      currentStreak,
      totalAgents,
      courseTrend,
      sceneTypeDistribution,
      studyHistory: sortedCheckins.reverse().slice(0, 30),
      recentCourses,
      chatMessagesByCourse: Array.from(chatMessagesByCourseMap.values())
        .sort((a, b) => b.messageCount - a.messageCount)
        .slice(0, 10),
    };
  } catch (error) {
    log.error('Failed to load dashboard data:', error);
    return {
      totalCourses: 0,
      totalScenes: 0,
      totalChatSessions: 0,
      totalMessages: 0,
      totalStudyDays: 0,
      currentStreak: 0,
      totalAgents: 0,
      courseTrend: [],
      sceneTypeDistribution: [],
      studyHistory: [],
      recentCourses: [],
      chatMessagesByCourse: [],
    };
  }
}
