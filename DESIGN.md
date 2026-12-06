# Beruang design notes

Mode: **Operate** (app UI). Desktop-first, light theme for daytime office use.

- Palette (client brief): cream `#F7F0EA` background, amethyst `#7A6A8A` primary actions and selection, lavender `#CFBFE0` sidebar wash and hover, sage `#8AA3A3` success/online, apricot `#FBA883` unread and upload progress, dust storm `#E5C5CF` drop targets. Text is deepened amethyst (`#2D2436`, `#5D5269`) for AA contrast; never white text on apricot or lavender.
- Type: one sans (Hanken Grotesk) for all UI. Lilita One only for the splash wordmark.
- Motion: 150–250 ms state transitions, `cubic-bezier(0.16, 1, 0.3, 1)`, no bounce. One authored moment: a forwarded file flies to its destination rooms, which pulse once. `prefers-reduced-motion` respected via `MotionConfig reducedMotion="user"` and CSS fallbacks.
- Layout: three columns (rooms 264 px, chat, files 320 px, collapsible with Ctrl+.). Min width 960 px.
- Brand: bear-courier illustration as app icon and splash (1.5 s, CSS-only, every fresh load).
