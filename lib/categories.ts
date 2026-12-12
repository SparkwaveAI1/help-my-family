import type { Category } from "@/lib/schema";

// Chip colors from docs/design.md.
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
    starter: "We live in Cary and want free or cheap things to do on weekends with our kids, ages 4 and 8. We can spend about $20 a weekend. Outdoor activities, library events and community events are all good.",
  },
  {
    category: "sports_recreation",
    title: "Sports",
    example: "Affordable soccer or swim for ages 6 to 10",
    starter: "Our kids are 7 and 10 and want to try soccer and swim lessons in Cary. We can spend up to about $100 a season per child, and financial help would be great. Weekends work best.",
  },
  {
    category: "arts_music",
    title: "Arts and music",
    example: "Low-cost art or music classes",
    starter: "My 9-year-old loves drawing and wants to try art or music classes in Cary. We can spend about $60 a month. Weekday afternoons or Saturdays work best, and a free trial class would help.",
  },
  {
    category: "education",
    title: "Learning and STEM",
    example: "Tutoring, STEM clubs, library programs",
    starter: "My 12-year-old likes coding and robotics. We're looking for free or low-cost STEM clubs, library programs or tutoring in Cary, under $50 a month, after school or on weekends.",
  },
  {
    category: "childcare",
    title: "Childcare",
    example: "After-school care near work",
    starter: "I work until 5:30 in Cary and need affordable after-school care for my 8-year-old, ideally under $150 a week. Help paying for care would be great.",
  },
  {
    category: "development_social",
    title: "Development and support",
    example: "Speech, play groups, early intervention",
    starter: "My son is 2 and a half and isn't talking much yet. We live in Cary and want to know about speech help, early intervention and toddler play groups, ideally free or low cost.",
  },
  {
    category: "financial_community",
    title: "Money and food help",
    example: "Food, utility or child care assistance",
    starter: "Money is tight since I lost my job. We live in Cary with two kids, ages 3 and 9, and need help with groceries, utility bills and paying for child care.",
  },
  {
    category: "parent_support",
    title: "Parent support",
    example: "Parenting classes and support groups",
    starter: "We're new to Cary with a toddler and a 6-year-old. I'd like parenting classes or a support group for parents, free or under $30, in the evenings or on weekends.",
  },
];
