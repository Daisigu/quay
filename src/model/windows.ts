// SPDX-License-Identifier: GPL-2.0-or-later

import Meta from 'gi://Meta';
import Shell from 'gi://Shell';

export function relevantWindows(app: Shell.App, isolateWorkspaces: boolean): Meta.Window[] {
    const workspace = global.workspace_manager.get_active_workspace();
    const workspaceIndex = workspace?.index() ?? -1;
    return app.get_windows().filter(window => {
        if (window.is_skip_taskbar())
            return false;
        if (!isolateWorkspaces)
            return true;
        if (window.is_on_all_workspaces())
            return true;
        return window.get_workspace()?.index() === workspaceIndex;
    });
}
