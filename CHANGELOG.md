# Changelog

All notable changes to this project will be documented in this file.

## [1.2.0] - 2025-11-04

### Fixed

- **Critical:** Fixed template rendering engine to properly handle nested Mustache sections
  - Previously: `{{#hasTopQueries}}{{#topQueries}}...{{/topQueries}}{{/hasTopQueries}}` would render empty rows
  - Now: Properly processes nested sections recursively with correct variable context switching
  - Issue: Regex was not capturing innermost sections correctly in nested contexts

- **Template Renderer Improvements**
  - Sections now process recursively (innermost first approach)
  - Boolean conditionals now work alongside array loops
  - Array loops can be nested inside boolean conditionals
  - Variable replacement respects loop item context

### Changed

- Enhanced `TemplateRenderer.ts` with improved section processing algorithm
- Added debug logging for section processing (see `Processing section:` logs)
- Restructured rendering pipeline: sections first → then variables

### Added

- Comprehensive template rendering documentation in `docs/TEMPLATE_RENDERING.md`
- Debug logging for template processing to aid troubleshooting
- Template syntax examples for nested sections

### Technical Details

**What Changed:**

```typescript
// ❌ OLD - Failed on nested sections
result.replace(/\{\{#([^}]+)\}\}...\{\{\/\1\}\}/g, (match, key, content) => {
  if (!Array.isArray(value)) return '';  // ← Broke on booleans!
});

// ✅ NEW - Handles all section types
private processSections(template: string, data: Record<string, unknown>): string {
  let previousResult = '';
  while (previousResult !== result) {
    // Innermost sections first
    result = result.replace(/\{\{#([^}]+)\}\}...\{\{\/\1\}\}/g, (match, key, content) => {
      if (Array.isArray(value)) {
        // Process array with recursion
        return value.map(item => {
          let itemContent = this.processSections(content, item);  // ← Recursive!
          // Replace variables in item context
        }).join('');
      } else if (value) {
        // Handle boolean - return content as-is
        return this.processSections(content, data);  // ← Recursive!
      }
      return '';
    });
  }
}
```

**Email Example:**

Before v1.2.0:
```
🔥 Top 10 Queries
Query | Count | Avg Match Score
      |       |
      |       |
      |       |
📚 Top Sources Used
```

After v1.2.0:
```
🔥 Top 10 Queries
Query | Count | Avg Match Score
what you know about javascrypt | 1 | 71.0%
what you know about restful? | 1 | 80.0%
What's your experience with TypeScript and Angular? | 1 | 92.0%
Tell me about your Angular experience | 1 | 95.0%

📚 Top Sources Used
[No sources available...]
```

### Files Modified

- `src/services/TemplateRenderer.ts` - Complete rewrite of rendering algorithm
- `README.md` - Updated version and added template syntax documentation
- `docs/TEMPLATE_RENDERING.md` - New comprehensive template documentation

### Deployment

No breaking changes. Redeploy with:

```bash
cd cv-analytics-infrastructure/terraform
terraform apply -replace 'aws_lambda_function.reporter' \
  -var 'sender_email=josej.alvarezm@gmail.com' \
  -var 'recipient_email=josej.alvarezm@gmail.com'
```

### Testing

Email test executed successfully on 2025-11-04 with Week 45 data:
- ✅ 4 analytics records processed
- ✅ Top queries section rendered with all 4 rows
- ✅ Variables filled correctly in each row
- ✅ Boolean conditionals working properly
- ✅ Email sent successfully via SES

---

## [1.1.0] - 2025-10-15

### Changed

- Updated for corrected DynamoDB schema in infrastructure v1.1.0
- Queries via week GSI remain unaffected by schema changes
- No code changes required - infrastructure update only

### Related

- See [cv-analytics-infrastructure](https://github.com/josejalvarezm/cv-analytics-infrastructure-private) v1.1.0

---

## [1.0.0] - 2025-10-01

### Added

- Initial release of CV Analytics Reporter Lambda
- Weekly email report generation
- EventBridge scheduled trigger (Monday 9 AM)
- Beautiful HTML email template with statistics
- DynamoDB analytics data integration
- AWS SES email delivery
- CloudWatch monitoring and alarms
- Terraform infrastructure-as-code

### Features

- ✅ Query analytics by week
- ✅ Aggregate statistics (queries, sessions, performance)
- ✅ Generate HTML email reports
- ✅ Send via AWS SES
- ✅ CloudWatch logging and alarms
- ✅ Cost estimation by LLM model
- ✅ Top queries and sources ranking

---

## Version Matrix

| Version | Date | Status | Key Feature |
|---------|------|--------|-------------|
| 1.2.0 | 2025-11-04 | ✅ Current | Fixed nested template sections |
| 1.1.0 | 2025-10-15 | ✅ Stable | DynamoDB schema alignment |
| 1.0.0 | 2025-10-01 | ✅ Stable | Initial release |

---

## Known Issues

None currently. Previously fixed issues:

- ~~v1.0.1: Email template sections were rendering empty~~ → Fixed in v1.2.0
- ~~v1.0.2: Boolean flags missing in template data~~ → Fixed in v1.2.0

---

## Deployment Timeline

- 🔄 Deploying: Use Terraform apply
- ✅ Deployed: Lambda updated within seconds
- 📧 Next Email: Monday 9 AM UTC or manual invocation
- 💬 Results: Check CloudWatch logs or email

## Migration Guide

### From v1.1.0 to v1.2.0

1. Pull latest code:
   ```bash
   git pull origin main
   ```

2. Rebuild:
   ```bash
   npm run build
   ```

3. Redeploy:
   ```bash
   cd ../cv-analytics-infrastructure/terraform
   terraform apply -replace 'aws_lambda_function.reporter' \
     -var 'sender_email=josej.alvarezm@gmail.com' \
     -var 'recipient_email=josej.alvarezm@gmail.com'
   ```

4. Test:
   ```bash
   aws lambda invoke --function-name cv-analytics-reporter \
     --payload '{"weekId":"2025-W45"}' \
     --region us-east-1 response.json
   ```

5. Verify: Check email inbox or CloudWatch logs

No database migrations or configuration changes needed!

---

## Contributing

When making changes:

1. Update version in `package.json`
2. Add entry to this CHANGELOG
3. Update `README.md` if user-facing changes
4. Test with real data before deploying
5. Tag release: `git tag v1.2.0 && git push --tags`
