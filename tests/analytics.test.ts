/**
 * Unit tests for analytics aggregation
 */

import { aggregateWeeklyStats } from '../src/analytics';
import { AnalyticsRecord } from '../src/types';

describe('Analytics Aggregation', () => {
  const mockRecords: AnalyticsRecord[] = [
    {
      correlationId: 'test-1',
      timestamp: 1698765432000,
      week: '2025-W44',
      sessionId: 'session-1',
      query: 'What is your Python experience?',
      response: 'I have 10 years of Python experience...',
      llmUsage: {
        model: 'gpt-4',
        promptTokens: 150,
        completionTokens: 50,
        totalTokens: 200
      },
      performance: {
        totalTime: 450,
        llmTime: 400,
        retrievalTime: 30,
        cacheHit: false
      },
      metadata: {
        matchQuality: 0.95,
        sourcesUsed: ['experience', 'skills']
      }
    },
    {
      correlationId: 'test-2',
      timestamp: 1698765532000,
      week: '2025-W44',
      sessionId: 'session-1',
      query: 'What technologies do you know?',
      response: 'I work with TypeScript, React, Node.js...',
      llmUsage: {
        model: 'gpt-4',
        promptTokens: 120,
        completionTokens: 40,
        totalTokens: 160
      },
      performance: {
        totalTime: 380,
        llmTime: 350,
        retrievalTime: 20,
        cacheHit: true
      },
      metadata: {
        matchQuality: 0.92,
        sourcesUsed: ['skills', 'projects']
      }
    },
    {
      correlationId: 'test-3',
      timestamp: 1698765632000,
      week: '2025-W44',
      sessionId: 'session-2',
      query: 'What is your Python experience?',
      response: 'I have 10 years of Python experience...',
      llmUsage: {
        model: 'gpt-3.5-turbo',
        promptTokens: 100,
        completionTokens: 30,
        totalTokens: 130
      },
      performance: {
        totalTime: 250,
        llmTime: 220,
        retrievalTime: 15,
        cacheHit: false
      },
      metadata: {
        matchQuality: 0.88,
        sourcesUsed: ['experience']
      }
    }
  ];

  describe('aggregateWeeklyStats', () => {
    it('should calculate basic statistics correctly', () => {
      const stats = aggregateWeeklyStats(mockRecords, '2025-W44');

      expect(stats.weekId).toBe('2025-W44');
      expect(stats.totalQueries).toBe(3);
      expect(stats.uniqueSessions).toBe(2);
      expect(stats.totalTokensUsed).toBe(490); // 200 + 160 + 130
    });

    it('should calculate cache hit rate', () => {
      const stats = aggregateWeeklyStats(mockRecords, '2025-W44');

      expect(stats.cacheHitRate).toBeCloseTo(33.33, 2); // 1 out of 3
    });

    it('should calculate average response time', () => {
      const stats = aggregateWeeklyStats(mockRecords, '2025-W44');

      expect(stats.averageResponseTime).toBeCloseTo(360, 0); // (450 + 380 + 250) / 3
    });

    it('should aggregate LLM usage by model', () => {
      const stats = aggregateWeeklyStats(mockRecords, '2025-W44');

      expect(stats.llmUsage['gpt-4']).toBeDefined();
      expect(stats.llmUsage['gpt-4'].count).toBe(2);
      expect(stats.llmUsage['gpt-4'].tokens).toBe(360); // 200 + 160

      expect(stats.llmUsage['gpt-3.5-turbo']).toBeDefined();
      expect(stats.llmUsage['gpt-3.5-turbo'].count).toBe(1);
      expect(stats.llmUsage['gpt-3.5-turbo'].tokens).toBe(130);
    });

    it('should calculate cost estimates', () => {
      const stats = aggregateWeeklyStats(mockRecords, '2025-W44');

      expect(stats.totalCost).toBeGreaterThan(0);
      expect(stats.llmUsage['gpt-4'].cost).toBeGreaterThan(0);
      expect(stats.llmUsage['gpt-3.5-turbo'].cost).toBeGreaterThan(0);
    });

    it('should calculate performance percentiles', () => {
      const stats = aggregateWeeklyStats(mockRecords, '2025-W44');

      expect(stats.performance.minResponseTime).toBe(250);
      expect(stats.performance.maxResponseTime).toBe(450);
      expect(stats.performance.p50ResponseTime).toBeGreaterThanOrEqual(250);
      expect(stats.performance.p50ResponseTime).toBeLessThanOrEqual(450);
    });

    it('should identify top queries', () => {
      const stats = aggregateWeeklyStats(mockRecords, '2025-W44');

      expect(stats.topQueries.length).toBeGreaterThan(0);
      expect(stats.topQueries[0].query).toBe('What is your Python experience?');
      expect(stats.topQueries[0].count).toBe(2);
      expect(stats.topQueries[0].avgMatchQuality).toBeCloseTo(0.915, 2); // (0.95 + 0.88) / 2
    });

    it('should identify top sources', () => {
      const stats = aggregateWeeklyStats(mockRecords, '2025-W44');

      expect(stats.topSources.length).toBeGreaterThan(0);
      
      const experienceSource = stats.topSources.find(s => s.source === 'experience');
      expect(experienceSource).toBeDefined();
      expect(experienceSource?.count).toBe(2);

      const skillsSource = stats.topSources.find(s => s.source === 'skills');
      expect(skillsSource).toBeDefined();
      expect(skillsSource?.count).toBe(2);
    });

    it('should handle empty records gracefully', () => {
      const stats = aggregateWeeklyStats([], '2025-W44');

      expect(stats.totalQueries).toBe(0);
      expect(stats.uniqueSessions).toBe(0);
      expect(stats.totalTokensUsed).toBe(0);
      expect(stats.totalCost).toBe(0);
      expect(stats.topQueries).toEqual([]);
      expect(stats.topSources).toEqual([]);
    });

    it('should handle records without metadata', () => {
      const recordsNoMetadata: AnalyticsRecord[] = [
        {
          correlationId: 'test-4',
          timestamp: 1698765732000,
          week: '2025-W44',
          sessionId: 'session-3',
          query: 'Test query',
          response: 'Test response',
          llmUsage: {
            model: 'gpt-4',
            promptTokens: 100,
            completionTokens: 50,
            totalTokens: 150
          },
          performance: {
            totalTime: 300,
            llmTime: 280,
            retrievalTime: 10,
            cacheHit: false
          }
        }
      ];

      const stats = aggregateWeeklyStats(recordsNoMetadata, '2025-W44');

      expect(stats.totalQueries).toBe(1);
      expect(stats.topQueries[0].avgMatchQuality).toBeUndefined();
      expect(stats.topSources).toEqual([]);
    });
  });
});
