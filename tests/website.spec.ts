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

test("one swipe or rapid button press moves exactly one sample", async ({page}) => {
  await page.goto("/preview");
  const card=page.getByTestId("demo-swipe-card");
  await expect(card).toBeVisible();
  const box=await card.boundingBox();
  if(!box) throw Error("Missing demo swipe card");
  // A vertical drag must never decide a role.
  await page.mouse.move(box.x+box.width/2,box.y+35);
  await page.mouse.down();
  await page.mouse.move(box.x+box.width/2+5,box.y+120,{steps:8});
  await page.mouse.up();
  await expect(page.getByRole("heading",{name:"Digital Design Intern"})).toBeVisible();
  // One horizontal swipe -> exactly the next job.
  await page.mouse.move(box.x+box.width*.2,box.y+45);
  await page.mouse.down();
  await page.mouse.move(box.x+box.width*.8,box.y+48,{steps:10});
  await page.mouse.up();
  await expect(page.getByRole("heading",{name:"Library Assistant"})).toBeVisible();
  await expect(page.getByRole("button",{name:"Skip",exact:true})).toBeEnabled();
  // Two clicks in the same input burst should not skip two roles.
  await page.getByRole("button",{name:"Skip",exact:true}).evaluate((button:HTMLButtonElement)=>{button.click();button.click();});
  await expect(page.getByRole("heading",{name:"Software Engineering Intern"})).toBeVisible();
  await expect(page.getByRole("button",{name:"Skip",exact:true})).toBeEnabled();
  await expect(page.getByRole("heading",{name:"Software Engineering Intern"})).toBeVisible();
});

test("admin route without database does not expose moderation controls", async ({page})=>{
  await page.goto("/admin");
  await expect(page.getByText("Live accounts are not connected yet")).toBeVisible();
  await expect(page.getByRole("button",{name:"Approve & publish"})).toHaveCount(0);
});

test("footer provides an admin entry point without a database", async ({page})=>{
  await page.goto("/");
  const footer=page.getByRole("navigation",{name:"Footer navigation"});
  await expect(footer.getByRole("link",{name:"Admin login"})).toBeVisible();
  await footer.getByRole("link",{name:"Admin login"}).click();
  await expect(page).toHaveURL(/\/admin\/login$/);
  await expect(page.getByText("Live accounts are not connected yet")).toBeVisible();
  await expect(page.getByRole("button",{name:"Approve & publish"})).toHaveCount(0);
});

test("public support and safety pages work without accounts", async ({page})=>{
  await page.goto("/");
  const footer=page.getByRole("navigation",{name:"Footer navigation"});
  await footer.getByRole("link",{name:"Privacy",exact:true}).click();
  await expect(page).toHaveURL(/\/privacy$/);
  await expect(page.getByRole("heading",{name:"Privacy and your data"})).toBeVisible();
  await page.getByRole("link",{name:"Privacy or account request"}).click();
  await expect(page.getByRole("heading",{name:"Privacy or account request"})).toBeVisible();
  await expect(page.getByText("Support is not set up yet")).toBeVisible();
  await page.goto("/safety");
  await expect(page.getByRole("heading",{name:"Safe job searching"})).toBeVisible();
  await page.getByRole("link",{name:"Report a listing"}).click();
  await expect(page.getByRole("heading",{name:"Report a listing"})).toBeVisible();
  await page.goto("/support?topic=report&job=test-reference");
  await expect(page.getByText("Listing reference: test-reference")).toBeVisible();
  await expect(page.getByRole("link",{name:"Open email draft"})).toHaveCount(0);
  await footer.getByRole("link",{name:"About",exact:true}).click();
  await expect(page.getByRole("heading",{name:"About KiasuJobs"})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test("real job catalogue route renders with filters and honest unconfigured state",async({page})=>{
  await page.goto("/jobs");
  await expect(page.getByRole("heading",{name:"Find your next job."})).toBeVisible();
  await expect(page.getByLabel("Job location")).toHaveValue("singapore");
  await page.getByLabel("Employment type").selectOption("internship");
  await page.getByLabel("Job title, company or keyword").fill("engineering");
  await page.getByRole("button",{name:"Search jobs"}).click();
  await expect(page.getByText("Live jobs are not connected yet")).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test("homepage search and categories use catalogue filters",async({page})=>{
  await page.goto("/");
  await page.getByRole("textbox",{name:"Search for a job"}).fill("engineering");
  await page.getByRole("button",{name:"Search jobs"}).click();
  await expect(page).toHaveURL(/\/jobs\?q=engineering$/);
  await expect(page.getByRole("textbox",{name:"Job title, company or keyword"})).toHaveValue("engineering");
  await page.goto("/");
  await page.getByRole("link",{name:/Internships/}).click();
  await expect(page).toHaveURL(/\/jobs\?type=internship$/);
  await expect(page.getByRole("combobox",{name:"Employment type"})).toHaveValue("internship");
});
