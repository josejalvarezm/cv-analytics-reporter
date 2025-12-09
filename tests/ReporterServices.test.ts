/**
 * Unit tests for Reporter services
 * Tests business logic without AWS dependencies using mock data provider
 */

// Mock fs module to avoid file system access in tests
// Must be before imports to ensure proper hoisting
jest.mock('fs', () => ({
  readFileSync: jest.fn(() => `
    <html>
    <head><title>Weekly Report - {{weekId}}</title></head>
    <body>
      <h1>{{weekId}}</h1>
      <p>Total Queries: {{totalQueries}}</p>
      <p>Unique Sessions: {{uniqueSessions}}</p>
      {{#topQueries}}
      <p>{{query}}</p>
      {{/topQueries}}
    </body>
    </html>
  `),
}));

import { IAnalyticsDataProvider } from '../src/repositories/IAnalyticsDataProvider';
import { aggregateWeeklyStats } from '../src/analytics';
import { TemplateRenderer } from '../src/services/TemplateRenderer';
import { ReportGenerator } from '../src/services/ReportGenerator';
import type { AnalyticsRecord, WeeklyStats } from '../src/types';

/**
 * Mock data provider for testing (no AWS needed)
 */
class MockAnalyticsProvider implements IAnalyticsDataProvider {
  private records: AnalyticsRecord[] = [];

  constructor(mockRecords: AnalyticsRecord[] = []) {
    this.records = mockRecords;
  }

  async getWeeklyRecords(weekId: string): Promise<AnalyticsRecord[]> {
    return this.records.filter(r => r.week === weekId);
  }

  // Test helper
  setRecords(records: AnalyticsRecord[]): void {
    this.records = records;
  }
}

describe('IAnalyticsDataProvider', () => {
  describe('MockAnalyticsProvider', () => {
    it('should return records for specific week', async () => {
      const mockData: AnalyticsRecord[] = [
        {
          requestId: 'req-1',
          timestamp: Date.now(),
          week: '2025-W45',
          query: 'Python experience?',
          matchType: 'full',
          matchScore: 95,
          reasoning: 'Strong Python match',
        },
        {
          requestId: 'req-2',
          timestamp: Date.now(),
          week: '2025-W46',
          query: 'SQL Server?',
          matchType: 'full',
          matchScore: 90,
          reasoning: 'SQL Server match',
        },
      ];

      const provider = new MockAnalyticsProvider(mockData);
      const week45Records = await provider.getWeeklyRecords('2025-W45');
      const week46Records = await provider.getWeeklyRecords('2025-W46');

      expect(week45Records.length).toBe(1);
      expect(week45Records[0].query).toBe('Python experience?');
      expect(week46Records.length).toBe(1);
      expect(week46Records[0].query).toBe('SQL Server?');
    });

    it('should return empty array for week with no records', async () => {
      const provider = new MockAnalyticsProvider([]);
      const records = await provider.getWeeklyRecords('2025-W99');

      expect(records).toEqual([]);
    });
  });
});

describe('aggregateWeeklyStats', () => {
  it('should calculate correct statistics from records', () => {
    const records: AnalyticsRecord[] = [
      {
        requestId: 'req-1',
        timestamp: Date.now(),
        week: '2025-W45',
        query: 'Python experience?',
        matchType: 'full',
        matchScore: 95,
        reasoning: 'Python match',
        sessionId: 'session-1',
      },
      {
        requestId: 'req-2',
        timestamp: Date.now(),
        week: '2025-W45',
        query: 'SQL Server experience?',
        matchType: 'full',
        matchScore: 90,
        reasoning: 'SQL match',
        sessionId: 'session-1',
      },
      {
        requestId: 'req-3',
        timestamp: Date.now(),
        week: '2025-W45',
        query: 'JavaScript?',
        matchType: 'partial',
        matchScore: 60,
        reasoning: 'Partial match',
        sessionId: 'session-2',
      },
    ];

    const stats = aggregateWeeklyStats(records, '2025-W45');

    expect(stats.weekId).toBe('2025-W45');
    expect(stats.totalQueries).toBe(3);
    expect(stats.uniqueSessions).toBe(2);
    expect(stats.topQueries.length).toBeGreaterThan(0);
  });

  it('should handle empty records', () => {
    const stats = aggregateWeeklyStats([], '2025-W45');

    expect(stats.weekId).toBe('2025-W45');
    expect(stats.totalQueries).toBe(0);
    expect(stats.uniqueSessions).toBe(0);
    expect(stats.topQueries).toEqual([]);
  });

  it('should deduplicate sessions correctly', () => {
    const records: AnalyticsRecord[] = [
      {
        requestId: 'req-1',
        timestamp: Date.now(),
        week: '2025-W45',
        query: 'Query 1',
        matchType: 'full',
        matchScore: 95,
        reasoning: 'Match',
        sessionId: 'same-session',
      },
      {
        requestId: 'req-2',
        timestamp: Date.now(),
        week: '2025-W45',
        query: 'Query 2',
        matchType: 'full',
        matchScore: 90,
        reasoning: 'Match',
        sessionId: 'same-session',
      },
    ];

    const stats = aggregateWeeklyStats(records, '2025-W45');

    expect(stats.totalQueries).toBe(2);
    expect(stats.uniqueSessions).toBe(1);
  });
});

