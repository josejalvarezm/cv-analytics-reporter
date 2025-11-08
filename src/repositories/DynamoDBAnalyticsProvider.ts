/**
 * DynamoDB implementation of IAnalyticsDataProvider
 * Single Responsibility: Database operations only
 */

import { queryAnalyticsByWeek } from '../dynamodb';
import type { AnalyticsRecord } from '../types';
import { IAnalyticsDataProvider } from './IAnalyticsDataProvider';

/**
 * DynamoDB-specific implementation of analytics data provider
 */
export class DynamoDBAnalyticsProvider implements IAnalyticsDataProvider {
  /**
   * Query DynamoDB for analytics records by week
   * Uses Global Secondary Index on 'week' attribute
   */
  async getWeeklyRecords(weekId: string): Promise<AnalyticsRecord[]> {
    return await queryAnalyticsByWeek(weekId);
  }
}
