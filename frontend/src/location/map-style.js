// Keep Iranian place/road labels in Persian instead of bilingual Latin blocks.
export function localizeMapStyle(style) {
  return {
    ...style,
    layers: style.layers.map((layer) => {
      const field = layer.layout?.["text-field"];
      if (layer.type !== "symbol" || !/name/.test(JSON.stringify(field) || ""))
        return layer;
      return {
        ...layer,
        layout: {
          ...layer.layout,
          "text-field": [
            "coalesce",
            ["get", "name:fa"],
            ["get", "name:nonlatin"],
            ["get", "name"],
            ["get", "name:latin"],
          ],
        },
      };
    }),
  };
}
