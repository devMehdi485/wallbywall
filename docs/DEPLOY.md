# Publish your own copy

Each site needs its own https address. One folder per site, on any static host.

## From GitHub, with nothing to install

1. Create a free Cloudflare account.
2. In **My Profile → API Tokens**, create a custom token with the permission **Account, Cloudflare Pages, Edit**.
3. In this repository on GitHub, open **Settings → Secrets and variables → Actions** and add it as `CLOUDFLARE_API_TOKEN`. If the token can see several accounts, also add `CLOUDFLARE_ACCOUNT_ID`.
4. In **Actions → publish**, choose **Run workflow**.

It builds and tests the sites, creates five projects, uploads them, and runs the official check on the live addresses.

## From a terminal

```shell
npx wrangler login
npm run deploy
npm run conformance production
```

If a name is already taken, Cloudflare gives another address. The script then updates `config/origins.json`: commit that change. The names are at the top of `scripts/deploy.mjs`.

## Another host

Run `npm run build:production` and publish each folder of `dist/production` at its address. Each folder has a `_headers` file: send those headers, or other sites cannot read the manifest and the prices.

## The engineer's key

`sites/aplomb/reports.json` is already signed, and the build only needs the public key. The private key is not in this repository. To sign your own reports, edit `sites/aplomb/reports.source.json`, then make a key and sign with it:

```shell
node scripts/sign-reports.mjs --new-key
```

Leave out `--new-key` the next time. Keep a private copy of the `keys/` folder and never publish it: git already ignores it. A new key changes `public-key.json`, so rebuild and publish all the sites together.
