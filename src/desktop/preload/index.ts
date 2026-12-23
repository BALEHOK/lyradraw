import { contextBridge, ipcRenderer } from "electron";
import type { Action, EditorBridge, Snapshot } from "../../contracts/model";

const bridge: EditorBridge = {
  load: () => ipcRenderer.invoke("load"),
  onAction(listener) {
    const deliver = (_event: unknown, action: Action) => listener(action);
    ipcRenderer.on("menu-action", deliver);
    return () => ipcRenderer.removeListener("menu-action", deliver);
  },
  subscribe(listener) {
    const deliver = (_event: unknown, state: Snapshot) => listener(state);
    ipcRenderer.on("snapshot", deliver);
    return () => ipcRenderer.removeListener("snapshot", deliver);
  },
  dispatch: (commands, revision) => ipcRenderer.invoke("dispatch", commands, revision),
  action: action => ipcRenderer.invoke("action", action),
  mcp: access => ipcRenderer.invoke("mcp", access),
};
contextBridge.exposeInMainWorld("lyra", bridge);
