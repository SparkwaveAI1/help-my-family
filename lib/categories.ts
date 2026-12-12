import type { Category } from "@/lib/schema";

// Chip colors from docs/design.md (DoGoodNow cause colors).
export const CATEGORY_META: Record<
  Category,
  { label: string; emoji: string; color: string; bg: string }
> = {
  activities: { label: "Activities", emoji: "🎨", color: "#f59e0b", bg: "#fef3c7" },
  arts_music: { label: "Arts and music", emoji: "🎵", color: "#b45309", bg: "#fef3c7" },
  sports_recreation: { label: "Sports and recreation", emoji: "⚽", color: "#22c55e", bg: "#dcfce7" },
  education: { label: "Education", emoji: "📚", color: "#0ea5e9", bg: "#e0f2fe" },
  free_affordable: { label: "Free and affordable", emoji: "🎟️", color: "#8b5cf6", bg: "#ede9fe" },
  childcare: { label: "Childcare", emoji: "🧸", color: "#fb923c", bg: "#ffedd5" },
  development_social: { label: "Development and social", emoji: "🌱", color: "#d946ef", bg: "#fae8ff" },
  financial_community: { label: "Financial and community help", emoji: "🤝", color: "#ef4444", bg: "#fee2e2" },
  parent_support: { label: "Parent support", emoji: "💬", color: "#2563eb", bg: "#e0f2fe" },
};

// "What we can help with" tiles. Clicking one fills the textarea with `starter`.
export const HELP_TILES: {
  category: Category;
  title: string;
  example: string;
  starter: string;
}[] = [
  {
    category: "activities",
    title: "Activities and fun",
    example: "Free things to do this weekend",
    starter: "Free things to do this weekend with my kids, ages 4 and 8.",
  },
  {
    category: "sports_recreation",
    title: "Sports",
    example: "Affordable soccer or swim for ages 6 to 10",
    starter: "Affordable soccer or swim lessons for my kids, ages 6 to 10, on weekends.",
  },
  {
    category: "arts_music",
    title: "Arts and music",
    example: "Low-cost art or music classes",
    starter: "Low-cost art or music classes for my 9-year-old.",
  },
  {
    category: "education",
    title: "Learning and STEM",
    example: "Tutoring, STEM clubs, library programs",
    starter: "Free or cheap tutoring, STEM clubs or library programs for my 12-year-old.",
  },
  {
    category: "childcare",
    title: "Childcare",
    example: "After-school care near work",
    starter: "Affordable after-school care near my work for my 8-year-old.",
  },
  {
    category: "development_social",
    title: "Development and support",
    example: "Speech, play groups, early intervention",
    starter:
      "My 2-year-old isn't talking much yet. Where can we find speech help, play groups or early intervention?",
  },
  {
    category: "financial_community",
    title: "Money and food help",
    example: "Food, utility or child care assistance",
    starter: "Money is tight. We need help with food, utility bills or paying for child care.",
  },
  {
    category: "parent_support",
    title: "Parent support",
    example: "Parenting classes and support groups",
    starter: "I'd like parenting classes or a support group for parents of young kids.",
  },
];
