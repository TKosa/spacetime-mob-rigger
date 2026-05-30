# Barricade Upstream Sync

This folder is the sync boundary between:

- standalone Barricade app at `/<repo>/barricade`
- MMO-integrated Barricade runtime in:
  - `frontend/src/ui/BarricadeWindow.ts`
  - `frontend/src/app/subscriptions/barricade.ts`
  - `frontend/src/spacetime/modules/BarricadeModule.ts`
  - `spacetime/src/minigames/barricade.rs`

## One-command sync

From repo root:

```bash
npm --prefix frontend run barricade:sync-upstream
```

This copies the current standalone upstream files into:

- `frontend/src/minigames/barricade/upstream/`

And writes:

- `frontend/src/minigames/barricade/upstream/SYNC_MANIFEST.json`

## What sync gives you

- A stable snapshot of the current standalone Barricade source in the MMO tree.
- Diff-friendly review when upstream changes.
- A clear integration boundary so updates are pull-forward work instead of re-discovery.

## What still requires adapter work

The standalone app uses Supabase/peer relay semantics. MMO integration is Spacetime-authoritative.
So these changes still need translation:

- networking/signaling layer
- room lifecycle/session rules
- server-authoritative reducers/views

UI/CSS/layout updates are typically straightforward using the synced upstream files as source.
