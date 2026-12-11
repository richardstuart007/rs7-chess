# PLAN_shared-components — rs7-chess

## Title
shared-components: replace raw native controls with rs7-shared components (pipelinehistoricalgames file input, BackButton)

## Plan

| file:line | raw control now | replacement |
|---|---|---|
| src/app/owner/pipelinehistoricalgames/page.tsx:297 | visible `<input type='file' accept='.pgn' multiple onChange={e => setFiles(e.target.files)} className='text-xs'>` | `MyButton` "Choose PGN file(s)" that calls `click()` on a hidden `<input type='file' className='hidden'>` via a `useRef` (same `id`, `accept='.pgn'`, `multiple`, `onChange={e => setFiles(e.target.files)}`); chosen file name(s) shown next to the button (`fileNames` computed above the return; "No file chosen" when none) |
| src/ui/BackButton.tsx:30 | `<button type='button' onClick={() => router.push(popBackTarget(searchParams, fallback))} className={className}>` | `MyButton` with the same `type`/`onClick`; `className` prop kept (no rename) and passed as `overrideClass`. Default becomes `'h-auto md:h-auto px-0 md:px-0 text-xs text-gray-500 hover:text-gray-700 bg-transparent hover:bg-transparent rounded-none'` so MyButton's blue-button defaults are neutralised and it still renders as the same grey text link (no caller passes `className`) |

- [x] 1. Create this plan
- [x] 2. pipelinehistoricalgames/page.tsx — hidden file input driven by MyButton, show chosen file name(s)
- [x] 3. BackButton.tsx — MyButton in place of `<button>`, same onClick, look preserved via overrideClass
- [x] 4. npx tsc --noEmit clean
- [ ] 5. STOP — user tests: owner > pipeline historical games (choose one and several .pgn files, run); Back button on /analyze and an AppShell page
- [x] 6. STOP — wait for #commit

## Changes
### src/app/owner/pipelinehistoricalgames/page.tsx
- The visible native file input is now `className='hidden'` with a `filesInputRef` (useRef); a new
  `MyButton` "Choose PGN file(s)" opens it via `handleChooseFiles` → `filesInputRef.current?.click()`.
  `id`, `accept='.pgn'`, `multiple` and `onChange={e => setFiles(e.target.files)}` unchanged.
- New `fileNames` const (computed above the return) shows the chosen file name(s), comma-separated,
  or "No file chosen", in a span next to the button.
- Reason: visible native file inputs have failed in DuckDuckGo; shared-components rule.

### src/ui/BackButton.tsx
- Raw `<button>` replaced with `MyButton`; same `type='button'` and `onClick` (router.push of
  popBackTarget). The `className` prop is kept and passed as `overrideClass`; its default now also
  neutralises MyButton's defaults (`h-auto md:h-auto px-0 md:px-0 bg-transparent hover:bg-transparent
  rounded-none`) so it still renders as the grey text link. No caller passes `className`.
- Added a 3) CHANGE HISTORY entry to the header.

### Verification
- npx tsc --noEmit — clean (exit 0).
- npm run build — passed (run by Claude at the user's request during #commit).

### package.json
- Version 0.1.52 → 0.1.53 (#commit patch bump).

## Testing
- [ ] Open owner > Pipeline Historical Games: the "PGN File(s)" label is followed by a blue "Choose PGN file(s)" button and "No file chosen"; no native file input is visible
- [ ] Click the button: the picker opens and only offers .pgn files; choose one file and its name appears next to the button
- [ ] Choose again with several .pgn files: all names appear comma-separated
- [ ] With a Collection entered, step 1 Run (and Run All) are enabled and the upload stages the games as before; with no files chosen they stay disabled
- [ ] Repeat the picker test in DuckDuckGo
- [ ] Back button on /analyze: it looks the same as before (grey "← Back" text, no blue background) and returns to the previous page (or / if none)
- [ ] Back button in the AppShell header on another page: same look and behaviour
