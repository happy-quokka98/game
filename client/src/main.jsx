import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";
import Play from "./Play.jsx";
import Host from "./Host.jsx";
import Screen from "./Screen.jsx";
import View from "./View.jsx";

const Page = { "/host": Host, "/screen": Screen, "/view": View }[location.pathname] || Play;
createRoot(document.getElementById("root")).render(<StrictMode><Page /></StrictMode>);
