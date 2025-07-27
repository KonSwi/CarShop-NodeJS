const $ = (sel) => document.querySelector(sel);

let toastTimer = null;
function showToast(kind, msg) {
  const el = $("#toast");
  el.textContent = msg;
  el.className = `toast ${kind}`;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), 2200);
}

// MOTYW (Light / Dark)
function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  try {
    localStorage.setItem("theme", theme);
  } catch {}
  updateThemeButton();
}

function getInitialTheme() {
  try {
    const saved = localStorage.getItem("theme");
    if (saved === "light" || saved === "dark") return saved;
  } catch {}
  if (
    window.matchMedia &&
    window.matchMedia("(prefers-color-scheme: light)").matches
  ) {
    return "light";
  }
  return "dark";
}

function toggleTheme() {
  const current = document.documentElement.getAttribute("data-theme") || "dark";
  applyTheme(current === "dark" ? "light" : "dark");
}

function updateThemeButton() {
  const btn = $("#themeToggle");
  if (!btn) return;
  const theme = document.documentElement.getAttribute("data-theme") || "dark";
  btn.textContent = theme === "light" ? "🌞 Jasny" : "🌙 Ciemny";
}

// STAN UŻYTKOWNIKA
let currentUser = null;

function setAuthStatus(text) {
  $("#authStatus").textContent = text;
}
function setMeBox(balance, role) {
  $("#balance").textContent = Number(balance).toLocaleString("pl-PL");
  $("#role").textContent = role;
  $("#adminTools").style.display = role === "admin" ? "" : "none";
}
function clearAuthInputs() {
  $("#username").value = "";
  $("#password").value = "";
}
function updateAuthButtons() {
  const toggle = $("#loginToggleBtn");
  toggle.textContent = currentUser ? "Wyloguj" : "Zaloguj";
}
function setLoggedIn(me) {
  currentUser = me;
  setAuthStatus(`Zalogowano jako: ${me.username}`);
  setMeBox(me.balance, me.role);
  updateAuthButtons();
}
function setLoggedOut() {
  currentUser = null;
  setAuthStatus("Nie zalogowano");
  setMeBox(0, "—");
  updateAuthButtons();
}

// HTTP helper

async function request(method, path, body) {
  const res = await fetch(path, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const isJson = res.headers.get("Content-Type")?.includes("application/json");
  const data = isJson ? await res.json() : await res.text();
  if (!res.ok) {
    const msg = data?.error || data || `HTTP ${res.status}`;
    throw new Error(msg);
  }
  return data;
}

// aktualizacja stanu

async function refreshMe() {
  try {
    const me = await request("GET", "/me");
    setLoggedIn(me);
    return me;
  } catch {
    setLoggedOut();
    return null;
  }
}

// RENDER LISTY SAMOCHODÓW

async function renderCars() {
  const wrap = $("#carsList");
  wrap.innerHTML = "<div class='muted'>Ładowanie…</div>";

  try {
    const cars = await request("GET", "/cars");
    if (!Array.isArray(cars) || cars.length === 0) {
      wrap.innerHTML = "<div class='muted'>Brak aut na liście.</div>";
      return;
    }

    wrap.innerHTML = cars
      .map(
        (c) => `
        <div class="card-item">
          <h3>${c.model}</h3>
          <div class="price">Cena: ${c.price.toLocaleString("pl-PL")} zł</div>
          <div class="qty">Na stanie: ${c.quantity}</div>
          <div class="row" style="margin-top:8px">
            <button data-id="${c.id}" class="buyBtn" ${
          c.quantity <= 0 ? "disabled" : ""
        }>
              Kup
            </button>
          </div>
        </div>
      `
      )
      .join("");

    document.querySelectorAll(".buyBtn").forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        const id = e.currentTarget.getAttribute("data-id");
        try {
          const res = await request("POST", `/cars/${id}/buy`);
          showToast("ok", "Zakup udany");

          if (res && typeof res.balance === "number") {
            $("#balance").textContent = res.balance.toLocaleString("pl-PL");
          } else {
            await refreshMe();
          }

          renderCars();
        } catch (err) {
          showToast("err", err.message);
        }
      });
    });
  } catch (err) {
    wrap.innerHTML = `<div class='muted'>${err.message}</div>`;
  }
}

