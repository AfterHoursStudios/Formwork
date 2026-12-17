# Formwork

A browser-based 3D modeler in the spirit of SketchUp. It's a single static page (`index.html`) with no build step; the 3D engine (three.js) and the solid-geometry library (three-bvh-csg) load from the jsDelivr CDN.

## Features

- Units: meters, centimeters, millimeters, decimal inches, fractional inches (type 3/16, 1 3/16 or 1-3/16") and feet; any value can carry its own unit, like 5mm or 1' 6"
- Draw rectangles, circles, polygons, arcs and open paths on the ground or on any face
- Push/Pull faces, including faces of cut, joined or swept solids
- Cut windows, doors and holes by pushing a shape into a solid
- Union, Subtract and Intersect
- Follow Me sweeps, Offset, Move/Copy with arrays, Rotate on any axis, Flip, and a Scale tool with handles for even scaling or one-way stretching
- Chamfer and round: whole objects, single edges, inside corners, and whole rims (countersinks)
- Screw threads on cylinders with standard presets: ISO metric coarse and fine, UNC, UNF, UNEF, BSW, BSF, BSPP, BSPT and NPT (tapered pipe threads taper 1 in 16); subtract one from a solid to tap a hole
- Saved dimension labels that follow the unit setting
- Guide points and guide lines from the Tape tool, with snapping; text notes with leader lines
- Components: linked copies that update together when one is edited
- Materials: wood, brick, concrete, tile, grass, brushed metal and glass, at real-world scale
- Tags (layers) to show and hide sets of objects
- Saved scenes (camera views) and a parallel-projection toggle for plans and elevations
- Sun and shadows from real solar angles: time, month, latitude and north direction
- Groups, outliner, hide/show, section cut
- Typed dimensions in m, cm, mm or ft; snapping and axis locks
- Area, volume (with litres) and surface area in the info panel, with totals for several objects
- Import images as scaled tracing underlays, and STL/OBJ models as solids
- Save the view as a PNG at screen size, 2× or 4×, with dimensions and notes drawn in
- Undo/redo, autosave in the browser, project import/export, OBJ/STL/glTF export

## Background worker

Cutting and joining run in a Web Worker so the page stays responsive. Its source is `src/csg-worker.js`; it's bundled and embedded into `index.html` by `build-worker.sh` (needs `npm i three@0.160.0 three-bvh-csg@0.0.16 three-mesh-bvh@0.7.3 esbuild`). If the worker can't start, the app does the work on the main thread instead.

## Run locally

Any static file server works:

```sh
npx serve .
# or
python3 -m http.server 8000
```

## Deploy on Cloudflare Pages

Connect this repository in Cloudflare Pages with **no build command** and **build output directory `/`**. Every push to `main` then deploys automatically.

## Loose geometry (SketchUp style)

Everything you draw is loose edges and faces until you group it:

- Drawing tools: Line, Arc, Rectangle, Rotated Rectangle, Circle, Polygon (type 8s for 8 sides), Pie and Freehand.
- Snapping: the cursor snaps to endpoints, midpoints and centers, onto edges, guide lines and the red/green/blue axes, and to the intersection wherever any two of those cross.
- Measurements box: type [x,y,z] for an exact point or <x,y,z> for an offset (Line and Move; x red, y green, z blue), 5x / *5 / /5 arrays after a copy, 12s for arc segments, 2r for an arc radius, slopes like 1:12 for Rotate and Protractor, and any value with its own unit (20', 35mm).
- Locks: arrow keys lock red/green/blue, Down locks parallel or perpendicular to the last (or hovered) edge, holding Shift locks the current direction, and Alt cycles inferences on / off / parallel-perpendicular only (Line tool). Snaps onto geometry inside a closed group show in magenta. Rectangles snap to squares and golden sections.
- While drawing lines, ends you hover are remembered: a dotted guide shows when the cursor lines up with one along an axis, and the line snaps perpendicular or parallel to the last edge, so square corners are easy.
- Lines that close a flat loop make a face; a line across a face splits it; a loop inside a face makes a hole.
- Left-drag a box to select: left to right picks what's fully inside, right to left picks anything it touches (groups as a whole). Middle-drag orbits, Shift+middle or right-drag pans, the wheel zooms; the left button only orbits with the Orbit tool.
- Click picks one face or edge (a whole circle or arc at once), double-click adds what touches it, triple-click picks everything connected. Delete removes just that: deleting an edge takes its faces with it, deleting a face keeps its edges. The Eraser removes edges.
- Guides (Tape tool, T): click an edge or a red/green/blue axis and move away for a guide line parallel to it, or click a point for a guide point; type a distance to set it. Drawing snaps to guides and to where they cross. Select a guide and press Delete, or use the Eraser.
- Protractor: click a center and a base line, then turn to an angle (snaps every 15°, or type degrees or a slope like 1:2) to leave an angled guide line.
- Push/Pull snaps to other geometry: hover another face (parallel to the one you're pushing), an edge or a corner and it stops level with it.
- Push/Pull works on any loose face: a cap whose sides run straight just moves, otherwise new sides are made; pushing onto the far side cuts a hole through. Curved sides shade smoothly.
- Move and Rotate work on the selected faces and edges, and connected geometry stretches along; Ctrl-copies weld onto what they touch.
- SketchUp keys (on by default, switch off under Keyboard shortcuts): H pans, G makes a component (Ctrl+G groups), K shows back edges. Double-click the wheel to centre the view on a point.
- Tool modifiers like SketchUp: double-click repeats the last Push/Pull or Offset on another face; Ctrl with Push/Pull keeps the original face; Eraser with Shift hides, Ctrl softens, Ctrl+Shift unsoftens; Paint with Alt picks up a paint, Ctrl fills connected faces of the same paint, Shift replaces that paint everywhere.
- Camera tools: Orbit (O), Pan, Zoom (Z), Zoom window, Zoom extents (Shift+Z or Fit), Look around and Walk.
- Unpainted faces show their back in blue-grey, like SketchUp. Reverse faces turns faces round; Flip along red/green/blue mirrors the selection (right-click menu).
- Face styles (the Style button): Textures, Colors, Monochrome, Hidden line, Wireframe; plus an X-ray toggle to see through faces.
- 3D Text: type text, pick a font, height and extrusion (or flat, or outlines only), then click to place it as a group.
- Axes tool: click a new origin, the red direction and the green side; drawing, inference and the grid follow. Right-click › Reset axes puts them back.
- Right-click opens a menu like SketchUp's: Explode, Edit group, Make group, Make component, Hide, Erase, Soften/Hide edges, Intersect faces.
- Make Group (G) wraps the selection into a group; Explode (Shift+G) puts a group's geometry back. Explode also turns older solid objects (and imported meshes) into editable edges and faces.
- Offset, Scale, Follow Me, Chamfer/Round and Thread all work on loose geometry: Follow Me sweeps a face along picked edges (or along a face's border, or the line you click), Chamfer and Round cut one edge or a whole rim of a closed solid, and Thread replaces a loose cylinder with a threaded one.
- Solid tools on groups: Union, Subtract, Intersect, Outer shell, Trim (the first solid cuts the others and stays) and Split (two solids become each minus the other plus the overlap); also in the right-click menu.
- Union, Subtract and Intersect take groups; the result comes back as an editable group. 3D export keeps each face's paint.
- Thread turns a loose cylinder into a light, editable threaded cylinder inside a group (double-click the group to change the size or pitch).
- Edges can be softened (smooth shading, no line) or hidden; Shift+H shows hidden edges again. Intersect faces adds edges where picked faces cut through other faces, and Intersect with model does the same for a group against the loose geometry.
- The sample model and imported STL/OBJ files come in as groups of edges and faces.

`src/brep.js` is the engine; `python3 build-brep.py` copies it into `index.html`, and `node tests/brep.test.mjs` runs its tests (needs `three` in `node_modules`).
- **Entity Info for loose geometry**: edit a single edge's length, a circle or arc's radius, a free circle's segment count, and soft/hidden flags for selected edges. Right-click an edge for **Divide…** (type the number of parts), **Weld edges** (join a chain into one curve) and **Explode curve**.
- **Group editing like SketchUp**: while you edit inside a group or component, everything else is greyed out. Right-click a group or object to **Lock** it (red outline; it can't be moved, rotated, scaled, erased or opened) and **Unlock** it again. **G** now makes a component from loose geometry too.
- **Camera**: a **Views ▾** menu adds Back, Left and Bottom views, **Previous/Next view** (camera history), **Position camera** (click where to stand; eye goes 5′6″ up, then type a new eye height) and **Field of view** (type `45deg` or a lens like `35mm` in the Zoom tool).
- **Soften Edges panel**: select faces or edges and drag the angle slider (with an optional *Soften coplanar*) to soften and smooth every edge where faces meet at less than that angle. **Views ▾ → Hidden geometry** shows soft and hidden edges as dashed lines and hidden objects greyed out.
- **Section plane options**: cut horizontally, along red or along green; **Reverse** shows the other side; **Align view** looks straight at the cut; **Slice to group** makes a group of edges where the cut passes through the model.
- **Text leaders fill themselves in**: pointing at an endpoint gives its coordinates, an edge its length, a face its area, and a group or component its name. Edit the text in the panel as before.
- **Move: tap Ctrl to copy** (Option on a Mac), before or during a move, like SketchUp. Copy stays on until you tap Ctrl again; the copy button shows its state.
- **Move snapping**: before you click, Move shows what it will grab (endpoint, midpoint, circle centre, face centre or a point on an edge, magenta inside groups), and while moving it snaps to the same points on everything else. Face centres also work in Rotate, Scale, Tape, Text, Dimension and Protractor.
