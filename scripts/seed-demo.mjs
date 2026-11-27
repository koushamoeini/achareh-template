import { DatabaseSync, backup } from "node:sqlite";
import { randomBytes, scryptSync } from "node:crypto";

// Explicitly invoked sample data only; no existing records are modified.
const [databasePath] = process.argv.slice(2);
const password = process.env.KHANEYAR_DEMO_PASSWORD;
if (!databasePath || !password || password.length < 12) {
  throw new Error(
    "Provide a database path and KHANEYAR_DEMO_PASSWORD (12+ characters).",
  );
}
const db = new DatabaseSync(databasePath);
db.exec("PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000");
if (process.env.KHANEYAR_DEMO_BACKUP)
  await backup(db, process.env.KHANEYAR_DEMO_BACKUP);
const now = new Date().toISOString();
const people = [
  ["customer-1", "مشتری آزمایشی یک", "09000004101", "customer"],
  ["customer-2", "مشتری آزمایشی دو", "09000004102", "customer"],
  ["customer-3", "مشتری آزمایشی سه", "09000004103", "customer"],
  ["pro-1", "متخصص آزمایشی لوله‌کشی", "09000004201", "professional"],
  ["pro-2", "متخصص آزمایشی نظافت", "09000004202", "professional"],
  ["pro-3", "متخصص آزمایشی نقاشی", "09000004203", "professional"],
];
const jobs = [
  [
    "customer-1",
    "pro-1",
    "plumbing",
    "نمونه: رفع نشتی زیر سینک",
    "نمونه: متخصص محل نشتی را بررسی و اتصال را تعمیر کرد.",
    5,
    "نظر آزمایشی: کار با دقت انجام شد.",
  ],
  [
    "customer-2",
    "pro-1",
    "plumbing",
    "نمونه: بررسی شیر آب",
    "نمونه: بررسی و تعمیر شیر آشپزخانه انجام شد.",
    4,
    "نظر آزمایشی: پاسخگویی و هماهنگی خوب بود.",
  ],
  [
    "customer-3",
    "pro-2",
    "home-clean",
    "نمونه: نظافت منزل",
    "نمونه: نظافت بخش‌های اصلی منزل انجام شد.",
    5,
    "نظر آزمایشی: نتیجه تمیز و رضایت‌بخش بود.",
  ],
  [
    "customer-1",
    "pro-2",
    "home-clean",
    "نمونه: نظافت آشپزخانه",
    "نمونه: نظافت آشپزخانه و سطوح انجام شد.",
    4,
    "نظر آزمایشی: کار با حوصله انجام شد.",
  ],
  [
    "customer-2",
    "pro-3",
    "decor-61a95b9e73",
    "نمونه: نقاشی اتاق",
    "نمونه: آماده‌سازی دیوار و رنگ‌آمیزی اتاق انجام شد.",
    5,
    "نظر آزمایشی: رنگ‌آمیزی مرتب بود.",
  ],
  [
    "customer-3",
    "pro-3",
    "decor-61a95b9e73",
    "نمونه: رنگ‌آمیزی دیوار",
    "نمونه: ترمیم سطح و رنگ‌آمیزی دیوار انجام شد.",
    4,
    "نظر آزمایشی: ارتباط و هماهنگی خوب بود.",
  ],
];
const id = (suffix) => `demo-v1-${suffix}`;
const hash = () => {
  const salt = randomBytes(16).toString("hex");
  const key = scryptSync(password, salt, 64, {
    N: 32768,
    r: 8,
    p: 1,
    maxmem: 64 * 1024 * 1024,
  });
  return `scrypt$32768$${salt}$${key.toString("hex")}`;
};
db.exec("BEGIN IMMEDIATE");
try {
  if (db.prepare("SELECT 1 FROM users WHERE id LIKE 'demo-v1-%' LIMIT 1").get())
    throw new Error("Sample data already exists; refusing to alter it.");
  const insertUser = db.prepare(
    "INSERT INTO users (id,name,phone,password_hash,created_at,role) VALUES (?,?,?,?,?,?)",
  );
  for (const [key, name, phone, role] of people)
    insertUser.run(id(key), name, phone, hash(), now, role);
  const profile = db.prepare(
    "INSERT INTO professional_profiles (user_id,city,specialties,accepting) VALUES (?,?,?,0)",
  );
  const details = db.prepare(
    "INSERT INTO specialist_details (user_id,first_name,last_name,bio,experience,review_state) VALUES (?,?,?,?,?,?)",
  );
  for (const [key, service, years, name] of [
    ["pro-1", "plumbing", 6, "آزمایشی لوله‌کشی"],
    ["pro-2", "home-clean", 4, "آزمایشی نظافت"],
    ["pro-3", "decor-61a95b9e73", 8, "آزمایشی نقاشی"],
  ]) {
    profile.run(id(key), "تهران", JSON.stringify([service]));
    details.run(
      id(key),
      "متخصص",
      name,
      "این پروفایل و سوابق آن صرفاً برای نمایش آزمایشی هستند.",
      years,
      "pending",
    );
  }
  const work = db.prepare(
    "INSERT INTO work_requests (id,customer,service,title,description,city,created,status,selected) VALUES (?,?,?,?,?,?,?, ?,?)",
  );
  const conversation = db.prepare(
    "INSERT INTO work_conversations (id,work,professional,created,accepted) VALUES (?,?,?,?,1)",
  );
  const message = db.prepare(
    "INSERT INTO work_messages (thread,sender,body,created) VALUES (?,?,?,?)",
  );
  const review = db.prepare(
    "INSERT INTO work_reviews (work,professional,rating,comment,created) VALUES (?,?,?,?,?)",
  );
  jobs.forEach(
    ([customer, pro, service, title, description, rating, comment], index) => {
      const workId = id(`work-${index}`),
        threadId = id(`thread-${index}`);
      work.run(
        workId,
        id(customer),
        service,
        title,
        description,
        "تهران",
        now,
        "completed",
        threadId,
      );
      conversation.run(threadId, workId, id(pro), now);
      message.run(
        threadId,
        id(pro),
        "پیام آزمایشی: هماهنگی برای انجام این کار نمونه انجام شد.",
        now,
      );
      review.run(workId, id(pro), rating, comment, now);
    },
  );
  db.exec("COMMIT");
  console.log(
    `Added ${people.length} demo accounts and ${jobs.length} completed example jobs and reviews.`,
  );
} catch (error) {
  db.exec("ROLLBACK");
  throw error;
} finally {
  db.close();
}
