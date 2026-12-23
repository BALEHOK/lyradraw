import { jsonFiles } from "../storage/json";
import { Session } from "../session/session";
import type { EditorBridge } from "../contracts/model";

// Every test gets fresh dialogs and files. Only the OS boundary is simulated.
export function memory() {
  const disk = { contents: "", cancel: false, discard: true, failWrite: false };
  const session = new Session(jsonFiles({
    chooseOpen: async () => disk.cancel ? undefined : "diagram.json",
    chooseSave: async () => disk.cancel ? undefined : "diagram.json",
    read: async () => disk.contents,
    write: async (_, data) => {
      if (disk.failWrite) throw new Error("Write failed");
      disk.contents = data;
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
