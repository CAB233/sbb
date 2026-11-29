import "miuix-vue/style.css";
import "./styles/globals.css";
import "./styles/fonts.css";
import "./styles/shared.css";

import { createApp } from "vue";

import App from "./App.vue";

// iOS Safari ignores user-scalable=no and touch-action for pinch-zoom;
// cancelling WebKit's non-standard gesture events is the only way to disable it.
document.addEventListener("gesturestart", (e) => e.preventDefault());
document.addEventListener("gesturechange", (e) => e.preventDefault());

createApp(App).mount("#root");
