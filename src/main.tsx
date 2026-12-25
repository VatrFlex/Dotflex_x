import { ipc } from "./lib/ipc";
import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./index.css";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

// No WebView2 browser menu (Back, Reload, Save as…) anywhere. Dotflex's own menus still open: their
// handlers run first. Text fields keep theirs, for copy and paste.
window.addEventListener("contextmenu", (e) => {
  if (!(e.target as Element).closest?.("input, textarea, [contenteditable=true]")) e.preventDefault();
}, true);

// Once, shortly after start: tell the user when GitHub has a newer version (silent when offline).
if (new URLSearchParams(location.search).get("window") === "dock") {
  window.setTimeout(() => {
    void ipc.checkUpdate().then((v) => {
      if (v) void ipc.pushToast({ id: "update", kind: "system", title: `DotFlex ${v}`, subtitle: "Доступно обновление: Настройки → Обновления" });
    }).catch(() => undefined);
  }, 30_000);
}
