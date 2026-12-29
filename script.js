const $ = (id) => document.getElementById(id);

// Highlight the current page in the navigation bar
const current = location.pathname.split("/").pop() || "index.html";
document.querySelectorAll("nav a").forEach((link) => {
  if (link.getAttribute("href") === current) { link.classList.add("active"); link.setAttribute("aria-current", "page"); }
});

// Dark mode, remembered between pages
function setTheme(dark) {
  document.body.classList.toggle("dark", dark);
  $("theme").textContent = dark ? "Light mode" : "Dark mode";
}
let saved = null;
try { saved = localStorage.getItem("dark"); } catch (error) {}
// First visit: follow the device setting
setTheme(saved ? saved === "yes" : matchMedia("(prefers-color-scheme: dark)").matches);
$("theme").onclick = () => {
  const dark = !document.body.classList.contains("dark");
  try { localStorage.setItem("dark", dark ? "yes" : "no"); } catch (error) {}
  setTheme(dark);
};

$("year").textContent = new Date().getFullYear();
if ($("print")) $("print").onclick = () => window.print();

// Contact form: validate, then open a draft in the visitor's email app
if ($("contact")) {
  $("contact").onsubmit = (event) => {
    event.preventDefault();
    const name = $("name").value.trim();
    const email = $("email").value.trim();
    const message = $("message").value.trim();
    let result = "Opening your email app. Press Send there.";
    if (!name || !message) result = "Please enter your name and message.";
    else if (!/^\S+@\S+\.\S+$/.test(email)) result = "Please enter a valid email.";
    $("status").textContent = result;
    if (result.startsWith("Opening")) {
      const subject = encodeURIComponent("Message from " + name);
      const body = encodeURIComponent(message + "\n\nReply to: " + email);
      location.href = `mailto:madhumnengineering@gmail.com?subject=${subject}&body=${body}`;
    }
  };
}
