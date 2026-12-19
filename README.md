# Clacks

This app is a GitHub repository reader. Open a repository, follow how its functions call each other, and write in the margin the way you would in a shared document. A note can stay a comment, or become a chat with a local model about that exact passage.

Clacks is a high-speed semaphore communications network in the Discworld, a set of towers in tandem to relay messages. The notes column takes that name: a comment is a message relayed beside the code.

## Download

You need [Node.js](https://nodejs.org/) 20 or newer, and git.

```bash
git clone <repository-url>
cd <project-folder>
```

Ask AI also needs [Ollama](https://ollama.com/) running on the same machine. Comments and flowcharts work without it.

## Install

From the project folder:

```bash
npm install
```

If you want Ask AI, start Ollama and pull a model. The app looks for `qwen2.5:7b` unless you choose another in Settings.

```bash
ollama pull qwen2.5:7b
```

## Use

Start the app:

```bash
npm run dev
```

Open http://localhost:5173. The app always uses that port and does not move to another one.

1. Paste a GitHub URL, or `owner/name`, and choose **Open**. Public repositories open with no extra step. For a private repository, open **Settings** and paste a GitHub token. Create one at [github.com/settings/tokens](https://github.com/settings/tokens) with access to read repositories. The token stays in this browser. It is not written into the notes files.
2. Pick a file in the tree. Select line numbers, then leave a **Comment** or **Ask AI** about that passage. The notes column is the clacks. Drag its left edge, or use − and +, to change the width.
3. **Flowchart** shows which functions in the repository the current file calls. **Index repository** reads more source files so those links can be resolved. Choosing a function opens it in the code view.
4. Comments and AI threads are saved as you work, one file per repository:

   `data/repositories/<owner>--<name>.yaml`

   The header shows **Saved** once that file is on disk. Commit the `data/repositories` folder with the app. On another machine, clone the repository, install, run `npm run dev`, and choose **Load existing**. Each card shows the repository, when it was last edited, and how many comments and AI threads it holds.

## Checks

```bash
npm test
npm run build
```

© 2026 Vijaya Baskar
