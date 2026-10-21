import { beforeAll, describe, expect, test } from "bun:test";
import { loadSite } from "../src/load";
import { computeTimeline } from "../src/score";
import {
  renderCandidate,
  renderFeed,
  renderHome,
  renderReplay,
  renderScore,
  renderSources,
  renderUpdate,
  renderUpdates,
} from "../src/render";
import type { Site, Timeline } from "../src/types";

let site: Site;
let timeline: Timeline;

beforeAll(async () => {
  site = await loadSite("tests/fixtures/site-ok");
  timeline = computeTimeline(site);
});

describe("render", () => {
  test("home has names, leader score, tier heading, update titles [M1]", () => {
    const html = renderHome(site, timeline);
    expect(html).toContain("Alice Example");
    expect(html).toContain("Bob Sample");
    const leader = timeline[timeline.length - 1]!.standings[0]!;
    expect(html).toContain(leader.composite.toFixed(1));
    expect(html).toContain("Contenders");
    expect(html).toContain("Clarivate names Alice");
    expect(html).toContain("Markets open");
    expect(html).toContain("Alice makes the list.");
  });

  test("after the prize, home keeps the announcement-day board even when a later update exists", () => {
    // Fixture updates are Sep 17 and Oct 1; a prize on Sep 20 makes Sep 17 the final board.
    const after: Site = { ...site, config: { ...site.config, announcement: { at: "2026-09-20T09:45:00Z", label: "Sunday, September 20" } } };
    const html = renderHome(after, timeline);
    expect(html).toContain(`As of <a href="/updates/2026-09-17-first/">`);
    expect(html).toContain(`<a href="/updates/2026-09-17-first/">the result update</a>`);
    expect(html).not.toContain(`As of <a href="/updates/2026-10-01-second/">`);
  });

  test("home shows the announcement line only when the config has one", () => {
    expect(renderHome(site, timeline)).not.toContain("class=\"announce\"");
    const withIt: Site = { ...site, config: { ...site.config, announcement: { at: "2099-10-12T09:45:00Z", label: "Monday, October 12", url: "https://example.test/when" } } };
    const html = renderHome(withIt, timeline);
    expect(html).toContain("class=\"announce\" data-at=\"2099-10-12T09:45:00Z\"");
    expect(html).toContain("The prize is announced <a href=\"https://example.test/when\">Monday, October 12</a><span class=\"countdown\">");
    const past: Site = { ...site, config: { ...site.config, announcement: { at: "2020-10-12T09:45:00Z", label: "Monday, October 12, to Alice" } } };
    const gone = renderHome(past, timeline);
    expect(gone).toContain("The prize was announced Monday, October 12, to Alice.");
    expect(gone).not.toContain("countdown");
  });

  test("update page has prose and observation sentences [M2]", () => {
    const html = renderUpdate(site, timeline, site.updates[1]!);
    expect(html).toContain("<p>The market disagrees with Clarivate. Good.</p>");
    expect(html).toContain("Polymarket");
    expect(html).toContain("Bob Sample");
    expect(html).toContain("priced");
    expect(html).toContain("60%");
    expect(html).toContain("priced at 60 cents");
  });

  test("candidate page has report and notes in date order [M3]", () => {
    const alice = site.candidates.find((c) => c.id === "alice")!;
    const html = renderCandidate(site, timeline, alice);
    expect(html).toContain("<strong>The case for:</strong>");
    const a = html.indexOf("for building the thing");
    const b = html.indexOf("still our pick");
    expect(a).toBeGreaterThan(0);
    expect(b).toBeGreaterThan(a);
  });

  test("score page lists weights and a worked example for the leader [M4]", () => {
    const html = renderScore(site, timeline);
    for (const s of site.sources) {
      expect(html).toContain(s.name);
      expect(html).toContain(`<td>${s.weight}</td>`);
    }
    const leader = site.candidates.find((c) => c.id === timeline[timeline.length - 1]!.standings[0]!.id)!;
    expect(html).toContain(`Worked example: ${leader.name}`);
  });

  test("replay page has a range input and the script [M5]", () => {
    const html = renderReplay(site);
    expect(html).toContain('type="range"');
    expect(html).toMatch(/replay(\.[a-f0-9]+)?\.js/);
  });

  test("updates page lists every update, newest first, and the nav links to it", () => {
    const html = renderUpdates(site);
    for (const u of site.updates) expect(html).toContain(u.title);
    const newest = site.updates[site.updates.length - 1]!.title;
    const oldest = site.updates[0]!.title;
    expect(html.indexOf(newest)).toBeLessThan(html.indexOf(oldest));
    expect(html).toContain(`<a href="/updates/" aria-current="page">`);
  });

  test("home links to the updates page", () => {
    expect(renderHome(site, timeline)).toContain(`href="/updates/"`);
  });

  test("sources page lists every source", () => {
    const html = renderSources(site);
    for (const s of site.sources) expect(html).toContain(s.name);
  });

  test("feed is RSS with one item per update [M6]", () => {
    const xml = renderFeed(site);
    expect(xml).toContain("<rss");
    expect(xml.match(/<item>/g)?.length).toBe(site.updates.length);
    expect(xml).toContain("https://example.test/updates/2026-09-17-first/");
  });

  test("content is escaped", () => {
    const evil = { ...site, candidates: [{ ...site.candidates[0]!, name: "<script>x</script>" }] };
    const html = renderHome(evil, computeTimeline(evil));
    expect(html).not.toContain("<script>x</script>");
    expect(html).toContain("&lt;script&gt;");
  });
});

describe("faces", () => {
  test("initials drop middle initials", async () => {
    const { initials } = await import("../src/render");
    expect(initials("Susan C. Athey")).toBe("SA");
    expect(initials("W. Brian Arthur")).toBe("BA");
    expect(initials("Piketty")).toBe("P");
  });
  test("a candidate without a photo renders an initials tile, with a photo renders an img", async () => {
    const { face } = await import("../src/render");
    const c = site.candidates[0]!;
    expect(face(c)).toContain("face-initials");
    expect(face({ ...c, photo: "img/alice.jpg", photoCredit: "x" })).toContain('src="/img/alice.jpg"');
  });
});
