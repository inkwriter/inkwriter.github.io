// ============================================================
// Stocked — configuration
// Public frontend settings only. Deploy BOTH Apps Script files separately.
// ============================================================

// 1. Deploy apps-script/Code.gs AND Plus.gs as a Web App (see INSTALL.html).
// 2. Paste the deployment URL below.
// 3. Set DEMO_MODE to false.

const CONFIG = {
  // Apps Script web app URL, e.g.
  // "https://script.google.com/macros/s/AKfycbwUqHBG02W8YPSzoOrmYTYdSe_WXyMcKEgoLqJ0zetTG9YFp6opYnCrawUxIp48MiJ7/exec"
  SCRIPT_URL: "https://script.google.com/macros/s/AKfycbwUqHBG02W8YPSzoOrmYTYdSe_WXyMcKEgoLqJ0zetTG9YFp6opYnCrawUxIp48MiJ7/exec",

  // LEAVE BLANK. Enter the private key in the app prompt, never in this file.
  API_TOKEN: "",

  // true  = runs entirely in the browser with sample data (no Sheet needed)
  // false = reads/writes your Google Sheet through the Apps Script API
  DEMO_MODE: false,
};
