// Run before styles/React so a saved dark preference never flashes white.
(function () {
  var preference;
  try {
    preference = localStorage.getItem("khaneyar-theme");
  } catch (_) {}
  var dark =
    preference === "dark" ||
    (preference !== "light" &&
      window.matchMedia &&
      window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = dark ? "#101e19" : "#faf8f4";
})();
