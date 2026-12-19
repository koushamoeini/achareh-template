import { expect, it } from "vitest";
import { services } from "../../../server/catalog/catalog";
import { illustrationFor } from "../catalog/HomeIllustration";
import { specialtyArtwork } from "../catalog/SpecialtyIllustration";
import { existsSync, statSync } from "node:fs";

it("assigns a real illustration to every catalog specialty", () => {
  const missing = services.filter(
    (service) => !illustrationFor(service.id) && !specialtyArtwork(service),
  );
  expect(
    missing.map((service) => `${service.name} (${service.subcategory})`),
  ).toEqual([]);
});

it("assigns distinct illustration slots and includes all compressed sheets", () => {
  const slots = services.map((service) => {
    const existing = illustrationFor(service.id);
    if (existing) return `existing-${existing}`;
    const [sheet, cell] = specialtyArtwork(service);
    expect(cell).toBeGreaterThanOrEqual(0);
    expect(cell).toBeLessThan(12);
    const file = `frontend/public/images/illustrations/catalog-specialty-${String(sheet).padStart(2, "0")}-v1.webp`;
    expect(existsSync(file), file).toBe(true);
    expect(statSync(file).size, file).toBeLessThan(400000);
    return `${sheet}-${cell}`;
  });
  expect(new Set(slots).size).toBe(services.length);
});
