import React from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import App from "../App";
const boot = document.getElementById("initial-data");
const initial = boot ? JSON.parse(boot.textContent) : {};
const props = {
  initialCatalog: initial.catalog || null,
  initialRoute: window.location.pathname + window.location.search,
  initialSiteUrl: initial.siteUrl || window.location.origin,
  initialIndexable: initial.indexable || false,
};
if (boot) hydrateRoot(document.getElementById("root"), <App {...props} />);
else createRoot(document.getElementById("root")).render(<App {...props} />);
