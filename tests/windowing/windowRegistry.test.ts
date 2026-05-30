import { beforeEach, describe, expect, it } from 'vitest';
import { WindowRegistry } from '../../src/ui/windowing/WindowRegistry';
import { getWindowPersistenceScope, setWindowPersistenceScope } from '../../src/ui/windowing/WindowPersistence';

function createWindowElements(): {
    container: HTMLDivElement;
    header: HTMLDivElement;
    resizeHandle: HTMLDivElement;
    closeButton: HTMLButtonElement;
} {
    const container = document.createElement('div');
    container.style.position = 'fixed';
    const header = document.createElement('div');
    const resizeHandle = document.createElement('div');
    const closeButton = document.createElement('button');
    container.append(header, resizeHandle, closeButton);
    document.body.appendChild(container);
    return { container, header, resizeHandle, closeButton };
}

describe('WindowRegistry', () => {
    beforeEach(() => {
        document.body.innerHTML = '';
        localStorage.clear();
        setWindowPersistenceScope(null);
    });

    it('does not persist when scope is unset', () => {
        const registry = new WindowRegistry();
        const { container, header, resizeHandle, closeButton } = createWindowElements();
        const handle = registry.register({
            id: 'inventory',
            container,
            header,
            resizeHandle,
            closeButton,
            minWidth: 100,
            minHeight: 100,
            defaultPosition: { x: 10, y: 20 },
            defaultSize: { width: 300, height: 200 },
        });
        handle.setState({ position: { x: 77, y: 88 }, size: { width: 400, height: 300 } });
        handle.setExtras({ windowState: 'open', activeTab: 'items' });
        handle.destroy();
        expect(localStorage.length).toBe(0);
        expect(getWindowPersistenceScope()).toBeNull();
    });

    it('persists and rehydrates with scoped keys', () => {
        setWindowPersistenceScope('alice');
        const registry = new WindowRegistry();
        const first = createWindowElements();
        const handleA = registry.register({
            id: 'codex',
            container: first.container,
            header: first.header,
            resizeHandle: first.resizeHandle,
            closeButton: first.closeButton,
            minWidth: 100,
            minHeight: 100,
            defaultPosition: { x: 0, y: 0 },
            defaultSize: { width: 200, height: 200 },
        });
        handleA.setState({ position: { x: 42, y: 55 }, size: { width: 333, height: 222 } });
        handleA.setExtras({ windowState: 'open', activeTab: 'skills' });
        handleA.destroy();

        const second = createWindowElements();
        const handleB = registry.register({
            id: 'codex',
            container: second.container,
            header: second.header,
            resizeHandle: second.resizeHandle,
            closeButton: second.closeButton,
            minWidth: 100,
            minHeight: 100,
            defaultPosition: { x: 0, y: 0 },
            defaultSize: { width: 200, height: 200 },
        });
        const state = handleB.getState();
        expect(state.position).toEqual({ x: 42, y: 55 });
        expect(state.size).toEqual({ width: 333, height: 222 });
        expect(handleB.getActiveTab()).toBe('skills');
        expect(handleB.getWindowState()).toBe('open');
    });

    it('uses default view-state policy by window id prefix', () => {
        setWindowPersistenceScope('alice');
        const registry = new WindowRegistry();

        const chat = createWindowElements();
        const chatHandle = registry.register({
            id: 'chat-box.alice',
            container: chat.container,
            header: chat.header,
            resizeHandle: chat.resizeHandle,
            closeButton: chat.closeButton,
            minWidth: 100,
            minHeight: 100,
            defaultPosition: { x: 0, y: 0 },
            defaultSize: { width: 200, height: 200 },
        });
        expect(chatHandle.getWindowState()).toBe('open');

        const inventory = createWindowElements();
        const invHandle = registry.register({
            id: 'inventory',
            container: inventory.container,
            header: inventory.header,
            resizeHandle: inventory.resizeHandle,
            closeButton: inventory.closeButton,
            minWidth: 100,
            minHeight: 100,
            defaultPosition: { x: 0, y: 0 },
            defaultSize: { width: 200, height: 200 },
        });
        expect(invHandle.getWindowState()).toBe('closed');
    });

    it('does not fire lifecycle callbacks during rehydrateAll', () => {
        setWindowPersistenceScope('alice');
        const registry = new WindowRegistry();
        const { container, header, resizeHandle, closeButton } = createWindowElements();
        let openCalls = 0;
        let closeCalls = 0;
        const handle = registry.register({
            id: 'debug',
            container,
            header,
            resizeHandle,
            closeButton,
            minWidth: 100,
            minHeight: 100,
            defaultPosition: { x: 0, y: 0 },
            defaultSize: { width: 200, height: 200 },
            onOpen: () => {
                openCalls += 1;
            },
            onClose: () => {
                closeCalls += 1;
            },
        });
        expect(openCalls).toBe(0);
        expect(closeCalls).toBe(0);
        handle.setWindowState('open');
        expect(openCalls).toBe(1);
        handle.setWindowState('closed');
        expect(closeCalls).toBe(1);
        registry.rehydrateAll();
        expect(openCalls).toBe(1);
        expect(closeCalls).toBe(1);
    });

    it('updates dragged window position from pointer events', () => {
        setWindowPersistenceScope('alice');
        const registry = new WindowRegistry();
        const { container, header, resizeHandle, closeButton } = createWindowElements();
        const handle = registry.register({
            id: 'inventory',
            container,
            header,
            resizeHandle,
            closeButton,
            minWidth: 100,
            minHeight: 100,
            defaultPosition: { x: 10, y: 20 },
            defaultSize: { width: 200, height: 200 },
            defaultExtras: { windowState: 'open', activeTab: 'main' },
        });

        header.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: 100, clientY: 100 }));
        window.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: 130, clientY: 145 }));
        window.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));

        expect(handle.getState().position).toEqual({ x: 40, y: 65 });
    });

    it('round-trips custom collapsed metadata through persistence', () => {
        setWindowPersistenceScope('alice');
        const registry = new WindowRegistry();
        const first = createWindowElements();
        const handleA = registry.register({
            id: 'chat-box.alice',
            container: first.container,
            header: first.header,
            resizeHandle: first.resizeHandle,
            closeButton: first.closeButton,
            minWidth: 100,
            minHeight: 100,
            defaultPosition: { x: 0, y: 0 },
            defaultSize: { width: 200, height: 200 },
            defaultExtras: { isCollapsed: false },
        });
        handleA.setExtras({ ...handleA.getExtras(), isCollapsed: true });
        handleA.destroy();

        const second = createWindowElements();
        const handleB = registry.register({
            id: 'chat-box.alice',
            container: second.container,
            header: second.header,
            resizeHandle: second.resizeHandle,
            closeButton: second.closeButton,
            minWidth: 100,
            minHeight: 100,
            defaultPosition: { x: 0, y: 0 },
            defaultSize: { width: 200, height: 200 },
            defaultExtras: { isCollapsed: false },
        });
        expect(handleB.getExtras().isCollapsed).toBe(true);
    });

    it('does not persist windows registered with persistState=false', () => {
        setWindowPersistenceScope('alice');
        const registry = new WindowRegistry();
        const { container, header, resizeHandle, closeButton } = createWindowElements();
        const handle = registry.register({
            id: 'chest-ui.instance.1',
            container,
            header,
            resizeHandle,
            closeButton,
            minWidth: 100,
            minHeight: 100,
            defaultPosition: { x: 10, y: 20 },
            defaultSize: { width: 300, height: 200 },
            persistState: false,
            defaultExtras: { windowState: 'open' },
        });
        handle.setState({ position: { x: 77, y: 88 }, size: { width: 400, height: 300 } });
        handle.setExtras({ windowState: 'open', activeTab: 'main', custom: 'value' });
        handle.destroy();
        expect(localStorage.length).toBe(0);
    });

    it('does not persist transient trade composer windows', () => {
        setWindowPersistenceScope('alice');
        const registry = new WindowRegistry();
        const { container, header, resizeHandle, closeButton } = createWindowElements();
        const handle = registry.register({
            id: 'trade-composer.instance.1',
            container,
            header,
            resizeHandle,
            closeButton,
            minWidth: 100,
            minHeight: 100,
            defaultPosition: { x: 10, y: 20 },
            defaultSize: { width: 300, height: 200 },
            persistState: false,
            defaultExtras: { windowState: 'open' },
        });
        handle.setState({ position: { x: 55, y: 66 }, size: { width: 420, height: 310 } });
        handle.setExtras({ windowState: 'closed', activeTab: 'main' });
        handle.destroy();
        expect(localStorage.length).toBe(0);
    });
});
