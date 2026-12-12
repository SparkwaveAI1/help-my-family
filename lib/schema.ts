import { z } from "zod";

export const Fact = z.object({
  value: z.string().nullable(), // null when the sources don't say
  status: z.enum(["verified", "needs_confirmation"]),
  source_id: z.string().nullable(), // e.g. "s3"
});

export const Category = z.enum([
  "activities",
  "arts_music",
  "sports_recreation",
  "education",
  "free_affordable",
  "childcare",
  "development_social",
  "financial_community",
  "parent_support",
]);

export const Recommendation = z.object({
  name: z.string(), // organization or program
  category: Category,
  description: z.string(),
  why_it_matches: z.string(), // tied to what the parent said
  location: Fact,
  town: z.string().nullable(), // town of the program; null if county-wide, statewide or online
  cost: Fact,
  financial_aid: Fact, // value = short note when the source says aid is offered; null = "Not listed"
  ages: Fact,
  dates_deadlines: Fact,
  eligibility: Fact,
  contact: z.object({ phone: Fact, email: Fact, website: Fact }),
  source_ids: z.array(z.string()).min(1),
  next_action: z.string(), // one concrete step, e.g. "Register online by Jan 9"
  match_score: z.number().min(0).max(1),
});

export const SearchResult = z.object({
  needs_summary: z.string(), // no names, no health details repeated back
  recommendations: z.array(Recommendation).max(8),
  gaps: z.array(z.string()), // needs with no good source found
  disclaimer: z.string(), // "Details change; confirm with each program."
});

// Output of the "understand" step.
export const NeedsProfile = z.object({
  town: z.string().nullable(), // the family's town or city
  county: z.string().nullable(),
  needs_summary: z.string(), // plain summary, no names, no health details repeated back
  categories: z.array(Category),
  children_ages: z.array(z.string()),
  specific_activities: z.array(z.string()), // specific activities named, e.g. "soccer", "swim", "robotics"
  budget: z.string().nullable(),
  schedule: z.string().nullable(),
  transport: z.string().nullable(),
  language: z.string().nullable(),
  urgency: z.string().nullable(),
  queries: z.array(z.string()), // 4 to 6 narrow search queries
});

export type Fact = z.infer<typeof Fact>;
export type Category = z.infer<typeof Category>;
export type Recommendation = z.infer<typeof Recommendation>;
export type SearchResult = z.infer<typeof SearchResult>;
export type NeedsProfile = z.infer<typeof NeedsProfile>;

export type Source = {
  id: string; // s1, s2...
  url: string;
  title: string;
  content: string;
  score: number;
  official: boolean;
  extracted: boolean;
};
