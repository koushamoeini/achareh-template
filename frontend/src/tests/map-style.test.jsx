import { expect, it } from "vitest";
import { localizeMapStyle } from "../location/map-style";
it("uses one native place label while preserving house numbers and non-label layers", () => {
  const numbers = {
    id: "house-number",
    type: "symbol",
    layout: { "text-field": ["get", "housenumber"] },
  };
  const roads = { id: "roads", type: "line" };
  const style = {
    version: 8,
    sources: { base: {} },
    layers: [
      {
        id: "street",
        type: "symbol",
        layout: {
          "text-field": [
            "concat",
            ["get", "name:latin"],
            "\n",
            ["get", "name:nonlatin"],
          ],
          "text-size": 14,
        },
      },
      numbers,
      roads,
    ],
  };
  const result = localizeMapStyle(style);
  expect(result.layers[0].layout["text-field"]).toEqual([
    "coalesce",
    ["get", "name:fa"],
    ["get", "name:nonlatin"],
    ["get", "name"],
    ["get", "name:latin"],
  ]);
  expect(result.layers[0].layout["text-size"]).toBe(14);
  expect(result.layers[1]).toBe(numbers);
  expect(result.layers[2]).toBe(roads);
  expect(style.layers[0].layout["text-field"][0]).toBe("concat");
});
