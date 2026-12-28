# With an AI

Tell an AI agent what you want ("a page with punk concerts in Prague beside notes about punk") and it writes the manifest, shows you a draft you can click through, and gives you the manifest to use.
No code, and nothing to install on your side.

## See a draft in the chat

In Claude Code (also on the web and in the Claude app), ask:

> Read https://stufftr.org/kit/docs/skills/build-with-stufftr/SKILL.md and make me a page with punk concerts in Prague beside notes about punk. Show me a draft as an artifact.

You get a private page, drawn by the real components:

- Its posts and events are made up, and a form publishes in test mode: nothing is sent.
- Say what to change ("add a map", "ask for the price only if entry is paid") and the page is updated.
- Ask for another look too ("make it hippie, the components as well"): the components take their colors, font and roundness from a [theme](/guide/styling), which the agent writes.
- Relays, sign-in, maps and pictures from the web don't work in it: the chat's app lets its pages reach no other sites.

The agent has to download the components (one file, 6 MB) from `stufftr.org` to show a draft.
In a Claude Code session in the cloud, add `stufftr.org` to the allowed hosts of its environment first.
One that can't download files can still write the manifest: go on with the next step.

## Use it

The draft has a link, "Open in the app". An AI that shows no draft can write one too: ask

> Give me a link that opens it in app.stufftr.org.

The manifest is in the link itself, so nothing is published or uploaded, and whoever has the link can open it.
There it reads real relays. "Save draft" keeps it on your devices, and your menu can show it ([your own manifests](/guide/app-menu#the-reader-s-own-manifests)).

To change it by hand and publish it, copy the manifest and paste it into the [manifest creator](https://stufftr.org/kit/manifest-creator/) ("⋯" at the top of the form, then "JSON") or into the app ("New", "From JSON or a file").
You can also place it on your site ([embedding](/guide/embedding), [putting it online](/guide/deploying)).

## Give your agent the skill

The skill is [build-with-stufftr](https://stufftr.org/kit/docs/skills/build-with-stufftr/SKILL.md): what to choose, how to load it, how to write a manifest and check it.
For Claude Code, in your project's folder:

```bash
curl -fsSL --create-dirs -o .claude/skills/build-with-stufftr/SKILL.md \
  https://stufftr.org/kit/docs/skills/build-with-stufftr/SKILL.md
```

Any other agent can read the same file, [reference.md](https://stufftr.org/kit/docs/skills/build-with-stufftr/reference.md) (the skill, the main guides and every component in one file, also to put beside a page an AI will change later), or [llms.txt](/llms.txt) (an index of these docs) and [llms-full.txt](/llms-full.txt) (all of them as one text).
Every page here is also plain Markdown: add `.md` to its address.
