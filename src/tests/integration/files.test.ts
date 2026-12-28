import { expect, it } from "vitest";
import { memory } from "../memory";

it("shows only the file name in save notifications on Windows", async () => {
  const {session, disk} = memory();
  disk.path = "C:\\Projects\\design.json";
  const saved = await session.action("saveAs");
  expect(saved.fileName).toBe("design.json");
  expect(saved.recentFiles).toEqual([disk.path]);
});

it("starts blank and creates a fresh empty diagram without a special example action", async () => {
  const {session} = memory();
  const initial = session.snapshot();
  expect(initial.project.diagrams).toEqual([{ id:"overview", blocks:[], links:[] }]);
  expect(initial).toMatchObject({ dirty:false, canUndo:false, recentFiles:[] });
  const next = await session.action("new");
  expect(next.project.id).not.toBe(initial.project.id);
  expect(next.project.diagrams).toEqual(initial.project.diagrams);
});

it("tracks ten distinct paths by successful use and reads the latest version from each path", async () => {
  const {session,disk} = memory();
  const paths = Array.from({length:11}, (_,i) => `/folder-${i}/diagram.json`);
  for (const path of paths) {
    disk.path = path;
    await session.action("saveAs");
  }
  expect(session.snapshot().recentFiles).toEqual(paths.slice(1).reverse());
  disk.path = paths[1];
  disk.contents = JSON.stringify({...session.snapshot().project, title:"Updated outside LyraDraw"});
  disk.path = paths[9];
  await session.action("open");
  expect(session.snapshot().recentFiles[0]).toBe(paths[9]);
  disk.cancel = true;
  const reopened = await session.action({type:"openRecent", path:paths[1]});
  expect(reopened.project.title).toBe("Updated outside LyraDraw");
  expect(reopened.recentFiles.slice(0,3)).toEqual([paths[1], paths[9], paths[10]]);
  expect(reopened.recentFiles).toHaveLength(10);
  expect(JSON.stringify(reopened.project)).not.toContain("/folder-");
  await session.action("clearRecent");
  expect(session.snapshot().recentFiles).toEqual([]);
  expect(session.snapshot().project).toEqual(reopened.project);
});

it("protects unsaved edits and history on cancellation, missing files and unlisted paths", async () => {
  const {session,disk} = memory();
  await session.action("save");
  const recent = {type:"openRecent", path:disk.path} as const;
  await session.action("new");
  const edited = session.dispatch([{type:"rename",title:"Unsaved"}], session.snapshot().revision);
  disk.discard = false;
  expect(await session.action(recent)).toEqual(edited);
  disk.discard = true;
  disk.files.delete(disk.path);
  await expect(session.action(recent)).rejects.toThrow("not found");
  await expect(session.action({type:"openRecent", path:"other.json"})).rejects.toThrow("recent");
  disk.contents = "invalid";
  await expect(session.action(recent)).rejects.toThrow("valid LyraDraw");
  disk.path = "other.json";
  disk.cancel = true;
  expect(await session.action("saveAs")).toEqual(edited);
  disk.cancel = false;
  disk.failWrite = true;
  await expect(session.action("saveAs")).rejects.toThrow("Write failed");
  expect(session.snapshot()).toEqual(edited);
});
