/**
 * Email report generation and sending via AWS SES
 */

import { SESClient, SendEmailCommand } from '@aws-sdk/client-ses';
import { readFileSync } from 'fs';
import { join } from 'path';
import { WeeklyStats, EmailReport, SESResponse } from './types';

// Singleton SES client
let sesClient: SESClient | null = null;

function getSESClient(): SESClient {
  if (!sesClient) {
    sesClient = new SESClient({ region: process.env.AWS_REGION || 'eu-west-2' });
  }
  return sesClient;
}

/**
 * Simple Mustache-style template rendering
 */
function renderTemplate(template: string, data: Record<string, unknown>): string {
  let result = template;
  
  // Replace {{#array}} loops (positive sections)
  result = result.replace(/\{\{#([^}]+)\}\}([\s\S]*?)\{\{\/\1\}\}/g, (_match, key, content) => {
    const array = data[key.trim()];
    if (!Array.isArray(array) || array.length === 0) return '';
    
    return array.map(item => {
      let itemContent = content;
      // Replace variables in loop content
      Object.keys(item).forEach(itemKey => {
        const regex = new RegExp(`\\{\\{${itemKey}\\}\\}`, 'g');
        itemContent = itemContent.replace(regex, String(item[itemKey]));
      });
      return itemContent;
    }).join('');
  });
  
  // Replace {{^array}} inverse sections (show when empty/false)
  result = result.replace(/\{\{\^([^}]+)\}\}([\s\S]*?)\{\{\/\1\}\}/g, (_match, key, content) => {
    const array = data[key.trim()];
    // Show content if array is missing, not an array, or empty
    if (!array || (Array.isArray(array) && array.length === 0)) {
      return content;
    }
    return '';
  });
  
  // Replace simple {{variable}} tags
  result = result.replace(/\{\{([^#/^][^}]+)\}\}/g, (_match, key) => {
    const value = data[key.trim()];
    return value !== undefined ? String(value) : '';
  });
  
  return result;
}

/**
 * Format date for display
 */
function formatDate(isoDate: string): string {
  const date = new Date(isoDate);
  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

/**
 * Generate HTML email from weekly stats
 */
export function generateHtmlReport(stats: WeeklyStats): string {
  const templatePath = join(__dirname, '../templates/weekly-report.html');
  const template = readFileSync(templatePath, 'utf-8');
  
  // Prepare template data
  const templateData: Record<string, unknown> = {
    weekId: stats.weekId,
    startDate: formatDate(stats.startDate),
    endDate: formatDate(stats.endDate),
    totalQueries: stats.totalQueries.toLocaleString(),
    uniqueSessions: stats.uniqueSessions.toLocaleString(),
    averageResponseTime: stats.averageResponseTime.toFixed(0),
    cacheHitRate: stats.cacheHitRate.toFixed(1),
    totalTokensUsed: stats.totalTokensUsed.toLocaleString(),
    totalCost: stats.totalCost.toFixed(2),
    
    // LLM usage table rows
    llmUsageTable: Object.entries(stats.llmUsage).map(([model, usage]) => ({
      model,
      count: usage.count.toLocaleString(),
      tokens: usage.tokens.toLocaleString(),
      cost: usage.cost.toFixed(2)
    })),
    
    // Performance metrics
    minResponseTime: stats.performance.minResponseTime.toFixed(0),
    maxResponseTime: stats.performance.maxResponseTime.toFixed(0),
    p50ResponseTime: stats.performance.p50ResponseTime.toFixed(0),
    p95ResponseTime: stats.performance.p95ResponseTime.toFixed(0),
    p99ResponseTime: stats.performance.p99ResponseTime.toFixed(0),
    
    // Top queries
    topQueries: stats.topQueries.map(q => ({
      query: q.query.substring(0, 100) + (q.query.length > 100 ? '...' : ''),
      count: q.count.toLocaleString(),
      matchQuality: q.avgMatchQuality !== undefined ? `${q.avgMatchQuality.toFixed(1)}%` : 'N/A'
    })),
    
    // Add flags for conditional rendering
    hasTopQueries: stats.topQueries.length > 0,
    noTopQueries: stats.topQueries.length === 0,
    
    // Top sources
    topSources: stats.topSources.map(s => ({
      source: s.source,
      count: s.count.toLocaleString()
    })),
    
    // Add flags for conditional rendering
    hasTopSources: stats.topSources.length > 0,
    noTopSources: stats.topSources.length === 0
  };
  
  console.log('Template data topQueries:', JSON.stringify(templateData.topQueries, null, 2));
  
  const renderedHtml = renderTemplate(template, templateData);
  console.log('Rendered HTML (first 2000 chars):', renderedHtml.substring(0, 2000));
  
  return renderedHtml;
}

/**
 * Generate plain text email from weekly stats
 */
export function generateTextReport(stats: WeeklyStats): string {
  const lines: string[] = [];
  
  lines.push('CV CHATBOT WEEKLY ANALYTICS REPORT');
  lines.push('='.repeat(50));
  lines.push('');
  lines.push(`Week: ${stats.weekId}`);
  lines.push(`Period: ${formatDate(stats.startDate)} - ${formatDate(stats.endDate)}`);
  lines.push('');
  
  lines.push('OVERVIEW');
  lines.push('-'.repeat(50));
  lines.push(`Total Queries: ${stats.totalQueries.toLocaleString()}`);
  lines.push(`Unique Sessions: ${stats.uniqueSessions.toLocaleString()}`);
  lines.push(`Average Response Time: ${stats.averageResponseTime.toFixed(0)}ms`);
  lines.push(`Cache Hit Rate: ${stats.cacheHitRate.toFixed(1)}%`);
  lines.push('');
  
  lines.push('COST ANALYSIS');
  lines.push('-'.repeat(50));
  lines.push(`Total Tokens Used: ${stats.totalTokensUsed.toLocaleString()}`);
  lines.push(`Estimated Cost: £${stats.totalCost.toFixed(2)}`);
  lines.push('');
  
  lines.push('LLM Usage Breakdown:');
  Object.entries(stats.llmUsage).forEach(([model, usage]) => {
    lines.push(`  ${model}: ${usage.count} requests, ${usage.tokens.toLocaleString()} tokens, £${usage.cost.toFixed(2)}`);
  });
  lines.push('');
  
  lines.push('PERFORMANCE METRICS');
  lines.push('-'.repeat(50));
  lines.push(`Min: ${stats.performance.minResponseTime}ms`);
  lines.push(`Max: ${stats.performance.maxResponseTime}ms`);
  lines.push(`Median (P50): ${stats.performance.p50ResponseTime}ms`);
  lines.push(`P95: ${stats.performance.p95ResponseTime}ms`);
  lines.push(`P99: ${stats.performance.p99ResponseTime}ms`);
  lines.push('');
  
  lines.push('TOP 10 QUERIES');
  lines.push('-'.repeat(50));
  stats.topQueries.forEach((q, i) => {
    const matchQuality = q.avgMatchQuality !== undefined ? ` (${(q.avgMatchQuality * 100).toFixed(1)}%)` : '';
    lines.push(`${i + 1}. ${q.query.substring(0, 80)}... (${q.count}x)${matchQuality}`);
  });
  lines.push('');
  
  lines.push('TOP SOURCES USED');
  lines.push('-'.repeat(50));
  stats.topSources.forEach((s, i) => {
    lines.push(`${i + 1}. ${s.source}: ${s.count} times`);
  });
  lines.push('');
  
  lines.push('='.repeat(50));
  lines.push('This is an automated weekly report for your CV chatbot analytics.');
  lines.push('Generated by AWS Lambda');
  
  return lines.join('\n');
}

/**
 * Send email via AWS SES
 */
export async function sendEmail(report: EmailReport): Promise<SESResponse> {
  const client = getSESClient();
  
  const senderEmail = process.env.SENDER_EMAIL;
  if (!senderEmail) {
    throw new Error('SENDER_EMAIL environment variable not set');
  }
  
  const command = new SendEmailCommand({
    Source: senderEmail,
    Destination: {
      ToAddresses: [report.recipientEmail]
    },
    Message: {
      Subject: {
        Data: report.subject,
        Charset: 'UTF-8'
      },
      Body: {
        Html: {
          Data: report.htmlBody,
          Charset: 'UTF-8'
        },
        Text: {
          Data: report.textBody,
          Charset: 'UTF-8'
        }
      }
    }
  });
  
  const result = await client.send(command);
  
  return {
    MessageId: result.MessageId || ''
  };
}

/**
 * Create email report from weekly stats
 */
export function createEmailReport(stats: WeeklyStats, recipientEmail: string): EmailReport {
  return {
    recipientEmail,
    subject: `CV Chatbot Analytics - Week ${stats.weekId}`,
    htmlBody: generateHtmlReport(stats),
    textBody: generateTextReport(stats),
    weekStats: stats
  };
}
