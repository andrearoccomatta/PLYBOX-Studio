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

## Viewing and editing

**All front faces** sets the finish on the forward-facing side of each panel across all modules. On an open unit this includes the front edges of the frame, dividers and shelves and the visible face of the back panel. Doors also take this finish when present. A group with different finishes displays **Mixed finishes**. A single swatch click can be undone.

Choose **Finishes → Individual surface** and click the model, or choose a module, panel and surface from the inspector. Each broad face and each of the four cut edges can have its own finish. **Both broad faces** sets the two sides together. **Restore default finish** affects only the selected surface. Each repeated module retains its own choices in saved designs, drawings and schedules. Sheet planning groups panels by both broad-face finishes and thickness. Edge finishing is specified separately from sheet cost.

Select a bay on the front of the model to edit its front, finish and shelf count. Repeated modules can have different layouts. The bay selector in Construction provides keyboard access and reaches modules behind the front row. Whole-design finish, front layout and shelving controls apply across all modules.

Room view includes a 100 mm skirting board, floorboards and a pair of A5 books on modules large enough to hold them. Assembly isolates the selected module (the first by default). Move the Explode slider and select a part for its nominal size, material and quantity across the design. Separation is illustrative.

## Starter kit and sheet planning

The Starter cube 400 template uses a 400 mm square carcass, 400 mm deep, in 18 mm stock. The modeled spacers add 20 mm to its overall height. Use Repeat modules to explore multiples. Explore your kit lays the actual panel list out on 2440 × 1220 mm sheets with fixed grain direction, 10 mm perimeter trim and 3.2 mm saw kerf. The first-fit layout is a costing aid. It separates thicknesses and finishes, identifies oversize pieces and accepts supplier prices. Machining, edge finish, hardware, labour and delivery are additional. Build sequence highlights the selected module’s parts in order. Joint details require prototyping before manufacture.

## Material credit

The locally served face maps are colour-graded derivatives of [Plywood by Rob Tuytel for Poly Haven](https://polyhaven.com/a/plywood), licensed [CC0](https://polyhaven.com/license). The face covers a 500 mm field. The edge map combines photographic strips and a modeled laminate stack. Its layer count is illustrative. The high-resolution face is 4096 × 4096, with a 1024 × 1024 version for constrained devices.

## Source

`model.js` defines the configuration, dimensional rules, module solids and quantities. `renderer.js` draws those solids with WebGL and a Canvas fallback. `drawing.js` projects them into vector drawings. `main.js` binds the editor, local storage and exports.

Saved designs stay in browser storage. Clearing site data removes local copies. Export JSON for a portable backup.

All rights reserved.
