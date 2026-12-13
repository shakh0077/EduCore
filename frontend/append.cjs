const fs = require("node:fs");
fs.appendFileSync(
  "users/static/users/style.css",
  "\n" + fs.readFileSync("frontend/timetable.css", "utf8"),
);
fs.appendFileSync(
  "users/static/users/style.css",
  "\n" + fs.readFileSync("frontend/study.css", "utf8"),
);

fs.copyFileSync('node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2','users/static/users/inter.woff2')
fs.copyFileSync('node_modules/@fontsource-variable/inter/LICENSE','users/static/users/inter-LICENSE.txt')
fs.appendFileSync('users/static/users/style.css','\n'+fs.readFileSync('frontend/platform.css','utf8'))
