(() => {
  "use strict";

  const root = document.documentElement;
  const themeButton = document.querySelector("#theme-toggle");
  const themeLabel = themeButton?.querySelector(".theme-label");
  const storageKey = "awesome-post-training-theme";

  const readStoredTheme = () => {
    try {
      const value = window.localStorage.getItem(storageKey);
      return value === "paper" || value === "ink" ? value : null;
    } catch {
      return null;
    }
  };

  const writeStoredTheme = (theme) => {
    try {
      window.localStorage.setItem(storageKey, theme);
    } catch {
      return;
    }
  };

  const systemTheme = window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "ink" : "paper";

  const applyTheme = (theme) => {
    root.dataset.theme = theme;
    if (!themeButton || !themeLabel) return;

    const isInk = theme === "ink";
    const nextTheme = isInk ? "paper" : "ink";
    themeButton.setAttribute("aria-pressed", String(isInk));
    themeButton.setAttribute("aria-label", `Switch to ${nextTheme} theme`);
    themeLabel.textContent = nextTheme === "ink" ? "Ink" : "Paper";
  };

  applyTheme(readStoredTheme() || systemTheme);

  themeButton?.addEventListener("click", () => {
    const nextTheme = root.dataset.theme === "ink" ? "paper" : "ink";
    applyTheme(nextTheme);
    writeStoredTheme(nextTheme);
  });

  const controls = document.querySelector("#map-controls");
  const search = document.querySelector("#lab-search");
  const region = document.querySelector("#region-filter");
  const access = document.querySelector("#access-filter");
  const count = document.querySelector("#visible-count");
  const rows = [...document.querySelectorAll(".lab-row")];
  const groups = [...document.querySelectorAll("tbody[data-region-group]")];

  if (!controls || !search || !region || !access || !count || rows.length === 0) return;

  const normalize = (value) => value.trim().toLocaleLowerCase();

  const accessMatches = (rowAccess, selectedAccess) => {
    if (selectedAccess === "all") return true;
    if (selectedAccess === "has-open") return rowAccess === "open" || rowAccess === "mixed";
    return rowAccess === selectedAccess;
  };

  const filterRows = () => {
    const query = normalize(search.value);
    const selectedRegion = region.value;
    const selectedAccess = access.value;
    let visible = 0;

    rows.forEach((row) => {
      const haystack = `${row.dataset.search || ""} ${row.textContent || ""}`.toLocaleLowerCase();
      const matchesQuery = query === "" || haystack.includes(query);
      const matchesRegion = selectedRegion === "all" || row.dataset.region === selectedRegion;
      const matchesAccess = accessMatches(row.dataset.access || "", selectedAccess);
      const shouldShow = matchesQuery && matchesRegion && matchesAccess;

      row.hidden = !shouldShow;
      if (shouldShow) visible += 1;
    });

    groups.forEach((group) => {
      const heading = group.querySelector(".group-row");
      const hasVisibleRow = [...group.querySelectorAll(".lab-row")].some((row) => !row.hidden);
      if (heading) heading.hidden = !hasVisibleRow;
    });

    count.value = `${visible} ${visible === 1 ? "lab" : "labs"} visible`;
    count.textContent = count.value;
  };

  controls.addEventListener("input", filterRows);
  controls.addEventListener("change", filterRows);
  controls.addEventListener("submit", (event) => event.preventDefault());

  search.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || search.value === "") return;
    search.value = "";
    filterRows();
  });

  document.addEventListener("keydown", (event) => {
    const activeTag = document.activeElement?.tagName;
    const isEditing = activeTag === "INPUT" || activeTag === "SELECT" || activeTag === "TEXTAREA";
    if (event.key !== "/" || isEditing || event.metaKey || event.ctrlKey || event.altKey) return;
    event.preventDefault();
    search.focus();
  });

  filterRows();
})();
