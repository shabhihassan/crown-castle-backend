import sanitizeHtml from "sanitize-html";

/**
 * Escape a value for safe interpolation into HTML (e.g. email templates).
 */
export const escapeHtml = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

/**
 * Escape a string so it can be used literally inside a RegExp.
 */
export const escapeRegex = (value) =>
  String(value ?? "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Allow-list for blog HTML produced by the TipTap editor and the AI writer.
 * Strips scripts, event handlers, iframes and javascript: URLs.
 */
const BLOG_HTML_OPTIONS = {
  allowedTags: [
    "div", "p", "br", "hr", "span",
    "h1", "h2", "h3", "h4", "h5", "h6",
    "strong", "b", "em", "i", "u", "s", "mark",
    "ul", "ol", "li", "blockquote", "pre", "code",
    "a", "img", "figure", "figcaption",
    "table", "thead", "tbody", "tr", "th", "td",
  ],
  allowedAttributes: {
    a: ["href", "title", "target", "rel"],
    img: ["src", "alt", "title", "width", "height"],
    span: ["style"],
    p: ["style"],
    "*": ["class"],
  },
  // Only colour styles (TipTap Color extension) and text alignment
  allowedStyles: {
    "*": {
      color: [/^#[0-9a-f]{3,8}$/i, /^rgba?\([\d\s.,%]+\)$/i],
      "text-align": [/^(left|right|center|justify)$/],
    },
  },
  allowedSchemes: ["http", "https", "mailto", "tel"],
  // Inline images are stored as relative "public/..." keys or absolute https URLs
  allowedSchemesByTag: { img: ["http", "https"] },
  allowProtocolRelative: false,
  transformTags: {
    a: (tagName, attribs) => ({
      tagName,
      attribs:
        attribs.target === "_blank"
          ? { ...attribs, rel: "noopener noreferrer" }
          : attribs,
    }),
  },
};

export const sanitizeBlogHtml = (html) =>
  html ? sanitizeHtml(String(html), BLOG_HTML_OPTIONS) : html;

export function parseGeneratedBlog(rawText) {
  const { title, main_content, seo_keywords } = JSON.parse(rawText);
  if (typeof title !== "string" || !title.trim() || typeof main_content !== "string" ||
      !Array.isArray(seo_keywords) || !seo_keywords.every((word) => typeof word === "string")) {
    throw new Error("Invalid generated blog");
  }
  const content = sanitizeBlogHtml(main_content);
  if (!content.trim()) throw new Error("Empty generated blog");
  return { title: title.trim(), main_content: content, seo_keywords };
}
