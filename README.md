# Our kitchen list

A shared shopping list, recipe box and weekly meal planner for our household. It's a web app you can add to your phone's home screen, and it works offline.

- **App:** https://pdejesus525.github.io/kitchen-list/
- **Sync:** Firebase Firestore (project `kitchen-list-59597`). Devices sign in anonymously. A household is identified by the secret code in its invite link (`#h=…`), and the Firestore rules only allow reading a household when you know that code.
- **No list data is stored in this repository.** Only the app's code is here.

## Files
- `index.html` is the app. It is built from the prototype artifact with `src/build.py`, which adds the manifest, the service worker and `sync.js`.
- `sync.js` is `src/sync.js` bundled with the Firebase SDK (`npx esbuild src/sync.js --bundle --format=esm --minify --outfile=sync.js`).
- `sw.js` keeps the app working offline. It fetches from the network first and falls back to the cache.
