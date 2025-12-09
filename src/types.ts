/**
 * TypeScript interfaces for CV Analytics Reporter
 */

/**
 * Lambda event - EventBridge or manual invocation
 */
export interface ReporterEvent {
  weekId?: string; // Optional manual override, e.g., "2025-W45"
  source?: string; // EventBridge source
  'detail-type'?: string; // EventBridge detail type
}

/**
 * Analytics record from DynamoDB
 * Matches the processor's AnalyticsRecord output
 */
export interface AnalyticsRecord {
  requestId: string; // Partition key
  timestamp: number; // Sort key
  week: string; // Format: "2025-W44" (GSI)
  query: string;
  matchType: 'full' | 'partial' | 'none';
  matchScore: number; // 0-100
  reasoning: string;
  vectorMatches?: number; // Number of skills matched
  sessionId?: string; // Optional
}

/**
 * Weekly aggregated statistics
 */
export interface WeeklyStats {
  weekId: string; // "2025-W44"
  startDate: string; // ISO date
  endDate: string; // ISO date
  totalQueries: number;
  uniqueSessions: number;
  averageResponseTime: number;
  cacheHitRate: number;
  totalTokensUsed: number;
  totalCost: number; // Estimated in £

  // LLM breakdown
  llmUsage: {
    [model: string]: {
      count: number;
      tokens: number;
      cost: number;
    };
  };

  // Performance metrics
  performance: {
    minResponseTime: number;
    maxResponseTime: number;
    p50ResponseTime: number;
    p95ResponseTime: number;
    p99ResponseTime: number;
  };

  // Top queries
  topQueries: Array<{
    query: string;
    count: number;
    avgMatchQuality?: number;
  }>;

  // Sources used
  topSources: Array<{
    source: string;
    count: number;
  }>;
}

/**
 * Email report data
 */
export interface EmailReport {
  recipientEmail: string;
  subject: string;
  htmlBody: string;
  textBody: string;
  weekStats: WeeklyStats | null;
}

/**
 * SES send email response
 */
export interface SESResponse {
  MessageId: string;
}
