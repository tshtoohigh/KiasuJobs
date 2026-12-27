import { test, expect } from "@playwright/test";

test("public homepage, demo decisions, restart and account fallback", async ({page}) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("/");
  await expect(page.getByRole("heading",{name:"Find work that fits your life."})).toBeVisible();
  await expect(page.getByText("Preview mode", {exact:true})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await page.getByRole("link",{name:"Explore the demo",exact:true}).click();
  await expect(page).toHaveURL(/\/preview$/);
  await expect(page.getByRole("heading",{name:"Digital Design Intern",exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Save example",exact:true}).click();
  await expect(page.getByRole("status")).toContainText("Saved Digital Design Intern");
  await expect(page.getByRole("heading",{name:"Library Assistant",exact:true})).toBeVisible();
  await expect(page.getByRole("heading",{name:"Saved examples"})).toBeVisible();
  await expect(page.getByText("Northstar Studio",{exact:true})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  for(let i=0;i<3;i++) await page.getByRole("button",{name:"Skip",exact:true}).click();
  await expect(page.getByRole("heading",{name:"You've explored all four examples."})).toBeVisible();
  await page.getByRole("button",{name:"Restart demo"}).click();
  await expect(page.getByRole("heading",{name:"Digital Design Intern",exact:true})).toBeVisible();
  await page.getByRole("link",{name:"Sign in",exact:true}).click();
  await expect(page.getByText("Live accounts are not connected yet")).toBeVisible();
  expect(errors).toEqual([]);
});

test("direct preview route works without backend and has no live submissions", async ({page}) => {
  await page.goto("/preview");
  await expect(page.getByText("Interactive demo — fictional jobs")).toBeVisible();
  await expect(page.getByRole("button",{name:/apply/i})).toHaveCount(0);
  await page.getByRole("link",{name:"Back to home"}).click();
  await expect(page).toHaveURL(/\/$/);
});
