import exams from "./specialty-exams.json" with { type: "json" };

export function installExams(app, db, auth) {
  db.exec(`CREATE TABLE IF NOT EXISTS specialty_exam_results (
    user_id TEXT NOT NULL REFERENCES users(id), service TEXT NOT NULL, version TEXT NOT NULL,
    correct INTEGER NOT NULL, total INTEGER NOT NULL, passed INTEGER NOT NULL,
    attempted_at INTEGER NOT NULL, PRIMARY KEY(user_id,service,version)
  );`);
  const result = db.prepare(
    "SELECT correct,total,passed,attempted_at AS attemptedAt FROM specialty_exam_results WHERE user_id=? AND service=? AND version=?",
  );
  const passed = (user, service) => {
    const exam = exams[service];
    return !exam || Boolean(result.get(user, service, exam.version)?.passed);
  };
  app.get("/api/professional/exams", auth.professional, (req, res) => {
    res.json(
      Object.entries(exams).map(([service, exam]) => ({
        service,
        title: exam.title,
        questionCount: exam.questions.length,
        result: result.get(req.user.id, service, exam.version) || null,
      })),
    );
  });
  app.get("/api/professional/exams/:service", auth.professional, (req, res) => {
    const exam = exams[req.params.service];
    if (!exam)
      return res.status(404).json({ error: "آزمون این تخصص پیدا نشد." });
    res.json({
      title: exam.title,
      version: exam.version,
      questions: exam.questions.map(({ text, options }) => ({ text, options })),
    });
  });
  app.post(
    "/api/professional/exams/:service",
    auth.professional,
    (req, res) => {
      const service = req.params.service;
      const exam = exams[service];
      if (!exam) return res.status(404).json({ error: "آزمون پیدا نشد." });
      const { answers, version } = req.body ?? {};
      if (version !== exam.version)
        return res
          .status(409)
          .json({ error: "آزمون تغییر کرده است. آن را دوباره باز کنید." });
      if (
        !Array.isArray(answers) ||
        answers.length !== exam.questions.length ||
        !answers.every((a) => Number.isInteger(a) && a >= 0 && a < 4)
      )
        return res.status(400).json({ error: "به همه سؤال‌ها پاسخ دهید." });
      const old = result.get(req.user.id, service, exam.version);
      if (old?.passed) return res.json({ ...old, passed: true });
      if (old && Date.now() - old.attemptedAt < 60000)
        return res
          .status(429)
          .json({
            error: "برای تلاش دوباره، یک دقیقه پس از آزمون قبلی صبر کنید.",
          });
      const correct = answers.filter(
        (a, i) => a === exam.questions[i].answer,
      ).length;
      const total = exam.questions.length;
      const success = correct * 100 > total * 70;
      db.prepare(
        `INSERT INTO specialty_exam_results VALUES (?,?,?,?,?,?,?)
      ON CONFLICT(user_id,service,version) DO UPDATE SET correct=excluded.correct,total=excluded.total,
      passed=excluded.passed,attempted_at=excluded.attempted_at`,
      ).run(
        req.user.id,
        service,
        exam.version,
        correct,
        total,
        Number(success),
        Date.now(),
      );
      res.json({ correct, total, passed: success });
    },
  );
  for (const profile of db
    .prepare("SELECT user_id,specialties FROM professional_profiles")
    .all()) {
    const previous = JSON.parse(profile.specialties);
    const eligible = previous.filter((service) =>
      passed(profile.user_id, service),
    );
    if (eligible.length !== previous.length)
      db.prepare(
        "UPDATE professional_profiles SET specialties=? WHERE user_id=?",
      ).run(JSON.stringify(eligible), profile.user_id);
  }
  return passed;
}
