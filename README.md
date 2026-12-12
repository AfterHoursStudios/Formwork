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

## Loose geometry engine (in progress)

`src/brep.js` holds the SketchUp-style geometry engine: a shared web of vertices, edges and faces with holes. Lines that close a flat loop make a face, a line across a face splits it, and deleting an edge removes the faces that use it (flat neighbours merge back into one). `python3 build-brep.py` copies it into `index.html`; `node tests/brep.test.mjs` runs its tests (needs `three` in `node_modules`).
