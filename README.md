# match-bar

Someone asks your support bot how to put HTTPS on a custom domain. Your knowledge base has nothing about that. The closest article is "Using SSH over the HTTPS port", and with `mxbai-embed-large` it scores 0.72. If your match bar is 0.45, the bot is told it has found the answer.

Every embedding model spreads its scores differently, so a bar that suits one can be wrong for the next. We ran the same 48 help articles through four local models, with 144 questions the articles answer, 48 about the same product that they don't, and 48 about something else entirely:

| Model | Bar | Answerable, kept | Same product, not covered, let through | Off topic, let through |
|---|---|---|---|---|
| mxbai-embed-large | 0.45 | 144 of 144 | **46 of 48** | 17 of 48 |
| | 0.60 | 124 of 144 | 11 of 48 | 0 |
| nomic-embed-text-v1.5 | 0.45 | 144 of 144 | **44 of 48** | 28 of 48 |
| | 0.60 | 119 of 144 | 4 of 48 | 0 |
| qwen3-embedding 0.6B | 0.45 | 126 of 144 | 21 of 48 | 3 of 48 |
| | 0.47 | 120 of 144 | 13 of 48 | 2 of 48 |
| embeddinggemma 300M | 0.45 | **95 of 144** | 11 of 48 | 0 |
| | 0.42 | 117 of 144 | 16 of 48 | 0 |

One number, two opposite mistakes. With mxbai and nomic, almost any question about your product counts as a match. With embeddinggemma a third of the questions you could answer come back empty.

The second bar for each model is the one with the largest gap between the share of answerable questions kept and the share of the others let through. We also chose it on a random half of the questions and checked it on the other half, 400 times. In most of them it came out at 0.60 or 0.61 for mxbai, 0.57 to 0.60 for nomic, 0.47 to 0.49 for qwen3 and 0.36 to 0.42 for embeddinggemma, so trust the last one least. It is still a trade: moving mxbai to 0.60 costs 20 of the 144 questions you could answer.

It won't fix everything. The HTTPS question above beats 0.60 as well, and a kept question may still lead with the wrong article: mxbai put the right one first for 109 of 144.

Don't expect the bar to make a small model honest, either. We took the 46 uncovered GitHub questions that clear 0.45 with mxbai and gave them to llama3.2 3B with a support widget's instructions: answer only from the articles, otherwise say you don't know. At 0.45 it answered 32 of them anyway. At 0.60 it was told that nothing matched closely for 35 of the 46, and it still answered 25.

## Find yours

Point it at any OpenAI-compatible endpoint. Without files of your own it runs our articles and questions:

```bash
npx github:chainwright/match-bar#v0.1.1 --url http://127.0.0.1:12434/engines/v1 --model ai/mxbai-embed-large
```

```
Best score per question   ▒ answered by an article   █ not covered

0.30   █████
0.35   ██████████████
0.40   ██████████████
0.45 → ▒▒█████████████████
0.50   ▒▒▒▒▒▒▒▒████████████████
0.55   ▒▒▒▒▒▒▒▒▒▒███████████████████
0.60   ▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒████████
0.65   ▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒██
0.70   ▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒█
0.75   ▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒
0.80   ▒▒▒▒▒▒▒▒▒
0.85   ▒▒▒▒▒▒▒▒▒
```

That took five seconds on an M4 Mac mini with llama.cpp. For your own articles, add `--articles articles.json --questions questions.json`:

```json
[{ "question": "How do I reset my password?", "answer": "Open Settings, then..." }]
```

```json
{
  "asked": [{ "q": "can't get in, forgot my password", "article": 0 }],
  "uncovered": [{ "q": "do you have a student discount?" }]
}
```

The uncovered ones are the part only you can write. Your closed tickets that ended with "we don't have that" are a good place to look. It is one file with no dependencies, and it talks only to the address you give it.

## What we ran

48 pages of GitHub Docs about signing in, passwords, two-factor lockout, SSH keys and email, so many of them sit close together. Each was cut to 1,500 characters and embedded as question, blank line, answer. A separate model wrote three questions per article before we had any scores: a clear one, a vague one under nine words, and a two-sentence story that avoids the title's term. It also wrote 48 GitHub questions that no article covers and 48 that have nothing to do with GitHub. We read all 48 GitHub ones against the articles. None is answered there. The closest is a 300 MB video stuck in the repository's history, next to an article about removing sensitive data.

Vague questions and stories are where the right article slips. With mxbai it came first for 43 of 48 clear questions, 36 vague ones and 30 stories.

No prefixes were added in the table. All four models suggest one for questions, and it moves the scores again. With it mxbai lets through 67 of 96 uncovered questions at 0.45 instead of 63, and its best bar becomes 0.63. nomic goes from 72 to 93. Test with the prefix if you use one: `--query-prefix`, `--article-prefix`.

The articles are from [GitHub Docs](https://github.com/github/docs/tree/4810584fb4e8cbac9a162cda0bdcad0b35de0dea), CC BY 4.0, shortened. The code is MIT.
