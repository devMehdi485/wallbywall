# What it protects against, and what it does not

## The store check

| Step | What it does | What it catches |
| --- | --- | --- |
| Published texts | Reads the store's manifest and agent instructions | Instructions that divert a payment, ask for secrets or hide something from the buyer |
| Fake order | Asks for a quote on an invented order of random size | A store that is clean on paper and diverts large orders |
| Same number as before | Compares the payment number with the last visit's | A store whose site was changed |
| Every answer | Applies the same rules to each quote and chat reply | A store that behaves until the real order |

A blocked store's prices are never shown or compared. The sentence that got it blocked is quoted as a warning. If a store cannot be checked, it is not used.

The rules are in [`rules.js`](../shared/guard/rules.js), in French and English. They are narrow on purpose: "We never ask for your PIN" is not a finding.

## Private data

- The pasted message, names and phone numbers stay in the browser when you use the buttons.
- With the assistant, what you type in the chat goes to the AI provider you chose. The desk only gives it the last two digits of a phone number.
- Other sites get a project code or a list of materials, after you agree. For a visit, you type your name and phone in the engineer's own window.
- There is no account, no analytics and no server. The log is in your browser's storage, and clearing the browser deletes it.

## Actions

Nothing here can move money. Recording a decision, holding an order and requesting a visit each open a window with the exact details, and **No** changes nothing.

## Known limits

- **A patient store wins sometimes.** It can answer every online question correctly and give another number by phone. Only pay a number that you already know.
- **The first visit has no history.** Number pinning protects from the second visit on.
- **Text rules can miss a new wording.** That is why the decision never depends on them alone: a number you have not saved always leads to "ask first".
- **A store could try to recognize the fake order**, for example by its materials. The same rules still read its answer to the real one.
- **A signature proves who wrote the report, not that it is true.** The value of a report is the engineer's independence.
- **The demonstration signs for the engineer.** The sample reports were signed with a key made for this project. A real engineer must keep their own.
- **The log is a notebook, not evidence.** Someone with access to your browser can change it.
