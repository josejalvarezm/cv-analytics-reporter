/**
 * DynamoDB query operations for analytics data
 */

import { DynamoDBClient, QueryCommand, QueryCommandInput } from '@aws-sdk/client-dynamodb';
import { unmarshall } from '@aws-sdk/util-dynamodb';
import { AnalyticsRecord } from './types';

// Singleton DynamoDB client
let dynamoClient: DynamoDBClient | null = null;

function getDynamoClient(): DynamoDBClient {
  if (!dynamoClient) {
    dynamoClient = new DynamoDBClient({ region: process.env.AWS_REGION || 'eu-west-2' });
  }
  return dynamoClient;
}

/**
 * Get week identifier for a date (ISO 8601 format: "2025-W44")
 */
export function getWeekIdentifier(date: Date): string {
  const year = date.getFullYear();
  const firstDayOfYear = new Date(year, 0, 1);
  const daysSinceFirstDay = Math.floor((date.getTime() - firstDayOfYear.getTime()) / (24 * 60 * 60 * 1000));
  const weekNumber = Math.ceil((daysSinceFirstDay + firstDayOfYear.getDay() + 1) / 7);
  return `${year}-W${weekNumber.toString().padStart(2, '0')}`;
}

/**
 * Get start and end dates for a week identifier
 */
export function getWeekDates(weekId: string): { start: Date; end: Date } {
  const [yearStr, weekStr] = weekId.split('-W');
  const year = parseInt(yearStr, 10);
  const week = parseInt(weekStr, 10);
  
  // First day of the year
  const firstDayOfYear = new Date(year, 0, 1);
  
  // Find the first Monday of the year
  const dayOfWeek = firstDayOfYear.getDay();
  const daysToMonday = dayOfWeek === 0 ? 1 : (8 - dayOfWeek) % 7;
  const firstMonday = new Date(year, 0, 1 + daysToMonday);
  
  // Calculate start of the target week
  const start = new Date(firstMonday);
  start.setDate(firstMonday.getDate() + (week - 1) * 7);
  start.setHours(0, 0, 0, 0);
  
  // Calculate end of the target week
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  end.setHours(23, 59, 59, 999);
  
  return { start, end };
}

/**
 * Query analytics records for a specific week
 */
export async function queryAnalyticsByWeek(weekId: string): Promise<AnalyticsRecord[]> {
  const tableName = process.env.ANALYTICS_TABLE;
  if (!tableName) {
    throw new Error('ANALYTICS_TABLE environment variable not set');
  }
  
  const client = getDynamoClient();
  const records: AnalyticsRecord[] = [];
  
  const params: QueryCommandInput = {
    TableName: tableName,
    IndexName: 'week-index',
    KeyConditionExpression: '#week = :weekId',
    ExpressionAttributeNames: {
      '#week': 'week'
    },
    ExpressionAttributeValues: {
      ':weekId': { S: weekId }
    }
  };
  
  let lastEvaluatedKey: Record<string, any> | undefined = undefined;
  
  do {
    if (lastEvaluatedKey) {
      params.ExclusiveStartKey = lastEvaluatedKey as Record<string, any>;
    }
    
    const command = new QueryCommand(params);
    const result = await client.send(command);
    
    if (result.Items) {
      const items = result.Items.map(item => unmarshall(item) as AnalyticsRecord);
      records.push(...items);
    }
    
    lastEvaluatedKey = result.LastEvaluatedKey;
  } while (lastEvaluatedKey);
  
  return records;
}

/**
 * Get the previous week's identifier
 */
export function getPreviousWeekId(): string {
  const now = new Date();
  // Go back 7 days to get last week
  const lastWeek = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  return getWeekIdentifier(lastWeek);
}
