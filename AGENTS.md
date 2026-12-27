This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md

## Priority Order
1. Correctness & data integrity
2. Security & least privilege
3. Backward compatibility
4. Simplicity & maintainability
5. Speed

## Architecture
- Keep UI/presentation separate from business rules and data access.
- Do not call databases or external APIs directly from UI components.
- Validate inputs at system boundaries and keep calculations deterministic.

## Boundaries (Do Not Touch Without Approval)
- Secrets, `.env*`, credentials, private keys
- Already-applied database migrations
- Generated artifacts / build outputs unless explicitly requested
- Destructive commands (`rm -rf`, DB drops, `git push --force`, prod deploys)

## Working Rules
- Inspect relevant files and existing patterns before editing.
- Keep changes scoped to the task; do not refactor unrelated modules.
- Do not suppress type/lint errors (`@ts-ignore`, `any`, `eslint-disable`) to pass builds.
- Never log secrets, tokens, or PII.

## Before Coding
- For multi-file, schema, auth, or architectural changes, reply briefly with: scope & files to touch, approach & data/contract impact, and risks or open questions.
- For small or isolated fixes, state the change in 1–2 lines and proceed.

## Commands
- Run the project's relevant typecheck, lint, and test commands for the touched areas, and report exact commands and results.

## Handoff (Required)
- Summary of changes & file list (created/modified/deleted)
- Exact verification commands run & actual results (state what was NOT run)
- Remaining risks, migrations, or follow-ups
