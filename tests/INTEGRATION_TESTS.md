# Integration Tests

Integration tests connect to a real SpacetimeDB instance and verify that reducers work correctly end-to-end.

## Two Ways to Run Integration Tests

### Option A: Fresh Test Instance (Recommended)

Automatically starts a fresh, isolated SpacetimeDB instance for testing:

```bash
cd tests
npm run test:frontend:integration:fresh
```

This script:
- ✅ Starts a fresh SpacetimeDB instance in-memory (port 3001)
- ✅ Publishes the module and sets up admin user
- ✅ Runs all integration tests
- ✅ Automatically cleans up when done
- ✅ No interference with your dev/prod database

**No setup required!** Just run the command.

### Option B: Use Existing Database

Run tests against your current dev/prod database:

```bash
cd tests
npm run test:frontend:integration
```

**⚠️ WARNING**: This approach:
- Creates real data (guilds, players, etc.)
- Leaves test artifacts (like `_testGuild`) in your database
- May interfere with other operations if run concurrently

## Setup (Option B Only)

### 1. Ensure Database is Running

Make sure your SpacetimeDB instance is running and accessible:

```bash
# Check that your database is running
# The tests will use the connection from your .env file
```

### 2. Configure Environment

Integration tests use your existing `.env` file. Make sure it's configured with:
- `VITE_SPACE_TIME_ENDPOINT` - Your database endpoint
- `VITE_SPACE_TIME_USERNAME` - Login username
- `VITE_SPACE_TIME_PASSWORD` - Login password
- All other required config values

Optionally, you can create a `.env.test` file (inside the `tests/` directory) to override specific values:

```bash
cd tests
# Option A: Symlink to use same config
ln -s .env .env.test

# Option B: Copy and customize
cp .env .env.test
# Edit .env.test if you want different values for testing
```

### 3. Ensure Admin User Exists

The integration tests require a logged-in user. Make sure the user specified in your `.env` file (`VITE_SPACE_TIME_USERNAME`) is registered in the database.

## Running Tests

### Run All Integration Tests

```bash
cd tests
npm run test:frontend:integration
```

### Run Specific Integration Test

```bash
cd tests
npx vitest run guild_social/integration.guild.test.ts
```

### Run in Watch Mode

```bash
cd tests
npx vitest watch guild_social/integration.guild.test.ts
```

## How Integration Tests Work

Integration tests:
1. **Connect** to a real SpacetimeDB instance
2. **Login** with test credentials
3. **Call reducers** (e.g., `create_guild`)
4. **Subscribe** to database tables/views to verify results
5. **Check system messages** sent via chat for success/error messages

Example from `integration.guild.test.ts`:
- Calls `createGuild("_testGuild")`
- Subscribes to chat messages to capture system response
- Verifies the message is `"Created guild '_testGuild'"`
- Calls `createGuild("_testGuild")` again
- Verifies the error message is `"Guild '_testGuild' already exists"`

## Cleanup

Integration tests will leave data in your database. To clean up test artifacts:

**Option A: Manual cleanup via application**
- Use the app UI to delete the `_testGuild` guild

**Option B: Clear entire database** (⚠️ destroys all data)
```bash
# From spacetime/ directory
spacetime publish --clear-database
```

**Option C: SQL cleanup** (if you have SQL access)
```bash
# Delete specific test guild
DELETE FROM guilds WHERE name = '_testGuild';
DELETE FROM guild_members WHERE guild_id IN (SELECT guild_id FROM guilds WHERE name = '_testGuild');
```

## Troubleshooting

### Tests timeout
- Ensure SpacetimeDB is running
- Check the endpoint in `.env.test` is correct
- Verify network connectivity to the database

### Login fails
- Ensure the admin user exists in the test database
- Check credentials in `.env.test` match registered user

### System messages not received
- Verify the chat subscription is working
- Check that `send_system_message` in the reducer is being called
- Look at server logs for reducer execution

### Guild already exists error on first test
- Clear the test database or manually delete the `_testGuild` guild
- Run `spacetime publish --clear-database <test-database-name>`

## Writing New Integration Tests

1. Create a new file: `tests/guild_social/integration.<feature>.test.ts`
2. Use the `SpaceTimeClient` to connect and call reducers
3. Subscribe to relevant tables/views to verify state changes
4. Use system messages (via chat) to verify success/error responses
5. Add cleanup logic in `afterAll` if needed

Example structure:
```typescript
import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import { SpaceTimeClient } from '../../frontend/src/spacetime/SpaceTimeClient';
import { loadSpaceTimeConfig } from '../../frontend/src/spacetime/config';

describe('My Feature Integration', () => {
  let client: SpaceTimeClient;

  beforeAll(async () => {
    const config = loadSpaceTimeConfig();
    client = new SpaceTimeClient({ config });
    await client.connect();
    await client.login({ username: config.username, password: config.password ?? '' });
  });

  afterAll(async () => {
    await client.disconnect();
  });

  it('should do something', async () => {
    // Call reducer
    await client.someReducer();

    // Verify results
    // ...
  });
});
```
