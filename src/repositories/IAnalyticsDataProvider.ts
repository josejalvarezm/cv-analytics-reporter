/**
 * Analytics data provider interface
 * Implements Dependency Inversion Principle - depend on abstractions, not concretions
 */

import type { AnalyticsRecord } from '../types';

/**
 * Interface for retrieving analytics data
 * Allows swapping DynamoDB for other storage (PostgreSQL, MongoDB, S3) without changing business logic
 */
export interface IAnalyticsDataProvider {
  /**
   * Retrieve all analytics records for a specific week
   * @param weekId Week identifier in format "2025-W45"
   * @returns Array of analytics records for that week
   */
  getWeeklyRecords(weekId: string): Promise<AnalyticsRecord[]>;
}
