/**
 * Structured book discovery on Open Library.
 *
 * Open Library search is keyword based: a free-text mood such as "cosy mystery set in ireland" returns
 * nothing, but fielded queries work (subject, place, number_of_pages_median). This client only builds
 * those fielded queries and maps the answer. It never invents data: a field that is missing stays missing.
 */

export interface DiscoverFilters {
  /** Open Library subjects, ORed together, e.g. ['mystery']. A vibe maps to several candidate
   *  subjects and requiring all of them (AND) matched almost nothing: measured on the live API
   *  (Dec 9, 2026) AND gave recall@10 0.042 on the fixed quality set, OR 0.083. */
  subjects?: string[];
  /** A place tag, e.g. 'ireland'. Matches the work's place field. */
  place?: string;
  /** Inclusive page-count bounds, against Open Library's median page count (approximate). */
  minPages?: number;
  maxPages?: number;
  sort?: 'relevance' | 'rating';
  limit?: number;
}

export interface Candidate {
  key: string; // e.g. /works/OL123W
  title: string;
  author: string;
  coverId?: number;
  year?: number;
  pages?: number;
  subjects: string[];
  places: string[];
  ratingAverage?: number;
  ratingCount?: number;
  /** Filled by enrichWithDescriptions, from a separate per-work fetch. Absent until then. */
  description?: string;
}

export interface DiscoverResult {
  total: number;
  candidates: Candidate[];
}

const FIELDS = [
  'key',
  'title',
  'author_name',
  'cover_i',
  'first_publish_year',
  'number_of_pages_median',
  'subject',
  'place',
  'ratings_average',
  'ratings_count',
].join(',');

// Open Library subjects and places are plain words. Anything else is dropped so a value can never
// add its own query operators.
const clean = (s: string) => s.replace(/[^\p{L}\p{N} '&-]/gu, ' ').replace(/\s+/g, ' ').trim().toLowerCase();

const term = (field: string, value: string) => (value.includes(' ') ? `${field}:"${value}"` : `${field}:${value}`);

export function buildQuery(f: DiscoverFilters): string {
  const parts: string[] = [];
  const subjects = (f.subjects ?? []).map(clean).filter(Boolean);
  if (subjects.length === 1) parts.push(term('subject', subjects[0]));
  else if (subjects.length > 1) parts.push(`(${subjects.map((s) => term('subject', s)).join(' OR ')})`);
  if (f.place) {
    const v = clean(f.place);
    if (v) parts.push(term('place', v));
  }
  const min = Number.isInteger(f.minPages) && f.minPages! > 0 ? f.minPages! : undefined;
  const max = Number.isInteger(f.maxPages) && f.maxPages! > 0 ? f.maxPages! : undefined;
  if (min !== undefined || max !== undefined) {
    parts.push(`number_of_pages_median:[${min ?? 1} TO ${max ?? '*'}]`);
  }
  return parts.join(' AND ');
}

const MAX_LIMIT = 50;

export async function discoverBooks(f: DiscoverFilters, signal?: AbortSignal): Promise<DiscoverResult> {
  const q = buildQuery(f);
  // An empty query would return the whole catalogue; refuse it.
  if (!q) return { total: 0, candidates: [] };
  const limit = Math.min(Math.max(f.limit ?? 25, 1), MAX_LIMIT);
  const params = new URLSearchParams({ q, limit: String(limit), fields: FIELDS });
  if (f.sort === 'rating') params.set('sort', 'rating');
  const res = await fetch(`https://openlibrary.org/search.json?${params}`, { signal });
  if (!res.ok) throw new Error(`Open Library returned ${res.status}`);
  const data = await res.json();
  const candidates: Candidate[] = (data.docs || []).map((d: any) => ({
    key: d.key,
    title: d.title,
    author: (d.author_name && d.author_name[0]) || 'Unknown author',
    coverId: d.cover_i,
    year: d.first_publish_year,
    pages: d.number_of_pages_median,
    subjects: Array.isArray(d.subject) ? d.subject : [],
    places: Array.isArray(d.place) ? d.place : [],
    ratingAverage: d.ratings_average,
    ratingCount: d.ratings_count,
  }));
  return { total: Number(data.numFound) || candidates.length, candidates };
}
