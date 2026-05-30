// Main client
export { SpaceTimeClient, type SpaceTimeClientOptions } from './SpaceTimeClient';

// Types
export * from './types';

// Modules (for advanced use cases)
export { AuthModule } from './modules/AuthModule';
export { PlayerModule } from './modules/PlayerModule';
export { MapModule } from './modules/MapModule';
export { IntentModule } from './modules/IntentModule';
export { InventoryModule } from './modules/InventoryModule';
export { SocialModule, type ChatMessage } from './modules/SocialModule';
export { GameTickModule } from './modules/GameTickModule';
export { AdminModule } from './modules/AdminModule';

// Core infrastructure (for testing/extension)
export { ConnectionManager, type ConnectionManagerOptions } from './core/ConnectionManager';
export { ReducerClient, type ReducerConfirmationOptions } from './core/ReducerClient';
export { SubscriptionFactory, type SubscriptionHandle, type SubscriptionConfig } from './core/SubscriptionFactory';

// Config
export { type SpaceTimeConfig, loadSpaceTimeConfig } from './config';