describe('TemplateRenderer', () => {
  let renderer: TemplateRenderer;

  beforeEach(() => {
    renderer = new TemplateRenderer();
  });

  it('should replace simple variables', () => {
    const template = 'Hello {{name}}, you have {{count}} messages';
    const data = { name: 'Jose', count: 5 };

    const result = renderer.render(template, data);

    expect(result).toBe('Hello Jose, you have 5 messages');
  });

  it('should handle sections with arrays', () => {
    const template = '{{#items}}Item: {{name}} {{/items}}';
    const data = { items: [{ name: 'First' }, { name: 'Second' }] };

    const result = renderer.render(template, data);

    expect(result).toBe('Item: First Item: Second ');
  });

  it('should handle boolean conditionals', () => {
    // Test positive conditional (TemplateRenderer supports #section for truthy values)
    const template = '{{#hasData}}Data exists{{/hasData}}';

    const resultWithData = renderer.render(template, { hasData: true });
    const resultNoData = renderer.render(template, { hasData: false });

    expect(resultWithData).toContain('Data exists');
    expect(resultNoData).not.toContain('Data exists');
  });

  it('should handle nested sections', () => {
    const template = '{{#users}}User: {{name}} {{#emails}}Email: {{address}} {{/emails}}{{/users}}';
    const data = {
      users: [
        { name: 'Jose', emails: [{ address: 'jose@example.com' }] },
      ],
    };

    const result = renderer.render(template, data);

    expect(result).toContain('User: Jose');
    expect(result).toContain('Email: jose@example.com');
  });
});

describe('ReportGenerator', () => {
  let generator: ReportGenerator;
  let mockStats: WeeklyStats;

  beforeEach(() => {
    const renderer = new TemplateRenderer();
    generator = new ReportGenerator(renderer);

    mockStats = {
      weekId: '2025-W45',
      startDate: '2025-11-03',
      endDate: '2025-11-09',
      totalQueries: 10,
      uniqueSessions: 5,
      averageResponseTime: 150,
      cacheHitRate: 0,
      totalTokensUsed: 5000,
      totalCost: 0.05,
      llmUsage: {},
      performance: {
        minResponseTime: 100,
        maxResponseTime: 300,
        p50ResponseTime: 150,
        p95ResponseTime: 250,
        p99ResponseTime: 290,
      },
      topQueries: [
        { query: 'Python experience?', count: 3, avgMatchQuality: 95 },
        { query: 'SQL Server?', count: 2, avgMatchQuality: 90 },
      ],
      topSources: [
        { source: 'Experience', count: 5 },
      ],
    };
  });

  it('should generate HTML report with stats', () => {
    const html = generator.generateHtml(mockStats);

    expect(html).toContain('2025-W45');
    expect(html).toContain('10'); // totalQueries
    expect(html).toContain('5'); // uniqueSessions
    expect(html).toContain('Python experience?');
    expect(html).toContain('SQL Server?');
  });

  it('should generate text report with stats', () => {
    const text = generator.generateText(mockStats);

    expect(text).toContain('Week: 2025-W45');
    expect(text).toContain('Total Queries: 10');
    expect(text).toContain('Unique Sessions: 5');
    expect(text).toContain('Python experience?');
    expect(text).toContain('SQL Server?');
  });

  it('should handle empty top queries gracefully', () => {
    const emptyStats: WeeklyStats = {
      ...mockStats,
      topQueries: [],
    };

    const html = generator.generateHtml(emptyStats);
    const text = generator.generateText(emptyStats);

    expect(html).toContain('2025-W45');
    expect(text).toContain('Week: 2025-W45');
    // Should not crash with empty arrays
  });
});

describe('Integration: Full Report Pipeline', () => {
  it('should generate report from mock data end-to-end', async () => {
    // Mock data
    const mockRecords: AnalyticsRecord[] = [
      {
        requestId: 'req-1',
        timestamp: Date.now(),
        week: '2025-W45',
        query: 'Python experience?',
        matchType: 'full',
        matchScore: 95,
        reasoning: 'Strong match',
      },
      {
        requestId: 'req-2',
        timestamp: Date.now(),
        week: '2025-W45',
        query: 'SQL Server?',
        matchType: 'full',
        matchScore: 90,
        reasoning: 'SQL match',
      },
    ];

    // Data provider
    const dataProvider = new MockAnalyticsProvider(mockRecords);

    // Fetch records
    const records = await dataProvider.getWeeklyRecords('2025-W45');
    expect(records.length).toBe(2);

    // Aggregate stats
    const stats = aggregateWeeklyStats(records, '2025-W45');
    expect(stats.totalQueries).toBe(2);

    // Generate report
    const renderer = new TemplateRenderer();
    const generator = new ReportGenerator(renderer);
    const html = generator.generateHtml(stats);

    expect(html).toContain('2025-W45');
    expect(html).toContain('2'); // totalQueries
  });
});
