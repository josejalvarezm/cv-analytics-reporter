/**
 * TypeScript interfaces for CV Analytics Reporter
 */

/**
 * Analytics record from DynamoDB
 */
export interface AnalyticsRecord {
  correlationId: string;
  timestamp: number;
  week: string; // Format: "2025-W44"
  sessionId: string;
  query: string;
  response: string;
  llmUsage: {
    model: string;
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  performance: {
    totalTime: number;
    llmTime: number;
    retrievalTime: number;
    cacheHit: boolean;
  };
  metadata?: {
    userAgent?: string;
    referer?: string;
    matchQuality?: number;
    sourcesUsed?: string[];
    [key: string]: unknown;
  };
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
  weekStats: WeeklyStats;
}

/**
 * SES send email response
 */
export interface SESResponse {
  MessageId: string;
}
