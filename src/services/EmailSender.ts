/**
 * Email sending service
 * Single Responsibility: SES integration only
 */

import { SESClient, SendEmailCommand } from '@aws-sdk/client-ses';
import { EmailReport, SESResponse } from '../types';

export class EmailSender {
  private client: SESClient;
  private senderEmail: string;

  constructor(region: string, senderEmail: string, client?: SESClient) {
    this.senderEmail = senderEmail;
    // Dependency Injection: Accept client or create new one
    this.client = client || new SESClient({ region });
  }

  /**
   * Send email via AWS SES
   */
  async send(report: EmailReport): Promise<SESResponse> {
    const command = new SendEmailCommand({
      Source: this.senderEmail,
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
    
    const result = await this.client.send(command);
    
    return {
      MessageId: result.MessageId || ''
    };
  }
}
