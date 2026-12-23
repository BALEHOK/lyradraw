import { type Project, type Command, type Snapshot, type Action, type ProjectFiles, type DocumentSession } from "../contracts/model";
import { change } from "../core/commands";
import { blank, example } from "./example";

export class Session implements DocumentSession {
  private current = example();
  private saved = this.current;
  private path?: string;
  private revision = 0;
  private undo: Project[] = [];
  private redo: Project[] = [];
  private listeners = new Set<(state: Snapshot) => void>();
  private busy = false;

  constructor(private files: ProjectFiles, private onReplace: () => void = () => {}) {}

  snapshot(): Snapshot {
    return {
      project: this.current, revision: this.revision,
      dirty: this.saved !== this.current, fileName: this.path?.split("/").pop(),
      canUndo: this.undo.length > 0, canRedo: this.redo.length > 0,
    };
  }

  subscribe(listener: (state: Snapshot) => void) {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  private publish() {
    this.revision++;
    const state = this.snapshot();
    for (const listener of this.listeners) listener(state);
    return state;
  }

  dispatch(commands: Command[], revision: number) {
    if (this.busy) throw new Error("Finish the file operation first.");
    if (revision !== this.revision) throw new Error("The diagram changed. Read the latest version and try again.");
    const next = change(this.current, commands);
    this.undo.push(this.current);
    if (this.undo.length > 100) this.undo.shift();
    this.redo = [];
    this.current = next;
    return this.publish();
  }

  async action(action: Action): Promise<Snapshot> {
    if (this.busy) throw new Error("Finish the file operation first.");
    this.busy = true;
    try {
      if (action === "undo" || action === "redo") {
        const [source, target] = action === "undo" ? [this.undo, this.redo] : [this.redo, this.undo];
        const next = source.pop();
        if (!next) return this.snapshot();
        target.push(this.current);
        this.current = next;
      } else if (action === "save" || action === "saveAs") {
        const path = await this.files.save(this.current, action === "save" ? this.path : undefined);
        if (!path) return this.snapshot();
        this.path = path;
        this.saved = this.current;
      } else if (action === "new" || action === "open" || action === "example") {
        if (this.current !== this.saved && !await this.files.confirmDiscard()) return this.snapshot();
        const loaded = action === "open" ? await this.files.open()
          : { project: action === "new" ? blank() : example(), path: undefined };
        if (!loaded) return this.snapshot();
        this.onReplace();
        this.path = loaded.path;
        this.current = this.saved = loaded.project;
        this.undo = [];
        this.redo = [];
      } else throw new Error("Unknown file action.");
      return this.publish();
    } finally {
      this.busy = false;
    }
  }
}
