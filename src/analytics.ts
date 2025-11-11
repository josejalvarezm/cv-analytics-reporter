/**
 * Analytics aggregation and statistics calculation
 */

import { AnalyticsRecord, WeeklyStats } from './types';
import { getWeekDates } from './dynamodb';

/**
 * Calculate percentile from sorted array
 */
function percentile(sortedArray: number[], p: number): number {
  if (sortedArray.length === 0) return 0;
  const index = Math.ceil((p / 100) * sortedArray.length) - 1;
  return sortedArray[Math.max(0, index)];
}

/**
 * Aggregate analytics records into weekly statistics
 */
export function aggregateWeeklyStats(records: AnalyticsRecord[], weekId: string): WeeklyStats {
  if (records.length === 0) {
    const { start, end } = getWeekDates(weekId);
    return {
      weekId,
      startDate: start.toISOString(),
      endDate: end.toISOString(),
      totalQueries: 0,
      uniqueSessions: 0,
      averageResponseTime: 0,
      cacheHitRate: 0,
      totalTokensUsed: 0,
      totalCost: 0,
      llmUsage: {},
      performance: {
        minResponseTime: 0,
        maxResponseTime: 0,
        p50ResponseTime: 0,
        p95ResponseTime: 0,
        p99ResponseTime: 0
      },
      topQueries: [],
      topSources: []
    };
  }
  
  const { start, end } = getWeekDates(weekId);
  
  // Basic counts
  const totalQueries = records.length;
  const uniqueSessions = new Set(records.map(r => r.sessionId).filter(Boolean)).size;
  
  // Match quality aggregation (using matchScore as a proxy for quality)
  const matchScores = records.map(r => r.matchScore).sort((a, b) => a - b);
  const averageResponseTime = matchScores.reduce((sum, score) => sum + score, 0) / matchScores.length;
  
  // Match type distribution (as cache hit rate proxy)
  const fullMatches = records.filter(r => r.matchType === 'full').length;
  const cacheHitRate = (fullMatches / totalQueries) * 100;
  
  // For now, no LLM usage data available (would need to be added to events)
  const llmUsage: Record<string, { count: number; tokens: number; cost: number }> = {};
  
  // Performance stats based on available data
  const performance = {
    minResponseTime: Math.min(...matchScores),
    maxResponseTime: Math.max(...matchScores),
    p50ResponseTime: percentile(matchScores, 50),
    p95ResponseTime: percentile(matchScores, 95),
    p99ResponseTime: percentile(matchScores, 99)
  };
  
  // Top queries (deduplicate and count)
  const queryCounts = new Map<string, { count: number; matchScores: number[] }>();
  records.forEach(record => {
    const existing = queryCounts.get(record.query);
    
    if (existing) {
      existing.count++;
      existing.matchScores.push(record.matchScore);
    } else {
      queryCounts.set(record.query, {
        count: 1,
        matchScores: [record.matchScore]
      });
    }
  });
  
  const topQueries = Array.from(queryCounts.entries())
    .map(([query, data]) => ({
      query,
      count: data.count,
      avgMatchQuality: data.matchScores.reduce((a, b) => a + b, 0) / data.matchScores.length
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);
  
  // Top sources - not available in current event format
  const topSources: Array<{ source: string; count: number }> = [];
  
  return {
    weekId,
    startDate: start.toISOString(),
    endDate: end.toISOString(),
    totalQueries,
    uniqueSessions,
    averageResponseTime,
    cacheHitRate,
    totalTokensUsed: 0,
    totalCost: 0,
    llmUsage,
    performance,
    topQueries,
    topSources
  };
}
