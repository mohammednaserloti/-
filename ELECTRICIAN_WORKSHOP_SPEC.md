# Technical Handoff Specification: ورشة الكهربائي (Electrician Workshop)

## 1. Project Overview
- **App Name:** `ورشة الكهربائي`
- **Description:** Interactive Arabic RTL educational & field engineering app for electricians (IEC circuits, PLC, Solar, Distribution Panel, Ceiling Plan + 3D/360° viewer, Points Calculator, Electrical/Home Load Calculator, 3-Stage Electrician Inventory, Debt Ledger, Clients, Notes, AI Fault Diagnosis, Math Calculator).
- **Locale & Direction:** Arabic (`lang="ar" dir="rtl"`), Iraqi residential/field terminology.
- **Target Platforms:** Web SPA + PWA (`vite-plugin-pwa`, offline-first shell) + Capacitor Android config (`com.mohammedalkhafaji.workshop`; note: `android/` native folder is **not** currently generated in the workspace).
- **Major Capability:** `MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API` (declared in `metadata.json`).

## 2. Tech Stack & Exact Scripts
- **Frontend:** React `^19.0.1`, React DOM `^19.0.1`, TypeScript `^7.0.2`, Vite `^8.3.0`, Tailwind CSS `^4.3.3` (`@tailwindcss/vite`, CSS-first `@import "tailwindcss";` + `@custom-variant dark`), `lucide-react` `^0.546.0`, `motion` `^12.23.24`.
- **Export:** `jspdf` `^4.2.1`, `html-to-image` `^1.11.13`.
- **Backend:** Express `^4.21.2` (`server.ts`, ESM), `dotenv` `^17.2.3`, `@google/genai` `^2.4.0`.
- **Auth & Cloud Profile:** `firebase` `^13.5.1` (Auth + Firestore).
- **PWA / Mobile:** `vite-plugin-pwa` `^2.0.0`, `@capacitor/core`, `@capacitor/cli`, `@capacitor/android` (`^9.2.0`).
- **Build Tools:** `tsx` `^4.21.0`, `esbuild` `^0.25.0`.
- **Scripts (`package.json`):**
  - `npm run dev` → `tsx server.ts` (Express serving `/api/*` + Vite middleware on port `3000`)
  - `npm run build` → `vite build && esbuild server.ts --bundle --platform=node --packages=external --format=esm --outfile=server-dist/server.mjs`
  - `npm run start` → `NODE_ENV=production node server-dist/server.mjs`
  - `npm run lint` → `tsc --noEmit`
  - `npm run clean` → `rm -rf dist server-dist server.js`
- **Environment Variables (names only — no secrets):**
  - `GEMINI_API_KEY` (server-side only, never exposed to client)
  - `APP_URL` (optional server CORS origin + hosting URL)
  - `PORT` (defaults to `3000`)
  - `NODE_ENV` (`production` serves `dist/`)
  - `VITE_API_BASE_URL` (optional client override in `src/utils/apiUrl.ts`)
  - `DISABLE_HMR` (disables Vite HMR & file watching when `'true'`)

