import { Check, Copy, Plug, X } from "lucide-react";
import { useState } from "react";
import type { Access, McpStatus } from "../contracts/model";

export function AgentPanel({ status, configure, close }: {
  status: McpStatus; configure: (mode: Access) => Promise<void>; close: () => void;
}) {
  const [copied, setCopied] = useState("");
  const [pending, setPending] = useState(false);
  async function copy(value: string, id: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(id);
      setTimeout(() => setCopied(""), 1800);
    } catch { setCopied("error"); }
  }
  return <aside className="panel agent" role="dialog" aria-label="Agent access">
    <div className="row"><Plug size={19}/><strong>Agent access</strong>
      <button className="end" onClick={close} aria-label="Close"><X size={17}/></button></div>
    <p>Connect a local MCP client to this project. Access ends when you switch projects or quit.</p>
    <div className="segments">
      {(["off", "read", "edit"] as const).map(mode =>
        <button key={mode} aria-pressed={status.access === mode} disabled={pending}
          onClick={async () => { setPending(true); setCopied(""); try { await configure(mode); } finally { setPending(false); } }}>
          {{ off: "Off", read: "Read only", edit: "Can edit" }[mode]}
        </button>)}
    </div>
    {status.access !== "off" && <>
      <p>Use Streamable HTTP and a bearer token. Only share the token with trusted clients.</p>
      {[["Endpoint", status.url], ["Token", status.token]].map(([label, value]) =>
        <div key={label} className="copy-row">
          <small>{label}</small><code>{label === "Token" ? "••••••••••••••••" : value}</code>
          <button onClick={() => copy(value, label)} aria-label={`Copy ${label}`} title={`Copy ${label}`}>
            {copied === label ? <Check size={15}/> : <Copy size={15}/>}</button>
        </div>)}
      {copied === "error" && <p>Clipboard unavailable. Allow clipboard access and try again.</p>}
      {status.access === "edit" && <p>Agent edits appear live. You can undo or save them here.</p>}
    </>}
  </aside>;
}
