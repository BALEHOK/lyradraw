import { describe, it, expect } from "vitest";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { withDiagram } from "../memory";
import { createMcp } from "../../mcp/server";
import type { Command, Snapshot } from "../../contracts/model";

const addClient: Command = { type:"extend", diagram:"overview", block:"desktop", side:"bottom", newId:"client", label:"Client" };
const rename: Command = { type:"rename", title:"Client architecture" };

describe("document session with in-memory files", () => {
  it("creates a linked neighbor, chooses a free position, and undoes the whole edit", async () => {
    const {session,revision} = await withDiagram();
    const {project} = session.dispatch([addClient, {...addClient, newId:"second"}], revision);
    const page = project.diagrams[0];
    expect(page.blocks).toHaveLength(10);
    expect(page.links).toHaveLength(9);
    expect(page.blocks.at(-2)).toMatchObject({id:"client", x:0, y:188});
    expect(page.blocks.at(-1)!.y).toBeGreaterThan(470);
    expect(page.links.at(-2)).toMatchObject({from:"desktop",to:"client",fromSide:"bottom",toSide:"top"});
    return expect(session.action("undo")).resolves.toMatchObject({ dirty:false, canUndo:false, canRedo:true });
  });

  it("round-trips nested systems in one JSON document and accepts the latest saved version", async () => {
    const {session,disk,revision} = await withDiagram();
    const next = session.dispatch([rename,
      {type:"system", diagram:"local-engine", block:"core", child:"api"},
      {type:"add",diagram:"api",block:{id:"auth",label:"Auth",x:10,y:20,color:"sand"}},
    ],revision);
    const saved = await session.action("save");
    expect(saved.dirty).toBe(false);
    expect(JSON.parse(disk.contents)).toEqual(next.project);
    await session.action("new");
    disk.contents = disk.contents.replace("Client architecture","Updated elsewhere");
    const opened = await session.action("open");
    expect(opened.project.title).toBe("Updated elsewhere");
    expect(opened.project.diagrams.at(-1)?.blocks[0].label).toBe("Auth");
    expect(opened.canUndo).toBe(false);
    expect(opened.fileName).toBe("diagram.json");
  });

  it("retains edits on cancellation, invalid input and a failed write", async () => {
    const {session,disk,revision} = await withDiagram();
    const current = session.dispatch([addClient],revision);
    disk.discard = false;
    expect(await session.action("new")).toEqual(current);
    disk.discard = true;
    disk.cancel = true;
    expect(await session.action("saveAs")).toEqual(current);
    disk.cancel = false;
    disk.contents = "broken";
    await expect(session.action("open")).rejects.toThrow("valid LyraDraw");
    disk.failWrite = true;
    await expect(session.action("save")).rejects.toThrow("Write failed");
    expect(session.snapshot()).toEqual(current);
  });

  it("rejects duplicate IDs, broken links and hierarchy cycles without partial changes", async () => {
    const {session, disk,revision} = await withDiagram();
    const before = session.snapshot();
    expect(() => session.dispatch([rename,addClient,addClient],revision)).toThrow();
    expect(() => session.dispatch([rename,{type:"connect",diagram:"overview",
      link:{id:"bad",from:"desktop",to:"missing",fromSide:"right",toSide:"left"}}],revision)).toThrow();
    const corrupted = structuredClone(before.project);
    corrupted.diagrams[0].blocks[0].system = corrupted.root;
    disk.contents = JSON.stringify(corrupted);
    await expect(session.action("open")).rejects.toThrow();
    expect(session.snapshot()).toEqual(before);
  });

  it("moves either arrow endpoint in place and undoes each move separately", async () => {
    const {session,revision} = await withDiagram();
    const original = session.snapshot().project;
    const first = original.diagrams[0].links[0];
    const move: Command = {type:"reconnect", diagram:"overview", link:first.id, end:"to", block:"local", side:"top"};
    const moved = session.dispatch([move], revision);
    expect(moved.project.diagrams[0].links).toEqual([{...first, to:"local"}, ...original.diagrams[0].links.slice(1)]);
    const second = session.dispatch([{...move, end:"from", block:"web", side:"bottom"}], moved.revision);
    expect(second.project.diagrams[0].links[0]).toEqual({...first, from:"web", fromSide:"bottom", to:"local"});
    expect((await session.action("undo")).project).toEqual(moved.project);
    expect((await session.action("undo")).project).toEqual(original);
    expect((await session.action("redo")).project).toEqual(moved.project);
  });

  it("rejects duplicate, self and missing connections without losing the original arrow", async () => {
    const {session,revision} = await withDiagram();
    const before = session.snapshot();
    const move: Command = {type:"reconnect", diagram:"overview", link:"desktop-editor", end:"from", block:"web", side:"right"};
    expect(() => session.dispatch([move], revision)).toThrow("already connected");
    expect(() => session.dispatch([{...move, block:"editor"}], revision)).toThrow("Invalid arrow endpoints");
    expect(() => session.dispatch([{...move, block:"missing"}], revision)).toThrow("Invalid arrow endpoints");
    expect(() => session.dispatch([{...move, link:"missing"}], revision)).toThrow("Arrow not found");
    expect(session.snapshot()).toEqual(before);
  });

  it("deletes only the subsystem tree and preserves the parent block, arrows and sibling system", async () => {
    const {session,revision} = await withDiagram();
    const before = session.dispatch([
      {type:"system", diagram:"local-engine", block:"core", child:"api"},
      {type:"add", diagram:"api", block:{id:"auth",label:"Auth",x:10,y:20,color:"sand"}},
    ], revision);
    const op: Command = {type:"deleteSubsystem", diagram:"overview", block:"engine"};
    const next = session.dispatch([op], before.revision);
    const expected = structuredClone(before.project);
    expected.diagrams = expected.diagrams.filter(d => d.id !== "local-engine" && d.id !== "api");
    delete expected.diagrams[0].blocks.find(b => b.id === "engine")!.system;
    expect(next.project).toEqual(expected);
    expect(() => session.dispatch([op], next.revision)).toThrow("not a system");
    expect((await session.action("undo")).project).toEqual(before.project);
    expect((await session.action("redo")).project).toEqual(expected);
  });

  it("removes a system and incident arrows with its children and restores them on undo",async () => {
    const {session,revision} = await withDiagram();
    const original = session.snapshot().project;
    const next = session.dispatch([{type:"remove",diagram:"overview",block:"engine"}],revision);
    expect(next.project.diagrams).toHaveLength(2);
    expect(next.project.diagrams[0].links).toHaveLength(6);
    expect((await session.action("undo")).project).toEqual(original);
  });

  it("pastes independent nested diagrams, including repeated local IDs, in one undo step", async () => {
    const {session,revision} = await withDiagram();
    const original = session.dispatch([
      {type:"addFrame",diagram:"local-engine",frame:{
        id:"core",title:"Applications",x:-25,y:-70,width:900,height:500,color:"mint",border:"dashed",
      }},
      {type:"setArrowheads",diagram:"local-engine",link:"mcp-session",heads:"both"},
      {type:"system", diagram:"local-engine", block:"core", child:"api"},
      {type:"add", diagram:"api", block:{id:"core",label:"Handler",x:10,y:20,color:"sand"}},
    ],revision);
    const paste: Command = {type:"paste", diagram:"overview", fragment:original.project, x:100, y:800};
    const pasted = session.dispatch([paste], original.revision);
    const [overview] = pasted.project.diagrams;
    const copies = overview.blocks.slice(8);
    expect(copies[0]).toMatchObject({x:100,y:800,icon:"monitor",detail:"Electron",color:"sky"});
    expect(copies[1]).toMatchObject({x:100,y:1160,dashed:true});
    expect(overview.links[7]).toMatchObject({from:copies[0].id,to:copies[2].id,fromSide:"right",toSide:"top"});
    expect(pasted.project.diagrams).toHaveLength(7);
    const local = pasted.project.diagrams.find(d => d.id === copies[6].system)!;
    const hosted = pasted.project.diagrams.find(d => d.id === copies[7].system)!;
    expect(local.frames?.[0]).toMatchObject({title:"Applications",x:-25,y:-70,width:900,height:500,color:"mint",border:"dashed"});
    expect(local.frames?.[0].id).not.toBe("core");
    expect(local.links[0].heads).toBe("both");
    expect(hosted.frames).toBeUndefined();
    expect(local.blocks[0].id).not.toBe(hosted.blocks[0].id);
    const api = pasted.project.diagrams.find(d => d.id === local.blocks[2].system)!;
    expect(api.blocks[0]).toMatchObject({label:"Handler", x:10, y:20});
    expect((await session.action("undo")).project).toEqual(original.project);
    const redone = await session.action("redo");
    session.dispatch([{type:"update",diagram:api.id,block:api.blocks[0].id,patch:{label:"Copy"}}],redone.revision);
    await session.action("save");
    const {project} = await session.action("open");
    expect(project.diagrams.find(d => d.id === "api")!.blocks[0].label).toBe("Handler");
    expect(project.diagrams.find(d => d.id === api.id)!.blocks[0].label).toBe("Copy");
  });

  it("keeps frames independent from blocks, including when validating connections and deleting frames", async () => {
    const {session,revision} = await withDiagram();
    const original = session.snapshot().project.diagrams[0];
    const add: Command = {type:"addFrame", diagram:"overview", frame:{
      id:"apps",title:"Applications",x:-40,y:-50,width:1600,height:650,color:"transparent",border:"solid",
    }};
    const withFrame = session.dispatch([add],revision);
    expect(() => session.dispatch([add], withFrame.revision)).toThrow("Duplicate frame ID");
    expect(() => session.dispatch([{type:"connect",diagram:"overview",
      link:{id:"invalid",from:"desktop",to:"apps",fromSide:"right",toSide:"left"}}],withFrame.revision))
      .toThrow("Invalid arrow endpoints");
    expect(() => session.dispatch([{type:"updateFrame",diagram:"overview",frame:"apps",patch:{width:-1}}],withFrame.revision)).toThrow();
    expect(session.snapshot()).toEqual(withFrame);
    const after = session.dispatch([
      {type:"updateFrame",diagram:"overview",frame:"apps",patch:{x:100,y:200,width:600,border:"none"}},
      {type:"removeFrame",diagram:"overview",frame:"apps"},
    ],withFrame.revision);
    expect(after.project.diagrams[0].blocks).toEqual(original.blocks);
    expect(after.project.diagrams[0].links).toEqual(original.links);
    expect((await session.action("undo")).project).toEqual(withFrame.project);
  });

  it("removes selected trees together and rejects partial or malformed clipboard edits", async () => {
    const {session,revision} = await withDiagram();
    const original = session.snapshot();
    const fragment = structuredClone(original.project);
    fragment.diagrams[0].blocks[0].system = "missing";
    expect(() => session.dispatch([{type:"paste",diagram:"overview",fragment,x:0,y:0}],revision)).toThrow();
    expect(() => session.dispatch([{type:"remove",diagram:"overview",block:["engine","missing"]}],revision)).toThrow();
    expect(session.snapshot()).toEqual(original);
    const next = session.dispatch([{type:"remove",diagram:"overview",block:["engine","server"]}],revision);
    expect(next.project.diagrams).toHaveLength(1);
    expect(next.project.diagrams[0].links).toHaveLength(5);
    expect((await session.action("undo")).project).toEqual(original.project);
  });
});

