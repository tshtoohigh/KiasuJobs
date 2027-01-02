import {test,expect,type Page} from "@playwright/test";
const id="f9999999-9999-9999-9999-999999999991";
const job={id:"f9999999-9999-9999-9999-999999999993",title:"Example internship",description:"A fictional test job.",requirements:["Student"],company_name:"Test Company",employer_website:null,location:"Singapore",employment_type:"internship",job_type:"remote",salary_min:null,salary_max:null,salary_currency:"SGD",source:"jobicy",external_url:"https://jobicy.com/jobs/example",external_provider_status:"active",external_status_checked_at:null,status:"draft",updated_at:"2026-12-27T00:00:00Z"};
const fakeUser={id,aud:"authenticated",role:"authenticated",email:"test@example.invalid",app_metadata:{},user_metadata:{},created_at:"2026-12-27T00:00:00Z"};
async function setup(page:Page,allowed:boolean,initiallySignedIn=true){
  const token=[Buffer.from('{"alg":"HS256","typ":"JWT"}').toString("base64url"),Buffer.from(JSON.stringify({sub:id,exp:Math.floor(Date.now()/1000)+3600,role:"authenticated"})).toString("base64url"),"test"].join(".");
  const session={access_token:token,refresh_token:"mock-refresh",expires_at:Math.floor(Date.now()/1000)+3600,expires_in:3600,token_type:"bearer",user:fakeUser};
  if(initiallySignedIn) await page.addInitScript(session=>localStorage.setItem("sb-admin-test-auth-token",JSON.stringify(session)),session);
  let status="draft";
  let decisions=0;
  await page.route("https://admin-test.invalid/**",async route=>{
    const url=new URL(route.request().url());
    const path=url.pathname;
    if(route.request().method()==="OPTIONS") {await route.fulfill({status:204,headers:{"access-control-allow-origin":"*","access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":"*"}});return;}
    const json=(value:unknown)=>route.fulfill({json:value,headers:{"access-control-allow-origin":"*"}});
    if(path==="/rest/v1/users")return json([{...fakeUser,full_name:"Test account",role:"seeker",onboarding_completed:true,avatar_url:null,updated_at:job.updated_at}]);
    if(path.endsWith("/search_published_jobs")) {const input=route.request().postDataJSON(); return json(input.p_query && input.p_query!=="Example" ? [] : [{...job,published_at:job.updated_at,is_external:true}]);}
    if(path.endsWith("/is_job_admin"))return json(allowed);
    if(path.endsWith("/admin_source_inventory"))return json([{source:"jobicy",draft:status==="draft"?1:0,live:status==="published"?1:0,stale:0,closed:0,last_provider_check:null}]);
    if(path.endsWith("/admin_possible_duplicates"))return json([{id:"duplicate-1",title:"Example internship",company_name:"Test Company",status:"draft",source:"lever"}]);
    if(path.endsWith("/admin_job_counts"))return json([{draft:status==="draft"?1:0,published:status==="published"?1:0,closed:0}]);
    if(path.endsWith("/admin_list_jobs"))return json(route.request().postDataJSON().p_status===status?[{...job,status}]:[]);
    if(path.endsWith("/admin_moderate_job")){decisions++;expect(allowed).toBe(true);expect(route.request().postDataJSON().p_confirmed).toBe(true);status="published";return json(status);}
    if(path==="/auth/v1/token")return json(session);
    if(path==="/auth/v1/user")return json(fakeUser);
    return route.fulfill({status:404,json:{message:"Unexpected test endpoint"}});
  });
  return ()=>decisions;
}
test("admin can review and approve a draft, with confirmation",async({page})=>{
  const count=await setup(page,true);
  await page.goto("/admin");
  await expect(page.getByRole("heading",{name:"Listing moderation"})).toBeVisible();
  await expect(page.getByRole("heading",{name:"Job source inventory"})).toBeVisible();
  await page.getByRole("button",{name:/Example internship/}).click();
  await expect(page.getByText("Possible duplicate listings")).toBeVisible();
  await expect(page.getByRole("button",{name:"Approve & publish"})).toBeDisabled();
  await page.getByRole("checkbox").check();
  await page.getByRole("button",{name:"Approve & publish"}).click();
  await expect(page.getByRole("status")).toContainText("Listing approved and published");
  await page.getByRole("button",{name:/Published/}).click();
  await expect(page.getByRole("button",{name:/Example internship/})).toBeVisible();
  expect(count()).toBe(1);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
test("ordinary user cannot see the review queue",async({page})=>{
  const count=await setup(page,false);
  await page.goto("/admin");
  await expect(page.getByRole("heading",{name:"Administrator access required"})).toBeVisible();
  await expect(page.getByRole("button",{name:"Approve & publish"})).toHaveCount(0);
  expect(count()).toBe(0);
});

test("signed-out administrator can sign in from the public footer",async({page})=>{
  await setup(page,true,false);
  await page.goto("/");
  await page.getByRole("navigation",{name:"Footer navigation"}).getByRole("link",{name:"Admin login"}).click();
  await expect(page).toHaveURL(/\/admin\/login$/);
  await expect(page.getByRole("heading",{name:"Admin login",exact:true})).toBeVisible();
  await page.getByLabel("Email",{exact:true}).fill(fakeUser.email);
  await page.getByLabel("Password",{exact:true}).fill("mock-password");
  await page.getByRole("button",{name:"Sign in as admin"}).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("heading",{name:"Listing moderation"})).toBeVisible();
});
test("signed-in administrator can open moderation from the footer",async({page})=>{
  await setup(page,true);
  await page.goto("/admin");
  await expect(page.getByRole("heading",{name:"Listing moderation"})).toBeVisible();
  await page.getByRole("navigation",{name:"Footer navigation"}).getByRole("link",{name:"Explore demo"}).click();
  await page.getByRole("navigation",{name:"Footer navigation"}).getByRole("link",{name:"Admin login"}).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("heading",{name:"Listing moderation"})).toBeVisible();
});

test("public job catalogue shows approved listing and search filters",async({page})=>{
  await setup(page,true,false);
  await page.goto("/jobs");
  await expect(page.getByRole("heading",{name:"Example internship",exact:true}).first()).toBeVisible();
  await expect(page.getByRole("link",{name:"Apply on Jobicy"})).toHaveAttribute("href",job.external_url);
  await expect(page.getByRole("link",{name:"Sign in to save"})).toBeVisible();
  await page.getByLabel("Job title, company or keyword").fill("unmatched");
  await page.getByRole("button",{name:"Search jobs"}).click();
  await expect(page.getByRole("heading",{name:"No matching jobs yet"})).toBeVisible();
});
