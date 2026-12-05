// SPDX-License-Identifier: GPL-2.0-or-later

import Shell from 'gi://Shell';

import {getAppFavorites} from 'resource:///org/gnome/shell/ui/appFavorites.js';

import {SignalTracker} from '../signals.js';
import {relevantWindows} from './windows.js';

export interface DockListOptions {
    showFavorites: boolean;
    showRunning: boolean;
    isolateWorkspaces: boolean;
}

export interface DockItem {
    appId: string;
    app: Shell.App;
    running: boolean;
}

function appIdOf(app: Shell.App): string | null {
    const appId = app.get_id();
    if (appId.length === 0)
        return null;
    return appId;
}

export class DockModel {
    constructor(tracker: SignalTracker, onChanged: () => void) {
        const favorites = getAppFavorites();
        tracker.connect(favorites, 'changed', () => {
            onChanged();
        }, this);

        const appSystem = Shell.AppSystem.get_default();
        tracker.connect(appSystem, 'installed-changed', () => {
            onChanged();
        }, this);
        tracker.connect(appSystem, 'app-state-changed', () => {
            onChanged();
        }, this);

        const workspaceManager = global.workspace_manager;
        tracker.connect(workspaceManager, 'active-workspace-changed', () => {
            onChanged();
        }, this);
        tracker.connect(workspaceManager, 'workspace-switched', () => {
            onChanged();
        }, this);
    }

    getItems(options: DockListOptions): DockItem[] {
        const items: DockItem[] = [];
        const seen = new Set<string>();
        const workspace = global.workspace_manager.get_active_workspace();

        const push = (app: Shell.App): void => {
            const appId = appIdOf(app);
            if (appId === null || seen.has(appId))
                return;
            seen.add(appId);
            items.push({
                appId,
                app,
                running: relevantWindows(app, options.isolateWorkspaces).length > 0,
            });
        };

        if (options.showFavorites) {
            for (const app of getAppFavorites().getFavorites())
                push(app);
        }

        if (options.showRunning) {
            for (const app of Shell.AppSystem.get_default().get_running()) {
                if (options.isolateWorkspaces && workspace && !app.is_on_workspace(workspace))
                    continue;
                push(app);
            }
        }

        return items;
    }
}
