# Lighthouse smoke (BloomingBuy storefront)

Baseline mobile Lighthouse checks against production URLs. The GitHub Action
`.github/workflows/lighthouse-ci.yml` installs the CLI and runs with
`continue-on-error: true` so first baselines do not block merges.

## Local

```bash
npx --yes lighthouse https://bloomingbuy.shop/en \
  --only-categories=performance,seo,accessibility \
  --form-factor=mobile \
  --chrome-flags="--headless --no-sandbox" \
  --output=json \
  --output-path=./lh-en.json

npx --yes lighthouse https://bloomingbuy.shop/lite/en \
  --only-categories=performance,seo,accessibility \
  --form-factor=mobile \
  --chrome-flags="--headless --no-sandbox" \
  --output=json \
  --output-path=./lh-lite-en.json
```

Optional with Chrome installed:

```bash
npx --yes @lhci/cli autorun --collect.url=https://bloomingbuy.shop/en --collect.settings.preset=desktop
```

## Targets (informal)

| Metric | Mobile goal |
|--------|-------------|
| LCP    | < 2.5s      |
| CLS    | < 0.1       |
| TBT    | < 300ms     |

Re-run after ISR / image / caching changes on the shop layout.
