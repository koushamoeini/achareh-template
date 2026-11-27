export function installDashboard(app, db, auth, identity) {
  app.get("/api/dashboard", (req, res) => {
    const user = auth.session(req);
    if (!user) return res.status(401).json({ error: "وارد حساب کاربری شوید." });
    const pro = user.role === "professional";
    const count = (sql, ...params) => db.prepare(sql).get(...params).n;
    const ready = !pro || identity.ready(user.id);
    const owner = pro
      ? "EXISTS (SELECT 1 FROM work_conversations t WHERE t.id=w.selected AND t.professional=?)"
      : "w.customer=?";
    const current = count(
      `SELECT COUNT(*) AS n FROM work_requests w WHERE ${owner} AND status IN ('awaiting_acceptance','hired','awaiting_confirmation')`,
      user.id,
    );
    const completed = count(
      `SELECT COUNT(*) AS n FROM work_requests w WHERE ${owner} AND status='completed'`,
      user.id,
    );
    const open = pro
      ? ready
        ? count(
            `SELECT COUNT(*) AS n FROM work_requests w JOIN professional_profiles p ON p.user_id=? WHERE w.status='open' AND w.city=p.city AND EXISTS (SELECT 1 FROM json_each(p.specialties) s WHERE s.value=w.service) AND EXISTS (SELECT 1 FROM work_request_districts d JOIN professional_work_areas a ON a.city=w.city AND a.district=d.district WHERE d.work=w.id AND a.user_id=p.user_id)`,
            user.id,
          )
        : 0
      : count(
          "SELECT COUNT(*) AS n FROM work_requests WHERE customer=? AND status='open'",
          user.id,
        );
    const conversations = count(
      `SELECT COUNT(*) AS n FROM work_conversations t JOIN work_requests w ON w.id=t.work WHERE ? IN (t.professional,w.customer)`,
      user.id,
    );
    const recent = db
      .prepare(
        `SELECT w.id,w.title,w.city,w.status,w.created FROM work_requests w WHERE ${owner} ORDER BY w.created DESC LIMIT 5`,
      )
      .all(user.id);
    res.json({
      open,
      current,
      completed,
      conversations,
      recent,
      documentsReady: ready,
      specialties: pro
        ? count(
            "SELECT COUNT(*) AS n FROM professional_profiles p,json_each(p.specialties) WHERE p.user_id=?",
            user.id,
          )
        : 0,
      ...(pro
        ? {
            balance: count(
              "SELECT COALESCE((SELECT SUM(amount) FROM wallet_ledger WHERE user_id=?),0) - COALESCE((SELECT SUM(amount) FROM wallet_conversation_charges WHERE user_id=?),0) AS n",
              user.id,
              user.id,
            ),
          }
        : {}),
    });
  });
}
