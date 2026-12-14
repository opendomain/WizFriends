Triple Letters Viewer Package

Files:
- index.html
- styles.css
- app.js
- data/solutions.json
- data/asset_manifest.json
- images/faces/*.png

Important implementation notes:
1. The provided character sheets visibly contain 8 type columns, while the current puzzle data uses 9 type values.
2. Type value 9 (Art) has no dedicated source column in the sheets, so it is rendered using the Hologram column as a fallback.
3. Cat uses a different inferred source-column order than the other character sheets.
4. The current puzzle data uses background values 1-9; these were mapped to the first 9 top-to-bottom rows from the sheets.
