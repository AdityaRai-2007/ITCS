# ITCS — Industrial Transportation Coordination System

A self-contained educational web simulator demonstrating data structures and optimization for warehouse logistics. It is an independent academic project, not a production industrial controller or an official company portal.

## Live demo

[**Launch ITCS in your browser**](https://adityarai-2007.github.io/ITCS/)

No installation or local server required. The warehouse starts in autopilot with sample trips; stop it or send your own robot or shipment to take control. The demo never consumes your shipment queue. Autoplay stops while the tab is hidden and respects reduced-motion preferences.

## Run locally (optional for development)

No dependencies, API key, model download, or backend are required.

```sh
python -m http.server 8080
```

Then open `http://localhost:8080` on the same computer. The legacy HTML filename redirects to the new entry point. Serve the directory over HTTP so JavaScript modules load correctly.

## Implemented features

- **Interface:** responsive midnight/mint dashboard with accessible motion, live status, animated control feedback and automatic sample trips.
- **Warehouse:** 14 × 9 map, one simulated AGV, actual Dijkstra shortest paths, route visualization, dynamic obstacle toggling, unreachable-route handling, pause/resume/reset and speed selection.
- **Dispatch:** Fibonacci min-heap insertion, extract-min and decrease-key; lower scores indicate higher urgency. Invalid, blank, or duplicate shipment IDs are rejected. A dispatched queue item is returned to the queue after an interrupted reload or map reset.
- **Payload:** 0/1 knapsack dynamic programming with selected-item reconstruction, actual packed weight and maximum value.
- **Tour planning:** exact branch-and-bound TSP using an MST lower bound and shortest-path distances from the current map; selected stations, closed tour, measurable expanded/pruned counts and unreachable-route reporting.
- **Event log:** in-memory B+ tree over timestamp keys; inclusive time-range filtering, text search and CSV export. Queue/logs/metrics are saved locally in the browser (500 log records maximum). No cloud service or account is used.
- **Documentation:** three original, newly prepared Word reports describing the current implementation. They are not historical PBL submissions.

## Project structure
- `index.html` — application interface
- `assets/styles.css` — responsive, dependency-free styles
- `src/algorithms.js` — pure algorithm implementations
- `src/app.js` — browser simulation, controls, and storage
- `tests/algorithms.test.js` — automated regression tests
- `reports/` — downloadable technical reports

## Run tests
With Node.js installed: `npm test` (Node's built-in test runner, no installation needed).

The tests compare knapsack against exhaustive subsets across 101 capacities, compare TSP against exhaustive tours across 30 matrices, and exercise heap consolidation/decrease-key, Dijkstra obstacles and B+ tree lookup/range queries.

## Limitations and roadmap

This is an **educational simulation**, with one virtual AGV and a small uniform-cost grid. It does not connect to vehicles, use machine learning, or provide enterprise persistence, authentication, safety certification or telemetry. Distances are grid cells rather than measured meters. The B+ tree is held in memory, not a disk database; local text filtering scans matched records. The original roll number and mentor details are intentionally excluded from the current application and reports. Historical Git commits may still contain previous content; removing that history would require a separate coordinated history rewrite.

Useful future work: multi-AGV collision avoidance and scheduling, configurable weighted graph/station editor, a benchmark dashboard, demand forecasting based on real anonymized datasets, and a separately tested backend for multi-user scenarios.
