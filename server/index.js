import { mkdirSync } from "node:fs";
import express from "express";
import { createApp } from "./app.js";
import { createZarinpal } from "./zarinpal.js";
mkdirSync("data", { recursive: true });
const { app } = createApp("data/bookings.sqlite", {
  gateway: createZarinpal({ merchantId: process.env.ZARINPAL_MERCHANT_ID }),
  baseUrl:
    process.env.APP_BASE_URL ||
    (process.argv.includes("--dev")
      ? "http://127.0.0.1:5173"
      : "http://127.0.0.1:3001"),
});
app.use(express.static("dist"));
app.get("/{*path}", (req, res) => res.sendFile("index.html", { root: "dist" }));
app.listen(process.env.PORT || 3001, "127.0.0.1", () =>
  console.log("API and production site: http://127.0.0.1:3001"),
);
