/**
 * Rule-based mapping from a reader's vibe (mood, setting, length) to structured DiscoverFilters.
 *
 * Every rule in here is our own editorial choice, not data from Open Library. Each mapping that
 * fires produces a human-readable entry in `assumptions` so the UI can label it, e.g.
 * "Mood 'cosy' -> subject 'cozy mysteries': our own rule." A vibe with no rule is ignored and
 * labelled, never guessed silently.
 *
 * Every subject below was checked against the live Open Library search API (Dec 2, 2026) and
 * returns results, e.g. subject:"cozy mysteries" (292 works), subject:mystery (128,509 works).
 */

import type { DiscoverFilters } from './openLibraryDiscover';

export interface VibeInput {
  /** Free text, e.g. 'cosy, a bit spooky'. */
  mood?: string;
  /** Free text, e.g. 'in Ireland' or 'Tokyo'. */
  setting?: string;
  /** Free text, e.g. 'weekend read' or 'something long'. */
  length?: string;
}

export interface VibeMapping {
  filters: DiscoverFilters;
  /** One label per mapping that fired or was refused, safe to show to readers. */
  assumptions: string[];
  /** Structured record of what fired, so explanations never parse the labels above. */
  details: {
    /** Mood keywords that matched, each with the subjects its rule added. */
    moods: Array<{ keyword: string; subjects: string[] }>;
    /** The cleaned setting used as the place tag. */
    setting?: string;
    /** The length keyword that matched, with its page bounds. */
    length?: { keyword: string; minPages?: number; maxPages?: number };
  };
}

interface MoodRule {
  keywords: string[];
  subjects: string[];
}

interface LengthRule {
  keywords: string[];
  minPages?: number;
  maxPages?: number;
  note: string;
}

/** Our own rules. Keep the subjects to ones that return results on Open Library. */
export const MOOD_RULES: MoodRule[] = [
  { keywords: ['cosy', 'cozy', 'comforting'], subjects: ['cozy mysteries'] },
  { keywords: ['mysterious', 'whodunit', 'whodunnit', 'detective'], subjects: ['detective and mystery stories'] },
  { keywords: ['tense', 'suspenseful', 'gripping', 'thrilling'], subjects: ['suspense fiction'] },
  { keywords: ['thriller'], subjects: ['thrillers'] },
  { keywords: ['scary', 'spooky', 'horror', 'creepy'], subjects: ['horror'] },
  { keywords: ['gothic'], subjects: ['gothic fiction'] },
  { keywords: ['ghost', 'ghostly', 'haunted'], subjects: ['ghost stories'] },
  { keywords: ['funny', 'humorous', 'witty', 'hilarious'], subjects: ['humorous fiction'] },
  { keywords: ['romantic', 'romance', 'love'], subjects: ['love stories'] },
  { keywords: ['adventurous', 'adventure'], subjects: ['adventure stories'] },
  { keywords: ['magical', 'whimsical', 'enchanted'], subjects: ['magic'] },
  { keywords: ['fantasy', 'otherworldly'], subjects: ['fantasy'] },
  { keywords: ['sci-fi', 'scifi', 'science fiction', 'futuristic'], subjects: ['science fiction'] },
  { keywords: ['historical'], subjects: ['historical fiction'] },
  { keywords: ['dark', 'noir', 'gritty'], subjects: ['noir fiction'] },
  { keywords: ['heartfelt', 'heartwarming', 'warm'], subjects: ['domestic fiction'] },
  { keywords: ['coming of age', 'coming-of-age'], subjects: ['bildungsromans'] },
  { keywords: ['friendly', 'friendship'], subjects: ['friendship'] },
];

/** Page bounds are our own labelled rules against Open Library's approximate median page count. */
export const LENGTH_RULES: LengthRule[] = [
  { keywords: ['weekend read', 'weekend'], maxPages: 250, note: "a 'weekend read' means about 250 pages or fewer: our own rule." },
  { keywords: ['short', 'quick', 'novella'], maxPages: 250, note: "'short' means about 250 pages or fewer: our own rule." },
  { keywords: ['medium', 'moderate'], minPages: 251, maxPages: 500, note: "'medium' means 251 to 500 pages: our own rule." },
  { keywords: ['long', 'big', 'marathon', 'tome', 'chunky'], minPages: 501, note: "'long' means more than 500 pages: our own rule." },
];

/** Normalise free text to lowercase words so matching is case and punctuation insensitive. */
const normalise = (s: string) => ` ${s.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, ' ').replace(/\s+/g, ' ')} `;

const matchesKeyword = (text: string, keyword: string) => text.includes(` ${keyword} `) || text.includes(` ${keyword}-`) || text.includes(`-${keyword} `);

/** Strip lead-ins like 'set in' so 'set in Ireland' becomes the place 'Ireland'. */
const cleanSetting = (s: string) => {
  let v = s.trim();
  // (?=\s|$) keeps place names that start with a lead-in word, e.g. 'Innsbruck'.
  for (;;) {
    const next = v.replace(/^(?:set\s+)?(?:in|at|on|around)(?=\s|$)\s*/i, '').trim();
    if (next === v) return v;
    v = next;
  }
};

export function vibeToFilters(input: VibeInput): VibeMapping {
  const filters: DiscoverFilters = {};
  const assumptions: string[] = [];
  const details: VibeMapping['details'] = { moods: [] };

  const mood = (input.mood ?? '').trim();
  if (mood) {
    const text = normalise(mood);
    const subjects = new Set<string>();
    const matchedKeywords: string[] = [];
    for (const rule of MOOD_RULES) {
      const hit = rule.keywords.find((k) => matchesKeyword(text, k));
      if (hit) {
        matchedKeywords.push(hit);
        details.moods.push({ keyword: hit, subjects: rule.subjects });
        for (const s of rule.subjects) subjects.add(s);
      }
    }
    if (subjects.size > 0) {
      filters.subjects = [...subjects];
      assumptions.push(`Mood '${matchedKeywords.join("', '")}' -> ${filters.subjects.map((s) => `subject '${s}'`).join(', ')}: our own rule.`);
    } else {
      assumptions.push(`No rule for mood '${mood}', so it was ignored.`);
    }
  }

  const setting = cleanSetting(input.setting ?? '');
  if (setting) {
    filters.place = setting;
    details.setting = setting;
    assumptions.push(`Setting '${setting}' used as the place tag: matches the place field on Open Library, which is approximate.`);
  }

  const length = (input.length ?? '').trim();
  if (length) {
    const text = normalise(length);
    const rule = LENGTH_RULES.find((r) => r.keywords.some((k) => matchesKeyword(text, k)));
    if (rule) {
      if (rule.minPages !== undefined) filters.minPages = rule.minPages;
      if (rule.maxPages !== undefined) filters.maxPages = rule.maxPages;
      const keyword = rule.keywords.find((k) => matchesKeyword(text, k))!;
      details.length = { keyword, minPages: rule.minPages, maxPages: rule.maxPages };
      assumptions.push(`Length: ${rule.note} Page counts are medians across editions, so they are approximate.`);
    } else {
      assumptions.push(`No rule for length '${length}', so it was ignored.`);
    }
  }

  return { filters, assumptions, details };
}
