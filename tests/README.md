# Frontend Unit Tests

This folder contains frontend-only unit tests.

## Scope
- Uses `jsdom` and test doubles/mocks.
- Does not require a live SpacetimeDB backend.
- Integration tests that hit backend + frontend stay in top-level `tests/`.

## Run
From `tests/` workspace:

```bash
cd tests
npm run test:frontend
```

Watch mode:

```bash
cd tests
npm run test:frontend:watch
```

## Layout
```text
frontend/tests/
├── frontend_client_interaction/
└── map_movement/
```
