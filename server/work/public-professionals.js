import { serviceCity } from "../../shared/location.js";

export function installPublicProfessionals(app, db, auth, identity) {
  db.exec(`CREATE TABLE IF NOT EXISTS public_professional_profiles (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE
  )`);
  const consent = db.prepare(
    "SELECT 1 FROM public_professional_profiles WHERE user_id = ?",
  );
  const enabling = db.prepare(
    "INSERT OR IGNORE INTO public_professional_profiles VALUES (?)",
  );
  const disabling = db.prepare(
    "DELETE FROM public_professional_profiles WHERE user_id = ?",
  );
  const directory = db.prepare(`
    SELECT p.user_id AS id, p.specialties, s.first_name, s.last_name, s.bio
    FROM public_professional_profiles published
    JOIN professional_profiles p ON p.user_id = published.user_id
    JOIN specialist_details s ON s.user_id = p.user_id
    LEFT JOIN suspended_accounts blocked ON blocked.user_id = p.user_id
    WHERE p.accepting = 1 AND p.city = ? AND blocked.user_id IS NULL
  `);
  const profiles = () =>
    directory
      .all(serviceCity)
      .filter(({ id }) => identity.ready(id))
      .map(({ id, first_name, last_name, bio, specialties }) => ({
        slug: `pro-${id}`,
        name: `${first_name} ${last_name}`.trim(),
        bio,
        city: serviceCity,
        specialties: JSON.parse(specialties),
      }));
  const ratings = db.prepare(`
    SELECT COUNT(*) AS count, AVG(rating) AS average FROM (
      SELECT rating FROM work_reviews WHERE professional = ?
      UNION ALL SELECT rating FROM booking_reviews WHERE professional = ?
    )
  `);
  function ratingFor(slug) {
    const userId = slug.slice("pro-".length);
    return ratings.get(userId, userId);
  }

  app.get("/api/professional/public-profile", auth.professional, (req, res) =>
    res
      .set("Cache-Control", "private, no-store")
      .json({ published: Boolean(consent.get(req.user.id)) }),
  );
  app.put("/api/professional/public-profile", auth.professional, (req, res) => {
    const { published } = req.body ?? {};
    if (
      typeof published !== "boolean" ||
      (published && !identity.ready(req.user.id))
    )
      return res
        .status(400)
        .json({ error: "ابتدا مدارک هویتی و پروفایل کاری را تکمیل کنید." });
    (published ? enabling : disabling).run(req.user.id);
    res.json({ published });
  });
  app.get("/api/public/profiles/:slug", (req, res) => {
    const profile = profiles().find(({ slug }) => slug === req.params.slug);
    return profile
      ? res.json({ ...profile, avatarUrl: identity.portraitUrl(profile.slug.slice(4)), rating: ratingFor(profile.slug) })
      : res.sendStatus(404);
  });
  app.get("/api/public/service-coverage", (req, res) => {
    const coverage = Object.create(null);
    for (const profile of profiles()) {
      for (const id of profile.specialties)
        coverage[id] = (coverage[id] || 0) + 1;
    }
    res.json({ tehran: coverage });
  });
  app.get("/api/public/services/:id/profiles", (req, res) =>
    res.json({
      profiles: profiles()
        .filter((profile) => profile.specialties.includes(req.params.id))
        .slice(0, 20)
        .map(({ slug, name }) => ({ slug, name, rating: ratingFor(slug) })),
    }),
  );
}
