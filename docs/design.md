## Visual design matching DoGoodNow

The values below were read from the DoGoodNow repo (app/globals.css, layout, button, logo, card and homepage files) and the live homepage text; anything marked *inferred* is a suggestion for Help My Family. Nothing in the DoGoodNow repo or site was changed.

### What DoGoodNow looks like (read from the repo)

- **Page:** warm vertical gradient from cream #fefbf6 to mint #f7faf7, fixed behind everything.
- **Type:** Poppins for headings (weights 400 to 800, headings at extrabold 800, tight tracking), Inter for body text. Hero headline is `text-5xl md:text-7xl font-extrabold tracking-tight`.
- **Text colors:** ink #0f172a, soft #475569, muted #6b7280.
- **Logo:** a text wordmark, no image. "DoGood" in brand green #22c55e and "Now" in brand blue #2563eb, Poppins extrabold, letter spacing -0.02em.
- **Hero accent:** one gradient word and the main call-to-action button use `from-purple-500 via-pink-500 to-orange-500`, with a pink glow shadow.
- **Buttons:** pills (`rounded-full`), Poppins bold. Primary is ink background with white text; secondary is white with a gray border; there's also a yellow (#fcd34d) variant. Focus ring is brand blue.
- **Cards:** white or cream, `rounded-2xl`, a thin ring or border, soft shadow that grows on hover, padding 20 to 28px. Card titles are Poppins extrabold 18px.
- **Chips:** small rounded-full pills with a soft tinted background, colored text and an emoji icon (for example 📚 Education in sky blue on pale blue).
- **Header:** sticky, 64 to 72px tall, translucent cream with blur, nav links 13px semibold soft gray.
- **Tone:** warm, upbeat, community-minded, direct ("Make an Impact Today", "Show up. Help out.", "A place where good people and good causes find each other.").

### Paste into app/globals.css (read from the repo, plus two inferred status colors)

```css
@import 'tailwindcss';

@theme {
  --color-brand-green: #22c55e;
  --color-brand-blue: #2563eb;
  --color-brand-orange: #f97316;
  --color-brand-coral: #f43f5e;
  --color-ink: #0f172a;
  --color-ink-soft: #475569;
  --color-ink-muted: #6b7280;
  --color-surface-warm: #fefbf6;
  --color-surface-cool: #f7faf7;
  --color-surface-card: #ffffff;
  --color-line: #e5e7eb;
  --color-line-soft: #f3f4f6;
  --color-accent-yellow: #fcd34d;
  --color-accent-cream: #fef3c7;
  /* inferred: fact status badges */
  --color-verified: #15803d;
  --color-verified-soft: #dcfce7;
  --color-confirm: #b45309;
  --color-confirm-soft: #fef3c7;
  --font-display: var(--font-poppins), ui-sans-serif, system-ui, sans-serif;
  --font-sans: var(--font-inter), ui-sans-serif, system-ui, sans-serif;
  --radius-card: 14px;
  --radius-card-lg: 18px;
  --shadow-card: 0 1px 2px rgba(0, 0, 0, 0.03);
  --shadow-card-hover: 0 4px 12px rgba(0, 0, 0, 0.08);
  --shadow-elevated: 0 8px 24px rgba(15, 23, 42, 0.12);
}

body {
  background: linear-gradient(180deg, var(--color-surface-warm) 0%, var(--color-surface-cool) 100%) no-repeat fixed;
  color: var(--color-ink);
  font-family: var(--font-sans);
}
```

### Component notes for Help My Family

- **Wordmark** (*inferred*): "HelpMy" in brand green and "Family" in brand blue, same style as the DoGoodNow wordmark, with a small "a DoGoodNow companion" line in ink-muted under it.
- **Hero** (*inferred copy*): "Find help for your family, **today**" with "today" in the purple-pink-orange gradient; one sentence under it in ink-soft.
- **Search form:** white `rounded-2xl` card with a ring; location input, a textarea, and the gradient pill button "Find resources". A note under the textarea: "Please don't include names. We don't save what you type."
- **Result card:** same card style as DoGoodNow's opportunity cards: category chip, name as a Poppins extrabold title, "Why it fits" line, a small facts grid (cost, ages, dates, eligibility, location, contact), then a pill button for the next action and source links.
- **Fact badges** (*inferred*): green pill "Verified" (verified on verified-soft) and amber pill "Confirm first" (confirm on confirm-soft) beside each fact.
- **Category chips** (*inferred mapping onto DoGoodNow's cause colors*):

| Category | Color from DoGoodNow | Emoji |
| --- | --- | --- |
| Activities | arts #f59e0b on #fef3c7 | 🎨 |
| Arts and music | #b45309 on #fef3c7 | 🎵 |
| Sports and recreation | environment #22c55e on #dcfce7 | ⚽ |
| Education | education #0ea5e9 on #e0f2fe | 📚 |
| Free and affordable | community #8b5cf6 on #ede9fe | 🎟️ |
| Childcare | animals #fb923c on #ffedd5 | 🧸 |
| Development and social | health #d946ef on #fae8ff | 🌱 |
| Financial and community help | hunger #ef4444 on #fee2e2 | 🤝 |
| Parent support | brand blue #2563eb on #e0f2fe | 💬 |

- **Loading state:** cream card with the three stage messages and a soft pulse; no spinners alone.
- **Mobile:** single column under 768px, sticky header shrinks to 64px, buttons full width.
