import { createRoot } from "react-dom/client";
import { Editor } from "../../editor/Editor";
import { memory } from "../memory";

const { bridge } = memory();
createRoot(document.getElementById("root")!).render(<Editor bridge={bridge}/>);
