# CV Analytics Reporter

Weekly email report generator for CV chatbot analytics data.

**Status:** ✅ v1.2.0 - Fixed template rendering with proper nested section support  
**Related Infrastructure:** [cv-analytics-infrastructure-private](https://github.com/josejalvarezm/cv-analytics-infrastructure-private)  
**AWS Region:** us-east-1  
**Repository:** josejalvarezm/cv-analytics-reporter-private

---

## 📋 Overview

This Lambda function generates and sends weekly analytics reports via email every Monday at 9 AM UTC. It queries DynamoDB analytics data, aggregates statistics, and sends a beautiful HTML email report using AWS SES.

### v1.2.0 Changes (Current)

**Fixed template rendering engine!** Now properly handles nested Mustache sections:

- ✅ **Fixed TemplateRenderer** - Now correctly processes nested `{{#section}}` blocks
- ✅ **Boolean flag support** - Handles both arrays and truthy/falsy values
- ✅ **Nested loops** - Can render arrays inside conditional sections
- ✅ **All email sections render** - Top Queries, Top Sources, etc. now appear correctly
- ✅ **Backward compatible** - Works with existing templates

**Key Fix:** The template renderer now:
1. Processes sections recursively (innermost first)
2. Handles boolean conditionals (`{{#hasTopQueries}}`)
3. Supports nested arrays inside conditionals
4. Properly replaces variables in loop contexts

See [TemplateRenderer.ts](./src/services/TemplateRenderer.ts) for implementation details.

---

### Architecture

```mermaid
graph LR
    A[EventBridge<br/>Weekly Schedule] -->|Monday 9 AM| B[Reporter Lambda]
    B -->|Query Week| C[Analytics Table<br/>GSI: week]
    B -->|Aggregate Stats| D[Weekly Statistics]
    D -->|Generate HTML| E[Email Template]
    E -->|Send via SES| F[Recipient Email]
```

### Report Contents

- 📊 **Overview**: Total queries, unique sessions, response times, cache hit rate
- 💰 **Cost Analysis**: Token usage, cost breakdown by LLM model
- ⚡ **Performance**: Min/max/percentile response times
- 🔥 **Top Queries**: Most frequently asked questions with match quality
- 📚 **Top Sources**: Most referenced CV sections

## 🚀 Deployment

### Prerequisites

- Node.js 20+
- AWS CLI configured
- Infrastructure stack deployed (`cv-analytics-infrastructure`)
- **SES sender email verified** in AWS

### Verify SES Email

**CRITICAL:** Before deployment, verify your sender email in SES:

```bash
aws ses verify-email-identity --email-address <PLACEHOLDER_NOREPLY_EMAIL> --region eu-west-2
```

Check your inbox for verification email and click the link.

### Deploy

```bash
# Bash
./scripts/deploy.sh production

# PowerShell (with email parameters)
.\scripts\deploy.ps1 `
  -Environment production `
  -RecipientEmail "your-email@example.com" `
  -SenderEmail "<PLACEHOLDER_NOREPLY_EMAIL>"
```

### Deployment Parameters

| Parameter | Required | Description | Example |
|-----------|----------|-------------|---------|
| `Environment` | No | Deployment environment (default: production) | production, staging |
| `RecipientEmail` | Yes | Email to receive reports | jose@example.com |
| `SenderEmail` | Yes | Verified SES sender email | <PLACEHOLDER_NOREPLY_EMAIL> |
| `Region` | No | AWS region (default: eu-west-2) | eu-west-2 |

## 🧪 Testing

```bash
# Run all tests
npm test

# Watch mode
npm run test:watch

# Coverage report
npm run test:coverage
```

### Manual Test

Invoke Lambda manually to test report generation:

```bash
aws lambda invoke \
  --function-name cv-analytics-reporter-production \
  --payload '{}' \
  --region eu-west-2 \
  response.json
```

## 📁 Project Structure

```
cv-analytics-reporter/
├── src/
│   ├── index.ts           # Lambda handler (EventBridge trigger)
│   ├── analytics.ts       # Statistics aggregation logic
│   ├── dynamodb.ts        # DynamoDB query operations
│   ├── email.ts           # Email generation & SES sending
│   └── types.ts           # TypeScript interfaces
├── templates/
│   └── weekly-report.html # Beautiful HTML email template
├── tests/
│   ├── analytics.test.ts  # Aggregation tests
│   └── email.test.ts      # Email generation tests
├── infrastructure/
│   └── lambda.yaml        # CloudFormation template
├── scripts/
│   ├── deploy.sh          # Bash deployment
│   └── deploy.ps1         # PowerShell deployment
├── package.json
├── tsconfig.json
└── README.md
```

## 📊 Report Schedule

**EventBridge Cron:** `cron(0 9 ? * MON *)`

- **Frequency:** Every Monday
- **Time:** 9:00 AM UTC (10:00 AM BST / 9:00 AM GMT)
- **Report Period:** Previous week (Monday to Sunday)

### Modify Schedule

Edit `infrastructure/lambda.yaml`:

```yaml
ScheduleExpression: 'cron(0 9 ? * MON *)'
```

Cron format: `cron(Minutes Hours Day-of-month Month Day-of-week Year)`

## 🔧 Development

### Build

```bash
npm run build
```

### Watch Mode

```bash
npm run watch
```

### Linting

```bash
npm run lint
```

## 📧 Email Template

The HTML email template (`templates/weekly-report.html`) uses:

- Responsive design (mobile-friendly)
- Clean, professional styling
- Color-coded statistics cards
- Sortable data tables
- Mustache-style templating (`{{variable}}` and `{{#array}}`)

### Template Syntax

**Simple variables:**
```html
<td>{{query}}</td>  <!-- Replaced with: "what you know about restful?" -->
```

**Conditional sections (boolean flags):**
```html
{{#hasTopQueries}}
  <!-- Content shown if hasTopQueries is true -->
  <table>...</table>
{{/hasTopQueries}}

{{#noTopQueries}}
  <!-- Content shown if noTopQueries is true -->
  <p>No data available</p>
{{/noTopQueries}}
```

**Array loops with nesting support:**
```html
{{#hasTopQueries}}
  {{#topQueries}}
    <tr>
      <td>{{query}}</td>
      <td>{{count}}</td>
      <td>{{matchQuality}}</td>
    </tr>
  {{/topQueries}}
{{/hasTopQueries}}
```

**Important:** Arrays can be nested inside boolean conditionals and will render correctly.

### Available Template Variables

| Variable | Type | Example | Purpose |
|----------|------|---------|---------|
| `weekId` | string | "2025-W45" | Week identifier |
| `startDate` | string | "04 Nov 2025" | Week start |
| `endDate` | string | "10 Nov 2025" | Week end |
| `totalQueries` | string | "42" | Total queries that week |
| `uniqueSessions` | string | "12" | Unique users |
| `averageResponseTime` | string | "145" | Avg response in ms |
| `cacheHitRate` | string | "75.5" | Cache hit percentage |
| `totalTokensUsed` | string | "125,400" | Total LLM tokens |
| `totalCost` | string | "0.45" | Estimated cost |
| `topQueries` | array | `[{query, count, matchQuality}]` | Top 10 queries |
| `hasTopQueries` | boolean | `true` | Whether queries exist |
| `noTopQueries` | boolean | `false` | Whether no queries exist |
| `topSources` | array | `[{source, count}]` | Top 10 CV sections |
| `hasTopSources` | boolean | `true` | Whether sources exist |
| `noTopSources` | boolean | `false` | Whether no sources exist |

### Customize Template

1. Edit `templates/weekly-report.html`
2. Use `{{variableName}}` for simple values
3. Use `{{#arrayName}}...{{/arrayName}}` for loops
4. Use `{{#booleanFlag}}...{{/booleanFlag}}` for conditionals
5. Rebuild: `npm run build`
6. Redeploy: `npm run deploy`

## 📈 Statistics Calculated

### Overview Metrics
- Total queries (count)
- Unique sessions (distinct sessionIds)
- Average response time (milliseconds)
- Cache hit rate (percentage)

### Cost Analysis
- Total tokens used (all models)
- Estimated cost in £ (based on current pricing)
- Breakdown by LLM model (GPT-4, GPT-3.5, Claude, etc.)

### Performance Metrics
- Min/Max response time
- P50 (median)
- P95 (95th percentile)
- P99 (99th percentile)

### Top Lists
- Top 10 queries (by frequency + avg match quality)
- Top 10 sources (CV sections referenced)

## 🔐 Security

### IAM Role

Uses `ReporterExecutionRole` from infrastructure stack with:
- DynamoDB: Read access to Analytics table (week GSI)
- SES: Send email permission
- CloudWatch: Write logs

### Environment Variables

| Variable | Source | Description |
|----------|--------|-------------|
| `ANALYTICS_TABLE` | Infrastructure export | Analytics DynamoDB table name |
| `RECIPIENT_EMAIL` | CloudFormation parameter | Email to receive reports |
| `SENDER_EMAIL` | CloudFormation parameter | Verified SES sender email |
| `ENVIRONMENT` | CloudFormation parameter | Deployment environment |

## 🐛 Debugging

### Common Issues

**No email received**:
- ✅ Check sender email is verified in SES
- ✅ Check recipient email (not in spam folder)
- ✅ Check CloudWatch logs for errors
- ✅ Verify EventBridge rule is enabled

**Empty report (no data)**:
- Analytics pipeline not running
- No queries in the previous week
- Check processor Lambda is deployed
- Verify SQS queue has messages

**SES errors**:
- Sender email not verified
- SES in sandbox mode (recipient must be verified)
- Daily sending quota exceeded
- Check SES sending statistics

### CloudWatch Logs

```bash
# View latest logs
aws logs tail /aws/lambda/cv-analytics-reporter-production --follow

# Filter errors
aws logs tail /aws/lambda/cv-analytics-reporter-production --filter-pattern "ERROR"

# View specific invocation
aws logs filter-log-events \
  --log-group-name /aws/lambda/cv-analytics-reporter-production \
  --start-time $(date -d '1 hour ago' +%s)000
```

### Test Email Delivery

Send test email to verify SES configuration:

```bash
aws ses send-email \
  --from <PLACEHOLDER_NOREPLY_EMAIL> \
  --destination ToAddresses=your-email@example.com \
  --message Subject={Data="Test",Charset=UTF-8},Body={Text={Data="Test email",Charset=UTF-8}} \
  --region eu-west-2
```

## 📊 Monitoring

### CloudWatch Metrics

- `Invocations` - Should be 1 per week (Monday)
- `Errors` - Alert on any errors
- `Duration` - Typically 5-15 seconds
- `Throttles` - Should be 0

### Alarms

Automatically created CloudWatch alarms:
- **cv-analytics-reporter-errors-production**: Alert on any errors
- **cv-analytics-reporter-duration-production**: Alert if execution > 50 seconds

## 💰 Cost Estimate

**Year 1 (Free Tier):**
- Lambda: £0 (1M requests/month free)
- SES: £0 (62,000 emails/month free)
- DynamoDB: £0 (included in infrastructure)

**After Free Tier:**
- Lambda: ~£0.05/month (4 invocations)
- SES: £0 (well under free tier)
- **Total:** ~£0.05/month

## 🔄 CI/CD Integration

### GitHub Actions Example

```yaml
- name: Deploy Reporter
  run: |
    cd cv-analytics-reporter
    npm ci
    ./scripts/deploy.sh production
  env:
    AWS_ACCESS_KEY_ID: ${{ secrets.AWS_ACCESS_KEY_ID }}
    AWS_SECRET_ACCESS_KEY: ${{ secrets.AWS_SECRET_ACCESS_KEY }}
    RECIPIENT_EMAIL: ${{ secrets.ANALYTICS_EMAIL }}
    SENDER_EMAIL: ${{ secrets.SES_SENDER }}
```

## 📚 Related Projects

- **cv-analytics-infrastructure**: CloudFormation templates for AWS resources
- **cv-analytics-processor**: Event correlation Lambda function
- **cv-ai-agent**: Cloudflare Worker chatbot with SQS logging

## 🆘 Troubleshooting Guide

### Problem: Report sent but empty/incomplete

**Diagnosis:**
```bash
# Check DynamoDB data for last week
aws dynamodb query \
  --table-name cv-analytics-production \
  --index-name week-index \
  --key-condition-expression "week = :week" \
  --expression-attribute-values '{":week":{"S":"2025-W43"}}'
```

**Solution:** Verify processor Lambda is running and correlating events.

### Problem: Cost estimates seem wrong

**Diagnosis:** Check token pricing in `src/analytics.ts`:

```typescript
const TOKEN_PRICING: Record<string, { input: number; output: number }> = {
  'gpt-4': { input: 0.02, output: 0.06 },
  // Update pricing here
};
```

**Solution:** Update pricing constants with current rates.

### Problem: Lambda timeout (> 60 seconds)

**Diagnosis:** Too much data or slow DynamoDB queries.

**Solution:**
- Increase timeout in `infrastructure/lambda.yaml`
- Add pagination to DynamoDB queries
- Consider provisioned capacity for DynamoDB

## 📝 License

MIT - Jose Alvarez

## 🔗 Links

- [AWS SES Documentation](https://docs.aws.amazon.com/ses/)
- [EventBridge Cron Expressions](https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-cron-expressions.html)
- [Lambda Best Practices](https://docs.aws.amazon.com/lambda/latest/dg/best-practices.html)

