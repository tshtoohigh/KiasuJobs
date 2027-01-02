import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir:"./tests-admin", timeout:30000,
  use:{baseURL:"http://127.0.0.1:4174",trace:"retain-on-failure",launchOptions:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{}},
  projects:[{name:"desktop",use:{...devices["Desktop Chrome"],viewport:{width:1440,height:900}}},{name:"mobile",use:{...devices["Pixel 7"]}}],
  webServer:{
    command:"npm run dev -- --host 127.0.0.1 --port 4174 --strictPort",
    url:"http://127.0.0.1:4174",reuseExistingServer:false,timeout:120000,
    env:{VITE_SUPABASE_URL:"https://admin-test.invalid",VITE_SUPABASE_ANON_KEY:"sb_publishable_test_only_123456789",VITE_GOOGLE_AUTH:"false"},
  },
});