## 3. Repository Structure & File Map
```text
/
├── server.ts                   # Express server, /api/* routes, Gemini proxy, Vite middleware / static serving
├── index.html                  # RTL Arabic entry, Google Fonts, viewport interactive-widget=overlays-content, pre-paint theme script
├── metadata.json               # App name, description, MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API
├── vite.config.ts              # React + Tailwind + VitePWA (prompt update, CacheFirst Google Fonts, /api/ excluded from fallback)
├── capacitor.config.ts         # appId: com.mohammedalkhafaji.workshop, webDir: dist, androidScheme: https, bg: #181c22
├── firebase-blueprint.json     # Firestore schema blueprint (/users/{userId})
├── firestore.rules             # Strict owner-only Firestore rules (email_verified required for writes)
├── firebase-applet-config.json # Firebase client config (including firestoreDatabaseId)
└── src/
    ├── main.tsx
    ├── index.css               # Design tokens, dark mode, circuit grid/schematic styles, animations, .circuits-branch-active
    ├── firebase.ts             # Firebase init, Google Sign-In (popup/redirect fallback), load/save UserProfile
    ├── App.tsx                 # Root workspace shell, section routing, hardware/gesture back stack, global modals, QuickFabMenu
    ├── components/ (33 files)
    │   ├── StartScreen.tsx               # Hub, section grid/favorites/reorder, Settings modal (theme, profile, backup, Quick FAB toggle, Recycle Bin)
    │   ├── BottomTaskBar.tsx             # Persistent bottom nav bar (hidden when soft keyboard is open)
    │   ├── QuickFabMenu.tsx              # Floating quick-action icon menu (note, math calc, points, loads, new debt; hidden when keyboard open or disabled in Settings)
    │   ├── AppSelect.tsx                 # Custom styled dropdown replacing native <select>
    │   ├── CustomerPickerDropdown.tsx    # Custom customer linking dropdown
    │   ├── SwipeableSavedProjectCard.tsx # Swipeable saved file card
    │   ├── RecycleBinModal.tsx           # Global staged-trash restore/delete modal (accessible only from StartScreen Settings)
    │   ├── MathCalculatorModal.tsx       # Built-in math calculator modal
    │   ├── QuickNoteModal.tsx            # Quick note modal
    │   ├── ImageAnnotatorModal.tsx       # Image annotation helper
    │   ├── CircuitCanvas.tsx             # Interactive IEC circuit builder canvas
    │   ├── ComponentPalette.tsx          # Circuit component palette
    │   ├── IecSymbolSvg.tsx              # IEC schematic symbols
    │   ├── RealisticDeviceSvg.tsx        # Realistic wiring device SVGs
    │   ├── InspectorCalculatorPanel.tsx  # Inspector & calculator side panel
    │   ├── PanelBoardWorkspace.tsx       # Distribution panel builder
    │   ├── PlcWorkspace.tsx              # PLC training/simulation workspace
    │   ├── PlcLadderEditor.tsx           # PLC ladder logic editor
    │   ├── PlcIoBoard.tsx                # PLC I/O board
    │   ├── PlcRealisticWiringView.tsx    # PLC realistic wiring view
    │   ├── PlcToolbox.tsx                # PLC toolbox
    │   ├── SolarWorkspace.tsx            # Solar sizing & builder workspace
    │   ├── SolarBuilderCanvas.tsx        # Interactive solar wiring canvas
    │   ├── SolarDiagramSvg.tsx           # Solar diagram renderer
    │   ├── CeilingPlanWorkspace.tsx      # Pre-pour ceiling plan editor + AI photo-to-plan (/api/ceiling-analyze) + export to points
    │   ├── Ceiling360Viewer.tsx          # 3D/360° ceiling viewer
    │   ├── PointsCalculatorWorkspace.tsx # Customer points estimator (saved list + single-row icon editor + slide-over drawer + PDF/share)
    │   ├── EngineeringCalcWorkspace.tsx  # Electrical calcs & Home Loads calculator (saved files list + +/- amps/watts + PDF/share)
    │   ├── InventoryWorkspace.tsx        # Rebuilt electrician-only customer-first 3-stage checklist (نشر السقف / التمديدات / التشطيب والتقفيل)
    │   ├── DebtLedgerWorkspace.tsx       # Customer debt & payment ledger (by points or lump-sum)
    │   ├── ClientsWorkspace.tsx          # Customer profiles & linked files/debts
    │   ├── NotesWorkspace.tsx            # Field notes workspace
    │   └── FaultsWorkspace.tsx           # Fault catalog search + Ask AI (/api/fault-ask)
    ├── engine/ (4 files)
    │   ├── circuitSolver.ts
    │   ├── electricalCalc.ts
    │   ├── plcSolver.ts
    │   └── solarCalc.ts
    ├── data/ (12 files)
    │   ├── ceilingCatalog.ts, componentCatalog.ts, exercises.ts, faultsCatalog.ts,
    │   ├── inventoryCatalog.ts, panelCatalog.ts, panelPresets.ts, plcCatalog.ts,
    │   ├── plcExercises.ts, plcGuidedStages.ts, pointsCatalog.ts, solarPresets.ts
    ├── types/ (9 files)
    │   ├── ceiling.ts, circuit.ts, faults.ts, inventory.ts, notes.ts,
    │   ├── panel.ts, plc.ts, points.ts, solar.ts
    └── utils/ (10 files)
        ├── apiUrl.ts           # Relative `/api/*` on web; published Cloud Run origin on Capacitor native (or VITE_API_BASE_URL)
        ├── exportHelpers.ts    # PDF generation / download / share helpers
        ├── notesFaultsStore.ts # Notes & faults persistence
        ├── projectStore.ts     # AppSectionId union, SavedProjectMeta, ClientProfileMeta, Arabic normalization, renameCustomerInProjects
        ├── pwaManager.tsx      # Service worker registration & install prompt
        ├── subBackRegistry.ts  # LIFO stack (useSubBackHandler / runTopSubBackHandler) so mobile Back navigates inside sections before exiting
        ├── trashStaging.ts     # Soft-delete Recycle Bin (7/30/90 day retention, max 250 items, 'workshop-trash-updated' event)
        ├── useKeyboardOpen.ts  # Detects mobile soft keyboard via visualViewport (delta >130px focused / >180px) on width <1024px
        ├── usePinchZoom.ts     # Touch pinch-to-zoom hook
        └── workshopSettings.ts # Settings, favorites, showQuickFab, JSON backup export/import for all `electrician_*` keys
```

## 4. App Sections (`AppSectionId`)
1. `circuits` — الدوائر الكهربائية (interactive IEC simulator, cyan-teal active style `.circuits-branch-active`)
2. `plc` — التحكم PLC (ladder editor, I/O board, realistic wiring, guided stages/awards)
3. `solar` — الطاقة الشمسية (interactive solar canvas, sizing calc, presets)
4. `points` — حاسبة النقاط (saved list + fast tap-to-add side drawer + inline qty `-`/`+` + undo + PDF/share + inline add-client)
5. `ceiling` — السقف والتشطيب (2D pre-pour ceiling plan, conduit drawing, 3D/360° viewer, AI photo-to-plan, transfer to points)
6. `calculator` — حاسبة الأسلاك والأحمال (electrical calcs + Home Loads saved files & room/appliance editor)
7. `ledger` — الديون والحسابات (points vs lump-sum agreement modes, quick `000` buttons, undo, delete confirm, favorites, PDF/share)
8. `clients` — ملفات الزبائن (unified customer directory, linked projects & debts)
9. `panel` — لوحة توزيع (distribution panel board builder & presets)
10. `inventory` — الجرد (electrician-only customer-first checklist: Stage 1 نشر السقف, Stage 2 التمديدات, Stage 3 التشطيب والتقفيل; slide-over drawer, custom materials, smart import, undo, favorites, PDF/share)
11. `notes` — الملاحظات (notes + quick drafts)
12. `faults` — الأعطال الكهربائية (searchable offline catalog + custom faults + usage tracking + AI diagnosis via `/api/fault-ask`)
13. `math_calc` — الحاسبة الرياضية (modal/utility calculator with history)

## 5. Backend API (`server.ts`)
- **CORS:** Scoped to `/api` allowing `capacitor://localhost`, `ionic://localhost`, `http://localhost`, `https://localhost`, `APP_URL` origin, and `*.run.app`.
- **Body limit:** `express.json({ limit: '12mb' })`.
- **Endpoints:**
  1. `GET /api/health`
     - Returns `{ ok: true, aiConfigured: Boolean(process.env.GEMINI_API_KEY) }`.
  2. `POST /api/ceiling-analyze`
     - Input: `{ imageDataUrl: "data:image/(jpeg|jpg|png|webp);base64,..." }` (base64 max 10MB).
     - Calls `geminiClient.interactions.create` with `model: 'gemini-helium'`, `store: false`, JSON schema output.
     - Output: `{ rooms: [{ id, nameAr, xM, yM, widthM, lengthM }], elements: [{ id, type, label, xM, yM }] }` (max 16 rooms, 80 elements; `type` clamped to `VALID_CEILING_ELEMENT_TYPES`, coordinates clamped).
  3. `POST /api/fault-ask`
     - Input: `{ question: string }` (trimmed length `3..600`).
     - Calls `geminiClient.interactions.create` with `model: 'gemini-helium'`, `store: false`, Iraqi Arabic system instruction, JSON schema output.
     - Output: `{ name, category, severity, hasHazard, symptoms, causes, inspectionSteps, treatment, tools, estimatedTime, preventionTip }` (`category` validated against 10 allowed categories; `severity` in `low|medium|high`; safety rule sets `hasHazard=true` when high hazard).
- **Error mapping:** Returns Arabic user-friendly messages for `503` (missing/invalid key), `429` (rate limit), `502` (upstream failure).
- **Native API base URL (`src/utils/apiUrl.ts`):** Uses relative `/api/*` on web, and falls back to `https://ais-pre-qiajsfotmhhwkh5q4yis6u-818938679502.europe-west2.run.app` when running inside Capacitor native WebView (overridable via `VITE_API_BASE_URL`).

## 6. Data Persistence
### A. Local-First Storage (`localStorage` — 32 keys)
All core workshop data is stored locally and backed up/restored as JSON via `exportAllWorkshopBackup()` / `importAllWorkshopBackup()` (matches `electrician_*` prefix):
- `electrician_theme_v1`
- `electrician_workshop_settings_v1` (includes `showQuickFab: boolean`, default `true`)
- `electrician_section_order_v1`
- `electrician_favorite_sections_v1`
- `electrician_favorite_projects_v1`
- `electrician_saved_projects_v1` (max 80 projects)
- `electrician_clients_meta_v1`
- `electrician_debt_ledger_v1`
- `electrician_ceiling_plan_v1`
- `electrician_workshop_v1`
- `electrician_workshop_plc_v1`
- `electrician_plc_awards_v1`
- `electrician_workshop_solar_v1`
- `electrician_panel_board_v1`
- `electrician_points_catalog_v1`
- `electrician_points_entries_v1`
- `electrician_points_price_v1`
- `electrician_points_title_v1`
- `electrician_eng_calc_v1`
- `electrician_inventory_projects_v1`
- `electrician_inventory_fav_projs_v1`
- `electrician_inventory_custom_mats_v1`
- `electrician_inventory_items_v1`
- `electrician_notes_v1`
- `electrician_note_draft_v1`
- `electrician_custom_faults_v1`
- `electrician_fault_usage_v1`
- `electrician_math_calc_history_v1`
- `electrician_quick_fab_items_v1`
- `electrician_pwa_install_dismissed_v1`
- `electrician_trash_staging_v1`
- `electrician_trash_retention_days_v1`

### B. Firebase Auth & Firestore (Profile Sync Only)
- **Database ID:** configured in `firebase-applet-config.json`.
- **Collection:** `/users/{userId}` (`UserProfile`: `uid`, `displayName`, `email`, optional `phone`, `workshopName`, `defaultPaperSize` `'A4'|'A3'`, `defaultPointPrice`, `currencyLabel`, `updatedAt`).
- **Rules (`firestore.rules`):** Global default deny; `list: if false`; `get` allowed for signed-in owner; `create`/`update`/`delete` require `request.auth.uid == userId && request.auth.token.email_verified == true` plus strict field schema/type/length validation and `updatedAt == request.time`.
- **Auth UX:** Google Sign-In (`signInWithPopup` with `signInWithRedirect` fallback); gracefully falls back to local profile when offline.

## 7. Established UI / UX & Architecture Conventions
- **Visual Theme:** Default dark mode (`html.dark`), toggleable light mode.
  - Light: `#eef5ff` / `#f4f8ff` / `#ffffff`, blue-tinted borders.
  - Dark: `#181c22` / `#191f28` / `#222831`.
  - Fonts: `Readex Pro`, `Cairo`, `IBM Plex Mono` (`.font-mono-tech`, `.tabular-nums`).
  - Circuits accent: `.circuits-branch-active` (`linear-gradient(135deg, #06b6d4 0%, #10b981 55%, #0d9488 100%)` with side spark keyframes; respects `prefers-reduced-motion`).
- **Controls & Navigation:**
  - Always use custom dropdowns (`AppSelect`, `CustomerPickerDropdown`) — avoid native `<select>`.
  - Single-row icon-only toolbars inside editors; slide-over side drawers for adding items/materials.
  - When linking a file to a customer, support inline adding a new customer name (saved to `electrician_clients_meta_v1`).
  - Global Recycle Bin lives **only** in `StartScreen.tsx` Settings (removed from individual sections like Notes, Faults, Inventory).
  - Exit confirmation dialogs are **file/editor-scoped** (e.g., `home_loads`, `points`, `inventory`), not global section-exit prompts for multi-file sections. (`App.tsx` skips the global `hasUnsavedChanges` exit prompt for `points`, `calculator`, `ceiling`, `ledger`.)
  - Hardware/gesture mobile Back must route through `useSubBackHandler` (`subBackRegistry.ts`) to pop inner views/modals before leaving a section/app.
- **Mobile Keyboard Stability:**
  - `index.html` uses `interactive-widget=overlays-content`.
  - Root containers use `h-[100svh]` instead of `h-dvh`.
  - `BottomTaskBar.tsx` and `QuickFabMenu.tsx` hide automatically when `useKeyboardOpen()` returns `true`.

## 8. Recent Changes & Current Verification Status
- **Latest implemented batch:**
  - Added `src/utils/useKeyboardOpen.ts`; updated `index.html`, `App.tsx`, `StartScreen.tsx`, `BottomTaskBar.tsx`, `QuickFabMenu.tsx` for soft-keyboard stability and `showQuickFab` Settings toggle.
  - Applied cyan-teal `.circuits-branch-active` / gradient styling to `circuits` button and Hub create-new button in `StartScreen.tsx`.
  - Removed redundant second header row inside `home_loads` saved list (`EngineeringCalcWorkspace.tsx`).
  - Removed in-section Recycle Bin buttons from `FaultsWorkspace.tsx`, `NotesWorkspace.tsx`, and `InventoryWorkspace.tsx`.
  - Updated `PointsCalculatorWorkspace.tsx` (inline new-client creation, single-row icon toolbar, slide-over drawer, inline `-`/`+`, clear-confirm modal, synchronous save-and-exit).
  - Rebuilt `InventoryWorkspace.tsx` into electrician-only customer-first 2-view workflow (saved customer files list + 3-stage checklist editor with slide-over material drawer & custom materials).
- **Important Pending Check:**
  - The final 1-line TypeScript fix in `src/components/InventoryWorkspace.tsx` (`generateImportSuggestionsFromWorkspace([])`) was **not** re-verified with `npm run lint` (`tsc --noEmit`) or `npm run build` after that edit. Run both before making further changes or releasing.
