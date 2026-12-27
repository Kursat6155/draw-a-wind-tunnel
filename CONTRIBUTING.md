# Contributing

**A new record.** Use "Copy my result" in the game and open an issue with the "New record" template. The link holds the whole design. We rerun it with `node tools/measure.mjs` before it goes on the list.

**Code.** There are no dependencies. Run the tests with Node 22 or newer:

```bash
node --test tests_web/*.test.mjs
```

A change to `web/js/lbm.js` or `web/js/tunnel.js` can change every record. Please say so in the pull request and show the new values for the bare payload and the house design.
