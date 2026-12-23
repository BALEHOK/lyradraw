import { projectSchema, type ProjectFiles } from "../contracts/model";

export interface FilePort {
  chooseOpen(): Promise<string | undefined>;
  chooseSave(name: string): Promise<string | undefined>;
  read(path: string): Promise<string>;
  write(path: string, contents: string): Promise<void>;
  confirmDiscard(): Promise<boolean>;
}

export function jsonFiles(port: FilePort): ProjectFiles {
  return {
    async open(recentPath) {
      const path = recentPath ?? await port.chooseOpen();
      if (!path) return;
      const raw = await port.read(path);
      try {
        return { path, project: projectSchema.parse(JSON.parse(raw)) };
      } catch {
        throw new Error("This file is not a valid LyraDraw v1 project.");
      }
    },
    async save(project, path) {
      const target = path ?? await port.chooseSave(project.title.replace(/[\\/:]/g, "-") + ".json");
      if (!target) return;
      await port.write(target, JSON.stringify(project, null, 2) + "\n");
      return target;
    },
    confirmDiscard: () => port.confirmDiscard(),
  };
}
