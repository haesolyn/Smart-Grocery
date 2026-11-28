# Smart Grocery Workspace Rules

## Auto Verify, Commit, Push & Deploy on Every Update
Whenever you modify application files in this repository, complete the update end-to-end before finishing your response (unless the user explicitly asks not to deploy/push, or checks fail):

1. **Verify Changes**: Run syntax checks (e.g., `node --check` on modified JS files) and ensure there are no broken references.
2. **Bump PWA Cache (when cached assets change)**: If `index.html`, `css/`, or `js/` files are modified, bump `CACHE_NAME` in `sw.js` (and `?v=` query strings in `index.html` if applicable).
3. **Commit & Push to GitHub**: Stage the modified files, commit with a concise descriptive message, and run `git push origin main`.
4. **Deploy to Firebase Hosting**: On Windows PowerShell, invoke `firebase.cmd` (not `firebase`, because `firebase.ps1` is blocked by ExecutionPolicy):
   - Run `firebase.cmd deploy --only hosting` (project `gro-pilot` -> `https://gro-pilot.web.app`).
