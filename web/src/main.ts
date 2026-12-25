import "@fontsource-variable/archivo/wdth.css";
import "./estilo.css";
import { mount } from "svelte";
import App from "./App.svelte";

mount(App, { target: document.getElementById("app")! });
