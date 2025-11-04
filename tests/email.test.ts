/**
 * Unit tests for email generation
 */

import { generateHtmlReport, generateTextReport, createEmailReport } from '../src/email';
import { WeeklyStats } from '../src/types';
import { readFileSync } from 'fs';

// Mock fs module for template reading
jest.mock('fs');

describe('Email Generation', () => {
  const mockStats: WeeklyStats = {
    weekId: '2025-W44',
    startDate: '2025-10-27T00:00:00.000Z',
    endDate: '2025-11-02T23:59:59.999Z',
    totalQueries: 150,
    uniqueSessions: 45,
    averageResponseTime: 380,
    cacheHitRate: 35.5,
    totalTokensUsed: 25000,
    totalCost: 1.25,
    llmUsage: {
      'gpt-4': {
        count: 100,
        tokens: 20000,
        cost: 1.00
      },
      'gpt-3.5-turbo': {
        count: 50,
        tokens: 5000,
        cost: 0.25
      }
    },
    performance: {
      minResponseTime: 150,
      maxResponseTime: 850,
      p50ResponseTime: 360,
      p95ResponseTime: 650,
      p99ResponseTime: 800
    },
    topQueries: [
      { query: 'What is your Python experience?', count: 25, avgMatchQuality: 0.95 },
      { query: 'What technologies do you know?', count: 20, avgMatchQuality: 0.92 }
    ],
    topSources: [
      { source: 'experience', count: 80 },
      { source: 'skills', count: 65 }
    ]
  };

  beforeEach(() => {
    // Mock template file
    (readFileSync as jest.Mock).mockReturnValue(`
      <html>
        <body>
          <h1>{{weekId}}</h1>
          <p>{{totalQueries}} queries</p>
          {{#llmUsageTable}}
          <div>{{model}}: {{count}}</div>
          {{/llmUsageTable}}
        </body>
      </html>
    `);
  });

  describe('generateTextReport', () => {
    it('should generate plain text report with all sections', () => {
      const textReport = generateTextReport(mockStats);

      expect(textReport).toContain('CV CHATBOT WEEKLY ANALYTICS REPORT');
      expect(textReport).toContain('Week: 2025-W44');
      expect(textReport).toContain('Total Queries: 150');
      expect(textReport).toContain('Unique Sessions: 45');
      expect(textReport).toContain('Average Response Time: 380ms');
      expect(textReport).toContain('Cache Hit Rate: 35.5%');
    });

    it('should include cost information', () => {
      const textReport = generateTextReport(mockStats);

      expect(textReport).toContain('Total Tokens Used: 25,000');
      expect(textReport).toContain('Estimated Cost: £1.25');
      expect(textReport).toContain('gpt-4: 100 requests');
      expect(textReport).toContain('gpt-3.5-turbo: 50 requests');
    });

    it('should include performance metrics', () => {
      const textReport = generateTextReport(mockStats);

      expect(textReport).toContain('Min: 150ms');
      expect(textReport).toContain('Max: 850ms');
      expect(textReport).toContain('Median (P50): 360ms');
      expect(textReport).toContain('P95: 650ms');
      expect(textReport).toContain('P99: 800ms');
    });

    it('should include top queries', () => {
      const textReport = generateTextReport(mockStats);

      expect(textReport).toContain('What is your Python experience?');
      expect(textReport).toContain('(25x)');
      expect(textReport).toContain('95.0%');
    });

    it('should include top sources', () => {
      const textReport = generateTextReport(mockStats);

      expect(textReport).toContain('experience: 80 times');
      expect(textReport).toContain('skills: 65 times');
    });

    it('should truncate long queries in text report', () => {
      const statsWithLongQuery: WeeklyStats = {
        ...mockStats,
        topQueries: [
          {
            query: 'A'.repeat(100) + 'This should be truncated',
            count: 10,
            avgMatchQuality: 0.9
          }
        ]
      };

      const textReport = generateTextReport(statsWithLongQuery);

      expect(textReport).toContain('...');
      expect(textReport).not.toContain('This should be truncated');
    });
  });

  describe('generateHtmlReport', () => {
    it('should generate HTML report using template', () => {
      const htmlReport = generateHtmlReport(mockStats);

      expect(htmlReport).toContain('<html>');
      expect(htmlReport).toContain('2025-W44');
      expect(htmlReport).toContain('150 queries');
    });

    it('should render LLM usage table', () => {
      const htmlReport = generateHtmlReport(mockStats);

      expect(htmlReport).toContain('gpt-4');
      expect(htmlReport).toContain('100'); // count
      expect(htmlReport).toContain('gpt-3.5-turbo');
      expect(htmlReport).toContain('50'); // count
    });

    it('should format numbers with locale strings', () => {
      const statsWithLargeNumbers: WeeklyStats = {
        ...mockStats,
        totalQueries: 1000000,
        totalTokensUsed: 5000000
      };

      const htmlReport = generateHtmlReport(statsWithLargeNumbers);

      // Numbers should be formatted with commas
      expect(htmlReport).toContain('1,000,000');
      expect(htmlReport).toContain('5,000,000');
    });
  });

  describe('createEmailReport', () => {
    it('should create complete email report object', () => {
      const emailReport = createEmailReport(mockStats, 'test@example.com');

      expect(emailReport.recipientEmail).toBe('test@example.com');
      expect(emailReport.subject).toContain('2025-W44');
      expect(emailReport.htmlBody).toBeTruthy();
      expect(emailReport.textBody).toBeTruthy();
      expect(emailReport.weekStats).toEqual(mockStats);
    });

    it('should have matching week IDs in subject', () => {
      const emailReport = createEmailReport(mockStats, 'test@example.com');

      expect(emailReport.subject).toBe('CV Chatbot Analytics - Week 2025-W44');
    });

    it('should include both HTML and text versions', () => {
      const emailReport = createEmailReport(mockStats, 'test@example.com');

      expect(emailReport.htmlBody).toContain('<html>');
      expect(emailReport.textBody).toContain('CV CHATBOT WEEKLY ANALYTICS REPORT');
    });
  });
});
