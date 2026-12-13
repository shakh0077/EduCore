const { test, expect } = require("@playwright/test");
test("EDUCORE desktop and mobile", async ({ page }) => {
  page.setDefaultTimeout(9000);
  const errors = [];
  page.on("pageerror", (e) => (console.log(e.message),errors.push(e.message)));
  page.on("response", async (r) => {
    if (
      r.status() >= 400 &&
      !r.url().includes("refresh") &&
      !r.url().includes("favicon")
    )
      console.log(r.status(), r.url(), (await r.text()).slice(0, 180));
  });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const field = (name) => page.locator('[name="' + name + '"]');
  async function sign(name, password) {
    await field("username").fill(name);
    await field("password").fill(password);
    await button("Kirish").click();
  }
  async function go(title) {
    if (page.viewportSize().width < 850) await button("Menyu ochish").click();
    await page.locator('nav button[title="' + title + '"]').click();
  }
  async function add(title, values, options = {}) {
    await go(title);
    await button("Qo‘shish").click();
    for (const [key, val] of Object.entries(values)) await field(key).fill(val);
    for (const [key, val] of Object.entries(options))
      await field(key).selectOption(val);
    await button("Saqlash").click();
    if (values.username) {
      await expect(page.getByText("Kirish ma’lumotlari")).toBeVisible();
      await button("Yopish").click();
    }
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
  async function signout() {
    if (page.viewportSize().width < 850) await button("Menyu ochish").click();
    await page.locator(".out").click();
    await expect(button("Kirish")).toBeVisible();
  }
  await page.goto("/");
  await expect(button("Kirish")).toBeVisible();
  await page.screenshot({ path: "test-results/login.png" });
  await sign("owner", process.env.TEST_PASS);
  await expect(page.locator(".welcome")).toBeVisible();
  await page.screenshot({ path: "test-results/admin.png" });
  const password = "Temp100!xYz",
    next = "Replacement!3234";
  await go("Sozlamalar");
  await expect(page.getByText("Darsdan 10 daqiqa oldin SMS")).toBeVisible();
  await field("phone").fill("+998 00 000 00 00");
  await field("enabled").check();
  await button("SMS sozlamalarini saqlash").click();
  await expect(page.getByText(/Eslatma · Yoqilgan/)).toBeVisible();
  await field("enabled").uncheck();
  await button("SMS sozlamalarini saqlash").click();
  await expect(page.getByText(/Eslatma · O‘chirilgan/)).toBeVisible();
  await add("O‘qituvchilar", {
    first_name: "Ali",
    last_name: "Aliyev",
    username: "mentor",
    password,
  });
  await add(
    "Kurslar",
    { name: "Python" },
    { teacher: { label: "Ali Aliyev" } },
  );
  await add("Guruhlar", { name: "Backend" }, { course: { label: "Python" } });
  await add(
    "O‘quvchilar",
    { first_name: "Olim", last_name: "Olimov", username: "pupil", password },
    { classrooms: { label: "Backend" } },
  );
  await go("Dars jadvali");
  await button("+ Fan").click();
  await field("name").fill("Informatika");
  await field("short_name").fill("IT B");
  await button("Fanni saqlash").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await button("Dushanba 09:00–09:40").click();
  await field("class_group").selectOption({ label: "Backend" });
  await field("room").fill("204");
  await button("Darsni saqlash").click();
  await expect(page.locator(".ttLesson")).toHaveCount(1);
  await page.locator(".ttLesson").click();
  await expect(page.getByRole("dialog")).toContainText("Ali Aliyev");
  await button("Tahrirlash").click();
  await field("room").fill("205");
  await button("Darsni saqlash").click();
  await expect(page.locator(".ttLesson")).toContainText("205");
  await signout();
  async function first(name) {
    await sign(name, password);
    await field("old_password").fill(password);
    await field("new_password").fill(next);
    await button("Saqlash").click();
    await sign(name, next);
    await expect(page.locator(".welcome")).toBeVisible();
  }
  await first("mentor");
  await add("Modullar", { name: "Asoslar" }, { course: { label: "Python" } });
  await add("Darslar", { name: "Kirish" }, { module: { label: "Asoslar" } });
  await add(
    "Videodarslar",
    { url: "https://youtu.be/abcdefghijk" },
    { lesson: { label: "Kirish" } },
  );
  await add(
    "Uyga vazifalar",
    { name: "Mashq", due: "2038-10-15T15:30" },
    { group: { label: "Backend" } },
  );
  await signout();
  await page.setViewportSize({ width: 390, height: 844 });
  await first("pupil");
  await page.screenshot({ path: "test-results/student.png" });
  await expect(page.locator("body")).toHaveJSProperty("scrollWidth", 390);
  await page.setViewportSize({ width: 1320, height: 950 });
  await expect(page.locator(".study .sidebar")).toBeInViewport({ ratio: 0.95 });
  await expect(page.locator(".study .top .brand")).toBeInViewport({
    ratio: 0.95,
  });
  await page.getByLabel("Darsni qidirish").fill("Kir");
  await page.getByLabel("Darsni qidirish").press("Enter");
  await expect(button("Videoni boshlash")).toBeVisible();
  await page.screenshot({ path: "test-results/learning.png", fullPage: true });
  await button("Darsni yakunlash").click();
  await expect(button("Yakunlangan")).toBeVisible();
  await expect(page.locator(".studyStats .learnRing")).toHaveText("100%");
  await page.setViewportSize({ width: 390, height: 844 });
  await go("Dars jadvali");
  await expect(page.locator(".ttLesson")).toHaveCount(1);
  await expect(page.locator("body")).toHaveJSProperty("scrollWidth", 390);
  await expect(page.locator(".sidebar")).not.toBeInViewport();
  await page.screenshot({
    path: "test-results/schedule-mobile.png",
    fullPage: true,
  });
  await go("Uyga vazifalar");
  await button("Topshirish").click();
  await field("text").fill("Javob");
  await button("Saqlash").click();
  await expect(page.getByText("Topshirildi", { exact: true })).toBeVisible();
  await signout();
  await page.setViewportSize({ width: 1280, height: 850 });
  await sign("mentor", next);
  await go("Vazifalarni tekshirish");
  await button("Ball qo‘yish").click();
  await field("score").fill("85");
  await field("feedback").fill("Yaxshi");
  await button("Saqlash").click();
  await expect(page.getByText("Baholandi", { exact: true })).toBeVisible();
  await go("Davomat");
  await add(
    "Davomat",
    { period: "2" },
    {
      group: { label: "Backend" },
      student: { label: "Olim Olimov" },
      status: { label: "Keldi" },
    },
  );
  await go("Dars jadvali");
  await expect(page.locator(".ttLesson")).toHaveCount(1);
  await expect(button("Dars qo‘shish")).toBeVisible();
  await page.locator(".ttLesson").click()
  await button("Davomat olish").click()
  await page.getByLabel("Holat",{exact:true}).selectOption("present")
  await button("Sinfni saqlash").click()
  await expect(page.getByRole("dialog")).toHaveCount(0)
  await page.locator(".ttLesson").click()
  await button("Ball qo‘yish").click()
  await field("name").fill("Amaliy")
  await page.getByLabel("Ball",{exact:true}).fill("77")
  await button("Sinfni saqlash").click()
  await expect(page.getByRole("dialog")).toHaveCount(0)
  for(const width of [320,360,390,430,768,1024,1280,1440,1920]){
    await page.setViewportSize({width,height:850})
    await expect(page.locator("body")).toHaveJSProperty("scrollWidth",width)
  }
  await page.setViewportSize({width:1280,height:850})
  await button("Keyingi hafta").click();
  await expect(page.locator(".ttLesson")).toContainText("IT B");
  await expect(
    page
      .locator(".ttScroll")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).resolves.toBeTruthy();
  await button("Kalendar").click();
  await expect(page.locator(".calendar")).toBeVisible();
  await button("Kalendar").click();
  await page.screenshot({ path: "test-results/schedule.png", fullPage: true });
  for (const type of ["PDF", "PNG", "CSV"]) {
    const pending = page.waitForEvent("download", { timeout: 12000 });
    await button(type).click();
    const item = await pending;
    expect(item.suggestedFilename()).toBe(
      "EDUCORE-jadval." + type.toLowerCase(),
    );
    const bytes = require("fs").readFileSync(await item.path());
    expect(bytes.length).toBeGreaterThan(type === "CSV" ? 100 : 10000);
    if (type === "PNG")
      require("fs").writeFileSync("test-results/export.png", bytes);
    if (type === "PDF") expect(bytes.toString("ascii", 0, 4)).toBe("%PDF");
    if (type === "PNG") expect(bytes.toString("ascii", 1, 4)).toBe("PNG");
  }
  await go("Hisobotlar");
  const file = page.waitForEvent("download");
  await button("Excel").click();
  expect((await file).suggestedFilename()).toBe("Educore.xlsx");
  await page.setViewportSize({ width: 768, height: 1024 });
  await button("Rang rejimi").click();
  await expect(page.locator("html")).toHaveClass("dark");
  await expect(page.locator("body")).toHaveJSProperty("scrollWidth", 768);
  await signout();
  await sign("pupil", next);
  await go("Ballar");
  await expect(page.getByText("Yaxshi", { exact: true })).toBeVisible();
  await page.reload()
  await expect(page.getByText("Yaxshi",{exact:true})).toBeVisible()
  await expect(page).toHaveURL(/student\/grades/)
  await page.goto("/teacher/dashboard")
  await expect(page.getByRole("heading",{name:"403"})).toBeVisible()
  await page.goto("/student/dashboard")
  await expect(page.locator(".welcome")).toBeVisible();
  expect(errors).toEqual([]);
});
