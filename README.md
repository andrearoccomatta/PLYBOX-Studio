# PLYBOX Studio

A browser-based designer for modular plywood furniture. Start with a sideboard, shelving unit or bedside cabinet, edit its dimensions and panel layout, then export drawings and a parts schedule.

[Open PLYBOX Studio](https://plybox.xyz/)

## Construction Set Studio

The public configurator lives in `construction-set/studio/`. Try the [open 4 × 4](https://plybox.xyz/?layout=c04), [low 4 × 2](https://plybox.xyz/?layout=c04-wide) or [C04 corner](https://plybox.xyz/?layout=c04&inspect=brace). The original standalone designer remains available at the repository root.

Revision 04 opens on the two-door sideboard. The bedside, drawer sideboard and two-bay extension trial are in Templates. Links to the Studio directory accept `?layout=sideboard`, `?layout=drawer`, `?layout=bedside` and `?layout=starter`. Saved configurations take precedence over the template defaults. Version 2 files can include a per-bay `shelfOffset` of −32, 0 or 32 mm for one standard adjustable shelf. An explicit shelf above a drawer remains in the saved design.

The first three presets use 7 (bedside), 14 (two-door) or 19 (drawer) panels. B01 applies to standard single-tier, single-run backs only. The £8 back fitting allowance in the guide price is provisional. D01 runner fit, finished thickness and bore positions need a physical trial. Try the starter in one and two tiers to compare five and nine frame panels. Reuse of fitted parts is a test objective.

The C04 prototype uses two adjustable cables across one rectangular open back. It requires standard 18 mm modules, continuous horizontals and clear corner bays. Four 18 mm rear pads increase the nominal depth from 396 to 414 mm before allowing for skirting. The guide price excludes the brace kit and delivery. Confirm all machining, cable lengths, attachment, stability and costs with the workshop before production.

### Delivery and Workshop

Studio uses continuous horizontal panels for new designs. Customers see the longest unpacked part and can flag restricted access. Saved split layouts retain their seams for review. Oversize panels, unverified seams and incompatible bracing need a workshop decision before pricing or fabrication.

[Open the four-bay Workshop example](https://plybox.xyz/?layout=c04-wide&build=workshop). Workshop edits a copy of the design. Review measured stock, construction, cutting, costs and delivery, export schedules or print a two-page brief. Keep job files and supplier rates separate from customer links. Workshop runs in the browser and anyone can open the tools. Export the job JSON to keep a backup.

The delivery comparison treats paired cabinets as independent frames. Check the extra width, linking, rear bracing, packed dimensions, parcel weights and current carrier quotes. Illustrative prices exclude unconfirmed work. The paired connection and the five-to-nine-panel trial need physical testing.

### Studio enquiries

**Request quote** opens one form in the current design. On submission, Studio sends the contact details and a snapshot to the embedding PLYBOX page using a private message channel. The page submits the existing Carrd form and confirms receipt on its successful reset. The quote reference and design code go to the PLYBOX inbox. Use **My designs → Open a design code** to reopen a snapshot. Contact details stay out of the design, URL and saved files.

Run `node --test tests/*.test.cjs construction-set/studio/*.test.cjs` from the repository root to test both designers.

## Run the original standalone designer locally

Open `index.html` in a modern browser. For link sharing or an embedded deployment, serve this directory over HTTP or HTTPS. The app has no build step, package dependencies, external textures or font requests.

## Design workflow

- Set cabinet body width, height, depth and stock thickness in millimetres. Choose individual front panels with **Choose by bay**. The overall size includes the 20 mm feet.
- Older designs with several cabinets reopen with their full layout. To work on one cabinet, pick its bay or panel and use the single-cabinet button at the top of **Configure**. With no selection it uses the first cabinet. Undo restores the layout.
- Use **Save design** for named versions on the current device. A share link embeds an editable snapshot of the design. JSON export/import moves a design between browsers.
- Open **Design specification** for a panel schedule, CSV, dimensioned SVG or printable sheet. Dimensions are nominal. Joinery, fixings, kerf, load capacity and fabrication tolerances require workshop review.

## Viewing and editing

**All panel faces** sets both broad faces of every plywood sheet across all modules, including shelves, dividers, doors and backs. All four cut edges show the plywood layers. A design with several face finishes displays **Mixed finishes**. You can undo a whole-design finish change in one step.

Choose **Individual face** and click a broad face on the model, or select its module, panel and face in the inspector. For example, a shelf can have a vermilion upper face and a natural birch underside. Choose **Both broad faces** to finish the two sides of that sheet together. **Restore default finish** follows the current selection. Saved designs, drawings, parts schedules and sheet planning use these finishes for each module.

Select a bay on the front of the model to edit its front, finish and shelf count. Repeated modules can have different layouts. The bay selector in Construction provides keyboard access and reaches modules behind the front row. Whole-design finish, front layout and shelving controls apply across all modules.

Room view includes a 100 mm skirting board, floorboards and a pair of A5 books on modules large enough to hold them. Assembly isolates the selected module (the first by default). Move the Explode slider and select a part for its nominal size, material and quantity across the design. Use **Inspect → Frame screw** or **Door hinge** for a cropped view of that joint. The clearance hole, countersink, receiving pilot and hinge cup are cut into the 3D panels at their drilling-map coordinates. The slider separates the parts along the fixing axis in the frame close-up.

In Studio and Assembly, orbit above or below the model or use **Underside**. From Room, that button moves to Studio so the floor clears the view. To examine a concealed veneer, choose **Individual face**, select the panel and its lower face and choose **Inspect this face**. **Show whole cabinet** restores the previous cabinet camera.

## Low cabinet workshop detail

**Construction → Joints and fixings** opens the illustrated joints, hardware counts. The current prototype covers independent floor-standing 18 mm plywood cabinets 300–1800 mm wide, 300–750 mm high and 250–600 mm deep. Studio also checks shelf-to-hinge clearance. Fittings stay visible across the full size range. Other configurations have a layout preview and identify which details need development.

- The top and base have matching rows of 7 × 50 mm Confirmats on each upright centreline. The end screws sit 64 mm from the ends of each upright on workshop-size cabinets. Deeper panels add intermediate screws to keep spacing at or below 320 mm. The base screws up into the uprights. The full-width back fits between the caps and screws into the rear edges of both sides and each divider. The outside side faces are clear.
- Open-back modules use two satin Ø4 mm round tension rods between the four corners of the rear opening. A folded-lug shoe spans the cap and side at each corner. Two low shoes and two high shoes put the rod axes 5.5 mm apart. The 17 mm rear allowance keeps the hardware inside the specified depth. The kit calculates the threaded rod lengths, shoe angles and eight rear-edge pilots. Square the frame before snugging the four M4 locking nuts. Prototype the shoes and test the completed module for racking.
- Removable shelves have 1.5 mm fitting clearance each side and four stopped steel pins. The holes are staggered on opposite faces of shared dividers.
- Each 38 × 20 mm foot screws into an M6 insert from below. Gauge the button-head screw against the actual recessed seat before ordering the full batch.
- Doors have a 3 mm perimeter reveal and a 5 mm setback. The Blum 956A1201 straight adapter screws directly to the underside of the top and holds the magnetic 956A1004 TIP-ON. Its axis sits 8 mm below the top. Position the Ø15 mm screw-on catch centre 3 mm further down, leaving its rim 0.5 mm inside the door edge. Keep the rear edge easing there to 0.4 mm maximum and check the catch sits flat on the finished door. The drilling map gives cup centres for left-hung unsprung Blum inset hinges. Transfer the plate screw holes using the actual hardware and jig. Press a door in Studio or Room to test its release independently.

**Drilling map** gives face-relative dimensions and operations for individual panels, with a whole-design CSV for the workshop. **Build sequence** shows the installation order. **Print workshop pack** combines the cut lists, finish pairs, hardware quantities, joint sections and drilling coordinates for the current design. Each stock batch matches both face finishes and the nominal panel thickness. Coloured faces are laminated before cutting. Confirm the finished board thickness, balancing face and machining clearances with the workshop before manufacture. Wide backs run their face grain along the cabinet width. The allowances exclude labour, shipping and site-specific wall fixings.

Build one sample in the intended plywood before releasing a kit. Check bore depths, joint fit, foot screw engagement, door operation and stability, then establish load limits by physical testing.

## Starter kit and sheet planning

The sheet layout groups pieces by the two face finishes and finished stock thickness. It compares straight-cut layouts on 2440 × 1220 mm sheets, allowing a 10 mm perimeter trim and a 4 mm saw kerf. Every piece follows the grain. The planner compares sheet count and reusable offcuts; it does not prove a global optimum.

The header shows a live PLYBOX retail estimate. Finished-kit enquiries go through the existing PLYBOX contact form with a link to the design. Oversize panels need an individual quote.

## Ordering guide

[How to order](https://plybox.xyz/?guide=ordering) explains how to measure, select materials, save a design and request a written quote. The studio opens the guide in a new tab so customers can keep working on their design. `ordering.html` also works as a standalone, script-free page. Its sideboard image is a render of the default studio design, including the feet in its stated height.

The custom domain is served by Carrd. Keep the homepage title, description, ordering link and product copy on that host in sync with the studio. This gives visitors useful information even before the configurator loads.

## Material credit

The locally served face maps are colour-graded derivatives of [Plywood by Rob Tuytel for Poly Haven](https://polyhaven.com/a/plywood), licensed [CC0](https://polyhaven.com/license). The face covers a 500 mm field. The edge map combines photographic strips and a modeled laminate stack. Its layer count is illustrative. The high-resolution face is 4096 × 4096, with a 1024 × 1024 version for constrained devices.

## Source

`model.js` defines the configuration, dimensional rules, module solids and quantities. `renderer.js` draws those solids with WebGL and a Canvas fallback. `drawing.js` projects them into vector drawings. `main.js` binds the editor, local storage and exports.

Saved designs stay in browser storage. Clearing site data removes local copies. Export JSON for a portable backup.

All rights reserved.
