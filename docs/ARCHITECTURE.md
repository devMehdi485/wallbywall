# How it works

```mermaid
flowchart LR
  message["Pasted message"] --> desk
  subgraph buyer["Wall by Wall"]
    desk["Desk: counts and decides"]
    guard["Store check"]
    agents["Agents: explain"]
    agents --> desk
    guard --> desk
  end
  engineer["Cabinet Aplomb"] -- "signed report" --> desk
  stores["Baobab Bleu, Dépôt Karité"] -- "quotes" --> guard
  trap["Ciment Éclair (trap)"] -- "blocked" --> guard
```

Every site is a folder of static files. The agents run in the visitor's browser, with the visitor's own model key, on the unmodified runtime of [agentic-web](https://github.com/cognizant-ai-labs/agentic-web).

## Two ways to use it

**Buttons, without AI.** The page calls the other sites' shared read actions through the official action bridge. The visitor agrees first, in one window that lists each site.

**The assistant.** It calls the other sites' *agents*, one consent card per site. The runtime carries the engineer's signed report and the store quotes to the page as private data (`sly_data`), so no model sees the signature or the phone numbers.

Both ways end in the same place: [`desk.js`](../sites/wallbywall/js/desk.js), which holds the project, the visit, the quotes and the log.

## The verdict

[`verdict.js`](../shared/core/verdict.js) takes the project, the visit, the request and the quotes. Same inputs, same answer.

| Check | Leads to |
| --- | --- |
| No visit since the last transfer, or a bad signature | **Wait for a visit** |
| More than the wall can still need, at the high end of the range | **Ask first** |
| A price over the official cement ceiling, or 15% over the best store quote | **Ask first** |
| Over 10% of the blocks already bought are neither in the wall nor on site | **Ask first** |
| A payment number you have not saved, or a total that does not add up | **Ask first** |
| Nothing above | **You can pay** |

## Where things are

| Folder | What it holds |
| --- | --- |
| `shared/core` | Counting method, message reader (French and English), verdict, sentences, signature |
| `shared/guard` | Store check: text rules, bait order, number pinning, gate in front of partner agents |
| `shared/ui` | Assistant windows, language switch, fonts |
| `sites/wallbywall`, `sites/aplomb` | The buyer's site and the engineer's site |
| `store-kit` | The store template and three example stores |
| `scripts` | Build, local server, conformance, signing, deployment |

`npm run build` assembles each site into `dist`, fills in the addresses from `config/origins.json`, and runs the official network check. The runtime is not copied into this repository: the build downloads the files listed in `config/upstream.lock.json` and stops if one hash differs.
