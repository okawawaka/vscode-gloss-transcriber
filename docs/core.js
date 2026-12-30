// src/exporters.ts
var ASCII_TO_IPA_RULES = [
  [/ng/g, "\u014B"],
  [/ny/g, "\u0272"],
  [/sh/g, "\u0283"],
  [/ch/g, "t\u0283"],
  [/dj/g, "d\u0292"],
  [/\?/g, "\u0294"],
  [/@/g, "\u0259"],
  [/:/g, "\u02D0"],
  [/'/g, "\u031A"]
];
function convertAsciiToIpa(input) {
  let out = input;
  for (const [pattern, replacement] of ASCII_TO_IPA_RULES) {
    out = out.replace(pattern, replacement);
  }
  return out;
}
function tokenizeSource(source) {
  const trimmed = source.trim();
  if (!trimmed) {
    return [];
  }
  return trimmed.split(/\s+/);
}
function createEmptyDocument(title = "") {
  return {
    version: 1,
    title,
    language: "",
    audioPath: "",
    entries: [
      {
        id: 1,
        tokens: [{ surface: "", gloss: "" }],
        translation: "",
        notes: ""
      }
    ]
  };
}
function parseGlossDocument(rawText) {
  if (!rawText.trim()) {
    return createEmptyDocument();
  }
  const parsed = JSON.parse(rawText);
  const entries = Array.isArray(parsed.entries) ? parsed.entries.map((entry, idx) => ({
    id: typeof entry.id === "number" ? entry.id : idx + 1,
    startSec: typeof entry.startSec === "number" ? entry.startSec : void 0,
    endSec: typeof entry.endSec === "number" ? entry.endSec : void 0,
    tokens: Array.isArray(entry.tokens) ? entry.tokens.map((t) => ({
      surface: String(t.surface ?? ""),
      gloss: String(t.gloss ?? "")
    })) : [],
    translation: String(entry.translation ?? ""),
    notes: entry.notes ? String(entry.notes) : ""
  })) : [];
  return {
    version: typeof parsed.version === "number" ? parsed.version : 1,
    title: String(parsed.title ?? ""),
    language: String(parsed.language ?? ""),
    audioPath: parsed.audioPath ? String(parsed.audioPath) : "",
    entries
  };
}
function getDisplayWidth(text) {
  let width = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0;
    if (code >= 768 && code <= 879 || code >= 6832 && code <= 6911 || code >= 7616 && code <= 7679 || code >= 8400 && code <= 8447 || code >= 65056 && code <= 65071) {
      continue;
    }
    if (code >= 4352 && code <= 4447 || code >= 11904 && code <= 40959 || code >= 44032 && code <= 55215 || code >= 63744 && code <= 64255 || code >= 65281 && code <= 65376 || code >= 65504 && code <= 65510) {
      width += 2;
    } else {
      width += 1;
    }
  }
  return width;
}
function padTokenPair(surface, gloss, minGap = 3) {
  const sWidth = getDisplayWidth(surface);
  const gWidth = getDisplayWidth(gloss);
  const targetWidth = Math.max(sWidth, gWidth) + minGap;
  return {
    s: surface + " ".repeat(Math.max(0, targetWidth - sWidth)),
    g: gloss + " ".repeat(Math.max(0, targetWidth - gWidth))
  };
}
function exportToWordText(doc, options = {}) {
  const lines = [];
  if (doc.title) {
    lines.push(doc.title, "");
  }
  for (const entry of doc.entries) {
    const prefix = `${entry.id}. `;
    const indent = " ".repeat(prefix.length);
    const surfaces = [];
    const glosses = [];
    for (const token of entry.tokens) {
      const glossVal = options.blankGloss ? "" : token.gloss;
      const { s, g } = padTokenPair(token.surface, glossVal);
      surfaces.push(s);
      glosses.push(g);
    }
    lines.push(`${prefix}${surfaces.join("").trimEnd()}`);
    lines.push(options.blankGloss ? "" : `${indent}${glosses.join("").trimEnd()}`);
    lines.push(options.blankGloss ? "" : `${indent}${entry.translation}`);
    lines.push("");
  }
  return lines.join("\n").trimEnd() + "\n";
}
function exportToMarkdown(doc, options = {}) {
  const lines = [`# ${doc.title || "\u6587\u5B57\u8D77\u3053\u3057"}`, ""];
  if (doc.language) {
    lines.push(`- \u8A00\u8A9E: ${doc.language}`);
  }
  if (doc.audioPath) {
    lines.push(`- \u97F3\u58F0: \`${doc.audioPath}\``);
  }
  lines.push("");
  for (const entry of doc.entries) {
    const timeTag = typeof entry.startSec === "number" ? ` (${entry.startSec.toFixed(1)}s${typeof entry.endSec === "number" ? ` - ${entry.endSec.toFixed(1)}s` : ""})` : "";
    lines.push(`### ${entry.id}.${timeTag}`);
    const surfaces = [];
    const glosses = [];
    for (const token of entry.tokens) {
      const glossVal = options.blankGloss ? "" : token.gloss;
      const { s, g } = padTokenPair(token.surface, glossVal);
      surfaces.push(s);
      glosses.push(g);
    }
    lines.push("```text");
    lines.push(surfaces.join("").trimEnd());
    lines.push(options.blankGloss ? "" : glosses.join("").trimEnd());
    lines.push(options.blankGloss ? "" : entry.translation);
    lines.push("```");
    if (entry.notes) {
      lines.push(`> \u30E1\u30E2: ${entry.notes}`);
    }
    lines.push("");
  }
  return lines.join("\n").trimEnd() + "\n";
}
function formatLatexSmallCaps(gloss) {
  return gloss.replace(/\b([0-9]*[A-Z]{2,}[0-9A-Z]*)\b/g, (_m, abbr) => {
    return `\\textsc{${abbr.toLowerCase()}}`;
  });
}
function exportToLatex(doc, style = "gb4e", options = {}) {
  const lines = [`% ${doc.title || "Interlinear Gloss"} (${style})`, ""];
  for (const entry of doc.entries) {
    const line1 = entry.tokens.map((t) => t.surface || "~").join(" ");
    const line2 = options.blankGloss ? "" : entry.tokens.map((t) => {
      const g = t.gloss || "~";
      return options.smallCaps ? formatLatexSmallCaps(g) : g;
    }).join(" ");
    const trans = options.blankGloss ? "" : entry.translation;
    if (style === "expex") {
      lines.push("\\ex");
      lines.push("\\begingl");
      lines.push(`\\gla ${line1} //`);
      lines.push(`\\glb ${line2} //`);
      lines.push(`\\glft \`${trans}' //`);
      lines.push("\\endgl");
      lines.push("\\xe");
    } else {
      lines.push("\\begin{exe}");
      lines.push(`  \\ex`);
      lines.push(`  \\gll ${line1} \\\\`);
      lines.push(`       ${line2} \\\\`);
      lines.push(`  \\glt \`${trans}'`);
      lines.push("\\end{exe}");
    }
    lines.push("");
  }
  return lines.join("\n").trimEnd() + "\n";
}
function escapePraatText(text) {
  return text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").replace(/"/g, '""');
}
function formatPraatNumber(value) {
  const rounded = Number(value.toFixed(6));
  return Object.is(rounded, -0) ? "0" : String(rounded);
}
function exportToTextGrid(doc, options = {}) {
  const validCandidates = [];
  const skippedReasons = [];
  const warnings = [];
  let skippedCount = 0;
  let adjustedCount = 0;
  for (const entry of doc.entries) {
    const startRaw = entry.startSec;
    const endRaw = entry.endSec;
    const hasStart = startRaw !== void 0 && startRaw !== null;
    const hasEnd = endRaw !== void 0 && endRaw !== null;
    if (!hasStart && !hasEnd) {
      skippedCount++;
      skippedReasons.push(`\u6587#${entry.id}: \u30BF\u30A4\u30E0\u30B9\u30BF\u30F3\u30D7\u672A\u8A2D\u5B9A`);
      continue;
    }
    if (typeof startRaw !== "number" || typeof endRaw !== "number" || !Number.isFinite(startRaw) || !Number.isFinite(endRaw)) {
      skippedCount++;
      skippedReasons.push(`\u6587#${entry.id}: \u30BF\u30A4\u30E0\u30B9\u30BF\u30F3\u30D7\u304C\u6570\u5024\u3067\u306F\u306A\u3044\u304B\u6B20\u843D\u3057\u3066\u3044\u307E\u3059`);
      continue;
    }
    if (startRaw < 0 || endRaw < 0) {
      skippedCount++;
      skippedReasons.push(`\u6587#${entry.id}: \u8CA0\u306E\u30BF\u30A4\u30E0\u30B9\u30BF\u30F3\u30D7 (${startRaw}s - ${endRaw}s)`);
      continue;
    }
    if (startRaw >= endRaw) {
      skippedCount++;
      skippedReasons.push(`\u6587#${entry.id}: \u958B\u59CB\u6642\u523B\u304C\u7D42\u4E86\u6642\u523B\u4EE5\u4E0A (${startRaw}s >= ${endRaw}s)`);
      continue;
    }
    validCandidates.push({ entry, start: startRaw, end: endRaw });
  }
  if (validCandidates.length === 0) {
    warnings.push("\u6709\u52B9\u306A\u30BF\u30A4\u30E0\u30B9\u30BF\u30F3\u30D7\u304C\u8A2D\u5B9A\u3055\u308C\u305F\u6587\u304C\u306A\u3044\u305F\u3081\u3001TextGrid\u3092\u51FA\u529B\u3067\u304D\u307E\u305B\u3093\u3002");
    return {
      text: "",
      exportedCount: 0,
      skippedCount,
      skippedReasons,
      adjustedCount: 0,
      warnings,
      xmin: 0,
      xmax: 0,
      tiers: []
    };
  }
  validCandidates.sort((a, b) => a.start - b.start || a.end - b.end);
  const segments = [];
  let prevEnd = 0;
  for (const seg of validCandidates) {
    let start = seg.start;
    const end = seg.end;
    if (segments.length > 0 && start < prevEnd) {
      if (end <= prevEnd) {
        skippedCount++;
        const reason = `\u6587#${seg.entry.id}: \u524D\u306E\u533A\u9593\u3068\u5B8C\u5168\u306B\u91CD\u8907\u3057\u3066\u3044\u308B\u305F\u3081\u9664\u5916 (${start}s - ${end}s)`;
        skippedReasons.push(reason);
        warnings.push(reason);
        continue;
      }
      adjustedCount++;
      warnings.push(
        `\u6587#${seg.entry.id}: \u524D\u306E\u533A\u9593\u3068\u91CD\u8907\u3057\u3066\u3044\u308B\u305F\u3081\u958B\u59CB\u6642\u523B\u3092 ${formatPraatNumber(start)}s \u2192 ${formatPraatNumber(prevEnd)}s \u306B\u8ABF\u6574\u3057\u307E\u3057\u305F`
      );
      start = prevEnd;
    }
    segments.push({ entry: seg.entry, start, end });
    prevEnd = end;
  }
  if (skippedCount > 0) {
    warnings.unshift(`\u30BF\u30A4\u30E0\u30B9\u30BF\u30F3\u30D7\u672A\u8A2D\u5B9A\u307E\u305F\u306F\u4E0D\u6B63\u306E\u305F\u3081 ${skippedCount} \u4EF6\u306E\u6587\u3092\u9664\u5916\u3057\u307E\u3057\u305F\u3002`);
  }
  const xmin = 0;
  const lastEnd = segments[segments.length - 1].end;
  const hasValidDuration = typeof options.audioDuration === "number" && Number.isFinite(options.audioDuration) && options.audioDuration > 0;
  const xmax = hasValidDuration ? Math.max(options.audioDuration, lastEnd) : lastEnd;
  const hasNotes = segments.some((s) => (s.entry.notes ?? "").trim().length > 0);
  const tierDefs = [
    {
      name: "source",
      getText: (e) => e.tokens.map((t) => t.surface).join(" ").trim()
    },
    {
      name: "gloss",
      getText: (e) => options.blankGloss ? "" : e.tokens.map((t) => t.gloss).join(" ").trim()
    },
    {
      name: "translation",
      getText: (e) => options.blankGloss ? "" : (e.translation ?? "").trim()
    }
  ];
  if (hasNotes) {
    tierDefs.push({
      name: "notes",
      getText: (e) => (e.notes ?? "").trim()
    });
  }
  const lines = [
    'File type = "ooTextFile"',
    'Object class = "TextGrid"',
    "",
    `xmin = ${formatPraatNumber(xmin)}`,
    `xmax = ${formatPraatNumber(xmax)}`,
    "tiers? <exists>",
    `size = ${tierDefs.length}`,
    "item []:"
  ];
  tierDefs.forEach((tier, tierIdx) => {
    const intervals = [];
    let cursor = xmin;
    for (const seg of segments) {
      if (seg.start > cursor) {
        intervals.push({ xmin: cursor, xmax: seg.start, text: "" });
      }
      intervals.push({
        xmin: seg.start,
        xmax: seg.end,
        text: tier.getText(seg.entry)
      });
      cursor = seg.end;
    }
    if (xmax > cursor) {
      intervals.push({ xmin: cursor, xmax, text: "" });
    }
    lines.push(`    item [${tierIdx + 1}]:`);
    lines.push('        class = "IntervalTier"');
    lines.push(`        name = "${escapePraatText(tier.name)}"`);
    lines.push(`        xmin = ${formatPraatNumber(xmin)}`);
    lines.push(`        xmax = ${formatPraatNumber(xmax)}`);
    lines.push(`        intervals: size = ${intervals.length}`);
    intervals.forEach((iv, ivIdx) => {
      lines.push(`        intervals [${ivIdx + 1}]:`);
      lines.push(`            xmin = ${formatPraatNumber(iv.xmin)}`);
      lines.push(`            xmax = ${formatPraatNumber(iv.xmax)}`);
      lines.push(`            text = "${escapePraatText(iv.text)}"`);
    });
  });
  return {
    text: lines.join("\n") + "\n",
    exportedCount: segments.length,
    skippedCount,
    skippedReasons,
    adjustedCount,
    warnings,
    xmin,
    xmax,
    tiers: tierDefs.map((t) => t.name)
  };
}

