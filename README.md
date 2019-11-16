# Box Drop

A one-thumb endless arcade game: a crane swings back and forth, you drop cardboard boxes, and you try to stack them as high as you can.

**Play: https://knottx.github.io/box-drop/**

## Controls

- **Tap** anywhere in the play area to release the box (phone).
- **Click** or press **Space** on desktop. On the results screen, Space or Enter also restarts.
- The round button in the top right turns sound on and off.

The box keeps the crane's sideways speed when you let go, so release a little early. Only one box falls at a time. A box that misses the stack, or that makes the stack lean too far, ends the run.

## Scoring

- A normal landing scores **+1** and resets your Perfect streak.
- A **Perfect** landing (centered on the box below, within a few pixels) scores **+2**. Each Perfect in a row scores one more: +2, +3, +4, …
- The crane speeds up every 10 boxes you stack, up to a top speed.
- Your best score is saved in this browser.

## Local development

Requires Node.js 20.19+ or 22.12+.

```sh
npm ci            # install dependencies
npm run dev       # dev server at http://localhost:5173/box-drop/
npm test          # unit tests for the stacking and scoring rules
npm run build     # production build in dist/
npm run preview   # serve the build at http://localhost:4173/box-drop/
```

Pushing to `main` builds the game and deploys it to GitHub Pages (`.github/workflows/deploy.yml`).
