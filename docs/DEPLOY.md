# Publish your own copy

Each site needs its own https address. One folder per site, on any static host.

## Cloudflare Pages

1. Choose five free names and write them in `config/origins.json`, under `production`.
2. Sign in once: `npx wrangler login`.
3. Run `npm run deploy`. It builds the five sites, creates the projects and uploads them.
4. Run the official check on the live sites: `npm run conformance production`.

If Cloudflare says that a name is taken, change it in `config/origins.json` and run the command again. Every site must be rebuilt when an address changes, because the sites name each other.

## Another host

Run `npm run build:production` and publish each folder of `dist/production` at its address. Each folder has a `_headers` file: send those headers, or other sites cannot read the manifest and the prices.

## The engineer's key

`sites/aplomb/reports.json` is already signed, and the build only needs the public key. The private key is not in this repository. To sign your own reports, edit `sites/aplomb/reports.source.json`, then make a key and sign with it:

```shell
node scripts/sign-reports.mjs --new-key
```

Leave out `--new-key` the next time. Keep a private copy of the `keys/` folder and never publish it: git already ignores it. A new key changes `public-key.json`, so rebuild and publish all the sites together.