// src/lgrRules.ts
var LGR_ABBREVIATIONS = [
  { abbr: "1SG", en: "1st person singular", ja: "1\u4EBA\u79F0\u5358\u6570" },
  { abbr: "2SG", en: "2nd person singular", ja: "2\u4EBA\u79F0\u5358\u6570" },
  { abbr: "3SG", en: "3rd person singular", ja: "3\u4EBA\u79F0\u5358\u6570" },
  { abbr: "1PL", en: "1st person plural", ja: "1\u4EBA\u79F0\u8907\u6570" },
  { abbr: "2PL", en: "2nd person plural", ja: "2\u4EBA\u79F0\u8907\u6570" },
  { abbr: "3PL", en: "3rd person plural", ja: "3\u4EBA\u79F0\u8907\u6570" },
  { abbr: "A", en: "agent-like argument of transitive verb", ja: "\u4ED6\u52D5\u8A5E\u306E\u52D5\u4F5C\u4E3B\u9805" },
  { abbr: "ABL", en: "ablative", ja: "\u596A\u683C" },
  { abbr: "ABS", en: "absolutive", ja: "\u7D76\u5BFE\u683C" },
  { abbr: "ACC", en: "accusative", ja: "\u5BFE\u683C" },
  { abbr: "ADJ", en: "adjective", ja: "\u5F62\u5BB9\u8A5E" },
  { abbr: "ADV", en: "adverb(ial)", ja: "\u526F\u8A5E" },
  { abbr: "AGR", en: "agreement", ja: "\u4E00\u81F4" },
  { abbr: "ALL", en: "allative", ja: "\u5411\u683C" },
  { abbr: "ANTIP", en: "antipassive", ja: "\u9006\u53D7\u52D5\u614B" },
  { abbr: "APPL", en: "applicative", ja: "\u9069\u7528\u614B" },
  { abbr: "ART", en: "article", ja: "\u51A0\u8A5E" },
  { abbr: "AUX", en: "auxiliary", ja: "\u52A9\u52D5\u8A5E" },
  { abbr: "BEN", en: "benefactive", ja: "\u53D7\u76CA\u683C" },
  { abbr: "CAUS", en: "causative", ja: "\u4F7F\u5F79" },
  { abbr: "CLF", en: "classifier", ja: "\u985E\u5225\u8A5E" },
  { abbr: "COM", en: "comitative", ja: "\u5171\u683C" },
  { abbr: "COMP", en: "complementizer", ja: "\u88DC\u6587\u6A19\u8B58" },
  { abbr: "COMPL", en: "completive", ja: "\u5B8C\u4E86\u76F8" },
  { abbr: "COND", en: "conditional", ja: "\u6761\u4EF6\u6CD5" },
  { abbr: "COP", en: "copula", ja: "\u30B3\u30D4\u30E5\u30E9" },
  { abbr: "CVB", en: "converb", ja: "\u526F\u52D5\u8A5E" },
  { abbr: "DAT", en: "dative", ja: "\u4E0E\u683C" },
  { abbr: "DECL", en: "declarative", ja: "\u5E73\u53D9\u6587" },
  { abbr: "DEF", en: "definite", ja: "\u5B9A" },
  { abbr: "DEM", en: "demonstrative", ja: "\u6307\u793A\u8A5E" },
  { abbr: "DET", en: "determiner", ja: "\u9650\u5B9A\u8A5E" },
  { abbr: "DIST", en: "distal", ja: "\u9060\u79F0" },
  { abbr: "DISTR", en: "distributive", ja: "\u914D\u5206" },
  { abbr: "DU", en: "dual", ja: "\u53CC\u6570" },
  { abbr: "DUR", en: "durative", ja: "\u7D99\u7D9A\u76F8" },
  { abbr: "ERG", en: "ergative", ja: "\u80FD\u683C" },
  { abbr: "EXCL", en: "exclusive", ja: "\u9664\u5916" },
  { abbr: "F", en: "feminine", ja: "\u5973\u6027" },
  { abbr: "FOC", en: "focus", ja: "\u7126\u70B9" },
  { abbr: "FUT", en: "future", ja: "\u672A\u6765" },
  { abbr: "GEN", en: "genitive", ja: "\u5C5E\u683C" },
  { abbr: "IMP", en: "imperative", ja: "\u547D\u4EE4\u6CD5" },
  { abbr: "INCL", en: "inclusive", ja: "\u5305\u542B" },
  { abbr: "IND", en: "indicative", ja: "\u76F4\u8AAC\u6CD5" },
  { abbr: "INDF", en: "indefinite", ja: "\u4E0D\u5B9A" },
  { abbr: "INF", en: "infinitive", ja: "\u4E0D\u5B9A\u8A5E" },
  { abbr: "INS", en: "instrumental", ja: "\u5177\u683C" },
  { abbr: "INTR", en: "intransitive", ja: "\u81EA\u52D5\u8A5E" },
  { abbr: "IPFV", en: "imperfective", ja: "\u4E0D\u5B8C\u7D50\u76F8" },
  { abbr: "IRR", en: "irrealis", ja: "\u975E\u73FE\u5B9F\u6CD5" },
  { abbr: "LOC", en: "locative", ja: "\u51E6\u683C" },
  { abbr: "M", en: "masculine", ja: "\u7537\u6027" },
  { abbr: "N", en: "neuter", ja: "\u4E2D\u6027" },
  { abbr: "NEG", en: "negation, negative", ja: "\u5426\u5B9A" },
  { abbr: "NMLZ", en: "nominalizer", ja: "\u540D\u8A5E\u5316" },
  { abbr: "NOM", en: "nominative", ja: "\u4E3B\u683C" },
  { abbr: "OBJ", en: "object", ja: "\u76EE\u7684\u8A9E" },
  { abbr: "OBL", en: "oblique", ja: "\u659C\u683C" },
  { abbr: "P", en: "patient-like argument of transitive verb", ja: "\u4ED6\u52D5\u8A5E\u306E\u88AB\u52D5\u8005\u9805" },
  { abbr: "PASS", en: "passive", ja: "\u53D7\u52D5\u614B" },
  { abbr: "PFV", en: "perfective", ja: "\u5B8C\u7D50\u76F8" },
  { abbr: "PL", en: "plural", ja: "\u8907\u6570" },
  { abbr: "POSS", en: "possessive", ja: "\u6240\u6709" },
  { abbr: "PRED", en: "predicative", ja: "\u8FF0\u8A9E\u7684" },
  { abbr: "PRF", en: "perfect", ja: "\u5B8C\u4E86" },
  { abbr: "PRS", en: "present", ja: "\u73FE\u5728" },
  { abbr: "PROG", en: "progressive", ja: "\u9032\u884C\u76F8" },
  { abbr: "PROH", en: "prohibitive", ja: "\u7981\u6B62" },
  { abbr: "PROX", en: "proximal", ja: "\u8FD1\u79F0" },
  { abbr: "PST", en: "past", ja: "\u904E\u53BB" },
  { abbr: "PTCP", en: "participle", ja: "\u5206\u8A5E" },
  { abbr: "PURP", en: "purposive", ja: "\u76EE\u7684" },
  { abbr: "Q", en: "question marker", ja: "\u7591\u554F\u6A19\u8B58" },
  { abbr: "QUOT", en: "quotative", ja: "\u5F15\u7528" },
  { abbr: "RECP", en: "reciprocal", ja: "\u76F8\u4E92" },
  { abbr: "REFL", en: "reflexive", ja: "\u518D\u5E30" },
  { abbr: "REL", en: "relative", ja: "\u95A2\u4FC2\u6A19\u8B58" },
  { abbr: "RES", en: "resultative", ja: "\u7D50\u679C\u76F8" },
  { abbr: "S", en: "single argument of intransitive verb", ja: "\u81EA\u52D5\u8A5E\u306E\u5358\u4E00\u9805" },
  { abbr: "SBJ", en: "subject", ja: "\u4E3B\u8A9E" },
  { abbr: "SBJV", en: "subjunctive", ja: "\u63A5\u7D9A\u6CD5" },
  { abbr: "SG", en: "singular", ja: "\u5358\u6570" },
  { abbr: "TOP", en: "topic", ja: "\u4E3B\u984C" },
  { abbr: "TR", en: "transitive", ja: "\u4ED6\u52D5\u8A5E" },
  { abbr: "VOC", en: "vocative", ja: "\u547C\u683C" }
];
function countChar(str, ch) {
  let count = 0;
  for (let i = 0; i < str.length; i++) {
    if (str[i] === ch) {
      count++;
    }
  }
  return count;
}
function validateTokenLgr(surface, gloss) {
  const issues = [];
  const s = surface.trim();
  const g = gloss.trim();
  if (!s || !g) {
    return issues;
  }
  const boundaryChecks = [
    ["-", "\u63A5\u8F9E\u5883\u754C (-)"],
    ["=", "\u63A5\u8A9E\u5883\u754C (=)"],
    ["~", "\u91CD\u8907 (~)"]
  ];
  for (const [sym, label] of boundaryChecks) {
    const sc = countChar(s, sym);
    const gc = countChar(g, sym);
    if (sc !== gc) {
      issues.push({
        rule: "Rule 2 / 10",
        message: `${label} \u306E\u6570\u304C\u4E00\u81F4\u3057\u307E\u305B\u3093 (\u539F\u8A9E: ${sc}, \u30B0\u30ED\u30B9: ${gc})`
      });
    }
  }
  const sInfix = (s.match(/<[^>]+>/g) ?? []).length;
  const gInfix = (g.match(/<[^>]+>/g) ?? []).length;
  if (sInfix !== gInfix) {
    issues.push({
      rule: "Rule 9",
      message: `\u63A5\u4E2D\u8F9E (<...>) \u306E\u6570\u304C\u4E00\u81F4\u3057\u307E\u305B\u3093 (\u539F\u8A9E: ${sInfix}, \u30B0\u30ED\u30B9: ${gInfix})`
    });
  }
  if (/\b[123]\.(SG|PL|DU|NSG)\b/.test(g)) {
    issues.push({
      rule: "Rule 5",
      message: "\u4EBA\u79F0\u3068\u6570\u306E\u9593\u306B\u306F\u30D4\u30EA\u30AA\u30C9\u3092\u5165\u308C\u307E\u305B\u3093 (\u4F8B: 1.SG \u2192 1SG)"
    });
  }
  return issues;
}
export {
  LGR_ABBREVIATIONS,
  convertAsciiToIpa,
  createEmptyDocument,
  exportToLatex,
  exportToMarkdown,
  exportToTextGrid,
  exportToWordText,
  formatLatexSmallCaps,
  getDisplayWidth,
  parseGlossDocument,
  tokenizeSource,
  validateTokenLgr
};
