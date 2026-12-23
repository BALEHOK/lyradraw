import { createRoot } from "react-dom/client";
import { Editor } from "../../editor/Editor";
import type { EditorBridge } from "../../contracts/model";

const bridge = (window as Window & { lyra?: EditorBridge }).lyra;
if (!bridge) throw new Error("LyraDraw's desktop bridge is unavailable.");
createRoot(document.getElementById("root")!).render(<Editor bridge={bridge} desktop />);
