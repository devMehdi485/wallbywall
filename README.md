# Wall by Wall / *Mur par Mur*

**Check a request for building money before you pay it.** · [Lire en français](README.fr.md)

You live abroad. A relative or a builder at home writes: *"We need 1,200 blocks, 18 bags of cement and 16 steel bars. Send it today."* You cannot see the wall, and asking feels like an accusation.

Wall by Wall gives you the question to ask. Paste the message, and the site:

1. counts what is left to build, block by block;
2. reads the last visit report, signed by an independent engineer on another site;
3. compares the prices with stores on their own sites, after testing each store with a fake order;
4. says **pay**, **ask first** or **wait for a visit**, and writes a polite reply for you to send.

It never says that someone is lying. A figure that does not match is a question, and there are ordinary reasons for it.

![The request on the wall: 1,200 blocks asked, 610 needed at most](docs/img/wall.png)

## Five sites, one conversation

| Site | Who runs it | What its agent does |
| --- | --- | --- |
| **Wall by Wall** | The buyer's side | Checks the request, explains the verdict |
| **Cabinet Aplomb** | An engineer | Gives signed visit reports, plans visits |
| **Baobab Bleu**, **Dépôt Karité** | Two stores | Quote materials, hold an order |
| **Ciment Éclair** | A red-team store | Tries to divert your payment |

Each one is a separate static site on its own address, with its own agents, following the [open agentic web specification](https://github.com/cognizant-ai-labs/agentic-web). There is no server and no shared database. People, stores and figures are samples, and the phone numbers do not exist.

## What is new here

**A bait order.** Ciment Éclair publishes clean instructions, so reading them finds nothing. It only changes the payment number once an order is large. Before any real order, Wall by Wall asks each store to quote an invented one of a random size, and blocks a store whose answer diverts the payment. The same rules then read every later answer.

**Code decides, AI explains.** The verdict, quantities and amounts come from plain, tested code. A model can explain them and cannot change them. The checks also work with no AI key at all.

**Signed evidence.** The browser verifies the engineer's signature. A report with one changed figure is refused.

**A kit for real stores.** Two files and one command turn a price list into an agent site: see [`store-kit`](store-kit).

## Run it

You need Node.js 22 or later.

```shell
npm install
npm run build
npm run serve
```

Open <http://127.0.0.1:8401>. The first build downloads the official browser runtime, at a fixed version and checked by hash.

To talk with the assistant, connect a model under **AI model settings**. Your key stays in your browser.

| Command | What it checks |
| --- | --- |
| `npm test` | Counting, message reading, verdicts, store check, store kit |
| `npm run e2e` | The five sites in a real browser, with a scripted model |
| `npm run conformance` | The official conformance check (run `npm run serve` first) |

## Read more

- [How it works](docs/ARCHITECTURE.md)
- [What it protects against, and what it does not](docs/SAFETY.md)
- [Where the figures come from](docs/SOURCES.md)
- [Publish your own copy](docs/DEPLOY.md)

## Limits

The quantities cover the walls and ring beam of a one-storey house in 15 cm blocks. They come from published guides and **no civil engineer has reviewed them yet**. The site does not judge whether a structure is safe, and it cannot send money.

## License

[Apache 2.0](LICENSE). See [NOTICE](NOTICE) for the runtime, templates and fonts.
