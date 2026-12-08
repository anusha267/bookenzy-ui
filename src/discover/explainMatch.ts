/**
 * Grounded "why this matches" explanations.
 *
 * Every reason traces to something we know: the candidate's own tags, place or page count from
 * Open Library, a rule that fired in the vibe mapper, or a score we computed. Nothing here
 * invents a match: a mood reason appears only when the book is actually tagged with the mapped
 * subject, a length reason only when the known page count fits, and so on. When nothing is
 * grounded, the list is empty and the UI shows no explanation.
 */

import type { Candidate } from './openLibraryDiscover';
import type { VibeMapping } from './vibeToFilters';

export interface ExplainInput {
  mapping: VibeMapping;
  candidate: Candidate;
  /** Cosine similarity from the re-ranker, -1..1, when it ran. */
  semantic?: number;
}

export interface MatchExplanation {
  reasons: string[];
}

const norm = (s: string) => s.toLowerCase().trim();

/** The candidate's tags, normalised once for comparison. */
const normaliseTags = (tags: string[]) => tags.map(norm);

export function explainMatch({ mapping, candidate, semantic }: ExplainInput): MatchExplanation {
  const reasons: string[] = [];
  const candidateSubjects = normaliseTags(candidate.subjects);
  const candidatePlaces = normaliseTags(candidate.places);

  // Mood: only when the mapped subject is actually on the book.
  for (const mood of mapping.details.moods) {
    const hit = mood.subjects.find((s) => candidateSubjects.includes(norm(s)));
    if (hit) {
      reasons.push(`Matches your '${mood.keyword}' mood: tagged '${hit}' on Open Library.`);
    }
  }

  // Setting: only when the book lists the place.
  if (mapping.details.setting) {
    const wanted = norm(mapping.details.setting);
    const hit = candidate.places.find((p) => {
      const n = norm(p);
      return n === wanted || n.includes(wanted) || wanted.includes(n);
    });
    if (hit) reasons.push(`Set in ${hit}, as you asked.`);
  }

  // Length: only when the page count is known and fits the rule that fired.
  const length = mapping.details.length;
  if (length && Number.isInteger(candidate.pages) && candidate.pages! > 0) {
    const pages = candidate.pages!;
    const fits =
      (length.minPages === undefined || pages >= length.minPages) &&
      (length.maxPages === undefined || pages <= length.maxPages);
    if (fits) {
      reasons.push(`About ${pages} pages: fits your '${length.keyword}'. Page counts are approximate.`);
    }
  }

  // Rating: the book's own Open Library numbers.
  if (typeof candidate.ratingAverage === 'number' && candidate.ratingAverage > 0) {
    const score = candidate.ratingAverage.toFixed(1);
    const count = candidate.ratingCount ?? 0;
    reasons.push(
      count > 0 ? `Rated ${score}/5 by ${count} ${count === 1 ? 'reader' : 'readers'} on Open Library.` : `Rated ${score}/5 on Open Library.`,
    );
  }

  // Semantic: the score we computed, labelled as a score, never as a fact about the book.
  if (typeof semantic === 'number' && Number.isFinite(semantic)) {
    const pct = Math.round(Math.max(0, Math.min(1, semantic)) * 100);
    reasons.push(`Semantic match score ${pct}%: how closely the book's text matches your description, by our model.`);
  }

  return { reasons };
}
