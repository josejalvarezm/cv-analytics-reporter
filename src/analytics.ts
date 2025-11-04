/**
 * Analytics aggregation and statistics calculation
 */

import { AnalyticsRecord, WeeklyStats } from './types';
import { getWeekDates } from './dynamodb';

/**
 * LLM token pricing (as of 2025, in £ per 1000 tokens)
 */
const TOKEN_PRICING: Record<string, { input: number; output: number }> = {
  'gpt-4': { input: 0.02, output: 0.06 },
  'gpt-4-turbo': { input: 0.01, output: 0.03 },
  'gpt-3.5-turbo': { input: 0.0005, output: 0.0015 },
  'claude-3-opus': { input: 0.015, output: 0.075 },
  'claude-3-sonnet': { input: 0.003, output: 0.015 },
  'claude-3-haiku': { input: 0.00025, output: 0.00125 }
};

/**
 * Calculate cost for LLM usage
 */
function calculateCost(model: string, promptTokens: number, completionTokens: number): number {
  const pricing = TOKEN_PRICING[model] || { input: 0.01, output: 0.03 }; // Default pricing
  const inputCost = (promptTokens / 1000) * pricing.input;
  const outputCost = (completionTokens / 1000) * pricing.output;
  return inputCost + outputCost;
}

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
  const uniqueSessions = new Set(records.map(r => r.sessionId)).size;
  
  // Cache hit rate
  const cacheHits = records.filter(r => r.performance.cacheHit).length;
  const cacheHitRate = (cacheHits / totalQueries) * 100;
  
  // LLM usage aggregation
  const llmUsage: Record<string, { count: number; tokens: number; cost: number }> = {};
  let totalTokens = 0;
  let totalCost = 0;
  
  records.forEach(record => {
    const model = record.llmUsage.model;
    const tokens = record.llmUsage.totalTokens;
    const cost = calculateCost(
      model,
      record.llmUsage.promptTokens,
      record.llmUsage.completionTokens
    );
    
    if (!llmUsage[model]) {
      llmUsage[model] = { count: 0, tokens: 0, cost: 0 };
    }
    
    llmUsage[model].count++;
    llmUsage[model].tokens += tokens;
    llmUsage[model].cost += cost;
    
    totalTokens += tokens;
    totalCost += cost;
  });
  
  // Response time statistics
  const responseTimes = records.map(r => r.performance.totalTime).sort((a, b) => a - b);
  const averageResponseTime = responseTimes.reduce((sum, time) => sum + time, 0) / responseTimes.length;
  
  const performance = {
    minResponseTime: responseTimes[0],
    maxResponseTime: responseTimes[responseTimes.length - 1],
    p50ResponseTime: percentile(responseTimes, 50),
    p95ResponseTime: percentile(responseTimes, 95),
    p99ResponseTime: percentile(responseTimes, 99)
  };
  
  // Top queries (deduplicate and count)
  const queryCounts = new Map<string, { count: number; matchQualities: number[] }>();
  records.forEach(record => {
    const existing = queryCounts.get(record.query);
    const matchQuality = record.metadata?.matchQuality;
    
    if (existing) {
      existing.count++;
      if (typeof matchQuality === 'number') {
        existing.matchQualities.push(matchQuality);
      }
    } else {
      queryCounts.set(record.query, {
        count: 1,
        matchQualities: typeof matchQuality === 'number' ? [matchQuality] : []
      });
    }
  });
  
  const topQueries = Array.from(queryCounts.entries())
    .map(([query, data]) => ({
      query,
      count: data.count,
      avgMatchQuality: data.matchQualities.length > 0
        ? data.matchQualities.reduce((a, b) => a + b, 0) / data.matchQualities.length
        : undefined
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);
  
  // Top sources
  const sourceCounts = new Map<string, number>();
  records.forEach(record => {
    if (record.metadata?.sourcesUsed && Array.isArray(record.metadata.sourcesUsed)) {
      record.metadata.sourcesUsed.forEach(source => {
        sourceCounts.set(source, (sourceCounts.get(source) || 0) + 1);
      });
    }
  });
  
  const topSources = Array.from(sourceCounts.entries())
    .map(([source, count]) => ({ source, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);
  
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