async function onLoginToggle() {
  if (currentUser) {
    try {
      await request("POST", "/logout");
      setLoggedOut();
      clearAuthInputs();
      showToast("ok", "Wylogowano");
      $("#carsList").innerHTML =
        "<div class='muted'>Zaloguj się, aby zobaczyć auta.</div>";
    } catch (err) {
      showToast("err", err.message);
    }
    return;
  }

  // Logowanie
  const username = $("#username").value.trim();
  const password = $("#password").value;
  if (!username || !password) {
    showToast("err", "Podaj login i hasło");
    return;
  }
  try {
    await request("POST", "/login", { username, password });
    clearAuthInputs();
    showToast("ok", "Zalogowano");
    await refreshMe();
    renderCars();
  } catch (err) {
    showToast("err", err.message);
  }
}

// Rejestracja
async function onRegister() {
  const username = $("#username").value.trim();
  const password = $("#password").value;
  if (!username || !password) {
    showToast("err", "Podaj login i hasło");
    return;
  }
  try {
    await request("POST", "/register", { username, password });
    clearAuthInputs();
    showToast("ok", "Rejestracja OK");
    await refreshMe();
    renderCars();
  } catch (err) {
    showToast("err", err.message);
  }
}

// Admin: dodanie samochodu
async function onAddCar() {
  const model = $("#carModel").value.trim();
  const price = Number($("#carPrice").value);
  const quantity = Number($("#carQty").value);

  if (!model) return showToast("err", "Podaj model");
  if (!Number.isFinite(price) || price <= 0)
    return showToast("err", "Cena musi być > 0");
  if (!Number.isInteger(quantity) || quantity < 0)
    return showToast("err", "Ilość: liczba całkowita ≥ 0");

  try {
    await request("POST", "/cars", { model, price, quantity });
    showToast("ok", "Dodano auto");
    $("#carModel").value = "";
    $("#carPrice").value = "";
    $("#carQty").value = "";
    renderCars();
  } catch (err) {
    showToast("err", err.message);
  }
}

// SSE – zielona/czerwona kropka

function initSSE() {
  const status = $("#sse-status");

  try {
    const ev = new EventSource("/events");

    ev.addEventListener("hello", () => {
      if (status) {
        status.classList.add("connected");
        status.classList.remove("error");
      }
    });

    ev.onerror = () => {
      if (status) {
        status.classList.add("error");
        status.classList.remove("connected");
      }
    };

    // Lista zakupów
    ev.addEventListener("purchase", (e) => {
      try {
        const data = JSON.parse(e.data);
        const log = $("#events-log");
        const li = document.createElement("li");
        li.innerHTML = `<span class="ts">${new Date().toLocaleTimeString()}</span> — Kupiono: <b>${
          data.model
        }</b> za ${Number(data.price).toLocaleString("pl-PL")} zł (pozostało: ${
          data.remaining
        })`;
        log.prepend(li);
      } catch {}
    });
  } catch {
    if (status) {
      status.classList.add("error");
      status.classList.remove("connected");
    }
  }
}

// START UI
document.addEventListener("DOMContentLoaded", async () => {
  applyTheme(getInitialTheme());
  $("#themeToggle").addEventListener("click", toggleTheme);
  $("#loginToggleBtn").addEventListener("click", onLoginToggle);
  $("#registerBtn").addEventListener("click", onRegister);
  $("#reloadCars").addEventListener("click", renderCars);
  $("#addCarBtn").addEventListener("click", onAddCar);

  await refreshMe();
  renderCars();
  initSSE();
});
