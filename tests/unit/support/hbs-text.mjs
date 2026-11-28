/**
 * Remove Handlebars/HTML comments and template expressions from a template, so tests can look at the
 * text a user would actually see. Each pattern is applied until the string stops changing, so nested or
 * overlapping markers (`<!<!-- x -->--`) cannot leave a comment opener behind after a single pass.
 */
const PATTERNS = [/\{\{!--[\s\S]*?--\}\}/g, /<!--[\s\S]*?-->/g, /\{\{\{?[\s\S]*?\}?\}\}/g];

export function stripTemplateSyntax(src) {
    let out = src;
    for (const pattern of PATTERNS) {
        let previous;
        do {
            previous = out;
            out = out.replace(pattern, '');
        } while (out !== previous);
    }
    return out;
}
