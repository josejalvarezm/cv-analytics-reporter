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
  
  // Match quality aggregation (using matchQuality if available, fallback to matchScore)
  const matchQualities = records
    .map(r => r.matchQuality !== undefined ? r.matchQuality : r.matchScore / 100)
    .sort((a, b) => a - b);
  const averageResponseTime = matchQualities.reduce((sum, score) => sum + score, 0) / matchQualities.length;
  
  // Match type distribution (as cache hit rate proxy)
  const fullMatches = records.filter(r => r.matchType === 'full').length;
  const cacheHitRate = (fullMatches / totalQueries) * 100;
  
  // LLM usage aggregation
  const llmUsage: Record<string, { count: number; tokens: number; cost: number }> = {};
  let totalTokens = 0;
  let totalCost = 0;
  
  records.forEach(record => {
    if (record.llmModel && record.llmTokens) {
      const model = record.llmModel;
      const tokens = record.llmTokens;
      const cost = record.llmCost || 0;
      
      if (!llmUsage[model]) {
        llmUsage[model] = { count: 0, tokens: 0, cost: 0 };
      }
      
      llmUsage[model].count++;
      llmUsage[model].tokens += tokens;
      llmUsage[model].cost += cost;
      
      totalTokens += tokens;
      totalCost += cost;
    }
  });
  
  // Response time statistics based on available data
  const matchScores = records.map(r => r.matchScore).sort((a, b) => a - b);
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
    const quality = record.matchQuality !== undefined ? record.matchQuality : record.matchScore / 100;
    
    if (existing) {
      existing.count++;
      existing.matchScores.push(quality);
    } else {
      queryCounts.set(record.query, {
        count: 1,
        matchScores: [quality]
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
    totalTokensUsed: totalTokens,
    totalCost,
    llmUsage,
    performance,
    topQueries,
    topSources
  };
}
