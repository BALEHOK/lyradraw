import { jsonFiles } from "../storage/json";
import { Session } from "../session/session";
import type { EditorBridge } from "../contracts/model";
import example from "../../diagrams/lyradraw.json";

// Every test gets fresh dialogs and files. Only the OS boundary is simulated.
export function memory() {
  const disk = {
    path: "diagram.json", files: new Map([["diagram.json", JSON.stringify(example)]]),
    get contents() { return this.files.get(this.path) ?? ""; },
    set contents(value: string) { this.files.set(this.path, value); },
    cancel: false, discard: true, failWrite: false,
  };
  const session = new Session(jsonFiles({
    chooseOpen: async () => disk.cancel ? undefined : disk.path,
    chooseSave: async () => disk.cancel ? undefined : disk.path,
    read: async path => {
      const contents = disk.files.get(path);
      if (contents === undefined) throw new Error("File not found");
      return contents;
    },
    write: async (path, data) => {
      if (disk.failWrite) throw new Error("Write failed");
      disk.files.set(path, data);
    },
    confirmDiscard: async () => disk.discard,
  }));
  const bridge: EditorBridge = {
    load: async () => session.snapshot(),
    subscribe: callback => session.subscribe(callback),
    dispatch: async (...args) => session.dispatch(...args),
    action: action => session.action(action),
    mcp: async () => ({access: "off"}),
  };
  return { disk, bridge, session };
}

export async function withDiagram() {
  const setup = memory();
  const { revision } = await setup.session.action("open");
  return { ...setup, revision };
}
