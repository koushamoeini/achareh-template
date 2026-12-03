import React from "react";
import { renderToString } from "react-dom/server";
import App from "../App";
export function render(route, catalog, seo) {
  return renderToString(
    <App
      initialCatalog={catalog}
      initialRoute={route}
      initialSiteUrl={seo.siteUrl}
      initialIndexable={seo.indexable}
    />,
  );
}
