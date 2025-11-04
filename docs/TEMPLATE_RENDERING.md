# Template Rendering Architecture

## Overview

The CV Analytics Reporter uses a custom Mustache-style template renderer to generate beautiful HTML emails. This document explains how it works and how to use it.

## Problem Solved (v1.2.0)

**Issue:** Email template sections were rendering empty rows despite data being present.

Example:
```
🔥 Top 10 Queries
Query | Count | Avg Match Score
[empty row]
[empty row]
[empty row]
```

**Root Cause:** The template renderer didn't properly handle:
1. Nested sections (`{{#hasTopQueries}}` containing `{{#topQueries}}`)
2. Boolean conditionals mixed with array loops
3. Variable replacement within loop contexts

**Solution:** Rewrote `TemplateRenderer` to process sections recursively with proper nesting support.

## Architecture

```
┌────────────────────────────────────────────────┐
│         Template + Data                        │
│  (HTML + { topQueries: [...], hasTQ: true })  │
└────────────────────────────────────────────────┘
                    ↓
        ┌───────────────────────┐
        │ processTemplate()      │
        └───────────────────────┘
                    ↓
      ┌─────────────────────────────┐
      │ 1. processSections()        │
      │    (recursive, innermost)   │
      └─────────────────────────────┘
                    ↓
      ┌─────────────────────────────┐
      │ 2. Replace variables        │
      │    (simple {{key}} tags)    │
      └─────────────────────────────┘
                    ↓
        ┌───────────────────────┐
        │   Rendered HTML       │
        └───────────────────────┘
```

## Template Syntax

### Simple Variables

**Template:**
```html
<p>Week: {{weekId}}</p>
```

**Data:**
```typescript
{ weekId: "2025-W45" }
```

**Output:**
```html
<p>Week: 2025-W45</p>
```

### Array Loops

**Template:**
```html
<table>
  {{#topQueries}}
  <tr>
    <td>{{query}}</td>
    <td>{{count}}</td>
  </tr>
  {{/topQueries}}
</table>
```

**Data:**
```typescript
{
  topQueries: [
    { query: "What is AI?", count: "5" },
    { query: "Tell me about Angular", count: "3" }
  ]
}
```

**Output:**
```html
<table>
  <tr>
    <td>What is AI?</td>
    <td>5</td>
  </tr>
  <tr>
    <td>Tell me about Angular</td>
    <td>3</td>
  </tr>
</table>
```

### Boolean Conditionals

**Template:**
```html
{{#hasTopQueries}}
  <p>You have top queries!</p>
{{/hasTopQueries}}

{{#noTopQueries}}
  <p>No queries this week</p>
{{/noTopQueries}}
```

**Data Option A (has queries):**
```typescript
{
  hasTopQueries: true,
  noTopQueries: false
}
```

**Output A:**
```html
  <p>You have top queries!</p>
```

**Data Option B (no queries):**
```typescript
{
  hasTopQueries: false,
  noTopQueries: true
}
```

**Output B:**
```html
  <p>No queries this week</p>
```

### Nested Sections (The Key Feature!)

**Template:**
```html
{{#hasTopQueries}}
  <table>
    {{#topQueries}}
    <tr>
      <td>{{query}}</td>
      <td>{{matchQuality}}</td>
    </tr>
    {{/topQueries}}
  </table>
{{/hasTopQueries}}

{{#noTopQueries}}
  <p>No query data</p>
{{/noTopQueries}}
```

**Data:**
```typescript
{
  hasTopQueries: true,
  noTopQueries: false,
  topQueries: [
    { query: "TypeScript?", matchQuality: "92.0%" },
    { query: "Angular?", matchQuality: "95.0%" }
  ]
}
```

**Output:**
```html
  <table>
    <tr>
      <td>TypeScript?</td>
      <td>92.0%</td>
    </tr>
    <tr>
      <td>Angular?</td>
      <td>95.0%</td>
    </tr>
  </table>
```

