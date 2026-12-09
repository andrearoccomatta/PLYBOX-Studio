# PLYBOX Studio

A browser-based designer for modular plywood furniture. Start with a sideboard, shelving unit or bedside cabinet, edit its dimensions and panel layout, then export drawings and a parts schedule.

[Open PLYBOX Studio](https://andrearoccomatta.github.io/PLYBOX-Studio/)

## Run locally

Open `index.html` in a modern browser. For link sharing or an embedded deployment, serve this directory over HTTP or HTTPS. The app has no build step, package dependencies, external textures or font requests.

## Design workflow

- Set module width, height, depth and stock thickness in millimetres. Choose individual front panels with **Choose by bay**.
- Rotate, zoom or inspect elevations. The overall dimensions include the 20 mm spacers between modules and beneath the assembly.
- Use **Save design** for named versions on the current device. A share link embeds an editable snapshot of the design. JSON export/import moves a design between browsers.
- Open **Design specification** for a panel schedule, CSV, dimensioned SVG or printable sheet. Dimensions are nominal. Joinery, fixings, kerf, load capacity and fabrication tolerances require workshop review.

## Source

`model.js` defines the configuration, dimensional rules, module solids and quantities. `renderer.js` draws those solids with WebGL and a Canvas fallback. `drawing.js` projects them into vector drawings. `main.js` binds the editor, local storage and exports.

Saved designs stay in browser storage. Clearing site data removes local copies. Export JSON for a portable backup.

All rights reserved.
