import { before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST_DIR = path.join(REPO_ROOT, "dist");

const EXPECTED_PROPERTIES = [
  {
    name: "Can I Go Boating Today",
    url: "https://canigoboatingtoday.com",
    track: "portfolio_boating_click",
  },
  {
    name: "CanalScout",
    url: "https://canalscout.com",
    track: "portfolio_canalscout_click",
  },
  {
    name: "GrantDossier",
    url: "https://grantdossier.com",
    track: "portfolio_grantdossier_click",
  },
  {
    name: "My Huge Book of Coloring",
    url: "https://myhugebookofcoloring.com",
    track: "portfolio_coloring_click",
  },
];

before(() => {
  execFileSync("npm", ["run", "build"], {
    cwd: REPO_ROOT,
    encoding: "utf8",
    stdio: "pipe",
  });
});

describe("omnicloudlabs.com production build & portfolio discovery", () => {
  it("builds all required static pages and public discovery files into dist/", () => {
    for (const relPath of [
      "index.html",
      "privacy.html",
      "terms.html",
      "refund-policy.html",
      "llms.txt",
      "llms-full.txt",
      "robots.txt",
      "sitemap.xml",
      "CNAME",
      "_headers",
    ]) {
      const fullPath = path.join(DIST_DIR, relPath);
      assert.equal(fs.existsSync(fullPath), true, `Missing dist/${relPath}`);
      assert.ok(fs.statSync(fullPath).size > 0, `Empty dist/${relPath}`);
    }

    const headersText = fs.readFileSync(path.join(DIST_DIR, "_headers"), "utf8");
    for (const requiredHeader of [
      "X-Content-Type-Options: nosniff",
      "X-Frame-Options: DENY",
      "Referrer-Policy: strict-origin-when-cross-origin",
      "Strict-Transport-Security: max-age=31536000; includeSubDomains",
      "Content-Security-Policy:",
    ]) {
      assert.ok(headersText.includes(requiredHeader), `dist/_headers missing ${requiredHeader}`);
    }

    assert.equal(fs.readFileSync(path.join(DIST_DIR, "CNAME"), "utf8").trim(), "omnicloudlabs.com");

    const sitemap = fs.readFileSync(path.join(DIST_DIR, "sitemap.xml"), "utf8");
    for (const route of ["/", "/privacy.html", "/terms.html", "/refund-policy.html"]) {
      assert.ok(sitemap.includes(`https://omnicloudlabs.com${route}`), `Missing ${route} in sitemap.xml`);
    }
  });

  it("renders crawlable Portfolio Showcase with all 4 active OmniCloud Labs properties and analytics tracking in dist/index.html", () => {
    const html = fs.readFileSync(path.join(DIST_DIR, "index.html"), "utf8");

    assert.match(html, /id="products"/);
    assert.match(html, /Products\s*&amp;\s*Research Platforms/);
    assert.match(html, /<a[^>]+href="#products"[^>]*>Products<\/a>/);
    assert.match(html, /<link[^>]+rel="alternate"[^>]+href="https:\/\/omnicloudlabs\.com\/llms\.txt"/);
    assert.ok(html.includes("GTM-TKH7B2TH"), "Missing GTM container tag");
    assert.ok(!html.includes("G-56D36E6VPL"), "Direct GA4 gtag should be removed so GTM owns GA4 without double-firing");
    assert.ok(html.includes("zhv39ugys3"), "Missing Clarity tag");

    const cards = [...html.matchAll(/<article class="product-card[^"]*">([\s\S]*?)<\/article>/g)];
    assert.equal(cards.length, 4, "Expected exactly 4 .product-card elements");

    for (const card of cards) {
      const cardHtml = card[1];
      const paragraphs = [...cardHtml.matchAll(/<p(?:\s+[^>]*)?>([\s\S]*?)<\/p>/g)];
      assert.ok(paragraphs.length >= 2, "Each product card must have tag and description paragraphs");
      const descText = paragraphs[paragraphs.length - 1][1].replace(/<[^>]+>/g, "").trim();
      assert.ok(descText.length >= 40, `Expected non-empty description text, got: ${descText}`);
    }

    for (const prop of EXPECTED_PROPERTIES) {
      const anchorRe = new RegExp(
        `<a\\b[^>]*href="${prop.url.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"[^>]*data-track="${prop.track}"[^>]*>([\\s\\S]*?)<\\/a>`,
      );
      const match = html.match(anchorRe);
      assert.ok(match, `Missing crawlable <a> link with data-track="${prop.track}" for ${prop.url}`);
      const linkText = match[1].replace(/<[^>]+>/g, "").trim();
      assert.ok(linkText.length > 0, `Empty link text for ${prop.url}`);
    }
  });

  it("embeds valid Organization JSON-LD with legal entity trust signals and all 4 active properties", () => {
    const html = fs.readFileSync(path.join(DIST_DIR, "index.html"), "utf8");
    const ldMatch = html.match(/<script type="application\/ld\+json">\s*([\s\S]*?)\s*<\/script>/);
    assert.ok(ldMatch, "Missing Organization JSON-LD block");

    const parsed = JSON.parse(ldMatch[1]);
    assert.equal(parsed["@type"], "Organization");
    assert.equal(parsed.name, "OmniCloud Labs LLC");
    assert.equal(parsed.legalName, "OmniCloud Labs LLC");
    assert.equal(parsed.email, "cole@omnicloudlabs.com");
    assert.equal(parsed.url, "https://omnicloudlabs.com/");
    assert.ok(Array.isArray(parsed.contactPoint) && parsed.contactPoint.length >= 1, "Missing contactPoint");
    assert.equal(parsed.contactPoint[0].email, "cole@omnicloudlabs.com");
    assert.ok(Array.isArray(parsed.sameAs), "Organization JSON-LD must include sameAs array");
    for (const prop of EXPECTED_PROPERTIES) {
      assert.ok(parsed.sameAs.includes(prop.url), `Missing ${prop.url} in Organization.sameAs`);
    }
  });

  it("includes organization review trust signals, self-referencing canonicals, and anti-slop guardrails across all pages", () => {
    const pageCanonicals = [
      ["index.html", "https://omnicloudlabs.com/"],
      ["privacy.html", "https://omnicloudlabs.com/privacy.html"],
      ["terms.html", "https://omnicloudlabs.com/terms.html"],
      ["refund-policy.html", "https://omnicloudlabs.com/refund-policy.html"],
    ];

    for (const [page, canonical] of pageCanonicals) {
      const html = fs.readFileSync(path.join(DIST_DIR, page), "utf8");
      assert.ok(
        html.includes(`<link rel="canonical" href="${canonical}"`),
        `Missing self-referencing canonical ${canonical} in ${page}`,
      );
      assert.ok(html.includes("OmniCloud Labs LLC"), `Missing legal name in ${page}`);
      assert.ok(html.includes("Florida Limited Liability Company"), `Missing FL LLC designation in ${page}`);
      assert.ok(html.includes("cole@omnicloudlabs.com"), `Missing official contact email in ${page}`);
      assert.ok(html.includes('/favicon.ico'), `Missing /favicon.ico in ${page}`);
    }

    const indexHtml = fs.readFileSync(path.join(DIST_DIR, "index.html"), "utf8");
    const visibleText = indexHtml
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ");
    assert.doesNotMatch(
      visibleText,
      /\b(Elevate|Supercharge|Unleash|Streamline|Empower|Unlock|Transform)\b/i,
      "Avoid performative startup slop verbs in index.html",
    );
    assert.doesNotMatch(
      visibleText,
      /[\u{1F300}-\u{1FAFF}]/u,
      "Avoid emojis in UI copy",
    );
  });

  it("maintains Products nav parity across privacy.html, terms.html, and refund-policy.html", () => {
    for (const page of ["privacy.html", "terms.html", "refund-policy.html"]) {
      const html = fs.readFileSync(path.join(DIST_DIR, page), "utf8");
      assert.match(html, /<a[^>]+href="\/#products"[^>]*>Products<\/a>/, `Missing /#products nav link in ${page}`);
    }
  });

  it("includes all 4 active properties and llms-full.txt cross-reference in dist/llms.txt and dist/llms-full.txt", () => {
    const llmsTxt = fs.readFileSync(path.join(DIST_DIR, "llms.txt"), "utf8");
    const llmsFullTxt = fs.readFileSync(path.join(DIST_DIR, "llms-full.txt"), "utf8");

    assert.ok(llmsTxt.includes("https://omnicloudlabs.com/llms-full.txt"), "llms.txt must link llms-full.txt");
    for (const prop of EXPECTED_PROPERTIES) {
      assert.ok(llmsTxt.includes(prop.url), `Missing ${prop.url} in dist/llms.txt`);
      assert.ok(llmsFullTxt.includes(prop.url), `Missing ${prop.url} in dist/llms-full.txt`);
      assert.ok(llmsFullTxt.includes(prop.name), `Missing ${prop.name} in dist/llms-full.txt`);
    }
    assert.ok(llmsFullTxt.includes("## Technical & Engineering Capabilities"));
    assert.ok(llmsFullTxt.includes("## Live Products & Research Platforms"));
    assert.ok(llmsFullTxt.includes("## Policies, Billing & Contact"));
  });

  it("enforces WCAG AA (>= 4.5:1) contrast and cascade specificity across all light, dark, accent, card, CTA, and legal surfaces", () => {
    const assetsDir = path.join(DIST_DIR, "assets");
    const cssFiles = fs.readdirSync(assetsDir).filter((f) => f.endsWith(".css"));
    assert.ok(cssFiles.length > 0, "Expected built CSS file in dist/assets/");

    const css = cssFiles.map((f) => fs.readFileSync(path.join(assetsDir, f), "utf8")).join("\n");

    const parseCssRules = (cssText) => {
      const cleaned = cssText.replace(/\/\*[\s\S]*?\*\//g, "");
      const rules = [];
      let i = 0;
      const len = cleaned.length;

      const skipQuoted = (quote, buf) => {
        while (i < len) {
          const ch = cleaned[i++];
          if (buf !== null) buf.push(ch);
          if (ch === "\\") {
            if (i < len) {
              const esc = cleaned[i++];
              if (buf !== null) buf.push(esc);
            }
            continue;
          }
          if (ch === quote) break;
        }
      };

      const skipBlock = () => {
        let depth = 1;
        while (i < len && depth > 0) {
          const ch = cleaned[i++];
          if (ch === "'" || ch === '"') skipQuoted(ch, null);
          else if (ch === "{") depth += 1;
          else if (ch === "}") depth -= 1;
        }
      };

      while (i < len) {
        const hBuf = [];
        while (i < len && cleaned[i] !== "{" && cleaned[i] !== "}") {
          const ch = cleaned[i++];
          hBuf.push(ch);
          if (ch === "'" || ch === '"') skipQuoted(ch, hBuf);
        }
        if (i >= len) break;
        if (cleaned[i] === "}") {
          i += 1;
          continue;
        }
        i += 1;
        const header = hBuf.join("").trim();
        if (header.startsWith("@")) {
          skipBlock();
          continue;
        }

        const bBuf = [];
        let depth = 1;
        while (i < len && depth > 0) {
          const ch = cleaned[i++];
          if (ch === "'" || ch === '"') {
            bBuf.push(ch);
            skipQuoted(ch, bBuf);
          } else if (ch === "{") {
            depth += 1;
            bBuf.push(ch);
          } else if (ch === "}") {
            depth -= 1;
            if (depth > 0) bBuf.push(ch);
          } else {
            bBuf.push(ch);
          }
        }

        const selectors = [];
        let cur = "";
        let paren = 0;
        let bracket = 0;
        for (const ch of header) {
          if (ch === "(") paren += 1;
          else if (ch === ")" && paren > 0) paren -= 1;
          else if (ch === "[") bracket += 1;
          else if (ch === "]" && bracket > 0) bracket -= 1;
          if (ch === "," && paren === 0 && bracket === 0) {
            const norm = cur.trim().replace(/\s+/g, " ");
            if (norm) selectors.push(norm);
            cur = "";
          } else {
            cur += ch;
          }
        }
        const tail = cur.trim().replace(/\s+/g, " ");
        if (tail) selectors.push(tail);

        const decls = {};
        const body = bBuf.join("");
        let dCur = "";
        let dParen = 0;
        let dQuote = null;
        const pushDecl = (raw) => {
          const idx = raw.indexOf(":");
          if (idx === -1) return;
          const prop = raw.slice(0, idx).trim().toLowerCase();
          const val = raw.slice(idx + 1).trim();
          if (prop) decls[prop] = val;
        };
        for (let j = 0; j < body.length; j += 1) {
          const ch = body[j];
          if (dQuote) {
            dCur += ch;
            if (ch === "\\") {
              if (j + 1 < body.length) dCur += body[++j];
            } else if (ch === dQuote) {
              dQuote = null;
            }
            continue;
          }
          if (ch === "'" || ch === '"') {
            dQuote = ch;
            dCur += ch;
          } else if (ch === "(") {
            dParen += 1;
            dCur += ch;
          } else if (ch === ")" && dParen > 0) {
            dParen -= 1;
            dCur += ch;
          } else if (ch === ";" && dParen === 0) {
            pushDecl(dCur);
            dCur = "";
          } else {
            dCur += ch;
          }
        }
        if (dCur.trim()) pushDecl(dCur);

        for (const selector of selectors) {
          rules.push({ selector, decls, index: rules.length });
        }
      }
      return rules;
    };

    const selectorSpecificity = (selector) => {
      let ids = 0;
      let classes = 0;
      let tags = 0;

      const withoutNot = selector.replace(/:not\(([^()]+)\)/g, (_, inner) => {
        for (const arg of inner.split(",")) {
          const [i, c, t] = selectorSpecificity(arg.trim());
          ids += i;
          classes += c;
          tags += t;
        }
        return "";
      });

      const noArgs = withoutNot.replace(/\([^)]*\)/g, "");
      ids += (noArgs.match(/#[a-zA-Z0-9_-]+/g) || []).length;
      classes += (noArgs.match(/\.[a-zA-Z0-9_-]+|\[[^\]]+\]|:(?!:)[a-zA-Z0-9_-]+/g) || []).length;
      tags += (
        noArgs
          .replace(/#[a-zA-Z0-9_-]+|\.[a-zA-Z0-9_-]+|\[[^\]]+\]|::?[a-zA-Z0-9_-]+/g, " ")
          .match(/\b[a-zA-Z][a-zA-Z0-9_-]*\b/g) || []
      ).length;
      return [ids, classes, tags];
    };

    const tokenizeSelector = (selector) => {
      const tokens = [];
      let cur = "";
      let paren = 0;
      let bracket = 0;
      let quote = null;
      const src = selector.trim();

      const pushCompound = () => {
        if (cur) {
          tokens.push({ type: "comp", value: cur });
          cur = "";
        }
      };

      for (let idx = 0; idx < src.length; idx += 1) {
        const ch = src[idx];
        if (quote) {
          cur += ch;
          if (ch === "\\" && idx + 1 < src.length) {
            cur += src[++idx];
          } else if (ch === quote) {
            quote = null;
          }
          continue;
        }
        if (ch === "'" || ch === '"') {
          quote = ch;
          cur += ch;
          continue;
        }
        if (ch === "(") {
          paren += 1;
          cur += ch;
          continue;
        }
        if (ch === ")" && paren > 0) {
          paren -= 1;
          cur += ch;
          continue;
        }
        if (ch === "[") {
          bracket += 1;
          cur += ch;
          continue;
        }
        if (ch === "]" && bracket > 0) {
          bracket -= 1;
          cur += ch;
          continue;
        }

        if (paren === 0 && bracket === 0) {
          if (ch === ">" || ch === "+" || ch === "~") {
            pushCompound();
            if (tokens.length > 0 && tokens[tokens.length - 1].type === "comb" && tokens[tokens.length - 1].value === " ") {
              tokens[tokens.length - 1].value = ch;
            } else {
              tokens.push({ type: "comb", value: ch });
            }
            while (idx + 1 < src.length && /\s/.test(src[idx + 1])) idx += 1;
            continue;
          }
          if (/\s/.test(ch)) {
            pushCompound();
            if (tokens.length > 0 && tokens[tokens.length - 1].type === "comp") {
              tokens.push({ type: "comb", value: " " });
            }
            continue;
          }
        }

        cur += ch;
      }

      pushCompound();
      if (tokens.length > 0 && tokens[tokens.length - 1].type === "comb") {
        tokens.pop();
      }
      return tokens;
    };

    const matchesCompound = (compound, el, opts = {}) => {
      let rest = compound.trim();
      if (!rest) return false;
      if (rest.includes("::")) return false;

      const notMatches = [...rest.matchAll(/:not\(([^()]+)\)/g)];
      for (const m of notMatches) {
        const innerList = m[1].split(",").map((s) => s.trim()).filter(Boolean);
        if (innerList.some((inner) => matchesCompound(inner, el, opts))) {
          return false;
        }
      }
      rest = rest.replace(/:not\([^()]+\)/g, "");

      const pseudos = [...rest.matchAll(/:([a-zA-Z0-9_-]+)/g)].map((m) => m[1].toLowerCase());
      for (const pseudo of pseudos) {
        if (pseudo === "hover") {
          if (!opts.hover) return false;
        } else if (pseudo === "focus-visible") {
          if (!opts.focusVisible) return false;
        } else if (pseudo === "last-child") {
          if (!el.isLastChild) return false;
        } else if (pseudo === "root") {
          if (!el.isRoot) return false;
        } else {
          return false;
        }
      }
      rest = rest.replace(/:[a-zA-Z0-9_-]+/g, "");

      if (/\[[^\]]+\]/.test(rest)) return false;

      const idTokens = [...rest.matchAll(/#([a-zA-Z0-9_-]+)/g)].map((m) => m[1]);
      for (const id of idTokens) {
        if (el.id !== id) return false;
      }
      rest = rest.replace(/#[a-zA-Z0-9_-]+/g, "");

      const classTokens = [...rest.matchAll(/\.([a-zA-Z0-9_-]+)/g)].map((m) => m[1]);
      const elClasses = new Set(el.classes || []);
      for (const cls of classTokens) {
        if (!elClasses.has(cls)) return false;
      }
      rest = rest.replace(/\.[a-zA-Z0-9_-]+/g, "");

      const tag = rest.trim();
      if (tag && tag !== "*") {
        if (el.tag !== tag.toLowerCase()) return false;
      }
      return true;
    };

    const matchesChain = (selector, chain, opts = {}) => {
      const tokens = tokenizeSelector(selector);
      if (tokens.length === 0 || tokens[0].type !== "comp" || tokens[tokens.length - 1].type !== "comp") {
        return false;
      }
      if (tokens.some((t) => t.type === "comb" && (t.value === "+" || t.value === "~"))) {
        return false;
      }
      const matchAt = (tokIdx, chainIdx) => {
        const isTarget = tokIdx === tokens.length - 1;
        if (!matchesCompound(tokens[tokIdx].value, chain[chainIdx], isTarget ? opts : {})) {
          return false;
        }
        if (tokIdx === 0) return true;
        const comb = tokens[tokIdx - 1].value;
        if (comb === ">") {
          if (chainIdx - 1 < 0) return false;
          return matchAt(tokIdx - 2, chainIdx - 1);
        }
        if (comb === " ") {
          for (let idx = chainIdx - 1; idx >= 0; idx -= 1) {
            if (matchAt(tokIdx - 2, idx)) return true;
          }
          return false;
        }
        return false;
      };
      return matchAt(tokens.length - 1, chain.length - 1);
    };

    const compareKeys = (a, b) => {
      for (let k = 0; k < a.length; k += 1) {
        if (a[k] !== b[k]) return a[k] > b[k];
      }
      return false;
    };

    const resolveProp = (rules, candidates, prop) => {
      const set = new Set(candidates);
      let best = null;
      for (const r of rules) {
        if (!set.has(r.selector) || !(prop in r.decls)) continue;
        const raw = r.decls[prop];
        const important = /!important\s*$/i.test(raw) ? 1 : 0;
        const val = raw.replace(/!important\s*$/i, "").trim();
        const [ids, classes, tags] = selectorSpecificity(r.selector);
        const key = [important, ids, classes, tags, r.index];
        if (!best || compareKeys(key, best.key)) {
          best = { key, val, selector: r.selector };
        }
      }
      return best;
    };

    const resolveElementProp = (rules, chain, prop, opts = {}) => {
      let best = null;
      for (const r of rules) {
        if (!(prop in r.decls) || !matchesChain(r.selector, chain, opts)) continue;
        const raw = r.decls[prop];
        const important = /!important\s*$/i.test(raw) ? 1 : 0;
        const val = raw.replace(/!important\s*$/i, "").trim();
        const [ids, classes, tags] = selectorSpecificity(r.selector);
        const key = [important, ids, classes, tags, r.index];
        if (!best || compareKeys(key, best.key)) {
          best = { key, val, selector: r.selector };
        }
      }
      return best;
    };

    const rules = parseCssRules(css);
    const vars = {};
    for (const r of rules) {
      if (r.selector === ":root") {
        for (const [k, v] of Object.entries(r.decls)) {
          if (k.startsWith("--")) vars[k] = v;
        }
      }
    }
    assert.ok(Object.keys(vars).length > 0, "Missing :root custom properties in built CSS");

    const parseCssColor = (raw) => {
      let val = raw.trim();
      for (let depth = 0; depth < 5; depth += 1) {
        const varMatch = val.match(/^var\(\s*(--[a-zA-Z0-9_-]+)(?:\s*,\s*([^)]+))?\s*\)$/);
        if (!varMatch) break;
        const resolved = vars[varMatch[1]] ?? varMatch[2];
        assert.ok(resolved, `Unresolved CSS custom property ${varMatch[1]}`);
        val = resolved.trim();
      }

      const hex = val.match(/^#([0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/);
      if (hex) {
        const rawHex = hex[1];
        const h = rawHex.length <= 4
          ? rawHex.split("").map((c) => c + c).join("")
          : rawHex;
        const alpha = h.length === 8 ? Number.parseInt(h.slice(6, 8), 16) / 255 : 1;
        return [
          Number.parseInt(h.slice(0, 2), 16),
          Number.parseInt(h.slice(2, 4), 16),
          Number.parseInt(h.slice(4, 6), 16),
          alpha,
        ];
      }

      const rgba = val.match(
        /^rgba?\(\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})(?:\s*[,/]\s*([0-9]*\.?[0-9]+))?\s*\)$/i,
      );
      assert.ok(rgba, `Expected hex, rgb(), or rgba() color, got ${val}`);
      const alpha = rgba[4] !== undefined ? Number(rgba[4]) : 1;
      return [Number(rgba[1]), Number(rgba[2]), Number(rgba[3]), alpha];
    };

    const compositeOver = ([fr, fg, fb, fa], [br, bg, bb]) => {
      if (fa >= 1) return [fr, fg, fb];
      return [
        fa * fr + (1 - fa) * br,
        fa * fg + (1 - fa) * bg,
        fa * fb + (1 - fa) * bb,
      ];
    };

    const relativeLuminance = ([r, g, b]) => {
      const lin = [r, g, b].map((v) => {
        const s = v / 255;
        return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
    };

    const contrastRatio = (fgRgba, bgRgba) => {
      const bgRgb = bgRgba.slice(0, 3);
      const fgRgb = compositeOver(fgRgba, bgRgb);
      const l1 = relativeLuminance(fgRgb);
      const l2 = relativeLuminance(bgRgb);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    };

    const splitTopLevelCommas = (text) => {
      const parts = [];
      let cur = "";
      let paren = 0;
      let quote = null;
      for (let idx = 0; idx < text.length; idx += 1) {
        const ch = text[idx];
        if (quote) {
          cur += ch;
          if (ch === "\\" && idx + 1 < text.length) {
            cur += text[++idx];
          } else if (ch === quote) {
            quote = null;
          }
          continue;
        }
        if (ch === "'" || ch === '"') {
          quote = ch;
          cur += ch;
          continue;
        }
        if (ch === "(") paren += 1;
        else if (ch === ")" && paren > 0) paren -= 1;
        if (ch === "," && paren === 0) {
          if (cur.trim()) parts.push(cur.trim());
          cur = "";
        } else {
          cur += ch;
        }
      }
      if (cur.trim()) parts.push(cur.trim());
      return parts;
    };

    const extractFunctionInner = (layer, fnName) => {
      const re = new RegExp(`^${fnName}\\(`, "i");
      const m = layer.trim().match(re);
      if (!m) return null;
      const start = m[0].length;
      let depth = 1;
      let quote = null;
      for (let idx = start; idx < layer.trim().length; idx += 1) {
        const ch = layer.trim()[idx];
        if (quote) {
          if (ch === "\\" && idx + 1 < layer.trim().length) idx += 1;
          else if (ch === quote) quote = null;
          continue;
        }
        if (ch === "'" || ch === '"') quote = ch;
        else if (ch === "(") depth += 1;
        else if (ch === ")") {
          depth -= 1;
          if (depth === 0) return layer.trim().slice(start, idx);
        }
      }
      return null;
    };

    const extractStopColor = (stopStr) => {
      const s = stopStr.trim();
      if (/^transparent(?:\s|$)/i.test(s)) {
        return { token: "transparent", rgba: [0, 0, 0, 0] };
      }
      const m = s.match(/^(var\(\s*--[a-zA-Z0-9_-]+(?:\s*,\s*[^)]+)?\s*\)|rgba?\([^)]+\)|#[0-9a-fA-F]{3,8})(?:\s|$)/i);
      if (!m) return null;
      return { token: m[1], rgba: parseCssColor(m[1]) };
    };

    const parseRadialVerticalFraction = (metaArg) => {
      const atMatch = metaArg.match(/\bat\s+(.+)$/i);
      if (!atMatch) return null;
      const tokens = atMatch[1].trim().toLowerCase().split(/\s+/);
      if (tokens.includes("top")) return 0;
      if (tokens.includes("bottom")) return 1;
      if (tokens.length === 1) {
        if (tokens[0] === "center" || tokens[0] === "left" || tokens[0] === "right") return 0.5;
        if (/^[0-9]*\.?[0-9]+%$/.test(tokens[0])) return 0.5;
        return null;
      }
      const yTok = tokens[1];
      if (yTok === "center") return 0.5;
      if (/^0(?:px|rem|em|%)?$/.test(yTok)) return 0;
      const pct = yTok.match(/^([0-9]*\.?[0-9]+)%$/);
      if (pct) return Number(pct[1]) / 100;
      return null;
    };

    const lerpRgb = ([r1, g1, b1], [r2, g2, b2], t) => [
      r1 + (r2 - r1) * t,
      g1 + (g2 - g1) * t,
      b1 + (b2 - b1) * t,
    ];

    const extractSurfaceStops = (selector, propHint, baseSurfaces = []) => {
      const decl = resolveProp(rules, [selector], "background-color")
        || resolveProp(rules, [selector], "background");
      assert.ok(decl, `Missing ${selector} ${propHint || "background"} in built CSS`);

      const layers = splitTopLevelCommas(decl.val);
      let current = baseSurfaces.map((s) => ({ ...s }));
      let linearMeta = null;

      for (let lIdx = layers.length - 1; lIdx >= 0; lIdx -= 1) {
        const layer = layers[lIdx];
        const linearInner = extractFunctionInner(layer, "linear-gradient");
        const radialInner = extractFunctionInner(layer, "radial-gradient");

        if (linearInner !== null) {
          const args = splitTopLevelCommas(linearInner);
          let stopStart = 0;
          let isVertical = true;
          if (args.length > 0 && !extractStopColor(args[0])) {
            isVertical = /^(?:180deg|to\s+bottom)$/i.test(args[0].trim());
            stopStart = 1;
          }
          const stops = args.slice(stopStart).map(extractStopColor).filter(Boolean);
          assert.ok(stops.length >= 1, `Unable to parse linear-gradient stops from ${selector}: ${layer}`);

          const allOpaque = stops.every((s) => s.rgba[3] >= 1);
          if (allOpaque) {
            current = stops.map((s) => ({ token: s.token, rgba: s.rgba }));
            linearMeta = isVertical && stops.length >= 2
              ? { top: stops[0], bottom: stops[stops.length - 1] }
              : null;
          } else {
            const under = current.length > 0 ? current : [{ token: "--bg", rgba: parseCssColor("var(--bg)") }];
            const next = [];
            for (const stop of stops) {
              for (const bg of under) {
                const rgb = compositeOver(stop.rgba, bg.rgba.slice(0, 3));
                next.push({ token: `${stop.token} over ${bg.token}`, rgba: [...rgb, 1] });
              }
            }
            current = next;
            linearMeta = null;
          }
          continue;
        }

        if (radialInner !== null) {
          const args = splitTopLevelCommas(radialInner);
          let stopStart = 0;
          let yFrac = null;
          if (args.length > 0 && !extractStopColor(args[0])) {
            yFrac = parseRadialVerticalFraction(args[0]);
            stopStart = 1;
          }
          const stopArgs = args.slice(stopStart);
          const parsedStops = stopArgs
            .map((raw) => ({ raw, color: extractStopColor(raw) }))
            .filter((item) => item.color !== null);
          assert.ok(parsedStops.length >= 1, `Unable to parse radial-gradient stops from ${selector}: ${layer}`);

          const hasTransparent = parsedStops.some((s) => s.color.rgba[3] === 0);
          const isLocalized = parsedStops.some((s) => {
            if (s.color.rgba[3] !== 0) return false;
            const pct = s.raw.match(/([0-9]*\.?[0-9]+)%\s*$/);
            return pct ? Number(pct[1]) <= 50 : false;
          });
          const visibleStops = parsedStops.filter((s) => s.color.rgba[3] > 0);
          const under = current.length > 0 ? current : [{ token: "--bg", rgba: parseCssColor("var(--bg)") }];
          const next = hasTransparent ? [...under] : [];

          for (const { color: rStop } of visibleStops) {
            if (linearMeta && yFrac !== null && isLocalized) {
              const baseRgb = lerpRgb(linearMeta.top.rgba, linearMeta.bottom.rgba, yFrac);
              const compRgb = compositeOver(rStop.rgba, baseRgb);
              const posLabel = `${Math.round(yFrac * 100)}%`;
              next.push({
                token: `radial(${rStop.token} @ y=${posLabel} over ${linearMeta.top.token}..${linearMeta.bottom.token})`,
                rgba: [...compRgb, 1],
              });
            } else {
              for (const bg of under) {
                const compRgb = compositeOver(rStop.rgba, bg.rgba.slice(0, 3));
                next.push({
                  token: `radial(${rStop.token}) over ${bg.token}`,
                  rgba: [...compRgb, 1],
                });
              }
            }
          }
          current = next;
          continue;
        }

        const solid = extractStopColor(layer);
        if (solid) {
          if (solid.rgba[3] >= 1) {
            current = [{ token: solid.token, rgba: solid.rgba }];
            linearMeta = null;
          } else {
            const under = current.length > 0 ? current : [{ token: "--bg", rgba: parseCssColor("var(--bg)") }];
            current = under.map((bg) => ({
              token: `${solid.token} over ${bg.token}`,
              rgba: [...compositeOver(solid.rgba, bg.rgba.slice(0, 3)), 1],
            }));
            linearMeta = null;
          }
        }
      }

      assert.ok(current.length >= 1, `Unable to extract surface color stops from ${selector}: ${decl.val}`);
      return current;
    };

    const cardBgs = extractSurfaceStops(".product-card");
    const lightBgs = extractSurfaceStops(".section-light");
    const darkBgs = extractSurfaceStops(".section-dark");
    const accentBgs = extractSurfaceStops(".section-accent");
    const contactShellBgs = extractSurfaceStops(".contact-shell", "background", accentBgs);
    const ctaBgs = extractSurfaceStops(".button-primary");
    const bgDarkSurface = [{ token: "--bg", rgba: parseCssColor("var(--bg)") }];
    const bgElevatedSurface = [{ token: "--bg-elevated", rgba: parseCssColor("var(--bg-elevated)") }];

    assert.ok(lightBgs.length >= 1, "Expected resolved surface color on .section-light");
    assert.ok(darkBgs.length >= 1, "Expected resolved surface color on .section-dark");
    assert.ok(accentBgs.length >= 1, "Expected resolved surface color on .section-accent");
    assert.ok(contactShellBgs.length >= 1, "Expected composited .contact-shell card surfaces over .section-accent");
    assert.equal(ctaBgs.length, 2, "Expected 2 linear-gradient stops on .button-primary");

    const lightSection = { tag: "section", id: "capabilities", classes: ["section", "section-light"] };
    const productsSection = { tag: "section", id: "products", classes: ["section", "section-light", "products-section"] };
    const darkSection = { tag: "section", id: "process", classes: ["section", "section-dark"] };
    const accentSection = { tag: "section", id: "contact", classes: ["section", "section-accent"] };
    const capabilityGrid = { tag: "div", classes: ["capability-grid"] };
    const stepsContainer = { tag: "div", classes: ["steps"] };
    const productsGrid = { tag: "div", classes: ["products-grid"] };
    const productCard = { tag: "article", classes: ["product-card", "reveal"] };
    const contactShell = { tag: "div", classes: ["contact-shell", "reveal"] };
    const legalMain = { tag: "main", id: "top", classes: ["legal-main"] };
    const legalContent = { tag: "article", classes: ["legal-content"] };
    const siteFooter = { tag: "footer", classes: ["site-footer"] };

    // Explicit cascade specificity assertions catching hidden overrides
    const lightCapNumDecl = resolveElementProp(
      rules,
      [lightSection, capabilityGrid, { tag: "article", classes: ["capability", "reveal"] }, { tag: "p", classes: ["capability-number"], isLastChild: false }],
      "color",
    );
    assert.ok(lightCapNumDecl, "Missing resolved color for .section-light .capability-number");
    assert.ok(
      lightCapNumDecl.selector.includes("capability-number"),
      `Expected .capability-number rule to win over .section-light .capability p, got "${lightCapNumDecl.selector}" (${lightCapNumDecl.val})`,
    );

    const lightEyebrowDecl = resolveElementProp(
      rules,
      [lightSection, { tag: "div", classes: ["section-heading", "reveal"] }, { tag: "p", classes: ["eyebrow"] }],
      "color",
    );
    assert.ok(lightEyebrowDecl, "Missing resolved color for .section-light .eyebrow");
    assert.ok(
      lightEyebrowDecl.selector.includes("eyebrow"),
      `Expected .section-light .eyebrow to win over .section-light .section-heading p, got "${lightEyebrowDecl.selector}" (${lightEyebrowDecl.val})`,
    );
    assert.equal(
      lightEyebrowDecl.val,
      "var(--accent-ink)",
      `Expected .section-light .eyebrow to resolve to var(--accent-ink), got ${lightEyebrowDecl.val}`,
    );

    const darkCapNumDecl = resolveElementProp(
      rules,
      [darkSection, stepsContainer, { tag: "article", classes: ["step", "reveal"] }, { tag: "p", classes: ["capability-number"], isLastChild: false }],
      "color",
    );
    assert.ok(darkCapNumDecl, "Missing resolved color for .section-dark .capability-number");
    assert.ok(
      /(?:\.section-dark|\.step|#process)(?:\s*>\s*[^,]+|\s+)\.capability-number/.test(darkCapNumDecl.selector),
      `Expected dark-surface override for .capability-number in #process, got "${darkCapNumDecl.selector}" (${darkCapNumDecl.val})`,
    );

    const contactEyebrowDecl = resolveElementProp(
      rules,
      [accentSection, contactShell, { tag: "p", classes: ["eyebrow"] }],
      "color",
    );
    assert.ok(contactEyebrowDecl, "Missing resolved color for #contact .eyebrow");
    assert.ok(
      contactEyebrowDecl.selector.includes("eyebrow"),
      `Expected #contact .eyebrow not to be overridden by .contact-shell p, got "${contactEyebrowDecl.selector}" (${contactEyebrowDecl.val})`,
    );
    assert.equal(
      contactEyebrowDecl.val,
      "var(--accent-soft)",
      `Expected #contact .eyebrow to resolve to var(--accent-soft), got ${contactEyebrowDecl.val}`,
    );

    const checks = [
      // White product cards
      {
        label: ".product-tag",
        chain: [productsSection, productsGrid, productCard, { tag: "div" }, { tag: "p", classes: ["product-tag"] }],
        surfaces: cardBgs,
      },
      {
        label: ".product-link",
        chain: [productsSection, productsGrid, productCard, { tag: "a", classes: ["product-link"] }],
        surfaces: cardBgs,
      },
      {
        label: ".product-link:hover",
        chain: [productsSection, productsGrid, productCard, { tag: "a", classes: ["product-link"] }],
        opts: { hover: true },
        surfaces: cardBgs,
      },
      {
        label: ".product-card h3",
        chain: [productsSection, productsGrid, productCard, { tag: "div" }, { tag: "h3" }],
        surfaces: cardBgs,
      },
      {
        label: ".product-card p:not(.product-tag)",
        chain: [productsSection, productsGrid, productCard, { tag: "div" }, { tag: "p", isLastChild: true }],
        surfaces: cardBgs,
      },
      // Light sections (--bg-soft + radial glow)
      {
        label: ".section-light base text",
        chain: [lightSection],
        surfaces: lightBgs,
      },
      {
        label: ".section-light .eyebrow",
        chain: [lightSection, { tag: "div", classes: ["section-heading", "reveal"] }, { tag: "p", classes: ["eyebrow"] }],
        surfaces: lightBgs,
      },
      {
        label: ".section-light .capability-number",
        chain: [lightSection, capabilityGrid, { tag: "article", classes: ["capability", "reveal"] }, { tag: "p", classes: ["capability-number"], isLastChild: false }],
        surfaces: lightBgs,
      },
      {
        label: ".section-light .capability p:not(.capability-number)",
        chain: [lightSection, capabilityGrid, { tag: "article", classes: ["capability", "reveal"] }, { tag: "p", isLastChild: true }],
        surfaces: lightBgs,
      },
      // Dark section (#process: gradient stops #081220 & #0c1930 + top-right radial glow)
      {
        label: ".section-dark .eyebrow",
        chain: [darkSection, { tag: "div", classes: ["process-grid"] }, { tag: "div", classes: ["process-copy", "reveal"] }, { tag: "p", classes: ["eyebrow"] }],
        surfaces: darkBgs,
      },
      {
        label: ".section-dark .capability-number",
        chain: [darkSection, stepsContainer, { tag: "article", classes: ["step", "reveal"] }, { tag: "p", classes: ["capability-number"], isLastChild: false }],
        surfaces: darkBgs,
      },
      {
        label: ".step p:last-child",
        chain: [darkSection, stepsContainer, { tag: "article", classes: ["step", "reveal"] }, { tag: "p", isLastChild: true }],
        surfaces: darkBgs,
      },
      // Accent section (#contact: .contact-shell translucent card composited over .section-accent)
      {
        label: "#contact .eyebrow",
        chain: [accentSection, contactShell, { tag: "p", classes: ["eyebrow"] }],
        surfaces: contactShellBgs,
      },
      {
        label: ".contact-shell p:not(.eyebrow)",
        chain: [accentSection, contactShell, { tag: "p" }],
        surfaces: contactShellBgs,
      },
      {
        label: ".contact-meta a",
        chain: [accentSection, contactShell, { tag: "div", classes: ["contact-meta"] }, { tag: "span" }, { tag: "a" }],
        surfaces: contactShellBgs,
      },
      // Primary CTA button
      {
        label: ".button-primary",
        chain: [accentSection, contactShell, { tag: "div", classes: ["hero-actions"] }, { tag: "a", classes: ["button", "button-primary"] }],
        surfaces: ctaBgs,
      },
      // Legal & Footer (--bg & --bg-elevated)
      {
        label: ".legal-content h2",
        chain: [legalMain, legalContent, { tag: "h2" }],
        surfaces: bgDarkSurface,
      },
      {
        label: ".legal-content p",
        chain: [legalMain, legalContent, { tag: "p" }],
        surfaces: bgDarkSurface,
      },
      {
        label: ".legal-content a",
        chain: [legalMain, legalContent, { tag: "p" }, { tag: "a" }],
        surfaces: bgDarkSurface,
      },
      {
        label: ".legal-callout p",
        chain: [legalMain, legalContent, { tag: "div", classes: ["legal-callout"] }, { tag: "p" }],
        surfaces: bgElevatedSurface,
      },
      {
        label: ".site-footer",
        chain: [siteFooter],
        surfaces: bgDarkSurface,
      },
      {
        label: ".footer-links a",
        chain: [siteFooter, { tag: "nav", classes: ["footer-links"] }, { tag: "a" }],
        surfaces: bgDarkSurface,
      },
      {
        label: ".footer-links a:hover",
        chain: [siteFooter, { tag: "nav", classes: ["footer-links"] }, { tag: "a" }],
        opts: { hover: true },
        surfaces: bgDarkSurface,
      },
    ];

    const AUDITED_CLASSES = new Set([
      "eyebrow",
      "capability-number",
      "capability",
      "capability-grid",
      "step",
      "steps",
      "section-light",
      "section-dark",
      "section-accent",
      "section-heading",
      "process-grid",
      "process-copy",
      "products-section",
      "products-grid",
      "product-card",
      "product-tag",
      "product-link",
      "contact-shell",
      "contact-meta",
      "hero-actions",
      "button",
      "button-primary",
      "legal-main",
      "legal-header",
      "legal-content",
      "legal-callout",
      "site-footer",
      "footer-links",
    ]);

    for (const r of rules) {
      if (!("color" in r.decls)) continue;
      const tokens = tokenizeSelector(r.selector);
      const siblingComb = tokens.find((t) => t.type === "comb" && (t.value === "+" || t.value === "~"));
      if (!siblingComb) continue;
      const ruleClasses = [...r.selector.matchAll(/\.([a-zA-Z0-9_-]+)/g)].map((m) => m[1]);
      const targetsAuditedClass = ruleClasses.some((cls) => AUDITED_CLASSES.has(cls));
      const targetComp = tokens[tokens.length - 1]?.value || "";
      const targetsCheckedEl = checks.some(
        (c) => matchesCompound(targetComp, c.chain[c.chain.length - 1], c.opts || {}),
      );
      assert.ok(
        !targetsAuditedClass && !targetsCheckedEl,
        `Unsupported sibling combinator (${siblingComb.value}) in color rule "${r.selector}" targeting audited element/class`,
      );
    }

    for (const check of checks) {
      const colorDecl = resolveElementProp(rules, check.chain, "color", check.opts);
      assert.ok(colorDecl, `Missing resolved color declaration for ${check.label}`);
      const fgRgba = parseCssColor(colorDecl.val);
      for (const surface of check.surfaces) {
        const ratio = contrastRatio(fgRgba, surface.rgba);
        assert.ok(
          ratio >= 4.5,
          `${check.label} (${colorDecl.selector}: ${colorDecl.val}) contrast ${ratio.toFixed(2)}:1 against ${surface.token} must be >= 4.5:1 (WCAG AA)`,
        );
      }
    }

    // DOM hierarchy & parity check against dist/index.html
    const hasDirectChildChain = (htmlSource, chainMatchers) => {
      const VOID_TAGS = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);
      const stack = [];
      const tagRe = /<\/?([a-zA-Z][a-zA-Z0-9:-]*)([^>]*)>/g;
      let m;
      while ((m = tagRe.exec(htmlSource)) !== null) {
        const raw = m[0];
        const tag = m[1].toLowerCase();
        const attrs = m[2] || "";
        if (raw.startsWith("</")) {
          for (let s = stack.length - 1; s >= 0; s -= 1) {
            if (stack[s].tag === tag) {
              stack.length = s;
              break;
            }
          }
          continue;
        }
        const idMatch = attrs.match(/\bid="([^"]*)"/i);
        const classMatch = attrs.match(/\bclass="([^"]*)"/i);
        const node = {
          tag,
          id: idMatch ? idMatch[1] : undefined,
          classes: classMatch ? classMatch[1].trim().split(/\s+/).filter(Boolean) : [],
        };
        stack.push(node);
        if (stack.length >= chainMatchers.length) {
          const offset = stack.length - chainMatchers.length;
          let matched = true;
          for (let idx = 0; idx < chainMatchers.length; idx += 1) {
            if (!matchesCompound(chainMatchers[idx], stack[offset + idx], {})) {
              matched = false;
              break;
            }
          }
          if (matched) return true;
        }
        if (raw.endsWith("/>") || VOID_TAGS.has(tag)) {
          stack.pop();
        }
      }
      return false;
    };

    const html = fs.readFileSync(path.join(DIST_DIR, "index.html"), "utf8");
    const processMatch = html.match(/<section[^>]*class="[^"]*section-dark[^"]*"[^>]*id="process"[^>]*>([\s\S]*?)<\/section>/);
    assert.ok(processMatch, "Missing #process .section-dark section in dist/index.html");
    assert.match(processMatch[1], /class="[^"]*\bcapability-number\b[^"]*"/, "Expected .capability-number in #process DOM");
    assert.ok(
      hasDirectChildChain(html, ["section#process.section-dark", "div.steps", "article.step", "p.capability-number"]),
      "Expected direct parent-child chain #process.section-dark > .steps > .step > .capability-number in dist/index.html",
    );
    assert.ok(
      rules.some((r) => /(?:\.section-dark|\.step)(?:\s*>\s*[^,]+|\s+)\.capability-number/.test(r.selector) && "color" in r.decls),
      "dist/index.html uses .capability-number inside #process (.section-dark), so dist/assets/*.css must define a .section-dark/.step .capability-number color rule",
    );

    const lightSections = [...html.matchAll(/<section[^>]*class="[^"]*section-light[^"]*"[^>]*>([\s\S]*?)<\/section>/g)];
    assert.ok(lightSections.length >= 2, "Expected at least 2 .section-light sections in dist/index.html");
    for (const sec of lightSections) {
      assert.doesNotMatch(sec[1], /class="[^"]*\beyebrow\b[^"]*"/, "Decorative .eyebrow should be absent from .section-light DOM");
    }
    assert.ok(
      hasDirectChildChain(html, ["section#capabilities.section-light", "div.capability-grid", "article.capability", "p.capability-number"]),
      "Expected direct parent-child chain #capabilities.section-light > .capability-grid > .capability > .capability-number in dist/index.html",
    );
  });
});
