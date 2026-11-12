import { mkdirSync } from "node:fs";
import express from "express";
import { createApp } from "./app.js";
mkdirSync("data", { recursive: true });
const { app } = createApp("data/bookings.sqlite");
app.use(express.static("dist"));
app.get("/{*path}", (req, res) => res.sendFile("index.html", { root: "dist" }));
app.listen(process.env.PORT || 3001, "127.0.0.1", () =>
  console.log("API and production site: http://127.0.0.1:3001"),
);