describe("MCP client and editor share one session", () => {
  for (const writable of [true, false]) {
    it(writable ? "publishes atomic agent edits, rejects stale writes and supports UI undo" : "only exposes reading with read access", async () => {
      const {session,bridge} = await withDiagram();
      const server = createMcp(session,writable);
      const client = new Client({name:"test",version:"1.0.0"});
      const [local,remote] = InMemoryTransport.createLinkedPair();
      await server.connect(remote);
      await client.connect(local);
      try {
        const names = (await client.listTools()).tools.map(t=>t.name);
        expect(names).toEqual(writable ? ["read_project","apply_changes"] : ["read_project"]);
        const read = await client.callTool({name:"read_project",arguments:{}});
        const data = JSON.parse((read.content as {text:string}[])[0].text);
        expect(data.project.id).toBe(session.snapshot().project.id);
        const events: Snapshot[] = [];
        const off = bridge.subscribe(next => events.push(next));
        const apply = () => client.callTool({name:"apply_changes",arguments:{revision:data.revision, commands:[addClient,rename]}});
        if (!writable) {
          expect((await apply()).isError).toBe(true);
          expect(events).toHaveLength(0);
          return;
        }
        expect((await apply()).isError).toBeFalsy();
        expect(events).toHaveLength(1);
        expect(events[0].project.title).toBe("Client architecture");
        expect((await apply()).isError).toBe(true);
        expect(events).toHaveLength(1);
        const undone = await bridge.action("undo");
        expect(undone.project.title).toBe("LyraDraw architecture");
        expect(undone.project.diagrams[0].blocks).toHaveLength(8);
        off();
      } finally { await client.close(); await server.close(); }
    });
  }
});
