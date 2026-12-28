import { type Project, type Command, type Snapshot, type Action, type ProjectFiles, type DocumentSession } from "../contracts/model";
import { change } from "../core/commands";

function blank(): Project {
  return {
    version: 1, id: crypto.randomUUID(), title: "Untitled diagram", root: "overview",
    diagrams: [{ id: "overview", blocks: [], links: [] }],
  };
}

export class Session implements DocumentSession {
  private current = blank();
  private saved = this.current;
  private path?: string;
  private revision = 0;
  private undo: Project[] = [];
  private redo: Project[] = [];
  private listeners = new Set<(state: Snapshot) => void>();
  private busy = false;

  constructor(private files: ProjectFiles, private onReplace: () => void = () => {},
              private recentFiles: readonly string[] = []) {}

  private remember(path: string) {
    if (this.recentFiles[0] === path) return;
    this.recentFiles = [path, ...this.recentFiles.filter(file => file !== path)].slice(0, 10);
  }

  snapshot(): Snapshot {
    return {
      project: this.current, revision: this.revision,
      dirty: this.saved !== this.current, fileName: this.path?.split(/[\\/]/).pop(),
      recentFiles: this.recentFiles,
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
      } else if (action === "clearRecent") {
        this.recentFiles = [];
      } else if (action === "save" || action === "saveAs") {
        const path = await this.files.save(this.current, action === "save" ? this.path : undefined);
        if (!path) return this.snapshot();
        this.path = path;
        this.remember(path);
        this.saved = this.current;
      } else if (action === "new" || action === "open" || action?.type === "openRecent") {
        const recent = typeof action === "object" ? action.path : undefined;
        if (typeof action === "object" && !this.recentFiles.includes(action.path))
          throw new Error("This file is no longer in the recent files list.");
        if (this.current !== this.saved && !await this.files.confirmDiscard()) return this.snapshot();
        const loaded = action === "new" ? { project: blank(), path: undefined } : await this.files.open(recent);
        if (!loaded) return this.snapshot();
        this.onReplace();
        this.path = loaded.path;
        if (loaded.path) this.remember(loaded.path);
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
