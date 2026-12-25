# Contributing

Thanks for helping. Bug reports, questions, fixes and ideas are all welcome, from beginners too.

## Before you write code

**Comment on the issue first, and wait for a short answer.** Several people and agents work on the kit at the same time, so an open issue may already be half done, or planned differently than it reads. If there is no issue for it yet, open one.

You don't need to ask for a typo or a broken link: just open the PR.

## In the PR

- **Say what you ran and what you saw,** e.g. "ran the first example of the quick start, the geo field shows". If you couldn't run it, say that too.
- **Fix the whole issue,** or say which part is left. `Closes #123` closes it on merge.
- **Keep it to one thing.** Small PRs are read sooner.
- **A bug fix comes with a test** that fails without it, where one is possible.
- **Using AI is fine;** we do too. Read and run what it wrote before you send it, as you answer for it.

A PR that nobody asked about, that wasn't tried, or that gets no reply to its review for a week may be closed. That's about our time, not about you: write a comment and we reopen it.

## Set up

Node and [pnpm](https://pnpm.io/); then:

```bash
pnpm install
pnpm build
pnpm test
pnpm lint
```

The coding rules are in [AGENTS.md](./AGENTS.md); they are for people as much as for agents. [Development guide](https://stufftr.org/kit/docs/contributing/development) explains the packages.
