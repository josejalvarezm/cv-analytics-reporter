/**
 * Template rendering service
 * Single Responsibility: Template engine logic only
 */

export class TemplateRenderer {
  /**
   * Simple Mustache-style template rendering
   * Supports {{variable}} and {{#array}} loops
   */
  render(template: string, data: Record<string, unknown>): string {
    let result = template;
    
    // Replace simple {{variable}} tags
    result = result.replace(/\{\{([^#/][^}]+)\}\}/g, (_match, key) => {
      const value = data[key.trim()];
      return value !== undefined ? String(value) : '';
    });
    
    // Replace {{#array}} loops
    result = result.replace(/\{\{#([^}]+)\}\}([\s\S]*?)\{\{\/\1\}\}/g, (_match, key, content) => {
      const array = data[key.trim()];
      if (!Array.isArray(array)) return '';
      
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
    
    return result;
  }
}
