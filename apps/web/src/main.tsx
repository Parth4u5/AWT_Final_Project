import "./index.css";

import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";

import App from "./App";
import { ConfirmProvider } from "./components/ui/confirm-dialog";
import { Toaster } from "./components/ui/toaster";

const rootElement = document.getElementById("root");
if (!rootElement) throw new Error("Root element #root was not found");

createRoot(rootElement).render(
  <BrowserRouter>
    <ConfirmProvider>
      <App />
      <Toaster />
    </ConfirmProvider>
  </BrowserRouter>,
);