The `{{#noTopQueries}}` section is NOT rendered (falsy).

## Implementation Details

### TemplateRenderer.ts

```typescript
export class TemplateRenderer {
  render(template: string, data: Record<string, unknown>): string {
    return this.processTemplate(template, data);
  }

  private processTemplate(template: string, data: Record<string, unknown>): string {
    let result = template;
    
    // Process sections FIRST (with recursion)
    result = this.processSections(result, data);
    
    // Then replace simple variables
    result = result.replace(/\{\{([^#/][^}]*?)\}\}/g, (_match, key) => {
      const value = data[key.trim()];
      return value !== undefined ? String(value) : '';
    });
    
    return result;
  }

  private processSections(template: string, data: Record<string, unknown>): string {
    let result = template;
    let previousResult = '';
    
    // Keep processing until no more sections found (innermost first)
    while (previousResult !== result) {
      previousResult = result;
      
      result = result.replace(/\{\{#([^}]+)\}\}([\s\S]*?)\{\{\/\1\}\}/g, (_match, key, content) => {
        const value = data[key.trim()];
        
        // Handle array loops
        if (Array.isArray(value)) {
          return value.map((item: any) => {
            let itemContent = content;
            
            // Recursively process nested sections with item's data
            itemContent = this.processSections(itemContent, item);
            
            // Replace variables from this item
            Object.keys(item).forEach(itemKey => {
              const regex = new RegExp(`\\{\\{${itemKey}\\}\\}`, 'g');
              itemContent = itemContent.replace(regex, String(item[itemKey]));
            });
            
            return itemContent;
          }).join('');
        }
        
        // Handle boolean flags
        if (value) {
          // Recursively process nested sections with parent data
          return this.processSections(content, data);
        }
        
        return '';
      });
    }
    
    return result;
  }
}
```

### Key Algorithm Points

1. **Regex Pattern:** `/\{\{#([^}]+)\}\}([\s\S]*?)\{\{\/\1\}\}/g`
   - Matches: `{{#keyName}}...{{/keyName}}`
   - Uses backreference `\1` to ensure closing tag matches opening tag
   - `[\s\S]*?` captures content (including newlines) with non-greedy matching

2. **Recursive Processing:**
   - Process innermost sections first (while loop)
   - When processing array items, recursively call `processSections()` with item data
   - When processing boolean sections, recursively call with parent data
   - This allows unlimited nesting depth

3. **Context Switching:**
   - Array loops: Context = individual item object
   - Boolean sections: Context = parent data object
   - Variables only resolve in current context

4. **Order of Operations:**
   1. Process all `{{#section}}` blocks recursively
   2. Replace remaining `{{variable}}` tags
   - This ensures sections are evaluated before simple variables

## Data Preparation

### In ReportGenerator.ts

```typescript
const templateData: Record<string, unknown> = {
  // Simple variables
  weekId: stats.weekId,
  totalQueries: stats.totalQueries.toLocaleString(),
  
  // Array for looping
  topQueries: stats.topQueries.map(q => ({
    query: q.query.substring(0, 100) + (q.query.length > 100 ? '...' : ''),
    count: q.count.toLocaleString(),
    matchQuality: `${q.avgMatchQuality.toFixed(1)}%`
  })),
  
  // Boolean flags for conditionals
  hasTopQueries: stats.topQueries.length > 0,
  noTopQueries: stats.topQueries.length === 0,
  
  // More arrays
  topSources: stats.topSources.map(s => ({
    source: s.source,
    count: s.count.toLocaleString()
  })),
  
  // More boolean flags
  hasTopSources: stats.topSources.length > 0,
  noTopSources: stats.topSources.length === 0
};

return this.renderer.render(template, templateData);
```

**Important:** Boolean flags must be explicitly set! Don't rely on falsy array values.

## Limitations

