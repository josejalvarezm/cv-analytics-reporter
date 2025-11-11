# CV Analytics Reporter - Data Flow Explained

## The Complete Pipeline

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                          WEEKLY EMAIL REPORT PIPELINE                           │
└─────────────────────────────────────────────────────────────────────────────────┘
```

### Step 1: Query DynamoDB ⚙️
**File:** `src/dynamodb.ts` → `queryAnalyticsByWeek(weekId)`

```
INPUT: "2025-W45" (week identifier)
        ↓
Query DynamoDB table: "cv-analytics-analytics"
Using index: "week-gsi" (Global Secondary Index on 'week' field)
        ↓
RETURNS: Raw JSON Records from DynamoDB
[
  {
    "requestId": "abc123",
    "timestamp": 1730000000,
    "week": "2025-W45",
    "sessionId": "sess-001",
    "query": "what you know about javascrypt",
    "matchScore": 71,
    "matchType": "partial"
  },
  {
    "requestId": "abc124",
    "timestamp": 1730001000,
    "week": "2025-W45",
    "sessionId": "sess-002",
    "query": "what you know about restful?",
    "matchScore": 80,
    "matchType": "full"
  },
  // ... 2 more records
]
```

### Step 2: Aggregate Statistics 📊
**File:** `src/analytics.ts` → `aggregateWeeklyStats(records, weekId)`

```
INPUT: Array of 4 raw analytics records
       ↓
PROCESSES:
  • Count total queries: 4
  • Count unique sessions: 3 (from sessionId)
  • Group queries together (deduplication)
  • Calculate average match quality per query
  • Sort by frequency
  • Take top 10
       ↓
OUTPUT: WeeklyStats object
{
  weekId: "2025-W45",
  totalQueries: 4,
  uniqueSessions: 3,
  topQueries: [
    {
      query: "what you know about javascrypt",
      count: 1,
      avgMatchQuality: 71
    },
    {
      query: "what you know about restful?",
      count: 1,
      avgMatchQuality: 80
    },
    // ... 2 more
  ]
}
```

### Step 3: Transform for Template 🎨
**File:** `src/services/ReportGenerator.ts` → `generateHtml(stats)`

```
INPUT: WeeklyStats object from Step 2
       ↓
TRANSFORMS:
  • Format dates for display: "04 Nov 2025"
  • Add thousands separators: 1 → "1"
  • Truncate long queries
  • Add % symbol to match quality: 71 → "71.0%"
  • Add boolean flags for template conditionals
       ↓
OUTPUT: templateData object (ready for template engine)
{
  weekId: "2025-W45",
  startDate: "04 Nov 2025",
  endDate: "10 Nov 2025",
  totalQueries: "4",
  topQueries: [
    {
      query: "what you know about javascrypt",
      count: "1",
      matchQuality: "71.0%"
    },
    // ... more
  ],
  hasTopQueries: true,     // ← BOOLEAN FLAG!
  noTopQueries: false
}
```

### Step 4: Render Template 🖨️
**File:** `src/services/TemplateRenderer.ts` → `render(template, templateData)`

```
INPUT: 
  • Template HTML file (from dist/templates/weekly-report.html)
  • templateData object from Step 3
       ↓
PROCESSES:
  1. Replace simple variables: {{totalQueries}} → "4"
  2. Process conditional sections: {{#hasTopQueries}} ... {{/hasTopQueries}}
  3. Loop arrays: {{#topQueries}} ... {{/topQueries}}
       ↓
TEMPLATE SNIPPET:
  {{#hasTopQueries}}           ← Check if true
    {{#topQueries}}            ← Loop array
      <tr>
        <td>{{query}}</td>     ← Replace with "what you know about javascrypt"
        <td>{{count}}</td>     ← Replace with "1"
        <td>{{matchQuality}}</td>  ← Replace with "71.0%"
      </tr>
    {{/topQueries}}
  {{/hasTopQueries}}
       ↓
OUTPUT: Complete HTML email body
```

### Step 5: Send Email 📧
**File:** `src/services/EmailSender.ts` → `send(emailReport)`

```
INPUT: HTML string from Step 4
       ↓
SENDS: Via AWS SES (Simple Email Service)
  To: josej.alvarezm@gmail.com (from env var)
  From: josej.alvarezm@gmail.com (from env var)
  Subject: "CV Chatbot Analytics - Week 2025-W45"
  Body: Complete HTML with all data filled in
       ↓
OUTPUT: ✅ Email sent successfully
```

---

## Key Transformations

### Why Transform Data?

The template engine (TemplateRenderer) needs data in a specific format:

| Stage | Data Type | Example |
|-------|-----------|---------|
| **DynamoDB** | Raw number | `71` |
| **Aggregation** | Computed number | `71` (avg of scores) |
| **ReportGenerator** | Formatted string | `"71.0%"` |
| **Template** | HTML output | `<td>71.0%</td>` |

### Why Boolean Flags?

The template uses **conditional rendering**:

```html
{{#hasTopQueries}}
  <!-- Show table rows if true -->
  {{#topQueries}}
    <tr>...</tr>
  {{/topQueries}}
{{/hasTopQueries}}

{{#noTopQueries}}
  <!-- Show "no data" message if true -->
  <tr><td>No query data available</td></tr>
{{/noTopQueries}}
```

So we need to tell the template renderer:
- ✅ `hasTopQueries: true` → Show the queries table
- ✅ `noTopQueries: false` → Don't show the "no data" message

If these flags are missing or false, the template skips entire sections!

---

## The Problem You Were Seeing

```
✅ DynamoDB has 4 records
✅ Lambda logs show aggregated 4 records
✅ ReportGenerator creates templateData with hasTopQueries: true
❌ Final email shows: "No query data available"
```

**Root Cause:** The TemplateRenderer.render() method wasn't handling boolean flags correctly!

It was checking: `if (!Array.isArray(value)) return '';`

So when it saw `{{#hasTopQueries}}` with `true` (not an array), it would skip the entire section! 

**Fix:** Changed to handle both arrays AND boolean values:
```typescript
if (Array.isArray(value)) {
  // array loop logic
} else if (value) {
  // render content for truthy values
  return content;
}
```

---

## Data Types at Each Stage

```
Stage 1: DynamoDB
└─ Raw JSON: { matchScore: 71 }

Stage 2: Aggregation
└─ Stats: { avgMatchQuality: 71 }

Stage 3: ReportGenerator
└─ Template Data: { matchQuality: "71.0%" }

Stage 4: TemplateRenderer
└─ HTML: <td>71.0%</td>

Stage 5: Email
└─ 📧 Rendered in browser
```

---

## Summary

**The Pipeline in 1 Sentence:**
> Raw analytics records from DynamoDB → Aggregate into statistics → Format for display → Fill template → Send email

**Data Flow:**
```
DynamoDB → aggregateWeeklyStats() → ReportGenerator → TemplateRenderer → EmailSender → 📧
(JSON)    (WeeklyStats object)    (templateData)     (HTML string)    (SES)
```

**Template Data is the "Bridge":**
- Input: Statistical aggregations (numbers, arrays)
- Output: Formatted strings and boolean flags ready for HTML
- Purpose: Prepare data so the template engine can easily fill placeholders
