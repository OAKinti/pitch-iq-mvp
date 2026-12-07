# DD-G5 — GitHub Actions CI: verify on push/PR

Write ONE new file `.github/workflows/verify.yml`. Read `package.json` scripts first (`verify`, `test:hooks`, `test:db`).

- name: verify; on: push to branches `main`, `claude/**`, `feat/**`; pull_request to any branch; workflow_dispatch.
- concurrency: group `verify-${{ github.ref }}`, cancel-in-progress true.
- permissions: `contents: read` only.
- job `verify` on `ubuntu-latest`, timeout-minutes 20:
  1. `actions/checkout@v4`
  2. `actions/setup-node@v4` with `node-version: 22`, `cache: npm`
  3. `npm ci`
  4. `npm run verify` with env `EXPO_PUBLIC_DEMO_MODE: 'true'`, `CI: 'true'` (no secrets — Demo Mode needs none)
  5. `npm run test:hooks`
  6. `npm run test:db` (`continue-on-error: false`)
  7. On failure upload `coverage/` as artifact via `actions/upload-artifact@v4` (if: failure()).
- Never reference secrets. No deploy steps. Comment at top: "Zero-secret CI: Demo Mode only. Deploys stay manual from the workstation."
