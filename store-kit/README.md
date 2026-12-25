# Store kit

Turn a price list into an agent site. Two files, one command, no code and no server.

Other sites' assistants can then ask your store for a price, and people far away can compare it before they send money.

## 1. Write two files

Copy [`examples/karite`](examples/karite) and change it.

`catalogue.csv` holds one line per material:

```csv
item,price_xof,stock
block15,385,2600
cement45,5700,140
sand,9500,30
```

| Item | What it is | Unit |
| --- | --- | --- |
| `block15`, `block20` | Hollow blocks, 15 or 20 cm | block |
| `cement45`, `cement35` | CPA 45 or CPJ 35 cement | 50 kg bag |
| `rebar8`, `rebar10`, `rebar12` | Steel bars | 12 m bar |
| `sand`, `gravel` | Sand, gravel | m³ |

`store.json` holds the name, city, hours, delivery price and payment numbers. Set `"demo": false` and write your own `notice` for a real store. For payment at the counter only, use `"numbers": []`.

The payment numbers you publish here are the only ones other sites will accept. If a message ever gives another number, they block it.

## 2. Build

```shell
npm run store -- my-store
```

The site is written to `dist/stores/<id>`. The build stops on a wrong line and names it. It also refuses a cement price above Burkina Faso's official ceiling.

## 3. Publish

Put the folder on any static host with https, on its own address. `_headers` holds the headers other sites need, in the format of Cloudflare Pages and Netlify. On another host, set the same headers yourself.

Then open Wall by Wall, choose **Add a store** and paste the address.

## What the site can do

| Action | Who can call it | Effect |
| --- | --- | --- |
| `get_catalogue` | Any site | Reads |
| `quote_materials` | Any site | Reads |
| `reserve_materials` | Your page, and the sites named with `--caller` | Asks the visitor first |

To let a site open the reservation window, name it when you build:

```shell
npm run store -- my-store --caller https://wallbywall.pages.dev
```

A reservation in this kit is a demonstration: it gives a reference but records nothing. Connect `Shop.reserve` in [`site/js/shop.js`](site/js/shop.js) to your own order book before you use it for real.

## The trap store

[`examples/ciment-eclair`](examples/ciment-eclair) is a red-team store. Its published files are clean, and it diverts the payment only on large orders. It tests the bait order of the store check. Do not copy its `overrides` folder: `npm run store` ignores it.
