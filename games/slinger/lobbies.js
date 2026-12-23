const fresh = document.querySelector("#fresh");
const rows = [...document.querySelectorAll("[data-room]")];
let timer, pending = false;

async function refresh() {
  if (pending || document.hidden) return;
  clearTimeout(timer);
  pending = true;
  try {
    const response = await fetch("https://slinger.advancedstudios.net/lobbies", {
      signal: AbortSignal.timeout(6000), cache: "no-store"
    });
    if (!response.ok) throw new Error();
    const {lobbies} = await response.json();
    for (const row of rows) {
      const room = lobbies.find(item => item.id === row.dataset.room);
      const {name, region, players, hasHost} = room;
      const maxPlayers = Math.min(6, room.maxPlayers);
      const full = players >= maxPlayers;
      row.dataset.state = full ? "full" : hasHost ? "host" : "ready";
      row.children[0].textContent = name;
      row.children[1].textContent = region === "wnam" ? "US West" : "US East";
      row.children[2].textContent = players + " / " + maxPlayers;
      row.children[3].textContent = full ? "Full" : hasHost ? "Hosting" : "Ready";
    }
    fresh.dataset.live = "";
    fresh.textContent = "Live";
  } catch {
    delete fresh.dataset.live;
    fresh.textContent = "Counts unavailable";
    for (const row of rows) {
      delete row.dataset.state;
      row.children[2].textContent = "— / 6";
      row.children[3].textContent = "Unknown";
    }
  } finally {
    pending = false;
    timer = setTimeout(refresh, fresh.hasAttribute("data-live") ? 30000 : 120000);
  }
}
document.addEventListener("visibilitychange", refresh);
refresh();
