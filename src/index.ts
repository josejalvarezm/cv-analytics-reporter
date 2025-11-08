/**
 * AWS Lambda handler for weekly analytics reporter
 * Triggered by EventBridge on Monday mornings to send weekly analytics email
 * 
 * Refactored with SOLID principles:
 * - Dependency Inversion: Depends on service abstractions
 * - Single Responsibility: Handler only orchestrates, services do the work
 */

import { getPreviousWeekId } from './dynamodb';
import { aggregateWeeklyStats } from './analytics';
import { TemplateRenderer } from './services/TemplateRenderer';
import { ReportGenerator } from './services/ReportGenerator';
import { EmailSender } from './services/EmailSender';
import { DynamoDBAnalyticsProvider } from './repositories/DynamoDBAnalyticsProvider';
import { IAnalyticsDataProvider } from './repositories/IAnalyticsDataProvider';
import { EmailReport } from './types';

/**
 * Lambda handler function
 * 
 * Can be triggered by:
 * - EventBridge schedule (uses getPreviousWeekId - Monday mornings)
 * - Manual invocation with custom weekId: {"weekId": "2025-W45"}
 */
export async function handler(event: any): Promise<void> {
  console.log('Weekly analytics reporter started', { event });
  
  try {
    // Allow manual override of week ID for testing/ad-hoc reports
    let weekId = event.weekId || getPreviousWeekId();
    console.log(`Generating report for week: ${weekId}`);
    
    // Get environment variables
    const recipientEmail = process.env.RECIPIENT_EMAIL;
    const senderEmail = process.env.SENDER_EMAIL;
    const region = process.env.AWS_REGION || 'eu-west-2';
    
    if (!recipientEmail || !senderEmail) {
      throw new Error('RECIPIENT_EMAIL and SENDER_EMAIL environment variables must be set');
    }
    
    // Dependency Injection: Create data provider and services
    const dataProvider: IAnalyticsDataProvider = new DynamoDBAnalyticsProvider();
    const emailSender = new EmailSender(region, senderEmail);
    
    // Query analytics records for the week
    const records = await dataProvider.getWeeklyRecords(weekId);
    console.log(`Found ${records.length} analytics records for week ${weekId}`);
    
    // If no data, send empty report notification
    if (records.length === 0) {
      console.log('No analytics data for the week');
      await sendEmptyReport(weekId, recipientEmail, emailSender);
      return;
    }
    
    // Aggregate statistics
    const stats = aggregateWeeklyStats(records, weekId);
    console.log('Weekly stats aggregated:', {
      totalQueries: stats.totalQueries,
      uniqueSessions: stats.uniqueSessions,
      totalCost: stats.totalCost,
      topQueriesCount: stats.topQueries.length,
      topQueries: stats.topQueries
    });
    
    // Create services and generate report
    const renderer = new TemplateRenderer();
    const reportGenerator = new ReportGenerator(renderer);
    
    const emailReport: EmailReport = {
      recipientEmail,
      subject: `CV Chatbot Analytics - Week ${stats.weekId}`,
      htmlBody: reportGenerator.generateHtml(stats),
      textBody: reportGenerator.generateText(stats),
      weekStats: stats
    };
    
    // Send email via SES
    const result = await emailSender.send(emailReport);
    console.log('Email sent successfully:', { messageId: result.MessageId });
    
    // Log summary
    console.log('Weekly report completed:', {
      week: weekId,
      queries: stats.totalQueries,
      sessions: stats.uniqueSessions,
      cost: `£${stats.totalCost.toFixed(2)}`,
      emailSent: true
    });
  } catch (error) {
    console.error('Error generating weekly report:', error);
    throw error;
  }
}

/**
 * Send notification email when there's no data for the week
 */
async function sendEmptyReport(
  weekId: string,
  recipientEmail: string,
  emailSender: EmailSender
): Promise<void> {
  const emptyReport: EmailReport = {
    recipientEmail,
    subject: `CV Chatbot Analytics - Week ${weekId} (No Activity)`,
    htmlBody: `<p>Weekly Analytics Report - Week ${weekId}</p><p>No chatbot queries were recorded this week.</p>`,
    textBody: `Weekly Analytics Report - Week ${weekId}\n\nNo chatbot queries were recorded this week.\n\nThis could mean:\n- No users visited the chatbot\n- Analytics logging is not configured\n- There was a system issue\n\nPlease verify that the chatbot and analytics pipeline are functioning correctly.\n\n---\nAutomated report from CV Analytics Reporter`,
    weekStats: null as any // Not needed for empty report
  };
  
  const result = await emailSender.send(emptyReport);
  console.log('Empty report notification sent:', { messageId: result.MessageId });
}