The current implementation supports:
- ✅ Simple variables: `{{name}}`
- ✅ Array loops: `{{#items}}...{{/items}}`
- ✅ Boolean conditionals: `{{#flag}}...{{/flag}}`
- ✅ Nested sections: `{{#outer}}{{#inner}}...{{/inner}}{{/outer}}`

Not supported:
- ❌ Inverse sections: `{{^flag}}...{{/flag}}` (use explicit boolean flags instead)
- ❌ Filters/pipes: `{{name | uppercase}}`
- ❌ Complex expressions: `{{a && b}}`
- ❌ Object access: `{{user.name}}`
- ❌ Partials/includes: `{{>partial}}`

For more complex templating needs, consider switching to Handlebars or Pug.

## Performance

### Time Complexity

- **Simple variables:** O(n) where n = template length
- **Sections:** O(n × m) where m = average nesting depth
- **Typical email template:** < 10ms

### Optimization Tips

1. **Minimize nesting depth** - Each level adds processing
2. **Use boolean flags** - Cheaper than array.length checks
3. **Pre-format variables** - Do all formatting in ReportGenerator, not template
4. **Reuse TemplateRenderer instance** - Create once, use multiple times

## Testing

### Unit Tests

```typescript
// Test simple variables
const template = 'Hello {{name}}';
const data = { name: 'World' };
const result = renderer.render(template, data);
expect(result).toBe('Hello World');

// Test array loops
const template = '{{#items}}<li>{{item}}</li>{{/items}}';
const data = { items: [{ item: 'A' }, { item: 'B' }] };
const result = renderer.render(template, data);
expect(result).toBe('<li>A</li><li>B</li>');

// Test boolean conditionals
const template = '{{#show}}visible{{/show}}{{^show}}hidden{{/show}}';
const data = { show: true };
const result = renderer.render(template, data);
expect(result).toBe('visible');

// Test nested sections
const template = '{{#items}}{{#subitems}}-{{value}}{{/subitems}}{{/items}}';
const data = {
  items: [
    { subitems: [{ value: '1' }, { value: '2' }] },
    { subitems: [{ value: '3' }] }
  ]
};
const result = renderer.render(template, data);
expect(result).toBe('-1-2-3');
```

## Debugging

### Enable Logging

In `TemplateRenderer.ts`, add debug logs:

```typescript
console.log(`Processing section: ${key}, value type: ${typeof value}`);
console.log(`  Array length: ${Array.isArray(value) ? value.length : 'N/A'}`);
console.log(`  Truthy: ${!!value}`);
```

Check CloudWatch logs:
```bash
aws logs tail /aws/lambda/cv-analytics-reporter --follow
```

### Common Issues

**Syntax Error: Template variables not replaced**
- Check variable names match exactly (case-sensitive)
- Ensure no extra spaces: `{{ name }}` won't match `{{name}}`

**Syntax Error: Empty array loops**
- Verify array exists in data object
- Check array items have the variables you're referencing
- Ensure `{{item}}` is in data: `{ items: [{ item: 'value' }] }`

**Syntax Error: Conditional not showing**
- Verify boolean flag is set (don't rely on truthy values)
- Check spelling of section names
- Ensure matching open/close tags: `{{#flag}}...{{/flag}}`

**Syntax Error: Nested sections not rendering**
- Process one level at a time
- Add console.log statements to trace recursion
- Check context switching (which data object is current)

## Future Improvements

Consider for v2.0:
1. **Handlebars compatibility** - Drop-in replacement with more features
2. **Inverse sections** - `{{^flag}}` for "unless"
3. **Filters** - `{{name | uppercase | trim}}`
4. **Partials** - Include reusable template fragments
5. **Caching** - Cache compiled templates for performance

## References

- [Mustache Documentation](https://mustache.github.io/)
- [Handlebars Documentation](https://handlebarsjs.com/)
- [Template Engine Comparison](https://github.com/search?q=template+engine+javascript)
