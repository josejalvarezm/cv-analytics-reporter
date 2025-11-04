/**
 * Template rendering service
 * Single Responsibility: Template engine logic only
 */

export class TemplateRenderer {
  /**
   * Simple Mustache-style template rendering
   * Supports {{variable}} and {{#array}} loops with proper nesting support
   */
  render(template: string, data: Record<string, unknown>): string {
    // Process sections first (with recursion), then simple variables
    return this.processTemplate(template, data);
  }

  /**
   * Recursively process template with proper section handling
   */
  private processTemplate(template: string, data: Record<string, unknown>): string {
    let result = template;
    
    // Process sections (innermost first) - handles {{#key}}...{{/key}}
    result = this.processSections(result, data);
    
    // Then replace simple variables {{key}}
    result = result.replace(/\{\{([^#/][^}]*?)\}\}/g, (_match, key) => {
      const value = data[key.trim()];
      return value !== undefined ? String(value) : '';
    });
    
    return result;
  }

  /**
   * Process all {{#section}} blocks, handling nesting properly
   */
  private processSections(template: string, data: Record<string, unknown>): string {
    let result = template;
    let previousResult = '';
    
    // Keep processing until no more sections found (innermost first approach)
    while (previousResult !== result) {
      previousResult = result;
      
      result = result.replace(/\{\{#([^}]+)\}\}([\s\S]*?)\{\{\/\1\}\}/g, (_match, key, content) => {
        const value = data[key.trim()];
        
        console.log(`Processing section: ${key}, value type: ${Array.isArray(value) ? 'array' : typeof value}, truthy: ${!!value}`);
        
        // Handle array loops
        if (Array.isArray(value)) {
          return value.map((item: any) => {
            let itemContent = content;
            
            // Recursively process nested sections within the loop item
            // First pass: process any nested sections with this item's data
            itemContent = this.processSections(itemContent, item);
            
            // Second pass: replace variables from this item
            Object.keys(item).forEach(itemKey => {
              const regex = new RegExp(`\\{\\{${itemKey}\\}\\}`, 'g');
              itemContent = itemContent.replace(regex, String(item[itemKey]));
            });
            
            return itemContent;
          }).join('');
        }
        
        // Handle boolean flags and truthy values
        if (value) {
          // Recursively process nested sections with the parent data
          return this.processSections(content, data);
        }
        
        return '';
      });
    }
    
    return result;
  }
}
