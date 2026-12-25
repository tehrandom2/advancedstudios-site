// Fills the page from the CLAW block at the top of index.html.
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const blank = text => make("p", { className: "blank", textContent: text });

for (const [key, name] of [["linux", "Linux"], ["windows", "Windows"]]) {
  const { url, note } = CLAW[key];
  const small = make("small", { textContent: url ? note || "Download" : "Coming" });
  document.getElementById("downloads").append(url
    ? make("a", { href: url, className: "push" }, `Download for ${name}`, small)
    : make("span", { className: "push off" }, name, small));
}
const ready = [["linux", "Linux"], ["windows", "Windows"]].filter(([k]) => CLAW[k].url).map(([, n]) => n);
if (ready.length === 1) document.getElementById("system").textContent =
  `${ready[0]} only for now, 64-bit. ${ready[0] === "Linux" ? "Windows" : "Linux"} is coming.`;

const glass = document.getElementById("glass");
const still = matchMedia("(prefers-reduced-motion: reduce)");
function showFilm() {
  glass.replaceChildren();
  if (CLAW.film && !still.matches) {
    const film = make("video", { src: CLAW.film, poster: CLAW.poster, muted: true, loop: true, autoplay: true, playsInline: true });
    film.setAttribute("aria-label", "Silent film of the game");
    const stop = make("button", { type: "button", className: "stop", textContent: "Pause film" });
    stop.onclick = () => film.paused ? film.play() : film.pause();
    film.onplay = () => stop.textContent = "Pause film";
    film.onpause = () => stop.textContent = "Play film";
    glass.append(film, stop);
    film.play().catch(() => stop.textContent = "Play film");
  } else if (CLAW.poster) glass.append(make("img", { src: CLAW.poster, alt: "The claw machine in the game, seen from the front" }));
  else glass.append(blank("Film goes here"));
}
showFilm();
still.addEventListener("change", showFilm);

CLAW.stills.forEach(({ src, alt }, i) => document.getElementById("stills").append(
  src ? make("img", { src, alt, loading: "lazy", width: 1280, height: 720 }) : blank(`Still ${i + 1}`)));
